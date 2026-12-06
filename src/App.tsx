import { useEffect, useMemo, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { Activity, ArrowRight, Bell, CalendarDays, Check, ChevronRight, CircleHelp, ClipboardList, Clock3, Compass, CreditCard, Ellipsis, LayoutDashboard, Menu, MessageSquareText, Plus, Search, Settings, Sparkles, Users, X, Zap } from 'lucide-react'

type Commission = { id: number; title: string; client: string; initials: string; status: string; due: string; amount: number }
type ActivityItem = { id: number; text: string; detail: string; time: string; kind: 'payment' | 'message' | 'status' }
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
const nav = [{ label: 'Overview', icon: LayoutDashboard }, { label: 'Commissions', icon: ClipboardList }, { label: 'Clients', icon: Users }, { label: 'Discover', icon: Compass }, { label: 'Messages', icon: MessageSquareText }]
const money = (n: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n)

export default function App() {
  const [active, setActive] = useState('Overview')
  const [commissions, setCommissions] = useState<Commission[]>(() => {
    try { const raw = localStorage.getItem('vudesk-commissions'); return raw ? JSON.parse(raw) as Commission[] : seed } catch { return seed }
  })
  const [activity, setActivity] = useState(seedActivity)
  const [showCreate, setShowCreate] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [toast, setToast] = useState('')
  const [query, setQuery] = useState('')
  const [form, setForm] = useState({ title: '', client: '', amount: '', due: '' })
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => { localStorage.setItem('vudesk-commissions', JSON.stringify(commissions)) }, [commissions])
  useEffect(() => {
    const ctx = gsap.context(() => gsap.from('.animate-in', { y: 12, opacity: 0, duration: .5, stagger: .06, ease: 'power2.out', clearProps: 'all' }), mainRef)
    return () => ctx.revert()
  }, [active])
  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(id) }, [toast])

  const activeCount = commissions.filter(c => ['In progress', 'Revision'].includes(c.status)).length
  const pendingCount = commissions.filter(c => c.status === 'Awaiting payment').length
  const outstanding = commissions.filter(c => c.status !== 'Completed').reduce((sum, c) => sum + c.amount, 0)
  const filtered = useMemo(() => commissions.filter(c => `${c.title} ${c.client} ${c.status}`.toLowerCase().includes(query.toLowerCase())), [commissions, query])

  function createCommission(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim() || !form.client.trim()) return
    const client = form.client.trim()
    const item: Commission = { id: Date.now(), title: form.title.trim(), client, initials: client.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase(), status: 'Awaiting payment', due: form.due ? new Date(form.due + 'T00:00:00').toLocaleDateString('en', { month: 'short', day: 'numeric' }) : 'Not set', amount: Number(form.amount) || 0 }
    setCommissions(current => [item, ...current])
    setActivity(current => [{ id: Date.now(), text: 'Commission created', detail: `${item.client} · ${item.title}`, time: 'Just now', kind: 'status' }, ...current])
    setForm({ title: '', client: '', amount: '', due: '' }); setShowCreate(false); setToast('Commission added to your workspace')
  }
  function action(label: string) { setToast(`${label} is not part of this first build yet.`) }
  const today = new Date()
  const dateLabel = today.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <div className="brand"><span className="brand-mark">VU</span><span className="brand-name">VUDesk</span></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">{nav.map(item => <button key={item.label} className={`nav-item ${active === item.label ? 'active' : ''}`} onClick={() => { setActive(item.label); setMobileNav(false); if (item.label !== 'Overview') action(item.label) }}><item.icon size={18} strokeWidth={1.8}/><span>{item.label}</span>{item.label === 'Messages' && <span className="nav-count">2</span>}</button>)}</nav>
      <div className="sidebar-bottom"><button className="nav-item" onClick={() => action('Help centre')}><CircleHelp size={18}/><span>Help centre</span></button><button className="nav-item" onClick={() => action('Settings')}><Settings size={18}/><span>Settings</span></button><div className="profile-mini"><div className="avatar avatar-owner">W</div><div className="profile-copy"><strong>Wisdom</strong><span>Creator account</span></div><button className="icon-button" aria-label="Profile menu" onClick={() => action('Profile menu')}><Ellipsis size={19}/></button></div></div>
    </aside>
    {mobileNav && <button className="scrim" aria-label="Close menu" onClick={() => setMobileNav(false)} />}
    <main className="main-area" ref={mainRef}>
      <header className="topbar"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileNav(true)}><Menu size={20}/></button><div className="breadcrumb">Workspace <ChevronRight size={14}/> <strong>{active}</strong></div><div className="top-actions"><button className="search-trigger" onClick={() => document.getElementById('workspace-search')?.focus()}><Search size={16}/><span>Search</span><kbd>⌘ K</kbd></button><div className="notification-wrap"><button className={`icon-button notification-button ${showNotifications ? 'selected' : ''}`} aria-label="Notifications" onClick={() => setShowNotifications(!showNotifications)}><Bell size={18}/><i/></button>{showNotifications && <div className="notification-popover"><div className="popover-heading">Notifications <span>2 new</span></div><p><b>Payment reminder</b><small>Mika's commission is awaiting payment.</small></p><p><b>New message</b><small>Kairo sent you a message.</small></p></div>}</div><div className="top-avatar">W</div></div></header>
      <div className="page-content">
        <section className="page-heading animate-in"><div><div className="eyebrow">{dateLabel}</div><h1>Good morning, Wisdom<span>.</span></h1><p>Here's what's happening with your commissions today.</p></div><button className="primary-button" onClick={() => setShowCreate(true)}><Plus size={17}/> New commission</button></section>
        <section className="metrics-grid" aria-label="Workspace metrics">
          <Metric label="Active commissions" value={String(activeCount).padStart(2, '0')} note="Currently in progress" icon={<ClipboardList size={17}/>} />
          <Metric label="Pending payments" value={String(pendingCount).padStart(2, '0')} note="Awaiting payment" icon={<Clock3 size={17}/>} />
          <Metric label="Commission value" value={money(outstanding)} note="Agreed value across tracked work" icon={<CreditCard size={17}/>} />
          <Metric label="Completed this month" value="—" note="No completion data yet" icon={<Check size={17}/>} />
        </section>
        <section className="overview-grid">
          <div className="section-block animate-in"><div className="section-heading"><div><h2>Needs attention</h2><p>Items that may need your action</p></div><span className="count-pill">{pendingCount + commissions.filter(c => c.status === 'Revision').length}</span></div><div className="attention-list">
            {commissions.filter(c => ['Awaiting payment', 'Revision'].includes(c.status)).slice(0, 4).map(c => <Attention key={c.id} icon={c.status === 'Revision' ? <MessageSquareText size={17}/> : <CreditCard size={17}/>} title={c.status === 'Revision' ? 'Revision requested' : 'Payment is pending'} detail={`${c.client} · ${c.title}`} tag={c.status} onClick={() => action('Commission details')}/>)}
            {commissions.filter(c => ['Awaiting payment', 'Revision'].includes(c.status)).length === 0 && <div className="empty-state">You're all caught up.</div>}
          </div></div>
          <div className="section-block animate-in"><div className="section-heading"><div><h2>Recent activity</h2><p>The latest updates in your workspace</p></div><button className="text-button" onClick={() => action('Activity history')}>View all <ArrowRight size={14}/></button></div><div className="activity-list">{activity.slice(0, 4).map(item => <div className="activity-row" key={item.id}><div className={`activity-icon ${item.kind}`}>{item.kind === 'payment' ? <CreditCard size={16}/> : item.kind === 'message' ? <MessageSquareText size={16}/> : <Activity size={16}/>}</div><div className="activity-copy"><strong>{item.text}</strong><span>{item.detail}</span></div><time>{item.time}</time></div>)}</div></div>
        </section>
        <section className="bottom-grid">
          <div className="panel animate-in"><div className="section-heading"><div><h2>Upcoming deadlines</h2><p>Keep your work moving</p></div><button className="icon-button subtle" aria-label="More deadline options" onClick={() => action('Deadline options')}><Ellipsis size={19}/></button></div><div className="deadline-list">{commissions.filter(c => c.due !== 'Not set').slice(0, 3).map(c => <div className="deadline-row" key={c.id}><div className={`date-tile ${c.due === 'Today' ? 'urgent' : ''}`}><CalendarDays size={15}/></div><div className="deadline-copy"><strong>{c.title}</strong><span>{c.client}</span></div><span className={`deadline-status ${c.due === 'Today' ? 'urgent-text' : ''}`}>{c.due}</span></div>)}</div><button className="panel-link" onClick={() => action('All deadlines')}>View all deadlines <ArrowRight size={15}/></button></div>
          <div className="panel quick-panel animate-in"><div className="section-heading"><div><h2>Quick actions</h2><p>Get things done faster</p></div><Sparkles size={17} className="muted-icon"/></div><button className="quick-action" onClick={() => setShowCreate(true)}><span className="quick-icon"><Plus size={18}/></span><span><b>Add a commission</b><small>Track a new client project</small></span><ChevronRight size={17}/></button><button className="quick-action" onClick={() => action('Request form builder')}><span className="quick-icon"><ClipboardList size={18}/></span><span><b>Manage request forms</b><small>Let clients send you requests</small></span><ChevronRight size={17}/></button><button className="quick-action" onClick={() => action('Discover commissions')}><span className="quick-icon"><Zap size={18}/></span><span><b>Explore opportunities</b><small>Find work on the commission board</small></span><ChevronRight size={17}/></button></div>
        </section>
        <section className="commission-preview animate-in"><div className="section-heading"><div><h2>Active commissions</h2><p>A quick look at work in progress</p></div><button className="text-button" onClick={() => action('All commissions')}>View commissions <ArrowRight size={14}/></button></div><div className="table-tools"><label className="table-search"><Search size={15}/><input id="workspace-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search commissions or clients"/></label><span className="table-hint">{filtered.length} records</span></div><div className="table-wrap"><table><thead><tr><th>COMMISSION</th><th>CLIENT</th><th>STATUS</th><th>DUE DATE</th><th className="amount-cell">AMOUNT</th></tr></thead><tbody>{filtered.map(c => <tr key={c.id}><td><strong className="commission-title">{c.title}</strong><small className="mobile-client">{c.client}</small></td><td><span className="client-cell"><span className="avatar avatar-rose">{c.initials}</span>{c.client}</span></td><td><Status status={c.status}/></td><td className={c.due === 'Today' ? 'due-today' : ''}>{c.due}</td><td className="amount-cell">{money(c.amount)}</td></tr>)}</tbody></table>{filtered.length === 0 && <div className="empty-state">No commissions match your search.</div>}</div></section>
        <footer className="footer-note"><span>VUDesk <span className="dot-separator">·</span> Your commissions, organised.</span><span>Independent platform for the IMVU community.</span></footer>
      </div>
    </main>
    {showCreate && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowCreate(false) }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-head"><div><div className="eyebrow">WORKSPACE</div><h2 id="modal-title">New commission</h2><p>Add a project you're managing.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setShowCreate(false)}><X size={19}/></button></div><form onSubmit={createCommission}><label>Commission title<input autoFocus value={form.title} onChange={e => setForm({...form, title:e.target.value})} placeholder="e.g. Custom outfit set" required/></label><label>Client name<input value={form.client} onChange={e => setForm({...form, client:e.target.value})} placeholder="IMVU username or name" required/></label><div className="form-row"><label>Agreed amount (NGN)<input type="number" min="0" value={form.amount} onChange={e => setForm({...form, amount:e.target.value})} placeholder="0"/></label><label>Due date<input type="date" value={form.due} onChange={e => setForm({...form, due:e.target.value})}/></label></div><div className="modal-foot"><button type="button" className="secondary-button" onClick={() => setShowCreate(false)}>Cancel</button><button type="submit" className="primary-button">Create commission <ArrowRight size={16}/></button></div></form><div className="demo-note">Demo workspace · Changes are saved in this browser only.</div></section></div>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </div>
}
function Metric({label,value,note,icon}:{label:string;value:string;note:string;icon:React.ReactNode}) { return <article className="metric-card animate-in"><div className="metric-top"><span>{label}</span><span className="metric-icon">{icon}</span></div><div className="metric-value">{value}</div><div className="metric-bottom"><span>{note}</span></div></article> }
function Attention({icon,title,detail,tag,onClick}:{icon:React.ReactNode;title:string;detail:string;tag:string;onClick:()=>void}) { return <button className="attention-row" onClick={onClick}><span className="attention-icon">{icon}</span><span className="attention-copy"><b>{title}</b><small>{detail}</small></span><span className="attention-tag">{tag}</span><ChevronRight size={15} className="row-chevron"/></button> }
function Status({status}:{status:string}) { const type = status === 'In progress' ? 'progress' : status === 'Revision' ? 'revision' : 'pending'; return <span className={`status-badge ${type}`}><i/>{status}</span> }
