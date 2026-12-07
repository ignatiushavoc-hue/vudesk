import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import AuthScreen from './AuthScreen'
import { supabase } from './lib/supabase'
import { ArrowUpRight, Search, SlidersHorizontal, BriefcaseBusiness, Plus, X, ChevronLeft, ChevronRight, Clock3, Bookmark, LogOut, UserRound } from 'lucide-react'

type Job = {
  id: string; poster_id: string; title: string; category: string; job_type: string
  description: string; requirements: string | null; skills: string[]; budget_type: string
  budget_min: number | null; budget_max: number | null; budget_currency: string | null
  positions_count: number; status: string; published_at: string | null; created_at: string
}
type Profile = {
  id: string; display_name: string | null; imvu_username: string | null
  avatar_url: string | null; bio: string | null; specialties: string[] | null
  services: string[] | null; availability: string; profile_visibility: string
}
const categories = [
  ['all', 'All categories'], ['clothing_fashion', 'Clothing & fashion'], ['accessories', 'Accessories'],
  ['rooms_furniture', 'Rooms & furniture'], ['textures_materials', 'Textures & materials'],
  ['avatars_appearance', 'Avatars & appearance'], ['graphics_branding', 'Graphics & branding'],
  ['animation_poses', 'Animation & poses'], ['technical_other', 'Technical & other'],
]
const categoryName = (key: string) => categories.find(([value]) => value === key)?.[1] ?? 'Other'
const shortDate = (value: string | null) => value ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Recently'
const currencySymbol = (value: string | null) => {
  const raw = (value ?? '').trim()
  const key = raw.toLowerCase().replace(/[^a-z0-9]/g, '')
  const symbols: Record<string, string> = {
    usd: '$', us: '$', dollar: '$', dollars: '$', us dollar: '$', usdollar: '$', usdollars: '$',
    ngn: '₦', naira: '₦', nairas: '₦', nigerian naira: '₦', nigeriannaira: '₦',
    eur: '€', euro: '€', euros: '€',
    gbp: '£', pound: '£', pounds: '£', britishpound: '£', poundsterling: '£',
    cad: 'C$', canadadollar: 'C$', canadiandollar: 'C$', canadiandollars: 'C$',
    aud: 'A$', australiandollar: 'A$', australiandollars: 'A$',
    zar: 'R', rand: 'R', southafricanrand: 'R',
    inr: '₹', rupee: '₹', rupees: '₹', indianrupee: '₹',
    jpy: '¥', yen: '¥', japanese yen: '¥', japaneseyen: '¥',
    cny: '¥', yuan: '¥', chinese yuan: '¥', chineseyuan: '¥',
    kes: 'KSh', kenyan shilling: 'KSh', kenyanshilling: 'KSh',
    ghs: '₵', cedi: '₵', ghanaian cedi: '₵', ghanaiancedi: '₵',
    brl: 'R$', real: 'R$', brazilianreal: 'R$',
    chf: 'CHF', swissfranc: 'CHF',
    mxn: 'MX$', mexicanpeso: 'MX$',
    imvucredits: 'IMVU Credits', imvucredit: 'IMVU Credits',
  }
  if (symbols[key]) return symbols[key]
  if (raw === '$' || raw === '₦' || raw === '€' || raw === '£' || raw === '₹' || raw === '¥' || raw === '₵') return raw
  return raw || ''
}
const formatAmount = (value: number | null) => {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return null
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(amount)
}
const money = (job: Job) => {
  if (job.budget_type === 'negotiable') return 'Negotiable'
  if (job.budget_type === 'not_specified') return 'Budget not specified'
  const symbol = currencySymbol(job.budget_currency)
  const minimum = formatAmount(job.budget_min)
  const maximum = formatAmount(job.budget_max)
  if (job.budget_type === 'range') {
    if (!minimum && !maximum) return 'Budget not specified'
    const suffix = symbol === 'IMVU Credits' ? ' Credits' : ''
    const prefix = symbol && symbol !== 'IMVU Credits' ? symbol : ''
    return minimum && maximum
      ? `${prefix}${minimum} – ${prefix}${maximum}${suffix}`
      : `${prefix}${minimum || maximum}${suffix}`
  }
  if (!minimum) return 'Budget not specified'
  return symbol === 'IMVU Credits' ? `${minimum} IMVU Credits` : `${symbol}${minimum}`
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [page, setPage] = useState<'jobs' | 'talent' | 'how'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [profileMenu, setProfileMenu] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [saved, setSaved] = useState<string[]>([])
  const pageSize = 10

  // Lock the document behind every modal while preserving the page's scroll position.
  useEffect(() => {
    const modalOpen = Boolean(selectedJob || profileEditOpen || postOpen || applyOpen)
    if (!modalOpen) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, profileEditOpen, postOpen, applyOpen])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setChecking(false) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: queryError } = await supabase.from('jobs')
        .select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(100)
      if (!alive) return
      if (queryError) { setError(queryError.message); setJobs([]); setProfiles([]); setLoading(false); return }
      const rows = (data ?? []) as Job[]
      setJobs(rows)
      const { data: people } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
        .eq('profile_visibility', 'public').limit(200)
      if (alive) setProfiles((people ?? []) as Profile[])
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setSaved([]); return }
    supabase.from('saved_jobs').select('job_id').eq('user_id', session.user.id)
      .then(({ data }) => setSaved((data ?? []).map((row: { job_id: string }) => row.job_id)))
  }, [session])

  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true); setProfileMenu(false) }
  async function toggleSave(job: Job) {
    if (!session) { openAuth(); return }
    if (!supabase) return
    const isSaved = saved.includes(job.id)
    const result = isSaved
      ? await supabase.from('saved_jobs').delete().eq('user_id', session.user.id).eq('job_id', job.id)
      : await supabase.from('saved_jobs').insert({ user_id: session.user.id, job_id: job.id })
    if (!result.error) setSaved(current => isSaved ? current.filter(id => id !== job.id) : [...current, job.id])
  }

  if (checking) return <div className="site-loading">Loading VUDesk…</div>
  if (authOpen) return <AuthScreen onAuthenticated={() => setAuthOpen(false)} initialMode={authMode} onBack={() => setAuthOpen(false)} />

  return <div className="site-shell">
    <header className="site-header">
      <a className="wordmark" href="#" aria-label="VUDesk home" onClick={e => { e.preventDefault(); setPage('jobs'); setSearch('') }}><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === 'jobs' ? 'active' : ''} onClick={() => { setPage('jobs'); setPageNumber(1) }}>Find Jobs</button>
        <button className={page === 'talent' ? 'active' : ''} onClick={() => { setPage('talent'); setPageNumber(1) }}>Talent</button>
        <button className={page === 'how' ? 'active' : ''} onClick={() => setPage('how')}>How It Works</button>
      </nav>
      <div className="header-actions">
        <button className="post-button" onClick={() => session ? setPostOpen(true) : openAuth()}><Plus size={16}/> Post a Job</button>
        {session ? <div className="account-wrap">
          <button className="account-button" onClick={() => setProfileMenu(v => !v)} aria-label="Account menu"><UserRound size={17}/></button>
          {profileMenu && <div className="account-menu"><span>{session.user.email}</span><button onClick={() => { setProfileEditOpen(true); setProfileMenu(false) }}><UserRound size={15}/> Edit profile</button><button onClick={() => { void supabase?.auth.signOut(); setProfileMenu(false) }}><LogOut size={15}/> Sign out</button></div>}
        </div> : <button className="sign-in-button" onClick={() => openAuth('login')}>Sign in</button>}
      </div>
    </header>

    <main className="site-main">
      <section className="page-intro">
        <div><div className="overline">THE IMVU CREATIVE JOB BOARD</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : page === 'talent' ? 'Find the right creative.' : 'A better way to find creative work.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : page === 'talent' ? 'Discover IMVU creators, explore their work and find the right person for your project.' : 'VUDesk brings IMVU clients and creative talent together through clear job listings and direct introductions.'}</p>
        </div>
        <div className="intro-stat"><strong>{page === 'jobs' ? filteredJobs.length : page === 'talent' ? talent.length : '3'}</strong><span>{page === 'jobs' ? 'open opportunities' : page === 'talent' ? 'public profiles' : 'simple steps'}</span></div>
      </section>

      {page !== 'how' && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <div className="filter-row">
          <label><SlidersHorizontal size={15}/><ThemedSelect value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
          <label><ThemedSelect value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
        </div>}
      </section>}

      {page === 'how' ? <section className="how-page">
        <div className="how-intro"><span className="overline">HOW VUDESK WORKS</span><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find talent</h3><p>Apply with a short introduction, or explore public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Connect by mutual consent</h3><p>When a job poster is interested, both people can choose to exchange contact details. Discuss the project independently.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Explore talent</button></div>
      </section> : page === 'jobs' ? <section className="results-section">
        <div className="results-heading"><div><h2>Featured job postings</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results">Loading opportunities…</div> : error ? <div className="empty-results error-state">{error}</div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span>{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong>{money(job)}</strong><span>{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><span className="view-details">View details <ArrowUpRight size={13}/></span><button className={saved.includes(job.id) ? 'save-button saved' : 'save-button'} onClick={() => void toggleSave(job)} aria-label="Save job"><Bookmark size={16}/></button></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
      </section> : <section className="results-section">
        <div className="results-heading"><div><h2>Creator directory</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results">Loading creators…</div> : <div className="talent-list">{talent.map(person => <article className="talent-row" key={person.id}>
          <div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div>
          <div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div>
          <div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div>
        </article>)}</div>}
      </section>}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Explore talent</h2><span>Discover IMVU creatives</span></div><button className="text-link" onClick={() => setPage('talent')}>View all talent</button></div><div className="talent-list">{talent.slice(0,5).map(person => <article className="talent-row" key={person.id}><div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div><div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div><div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div></article>)}</div></section>}
      <footer className="site-footer"><span>VUDesk is an independent platform and is not affiliated with IMVU.</span><span>Find the work. Find the talent.</span></footer>
    </main>

    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail" role="dialog" aria-modal="true">
        <button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close"><X size={18}/></button>
        <div className="overline">{categoryName(selectedJob.category)}</div>
        <h2>{selectedJob.title}</h2>
        <p className="detail-poster">Posted by {profileMap.get(selectedJob.poster_id)?.display_name || 'IMVU member'} · @{profileMap.get(selectedJob.poster_id)?.imvu_username || 'username'}</p>
        <div className="detail-budget">{money(selectedJob)} <span>· {selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</span></div>
        <div className="detail-copy">{selectedJob.description}</div>
        {selectedJob.skills?.length > 0 && <div className="detail-requirements"><h3>Skills</h3><div className="skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-requirements"><h3>Additional requirements</h3><p>{selectedJob.requirements}</p></div>}
        <div className="detail-actions"><button className="post-button" onClick={() => { if (!session) openAuth(); else setApplyOpen(true) }}>Apply for this job <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => void toggleSave(selectedJob)}><Bookmark size={15}/> Save job</button></div>
        <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
      </section>
    </div>}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false); setProfileMenu(false) }} onSaved={profile => { setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setProfileEditOpen(false); setProfileMenu(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id}/>}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
  </div>
}


