import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Clipboard, MessageCircle, Plus, RefreshCw, Wallet, X } from 'lucide-react'
import { supabase } from './lib/supabase'
import ThemedSelect from './ThemedSelect'

type Commission = {
  id: string
  creator_id: string
  client_profile_id: string | null
  title: string
  description: string | null
  client_name: string
  client_imvu_username: string | null
  status: string
  amount: number | null
  currency: string
  due_date: string | null
  created_at: string
  updated_at: string
}
type WorkspaceStats = { active: number; completed: number; pendingRequests: number; publishedListings: number }
const statuses = [
  ['request_submitted', 'Request submitted'], ['under_review', 'Under review'], ['creator_selected', 'Creator selected'],
  ['discussion', 'Discussion'], ['in_progress', 'In progress'],
  ['revision_requested', 'Revision requested'], ['paused', 'Paused'], ['ready_for_delivery', 'Ready for delivery'],
  ['completed', 'Completed'], ['declined', 'Declined'], ['cancelled', 'Cancelled'], ['expired', 'Expired'],
]
const terminalStatuses = new Set(['completed', 'declined', 'cancelled', 'expired'])
const statusLabel = (status: string) => statuses.find(([value]) => value === status)?.[1] ?? status.replaceAll('_', ' ')
const money = (amount: number | null, currency: string) => amount == null ? 'Not set' : currency === 'IMVU_CREDITS' ? `${amount.toLocaleString()} IMVU Credits` : currency === 'OTHER' ? `${amount.toLocaleString()} (other currency)` : new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
const emptyForm = { title: '', description: '', client_name: '', client_imvu_username: '', amount: '', currency: 'USD', due_date: '' }

