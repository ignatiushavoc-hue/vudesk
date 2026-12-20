import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Compass, ImagePlus, MessageSquare, Send, UserPlus, UserRoundCheck } from 'lucide-react'
import { supabase } from './lib/supabase'

type Creator = {
  id: string
  display_name: string | null
  imvu_username: string | null
  avatar_url: string | null
  specialties: string[] | null
  availability: 'available' | 'limited' | 'unavailable'
}
type Work = { id: string; user_id: string; title: string; image_path: string; url?: string }

const disciplines = [
  ['clothing_fashion', 'Clothing & textures'],
  ['rooms_furniture', 'Room design'],
  ['graphics_branding', 'Graphics & editing'],
  ['technical_other', '3D modelling'],
  ['animation_poses', 'Animation & poses'],
  ['accessories', 'Accessories'],
]

export function VUMark({ className = '' }: { className?: string }) {
  return <span className={`vu-mark ${className}`} aria-hidden="true"/>
}

export default function LandingPage({ creators, loading, creatorsError, onRetry, signedIn, onCreators, onJobs, onCategory, onCreator, onJoin }: {
  creators: Creator[]; loading: boolean; creatorsError: boolean; onRetry: () => void; signedIn: boolean
  onCreators: () => void; onJobs: () => void; onCategory: (category: string) => void
  onCreator: (creator: Creator) => void; onJoin: () => void
}) {
  const [work, setWork] = useState<Work[]>([])
  const [workState, setWorkState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [previewCreator, setPreviewCreator] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    async function loadWork() {
      if (loading) return
      if (!supabase || !creators.length) { if (active) { setWork([]); setWorkState('ready') }; return }
      setWorkState('loading')
      try {
        const { data, error } = await supabase.from('portfolio_items')
          .select('id,user_id,title,image_path').in('user_id', creators.slice(0, 8).map(person => person.id))
          .eq('is_visible', true).eq('media_type', 'image').order('created_at', { ascending: false }).limit(24)
        if (error) throw error
        const items = (data ?? []).filter((item): item is Work => Boolean(item.image_path))
        const paths = items.map(item => item.image_path)
        const signed = paths.length ? await supabase.storage.from('portfolio-media').createSignedUrls(paths, 3600) : null
        if (signed?.error) throw signed.error
        const urls = new Map((signed?.data ?? []).map(item => [item.path, item.signedUrl]))
        if (active) {
          setWork(items.map(item => ({ ...item, url: urls.get(item.image_path) ?? undefined })).filter(item => item.url))
          setWorkState('ready')
        }
      } catch {
        if (active) setWorkState('error')
      }
    }
    void loadWork()
    return () => { active = false }
  }, [creators, loading, attempt])

  const featured = creators.slice(0, 3)
  const gallery = work.slice(0, 10)
  const heroWork = gallery[0]
  const heroCreator = heroWork ? creators.find(person => person.id === heroWork.user_id) : undefined
  return <div className="landing">
    <section className="landing-hero">
      <div className="hero-copy">
        <p className="hero-kicker"><span/> IMVU creative marketplace</p>
        <h1>Find IMVU creators.<br/><em>Find creative work.</em></h1>
        <p className="hero-description">Browse portfolios and job listings from the IMVU community.</p>
        <div className="landing-actions">
          <button className="landing-primary" onClick={onCreators}>Find creators <ArrowRight size={18}/></button>
          <button className="landing-secondary" onClick={onJobs}>Explore jobs <ArrowUpRight size={17}/></button>
        </div>
      </div>
      <div className="hero-visual" aria-label="Portfolio feature">
        <div className="hero-visual-frame">
          <div className="hero-visual-meta"><span>Portfolio index</span><span>VUDesk</span></div>
          {heroWork?.url && heroCreator ?
            <button type="button" className="hero-work-image" onClick={() => onCreator(heroCreator)} aria-label={`View ${heroCreator.display_name || 'creator'} profile`}>
              <ResilientImage src={heroWork.url} fallback="Preview unavailable" priority/>
              <span>{heroWork.title} <ArrowUpRight size={16}/></span>
            </button> :
            <div className="hero-mark-art" aria-hidden="true"><VUMark/></div>}
          <div className="hero-visual-caption">{heroCreator?.display_name || 'Creator portfolios'} {heroCreator && <ArrowUpRight size={16}/>}</div>
        </div>
      </div>
    </section>
    <section className="landing-section landing-featured">
      <div className="section-heading"><div><span className="section-index">01 / Creators</span><h2>Featured <em>creators.</em></h2></div>
        <button className="section-link" onClick={onCreators}>View directory <ArrowUpRight size={16}/></button>
      </div>
      {creatorsError ? <div className="inspiration-empty" role="status">Creator profiles couldn’t load. <button onClick={onRetry}>Try again</button></div> :
      <div className={`creator-fan ${featured.length < 3 ? 'creator-fan-few' : ''}`} aria-label="Featured creators">
        {featured.length ? featured.map((person, index) => {
          const images = work.filter(item => item.user_id === person.id).slice(0, 3)
          return <button key={person.id} className={`fan-card fan-position-${index} fan-count-${featured.length}${previewCreator === person.id ? ' preview-open' : ''}`}
            aria-label={`View ${person.display_name || 'creator'} profile`}
            onClick={event => {
              if (event.detail > 0 && window.matchMedia('(hover: none)').matches && previewCreator !== person.id) {
                setPreviewCreator(person.id)
                return
              }
              setPreviewCreator(null)
              onCreator(person)
            }} onBlur={() => setPreviewCreator(null)}>
            <span className="fan-inner">
            <span className="fan-front">
            <span className="fan-avatar">{person.avatar_url ? <ResilientImage src={person.avatar_url} fallback={(person.display_name || 'C')[0]}/> : (person.display_name || 'C')[0]}</span>
            <strong>{person.display_name || 'IMVU creator'}</strong>
            <small>@{person.imvu_username || 'creator'}</small>
            <span className="fan-tags">{(person.specialties ?? []).slice(0, 2).map(tag => <span key={tag}>{tag}</span>)}</span>
            <span className="fan-status"><i/> {person.availability === 'limited' ? 'Limited availability' : person.availability === 'unavailable' ? 'Unavailable' : 'Available'}</span>
            <span className="fan-work">{images.length ? images.map(item => <ResilientImage key={item.id} src={item.url} fallback="Work preview unavailable" lazy/>) : <span className="fan-work-empty">No work preview</span>}</span>
            </span>
            <span className="fan-back" aria-hidden="true">
              <strong>{person.display_name || 'IMVU creator'}</strong>
              <span className="fan-back-label">Portfolio preview</span>
              <span className="fan-back-images">{images.length ? images.map(item => <ResilientImage key={item.id} src={item.url} fallback="Image unavailable" lazy/>) : <span>No public work preview</span>}</span>
              <span>Open creator profile <ArrowUpRight size={16}/></span>
            </span>
            </span>
          </button>
        }) : <div className="creator-fan-empty"><span>No public creator profiles yet.</span><button className="landing-secondary" onClick={onJobs}>Browse jobs <ArrowRight size={16}/></button></div>}
      </div>}
      {loading && <p className="fan-caption" role="status">Loading creators…</p>}
    </section>

    <section className="landing-section">
      <div className="section-heading"><div><span className="section-index">02 / Jobs</span><h2>Browse by <em>discipline.</em></h2></div>
        <p>Open a category to see matching jobs.</p></div>
      <div className="discipline-grid">{disciplines.map(([value, label]) => <button key={value} className="discipline-card" onClick={() => onCategory(value)}>
        <VUMark className="discipline-mark"/><span>{label}</span><ArrowUpRight size={20}/>
      </button>)}</div>
    </section>

    <section className="landing-section landing-inspiration">
      <div className="section-heading"><div><span className="section-index">03 / Portfolio</span><h2>Creator <em>work.</em></h2></div>
        <p>Recent images from public portfolios.</p></div>
      {creatorsError ? <div className="inspiration-empty" role="status">Portfolio images are unavailable while the creator directory is down.</div> :
      workState === 'loading' ? <div className="inspiration-empty" role="status">Loading portfolio images…</div> :
      workState === 'error' ? <div className="inspiration-empty" role="status">Portfolio images couldn’t load. <button onClick={() => setAttempt(value => value + 1)}>Try again</button></div> :
      gallery.length ? <div className="inspiration-grid">{gallery.map(item => <button key={item.id} onClick={() => {
        const person = creators.find(creator => creator.id === item.user_id)
        if (person) onCreator(person)
      }} aria-label={`View creator for ${item.title}`}><ResilientImage src={item.url} fallback="Image unavailable" lazy/><span>{item.title} <ArrowUpRight size={16}/></span></button>)}</div> :
        <div className="inspiration-empty"><span>No public portfolio images to show yet.</span><button onClick={onCreators}>Browse creators <ArrowRight size={16}/></button></div>}
    </section>

    <section className="landing-section">
      <div className="section-heading"><div><span className="section-index">04 / Guide</span><h2>Using <em>VUDesk.</em></h2></div></div>
      <div className="landing-guide">
        <article><span className="guide-label">For clients</span><h3>Find a creator</h3>
          <ul><li><Compass/> Browse creator profiles</li><li><UserRoundCheck/> Review portfolio work</li><li><MessageSquare/> Start a conversation</li></ul>
          <button className="landing-primary" onClick={onCreators}>Find a creator <ArrowUpRight size={17}/></button>
        </article>
        <article><span className="guide-label">For creators</span><h3>Apply for jobs</h3>
          <ul><li><UserPlus/> Create your profile</li><li><ImagePlus/> Add portfolio examples</li><li><Send/> Find projects and apply</li></ul>
          <button className="landing-primary" onClick={signedIn ? onJobs : onJoin}>{signedIn ? 'Explore jobs' : 'Join as a creator'} <ArrowUpRight size={17}/></button>
        </article>
      </div>
    </section>
  </div>
}

function ResilientImage({ src, fallback, lazy = false, priority = false }: { src?: string; fallback: string; lazy?: boolean; priority?: boolean }) {
  const [failed, setFailed] = useState(false)
  return failed || !src ? <span className="image-fallback">{fallback}</span> :
    <img src={src} alt="" loading={lazy ? 'lazy' : 'eager'} fetchPriority={priority ? 'high' : undefined} onError={() => setFailed(true)}/>
}
