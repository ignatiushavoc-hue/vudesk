import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react'
import { supabase } from './lib/supabase'
import ThemedSelect from './ThemedSelect'

type Suspension = { id: string; user_id: string; display_name: string | null; imvu_username: string | null; reason: string; expires_at: string | null; created_at: string }

type Report = {
  id: string
  reporter_id: string
  target_type: 'job' | 'profile' | 'application' | 'message' | 'user'
  target_id: string
  target_user_id: string | null
  reason: string
  details: string | null
  status: 'pending' | 'reviewing' | 'actioned' | 'dismissed'
  moderator_notes: string | null
  created_at: string
}

const reasonLabel = (value: string) => value.replaceAll('_', ' ')
const targetLabel = (value: string) => value === 'user' ? 'Account' : value[0].toUpperCase() + value.slice(1)

export default function ModerationDashboard() {
  const [allowed, setAllowed] = useState<boolean | null>(null)
  const [reports, setReports] = useState<Report[]>([])
  const [suspensions, setSuspensions] = useState<Suspension[]>([])
  const [reinstatementNotes, setReinstatementNotes] = useState<Record<string, string>>({})
  const [reinstatingId, setReinstatingId] = useState<string | null>(null)
  const [filter, setFilter] = useState('open')
  const [queuePage, setQueuePage] = useState(0)
  const [hasMoreReports, setHasMoreReports] = useState(false)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [days, setDays] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [contexts, setContexts] = useState<Record<string, Record<string, unknown>>>({})
  const [contextBusyId, setContextBusyId] = useState<string | null>(null)
  const loadRequestRef = useRef(0)

  const load = useCallback(async () => {
    const requestId = ++loadRequestRef.current
    if (!supabase) { setAllowed(false); setError('VUDesk is not connected to its database.'); setLoading(false); return }
    setLoading(true)
    setError('')
    const { data: permission, error: permissionError } = await supabase.rpc('is_vudesk_moderator')
    if (requestId !== loadRequestRef.current) return
    if (permissionError) {
      setAllowed(false)
      setError(permissionError.message)
      setLoading(false)
      return
    }
    setAllowed(Boolean(permission))
    if (!permission) { setReports([]); setSuspensions([]); setLoading(false); return }
    const [{ data, error: queryError }, { data: suspensionRows, error: suspensionError }] = await Promise.all([
      supabase.rpc('get_vudesk_moderation_reports', { p_limit: 201, p_offset: queuePage * 200 }),
      supabase.rpc('get_vudesk_active_suspensions'),
    ])
    if (requestId !== loadRequestRef.current) return
    if (queryError) setError(queryError.message)
    else {
      const pageRows = (data ?? []) as Report[]
      setHasMoreReports(pageRows.length > 200)
      setReports(pageRows.slice(0, 200))
    }
    if (suspensionError) setError(current => current ? current + ' · ' + suspensionError.message : suspensionError.message)
    else setSuspensions((suspensionRows ?? []) as Suspension[])
    setLoading(false)
  }, [queuePage])

  useEffect(() => { void load() }, [load])

  async function viewContext(report: Report) {
    if (!supabase || contextBusyId) return
    if (contexts[report.id]) {
      setContexts(current => { const next = { ...current }; delete next[report.id]; return next })
      return
    }
    setContextBusyId(report.id)
    setError('')
    const { data, error: contextError } = await supabase.rpc('get_vudesk_report_context', { p_report_id: report.id })
    setContextBusyId(null)
    if (contextError) { setError(contextError.message); return }
    const payload = data as { content?: Record<string, unknown> } | null
    setContexts(current => ({ ...current, [report.id]: payload?.content ?? {} }))
  }

  async function resolve(report: Report, status: 'reviewing' | 'actioned' | 'dismissed', action: 'none' | 'hide_content' | 'suspend_user') {
    if (!supabase || busyId) return
    setBusyId(report.id)
    setError('')
    setNotice('')
    const selectedDays = days[report.id] ?? '7'
    const { error: actionError } = await supabase.rpc('resolve_vudesk_report', {
      p_report_id: report.id,
      p_status: status,
      p_moderator_notes: notes[report.id]?.trim() || null,
      p_action: action,
      p_suspend_days: action === 'suspend_user' ? (selectedDays === 'indefinite' ? null : Number(selectedDays)) : null,
    })
    setBusyId(null)
    if (actionError) { setError(actionError.message); return }
    setNotice(status === 'reviewing' ? 'Report moved to review.' : status === 'dismissed' ? 'Report dismissed.' : action === 'hide_content' ? 'Reported content hidden.' : 'Account suspended.')
    if (action === 'hide_content') {
      setContexts(current => current[report.id]
        ? { ...current, [report.id]: { ...current[report.id], moderation_hidden: true } }
        : current)
    }
    await load()
  }

  async function restoreContent(report: Report) {
    if (!supabase || busyId) return
    setBusyId(report.id)
    setError('')
    setNotice('')
    const { error: restoreError } = await supabase.rpc('restore_vudesk_report_content', {
      p_report_id: report.id,
      p_moderator_notes: notes[report.id]?.trim() || null,
    })
    setBusyId(null)
    if (restoreError) { setError(restoreError.message); return }
    setContexts(current => ({ ...current, [report.id]: { ...current[report.id], moderation_hidden: false } }))
    setNotice('Reported content restored.')
    await load()
  }

  async function reinstate(suspension: Suspension) {
    if (!supabase || reinstatingId) return
    setReinstatingId(suspension.id)
    setError('')
    setNotice('')
    const { error: reinstateError } = await supabase.rpc('reinstate_vudesk_user', {
      p_suspension_id: suspension.id,
      p_moderator_notes: reinstatementNotes[suspension.id]?.trim() || null,
    })
    setReinstatingId(null)
    if (reinstateError) { setError(reinstateError.message); return }
    setNotice('Suspension lifted. Any other active suspensions on this account remain in effect.')
    await load()
  }
  const visible = reports.filter(report => filter === 'all' || (filter === 'open' ? report.status === 'pending' || report.status === 'reviewing' : report.status === filter))

  if (loading) return <section className="moderation-page"><p>Loading moderation queue…</p></section>
  if (allowed === false) return <section className="moderation-page"><div className="moderation-empty"><ShieldCheck size={24}/><h2>Moderator access required</h2><p>This area is restricted to accounts added to VUDesk’s moderator list.</p>{error && <p className="moderation-error">{error}</p>}</div></section>

  return <section className="moderation-page">
    <div className="moderation-heading"><div><span className="moderation-kicker">TRUST & SAFETY</span><h1>Moderation queue</h1><p>Review user reports and record decisions. All outcomes are checked and logged by the database.</p></div><button className="commission-secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    <section className="moderation-suspensions">
      <div className="moderation-section-heading"><div><h2>Active suspensions</h2><p>Lift a suspension early when the account is eligible for reinstatement.</p></div><strong>{suspensions.length}</strong></div>
      {!suspensions.length ? <p className="moderation-suspensions-empty">No active suspensions.</p> : <div className="moderation-suspension-list">{suspensions.map(suspension => <article className="moderation-suspension" key={suspension.id}>
        <div className="moderation-suspension-info"><strong>{suspension.display_name || "Unnamed account"}{suspension.imvu_username ? " · @" + suspension.imvu_username : ""}</strong><span>{suspension.reason}</span><small>{suspension.expires_at ? "Expires " + new Date(suspension.expires_at).toLocaleString() : "Indefinite suspension"} · Issued {new Date(suspension.created_at).toLocaleDateString()}</small></div>
        <div className="moderation-reinstate-controls"><input aria-label="Reinstatement note" maxLength={2000} placeholder="Optional audit note" value={reinstatementNotes[suspension.id] ?? ""} onChange={event => setReinstatementNotes(current => ({ ...current, [suspension.id]: event.target.value }))}/><button className="commission-secondary" disabled={reinstatingId === suspension.id} onClick={() => void reinstate(suspension)}>{reinstatingId === suspension.id ? "Lifting…" : "Reinstate account"}</button></div>
      </article>)}</div>}
    </section>
    <div className="moderation-stats"><div><strong>{reports.filter(r => r.status === 'pending' || r.status === 'reviewing').length}</strong><span>Open reports (this page)</span></div><div><strong>{reports.filter(r => r.status === 'actioned').length}</strong><span>Actioned (this page)</span></div><div><strong>{reports.filter(r => r.status === 'dismissed').length}</strong><span>Dismissed (this page)</span></div></div>
    <div className="moderation-toolbar"><label>Show</label><ThemedSelect value={filter} onChange={value => { setFilter(value); setQueuePage(0) }} ariaLabel="Filter reports" options={[{value:'open',label:'Open reports'},{value:'all',label:'All reports'},{value:'actioned',label:'Actioned'},{value:'dismissed',label:'Dismissed'}]}/></div>
    {error && <p className="moderation-error" role="alert">{error}</p>}
    {notice && <p className="moderation-notice" role="status">{notice}</p>}
    {!visible.length ? <div className="moderation-empty"><ShieldCheck size={24}/><h2>No reports here</h2><p>{filter === 'open' ? 'The open queue is clear.' : 'There are no reports in this view.'}</p></div> : <div className="moderation-list">
      {visible.map(report => <article className="moderation-report" key={report.id}>
        <div className="moderation-report-top"><div><span className="moderation-target">{targetLabel(report.target_type)} report</span><span className={`moderation-status status-${report.status}`}>{reasonLabel(report.status)}</span></div><time>{new Date(report.created_at).toLocaleString()}</time></div>
        <h2>{reasonLabel(report.reason)}</h2>
        {report.details && <p className="moderation-details">{report.details}</p>}
        <dl className="moderation-meta"><div><dt>Target ID</dt><dd>{report.target_id}</dd></div><div><dt>Reported account</dt><dd>{report.target_user_id ?? 'Unavailable'}</dd></div><div><dt>Reporter ID</dt><dd>{report.reporter_id}</dd></div></dl>
        <button className="commission-secondary moderation-context-toggle" disabled={contextBusyId === report.id} onClick={() => void viewContext(report)}>{contextBusyId === report.id ? 'Loading item…' : contexts[report.id] ? 'Hide reported item' : 'View reported item'}</button>
        {contexts[report.id] && <dl className="moderation-context">{Object.entries(contexts[report.id]).map(([key, value]) => <div key={key}><dt>{reasonLabel(key)}</dt><dd>{Array.isArray(value) ? value.join(', ') : String(value ?? '—')}</dd></div>)}</dl>}
        {contexts[report.id]?.moderation_hidden === true && contexts[report.id]?.account_deleted !== true && <button className="commission-secondary moderation-context-toggle" disabled={busyId === report.id} onClick={() => void restoreContent(report)}>{busyId === report.id ? 'Restoring…' : 'Restore content'}</button>}
        {report.moderator_notes && <p className="moderation-previous-notes"><strong>Previous notes:</strong> {report.moderator_notes}</p>}
        {(report.status === 'pending' || report.status === 'reviewing') && <div className="moderation-actions">
          <label>Moderator notes<textarea rows={2} maxLength={2000} value={notes[report.id] ?? ''} onChange={event => setNotes(current => ({ ...current, [report.id]: event.target.value }))} placeholder="Record the reason for your decision (optional)"/></label>
          <div className="moderation-action-row">
            {report.status === 'pending' && <button className="commission-secondary" disabled={busyId === report.id} onClick={() => void resolve(report, 'reviewing', 'none')}>Mark reviewing</button>}
            {['job', 'profile', 'application'].includes(report.target_type) && <button className="commission-secondary" disabled={busyId === report.id} onClick={() => void resolve(report, 'actioned', 'hide_content')}>Hide content</button>}
            {report.target_user_id && <div className="moderation-suspend"><ThemedSelect ariaLabel="Suspension duration" value={days[report.id] ?? '7'} onChange={value => setDays(current => ({ ...current, [report.id]: value }))} options={[{value:'1',label:'1 day'},{value:'7',label:'7 days'},{value:'30',label:'30 days'},{value:'90',label:'90 days'},{value:'365',label:'365 days'},{value:'indefinite',label:'Indefinite'}]}/><button className="commission-secondary" disabled={busyId === report.id} onClick={() => void resolve(report, 'actioned', 'suspend_user')}>Suspend account</button></div>}
            <button className="moderation-dismiss" disabled={busyId === report.id} onClick={() => void resolve(report, 'dismissed', 'none')}>Dismiss</button>
          </div>
        </div>}
      </article>)}
    </div>}
    <div className="applications-pagination moderation-pagination"><span>Report page {queuePage + 1}</span><div><button type="button" className="commission-secondary" disabled={loading || queuePage === 0} onClick={() => setQueuePage(page => Math.max(0, page - 1))}>Previous</button><button type="button" className="commission-secondary" disabled={loading || !hasMoreReports} onClick={() => setQueuePage(page => page + 1)}>Next</button></div></div>
    <p className="moderation-footnote"><AlertTriangle size={14}/> Message and account reports can be dismissed or handled with an account suspension. Hiding is available for jobs, profiles and applications only.</p>
  </section>
}