function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState({ display_name: '', imvu_username: '', avatar_url: '', banner_url: '', bio: '', specialties: '', services: '', availability: 'available', profile_visibility: 'public' })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, banner_url, bio, specialties, services, availability, profile_visibility')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setForm({
        display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
        avatar_url: data.avatar_url ?? '', banner_url: data.banner_url ?? '', bio: data.bio ?? '',
        specialties: (data.specialties ?? []).join(', '), services: (data.services ?? []).join(', '),
        availability: data.availability ?? 'available', profile_visibility: data.profile_visibility ?? 'public',
      })
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  async function uploadProfileImage(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading(kind)
    setError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', `${data.publicUrl}?v=${Date.now()}`)
    setUploading(null)
  }

  async function removeProfileImage(kind: 'avatar' | 'banner') {
    if (!supabase) return
    const path = `${userId}/${kind}`
    const { error: removeError } = await supabase.storage.from('profile-media').remove([path])
    if (removeError) { setError(removeError.message); return }
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', '')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const list = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))].slice(0, 20)
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null, banner_url: form.banner_url.trim() || null,
      bio: form.bio.trim() || null, specialties: list(form.specialties), services: list(form.services),
      availability: form.availability, profile_visibility: form.profile_visibility,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSaved(data as Profile)
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><div className="overline">YOUR PUBLIC PRESENCE</div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile picture</span>
          <div className="profile-media-control">
            <div className="profile-media-preview avatar-preview">{form.avatar_url ? <img src={form.avatar_url} alt="Profile preview"/> : <UserRound size={22}/>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'avatar' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('avatar', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('avatar')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile banner <span className="optional">Optional</span></span>
          <div className="profile-media-control">
            <div className="profile-media-preview banner-preview">{form.banner_url ? <img src={form.banner_url} alt="Banner preview"/> : <span>No banner selected</span>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'banner' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('banner', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.banner_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('banner')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Separate with commas, up to 20</span><input value={form.specialties} onChange={event => set('specialties', event.target.value)} placeholder="Clothing textures, room design, graphics"/></label>
        <label>Services <span className="optional">Separate with commas, up to 20</span><input value={form.services} onChange={event => set('services', event.target.value)} placeholder="Custom outfits, product previews, commissions"/></label>
        <div className="form-two">
          <label>Availability<ThemedSelect value={form.availability} onChange={value => set('availability', value)} options={[{value:'available',label:'Available'},{value:'limited',label:'Limited availability'},{value:'unavailable',label:'Unavailable'}]}/></label>
          <label>Profile visibility<ThemedSelect value={form.profile_visibility} onChange={value => set('profile_visibility', value)} options={[{value:'public',label:'Public in talent directory'},{value:'hidden',label:'Hidden from directory'}]}/></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function ThemedSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)?.label ?? value
  return <div className="themed-select">
    <button type="button" className={open ? "themed-select-trigger open" : "themed-select-trigger"} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? "select-chevron expanded" : "select-chevron"}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "themed-select-option selected" : "themed-select-option"} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

function PostJobModal({ onClose, onCreated, userId }: { onClose: () => void; onCreated: (job: Job) => void; userId: string }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, job_type: 'one_off', description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const { data, error: insertError } = await supabase.from('jobs').insert(payload).select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').single()
    if (insertError) { setError(insertError.message); setBusy(false); return }
    onCreated(data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><div className="overline">CREATE A LISTING</div><h2>Post a job</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish listing'} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
      availability_date: availability || null,
    })
    if (submitError) { setError(submitError.message); setBusy(false); return }
    onSubmitted()
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true">
      <div className="modal-top"><div><div className="overline">JOB APPLICATION</div><h2>{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
      <p className="apply-hint">Introduce yourself and explain why you're a good fit. Your VUDesk profile will be included automatically.</p>
      <form onSubmit={submit}>
        <label>Introduction <span className="optional">50–1,000 characters</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} minLength={50} maxLength={1000} rows={7} required placeholder="Tell the poster about your relevant experience, skills and approach."/></label>
        <label>Availability / possible start date <span className="optional">Optional</span><input type="date" value={availability} onChange={event => setAvailability(event.target.value)}/></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Only you and the job poster can see your application.</p><button className="post-button" disabled={busy || introduction.trim().length < 50}>{busy ? 'Submitting…' : 'Submit application'} <ArrowUpRight size={16}/></button></div>
      </form>
    </section>
  </div>
}
, US$: '

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [page, setPage] = useState<'jobs' | 'talent' | 'how'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [profileMenu, setProfileMenu] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [saved, setSaved] = useState<string[]>([])
  const pageSize = 10

  // Lock the document behind every modal while preserving the page's scroll position.
  useEffect(() => {
    const modalOpen = Boolean(selectedJob || profileEditOpen || postOpen || applyOpen)
    if (!modalOpen) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, profileEditOpen, postOpen, applyOpen])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setChecking(false) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: queryError } = await supabase.from('jobs')
        .select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_max, budget_currency, positions_count, status, published_at, created_at')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(100)
      if (!alive) return
      if (queryError) { setError(queryError.message); setJobs([]); setProfiles([]); setLoading(false); return }
      const rows = (data ?? []) as Job[]
      setJobs(rows)
      const { data: people } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
        .eq('profile_visibility', 'public').limit(200)
      if (alive) setProfiles((people ?? []) as Profile[])
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setSaved([]); return }
    supabase.from('saved_jobs').select('job_id').eq('user_id', session.user.id)
      .then(({ data }) => setSaved((data ?? []).map((row: { job_id: string }) => row.job_id)))
  }, [session])

  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true); setProfileMenu(false) }
  async function toggleSave(job: Job) {
    if (!session) { openAuth(); return }
    if (!supabase) return
    const isSaved = saved.includes(job.id)
    const result = isSaved
      ? await supabase.from('saved_jobs').delete().eq('user_id', session.user.id).eq('job_id', job.id)
      : await supabase.from('saved_jobs').insert({ user_id: session.user.id, job_id: job.id })
    if (!result.error) setSaved(current => isSaved ? current.filter(id => id !== job.id) : [...current, job.id])
  }

  if (checking) return <div className="site-loading">Loading VUDesk…</div>
  if (authOpen) return <AuthScreen onAuthenticated={() => setAuthOpen(false)} initialMode={authMode} onBack={() => setAuthOpen(false)} />

  return <div className="site-shell">
    <header className="site-header">
      <a className="wordmark" href="#" aria-label="VUDesk home" onClick={e => { e.preventDefault(); setPage('jobs'); setSearch('') }}><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === 'jobs' ? 'active' : ''} onClick={() => { setPage('jobs'); setPageNumber(1) }}>Find Jobs</button>
        <button className={page === 'talent' ? 'active' : ''} onClick={() => { setPage('talent'); setPageNumber(1) }}>Talent</button>
        <button className={page === 'how' ? 'active' : ''} onClick={() => setPage('how')}>How It Works</button>
      </nav>
      <div className="header-actions">
        <button className="post-button" onClick={() => session ? setPostOpen(true) : openAuth()}><Plus size={16}/> Post a Job</button>
        {session ? <div className="account-wrap">
          <button className="account-button" onClick={() => setProfileMenu(v => !v)} aria-label="Account menu"><UserRound size={17}/></button>
          {profileMenu && <div className="account-menu"><span>{session.user.email}</span><button onClick={() => { setProfileEditOpen(true); setProfileMenu(false) }}><UserRound size={15}/> Edit profile</button><button onClick={() => { void supabase?.auth.signOut(); setProfileMenu(false) }}><LogOut size={15}/> Sign out</button></div>}
        </div> : <button className="sign-in-button" onClick={() => openAuth('login')}>Sign in</button>}
      </div>
    </header>

    <main className="site-main">
      <section className="page-intro">
        <div><div className="overline">THE IMVU CREATIVE JOB BOARD</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : page === 'talent' ? 'Find the right creative.' : 'A better way to find creative work.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : page === 'talent' ? 'Discover IMVU creators, explore their work and find the right person for your project.' : 'VUDesk brings IMVU clients and creative talent together through clear job listings and direct introductions.'}</p>
        </div>
        <div className="intro-stat"><strong>{page === 'jobs' ? filteredJobs.length : page === 'talent' ? talent.length : '3'}</strong><span>{page === 'jobs' ? 'open opportunities' : page === 'talent' ? 'public profiles' : 'simple steps'}</span></div>
      </section>

      {page !== 'how' && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <div className="filter-row">
          <label><SlidersHorizontal size={15}/><ThemedSelect value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
          <label><ThemedSelect value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
        </div>}
      </section>}

      {page === 'how' ? <section className="how-page">
        <div className="how-intro"><span className="overline">HOW VUDESK WORKS</span><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find talent</h3><p>Apply with a short introduction, or explore public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Connect by mutual consent</h3><p>When a job poster is interested, both people can choose to exchange contact details. Discuss the project independently.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Explore talent</button></div>
      </section> : page === 'jobs' ? <section className="results-section">
        <div className="results-heading"><div><h2>Featured job postings</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results">Loading opportunities…</div> : error ? <div className="empty-results error-state">{error}</div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span>{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong>{money(job)}</strong><span>{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><button className={saved.includes(job.id) ? 'save-button saved' : 'save-button'} onClick={() => void toggleSave(job)} aria-label="Save job"><Bookmark size={16}/></button></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
      </section> : <section className="results-section">
        <div className="results-heading"><div><h2>Creator directory</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results">Loading creators…</div> : <div className="talent-list">{talent.map(person => <article className="talent-row" key={person.id}>
          <div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div>
          <div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div>
          <div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div>
        </article>)}</div>}
      </section>}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Explore talent</h2><span>Discover IMVU creatives</span></div><button className="text-link" onClick={() => setPage('talent')}>View all talent</button></div><div className="talent-list">{talent.slice(0,5).map(person => <article className="talent-row" key={person.id}><div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div><div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div><div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div></article>)}</div></section>}
      <footer className="site-footer"><span>VUDesk is an independent platform and is not affiliated with IMVU.</span><span>Find the work. Find the talent.</span></footer>
    </main>

    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail" role="dialog" aria-modal="true">
        <button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close"><X size={18}/></button>
        <div className="overline">{categoryName(selectedJob.category)}</div>
        <h2>{selectedJob.title}</h2>
        <p className="detail-poster">Posted by {profileMap.get(selectedJob.poster_id)?.display_name || 'IMVU member'} · @{profileMap.get(selectedJob.poster_id)?.imvu_username || 'username'}</p>
        <div className="detail-budget">{money(selectedJob)} <span>· {selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</span></div>
        <div className="detail-copy">{selectedJob.description}</div>
        {selectedJob.skills?.length > 0 && <div className="detail-requirements"><h3>Skills</h3><div className="skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-requirements"><h3>Additional requirements</h3><p>{selectedJob.requirements}</p></div>}
        <div className="detail-actions"><button className="post-button" onClick={() => { if (!session) openAuth(); else setApplyOpen(true) }}>Apply for this job <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => void toggleSave(selectedJob)}><Bookmark size={15}/> Save job</button></div>
        <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
      </section>
    </div>}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false); setProfileMenu(false) }} onSaved={profile => { setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setProfileEditOpen(false); setProfileMenu(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id}/>}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
  </div>
}


function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState({ display_name: '', imvu_username: '', avatar_url: '', banner_url: '', bio: '', specialties: '', services: '', availability: 'available', profile_visibility: 'public' })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, banner_url, bio, specialties, services, availability, profile_visibility')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setForm({
        display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
        avatar_url: data.avatar_url ?? '', banner_url: data.banner_url ?? '', bio: data.bio ?? '',
        specialties: (data.specialties ?? []).join(', '), services: (data.services ?? []).join(', '),
        availability: data.availability ?? 'available', profile_visibility: data.profile_visibility ?? 'public',
      })
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  async function uploadProfileImage(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading(kind)
    setError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', `${data.publicUrl}?v=${Date.now()}`)
    setUploading(null)
  }

  async function removeProfileImage(kind: 'avatar' | 'banner') {
    if (!supabase) return
    const path = `${userId}/${kind}`
    const { error: removeError } = await supabase.storage.from('profile-media').remove([path])
    if (removeError) { setError(removeError.message); return }
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', '')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const list = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))].slice(0, 20)
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null, banner_url: form.banner_url.trim() || null,
      bio: form.bio.trim() || null, specialties: list(form.specialties), services: list(form.services),
      availability: form.availability, profile_visibility: form.profile_visibility,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSaved(data as Profile)
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><div className="overline">YOUR PUBLIC PRESENCE</div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile picture</span>
          <div className="profile-media-control">
            <div className="profile-media-preview avatar-preview">{form.avatar_url ? <img src={form.avatar_url} alt="Profile preview"/> : <UserRound size={22}/>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'avatar' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('avatar', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('avatar')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile banner <span className="optional">Optional</span></span>
          <div className="profile-media-control">
            <div className="profile-media-preview banner-preview">{form.banner_url ? <img src={form.banner_url} alt="Banner preview"/> : <span>No banner selected</span>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'banner' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('banner', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.banner_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('banner')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Separate with commas, up to 20</span><input value={form.specialties} onChange={event => set('specialties', event.target.value)} placeholder="Clothing textures, room design, graphics"/></label>
        <label>Services <span className="optional">Separate with commas, up to 20</span><input value={form.services} onChange={event => set('services', event.target.value)} placeholder="Custom outfits, product previews, commissions"/></label>
        <div className="form-two">
          <label>Availability<ThemedSelect value={form.availability} onChange={value => set('availability', value)} options={[{value:'available',label:'Available'},{value:'limited',label:'Limited availability'},{value:'unavailable',label:'Unavailable'}]}/></label>
          <label>Profile visibility<ThemedSelect value={form.profile_visibility} onChange={value => set('profile_visibility', value)} options={[{value:'public',label:'Public in talent directory'},{value:'hidden',label:'Hidden from directory'}]}/></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function ThemedSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)?.label ?? value
  return <div className="themed-select">
    <button type="button" className={open ? "themed-select-trigger open" : "themed-select-trigger"} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? "select-chevron expanded" : "select-chevron"}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "themed-select-option selected" : "themed-select-option"} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

function PostJobModal({ onClose, onCreated, userId }: { onClose: () => void; onCreated: (job: Job) => void; userId: string }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, job_type: 'one_off', description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const { data, error: insertError } = await supabase.from('jobs').insert(payload).select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').single()
    if (insertError) { setError(insertError.message); setBusy(false); return }
    onCreated(data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><div className="overline">CREATE A LISTING</div><h2>Post a job</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish listing'} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
      availability_date: availability || null,
    })
    if (submitError) { setError(submitError.message); setBusy(false); return }
    onSubmitted()
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true">
      <div className="modal-top"><div><div className="overline">JOB APPLICATION</div><h2>{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
      <p className="apply-hint">Introduce yourself and explain why you're a good fit. Your VUDesk profile will be included automatically.</p>
      <form onSubmit={submit}>
        <label>Introduction <span className="optional">50–1,000 characters</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} minLength={50} maxLength={1000} rows={7} required placeholder="Tell the poster about your relevant experience, skills and approach."/></label>
        <label>Availability / possible start date <span className="optional">Optional</span><input type="date" value={availability} onChange={event => setAvailability(event.target.value)}/></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Only you and the job poster can see your application.</p><button className="post-button" disabled={busy || introduction.trim().length < 50}>{busy ? 'Submitting…' : 'Submit application'} <ArrowUpRight size={16}/></button></div>
      </form>
    </section>
  </div>
}
, DOLLAR: '

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [page, setPage] = useState<'jobs' | 'talent' | 'how'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [profileMenu, setProfileMenu] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [saved, setSaved] = useState<string[]>([])
  const pageSize = 10

  // Lock the document behind every modal while preserving the page's scroll position.
  useEffect(() => {
    const modalOpen = Boolean(selectedJob || profileEditOpen || postOpen || applyOpen)
    if (!modalOpen) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, profileEditOpen, postOpen, applyOpen])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setChecking(false) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: queryError } = await supabase.from('jobs')
        .select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_max, budget_currency, positions_count, status, published_at, created_at')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(100)
      if (!alive) return
      if (queryError) { setError(queryError.message); setJobs([]); setProfiles([]); setLoading(false); return }
      const rows = (data ?? []) as Job[]
      setJobs(rows)
      const { data: people } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
        .eq('profile_visibility', 'public').limit(200)
      if (alive) setProfiles((people ?? []) as Profile[])
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setSaved([]); return }
    supabase.from('saved_jobs').select('job_id').eq('user_id', session.user.id)
      .then(({ data }) => setSaved((data ?? []).map((row: { job_id: string }) => row.job_id)))
  }, [session])

  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true); setProfileMenu(false) }
  async function toggleSave(job: Job) {
    if (!session) { openAuth(); return }
    if (!supabase) return
    const isSaved = saved.includes(job.id)
    const result = isSaved
      ? await supabase.from('saved_jobs').delete().eq('user_id', session.user.id).eq('job_id', job.id)
      : await supabase.from('saved_jobs').insert({ user_id: session.user.id, job_id: job.id })
    if (!result.error) setSaved(current => isSaved ? current.filter(id => id !== job.id) : [...current, job.id])
  }

  if (checking) return <div className="site-loading">Loading VUDesk…</div>
  if (authOpen) return <AuthScreen onAuthenticated={() => setAuthOpen(false)} initialMode={authMode} onBack={() => setAuthOpen(false)} />

  return <div className="site-shell">
    <header className="site-header">
      <a className="wordmark" href="#" aria-label="VUDesk home" onClick={e => { e.preventDefault(); setPage('jobs'); setSearch('') }}><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === 'jobs' ? 'active' : ''} onClick={() => { setPage('jobs'); setPageNumber(1) }}>Find Jobs</button>
        <button className={page === 'talent' ? 'active' : ''} onClick={() => { setPage('talent'); setPageNumber(1) }}>Talent</button>
        <button className={page === 'how' ? 'active' : ''} onClick={() => setPage('how')}>How It Works</button>
      </nav>
      <div className="header-actions">
        <button className="post-button" onClick={() => session ? setPostOpen(true) : openAuth()}><Plus size={16}/> Post a Job</button>
        {session ? <div className="account-wrap">
          <button className="account-button" onClick={() => setProfileMenu(v => !v)} aria-label="Account menu"><UserRound size={17}/></button>
          {profileMenu && <div className="account-menu"><span>{session.user.email}</span><button onClick={() => { setProfileEditOpen(true); setProfileMenu(false) }}><UserRound size={15}/> Edit profile</button><button onClick={() => { void supabase?.auth.signOut(); setProfileMenu(false) }}><LogOut size={15}/> Sign out</button></div>}
        </div> : <button className="sign-in-button" onClick={() => openAuth('login')}>Sign in</button>}
      </div>
    </header>

    <main className="site-main">
      <section className="page-intro">
        <div><div className="overline">THE IMVU CREATIVE JOB BOARD</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : page === 'talent' ? 'Find the right creative.' : 'A better way to find creative work.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : page === 'talent' ? 'Discover IMVU creators, explore their work and find the right person for your project.' : 'VUDesk brings IMVU clients and creative talent together through clear job listings and direct introductions.'}</p>
        </div>
        <div className="intro-stat"><strong>{page === 'jobs' ? filteredJobs.length : page === 'talent' ? talent.length : '3'}</strong><span>{page === 'jobs' ? 'open opportunities' : page === 'talent' ? 'public profiles' : 'simple steps'}</span></div>
      </section>

      {page !== 'how' && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <div className="filter-row">
          <label><SlidersHorizontal size={15}/><ThemedSelect value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
          <label><ThemedSelect value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
        </div>}
      </section>}

      {page === 'how' ? <section className="how-page">
        <div className="how-intro"><span className="overline">HOW VUDESK WORKS</span><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find talent</h3><p>Apply with a short introduction, or explore public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Connect by mutual consent</h3><p>When a job poster is interested, both people can choose to exchange contact details. Discuss the project independently.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Explore talent</button></div>
      </section> : page === 'jobs' ? <section className="results-section">
        <div className="results-heading"><div><h2>Featured job postings</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results">Loading opportunities…</div> : error ? <div className="empty-results error-state">{error}</div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span>{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong>{money(job)}</strong><span>{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><button className={saved.includes(job.id) ? 'save-button saved' : 'save-button'} onClick={() => void toggleSave(job)} aria-label="Save job"><Bookmark size={16}/></button></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
      </section> : <section className="results-section">
        <div className="results-heading"><div><h2>Creator directory</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results">Loading creators…</div> : <div className="talent-list">{talent.map(person => <article className="talent-row" key={person.id}>
          <div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div>
          <div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div>
          <div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div>
        </article>)}</div>}
      </section>}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Explore talent</h2><span>Discover IMVU creatives</span></div><button className="text-link" onClick={() => setPage('talent')}>View all talent</button></div><div className="talent-list">{talent.slice(0,5).map(person => <article className="talent-row" key={person.id}><div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div><div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div><div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div></article>)}</div></section>}
      <footer className="site-footer"><span>VUDesk is an independent platform and is not affiliated with IMVU.</span><span>Find the work. Find the talent.</span></footer>
    </main>

    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail" role="dialog" aria-modal="true">
        <button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close"><X size={18}/></button>
        <div className="overline">{categoryName(selectedJob.category)}</div>
        <h2>{selectedJob.title}</h2>
        <p className="detail-poster">Posted by {profileMap.get(selectedJob.poster_id)?.display_name || 'IMVU member'} · @{profileMap.get(selectedJob.poster_id)?.imvu_username || 'username'}</p>
        <div className="detail-budget">{money(selectedJob)} <span>· {selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</span></div>
        <div className="detail-copy">{selectedJob.description}</div>
        {selectedJob.skills?.length > 0 && <div className="detail-requirements"><h3>Skills</h3><div className="skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-requirements"><h3>Additional requirements</h3><p>{selectedJob.requirements}</p></div>}
        <div className="detail-actions"><button className="post-button" onClick={() => { if (!session) openAuth(); else setApplyOpen(true) }}>Apply for this job <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => void toggleSave(selectedJob)}><Bookmark size={15}/> Save job</button></div>
        <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
      </section>
    </div>}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false); setProfileMenu(false) }} onSaved={profile => { setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setProfileEditOpen(false); setProfileMenu(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id}/>}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
  </div>
}


