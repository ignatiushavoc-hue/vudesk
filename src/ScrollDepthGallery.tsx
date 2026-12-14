import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import './scroll-depth-gallery.css'

gsap.registerPlugin(ScrollTrigger)

const galleryItems = [
  { title: 'Create without limits', category: 'CLOTHING & FASHION', image: 'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1500&q=85' },
  { title: 'Make every detail count', category: 'ACCESSORIES', image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1500&q=85' },
  { title: 'Build a world of your own', category: 'ROOMS & FURNITURE', image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1500&q=85' },
  { title: 'Give ideas a new texture', category: 'TEXTURES & MATERIALS', image: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=1500&q=85' },
  { title: 'Shape a new identity', category: 'AVATARS & APPEARANCE', image: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=1500&q=85' },
  { title: 'Turn concepts into reality', category: 'GRAPHICS & BRANDING', image: 'https://images.unsplash.com/photo-1493612276216-ee3925520721?auto=format&fit=crop&w=1500&q=85' },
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
      const stepDistance = isMobile ? 175 : 215

      gsap.set(cards, {
        z: (index) => -1050 - index * stepDistance,
        scale: 0.48,
        y: 70,
        rotationX: 8,
        opacity: 0,
        transformOrigin: '50% 50%',
        force3D: true,
      })

      const sequence = gsap.timeline({
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: () => '+=' + window.innerHeight * (galleryItems.length + 0.8),
          scrub: 1,
          pin: stage,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      })

      cards.forEach((card, index) => {
        if (index > 0) {
          sequence.to(cards[index - 1], {
            z: -145,
            scale: 0.82,
            y: -18,
            rotationX: -3,
            duration: 0.7,
            ease: 'none',
          }, index * 1.15)
        }

        sequence.to(card, {
          z: 190,
          scale: 1,
          y: 0,
          rotationX: 0,
          opacity: 1,
          duration: 1.15,
          ease: 'none',
        }, index * 1.15)
      })
    }, root)

    return () => context.revert()
  }, [])

  return (
    <section className="depth-gallery" ref={rootRef} aria-label="VUDesk creative gallery">
      <div className="depth-gallery__stage" ref={stageRef}>
        <div className="depth-gallery__intro">
          <span>MADE BY CREATORS</span>
          <h2>Ideas deserve<br />the spotlight.</h2>
          <p>Scroll to bring each creation into focus.</p>
        </div>

        <div className="depth-gallery__viewport">
          <div className="depth-gallery__space">
            {galleryItems.map((item, index) => (
              <article className="depth-gallery__card" key={item.title}>
                <img src={item.image} alt="" loading={index < 2 ? 'eager' : 'lazy'} />
                <div className="depth-gallery__shade" />
                <div className="depth-gallery__card-copy">
                  <span>{item.category}</span>
                  <h3>{item.title}</h3>
                  <small>0{index + 1} <i /> 0{galleryItems.length}</small>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="depth-gallery__scroll-note"><span /> SCROLL TO EXPLORE</div>
      </div>
    </section>
  )
}
