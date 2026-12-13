import { useEffect, useRef, useState } from 'react'
import { supabase } from './lib/supabase'
import { signProfileAvatars } from './lib/profileMedia'
import { ArrowLeft, ArrowRight, ArrowUpRight, BriefcaseBusiness, ExternalLink, Image as ImageIcon, RefreshCw, X, ChevronRight, MessageCircle } from 'lucide-react'

type PostedJob = { id: string; title: string; category: string; status: string; created_at: string }
type Application = { id: string; job_id: string; applicant_id: string; introduction: string; status: string; created_at: string }
type Applicant = { id: string; display_name: string | null; imvu_username: string | null; avatar_url: string | null }
type LinkRow = { id: string; application_id: string; link_type: string; url: string; label: string | null }
type MediaRow = { id: string; application_id: string; file_name: string; storage_path: string }
type ContactRequest = { id: string; application_id: string; requester_id: string; recipient_id: string; status: string; expires_at: string; disconnected_at: string | null }
type ReviewItem = Application & { applicant: Applicant | null; job: PostedJob; links: LinkRow[]; images: { id: string; file_name: string; url: string }[]; contactRequest: ContactRequest | null }
type SentReviewItem = Application & { job: PostedJob | null; poster: Applicant | null; contactRequest: ContactRequest | null }

const statusLabels: Record<string, string> = {
  submitted: 'Submitted', viewed: 'Viewed', shortlisted: 'Shortlisted',
  awaiting_response: 'Awaiting response', connected: 'Connected',
  declined: 'Declined', withdrawn: 'Withdrawn',
}
const dateLabel = (value: string) => new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
const connectionStatusLabel = (request: ContactRequest | null, fallback: string) => {
  if (!request) return fallback
  if (request.status === 'pending') return 'Interested'
  if (request.status === 'declined') return 'Connection declined'
  if (request.status === 'expired') return 'Request expired'
  if (request.status === 'accepted' && request.disconnected_at) return 'Disconnected'
  if (request.status === 'accepted') return 'Connected'
  return fallback
}

type SharedContactMethod = { id: string; user_id: string; method_type: string; label: string | null; value: string }

function ConnectionDetails({ request, currentUserId, peerId, onDisconnected }: { request: ContactRequest; currentUserId: string; peerId: string; onDisconnected: (requestId: string) => void }) {
  const [methods, setMethods] = useState<SharedContactMethod[]>([])
  const [busy, setBusy] = useState(true)
  const [disconnecting, setDisconnecting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase || !peerId) { setBusy(false); return }
      const { data, error: loadError } = await supabase.from('user_contact_methods')
        .select('id,user_id,method_type,label,value')
        .in('user_id', [currentUserId, peerId]).eq('is_enabled', true).order('created_at', { ascending: true })
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setMethods((data ?? []) as SharedContactMethod[])
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [request.id, currentUserId, peerId])

  async function disconnect() {
    if (!supabase || disconnecting) return
    setDisconnecting(true); setError('')
    const { error: disconnectError } = await supabase.rpc('disconnect_contact_request', { p_request_id: request.id })
    if (disconnectError) { setError(disconnectError.message); setDisconnecting(false); return }
    onDisconnected(request.id)
  }

  const mine = methods.filter(method => method.user_id === currentUserId)
  const theirs = methods.filter(method => method.user_id === peerId)
  const renderMethods = (items: SharedContactMethod[]) => items.length
    ? <ul>{items.map(method => <li key={method.id}><strong>{method.label || method.method_type}</strong><span>{method.value}</span></li>)}</ul>
    : <p className="connection-no-methods">No contact details have been enabled for sharing.</p>

  return <section className="connection-details">
    <div className="connection-details-heading"><strong>You're connected</strong><span>Contact details are visible to both of you.</span></div>
    {busy ? <p className="connection-no-methods">Loading shared details…</p> : <div className="connection-contact-grid">
      <div><h4>Your details</h4>{renderMethods(mine)}</div>
      <div><h4>Their details</h4>{renderMethods(theirs)}</div>
    </div>}
    {error && <p className="form-error">{error}</p>}
    <button type="button" className="connection-disconnect" disabled={disconnecting} onClick={() => void disconnect()}>{disconnecting ? 'Disconnecting…' : 'Disconnect'}</button>
  </section>
}