function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState({ display_name: '', imvu_username: '', avatar_url: '', banner_url: '', bio: '', specialties: '', services: '', availability: 'available', profile_visibility: 'public' })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, banner_url, bio, specialties, services, availability, profile_visibility')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setForm({
        display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
        avatar_url: data.avatar_url ?? '', banner_url: data.banner_url ?? '', bio: data.bio ?? '',
        specialties: (data.specialties ?? []).join(', '), services: (data.services ?? []).join(', '),
        availability: data.availability ?? 'available', profile_visibility: data.profile_visibility ?? 'public',
      })
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  async function uploadProfileImage(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading(kind)
    setError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', `${data.publicUrl}?v=${Date.now()}`)
    setUploading(null)
  }

  async function removeProfileImage(kind: 'avatar' | 'banner') {
    if (!supabase) return
    const path = `${userId}/${kind}`
    const { error: removeError } = await supabase.storage.from('profile-media').remove([path])
    if (removeError) { setError(removeError.message); return }
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', '')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const list = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))].slice(0, 20)
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null, banner_url: form.banner_url.trim() || null,
      bio: form.bio.trim() || null, specialties: list(form.specialties), services: list(form.services),
      availability: form.availability, profile_visibility: form.profile_visibility,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSaved(data as Profile)
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><div className="overline">YOUR PUBLIC PRESENCE</div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile picture</span>
          <div className="profile-media-control">
            <div className="profile-media-preview avatar-preview">{form.avatar_url ? <img src={form.avatar_url} alt="Profile preview"/> : <UserRound size={22}/>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'avatar' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('avatar', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('avatar')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile banner <span className="optional">Optional</span></span>
          <div className="profile-media-control">
            <div className="profile-media-preview banner-preview">{form.banner_url ? <img src={form.banner_url} alt="Banner preview"/> : <span>No banner selected</span>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'banner' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('banner', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.banner_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('banner')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Separate with commas, up to 20</span><input value={form.specialties} onChange={event => set('specialties', event.target.value)} placeholder="Clothing textures, room design, graphics"/></label>
        <label>Services <span className="optional">Separate with commas, up to 20</span><input value={form.services} onChange={event => set('services', event.target.value)} placeholder="Custom outfits, product previews, commissions"/></label>
        <div className="form-two">
          <label>Availability<ThemedSelect value={form.availability} onChange={value => set('availability', value)} options={[{value:'available',label:'Available'},{value:'limited',label:'Limited availability'},{value:'unavailable',label:'Unavailable'}]}/></label>
          <label>Profile visibility<ThemedSelect value={form.profile_visibility} onChange={value => set('profile_visibility', value)} options={[{value:'public',label:'Public in talent directory'},{value:'hidden',label:'Hidden from directory'}]}/></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function ThemedSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)?.label ?? value
  return <div className="themed-select">
    <button type="button" className={open ? "themed-select-trigger open" : "themed-select-trigger"} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? "select-chevron expanded" : "select-chevron"}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "themed-select-option selected" : "themed-select-option"} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

function PostJobModal({ onClose, onCreated, userId }: { onClose: () => void; onCreated: (job: Job) => void; userId: string }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, job_type: 'one_off', description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const { data, error: insertError } = await supabase.from('jobs').insert(payload).select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').single()
    if (insertError) { setError(insertError.message); setBusy(false); return }
    onCreated(data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><div className="overline">CREATE A LISTING</div><h2>Post a job</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish listing'} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
      availability_date: availability || null,
    })
    if (submitError) { setError(submitError.message); setBusy(false); return }
    onSubmitted()
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true">
      <div className="modal-top"><div><div className="overline">JOB APPLICATION</div><h2>{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
      <p className="apply-hint">Introduce yourself and explain why you're a good fit. Your VUDesk profile will be included automatically.</p>
      <form onSubmit={submit}>
        <label>Introduction <span className="optional">50–1,000 characters</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} minLength={50} maxLength={1000} rows={7} required placeholder="Tell the poster about your relevant experience, skills and approach."/></label>
        <label>Availability / possible start date <span className="optional">Optional</span><input type="date" value={availability} onChange={event => setAvailability(event.target.value)}/></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Only you and the job poster can see your application.</p><button className="post-button" disabled={busy || introduction.trim().length < 50}>{busy ? 'Submitting…' : 'Submit application'} <ArrowUpRight size={16}/></button></div>
      </form>
    </section>
  </div>
}
, DOLLARS: '

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [page, setPage] = useState<'jobs' | 'talent' | 'how'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [profileMenu, setProfileMenu] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [saved, setSaved] = useState<string[]>([])
  const pageSize = 10

  // Lock the document behind every modal while preserving the page's scroll position.
  useEffect(() => {
    const modalOpen = Boolean(selectedJob || profileEditOpen || postOpen || applyOpen)
    if (!modalOpen) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, profileEditOpen, postOpen, applyOpen])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setChecking(false) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: queryError } = await supabase.from('jobs')
        .select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_max, budget_currency, positions_count, status, published_at, created_at')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(100)
      if (!alive) return
      if (queryError) { setError(queryError.message); setJobs([]); setProfiles([]); setLoading(false); return }
      const rows = (data ?? []) as Job[]
      setJobs(rows)
      const { data: people } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
        .eq('profile_visibility', 'public').limit(200)
      if (alive) setProfiles((people ?? []) as Profile[])
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setSaved([]); return }
    supabase.from('saved_jobs').select('job_id').eq('user_id', session.user.id)
      .then(({ data }) => setSaved((data ?? []).map((row: { job_id: string }) => row.job_id)))
  }, [session])

  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true); setProfileMenu(false) }
  async function toggleSave(job: Job) {
    if (!session) { openAuth(); return }
    if (!supabase) return
    const isSaved = saved.includes(job.id)
    const result = isSaved
      ? await supabase.from('saved_jobs').delete().eq('user_id', session.user.id).eq('job_id', job.id)
      : await supabase.from('saved_jobs').insert({ user_id: session.user.id, job_id: job.id })
    if (!result.error) setSaved(current => isSaved ? current.filter(id => id !== job.id) : [...current, job.id])
  }

  if (checking) return <div className="site-loading">Loading VUDesk…</div>
  if (authOpen) return <AuthScreen onAuthenticated={() => setAuthOpen(false)} initialMode={authMode} onBack={() => setAuthOpen(false)} />

  return <div className="site-shell">
    <header className="site-header">
      <a className="wordmark" href="#" aria-label="VUDesk home" onClick={e => { e.preventDefault(); setPage('jobs'); setSearch('') }}><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === 'jobs' ? 'active' : ''} onClick={() => { setPage('jobs'); setPageNumber(1) }}>Find Jobs</button>
        <button className={page === 'talent' ? 'active' : ''} onClick={() => { setPage('talent'); setPageNumber(1) }}>Talent</button>
        <button className={page === 'how' ? 'active' : ''} onClick={() => setPage('how')}>How It Works</button>
      </nav>
      <div className="header-actions">
        <button className="post-button" onClick={() => session ? setPostOpen(true) : openAuth()}><Plus size={16}/> Post a Job</button>
        {session ? <div className="account-wrap">
          <button className="account-button" onClick={() => setProfileMenu(v => !v)} aria-label="Account menu"><UserRound size={17}/></button>
          {profileMenu && <div className="account-menu"><span>{session.user.email}</span><button onClick={() => { setProfileEditOpen(true); setProfileMenu(false) }}><UserRound size={15}/> Edit profile</button><button onClick={() => { void supabase?.auth.signOut(); setProfileMenu(false) }}><LogOut size={15}/> Sign out</button></div>}
        </div> : <button className="sign-in-button" onClick={() => openAuth('login')}>Sign in</button>}
      </div>
    </header>

    <main className="site-main">
      <section className="page-intro">
        <div><div className="overline">THE IMVU CREATIVE JOB BOARD</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : page === 'talent' ? 'Find the right creative.' : 'A better way to find creative work.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : page === 'talent' ? 'Discover IMVU creators, explore their work and find the right person for your project.' : 'VUDesk brings IMVU clients and creative talent together through clear job listings and direct introductions.'}</p>
        </div>
        <div className="intro-stat"><strong>{page === 'jobs' ? filteredJobs.length : page === 'talent' ? talent.length : '3'}</strong><span>{page === 'jobs' ? 'open opportunities' : page === 'talent' ? 'public profiles' : 'simple steps'}</span></div>
      </section>

      {page !== 'how' && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <div className="filter-row">
          <label><SlidersHorizontal size={15}/><ThemedSelect value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
          <label><ThemedSelect value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
        </div>}
      </section>}

      {page === 'how' ? <section className="how-page">
        <div className="how-intro"><span className="overline">HOW VUDESK WORKS</span><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find talent</h3><p>Apply with a short introduction, or explore public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Connect by mutual consent</h3><p>When a job poster is interested, both people can choose to exchange contact details. Discuss the project independently.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Explore talent</button></div>
      </section> : page === 'jobs' ? <section className="results-section">
        <div className="results-heading"><div><h2>Featured job postings</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results">Loading opportunities…</div> : error ? <div className="empty-results error-state">{error}</div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span>{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong>{money(job)}</strong><span>{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><button className={saved.includes(job.id) ? 'save-button saved' : 'save-button'} onClick={() => void toggleSave(job)} aria-label="Save job"><Bookmark size={16}/></button></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
      </section> : <section className="results-section">
        <div className="results-heading"><div><h2>Creator directory</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results">Loading creators…</div> : <div className="talent-list">{talent.map(person => <article className="talent-row" key={person.id}>
          <div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div>
          <div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div>
          <div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div>
        </article>)}</div>}
      </section>}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Explore talent</h2><span>Discover IMVU creatives</span></div><button className="text-link" onClick={() => setPage('talent')}>View all talent</button></div><div className="talent-list">{talent.slice(0,5).map(person => <article className="talent-row" key={person.id}><div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div><div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div><div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div></article>)}</div></section>}
      <footer className="site-footer"><span>VUDesk is an independent platform and is not affiliated with IMVU.</span><span>Find the work. Find the talent.</span></footer>
    </main>

    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail" role="dialog" aria-modal="true">
        <button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close"><X size={18}/></button>
        <div className="overline">{categoryName(selectedJob.category)}</div>
        <h2>{selectedJob.title}</h2>
        <p className="detail-poster">Posted by {profileMap.get(selectedJob.poster_id)?.display_name || 'IMVU member'} · @{profileMap.get(selectedJob.poster_id)?.imvu_username || 'username'}</p>
        <div className="detail-budget">{money(selectedJob)} <span>· {selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</span></div>
        <div className="detail-copy">{selectedJob.description}</div>
        {selectedJob.skills?.length > 0 && <div className="detail-requirements"><h3>Skills</h3><div className="skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-requirements"><h3>Additional requirements</h3><p>{selectedJob.requirements}</p></div>}
        <div className="detail-actions"><button className="post-button" onClick={() => { if (!session) openAuth(); else setApplyOpen(true) }}>Apply for this job <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => void toggleSave(selectedJob)}><Bookmark size={15}/> Save job</button></div>
        <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
      </section>
    </div>}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false); setProfileMenu(false) }} onSaved={profile => { setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setProfileEditOpen(false); setProfileMenu(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id}/>}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
  </div>
}


