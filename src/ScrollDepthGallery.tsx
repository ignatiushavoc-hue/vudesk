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
  const rr = (x:number,y:number,rw:number,rh:number,r:number,fill:string) => {
    ctx.beginPath(); ctx.roundRect(x,y,rw,rh,r); ctx.fillStyle=fill; ctx.fill()
  }
  const text = (value:string,x:number,y:number,size:number,color:string,weight='400',align:CanvasTextAlign='left') => {
    ctx.fillStyle=color; ctx.font=weight+' '+size+'px -apple-system, BlinkMacSystemFont, Arial'; ctx.textAlign=align; ctx.fillText(value,x,y)
  }
  ctx.clearRect(0,0,w,h)
  const wallpaper=ctx.createLinearGradient(0,0,w,h)
  wallpaper.addColorStop(0,'#173b48'); wallpaper.addColorStop(.42,'#526d72'); wallpaper.addColorStop(1,'#111b2b')
  ctx.fillStyle=wallpaper; ctx.fillRect(0,0,w,h)
  const glow=ctx.createRadialGradient(w*.72,h*.35,20,w*.72,h*.35,650)
  glow.addColorStop(0,'rgba(221,190,145,.48)'); glow.addColorStop(1,'rgba(221,190,145,0)')
  ctx.fillStyle=glow; ctx.fillRect(0,0,w,h)
  // Status bar: the Dynamic Island is part of the 3D model, not the screen artwork.
  text('9:41',58,70,29,'#fff','600')
  ctx.textAlign='right'; text('●  ▰',w-58,70,23,'#fff','600'); ctx.textAlign='left'

  if(progress < .53) {
    if(progress < .34) {
      text('Monday, December 14',w/2,300,30,'rgba(255,255,255,.94)','500','center')
      text('9:41',w/2,505,178,'#fff','300','center')
      text('Swipe up to unlock',w/2,h-112,24,'rgba(255,255,255,.88)','500','center')
      // Subtle lock-screen widgets.
      rr(48,650,w-96,116,28,'rgba(255,255,255,.13)')
      text('WEATHER',78,690,17,'rgba(255,255,255,.7)','600')
      text('22°',78,744,42,'#fff','500')
      text('Clear skies',170,738,24,'rgba(255,255,255,.9)','400')
      rr(58,h-250,92,92,46,'rgba(0,0,0,.24)')
      rr(w-150,h-250,92,92,46,'rgba(0,0,0,.24)')
      text('●',104,h-190,36,'#fff','400','center')
      text('⌁',w-104,h-190,38,'#fff','400','center')
    } else {
      // Face ID transition, then a restrained home screen.
      text('9:41',58,270,28,'#fff','600')
      text('Monday, December 14',58,350,26,'rgba(255,255,255,.85)','500')
      text('Good afternoon',58,430,64,'#fff','600')
      rr(48,500,w-96,170,30,'rgba(255,255,255,.15)')
      text('WEATHER',78,545,17,'rgba(255,255,255,.7)','600')
      text('22°',78,620,52,'#fff','500')
      text('Clear skies',190,614,26,'#fff','400')
      const apps=[['Photos','#d8a34c','✿'],['Camera','#555b60','◉'],['Files','#438bd6','▤'],['Settings','#737980','⚙']]
      const cell=130, gap=(w-96-4*cell)/3
      apps.forEach((app,i)=>{
        const x=48+i*(cell+gap), y=790
        rr(x,y,cell,cell,29,app[1])
        text(app[2],x+cell/2,y+86,64,'#fff','500','center')
        text(app[0],x+cell/2,y+cell+35,19,'#fff','500','center')
      })
      rr(38,h-205,w-76,150,38,'rgba(255,255,255,.18)')
      text('●',w*.25,h-115,36,'#fff','500','center')
      text('◉',w*.5,h-115,36,'#fff','500','center')
      text('✉',w*.75,h-115,36,'#fff','500','center')
    }
  } else {
    ctx.fillStyle='#08090b'; ctx.fillRect(0,0,w,h)
    text('Albums',52,140,27,'#f5a45f','600')
    text('Library',w/2,145,38,'#fff','700','center')
    text('Recent',48,245,72,'#fff','700')
    text('All Photos',50,292,25,'#a1a1a6','500')
    text('248',w-50,292,25,'#a1a1a6','500','right')
    const offset=Math.max(0,Math.min(650,(progress-.68)/.32*650))
    const gap=7, cell=(w-2*12-2*gap)/3, top=330-offset
    photos.forEach((photo,i)=>{
      const x=12+(i%3)*(cell+gap), y=top+Math.floor(i/3)*(cell+gap)
      if(photo.complete&&photo.naturalWidth) {
        ctx.save(); ctx.beginPath(); ctx.roundRect(x,y,cell,cell,9); ctx.clip(); ctx.drawImage(photo,x,y,cell,cell); ctx.restore()
      } else rr(x,y,cell,cell,9,'#24262a')
    })
    rr(0,h-120,w,120,0,'rgba(18,19,22,.98)')
    const tabs=[['▦','Library'],['♡','For You'],['▣','Albums'],['⌕','Search']]
    tabs.forEach((tab,i)=>{
      const x=w*(.125+i*.25)
      text(tab[0],x,h-73,30,i===0?'#f5a45f':'#aaa','500','center')
      text(tab[1],x,h-34,17,i===0?'#f5a45f':'#aaa','500','center')
    })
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
    camera.position.set(0, 0.12, 3.8)
    camera.lookAt(0, 0.12, 0)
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
      camera.position.z = width < 600 ? 4.15 : 3.8
      camera.lookAt(0, 0.12, 0)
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
      model.scale.setScalar(1.56 / size.y)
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
      phoneGroup.position.y = -0.12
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
