import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ImageOff } from 'lucide-react'
import DefaultAvatar from './DefaultAvatar'
import { supabase } from './lib/supabase'
import { CreatorRatingDisplay } from './CreatorRatings'
import type { CreatorRatingSummary } from './CreatorRatings'

export type CardCreator = {
  id: string
  display_name: string | null
  imvu_username: string | null
  avatar_url: string | null
  specialties: string[] | null
  availability: 'available' | 'limited' | 'unavailable'
}
type CardWork = { id: string; user_id: string; url?: string }

export function CreatorCard({ creator, images, onOpen, heroFlip = false, ratingSummary }: {
  creator: CardCreator
  images: CardWork[]
  onOpen: () => void
  heroFlip?: boolean
  ratingSummary?: CreatorRatingSummary
}) {
  const name = creator.display_name || 'IMVU creator'
  const availability = creator.availability === 'limited' ? 'Limited availability' :
    creator.availability === 'unavailable' ? 'Unavailable' : 'Available'
  const [failedAvatar, setFailedAvatar] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const gesture = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)
  const pointerType = useRef('')
  const front = <>
    <span className="creator-card-identity">
      <span className="creator-card-avatar">
        {creator.avatar_url && !failedAvatar
          ? <img src={creator.avatar_url} alt="" loading="lazy" onError={() => setFailedAvatar(true)}/>
          : <DefaultAvatar seed={creator.id}/>}
      </span>
      <span className={`creator-card-status is-${creator.availability}`}><i/>{availability}</span>
      <strong>{name}</strong>
      {creator.imvu_username && <span className="creator-card-handle">@{creator.imvu_username}</span>}
    </span>
    {!!creator.specialties?.length && <span className="creator-card-tags">
      {creator.specialties.slice(0, 3).map(tag => <span key={tag}>{tag}</span>)}
    </span>}
    <CreatorRatingDisplay summary={ratingSummary} compact/>
    <span className="creator-card-work">
      {images.length ? images.slice(0, 3).map(image => <span className="creator-card-tile" key={image.id}>
        <CardImage src={image.url}/>
      </span>) : <span className="creator-card-no-work"><ImageOff size={18}/> No public work preview</span>}
    </span>
  </>
  if (!heroFlip) return <button type="button" className="creator-card" onClick={onOpen} aria-label={`View ${name} profile`}>{front}</button>
  return <button type="button" className={`creator-card hero-flip-card${previewOpen ? ' preview-open' : ''}`}
    aria-label={previewOpen ? `View ${name} profile` : `Preview ${name}’s work and view profile`}
    onBlur={() => setPreviewOpen(false)} onKeyDown={event => { if (event.key === 'Escape') setPreviewOpen(false) }}
    onPointerDown={event => {
      pointerType.current = event.pointerType
      swiped.current = false
      gesture.current = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY } : null
    }}
    onPointerCancel={() => { gesture.current = null }}
    onPointerUp={event => {
      const start = gesture.current
      gesture.current = null
      if (!start || event.pointerType !== 'touch') return
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.3) return
      swiped.current = true
      setPreviewOpen(current => !current)
    }}
    onClick={event => {
      if (event.detail > 0 && swiped.current) { swiped.current = false; return }
      if (event.detail > 0 && pointerType.current === 'touch' && !previewOpen) setPreviewOpen(true)
      else onOpen()
    }}>
    <span className="hero-flip-inner">
      <span className="hero-flip-front">{front}</span>
      <span className="hero-flip-back" aria-hidden="true">
        <span className="hero-flip-label">Portfolio preview</span>
        <span className="hero-flip-images">{images.length ? images.slice(0, 3).map(image => <span key={image.id}><CardImage src={image.url}/></span>) : <span className="creator-card-no-work"><ImageOff size={18}/> No public work preview</span>}</span>
        <strong>{name}</strong><span className="hero-flip-link">View profile <ArrowUpRight size={16}/></span>
      </span>
    </span>
  </button>
}

function CardImage({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false)
  return src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)}/> :
    <span className="creator-card-image-fallback"><ImageOff size={18}/></span>
}

export function CreatorCardGrid<T extends CardCreator>({ creators, onOpen, ratingSummaries = {} }: {
  creators: T[]
  onOpen: (creator: T) => void
  ratingSummaries?: Record<string, CreatorRatingSummary>
}) {
  const [work, setWork] = useState<CardWork[]>([])
  const ids = creators.map(creator => creator.id).join(',')
  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase || !ids) { setWork([]); return }
      const { data, error } = await supabase.from('portfolio_items')
        .select('id,user_id,image_path').in('user_id', ids.split(','))
        .eq('is_visible', true).eq('media_type', 'image')
        .order('created_at', { ascending: false }).limit(150)
      if (error || !data?.length) { if (active) setWork([]); return }
      const signed = await supabase.storage.from('portfolio-media')
        .createSignedUrls(data.map(item => item.image_path).filter(Boolean), 3600)
      const urls = new Map((signed.data ?? []).map(item => [item.path, item.signedUrl]))
      if (active) setWork(data.map(item => ({ id: item.id, user_id: item.user_id, url: urls.get(item.image_path) ?? undefined })).filter(item => item.url))
    }
    void load()
    return () => { active = false }
  }, [ids])
  return <div className="creator-card-grid">
    {creators.map(creator => <CreatorCard key={creator.id} creator={creator}
      images={work.filter(item => item.user_id === creator.id)} onOpen={() => onOpen(creator)}
      ratingSummary={ratingSummaries[creator.id]}/>)}
  </div>
}
