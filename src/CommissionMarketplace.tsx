import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Plus, RefreshCw, Search, Send, MessageCircle, X } from 'lucide-react'
import { supabase } from './lib/supabase'
import { signProfileAvatars } from './lib/profileMedia'
import ThemedSelect from './ThemedSelect'

type FormQuestion = { id: string; label: string; type: 'short' | 'long'; required: boolean }
type Listing = {
  id: string; creator_id: string; title: string; description: string; category: string
  pricing_type: 'fixed' | 'starting_at' | 'quote'; price: number | null; currency: string
  turnaround_days: number | null; status: 'draft' | 'published' | 'paused' | 'archived'; form_questions: FormQuestion[]
  created_at: string; updated_at: string
}
type Request = {
  id: string; listing_id: string; creator_id: string; client_id: string; message: string
  budget: number | null; currency: string; status: 'submitted' | 'accepted' | 'declined' | 'withdrawn'
  response_note: string | null; linked_commission_id: string | null; created_at: string; answers: Record<string, string>
}
type Person = { id: string; display_name: string | null; imvu_username: string | null; avatar_url: string | null }
const categories = [
  ['clothing_fashion','Clothing & fashion'],['accessories','Accessories'],['rooms_furniture','Rooms & furniture'],
  ['textures_materials','Textures & materials'],['avatars_appearance','Avatars & appearance'],
  ['graphics_branding','Graphics & branding'],['animation_poses','Animation & poses'],['technical_other','Other creative work'],
]
const currencies = ['USD','NGN','EUR','GBP','CAD','AUD','IMVU_CREDITS','OTHER']
const money = (value: number | null, currency: string) => {
  if (value == null) return 'Quote required'
  if (currency === 'IMVU_CREDITS') return `${Number(value).toLocaleString()} IMVU Credits`
  if (currency === 'OTHER') return `${Number(value).toLocaleString()} (other currency)`
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value)) }
  catch { return `${value} ${currency}` }
}
const personName = (person?: Person) => person?.display_name || person?.imvu_username || 'VUDesk member'
const requestStatusLabel = (status: Request['status']) => ({ submitted: 'Awaiting creator', accepted: 'Accepted', declined: 'Declined', withdrawn: 'Withdrawn' })[status]
const requestStatusHelp = (status: Request['status']) => ({
  submitted: 'The creator has not made a decision yet. You can withdraw this request while it is pending.',
  accepted: 'The creator accepted. Open the conversation to agree on the scope, delivery and payment directly.',
  declined: 'The creator declined this request. No commission or payment was created.',
  withdrawn: 'You withdrew this request before it was accepted. You can submit a new one later.',
})[status]
const blankListing = { title: '', description: '', category: 'technical_other', pricing_type: 'quote', price: '', currency: 'USD', turnaround_days: '', status: 'published' as Listing['status'], form_questions: [] as FormQuestion[] }

