import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
gsap.registerPlugin(ScrollTrigger)
import './scroll-depth-gallery.css'


const PHOTOS = [
  'photo-1519608487953-e999c86e7455',
  'photo-1470770841072-f978cf4d019e',
  'photo-1500530855697-b586d89ba3ee',
  'photo-1470252649378-9c29740c9fa8',
  'photo-1506744038136-46273834b3fb',
  'photo-1469474968028-56623f02e42e',
  'photo-1472214103451-9374bd1c798e',
  'photo-1441974231531-c6227db76b6e',
  'photo-1472396961693-142e6e269027',
  'photo-1501785888041-af3ef285b470',
  'photo-1497250681960-ef046c08a56e',
  'photo-1518837695005-2083093ee35b'
]

function GalleryPhotos() {
  return (
    <div className="phone-gallery-viewport">
      <div className="phone-gallery-track">
        {PHOTOS.map((photo, index) => (
          <div className="phone-photo" key={photo}>
            <img src={'https://images.unsplash.com/' + photo + '?auto=format&fit=crop&w=700&q=85'} alt={'Gallery photograph ' + (index + 1)} />
          </div>
        ))}
      </div>
    </div>
  )
}

function PhoneScreen() {
  return (
    <div className="phone-screen">
      <div className="phone-wallpaper" />
      <div className="phone-status"><span>9:41</span><span className="phone-status-icons">▮ ▮ ▰</span></div>
      <div className="phone-island"><span /></div>
      <div className="phone-lock-content">
        <div className="phone-lock-date">Monday, December 14</div>
        <div className="phone-lock-time">9:41</div>
        <div className="phone-lock-hint">Swipe up to unlock</div>
      </div>
      <div className="phone-faceid"><div className="phone-faceid-ring">✓</div><span>Face ID</span></div>
      <div className="phone-home">
        <div className="phone-home-date">Monday, December 14</div>
        <div className="phone-home-clock">9:41</div>
        <div className="phone-app-grid">
          <div className="phone-app"><span className="app-icon app-photos">✿</span><small>Photos</small></div>
          <div className="phone-app"><span className="app-icon app-camera">◉</span><small>Camera</small></div>
          <div className="phone-app"><span className="app-icon app-files">▤</span><small>Files</small></div>
          <div className="phone-app"><span className="app-icon app-settings">⚙</span><small>Settings</small></div>
        </div>
        <div className="phone-dock"><span>●</span><span>◉</span><span>✉</span><span>♫</span></div>
      </div>
      <div className="phone-gallery">
        <div className="gallery-status"><span>9:41</span><span>▮ ▮ ▰</span></div>
        <div className="gallery-header"><span>Albums</span><strong>Library</strong><span>•••</span></div>
        <div className="gallery-title">Recent</div>
        <div className="gallery-subtitle">All Photos · 248 Items</div>
        <GalleryPhotos />
        <div className="gallery-tabbar"><span>▦<small>Library</small></span><span>◫<small>For You</small></span><span>▣<small>Albums</small></span><span>⌕<small>Search</small></span></div>
      </div>
      <div className="phone-screen-glass" />
    </div>
  )
}

export default function ScrollDepthGallery() {
  const rootRef = useRef<HTMLElement>(null)
  const phoneRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const root = rootRef.current
    const phone = phoneRef.current
    if (!root || !phone) return

    const screen = phone.querySelector('.phone-screen')
    const lock = phone.querySelector('.phone-lock-content')
    const face = phone.querySelector('.phone-faceid')
    const home = phone.querySelector('.phone-home')
    const gallery = phone.querySelector('.phone-gallery')
    const photos = phone.querySelector('.phone-gallery-track')
    gsap.set(phone, { transformPerspective: 1400, transformOrigin: '50% 50%', scale: 0.42, y: 100, rotateY: -34, rotateX: 15, z: -500 })
    gsap.set(screen, { opacity: 0 })
    gsap.set([lock, face, home, gallery], { opacity: 0 })
    gsap.set(photos, { y: 0 })

    const tl = gsap.timeline({
      defaults: { ease: 'power2.inOut' },
      scrollTrigger: {
        trigger: root,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 1,
        invalidateOnRefresh: true
      }
    })
    tl.to(phone, { scale: 1, y: 0, rotateY: 0, rotateX: 0, z: 0, duration: 1.8, ease: 'power3.out' }, 0)
      .to(screen, { opacity: 1, duration: 0.4 }, 1.35)
      .to(lock, { opacity: 1, y: 0, duration: 0.55 }, 1.55)
      .to(face, { opacity: 1, scale: 1, duration: 0.4 }, 3.0)
      .to(face, { opacity: 0, scale: 1.12, duration: 0.4 }, 3.9)
      .to(lock, { opacity: 0, y: -24, duration: 0.45 }, 3.95)
      .to(home, { opacity: 1, duration: 0.5 }, 4.2)
      .to(home, { opacity: 0, duration: 0.35 }, 6.0)
      .to(gallery, { opacity: 1, duration: 0.5 }, 6.25)
      .to(photos, { y: -650, duration: 5.5, ease: 'none' }, 7.0)

    return () => {
      tl.scrollTrigger?.kill()
      tl.kill()
    }
  }, [])

  return (
    <main className="phone-reveal" ref={rootRef}>
      <div className="phone-scene">
        <div className="phone-glow" />
        <div className="phone-device" ref={phoneRef} aria-label="Black iPhone-style phone showing a photo gallery">
          <div className="phone-side phone-side-left" />
          <div className="phone-side phone-side-right" />
          <div className="phone-frame">
            <PhoneScreen />
          </div>
        </div>
        <div className="phone-scroll-cue">SCROLL TO EXPLORE</div>
      </div>
    </main>
  )
}
