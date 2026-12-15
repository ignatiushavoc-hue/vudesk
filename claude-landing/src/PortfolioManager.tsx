import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-react'
import { supabase } from './lib/supabase'
import ThemedSelect from './ThemedSelect'

type PortfolioItem = {
  id: string
  user_id: string
  title: string
  description: string | null
  category: string
  media_type: 'image' | 'link'
  image_path: string | null
  external_url: string | null
  is_visible: boolean
  sort_order: number
  created_at: string
}
type DisplayItem = PortfolioItem & { image_url?: string }
const categories = [
  ['clothing_fashion', 'Clothing & fashion'], ['accessories', 'Accessories'],
  ['rooms_furniture', 'Rooms & furniture'], ['textures_materials', 'Textures & materials'],
  ['avatars_appearance', 'Avatars & appearance'], ['graphics_branding', 'Graphics & branding'],
  ['animation_poses', 'Animation & poses'], ['technical_other', 'Technical & other'],
]
const emptyForm = { title: '', description: '', category: 'clothing_fashion', mediaType: 'image' as 'image' | 'link', externalUrl: '' }
const categoryLabel = (value: string) => categories.find(([key]) => key === value)?.[1] ?? 'Other'

async function withImageUrls(items: PortfolioItem[]): Promise<DisplayItem[]> {
  if (!supabase) return items
  const paths = items.filter(item => item.media_type === 'image' && item.image_path).map(item => item.image_path!)
  if (!paths.length) return items
  const { data } = await supabase.storage.from('portfolio-media').createSignedUrls(paths, 3600)
  const urls = new Map<string, string>()
  ;(data ?? []).forEach(item => {
    if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl)
  })
  return items.map(item => item.image_path ? { ...item, image_url: urls.get(item.image_path) } : item)
}

