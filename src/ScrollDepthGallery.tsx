import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import './scroll-depth-gallery.css'

gsap.registerPlugin(ScrollTrigger)

const galleryItems = [
  { image: 'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1200&q=90', alt: 'Fashion editorial', left: 5, top: 4, width: 27, height: 53, depth: -1780 },
  { image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1200&q=90', alt: 'Fashion portrait', left: 57, top: 2, width: 38, height: 35, depth: -1420 },
  { image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=90', alt: 'Interior design', left: 36, top: 31, width: 28, height: 34, depth: -1060 },
  { image: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=1200&q=90', alt: 'Creative interior details', left: 2, top: 63, width: 35, height: 34, depth: -700 },
  { image: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=1200&q=90', alt: 'Portrait photography', left: 68, top: 44, width: 27, height: 48, depth: -340 },
  { image: 'https://images.unsplash.com/photo-1493612276216-ee3925520721?auto=format&fit=crop&w=1200&q=90', alt: 'Creative workspace', left: 40, top: 72, width: 24, height: 25, depth: -140 },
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
      const travel = window.innerHeight * 2.15

      gsap.set(cards, {
        z: (index) => galleryItems[index].depth,
        opacity: 0.92,
        scale: 1,
        rotationX: 0,
        force3D: true,
      })

      gsap.set(tunnelFrames, {
        z: (index) => -1850 + index * 290,
        scale: (index) => 0.24 + index * 0.12,
        opacity: (index) => 0.025 + index * 0.014,
        force3D: true,
      })

      const sequence = gsap.timeline({
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: () => '+=' + window.innerHeight * 7,
          scrub: 0.8,
          pin: stage,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      })

      // Every image travels through the corridor together, each at a different depth.
      cards.forEach((card, index) => {
        sequence.to(card, {
          z: galleryItems[index].depth + travel,
          duration: 7,
          ease: 'none',
        }, 0)
        const fadeAt = (-galleryItems[index].depth / travel) * 7
        sequence.to(card, {
          opacity: 0,
          duration: 0.85,
          ease: 'none',
        }, Math.max(0, fadeAt))
      })

      tunnelFrames.forEach((frame, index) => {
        sequence.to(frame, {
          z: 1450 + index * 290,
          scale: 1.05 + index * 0.12,
          opacity: 0,
          duration: 7,
          ease: 'none',
        }, 0)
      })
    }, root)

    return () => context.revert()
  }, [])

  return (
    <section className="depth-gallery" ref={rootRef} aria-label="Scroll-driven image tunnel">
      <div className="depth-gallery__stage" ref={stageRef}>
        <div className="depth-gallery__viewport">
          <div className="depth-gallery__space">
            {Array.from({ length: 8 }, (_, index) => (
              <div className="depth-gallery__tunnel-frame" key={index} aria-hidden="true" />
            ))}
            {galleryItems.map((item, index) => (
              <article
                className="depth-gallery__card"
                key={item.image}
                style={{
                  left: `${item.left}%`,
                  top: `${item.top}%`,
                  width: `${item.width}%`,
                  height: `${item.height}%`,
                }}
              >
                <img src={item.image} alt={item.alt} loading={index < 3 ? 'eager' : 'lazy'} />
              </article>
            ))}
          </div>
        </div>
        <h1 className="depth-gallery__title">GALLERY</h1>
      </div>
    </section>
  )
}
