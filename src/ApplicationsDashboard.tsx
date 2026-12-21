import { useEffect, useRef, useState } from 'react'
import { supabase } from './lib/supabase'
import { signProfileAvatars } from './lib/profileMedia'
import { ArrowLeft, ArrowRight, ChevronDown, BriefcaseBusiness, ExternalLink, Image as ImageIcon, RefreshCw, X, MessageCircle } from 'lucide-react'
import ThemedSelect from './ThemedSelect'
import DefaultAvatar from './DefaultAvatar'

type PostedJob = { id: string; title: string; category: string; status: string; created_at: string }
type Application = { id: string; job_id: string; applicant_id: string; introduction: string; status: string; created_at: string }
type Applicant = { id: string; display_name: string | null; imvu_username: string | null; avatar_url: string | null }
type LinkRow = { id: string; application_id: string; link_type: string; url: string; label: string | null }
type MediaRow = { id: string; application_id: string; file_name: string; storage_path: string }
type ReviewItem = Application & { applicant: Applicant | null; job: PostedJob; links: LinkRow[]; images: { id: string; file_name: string; url: string }[] }
type SentReviewItem = Application & { job: PostedJob | null; poster: Applicant | null }

const statusLabels: Record<string, string> = {
  submitted: 'Submitted', viewed: 'Viewed', shortlisted: 'Shortlisted',
  awaiting_response: 'Awaiting response',
  declined: 'Declined', withdrawn: 'Withdrawn',
}
const dateLabel = (value: string) => new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
function ListingFilter({ value, onChange, jobs }: { value: string; onChange: (value: string) => void; jobs: PostedJob[] }) {
  const options = [{ value: 'all', label: 'All your listings' }, ...jobs.map(job => ({ value: job.id, label: job.title }))]
  return <div className="applications-listing-filter"><ThemedSelect triggerId="applications-job-filter" value={value} onChange={onChange} options={options} ariaLabel="Filter by listing"/></div>
}

