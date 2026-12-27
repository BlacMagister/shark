import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clamp, damp, seeded } from './loop.js'
import { types, zones, skins } from './catalog.js'
import { finishMesh, plate, plankton } from './water.js'

const TAU = Math.PI * 2
const temp = new T.Object3D()
const origin = new T.Vector3()
const lengths = {
  Niskala: 3.42,
  NiskalaLite: 3.42,
  Barakuda: 2.16,
  Bara: 3.42,
  Busur: 4.21,
  Teri: 2,
  Kepe: 1.79,
  Botana: 1.8,
  Cakalang: 2.07,
  Lepu: 1.84,
  Napoleon: 1.86,
  Pari: 2.94,
}

function aim(swimmer, heading, dt) {
  const horiz = Math.cos(heading),
    vert = Math.sin(heading)
  const yaw = -Math.atan2(0.115 + vert * vert * 0.17, horiz)
  swimmer.yaw = damp(swimmer.yaw ?? yaw, yaw, 14, dt)
  const pitch = clamp(Math.asin(vert), -1.26, 1.26)
  swimmer.pitch = damp(swimmer.pitch ?? pitch, pitch, 13, dt)
  return [swimmer.yaw, swimmer.pitch]
}

function setPose(ob, x, y, z, yaw, pitch, roll, length, key) {
  ob.position.set(x, y, z)
  ob.rotation.set(roll, yaw, pitch, 'YZX')
  ob.scale.setScalar(length / (lengths[key] || 2))
  ob.updateMatrix()
}

