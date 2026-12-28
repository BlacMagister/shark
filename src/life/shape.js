// All coordinates use X from tail to nose, Y up, Z toward the viewer.
// Pigments stay in sRGB until the WebGL upload. The second UV is a tissue ID.
import { clamp } from '../loop.js'

export const TAU = Math.PI * 2
export const sat = (x) => clamp(x, 0, 1)
export const smooth = (a, b, x) => {
  const f = sat((x - a) / (b - a))
  return f * f * (3 - 2 * f)
}
export function mix(a, b, f) {
  const t = sat(f)
  return a.map((v, i) => v + (b[i] - v) * t)
}
export const tint = (rgb, s) => [rgb[0] * s, rgb[1] * s, rgb[2] * s]
const palette = new Map()
export function rgb(hex) {
  if (!palette.has(hex)) {
    const n = parseInt(hex, 16)
    palette.set(hex, [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255])
  }
  return palette.get(hex)
}
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const unit = (a) => tint(a, 1 / (Math.hypot(...a) || 1))
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export function basis(normal) {
  const z = unit(normal)
  const x = unit(cross(Math.abs(z[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0], z))
  return [x, cross(z, x), z]
}
export const rotated = (frame, [x, y, z]) => add(add(tint(frame[0], x), tint(frame[1], y)), tint(frame[2], z))

// Catmull-Rom interpolation applies to geometry and radii together.
export function spline(points, steps) {
  if (steps === 1) return points
  const output = []
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(i - 1, 0)],
      b = points[i],
      c = points[i + 1],
      d = points[Math.min(i + 2, points.length - 1)]
    for (let j = 0; j < steps; j++) {
      const t = j / steps
      output.push(
        b.map(
          (v, k) =>
            v +
            0.5 *
              t *
              (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))),
        ),
      )
    }
  }
  output.push(points[points.length - 1])
  return output
}
export function at(profile, x) {
  for (let i = 1; i < profile.length; i++) {
    const p = profile[i - 1],
      q = profile[i]
    if (x <= q[0]) return mix(p, q, (x - p[0]) / Math.max(0.000001, q[0] - p[0]))
  }
  return profile[profile.length - 1]
}
export const hull = ([x, hi, lo, w], a, offset = 0) => [
  x,
  (hi + lo) * 0.5 + ((hi - lo) * 0.5 + offset) * Math.sin(a),
  (w + offset) * Math.cos(a),
]
export function outer(profile, x, y) {
  const [, hi, lo, w] = at(profile, x)
  return w * Math.sqrt(Math.max(0, 1 - ((y - (hi + lo) * 0.5) / Math.max(0.0001, (hi - lo) * 0.5)) ** 2))
}

export class Sculpt {
  constructor(id) {
    this.id = id
    this.xyz = []
    this.pigment = []
    this.uv = []
    this.index = []
  }
  put(p, colour, glow = 0, zone = 0) {
    const n = this.xyz.length / 3
    this.xyz.push(...p)
    this.pigment.push(...colour)
    this.uv.push(glow, zone)
    return n
  }
  face(poly) {
    for (let i = 2; i < poly.length; i++) this.index.push(poly[0], poly[i - 1], poly[i])
  }
  stitch(rings, reverse = false, closed = true) {
    for (let r = 1; r < rings.length; r++) {
      const a = rings[r - 1],
        b = rings[r]
      for (let j = 0; j < a.length - (closed ? 0 : 1); j++) {
        const k = (j + 1) % a.length
        if (reverse) this.index.push(a[j], a[k], b[k], a[j], b[k], b[j])
        else this.index.push(a[j], b[j], b[k], a[j], b[k], a[k])
      }
    }
  }
  orb(center, scale, c, glow = 0, zone = 0, seg = 12, rows = 8, frame = null) {
    const rings = []
    for (let i = 0; i <= rows; i++) {
      const a = (i / rows - 0.5) * (Math.PI - 0.001)
      const ring = []
      for (let j = 0; j < seg; j++) {
        const b = (j * TAU) / seg
        const v = [
          scale[0] * Math.sin(a),
          scale[1] * Math.cos(a) * Math.sin(b),
          scale[2] * Math.cos(a) * Math.cos(b),
        ]
        ring.push(this.put(add(center, frame ? rotated(frame, v) : v), c, glow, zone))
      }
      rings.push(ring)
    }
    this.stitch(rings)
  }
  // Parallel-transport a cross section to avoid twists at a curved branch.
  cord(points, radii, colour, glow = 0, zone = 0, seg = 7) {
    const rings = []
    let u = [0, 0, 1]
    points.forEach((p, i) => {
      const dir = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]))
      if (Math.abs(dot(u, dir)) > 0.98) u = Math.abs(dir[0]) < 0.97 ? [1, 0, 0] : [0, 1, 0]
      const v = unit(cross(u, dir))
      u = unit(cross(dir, v))
      const ring = [],
        r = radii[i],
        t = i / (points.length - 1)
      for (let j = 0; j < seg; j++) {
        const a = (j * TAU) / seg
        const pos = add(p, add(tint(u, r * Math.cos(a)), tint(v, r * Math.sin(a))))
        const c = typeof colour === 'function' ? colour(t, j / seg) : colour
        ring.push(this.put(pos, c, typeof glow === 'function' ? glow(t) : glow, zone))
      }
      rings.push(ring)
    })
    this.stitch(rings)
  }
  // Swept foil sections specify leading/trailing edge, height, span, thickness.
  fin(profile, paint, side = 0, steps = 3, seg = 12, zone = 0) {
    const rows = spline(profile, steps)
    const rings = rows.map(([front, back, h, span, thickness], i) => {
      const f = i / (rows.length - 1),
        ring = []
      for (let j = 0; j < seg; j++) {
        const a = (j * TAU) / seg
        const s = 0.5 + 0.5 * Math.cos(a)
        const t = Math.sin(a) * Math.max(thickness, 0.00035) * (0.65 + 0.42 * s)
        const x = back + (front - back) * s
        const [c, e] = paint(f, s, t)
        ring.push(this.put(side ? [x, h + t, span * side] : [x, h, t], c, e, zone))
      }
      return ring
    })
    this.stitch(rings, side ? side > 0 : profile[profile.length - 1][2] < profile[0][2])
  }
  finish() {
    const xyz = new Float32Array(this.xyz)
    const pigment = new Uint8Array(this.pigment.map((c) => Math.round(sat(c) * 255)))
    const uv = new Float32Array(this.uv)
    const index = xyz.length / 3 > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index)
    const normal = new Float32Array(xyz.length)
    // Area-weighted normals for the CPU and GPU renderers.
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3,
        b = index[i + 1] * 3,
        c = index[i + 2] * 3
      const x = xyz[b] - xyz[a],
        y = xyz[b + 1] - xyz[a + 1],
        z = xyz[b + 2] - xyz[a + 2]
      const l = xyz[c] - xyz[a],
        m = xyz[c + 1] - xyz[a + 1],
        n = xyz[c + 2] - xyz[a + 2]
      for (let k = i; k < i + 3; k++) {
        const j = index[k] * 3
        normal[j] += y * n - z * m
        normal[j + 1] += z * l - x * n
        normal[j + 2] += x * m - y * l
      }
    }
    for (let i = 0; i < normal.length; i += 3) {
      const factor = 1 / (Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1)
      normal[i] *= factor
      normal[i + 1] *= factor
      normal[i + 2] *= factor
    }
    return { id: this.id, xyz, pigment, uv, normal, index }
  }
}
