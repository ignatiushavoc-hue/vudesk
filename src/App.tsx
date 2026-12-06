import { useEffect, useMemo, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { Activity, ArrowUpRight, Bell, CalendarDays, Check, ClipboardList, Compass, FilePlus2, LayoutDashboard, MessageSquare, Plus, Search, Settings, Users, Wallet, X, ChevronLeft, CircleHelp } from 'lucide-react'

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
const navGroups = [
  { title: 'WORKSPACE', items: [{ label: 'Overview', icon: LayoutDashboard }, { label: 'Commissions', icon: ClipboardList }, { label: 'Clients', icon: Users }] },
  { title: 'DISCOVERY', items: [{ label: 'Discover', icon: Compass }, { label: 'Messages', icon: MessageSquare, badge: '2' }] },
]
const attentionSamples = [
  { id: 1, status: 'Payment overdue', tone: 'danger', title: 'Gothic Bedroom', client: 'Ellie101', action: 'Open' },
  { id: 2, status: 'Revision requested', tone: 'warning', title: 'Custom Chain', client: 'Keemozin', action: 'Review' },
  { id: 3, status: 'Deadline approaching', tone: 'warning', title: 'Midnight leather set', client: 'Arielle', action: 'Open' },
  { id: 4, status: 'Awaiting review', tone: 'info', title: 'Cyberpunk room textures', client: 'Kairo', action: 'Review' },
]
const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value)

