import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Menu, X } from 'lucide-react'

type Props = {
  onDiscover: () => void
  onCreators: () => void
  onHow: () => void
  onSignUp: () => void
}

const showcase = [
  { title: 'Midnight Lounge', type: 'Room Design', creator: '@jaycreates', tone: 'lavender' },
  { title: 'After Hours', type: 'Clothing Design', creator: '@mika', tone: 'peach' },
  { title: 'Soft Focus', type: 'Graphics', creator: '@niavision', tone: 'yellow' },
  { title: 'Neon Dreams', type: 'Room Design', creator: '@starryvibes', tone: 'blue' },
]
const jobs = [
  { title: 'Looking for a room designer', user: '@starryvibes', category: 'Room Design', budget: '$15–$25', time: '2 hours ago' },
  { title: 'Need a custom clothing texture', user: '@itsmika', category: 'Textures', budget: 'Not specified', time: '5 hours ago' },
  { title: 'Looking for someone to edit promo pictures', user: '@cloudynights', category: 'Graphics & Editing', budget: '$10', time: 'Yesterday' },
]
const creators = [
  { name: 'Mika', user: '@mika', skills: 'Clothing Design · Textures', available: true, tone: 'peach' },
  { name: 'Jay', user: '@jaycreates', skills: 'Room Design · 3D Modelling', available: true, tone: 'blue' },
  { name: 'Nia', user: '@niavision', skills: 'Graphics · Photo Editing', available: false, tone: 'yellow' },
]
const categories = ['Clothing & Textures', 'Room Design', 'Graphics & Editing', '3D Modelling', 'Animation', 'Other Creative Work']

