import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import * as CANNON from 'cannon-es'
import type { Machine } from '../data/machines'
import { sfx, setMuted } from '../lib/sound'

interface Props {
  machine: Machine
  medals: number
  jackpot: number
  onSpend: (n: number) => boolean
  onEarn: (n: number, kind: 'payout' | 'slot' | 'jackpot' | 'ball') => void
  onRecordSlot: () => void
  onJackpotChange: (v: number) => void
  onExit: () => void
}

type CamMode = 'front' | 'top' | 'side'

const SYMBOLS = ['7', 'BAR', '★', '♥', '◆', '●'] as const
const SYMBOL_COLORS: Record<string, string> = { '7': '#ff4d4d', BAR: '#ffb300', '★': '#ffe066', '♥': '#ff3e9a', '◆': '#2a8fff', '●': '#00e69a' }
const WEIGHTS = [0.08, 0.12, 0.18, 0.2, 0.2, 0.22]

function pickSymbol() {
  let r = Math.random()
  for (let i = 0; i < SYMBOLS.length; i++) { r -= WEIGHTS[i]; if (r <= 0) return SYMBOLS[i] }
  return SYMBOLS[SYMBOLS.length - 1]
}

function slotPayout(reels: string[], jackpot: number): { amount: number; label: string; isJackpot: boolean } {
  const [a, b, c] = reels
  if (a === '7' && b === '7' && c === '7') return { amount: jackpot, label: 'JACKPOT!!', isJackpot: true }
  if (a === b && b === c) {
    const table: Record<string, number> = { BAR: 50, '★': 30, '♥': 20, '◆': 15, '●': 10 }
    return { amount: table[a] ?? 10, label: `${a} 揃い！`, isJackpot: false }
  }
  const sevens = reels.filter((s) => s === '7').length
  if (sevens === 2) return { amount: 20, label: '7 ダブル！', isJackpot: false }
  if (a === b || b === c || a === c) return { amount: 3, label: 'ペア！', isJackpot: false }
  return { amount: 0, label: 'はずれ…', isJackpot: false }
}

const ROULETTE = [5, 10, 20, 10, 50, 20, 100, 10]

function coinFaceTexture(color: string) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128
  const g = cv.getContext('2d')!
  g.fillStyle = color; g.fillRect(0, 0, 128, 128)
  g.strokeStyle = 'rgba(120,80,0,0.55)'; g.lineWidth = 6
  g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke()
  g.fillStyle = 'rgba(120,80,0,0.6)'
  g.font = 'bold 56px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText('★', 64, 68)
  const tex = new THREE.CanvasTexture(cv)
  return tex
}

function nameTexture(name: string, accent: string) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 160
  const g = cv.getContext('2d')!
  g.fillStyle = '#0a1430'; g.fillRect(0, 0, 1024, 160)
  g.strokeStyle = accent; g.lineWidth = 8; g.strokeRect(8, 8, 1008, 144)
  g.fillStyle = '#ffffff'; g.font = '900 76px "Hiragino Maru Gothic ProN", sans-serif'
  g.textAlign = 'center'; g.textBaseline = 'middle'
  g.shadowColor = accent; g.shadowBlur = 24
  g.fillText(name, 512, 84)
  return new THREE.CanvasTexture(cv)
}

