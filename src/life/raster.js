// Triangle renderer for WebViews without WebGL 2. No atlas or sampled poses.
// Positions, interpolated colour and depth are all evaluated in this frame.
import { buildFish, lengths } from './fish.js'
import { CENTER, density, JOINTS, WIDTH, isShark } from './motion.js'
import { smooth, sat, rgb } from './shape.js'
import { clamp } from '../loop.js'
import { skins } from '../catalog.js'

const { abs, min, max, sin, cos, floor, ceil } = Math
const dyes = skins.map((s) => rgb(s.color.slice(1)).map((v) => 255 * v))
const PITCH = 6
export function bind(id) {
  const m = buildFish(id),
    n = m.xyz.length / 3
  m.output = new Float32Array(n * PITCH)
  m.links = new Float32Array(n)
  const shark = isShark(id)
  for (let i = 0; i < n; i++) {
    const x = m.xyz[i * 3],
      span = abs(m.xyz[i * 3 + 2]),
      flag = m.uv[i * 2 + 1]
    const anchor = shark && flag > 0.14 && flag < 0.42 ? x + (0.203 - x) * smooth(0.18, 0.59, span) : x
    m.links[i] = clamp(CENTER - density(id) * anchor, 0, JOINTS - 1.001)
  }
  return m
}
export function project(m, rig, base, tx, ty, z, size, time, skin, mark, growth, flash, coordinates = null) {
  const { xyz, uv, pigment: c, normal, output: v, id, links } = m
  const hero = id === 'Niskala' || id === 'NiskalaLite',
    shark = isShark(id),
    ray = id === 'Pari'
  const scale = size / lengths[id]
  const phase = rig[base],
    breath = rig[base + 1],
    fins = rig[base + 3],
    bank = rig[base + 4],
    kick = rig[base + 5],
    beat = rig[base + 6]
  const jaw = -0.485 * rig[base + 2],
    ca = cos(jaw),
    sa = sin(jaw)
  const dye = dyes[skin] || dyes[0],
    drift = sin(time * 1.07)
  const light = hero && skin ? 1 : 0
  const tint = abs(mark) * 0.44,
    rim = mark > 0 ? 103 : 255,
    heat = mark > 0 ? 227 : 84
  for (let i = 0, k = 0, o = 0; i < links.length; i++, k += 3, o += PITCH) {
    let x = xyz[k],
      y = xyz[k + 1],
      z0 = xyz[k + 2],
      nx = normal[k],
      ny = normal[k + 1],
      nz = normal[k + 2]
    const tissue = uv[i * 2 + 1],
      glow = uv[i * 2]
    if (ray) {
      const flap = sin(phase - 1.58 * abs(z0) + x * 0.66) * abs(z0) ** 1.72 * 0.32
      y += flap
      z0 *= 1 - 0.095 * abs(flap)
    } else {
      if (shark && tissue > 0.51 && tissue < 0.8) {
        const dx = x - 0.84,
          dy = y + 0.064
        x = 0.84 + ca * dx - sa * dy
        y = -0.064 + sa * dx + ca * dy
        const lx = nx
        nx = ca * lx - sa * ny
        ny = sa * lx + ca * ny
      }
      if (hero) {
        y *= 1 + 0.075 * growth
        z0 *= 1 + 0.1 * growth
        if (y > 0.405 && x > -0.52) y += (y - 0.405) * growth * 0.35
      }
      const gill = 1 - smooth(0.041, 0.32, abs(x - (shark ? 0.65 : 0.37)))
      z0 *= 1 + 0.043 * breath * gill
      const side = z0 < 0 ? -1 : 1
      if (tissue > 0.44 && tissue < 0.5) z0 += side * 0.009 * breath
      if (tissue > 0.14 && tissue < 0.42) {
        const reach = max(0, abs(z0) - (shark ? 0.248 : 0.112))
        const stroke = fins + bank * side * 0.47 + 0.091 * beat * reach
        y += stroke * reach
        x -= (0.16 * kick + 0.04 * beat) * reach
        z0 *= 1 - 0.17 * stroke * stroke
        const ly = ny
        ny += stroke * side * nz
        nz -= stroke * side * ly
      }
      if (tissue > 0.06 && tissue < 0.14) z0 += beat * 0.073 * max(0, y - 0.32)
      if (tissue > 0.8 && tissue < 0.93) z0 += 0.103 * beat * y
    }
    const bone = links[i] | 0,
      w = links[i] - bone,
      f = 1 - w
    const a = base + 8 + bone * 12,
      b = a + 12
    const m0 = f * rig[a] + w * rig[b],
      m1 = f * rig[a + 1] + w * rig[b + 1],
      m2 = f * rig[a + 2] + w * rig[b + 2]
    const m4 = f * rig[a + 4] + w * rig[b + 4],
      m5 = f * rig[a + 5] + w * rig[b + 5],
      m6 = f * rig[a + 6] + w * rig[b + 6]
    const m8 = f * rig[a + 8] + w * rig[b + 8],
      m9 = f * rig[a + 9] + w * rig[b + 9],
      m10 = f * rig[a + 10] + w * rig[b + 10]
    const px = m0 * x + m1 * y + m2 * z0 + f * rig[a + 3] + w * rig[b + 3]
    const py = m4 * x + m5 * y + m6 * z0 + f * rig[a + 7] + w * rig[b + 7]
    const pz = m8 * x + m9 * y + m10 * z0 + f * rig[a + 11] + w * rig[b + 11]
    if (coordinates) {
      coordinates[k] = px
      coordinates[k + 1] = py
      coordinates[k + 2] = pz
      continue
    }
    v[o] = tx + scale * px
    v[o + 1] = ty - scale * py
    v[o + 2] = z + pz * scale
    const lx = m0 * nx + m1 * ny + m2 * nz,
      ly = m4 * nx + m5 * ny + m6 * nz,
      lz = m8 * nx + m9 * ny + m10 * nz
    const view = max(0, lz)
    const sun = max(0, 0.451 * lx + 0.791 * ly + 0.412 * lz)
    const depth = (1 - min(1, view)) ** 3
    const reflection = max(0, 0.251 * lx + 0.474 * ly + 0.844 * lz)
    const shine = min(1, reflection) ** (tissue > 0.95 ? 70 : 25)
    const u = px * 11 + py * 6 + time,
      vv = pz * 9 - py * 8 - time
    const wave = max(0, 1 - abs(sin(u + 0.55 * drift) + 0.75 * cos(vv + 0.31 * sin(u))) * 3)
    const net = sun * wave
    const l = 0.728 + 0.334 * sun + 0.102 * ly + 0.173 * net
    let r = c[k],
      g = c[k + 1],
      b0 = c[k + 2]
    if (light && tissue < 0.95 && b0 > r && y > -0.13) {
      const tone = b0 * 0.0034 + 0.091
      const f = glow > 0.11 ? 1 : 0.74 * smooth(-0.12, 0.08, y)
      r += (dye[0] * tone - r) * f
      g += (dye[1] * tone - g) * f
      b0 += (dye[2] * tone - b0) * f
    }
    const edge = depth * (0.49 + 0.51 * sun)
    const highlight = shine * 111 + net * 46
    const e = hero ? glow * 0.74 : glow * 0.29
    r = r * (l - 0.055) + highlight + edge * 52 + e * dye[0] + max(0, -flash) * 156
    g = g * l + highlight + edge * 109 + e * dye[1] + max(0, flash) * 172
    b0 = b0 * (l + 0.045) + highlight + edge * 141 + e * dye[2] + max(0, flash) * 204
    if (ray) {
      r = r * 0.16 + 3
      g = g * 0.19 + 61
      b0 = b0 * 0.21 + 89
    }
    v[o + 3] = r + (rim - r) * tint
    v[o + 4] = g + (heat - g) * tint
    v[o + 5] = b0 + (heat - b0) * tint
  }
}