export default function CommissionMarketplace({ userId, onMessage, onSignIn }: { userId: string | null; onMessage: (commissionId: string) => void; onSignIn: () => void }) {
  const [listings, setListings] = useState<Listing[]>([])
  const [requests, setRequests] = useState<Request[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [tab, setTab] = useState<'browse' | 'listings' | 'requests'>('browse')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [listingOpen, setListingOpen] = useState(false)
  const [editingListing, setEditingListing] = useState<Listing | null>(null)
  const [requesting, setRequesting] = useState<Listing | null>(null)
  const [listingForm, setListingForm] = useState(blankListing)
  const [requestForm, setRequestForm] = useState({ message: '', budget: '', currency: 'USD', answers: {} as Record<string, string> })
  const [responseDrafts, setResponseDrafts] = useState<Record<string, string>>({})
  const [listingSearch, setListingSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')

  useEffect(() => {
    if (!listingOpen && !requesting) return
    const previousBodyOverflow = document.body.style.overflow
    const previousHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousHtmlOverflow
    }
  }, [listingOpen, requesting])

  const load = useCallback(async () => {
    if (!supabase) { setError('VUDesk is not connected to its database.'); setLoading(false); return }
    setLoading(true); setError('')
    const listingQuery = supabase.from('commission_listings')
      .select('id,creator_id,title,description,category,pricing_type,price,currency,turnaround_days,status,form_questions,created_at,updated_at')
      .order('created_at', { ascending: false }).order('id', { ascending: true }).limit(100)
    const requestQuery = userId
      ? supabase.from('commission_requests')
        .select('id,listing_id,creator_id,client_id,message,budget,currency,status,response_note,linked_commission_id,created_at,answers')
        .order('created_at', { ascending: false }).order('id', { ascending: true }).limit(100)
      : Promise.resolve({ data: [], error: null } as any)
    const [listingResult, requestResult] = await Promise.all([listingQuery, requestQuery])
    const loadErrors = [listingResult.error, requestResult.error].filter(Boolean)
    if (loadErrors.length) {
      setError(loadErrors.map(item => item?.message).join(' '))
      setLoading(false)
      return
    }
    const listingRows = (listingResult.data ?? []) as Listing[]
    const requestRows = (requestResult.data ?? []) as Request[]
    const referencedListingIds = Array.from(new Set(requestRows.map(row => row.listing_id)))
    const missingListingIds = referencedListingIds.filter(id => !listingRows.some(row => row.id === id))
    let relatedListings: Listing[] = []
    if (missingListingIds.length) {
      const { data: relatedRows, error: relatedError } = await supabase.from('commission_listings')
        .select('id,creator_id,title,description,category,pricing_type,price,currency,turnaround_days,status,form_questions,created_at,updated_at').in('id', missingListingIds)
      if (relatedError) setError(relatedError.message)
      relatedListings = (relatedRows ?? []) as Listing[]
    }
    const allListingRows = [...listingRows, ...relatedListings]
    setListings(allListingRows); setRequests(requestRows)
    const ids = Array.from(new Set([...allListingRows.map(row => row.creator_id), ...requestRows.flatMap(row => [row.creator_id, row.client_id])]))
    if (ids.length) {
      const { data: profileRows, error: peopleError } = await supabase.from('profiles').select('id,display_name,imvu_username,avatar_url').in('id', ids)
      if (peopleError) setError(peopleError.message)
      setPeople(await signProfileAvatars((profileRows ?? []) as Person[]))
    } else setPeople([])
    setLoading(false)
  }, [userId])

  useEffect(() => { void load() }, [load])
  const peopleById = useMemo(() => new Map(people.map(person => [person.id, person])), [people])
  const listingsById = useMemo(() => new Map(listings.map(listing => [listing.id, listing])), [listings])
  const myListings = listings.filter(item => item.creator_id === userId)
  const visibleListings = listings.filter(item => item.status === 'published' && item.creator_id !== userId
    && (categoryFilter === 'all' || item.category === categoryFilter)
    && (!listingSearch.trim() || `${item.title} ${item.description} ${item.category}`.toLowerCase().includes(listingSearch.trim().toLowerCase())))
  const myRequests = requests.filter(item => item.client_id === userId)
  const incomingRequests = requests.filter(item => item.creator_id === userId)

  async function saveListing(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !userId) return
    const price = listingForm.price.trim() ? Number(listingForm.price) : null
    if (listingForm.pricing_type !== 'quote' && (price == null || !Number.isFinite(price) || price < 0)) {
      setError('Enter a valid price, or choose Quote required.'); return
    }
    const turnaround = listingForm.turnaround_days.trim() ? Number(listingForm.turnaround_days) : null
    if (listingForm.title.trim().length < 1 || listingForm.title.trim().length > 120 || listingForm.description.trim().length < 30 || listingForm.description.trim().length > 5000) {
      setError('Use a title of up to 120 characters and a description between 30 and 5,000 characters.'); return
    }
    if (turnaround != null && (!Number.isInteger(turnaround) || turnaround < 1 || turnaround > 365)) { setError('Turnaround must be between 1 and 365 days.'); return }
    if (listingForm.form_questions.length > 8 || listingForm.form_questions.some(question => !question.label.trim() || question.label.trim().length > 120)) { setError('Add up to 8 questions, each with a label of 1–120 characters.'); return }
    setSaving(true); setError(''); setNotice('')
    const values = {
      title: listingForm.title.trim(), description: listingForm.description.trim(), category: listingForm.category,
      pricing_type: listingForm.pricing_type, price: listingForm.pricing_type === 'quote' ? null : price,
      currency: listingForm.currency, turnaround_days: turnaround, status: listingForm.status, form_questions: listingForm.form_questions,
    }
    const result = editingListing
      ? await supabase.from('commission_listings').update(values).eq('id', editingListing.id).eq('creator_id', userId).select('*').single()
      : await supabase.from('commission_listings').insert({ ...values, creator_id: userId }).select('*').single()
    setSaving(false)
    if (result.error || !result.data) { setError(result.error?.message ?? 'Could not save this listing.'); return }
    const saved = result.data as Listing
    setListings(current => editingListing ? current.map(row => row.id === saved.id ? saved : row) : [saved, ...current])
    setListingForm(blankListing); setEditingListing(null); setListingOpen(false); setTab('listings')
    setNotice(editingListing ? 'Your commission listing was updated.' : 'Your commission listing is now public.')
  }


  function addFormQuestion() {
    if (listingForm.form_questions.length >= 8) return
    setListingForm(current => ({ ...current, form_questions: [...current.form_questions, { id: crypto.randomUUID(), label: '', type: 'short', required: true }] }))
  }
  function updateFormQuestion(id: string, patch: Partial<FormQuestion>) {
    setListingForm(current => ({ ...current, form_questions: current.form_questions.map(question => question.id === id ? { ...question, ...patch } : question) }))
  }
  function removeFormQuestion(id: string) {
    setListingForm(current => ({ ...current, form_questions: current.form_questions.filter(question => question.id !== id) }))
  }

  async function submitRequest(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !userId || !requesting) return
    const budget = requestForm.budget.trim() ? Number(requestForm.budget) : null
    if (budget != null && (!Number.isFinite(budget) || budget < 0)) { setError('Enter a valid budget.'); return }
    for (const question of requesting.form_questions ?? []) {
      if (question.required && !requestForm.answers[question.id]?.trim()) { setError(`Answer the required question: ${question.label}`); return }
      if ((requestForm.answers[question.id] ?? '').length > 2000) { setError('Each answer must be 2,000 characters or fewer.'); return }
    }
    setSaving(true); setError(''); setNotice('')
    const { data, error: submitError } = await supabase.from('commission_requests').insert({
      listing_id: requesting.id, creator_id: requesting.creator_id, client_id: userId,
      message: requestForm.message.trim(), budget, currency: requestForm.currency, answers: requestForm.answers,
    }).select('*').single()
    setSaving(false)
    if (submitError || !data) { setError(submitError?.code === '23505' ? 'You already have an open request for this listing.' : submitError?.message ?? 'Could not send your request.'); return }
    setRequests(current => [data as Request, ...current]); setRequesting(null); setRequestForm({ message: '', budget: '', currency: 'USD', answers: {} })
    setNotice('Request sent. The creator can accept or decline it; no payment has been made.')
  }

  async function respond(request: Request, decision: 'accepted' | 'declined') {
    if (!supabase) return
    setSaving(true); setError(''); setNotice('')
    const { data, error: responseError } = await supabase.rpc('respond_to_commission_request', {
      p_request_id: request.id, p_decision: decision, p_response_note: responseDrafts[request.id]?.trim() || null,
    })
    setSaving(false)
    if (responseError) { setError(responseError.message); return }
    setRequests(current => current.map(row => row.id === request.id ? { ...row, status: decision, response_note: responseDrafts[request.id]?.trim() || null, linked_commission_id: data ? String(data) : null } : row))
    if (decision === 'accepted' && data) setNotice('Request accepted and a shared commission was created. You can now open its conversation.')
    else setNotice('Request declined.')
  }

  async function withdrawRequest(request: Request) {
    if (!supabase) return
    setSaving(true); setError(''); setNotice('')
    const { error: withdrawError } = await supabase.rpc('withdraw_commission_request', { p_request_id: request.id })
    setSaving(false)
    if (withdrawError) { setError(withdrawError.message); return }
    setRequests(current => current.map(row => row.id === request.id ? { ...row, status: 'withdrawn' } : row))
    setNotice('Request withdrawn. You can submit another request to this listing later.')
  }

  async function changeListingStatus(listing: Listing, status: Listing['status']) {
    if (!supabase || listing.creator_id !== userId) return
    setSaving(true); setError('')
    const { data, error: updateError } = await supabase.from('commission_listings').update({ status }).eq('id', listing.id).eq('creator_id', userId).select('*').maybeSingle()
    setSaving(false)
    if (updateError) { setError(updateError.message); return }
    if (!data) { setError('This listing could not be updated. Refresh the page and try again.'); return }
    setListings(current => current.map(row => row.id === listing.id ? data as Listing : row))
    setNotice(status === 'published' ? 'Your listing is now visible on the commission board.' : status === 'draft' ? 'Your listing was saved as a draft.' : status === 'paused' ? 'Your listing is paused and hidden from the board.' : 'Your listing was archived. Existing requests remain available.')
  }

  const priceLabel = (item: Listing) => item.pricing_type === 'quote' ? 'Quote required' : item.pricing_type === 'starting_at' ? `From ${money(item.price, item.currency)}` : money(item.price, item.currency)

  return <section className="commission-marketplace">
    <div className="commission-heading"><div><h1>Commission Board</h1><p>Browse creator services or publish what you offer. Project agreements and payments stay between both people.</p></div><div className="commission-heading-actions"><button className="commission-secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button>{userId && <button className="post-button" onClick={() => { setEditingListing(null); setListingForm(blankListing); setListingOpen(true); setError('') }}><Plus size={16}/> List a service</button>}</div></div>
    <div className="commission-market-tabs">
      <button className={tab === 'browse' ? 'commission-tab-button landing-secondary active' : 'commission-tab-button landing-secondary'} onClick={() => setTab('browse')}>Browse services</button>
      {userId && <button className={tab === 'requests' ? 'commission-tab-button landing-secondary active' : 'commission-tab-button landing-secondary'} onClick={() => setTab('requests')}>My requests{incomingRequests.filter(row => row.status === 'submitted').length > 0 && <span>{incomingRequests.filter(row => row.status === 'submitted').length}</span>}</button>}
      {userId && <button className={tab === 'listings' ? 'commission-tab-button landing-secondary active' : 'commission-tab-button landing-secondary'} onClick={() => setTab('listings')}>My listings</button>}
    </div>
    {error && <div className="commission-alert commission-error" role="alert">{error}</div>}
    {notice && <div className="commission-alert commission-notice" role="status">{notice}</div>}
    {loading ? <div className="commission-empty">Loading commission listings…</div> : tab === 'browse' ? (
      <>
        <div className="commission-market-filters">
          <label className="commission-search">
            <Search size={20} aria-hidden="true"/>
            <input type="search" value={listingSearch} onChange={event => setListingSearch(event.target.value)} placeholder="Search services…" aria-label="Search commission services"/>
          </label>
          <ThemedSelect value={categoryFilter} onChange={setCategoryFilter} ariaLabel="Filter by category" options={[{value:'all',label:'All categories'},...categories.map(([value,label]) => ({value,label}))]}/>
        </div>
        {visibleListings.length > 0 ? (
          <div className="commission-market-grid">
            {visibleListings.map(item => (
              <article className="commission-market-card" key={item.id}>
                <div className="commission-market-card-top">
                  <span>{categories.find(([value]) => value === item.category)?.[1] ?? 'Creative work'}</span>
                  <strong>{priceLabel(item)}</strong>
                </div>
                <h2>{item.title}</h2>
                <p>{item.description}</p>
                <div className="commission-market-creator">
                  <span>{personName(peopleById.get(item.creator_id))}</span>
                  {peopleById.get(item.creator_id)?.imvu_username && <small>@{peopleById.get(item.creator_id)?.imvu_username}</small>}
                </div>
                <div className="commission-market-card-foot">
                  <span>{item.turnaround_days ? `Typical turnaround: ${item.turnaround_days} days` : 'Turnaround agreed directly'}</span>
                  {userId ? (
                    <button className="post-button" onClick={() => { setRequesting(item); setRequestForm({ message: '', budget: '', currency: 'USD', answers: {} }); setError('') }}>Request commission <ArrowUpRight size={15}/></button>
                  ) : (
                    <button className="commission-secondary" onClick={onSignIn}>Sign in to request</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="commission-empty">
            <strong>{listingSearch || categoryFilter !== 'all' ? 'No matching services' : 'No published services yet'}</strong>
            <span>{listingSearch || categoryFilter !== 'all' ? 'Try a different search or category.' : 'When creators publish commission listings, they will appear here.'}</span>
          </div>
        )}
      </>
    ) : tab === 'listings' ? myListings.length ? <div className="commission-market-list">{myListings.map(item => <article className="commission-market-list-row" key={item.id}><div><strong>{item.title}</strong><span>{priceLabel(item)} · {item.status}</span><button type="button" className="commission-secondary" onClick={() => { setEditingListing(item); setListingForm({ title: item.title, description: item.description, category: item.category, pricing_type: item.pricing_type, price: item.price == null ? '' : String(item.price), currency: item.currency, turnaround_days: item.turnaround_days == null ? '' : String(item.turnaround_days), status: item.status, form_questions: item.form_questions ?? [] }); setListingOpen(true); setError('') }}>Edit listing</button></div><ThemedSelect value={item.status} disabled={saving} onChange={value => void changeListingStatus(item, value as Listing['status'])} options={[{value:'draft',label:'Draft'},{value:'published',label:'Published'},{value:'paused',label:'Paused'},{value:'archived',label:'Archived'}]}/></article>)}</div> : <div className="commission-empty"><strong>You haven't listed a service</strong><span>Publish a service so clients can find and request your work.</span><button className="post-button" onClick={() => setListingOpen(true)}><Plus size={15}/> List a service</button></div>
    : <div className="commission-market-requests">
      {incomingRequests.length > 0 && <><h2>Requests for your services</h2>{incomingRequests.map(item => <article className="commission-request-card" key={item.id}><div className="commission-request-top"><strong>{personName(peopleById.get(item.client_id))}</strong><span className={"commission-request-status status-" + item.status}>{requestStatusLabel(item.status)}</span></div><div className="commission-request-service"><span>Service</span><strong>{listingsById.get(item.listing_id)?.title ?? "Listing details unavailable"}</strong>{listingsById.get(item.listing_id) && listingsById.get(item.listing_id)?.status !== "published" && <small>This listing is {listingsById.get(item.listing_id)?.status}. Existing requests can still be answered.</small>}</div><p>{item.message}</p>{Object.entries(item.answers ?? {}).filter(([, answer]) => answer?.trim()).map(([questionId, answer]) => <div className="commission-request-answer" key={questionId}><strong>{listingsById.get(item.listing_id)?.form_questions?.find(question => question.id === questionId)?.label ?? 'Additional detail'}</strong><p>{answer}</p></div>)}<p className="commission-request-status-help">{requestStatusHelp(item.status)}</p><div className="commission-request-meta"><span>{item.budget == null ? 'Budget not specified' : money(item.budget, item.currency)}</span><time>{new Date(item.created_at).toLocaleDateString()}</time></div>{item.response_note && <p className="commission-muted">{item.response_note}</p>}{item.status === 'submitted' && <><label className="commission-response-note">Response note <span>Optional · Up to 2,000 characters</span><textarea rows={3} maxLength={2000} value={responseDrafts[item.id] ?? ''} onChange={event => setResponseDrafts(current => ({ ...current, [item.id]: event.target.value }))} placeholder="Add a short note about your decision or next steps."/></label><div className="commission-request-actions"><button className="commission-secondary" disabled={saving} onClick={() => void respond(item,'declined')}>Decline</button><button className="post-button" disabled={saving} onClick={() => void respond(item,'accepted')}>Accept request <ArrowUpRight size={15}/></button></div></>}{item.linked_commission_id && <button className="commission-secondary" onClick={() => onMessage(item.linked_commission_id!)}><MessageCircle size={15}/> Open conversation</button>}{item.status === 'accepted' && !item.linked_commission_id && <div className="commission-request-link-warning">This request was accepted, but its conversation link is missing. Refresh the page before taking further action.</div>}</article>)}</>}
      <h2>Your requests</h2>{myRequests.length ? myRequests.map(item => <article className="commission-request-card" key={item.id}><div className="commission-request-top"><strong>{personName(peopleById.get(item.creator_id))}</strong><span className={"commission-request-status status-" + item.status}>{requestStatusLabel(item.status)}</span></div><div className="commission-request-service"><span>Service</span><strong>{listingsById.get(item.listing_id)?.title ?? "Listing details unavailable"}</strong></div><p>{item.message}</p>{Object.entries(item.answers ?? {}).filter(([, answer]) => answer?.trim()).map(([questionId, answer]) => <div className="commission-request-answer" key={questionId}><strong>{listingsById.get(item.listing_id)?.form_questions?.find(question => question.id === questionId)?.label ?? 'Additional detail'}</strong><p>{answer}</p></div>)}<p className="commission-request-status-help">{requestStatusHelp(item.status)}</p><div className="commission-request-meta"><span>{item.budget == null ? 'Budget not specified' : money(item.budget, item.currency)}</span><time>{new Date(item.created_at).toLocaleDateString()}</time></div>{item.response_note && <p className="commission-muted">{item.response_note}</p>}{item.status === 'submitted' && <button className="commission-secondary" disabled={saving} onClick={() => void withdrawRequest(item)}>Withdraw request</button>}{item.linked_commission_id && <button className="commission-secondary" onClick={() => onMessage(item.linked_commission_id!)}><MessageCircle size={15}/> Open conversation</button>}{item.status === 'accepted' && !item.linked_commission_id && <div className="commission-request-link-warning">This request was accepted, but its conversation link is missing. Refresh the page before taking further action.</div>}</article>) : <div className="commission-empty"><strong>No requests sent yet</strong><span>Requests you send to creators will appear here.</span></div>}
    </div>}
    {listingOpen && <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !saving) { setListingOpen(false); setEditingListing(null) } }}><section className="commission-modal commission-listing-modal" role="dialog" aria-modal="true" aria-labelledby="commission-listing-title"><div className="commission-modal-head"><div><span className="commission-modal-kicker">YOUR CREATOR PROFILE</span><h2 id="commission-listing-title">{editingListing ? 'Edit commission service' : 'List a commission service'}</h2><p>Set the scope and terms clients will see before they contact you.</p></div><button className="detail-close" onClick={() => { setListingOpen(false); setEditingListing(null) }} aria-label="Close"><X size={18}/></button></div><form id="commission-listing-form" onSubmit={event => void saveListing(event)}><label className="commission-listing-title-field">Service title<input required maxLength={120} value={listingForm.title} onChange={event => setListingForm(current => ({...current,title:event.target.value}))} placeholder="e.g. Custom IMVU clothing"/></label><label className="commission-listing-description-field">What do you offer?<textarea required minLength={30} maxLength={5000} rows={5} value={listingForm.description} onChange={event => setListingForm(current => ({...current,description:event.target.value}))} placeholder="Describe deliverables, requirements and what clients should provide."/></label><div className="commission-form-grid"><label>Category<ThemedSelect value={listingForm.category} onChange={value => setListingForm(current => ({...current,category:value}))} options={categories.map(([value,label]) => ({value,label}))}/></label><label>Pricing<ThemedSelect value={listingForm.pricing_type} onChange={value => setListingForm(current => ({...current,pricing_type:value as Listing['pricing_type']}))} options={[{value:'quote',label:'Quote required'},{value:'starting_at',label:'Starting at'},{value:'fixed',label:'Fixed price'}]}/></label>{listingForm.pricing_type !== 'quote' && <><label>Price<input type="number" min="0" step="0.01" required value={listingForm.price} onChange={event => setListingForm(current => ({...current,price:event.target.value}))}/></label><label>Currency<ThemedSelect value={listingForm.currency} onChange={value => setListingForm(current => ({...current,currency:value}))} options={currencies.map(value => ({value,label:value}))}/></label></>}<label>Typical turnaround (days)<input type="number" min="1" max="365" value={listingForm.turnaround_days} onChange={event => setListingForm(current => ({...current,turnaround_days:event.target.value}))} placeholder="Optional"/></label><label>Listing visibility<ThemedSelect value={listingForm.status} onChange={value => setListingForm(current => ({...current,status:value as Listing['status']}))} options={[{value:'draft',label:'Draft — only you can see it'},{value:'published',label:'Published — visible on the board'},{value:'paused',label:'Paused — hidden from the board'},{value:'archived',label:'Archived — no longer offered'}]}/></label>
        <div className="commission-form-builder">
          <div className="commission-form-builder-head"><div><strong>Request form questions</strong><span>Ask clients for details specific to this service. Up to 8 questions.</span></div><button type="button" className="commission-secondary" onClick={addFormQuestion} disabled={listingForm.form_questions.length >= 8}><Plus size={14}/> Add question</button></div>
          {listingForm.form_questions.map((question, index) => <div className="commission-form-question" key={question.id}>
            <div className="commission-form-question-head"><strong>Question {index + 1}</strong><button type="button" onClick={() => removeFormQuestion(question.id)}>Remove</button></div>
            <input aria-label={`Question ${index + 1}`} maxLength={120} value={question.label} onChange={event => updateFormQuestion(question.id, { label: event.target.value })} placeholder="e.g. What clothing style are you looking for?"/>
            <div className="commission-form-question-options"><label>Answer type<ThemedSelect value={question.type} onChange={value => updateFormQuestion(question.id, { type: value as FormQuestion['type'] })} options={[{value:'short',label:'Short answer'},{value:'long',label:'Long answer'}]}/></label><label className="commission-form-required"><input type="checkbox" checked={question.required} onChange={event => updateFormQuestion(question.id, { required: event.target.checked })}/> Required</label></div>
          </div>)}
          {!listingForm.form_questions.length && <p className="commission-muted">No extra questions. Clients will answer the standard project-details prompt.</p>}
        </div>
</div></form><div className="commission-modal-actions"><button type="button" className="commission-secondary" onClick={() => { setListingOpen(false); setEditingListing(null) }}>Cancel</button><button type="submit" form="commission-listing-form" className="post-button" disabled={saving}>{saving ? 'Saving…' : editingListing ? 'Save changes' : listingForm.status === 'draft' ? 'Save draft' : listingForm.status === 'published' ? 'Publish listing' : 'Save listing'} <ArrowUpRight size={15}/></button></div></section></div>}
    {requesting && <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setRequesting(null) }}><section className="commission-modal" role="dialog" aria-modal="true"><div className="commission-modal-head"><h2>Request {requesting.title}</h2><button className="detail-close" onClick={() => setRequesting(null)} aria-label="Close"><X size={18}/></button></div><form id="commission-request-form" onSubmit={event => void submitRequest(event)}><p className="commission-muted">Tell the creator what you need. A request is not an agreement or payment.</p><label>Project details <span>50–3,000 characters</span><textarea required minLength={50} maxLength={3000} rows={6} value={requestForm.message} onChange={event => setRequestForm(current => ({...current,message:event.target.value}))} placeholder="Describe the work, references, deliverables and any important requirements."/></label>
        {(requesting.form_questions ?? []).map(question => <label className="commission-request-custom-field" key={question.id}>{question.label}{question.required && <span>Required</span>}{question.type === 'long' ? <textarea required={question.required} maxLength={2000} rows={4} value={requestForm.answers[question.id] ?? ''} onChange={event => setRequestForm(current => ({ ...current, answers: { ...current.answers, [question.id]: event.target.value } }))}/> : <input required={question.required} maxLength={2000} value={requestForm.answers[question.id] ?? ''} onChange={event => setRequestForm(current => ({ ...current, answers: { ...current.answers, [question.id]: event.target.value } }))}/>}</label>)}
<div className="commission-form-grid"><label>Your budget (optional)<input type="number" min="0" step="0.01" value={requestForm.budget} onChange={event => setRequestForm(current => ({...current,budget:event.target.value}))}/></label><label>Currency<ThemedSelect value={requestForm.currency} onChange={value => setRequestForm(current => ({...current,currency:value}))} options={currencies.map(value => ({value,label:value}))}/></label></div></form><div className="commission-modal-actions"><button type="button" className="commission-secondary" onClick={() => setRequesting(null)}>Cancel</button><button type="submit" form="commission-request-form" className="post-button" disabled={saving}>{saving ? 'Sending…' : 'Send request'} <Send size={15}/></button></div></section></div>}
  </section>
}