export default function ApplicationsDashboard({ userId, selectedApplicationId, onMessageApplication, onReportApplication }: { userId: string; selectedApplicationId?: string | null; onMessageApplication: (applicationId: string) => void; onReportApplication: (applicationId: string) => void }) {
  const [items, setItems] = useState<ReviewItem[]>([])
  const [sentItems, setSentItems] = useState<SentReviewItem[]>([])
  const [sentBusy, setSentBusy] = useState(true)
  const [receivedCount, setReceivedCount] = useState(0)
  const [sentCount, setSentCount] = useState(0)
  const [receivedPage, setReceivedPage] = useState(0)
  const [sentPage, setSentPage] = useState(0)
  const [receivedHasMore, setReceivedHasMore] = useState(false)
  const [sentHasMore, setSentHasMore] = useState(false)
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null)
  const [confirmDeclineId, setConfirmDeclineId] = useState<string | null>(null)
  const [statusNotice, setStatusNotice] = useState('')
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null)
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
  const [lightboxImages, setLightboxImages] = useState<{ id: string; url: string; file_name: string }[]>([])
  const [lightboxIndex, setLightboxIndex] = useState(0)
  const [lightboxMotion, setLightboxMotion] = useState<'next' | 'previous'>('next')
  const touchStartX = useRef<number | null>(null)
  const lightboxImage = lightboxImages[lightboxIndex] ?? null
  const closeLightbox = () => { setLightboxImages([]); setLightboxIndex(0) }
  const moveLightbox = (direction: number) => { setLightboxMotion(direction > 0 ? 'next' : 'previous'); setLightboxIndex(index => Math.max(0, Math.min(lightboxImages.length - 1, index + direction))) }

  async function load(silent = false, page = 0, listingFilter = filter) {
    const requestId = ++receivedLoadRequestRef.current
    if (!silent) setBusy(true)
    if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
    setError('')
    let applicationQuery = supabase.from('job_applications')
      .select('id,job_id,applicant_id,introduction,status,created_at,jobs!inner(id)', { count: 'exact' })
      .eq('jobs.poster_id', userId)
    if (listingFilter !== 'all') applicationQuery = applicationQuery.eq('job_id', listingFilter)
    applicationQuery = applicationQuery.order('created_at', { ascending: false }).order('id', { ascending: true })
    const offset = page * pageSize
    const [jobsResult, applicationsResult] = await Promise.all([
      supabase.from('jobs')
        .select('id,title,category,status,created_at').eq('poster_id', userId).order('created_at', { ascending: false }),
      applicationQuery.range(offset, offset + pageSize - 1),
    ])
    if (requestId !== receivedLoadRequestRef.current) return
    if (jobsResult.error) { setError(jobsResult.error.message); setBusy(false); return }
    if (applicationsResult.error) { setError(applicationsResult.error.message); setBusy(false); return }
    const postedJobs = (jobsResult.data ?? []) as PostedJob[]
    setJobs(postedJobs)
    const applicationRows = applicationsResult.data
    const count = applicationsResult.count ?? 0
    const lastPage = Math.max(0, Math.ceil(count / pageSize) - 1)
    if (page > lastPage) {
      setReceivedPage(lastPage)
      void load(false, lastPage, listingFilter)
      return
    }
    if (!postedJobs.length) setReceivedPage(0)
    if (!postedJobs.length || !applicationRows?.length) {
      setItems([])
      setReceivedCount(count)
      setReceivedHasMore(false)
      setBusy(false)
      return
    }
    setReceivedCount(count)
    setReceivedHasMore(offset + (applicationRows ?? []).length < (count ?? 0))
    const applications = (applicationRows ?? []) as Application[]
    if (!applications.length) { setItems([]); setBusy(false); return }
    const applicationIds = applications.map(application => application.id)
    const applicantIds = [...new Set(applications.map(application => application.applicant_id))]
    const [peopleResult, linksResult, mediaResult] = await Promise.all([
      supabase.from('profiles').select('id,display_name,imvu_username,avatar_url').in('id', applicantIds),
      supabase.from('job_application_links').select('id,application_id,link_type,url,label').in('application_id', applicationIds),
      supabase.from('job_application_media').select('id,application_id,file_name,storage_path').in('application_id', applicationIds),
    ])
    if (requestId !== receivedLoadRequestRef.current) return
    const relatedError = peopleResult.error || linksResult.error || mediaResult.error
    if (relatedError) { setError(relatedError.message); setBusy(false); return }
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
    const pageItems = applications.flatMap(application => {
      const job = jobsById.get(application.job_id)
      return job ? [{ ...application, job, applicant: peopleById.get(application.applicant_id) ?? null, links: linksByApplication.get(application.id) ?? [], images: (mediaByApplication.get(application.id) ?? []).filter(image => image.url) }] : []
    })
    setItems(pageItems)
    setBusy(false)
  }

  async function withdrawApplication(application: SentReviewItem) {
    if (!supabase || withdrawingId || !['submitted', 'viewed', 'shortlisted', 'awaiting_response'].includes(application.status)) return
    setWithdrawingId(application.id)
    setError('')
    const { data, error: withdrawError } = await supabase.from('job_applications')
      .update({ status: 'withdrawn' })
      .eq('id', application.id)
      .eq('applicant_id', userId)
      .select('id,status')
      .maybeSingle()
    if (withdrawError || !data) {
      setError(withdrawError?.message ?? 'This application could not be withdrawn. Refresh and try again.')
    } else {
      setSentItems(current => current.map(item => item.id === application.id ? { ...item, status: 'withdrawn' } : item))
      setConfirmWithdrawId(null)
    }
    setWithdrawingId(null)
  }

  async function loadSentApplications(silent = false, page = 0) {
    const requestId = ++sentLoadRequestRef.current
    if (!silent) setSentBusy(true)
    if (!supabase) { setSentBusy(false); return }
    const offset = page * pageSize
    const { data, error: sentError, count } = await supabase.from('job_applications')
      .select('id,job_id,applicant_id,introduction,status,created_at', { count: 'exact' })
      .eq('applicant_id', userId).order('created_at', { ascending: false }).order('id', { ascending: true }).range(offset, offset + pageSize - 1)
    if (requestId !== sentLoadRequestRef.current) return
    if (sentError) { setError(sentError.message); setSentBusy(false); return }
    const total = count ?? 0
    const lastPage = Math.max(0, Math.ceil(total / pageSize) - 1)
    if (page > lastPage) {
      setSentPage(lastPage)
      void loadSentApplications(false, lastPage)
      return
    }
    setSentCount(total)
    setSentHasMore(offset + (data ?? []).length < total)
    const applications = (data ?? []) as Application[]
    if (!applications.length) { setSentItems([]); setSentBusy(false); return }
    const jobIds = [...new Set(applications.map(application => application.job_id))]
    const jobsResult = await supabase.from('jobs').select('id,title,category,status,created_at,poster_id').in('id', jobIds)
    if (requestId !== sentLoadRequestRef.current) return
    if (jobsResult.error) { setError(jobsResult.error.message); setSentBusy(false); return }
    const jobRows = (jobsResult.data ?? []) as (PostedJob & { poster_id: string })[]
    const posterIds = [...new Set(jobRows.map(job => job.poster_id))]
    const peopleResult = await (
      posterIds.length
        ? supabase.from('profiles').select('id,display_name,imvu_username,avatar_url').in('id', posterIds)
        : Promise.resolve({ data: [], error: null })
    )
    if (requestId !== sentLoadRequestRef.current) return
    const relatedError = peopleResult.error
    if (relatedError) { setError(relatedError.message); setSentBusy(false); return }
    const jobsById = new Map(jobRows.map(job => [job.id, job]))
    const signedPeople = await signProfileAvatars((peopleResult.data ?? []) as Applicant[])
    if (requestId !== sentLoadRequestRef.current) return
    const peopleById = new Map(signedPeople.map(person => [person.id, person]))
    const pageItems = applications.map(application => {
      const job = jobsById.get(application.job_id) ?? null
      return { ...application, job, poster: job ? peopleById.get(job.poster_id) ?? null : null }
    })
    setSentItems(pageItems)
    setSentBusy(false)
  }

  useEffect(() => { void load(false, 0); void loadSentApplications(false, 0) }, [userId])

  // Private Storage signed URLs expire. Re-sign work samples and avatars when
  // the user returns to this tab instead of leaving stale images in an open page.
  useEffect(() => {
    const refreshVisiblePage = () => {
      if (document.visibilityState !== 'visible') return
      void load(true, receivedPage, filter)
      void loadSentApplications(true, sentPage)
    }
    document.addEventListener('visibilitychange', refreshVisiblePage)
    return () => document.removeEventListener('visibilitychange', refreshVisiblePage)
  }, [userId, receivedPage, sentPage, filter])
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
    const allowed = (
      (application.status === 'submitted' && ['viewed', 'shortlisted', 'awaiting_response', 'declined'].includes(status)) ||
      (application.status === 'viewed' && ['shortlisted', 'awaiting_response', 'declined'].includes(status)) ||
      (application.status === 'shortlisted' && ['awaiting_response', 'declined'].includes(status)) ||
      (application.status === 'awaiting_response' && status === 'declined')
    )
    if (!allowed) return
    setUpdating(true); setError(''); setStatusNotice('')
    const { data, error: updateError } = await supabase.from('job_applications')
      .update({ status })
      .eq('id', application.id)
      .eq('status', application.status)
      .select('id,status')
      .maybeSingle()
    if (updateError) {
      setError(updateError.message)
    } else if (!data) {
      setError('This application changed elsewhere. The latest status has been refreshed.')
      void load(true, receivedPage, filter)
    } else {
      setItems(current => current.map(item => item.id === application.id ? { ...item, status } : item))
      setConfirmDeclineId(null)
      setStatusNotice(status === 'declined' ? 'Application declined.' : 'Applicant marked as interested.')
    }
    setUpdating(false)
  }

  async function openApplication(application: ReviewItem) {
    setSelectedId(application.id)
    if (application.status !== 'submitted' || !supabase) return
    const { data, error: updateError } = await supabase.from('job_applications')
      .update({ status: 'viewed' })
      .eq('id', application.id)
      .eq('status', 'submitted')
      .select('id,status')
      .maybeSingle()
    if (updateError) {
      setError(updateError.message)
    } else if (data) {
      setItems(current => current.map(item => item.id === application.id ? { ...item, status: 'viewed' } : item))
    } else {
      void load(true, receivedPage, filter)
    }
  }

  return <section className="applications-page">
    <div className="applications-heading">
      <div><h1>Applications</h1><p>{view === 'received' ? 'Review people who have applied to your jobs.' : 'Track the applications you have sent.'}</p></div>
      <button className="outline-button applications-refresh" onClick={() => { if (view === 'received') void load(false, receivedPage); else void loadSentApplications(false, sentPage) }} disabled={view === 'received' ? busy : sentBusy}><RefreshCw size={15}/> Refresh</button>
    </div>
    <div className="applications-view-tabs" role="tablist" aria-label="Application type">
      <button type="button" role="tab" aria-selected={view === 'received'} className={view === 'received' ? 'active' : ''} onClick={() => setView('received')}>Received <span>{receivedCount}</span></button>
      <button type="button" role="tab" aria-selected={view === 'sent'} className={view === 'sent' ? 'active' : ''} onClick={() => setView('sent')}>Sent <span>{sentCount}</span></button>
    </div>
    {error && <p className="form-error applications-error">{error}</p>}
    {statusNotice && <p className="application-status-notice" role="status">{statusNotice}</p>}
    {view === 'sent' ? <div className="sent-applications-panel">
      {sentBusy ? <div className="empty-results">Loading your applications…</div> : sentItems.length === 0 ? <div className="applications-empty"><BriefcaseBusiness size={25}/><strong>You haven't applied to a job yet.</strong><span>Applications you send will appear here, along with their latest status.</span></div> :
        <div className="sent-applications-list">{sentItems.map(application => <article className="sent-application-card" key={application.id}>
          <div className="sent-application-main">
            <div><span className="sent-application-category">{application.job?.category ? application.job.category.replace(/_/g, ' ') : 'Job application'}</span><h3>{application.job?.title ?? 'Listing unavailable'}</h3><p>To {application.poster?.display_name || 'IMVU member'}{application.poster?.imvu_username ? <span> · @{application.poster.imvu_username}</span> : null}</p></div>
            <span className={'application-status status-' + application.status}>{statusLabels[application.status] ?? application.status}</span>
          </div>
          <div className="sent-application-footer"><span>Sent {dateLabel(application.created_at)}</span><span>{application.status === 'submitted' ? 'Waiting for the poster to review your application.' : application.status === 'viewed' ? 'The poster has viewed your application.' : application.status === 'shortlisted' ? 'The poster has shortlisted your application.' : application.status === 'awaiting_response' ? 'The poster is interested and would like to discuss next steps.' : application.status === 'declined' ? 'The poster declined this application.' : application.status === 'withdrawn' ? 'You withdrew this application.' : ''}</span></div>
          {application.status !== 'withdrawn' && <div className="application-review-actions"><button type="button" className="outline-button" onClick={() => onMessageApplication(application.id)}><MessageCircle size={15}/> Message poster</button>{['submitted','viewed','shortlisted','awaiting_response'].includes(application.status) && (confirmWithdrawId === application.id ? <><button type="button" className="outline-button" disabled={withdrawingId === application.id} onClick={() => setConfirmWithdrawId(null)}>Keep application</button><button type="button" className="application-decline" disabled={withdrawingId !== null} onClick={() => void withdrawApplication(application)}>{withdrawingId === application.id ? 'Withdrawing…' : 'Confirm withdrawal'}</button></> : <button type="button" className="outline-button" disabled={withdrawingId !== null} onClick={() => setConfirmWithdrawId(application.id)}>Withdraw application</button>)}</div>}
        </article>)}{sentCount > pageSize && <div className="applications-pagination"><span>Page {sentPage + 1} of {Math.ceil(sentCount / pageSize)} · {sentCount} applications</span><div><button type="button" className="outline-button" disabled={sentBusy || sentPage === 0} onClick={() => { const nextPage = sentPage - 1; setSentPage(nextPage); void loadSentApplications(false, nextPage) }}>Previous</button><button type="button" className="outline-button" disabled={sentBusy || !sentHasMore} onClick={() => { const nextPage = sentPage + 1; setSentPage(nextPage); void loadSentApplications(false, nextPage) }}>Next</button></div></div>}</div>}
    </div> : busy ? <div className="empty-results">Loading applications…</div> : jobs.length === 0 ? <div className="applications-empty"><BriefcaseBusiness size={25}/><strong>You haven't posted a job yet.</strong><span>Applications to your listings will appear here.</span></div> : <>
      <div className="applications-toolbar"><label htmlFor="applications-job-filter">Filter by listing</label><ListingFilter value={filter} onChange={value => { setFilter(value); setReceivedPage(0); void load(false, 0, value) }} jobs={jobs}/><span>{receivedCount} {receivedCount === 1 ? 'application' : 'applications'}</span></div>
      {filtered.length === 0 ? <div className="applications-empty"><BriefcaseBusiness size={25}/><strong>No applications yet.</strong><span>When someone applies to one of your listings, you'll see it here.</span></div> :
        <div className="applications-list">{filtered.map(application => <article className={selectedId === application.id ? 'application-review-card selected' : 'application-review-card'} key={application.id}>
          <button type="button" className="application-review-open" aria-expanded={selectedId === application.id} onClick={() => {
            setConfirmDeclineId(null)
            setStatusNotice('')
            if (selectedId === application.id) setSelectedId(null)
            else void openApplication(application)
          }}>
            <div className="application-review-person">{application.applicant?.avatar_url ? <img src={application.applicant.avatar_url} alt=""/> : <span><DefaultAvatar seed={application.applicant?.id ?? application.applicant_id}/></span>}
              <div><strong>{application.applicant?.display_name || 'IMVU member'}</strong><small>@{application.applicant?.imvu_username || 'username'}</small></div>
            </div>
            <div className="application-review-job"><strong>{application.job.title}</strong><small>{dateLabel(application.created_at)}</small></div>
            <span className={'application-status status-' + application.status}>{statusLabels[application.status] ?? application.status}</span>
            <ChevronDown className="application-expand-icon" size={20}/>
          </button>
          {selectedId === application.id && <div className="application-review-detail">
            <div className="application-introduction"><h3>Cover letter</h3><p>{application.introduction}</p></div>
            {application.images.length > 0 && <div className="application-subsection"><h3><ImageIcon size={15}/> Work samples</h3><div className="application-image-gallery">{application.images.map(image => <button type="button" className="application-image-preview" key={image.id} onClick={() => { setLightboxImages(application.images); setLightboxIndex(application.images.findIndex(item => item.id === image.id)); setLightboxMotion('next') }}><img src={image.url} alt="Work sample"/></button>)}</div><small>Private images · temporary access links</small></div>}
            {application.links.length > 0 && <div className="application-subsection"><h3>Portfolio & external links</h3><div className="application-link-list">{application.links.map(link => <a href={link.url} target="_blank" rel="noreferrer" key={link.id}>{link.label || (link.link_type === 'portfolio' ? 'Portfolio' : 'External link')} <ExternalLink size={13}/></a>)}</div></div>}
            <div className="application-review-actions">
              {application.status !== 'withdrawn' && <button className="outline-button" onClick={() => onMessageApplication(application.id)}><MessageCircle size={15}/> Message applicant</button>}
              <button type="button" className="outline-button" onClick={() => onReportApplication(application.id)}>Report application</button>
              {['submitted','viewed','shortlisted','awaiting_response'].includes(application.status) && <button type="button" className="application-decline" disabled={updating} onClick={() => setConfirmDeclineId(application.id)}>Decline</button>}
              {['submitted','viewed','shortlisted'].includes(application.status) && <button type="button" className="post-button" disabled={updating} onClick={() => void changeStatus(application,'awaiting_response')}>Mark interested</button>}
            </div>
            {confirmDeclineId === application.id && <div className="application-decline-confirm">
              <p>Decline this application? The applicant will see the updated status.</p>
              <div><button type="button" className="outline-button" disabled={updating} onClick={() => setConfirmDeclineId(null)}>Keep application</button>
                <button type="button" className="application-decline" disabled={updating} onClick={() => void changeStatus(application, 'declined')}>{updating ? 'Declining…' : 'Confirm decline'}</button></div>
            </div>}

            <p className="application-review-note">VUDesk only introduces you. Discuss scope, timing and payment directly, and verify details independently.</p>
          </div>}
        </article>)}</div>}{receivedCount > pageSize && <div className="applications-pagination"><span>Page {receivedPage + 1} of {Math.ceil(receivedCount / pageSize)} · {receivedCount} applications</span><div><button type="button" className="outline-button" disabled={busy || receivedPage === 0} onClick={() => { const nextPage = receivedPage - 1; setReceivedPage(nextPage); void load(false, nextPage) }}>Previous</button><button type="button" className="outline-button" disabled={busy || !receivedHasMore} onClick={() => { const nextPage = receivedPage + 1; setReceivedPage(nextPage); void load(false, nextPage) }}>Next</button></div></div>}
    </>}
    {lightboxImage && <div className="application-image-lightbox" role="dialog" aria-modal="true" aria-label="Work sample preview" onClick={closeLightbox} onTouchStart={event => { touchStartX.current = event.touches[0]?.clientX ?? null }} onTouchEnd={event => { if (touchStartX.current === null) return; const delta = event.changedTouches[0].clientX - touchStartX.current; if (Math.abs(delta) > 45) { moveLightbox(delta < 0 ? 1 : -1); event.preventDefault(); event.stopPropagation() } touchStartX.current = null }}>
      <button type="button" className="application-image-lightbox-close" aria-label="Close image" onClick={event => { event.stopPropagation(); closeLightbox() }}><X size={20}/></button>
      {lightboxIndex > 0 && <button type="button" className="application-image-lightbox-nav previous" aria-label="Previous image" onClick={event => { event.stopPropagation(); moveLightbox(-1) }}><ArrowLeft size={20}/></button>}
      {lightboxIndex < lightboxImages.length - 1 && <button type="button" className="application-image-lightbox-nav next" aria-label="Next image" onClick={event => { event.stopPropagation(); moveLightbox(1) }}><ArrowRight size={20}/></button>}
      <img key={lightboxImage.id} className={`application-lightbox-image slide-${lightboxMotion}`} src={lightboxImage.url} alt="Work sample" onClick={event => event.stopPropagation()}/>
    </div>}
  </section>
}
