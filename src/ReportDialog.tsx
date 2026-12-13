import { useState } from 'react'
import { Flag, X } from 'lucide-react'
import { supabase } from './lib/supabase'

type ReportTargetType = 'job' | 'profile' | 'application' | 'message' | 'user'

const reasons = [
  ['spam', 'Spam'],
  ['scam_or_fraud', 'Scam or fraud'],
  ['impersonation', 'Impersonation'],
  ['stolen_or_infringing_work', 'Stolen or infringing work'],
  ['harassment_or_abuse', 'Harassment or abuse'],
  ['misleading_listing', 'Misleading listing'],
  ['prohibited_content', 'Prohibited content'],
  ['other', 'Other'],
]

export default function ReportDialog({ reporterId, targetType, targetId, onClose, onSubmitted }: {
  reporterId: string
  targetType: ReportTargetType
  targetId: string
  onClose: () => void
  onSubmitted?: () => void
}) {
  const [reason, setReason] = useState('other')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    setError('')
    const { error: submitError } = await supabase.from('reports').insert({
      reporter_id: reporterId,
      target_type: targetType,
      target_id: targetId,
      reason,
      details: details.trim() || null,
    })
    if (submitError) {
      setError(submitError.message.includes('already reported')
        ? 'You have already reported this recently.'
        : submitError.message.includes('Report limit')
          ? 'You have reached the report limit. Try again later.'
          : 'Your report could not be submitted. Please try again.')
      setBusy(false)
      return
    }
    onSubmitted?.()
    onClose()
  }

  return <div className="detail-backdrop report-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <form className="message-delete-dialog message-report-dialog" role="dialog" aria-modal="true" aria-labelledby="report-dialog-title" onSubmit={submit}>
      <div className="message-delete-icon"><Flag size={19}/></div>
      <h2 id="report-dialog-title">Report {targetType === 'job' ? 'listing' : targetType === 'profile' ? 'profile' : 'application'}</h2>
      <p>Tell us why this content should be reviewed. Reports are private and sent to the moderation team.</p>
      <label className="message-report-label" htmlFor="report-dialog-reason">Reason</label>
      <select id="report-dialog-reason" value={reason} onChange={event => setReason(event.target.value)}>
        {reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <label className="message-report-label" htmlFor="report-dialog-details">Additional details <span>Optional</span></label>
      <textarea id="report-dialog-details" value={details} onChange={event => setDetails(event.target.value)} maxLength={2000} rows={3} placeholder="Add context that may help us review this report."/>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="message-delete-actions">
        <button type="button" className="message-delete-cancel" onClick={onClose} disabled={busy}><X size={14}/> Cancel</button>
        <button type="submit" className="message-delete-confirm" disabled={busy}>{busy ? 'Submitting…' : 'Submit report'}</button>
      </div>
    </form>
  </div>
}
