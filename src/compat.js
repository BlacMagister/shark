// Only loaded when the device cannot open a WebGL 2 context. The simulation,
// camera, controls, FX and progression are identical to the real-time version.
import { skins, types } from './catalog.js'
import { seeded } from './loop.js'
import { composition, crop, seascape, visitors } from './stage.js'
import { frameOf, sheet } from './sheet.js'

const wrap = (n, size) => ((n % size) + size) % size
const loadImage = (path) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load ' + path))
    img.src = path
  })

export class PaintedOcean {
  constructor(canvas, quality, skin) {
    this.compat = true
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })
    this.loaded = {}
    this.backdrops = {}
    this.time = 0
    this.defaultSkin = skin
    this.peers = visitors()
    const random = seeded(18346)
    this.dust = Array.from({ length: 164 }, () => ({
      x: random(),
      y: random(),
      radius: 0.42 + 1.4 * random(),
      v: random() * 0.013 + 0.009,
    }))
    this.setQuality(quality)
  }
  setQuality(quality) {
    this.quality = quality
    this.eco = quality === 'low'
    this.resize(innerWidth, innerHeight)
  }
  resize(w, h) {
    this.w = w
    this.h = h
    this.wide = w / h >= 1.08
    this.scale = Math.min(w, h) / 1000
    this.sx = w / (this.scale * 100)
    this.sy = h / (this.scale * 100)
    const limit = this.eco ? 680000 : this.quality === 'ultra' ? 2440000 : 1430000
    const dpr = Math.min(devicePixelRatio || 1, this.eco ? 1.3 : 2.25, Math.sqrt(limit / (w * h)))
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.ctx.imageSmoothingQuality = 'medium'
  }
  observe(seconds) {
    if (this.quality === 'auto' && !this.eco && seconds > 0.042) {
      this.slow = (this.slow || 0) + 1
      if (this.slow > 65) {
        this.eco = true
        this.resize(this.w, this.h)
      }
    }
  }
  async loadPose(id) {
    const img = await loadImage('./poses/' + id + '.webp')
    this.loaded[id] = { img, grid: sheet(id) }
  }
  async background(zone) {
    const key = seascape(zone, this.wide)
    this.current = key
    this.backdrops[key] ??= loadImage('./sea/' + key)
    const img = await this.backdrops[key]
    if (this.current === key) this.plate = img
  }
  async init() {
    await Promise.all([this.background(0), this.loadPose('Niskala' + this.defaultSkin)])
  }
  async fauna() {
    await Promise.all([
      ...types.slice(1).map((t) => this.loadPose(t.id)),
      ...skins.map((_, i) => (i === this.defaultSkin ? null : this.loadPose('Niskala' + i))),
    ])
  }
  water(t, zone, camera, live) {
    const { ctx: c, plate: img, w, h } = this
    if (this.current !== seascape(zone, this.wide)) this.background(zone).catch(() => {})
    const [fx, fy] = crop(this, img.width, img.height)
    const sw = fx * 0.955 * img.width,
      sh = fy * 0.955 * img.height
    const x = (img.width - sw) * 0.5 + img.width * 0.019 * Math.sin(camera.x * 0.0012 + t * 0.071)
    const y = (img.height - sh) * 0.5 - img.height * 0.019 * Math.sin(camera.y * 0.0012 + t * 0.084)
    c.drawImage(img, x, y, sw, sh, 0, 0, w, h)
    if (live) {
      c.fillStyle = '#00143132'
      c.fillRect(0, 0, w, h)
    }
    c.fillStyle = '#adffff'
    for (const p of this.dust) {
      const x = wrap(p.x + Math.sin(t * 0.34 + p.y * 17) * 0.015 - camera.x * 0.000081, 1) * w
      const y = wrap(p.y - t * p.v + camera.y * 0.000081, 1) * h
      c.globalAlpha = 0.165 + 0.114 * Math.cos(t * 1.18 + p.x * 46)
      c.beginPath()
      c.arc(x, y, p.radius, 0, Math.PI * 2)
      c.fill()
    }
    c.globalAlpha = 1
  }
  fish(id, x, y, heading, length, phase, rotate = null) {
    const item = this.loaded[id]
    if (!item || x < -length || x > this.w + length || y < -length || y > this.h + length) return
    const { img, grid } = item
    const frame =
      rotate === null ? wrap(Math.floor(phase), 8) : 8 + wrap(Math.round((rotate * 8) / Math.PI), 16)
    const rect = frameOf(grid, frame)
    const w = (length * grid.fieldWidth) / 2,
      h = (w * grid.h) / grid.w
    const c = this.ctx,
      right = Math.cos(heading) > 0
    c.save()
    c.translate(x, y)
    c.rotate(-heading + (right ? 0 : Math.PI))
    if (right) c.scale(-1, 1)
    c.drawImage(img, ...rect, -w / 2, -h / 2, w, h)
    c.restore()
  }
  draw(dt, { run, mode, skin, index, drag, halt }) {
    const t = (this.time += halt ? 0 : dt)
    const cam = run?.camera || { x: 0, y: 0 }
    this.water(t, run?.zone || 0, cam, !!run)
    const s = this.scale,
      cx = this.w / 2,
      cy = this.h / 2
    const hero = this.loaded['Niskala' + skin] ? 'Niskala' + skin : 'Niskala' + this.defaultSkin
    if (!run) {
      if (mode === 'home')
        this.peers.forEach((v, i) => {
          const orbit = t * v.speed + v.phase
          const x = cx + v.side * (v.x + 0.061 * Math.sin(orbit)) * this.w
          const y = cy - (v.y + Math.sin(orbit * 2.1) * 0.013) * this.h
          const right = v.side * Math.cos(orbit) > 0
          this.fish(v.id, x, y, (right ? 0 : Math.PI) + 0.08 * Math.cos(orbit), v.len * s * 92, t * 4 + i)
        })
      const layout = composition(this, t, mode, index)
      const id = layout.showOther ? layout.id : hero
      this.fish(
        id,
        cx + layout.x * s * 100,
        cy - layout.y * s * 100,
        Math.PI + 0.026 * Math.sin(t * 0.78),
        layout.length * s * (layout.inspect || this.wide ? 100 : 96),
        t * 3.25,
        layout.inspect && Math.abs(drag) > 0.1 ? drag : null,
      )
      return
    }
    const swimmer = (f, id, phase) =>
      this.fish(id, cx + (f.x - cam.x) * s, cy - (f.y - cam.y) * s, f.heading, f.len * s, phase)
    for (const f of run.fish)
      swimmer(f, types[f.rank].id, t * (f.stun > 0 ? 1 : 5 + f.speed * 0.017) + f.seed)
    const p = run.player
    if (p.invuln > 0) this.ctx.globalAlpha = 0.8 + 0.2 * Math.cos(t * 17)
    swimmer(p, hero, t * (p.burst > 0 ? 15 : 7.5))
    this.ctx.globalAlpha = 1
  }
}