export class Ocean {
  constructor(canvas, quality) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    })
    const r = this.renderer
    r.toneMapping = T.NeutralToneMapping
    r.toneMappingExposure = 1.09
    r.setClearColor(0x002945)
    r.shadowMap.enabled = true
    r.shadowMap.type = T.PCFShadowMap
    this.scene = new T.Scene()
    this.camera = new T.PerspectiveCamera(37, 1, 0.05, 130)
    this.maps = {}
    this.models = {}
    this.schools = {}
    this.loader = new GLTFLoader()
    this.images = new T.TextureLoader()
    this.time = 0
    this.distance = 0
    this.blend = 0
    this.viewAngle = 0
    this.prepareLights()
    this.shared = {
      uLive: { value: 0 },
      uTime: { value: 0 },
      uAbyss: { value: 0 },
      uWater: { value: null },
      uFlash: { value: 0 },
      uSkin: { value: new T.Color(skins[0].color) },
      uShow: { value: 0 },
    }
    this.bg = plate(this.shared)
    this.dust = plankton(this.shared)
    this.scene.add(this.bg, this.dust)
    this.peers = visitors()
    this.minnows = shoal()
    this.setQuality(quality)
  }
  prepareLights() {
    this.sun = new T.DirectionalLight(0xffffef, 2.47)
    const key = this.sun
    key.position.set(6, 10, 5)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.bias = -0.00027
    key.shadow.normalBias = 0.012
    key.shadow.radius = 2
    key.shadow.intensity = 0.7
    this.hemisphere = new T.HemisphereLight(0xd5f5ff, 0x7daed3, 1.59)
    const edge = new T.DirectionalLight(0x68e3ff, 2.1)
    edge.position.set(-4, 5, -8)
    this.backLight = edge
    this.scene.add(key, key.target, edge, this.hemisphere)
  }
  setQuality(quality) {
    this.quality = quality
    this.adaptive = 0
    this.frames = 0
    this.benchmarkTime = 0
    this.resize(innerWidth, innerHeight)
  }
  resize(width, height) {
    this.w = width
    this.h = height
    const ratio = width / height
    this.wide = ratio >= 1.08
    this.unit = 10 / Math.min(width, height)
    this.sx = width * this.unit
    this.sy = height * this.unit
    this.camera.aspect = ratio
    this.camera.position.z = (this.sy * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360)
    this.camera.updateProjectionMatrix()
    const eco = this.quality === 'low' || this.adaptive >= 2
    const ultra = this.quality === 'ultra'
    const limit = eco ? 690000 : ultra ? 3650000 : this.adaptive === 1 ? 1030000 : 1840000
    this.resolution = Math.min(
      devicePixelRatio || 1,
      eco ? 1.3 : ultra ? 3 : 2.25,
      Math.sqrt(limit / (width * height)),
    )
    this.renderer.setPixelRatio(this.resolution)
    this.renderer.setSize(width, height, false)
    this.renderer.shadowMap.enabled = !eco
    this.simple = eco
    const sh = this.sun.shadow
    if (sh.mapSize.x !== (ultra ? 1536 : 1024)) {
      sh.mapSize.setScalar(ultra ? 1536 : 1024)
      sh.map?.dispose()
      sh.map = null
    }
    const extent = 0.56 * Math.max(this.sx, this.sy)
    Object.assign(sh.camera, {
      left: -extent,
      right: extent,
      top: extent,
      bottom: -extent,
      near: 0.5,
      far: 45,
    })
    sh.camera.updateProjectionMatrix()
    this.dust.material.uniforms.uDensity.value = Math.max(0.75, this.resolution)
    this.dust.geometry.setDrawRange(0, eco ? 208 : 536)
    this.bg.material.uniforms.uRatio.value = ratio
    this.ensurePlate(this.zone || 0).catch(() => {})
  }
  observe(seconds) {
    if (this.quality !== 'auto' || seconds > 1.5 || !seconds || this.adaptive >= 2) return
    this.benchmarkTime += seconds
    this.frames++
    if (this.benchmarkTime > 2.95 && this.frames >= 9) {
      if (this.frames / this.benchmarkTime < 32) {
        this.adaptive++
        this.resize(this.w, this.h)
      }
      this.frames = 0
      this.benchmarkTime = 0
    }
  }
  async texture(path) {
    if (this.maps[path]) return this.maps[path]
    const task = this.images.loadAsync('./sea/' + path)
    this.maps[path] = task
    try {
      return await task
    } catch (e) {
      delete this.maps[path]
      throw e
    }
  }
  async ensurePlate(zone) {
    this.zone = zone
    const file = zones[zone].file + (zone === 0 && this.wide ? '-wide' : '') + '.webp'
    this.targetPlate = file
    const map = await this.texture(file)
    if (this.targetPlate !== file) return
    const p = this.bg.material.uniforms
    p.uImage.value = map
    const { width, height } = map.image
    const ratio = this.w / this.h / (width / height)
    // Extra breathing room at either edge lets the camera drift naturally.
    const x = ratio < 1 ? Math.pow(ratio, 0.68) : 1
    const y = ratio >= 1 ? Math.pow(1 / ratio, 0.7) : 1
    p.uFrame.value.set(x * 0.955, y * 0.955)
    p.uSun.value.set(zone === 1 ? 0.26 : 0.72, zone === 1 ? 0.89 : 0.952)
  }
  async model(id) {
    if (this.models[id]) return this.models[id]
    const gltf = await this.loader.loadAsync('./models/' + id + '.glb')
    const mesh = gltf.scene.children[0]
    this.models[id] = mesh.geometry
    return mesh.geometry
  }
  async init() {
    await Promise.all([
      this.ensurePlate(0),
      this.texture('refraction.png').then((tex) => {
        tex.wrapS = tex.wrapT = T.RepeatWrapping
        this.shared.uWater.value = tex
      }),
      this.model('Niskala').then((geo) => {
        this.hero = finishMesh(new T.Mesh(geo), this.shared, { PLAYER: 1, SHARK: 1 })
        this.scene.add(this.hero)
      }),
    ])
    this.ready = true
  }
  async fauna() {
    const addSchool = async (id, flags = {}) => {
      if (this.schools[id]) return
      const geo = await this.model(id)
      const count = id === 'Teri' ? 64 : id === 'Pari' ? 3 : 48
      const batch = new T.InstancedMesh(geo, null, count)
      geo.setAttribute(
        'motion',
        new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage),
      )
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.schools[id] = finishMesh(batch, this.shared, flags)
      batch.count = 0
      this.scene.add(batch)
    }
    const addReef = async (id) => {
      if (this.schools[id]) return
      await addSchool(id, { REEF: 1 })
    }
    const addDepth = async () => {
      const geo = await this.model('Kawanan')
      const depth = new T.InstancedMesh(
        geo,
        new T.MeshBasicMaterial({
          color: 0x00314b,
          transparent: true,
          opacity: 0.38,
          depthWrite: false,
          side: T.DoubleSide,
        }),
        64,
      )
      depth.instanceMatrix.setUsage(T.DynamicDrawUsage)
      depth.frustumCulled = false
      depth.renderOrder = -1
      this.silhouettes = depth
      this.scene.add(depth)
    }
    await Promise.all([
      addDepth(),
      ...types.slice(1).map((t, i) => addSchool(t.id, i >= 7 ? { SHARK: 1 } : {})),
      addSchool('Pari', { RAY: 1 }),
      addReef('Taman'),
      addReef('Palung'),
      this.model('NiskalaLite'),
    ])
    this.loaded = true
  }
  instance(id, x, y, z, yaw, pitch, roll, length, phase, flex, tint = 0) {
    const batch = this.schools[id]
    if (!batch || batch.count >= batch.instanceMatrix.count) return
    setPose(temp, x, y, z, yaw, pitch, roll, length, id)
    batch.setMatrixAt(batch.count, temp.matrix)
    batch.geometry.attributes.motion.setXYZW(batch.count, phase, flex, tint, 0)
    batch.count++
  }
  decorate(t, run, compact) {
    const sx = this.sx,
      sy = this.sy,
      c = run?.camera || origin
    const depth = run?.zone || 0
    // Foreground colonies slide at an independent rate and cast onto their own rock.
    const dz = run ? -0.9 : 1.15
    const zoom = 1 - dz / this.camera.position.z
    const span = (sx + 13) * zoom
    for (let i = 0; i < 2; i++) {
      const id = depth === 2 ? 'Palung' : 'Taman'
      let x = (i ? 1 : -1) * sx * 0.475 * zoom
      if (run) x = ((((x - c.x * 0.005 + span * 0.5) % span) + span) % span) - span * 0.5
      const y = (-sy * 0.5 - (run ? 0.95 : 0.68) + Math.sin(c.y * 0.003 + 1.4 * i) * 0.28) * zoom
      this.instance(id, x, y, dz, i === 1 ? -0.3 : 0.48, 0, i ? 0.12 : -0.08, 3.9, t, 0.1)
    }
    if (this.silhouettes) {
      const school = this.silhouettes
      school.count = 0
      const reach = 1 + 4 / this.camera.position.z
      const y0 = run ? 0.3 : 0.203
      for (let i = 0; i < (this.simple ? 26 : this.minnows.length); i++) {
        const m = this.minnows[i]
        const base = ((((1 + m.bias + t * m.speed - c.x * 0.000067) % 1.45) + 1.45) % 1.45) - 0.725
        const a = t * 0.41 + m.seed
        const x = base * sx * reach
        const y = (m.direction * (y0 + m.y) + Math.cos(a) * 0.021 - c.y * 0.000024) % 1.38
        const yy = ((y + 0.69 + 1.38) % 1.38) - 0.69
        setPose(
          temp,
          x,
          yy * sy * reach,
          -4,
          m.direction > 0 ? -0.32 : -2.86,
          Math.sin(a) * 0.16 + Math.cos(m.seed) * 0.094,
          0,
          m.scale * (1 + 0.14 * Math.cos(t * 4 + a)),
          'Kawanan',
        )
        school.setMatrixAt(school.count++, temp.matrix)
      }
      school.instanceMatrix.needsUpdate = true
    }
    if (run || compact) return
    for (let i = 0; i < this.peers.length; i++) {
      const v = this.peers[i]
      if (this.simple && i > 7) break
      const side = v.side
      const orbit = t * v.speed + v.phase
      const x = side * (v.x + 0.061 * Math.sin(orbit)) * sx
      const y = (v.y + Math.sin(orbit * 2.1) * 0.013) * sy
      const turn = side * Math.cos(orbit)
      const yaw = -Math.PI * 0.5 + 1.34 * Math.tanh(turn * 4)
      this.instance(v.id, x, y, -0.8, yaw, 0.11 * Math.sin(orbit * 2.1), 0.09, v.len, t * 4.8 + i, 1)
    }
    const rayX = (((t * 0.024 + 0.079) % 1) - 0.5) * sx * 1.64
    this.instance(
      'Pari',
      rayX,
      sy * (-0.165 + 0.026 * Math.cos(t * 0.24)),
      -6,
      -0.19,
      0.08,
      -0.75,
      2.24,
      t * 1.31,
      0.8,
    )
  }
  live(run, dt) {
    const p = run.player,
      c = run.camera
    const [yaw, pitch] = aim(p, p.heading, dt)
    const swimRate = Math.min(1.88, Math.hypot(p.vx, p.vy) / 315)
    this.distance += dt * (2.9 + 4.39 * swimRate)
    this.hero.geometry =
      this.simple && this.models.NiskalaLite ? this.models.NiskalaLite : this.models.Niskala
    setPose(
      this.hero,
      (p.x - c.x) * 0.01,
      (p.y - c.y) * 0.01,
      0.16,
      yaw,
      pitch,
      0.077 * Math.sin(this.distance),
      p.len * 0.01,
      'Niskala',
    )
    const bite = Math.sin((Math.PI * p.bite) / 0.24)
    this.hero.userData.motion.set(this.distance, 0.79 + swimRate * 0.61, bite, (run.level - 1) * 0.125)
    this.shared.uFlash.value =
      p.invuln > 0 ? 0.09 + 0.07 * Math.sin(this.time * 22) : p.burst > 0 ? 0.2 : bite * 0.077
    for (const f of run.fish) {
      const x = (f.x - c.x) * 0.01,
        y = (f.y - c.y) * 0.01
      const size = f.len * 0.01
      if (Math.abs(x) > this.sx * 0.5 + size * 0.74 || Math.abs(y) > this.sy * 0.5 + size * 0.6) continue
      const [yaw, pitch] = aim(f, f.heading, dt)
      const danger = f.rank > run.level || f.rank === 9
      const rate = f.stun > 0 ? 1.2 : 2.7 + Math.min(6.1, f.speed * 0.024)
      f.tail = (f.tail || f.seed) + dt * rate
      const flex = f.stun > 0 ? 0.18 : f.alert ? 1.46 : 1
      const mark = f.stun > 0 ? 0.92 : danger ? (f.alert ? -1 : -0.34) : 0
      this.instance(
        types[f.rank].id,
        x,
        y,
        -0.116 - 0.011 * (f.id % 4),
        yaw,
        pitch,
        (f.stun > 0 ? 0.38 : 0.059) * Math.sin(f.tail),
        size,
        f.tail,
        flex,
        mark,
      )
    }
  }
  lounge(t, mode, index, drag) {
    const inspect = mode === 'journal' || mode === 'skins'
    const wide = this.wide
    const cx = wide ? 0.182 : -0.032,
      cy = wide ? 0.022 : 0.008
    const id = types[index].id
    const showOther = mode === 'journal' && index > 0
    const large = wide
      ? Math.min(this.sx * 0.557, this.sy * 1.207)
      : Math.min(this.sx * 0.934, this.sy * 0.543)
    const tall = id === 'Lepu' || id === 'Kepe' || id === 'Botana' || id === 'Napoleon'
    const length = inspect
      ? wide
        ? Math.min(this.sx * 0.485, this.sy * (tall ? 0.615 : 0.898))
        : Math.min(this.sx * 0.688, this.sy * (tall ? 0.34 : 0.585))
      : large
    const x = (inspect ? (wide ? -0.195 : 0) : cx) * this.sx + Math.sin(t * 0.41) * 0.119
    const y = (inspect ? (wide ? -0.047 : 0.092) : cy) * this.sy + Math.cos(t * 0.86) * 0.139
    const yaw = -Math.PI + 0.396 + Math.sin(t * 0.572) * 0.094 + (inspect ? drag : 0)
    const pitch = 0.078 + 0.041 * Math.sin(t * 0.71)
    const roll = -0.17 + 0.082 * Math.sin(t * 0.83)
    this.hero.visible = !showOther
    this.shared.uFlash.value = 0
    if (showOther) {
      this.instance(id, x, y, 0, yaw, pitch, roll, length, t * 2.49, 0.83)
    } else {
      this.hero.geometry = this.models.Niskala
      setPose(this.hero, x, y, 0, yaw, pitch, roll, length, 'Niskala')
      this.hero.userData.motion.set(t * 2.37, 0.646, 0.026 + 0.026 * Math.cos(2.37 * t), 0.21)
    }
  }
  draw(dt, { run = null, mode, skin = 0, index = 0, drag = 0, halt = false } = {}) {
    if (!this.ready) return
    const t = (this.time += halt ? 0 : dt)
    this.shared.uTime.value = t
    const depth = run?.zone || 0
    if (this.zone !== depth) this.ensurePlate(depth).catch(() => {})
    this.blend = damp(this.blend, depth * 0.5, 1.55, dt)
    this.shared.uAbyss.value = this.blend
    this.shared.uSkin.value.set(skins[skin].color)
    this.shared.uShow.value = skin > 0 ? 1 : 0
    this.shared.uLive.value = run ? 1 : 0
    this.sun.intensity = 2.47 - this.blend * 1.27
    this.hemisphere.intensity = 1.59 - this.blend * 0.25
    this.backLight.intensity = 2.1 + this.blend * 0.77
    const c = run?.camera || origin
    const bg = this.bg.material.uniforms
    bg.uPlay.value = run ? 1 : 0
    bg.uOffset.value.set(
      0.019 * Math.sin(c.x * 0.0012 + t * 0.071),
      0.019 * Math.sin(c.y * 0.00121 + t * 0.084),
    )
    this.dust.material.uniforms.uDrift.value.set((c.x * 0.01) / this.sx, (c.y * 0.01) / this.sy)
    const schools = Object.values(this.schools)
    for (const batch of schools) batch.count = 0
    this.hero.visible = true
    this.decorate(t, run, mode !== 'home')
    if (run) this.live(run, halt ? 0 : dt)
    else this.lounge(t, mode, index, drag)
    for (const batch of schools) {
      batch.visible = batch.count > 0
      if (batch.count) {
        batch.instanceMatrix.needsUpdate = true
        batch.geometry.attributes.motion.needsUpdate = true
      }
    }
    this.renderer.render(this.scene, this.camera)
  }
}

