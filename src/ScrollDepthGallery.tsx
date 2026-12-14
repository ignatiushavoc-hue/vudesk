import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import './scroll-depth-gallery.css'

const PHOTO_IDS = [
  'photo-1519608487953-e999c86e7455','photo-1470770841072-f978cf4d019e',
  'photo-1500530855697-b586d89ba3ee','photo-1470252649378-9c29740c9fa8',
  'photo-1506744038136-46273834b3fb','photo-1469474968028-56623f02e42e',
  'photo-1472214103451-9374bd1c798e','photo-1441974231531-c6227db76b6e',
  'photo-1472396961693-142e6e269027','photo-1501785888041-af3ef285b470',
  'photo-1497250681960-ef046c08a56e','photo-1518837695005-2083093ee35b'
]

function makeScreenCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 1536
  const ctx = canvas.getContext('2d')!
  const photos = PHOTO_IDS.map(id => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.src = `https://images.unsplash.com/${id}?auto=format&fit=crop&w=500&q=80`
    return image
  })
  return { canvas, ctx, photos }
}

function drawScreen(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, photos: HTMLImageElement[], progress: number) {
  const w = canvas.width, h = canvas.height
  ctx.clearRect(0, 0, w, h)
  const wallpaper = ctx.createLinearGradient(0, 0, w, h)
  wallpaper.addColorStop(0, '#334b56'); wallpaper.addColorStop(.48, '#647b78'); wallpaper.addColorStop(1, '#101d29')
  ctx.fillStyle = wallpaper; ctx.fillRect(0, 0, w, h)
  const rounded = (x:number,y:number,rw:number,rh:number,r:number) => {
    ctx.beginPath(); ctx.roundRect(x,y,rw,rh,r); ctx.clip()
  }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 31px Arial'; ctx.fillText('9:41', 62, 72)
  ctx.textAlign = 'right'; ctx.fillText('▮ ▮ ▰', w-58, 72); ctx.textAlign = 'left'
  if (progress < .53) {
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.9)'
    ctx.font = '32px Arial'; ctx.fillText('Monday, December 14', w/2, 330)
    ctx.font = '300 190px Arial'; ctx.fillText('9:41', w/2, 535)
    if (progress > .34 && progress < .48) {
      ctx.strokeStyle = '#9cf0b7'; ctx.lineWidth = 8; ctx.beginPath(); ctx.roundRect(w/2-46,690,92,92,28); ctx.stroke()
      ctx.fillStyle = '#b9ffd0'; ctx.font = '58px Arial'; ctx.fillText('✓',w/2,755)
      ctx.font = '26px Arial'; ctx.fillText('Face ID',w/2,835)
    } else {
      ctx.font = '25px Arial'; ctx.fillText('Swipe up to unlock', w/2, h-130)
    }
    if (progress > .48) {
      ctx.textAlign = 'left'; ctx.font = '28px Arial'; ctx.fillStyle = '#fff'; ctx.fillText('Monday, December 14', 58, 285)
      ctx.font = '110px Arial'; ctx.fillText('9:41', 58, 405)
      const icons = ['✿','◉','▤','⚙']; const colors = ['#f5a94c','#d6d6d6','#3989f5','#777']
      icons.forEach((icon,i) => { const x=65+(i%4)*168,y=790; ctx.fillStyle=colors[i]; ctx.beginPath(); ctx.roundRect(x,y,112,112,25); ctx.fill(); ctx.fillStyle='#fff'; ctx.font='62px Arial'; ctx.textAlign='center'; ctx.fillText(icon,x+56,y+77); ctx.font='20px Arial'; ctx.fillText(['Photos','Camera','Files','Settings'][i],x+56,y+143) })
    }
  } else {
    ctx.fillStyle = '#090909'; ctx.fillRect(0,0,w,h)
    ctx.fillStyle = '#ff9b52'; ctx.font = '28px Arial'; ctx.fillText('Albums',55,150)
    ctx.textAlign='center'; ctx.fillStyle='#fff'; ctx.font='bold 38px Arial'; ctx.fillText('Library',w/2,150)
    ctx.textAlign='left'; ctx.font='bold 72px Arial'; ctx.fillText('Recent',55,250)
    ctx.fillStyle='#aaa'; ctx.font='25px Arial'; ctx.fillText('All Photos · 248 Items',55,300)
    const offset = Math.max(0, Math.min(650, (progress-.68)/.32*650))
    const cell = (w-8)/3, gap=4, top=330-offset
    photos.forEach((photo,i) => {
      const x=4+(i%3)*(cell+gap), y=top+Math.floor(i/3)*(cell+gap)
      if (photo.complete && photo.naturalWidth) {
        ctx.save(); rounded(x,y,cell,cell,3); ctx.drawImage(photo,x,y,cell,cell); ctx.restore()
      } else {
        ctx.fillStyle='#252525'; ctx.fillRect(x,y,cell,cell)
      }
    })
    ctx.fillStyle='rgba(22,22,22,.97)'; ctx.fillRect(0,h-110,w,110)
    ctx.fillStyle='#aaa'; ctx.font='24px Arial'; ctx.textAlign='center'
    ;['▦','◫','▣','⌕'].forEach((v,i)=>ctx.fillText(v,w*(.125+i*.25),h-62))
    ctx.font='17px Arial'; ['Library','For You','Albums','Search'].forEach((v,i)=>ctx.fillText(v,w*(.125+i*.25),h-30))
  }
  ctx.textAlign='left'
}

