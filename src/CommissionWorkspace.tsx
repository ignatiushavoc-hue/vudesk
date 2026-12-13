import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Clipboard, MessageCircle, Plus, RefreshCw, Wallet, X } from 'lucide-react'
import { supabase } from './lib/supabase'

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
type Payment = { id: string; commission_id: string; entry_type: 'payment' | 'refund'; amount: number; payment_method: string | null; reference: string | null; recorded_at: string }
type WorkspaceStats = { active: number; completed: number; pendingRequests: number; publishedListings: number }
const statuses = [
  ['request_submitted', 'Request submitted'], ['under_review', 'Under review'], ['creator_selected', 'Creator selected'],
  ['discussion', 'Discussion'], ['awaiting_payment', 'Awaiting payment'], ['in_progress', 'In progress'],
  ['revision_requested', 'Revision requested'], ['paused', 'Paused'], ['ready_for_delivery', 'Ready for delivery'],
  ['completed', 'Completed'], ['declined', 'Declined'], ['cancelled', 'Cancelled'], ['expired', 'Expired'],
]
const terminalStatuses = new Set(['completed', 'declined', 'cancelled', 'expired'])
const statusLabel = (status: string) => statuses.find(([value]) => value === status)?.[1] ?? status.replaceAll('_', ' ')
const money = (amount: number | null, currency: string) => amount == null ? 'Not set' : currency === 'IMVU_CREDITS' ? `${amount.toLocaleString()} IMVU Credits` : currency === 'OTHER' ? `${amount.toLocaleString()} (other currency)` : new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
const emptyForm = { title: '', description: '', client_name: '', client_imvu_username: '', amount: '', currency: 'USD', due_date: '' }

