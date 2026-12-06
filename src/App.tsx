import { useEffect, useMemo, useRef, useState } from 'react'
import { gsap } from 'gsap'
import type { Session } from '@supabase/supabase-js'
import AuthScreen from './AuthScreen'
import { supabase } from './lib/supabase'
import { ArrowUpRight, Bell, CalendarDays, Check, ClipboardList, Compass, ChevronDown, FilePlus2, LayoutDashboard, MessageSquare, Plus, Settings, Users, X, Pencil, LogOut, Trash2 } from 'lucide-react'

type Commission = { id: string; title: string; client_name: string; client_imvu_username: string | null; status: string; due_date: string | null; amount: number | null; currency: string; description: string | null; created_at: string }
type Profile = { display_name: string | null; imvu_username: string | null; bio: string | null; is_creator: boolean; availability: 'available' | 'limited' | 'unavailable'; avatar_url: string | null; banner_url: string | null }
const nav = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Commissions', icon: ClipboardList },
  { label: 'Clients', icon: Users },
  { label: 'Discover', icon: Compass },
  { label: 'Messages', icon: MessageSquare },
]
function formatCommissionStatus(status: string) {
  return status.split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
}
function formatDueDate(value: string | null) {
  if (!value) return 'No deadline'
  const date = new Date(value + 'T00:00:00')
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}
function formatMoney(value: number | null, currency: string) {
  if (value === null || Number.isNaN(Number(value))) return 'Amount not set'
  if (currency === 'IMVU_CREDITS') return `${new Intl.NumberFormat().format(value)} IMVU Credits`
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value)} ${currency}`
}
const activeStatuses = ['creator_selected', 'discussion', 'awaiting_payment', 'in_progress', 'revision_requested', 'paused', 'ready_for_delivery']
const commissionStatuses = [
  { value: 'request_submitted', label: 'Request submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'creator_selected', label: 'Creator selected' },
  { value: 'discussion', label: 'Discussion' },
  { value: 'awaiting_payment', label: 'Awaiting payment' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'revision_requested', label: 'Revision requested' },
  { value: 'paused', label: 'Paused' },
  { value: 'ready_for_delivery', label: 'Ready for delivery' },
  { value: 'completed', label: 'Completed' },
  { value: 'declined', label: 'Declined' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'expired', label: 'Expired' },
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
  const [active, setActive] = useState(() => {
    const savedPage = window.localStorage.getItem(`vudesk:last-page:${userId}`)
    return nav.some(item => item.label === savedPage) ? savedPage! : 'Overview'
  })
  useEffect(() => {
    window.localStorage.setItem(`vudesk:last-page:${userId}`, active)
  }, [active, userId])
  const [commissions, setCommissions] = useState<Commission[]>([])
  const [commissionLoading, setCommissionLoading] = useState(true)
  const [commissionSaving, setCommissionSaving] = useState(false)
  const [commissionError, setCommissionError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Commission | null>(null)
  const [deleteSaving, setDeleteSaving] = useState(false)
  const [selectedCommission, setSelectedCommission] = useState<Commission | null>(null)
  const [editingCommission, setEditingCommission] = useState(false)
  const [detailSaving, setDetailSaving] = useState(false)
  const [pendingStatus, setPendingStatus] = useState('')
  const [statusSaving, setStatusSaving] = useState(false)
  const [statusError, setStatusError] = useState('')
  const [detailForm, setDetailForm] = useState({ title: '', client_name: '', client_imvu_username: '', description: '', amount: '', currency: 'USD', due_date: '' })
  const [showCreate, setShowCreate] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showAccount, setShowAccount] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [availabilityOpen, setAvailabilityOpen] = useState(false)
  const [currencyOpen, setCurrencyOpen] = useState(false)
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false)
  const [mediaSaving, setMediaSaving] = useState<'avatar' | 'banner' | ''>('')
  const [profileLoading, setProfileLoading] = useState(true)
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileForm, setProfileForm] = useState({ display_name: '', imvu_username: '', bio: '', is_creator: false, availability: 'available' as Profile['availability'], avatar_url: '', banner_url: '' })
  const [toast, setToast] = useState('')
  const [form, setForm] = useState({ title: '', client: '', description: '', amount: '', currency: 'USD', due: '' })
  const mainRef = useRef<HTMLElement>(null)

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
    let alive = true
    async function loadCommissions() {
      if (!supabase) { setCommissionError('Database connection is not configured.'); setCommissionLoading(false); return }
      setCommissionLoading(true)
      const { data, error } = await supabase.from('commissions')
        .select('id, title, description, client_name, client_imvu_username, status, amount, currency, due_date, created_at')
        .eq('creator_id', userId)
        .order('created_at', { ascending: false })
      if (!alive) return
      if (error) setCommissionError(error.message)
      else { setCommissions((data ?? []) as Commission[]); setCommissionError('') }
      setCommissionLoading(false)
    }
    void loadCommissions()
    return () => { alive = false }
  }, [userId])

  useEffect(() => {
    const ctx = gsap.context(() => gsap.from('.animate-in', { y: 12, opacity: 0, duration: .45, stagger: .05, ease: 'power2.out', clearProps: 'all' }), mainRef)
    return () => ctx.revert()
  }, [active])
  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(id) }, [toast])

  const activeCount = commissions.filter(c => activeStatuses.includes(c.status)).length
  const pendingCount = commissions.filter(c => c.status === 'awaiting_payment').length
  const attentionCommissions = commissions.filter(c => ['awaiting_payment', 'revision_requested', 'ready_for_delivery', 'under_review'].includes(c.status)).slice(0, 4)
  const upcomingCommissions = useMemo(() => commissions.filter(c => c.due_date && c.status !== 'completed' && c.status !== 'cancelled' && c.status !== 'declined').sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '')).slice(0, 3), [commissions])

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
  function openCommission(commission: Commission) {
    setSelectedCommission(commission)
    setPendingStatus(commission.status)
    setStatusError('')
    setEditingCommission(false)
    setDetailForm({
      title: commission.title,
      client_name: commission.client_name,
      client_imvu_username: commission.client_imvu_username ?? '',
      description: commission.description ?? '',
      amount: commission.amount === null ? '' : String(commission.amount),
      currency: commission.currency,
      due_date: commission.due_date ?? '',
    })
  }

  async function saveCommissionDetails(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase || !selectedCommission || !detailForm.title.trim() || !detailForm.client_name.trim()) return
    const amount = detailForm.amount.trim() === '' ? null : Number(detailForm.amount)
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      setCommissionError('Enter a valid amount of zero or more.')
      return
    }
    setDetailSaving(true)
    setCommissionError('')
    const updates = {
      title: detailForm.title.trim(),
      client_name: detailForm.client_name.trim(),
      client_imvu_username: detailForm.client_imvu_username.trim() || null,
      description: detailForm.description.trim() || null,
      amount,
      currency: detailForm.currency,
      due_date: detailForm.due_date || null,
    }
    const { data, error } = await supabase.from('commissions').update(updates)
      .eq('id', selectedCommission.id).eq('creator_id', userId)
      .select('id, title, description, client_name, client_imvu_username, status, amount, currency, due_date, created_at')
      .single()
    setDetailSaving(false)
    if (error) { setCommissionError(error.message); return }
    const updated = data as Commission
    setCommissions(current => current.map(item => item.id === updated.id ? updated : item))
    setSelectedCommission(updated)
    setEditingCommission(false)
    setToast('Commission updated')
  }

  async function saveCommissionStatus() {
    if (!supabase || !selectedCommission || !pendingStatus || pendingStatus === selectedCommission.status) return
    if (!commissionStatuses.some(status => status.value === pendingStatus)) return
    setStatusSaving(true)
    setStatusError('')
    const { data, error } = await supabase.from('commissions').update({ status: pendingStatus })
      .eq('id', selectedCommission.id).eq('creator_id', userId)
      .select('id, title, description, client_name, client_imvu_username, status, amount, currency, due_date, created_at')
      .single()
    setStatusSaving(false)
    if (error) { setStatusError(error.message); return }
    const updated = data as Commission
    setCommissions(current => current.map(item => item.id === updated.id ? updated : item))
    setSelectedCommission(updated)
    setPendingStatus(updated.status)
    setToast('Commission status updated')
  }

  async function deleteCommission() {
    if (!supabase || !deleteTarget) return
    setDeleteSaving(true)
    setCommissionError('')
    const { error } = await supabase.from('commissions')
      .delete()
      .eq('id', deleteTarget.id)
      .eq('creator_id', userId)
    setDeleteSaving(false)
    if (error) {
      setCommissionError(error.message)
      setDeleteTarget(null)
      return
    }
    setCommissions(current => current.filter(commission => commission.id !== deleteTarget.id))
    if (selectedCommission?.id === deleteTarget.id) setSelectedCommission(null)
    setToast('Commission deleted')
    setDeleteTarget(null)
  }

  async function createCommission(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase || !form.title.trim() || !form.client.trim()) return
    setCommissionSaving(true)
    setCommissionError('')
    const amount = form.amount.trim() === '' ? null : Number(form.amount)
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      setCommissionError('Enter a valid amount of zero or more.')
      setCommissionSaving(false)
      return
    }
    const payload = {
      creator_id: userId,
      title: form.title.trim(),
      description: form.description.trim() || null,
      client_name: form.client.trim(),
      status: amount !== null && amount > 0 ? 'awaiting_payment' : 'discussion',
      source: 'manual',
      amount,
      currency: form.currency,
      due_date: form.due || null,
    }
    const { data, error } = await supabase.from('commissions')
      .insert(payload)
      .select('id, title, description, client_name, client_imvu_username, status, amount, currency, due_date, created_at')
      .single()
    setCommissionSaving(false)
    if (error) { setCommissionError(error.message); return }
    setCommissions(current => [data as Commission, ...current])
    setForm({ title: '', client: '', description: '', amount: '', currency: 'USD', due: '' })
    setShowCreate(false)
    setActive('Commissions')
    setToast('Commission saved')
  }

  return <div className="app-shell">
    <main className="main-area" ref={mainRef}>
      <div className="page-content">
        <header className="topbar">
          <a className="brand" href="#overview" aria-label="VUDesk overview"><img src="/assets/image%20logo.png" alt="VUDesk" /></a>
          <nav className="top-nav" aria-label="Main navigation">
            <div className="nav-pill">{nav.map(item => { const Icon = item.icon; return <button key={item.label} type="button" aria-current={active === item.label ? 'page' : undefined} className={'nav-item ' + (active === item.label ? 'active' : '')} onClick={() => { setActive(item.label); if (!['Overview', 'Commissions'].includes(item.label)) action(item.label) }}><Icon className="nav-icon" size={19} strokeWidth={1.8} aria-hidden="true"/><span>{item.label}</span></button> })}</div>
          </nav>
          <div className="top-actions">
            <div className="utility-wrap"><button className={'utility-button ' + (showNotifications ? 'selected' : '')} aria-label="Notifications" onClick={() => { setShowNotifications(!showNotifications); setShowSettings(false) }}><Bell size={21}/></button>{showNotifications && <div className="utility-popover"><strong>Notifications</strong><p><b>Payment reminder</b><span>Mika's commission is awaiting payment.</span></p><p><b>New message</b><span>Kairo sent you a message.</span></p></div>}</div>
            <div className="utility-wrap"><button className={'utility-button ' + (showSettings ? 'selected' : '')} aria-label="Settings" onClick={() => { setShowSettings(!showSettings); setShowNotifications(false); setShowAccount(false) }}><Settings size={21}/></button>{showSettings && <div className="utility-popover"><strong>Settings</strong><button onClick={() => action('Workspace settings')}>Workspace preferences</button><button onClick={() => action('Notification settings')}>Notifications</button><button onClick={() => action('Privacy settings')}>Privacy & security</button></div>}</div>
            <div className="utility-wrap"><button className={'profile-avatar ' + (showAccount ? 'selected' : '')} aria-label="Account and profile" title="Account and profile" onClick={() => { setShowAccount(!showAccount); setShowSettings(false); setShowNotifications(false) }}>{profileForm.avatar_url ? <img src={profileForm.avatar_url} alt=""/> : (profileForm.display_name.trim() || profileForm.imvu_username.trim() || 'U').charAt(0).toUpperCase()}</button>{showAccount && <div className="utility-popover account-popover">{profileForm.banner_url && <div className="account-banner" style={{ backgroundImage: `url(${profileForm.banner_url})` }} />}<div className="account-summary"><span className="account-avatar">{profileForm.avatar_url ? <img src={profileForm.avatar_url} alt=""/> : (profileForm.display_name.trim() || profileForm.imvu_username.trim() || 'U').charAt(0).toUpperCase()}</span><div><strong>{profileForm.display_name || 'Your account'}</strong><small>@{profileForm.imvu_username || 'IMVU username not set'}</small></div></div><div className="account-bio">{profileForm.bio || 'Add a short bio to introduce yourself.'}</div><div className="account-meta">{profileForm.is_creator ? 'Creator' : 'Member'} · {profileForm.availability === 'available' ? 'Available' : profileForm.availability === 'limited' ? 'Limited availability' : 'Unavailable'}</div><button className="account-edit" onClick={() => { setShowProfile(true); setShowAccount(false); setProfileError('') }}><Pencil size={15}/> Edit profile</button><button className="account-signout" onClick={() => { setShowAccount(false); setShowSignOutConfirm(true) }}><LogOut size={15}/> Sign out</button></div>}</div>
          </div>
        </header>

        {active === 'Commissions' ? <section className="commission-page animate-in">
          <div className="commission-page-heading"><div><span className="eyebrow">WORKSPACE</span><h1>Commissions</h1><p>Track the projects you're managing.</p></div><button className="primary-button" onClick={() => { setCommissionError(''); setShowCreate(true) }}><Plus size={16}/> New commission</button></div>
          {commissionError && !showCreate && <p className="auth-alert error" role="alert">{commissionError}</p>}
          {commissionLoading ? <p className="empty-state">Loading commissions…</p> : commissions.length === 0 ? <div className="commission-empty"><ClipboardList size={25}/><h3>No commissions yet</h3><p>Add a commission to start tracking its progress, client and deadline.</p><button className="primary-button" onClick={() => { setCommissionError(''); setShowCreate(true) }}><Plus size={16}/> Create your first commission</button></div> : <div className="commission-list">{commissions.map(c => <article className="commission-row" key={c.id} role="button" tabIndex={0} aria-label={`Open commission ${c.title}`} onClick={() => openCommission(c)} onKeyDown={e => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCommission(c) } }}><div className="commission-main"><h3>{c.title}</h3><p>{c.client_name}{c.client_imvu_username ? ` · @${c.client_imvu_username}` : ''}</p>{c.description && <small>{c.description}</small>}</div><span className="commission-status">{formatCommissionStatus(c.status)}</span><div className="commission-meta"><strong>{formatMoney(c.amount, c.currency)}</strong><small>{formatDueDate(c.due_date)}</small></div><button type="button" className="commission-delete-button" aria-label={`Delete ${c.title}`} title="Delete commission" onClick={e => { e.stopPropagation(); setDeleteTarget(c) }}><Trash2 size={16}/></button></article>)}</div>}
        </section> : <>
        <div className="prototype-notice">Commission records are connected to your VUDesk account.</div>
        <section className="metrics-grid animate-in" aria-label="Workspace metrics">
          <Metric label="Active Commissions" value={String(activeCount)} suffix="of 5" />
          <Metric label="Awaiting Payment" value={String(pendingCount)} />
          <Metric label="Needs Attention" value={String(attentionCommissions.length)} />
          <Metric label="Total Commissions" value={String(commissions.length)} />
        </section>

        <section className="bottom-grid">
          <div className="section-block animate-in">
            <div className="section-heading"><h2>UPCOMING DEADLINES</h2></div>
            <div className="deadline-list">
              {upcomingCommissions.map(c => <div className="deadline-row" key={c.id}>
                <span className="deadline-date"><CalendarDays size={18}/></span>
                <span className="deadline-copy"><b>{c.title}</b><small>{c.client_name}</small></span>
                <span className="deadline-when">{formatDueDate(c.due_date)}<small>{c.due_date === new Date().toISOString().slice(0, 10) ? 'Due today' : 'Upcoming'}</small></span>
              </div>)}
              {!commissionLoading && upcomingCommissions.length === 0 && <p className="empty-state">No upcoming deadlines.</p>}
            </div>
          </div>
          <div className="section-block animate-in">
            <div className="section-heading"><h2>QUICK ACTIONS</h2></div>
            <div className="quick-grid">
              <QuickAction icon={<Plus size={21}/>} title="New Commission" onClick={() => { setCommissionError(''); setShowCreate(true) }} />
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
              {attentionCommissions.map(c => <div className="attention-row" key={c.id}>
                <span className={'status-pill ' + (c.status === 'awaiting_payment' ? 'danger' : 'warning')}>{formatCommissionStatus(c.status)}</span>
                <span className="attention-project">{c.title}<span>{c.client_name}</span></span>
                <button className="row-action" onClick={() => setActive('Commissions')}>View</button>
              </div>)}
              {!commissionLoading && attentionCommissions.length === 0 && <p className="empty-state">Nothing needs your attention.</p>}
            </div>
          </div>
          <div className="section-block animate-in">
            <div className="section-heading"><h2>RECENT ACTIVITIES</h2></div>
            <div className="activity-list"><p className="empty-state">Activity updates will appear here as you record payments and change commission statuses.</p></div>
          </div>
        </section>
        </>}

        <footer className="footer-note"><span>VUDesk · Your commissions, organised.</span><span>Independent platform for the IMVU community.</span></footer>
      </div>
    </main>

    {selectedCommission && <div className="modal-backdrop commission-detail-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !detailSaving) { setSelectedCommission(null); setEditingCommission(false); setCommissionError('') } }}><section className="modal commission-detail-modal" role="dialog" aria-modal="true" aria-labelledby="commission-detail-title"><div className="modal-head"><div><div className="eyebrow">COMMISSION DETAILS</div><h2 id="commission-detail-title">{editingCommission ? 'Edit commission' : selectedCommission.title}</h2><p>{editingCommission ? 'Update the project information below.' : `Created ${formatDueDate(selectedCommission.created_at.slice(0, 10))}`}</p></div><button className="icon-button" aria-label="Close dialog" disabled={detailSaving} onClick={() => { setSelectedCommission(null); setEditingCommission(false); setCommissionError('') }}><X size={19}/></button></div>{editingCommission ? <form onSubmit={saveCommissionDetails}><label>Commission title<input value={detailForm.title} onChange={e => setDetailForm({...detailForm,title:e.target.value})} maxLength={120} required/></label><label>Client name<input value={detailForm.client_name} onChange={e => setDetailForm({...detailForm,client_name:e.target.value})} maxLength={120} required/></label><label>Client IMVU username <span className="optional-label">Optional</span><input value={detailForm.client_imvu_username} onChange={e => setDetailForm({...detailForm,client_imvu_username:e.target.value})} maxLength={30}/></label><label>Project details <span className="optional-label">Optional</span><textarea value={detailForm.description} onChange={e => setDetailForm({...detailForm,description:e.target.value})} maxLength={2000} rows={3}/></label><div className="form-row"><label>Agreed amount<input type="text" inputMode="decimal" value={detailForm.amount} onChange={e => setDetailForm({...detailForm,amount:e.target.value})} placeholder="Not set" autoComplete="off"/></label><div className="detail-currency-field"><span className="detail-field-label">Currency</span><ThemedSelect value={detailForm.currency} ariaLabel="Currency" options={[{value:'USD',label:'USD'},{value:'EUR',label:'EUR'},{value:'GBP',label:'GBP'},{value:'CAD',label:'CAD'},{value:'AUD',label:'AUD'},{value:'IMVU_CREDITS',label:'IMVU Credits'},{value:'OTHER',label:'Other'}]} onChange={value => setDetailForm(current => ({...current,currency:value}))}/></div></div><label>Due date <span className="optional-label">Optional</span><input type="date" value={detailForm.due_date} onChange={e => setDetailForm({...detailForm,due_date:e.target.value})}/></label>{commissionError && <p className="auth-alert error" role="alert">{commissionError}</p>}<div className="modal-foot"><button type="button" className="secondary-button" disabled={detailSaving} onClick={() => { setEditingCommission(false); setCommissionError('') }}>Cancel</button><button type="submit" className="primary-button" disabled={detailSaving}>{detailSaving ? 'Saving…' : 'Save changes'}</button></div></form> : <><div className="commission-detail-content"><div className="commission-detail-status"><div className="commission-status-current"><small>CURRENT STATUS</small><span className="commission-status">{formatCommissionStatus(selectedCommission.status)}</span></div><div className="commission-status-editor"><label htmlFor="commission-status-select">Change status</label><div className="commission-status-controls"><ThemedSelect id="commission-status-select" ariaLabel="Change commission status" value={pendingStatus} disabled={statusSaving} options={commissionStatuses} onChange={value => { setPendingStatus(value); setStatusError('') }}/><button type="button" className="secondary-button" disabled={statusSaving || pendingStatus === selectedCommission.status} onClick={() => void saveCommissionStatus()}>{statusSaving ? 'Saving…' : 'Update status'}</button></div>{statusError && <p className="auth-alert error" role="alert">{statusError}</p>}</div></div><div className="commission-detail-grid"><div><small>CLIENT</small><strong>{selectedCommission.client_name}</strong>{selectedCommission.client_imvu_username && <span>@{selectedCommission.client_imvu_username}</span>}</div><div><small>AGREED AMOUNT</small><strong>{formatMoney(selectedCommission.amount,selectedCommission.currency)}</strong></div><div><small>DUE DATE</small><strong>{formatDueDate(selectedCommission.due_date)}</strong></div><div><small>CREATED</small><strong>{formatDueDate(selectedCommission.created_at.slice(0,10))}</strong></div></div><div className="commission-detail-description"><small>PROJECT DETAILS</small><p>{selectedCommission.description || 'No project details have been added.'}</p></div></div><div className="modal-foot"><button type="button" className="secondary-button" onClick={() => setDeleteTarget(selectedCommission)}><Trash2 size={14}/> Delete</button><button type="button" className="primary-button" onClick={() => { setCommissionError(''); setEditingCommission(true) }}><Pencil size={14}/> Edit details</button></div></>}</section></div>}
    {deleteTarget && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !deleteSaving) setDeleteTarget(null) }}><section className="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-commission-title"><div className="modal-head"><div><div className="eyebrow">DELETE COMMISSION</div><h2 id="delete-commission-title">Delete this commission?</h2><p><strong>{deleteTarget.title}</strong> will be permanently removed. Any payment records attached to it will also be deleted. This cannot be undone.</p></div><button className="icon-button" aria-label="Close dialog" disabled={deleteSaving} onClick={() => setDeleteTarget(null)}><X size={19}/></button></div><div className="modal-foot"><button type="button" className="secondary-button" disabled={deleteSaving} onClick={() => setDeleteTarget(null)}>Keep commission</button><button type="button" className="danger-button" disabled={deleteSaving} onClick={() => void deleteCommission()}><Trash2 size={15}/>{deleteSaving ? 'Deleting…' : 'Delete permanently'}</button></div></section></div>}
    {showSignOutConfirm && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowSignOutConfirm(false) }}><section className="modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby="signout-title"><div className="modal-head"><div><div className="eyebrow">ACCOUNT</div><h2 id="signout-title">Sign out of VUDesk?</h2><p>You will need to sign in again to access your workspace.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setShowSignOutConfirm(false)}><X size={19}/></button></div><div className="modal-foot"><button type="button" className="secondary-button" onClick={() => setShowSignOutConfirm(false)}>Cancel</button><button type="button" className="danger-button" onClick={() => { setShowSignOutConfirm(false); void onSignOut() }}><LogOut size={15}/> Sign out</button></div></section></div>}
    {showProfile && <div className="modal-backdrop profile-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowProfile(false) }}><section className="modal profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title"><div className="modal-head"><div><div className="eyebrow">YOUR ACCOUNT</div><h2 id="profile-modal-title">Profile settings</h2><p>Manage the details shown on your VUDesk profile.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setShowProfile(false)}><X size={19}/></button></div>{profileLoading ? <p className="profile-loading">Loading your profile…</p> : <form onSubmit={saveProfile}><div className="profile-cover-preview" style={profileForm.banner_url ? { backgroundImage: `url(${profileForm.banner_url})` } : undefined}><label className="media-upload-label">{mediaSaving === 'banner' ? 'Uploading…' : 'Change banner'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={!!mediaSaving} onChange={e => void uploadProfileMedia('banner', e.target.files?.[0])}/></label></div><div className="profile-picture-upload"><span className="profile-picture-preview">{profileForm.avatar_url ? <img src={profileForm.avatar_url} alt="Profile picture preview"/> : (profileForm.display_name || 'U').charAt(0).toUpperCase()}</span><label className="media-upload-label">{mediaSaving === 'avatar' ? 'Uploading…' : 'Add profile picture'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={!!mediaSaving} onChange={e => void uploadProfileMedia('avatar', e.target.files?.[0])}/></label><small>JPG, PNG, WEBP or GIF · max 5 MB</small></div><label>Display name<input value={profileForm.display_name} onChange={e => setProfileForm({...profileForm, display_name:e.target.value})} maxLength={60} required/></label><label>IMVU username<input value={profileForm.imvu_username} onChange={e => setProfileForm({...profileForm, imvu_username:e.target.value})} maxLength={30} required/></label><label>Bio<textarea value={profileForm.bio} onChange={e => setProfileForm({...profileForm, bio:e.target.value})} maxLength={300} rows={3} placeholder="A short introduction (optional)"/></label><div className="availability-field"><span className="availability-label">Availability</span><div className="availability-control"><button type="button" className="availability-trigger" aria-haspopup="menu" aria-expanded={availabilityOpen} onClick={() => setAvailabilityOpen(open => !open)}><span className="availability-current"><i className={`availability-dot ${profileForm.availability}`}/>{profileForm.availability === 'available' ? 'Available' : profileForm.availability === 'limited' ? 'Limited availability' : 'Unavailable'}</span><ChevronDown size={16}/></button>{availabilityOpen && <div className="availability-menu" role="menu">{([{value:'available',label:'Available',hint:'Accepting new commissions'},{value:'limited',label:'Limited availability',hint:'Taking a small number of commissions'},{value:'unavailable',label:'Unavailable',hint:'Not accepting new commissions'}] as const).map(option => <button type="button" role="menuitem" className={`availability-option ${profileForm.availability === option.value ? 'active' : ''}`} key={option.value} onClick={() => { setProfileForm(current => ({...current,availability:option.value})); setAvailabilityOpen(false) }}><i className={`availability-dot ${option.value}`}/><span><b>{option.label}</b><small>{option.hint}</small></span>{profileForm.availability === option.value && <Check size={15}/>}</button>)}</div>}</div></div><label className="profile-checkbox"><input type="checkbox" checked={profileForm.is_creator} onChange={e => setProfileForm({...profileForm, is_creator:e.target.checked})}/> I offer creative services on IMVU</label>{profileError && <p className="auth-alert error" role="alert">{profileError}</p>}<div className="modal-foot"><button type="button" className="secondary-button" onClick={() => setShowProfile(false)}>Cancel</button><button type="submit" className="primary-button" disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save profile'}</button></div></form>}</section></div>}
    {showCreate && <div className="modal-backdrop commission-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !commissionSaving) setShowCreate(false) }}><section className="modal commission-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-head"><div><div className="eyebrow">WORKSPACE</div><h2 id="modal-title">New commission</h2><p>Add a project you're managing.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => !commissionSaving && setShowCreate(false)}><X size={19}/></button></div><form onSubmit={createCommission}><label>Commission title<input autoFocus value={form.title} onChange={e => setForm({...form, title:e.target.value})} maxLength={120} placeholder="e.g. Custom outfit set" required/></label><label>Client name or IMVU username<input value={form.client} onChange={e => setForm({...form, client:e.target.value})} maxLength={120} placeholder="Who is this commission for?" required/></label><label>Project details <span className="optional-label">Optional</span><textarea value={form.description} onChange={e => setForm({...form, description:e.target.value})} maxLength={2000} rows={3} placeholder="What did you agree to create?"/></label><div className="form-row"><label>Agreed amount<input type="number" min="0" step="0.01" value={form.amount} onChange={e => setForm({...form, amount:e.target.value})} placeholder="Leave blank if not agreed"/></label><div className="currency-field"><span className="currency-label">Currency</span><div className="currency-control"><button type="button" className="currency-trigger" aria-haspopup="listbox" aria-expanded={currencyOpen} onClick={() => setCurrencyOpen(open => !open)}><span>{form.currency === 'IMVU_CREDITS' ? 'IMVU Credits' : form.currency === 'OTHER' ? 'Other' : form.currency}</span><ChevronDown size={16}/></button>{currencyOpen && <div className="currency-menu" role="listbox" aria-label="Choose currency">{([{value:'USD',label:'USD'},{value:'EUR',label:'EUR'},{value:'GBP',label:'GBP'},{value:'CAD',label:'CAD'},{value:'AUD',label:'AUD'},{value:'IMVU_CREDITS',label:'IMVU Credits'},{value:'OTHER',label:'Other'}] as const).map(option => <button type="button" role="option" aria-selected={form.currency === option.value} className={'currency-option ' + (form.currency === option.value ? 'active' : '')} key={option.value} onClick={() => { setForm(current => ({...current,currency:option.value})); setCurrencyOpen(false) }}>{option.label}{form.currency === option.value && <Check size={14}/>}</button>)}</div>}</div></div></div><label>Due date <span className="optional-label">Optional</span><input type="date" value={form.due} onChange={e => setForm({...form, due:e.target.value})}/></label>{commissionError && <p className="auth-alert error" role="alert">{commissionError}</p>}<div className="modal-foot"><button type="button" className="secondary-button" disabled={commissionSaving} onClick={() => setShowCreate(false)}>Cancel</button><button type="submit" className="primary-button" disabled={commissionSaving}>{commissionSaving ? 'Saving…' : 'Create commission'} <ArrowUpRight size={16}/></button></div></form><div className="demo-note">Your commission is saved privately to your VUDesk account.</div></section></div>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </div>
}

function ThemedSelect({id,ariaLabel,value,options,onChange,disabled=false}:{id?:string;ariaLabel:string;value:string;options:{value:string;label:string}[];onChange:(value:string)=>void;disabled?:boolean}) {
  const [open,setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function closeOnOutside(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])
  const selected = options.find(option => option.value === value)
  return <div className="themed-select" ref={rootRef}>
    <button id={id} type="button" className="themed-select-trigger" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => setOpen(current => !current)}>
      <span>{selected?.label ?? value}</span><ChevronDown size={16}/>
    </button>
    {open && <div className="themed-select-menu" role="listbox" aria-label={ariaLabel}>
      {options.map(option => <button type="button" role="option" aria-selected={value === option.value} className={'themed-select-option' + (value === option.value ? ' active' : '')} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>
        <span>{option.label}</span>{value === option.value && <Check size={14}/>}
      </button>)}
    </div>}
  </div>
}

function Metric({label,value,suffix}:{label:string;value:string;suffix?:string}) {
  return <article className="metric-card"><div className="metric-label">{label}</div><div className="metric-bottom"><div className="metric-value">{value}{suffix && <span>{suffix}</span>}</div><span className="metric-arrow"><ArrowUpRight size={25}/></span></div></article>
}
function QuickAction({icon,title,onClick}:{icon:React.ReactNode;title:string;onClick:()=>void}) {
  return <button className="quick-action" onClick={onClick}><span className="quick-icon">{icon}</span><b>{title}</b></button>
}
