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

function CreativeStudy({ index }: { index: number }) {
  return <svg className="creative-study" viewBox="0 0 180 120" aria-hidden="true">
    <defs>
      <linearGradient id={`study-${index}-tone`} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#ff9dca"/><stop offset=".5" stopColor="#ff2d91"/><stop offset="1" stopColor="#5f1744"/>
      </linearGradient>
    </defs>
    <rect width="180" height="120" fill="#19141b"/>
    <g stroke="#ff70b5" strokeOpacity=".13">
      {[20,40,60,80,100].map(y => <path key={y} d={`M0 ${y}H180`}/>)}
      {[20,40,60,80,100,120,140,160].map(x => <path key={x} d={`M${x} 0V120`}/>)}
    </g>
    <g fill={`url(#study-${index}-tone)`} stroke="#ffabd4" strokeWidth="1">
      {index % 3 === 0 ? <><path d="M49 43l39-22 42 23-40 24z"/><path d="M49 43v42l41 23V68z"/><path d="M90 68l40-24v42l-40 22z" fill="#79214e"/></> :
        index % 3 === 1 ? <><circle cx="90" cy="60" r="37"/><circle cx="90" cy="60" r="24" fill="#19141b"/><circle cx="90" cy="60" r="12"/></> :
        <><path d="M90 15l10 31 32-12-21 26 27 20-35-4-13 30-12-30-34 5 26-22-20-25 30 12z"/><circle cx="90" cy="61" r="12" fill="#19141b"/></>}
    </g>
  </svg>
}