export default function ScrollDepthGallery() {
  const hostRef = useRef<HTMLDivElement>(null)
  const sectionRef = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const host = hostRef.current, section = sectionRef.current
    if (!host || !section) return
    let renderer: THREE.WebGLRenderer | undefined
    let frame = 0
    let resizeObserver: ResizeObserver | undefined
    let disposed = false

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#050505')
    const camera = new THREE.PerspectiveCamera(34, 1, .01, 100)
    camera.position.set(0, 0.01, 3.35)
    const ambient = new THREE.AmbientLight(0xffffff, 1.7)
    scene.add(ambient)
    const key = new THREE.DirectionalLight(0xffffff, 3.2)
    key.position.set(-2, 3, 4); scene.add(key)
    const rim = new THREE.DirectionalLight(0x9db9d4, 2.2)
    rim.position.set(2, 1, -3); scene.add(rim)
    const phoneGroup = new THREE.Group()
    scene.add(phoneGroup)

    const { canvas, ctx, photos } = makeScreenCanvas()
    const screenTexture = new THREE.CanvasTexture(canvas)
    screenTexture.colorSpace = THREE.SRGBColorSpace
    screenTexture.flipY = false
    screenTexture.anisotropy = 8
    let animationProgress = 0
    let lastTouchY: number | null = null

    const applyProgress = (nextProgress: number) => {
      animationProgress = THREE.MathUtils.clamp(nextProgress, 0, 1)
      const reveal = THREE.MathUtils.clamp(animationProgress / 0.3, 0, 1)
      const eased = reveal * reveal * (3 - 2 * reveal)
      phoneGroup.scale.setScalar(0.58 + 0.42 * eased)
      phoneGroup.rotation.set(0.32 * (1 - eased), -0.9 * (1 - eased), -0.08 * (1 - eased))
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const delta = event.deltaMode === 1
        ? event.deltaY * 16
        : event.deltaMode === 2
          ? event.deltaY * window.innerHeight
          : event.deltaY
      applyProgress(animationProgress + delta / 1400)
    }

    const onTouchStart = (event: TouchEvent) => {
      lastTouchY = event.touches[0]?.clientY ?? null
    }

    const onTouchMove = (event: TouchEvent) => {
      if (lastTouchY === null || !event.touches[0]) return
      event.preventDefault()
      const currentY = event.touches[0].clientY
      applyProgress(animationProgress + (lastTouchY - currentY) / 900)
      lastTouchY = currentY
    }

    const onTouchEnd = () => { lastTouchY = null }

    const html = document.documentElement
    const body = document.body
    const previousOverflow = { html: html.style.overflow, body: body.style.overflow }
    const previousOverscroll = { html: html.style.overscrollBehavior, body: body.style.overscrollBehavior }
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    html.style.overscrollBehavior = 'none'
    body.style.overscrollBehavior = 'none'
    section.addEventListener('wheel', onWheel, { passive: false })
    section.addEventListener('touchstart', onTouchStart, { passive: true })
    section.addEventListener('touchmove', onTouchMove, { passive: false })
    section.addEventListener('touchend', onTouchEnd)
    section.addEventListener('touchcancel', onTouchEnd)

    const render = () => {
      if (disposed || !renderer) return
      drawScreen(ctx, canvas, photos, animationProgress)
      screenTexture.needsUpdate = true
      renderer.render(scene, camera)
      frame = requestAnimationFrame(render)
    }

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.15
      renderer.setClearColor('#050505', 1)
      host.appendChild(renderer.domElement)
    } catch {
      section.removeEventListener('wheel', onWheel)
      section.removeEventListener('touchstart', onTouchStart)
      section.removeEventListener('touchmove', onTouchMove)
      section.removeEventListener('touchend', onTouchEnd)
      section.removeEventListener('touchcancel', onTouchEnd)
      html.style.overflow = previousOverflow.html
      body.style.overflow = previousOverflow.body
      html.style.overscrollBehavior = previousOverscroll.html
      body.style.overscrollBehavior = previousOverscroll.body
      screenTexture.dispose()
      photos.forEach(photo => { photo.src = '' })
      host.classList.add('phone-3d-error')
      host.textContent = 'This browser could not start the 3D preview.'
      return
    }

    const resize = () => {
      if (!renderer) return
      const width = host.clientWidth || 1, height = host.clientHeight || 1
      camera.aspect = width / height
      camera.position.z = width < 600 ? 3.65 : 3.35
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(host)
    resize()

    new GLTFLoader().load('/models/apple_iphone_18_pro_max_black.glb', gltf => {
      if (disposed) return
      const model = gltf.scene
      const bounds = new THREE.Box3().setFromObject(model)
      const size = bounds.getSize(new THREE.Vector3())
      const center = bounds.getCenter(new THREE.Vector3())
      model.position.sub(center)
      model.scale.setScalar(1.72 / size.y)
      model.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        object.castShadow = true
        object.receiveShadow = true
        if (object.name === 'Front_Screen') {
          const material = new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false })
          object.material = material
        }
      })
      phoneGroup.add(model)
      phoneGroup.position.y = 0
      applyProgress(animationProgress)
    }, undefined, () => {
      if (!disposed && host) {
        host.classList.add('phone-3d-error')
        host.textContent = 'The 3D phone model could not be loaded. Check the model file and refresh.'
      }
    })

    render()
    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      section.removeEventListener('wheel', onWheel)
      section.removeEventListener('touchstart', onTouchStart)
      section.removeEventListener('touchmove', onTouchMove)
      section.removeEventListener('touchend', onTouchEnd)
      section.removeEventListener('touchcancel', onTouchEnd)
      html.style.overflow = previousOverflow.html
      body.style.overflow = previousOverflow.body
      html.style.overscrollBehavior = previousOverscroll.html
      body.style.overscrollBehavior = previousOverscroll.body
      resizeObserver?.disconnect()
      screenTexture.dispose()
      renderer?.dispose()
      if (renderer?.domElement.parentElement === host) host.removeChild(renderer.domElement)
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach(material => material.dispose())
        }
      })
      photos.forEach(photo => { photo.src = '' })
    }
  }, [])

  return (
    <main className="phone-reveal" ref={sectionRef}>
      <div className="phone-scene">
        <div className="phone-glow" />
        <div className="phone-3d-host" ref={hostRef} aria-label="Interactive 3D black iPhone model with animated screen" />
        <div className="phone-scroll-cue">SCROLL TO EXPLORE</div>
      </div>
    </main>
  )
}
