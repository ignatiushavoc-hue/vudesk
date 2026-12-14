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
    const context = gsap.context(() => {
      const isMobile = window.matchMedia('(max-width: 700px)').matches
      const stepDistance = isMobile ? 190 : 235

      gsap.set(cards, {
        z: (index) => -1150 - index * stepDistance,
        scale: 0.46,
        y: 45,
        rotationX: 7,
        opacity: 0,
        force3D: true,
      })

      const sequence = gsap.timeline({
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: () => '+=' + window.innerHeight * (galleryItems.length + 0.7),
          scrub: 1,
          pin: stage,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      })

      cards.forEach((card, index) => {
        if (index > 0) {
          sequence.to(cards[index - 1], {
            z: -175,
            scale: 0.84,
            y: -12,
            rotationX: -2,
            duration: 0.72,
            ease: 'none',
          }, index * 1.12)
        }

        sequence.to(card, {
          z: 175,
          scale: 1,
          y: 0,
          rotationX: 0,
          opacity: 1,
          duration: 1.12,
          ease: 'none',
        }, index * 1.12)
      })
    }, root)

    return () => context.revert()
  }, [])

  return (
    <section className="depth-gallery" ref={rootRef} aria-label="Scroll-driven image gallery">
      <div className="depth-gallery__stage" ref={stageRef}>
        <div className="depth-gallery__viewport">
          <div className="depth-gallery__space">
            {galleryItems.map((item, index) => (
              <article className="depth-gallery__card" key={item.image}>
                <img src={item.image} alt={item.alt} loading={index < 2 ? 'eager' : 'lazy'} />
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
