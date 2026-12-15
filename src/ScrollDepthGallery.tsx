import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { gsap } from 'gsap'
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
const SURFACES = ['left', 'right', 'floor', 'ceil'] as const
type Surface = typeof SURFACES[number]
type Display = { group: THREE.Group; mesh: THREE.Mesh; index: number; depth: number }

export default function ScrollDepthGallery() {
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<{ move: (amount: number) => void; reset: () => void } | null>(null)
  const [progress, setProgress] = useState(0)
  const [active, setActive] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const W = 10, H = 7, LENGTH = 88, START = 9, GAP = 6.4
    const MAX_TRAVEL = START + (images.length - 1) * GAP + 5
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x050505)
    scene.fog = new THREE.Fog(0x050505, 25, 105)

    const camera = new THREE.PerspectiveCamera(66, 1, 0.1, 140)
    camera.position.set(0, 0, 3)
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.className = 'room-canvas'
    renderer.domElement.setAttribute('aria-label', 'Interactive four-sided 3D image tunnel. Scroll or swipe to move through the gallery. Click an artwork to open it.')
    host.appendChild(renderer.domElement)

    const rig = new THREE.Group()
    scene.add(rig)

    // Build the four continuous tunnel surfaces as real perspective grid geometry.
    const gridVertices: number[] = []
    const addLine = (a: THREE.Vector3, b: THREE.Vector3) => {
      gridVertices.push(a.x, a.y, a.z, b.x, b.y, b.z)
    }
    const front = 5, back = -LENGTH
    const step = 1
    for (let y = -H / 2; y <= H / 2 + .001; y += step) {
      addLine(new THREE.Vector3(-W / 2, y, front), new THREE.Vector3(-W / 2, y, back))
      addLine(new THREE.Vector3(W / 2, y, front), new THREE.Vector3(W / 2, y, back))
    }
    for (let x = -W / 2; x <= W / 2 + .001; x += step) {
      addLine(new THREE.Vector3(x, -H / 2, front), new THREE.Vector3(x, -H / 2, back))
      addLine(new THREE.Vector3(x, H / 2, front), new THREE.Vector3(x, H / 2, back))
    }
    for (let z = front; z >= back; z -= step) {
      addLine(new THREE.Vector3(-W / 2, -H / 2, z), new THREE.Vector3(-W / 2, H / 2, z))
      addLine(new THREE.Vector3(W / 2, -H / 2, z), new THREE.Vector3(W / 2, H / 2, z))
      addLine(new THREE.Vector3(-W / 2, -H / 2, z), new THREE.Vector3(W / 2, -H / 2, z))
      addLine(new THREE.Vector3(-W / 2, H / 2, z), new THREE.Vector3(W / 2, H / 2, z))
    }
    const gridGeometry = new THREE.BufferGeometry()
    gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(gridVertices, 3))
    const gridMaterial = new THREE.LineBasicMaterial({ color: 0xcbd2d6, transparent: true, opacity: .34 })
    rig.add(new THREE.LineSegments(gridGeometry, gridMaterial))

    // Subtle brighter structural ribs make the depth readable without clutter.
    const ribPoints: THREE.Vector3[] = []
    for (let z = front; z >= back; z -= 8) {
      ribPoints.push(
        new THREE.Vector3(-W / 2, -H / 2, z), new THREE.Vector3(-W / 2, H / 2, z),
        new THREE.Vector3(W / 2, -H / 2, z), new THREE.Vector3(W / 2, H / 2, z),
        new THREE.Vector3(-W / 2, -H / 2, z), new THREE.Vector3(W / 2, -H / 2, z),
        new THREE.Vector3(-W / 2, H / 2, z), new THREE.Vector3(W / 2, H / 2, z),
      )
    }
    const ribGeometry = new THREE.BufferGeometry().setFromPoints(ribPoints)
    const ribMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .22 })
    rig.add(new THREE.LineSegments(ribGeometry, ribMaterial))

    const endGlow = new THREE.PointLight(0xffffff, 8, 42)
    endGlow.position.set(0, 0, -LENGTH + 5)
    rig.add(endGlow)

    const loader = new THREE.TextureLoader()
    const displays: Display[] = []
    const hitTargets: THREE.Mesh[] = []
    const frames: THREE.LineSegments[] = []

    const placeOnSurface = (mesh: THREE.Mesh, surface: Surface, depth: number, offset: number) => {
      if (surface === 'left') {
        mesh.position.set(-W / 2 + .035, offset, -depth)
        mesh.rotation.y = Math.PI / 2
      } else if (surface === 'right') {
        mesh.position.set(W / 2 - .035, offset, -depth)
        mesh.rotation.y = -Math.PI / 2
      } else if (surface === 'floor') {
        mesh.position.set(offset, -H / 2 + .035, -depth)
        mesh.rotation.x = -Math.PI / 2
      } else {
        mesh.position.set(offset, H / 2 - .035, -depth)
        mesh.rotation.x = Math.PI / 2
      }
    }

    images.forEach((image, index) => {
      const surface = SURFACES[index % SURFACES.length]
      const depth = START + index * GAP
      const portrait = index % 3 === 1
      const width = portrait ? 2.75 : 3.35
      const height = portrait ? 3.45 : 2.8
      const offset = [-.48, .35, .15, -.22][index % 4]
      const geometry = new THREE.PlaneGeometry(width, height)
      const material = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0 })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.userData.index = index
      placeOnSurface(mesh, surface, depth, offset)

      const group = new THREE.Group()
      group.add(mesh)
      const frameGeometry = new THREE.EdgesGeometry(geometry)
      const frameMaterial = new THREE.LineBasicMaterial({ color: 0xe8edf0, transparent: true, opacity: .55 })
      const frame = new THREE.LineSegments(frameGeometry, frameMaterial)
      frame.position.copy(mesh.position)
      frame.rotation.copy(mesh.rotation)
      group.add(frame)
      rig.add(group)
      displays.push({ group, mesh, index, depth })
      hitTargets.push(mesh)
      frames.push(frame)

      loader.load('/images/gallery/' + image, texture => {
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = renderer.capabilities.getMaxAnisotropy()
        material.map = texture
        material.needsUpdate = true
      }, undefined, () => {
        material.color.set(0x242424)
      })
    })

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const motion = { x: 0, y: 0, travel: 0 }
    let targetX = 0, targetY = 0
    let touchY: number | null = null
    let raf = 0
    let activeScene = true
    let lastActive = -1
    let scrollTween: gsap.core.Tween | null = null

    const resize = () => {
      const width = host.clientWidth || window.innerWidth
      const height = host.clientHeight || window.innerHeight
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    const paintProgress = () => {
      const p = THREE.MathUtils.clamp(motion.travel / MAX_TRAVEL, 0, 1)
      setProgress(p)
      let best = 0, bestScore = Infinity
      displays.forEach((display, index) => {
        const distance = display.depth - motion.travel
        const opacity = THREE.MathUtils.clamp(1 - (distance - 19) / 26, 0, 1) *
          THREE.MathUtils.clamp((distance + 1.1) / 3.2, 0, 1)
        ;(display.mesh.material as THREE.MeshBasicMaterial).opacity = opacity
        ;(frames[index].material as THREE.LineBasicMaterial).opacity = opacity * .62
        const score = Math.abs(distance - 4.5)
        if (score < bestScore) { bestScore = score; best = index }
      })
      if (best !== lastActive) {
        lastActive = best
        setActive(best)
      }
    }
    const move = (amount: number) => {
      const destination = THREE.MathUtils.clamp(motion.travel + amount, 0, MAX_TRAVEL)
      scrollTween?.kill()
      scrollTween = gsap.to(motion, { travel: destination, duration: .48, ease: 'power2.out', onUpdate: paintProgress })
    }
    const reset = () => {
      scrollTween?.kill()
      scrollTween = gsap.to(motion, { travel: 0, duration: .85, ease: 'power3.inOut', onUpdate: paintProgress })
      setSelected(null)
    }
    sceneRef.current = { move, reset }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1
      move(event.deltaY * unit * .014)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') touchY = event.clientY
    }
    const onPointerUp = () => { touchY = null }
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch' && touchY !== null) {
        move((touchY - event.clientY) * .045)
        touchY = event.clientY
      } else if (event.pointerType !== 'touch') {
        const rect = renderer.domElement.getBoundingClientRect()
        targetX = ((event.clientX - rect.left) / rect.width - .5) * 5
        targetY = ((event.clientY - rect.top) / rect.height - .5) * 3
      }
    }
    const onClick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const found = raycaster.intersectObjects(hitTargets, false)[0]
      if (found) setSelected(found.object.userData.index as number)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown' || event.key === 'PageDown' || event.key === ' ') { event.preventDefault(); move(4.5) }
      if (event.key === 'ArrowUp' || event.key === 'PageUp') { event.preventDefault(); move(-4.5) }
      if (event.key === 'Home') { event.preventDefault(); reset() }
      if (event.key === 'End') { event.preventDefault(); move(MAX_TRAVEL) }
      if (event.key === 'Escape') setSelected(null)
    }

    renderer.domElement.addEventListener('wheel', onWheel, { passive: false })
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('pointercancel', onPointerUp)
    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('click', onClick)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', resize)
    resize()
    paintProgress()
    setLoaded(true)

    const tick = () => {
      if (!activeScene) return
      raf = requestAnimationFrame(tick)
      motion.x += (targetX - motion.x) * .035
      motion.y += (targetY - motion.y) * .035
      camera.position.set(motion.x * .16, -motion.y * .16, 3 - motion.travel)
      camera.rotation.set(motion.y * .003, motion.x * .003, 0)
      renderer.render(scene, camera)
    }
    tick()

    return () => {
      activeScene = false
      cancelAnimationFrame(raf)
      scrollTween?.kill()
      renderer.domElement.removeEventListener('wheel', onWheel)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('pointercancel', onPointerUp)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('click', onClick)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', resize)
      scene.traverse(object => {
        const item = object as THREE.Mesh
        item.geometry?.dispose?.()
        if (Array.isArray(item.material)) item.material.forEach(material => material.dispose())
        else item.material?.dispose?.()
      })
      renderer.dispose()
      renderer.domElement.remove()
      sceneRef.current = null
    }
  }, [])

  const activeImage = selected === null ? null : images[selected]

  return (
    <main className="tunnel-gallery">
      <div className="room-stage" ref={hostRef} />
      <div className="room-grain" aria-hidden="true" />
      <header className="room-header">
        <div className="room-brand"><strong>VU<span>DESK</span></strong><small>CREATIVE INDEX · 001</small></div>
        <div className="room-header-right"><span>INTERACTIVE ARCHIVE</span><i /><span>PORTFOLIO / 2026</span></div>
      </header>
      <div className="room-side-label">ROOM 01 <span>—</span> VISUAL CULTURE</div>
      <section className="room-title">
        <div className="room-kicker"><span /> DIGITAL EXHIBITION · SCROLL TO MOVE</div>
        <h1>Cloud<br/>Room<span>.</span></h1>
        <p>A space for things worth looking at.</p>
      </section>
      <footer className="room-footer">
        <div className="room-counter"><strong>{String(active + 1).padStart(2, '0')}</strong><span> / {String(images.length).padStart(2, '0')}</span></div>
        <div className="room-progress"><div style={{ transform: 'scaleX(' + progress + ')' }} /></div>
        <div className="room-controls"><button type="button" onClick={() => sceneRef.current?.move(-5)} aria-label="Move backward">←</button><button type="button" onClick={() => sceneRef.current?.move(5)} aria-label="Move forward">→</button><button type="button" onClick={() => sceneRef.current?.reset()}>RESTART ↺</button></div>
        <span className="room-hint">SCROLL / SWIPE TO EXPLORE</span>
      </footer>
      {loaded && <div className="room-live" aria-hidden="true">MOVE THROUGH THE SPACE <span>↘</span></div>}
      {activeImage && <div className="room-lightbox" role="dialog" aria-modal="true" aria-label={'Artwork ' + (selected! + 1)} onClick={() => setSelected(null)}>
        <button type="button" className="room-lightbox-close" onClick={() => setSelected(null)}>CLOSE ×</button>
        <img src={'/images/gallery/' + activeImage} alt={'Selected artwork ' + (selected! + 1)} onClick={event => event.stopPropagation()} />
        <div className="room-lightbox-caption">VUDesk ARCHIVE <span>—</span> {String(selected! + 1).padStart(2, '0')} / {String(images.length).padStart(2, '0')}</div>
      </div>}
    </main>
  )
}