function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState({ display_name: '', imvu_username: '', avatar_url: '', banner_url: '', bio: '', specialties: '', services: '', availability: 'available', profile_visibility: 'public' })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, banner_url, bio, specialties, services, availability, profile_visibility')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setForm({
        display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
        avatar_url: data.avatar_url ?? '', banner_url: data.banner_url ?? '', bio: data.bio ?? '',
        specialties: (data.specialties ?? []).join(', '), services: (data.services ?? []).join(', '),
        availability: data.availability ?? 'available', profile_visibility: data.profile_visibility ?? 'public',
      })
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  async function uploadProfileImage(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading(kind)
    setError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', `${data.publicUrl}?v=${Date.now()}`)
    setUploading(null)
  }

  async function removeProfileImage(kind: 'avatar' | 'banner') {
    if (!supabase) return
    const path = `${userId}/${kind}`
    const { error: removeError } = await supabase.storage.from('profile-media').remove([path])
    if (removeError) { setError(removeError.message); return }
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', '')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const list = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))].slice(0, 20)
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null, banner_url: form.banner_url.trim() || null,
      bio: form.bio.trim() || null, specialties: list(form.specialties), services: list(form.services),
      availability: form.availability, profile_visibility: form.profile_visibility,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSaved(data as Profile)
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><div className="overline">YOUR PUBLIC PRESENCE</div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile picture</span>
          <div className="profile-media-control">
            <div className="profile-media-preview avatar-preview">{form.avatar_url ? <img src={form.avatar_url} alt="Profile preview"/> : <UserRound size={22}/>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'avatar' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('avatar', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('avatar')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile banner <span className="optional">Optional</span></span>
          <div className="profile-media-control">
            <div className="profile-media-preview banner-preview">{form.banner_url ? <img src={form.banner_url} alt="Banner preview"/> : <span>No banner selected</span>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'banner' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('banner', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.banner_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('banner')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Separate with commas, up to 20</span><input value={form.specialties} onChange={event => set('specialties', event.target.value)} placeholder="Clothing textures, room design, graphics"/></label>
        <label>Services <span className="optional">Separate with commas, up to 20</span><input value={form.services} onChange={event => set('services', event.target.value)} placeholder="Custom outfits, product previews, commissions"/></label>
        <div className="form-two">
          <label>Availability<ThemedSelect value={form.availability} onChange={value => set('availability', value)} options={[{value:'available',label:'Available'},{value:'limited',label:'Limited availability'},{value:'unavailable',label:'Unavailable'}]}/></label>
          <label>Profile visibility<ThemedSelect value={form.profile_visibility} onChange={value => set('profile_visibility', value)} options={[{value:'public',label:'Public in talent directory'},{value:'hidden',label:'Hidden from directory'}]}/></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function ThemedSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)?.label ?? value
  return <div className="themed-select">
    <button type="button" className={open ? "themed-select-trigger open" : "themed-select-trigger"} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? "select-chevron expanded" : "select-chevron"}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "themed-select-option selected" : "themed-select-option"} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

function PostJobModal({ onClose, onCreated, userId }: { onClose: () => void; onCreated: (job: Job) => void; userId: string }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, job_type: 'one_off', description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const { data, error: insertError } = await supabase.from('jobs').insert(payload).select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').single()
    if (insertError) { setError(insertError.message); setBusy(false); return }
    onCreated(data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><div className="overline">CREATE A LISTING</div><h2>Post a job</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish listing'} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
      availability_date: availability || null,
    })
    if (submitError) { setError(submitError.message); setBusy(false); return }
    onSubmitted()
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true">
      <div className="modal-top"><div><div className="overline">JOB APPLICATION</div><h2>{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
      <p className="apply-hint">Introduce yourself and explain why you're a good fit. Your VUDesk profile will be included automatically.</p>
      <form onSubmit={submit}>
        <label>Introduction <span className="optional">50–1,000 characters</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} minLength={50} maxLength={1000} rows={7} required placeholder="Tell the poster about your relevant experience, skills and approach."/></label>
        <label>Availability / possible start date <span className="optional">Optional</span><input type="date" value={availability} onChange={event => setAvailability(event.target.value)}/></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Only you and the job poster can see your application.</p><button className="post-button" disabled={busy || introduction.trim().length < 50}>{busy ? 'Submitting…' : 'Submit application'} <ArrowUpRight size={16}/></button></div>
      </form>
    </section>
  </div>
}
, 'US DOLLAR': '

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [page, setPage] = useState<'jobs' | 'talent' | 'how'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [profileMenu, setProfileMenu] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [saved, setSaved] = useState<string[]>([])
  const pageSize = 10

  // Lock the document behind every modal while preserving the page's scroll position.
  useEffect(() => {
    const modalOpen = Boolean(selectedJob || profileEditOpen || postOpen || applyOpen)
    if (!modalOpen) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, profileEditOpen, postOpen, applyOpen])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setChecking(false) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: queryError } = await supabase.from('jobs')
        .select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_max, budget_currency, positions_count, status, published_at, created_at')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(100)
      if (!alive) return
      if (queryError) { setError(queryError.message); setJobs([]); setProfiles([]); setLoading(false); return }
      const rows = (data ?? []) as Job[]
      setJobs(rows)
      const { data: people } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
        .eq('profile_visibility', 'public').limit(200)
      if (alive) setProfiles((people ?? []) as Profile[])
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setSaved([]); return }
    supabase.from('saved_jobs').select('job_id').eq('user_id', session.user.id)
      .then(({ data }) => setSaved((data ?? []).map((row: { job_id: string }) => row.job_id)))
  }, [session])

  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true); setProfileMenu(false) }
  async function toggleSave(job: Job) {
    if (!session) { openAuth(); return }
    if (!supabase) return
    const isSaved = saved.includes(job.id)
    const result = isSaved
      ? await supabase.from('saved_jobs').delete().eq('user_id', session.user.id).eq('job_id', job.id)
      : await supabase.from('saved_jobs').insert({ user_id: session.user.id, job_id: job.id })
    if (!result.error) setSaved(current => isSaved ? current.filter(id => id !== job.id) : [...current, job.id])
  }

  if (checking) return <div className="site-loading">Loading VUDesk…</div>
  if (authOpen) return <AuthScreen onAuthenticated={() => setAuthOpen(false)} initialMode={authMode} onBack={() => setAuthOpen(false)} />

  return <div className="site-shell">
    <header className="site-header">
      <a className="wordmark" href="#" aria-label="VUDesk home" onClick={e => { e.preventDefault(); setPage('jobs'); setSearch('') }}><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === 'jobs' ? 'active' : ''} onClick={() => { setPage('jobs'); setPageNumber(1) }}>Find Jobs</button>
        <button className={page === 'talent' ? 'active' : ''} onClick={() => { setPage('talent'); setPageNumber(1) }}>Talent</button>
        <button className={page === 'how' ? 'active' : ''} onClick={() => setPage('how')}>How It Works</button>
      </nav>
      <div className="header-actions">
        <button className="post-button" onClick={() => session ? setPostOpen(true) : openAuth()}><Plus size={16}/> Post a Job</button>
        {session ? <div className="account-wrap">
          <button className="account-button" onClick={() => setProfileMenu(v => !v)} aria-label="Account menu"><UserRound size={17}/></button>
          {profileMenu && <div className="account-menu"><span>{session.user.email}</span><button onClick={() => { setProfileEditOpen(true); setProfileMenu(false) }}><UserRound size={15}/> Edit profile</button><button onClick={() => { void supabase?.auth.signOut(); setProfileMenu(false) }}><LogOut size={15}/> Sign out</button></div>}
        </div> : <button className="sign-in-button" onClick={() => openAuth('login')}>Sign in</button>}
      </div>
    </header>

    <main className="site-main">
      <section className="page-intro">
        <div><div className="overline">THE IMVU CREATIVE JOB BOARD</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : page === 'talent' ? 'Find the right creative.' : 'A better way to find creative work.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : page === 'talent' ? 'Discover IMVU creators, explore their work and find the right person for your project.' : 'VUDesk brings IMVU clients and creative talent together through clear job listings and direct introductions.'}</p>
        </div>
        <div className="intro-stat"><strong>{page === 'jobs' ? filteredJobs.length : page === 'talent' ? talent.length : '3'}</strong><span>{page === 'jobs' ? 'open opportunities' : page === 'talent' ? 'public profiles' : 'simple steps'}</span></div>
      </section>

      {page !== 'how' && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <div className="filter-row">
          <label><SlidersHorizontal size={15}/><ThemedSelect value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
          <label><ThemedSelect value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
        </div>}
      </section>}

      {page === 'how' ? <section className="how-page">
        <div className="how-intro"><span className="overline">HOW VUDESK WORKS</span><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find talent</h3><p>Apply with a short introduction, or explore public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Connect by mutual consent</h3><p>When a job poster is interested, both people can choose to exchange contact details. Discuss the project independently.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Explore talent</button></div>
      </section> : page === 'jobs' ? <section className="results-section">
        <div className="results-heading"><div><h2>Featured job postings</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results">Loading opportunities…</div> : error ? <div className="empty-results error-state">{error}</div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span>{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong>{money(job)}</strong><span>{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><button className={saved.includes(job.id) ? 'save-button saved' : 'save-button'} onClick={() => void toggleSave(job)} aria-label="Save job"><Bookmark size={16}/></button></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
      </section> : <section className="results-section">
        <div className="results-heading"><div><h2>Creator directory</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results">Loading creators…</div> : <div className="talent-list">{talent.map(person => <article className="talent-row" key={person.id}>
          <div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div>
          <div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div>
          <div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div>
        </article>)}</div>}
      </section>}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Explore talent</h2><span>Discover IMVU creatives</span></div><button className="text-link" onClick={() => setPage('talent')}>View all talent</button></div><div className="talent-list">{talent.slice(0,5).map(person => <article className="talent-row" key={person.id}><div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div><div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div><div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div></article>)}</div></section>}
      <footer className="site-footer"><span>VUDesk is an independent platform and is not affiliated with IMVU.</span><span>Find the work. Find the talent.</span></footer>
    </main>

    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail" role="dialog" aria-modal="true">
        <button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close"><X size={18}/></button>
        <div className="overline">{categoryName(selectedJob.category)}</div>
        <h2>{selectedJob.title}</h2>
        <p className="detail-poster">Posted by {profileMap.get(selectedJob.poster_id)?.display_name || 'IMVU member'} · @{profileMap.get(selectedJob.poster_id)?.imvu_username || 'username'}</p>
        <div className="detail-budget">{money(selectedJob)} <span>· {selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</span></div>
        <div className="detail-copy">{selectedJob.description}</div>
        {selectedJob.skills?.length > 0 && <div className="detail-requirements"><h3>Skills</h3><div className="skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-requirements"><h3>Additional requirements</h3><p>{selectedJob.requirements}</p></div>}
        <div className="detail-actions"><button className="post-button" onClick={() => { if (!session) openAuth(); else setApplyOpen(true) }}>Apply for this job <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => void toggleSave(selectedJob)}><Bookmark size={15}/> Save job</button></div>
        <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
      </section>
    </div>}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false); setProfileMenu(false) }} onSaved={profile => { setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setProfileEditOpen(false); setProfileMenu(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id}/>}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
  </div>
}


