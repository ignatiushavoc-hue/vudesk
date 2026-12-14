import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import './scroll-depth-gallery.css'

gsap.registerPlugin(ScrollTrigger)

const DEMOS = [
  { name: 'Kitkat', id: 'LYpNyvm' }, { name: 'Newton', id: 'abzeaWJ' },
  { name: 'Launch', id: 'rNOqzbN' }, { name: 'Birthday', id: 'BaobKOJ' },
  { name: 'Impossible', id: 'ZjLKGY' }, { name: 'Care', id: 'RwPrOoz' },
  { name: 'Cubes', id: 'QWbRxXb' }, { name: 'Elon', id: 'RwWMwvY' },
  { name: 'Gun', id: 'GRoKOyg' }, { name: 'Moon', id: 'NWqemYK' },
  { name: 'Pokedex', id: 'eYpGQxr' }, { name: 'Record', id: 'RwraKYZ' },
  { name: 'Tcannon', id: 'eYpmBxQ' }, { name: 'Cloud', id: 'MWwRKvd' },
  { name: 'Fireflies', id: 'zYGQYWJ' }, { name: 'Train', id: 'eYpdPWa' },
  { name: 'Pancake', id: 'jJVpWZ' }, { name: 'Earth', id: 'aPzVme' },
  { name: 'Matryoshka', id: 'jOOYMLm' }, { name: 'Truck', id: 'MWWowEb' },
]

const SHUFFLED_DEMOS = [...DEMOS].sort(() => 0.5 - Math.random())
const PAGE_COUNT = 10
const CODE_SNIPPET = 'set(FOLD,{transformOrigin:"50% 100%",scaleY:0}),set(CLIPS,{transformOrigin:"50% 0"}),set(".cannon__shirt",{opacity:0}),set(".cannon",{y:28});\nconst SPEED=.15;\nconst FOLD_TL=()=>new timeline().to(LEFT_ARM,{duration:SPEED,rotateY:-180}).to(RIGHT_ARM,{duration:SPEED,rotateY:-180});\nORDER_TL.add(FOLD_TL()); ORDER_TL.add(LOAD_TL()); ORDER_TL.add(FIRE_TL());'

function Sketch({ index }: { index: number }) {
  const demo = SHUFFLED_DEMOS[index]
  return (
    <a className="book-sketch-link" href={`https://codepen.io/jh3y/full/${demo.id}`} target="_blank" rel="noreferrer noopener">
      <img src={`https://s3-us-west-2.amazonaws.com/s.cdpn.io/605876/${demo.name}-sketch.svg`} alt={demo.name} />
    </a>
  )
}

function CoverArt() {
  return (
    <svg className="book-sticker" viewBox="0 0 316 306" aria-hidden="true">
      <path d="M155 0c-37 0-63 8-85 30-6-6-21-7-29-7C22 23 6 38 6 56c1 24 9 34 24 40l-9 2-21 4 3 22c3 0 8 1 9 4 6 7 2 14 3 26 2 21 7 33 14 40 14 67 62 112 127 112 70 0 118-45 132-112 6-7 11-20 13-40 1-12-3-19 3-26 2-3 6-4 9-4l3-22-21-4-10-2c17-7 24-26 24-40 0-18-15-33-34-33-9 0-23 1-30 7-23-22-51-30-90-30z" fill="#f5f5f5"/>
      <ellipse cx="158" cy="180" rx="111" ry="112" fill="#803300"/>
      <ellipse cx="158" cy="204" rx="70" ry="43" fill="#e9c6af"/>
      <ellipse cx="112" cy="165" rx="12" ry="16" fill="#111"/>
      <ellipse cx="204" cy="165" rx="12" ry="16" fill="#111"/>
      <path d="M142 211q16 13 32 0" fill="none" stroke="#111" strokeWidth="7" strokeLinecap="round"/>
      <path d="M84 137q74-70 148 0l-7-28q-66-55-134 0z" fill="#1a1a1a"/>
      <path d="M117 108h83v19h-83z" fill="#e50000"/>
    </svg>
  )
}

function CoverCode() {
  return <span className="book-code">{CODE_SNIPPET}</span>
}

