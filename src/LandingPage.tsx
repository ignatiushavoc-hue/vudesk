import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Menu, X } from 'lucide-react'

type Props = {
  onDiscover: () => void
  onCreators: () => void
  onHow: () => void
  onSignUp: () => void
}

const showcase = [
  { title: 'Room Design', creator: '@starryvibes', image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=85' },
  { title: 'Clothing Design', creator: '@mika', image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=900&q=85' },
  { title: 'Textures', creator: '@jaycreates', image: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=900&q=85' },
  { title: 'Graphics & Editing', creator: '@niavision', image: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=900&q=85' },
  { title: 'Fashion Styling', creator: '@mika', image: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=85' },
  { title: 'Creative Concepts', creator: '@cloudynights', image: 'https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=900&q=85' },
]
const jobs = [
  { title: 'Room Designer Needed', user: '@Starryvibes', category: 'Room Design', budget: '$15 - $25', time: '2hrs ago' },
  { title: 'I need custom clothing', user: '@itzmika', category: 'Textures', budget: 'Pay Unlisted', time: '5hrs ago' },
  { title: 'Looking for someone to edit...', user: '@cloudynights', category: 'Graphics & Editing', budget: '$10', time: 'Yesterday' },
]
const creators = [
  { name: 'Mika VU', user: '@Mika', skills: ['Clothing Designs', 'Textures'], image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=160&q=80' },
  { name: 'JayCreates3D', user: '@jaycreates', skills: ['3D Modelling'], image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&q=80' },
  { name: 'NiaVision', user: '@niavision', skills: ['Photo Editing', 'Graphics & Editing'], image: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=160&q=80' },
]
const categories = ['Clothing & Textures', 'Room Design', 'Graphics & Editing', '3D Modelling', 'Animation', 'Other Creative Work']

export default function LandingPage({ onDiscover, onCreators, onHow, onSignUp }: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [paused, setPaused] = useState(false)
  const trackRef = useRef<HTMLDivElement>(null)
  const pausedRef = useRef(false)
  useEffect(() => { pausedRef.current = paused }, [paused])
  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    let frame = 0
    let previous = 0
    let position = 0
    let velocity = 34
    const targetSpeed = 34
    let cycleWidth = 0
    const measure = () => {
      const first = track.children[0] as HTMLElement | undefined
      if (!first) return
      const gap = Number.parseFloat(getComputedStyle(track).columnGap || getComputedStyle(track).gap) || 0
      cycleWidth = showcase.length * (first.getBoundingClientRect().width + gap)
    }
    measure()
    const resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(track)
    const tick = (now: number) => {
      const delta = previous ? Math.min((now - previous) / 1000, 0.05) : 0
      previous = now
      const desired = pausedRef.current ? 0 : targetSpeed
      const response = paused ? 9 : 4
      velocity += (desired - velocity) * (1 - Math.exp(-response * delta))
      position += velocity * delta
      if (cycleWidth > 0 && position >= cycleWidth) position %= cycleWidth
      track.style.transform = `translate3d(-${position}px,0,0)`
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
    }
  }, [])
  return <div className="landing-page">
    <header className="landing-nav">
      <a className="landing-brand" href="#" onClick={event => event.preventDefault()} aria-label="VUDesk home"><img src="/assets/image logo.png" alt="VUDesk" /></a>
      <nav className={menuOpen ? 'landing-links open' : 'landing-links'}>
        <button className="active" onClick={onDiscover}>Discover</button><button onClick={onCreators}>Creators</button><button onClick={onHow}>Using VUDesk</button>
      </nav>
      <button className="landing-signup" onClick={onSignUp}>Sign Up</button>
      <button className="landing-menu-toggle" aria-label="Toggle menu" onClick={() => setMenuOpen(value => !value)}>{menuOpen ? <X/> : <Menu/>}</button>
    </header>
    <main>
      <section className="landing-hero">
        <div className="landing-hero-copy">
          <h1>Got a project? Find your people.</h1>
          <p>Looking for someone to bring your next IMVU idea to life?<br className="landing-desktop-break"/> Or got skills you're ready to put to work? There's a place for both.</p>
          <div className="landing-actions"><button className="landing-primary" onClick={onCreators}>Find Creators <ArrowUpRight size={16}/></button><button className="landing-secondary" onClick={onDiscover}>Explore Jobs</button></div>
        </div>
        <div className="landing-showcase" aria-label="Featured creative work carousel" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false) }}>
          <div className="landing-carousel-window"><div className="landing-carousel-track" ref={trackRef}>
            {[0, 1, 2].flatMap((copy) => showcase.map((item, index) => (
              <article className="landing-art-card" key={`${copy}-${item.title}`} aria-hidden={copy !== 1}>
                <img src={item.image} alt={copy === 1 ? item.title + ' example by ' + item.creator : ''} loading={copy === 1 && index < 3 ? 'eager' : 'lazy'} />
                <div className="landing-art-caption"><strong>{item.title}</strong><span>{item.creator}</span></div>
              </article>
            )))}
          </div></div>
        </div>
        <span className="landing-note">Your next collab could start here.</span>
      </section>
      <section className="landing-section landing-fresh">
        <div className="landing-section-heading"><div><h2>Fresh Off The Desk</h2><p>New projects, new ideas and people looking for their next creative partner.<br/>Have a look around.</p></div></div>
        <div className="landing-job-grid">{jobs.map(job=><article className="landing-job-card" key={job.title}><div className="landing-job-top"><span className="landing-job-category">{job.category}</span><span className="landing-job-time">{job.time}</span></div><h3>{job.title}</h3><span className="landing-job-user">{job.user}</span><div className="landing-job-bottom"><strong>{job.budget}</strong><button onClick={onDiscover}>View Job</button></div></article>)}</div>
        <button className="landing-text-link" onClick={onDiscover}>See all jobs</button>
      </section>
      <section className="landing-section landing-creators">
        <div className="landing-section-heading"><div><h2>Meet The Creators</h2><p>Good work deserves to be seen.<br/>Check out what people are making and find someone whose style matches your next idea.</p></div></div>
        <div className="landing-creator-grid">{creators.map(creator=><article className="landing-creator-card" key={creator.user}><img className="landing-avatar" src={creator.image} alt={creator.name}/><h3>{creator.name}</h3><span className="landing-creator-handle">{creator.user}</span><div className="landing-skill-tags">{creator.skills.map((skill,index)=><span className={`skill-${index}`} key={skill}>{skill}</span>)}</div><strong className="landing-availability">Open to Projects</strong><button onClick={onCreators}>View Profile</button></article>)}</div>
        <button className="landing-text-link" onClick={onCreators}>Meet More Creators</button>
      </section>
      <section className="landing-category-section"><div className="landing-section-heading"><div><h2>Find your kind of creative</h2><p>Start with the kind of work you're looking for.</p></div></div><div className="landing-category-grid">{categories.map((category,index)=><button key={category} onClick={onDiscover}><span>0{index+1}</span><strong>{category}</strong><ArrowUpRight size={18}/></button>)}</div></section>
      <section className="landing-section landing-corner"><div className="landing-section-heading"><div><h2>A little inspiration never hurts.</h2><p>Take a look at what creators are making. You might find your next favourite style, a fresh idea or the person you've been looking for.</p></div><button className="landing-text-link" onClick={onCreators}>Explore the gallery <ArrowRight size={16}/></button></div><div className="landing-corner-grid">{showcase.slice(0,4).map(item=><article className="landing-corner-card" key={item.title}><img src={item.image} alt={item.title} loading="lazy"/><div><strong>{item.title}</strong><small>by {item.creator}</small></div></article>)}</div></section>
      <section className="landing-how"><div className="landing-section-heading"><div><h2>Using VUDesk is simple.</h2></div></div><div className="landing-how-grid"><article><span className="landing-how-label">FOR CLIENTS</span><h3>Looking for someone?</h3><ol><li>Browse creators or explore available jobs.</li><li>Find someone whose work you like.</li><li>Apply, connect and discuss your project.</li></ol><button className="landing-secondary" onClick={onCreators}>Find a creator <ArrowUpRight size={16}/></button></article><article><span className="landing-how-label">FOR CREATORS</span><h3>Ready to show what you can do?</h3><ol><li>Create your profile.</li><li>Add examples of your work.</li><li>Find projects and apply.</li></ol><button className="landing-primary" onClick={onSignUp}>Join as a creator <ArrowUpRight size={16}/></button></article></div></section>
      <section className="landing-final"><h2>So, what are we making?</h2><p>Find your next creative partner, put your skills out there or discover something new. There's room for you here.</p><div className="landing-actions"><button className="landing-primary" onClick={onDiscover}>Explore Jobs <ArrowUpRight size={17}/></button><button className="landing-secondary" onClick={onSignUp}>Join VUDesk <ArrowUpRight size={17}/></button></div></section>
    </main>
    <footer className="landing-footer"><div><a className="landing-brand" href="#" onClick={event=>event.preventDefault()}><img src="/assets/image logo.png" alt="VUDesk"/></a><p>Made for the IMVU creative community.</p><small>© 2026 VUDesk. All rights reserved.</small></div><div><strong>Explore</strong><button onClick={onDiscover}>Discover Jobs</button><button onClick={onCreators}>Find Creators</button><button onClick={onCreators}>Creative Corner</button></div><div><strong>VUDesk</strong><button onClick={onHow}>About Us</button><button onClick={onHow}>How it Works</button><button onClick={onHow}>Help & Support</button></div><div><strong>The important stuff</strong><button onClick={onHow}>Community Guidelines</button><button onClick={onHow}>Terms of Service</button><button onClick={onHow}>Privacy Policy</button></div></footer>
  </div>
}