function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState({ display_name: '', imvu_username: '', avatar_url: '', banner_url: '', bio: '', specialties: '', services: '', availability: 'available', profile_visibility: 'public' })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, banner_url, bio, specialties, services, availability, profile_visibility')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setForm({
        display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
        avatar_url: data.avatar_url ?? '', banner_url: data.banner_url ?? '', bio: data.bio ?? '',
        specialties: (data.specialties ?? []).join(', '), services: (data.services ?? []).join(', '),
        availability: data.availability ?? 'available', profile_visibility: data.profile_visibility ?? 'public',
      })
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  async function uploadProfileImage(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading(kind)
    setError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', `${data.publicUrl}?v=${Date.now()}`)
    setUploading(null)
  }

  async function removeProfileImage(kind: 'avatar' | 'banner') {
    if (!supabase) return
    const path = `${userId}/${kind}`
    const { error: removeError } = await supabase.storage.from('profile-media').remove([path])
    if (removeError) { setError(removeError.message); return }
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', '')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const list = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))].slice(0, 20)
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null, banner_url: form.banner_url.trim() || null,
      bio: form.bio.trim() || null, specialties: list(form.specialties), services: list(form.services),
      availability: form.availability, profile_visibility: form.profile_visibility,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSaved(data as Profile)
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><div className="overline">YOUR PUBLIC PRESENCE</div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile picture</span>
          <div className="profile-media-control">
            <div className="profile-media-preview avatar-preview">{form.avatar_url ? <img src={form.avatar_url} alt="Profile preview"/> : <UserRound size={22}/>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'avatar' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('avatar', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('avatar')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile banner <span className="optional">Optional</span></span>
          <div className="profile-media-control">
            <div className="profile-media-preview banner-preview">{form.banner_url ? <img src={form.banner_url} alt="Banner preview"/> : <span>No banner selected</span>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'banner' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('banner', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.banner_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('banner')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Separate with commas, up to 20</span><input value={form.specialties} onChange={event => set('specialties', event.target.value)} placeholder="Clothing textures, room design, graphics"/></label>
        <label>Services <span className="optional">Separate with commas, up to 20</span><input value={form.services} onChange={event => set('services', event.target.value)} placeholder="Custom outfits, product previews, commissions"/></label>
        <div className="form-two">
          <label>Availability<ThemedSelect value={form.availability} onChange={value => set('availability', value)} options={[{value:'available',label:'Available'},{value:'limited',label:'Limited availability'},{value:'unavailable',label:'Unavailable'}]}/></label>
          <label>Profile visibility<ThemedSelect value={form.profile_visibility} onChange={value => set('profile_visibility', value)} options={[{value:'public',label:'Public in talent directory'},{value:'hidden',label:'Hidden from directory'}]}/></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function ThemedSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)?.label ?? value
  return <div className="themed-select">
    <button type="button" className={open ? "themed-select-trigger open" : "themed-select-trigger"} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? "select-chevron expanded" : "select-chevron"}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "themed-select-option selected" : "themed-select-option"} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

function PostJobModal({ onClose, onCreated, userId }: { onClose: () => void; onCreated: (job: Job) => void; userId: string }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, job_type: 'one_off', description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const { data, error: insertError } = await supabase.from('jobs').insert(payload).select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').single()
    if (insertError) { setError(insertError.message); setBusy(false); return }
    onCreated(data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><div className="overline">CREATE A LISTING</div><h2>Post a job</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish listing'} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
      availability_date: availability || null,
    })
    if (submitError) { setError(submitError.message); setBusy(false); return }
    onSubmitted()
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true">
      <div className="modal-top"><div><div className="overline">JOB APPLICATION</div><h2>{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
      <p className="apply-hint">Introduce yourself and explain why you're a good fit. Your VUDesk profile will be included automatically.</p>
      <form onSubmit={submit}>
        <label>Introduction <span className="optional">50–1,000 characters</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} minLength={50} maxLength={1000} rows={7} required placeholder="Tell the poster about your relevant experience, skills and approach."/></label>
        <label>Availability / possible start date <span className="optional">Optional</span><input type="date" value={availability} onChange={event => setAvailability(event.target.value)}/></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Only you and the job poster can see your application.</p><button className="post-button" disabled={busy || introduction.trim().length < 50}>{busy ? 'Submitting…' : 'Submit application'} <ArrowUpRight size={16}/></button></div>
      </form>
    </section>
  </div>
}
, 'US DOLLARS': '

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [page, setPage] = useState<'jobs' | 'talent' | 'how'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [profileMenu, setProfileMenu] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [saved, setSaved] = useState<string[]>([])
  const pageSize = 10

  // Lock the document behind every modal while preserving the page's scroll position.
  useEffect(() => {
    const modalOpen = Boolean(selectedJob || profileEditOpen || postOpen || applyOpen)
    if (!modalOpen) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, profileEditOpen, postOpen, applyOpen])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setChecking(false) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: queryError } = await supabase.from('jobs')
        .select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_max, budget_currency, positions_count, status, published_at, created_at')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(100)
      if (!alive) return
      if (queryError) { setError(queryError.message); setJobs([]); setProfiles([]); setLoading(false); return }
      const rows = (data ?? []) as Job[]
      setJobs(rows)
      const { data: people } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
        .eq('profile_visibility', 'public').limit(200)
      if (alive) setProfiles((people ?? []) as Profile[])
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setSaved([]); return }
    supabase.from('saved_jobs').select('job_id').eq('user_id', session.user.id)
      .then(({ data }) => setSaved((data ?? []).map((row: { job_id: string }) => row.job_id)))
  }, [session])

  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true); setProfileMenu(false) }
  async function toggleSave(job: Job) {
    if (!session) { openAuth(); return }
    if (!supabase) return
    const isSaved = saved.includes(job.id)
    const result = isSaved
      ? await supabase.from('saved_jobs').delete().eq('user_id', session.user.id).eq('job_id', job.id)
      : await supabase.from('saved_jobs').insert({ user_id: session.user.id, job_id: job.id })
    if (!result.error) setSaved(current => isSaved ? current.filter(id => id !== job.id) : [...current, job.id])
  }

  if (checking) return <div className="site-loading">Loading VUDesk…</div>
  if (authOpen) return <AuthScreen onAuthenticated={() => setAuthOpen(false)} initialMode={authMode} onBack={() => setAuthOpen(false)} />

  return <div className="site-shell">
    <header className="site-header">
      <a className="wordmark" href="#" aria-label="VUDesk home" onClick={e => { e.preventDefault(); setPage('jobs'); setSearch('') }}><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === 'jobs' ? 'active' : ''} onClick={() => { setPage('jobs'); setPageNumber(1) }}>Find Jobs</button>
        <button className={page === 'talent' ? 'active' : ''} onClick={() => { setPage('talent'); setPageNumber(1) }}>Talent</button>
        <button className={page === 'how' ? 'active' : ''} onClick={() => setPage('how')}>How It Works</button>
      </nav>
      <div className="header-actions">
        <button className="post-button" onClick={() => session ? setPostOpen(true) : openAuth()}><Plus size={16}/> Post a Job</button>
        {session ? <div className="account-wrap">
          <button className="account-button" onClick={() => setProfileMenu(v => !v)} aria-label="Account menu"><UserRound size={17}/></button>
          {profileMenu && <div className="account-menu"><span>{session.user.email}</span><button onClick={() => { setProfileEditOpen(true); setProfileMenu(false) }}><UserRound size={15}/> Edit profile</button><button onClick={() => { void supabase?.auth.signOut(); setProfileMenu(false) }}><LogOut size={15}/> Sign out</button></div>}
        </div> : <button className="sign-in-button" onClick={() => openAuth('login')}>Sign in</button>}
      </div>
    </header>

    <main className="site-main">
      <section className="page-intro">
        <div><div className="overline">THE IMVU CREATIVE JOB BOARD</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : page === 'talent' ? 'Find the right creative.' : 'A better way to find creative work.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : page === 'talent' ? 'Discover IMVU creators, explore their work and find the right person for your project.' : 'VUDesk brings IMVU clients and creative talent together through clear job listings and direct introductions.'}</p>
        </div>
        <div className="intro-stat"><strong>{page === 'jobs' ? filteredJobs.length : page === 'talent' ? talent.length : '3'}</strong><span>{page === 'jobs' ? 'open opportunities' : page === 'talent' ? 'public profiles' : 'simple steps'}</span></div>
      </section>

      {page !== 'how' && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <div className="filter-row">
          <label><SlidersHorizontal size={15}/><ThemedSelect value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
          <label><ThemedSelect value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
        </div>}
      </section>}

      {page === 'how' ? <section className="how-page">
        <div className="how-intro"><span className="overline">HOW VUDESK WORKS</span><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find talent</h3><p>Apply with a short introduction, or explore public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Connect by mutual consent</h3><p>When a job poster is interested, both people can choose to exchange contact details. Discuss the project independently.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Explore talent</button></div>
      </section> : page === 'jobs' ? <section className="results-section">
        <div className="results-heading"><div><h2>Featured job postings</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results">Loading opportunities…</div> : error ? <div className="empty-results error-state">{error}</div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span>{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong>{money(job)}</strong><span>{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><button className={saved.includes(job.id) ? 'save-button saved' : 'save-button'} onClick={() => void toggleSave(job)} aria-label="Save job"><Bookmark size={16}/></button></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
      </section> : <section className="results-section">
        <div className="results-heading"><div><h2>Creator directory</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results">Loading creators…</div> : <div className="talent-list">{talent.map(person => <article className="talent-row" key={person.id}>
          <div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div>
          <div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div>
          <div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div>
        </article>)}</div>}
      </section>}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Explore talent</h2><span>Discover IMVU creatives</span></div><button className="text-link" onClick={() => setPage('talent')}>View all talent</button></div><div className="talent-list">{talent.slice(0,5).map(person => <article className="talent-row" key={person.id}><div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div><div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div><div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div></article>)}</div></section>}
      <footer className="site-footer"><span>VUDesk is an independent platform and is not affiliated with IMVU.</span><span>Find the work. Find the talent.</span></footer>
    </main>

    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail" role="dialog" aria-modal="true">
        <button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close"><X size={18}/></button>
        <div className="overline">{categoryName(selectedJob.category)}</div>
        <h2>{selectedJob.title}</h2>
        <p className="detail-poster">Posted by {profileMap.get(selectedJob.poster_id)?.display_name || 'IMVU member'} · @{profileMap.get(selectedJob.poster_id)?.imvu_username || 'username'}</p>
        <div className="detail-budget">{money(selectedJob)} <span>· {selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</span></div>
        <div className="detail-copy">{selectedJob.description}</div>
        {selectedJob.skills?.length > 0 && <div className="detail-requirements"><h3>Skills</h3><div className="skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-requirements"><h3>Additional requirements</h3><p>{selectedJob.requirements}</p></div>}
        <div className="detail-actions"><button className="post-button" onClick={() => { if (!session) openAuth(); else setApplyOpen(true) }}>Apply for this job <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => void toggleSave(selectedJob)}><Bookmark size={15}/> Save job</button></div>
        <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
      </section>
    </div>}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false); setProfileMenu(false) }} onSaved={profile => { setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setProfileEditOpen(false); setProfileMenu(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id}/>}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
  </div>
}


function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState({ display_name: '', imvu_username: '', avatar_url: '', banner_url: '', bio: '', specialties: '', services: '', availability: 'available', profile_visibility: 'public' })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, banner_url, bio, specialties, services, availability, profile_visibility')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setForm({
        display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
        avatar_url: data.avatar_url ?? '', banner_url: data.banner_url ?? '', bio: data.bio ?? '',
        specialties: (data.specialties ?? []).join(', '), services: (data.services ?? []).join(', '),
        availability: data.availability ?? 'available', profile_visibility: data.profile_visibility ?? 'public',
      })
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  async function uploadProfileImage(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading(kind)
    setError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', `${data.publicUrl}?v=${Date.now()}`)
    setUploading(null)
  }

  async function removeProfileImage(kind: 'avatar' | 'banner') {
    if (!supabase) return
    const path = `${userId}/${kind}`
    const { error: removeError } = await supabase.storage.from('profile-media').remove([path])
    if (removeError) { setError(removeError.message); return }
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', '')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const list = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))].slice(0, 20)
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null, banner_url: form.banner_url.trim() || null,
      bio: form.bio.trim() || null, specialties: list(form.specialties), services: list(form.services),
      availability: form.availability, profile_visibility: form.profile_visibility,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSaved(data as Profile)
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><div className="overline">YOUR PUBLIC PRESENCE</div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile picture</span>
          <div className="profile-media-control">
            <div className="profile-media-preview avatar-preview">{form.avatar_url ? <img src={form.avatar_url} alt="Profile preview"/> : <UserRound size={22}/>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'avatar' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('avatar', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('avatar')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile banner <span className="optional">Optional</span></span>
          <div className="profile-media-control">
            <div className="profile-media-preview banner-preview">{form.banner_url ? <img src={form.banner_url} alt="Banner preview"/> : <span>No banner selected</span>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'banner' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('banner', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.banner_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('banner')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Separate with commas, up to 20</span><input value={form.specialties} onChange={event => set('specialties', event.target.value)} placeholder="Clothing textures, room design, graphics"/></label>
        <label>Services <span className="optional">Separate with commas, up to 20</span><input value={form.services} onChange={event => set('services', event.target.value)} placeholder="Custom outfits, product previews, commissions"/></label>
        <div className="form-two">
          <label>Availability<ThemedSelect value={form.availability} onChange={value => set('availability', value)} options={[{value:'available',label:'Available'},{value:'limited',label:'Limited availability'},{value:'unavailable',label:'Unavailable'}]}/></label>
          <label>Profile visibility<ThemedSelect value={form.profile_visibility} onChange={value => set('profile_visibility', value)} options={[{value:'public',label:'Public in talent directory'},{value:'hidden',label:'Hidden from directory'}]}/></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function ThemedSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)?.label ?? value
  return <div className="themed-select">
    <button type="button" className={open ? "themed-select-trigger open" : "themed-select-trigger"} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? "select-chevron expanded" : "select-chevron"}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "themed-select-option selected" : "themed-select-option"} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

function PostJobModal({ onClose, onCreated, userId }: { onClose: () => void; onCreated: (job: Job) => void; userId: string }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, job_type: 'one_off', description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const { data, error: insertError } = await supabase.from('jobs').insert(payload).select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').single()
    if (insertError) { setError(insertError.message); setBusy(false); return }
    onCreated(data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><div className="overline">CREATE A LISTING</div><h2>Post a job</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish listing'} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
      availability_date: availability || null,
    })
    if (submitError) { setError(submitError.message); setBusy(false); return }
    onSubmitted()
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true">
      <div className="modal-top"><div><div className="overline">JOB APPLICATION</div><h2>{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
      <p className="apply-hint">Introduce yourself and explain why you're a good fit. Your VUDesk profile will be included automatically.</p>
      <form onSubmit={submit}>
        <label>Introduction <span className="optional">50–1,000 characters</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} minLength={50} maxLength={1000} rows={7} required placeholder="Tell the poster about your relevant experience, skills and approach."/></label>
        <label>Availability / possible start date <span className="optional">Optional</span><input type="date" value={availability} onChange={event => setAvailability(event.target.value)}/></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Only you and the job poster can see your application.</p><button className="post-button" disabled={busy || introduction.trim().length < 50}>{busy ? 'Submitting…' : 'Submit application'} <ArrowUpRight size={16}/></button></div>
      </form>
    </section>
  </div>
}
,
    NGN: '₦', NAIRA: '₦', NIGERIANNAIRA: '₦',
    GBP: '£', 'POUND': '£', 'POUNDS': '£', BRITISHPOUND: '£',
    EUR: '€', EURO: '€', EUROS: '€',
    CAD: 'C

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [page, setPage] = useState<'jobs' | 'talent' | 'how'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [profileMenu, setProfileMenu] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [saved, setSaved] = useState<string[]>([])
  const pageSize = 10

  // Lock the document behind every modal while preserving the page's scroll position.
  useEffect(() => {
    const modalOpen = Boolean(selectedJob || profileEditOpen || postOpen || applyOpen)
    if (!modalOpen) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, profileEditOpen, postOpen, applyOpen])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setChecking(false) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: queryError } = await supabase.from('jobs')
        .select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_max, budget_currency, positions_count, status, published_at, created_at')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(100)
      if (!alive) return
      if (queryError) { setError(queryError.message); setJobs([]); setProfiles([]); setLoading(false); return }
      const rows = (data ?? []) as Job[]
      setJobs(rows)
      const { data: people } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
        .eq('profile_visibility', 'public').limit(200)
      if (alive) setProfiles((people ?? []) as Profile[])
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setSaved([]); return }
    supabase.from('saved_jobs').select('job_id').eq('user_id', session.user.id)
      .then(({ data }) => setSaved((data ?? []).map((row: { job_id: string }) => row.job_id)))
  }, [session])

  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true); setProfileMenu(false) }
  async function toggleSave(job: Job) {
    if (!session) { openAuth(); return }
    if (!supabase) return
    const isSaved = saved.includes(job.id)
    const result = isSaved
      ? await supabase.from('saved_jobs').delete().eq('user_id', session.user.id).eq('job_id', job.id)
      : await supabase.from('saved_jobs').insert({ user_id: session.user.id, job_id: job.id })
    if (!result.error) setSaved(current => isSaved ? current.filter(id => id !== job.id) : [...current, job.id])
  }

  if (checking) return <div className="site-loading">Loading VUDesk…</div>
  if (authOpen) return <AuthScreen onAuthenticated={() => setAuthOpen(false)} initialMode={authMode} onBack={() => setAuthOpen(false)} />

  return <div className="site-shell">
    <header className="site-header">
      <a className="wordmark" href="#" aria-label="VUDesk home" onClick={e => { e.preventDefault(); setPage('jobs'); setSearch('') }}><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === 'jobs' ? 'active' : ''} onClick={() => { setPage('jobs'); setPageNumber(1) }}>Find Jobs</button>
        <button className={page === 'talent' ? 'active' : ''} onClick={() => { setPage('talent'); setPageNumber(1) }}>Talent</button>
        <button className={page === 'how' ? 'active' : ''} onClick={() => setPage('how')}>How It Works</button>
      </nav>
      <div className="header-actions">
        <button className="post-button" onClick={() => session ? setPostOpen(true) : openAuth()}><Plus size={16}/> Post a Job</button>
        {session ? <div className="account-wrap">
          <button className="account-button" onClick={() => setProfileMenu(v => !v)} aria-label="Account menu"><UserRound size={17}/></button>
          {profileMenu && <div className="account-menu"><span>{session.user.email}</span><button onClick={() => { setProfileEditOpen(true); setProfileMenu(false) }}><UserRound size={15}/> Edit profile</button><button onClick={() => { void supabase?.auth.signOut(); setProfileMenu(false) }}><LogOut size={15}/> Sign out</button></div>}
        </div> : <button className="sign-in-button" onClick={() => openAuth('login')}>Sign in</button>}
      </div>
    </header>

    <main className="site-main">
      <section className="page-intro">
        <div><div className="overline">THE IMVU CREATIVE JOB BOARD</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : page === 'talent' ? 'Find the right creative.' : 'A better way to find creative work.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : page === 'talent' ? 'Discover IMVU creators, explore their work and find the right person for your project.' : 'VUDesk brings IMVU clients and creative talent together through clear job listings and direct introductions.'}</p>
        </div>
        <div className="intro-stat"><strong>{page === 'jobs' ? filteredJobs.length : page === 'talent' ? talent.length : '3'}</strong><span>{page === 'jobs' ? 'open opportunities' : page === 'talent' ? 'public profiles' : 'simple steps'}</span></div>
      </section>

      {page !== 'how' && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <div className="filter-row">
          <label><SlidersHorizontal size={15}/><ThemedSelect value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
          <label><ThemedSelect value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
        </div>}
      </section>}

      {page === 'how' ? <section className="how-page">
        <div className="how-intro"><span className="overline">HOW VUDESK WORKS</span><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find talent</h3><p>Apply with a short introduction, or explore public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Connect by mutual consent</h3><p>When a job poster is interested, both people can choose to exchange contact details. Discuss the project independently.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Explore talent</button></div>
      </section> : page === 'jobs' ? <section className="results-section">
        <div className="results-heading"><div><h2>Featured job postings</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results">Loading opportunities…</div> : error ? <div className="empty-results error-state">{error}</div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span>{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong>{money(job)}</strong><span>{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><button className={saved.includes(job.id) ? 'save-button saved' : 'save-button'} onClick={() => void toggleSave(job)} aria-label="Save job"><Bookmark size={16}/></button></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
      </section> : <section className="results-section">
        <div className="results-heading"><div><h2>Creator directory</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results">Loading creators…</div> : <div className="talent-list">{talent.map(person => <article className="talent-row" key={person.id}>
          <div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div>
          <div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div>
          <div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div>
        </article>)}</div>}
      </section>}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Explore talent</h2><span>Discover IMVU creatives</span></div><button className="text-link" onClick={() => setPage('talent')}>View all talent</button></div><div className="talent-list">{talent.slice(0,5).map(person => <article className="talent-row" key={person.id}><div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div><div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div><div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div></article>)}</div></section>}
      <footer className="site-footer"><span>VUDesk is an independent platform and is not affiliated with IMVU.</span><span>Find the work. Find the talent.</span></footer>
    </main>

    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail" role="dialog" aria-modal="true">
        <button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close"><X size={18}/></button>
        <div className="overline">{categoryName(selectedJob.category)}</div>
        <h2>{selectedJob.title}</h2>
        <p className="detail-poster">Posted by {profileMap.get(selectedJob.poster_id)?.display_name || 'IMVU member'} · @{profileMap.get(selectedJob.poster_id)?.imvu_username || 'username'}</p>
        <div className="detail-budget">{money(selectedJob)} <span>· {selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</span></div>
        <div className="detail-copy">{selectedJob.description}</div>
        {selectedJob.skills?.length > 0 && <div className="detail-requirements"><h3>Skills</h3><div className="skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-requirements"><h3>Additional requirements</h3><p>{selectedJob.requirements}</p></div>}
        <div className="detail-actions"><button className="post-button" onClick={() => { if (!session) openAuth(); else setApplyOpen(true) }}>Apply for this job <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => void toggleSave(selectedJob)}><Bookmark size={15}/> Save job</button></div>
        <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
      </section>
    </div>}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false); setProfileMenu(false) }} onSaved={profile => { setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setProfileEditOpen(false); setProfileMenu(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id}/>}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
  </div>
}