export default function LandingPage({ onDiscover, onCreators, onHow, onSignUp }: Props) {
  const [active, setActive] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    const timer = window.setInterval(() => setActive(value => (value + 1) % showcase.length), 4800)
    return () => window.clearInterval(timer)
  }, [])
  const move = (direction: number) => setActive(value => (value + direction + showcase.length) % showcase.length)
  return <div className="landing-page">
    <header className="landing-nav">
      <a className="landing-brand" href="#" onClick={event => event.preventDefault()}><span className="landing-brand-mark">VU</span>Desk</a>
      <nav className={menuOpen ? 'landing-links open' : 'landing-links'}>
        <button onClick={onDiscover}>Discover</button><button onClick={onCreators}>Creators</button><button onClick={onHow}>How it works</button>
      </nav>
      <button className="landing-signup" onClick={onSignUp}>Sign Up <ArrowUpRight size={16}/></button>
      <button className="landing-menu-toggle" aria-label="Toggle menu" onClick={() => setMenuOpen(value => !value)}>{menuOpen ? <X/> : <Menu/>}</button>
    </header>

    <main>
      <section className="landing-hero">
        <div className="landing-hero-copy">
          <span className="landing-kicker">A CREATIVE SPACE FOR THE IMVU COMMUNITY</span>
          <h1>Got a project?<br/><em>Find your people.</em></h1>
          <p>Looking for someone to bring your next IMVU idea to life? Or got skills you're ready to put to work? There's a place for both.</p>
          <div className="landing-actions"><button className="landing-primary" onClick={onCreators}>Find Creators <ArrowUpRight size={17}/></button><button className="landing-secondary" onClick={onDiscover}>Explore Jobs <ArrowUpRight size={17}/></button></div>
          <span className="landing-note">Your next collab could start here.</span>
        </div>
        <div className="landing-showcase" aria-label="Featured creative work carousel">
          <div className="landing-showcase-top"><span>CREATIVE SPOTLIGHT</span><span>0{active + 1} / 0{showcase.length}</span></div>
          <div className="landing-carousel-window"><div className="landing-carousel-track" style={{ transform: `translateX(-${active * 100}%)` }}>
            {showcase.map((item, index) => <article className={`landing-art-card art-${item.tone}`} key={item.title}>
              <div className="landing-art-visual"><span className="landing-art-stamp">VU / {String(index + 1).padStart(2, '0')}</span><span className="landing-art-shape shape-one"/><span className="landing-art-shape shape-two"/><span className="landing-art-title">{item.title}</span></div>
              <div className="landing-art-caption"><div><strong>{item.title}</strong><span>{item.type} · {item.creator}</span></div><ArrowUpRight size={18}/></div>
            </article>)}
          </div></div>
          <div className="landing-carousel-controls"><span>Explore work from the community</span><div><button aria-label="Previous featured work" onClick={() => move(-1)}><ChevronLeft/></button><button aria-label="Next featured work" onClick={() => move(1)}><ChevronRight/></button></div></div>
          <div className="landing-carousel-dots">{showcase.map((item,index)=><button key={item.title} aria-label={`Show ${item.title}`} className={active===index?'active':''} onClick={()=>setActive(index)}/>)}</div>
        </div>
      </section>

      <section className="landing-section landing-fresh">
        <div className="landing-section-heading"><div><span className="landing-kicker">NEW OPPORTUNITIES</span><h2>Fresh off the desk.</h2><p>New projects, new ideas and people looking for their next creative partner. Have a look around.</p></div><button className="landing-text-link" onClick={onDiscover}>See all jobs <ArrowRight size={16}/></button></div>
        <div className="landing-job-grid">{jobs.map((job,index)=><article className="landing-job-card" key={job.title}><span className="landing-card-index">0{index+1}</span><span className="landing-job-category">{job.category}</span><h3>{job.title}</h3><div className="landing-job-meta"><strong>{job.user}</strong><span>{job.time}</span></div><div className="landing-job-bottom"><strong>{job.budget}</strong><ArrowUpRight size={17}/></div></article>)}</div>
      </section>

      <section className="landing-section landing-creators">
        <div className="landing-section-heading"><div><span className="landing-kicker">THE PEOPLE BEHIND THE WORK</span><h2>Meet the creators.</h2><p>Good work deserves to be seen. Check out what people are making and find someone whose style matches your next idea.</p></div><button className="landing-text-link" onClick={onCreators}>Meet more creators <ArrowRight size={16}/></button></div>
        <div className="landing-creator-grid">{creators.map((creator,index)=><article className="landing-creator-card" key={creator.user}><div className={`landing-avatar avatar-${creator.tone}`}>{creator.name.slice(0,1)}</div><div className="landing-creator-info"><h3>{creator.name}</h3><span>{creator.user}</span><p>{creator.skills}</p><small className={creator.available?'available':'unavailable'}>{creator.available?'Open to projects':'Not taking projects'}</small></div><span className="landing-card-index">0{index+1}</span></article>)}</div>
      </section>

      <section className="landing-category-section"><div className="landing-section-heading"><div><span className="landing-kicker">FIND YOUR STARTING POINT</span><h2>What are you looking for?</h2><p>Whatever you've got in mind, start with what you need.</p></div><button className="landing-text-link" onClick={onDiscover}>Explore all jobs <ArrowRight size={16}/></button></div><div className="landing-category-grid">{categories.map((category,index)=><button key={category} onClick={onDiscover}><span>0{index+1}</span><strong>{category}</strong><ArrowUpRight size={18}/></button>)}</div></section>

      <section className="landing-section landing-corner"><div className="landing-section-heading"><div><span className="landing-kicker">MADE IN THE COMMUNITY</span><h2>A little inspiration never hurts.</h2><p>Take a look at what creators are making. You might find your next favourite style, a fresh idea or the person you've been looking for.</p></div><button className="landing-text-link" onClick={onCreators}>Explore the gallery <ArrowRight size={16}/></button></div><div className="landing-corner-grid">{showcase.map((item,index)=><article className={`landing-corner-card art-${item.tone}`} key={item.title}><div className="landing-corner-art"><span>{item.title}</span></div><div><strong>{item.title}</strong><small>{item.type} by {item.creator}</small></div></article>)}</div></section>

      <section className="landing-how"><div className="landing-section-heading"><div><span className="landing-kicker">NO COMPLICATED PROCESS</span><h2>Getting started is pretty simple.</h2></div></div><div className="landing-how-grid"><article><span className="landing-how-label">FOR CLIENTS</span><h3>Looking for someone?</h3><ol><li>Browse creators or explore available jobs.</li><li>Find someone whose work you like.</li><li>Apply, connect and discuss your project.</li></ol><button className="landing-secondary" onClick={onCreators}>Find a creator <ArrowUpRight size={16}/></button></article><article><span className="landing-how-label">FOR CREATORS</span><h3>Ready to show what you can do?</h3><ol><li>Create your profile.</li><li>Add examples of your work.</li><li>Find projects and apply.</li></ol><button className="landing-primary" onClick={onSignUp}>Join as a creator <ArrowUpRight size={16}/></button></article></div></section>

      <section className="landing-final"><span className="landing-kicker">YOUR NEXT IDEA STARTS SOMEWHERE</span><h2>So, what are we making?</h2><p>Find your next creative partner, put your skills out there or discover something new. There's room for you here.</p><div className="landing-actions"><button className="landing-primary" onClick={onDiscover}>Explore Jobs <ArrowUpRight size={17}/></button><button className="landing-secondary" onClick={onSignUp}>Join VUDesk <ArrowUpRight size={17}/></button></div></section>
    </main>
    <footer className="landing-footer"><div><a className="landing-brand" href="#" onClick={event=>event.preventDefault()}><span className="landing-brand-mark">VU</span>Desk</a><p>Made for the IMVU creative community.</p><small>© 2026 VUDesk. All rights reserved.</small></div><div><strong>Explore</strong><button onClick={onDiscover}>Discover Jobs</button><button onClick={onCreators}>Find Creators</button><button onClick={onCreators}>Creative Corner</button></div><div><strong>VUDesk</strong><button onClick={onHow}>About Us</button><button onClick={onHow}>How it Works</button><button onClick={onHow}>Help & Support</button></div><div><strong>The important stuff</strong><button onClick={onHow}>Community Guidelines</button><button onClick={onHow}>Terms of Service</button><button onClick={onHow}>Privacy Policy</button></div></footer>
  </div>
}