export default function App() {
  const [active, setActive] = useState('Overview')
  const [collapsed, setCollapsed] = useState(false)
  const [commissions, setCommissions] = useState<Commission[]>(() => {
    try { const raw = localStorage.getItem('vudesk-commissions'); return raw ? JSON.parse(raw) as Commission[] : seed } catch { return seed }
  })
  const [activity, setActivity] = useState(seedActivity)
  const [showCreate, setShowCreate] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [toast, setToast] = useState('')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({ title: '', client: '', amount: '', due: '' })
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => { localStorage.setItem('vudesk-commissions', JSON.stringify(commissions)) }, [commissions])
  useEffect(() => {
    const ctx = gsap.context(() => gsap.from('.animate-in', { y: 12, opacity: 0, duration: .45, stagger: .05, ease: 'power2.out', clearProps: 'all' }), mainRef)
    return () => ctx.revert()
  }, [active])
  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(id) }, [toast])

  const activeCount = commissions.filter(c => ['In progress', 'Revision'].includes(c.status)).length
  const pendingCount = commissions.filter(c => c.status === 'Awaiting payment').length
  const filteredCommissions = useMemo(() => commissions.filter(c => (c.title + ' ' + c.client + ' ' + c.status).toLowerCase().includes(search.toLowerCase())), [commissions, search])
  const filteredActivity = useMemo(() => activity.slice(0, 4), [activity])
  function action(label: string) { setToast(label + ' is not part of this first build yet.') }
  function createCommission(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim() || !form.client.trim()) return
    const client = form.client.trim()
    const item: Commission = { id: Date.now(), title: form.title.trim(), client, initials: client.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase(), status: 'Awaiting payment', due: form.due ? new Date(form.due + 'T00:00:00').toLocaleDateString('en', { month: 'short', day: 'numeric' }) : 'Not set', amount: Number(form.amount) || 0 }
    setCommissions(current => [item, ...current])
    setActivity(current => [{ id: Date.now(), text: 'New commission added', detail: client + ' · ' + item.title, time: 'Just now', kind: 'status' }, ...current])
    setForm({ title: '', client: '', amount: '', due: '' })
    setShowCreate(false)
    setToast('Commission added to your workspace')
  }

  return <div className={'app-shell ' + (collapsed ? 'sidebar-collapsed' : '')}>
    <aside className="sidebar">
      <div className="sidebar-brand">
        <a className="brand" href="#overview" aria-label="VUDesk overview"><img src="/assets/image%20logo.png" alt="VUDesk" /></a>
        <button className="collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label="Toggle sidebar"><ChevronLeft size={17}/></button>
      </div>
      <div className="workspace-label"><span className="workspace-avatar">W</span><span className="workspace-copy"><b>Creator workspace</b><small>Personal account</small></span></div>
      <nav className="side-nav" aria-label="Main navigation">
        {navGroups.map(group => <div className="nav-group" key={group.title}><div className="nav-group-title">{group.title}</div>{group.items.map(item => <button key={item.label} className={'side-nav-item ' + (active === item.label ? 'active' : '')} onClick={() => { setActive(item.label); if (item.label !== 'Overview') action(item.label) }}><item.icon size={18} strokeWidth={1.8}/><span>{item.label}</span>{item.badge && <i>{item.badge}</i>}{active === item.label && <em/>}</button>)}</div>)}
      </nav>
      <div className="sidebar-bottom"><button className="side-nav-item" onClick={() => action('Help centre')}><CircleHelp size={18}/><span>Help centre</span></button><button className="side-nav-item" onClick={() => { setShowSettings(!showSettings); setShowNotifications(false) }}><Settings size={18}/><span>Settings</span></button><div className="sidebar-user"><span className="user-avatar">W</span><span className="workspace-copy"><b>Wisdom</b><small>Creator account</small></span><button aria-label="Profile options" onClick={() => action('Profile menu')}>···</button></div></div>
    </aside>

    <main className="main-area" ref={mainRef}>
      <div className="page-content">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><b>/</b><strong>{active}</strong></div>
          <div className="top-actions">
            <label className="global-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search commissions..." /></label>
            <div className="utility-wrap"><button className={'utility-button ' + (showNotifications ? 'selected' : '')} aria-label="Notifications" onClick={() => { setShowNotifications(!showNotifications); setShowSettings(false) }}><Bell size={19}/><i/></button>{showNotifications && <div className="utility-popover"><strong>Notifications</strong><p><b>Payment reminder</b><span>Mika's commission is awaiting payment.</span></p><p><b>New message</b><span>Kairo sent you a message.</span></p></div>}</div>
            <button className="profile-avatar" aria-label="Open profile menu" onClick={() => action('Profile menu')}>W</button>
          </div>
        </header>

        <div className="ticker-strip"><span><i className="live-dot"/> WORKSPACE STATUS</span><b>{activeCount} ACTIVE</b><b>{pendingCount} AWAITING PAYMENT</b><b>{commissions.length} TOTAL PROJECTS</b><span className="ticker-right">SYNCED LOCALLY</span></div>

        <section className="page-intro animate-in">
          <div><div className="eyebrow"><span className="live-dot"/> YOUR WORKSPACE</div><h1>Good morning, Wisdom.</h1><p>Here's what's happening with your commissions today.</p></div>
          <button className="primary-button" onClick={() => setShowCreate(true)}><Plus size={17}/> New commission</button>
        </section>

        <section className="metrics-grid animate-in" aria-label="Workspace metrics">
          <Metric label="Active commissions" value={String(activeCount)} suffix=" / 5" note="Currently in progress" tone="violet"/>
          <Metric label="Awaiting payment" value={String(pendingCount)} note="Requires follow-up" tone="amber"/>
          <Metric label="Needs attention" value={String(attentionSamples.length)} note="Across your workspace" tone="rose"/>
          <Metric label="Outstanding balance" value={money(45)} note="Recorded demo balance" tone="blue"/>
        </section>

        <section className="table-panel animate-in">
          <div className="panel-heading"><div><span className="eyebrow">PROJECT TRACKER</span><h2>Commission overview</h2><p>Your latest projects and their current status.</p></div><button className="text-button" onClick={() => { setActive('Commissions'); action('All commissions') }}>View all <ArrowUpRight size={15}/></button></div>
          <div className="commission-table-wrap"><table className="commission-table"><thead><tr><th>COMMISSION</th><th>CLIENT</th><th>STATUS</th><th>DUE DATE</th><th className="align-right">AMOUNT</th><th></th></tr></thead><tbody>{filteredCommissions.slice(0, 5).map(c => <tr key={c.id}><td><div className="project-cell"><span className="project-mark">{c.initials}</span><b>{c.title}</b></div></td><td className="muted-cell">{c.client}</td><td><Status status={c.status}/></td><td className="muted-cell">{c.due}</td><td className="align-right amount-cell">{money(c.amount)}</td><td><button className="table-more" onClick={() => action('Commission details')} aria-label={'Open ' + c.title}>···</button></td></tr>)}</tbody></table>{filteredCommissions.length === 0 && <p className="empty-state">No commissions match your search.</p>}</div>
          <div className="panel-foot"><span>Showing {Math.min(filteredCommissions.length, 5)} of {filteredCommissions.length} commissions</span><span>Demo data · Saved in this browser</span></div>
        </section>

        <section className="lower-grid">
          <div className="surface-panel animate-in"><div className="panel-heading compact"><div><span className="eyebrow">FOLLOW UP</span><h2>Needs attention</h2></div><button className="icon-quiet" onClick={() => action('Attention queue')}><ArrowUpRight size={17}/></button></div><div className="attention-list">{attentionSamples.map(item => <div className="attention-row" key={item.id}><span className={'status-pill ' + item.tone}>{item.status}</span><span className="attention-project">{item.title}<small>{item.client}</small></span><button className="row-action" onClick={() => action(item.action === 'Review' ? 'Review request' : 'Commission details')}>{item.action}</button></div>)}</div></div>
          <div className="surface-panel animate-in"><div className="panel-heading compact"><div><span className="eyebrow">LATEST UPDATES</span><h2>Recent activity</h2></div><button className="icon-quiet" onClick={() => action('Activity history')}><ArrowUpRight size={17}/></button></div><div className="activity-list">{filteredActivity.map(item => <div className="activity-row" key={item.id}><span className={'activity-icon ' + item.kind}>{item.kind === 'payment' ? <Wallet size={17}/> : item.kind === 'message' ? <MessageSquare size={17}/> : <Activity size={17}/>}</span><span className="activity-copy"><b>{item.text}</b><small>{item.detail}</small></span><time>{item.time}</time></div>)}</div></div>
        </section>
        <footer className="footer-note"><span>VUDesk · Your commissions, organised.</span><span>Independent platform for the IMVU community.</span></footer>
      </div>
    </main>

    {showCreate && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowCreate(false) }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-head"><div><div className="eyebrow">WORKSPACE</div><h2 id="modal-title">New commission</h2><p>Add a project you're managing.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setShowCreate(false)}><X size={19}/></button></div><form onSubmit={createCommission}><label>Commission title<input autoFocus value={form.title} onChange={e => setForm({...form, title:e.target.value})} placeholder="e.g. Custom outfit set" required/></label><label>Client name<input value={form.client} onChange={e => setForm({...form, client:e.target.value})} placeholder="IMVU username or name" required/></label><div className="form-row"><label>Agreed amount (USD)<input type="number" min="0" value={form.amount} onChange={e => setForm({...form, amount:e.target.value})} placeholder="0"/></label><label>Due date<input type="date" value={form.due} onChange={e => setForm({...form, due:e.target.value})}/></label></div><div className="modal-foot"><button type="button" className="secondary-button" onClick={() => setShowCreate(false)}>Cancel</button><button type="submit" className="primary-button">Create commission <ArrowUpRight size={16}/></button></div></form><div className="demo-note">Demo workspace · Changes are saved in this browser only.</div></section></div>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </div>
}

function Metric({label,value,suffix,note,tone}:{label:string;value:string;suffix?:string;note:string;tone:string}) {
  return <article className={'metric-card ' + tone}><div className="metric-top"><span>{label}</span><span className="metric-icon"><ArrowUpRight size={17}/></span></div><div className="metric-value">{value}<small>{suffix}</small></div><div className="metric-note">{note}</div></article>
}
function Status({status}:{status:string}) {
  const tone = status === 'In progress' ? 'green' : status === 'Revision' ? 'amber' : 'violet'
  return <span className={'table-status ' + tone}><i/>{status}</span>
}