export default function CommissionWorkspace({ userId, onMessage }: { userId: string; onMessage: (commissionId: string) => void }) {
  const [items, setItems] = useState<Commission[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [stats, setStats] = useState<WorkspaceStats>({ active: 0, completed: 0, pendingRequests: 0, publishedListings: 0 })
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [paymentForm, setPaymentForm] = useState({ amount: '', entry_type: 'payment', payment_method: '', reference: '', notes: '' })
  const loadRequestRef = useRef(0)
  const paymentRequestRef = useRef(0)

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
    const creatorRows = rows.filter(row => row.creator_id === userId)
    const owned = creatorRows.map(row => row.id)
    // Summary counts and payment history do not depend on one another.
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
    const requestId = ++paymentRequestRef.current
    if (!supabase || !selectedId) { setPayments([]); return }
    const selectedItem = items.find(item => item.id === selectedId)
    if (!selectedItem || selectedItem.creator_id !== userId) { setPayments([]); return }
    supabase.from('commission_payments').select('id,commission_id,entry_type,amount,payment_method,reference,recorded_at')
      .eq('commission_id', selectedId).order('recorded_at', { ascending: false })
      .then(({ data, error: paymentError }) => {
        if (requestId !== paymentRequestRef.current) return
        if (paymentError) { setError(paymentError.message); setPayments([]); return }
        setPayments((data ?? []) as Payment[])
      })
    return () => { paymentRequestRef.current++ }
  }, [items, selectedId, userId])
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

  const selected = useMemo(() => items.find(item => item.id === selectedId) ?? null, [items, selectedId])
  const selectedPayments = useMemo(() => selected ? payments.filter(payment => payment.commission_id === selected.id) : [], [payments, selected])
  const balance = selectedPayments.reduce((sum, payment) => sum + (payment.entry_type === 'refund' ? -Number(payment.amount) : Number(payment.amount)), 0)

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
    setNotice('Commission reopened and moved to Discussion. Its payment history is unchanged.')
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

  async function addPayment(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !selected || selected.creator_id !== userId) return
    const amount = Number(paymentForm.amount)
    if (!Number.isFinite(amount) || amount <= 0) { setError('Enter an amount greater than zero.'); return }
    setSaving(true); setError(''); setNotice('')
    const { error: insertError } = await supabase.from('commission_payments').insert({
      commission_id: selected.id, amount, entry_type: paymentForm.entry_type,
      payment_method: paymentForm.payment_method.trim() || null, reference: paymentForm.reference.trim() || null,
      notes: paymentForm.notes.trim() || null,
    })
    setSaving(false)
    if (insertError) { setError(insertError.message); return }
    setPaymentForm({ amount: '', entry_type: 'payment', payment_method: '', reference: '', notes: '' })
    setNotice('Payment record saved. This records an amount exchanged directly between you and the client; VUDesk does not process it.')
    await load()
  }

  return <section className="commission-workspace">
    <div className="commission-heading"><div><h1>Commissions</h1><p>Keep track of projects, clients, progress and payment records.</p></div><div className="commission-heading-actions"><button className="commission-secondary" onClick={() => void load()} disabled={busy}><RefreshCw size={15}/> Refresh</button><button className="post-button" onClick={() => { setCreateOpen(true); setError(''); setNotice('') }}><Plus size={16}/> New commission</button></div></div>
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
            <div className="commission-detail-actions">{terminalStatuses.has(item.status) ? <><span className={`commission-status status-${item.status}`}>{statusLabel(item.status)}</span><button className="commission-secondary" disabled={saving} onClick={() => void reopenCommission(item)}><RefreshCw size={15}/> Reopen commission</button></> : <label>Status<select value={item.status} disabled={saving} onChange={event => void updateStatus(item, event.target.value)}>{statuses.filter(([value]) => !terminalStatuses.has(value)).concat(statuses.filter(([value]) => terminalStatuses.has(value))).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
              {!item.client_profile_id && <button className="commission-secondary" disabled={saving} onClick={() => void makeInvite(item)}><Clipboard size={15}/> Copy client invitation</button>}
              {item.client_profile_id && <><span className="commission-linked">Client account connected</span><button className="commission-secondary" onClick={() => onMessage(item.id)}><MessageCircle size={15}/> Open messages</button></>}
            </div>
            <div className="commission-payments"><div className="commission-subheading"><h3>Payment records</h3><span>Net recorded: {money(balance, item.currency)}</span></div>
              {selectedPayments.length ? <div className="commission-payment-list">{selectedPayments.map(payment => <div className="commission-payment-row" key={payment.id}><span>{payment.entry_type === 'refund' ? 'Refund' : 'Payment'} · {new Date(payment.recorded_at).toLocaleDateString()}</span><strong>{payment.entry_type === 'refund' ? '−' : '+'}{money(Number(payment.amount), item.currency)}</strong>{payment.payment_method && <small>{payment.payment_method}</small>}{payment.reference && <small>Ref: {payment.reference}</small>}</div>)}</div> : <p className="commission-muted">No payment records yet.</p>}
              <form className="commission-payment-form" onSubmit={event => void addPayment(event)}><div className="commission-form-grid"><label>Entry type<select value={paymentForm.entry_type} onChange={event => setPaymentForm(current => ({ ...current, entry_type: event.target.value }))}><option value="payment">Payment received</option><option value="refund">Refund issued</option></select></label><label>Amount<input type="number" min="0.01" step="0.01" required value={paymentForm.amount} onChange={event => setPaymentForm(current => ({ ...current, amount: event.target.value }))}/></label><label>Method<input value={paymentForm.payment_method} onChange={event => setPaymentForm(current => ({ ...current, payment_method: event.target.value }))} placeholder="e.g. PayPal, bank transfer"/></label><label>Reference<input value={paymentForm.reference} onChange={event => setPaymentForm(current => ({ ...current, reference: event.target.value }))} placeholder="Optional transaction reference"/></label></div><label>Notes<textarea rows={2} value={paymentForm.notes} onChange={event => setPaymentForm(current => ({ ...current, notes: event.target.value }))} placeholder="Optional private note"/></label><button className="post-button" type="submit" disabled={saving}>Save payment record</button></form>
            </div>
          </> : <div className="commission-client-note"><p>This commission is managed by the creator. You can message them to discuss its status or payment. VUDesk does not collect or hold commission payments.</p><button className="commission-secondary" onClick={() => onMessage(item.id)}><MessageCircle size={15}/> Open messages</button></div>}
        </div>}
      </article>)}</div>}
    {createOpen && <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setCreateOpen(false) }}><section className="commission-modal" role="dialog" aria-modal="true" aria-labelledby="commission-create-title"><div className="commission-modal-head"><h2 id="commission-create-title">New commission</h2><button className="detail-close" onClick={() => setCreateOpen(false)} aria-label="Close"><X size={18}/></button></div><form onSubmit={event => void createCommission(event)}><label>Project title<input required maxLength={120} value={form.title} onChange={event => setForm(current => ({ ...current, title: event.target.value }))} placeholder="What are you creating?"/></label><label>Project details<textarea rows={3} value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} placeholder="Scope, deliverables and any important details"/></label><div className="commission-form-grid"><label>Client name<input required maxLength={120} value={form.client_name} onChange={event => setForm(current => ({ ...current, client_name: event.target.value }))} placeholder="Client display name"/></label><label>Client IMVU username<input value={form.client_imvu_username} onChange={event => setForm(current => ({ ...current, client_imvu_username: event.target.value }))} placeholder="Optional"/></label><label>Agreed amount<input type="number" min="0" step="0.01" value={form.amount} onChange={event => setForm(current => ({ ...current, amount: event.target.value }))} placeholder="Optional"/></label><label>Currency<select value={form.currency} onChange={event => setForm(current => ({ ...current, currency: event.target.value }))}><option value="USD">USD</option><option value="NGN">NGN</option><option value="EUR">EUR</option><option value="GBP">GBP</option><option value="CAD">CAD</option><option value="AUD">AUD</option><option value="IMVU_CREDITS">IMVU Credits</option><option value="OTHER">Other</option></select></label><label>Due date<input type="date" value={form.due_date} onChange={event => setForm(current => ({ ...current, due_date: event.target.value }))}/></label></div><div className="commission-modal-actions"><button type="button" className="commission-secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</button><button type="submit" className="post-button" disabled={saving}>{saving ? 'Saving…' : 'Create commission'}</button></div></form></section></div>}
  </section>
}
