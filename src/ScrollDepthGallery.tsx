import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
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

type Display = { mesh: THREE.Mesh; index: number; image: string }

export default function ScrollDepthGallery() {
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<{ move: (amount: number) => void; reset: () => void } | null>(null)
  const [progress, setProgress] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x030405)
    scene.fog = new THREE.FogExp2(0x030405, 0.012)
    const camera = new THREE.PerspectiveCamera(67, 1, 0.1, 180)
    camera.position.set(0, 0, 3)
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.setClearColor(0x030405, 1)
    renderer.domElement.className = 'room-canvas'
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D gallery room. Scroll to move through the space and click an artwork to inspect it.')
    host.appendChild(renderer.domElement)

    const room = new THREE.Group()
    scene.add(room)
    const white = new THREE.LineBasicMaterial({ color: 0xdce5e9, transparent: true, opacity: 0.38 })
    const bright = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })
    const sections = 48
    const around = 32
    const ringPoints: THREE.Vector3[][] = []
    const shapePoint = (u: number, z: number) => {
      const a = u * Math.PI * 2
      const wave = 1 + 0.045 * Math.sin(z * 0.105) + 0.025 * Math.cos(z * 0.19)
      const c = Math.cos(a), s = Math.sin(a)
      const x = Math.sign(c) * Math.pow(Math.abs(c), 0.72) * 8.6 * wave
      const y = Math.sign(s) * Math.pow(Math.abs(s), 0.72) * 5.25 * wave
      return new THREE.Vector3(x, y, z)
    }

    for (let j = 0; j <= sections; j++) {
      const z = 9 - j * 2.35
      const points: THREE.Vector3[] = []
      for (let i = 0; i < around; i++) points.push(shapePoint(i / around, z))
      ringPoints.push(points)
      const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), j % 4 === 0 ? bright : white)
      room.add(ring)
    }
    for (let i = 0; i < around; i++) {
      const points = ringPoints.map(ring => ring[i])
      room.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), i % 4 === 0 ? bright : white))
    }

    const glow = new THREE.PointLight(0x8eb5c4, 13, 48)
    glow.position.set(0, 0, -32)
    room.add(glow)
    const frontGlow = new THREE.PointLight(0xffffff, 4, 22)
    frontGlow.position.set(0, 0, -8)
    room.add(frontGlow)

    const loader = new THREE.TextureLoader()
    const displays: Display[] = []
    const hitTargets: THREE.Mesh[] = []
    images.forEach((image, index) => {
      const side = index % 2 === 0 ? -1 : 1
      const z = -9 - index * 6.2
      const width = index % 3 === 0 ? 5.4 : 4.25
      const height = index % 3 === 0 ? 3.55 : 4.8
      const geometry = new THREE.PlaneGeometry(width, height)
      const material = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0 })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(side * (index % 4 === 0 ? 6.15 : 6.9), (index % 3 - 1) * 1.45, z)
      mesh.rotation.y = side === -1 ? 0.48 : -0.48
      mesh.rotation.z = (index % 3 - 1) * 0.035
      mesh.userData.index = index
      room.add(mesh)
      displays.push({ mesh, index, image })
      hitTargets.push(mesh)

      const frame = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0xe6edf0, transparent: true, opacity: 0.45 }))
      frame.position.copy(mesh.position)
      frame.rotation.copy(mesh.rotation)
      room.add(frame)

      loader.load('/images/gallery/' + image, texture => {
        texture.colorSpace = THREE.SRGBColorSpace
        texture.minFilter = THREE.LinearMipmapLinearFilter
        material.map = texture
        material.needsUpdate = true
        material.opacity = 1
      })
    })

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let targetX = 0, targetY = 0
    let currentX = 0, currentY = 0
    let travel = 0
    let touchY: number | null = null
    let frame = 0
    let active = true

    const resize = () => {
      const width = host.clientWidth || window.innerWidth
      const height = host.clientHeight || window.innerHeight
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    const move = (amount: number) => {
      travel = THREE.MathUtils.clamp(travel + amount, 0, 78)
      setProgress(travel / 78)
    }
    const reset = () => { travel = 0; setProgress(0); setSelected(null) }
    sceneRef.current = { move, reset }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1
      move(event.deltaY * scale * 0.022)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') touchY = event.clientY
    }
    const onPointerUp = () => { touchY = null }
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch' && touchY !== null) {
        move((touchY - event.clientY) * 0.055)
        touchY = event.clientY
      }
      const rect = renderer.domElement.getBoundingClientRect()
      targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 0.12
      targetY = ((event.clientY - rect.top) / rect.height - 0.5) * 0.075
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
      if (event.key === 'ArrowDown' || event.key === 'PageDown') { event.preventDefault(); move(3.4) }
      if (event.key === 'ArrowUp' || event.key === 'PageUp') { event.preventDefault(); move(-3.4) }
      if (event.key === 'Home') reset()
      if (event.key === 'End') move(78)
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
    setLoaded(true)

    const tick = () => {
      if (!active) return
      frame = requestAnimationFrame(tick)
      currentX += (targetX - currentX) * 0.035
      currentY += (targetY - currentY) * 0.035
      camera.position.set(currentX * 2.2, -currentY * 2.2, 3 - travel)
      camera.rotation.set(currentY, currentX, 0)
      displays.forEach(({ mesh }) => {
        const distance = Math.abs(mesh.position.z - camera.position.z)
        const material = mesh.material as THREE.MeshBasicMaterial
        const fade = THREE.MathUtils.smoothstep(distance, 1.5, 5.5)
        material.opacity = fade
      })
      renderer.render(scene, camera)
    }
    tick()

    return () => {
      active = false
      cancelAnimationFrame(frame)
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
        <div className="room-header-right"><span>INTERACTIVE ARCHIVE</span><i /> <span>PORTFOLIO / 2026</span></div>
      </header>
      <div className="room-side-label">ROOM 01 <span>—</span> VISUAL CULTURE</div>
      <section className="room-title">
        <div className="room-kicker"><span /> DIGITAL EXHIBITION · SCROLL TO MOVE</div>
        <h1>Cloud<br/>Room<span>.</span></h1>
        <p>A space for things worth looking at.</p>
      </section>
      <footer className="room-footer">
        <div className="room-counter"><strong>{String(Math.min(images.length, Math.floor(progress * images.length) + 1)).padStart(2, '0')}</strong><span> / {String(images.length).padStart(2, '0')}</span></div>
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
