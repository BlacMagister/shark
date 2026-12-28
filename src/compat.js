// Full procedural fallback for devices without WebGL 2. The ocean is drawn
// with Canvas paths and a refracted surface. Animals use the same 3-D rig.
import { types } from './catalog.js'
import { seeded } from './loop.js'
import { School } from './stage.js'
import { traceJellies } from './life/jellies.js'
import { Raster } from './life/raster.js'
import { waveField } from './life/waves.js'
import { smooth, sat } from './life/shape.js'

const { cos, sin, min, max, exp, sqrt } = Math
const wrap = (x) => x - Math.floor(x)
const colors = [
  ['#0183a3', '#00649c', '#004d8a', '#012b56', '#02142b'],
  ['#005978', '#025781', '#10365e', '#111e4e', '#030d23'],
  ['#091f40', '#0a1741', '#151239', '#24113b', '#7c2125'],
]

class Surface {
  constructor() {
    this.canvas = document.createElement('canvas')
    this.ctx = this.canvas.getContext('2d')
    this.map = waveField(128).net
  }
  resize(w, h) {
    const wide = w > h
    const sx = (this.canvas.width = wide ? 624 : 328),
      sy = (this.canvas.height = wide ? 82 : 152)
    this.img = this.ctx.createImageData(sx, sy)
    const uvs = (this.uvs = new Float32Array(sx * sy * 4))
    for (let y = 0; y < sy; y++) {
      const v = y / sy,
        zoom = 1 / (0.248 - v * 0.211)
      for (let x = 0; x < sx; x++) {
        const u = x / sx
        const i = (y * sx + x) * 4
        uvs[i] = (((u - 0.5) * w) / h + 0.04) * zoom * 55
        uvs[i + 1] = zoom * 28
        const a = ((u - 0.76) * w) / h,
          b = v * 0.211 - 0.023
        uvs[i + 2] = exp(-7 * sqrt(a * a + b * b))
        uvs[i + 3] = 1 - smooth(0.46, 1, v)
      }
    }
    this.last = -Infinity
  }
  draw(c, w, h, t) {
    if (t - this.last > 1 / 32) {
      this.last = t
      const { img, uvs: v, map } = this
      const data = img.data
      for (let i = 0; i < data.length; i += 4) {
        const x = v[i],
          y = v[i + 1]
        const a = 4 * (((x - t * 3) & 127) + (((y + t * 1.6) & 127) << 7))
        const b =
          4 *
          (((-1.85 * x + t * 5 + map[a + 2] * 0.08) & 127) +
            (((1.54 * y + t * 2.16 + map[a + 1] * 0.08) & 127) << 7))
        const net = map[a] * 0.65 + map[b] * 0.45
        const slope = map[a + 1] * 0.72 + map[b + 2] * 0.56 + map[a + 3] * 0.359 + map[b + 3] * 0.34 - 255
        const l = sat((slope + 0.42 * net) / 235 + 0.26)
        const sun = v[i + 2]
        const flash = smooth(67, 232, net + slope)
        data[i] = 6 + 8 * l + sun * (81 + 169 * flash) + 26 * flash
        data[i + 1] = 25 + 142 * l + sun * (110 + 147 * flash) + 38 * flash
        data[i + 2] = 48 + 139 * l + sun * (101 + 144 * flash) + 43 * flash
        data[i + 3] = 255 * v[i + 3]
      }
      this.ctx.putImageData(img, 0, 0)
    }
    c.drawImage(this.canvas, 0, 0, w, h * 0.211)
  }
}