function visitors() {
  // Keep the upper third clear for the wordmark on short phone displays.
  return [
    [-1, 0.465, 0.128, 'Teri'],
    [1, 0.372, -0.139, 'Botana'],
    [1, 0.451, 0.163, 'Kepe'],
    [-1, 0.31, -0.197, 'Kepe'],
    [-1, 0.419, -0.278, 'Botana'],
    [1, 0.458, -0.232, 'Teri'],
    [1, 0.353, 0.135, 'Botana'],
    [-1, 0.426, 0.179, 'Kepe'],
    [-1, 0.419, 0.099, 'Teri'],
    [-1, 0.34, -0.231, 'Teri'],
    [1, 0.306, -0.18, 'Teri'],
    [1, 0.468, -0.08, 'Teri'],
  ].map(([side, x, y, id], i) => ({
    side,
    x,
    y,
    id,
    speed: 0.23 + 0.021 * (i % 4),
    phase: i * 1.85,
    len: (id === 'Teri' ? 0.335 : 0.572) + 0.074 * Math.cos(i * 5),
  }))
}

function shoal() {
  const random = seeded(179)
  return Array.from({ length: 61 }, (_, i) => {
    const direction = i % 2 ? 1 : -1
    const f = random(),
      centre = direction > 0 ? 0.03 : -0.33
    return {
      direction,
      bias: centre + 0.326 * f,
      speed: direction * (0.022 + 0.003 * random()),
      seed: f * 3 + random() * 0.7,
      scale: 0.186 + random() * 0.234,
      y: (random() - 0.5) * 0.068 * (0.44 + f) + 0.04 * Math.cos(f * 3),
    }
  })
}
