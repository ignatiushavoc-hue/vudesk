import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import './scroll-depth-gallery.css'

gsap.registerPlugin(ScrollTrigger)

const galleryItems = [
  { image: 'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1800&q=90', alt: 'Fashion editorial' },
  { image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1800&q=90', alt: 'Fashion portrait' },
  { image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1800&q=90', alt: 'Interior design' },
  { image: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=1800&q=90', alt: 'Creative interior details' },
  { image: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=1800&q=90', alt: 'Portrait photography' },
  { image: 'https://images.unsplash.com/photo-1493612276216-ee3925520721?auto=format&fit=crop&w=1800&q=90', alt: 'Creative workspace' },
]

export default function ScrollDepthGallery() {
  const rootRef = useRef<HTMLElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    const root = rootRef.current
    const stage = stageRef.current
    if (!root || !stage) return

    const cards = gsap.utils.toArray<HTMLElement>('.depth-gallery__card', stage)
    const tunnelFrames = gsap.utils.toArray<HTMLElement>('.depth-gallery__tunnel-frame', stage)

    const context = gsap.context(() => {
      const isMobile = window.matchMedia('(max-width: 700px)').matches
      const stepDistance = isMobile ? 205 : 245

      gsap.set(cards, {
        z: (index) => -1320 - index * stepDistance,
        scale: 0.38,
        y: 24,
        rotationX: 4,
        opacity: 0,
        force3D: true,
      })

      gsap.set(tunnelFrames, {
        z: (index) => -1500 + index * 260,
        scale: (index) => 0.3 + index * 0.105,
        opacity: (index) => 0.025 + index * 0.018,
        force3D: true,
      })

      const sequence = gsap.timeline({
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: () => '+=' + window.innerHeight * (galleryItems.length + 0.8),
          scrub: 0.85,
          pin: stage,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      })

      const travel = galleryItems.length * 1.18

      // The corridor itself advances toward the camera as the page scrolls.
      tunnelFrames.forEach((frame, index) => {
        sequence.to(frame, {
          z: 1500 + index * 260,
          scale: 1.05 + index * 0.105,
          opacity: 0,
          duration: travel,
          ease: 'none',
        }, 0)
      })

      // Each image flies out of the distance, crosses the camera, then disappears.
      cards.forEach((card, index) => {
        const start = index * 1.18
        sequence.to(card, {
          z: 80,
          scale: 1,
          y: 0,
          rotationX: 0,
          opacity: 1,
          duration: 0.78,
          ease: 'none',
        }, start)
        sequence.to(card, {
          z: 1500,
          scale: 1.9,
          y: -18,
          opacity: 0,
          duration: 0.62,
          ease: 'none',
        }, start + 0.78)
      })
    }, root)

    return () => context.revert()
  }, [])

  return (
    <section className="depth-gallery" ref={rootRef} aria-label="Scroll-driven image gallery">
      <div className="depth-gallery__stage" ref={stageRef}>
        <div className="depth-gallery__viewport">
          <div className="depth-gallery__space">
            {Array.from({ length: 7 }, (_, index) => (
              <div className="depth-gallery__tunnel-frame" key={index} aria-hidden="true" />
            ))}
            {galleryItems.map((item, index) => (
              <article className="depth-gallery__card" key={item.image}>
                <img src={item.image} alt={item.alt} loading={index < 2 ? 'eager' : 'lazy'} />
              </article>
            ))}
          </div>
        </div>
        <h1 className="depth-gallery__title">GALLERY</h1>
      </div>
    </section>
  )
}