export default function CommissionWorkspace({ userId, onMessage }: { userId: string; onMessage: (commissionId: string) => void }) {
  const [items, setItems] = useState<Commission[]>([])
  const [stats, setStats] = useState<WorkspaceStats>({ active: 0, completed: 0, pendingRequests: 0, publishedListings: 0 })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const loadRequestRef = useRef(0)

  useEffect(() => {
    if (!createOpen) return
    const previousBodyOverflow = document.body.style.overflow
    const previousHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousHtmlOverflow
    }
  }, [createOpen])

  const load = useCallback(async () => {
    const requestId = ++loadRequestRef.current
    if (!supabase) { setError('VUDesk is not connected to its database.'); setBusy(false); return }
    setBusy(true); setError('')
    const { data, error: queryError } = await supabase.from('commissions').select('id,creator_id,client_profile_id,title,description,client_name,client_imvu_username,status,amount,currency,due_date,created_at,updated_at')
      .or(`creator_id.eq.${userId},client_profile_id.eq.${userId}`)
      .order('updated_at', { ascending: false })
    if (requestId !== loadRequestRef.current) return
    if (queryError) { setError(queryError.message); setItems([]); setBusy(false); return }
    const rows = (data ?? []) as Commission[]
    setItems(rows)
    const [requestCount, listingCount] = await Promise.all([
      supabase.from('commission_requests').select('id', { count: 'exact', head: true }).eq('creator_id', userId).eq('status', 'submitted'),
      supabase.from('commission_listings').select('id', { count: 'exact', head: true }).eq('creator_id', userId).eq('status', 'published'),
    ])
    if (requestId !== loadRequestRef.current) return
    if (requestCount.error || listingCount.error) {
      setError(requestCount.error?.message ?? listingCount.error?.message ?? 'Could not load workspace data.')
    }
    setStats({
      active: rows.filter(row => !terminalStatuses.has(row.status)).length,
      completed: rows.filter(row => row.status === 'completed').length,
      pendingRequests: requestCount.count ?? 0,
      publishedListings: listingCount.count ?? 0,
    })
    setBusy(false)
  }, [userId])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('commission_invite')
    if (!token || !supabase) return
    const db = supabase
    window.history.replaceState(null, '', window.location.pathname + window.location.hash)
    let alive = true
    const accept = async () => {
      const { data, error: inviteError } = await db.rpc('accept_commission_invite', { p_token: token })
      if (!alive) return
      if (inviteError || !data) { setError(inviteError?.message ?? 'This invitation could not be accepted.'); return }
      setNotice('Commission invitation accepted. The project is now linked to your account.')
      setSelectedId(String(data))
      await load()
    }
    void accept()
    return () => { alive = false }
  }, [load])

  async function createCommission(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError(''); setNotice('')
    const { data, error: insertError } = await supabase.from('commissions').insert({
      creator_id: userId, title: form.title.trim(), description: form.description.trim() || null,
      client_name: form.client_name.trim(), client_imvu_username: form.client_imvu_username.trim() || null,
      amount: form.amount ? Number(form.amount) : null, currency: form.currency,
      due_date: form.due_date || null,
    }).select('id,creator_id,client_profile_id,title,description,client_name,client_imvu_username,status,source,amount,currency,due_date,delivery_url,created_at,updated_at').single()
    setSaving(false)
    if (insertError || !data) { setError(insertError?.message ?? 'Could not create this commission.'); return }
    setItems(current => [data as Commission, ...current]); setForm(emptyForm); setCreateOpen(false); setSelectedId(data.id)
  }

  async function updateStatus(item: Commission, status: string) {
    if (!supabase || item.creator_id !== userId) return
    setSaving(true); setError(''); setNotice('')
    const { data, error: updateError } = await supabase.from('commissions').update({ status }).eq('id', item.id).select('id,creator_id,client_profile_id,title,description,client_name,client_imvu_username,status,source,amount,currency,due_date,delivery_url,created_at,updated_at').single()
    setSaving(false)
    if (updateError || !data) { setError(updateError?.message ?? 'Could not update the commission.'); return }
    setItems(current => current.map(row => row.id === item.id ? data as Commission : row))
  }

  async function reopenCommission(item: Commission) {
    if (!supabase || item.creator_id !== userId || !terminalStatuses.has(item.status)) return
    setSaving(true); setError(''); setNotice('')
    const { error: reopenError } = await supabase.rpc('reopen_commission', { p_commission_id: item.id })
    setSaving(false)
    if (reopenError) { setError(reopenError.message); return }
    setItems(current => current.map(row => row.id === item.id ? { ...row, status: 'discussion', updated_at: new Date().toISOString() } : row))
    setNotice('Commission reopened and moved to Discussion.')
  }

  async function makeInvite(item: Commission) {
    if (!supabase || item.creator_id !== userId) return
    setSaving(true); setError(''); setNotice('')
    const { data, error: inviteError } = await supabase.rpc('create_commission_invite', { p_commission_id: item.id })
    setSaving(false)
    if (inviteError || !data) { setError(inviteError?.message ?? 'Could not create an invitation.'); return }
    const link = `${window.location.origin}/?commission_invite=${encodeURIComponent(String(data))}`
    try { await navigator.clipboard.writeText(link); setNotice('Invitation link copied. It expires in 7 days.') }
    catch { setNotice(link) }
  }


  return <section className="commission-workspace">
    <div className="commission-heading"><div><h1>Commissions</h1><p>Keep track of projects, clients and progress.</p></div><div className="commission-heading-actions"><button className="commission-secondary" onClick={() => void load()} disabled={busy}><RefreshCw size={15}/> Refresh</button><button className="post-button" onClick={() => { setCreateOpen(true); setError(''); setNotice('') }}><Plus size={16}/> New commission</button></div></div>
    {error && <div className="commission-alert commission-error" role="alert">{error}</div>}
    {notice && <div className="commission-alert commission-notice" role="status">{notice}</div>}
    <div className="commission-overview" aria-label="Creator workspace overview">
      <article><span>Active commissions</span><strong>{busy ? '—' : stats.active}</strong></article>
      <article><span>Awaiting requests</span><strong>{busy ? '—' : stats.pendingRequests}</strong></article>
      <article><span>Published services</span><strong>{busy ? '—' : stats.publishedListings}</strong></article>
      <article><span>Completed commissions</span><strong>{busy ? '—' : stats.completed}</strong></article>
    </div>
    {busy ? <div className="commission-empty">Loading commissions…</div> : items.length === 0 ? <div className="commission-empty"><Wallet size={25}/><strong>No commissions yet</strong><span>Create a commission to start tracking a project, or accept an invitation from a creator.</span><button className="post-button" onClick={() => setCreateOpen(true)}><Plus size={16}/> Create commission</button></div> :
      <div className="commission-list">{items.map(item => <article className={`commission-row${selectedId === item.id ? ' selected' : ''}`} key={item.id}>
        <button className="commission-row-main" onClick={() => { setSelectedId(selectedId === item.id ? null : item.id); setError(''); setNotice('') }}>
          <span className="commission-row-title"><strong>{item.title}</strong><small>{item.creator_id === userId ? `Client: ${item.client_name}` : 'Created by your connected creator'}</small></span>
          <span className={`commission-status status-${item.status}`}>{statusLabel(item.status)}</span>
          <span className="commission-row-amount">{money(item.amount, item.currency)}</span>
          <span className="commission-row-date">{item.due_date ? `Due ${new Date(item.due_date + 'T00:00:00').toLocaleDateString()}` : 'No due date'}</span>
        </button>
        {selectedId === item.id && <div className="commission-detail">
          {item.description && <p>{item.description}</p>}
          <div className="commission-detail-grid"><span><small>Client</small><strong>{item.client_name}{item.client_imvu_username ? ` · @${item.client_imvu_username}` : ''}</strong></span><span><small>Created</small><strong>{new Date(item.created_at).toLocaleDateString()}</strong></span><span><small>Due date</small><strong>{item.due_date ? new Date(item.due_date + 'T00:00:00').toLocaleDateString() : 'Not set'}</strong></span><span><small>Agreed amount</small><strong>{money(item.amount, item.currency)}</strong></span></div>
          {item.creator_id === userId ? <>
            <div className="commission-detail-actions">{terminalStatuses.has(item.status) ? <><span className={`commission-status status-${item.status}`}>{statusLabel(item.status)}</span><button className="commission-secondary" disabled={saving} onClick={() => void reopenCommission(item)}><RefreshCw size={15}/> Reopen commission</button></> : <label>Status<ThemedSelect value={item.status} disabled={saving} onChange={value => void updateStatus(item, value)} options={statuses.filter(([value]) => !terminalStatuses.has(value)).concat(statuses.filter(([value]) => terminalStatuses.has(value))).map(([value, label]) => ({value,label}))}/></label>}
              {!item.client_profile_id && <button className="commission-secondary" disabled={saving} onClick={() => void makeInvite(item)}><Clipboard size={15}/> Copy client invitation</button>}
              {item.client_profile_id && <><span className="commission-linked">Client account connected</span><button className="commission-secondary" onClick={() => onMessage(item.id)}><MessageCircle size={15}/> Open messages</button></>}
            </div>

          </> : <div className="commission-client-note"><p>This commission is managed by the creator. You can message them to discuss the project.</p><button className="commission-secondary" onClick={() => onMessage(item.id)}><MessageCircle size={15}/> Open messages</button></div>}
        </div>}
      </article>)}</div>}
    {createOpen && <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setCreateOpen(false) }}><section className="commission-modal commission-create-modal" role="dialog" aria-modal="true" aria-labelledby="commission-create-title"><div className="commission-modal-head"><div><span className="commission-modal-kicker">PROJECT TRACKING</span><h2 id="commission-create-title">New commission</h2><p>Add the agreed project details so both sides have a clear record.</p></div><button className="detail-close" onClick={() => setCreateOpen(false)} aria-label="Close"><X size={18}/></button></div><form id="commission-create-form" onSubmit={event => void createCommission(event)}><label className="commission-create-title-field">Project title<input required maxLength={120} value={form.title} onChange={event => setForm(current => ({ ...current, title: event.target.value }))} placeholder="What are you creating?"/></label><label className="commission-create-description-field">Project details<textarea rows={3} value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} placeholder="Scope, deliverables and any important details"/></label><div className="commission-form-grid"><label>Client name<input required maxLength={120} value={form.client_name} onChange={event => setForm(current => ({ ...current, client_name: event.target.value }))} placeholder="Client display name"/></label><label>Client IMVU username<input value={form.client_imvu_username} onChange={event => setForm(current => ({ ...current, client_imvu_username: event.target.value }))} placeholder="Optional"/></label><label>Agreed amount<input type="number" min="0" step="0.01" value={form.amount} onChange={event => setForm(current => ({ ...current, amount: event.target.value }))} placeholder="Optional"/></label><label>Currency<ThemedSelect value={form.currency} onChange={value => setForm(current => ({ ...current, currency: value }))} options={[{value:'USD',label:'USD'},{value:'NGN',label:'NGN'},{value:'EUR',label:'EUR'},{value:'GBP',label:'GBP'},{value:'CAD',label:'CAD'},{value:'AUD',label:'AUD'},{value:'IMVU_CREDITS',label:'IMVU Credits'},{value:'OTHER',label:'Other'}]}/></label><label>Due date<input type="date" value={form.due_date} onChange={event => setForm(current => ({ ...current, due_date: event.target.value }))}/></label></div></form><div className="commission-modal-actions"><button type="button" className="commission-secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</button><button type="submit" form="commission-create-form" className="post-button" disabled={saving}>{saving ? 'Saving…' : 'Create commission'}</button></div></section></div>}
  </section>
}
