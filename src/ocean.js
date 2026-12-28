import * as T from 'three'
import { RenderQuality } from './quality.js'
import { buildFish, lengths } from './life/fish.js'
import { buildJelly, drifters } from './life/jellies.js'
import { buildReef } from './life/reef.js'
import { density, isShark, WIDTH, ROWS } from './life/motion.js'
import { waveField } from './life/waves.js'
import { damp } from './loop.js'
import { types, skins } from './catalog.js'
import { School } from './stage.js'
import { finishMesh, seascape, plankton, medusae } from './water.js'

const temp = new T.Object3D()
const origin = new T.Vector3()
const reefBounce = new T.Color(0x7daed3)
const ventBounce = new T.Color(0xff8f68)
const linear = Float32Array.from({ length: 256 }, (_, i) =>
  i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
)
function setPose(ob, x, y, z, yaw, pitch, roll, length, key) {
  ob.position.set(x, y, z)
  ob.rotation.set(roll, yaw, pitch, 'YZX')
  ob.scale.setScalar(length / (lengths[key] || 2))
  ob.updateMatrix()
}

export class Ocean {
  constructor(canvas, quality, { alpha = false, context = null } = {}) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha,
      context,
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
    this.school = new School(this)
    this.groups = []
    this.models = {}
    this.schools = {}
    const joints = new T.DataTexture(this.school.rig.data, WIDTH, ROWS, T.RGBAFormat, T.FloatType)
    this.blend = 0
    this.prepareLights()
    this.shared = {
      uJoints: { value: joints },
      uLive: { value: 0 },
      uTime: { value: 0 },
      uAbyss: { value: 0 },
      uWater: { value: null },
      uFlash: { value: 0 },
      uSkin: { value: new T.Color(skins[0].color) },
      uShow: { value: 0 },
    }
    this.bg = seascape(this.shared)
    this.dust = plankton(this.shared)
    this.scene.add(this.bg, this.dust)
    this.minnows = this.school.minnows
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
    this.quality = new RenderQuality(quality)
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
    const { pixels, density, shadows } = this.quality.settings
    const eco = !shadows
    this.resolution = Math.min(devicePixelRatio || 1, density, Math.sqrt(pixels / (width * height)))
    this.renderer.setDrawingBufferSize(width, height, this.resolution)
    this.renderer.shadowMap.enabled = !eco
    this.simple = eco
    const sh = this.sun.shadow
    if (sh.mapSize.x !== shadows) {
      sh.mapSize.setScalar(shadows)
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
    this.ensureShore(this.zone || 0)
  }
  observe(seconds) {
    if (this.quality.observe(seconds)) this.resize(this.w, this.h)
  }
  async init() {
    const { net, size } = waveField()
    const noise = new T.DataTexture(net, size, size, T.RGBAFormat)
    noise.generateMipmaps = true
    noise.minFilter = T.LinearMipMapLinearFilter
    noise.magFilter = T.LinearFilter
    noise.wrapS = noise.wrapT = T.RepeatWrapping
    noise.needsUpdate = true
    this.shared.uWater.value = noise
    this.hero = finishMesh(new T.Mesh(this.model('Niskala')), this.shared, { PLAYER: 1, SHARK: 1 })
    this.scene.add(this.hero)
    this.ready = true
  }
  model(id) {
    if (this.models[id]) return this.models[id]
    const source =
      id === 'Ubur' ? buildJelly() : id === 'Taman' || id === 'Palung' ? buildReef(id) : buildFish(id)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(source.xyz, 3))
    g.setAttribute('normal', new T.BufferAttribute(source.normal, 3))
    g.setAttribute('uv', new T.BufferAttribute(source.uv, 2))
    const color = Float32Array.from(source.pigment, (v) => linear[v])
    g.setAttribute('color', new T.BufferAttribute(color, 3))
    g.setIndex(new T.BufferAttribute(source.index, 1))
    this.models[id] = g
    return g
  }
  ensureShore(zone) {
    if (this.zone === zone && this.shoreWide === this.wide) return
    const u = this.bg.material.uniforms
    const tex = new T.CanvasTexture(this.school.horizon.take(zone, this.wide))
    const old = u.uCliffs.value
    const dive = old && this.zone + 1 === zone && this.shoreWide === this.wide
    u.uLagoon.value?.dispose()
    u.uLagoon.value = dive ? old : null
    if (old && !dive) old.dispose()
    u.uCross.value = dive ? 0 : 1
    u.uCliffs.value = tex
    this.zone = zone
    this.shoreWide = this.wide
  }
  async fauna() {
    const addSchool = (id, flags = {}) => {
      const geo = this.model(id),
        count = flags.REEF ? 6 : id === 'Pari' ? 3 : 80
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
    const depth = new T.InstancedMesh(
      this.model('Kawanan'),
      new T.MeshBasicMaterial({
        color: 0x002340,
        transparent: true,
        opacity: 0.42,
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
    this.jelly = medusae(this.model('Ubur'), this.shared)
    this.scene.add(this.jelly)
    this.model('NiskalaLite')
    for (const { id } of types.slice(1)) addSchool(id, isShark(id) ? { SHARK: 1 } : {})
    addSchool('Pari', { RAY: 1 })
    addSchool('Taman', { REEF: 1 })
    addSchool('Palung', { REEF: 1 })
    this.groups = Object.values(this.schools)
  }
  swimmer(id, x, y, z, size, row, tint, growth) {
    if (id === 'Niskala') {
      this.hero.visible = true
      this.hero.geometry =
        this.simple && this.play && this.models.NiskalaLite ? this.models.NiskalaLite : this.models.Niskala
      setPose(this.hero, x, y, z, 0, 0, 0, size, id)
      this.hero.userData.motion.set(row, density(id), tint, growth)
      return
    }
    this.instance(id, x, y, z, 0, 0, 0, size, row, density(id), tint)
  }
  instance(id, x, y, z, yaw, pitch, roll, length, phase, flex, tint = 0) {
    const batch = this.schools[id]
    if (!batch || batch.count >= batch.instanceMatrix.count) return
    setPose(temp, x, y, z, yaw, pitch, roll, length, id)
    batch.setMatrixAt(batch.count, temp.matrix)
    batch.geometry.attributes.motion.setXYZW(batch.count, phase, flex, tint, 0)
    batch.count++
  }
  decorate(t, run) {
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
      this.instance(id, x, y, dz, i === 1 ? -0.3 : 0.48, 0, i ? 0.12 : -0.08, 3.44, t, 0.1)
    }
    if (this.jelly) {
      const jelly = this.jelly
      jelly.count = 0
      drifters(t, c, depth, (i, x, y, size, phase) => {
        const z = -4.7 - 0.36 * i,
          reach = 1 - z / this.camera.position.z
        temp.position.set(x * sx * reach, y * sy * reach, z)
        temp.rotation.set(0.25, 0.76 * Math.sin(phase * 0.53), 0.126 * Math.sin(t + i))
        temp.scale.setScalar(size * reach * 0.91)
        temp.updateMatrix()
        jelly.setMatrixAt(jelly.count, temp.matrix)
        jelly.geometry.attributes.phase.setX(jelly.count++, phase)
      })
      jelly.visible = jelly.count > 0
      if (jelly.visible) {
        jelly.instanceMatrix.needsUpdate = true
        jelly.geometry.attributes.phase.needsUpdate = true
      }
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
  }
  draw(dt, options = {}) {
    if (!this.ready) return
    const { run = null, skin = 0, halt = false } = options
    const t = this.school.t + (halt ? 0 : dt)
    this.shared.uTime.value = t
    const depth = run?.zone || 0
    this.ensureShore(depth)
    this.play = !!run
    this.blend = damp(this.blend, depth * 0.5, 2.25, dt)
    this.shared.uAbyss.value = this.blend
    this.shared.uSkin.value.set(skins[skin].color)
    this.shared.uShow.value = skin > 0 ? 1 : 0
    this.shared.uLive.value = run ? 1 : 0
    this.sun.intensity = 2.47 - this.blend * 1.27
    this.hemisphere.intensity = 1.59 - this.blend * 0.25
    this.hemisphere.groundColor.lerpColors(reefBounce, ventBounce, Math.max(0, this.blend * 2 - 1) * 0.51)
    this.backLight.intensity = 2.1 + this.blend * 0.77
    const c = run?.camera || origin
    const bg = this.bg.material.uniforms
    if (bg.uCross.value < 1) {
      bg.uCross.value = Math.min(1, bg.uCross.value + dt * 0.94)
      if (bg.uCross.value === 1) {
        bg.uLagoon.value.dispose()
        bg.uLagoon.value = null
      }
    }
    bg.uOffset.value.set(
      0.024 * Math.sin(c.x * 0.0012 + t * 0.084),
      0.026 * Math.sin(c.y * 0.00131 + t * 0.101),
    )
    this.dust.material.uniforms.uDrift.value.set((c.x * 0.01) / this.sx, (c.y * 0.01) / this.sy)
    for (const batch of this.groups) batch.count = 0
    this.hero.visible = false
    this.decorate(t, run)
    this.school.frame(dt, options)
    this.shared.uJoints.value.needsUpdate = true
    this.shared.uFlash.value = this.school.flash
    for (const batch of this.groups) {
      batch.visible = batch.count > 0
      if (batch.visible) {
        batch.instanceMatrix.needsUpdate = true
        batch.geometry.attributes.motion.needsUpdate = true
      }
    }
    this.renderer.render(this.scene, this.camera)
  }
}