function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState({ display_name: '', imvu_username: '', avatar_url: '', banner_url: '', bio: '', specialties: '', services: '', availability: 'available', profile_visibility: 'public' })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, banner_url, bio, specialties, services, availability, profile_visibility')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setForm({
        display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
        avatar_url: data.avatar_url ?? '', banner_url: data.banner_url ?? '', bio: data.bio ?? '',
        specialties: (data.specialties ?? []).join(', '), services: (data.services ?? []).join(', '),
        availability: data.availability ?? 'available', profile_visibility: data.profile_visibility ?? 'public',
      })
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  async function uploadProfileImage(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading(kind)
    setError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', `${data.publicUrl}?v=${Date.now()}`)
    setUploading(null)
  }

  async function removeProfileImage(kind: 'avatar' | 'banner') {
    if (!supabase) return
    const path = `${userId}/${kind}`
    const { error: removeError } = await supabase.storage.from('profile-media').remove([path])
    if (removeError) { setError(removeError.message); return }
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', '')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const list = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))].slice(0, 20)
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null, banner_url: form.banner_url.trim() || null,
      bio: form.bio.trim() || null, specialties: list(form.specialties), services: list(form.services),
      availability: form.availability, profile_visibility: form.profile_visibility,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSaved(data as Profile)
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><div className="overline">YOUR PUBLIC PRESENCE</div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile picture</span>
          <div className="profile-media-control">
            <div className="profile-media-preview avatar-preview">{form.avatar_url ? <img src={form.avatar_url} alt="Profile preview"/> : <UserRound size={22}/>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'avatar' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('avatar', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('avatar')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile banner <span className="optional">Optional</span></span>
          <div className="profile-media-control">
            <div className="profile-media-preview banner-preview">{form.banner_url ? <img src={form.banner_url} alt="Banner preview"/> : <span>No banner selected</span>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'banner' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('banner', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.banner_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('banner')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Separate with commas, up to 20</span><input value={form.specialties} onChange={event => set('specialties', event.target.value)} placeholder="Clothing textures, room design, graphics"/></label>
        <label>Services <span className="optional">Separate with commas, up to 20</span><input value={form.services} onChange={event => set('services', event.target.value)} placeholder="Custom outfits, product previews, commissions"/></label>
        <div className="form-two">
          <label>Availability<ThemedSelect value={form.availability} onChange={value => set('availability', value)} options={[{value:'available',label:'Available'},{value:'limited',label:'Limited availability'},{value:'unavailable',label:'Unavailable'}]}/></label>
          <label>Profile visibility<ThemedSelect value={form.profile_visibility} onChange={value => set('profile_visibility', value)} options={[{value:'public',label:'Public in talent directory'},{value:'hidden',label:'Hidden from directory'}]}/></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function ThemedSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)?.label ?? value
  return <div className="themed-select">
    <button type="button" className={open ? "themed-select-trigger open" : "themed-select-trigger"} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? "select-chevron expanded" : "select-chevron"}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "themed-select-option selected" : "themed-select-option"} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

function PostJobModal({ onClose, onCreated, userId }: { onClose: () => void; onCreated: (job: Job) => void; userId: string }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, job_type: 'one_off', description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const { data, error: insertError } = await supabase.from('jobs').insert(payload).select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').single()
    if (insertError) { setError(insertError.message); setBusy(false); return }
    onCreated(data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><div className="overline">CREATE A LISTING</div><h2>Post a job</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish listing'} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
      availability_date: availability || null,
    })
    if (submitError) { setError(submitError.message); setBusy(false); return }
    onSubmitted()
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true">
      <div className="modal-top"><div><div className="overline">JOB APPLICATION</div><h2>{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
      <p className="apply-hint">Introduce yourself and explain why you're a good fit. Your VUDesk profile will be included automatically.</p>
      <form onSubmit={submit}>
        <label>Introduction <span className="optional">50–1,000 characters</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} minLength={50} maxLength={1000} rows={7} required placeholder="Tell the poster about your relevant experience, skills and approach."/></label>
        <label>Availability / possible start date <span className="optional">Optional</span><input type="date" value={availability} onChange={event => setAvailability(event.target.value)}/></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Only you and the job poster can see your application.</p><button className="post-button" disabled={busy || introduction.trim().length < 50}>{busy ? 'Submitting…' : 'Submit application'} <ArrowUpRight size={16}/></button></div>
      </form>
    </section>
  </div>
}
, AUD: 'A

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [page, setPage] = useState<'jobs' | 'talent' | 'how'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [profileMenu, setProfileMenu] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [saved, setSaved] = useState<string[]>([])
  const pageSize = 10

  // Lock the document behind every modal while preserving the page's scroll position.
  useEffect(() => {
    const modalOpen = Boolean(selectedJob || profileEditOpen || postOpen || applyOpen)
    if (!modalOpen) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, profileEditOpen, postOpen, applyOpen])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setChecking(false) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: queryError } = await supabase.from('jobs')
        .select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_max, budget_currency, positions_count, status, published_at, created_at')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(100)
      if (!alive) return
      if (queryError) { setError(queryError.message); setJobs([]); setProfiles([]); setLoading(false); return }
      const rows = (data ?? []) as Job[]
      setJobs(rows)
      const { data: people } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
        .eq('profile_visibility', 'public').limit(200)
      if (alive) setProfiles((people ?? []) as Profile[])
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setSaved([]); return }
    supabase.from('saved_jobs').select('job_id').eq('user_id', session.user.id)
      .then(({ data }) => setSaved((data ?? []).map((row: { job_id: string }) => row.job_id)))
  }, [session])

  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true); setProfileMenu(false) }
  async function toggleSave(job: Job) {
    if (!session) { openAuth(); return }
    if (!supabase) return
    const isSaved = saved.includes(job.id)
    const result = isSaved
      ? await supabase.from('saved_jobs').delete().eq('user_id', session.user.id).eq('job_id', job.id)
      : await supabase.from('saved_jobs').insert({ user_id: session.user.id, job_id: job.id })
    if (!result.error) setSaved(current => isSaved ? current.filter(id => id !== job.id) : [...current, job.id])
  }

  if (checking) return <div className="site-loading">Loading VUDesk…</div>
  if (authOpen) return <AuthScreen onAuthenticated={() => setAuthOpen(false)} initialMode={authMode} onBack={() => setAuthOpen(false)} />

  return <div className="site-shell">
    <header className="site-header">
      <a className="wordmark" href="#" aria-label="VUDesk home" onClick={e => { e.preventDefault(); setPage('jobs'); setSearch('') }}><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === 'jobs' ? 'active' : ''} onClick={() => { setPage('jobs'); setPageNumber(1) }}>Find Jobs</button>
        <button className={page === 'talent' ? 'active' : ''} onClick={() => { setPage('talent'); setPageNumber(1) }}>Talent</button>
        <button className={page === 'how' ? 'active' : ''} onClick={() => setPage('how')}>How It Works</button>
      </nav>
      <div className="header-actions">
        <button className="post-button" onClick={() => session ? setPostOpen(true) : openAuth()}><Plus size={16}/> Post a Job</button>
        {session ? <div className="account-wrap">
          <button className="account-button" onClick={() => setProfileMenu(v => !v)} aria-label="Account menu"><UserRound size={17}/></button>
          {profileMenu && <div className="account-menu"><span>{session.user.email}</span><button onClick={() => { setProfileEditOpen(true); setProfileMenu(false) }}><UserRound size={15}/> Edit profile</button><button onClick={() => { void supabase?.auth.signOut(); setProfileMenu(false) }}><LogOut size={15}/> Sign out</button></div>}
        </div> : <button className="sign-in-button" onClick={() => openAuth('login')}>Sign in</button>}
      </div>
    </header>

    <main className="site-main">
      <section className="page-intro">
        <div><div className="overline">THE IMVU CREATIVE JOB BOARD</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : page === 'talent' ? 'Find the right creative.' : 'A better way to find creative work.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : page === 'talent' ? 'Discover IMVU creators, explore their work and find the right person for your project.' : 'VUDesk brings IMVU clients and creative talent together through clear job listings and direct introductions.'}</p>
        </div>
        <div className="intro-stat"><strong>{page === 'jobs' ? filteredJobs.length : page === 'talent' ? talent.length : '3'}</strong><span>{page === 'jobs' ? 'open opportunities' : page === 'talent' ? 'public profiles' : 'simple steps'}</span></div>
      </section>

      {page !== 'how' && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <div className="filter-row">
          <label><SlidersHorizontal size={15}/><ThemedSelect value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
          <label><ThemedSelect value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
        </div>}
      </section>}

      {page === 'how' ? <section className="how-page">
        <div className="how-intro"><span className="overline">HOW VUDESK WORKS</span><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find talent</h3><p>Apply with a short introduction, or explore public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Connect by mutual consent</h3><p>When a job poster is interested, both people can choose to exchange contact details. Discuss the project independently.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Explore talent</button></div>
      </section> : page === 'jobs' ? <section className="results-section">
        <div className="results-heading"><div><h2>Featured job postings</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results">Loading opportunities…</div> : error ? <div className="empty-results error-state">{error}</div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span>{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong>{money(job)}</strong><span>{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><button className={saved.includes(job.id) ? 'save-button saved' : 'save-button'} onClick={() => void toggleSave(job)} aria-label="Save job"><Bookmark size={16}/></button></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
      </section> : <section className="results-section">
        <div className="results-heading"><div><h2>Creator directory</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results">Loading creators…</div> : <div className="talent-list">{talent.map(person => <article className="talent-row" key={person.id}>
          <div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div>
          <div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div>
          <div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div>
        </article>)}</div>}
      </section>}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Explore talent</h2><span>Discover IMVU creatives</span></div><button className="text-link" onClick={() => setPage('talent')}>View all talent</button></div><div className="talent-list">{talent.slice(0,5).map(person => <article className="talent-row" key={person.id}><div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div><div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div><div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div></article>)}</div></section>}
      <footer className="site-footer"><span>VUDesk is an independent platform and is not affiliated with IMVU.</span><span>Find the work. Find the talent.</span></footer>
    </main>

    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail" role="dialog" aria-modal="true">
        <button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close"><X size={18}/></button>
        <div className="overline">{categoryName(selectedJob.category)}</div>
        <h2>{selectedJob.title}</h2>
        <p className="detail-poster">Posted by {profileMap.get(selectedJob.poster_id)?.display_name || 'IMVU member'} · @{profileMap.get(selectedJob.poster_id)?.imvu_username || 'username'}</p>
        <div className="detail-budget">{money(selectedJob)} <span>· {selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</span></div>
        <div className="detail-copy">{selectedJob.description}</div>
        {selectedJob.skills?.length > 0 && <div className="detail-requirements"><h3>Skills</h3><div className="skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-requirements"><h3>Additional requirements</h3><p>{selectedJob.requirements}</p></div>}
        <div className="detail-actions"><button className="post-button" onClick={() => { if (!session) openAuth(); else setApplyOpen(true) }}>Apply for this job <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => void toggleSave(selectedJob)}><Bookmark size={15}/> Save job</button></div>
        <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
      </section>
    </div>}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false); setProfileMenu(false) }} onSaved={profile => { setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setProfileEditOpen(false); setProfileMenu(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id}/>}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
  </div>
}