export default function LandingPage({ creators, loading, signedIn, onCreators, onJobs, onCategory, onCreator, onJoin }: {
  creators: Creator[]; loading: boolean; signedIn: boolean
  onCreators: () => void; onJobs: () => void; onCategory: (category: string) => void
  onCreator: (creator: Creator) => void; onJoin: () => void
}) {
  const [work, setWork] = useState<Work[]>([])
  useEffect(() => {
    let active = true
    async function loadWork() {
      if (!supabase || !creators.length) { if (active) setWork([]); return }
      const { data } = await supabase.from('portfolio_items')
        .select('id,user_id,title,image_path').in('user_id', creators.slice(0, 8).map(person => person.id))
        .eq('is_visible', true).eq('media_type', 'image').order('created_at', { ascending: false }).limit(24)
      const items = (data ?? []).filter((item): item is Work => Boolean(item.image_path))
      const paths = items.map(item => item.image_path)
      const signed = paths.length ? await supabase.storage.from('portfolio-media').createSignedUrls(paths, 3600) : null
      const urls = new Map((signed?.data ?? []).map(item => [item.path, item.signedUrl]))
      if (active) setWork(items.map(item => ({ ...item, url: urls.get(item.image_path) ?? undefined })).filter(item => item.url))
    }
    void loadWork()
    return () => { active = false }
  }, [creators])

  const featured = creators.slice(0, 5)
  const gallery = work.slice(0, 10)
  return <div className="landing">
    <section className="landing-hero">
      <div className="landing-eyebrow"><span/> IMVU CREATIVE COMMUNITY</div>
      <h1>Got a project?<br/>Find <em>your people.</em></h1>
      <p>Bring your next IMVU idea to life. Discover creators, explore opportunities and find a place for your skills.</p>
      <div className="landing-actions">
        <button className="landing-primary" onClick={onCreators}>Find creators <ArrowRight size={18}/></button>
        <button className="landing-secondary" onClick={onJobs}>Explore jobs <ArrowUpRight size={17}/></button>
      </div>
      <div className={`creator-fan ${featured.length < 3 ? 'creator-fan-few' : ''}`} aria-label="Featured creators">
        {featured.length ? featured.map((person, index) => {
          const images = work.filter(item => item.user_id === person.id).slice(0, 3)
          return <button key={person.id} className={`fan-card fan-position-${index} fan-count-${featured.length}`} onClick={() => onCreator(person)}>
            <span className="fan-avatar">{person.avatar_url ? <img src={person.avatar_url} alt=""/> : (person.display_name || 'C')[0]}</span>
            <strong>{person.display_name || 'IMVU creator'}</strong>
            <small>@{person.imvu_username || 'creator'}</small>
            <span className="fan-tags">{(person.specialties ?? []).slice(0, 2).map(tag => <span key={tag}>{tag}</span>)}</span>
            <span className="fan-status"><i/> {person.availability === 'limited' ? 'Limited availability' : person.availability === 'unavailable' ? 'Unavailable' : 'Available'}</span>
            <span className="fan-work">{images.length ? images.map(item => <img key={item.id} src={item.url} alt=""/>) : <CreativeStudy index={index}/>}</span>
          </button>
        }) : [0, 1, 2].map((index) => <button key={index} className={`fan-card fan-position-${index} fan-count-3`} onClick={() => onCategory(disciplines[index][0])}>
          <span className="study-mark"><VUMark/></span>
          <strong>{disciplines[index][1]}</strong><small>Explore opportunities</small>
          <span className="fan-work"><CreativeStudy index={index}/></span>
        </button>)}
      </div>
      <p className="fan-caption">{loading ? 'Loading the creator community…' : 'Your next collab could start here.'}</p>
    </section>

    <section className="landing-section">
      <h2>Find your kind of <em>creative.</em></h2>
      <p>Explore opportunities by the work you love.</p>
      <div className="discipline-grid">{disciplines.map(([value, label]) => <button key={value} className="discipline-card" onClick={() => onCategory(value)}>
        <VUMark className="discipline-mark"/><span>{label}</span><ArrowUpRight size={20}/>
      </button>)}</div>
    </section>

    <section className="landing-section landing-inspiration">
      <h2>A little <em>inspiration.</em></h2>
      <p>Explore work shared by the VUDesk creator community.</p>
      {gallery.length ? <div className="inspiration-grid">{gallery.map(item => <button key={item.id} onClick={() => {
        const person = creators.find(creator => creator.id === item.user_id)
        if (person) onCreator(person)
      }} aria-label={`View creator for ${item.title}`}><img src={item.url} alt={item.title} loading="lazy"/><span>{item.title} <ArrowUpRight size={16}/></span></button>)}</div> :
        <div className="inspiration-empty"><ImagePlus size={22}/><span>Creator portfolio images will appear here as the community shares work.</span><button onClick={onCreators}>Browse creators <ArrowRight size={16}/></button></div>}
    </section>

    <section className="landing-section">
      <h2>Using VUDesk is <em>simple.</em></h2>
      <p>Find your people and start a conversation.</p>
      <div className="landing-guide">
        <article><span className="guide-label">For clients</span><h3>Looking for someone?</h3>
          <ul><li><Compass/> Browse creators and opportunities</li><li><UserRoundCheck/> Find work that fits your project</li><li><MessageSquare/> Start a conversation</li></ul>
          <button className="landing-primary" onClick={onCreators}>Find a creator <ArrowUpRight size={17}/></button>
        </article>
        <article><span className="guide-label">For creators</span><h3>Ready to show your work?</h3>
          <ul><li><UserPlus/> Create your profile</li><li><ImagePlus/> Add portfolio examples</li><li><Send/> Find projects and apply</li></ul>
          <button className="landing-primary" onClick={signedIn ? onJobs : onJoin}>{signedIn ? 'Explore jobs' : 'Join as a creator'} <ArrowUpRight size={17}/></button>
        </article>
      </div>
    </section>
    <section className="landing-closing"><VUMark className="closing-mark"/>
      <h2>What are we <em>making?</em></h2>
      <p>Find your next creative partner on VUDesk.</p>
      <div className="landing-actions"><button className="landing-primary" onClick={onCreators}>Find creators <ArrowRight size={18}/></button><button className="landing-secondary" onClick={onJobs}>Explore jobs</button></div>
    </section>
  </div>
}