// Coverage and depth use the same barycentric coordinates as the pigments.
export function triangles(m, pixels, depth, w, h) {
  const v = m.output,
    index = m.index
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * PITCH,
      b = index[i + 1] * PITCH,
      c = index[i + 2] * PITCH
    const ax = v[a],
      ay = v[a + 1],
      bx = v[b],
      by = v[b + 1],
      cx = v[c],
      cy = v[c + 1]
    const x0 = max(0, ceil(min(ax, bx, cx))),
      x1 = min(w - 1, floor(max(ax, bx, cx)))
    const y0 = max(0, ceil(min(ay, by, cy))),
      y1 = min(h - 1, floor(max(ay, by, cy)))
    if (x0 > x1 || y0 > y1) continue
    const dx = bx - ax,
      dy = by - ay,
      sx = cx - ax,
      sy = cy - ay
    const area = dx * sy - dy * sx
    if (abs(area) < 0.00001) continue
    const ds = sy / area,
      dt = -dy / area,
      ex = -sx / area,
      ey = dx / area
    for (let y = y0; y <= y1; y++) {
      let s = (x0 - ax) * ds + (y - ay) * ex,
        t = (x0 - ax) * dt + (y - ay) * ey
      for (let x = x0, j = y * w + x; x <= x1; x++, j++, s += ds, t += dt) {
        const u = 1 - s - t
        if (s < -0.00001 || t < -0.00001 || u < -0.00001) continue
        const z = u * v[a + 2] + s * v[b + 2] + t * v[c + 2]
        if (z <= depth[j]) continue
        depth[j] = z
        pixels[j * 4] = u * v[a + 3] + s * v[b + 3] + t * v[c + 3]
        pixels[j * 4 + 1] = u * v[a + 4] + s * v[b + 4] + t * v[c + 4]
        pixels[j * 4 + 2] = u * v[a + 5] + s * v[b + 5] + t * v[c + 5]
        pixels[j * 4 + 3] = 255
      }
    }
  }
}

export class Raster {
  constructor() {
    this.canvas = document.createElement('canvas')
    this.ctx = this.canvas.getContext('2d')
    this.models = {}
  }
  model(id) {
    return (this.models[id] ??= bind(id))
  }
  resize(w, h) {
    this.w = this.canvas.width = w
    this.h = this.canvas.height = h
    this.unit = Math.min(w, h) / 10
    this.depth = new Float32Array(w * h)
    this.img = this.ctx.createImageData(w, h)
  }
  begin() {
    this.img.data.fill(0)
    this.depth.fill(-Infinity)
  }
  render(id, school, skin, x, y, z, size, row, mark, growth) {
    const scale = this.unit / (1 - z / ((1.5 * this.h) / this.unit))
    const tx = this.w * 0.5 + x * scale,
      ty = this.h * 0.5 - y * scale
    const m = this.model(id)
    project(
      m,
      school.rig.data,
      row * WIDTH * 4,
      tx,
      ty,
      z * scale,
      size * scale,
      school.t,
      skin,
      mark,
      growth,
      isShark(id) && id.startsWith('Niskala') ? school.flash : 0,
    )
    triangles(m, this.img.data, this.depth, this.w, this.h)
  }
  finish(c, w, h) {
    this.ctx.putImageData(this.img, 0, 0)
    c.drawImage(this.canvas, 0, 0, w, h)
  }
}
