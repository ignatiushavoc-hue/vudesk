import { useLayoutEffect, useRef } from 'react'
import './scroll-depth-gallery.css'

export default function ScrollDepthGallery() {
  const sectionRef = useRef<HTMLElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  useLayoutEffect(() => {
    const section = sectionRef.current
    const video = videoRef.current
    if (!section || !video) return

    let progress = 0
    let raf = 0
    let lastTouchY: number | null = null
    let duration = 6

    const renderFrame = () => {
      raf = 0
      if (!Number.isFinite(duration) || duration <= 0) return
      const target = progress * duration
      if (Math.abs(video.currentTime - target) > 0.012) {
        try { video.currentTime = target } catch { /* Wait for media metadata. */ }
      }
    }

    const setProgress = (next: number) => {
      progress = Math.max(0, Math.min(1, next))
      if (!raf) raf = requestAnimationFrame(renderFrame)
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const delta = event.deltaMode === 1 ? event.deltaY * 16 :
        event.deltaMode === 2 ? event.deltaY * window.innerHeight : event.deltaY
      setProgress(progress + delta / 1700)
    }
    const onTouchStart = (event: TouchEvent) => {
      lastTouchY = event.touches[0]?.clientY ?? null
    }
    const onTouchMove = (event: TouchEvent) => {
      if (lastTouchY === null || !event.touches[0]) return
      event.preventDefault()
      const y = event.touches[0].clientY
      setProgress(progress + (lastTouchY - y) / 1100)
      lastTouchY = y
    }
    const clearTouch = () => { lastTouchY = null }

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

    const onMetadata = () => {
      duration = Number.isFinite(video.duration) ? video.duration : 6
      video.currentTime = 0
    }
    video.addEventListener('loadedmetadata', onMetadata)
    video.muted = true
    video.defaultMuted = true
    video.pause()
    if (video.readyState >= 1) onMetadata()

    return () => {
      cancelAnimationFrame(raf)
      section.removeEventListener('wheel', onWheel)
      section.removeEventListener('touchstart', onTouchStart)
      section.removeEventListener('touchmove', onTouchMove)
      section.removeEventListener('touchend', clearTouch)
      section.removeEventListener('touchcancel', clearTouch)
      video.removeEventListener('loadedmetadata', onMetadata)
      html.style.overflow = previous.htmlOverflow
      body.style.overflow = previous.bodyOverflow
      html.style.overscrollBehavior = previous.htmlOverscroll
      body.style.overscrollBehavior = previous.bodyOverscroll
    }
  }, [])

  return (
    <main className="phone-reveal" ref={sectionRef}>
      <div className="phone-video-stage">
        <video
          ref={videoRef}
          className="phone-scroll-video"
          src="/videos/iphone-18-animation.mp4"
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          aria-label="Scroll-controlled iPhone animation"
        />
      </div>
    </main>
  )
}