export default function PortfolioManager({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [items, setItems] = useState<DisplayItem[]>([])
  const [form, setForm] = useState(emptyForm)
  const [file, setFile] = useState<File | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!supabase) { setError('Database connection is unavailable.'); setLoading(false); return }
    setLoading(true)
    const { data, error: queryError } = await supabase.from('portfolio_items')
      .select('id,user_id,title,description,category,media_type,image_path,external_url,is_visible,sort_order,created_at')
      .eq('user_id', userId).order('sort_order', { ascending: true }).order('created_at', { ascending: false })
    if (queryError) setError(queryError.message)
    else { setItems(await withImageUrls((data ?? []) as PortfolioItem[])); setError('') }
    setLoading(false)
  }, [userId])

  useEffect(() => { void load() }, [load])

  // Refresh private portfolio image URLs after a long-lived tab is resumed.
  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => document.removeEventListener('visibilitychange', refreshWhenVisible)
  }, [load])

  function resetForm() { setForm(emptyForm); setFile(null); setEditing(null) }
  function editItem(item: DisplayItem) {
    setEditing(item.id)
    setForm({ title: item.title, description: item.description ?? '', category: item.category, mediaType: item.media_type, externalUrl: item.external_url ?? '' })
    setFile(null)
    setError('')
    setNotice('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase || saving) return
    const title = form.title.trim()
    const description = form.description.trim()
    if (!title || title.length > 120) { setError('Title must be between 1 and 120 characters.'); return }
    if (!editing && items.length >= 50) { setError('Your portfolio is limited to 50 items. Delete an item before adding another.'); return }
    if (description.length > 1000) { setError('Description must be 1,000 characters or fewer.'); return }
    if (form.mediaType === 'link') {
      try { const url = new URL(form.externalUrl.trim()); if (!['http:', 'https:'].includes(url.protocol)) throw new Error() }
      catch { setError('Enter a valid web link beginning with https:// or http://.'); return }
    }
    const current = items.find(item => item.id === editing)
    if (form.mediaType === 'image' && !file && !current?.image_path) { setError('Choose an image for this portfolio item.'); return }
    if (file && (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setError('Choose a JPG, PNG, WebP or GIF image up to 5 MB.'); return
    }

    setSaving(true); setError(''); setNotice('')
    let imagePath = form.mediaType === 'image' ? current?.image_path ?? null : null
    let uploadedPath: string | null = null
    if (form.mediaType === 'image' && file) {
      const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      uploadedPath = `${userId}/${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await supabase.storage.from('portfolio-media').upload(uploadedPath, file, { contentType: file.type, cacheControl: '3600', upsert: false })
      if (uploadError) { setError(uploadError.message); setSaving(false); return }
      imagePath = uploadedPath
    }

    const payload = {
      user_id: userId, title, description: description || null, category: form.category,
      media_type: form.mediaType, image_path: imagePath,
      external_url: form.mediaType === 'link' ? form.externalUrl.trim() : null,
      sort_order: current?.sort_order ?? items.length,
    }
    const result = editing
      ? await supabase.from('portfolio_items').update(payload).eq('id', editing).eq('user_id', userId).select('id').single()
      : await supabase.from('portfolio_items').insert(payload).select('id').single()

    if (result.error) {
      if (uploadedPath) await supabase.storage.from('portfolio-media').remove([uploadedPath])
      setError(result.error.message); setSaving(false); return
    }
    if (current?.image_path && current.image_path !== imagePath) {
      await supabase.storage.from('portfolio-media').remove([current.image_path])
    }
    resetForm()
    await load()
    setNotice(editing ? 'Portfolio item updated.' : 'Portfolio item added.')
    setSaving(false)
  }

  async function setVisibility(item: DisplayItem) {
    if (!supabase) return
    setError(''); setNotice('')
    const { error: updateError } = await supabase.from('portfolio_items').update({ is_visible: !item.is_visible }).eq('id', item.id).eq('user_id', userId)
    if (updateError) setError(updateError.message)
    else { setItems(current => current.map(row => row.id === item.id ? { ...row, is_visible: !item.is_visible } : row)); setNotice(item.is_visible ? 'Item hidden from your public profile.' : 'Item is now public.') }
  }

  async function removeItem(item: DisplayItem) {
    if (!supabase) return
    setError(''); setNotice('')
    const { error: deleteError } = await supabase.from('portfolio_items').delete().eq('id', item.id).eq('user_id', userId)
    if (deleteError) { setError(deleteError.message); return }
    if (item.image_path) await supabase.storage.from('portfolio-media').remove([item.image_path])
    setItems(current => current.filter(row => row.id !== item.id))
    setDeleting(null)
    if (editing === item.id) resetForm()
    setNotice('Portfolio item deleted.')
  }

  async function moveItem(item: DisplayItem, direction: -1 | 1) {
    if (!supabase) return
    const index = items.findIndex(row => row.id === item.id)
    const targetIndex = index + direction
    if (index < 0 || targetIndex < 0 || targetIndex >= items.length) return
    const current = items[index]
    const target = items[targetIndex]
    const [first, second] = await Promise.all([
      supabase.from('portfolio_items').update({ sort_order: target.sort_order }).eq('id', current.id).eq('user_id', userId),
      supabase.from('portfolio_items').update({ sort_order: current.sort_order }).eq('id', target.id).eq('user_id', userId),
    ])
    if (first.error || second.error) {
      setError(first.error?.message ?? second.error?.message ?? 'Could not reorder portfolio items.')
      await load()
      return
    }
    setItems(rows => {
      const reordered = [...rows]
      ;[reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]]
      return reordered
    })
  }

  return <section className="portfolio-manager">
    <div className="portfolio-manager-heading">
      <div><span className="portfolio-kicker">CREATOR PROFILE</span><h1>Your portfolio</h1><p>Show examples of your IMVU work. Add images or link to work hosted elsewhere.</p></div>
      <button className="outline-button" type="button" onClick={onClose}><X size={16}/> Close</button>
    </div>
    {error && <div className="portfolio-feedback portfolio-error" role="alert">{error}</div>}
    {notice && <div className="portfolio-feedback" role="status">{notice}</div>}
    <div className="portfolio-manager-layout">
      <form className="portfolio-form" onSubmit={submit}>
        <div className="portfolio-form-heading"><h2>{editing ? 'Edit portfolio item' : 'Add to your portfolio'}</h2>{editing && <button type="button" className="portfolio-cancel-edit" onClick={resetForm}>Cancel edit</button>}</div>
        <label>Title<input value={form.title} maxLength={120} onChange={event => setForm(current => ({ ...current, title: event.target.value }))} placeholder="e.g. Custom streetwear set" required/></label>
        <label>Description <span>Optional</span><textarea value={form.description} maxLength={1000} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} placeholder="What did you create? What should people notice?"/></label>
        <label>Category<ThemedSelect value={form.category} onChange={value => setForm(current => ({ ...current, category: value }))} options={categories.map(([value,label]) => ({value,label}))}/></label>
        <div className="portfolio-media-switch"><button type="button" className={form.mediaType === 'image' ? 'active' : ''} onClick={() => setForm(current => ({ ...current, mediaType: 'image' }))}>Image</button><button type="button" className={form.mediaType === 'link' ? 'active' : ''} onClick={() => setForm(current => ({ ...current, mediaType: 'link' }))}>External link</button></div>
        {form.mediaType === 'image' ? <label className="portfolio-upload"><ImagePlus size={19}/><span>{file?.name ?? (editing && items.find(item => item.id === editing)?.image_path ? 'Choose a replacement image (optional)' : 'Choose an image')}</span><small>JPG, PNG, WebP or GIF · up to 5 MB</small><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => setFile(event.target.files?.[0] ?? null)}/></label> : <label>Work link<input type="url" value={form.externalUrl} onChange={event => setForm(current => ({ ...current, externalUrl: event.target.value }))} placeholder="https://…" required/></label>}
        <button className="post-button portfolio-submit" type="submit" disabled={saving}>{saving ? 'Saving…' : <><Plus size={16}/>{editing ? 'Save changes' : 'Add portfolio item'}</>}</button>
      </form>
      <div className="portfolio-items-panel">
        <div className="portfolio-items-heading"><h2>Your work</h2><span>{items.length} / 50</span></div>
        {loading ? <p className="portfolio-empty">Loading portfolio…</p> : items.length ? <div className="portfolio-item-list">{items.map((item, index) => <article className="portfolio-manage-card" key={item.id}>
          <div className="portfolio-manage-media">{item.media_type === 'image' ? item.image_url ? <img src={item.image_url} alt={item.title}/> : <span>Image unavailable</span> : <ExternalLink size={22}/>}</div>
          <div className="portfolio-manage-info"><div className="portfolio-manage-title"><strong>{item.title}</strong><span className={item.is_visible ? 'portfolio-visible' : 'portfolio-hidden'}>{item.is_visible ? 'Public' : 'Hidden'}</span></div><small>{categoryLabel(item.category)} · {item.media_type === 'image' ? 'Image' : 'Link'}</small>{item.description && <p>{item.description}</p>}</div>
          <div className="portfolio-manage-actions">
            <button type="button" onClick={() => void moveItem(item, -1)} disabled={index === 0} aria-label="Move item up"><ArrowUp size={15}/></button>
            <button type="button" onClick={() => void moveItem(item, 1)} disabled={index === items.length - 1} aria-label="Move item down"><ArrowDown size={15}/></button>
            <button type="button" onClick={() => void setVisibility(item)} aria-label={item.is_visible ? 'Hide item' : 'Publish item'}>{item.is_visible ? <EyeOff size={15}/> : <Eye size={15}/>}</button>
            <button type="button" onClick={() => editItem(item)} aria-label="Edit item"><Pencil size={15}/></button>
            <button type="button" className="portfolio-delete-action" onClick={() => setDeleting(item.id)} aria-label="Delete item"><Trash2 size={15}/></button>
          </div>
          {deleting === item.id && <div className="portfolio-delete-confirm"><span>Delete this portfolio item?</span><button type="button" onClick={() => void removeItem(item)}>Delete</button><button type="button" onClick={() => setDeleting(null)}>Keep</button></div>}
        </article>)}</div> : <div className="portfolio-empty"><strong>Your portfolio is empty.</strong><span>Add your first image or external link to give clients something concrete to review.</span></div>}
        {items.length >= 50 && <p className="portfolio-limit-note">You have reached the 50-item portfolio limit.</p>}
      </div>
    </div>
  </section>
}

export function CreatorPortfolio({ userId }: { userId: string }) {
  const [items, setItems] = useState<DisplayItem[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setLoading(false); return }
      const { data, error } = await supabase.from('portfolio_items')
        .select('id,user_id,title,description,category,media_type,image_path,external_url,is_visible,sort_order,created_at')
        .eq('user_id', userId).eq('is_visible', true).order('sort_order', { ascending: true }).order('created_at', { ascending: false })
      if (error || !data) { if (alive) setLoading(false); return }
      const resolved = await withImageUrls(data as PortfolioItem[])
      if (alive) { setItems(resolved); setLoading(false) }
    }
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    void load()
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [userId])
  if (loading || !items.length) return null
  return <section className="creator-profile-section creator-portfolio-section">
    <div className="creator-portfolio-heading"><h3>Portfolio</h3><span>{items.length}</span></div>
    <div className="creator-portfolio-grid">{items.map(item => <article className="creator-portfolio-card" key={item.id}>
      {item.media_type === 'image' ? <a href={item.image_url} target="_blank" rel="noreferrer" className="creator-portfolio-image"><img src={item.image_url} alt={item.title}/></a> : <a href={item.external_url ?? '#'} target="_blank" rel="noreferrer" className="creator-portfolio-link"><ExternalLink size={18}/><span>View work</span></a>}
      <div><strong>{item.title}</strong><small>{categoryLabel(item.category)}</small>{item.description && <p>{item.description}</p>}</div>
    </article>)}</div>
  </section>
}