function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState({ display_name: '', imvu_username: '', avatar_url: '', banner_url: '', bio: '', specialties: '', services: '', availability: 'available', profile_visibility: 'public' })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, banner_url, bio, specialties, services, availability, profile_visibility')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setForm({
        display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
        avatar_url: data.avatar_url ?? '', banner_url: data.banner_url ?? '', bio: data.bio ?? '',
        specialties: (data.specialties ?? []).join(', '), services: (data.services ?? []).join(', '),
        availability: data.availability ?? 'available', profile_visibility: data.profile_visibility ?? 'public',
      })
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  async function uploadProfileImage(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading(kind)
    setError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', `${data.publicUrl}?v=${Date.now()}`)
    setUploading(null)
  }

  async function removeProfileImage(kind: 'avatar' | 'banner') {
    if (!supabase) return
    const path = `${userId}/${kind}`
    const { error: removeError } = await supabase.storage.from('profile-media').remove([path])
    if (removeError) { setError(removeError.message); return }
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', '')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const list = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))].slice(0, 20)
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null, banner_url: form.banner_url.trim() || null,
      bio: form.bio.trim() || null, specialties: list(form.specialties), services: list(form.services),
      availability: form.availability, profile_visibility: form.profile_visibility,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSaved(data as Profile)
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><div className="overline">YOUR PUBLIC PRESENCE</div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile picture</span>
          <div className="profile-media-control">
            <div className="profile-media-preview avatar-preview">{form.avatar_url ? <img src={form.avatar_url} alt="Profile preview"/> : <UserRound size={22}/>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'avatar' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('avatar', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('avatar')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile banner <span className="optional">Optional</span></span>
          <div className="profile-media-control">
            <div className="profile-media-preview banner-preview">{form.banner_url ? <img src={form.banner_url} alt="Banner preview"/> : <span>No banner selected</span>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'banner' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('banner', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.banner_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('banner')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Separate with commas, up to 20</span><input value={form.specialties} onChange={event => set('specialties', event.target.value)} placeholder="Clothing textures, room design, graphics"/></label>
        <label>Services <span className="optional">Separate with commas, up to 20</span><input value={form.services} onChange={event => set('services', event.target.value)} placeholder="Custom outfits, product previews, commissions"/></label>
        <div className="form-two">
          <label>Availability<ThemedSelect value={form.availability} onChange={value => set('availability', value)} options={[{value:'available',label:'Available'},{value:'limited',label:'Limited availability'},{value:'unavailable',label:'Unavailable'}]}/></label>
          <label>Profile visibility<ThemedSelect value={form.profile_visibility} onChange={value => set('profile_visibility', value)} options={[{value:'public',label:'Public in talent directory'},{value:'hidden',label:'Hidden from directory'}]}/></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function ThemedSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)?.label ?? value
  return <div className="themed-select">
    <button type="button" className={open ? "themed-select-trigger open" : "themed-select-trigger"} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? "select-chevron expanded" : "select-chevron"}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "themed-select-option selected" : "themed-select-option"} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

function PostJobModal({ onClose, onCreated, userId }: { onClose: () => void; onCreated: (job: Job) => void; userId: string }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, job_type: 'one_off', description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const { data, error: insertError } = await supabase.from('jobs').insert(payload).select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').single()
    if (insertError) { setError(insertError.message); setBusy(false); return }
    onCreated(data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><div className="overline">CREATE A LISTING</div><h2>Post a job</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish listing'} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
      availability_date: availability || null,
    })
    if (submitError) { setError(submitError.message); setBusy(false); return }
    onSubmitted()
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true">
      <div className="modal-top"><div><div className="overline">JOB APPLICATION</div><h2>{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
      <p className="apply-hint">Introduce yourself and explain why you're a good fit. Your VUDesk profile will be included automatically.</p>
      <form onSubmit={submit}>
        <label>Introduction <span className="optional">50–1,000 characters</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} minLength={50} maxLength={1000} rows={7} required placeholder="Tell the poster about your relevant experience, skills and approach."/></label>
        <label>Availability / possible start date <span className="optional">Optional</span><input type="date" value={availability} onChange={event => setAvailability(event.target.value)}/></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Only you and the job poster can see your application.</p><button className="post-button" disabled={busy || introduction.trim().length < 50}>{busy ? 'Submitting…' : 'Submit application'} <ArrowUpRight size={16}/></button></div>
      </form>
    </section>
  </div>
}
, NZD: 'NZ

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [page, setPage] = useState<'jobs' | 'talent' | 'how'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [profileMenu, setProfileMenu] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [saved, setSaved] = useState<string[]>([])
  const pageSize = 10

  // Lock the document behind every modal while preserving the page's scroll position.
  useEffect(() => {
    const modalOpen = Boolean(selectedJob || profileEditOpen || postOpen || applyOpen)
    if (!modalOpen) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, profileEditOpen, postOpen, applyOpen])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setChecking(false) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: queryError } = await supabase.from('jobs')
        .select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_max, budget_currency, positions_count, status, published_at, created_at')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(100)
      if (!alive) return
      if (queryError) { setError(queryError.message); setJobs([]); setProfiles([]); setLoading(false); return }
      const rows = (data ?? []) as Job[]
      setJobs(rows)
      const { data: people } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
        .eq('profile_visibility', 'public').limit(200)
      if (alive) setProfiles((people ?? []) as Profile[])
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setSaved([]); return }
    supabase.from('saved_jobs').select('job_id').eq('user_id', session.user.id)
      .then(({ data }) => setSaved((data ?? []).map((row: { job_id: string }) => row.job_id)))
  }, [session])

  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true); setProfileMenu(false) }
  async function toggleSave(job: Job) {
    if (!session) { openAuth(); return }
    if (!supabase) return
    const isSaved = saved.includes(job.id)
    const result = isSaved
      ? await supabase.from('saved_jobs').delete().eq('user_id', session.user.id).eq('job_id', job.id)
      : await supabase.from('saved_jobs').insert({ user_id: session.user.id, job_id: job.id })
    if (!result.error) setSaved(current => isSaved ? current.filter(id => id !== job.id) : [...current, job.id])
  }

  if (checking) return <div className="site-loading">Loading VUDesk…</div>
  if (authOpen) return <AuthScreen onAuthenticated={() => setAuthOpen(false)} initialMode={authMode} onBack={() => setAuthOpen(false)} />

  return <div className="site-shell">
    <header className="site-header">
      <a className="wordmark" href="#" aria-label="VUDesk home" onClick={e => { e.preventDefault(); setPage('jobs'); setSearch('') }}><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === 'jobs' ? 'active' : ''} onClick={() => { setPage('jobs'); setPageNumber(1) }}>Find Jobs</button>
        <button className={page === 'talent' ? 'active' : ''} onClick={() => { setPage('talent'); setPageNumber(1) }}>Talent</button>
        <button className={page === 'how' ? 'active' : ''} onClick={() => setPage('how')}>How It Works</button>
      </nav>
      <div className="header-actions">
        <button className="post-button" onClick={() => session ? setPostOpen(true) : openAuth()}><Plus size={16}/> Post a Job</button>
        {session ? <div className="account-wrap">
          <button className="account-button" onClick={() => setProfileMenu(v => !v)} aria-label="Account menu"><UserRound size={17}/></button>
          {profileMenu && <div className="account-menu"><span>{session.user.email}</span><button onClick={() => { setProfileEditOpen(true); setProfileMenu(false) }}><UserRound size={15}/> Edit profile</button><button onClick={() => { void supabase?.auth.signOut(); setProfileMenu(false) }}><LogOut size={15}/> Sign out</button></div>}
        </div> : <button className="sign-in-button" onClick={() => openAuth('login')}>Sign in</button>}
      </div>
    </header>

    <main className="site-main">
      <section className="page-intro">
        <div><div className="overline">THE IMVU CREATIVE JOB BOARD</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : page === 'talent' ? 'Find the right creative.' : 'A better way to find creative work.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : page === 'talent' ? 'Discover IMVU creators, explore their work and find the right person for your project.' : 'VUDesk brings IMVU clients and creative talent together through clear job listings and direct introductions.'}</p>
        </div>
        <div className="intro-stat"><strong>{page === 'jobs' ? filteredJobs.length : page === 'talent' ? talent.length : '3'}</strong><span>{page === 'jobs' ? 'open opportunities' : page === 'talent' ? 'public profiles' : 'simple steps'}</span></div>
      </section>

      {page !== 'how' && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <div className="filter-row">
          <label><SlidersHorizontal size={15}/><ThemedSelect value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
          <label><ThemedSelect value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
        </div>}
      </section>}

      {page === 'how' ? <section className="how-page">
        <div className="how-intro"><span className="overline">HOW VUDESK WORKS</span><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find talent</h3><p>Apply with a short introduction, or explore public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Connect by mutual consent</h3><p>When a job poster is interested, both people can choose to exchange contact details. Discuss the project independently.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Explore talent</button></div>
      </section> : page === 'jobs' ? <section className="results-section">
        <div className="results-heading"><div><h2>Featured job postings</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results">Loading opportunities…</div> : error ? <div className="empty-results error-state">{error}</div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span>{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong>{money(job)}</strong><span>{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><button className={saved.includes(job.id) ? 'save-button saved' : 'save-button'} onClick={() => void toggleSave(job)} aria-label="Save job"><Bookmark size={16}/></button></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
      </section> : <section className="results-section">
        <div className="results-heading"><div><h2>Creator directory</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results">Loading creators…</div> : <div className="talent-list">{talent.map(person => <article className="talent-row" key={person.id}>
          <div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div>
          <div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div>
          <div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div>
        </article>)}</div>}
      </section>}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Explore talent</h2><span>Discover IMVU creatives</span></div><button className="text-link" onClick={() => setPage('talent')}>View all talent</button></div><div className="talent-list">{talent.slice(0,5).map(person => <article className="talent-row" key={person.id}><div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div><div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div><div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div></article>)}</div></section>}
      <footer className="site-footer"><span>VUDesk is an independent platform and is not affiliated with IMVU.</span><span>Find the work. Find the talent.</span></footer>
    </main>

    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail" role="dialog" aria-modal="true">
        <button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close"><X size={18}/></button>
        <div className="overline">{categoryName(selectedJob.category)}</div>
        <h2>{selectedJob.title}</h2>
        <p className="detail-poster">Posted by {profileMap.get(selectedJob.poster_id)?.display_name || 'IMVU member'} · @{profileMap.get(selectedJob.poster_id)?.imvu_username || 'username'}</p>
        <div className="detail-budget">{money(selectedJob)} <span>· {selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</span></div>
        <div className="detail-copy">{selectedJob.description}</div>
        {selectedJob.skills?.length > 0 && <div className="detail-requirements"><h3>Skills</h3><div className="skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-requirements"><h3>Additional requirements</h3><p>{selectedJob.requirements}</p></div>}
        <div className="detail-actions"><button className="post-button" onClick={() => { if (!session) openAuth(); else setApplyOpen(true) }}>Apply for this job <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => void toggleSave(selectedJob)}><Bookmark size={15}/> Save job</button></div>
        <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
      </section>
    </div>}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false); setProfileMenu(false) }} onSaved={profile => { setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setProfileEditOpen(false); setProfileMenu(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id}/>}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
  </div>
}


