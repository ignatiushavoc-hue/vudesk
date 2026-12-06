import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { gsap } from 'gsap'
import type { Session } from '@supabase/supabase-js'
import AuthScreen from './AuthScreen'
import { supabase } from './lib/supabase'
import { Activity, ArrowUpRight, Bell, CalendarDays, Check, ClipboardList, Compass, ChevronDown, FilePlus2, LayoutDashboard, MessageSquare, Plus, Settings, Users, Wallet, X, Pencil, LogOut } from 'lucide-react'

type Commission = { id: number; title: string; client: string; initials: string; status: string; due: string; amount: number }
type ActivityItem = { id: number; text: string; detail: string; time: string; kind: 'payment' | 'message' | 'status' }
type Profile = { display_name: string | null; imvu_username: string | null; bio: string | null; is_creator: boolean; availability: 'available' | 'limited' | 'unavailable'; avatar_url: string | null; banner_url: string | null }
const seed: Commission[] = [
  { id: 1, title: 'Midnight leather set', client: 'Arielle', initials: 'AR', status: 'In progress', due: 'Today', amount: 12000 },
  { id: 2, title: 'Cyberpunk room textures', client: 'Kairo', initials: 'KA', status: 'Revision', due: 'Tomorrow', amount: 8500 },
  { id: 3, title: 'Custom avatar head', client: 'Mika', initials: 'MI', status: 'Awaiting payment', due: 'Dec 10', amount: 15000 },
  { id: 4, title: 'Chrome accessory pack', client: 'Noah', initials: 'NO', status: 'In progress', due: 'Dec 12', amount: 6000 },
]
const seedActivity: ActivityItem[] = [
  { id: 1, text: 'Payment recorded', detail: 'Arielle · Midnight leather set', time: '18 min ago', kind: 'payment' },
  { id: 2, text: 'New message', detail: 'Kairo · Cyberpunk room textures', time: '1 hour ago', kind: 'message' },
  { id: 3, text: 'Status updated', detail: 'Chrome accessory pack moved to In progress', time: 'Yesterday', kind: 'status' },
]
const nav = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Commissions', icon: ClipboardList },
  { label: 'Clients', icon: Users },
  { label: 'Discover', icon: Compass },
  { label: 'Messages', icon: MessageSquare },
]
const attentionSamples = [
  { id: 1, status: 'Payment Overdue', tone: 'danger', title: 'Gothic Bedroom', client: 'Ellie101', action: 'Open' },
  { id: 2, status: 'Revision Requested', tone: 'warning', title: 'Custom Chain', client: 'Keemozin', action: 'Review' },
  { id: 3, status: 'Deadline Approaching', tone: 'warning', title: 'Midnight leather set', client: 'Arielle', action: 'Open' },
  { id: 4, status: 'Awaiting Review', tone: 'review', title: 'Cyberpunk room textures', client: 'Kairo', action: 'Review' },
]

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    if (!supabase) {
      setCheckingSession(false)
      return
    }
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (alive) {
        setSession(data.session)
        setCheckingSession(false)
      }
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setCheckingSession(false)
    })
    return () => {
      alive = false
      listener.subscription.unsubscribe()
    }
  }, [])

  if (checkingSession) return <div className="auth-loading">Loading VUDesk…</div>
  if (!session) return <AuthScreen onAuthenticated={() => {}} />
  return <Dashboard userId={session.user.id} onSignOut={async () => { await supabase?.auth.signOut() }} />
}