function ListingFilter({ value, onChange, jobs }: { value: string; onChange: (value: string) => void; jobs: PostedJob[] }) {
  const [open, setOpen] = useState(false)
  const options = [{ value: 'all', label: 'All your listings' }, ...jobs.map(job => ({ value: job.id, label: job.title }))]
  const selected = options.find(option => option.value === value)?.label ?? 'All your listings'
  return <div className="themed-select applications-listing-filter">
    <button type="button" className={open ? 'themed-select-trigger open' : 'themed-select-trigger'} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? 'select-chevron expanded' : 'select-chevron'}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close listing options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox" aria-label="Filter by listing">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? 'themed-select-option selected' : 'themed-select-option'} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

export default function ApplicationsDashboard({ userId, selectedApplicationId, onMessageApplication, onReportApplication }: { userId: string; selectedApplicationId?: string | null; onMessageApplication: (applicationId: string) => void; onReportApplication: (applicationId: string) => void }) {
  const [items, setItems] = useState<ReviewItem[]>([])
  const [sentItems, setSentItems] = useState<SentReviewItem[]>([])
  const [sentBusy, setSentBusy] = useState(true)
  const [receivedCount, setReceivedCount] = useState(0)
  const [sentCount, setSentCount] = useState(0)
  const [receivedHasMore, setReceivedHasMore] = useState(false)
  const [sentHasMore, setSentHasMore] = useState(false)
  const [loadingMoreReceived, setLoadingMoreReceived] = useState(false)
  const [loadingMoreSent, setLoadingMoreSent] = useState(false)
  const loadingMoreReceivedRef = useRef(false)
  const loadingMoreSentRef = useRef(false)
  const receivedLoadRequestRef = useRef(0)
  const sentLoadRequestRef = useRef(0)
  const pageSize = 20
  const [view, setView] = useState<'received' | 'sent'>('received')
  const [jobs, setJobs] = useState<PostedJob[]>([])
  const [filter, setFilter] = useState('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [updating, setUpdating] = useState(false)
  const [connectionBusyId, setConnectionBusyId] = useState<string | null>(null)
  const [lightboxImages, setLightboxImages] = useState<{ id: string; url: string; file_name: string }[]>([])
  const [lightboxIndex, setLightboxIndex] = useState(0)
  const [lightboxMotion, setLightboxMotion] = useState<'next' | 'previous'>('next')
  const touchStartX = useRef<number | null>(null)
  const lightboxImage = lightboxImages[lightboxIndex] ?? null
  const closeLightbox = () => { setLightboxImages([]); setLightboxIndex(0) }
  const moveLightbox = (direction: number) => { setLightboxMotion(direction > 0 ? 'next' : 'previous'); setLightboxIndex(index => Math.max(0, Math.min(lightboxImages.length - 1, index + direction))) }

  async function load(silent = false, append = false, listingFilter = filter) {
    if (append && loadingMoreReceivedRef.current) return
    const requestId = ++receivedLoadRequestRef.current
    if (!append) { loadingMoreReceivedRef.current = false; setLoadingMoreReceived(false) }
    if (append) { loadingMoreReceivedRef.current = true; setLoadingMoreReceived(true) }
    if (!silent) setBusy(true)
    if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); if (append) { loadingMoreReceivedRef.current = false; setLoadingMoreReceived(false) }; return }
    setError('')
    const { data: jobRows, error: jobError } = await supabase.from('jobs')
      .select('id,title,category,status,created_at').eq('poster_id', userId).order('created_at', { ascending: false })
    if (requestId !== receivedLoadRequestRef.current) return
    if (jobError) { setError(jobError.message); setBusy(false); if (append) { loadingMoreReceivedRef.current = false; setLoadingMoreReceived(false) }; return }
    const postedJobs = (jobRows ?? []) as PostedJob[]
    setJobs(postedJobs)
    if (!postedJobs.length) { setItems([]); setReceivedCount(0); setReceivedHasMore(false); setBusy(false); if (append) { loadingMoreReceivedRef.current = false; setLoadingMoreReceived(false) }; return }
    let applicationQuery = supabase.from('job_applications')
      .select('id,job_id,applicant_id,introduction,status,created_at,jobs!inner(id)', { count: 'exact' })
      .eq('jobs.poster_id', userId)
    if (listingFilter !== 'all') applicationQuery = applicationQuery.eq('job_id', listingFilter)
    applicationQuery = applicationQuery.order('created_at', { ascending: false }).order('id', { ascending: true })
    const offset = append ? items.length : 0
    const { data: applicationRows, error: applicationError, count } = await applicationQuery.range(offset, offset + pageSize - 1)
    if (requestId !== receivedLoadRequestRef.current) return
    if (applicationError) { setError(applicationError.message); setBusy(false); if (append) { loadingMoreReceivedRef.current = false; setLoadingMoreReceived(false) }; return }
    setReceivedCount(count ?? 0)
    setReceivedHasMore(offset + (applicationRows ?? []).length < (count ?? 0))
    const applications = (applicationRows ?? []) as Application[]
    if (!applications.length) { if (!append) setItems([]); setBusy(false); if (append) { loadingMoreReceivedRef.current = false; setLoadingMoreReceived(false) }; return }
    const applicationIds = applications.map(application => application.id)
    const applicantIds = [...new Set(applications.map(application => application.applicant_id))]
    const [peopleResult, linksResult, mediaResult, contactsResult] = await Promise.all([
      supabase.from('profiles').select('id,display_name,imvu_username,avatar_url').in('id', applicantIds),
      supabase.from('job_application_links').select('id,application_id,link_type,url,label').in('application_id', applicationIds),
      supabase.from('job_application_media').select('id,application_id,file_name,storage_path').in('application_id', applicationIds),
      supabase.from('contact_requests').select('id,application_id,requester_id,recipient_id,status,expires_at,disconnected_at').in('application_id', applicationIds).order('created_at', { ascending: true }),
    ])
    if (requestId !== receivedLoadRequestRef.current) return
    const relatedError = peopleResult.error || linksResult.error || mediaResult.error || contactsResult.error
    if (relatedError) { setError(relatedError.message); setBusy(false); if (append) { loadingMoreReceivedRef.current = false; setLoadingMoreReceived(false) }; return }
    const mediaRows = (mediaResult.data ?? []) as MediaRow[]
    const { data: signedUrls, error: signedError } = mediaRows.length
      ? await supabase.storage.from('application-media').createSignedUrls(mediaRows.map(media => media.storage_path), 3600)
      : { data: [], error: null }
    if (requestId !== receivedLoadRequestRef.current) return
    const urlsByPath = new Map<string, string>()
    ;(signedUrls ?? []).forEach(item => {
      if (item.path && item.signedUrl) urlsByPath.set(item.path, item.signedUrl)
    })
    const imageAccessFailed = Boolean(signedError) || (signedUrls ?? []).some(item => Boolean(item.error))
    const signedMedia = mediaRows.map(media => ({
      id: media.id, application_id: media.application_id, file_name: media.file_name,
      url: urlsByPath.get(media.storage_path) ?? '',
    }))
    if (imageAccessFailed) setError('Some private work images could not be opened. Check that migration 0018 is applied and its storage policies are active.')
    const signedPeople = await signProfileAvatars((peopleResult.data ?? []) as Applicant[])
    if (requestId !== receivedLoadRequestRef.current) return
    const peopleById = new Map(signedPeople.map(person => [person.id, person]))
    const jobsById = new Map(postedJobs.map(job => [job.id, job]))
    const linksByApplication = new Map<string, LinkRow[]>()
    ;((linksResult.data ?? []) as LinkRow[]).forEach(link => linksByApplication.set(link.application_id, [...(linksByApplication.get(link.application_id) ?? []), link]))
    const mediaByApplication = new Map<string, { id: string; file_name: string; url: string }[]>()
    signedMedia.forEach(media => mediaByApplication.set(media.application_id, [...(mediaByApplication.get(media.application_id) ?? []), media]))
    const contactsByApplication = new Map(((contactsResult.data ?? []) as ContactRequest[]).map(request => [request.application_id, request]))
    const pageItems = applications.flatMap(application => {
      const job = jobsById.get(application.job_id)
      return job ? [{ ...application, job, applicant: peopleById.get(application.applicant_id) ?? null, links: linksByApplication.get(application.id) ?? [], images: (mediaByApplication.get(application.id) ?? []).filter(image => image.url), contactRequest: contactsByApplication.get(application.id) ?? null }] : []
    })
    setItems(current => append ? [...current, ...pageItems] : pageItems)
    setBusy(false)
    if (append) { loadingMoreReceivedRef.current = false; setLoadingMoreReceived(false) }
  }

  async function loadSentApplications(silent = false, append = false) {
    if (append && loadingMoreSentRef.current) return
    const requestId = ++sentLoadRequestRef.current
    if (!append) { loadingMoreSentRef.current = false; setLoadingMoreSent(false) }
    if (append) { loadingMoreSentRef.current = true; setLoadingMoreSent(true) }
    if (!silent) setSentBusy(true)
    if (!supabase) { setSentBusy(false); if (append) { loadingMoreSentRef.current = false; setLoadingMoreSent(false) }; return }
    const offset = append ? sentItems.length : 0
    const { data, error: sentError, count } = await supabase.from('job_applications')
      .select('id,job_id,applicant_id,introduction,status,created_at', { count: 'exact' })
      .eq('applicant_id', userId).order('created_at', { ascending: false }).order('id', { ascending: true }).range(offset, offset + pageSize - 1)
    if (requestId !== sentLoadRequestRef.current) return
    if (sentError) { setError(sentError.message); setSentBusy(false); if (append) { loadingMoreSentRef.current = false; setLoadingMoreSent(false) }; return }
    setSentCount(count ?? 0)
    setSentHasMore(offset + (data ?? []).length < (count ?? 0))
    const applications = (data ?? []) as Application[]
    if (!applications.length) { if (!append) setSentItems([]); setSentBusy(false); if (append) { loadingMoreSentRef.current = false; setLoadingMoreSent(false) }; return }
    const jobIds = [...new Set(applications.map(application => application.job_id))]
    const jobsResult = await supabase.from('jobs').select('id,title,category,status,created_at,poster_id').in('id', jobIds)
    if (requestId !== sentLoadRequestRef.current) return
    if (jobsResult.error) { setError(jobsResult.error.message); setSentBusy(false); if (append) { loadingMoreSentRef.current = false; setLoadingMoreSent(false) }; return }
    const jobRows = (jobsResult.data ?? []) as (PostedJob & { poster_id: string })[]
    const posterIds = [...new Set(jobRows.map(job => job.poster_id))]
    const [peopleResult, contactsResult] = await Promise.all([
      posterIds.length
        ? supabase.from('profiles').select('id,display_name,imvu_username,avatar_url').in('id', posterIds)
        : Promise.resolve({ data: [], error: null }),
      supabase.from('contact_requests')
        .select('id,application_id,requester_id,recipient_id,status,expires_at,disconnected_at')
        .in('application_id', applications.map(application => application.id)).order('created_at', { ascending: true }),
    ])
    if (requestId !== sentLoadRequestRef.current) return
    const relatedError = peopleResult.error || contactsResult.error
    if (relatedError) { setError(relatedError.message); setSentBusy(false); if (append) { loadingMoreSentRef.current = false; setLoadingMoreSent(false) }; return }
    const contactRows = contactsResult.data
    const jobsById = new Map(jobRows.map(job => [job.id, job]))
    const signedPeople = await signProfileAvatars((peopleResult.data ?? []) as Applicant[])
    if (requestId !== sentLoadRequestRef.current) return
    const peopleById = new Map(signedPeople.map(person => [person.id, person]))
    const contactsByApplication = new Map(((contactRows ?? []) as ContactRequest[]).map(request => [request.application_id, request]))
    const pageItems = applications.map(application => {
      const job = jobsById.get(application.job_id) ?? null
      return { ...application, job, poster: job ? peopleById.get(job.poster_id) ?? null : null, contactRequest: contactsByApplication.get(application.id) ?? null }
    })
    setSentItems(current => append ? [...current, ...pageItems] : pageItems)
    setSentBusy(false)
    if (append) { loadingMoreSentRef.current = false; setLoadingMoreSent(false) }
  }

  useEffect(() => { void load(); void loadSentApplications() }, [userId])
  useEffect(() => {
    if (!selectedApplicationId) return
    setSelectedId(selectedApplicationId)
    if (sentItems.some(application => application.id === selectedApplicationId)) setView('sent')
    else if (items.some(application => application.id === selectedApplicationId)) setView('received')
  }, [selectedApplicationId, sentItems, items])

  useEffect(() => {
    if (!lightboxImage) return
    const previousOverflow = document.body.style.overflow
    const previousHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeLightbox()
      if (event.key === 'ArrowLeft') moveLightbox(-1)
      if (event.key === 'ArrowRight') moveLightbox(1)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.documentElement.style.overflow = previousHtmlOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [lightboxImage, lightboxImages.length])

  const filtered = items

  async function changeStatus(application: ReviewItem, status: string) {
    if (!supabase || updating) return
    setUpdating(true); setError('')
    const { error: updateError } = await supabase.from('job_applications').update({ status }).eq('id', application.id)
    if (updateError) setError(updateError.message)
    else setItems(current => current.map(item => item.id === application.id ? { ...item, status } : item))
    setUpdating(false)
  }

  async function openApplication(application: ReviewItem) {
    setSelectedId(application.id)
    if (application.status !== 'submitted' || !supabase) return
    const { error: updateError } = await supabase.from('job_applications').update({ status: 'viewed' }).eq('id', application.id)
    if (!updateError) setItems(current => current.map(item => item.id === application.id ? { ...item, status: 'viewed' } : item))
  }

  async function requestConnection(application: ReviewItem) {
    if (!supabase || connectionBusyId) return
    setConnectionBusyId(application.id); setError('')
    try {
      const { error: requestError } = await supabase.rpc('request_application_contact', { p_application_id: application.id })
      if (requestError) { setError(requestError.message); return }
      const { data: request, error: fetchError } = await supabase.from('contact_requests')
        .select('id,application_id,requester_id,recipient_id,status,expires_at,disconnected_at')
        .eq('application_id', application.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (fetchError) { setError(fetchError.message); return }
      if (request) {
        setItems(current => current.map(item => item.id === application.id
          ? { ...item, contactRequest: request as ContactRequest }
          : item))
      }
    } finally {
      setConnectionBusyId(null)
    }
  }

  async function respondToConnection(requestId: string, accept: boolean) {
    if (!supabase || connectionBusyId) return
    setConnectionBusyId(requestId); setError('')
    try {
      const { error: responseError } = await supabase.rpc('respond_to_contact_request', { p_request_id: requestId, p_accept: accept })
      if (responseError) { setError(responseError.message); return }
      const { data: request, error: fetchError } = await supabase.from('contact_requests')
        .select('id,application_id,requester_id,recipient_id,status,expires_at,disconnected_at')
        .eq('id', requestId).maybeSingle()
      if (fetchError) { setError(fetchError.message); return }
      if (request) {
        const updatedRequest = request as ContactRequest
        setItems(current => current.map(item => item.id === updatedRequest.application_id
          ? { ...item, contactRequest: updatedRequest, status: updatedRequest.status === 'accepted' ? 'connected' : item.status }
          : item))
        setSentItems(current => current.map(item => item.id === updatedRequest.application_id
          ? { ...item, contactRequest: updatedRequest, status: updatedRequest.status === 'accepted' ? 'connected' : item.status }
          : item))
      }
    } finally {
      setConnectionBusyId(null)
    }
  }

  function refreshConnections(requestId: string) {
    const disconnectedAt = new Date().toISOString()
    const updateRequest = (request: ContactRequest | null) => request?.id === requestId
      ? { ...request, disconnected_at: disconnectedAt }
      : request
    setItems(current => current.map(item => ({ ...item, contactRequest: updateRequest(item.contactRequest) })))
    setSentItems(current => current.map(item => ({ ...item, contactRequest: updateRequest(item.contactRequest) })))
  }

  return <section className="applications-page">
    <div className="applications-heading">
      <div><h1>Applications</h1><p>{view === 'received' ? 'Review people who have applied to your jobs.' : 'Track the applications you have sent.'}</p></div>
      <button className="outline-button applications-refresh" onClick={() => { if (view === 'received') void load(); else void loadSentApplications() }} disabled={view === 'received' ? busy : sentBusy}><RefreshCw size={15}/> Refresh</button>
    </div>
    <div className="applications-view-tabs" role="tablist" aria-label="Application type">
      <button type="button" role="tab" aria-selected={view === 'received'} className={view === 'received' ? 'active' : ''} onClick={() => setView('received')}>Received <span>{receivedCount}</span></button>
      <button type="button" role="tab" aria-selected={view === 'sent'} className={view === 'sent' ? 'active' : ''} onClick={() => setView('sent')}>Sent <span>{sentCount}</span></button>
    </div>
    {error && <p className="form-error applications-error">{error}</p>}
    {view === 'sent' ? <div className="sent-applications-panel">
      {sentBusy ? <div className="empty-results">Loading your applications…</div> : sentItems.length === 0 ? <div className="applications-empty"><BriefcaseBusiness size={25}/><strong>You haven't applied to a job yet.</strong><span>Applications you send will appear here, along with their latest status.</span></div> :
        <div className="sent-applications-list">{sentItems.map(application => <article className="sent-application-card" key={application.id}>
          <div className="sent-application-main">
            <div><span className="sent-application-category">{application.job?.category ? application.job.category.replace(/_/g, ' ') : 'Job application'}</span><h3>{application.job?.title ?? 'Listing unavailable'}</h3><p>To {application.poster?.display_name || 'IMVU member'}{application.poster?.imvu_username ? <span> · @{application.poster.imvu_username}</span> : null}</p></div>
            <span className={'application-status status-' + application.status}>{connectionStatusLabel(application.contactRequest, statusLabels[application.status] ?? application.status)}</span>
          </div>
          <div className="sent-application-footer"><span>Sent {dateLabel(application.created_at)}</span><span>{application.contactRequest?.status === 'pending' ? 'The poster is interested and has requested a connection.' : application.contactRequest?.status === 'declined' ? 'You declined the poster’s connection request.' : application.contactRequest?.status === 'expired' ? 'The connection request expired.' : application.status === 'submitted' ? 'Waiting for the poster to review your application.' : application.status === 'viewed' ? 'The poster has viewed your application.' : application.status === 'shortlisted' ? 'The poster has shortlisted your application.' : application.status === 'awaiting_response' ? 'The poster would like to discuss next steps.' : application.status === 'connected' ? 'You are connected.' : application.status === 'declined' ? 'The poster declined this application.' : application.status === 'withdrawn' ? 'You withdrew this application.' : ''}</span></div>
          {application.contactRequest?.status === 'pending' && application.contactRequest.recipient_id === userId && <div className="connection-response-actions"><span>The poster wants to connect about this job. Accept to share the contact details you enabled in Settings.</span><div><button type="button" className="post-button" disabled={connectionBusyId !== null} onClick={() => void respondToConnection(application.contactRequest!.id,true)}>{connectionBusyId === application.contactRequest.id ? 'Saving…' : 'Accept'}</button><button type="button" className="application-decline" disabled={connectionBusyId !== null} onClick={() => void respondToConnection(application.contactRequest!.id,false)}>Decline</button></div></div>}
          {application.contactRequest?.status === 'pending' && application.contactRequest.requester_id === userId && <p className="connection-inline-note">Waiting for the creator to accept or decline your connection request.</p>}
          {application.contactRequest?.status === 'accepted' && !application.contactRequest.disconnected_at && <ConnectionDetails request={application.contactRequest} currentUserId={userId} peerId={application.contactRequest.requester_id} onDisconnected={refreshConnections}/>}
          {application.contactRequest?.status === 'accepted' && application.contactRequest.disconnected_at && <p className="connection-inline-note">This connection has been disconnected.</p>}
          {application.contactRequest?.status === 'declined' && <p className="connection-inline-note">You declined this connection request.</p>}
          {application.contactRequest?.status === 'expired' && <p className="connection-inline-note">This connection request expired.</p>}
        </article>)}{sentHasMore && <div className="applications-pagination"><span>Showing {sentItems.length} of {sentCount}</span><button type="button" className="outline-button" disabled={loadingMoreSent} onClick={() => void loadSentApplications(true, true)}>{loadingMoreSent ? 'Loading…' : 'Load more'}</button></div>}</div>}
    </div> : busy ? <div className="empty-results">Loading applications…</div> : jobs.length === 0 ? <div className="applications-empty"><BriefcaseBusiness size={25}/><strong>You haven't posted a job yet.</strong><span>Applications to your listings will appear here.</span></div> : <>
      <div className="applications-toolbar"><label htmlFor="applications-job-filter">Filter by listing</label><ListingFilter value={filter} onChange={value => { setFilter(value); void load(false, false, value) }} jobs={jobs}/><span>{receivedCount} {receivedCount === 1 ? 'application' : 'applications'}</span></div>
      {filtered.length === 0 ? <div className="applications-empty"><BriefcaseBusiness size={25}/><strong>No applications yet.</strong><span>When someone applies to one of your listings, you'll see it here.</span></div> :
        <div className="applications-list">{filtered.map(application => <article className={selectedId === application.id ? 'application-review-card selected' : 'application-review-card'} key={application.id}>
          <button className="application-review-open" onClick={() => void openApplication(application)}>
            <div className="application-review-person">{application.applicant?.avatar_url ? <img src={application.applicant.avatar_url} alt=""/> : <span>{(application.applicant?.display_name || 'U').slice(0,1).toUpperCase()}</span>}
              <div><strong>{application.applicant?.display_name || 'IMVU member'}</strong><small>@{application.applicant?.imvu_username || 'username'}</small></div>
            </div>
            <div className="application-review-job"><strong>{application.job.title}</strong><small>{dateLabel(application.created_at)}</small></div>
            <span className={'application-status status-' + application.status}>{application.contactRequest?.status === 'pending' ? 'Interested' : statusLabels[application.status] ?? application.status}</span>
            <ArrowUpRight size={16}/>
          </button>
          {selectedId === application.id && <div className="application-review-detail">
            <div className="application-introduction"><p>{application.introduction}</p></div>
            {application.images.length > 0 && <div className="application-subsection"><h3><ImageIcon size={15}/> Work samples</h3><div className="application-image-gallery">{application.images.map(image => <button type="button" className="application-image-preview" key={image.id} onClick={() => { setLightboxImages(application.images); setLightboxIndex(application.images.findIndex(item => item.id === image.id)); setLightboxMotion('next') }}><img src={image.url} alt="Work sample"/></button>)}</div><small>Private images · temporary access links</small></div>}
            {application.links.length > 0 && <div className="application-subsection"><h3>Portfolio & external links</h3><div className="application-link-list">{application.links.map(link => <a href={link.url} target="_blank" rel="noreferrer" key={link.id}>{link.label || (link.link_type === 'portfolio' ? 'Portfolio' : 'External link')} <ExternalLink size={13}/></a>)}</div></div>}
            <div className="application-review-actions">
              {application.status !== 'withdrawn' && <button className="outline-button" onClick={() => onMessageApplication(application.id)}><MessageCircle size={15}/> Message applicant</button>}
              <button type="button" className="outline-button" onClick={() => onReportApplication(application.id)}>Report application</button>
              {['submitted','viewed','shortlisted','awaiting_response'].includes(application.status) && <button className="application-decline" disabled={updating} onClick={() => void changeStatus(application,'declined')}>Decline</button>}
              {['submitted','viewed','shortlisted','awaiting_response'].includes(application.status) && (!application.contactRequest || ['declined','expired','cancelled'].includes(application.contactRequest.status)) && <button className="post-button" disabled={connectionBusyId !== null} onClick={() => void requestConnection(application)}>{connectionBusyId === application.id ? 'Sending…' : 'Interested'}</button>}
            </div>
            {application.contactRequest?.status === 'pending' && <p className="connection-inline-note">Connection request sent. Waiting for the creator to respond.</p>}
            {application.contactRequest?.status === 'accepted' && !application.contactRequest.disconnected_at && <ConnectionDetails request={application.contactRequest} currentUserId={userId} peerId={application.contactRequest.recipient_id} onDisconnected={refreshConnections}/>}
            {application.contactRequest?.status === 'accepted' && application.contactRequest.disconnected_at && <p className="connection-inline-note">This connection has been disconnected.</p>}
            <p className="application-review-note">VUDesk only introduces you. Discuss scope, timing and payment directly, and verify details independently.</p>
          </div>}
        </article>)}</div>}{receivedHasMore && <div className="applications-pagination"><span>Showing {items.length} of {receivedCount}</span><button type="button" className="outline-button" disabled={loadingMoreReceived} onClick={() => void load(true, true)}>{loadingMoreReceived ? 'Loading…' : 'Load more'}</button></div>}
    </>}
    {lightboxImage && <div className="application-image-lightbox" role="dialog" aria-modal="true" aria-label="Work sample preview" onClick={closeLightbox} onTouchStart={event => { touchStartX.current = event.touches[0]?.clientX ?? null }} onTouchEnd={event => { if (touchStartX.current === null) return; const delta = event.changedTouches[0].clientX - touchStartX.current; if (Math.abs(delta) > 45) { moveLightbox(delta < 0 ? 1 : -1); event.preventDefault(); event.stopPropagation() } touchStartX.current = null }}>
      <button type="button" className="application-image-lightbox-close" aria-label="Close image" onClick={event => { event.stopPropagation(); closeLightbox() }}><X size={20}/></button>
      {lightboxIndex > 0 && <button type="button" className="application-image-lightbox-nav previous" aria-label="Previous image" onClick={event => { event.stopPropagation(); moveLightbox(-1) }}><ArrowLeft size={20}/></button>}
      {lightboxIndex < lightboxImages.length - 1 && <button type="button" className="application-image-lightbox-nav next" aria-label="Next image" onClick={event => { event.stopPropagation(); moveLightbox(1) }}><ArrowRight size={20}/></button>}
      <img key={lightboxImage.id} className={`application-lightbox-image slide-${lightboxMotion}`} src={lightboxImage.url} alt="Work sample" onClick={event => event.stopPropagation()}/>
    </div>}
  </section>
}