export default function ScrollDepthGallery() {
  const rootRef = useRef<HTMLElement>(null)
  const bookRef = useRef<HTMLDivElement>(null)
  const logoRef = useRef<HTMLImageElement>(null)

  useLayoutEffect(() => {
    const root = rootRef.current
    const book = bookRef.current
    if (!root || !book) return

    const pages = gsap.utils.toArray<HTMLElement>('.book__page', book)
    // Keep the book's center pinned while GSAP scales it toward the viewer.
    gsap.set(book, { xPercent: -50, yPercent: -50, scale: 0.5, transformOrigin: '50% 50%' })
    const ctx = gsap.context(() => {
      gsap.to(book, {
        scale: 1,
        scrollTrigger: { trigger: root, scrub: 1, start: 0, end: () => window.innerHeight * 0.25 },
      })

      if (logoRef.current) {
        gsap.to(logoRef.current, {
          opacity: 1,
          scrollTrigger: {
            trigger: root,
            scrub: true,
            start: () => 13.5 * (window.innerHeight * 0.25),
            end: () => 14 * (window.innerHeight * 0.25),
          },
        })
      }

      pages.forEach((page, index) => {
        gsap.set(page, { z: index === 0 ? 13 : -index })
        if (index === 11) return
        gsap.to(page, {
          rotateY: `-=${180 - index / 2}`,
          scrollTrigger: {
            trigger: root,
            scrub: 1,
            start: () => (index + 1) * (window.innerHeight * 0.25),
            end: () => (index + 2) * (window.innerHeight * 0.25),
          },
        })
        gsap.to(page, {
          z: index === 0 ? -13 : index,
          scrollTrigger: {
            trigger: root,
            scrub: 1,
            start: () => (index + 1) * (window.innerHeight * 0.25),
            end: () => (index + 1.5) * (window.innerHeight * 0.25),
          },
        })
      })

      // After the last spread, swing the back cover shut over the page stack.
      const backCover = pages[pages.length - 1]
      gsap.set(backCover, { z: -11, rotateY: 0 })
      gsap.to(backCover, {
        z: 16,
        rotateY: -180,
        ease: 'none',
        scrollTrigger: {
          trigger: root,
          scrub: 1,
          start: () => 13 * (window.innerHeight * 0.25),
          end: () => 14 * (window.innerHeight * 0.25),
          onEnter: () => gsap.set(backCover, { zIndex: 60 }),
          onLeaveBack: () => gsap.set(backCover, { zIndex: 20 }),
        },
      })

      // Push the closed book into the camera, then reveal the pure-black page.
      gsap.to(book, {
        scale: 9,
        z: 700,
        opacity: 0,
        ease: 'none',
        scrollTrigger: {
          trigger: root,
          scrub: 1,
          start: () => 14 * (window.innerHeight * 0.25),
          end: () => 16 * (window.innerHeight * 0.25),
        },
      })
      gsap.to('.book-scroll-label', {
        opacity: 0,
        scrollTrigger: {
          trigger: root,
          scrub: true,
          start: () => 13.5 * (window.innerHeight * 0.25),
          end: () => 14.5 * (window.innerHeight * 0.25),
        },
      })
    }, root)

    return () => ctx.revert()
  }, [])

  return (
    <main className="book-reference" ref={rootRef}>
      <h1 className="book-scroll-label">Scroll</h1>
      <div className="book" ref={bookRef}>
        <div className="book__spine" />
        <div className="page book__page book__cover book__cover--front" style={{ '--page-index': 1 } as CSSProperties}>
          <div className="page__half page__half--front">
            <CoverCode />
            <CoverArt />
          </div>
          <div className="page__half page__half--back"><div className="book__insert" /></div>
        </div>
        {Array.from({ length: PAGE_COUNT }, (_, pageIndex) => (
          <div className="page book__page" style={{ '--page-index': pageIndex + 2 } as CSSProperties} key={pageIndex}>
            <div className="page__half page__half--front">
              <Sketch index={pageIndex * 2} />
              <span className="page__number">{pageIndex * 2 + 1}</span>
            </div>
            <div className="page__half page__half--back">
              <Sketch index={pageIndex * 2 + 1} />
              <span className="page__number">{pageIndex * 2 + 2}</span>
            </div>
          </div>
        ))}
        <div className="page book__page book__cover book__cover--back" style={{ '--page-index': PAGE_COUNT + 2 } as CSSProperties}>
          <div className="page__half page__half--front" />
          <div className="page__half page__half--back">
            <CoverCode />
            <div className="book__insert">
              <a href="https://jhey.dev" target="_blank" rel="noopener noreferrer">
                <img ref={logoRef} className="book-logo" src="/assets/image and text logo.png" alt="VUDesk logo" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