function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState({ display_name: '', imvu_username: '', avatar_url: '', banner_url: '', bio: '', specialties: '', services: '', availability: 'available', profile_visibility: 'public' })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, banner_url, bio, specialties, services, availability, profile_visibility')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setForm({
        display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
        avatar_url: data.avatar_url ?? '', banner_url: data.banner_url ?? '', bio: data.bio ?? '',
        specialties: (data.specialties ?? []).join(', '), services: (data.services ?? []).join(', '),
        availability: data.availability ?? 'available', profile_visibility: data.profile_visibility ?? 'public',
      })
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  async function uploadProfileImage(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading(kind)
    setError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', `${data.publicUrl}?v=${Date.now()}`)
    setUploading(null)
  }

  async function removeProfileImage(kind: 'avatar' | 'banner') {
    if (!supabase) return
    const path = `${userId}/${kind}`
    const { error: removeError } = await supabase.storage.from('profile-media').remove([path])
    if (removeError) { setError(removeError.message); return }
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', '')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const list = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))].slice(0, 20)
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null, banner_url: form.banner_url.trim() || null,
      bio: form.bio.trim() || null, specialties: list(form.specialties), services: list(form.services),
      availability: form.availability, profile_visibility: form.profile_visibility,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSaved(data as Profile)
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><div className="overline">YOUR PUBLIC PRESENCE</div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile picture</span>
          <div className="profile-media-control">
            <div className="profile-media-preview avatar-preview">{form.avatar_url ? <img src={form.avatar_url} alt="Profile preview"/> : <UserRound size={22}/>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'avatar' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('avatar', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('avatar')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile banner <span className="optional">Optional</span></span>
          <div className="profile-media-control">
            <div className="profile-media-preview banner-preview">{form.banner_url ? <img src={form.banner_url} alt="Banner preview"/> : <span>No banner selected</span>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'banner' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('banner', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.banner_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('banner')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Separate with commas, up to 20</span><input value={form.specialties} onChange={event => set('specialties', event.target.value)} placeholder="Clothing textures, room design, graphics"/></label>
        <label>Services <span className="optional">Separate with commas, up to 20</span><input value={form.services} onChange={event => set('services', event.target.value)} placeholder="Custom outfits, product previews, commissions"/></label>
        <div className="form-two">
          <label>Availability<ThemedSelect value={form.availability} onChange={value => set('availability', value)} options={[{value:'available',label:'Available'},{value:'limited',label:'Limited availability'},{value:'unavailable',label:'Unavailable'}]}/></label>
          <label>Profile visibility<ThemedSelect value={form.profile_visibility} onChange={value => set('profile_visibility', value)} options={[{value:'public',label:'Public in talent directory'},{value:'hidden',label:'Hidden from directory'}]}/></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function ThemedSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)?.label ?? value
  return <div className="themed-select">
    <button type="button" className={open ? "themed-select-trigger open" : "themed-select-trigger"} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? "select-chevron expanded" : "select-chevron"}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "themed-select-option selected" : "themed-select-option"} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

function PostJobModal({ onClose, onCreated, userId }: { onClose: () => void; onCreated: (job: Job) => void; userId: string }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, job_type: 'one_off', description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const { data, error: insertError } = await supabase.from('jobs').insert(payload).select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').single()
    if (insertError) { setError(insertError.message); setBusy(false); return }
    onCreated(data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><div className="overline">CREATE A LISTING</div><h2>Post a job</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish listing'} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
      availability_date: availability || null,
    })
    if (submitError) { setError(submitError.message); setBusy(false); return }
    onSubmitted()
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true">
      <div className="modal-top"><div><div className="overline">JOB APPLICATION</div><h2>{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
      <p className="apply-hint">Introduce yourself and explain why you're a good fit. Your VUDesk profile will be included automatically.</p>
      <form onSubmit={submit}>
        <label>Introduction <span className="optional">50–1,000 characters</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} minLength={50} maxLength={1000} rows={7} required placeholder="Tell the poster about your relevant experience, skills and approach."/></label>
        <label>Availability / possible start date <span className="optional">Optional</span><input type="date" value={availability} onChange={event => setAvailability(event.target.value)}/></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Only you and the job poster can see your application.</p><button className="post-button" disabled={busy || introduction.trim().length < 50}>{busy ? 'Submitting…' : 'Submit application'} <ArrowUpRight size={16}/></button></div>
      </form>
    </section>
  </div>
}
, INR: '₹', RUPEE: '₹', RUPEES: '₹',
    JPY: '¥', CNY: '¥', ZAR: 'R', GHS: 'GH₵', KES: 'KSh',
    IMVUCREDITS: 'IMVU Credits', IMVUCREDIT: 'IMVU Credits', CREDITS: 'IMVU Credits',
  }
  const currency = symbols[currencyKey] ?? (rawCurrency || '')
  const format = (value: number | null) => value == null || !Number.isFinite(Number(value))
    ? null
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(Number(value))
  const min = format(job.budget_min)
  const max = format(job.budget_max)
  if (job.budget_type === 'range') {
    if (!min && !max) return 'Budget not specified'
    return `${currency} ${min ?? '—'}–${max ?? '—'}`.trim()
  }
  return min ? `${currency} ${min}`.trim() : 'Budget not specified'
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [page, setPage] = useState<'jobs' | 'talent' | 'how'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [profileMenu, setProfileMenu] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [saved, setSaved] = useState<string[]>([])
  const pageSize = 10

  // Lock the document behind every modal while preserving the page's scroll position.
  useEffect(() => {
    const modalOpen = Boolean(selectedJob || profileEditOpen || postOpen || applyOpen)
    if (!modalOpen) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, profileEditOpen, postOpen, applyOpen])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setChecking(false) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: queryError } = await supabase.from('jobs')
        .select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_max, budget_currency, positions_count, status, published_at, created_at')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(100)
      if (!alive) return
      if (queryError) { setError(queryError.message); setJobs([]); setProfiles([]); setLoading(false); return }
      const rows = (data ?? []) as Job[]
      setJobs(rows)
      const { data: people } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
        .eq('profile_visibility', 'public').limit(200)
      if (alive) setProfiles((people ?? []) as Profile[])
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setSaved([]); return }
    supabase.from('saved_jobs').select('job_id').eq('user_id', session.user.id)
      .then(({ data }) => setSaved((data ?? []).map((row: { job_id: string }) => row.job_id)))
  }, [session])

  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true); setProfileMenu(false) }
  async function toggleSave(job: Job) {
    if (!session) { openAuth(); return }
    if (!supabase) return
    const isSaved = saved.includes(job.id)
    const result = isSaved
      ? await supabase.from('saved_jobs').delete().eq('user_id', session.user.id).eq('job_id', job.id)
      : await supabase.from('saved_jobs').insert({ user_id: session.user.id, job_id: job.id })
    if (!result.error) setSaved(current => isSaved ? current.filter(id => id !== job.id) : [...current, job.id])
  }

  if (checking) return <div className="site-loading">Loading VUDesk…</div>
  if (authOpen) return <AuthScreen onAuthenticated={() => setAuthOpen(false)} initialMode={authMode} onBack={() => setAuthOpen(false)} />

  return <div className="site-shell">
    <header className="site-header">
      <a className="wordmark" href="#" aria-label="VUDesk home" onClick={e => { e.preventDefault(); setPage('jobs'); setSearch('') }}><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === 'jobs' ? 'active' : ''} onClick={() => { setPage('jobs'); setPageNumber(1) }}>Find Jobs</button>
        <button className={page === 'talent' ? 'active' : ''} onClick={() => { setPage('talent'); setPageNumber(1) }}>Talent</button>
        <button className={page === 'how' ? 'active' : ''} onClick={() => setPage('how')}>How It Works</button>
      </nav>
      <div className="header-actions">
        <button className="post-button" onClick={() => session ? setPostOpen(true) : openAuth()}><Plus size={16}/> Post a Job</button>
        {session ? <div className="account-wrap">
          <button className="account-button" onClick={() => setProfileMenu(v => !v)} aria-label="Account menu"><UserRound size={17}/></button>
          {profileMenu && <div className="account-menu"><span>{session.user.email}</span><button onClick={() => { setProfileEditOpen(true); setProfileMenu(false) }}><UserRound size={15}/> Edit profile</button><button onClick={() => { void supabase?.auth.signOut(); setProfileMenu(false) }}><LogOut size={15}/> Sign out</button></div>}
        </div> : <button className="sign-in-button" onClick={() => openAuth('login')}>Sign in</button>}
      </div>
    </header>

    <main className="site-main">
      <section className="page-intro">
        <div><div className="overline">THE IMVU CREATIVE JOB BOARD</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : page === 'talent' ? 'Find the right creative.' : 'A better way to find creative work.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : page === 'talent' ? 'Discover IMVU creators, explore their work and find the right person for your project.' : 'VUDesk brings IMVU clients and creative talent together through clear job listings and direct introductions.'}</p>
        </div>
        <div className="intro-stat"><strong>{page === 'jobs' ? filteredJobs.length : page === 'talent' ? talent.length : '3'}</strong><span>{page === 'jobs' ? 'open opportunities' : page === 'talent' ? 'public profiles' : 'simple steps'}</span></div>
      </section>

      {page !== 'how' && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <div className="filter-row">
          <label><SlidersHorizontal size={15}/><ThemedSelect value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
          <label><ThemedSelect value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
        </div>}
      </section>}

      {page === 'how' ? <section className="how-page">
        <div className="how-intro"><span className="overline">HOW VUDESK WORKS</span><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find talent</h3><p>Apply with a short introduction, or explore public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Connect by mutual consent</h3><p>When a job poster is interested, both people can choose to exchange contact details. Discuss the project independently.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Explore talent</button></div>
      </section> : page === 'jobs' ? <section className="results-section">
        <div className="results-heading"><div><h2>Featured job postings</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results">Loading opportunities…</div> : error ? <div className="empty-results error-state">{error}</div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span>{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong>{money(job)}</strong><span>{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><button className={saved.includes(job.id) ? 'save-button saved' : 'save-button'} onClick={() => void toggleSave(job)} aria-label="Save job"><Bookmark size={16}/></button></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
      </section> : <section className="results-section">
        <div className="results-heading"><div><h2>Creator directory</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results">Loading creators…</div> : <div className="talent-list">{talent.map(person => <article className="talent-row" key={person.id}>
          <div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div>
          <div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div>
          <div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div>
        </article>)}</div>}
      </section>}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Explore talent</h2><span>Discover IMVU creatives</span></div><button className="text-link" onClick={() => setPage('talent')}>View all talent</button></div><div className="talent-list">{talent.slice(0,5).map(person => <article className="talent-row" key={person.id}><div className="talent-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'U').slice(0,1).toUpperCase()}</div><div className="talent-info"><h3>{person.display_name || 'IMVU member'} <span>@{person.imvu_username || 'username'}</span></h3><p>{person.bio || 'No bio added yet.'}</p><div className="skill-tags">{(person.specialties ?? []).slice(0,4).map(skill => <span key={skill}>{skill}</span>)}</div></div><div className="talent-status">{person.availability === 'available' ? 'Available' : person.availability === 'limited' ? 'Limited' : 'Unavailable'}</div></article>)}</div></section>}
      <footer className="site-footer"><span>VUDesk is an independent platform and is not affiliated with IMVU.</span><span>Find the work. Find the talent.</span></footer>
    </main>

    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail" role="dialog" aria-modal="true">
        <button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close"><X size={18}/></button>
        <div className="overline">{categoryName(selectedJob.category)}</div>
        <h2>{selectedJob.title}</h2>
        <p className="detail-poster">Posted by {profileMap.get(selectedJob.poster_id)?.display_name || 'IMVU member'} · @{profileMap.get(selectedJob.poster_id)?.imvu_username || 'username'}</p>
        <div className="detail-budget">{money(selectedJob)} <span>· {selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</span></div>
        <div className="detail-copy">{selectedJob.description}</div>
        {selectedJob.skills?.length > 0 && <div className="detail-requirements"><h3>Skills</h3><div className="skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-requirements"><h3>Additional requirements</h3><p>{selectedJob.requirements}</p></div>}
        <div className="detail-actions"><button className="post-button" onClick={() => { if (!session) openAuth(); else setApplyOpen(true) }}>Apply for this job <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => void toggleSave(selectedJob)}><Bookmark size={15}/> Save job</button></div>
        <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
      </section>
    </div>}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false); setProfileMenu(false) }} onSaved={profile => { setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setProfileEditOpen(false); setProfileMenu(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id}/>}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
  </div>
}


function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState({ display_name: '', imvu_username: '', avatar_url: '', banner_url: '', bio: '', specialties: '', services: '', availability: 'available', profile_visibility: 'public' })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, banner_url, bio, specialties, services, availability, profile_visibility')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setForm({
        display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
        avatar_url: data.avatar_url ?? '', banner_url: data.banner_url ?? '', bio: data.bio ?? '',
        specialties: (data.specialties ?? []).join(', '), services: (data.services ?? []).join(', '),
        availability: data.availability ?? 'available', profile_visibility: data.profile_visibility ?? 'public',
      })
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  async function uploadProfileImage(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading(kind)
    setError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', `${data.publicUrl}?v=${Date.now()}`)
    setUploading(null)
  }

  async function removeProfileImage(kind: 'avatar' | 'banner') {
    if (!supabase) return
    const path = `${userId}/${kind}`
    const { error: removeError } = await supabase.storage.from('profile-media').remove([path])
    if (removeError) { setError(removeError.message); return }
    set(kind === 'avatar' ? 'avatar_url' : 'banner_url', '')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const list = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))].slice(0, 20)
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null, banner_url: form.banner_url.trim() || null,
      bio: form.bio.trim() || null, specialties: list(form.specialties), services: list(form.services),
      availability: form.availability, profile_visibility: form.profile_visibility,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability, profile_visibility')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSaved(data as Profile)
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><div className="overline">YOUR PUBLIC PRESENCE</div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile picture</span>
          <div className="profile-media-control">
            <div className="profile-media-preview avatar-preview">{form.avatar_url ? <img src={form.avatar_url} alt="Profile preview"/> : <UserRound size={22}/>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'avatar' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('avatar', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('avatar')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <div className="profile-media-field">
          <span className="profile-media-label">Profile banner <span className="optional">Optional</span></span>
          <div className="profile-media-control">
            <div className="profile-media-preview banner-preview">{form.banner_url ? <img src={form.banner_url} alt="Banner preview"/> : <span>No banner selected</span>}</div>
            <div className="profile-media-actions">
              <label className="media-upload-button">{uploading === 'banner' ? 'Uploading…' : 'Choose image'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage('banner', event.target.files?.[0]); event.currentTarget.value = '' }}/></label>
              {form.banner_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage('banner')}>Remove</button>}
              <span className="profile-media-help">JPG, PNG, WebP or GIF · Max 8 MB</span>
            </div>
          </div>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Separate with commas, up to 20</span><input value={form.specialties} onChange={event => set('specialties', event.target.value)} placeholder="Clothing textures, room design, graphics"/></label>
        <label>Services <span className="optional">Separate with commas, up to 20</span><input value={form.services} onChange={event => set('services', event.target.value)} placeholder="Custom outfits, product previews, commissions"/></label>
        <div className="form-two">
          <label>Availability<ThemedSelect value={form.availability} onChange={value => set('availability', value)} options={[{value:'available',label:'Available'},{value:'limited',label:'Limited availability'},{value:'unavailable',label:'Unavailable'}]}/></label>
          <label>Profile visibility<ThemedSelect value={form.profile_visibility} onChange={value => set('profile_visibility', value)} options={[{value:'public',label:'Public in talent directory'},{value:'hidden',label:'Hidden from directory'}]}/></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function ThemedSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)?.label ?? value
  return <div className="themed-select">
    <button type="button" className={open ? "themed-select-trigger open" : "themed-select-trigger"} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><ChevronRight size={14} className={open ? "select-chevron expanded" : "select-chevron"}/>
    </button>
    {open && <><button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/><div className="themed-select-menu" role="listbox">
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "themed-select-option selected" : "themed-select-option"} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div></>}
  </div>
}

function PostJobModal({ onClose, onCreated, userId }: { onClose: () => void; onCreated: (job: Job) => void; userId: string }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, job_type: 'one_off', description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const { data, error: insertError } = await supabase.from('jobs').insert(payload).select('id, poster_id, title, category, job_type, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').single()
    if (insertError) { setError(insertError.message); setBusy(false); return }
    onCreated(data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><div className="overline">CREATE A LISTING</div><h2>Post a job</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish listing'} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
      availability_date: availability || null,
    })
    if (submitError) { setError(submitError.message); setBusy(false); return }
    onSubmitted()
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true">
      <div className="modal-top"><div><div className="overline">JOB APPLICATION</div><h2>{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
      <p className="apply-hint">Introduce yourself and explain why you're a good fit. Your VUDesk profile will be included automatically.</p>
      <form onSubmit={submit}>
        <label>Introduction <span className="optional">50–1,000 characters</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} minLength={50} maxLength={1000} rows={7} required placeholder="Tell the poster about your relevant experience, skills and approach."/></label>
        <label>Availability / possible start date <span className="optional">Optional</span><input type="date" value={availability} onChange={event => setAvailability(event.target.value)}/></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Only you and the job poster can see your application.</p><button className="post-button" disabled={busy || introduction.trim().length < 50}>{busy ? 'Submitting…' : 'Submit application'} <ArrowUpRight size={16}/></button></div>
      </form>
    </section>
  </div>
}
