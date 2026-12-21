import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Send } from 'lucide-react'
import { supabase } from './lib/supabase'
import ThemedSelect from './ThemedSelect'

type Service = {
  id: string
  creator_id: string
  title: string
  description: string
  pricing_type: 'fixed' | 'starting_at' | 'quote'
  price: number | null
  currency: string
  turnaround_days: number | null
  form_questions: { id: string; label: string; type: 'short' | 'long'; required: boolean }[]
}
const currencies = ['USD', 'NGN', 'EUR', 'GBP', 'CAD', 'AUD', 'IMVU_CREDITS', 'OTHER']

export default function CreatorServices({ creatorId, userId, onSignIn }: {
  creatorId: string
  userId: string | null
  onSignIn: () => void
}) {
  const [services, setServices] = useState<Service[]>([])
  const [selected, setSelected] = useState<Service | null>(null)
  const [message, setMessage] = useState('')
  const [budget, setBudget] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let active = true
    setServices([])
    setSelected(null)
    if (!supabase) return
    void supabase.from('commission_listings')
      .select('id,creator_id,title,description,pricing_type,price,currency,turnaround_days,form_questions')
      .eq('creator_id', creatorId).eq('status', 'published')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        if (error) { setFeedback('Could not load commission services.'); return }
        setServices((data ?? []) as Service[])
      })
    return () => { active = false }
  }, [creatorId])

  function start(service: Service) {
    if (!userId) { onSignIn(); return }
    setSelected(service); setMessage(''); setBudget(''); setAnswers({})
    setCurrency(currencies.includes(service.currency) ? service.currency : 'USD')
    setFeedback('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !userId || !selected || busy) return
    if (message.trim().length < 50) {
      setFeedback('Describe your project in at least 50 characters.'); return
    }
    const amount = budget.trim() ? Number(budget) : null
    if (amount != null && (!Number.isFinite(amount) || amount < 0)) {
      setFeedback('Enter a valid budget.'); return
    }
    setBusy(true); setFeedback('')
    const { error } = await supabase.from('commission_requests').insert({
      listing_id: selected.id, creator_id: selected.creator_id, client_id: userId,
      message: message.trim(), budget: amount, currency, answers,
    })
    setBusy(false)
    if (error) {
      setFeedback(error.code === '23505' ? 'You already have an open request for this service.' : 'Could not send your request. Please try again.')
      return
    }
    setSelected(null)
    setFeedback('Request sent. The creator can accept or decline it.')
  }

  if (creatorId === userId || (!services.length && !feedback)) return null
  return <section className="creator-profile-section creator-services">
    <h3>Commission services</h3>
    {feedback && <p role="status" className="creator-services-feedback">{feedback}</p>}
    {selected ? <form className="creator-request-form" onSubmit={event => void submit(event)}>
      <h4>Request {selected.title}</h4>
      <p>Describe your project. Sending a request does not commit you to payment.</p>
      <label>Project details<textarea autoFocus required minLength={50} maxLength={3000} rows={5}
        value={message} onChange={event => setMessage(event.target.value)} placeholder="Describe the work and any references. At least 50 characters."/></label>
      {(selected.form_questions ?? []).map(question => <label key={question.id}>{question.label}{question.required ? ' (required)' : ''}
        {question.type === 'long'
          ? <textarea required={question.required} maxLength={2000} value={answers[question.id] ?? ''} onChange={event => setAnswers(current => ({ ...current, [question.id]: event.target.value }))}/>
          : <input required={question.required} maxLength={2000} value={answers[question.id] ?? ''} onChange={event => setAnswers(current => ({ ...current, [question.id]: event.target.value }))}/>}
      </label>)}
      <div className="creator-request-fields">
        <label>Budget (optional)<input type="number" min="0" step="0.01" value={budget} onChange={event => setBudget(event.target.value)}/></label>
        <label>Currency<ThemedSelect value={currency} onChange={setCurrency} options={currencies.map(value => ({ value, label: value }))}/></label>
      </div>
      <div className="creator-request-actions"><button type="button" className="outline-button" disabled={busy} onClick={() => { setSelected(null); setFeedback('') }}>Cancel</button>
        <button type="submit" className="post-button" disabled={busy}>{busy ? 'Sending…' : 'Send request'} <Send size={16}/></button></div>
    </form> : services.map(service => <article className="creator-service-row" key={service.id}>
      <div><strong>{service.title}</strong><p>{service.description}</p>
        <small>{service.pricing_type === 'quote' || service.price == null ? 'Quote required' :
          `${service.pricing_type === 'starting_at' ? 'From ' : ''}${service.price.toLocaleString()} ${service.currency}`}
          {service.turnaround_days ? ` · ${service.turnaround_days} days` : ''}</small></div>
      <button type="button" className="post-button" onClick={() => start(service)}>
        {userId ? 'Request commission' : 'Sign in to request'} <ArrowUpRight size={16}/></button>
    </article>)}
  </section>
}
