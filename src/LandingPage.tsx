import { useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Menu, X, Search, Sparkles, BriefcaseBusiness, MessageCircle, UserRound, Layers3, Shirt, Box, Image as ImageIcon, WandSparkles, Shapes } from 'lucide-react'

const creators = [
  { name: 'El Cielo', handle: '@elcielo', role: '3D artist · Clothing', image: 'https://images.unsplash.com/photo-1531058020387-3be344556be6?w=900&q=85', work: '01 / 06' },
  { name: 'LumiMesh', handle: '@lumimesh', role: 'Texture artist · Fashion', image: 'https://images.unsplash.com/photo-1551232864-3f0890e580d9?w=900&q=85', work: '02 / 06' },
  { name: 'VoelrEdits', handle: '@voelredits', role: 'Graphics · Visual design', image: 'https://images.unsplash.com/photo-1531058020387-3be344556be6?w=900&q=85', work: '03 / 06' },
]
const categories = [
  { title: 'Clothing & textures', count: '01', icon: Shirt },
  { title: 'Rooms & spaces', count: '02', icon: Box },
  { title: 'Graphics & editing', count: '03', icon: ImageIcon },
  { title: '3D modelling', count: '04', icon: Layers3 },
  { title: 'Animation & poses', count: '05', icon: WandSparkles },
  { title: 'Other creative work', count: '06', icon: Shapes },
]
const work = [
  { title: 'Digital fashion', type: 'CLOTHING / TEXTURES', image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?w=900&q=85' },
  { title: 'A space of your own', type: 'ROOM DESIGN', image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=900&q=85' },
  { title: 'Made to stand out', type: 'GRAPHICS / EDITING', image: 'https://images.unsplash.com/photo-1549490349-8643362247b5?w=900&q=85' },
  { title: 'Built in 3D', type: '3D MODELLING', image: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?w=900&q=85' },
]
function Brand() { return <a className="lp-brand" href="/"><span className="lp-brand-mark">VU</span><span>DESK</span></a> }

export default function LandingPage() {
  const [active, setActive] = useState(1)
  const [menuOpen, setMenuOpen] = useState(false)
  const move = (direction: number) => setActive(current => (current + direction + creators.length) % creators.length)
  return <div className="landing">
    <header className="lp-header">
      <Brand />
      <nav className={menuOpen ? 'lp-nav open' : 'lp-nav'}>
        <a href="/#jobs" onClick={() => setMenuOpen(false)}>Explore jobs</a>
        <a href="/#talent" onClick={() => setMenuOpen(false)}>Creators</a>
        <a href="#categories" onClick={() => setMenuOpen(false)}>Categories</a>
        <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
      </nav>
      <div className="lp-header-actions"><a className="lp-signin" href="/#jobs">Sign in</a><a className="lp-button lp-button-small" href="/#jobs">Get started <ArrowUpRight size={15}/></a></div>
      <button className="lp-menu-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen(v => !v)}>{menuOpen ? <X/> : <Menu/>}</button>
    </header>

    <main>
      <section className="lp-hero">
        <div className="lp-hero-copy">
          <div className="lp-kicker"><span/> THE CREATIVE NETWORK FOR IMVU</div>
          <h1>Got a project?<br/><em>Find your people.</em></h1>
          <p>Good ideas need the right people behind them. Find creative opportunities, meet talented creators and make something worth showing off.</p>
          <div className="lp-hero-actions"><a className="lp-button" href="/#jobs">Explore jobs <ArrowUpRight size={17}/></a><a className="lp-text-link" href="/#talent">Find creators <ArrowRight size={16}/></a></div>
          <div className="lp-hero-foot"><span>01 — A place for IMVU creativity</span><span>SCROLL TO EXPLORE <ArrowDown size={13}/></span></div>
        </div>
        <div className="lp-creator-stage">
          <div className="lp-stage-glow"/>
          <div className="lp-stage-label"><span>CREATOR SPOTLIGHT</span><span>VOL. 001</span></div>
          <div className="lp-card-stack">
            {creators.map((creator, index) => {
              const offset = (index - active + creators.length) % creators.length
              return <article key={creator.name} className={'lp-creator-card pos-' + offset} onClick={() => setActive(index)} aria-label={'Show ' + creator.name}>
                <img src={creator.image} alt="Creative portfolio preview"/>
                <div className="lp-card-shade"/>
                <div className="lp-card-top"><span>VU / CREATOR</span><span>{creator.work}</span></div>
                <div className="lp-card-info"><span>{creator.role}</span><h3>{creator.name}</h3><small>{creator.handle}</small></div>
              </article>
            })}
          </div>
          <div className="lp-stage-controls"><span>0{active + 1} <i>/ 03</i></span><div><button onClick={() => move(-1)} aria-label="Previous creator"><ChevronLeft size={18}/></button><button onClick={() => move(1)} aria-label="Next creator"><ChevronRight size={18}/></button></div></div>
        </div>
      </section>

      <section className="lp-categories lp-section" id="categories">
        <div className="lp-section-heading"><div><div className="lp-kicker">FIND YOUR CORNER</div><h2>What do you <em>want to make?</em></h2></div><a className="lp-text-link" href="/#jobs">Browse all opportunities <ArrowUpRight size={15}/></a></div>
        <div className="lp-category-grid">{categories.map(({title,count,icon:Icon}) => <a href="/#jobs" className="lp-category" key={title}><span className="lp-category-number">{count}</span><span className="lp-category-icon"><Icon size={21}/></span><strong>{title}</strong><ArrowUpRight className="lp-category-arrow" size={17}/></a>)}</div>
      </section>

      <section className="lp-inspiration lp-section">
        <div className="lp-section-heading"><div><div className="lp-kicker">A LITTLE INSPIRATION</div><h2>Ideas look better <em>made real.</em></h2><p>A glimpse of the kind of creativity happening across the community.</p></div><a className="lp-text-link" href="/#talent">Meet the creators <ArrowUpRight size={15}/></a></div>
        <div className="lp-work-grid">{work.map((item,index) => <a className={'lp-work-card work-' + index} href="/#talent" key={item.title}><img src={item.image} alt={item.title}/><div className="lp-work-overlay"><span>{item.type}</span><strong>{item.title}</strong><ArrowUpRight size={19}/></div></a>)}</div>
        <p className="lp-image-note">VISUAL REFERENCES · PORTFOLIO PREVIEWS WILL FEATURE COMMUNITY WORK</p>
      </section>

      <section className="lp-how lp-section" id="how-it-works">
        <div className="lp-how-heading"><div className="lp-kicker">LESS SEARCHING. MORE MAKING.</div><h2>One place.<br/><em>Two sides of the same idea.</em></h2><p>Whether you have a project to put out there or skills to put to work, VUDesk helps you make the connection.</p></div>
        <div className="lp-how-columns">
          <article className="lp-how-card"><div className="lp-how-icon"><BriefcaseBusiness size={22}/></div><span className="lp-how-index">01 / FOR CLIENTS</span><h3>Bring the idea.<br/>Find the talent.</h3><p>Post what you're looking for, explore creator portfolios and choose who feels right for the project.</p><ul><li>Post a creative job</li><li>Review applications</li><li>Connect and discuss</li></ul><a href="/#jobs">Find a creator <ArrowUpRight size={16}/></a></article>
          <article className="lp-how-card lp-how-card-featured"><div className="lp-how-icon"><Sparkles size={22}/></div><span className="lp-how-index">02 / FOR CREATORS</span><h3>Show your work.<br/>Find your next project.</h3><p>Build a public portfolio, discover opportunities and introduce yourself to people who need your skills.</p><ul><li>Showcase your portfolio</li><li>Find work that fits</li><li>Apply and connect</li></ul><a href="/#talent">Explore opportunities <ArrowUpRight size={16}/></a></article>
        </div>
      </section>

      <section className="lp-final-cta"><div className="lp-cta-orbit orbit-one"/><div className="lp-cta-orbit orbit-two"/><div className="lp-kicker">YOUR NEXT PROJECT STARTS HERE</div><h2>So, what are we<br/><em>making?</em></h2><p>Find the work. Find your people. Make it happen.</p><a className="lp-button lp-button-light" href="/#jobs">Get started <ArrowUpRight size={17}/></a><span className="lp-cta-mark">VU<span>.</span></span></section>
    </main>
    <footer className="lp-footer"><Brand/><span>Independent community platform · Not affiliated with IMVU.</span><span>© 2026 VUDesk</span></footer>
  </div>
}
