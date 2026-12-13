import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { supabase } from './lib/supabase'
import ThemedSelect from './ThemedSelect'

type ContactMethod = {
  id: string
  method_type: 'discord' | 'instagram' | 'email' | 'other'
  label: string | null
  value: string
  is_enabled: boolean
}

const methodLabels: Record<ContactMethod['method_type'], string> = {
  discord: 'Discord',
  instagram: 'Instagram',
  email: 'Email',
  other: 'Other',
}

export default function ContactMethodsManager({ userId }: { userId: string }) {
  const [items, setItems] = useState<ContactMethod[]>([])
  const [type, setType] = useState<ContactMethod['method_type']>('discord')
  const [label, setLabel] = useState('')
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
    setBusy(true)
    const { data, error: loadError } = await supabase.from('user_contact_methods')
      .select('id,method_type,label,value,is_enabled')
      .eq('user_id', userId).order('created_at', { ascending: true })
    if (loadError) setError(loadError.message)
    else setItems((data ?? []) as ContactMethod[])
    setBusy(false)
  }

  useEffect(() => { void load() }, [userId])

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !value.trim()) return
    setSaving(true)
    setError('')
    const { data, error: insertError } = await supabase.from('user_contact_methods')
      .insert({ user_id: userId, method_type: type, label: label.trim() || null, value: value.trim(), is_enabled: true })
      .select('id,method_type,label,value,is_enabled').single()
    if (insertError) setError(insertError.message)
    else {
      setItems(current => [...current, data as ContactMethod])
      setLabel('')
      setValue('')
    }
    setSaving(false)
  }

  async function toggle(item: ContactMethod) {
    if (!supabase) return
    const next = !item.is_enabled
    const { error: updateError } = await supabase.from('user_contact_methods').update({ is_enabled: next }).eq('id', item.id).eq('user_id', userId)
    if (updateError) setError(updateError.message)
    else setItems(current => current.map(row => row.id === item.id ? { ...row, is_enabled: next } : row))
  }

  async function remove(item: ContactMethod) {
    if (!supabase) return
    const { error: deleteError } = await supabase.from('user_contact_methods').delete().eq('id', item.id).eq('user_id', userId)
    if (deleteError) setError(deleteError.message)
    else setItems(current => current.filter(row => row.id !== item.id))
  }

  return <section className="contact-methods-manager">
    <div className="contact-methods-heading">
      <div><h3>Contact details</h3><p>Choose what can be shared after you accept a connection. Nothing here is public.</p></div>
    </div>
    {busy ? <p className="profile-editor-note">Loading contact details…</p> : items.length > 0 ? <div className="contact-methods-list">
      {items.map(item => <article className="contact-method-row" key={item.id}>
        <div className="contact-method-copy"><strong>{item.label || methodLabels[item.method_type]}</strong><span>{item.value}</span><small>{methodLabels[item.method_type]}</small></div>
        <div className="contact-method-actions">
          <button type="button" className={item.is_enabled ? 'contact-method-toggle enabled' : 'contact-method-toggle'} onClick={() => void toggle(item)}>{item.is_enabled ? 'Share when connected' : 'Not shared'}</button>
          <button type="button" className="contact-method-remove" aria-label="Remove contact detail" onClick={() => void remove(item)}><Trash2 size={15}/></button>
        </div>
      </article>)}
    </div> : <p className="contact-methods-empty">You haven't added any contact details yet.</p>}
    <form className="contact-method-form" onSubmit={add}>
      <div className="contact-method-fields">
        <label>Type<ThemedSelect value={type} onChange={value => setType(value as ContactMethod['method_type'])} options={[{value:'discord',label:'Discord'},{value:'instagram',label:'Instagram'},{value:'email',label:'Email'},{value:'other',label:'Other'}]}/></label>
        <label>Label <span className="optional">Optional</span><input value={label} onChange={event => setLabel(event.target.value)} maxLength={60} placeholder="e.g. Work Discord"/></label>
      </div>
      <label>Contact detail<input value={value} onChange={event => setValue(event.target.value)} maxLength={300} required placeholder={type === 'email' ? 'you@example.com' : type === 'discord' ? 'Username or invite' : type === 'instagram' ? '@username or profile link' : 'Contact information'}/></label>
      {error && <p className="form-error">{error}</p>}
      <button type="submit" className="outline-button contact-method-add" disabled={saving || !value.trim()}><Plus size={15}/>{saving ? 'Adding…' : 'Add contact detail'}</button>
    </form>
  </section>
}
