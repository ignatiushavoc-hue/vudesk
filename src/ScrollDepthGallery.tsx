import { useLayoutEffect, useRef } from 'react'
import './scroll-depth-gallery.css'

const images = [
  '14f39e4caf4689c512e5433bca4c1f7d.jpg',
  '1961af15259fe239ba0e97e5e05c97ea.jpg',
  '1eed37b991547552e34dd35294b7cb2a.jpg',
  '44e326aaca09a3fb5172b2fe111223a9.jpg',
  '4ee89ed678a1b25833ad17af6e28fdfd.jpg',
  '62b5b670698045bdd57822e920c82ff0.jpg',
  '645786786ea9659a1dc0ad3a46502e00.jpg',
  '6a6c13c9b8342a7cc575914142f97a83.jpg',
  '6af3537c2199df40f758c344aa190708.jpg',
  'a04f1c87733ea53dcb13104aef66dbe1.jpg',
  'b69a5f45d469fa9eeddc030f18403758.jpg',
  'd1a22a7d91c6abf9bbcdf9484a59236d.jpg',
]

// Golden-angle spiral: distant cards sit close to the vanishing point;
// each successive card steps outward while remaining evenly separated.
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

const placements = images.map((_, index) => {
  const angle = index * GOLDEN_ANGLE - Math.PI / 2
  const radius = 7 + Math.sqrt(index) * 7.5
  const depth = -(images.length - index) * 560 - 420

  return {
    x: 50 + Math.cos(angle) * radius,
    y: 50 + Math.sin(angle) * radius * 0.78,
    z: depth,
    r: (angle * 180 / Math.PI) * 0.18,
    ry: Math.cos(angle) * 7,
    s: 0.92 + (index % 3) * 0.07,
  }
})

export default function ScrollDepthGallery() {
  const sectionRef = useRef<HTMLElement>(null)
  const cameraRef = useRef<HTMLDivElement>(null)
  const countRef = useRef<HTMLSpanElement>(null)
  const progressRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const section = sectionRef.current
    const camera = cameraRef.current
    if (!section || !camera) return

    let progress = 0
    let lastTouchY: number | null = null
    let raf = 0

    const paint = () => {
      raf = 0
      const travel = progress * 7600
      const fadeIn = Math.min(1, progress / 0.11)
      const fadeOut = Math.min(1, (1 - progress) / 0.11)
      const sceneOpacity = Math.max(0, Math.min(fadeIn, fadeOut))
      camera.style.transform = `translate3d(0, 0, ${travel}px)`
      camera.style.opacity = String(sceneOpacity)
      section.style.setProperty('--scene-opacity', String(sceneOpacity))
      if (countRef.current) {
        const current = Math.min(images.length, Math.floor(progress * (images.length - 1)) + 1)
        countRef.current.textContent = `${String(current).padStart(2, '0')} / ${images.length}`
      }
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${progress})`
    }

    const setProgress = (value: number) => {
      progress = Math.max(0, Math.min(1, value))
      if (!raf) raf = requestAnimationFrame(paint)
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const delta = event.deltaMode === 1 ? event.deltaY * 16 :
        event.deltaMode === 2 ? event.deltaY * window.innerHeight : event.deltaY
      setProgress(progress + delta / 3100)
    }
    const onTouchStart = (event: TouchEvent) => {
      lastTouchY = event.touches[0]?.clientY ?? null
    }
    const onTouchMove = (event: TouchEvent) => {
      if (lastTouchY === null || !event.touches[0]) return
      event.preventDefault()
      const y = event.touches[0].clientY
      setProgress(progress + (lastTouchY - y) / 1900)
      lastTouchY = y
    }
    const clearTouch = () => { lastTouchY = null }
    const onKeyDown = (event: KeyboardEvent) => {
      if (['ArrowDown', 'PageDown', ' '].includes(event.key)) {
        event.preventDefault()
        setProgress(progress + .075)
      } else if (['ArrowUp', 'PageUp'].includes(event.key)) {
        event.preventDefault()
        setProgress(progress - .075)
      } else if (event.key === 'Home') {
        event.preventDefault()
        setProgress(0)
      } else if (event.key === 'End') {
        event.preventDefault()
        setProgress(1)
      }
    }

    const html = document.documentElement
    const body = document.body
    const previous = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      htmlOverscroll: html.style.overscrollBehavior,
      bodyOverscroll: body.style.overscrollBehavior,
    }
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    html.style.overscrollBehavior = 'none'
    body.style.overscrollBehavior = 'none'

    section.addEventListener('wheel', onWheel, { passive: false })
    section.addEventListener('touchstart', onTouchStart, { passive: true })
    section.addEventListener('touchmove', onTouchMove, { passive: false })
    section.addEventListener('touchend', clearTouch)
    section.addEventListener('touchcancel', clearTouch)
    window.addEventListener('keydown', onKeyDown)
    paint()

    return () => {
      cancelAnimationFrame(raf)
      section.removeEventListener('wheel', onWheel)
      section.removeEventListener('touchstart', onTouchStart)
      section.removeEventListener('touchmove', onTouchMove)
      section.removeEventListener('touchend', clearTouch)
      section.removeEventListener('touchcancel', clearTouch)
      window.removeEventListener('keydown', onKeyDown)
      html.style.overflow = previous.htmlOverflow
      body.style.overflow = previous.bodyOverflow
      html.style.overscrollBehavior = previous.htmlOverscroll
      body.style.overscrollBehavior = previous.bodyOverscroll
    }
  }, [])

  return (
    <main className="tunnel-gallery" ref={sectionRef}>
      <div className="tunnel-topbar">
        <div className="tunnel-brand">VUDesk<span>CREATIVE INDEX</span></div>
        <div className="tunnel-top-note">A collection of visual work</div>
      </div>

      <div className="tunnel-viewport" aria-label="3D image tunnel. Scroll or swipe to move through the gallery.">
        <div className="tunnel-camera" ref={cameraRef}>
          {images.map((image, index) => {
            const item = placements[index]
            return (
              <figure
                className={`tunnel-card tunnel-card-${index % 4}`}
                key={image}
                style={{
                  left: `${item.x}%`,
                  top: `${item.y}%`,
                  transform: `translate(-50%, -50%) translateZ(${item.z}px) rotateZ(${item.r}deg) rotateY(${item.ry}deg) scale(${item.s})`,
                }}
              >
                <img src={`/images/gallery/${image}`} alt={`Gallery artwork ${index + 1}`} draggable="false" />
              </figure>
            )
          })}
        </div>
      </div>

      <div className="tunnel-center-glow" aria-hidden="true" />
      <div className="tunnel-vignette" aria-hidden="true" />

      <div className="tunnel-bottom">
        <div className="tunnel-index">
          <span ref={countRef}>01 / {images.length}</span>
          <h1>Visual<br />Archive<span className="tunnel-period">.</span></h1>
          <p>Selected imagery · An exploration in depth</p>
        </div>
        <div className="tunnel-progress-wrap">
          <span>SCROLL TO EXPLORE</span>
          <div className="tunnel-progress-track"><div ref={progressRef} className="tunnel-progress-fill" /></div>
        </div>
      </div>
    </main>
  )
}