function Dashboard({ userId, onSignOut }: { userId: string; onSignOut: () => void | Promise<void> }) {
  const [active, setActive] = useState('Overview')
  const [commissions, setCommissions] = useState<Commission[]>(seed)
  const [activity, setActivity] = useState(seedActivity)
  const [showCreate, setShowCreate] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showAccount, setShowAccount] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [availabilityOpen, setAvailabilityOpen] = useState(false)
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false)
  const [mediaSaving, setMediaSaving] = useState<'avatar' | 'banner' | ''>('')
  const [profileLoading, setProfileLoading] = useState(true)
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileForm, setProfileForm] = useState({ display_name: '', imvu_username: '', bio: '', is_creator: false, availability: 'available' as Profile['availability'], avatar_url: '', banner_url: '' })
  const [toast, setToast] = useState('')
  const [form, setForm] = useState({ title: '', client: '', amount: '', due: '' })
  const mainRef = useRef<HTMLElement>(null)
  const navPillRef = useRef<HTMLDivElement>(null)
  const navButtonRefs = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    let alive = true
    async function loadProfile() {
      if (!supabase) { setProfileLoading(false); return }
      const { data, error } = await supabase.from('profiles').select('display_name, imvu_username, bio, is_creator, availability, avatar_url, banner_url').eq('id', userId).maybeSingle()
      if (!alive) return
      if (error) { setProfileError(error.message); setProfileLoading(false); return }
      const loaded = (data ?? { display_name: '', imvu_username: '', bio: '', is_creator: false, availability: 'available', avatar_url: null, banner_url: null }) as Profile
      setProfileForm({ display_name: loaded.display_name ?? '', imvu_username: loaded.imvu_username ?? '', bio: loaded.bio ?? '', is_creator: loaded.is_creator, availability: loaded.availability, avatar_url: loaded.avatar_url ?? '', banner_url: loaded.banner_url ?? '' })
      setProfileLoading(false)
    }
    void loadProfile()
    return () => { alive = false }
  }, [userId])

  useEffect(() => {
    const ctx = gsap.context(() => gsap.from('.animate-in', { y: 12, opacity: 0, duration: .45, stagger: .05, ease: 'power2.out', clearProps: 'all' }), mainRef)
    return () => ctx.revert()
  }, [active])
  useLayoutEffect(() => {
    const container = navPillRef.current
    const selected = navButtonRefs.current[nav.findIndex(item => item.label === active)]
    const indicator = container?.querySelector<HTMLElement>('.nav-active-indicator')
    if (!container || !selected || !indicator) return

    const measure = () => {
      const containerRect = container.getBoundingClientRect()
      const buttonRect = selected.getBoundingClientRect()
      return {
        x: buttonRect.left - containerRect.left - container.clientLeft,
        y: buttonRect.top - containerRect.top - container.clientTop,
        width: buttonRect.width,
        height: buttonRect.height,
      }
    }

    const target = measure()
    const buttons = navButtonRefs.current.filter((button): button is HTMLButtonElement => button !== null)
    if (indicator.dataset.ready !== 'true') {
      gsap.set(indicator, target)
      buttons.forEach((button, index) => {
        gsap.set(button, { color: index === nav.findIndex(item => item.label === active) ? '#0b0c10' : '#e7e9ee' })
      })
      indicator.dataset.ready = 'true'
    } else {
      gsap.killTweensOf([indicator, ...buttons])
      // Keep every label light while the pill travels. Only darken the
      // destination label once the pill has fully arrived.
      gsap.set(buttons, { color: '#e7e9ee' })
      const timeline = gsap.timeline()
      timeline.to(indicator, { ...target, duration: 0.38, ease: 'power3.inOut' }, 0)
      timeline.set(selected, { color: '#0b0c10' })
    }

    const reposition = () => gsap.set(indicator, measure())
    const observer = new ResizeObserver(reposition)
    observer.observe(container)
    observer.observe(selected)
    window.addEventListener('resize', reposition)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', reposition)
    }
  }, [active])

  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(id) }, [toast])

  const activeCount = commissions.filter(c => ['In progress', 'Revision'].includes(c.status)).length
  const pendingCount = commissions.filter(c => c.status === 'Awaiting payment').length
  const filteredActivity = useMemo(() => activity.slice(0, 4), [activity])

  function action(label: string) { setToast(label + ' is not part of this first build yet.') }
  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setProfileSaving(true)
    setProfileError('')
    const { error } = await supabase.from('profiles').update({
      display_name: profileForm.display_name.trim(),
      imvu_username: profileForm.imvu_username.trim(),
      bio: profileForm.bio.trim(),
      is_creator: profileForm.is_creator,
      availability: profileForm.availability,
    }).eq('id', userId)
    setProfileSaving(false)
    if (error) { setProfileError(error.message); return }
    setShowProfile(false)
    setToast('Profile saved')
  }
  async function uploadProfileMedia(kind: 'avatar' | 'banner', file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) { setProfileError('Choose a JPG, PNG, WEBP or GIF image.'); return }
    const maxBytes = kind === 'avatar' ? 5 * 1024 * 1024 : 8 * 1024 * 1024
    if (file.size > maxBytes) { setProfileError(`Image must be under ${kind === 'avatar' ? '5' : '8'} MB.`); return }
    setMediaSaving(kind); setProfileError('')
    const path = `${userId}/${kind}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, { upsert: true, contentType: file.type, cacheControl: '3600' })
    if (uploadError) { setProfileError(uploadError.message); setMediaSaving(''); return }
    const { data } = supabase.storage.from('profile-media').getPublicUrl(path)
    const column = kind === 'avatar' ? 'avatar_url' : 'banner_url'
    const { error: saveError } = await supabase.from('profiles').update({ [column]: data.publicUrl }).eq('id', userId)
    if (saveError) { setProfileError(saveError.message); setMediaSaving(''); return }
    setProfileForm(current => ({ ...current, [column]: data.publicUrl }))
    setMediaSaving(''); setToast(kind === 'avatar' ? 'Profile picture updated' : 'Profile banner updated')
  }
  function createCommission(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim() || !form.client.trim()) return
    const client = form.client.trim()
    const item: Commission = { id: Date.now(), title: form.title.trim(), client, initials: client.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase(), status: 'Awaiting payment', due: form.due ? new Date(form.due + 'T00:00:00').toLocaleDateString('en', { month: 'short', day: 'numeric' }) : 'Not set', amount: Number(form.amount) || 0 }
    setCommissions(current => [item, ...current])
    setActivity(current => [{ id: Date.now(), text: 'New Request Received', detail: client + ' · ' + item.title, time: 'Just now', kind: 'status' }, ...current])
    setForm({ title: '', client: '', amount: '', due: '' })
    setShowCreate(false)
    setToast('Commission added to your workspace')
  }

  return <div className="app-shell">
    <main className="main-area" ref={mainRef}>
      <div className="page-content">
        <header className="topbar">
          <a className="brand" href="#overview" aria-label="VUDesk overview"><img src="/assets/image%20logo.png" alt="VUDesk" /></a>
          <nav className="top-nav" aria-label="Main navigation">
            <div className="nav-pill" ref={navPillRef}><span className="nav-active-indicator" aria-hidden="true" />{nav.map((item, index) => { const Icon = item.icon; return <button key={item.label} ref={element => { navButtonRefs.current[index] = element }} type="button" aria-current={active === item.label ? 'page' : undefined} className={'nav-item ' + (active === item.label ? 'active' : '')} onClick={() => { setActive(item.label); if (item.label !== 'Overview') action(item.label) }}><Icon className="nav-icon" size={19} strokeWidth={1.8} aria-hidden="true"/><span>{item.label}</span></button> })}</div>
          </nav>
          <div className="top-actions">
            <div className="utility-wrap"><button className={'utility-button ' + (showNotifications ? 'selected' : '')} aria-label="Notifications" onClick={() => { setShowNotifications(!showNotifications); setShowSettings(false) }}><Bell size={21}/></button>{showNotifications && <div className="utility-popover"><strong>Notifications</strong><p><b>Payment reminder</b><span>Mika's commission is awaiting payment.</span></p><p><b>New message</b><span>Kairo sent you a message.</span></p></div>}</div>
            <div className="utility-wrap"><button className={'utility-button ' + (showSettings ? 'selected' : '')} aria-label="Settings" onClick={() => { setShowSettings(!showSettings); setShowNotifications(false); setShowAccount(false) }}><Settings size={21}/></button>{showSettings && <div className="utility-popover"><strong>Settings</strong><button onClick={() => action('Workspace settings')}>Workspace preferences</button><button onClick={() => action('Notification settings')}>Notifications</button><button onClick={() => action('Privacy settings')}>Privacy & security</button></div>}</div>
            <div className="utility-wrap"><button className={'profile-avatar ' + (showAccount ? 'selected' : '')} aria-label="Account and profile" title="Account and profile" onClick={() => { setShowAccount(!showAccount); setShowSettings(false); setShowNotifications(false) }}>{profileForm.avatar_url ? <img src={profileForm.avatar_url} alt=""/> : (profileForm.display_name.trim() || profileForm.imvu_username.trim() || 'U').charAt(0).toUpperCase()}</button>{showAccount && <div className="utility-popover account-popover">{profileForm.banner_url && <div className="account-banner" style={{ backgroundImage: `url(${profileForm.banner_url})` }} />}<div className="account-summary"><span className="account-avatar">{profileForm.avatar_url ? <img src={profileForm.avatar_url} alt=""/> : (profileForm.display_name.trim() || profileForm.imvu_username.trim() || 'U').charAt(0).toUpperCase()}</span><div><strong>{profileForm.display_name || 'Your account'}</strong><small>@{profileForm.imvu_username || 'IMVU username not set'}</small></div></div><div className="account-bio">{profileForm.bio || 'Add a short bio to introduce yourself.'}</div><div className="account-meta">{profileForm.is_creator ? 'Creator' : 'Member'} · {profileForm.availability === 'available' ? 'Available' : profileForm.availability === 'limited' ? 'Limited availability' : 'Unavailable'}</div><button className="account-edit" onClick={() => { setShowProfile(true); setShowAccount(false); setProfileError('') }}><Pencil size={15}/> Edit profile</button><button className="account-signout" onClick={() => { setShowAccount(false); setShowSignOutConfirm(true) }}><LogOut size={15}/> Sign out</button></div>}</div>
          </div>
        </header>

        <div className="prototype-notice">Workspace preview · Sample data only. Commission records are not connected yet.</div>
        <section className="metrics-grid animate-in" aria-label="Workspace metrics">
          <Metric label="Active Commissions" value={String(activeCount)} suffix="of 5" />
          <Metric label="Awaiting Payment" value={String(pendingCount)} />
          <Metric label="Needs Attention" value={String(attentionSamples.length)} />
          <Metric label="Outstanding Balance" value="45.00" suffix="USD" />
        </section>

        <section className="bottom-grid">
          <div className="section-block animate-in">
            <div className="section-heading"><h2>UPCOMING DEADLINES</h2></div>
            <div className="deadline-list">
              {commissions.filter(c => c.due !== 'Not set').slice(0, 3).map(c => <div className="deadline-row" key={c.id}>
                <span className="deadline-date"><CalendarDays size={18}/></span>
                <span className="deadline-copy"><b>{c.title}</b><small>{c.client}</small></span>
                <span className="deadline-when">{c.due}<small>{c.due === 'Today' ? 'Due today' : c.due === 'Tomorrow' ? '1 day left' : 'Upcoming'}</small></span>
              </div>)}
              {commissions.filter(c => c.due !== 'Not set').length === 0 && <p className="empty-state">No upcoming deadlines.</p>}
            </div>
          </div>
          <div className="section-block animate-in">
            <div className="section-heading"><h2>QUICK ACTIONS</h2></div>
            <div className="quick-grid">
              <QuickAction icon={<Plus size={21}/>} title="New Commission" onClick={() => setShowCreate(true)} />
              <QuickAction icon={<FilePlus2 size={21}/>} title="Create request form" onClick={() => action('Request form builder')} />
              <QuickAction icon={<Users size={21}/>} title="Add client" onClick={() => action('Add client')} />
              <QuickAction icon={<Compass size={21}/>} title="Browse requests" onClick={() => { setActive('Discover'); action('Browse requests') }} />
            </div>
          </div>
        </section>

        <section className="middle-grid">
          <div className="section-block animate-in">
            <div className="section-heading"><h2>NEEDS ATTENTION</h2></div>
            <div className="attention-list">
              {attentionSamples.map(item => <div className="attention-row" key={item.id}>
                <span className={'status-pill ' + item.tone}>{item.status}</span>
                <span className="attention-project">{item.title}<span>{item.client}</span></span>
                <button className="row-action" onClick={() => action(item.action === 'Review' ? 'Review request' : 'Commission details')}>{item.action}</button>
              </div>)}
            </div>
          </div>
          <div className="section-block animate-in">
            <div className="section-heading"><h2>RECENT ACTIVITIES</h2></div>
            <div className="activity-list">
              {filteredActivity.map(item => <div className="activity-row" key={item.id}>
                <span className={'activity-icon ' + item.kind}>{item.kind === 'payment' ? <Wallet size={18}/> : item.kind === 'message' ? <MessageSquare size={18}/> : <Activity size={18}/>}</span>
                <span className="activity-copy"><b>{item.text}</b><small>{item.detail}</small></span>
                <time>{item.time}</time>
              </div>)}
            </div>
          </div>
        </section>

        <footer className="footer-note"><span>VUDesk · Your commissions, organised.</span><span>Independent platform for the IMVU community.</span></footer>
      </div>
    </main>

    {showSignOutConfirm && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowSignOutConfirm(false) }}><section className="modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby="signout-title"><div className="modal-head"><div><div className="eyebrow">ACCOUNT</div><h2 id="signout-title">Sign out of VUDesk?</h2><p>You will need to sign in again to access your workspace.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setShowSignOutConfirm(false)}><X size={19}/></button></div><div className="modal-foot"><button type="button" className="secondary-button" onClick={() => setShowSignOutConfirm(false)}>Cancel</button><button type="button" className="danger-button" onClick={() => { setShowSignOutConfirm(false); void onSignOut() }}><LogOut size={15}/> Sign out</button></div></section></div>}
    {showProfile && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowProfile(false) }}><section className="modal profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title"><div className="modal-head"><div><div className="eyebrow">YOUR ACCOUNT</div><h2 id="profile-modal-title">Profile settings</h2><p>Manage the details shown on your VUDesk profile.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setShowProfile(false)}><X size={19}/></button></div>{profileLoading ? <p className="profile-loading">Loading your profile…</p> : <form onSubmit={saveProfile}><div className="profile-cover-preview" style={profileForm.banner_url ? { backgroundImage: `url(${profileForm.banner_url})` } : undefined}><label className="media-upload-label">{mediaSaving === 'banner' ? 'Uploading…' : 'Change banner'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={!!mediaSaving} onChange={e => void uploadProfileMedia('banner', e.target.files?.[0])}/></label></div><div className="profile-picture-upload"><span className="profile-picture-preview">{profileForm.avatar_url ? <img src={profileForm.avatar_url} alt="Profile picture preview"/> : (profileForm.display_name || 'U').charAt(0).toUpperCase()}</span><label className="media-upload-label">{mediaSaving === 'avatar' ? 'Uploading…' : 'Add profile picture'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={!!mediaSaving} onChange={e => void uploadProfileMedia('avatar', e.target.files?.[0])}/></label><small>JPG, PNG, WEBP or GIF · max 5 MB</small></div><label>Display name<input value={profileForm.display_name} onChange={e => setProfileForm({...profileForm, display_name:e.target.value})} maxLength={60} required/></label><label>IMVU username<input value={profileForm.imvu_username} onChange={e => setProfileForm({...profileForm, imvu_username:e.target.value})} maxLength={30} required/></label><label>Bio<textarea value={profileForm.bio} onChange={e => setProfileForm({...profileForm, bio:e.target.value})} maxLength={300} rows={3} placeholder="A short introduction (optional)"/></label><div className="availability-field"><span className="availability-label">Availability</span><div className="availability-control"><button type="button" className="availability-trigger" aria-haspopup="menu" aria-expanded={availabilityOpen} onClick={() => setAvailabilityOpen(open => !open)}><span className="availability-current"><i className={`availability-dot ${profileForm.availability}`}/>{profileForm.availability === 'available' ? 'Available' : profileForm.availability === 'limited' ? 'Limited availability' : 'Unavailable'}</span><ChevronDown size={16}/></button>{availabilityOpen && <div className="availability-menu" role="menu">{([{value:'available',label:'Available',hint:'Accepting new commissions'},{value:'limited',label:'Limited availability',hint:'Taking a small number of commissions'},{value:'unavailable',label:'Unavailable',hint:'Not accepting new commissions'}] as const).map(option => <button type="button" role="menuitem" className={`availability-option ${profileForm.availability === option.value ? 'active' : ''}`} key={option.value} onClick={() => { setProfileForm(current => ({...current,availability:option.value})); setAvailabilityOpen(false) }}><i className={`availability-dot ${option.value}`}/><span><b>{option.label}</b><small>{option.hint}</small></span>{profileForm.availability === option.value && <Check size={15}/>}</button>)}</div>}</div></div><label className="profile-checkbox"><input type="checkbox" checked={profileForm.is_creator} onChange={e => setProfileForm({...profileForm, is_creator:e.target.checked})}/> I offer creative services on IMVU</label>{profileError && <p className="auth-alert error" role="alert">{profileError}</p>}<div className="modal-foot"><button type="button" className="secondary-button" onClick={() => setShowProfile(false)}>Cancel</button><button type="submit" className="primary-button" disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save profile'}</button></div></form>}</section></div>}
    {showCreate && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowCreate(false) }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-head"><div><div className="eyebrow">WORKSPACE</div><h2 id="modal-title">New commission</h2><p>Add a project you're managing.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setShowCreate(false)}><X size={19}/></button></div><form onSubmit={createCommission}><label>Commission title<input autoFocus value={form.title} onChange={e => setForm({...form, title:e.target.value})} placeholder="e.g. Custom outfit set" required/></label><label>Client name<input value={form.client} onChange={e => setForm({...form, client:e.target.value})} placeholder="IMVU username or name" required/></label><div className="form-row"><label>Agreed amount (NGN)<input type="number" min="0" value={form.amount} onChange={e => setForm({...form, amount:e.target.value})} placeholder="0"/></label><label>Due date<input type="date" value={form.due} onChange={e => setForm({...form, due:e.target.value})}/></label></div><div className="modal-foot"><button type="button" className="secondary-button" onClick={() => setShowCreate(false)}>Cancel</button><button type="submit" className="primary-button">Create commission <ArrowUpRight size={16}/></button></div></form><div className="demo-note">Demo workspace · Changes are saved in this browser only.</div></section></div>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </div>
}

function Metric({label,value,suffix}:{label:string;value:string;suffix?:string}) {
  return <article className="metric-card"><div className="metric-label">{label}</div><div className="metric-bottom"><div className="metric-value">{value}{suffix && <span>{suffix}</span>}</div><span className="metric-arrow"><ArrowUpRight size={25}/></span></div></article>
}
function QuickAction({icon,title,onClick}:{icon:React.ReactNode;title:string;onClick:()=>void}) {
  return <button className="quick-action" onClick={onClick}><span className="quick-icon">{icon}</span><b>{title}</b></button>
}