export class SoftwareOcean {
  constructor(canvas, quality) {
    this.compat = true
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })
    this.school = new School(this)
    this.raster = new Raster()
    this.surface = new Surface()
    const random = seeded(18346)
    this.dust = Array.from({ length: 198 }, () => ({
      x: random(),
      y: random(),
      radius: 0.42 + 1.34 * random(),
      v: random() * 0.013 + 0.009,
    }))
    this.rays = Array.from({ length: 45 }, () => ({
      angle: random() * 1.72 - 1.12,
      width: 0.009 + random() ** 2 * 0.149,
      phase: random() * 7,
      speed: 0.11 + random() * 0.28,
    }))
    this.setQuality(quality)
  }
  setQuality(quality) {
    this.quality = quality
    this.simple = quality === 'low'
    this.slow = 0
    this.resize(innerWidth, innerHeight)
  }
  resize(w, h) {
    this.w = w
    this.h = h
    this.wide = w / h >= 1.08
    this.sx = (w * 10) / min(w, h)
    this.sy = (h * 10) / min(w, h)
    const limit = this.simple ? 550000 : this.quality === 'ultra' ? 1870000 : 1040000
    const dpr = min(max(1.25, devicePixelRatio || 1), this.simple ? 1.25 : 2.25, sqrt(limit / (w * h)))
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.ctx.imageSmoothingQuality = 'medium'
    this.raster.resize(this.canvas.width, this.canvas.height)
    this.surface.resize(w, h)
  }
  observe(seconds) {
    if (this.quality !== 'auto' || this.simple) return
    this.slow = max(0, this.slow + (seconds > 0.041 ? 1 : -0.45))
    if (this.slow > 42) {
      this.simple = true
      this.resize(this.w, this.h)
    }
  }
  async init() {
    this.raster.model('Niskala')
    this.backdrop(0)
  }
  async fauna() {
    for (const id of ['NiskalaLite', 'Pari', ...types.slice(1).map((t) => t.id)]) this.raster.model(id)
  }
  backdrop(zone) {
    if (this.zone === zone && this.landscape === this.wide) return
    this.zone = zone
    this.landscape = this.wide
    this.reef = this.school.horizon.take(zone, this.wide)
  }
  water(t, zone, camera, live) {
    this.backdrop(zone)
    const { ctx: c, w, h } = this
    const bg = c.createLinearGradient(0, 0, 0, h)
    colors[zone].forEach((v, i) => bg.addColorStop(i * 0.25, v))
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    const sx = w * (zone === 1 ? 0.27 : 0.754) + w * 0.012 * cos(0.371 * t),
      sy = h * 0.018
    if (zone < 2) {
      this.surface.draw(c, w, h, t)
      const radius = h * 0.78
      const g = c.createRadialGradient(sx, sy, 0, sx, sy, radius)
      g.addColorStop(0, '#fff4aecc')
      g.addColorStop(0.086, '#8ef6ff58')
      g.addColorStop(0.31, '#4eeaf025')
      g.addColorStop(1, '#077ce700')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      c.save()
      c.translate(sx, sy)
      c.globalCompositeOperation = 'lighter'
      const beam = c.createLinearGradient(0, 0, 0, h * 0.682)
      beam.addColorStop(0, '#a4eeff1a')
      beam.addColorStop(1, '#6be2ff00')
      c.fillStyle = beam
      for (const ray of this.rays) {
        const dir = ray.angle + sin(t * ray.speed + ray.phase) * 0.09 + (zone === 1 ? 0.44 : 0)
        const spread = ray.width
        c.globalAlpha = 0.52 + 0.25 * sin(ray.phase + 1.46 * t)
        c.beginPath()
        c.moveTo(dir * h * 0.054, 0)
        c.lineTo((dir + spread) * h * 0.82, h * 0.73)
        c.lineTo((dir - spread * 0.25) * h * 0.82, h * 0.73)
        c.closePath()
        c.fill()
      }
      c.restore()
    }
    const ox = 0.024 * sin(camera.x * 0.0012 + t * 0.084),
      oy = 0.026 * sin(camera.y * 0.00131 + t * 0.101)
    const img = this.reef
    c.drawImage(
      img,
      (0.04 + ox) * img.width,
      (0.04 - oy) * img.height,
      img.width * 0.92,
      img.height * 0.92,
      0,
      0,
      w,
      h,
    )
    if (live) {
      c.fillStyle = '#000d2a38'
      c.fillRect(0, 0, w, h)
    }
    traceJellies(c, t, camera, zone, w, h)
    c.fillStyle = '#0325418c'
    for (const m of this.school.minnows) {
      const x = (wrap((1 + m.bias + t * m.speed - camera.x * 0.000067) / 1.45) * 1.45 - 0.225) * w
      const y = (0.5 - m.direction * ((live ? 0.29 : 0.216) + m.y) + 0.018 * cos(t * 0.41 + m.seed)) * h
      const size = m.scale * min(w, h) * 0.081
      const dx = size * m.direction
      c.beginPath()
      c.ellipse(x, y, size * 0.42, size * 0.101, 0.07 * sin(m.seed + t), 0, Math.PI * 2)
      c.moveTo(x - dx * 0.26, y)
      c.lineTo(x - dx * 0.56, y + size * 0.16)
      c.lineTo(x - dx * 0.56, y - size * 0.16)
      c.closePath()
      c.fill()
    }
    c.fillStyle = c.strokeStyle = '#aeffff'
    for (const p of this.dust) {
      const x = wrap(p.x + sin(t * 0.34 + p.y * 17) * 0.015 - camera.x * 0.000081) * w
      const y = wrap(p.y - t * p.v + camera.y * 0.000081) * h
      c.globalAlpha = 0.165 + 0.114 * cos(t * 1.18 + p.x * 46)
      c.beginPath()
      c.arc(x, y, p.radius * (p.v > 0.023 ? 2.76 : 1), 0, Math.PI * 2)
      if (p.v > 0.023) c.stroke()
      else c.fill()
    }
    c.globalAlpha = 1
  }
  swimmer(id, x, y, z, size, row, mark, growth) {
    if (id === 'Niskala' && this.live) id = 'NiskalaLite'
    this.raster.render(id, this.school, this.skin, x, y, z, size, row, mark, growth)
  }
  draw(dt, options) {
    const { run, skin, halt } = options
    this.skin = skin
    this.live = !!run
    const cam = run?.camera || { x: 0, y: 0 }
    this.water(this.school.t + (halt ? 0 : dt), run?.zone || 0, cam, this.live)
    this.raster.begin()
    this.school.frame(dt, options)
    this.raster.finish(this.ctx, this.w, this.h)
  }
}