export default function MedalGame({ machine, medals, jackpot, onSpend, onEarn, onRecordSlot, onJackpotChange, onExit }: Props) {
  const mountRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<{ drop: (x: number) => void; shower: (n: number) => void; setCam: (c: CamMode) => void; setSpeedMul: (m: number) => void } | null>(null)
  const [chuteX, setChuteX] = useState(0)
  const chuteRef = useRef(0)
  const [bet, setBet] = useState<1 | 5 | 10>(1)
  const [auto, setAuto] = useState(false)
  const [cam, setCamState] = useState<CamMode>('front')
  const [reels, setReels] = useState<string[]>(['7', '7', '7'])
  const [spinning, setSpinning] = useState(false)
  const [slotMsg, setSlotMsg] = useState('チェッカーにメダルを落としてスロットを回そう！')
  const [sessionPaid, setSessionPaid] = useState(0)
  const [sessionInserted, setSessionInserted] = useState(0)
  const [toast, setToast] = useState('')
  const [fever, setFever] = useState(false)
  const [roulette, setRoulette] = useState<{ value: number; spinning: boolean } | null>(null)
  const [mutedUi, setMutedUi] = useState(false)
  const [payoutFlash, setPayoutFlash] = useState(0)

  const stateRef = useRef({ spinning: false, queue: 0, fever: false, jackpot, insertedSinceBall: 0, checkerCount: 0 })
  stateRef.current.jackpot = jackpot
  const callbacksRef = useRef({ onEarn, onRecordSlot, onJackpotChange })
  callbacksRef.current = { onEarn, onRecordSlot, onJackpotChange }

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(''), 2200)
  }, [])

  const startFever = useCallback(() => {
    stateRef.current.fever = true
    setFever(true)
    engineRef.current?.setSpeedMul(1.45)
    showToast('FEVER!! 払い出し2倍！')
    window.setTimeout(() => {
      stateRef.current.fever = false
      setFever(false)
      engineRef.current?.setSpeedMul(1)
    }, 20000)
  }, [showToast])

  const runRoulette = useCallback(() => {
    const final = ROULETTE[Math.floor(Math.random() * ROULETTE.length)]
    setRoulette({ value: 0, spinning: true })
    sfx.spin()
    let i = 0
    const iv = window.setInterval(() => {
      setRoulette({ value: ROULETTE[i % ROULETTE.length], spinning: true })
      i++
    }, 90)
    window.setTimeout(() => {
      window.clearInterval(iv)
      setRoulette({ value: final, spinning: false })
      callbacksRef.current.onEarn(final, 'ball')
      setSessionPaid((v) => v + final)
      engineRef.current?.shower(Math.min(final, 30))
      sfx.win()
      window.setTimeout(() => setRoulette(null), 2400)
    }, 1600)
  }, [])

  const spinSlot = useCallback(() => {
    const st = stateRef.current
    if (st.spinning) { st.queue++; return }
    st.spinning = true
    setSpinning(true)
    setSlotMsg('スロット回転中…')
    sfx.spin()
    const final = [pickSymbol(), pickSymbol(), pickSymbol()]
    let ticks = 0
    const iv = window.setInterval(() => {
      ticks++
      setReels((prev) => prev.map((_, idx) => (ticks > 8 + idx * 5 ? final[idx] : pickSymbol())))
      if (ticks > 22) {
        window.clearInterval(iv)
        setReels(final)
        const res = slotPayout(final, st.jackpot)
        if (res.isJackpot) {
          callbacksRef.current.onEarn(res.amount, 'jackpot')
          callbacksRef.current.onJackpotChange(machine.jackpotBase)
          setSlotMsg(`JACKPOT!! ${res.amount}枚獲得！`)
          sfx.jackpot()
          engineRef.current?.shower(45)
          startFever()
        } else if (res.amount > 0) {
          callbacksRef.current.onEarn(res.amount, 'slot')
          setSlotMsg(`${res.label} ${res.amount}枚獲得！`)
          sfx.win()
          engineRef.current?.shower(Math.min(res.amount, 25))
        } else {
          callbacksRef.current.onRecordSlot()
          setSlotMsg(res.label)
        }
        setSessionPaid((v) => v + res.amount)
        st.spinning = false
        setSpinning(false)
        if (st.queue > 0) { st.queue--; window.setTimeout(() => spinSlot(), 500) }
      }
    }, 70)
  }, [machine.jackpotBase, startFever])

  const handlePayout = useCallback(() => {
    const mult = stateRef.current.fever ? 2 : 1
    callbacksRef.current.onEarn(mult, 'payout')
    setSessionPaid((v) => v + mult)
    setPayoutFlash((v) => v + 1)
    sfx.payout()
  }, [])

  const handleBall = useCallback(() => {
    if (machine.layout === 'roulette' || machine.id === 'warehouse') runRoulette()
    else {
      callbacksRef.current.onEarn(30, 'ball')
      setSessionPaid((v) => v + 30)
      showToast('ボーナスボール！ 30枚獲得！')
      sfx.win()
      engineRef.current?.shower(20)
    }
  }, [machine.id, machine.layout, runRoulette, showToast])

  const handleChecker = useCallback(() => {
    sfx.checker()
    stateRef.current.checkerCount++
    spinSlot()
  }, [spinSlot])

  const dropCoins = useCallback((count: number) => {
    if (!onSpend(count)) { showToast('メダルが足りません。ショップやボーナスで補充しよう'); setAuto(false); return }
    setSessionInserted((v) => v + count)
    onJackpotChange(stateRef.current.jackpot + count)
    for (let i = 0; i < count; i++) {
      window.setTimeout(() => {
        engineRef.current?.drop(chuteRef.current + (Math.random() - 0.5) * 0.15)
        sfx.drop()
      }, i * 110)
    }
  }, [onSpend, onJackpotChange, showToast])

  useEffect(() => {
    if (!auto) return
    const iv = window.setInterval(() => dropCoins(bet), 520)
    return () => window.clearInterval(iv)
  }, [auto, bet, dropCoins])

  const setCam = (c: CamMode) => { setCamState(c); engineRef.current?.setCam(c) }

  // ---------- 3D engine ----------
  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    let disposed = false

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#050a1f')
    scene.fog = new THREE.Fog('#050a1f', 16, 34)

    const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 100)
    camera.position.set(0, 4.4, 7.4)
    const camTargetPos = new THREE.Vector3(0, 4.4, 7.4)
    const camLook = new THREE.Vector3(0, 0.1, 0.5)

    scene.add(new THREE.AmbientLight(0xffffff, 0.55))
    const dir = new THREE.DirectionalLight(0xffffff, 1.6)
    dir.position.set(4, 9, 6); dir.castShadow = true
    dir.shadow.mapSize.set(1024, 1024)
    dir.shadow.camera.left = -6; dir.shadow.camera.right = 6; dir.shadow.camera.top = 6; dir.shadow.camera.bottom = -6
    scene.add(dir)
    const accentLight = new THREE.PointLight(new THREE.Color(machine.accent), 18, 14)
    accentLight.position.set(0, 3.4, 1.5); scene.add(accentLight)
    const pinkLight = new THREE.PointLight(new THREE.Color(machine.accent2), 10, 12)
    pinkLight.position.set(-3.4, 2, 3); scene.add(pinkLight)

    const navy = new THREE.MeshStandardMaterial({ color: '#101a33', roughness: 0.6, metalness: 0.25 })
    const navyDark = new THREE.MeshStandardMaterial({ color: '#0a1226', roughness: 0.7, metalness: 0.2 })
    const accentMat = new THREE.MeshStandardMaterial({ color: machine.accent, emissive: machine.accent, emissiveIntensity: 0.7, roughness: 0.4 })
    const accent2Mat = new THREE.MeshStandardMaterial({ color: machine.accent2, emissive: machine.accent2, emissiveIntensity: 0.6, roughness: 0.4 })
    const goldMat = new THREE.MeshStandardMaterial({ color: '#ffb300', emissive: '#7a5200', emissiveIntensity: 0.25, metalness: 0.85, roughness: 0.3 })

    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true
      scene.add(m); return m
    }

    // floor + cabinet
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#070d24', roughness: 0.9 }))
    floor.rotation.x = -Math.PI / 2; floor.position.y = -2.2; floor.receiveShadow = true; scene.add(floor)
    addBox(7.6, 0.5, 6.4, 0, -1.55, 0.4, navyDark) // base
    addBox(7.6, 0.18, 6.4, 0, -1.26, 0.4, goldMat) // gold trim
    addBox(6.6, 0.5, 4.8, 0, -0.26, 0.3, navy) // platform body (top y=-0.01)
    const platTop = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.04, 4.6), new THREE.MeshStandardMaterial({ color: '#1b2a4d', roughness: 0.35, metalness: 0.5 }))
    platTop.position.set(0, 0, 0.3); platTop.receiveShadow = true; scene.add(platTop)
    addBox(0.25, 1.5, 4.8, -3.32, 0.75, 0.3, navy)
    addBox(0.25, 1.5, 4.8, 3.32, 0.75, 0.3, navy)
    addBox(6.9, 2.6, 0.25, 0, 1.3, -2.15, navyDark) // back panel
    addBox(0.12, 1.5, 4.8, -3.32, 0.78, 0.3, accentMat).scale.set(1, 0.06, 1)
    addBox(0.12, 1.5, 4.8, 3.32, 0.78, 0.3, accentMat).scale.set(1, 0.06, 1)
    // name board
    const board = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.0, 0.15), new THREE.MeshStandardMaterial({ map: nameTexture(machine.name, machine.accent), roughness: 0.4 }))
    board.position.set(0, 3.15, -2.1); scene.add(board)
    addBox(6.9, 0.18, 0.3, 0, 3.72, -2.1, accent2Mat)
    // payout tray
    addBox(6.6, 0.25, 1.1, 0, -1.05, 3.15, navy)
    addBox(6.6, 0.5, 0.12, 0, -0.85, 3.68, goldMat)
    // glass
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 2.6), new THREE.MeshPhysicalMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0 }))
    glass.position.set(0, 1.35, 2.85); scene.add(glass)

    // checker holes
    const HOLES = [-1.3, 0, 1.3].map((x) => ({ x, z: 2.15, r: 0.3 }))
    const holeRings: THREE.Mesh[] = []
    for (const h of HOLES) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(h.r, h.r, 0.03, 24), new THREE.MeshStandardMaterial({ color: '#02040c', roughness: 0.9 }))
      disc.position.set(h.x, 0.03, h.z); scene.add(disc)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(h.r + 0.03, 0.025, 10, 32), accentMat.clone())
      ring.rotation.x = Math.PI / 2; ring.position.set(h.x, 0.04, h.z); scene.add(ring)
      holeRings.push(ring)
    }

    // pusher
    const pusherMesh = addBox(6.3, 0.55, 0.9, 0, 0.3, -1.4, new THREE.MeshStandardMaterial({ color: '#24365e', metalness: 0.6, roughness: 0.35 }))
    const pusherStripe = addBox(6.3, 0.1, 0.92, 0, 0.55, -1.4, accentMat)

    // chute
    const chute = new THREE.Group()
    const chuteBody = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.55), goldMat); chuteBody.castShadow = true
    chute.add(chuteBody)
    const chuteTube = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 16), navy); chuteTube.position.y = -0.35; chute.add(chuteTube)
    chute.position.set(0, 2.5, -1.85); scene.add(chute)
    addBox(6.6, 0.1, 0.12, 0, 2.72, -1.85, accent2Mat)

    // physics
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) })
    world.broadphase = new CANNON.SAPBroadphase(world)
    world.allowSleep = true
    ;(world.solver as CANNON.GSSolver).iterations = 12
    const matCoin = new CANNON.Material('coin')
    const matGround = new CANNON.Material('ground')
    world.addContactMaterial(new CANNON.ContactMaterial(matCoin, matGround, { friction: 0.28, restitution: 0.05 }))
    world.addContactMaterial(new CANNON.ContactMaterial(matCoin, matCoin, { friction: 0.16, restitution: 0.04 }))
    world.defaultContactMaterial.friction = 0.25

    const staticBox = (hx: number, hy: number, hz: number, x: number, y: number, z: number) => {
      const b = new CANNON.Body({ mass: 0, material: matGround, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)) })
      b.position.set(x, y, z); world.addBody(b); return b
    }
    staticBox(3.2, 0.25, 2.3, 0, -0.25, 0.3) // platform top y=0, z -2.0..2.6
    staticBox(0.12, 0.75, 2.4, -3.32, 0.75, 0.3)
    staticBox(0.12, 0.75, 2.4, 3.32, 0.75, 0.3)
    staticBox(3.45, 1.3, 0.12, 0, 1.3, -2.15)

    const pusherBody = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: matGround, shape: new CANNON.Box(new CANNON.Vec3(3.15, 0.28, 0.45)) })
    pusherBody.position.set(0, 0.3, -1.4); world.addBody(pusherBody)

    interface CoinEnt { mesh: THREE.Mesh; body: CANNON.Body; born: number; isBall: boolean }
    const coins: CoinEnt[] = []
    const COIN_R = 0.17, COIN_H = 0.045
    const coinGeo = new THREE.CylinderGeometry(COIN_R, COIN_R, COIN_H, 22)
    const faceTex = coinFaceTexture(machine.coinColor)
    const coinMats = [
      new THREE.MeshStandardMaterial({ color: machine.coinColor, metalness: 0.85, roughness: 0.28 }),
      new THREE.MeshStandardMaterial({ map: faceTex, metalness: 0.7, roughness: 0.3 }),
      new THREE.MeshStandardMaterial({ map: faceTex, metalness: 0.7, roughness: 0.3 }),
    ]
    const coinShape = new CANNON.Cylinder(COIN_R, COIN_R, COIN_H, 10)
    const ballGeo = new THREE.SphereGeometry(0.23, 24, 18)
    const ballMats = ['#ff3e9a', '#2a8fff', '#00e69a', '#ffb300'].map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.2 }))

    const spawnCoin = (x: number, y: number, z: number, vy = 0) => {
      if (coins.length > 175) {
        const old = coins.find((c) => !c.isBall)
        if (old) { scene.remove(old.mesh); world.removeBody(old.body); coins.splice(coins.indexOf(old), 1) }
      }
      const mesh = new THREE.Mesh(coinGeo, coinMats)
      mesh.castShadow = true; mesh.receiveShadow = true
      mesh.position.set(x, y, z); scene.add(mesh)
      const body = new CANNON.Body({ mass: 0.12, material: matCoin, shape: coinShape, allowSleep: true, sleepSpeedLimit: 0.25, sleepTimeLimit: 0.6 })
      body.position.set(x, y, z)
      body.quaternion.setFromEuler((Math.random() - 0.5) * 0.25, Math.random() * Math.PI, (Math.random() - 0.5) * 0.25)
      body.velocity.set((Math.random() - 0.5) * 0.2, vy, 0.25)
      body.angularVelocity.set((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)
      world.addBody(body)
      coins.push({ mesh, body, born: performance.now(), isBall: false })
    }

    const spawnBall = (x: number, z: number) => {
      const mesh = new THREE.Mesh(ballGeo, ballMats[Math.floor(Math.random() * ballMats.length)])
      mesh.castShadow = true; mesh.position.set(x, 1.4, z); scene.add(mesh)
      const body = new CANNON.Body({ mass: 0.3, material: matCoin, shape: new CANNON.Sphere(0.23), allowSleep: true, sleepSpeedLimit: 0.2, sleepTimeLimit: 0.7 })
      body.position.set(x, 1.4, z); world.addBody(body)
      coins.push({ mesh, body, born: performance.now(), isBall: true })
    }

    // initial pile
    const rows = machine.layout === 'tower' ? 7 : 9
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 11; c++) {
        if (Math.random() < 0.18) continue
        const x = -2.6 + c * 0.52 + (Math.random() - 0.5) * 0.14
        const z = -0.35 + r * 0.3 + (Math.random() - 0.5) * 0.1
        const layers = Math.random() < 0.35 ? 2 : 1
        for (let l = 0; l < layers; l++) spawnCoin(x, 0.06 + l * 0.055, z)
      }
    }
    if (machine.layout === 'tower') {
      for (let layer = 0; layer < 7; layer++) {
        const y = 0.12 + layer * 0.055
        spawnCoin(0, y, 1.15)
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2
          spawnCoin(Math.cos(a) * 0.34, y, 1.15 + Math.sin(a) * 0.34)
        }
      }
    }
    spawnBall(-1.4, 0.6); spawnBall(1.5, 0.9)

    // payout shower (visual only)
    const showerCoins: { mesh: THREE.Mesh; vy: number; life: number }[] = []
    const shower = (n: number) => {
      for (let i = 0; i < n; i++) {
        const mesh = new THREE.Mesh(coinGeo, coinMats)
        mesh.position.set((Math.random() - 0.5) * 4.5, 2.6 + Math.random() * 1.2, 3.15)
        mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0)
        scene.add(mesh)
        showerCoins.push({ mesh, vy: -0.5 - Math.random(), life: 0 })
      }
    }

    let speedMul = 1
    let camMode: CamMode = 'front'
    engineRef.current = {
      drop: (x: number) => {
        spawnCoin(THREE.MathUtils.clamp(x, -2.5, 2.5), 2.15, -1.85, -1.2)
        stateRef.current.insertedSinceBall++
        if (stateRef.current.insertedSinceBall >= 15) { stateRef.current.insertedSinceBall = 0; spawnBall((Math.random() - 0.5) * 3, -0.2) }
      },
      shower,
      setCam: (c: CamMode) => { camMode = c },
      setSpeedMul: (m: number) => { speedMul = m },
    }

    const resize = () => {
      const w = mount.clientWidth || 960, h = mount.clientHeight || 540
      renderer.setSize(w, h)
      camera.aspect = w / h; camera.updateProjectionMatrix()
    }
    resize()
    const ro = new ResizeObserver(resize); ro.observe(mount)

    // pointer drag moves chute
    let dragging = false
    const onDown = (e: PointerEvent) => { dragging = true; moveChute(e) }
    const onMove = (e: PointerEvent) => { if (dragging) moveChute(e) }
    const onUp = () => { dragging = false }
    const moveChute = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const x = THREE.MathUtils.clamp(nx * 3.1, -2.5, 2.5)
      chuteRef.current = x; setChuteX(x)
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)

    const startTime = performance.now()
    let last = performance.now()
    let raf = 0
    let pusherPhase = 0
    let clinkCooldown = 0

    const animate = () => {
      if (disposed) return
      raf = requestAnimationFrame(animate)
      const now = performance.now()
      const dt = Math.min((now - last) / 1000, 1 / 30); last = now
      const elapsed = (now - startTime) / 1000

      // pusher kinematic motion
      pusherPhase += dt * machine.pusherSpeed * speedMul * 1.15
      const pz = -1.15 + Math.sin(pusherPhase) * 0.42
      pusherBody.velocity.set(0, 0, (pz - pusherBody.position.z) / Math.max(dt, 0.001))
      pusherBody.position.z = pz
      pusherMesh.position.z = pz; pusherStripe.position.z = pz

      chute.position.x += (chuteRef.current - chute.position.x) * 0.25

      world.step(1 / 60, dt, 3)

      // camera
      if (camMode === 'front') camTargetPos.set(0, 4.4, 7.4)
      else if (camMode === 'top') camTargetPos.set(0, 8.6, 2.4)
      else camTargetPos.set(6.9, 3.1, 3.6)
      camera.position.lerp(camTargetPos, 0.06)
      camera.lookAt(camLook)

      accentLight.intensity = 16 + Math.sin(elapsed * 2.4) * 4

      // coins sync + events
      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i]
        c.mesh.position.copy(c.body.position as unknown as THREE.Vector3)
        c.mesh.quaternion.copy(c.body.quaternion as unknown as THREE.Quaternion)
        const p = c.body.position
        let remove = false
        if (!c.isBall && elapsed > 2) {
          for (let hi = 0; hi < HOLES.length; hi++) {
            const h = HOLES[hi]
            const dx = p.x - h.x, dz = p.z - h.z
            if (dx * dx + dz * dz < 0.045 && p.y > -0.05 && p.y < 0.22 && now - c.born > 800) {
              remove = true
              const ring = holeRings[hi]
              ;(ring.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.4
              window.setTimeout(() => { (ring.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7 }, 350)
              handleChecker()
              break
            }
          }
        }
        if (!remove && p.y < -0.4) {
          remove = true
          if (p.z > 2.4) {
            if (c.isBall) handleBall(); else handlePayout()
          }
        }
        if (!remove && p.y < -3) remove = true
        if (remove) {
          scene.remove(c.mesh); world.removeBody(c.body); coins.splice(i, 1)
        }
      }
      if (coins.length > 60 && now > clinkCooldown && Math.random() < 0.05) { sfx.clink(); clinkCooldown = now + 400 }

      // shower anim
      for (let i = showerCoins.length - 1; i >= 0; i--) {
        const s = showerCoins[i]
        s.life += dt; s.vy -= 6 * dt
        s.mesh.position.y += s.vy * dt
        s.mesh.rotation.x += dt * 6; s.mesh.rotation.z += dt * 4
        if (s.mesh.position.y < -0.95) { s.mesh.position.y = -0.95; s.vy *= -0.25 }
        if (s.life > 2.2) { scene.remove(s.mesh); showerCoins.splice(i, 1) }
      }

      renderer.render(scene, camera)
    }
    animate()

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      renderer.dispose()
      mount.removeChild(renderer.domElement)
      engineRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machine.id])

  const toggleMute = () => { const m = !mutedUi; setMutedUi(m); setMuted(m) }

  return (
    <div className="game-wrap">
      <div className="game-canvas" ref={mountRef} />
      {/* top overlay */}
      <div className="game-top">
        <button className="pill pill-back" onClick={onExit}>終了</button>
        <div className="pill pill-title">{machine.name}</div>
        <div className="pill pill-medal">🪙 {medals.toLocaleString()}</div>
      </div>
      <div className="game-jackpot">
        <span className="jp-label">JACKPOT</span>
        <span className="jp-value">{jackpot.toLocaleString()} 枚</span>
        {fever && <span className="fever-badge">FEVER 払い出し2倍</span>}
      </div>
      {/* slot */}
      <div className={`slot-panel ${spinning ? 'spinning' : ''}`}>
        <div className="slot-reels">
          {reels.map((r, i) => (
            <div key={i} className="reel" style={{ color: SYMBOL_COLORS[r] }}>{r}</div>
          ))}
        </div>
        <div className="slot-msg">{slotMsg}</div>
        <div className="slot-paytable">777=JACKPOT / BAR×3=50 / ★×3=30 / ♥×3=20 / ◆×3=15 / ●×3=10 / 7×2=20 / ペア=3</div>
      </div>
      {/* camera */}
      <div className="cam-btns">
        {(['front', 'top', 'side'] as CamMode[]).map((c) => (
          <button key={c} className={`cam-btn ${cam === c ? 'active' : ''}`} onClick={() => setCam(c)}>
            {c === 'front' ? '正面' : c === 'top' ? '全体' : '横'}
          </button>
        ))}
        <button className="cam-btn" onClick={toggleMute}>{mutedUi ? '音OFF' : '音ON'}</button>
      </div>
      {/* session stats */}
      <div className="game-stats">
        <div>投入 <b>{sessionInserted}</b></div>
        <div key={payoutFlash} className="paid-flash">払い出し <b>{sessionPaid}</b></div>
        <div>差し引き <b className={sessionPaid - sessionInserted >= 0 ? 'plus' : 'minus'}>{sessionPaid - sessionInserted >= 0 ? '+' : ''}{sessionPaid - sessionInserted}</b></div>
      </div>
      {/* bottom controls */}
      <div className="game-controls">
        <div className="chute-ctl">
          <button className="ctl-btn" onClick={() => { const x = Math.max(-2.5, chuteX - 0.4); chuteRef.current = x; setChuteX(x) }}>◀</button>
          <input type="range" min={-2.5} max={2.5} step={0.05} value={chuteX} onChange={(e) => { const x = Number(e.target.value); chuteRef.current = x; setChuteX(x) }} />
          <button className="ctl-btn" onClick={() => { const x = Math.min(2.5, chuteX + 0.4); chuteRef.current = x; setChuteX(x) }}>▶</button>
        </div>
        <div className="bet-ctl">
          {([1, 5, 10] as const).map((b) => (
            <button key={b} className={`bet-btn ${bet === b ? 'active' : ''}`} onClick={() => setBet(b)}>×{b}</button>
          ))}
          <button className={`bet-btn ${auto ? 'active' : ''}`} onClick={() => setAuto(!auto)}>AUTO</button>
        </div>
        <button className="drop-btn" onClick={() => dropCoins(bet)}>メダル投入<br /><small>{bet}枚</small></button>
      </div>
      {roulette && (
        <div className="roulette-overlay">
          <div className="roulette-box">
            <div className="roulette-title">ルーレット</div>
            <div className="roulette-value">{roulette.spinning ? '…' : `${roulette.value} 枚`}</div>
            <div className="roulette-sub">{roulette.spinning ? '回転中' : '獲得！'}</div>
          </div>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
