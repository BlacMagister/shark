import { seeded } from '../loop.js'
import { Sculpt, TAU, mix, rgb } from './shape.js'

const { sin, cos } = Math
const ice = rgb('8dfbf8'),
  purple = rgb('9e86ec'),
  pearl = rgb('fffafa')

// The bell, mantle, radial canals and trailing oral arms are one translucent
// mesh. Its UVs measure distance from the rim and light emission.
export function buildJelly() {
  const m = new Sculpt('Ubur'),
    r = seeded(1771)
  const hood = [
    [0.41, -0.12],
    [0.474, -0.069],
    [0.502, 0.027],
    [0.476, 0.133],
    [0.411, 0.203],
    [0.302, 0.271],
    [0.172, 0.303],
    [0.005, 0.318],
  ]
  const rings = hood.map(([radius, h], k) => {
    const ring = []
    const t = k / (hood.length - 1)
    for (let i = 0; i < 48; i++) {
      const a = (i * TAU) / 48,
        f = cos(a * 12)
      const x = radius * (1 + 0.037 * f * (1 - t))
      const y = h + 0.032 * sin(8 * a) * (1 - t) ** 2
      ring.push(
        m.put(
          [cos(a) * x, y, sin(a) * x],
          mix(ice, purple, t),
          0.11 + 0.52 * (k < 2 ? 1 : 0) + 0.31 * Math.max(0, f),
          0,
        ),
      )
    }
    return ring
  })
  m.stitch(rings)
  for (let j = 0; j < 5; j++) {
    const a = (TAU * j) / 5
    const p = [0.154 * cos(a), 0.056, 0.154 * sin(a)]
    m.orb(p, [0.078, 0.131, 0.081], mix(pearl, ice, r()), 0.52, 0, 7, 4)
  }
  for (let i = 0; i < 20; i++) {
    const theta = (i * TAU) / 20,
      arm = i % 4 === 0
    const len = arm ? 0.78 + r() * 0.31 : 0.58 + r() * 0.67
    const profile = [],
      width = []
    const x = cos(theta),
      z = sin(theta)
    for (let j = 0; j <= 10; j++) {
      const t = j / 10
      const curl = (arm ? 0.138 : 0.408) * (1 - 0.51 * t) + 0.061 * sin(9 * t + theta)
      profile.push([curl * x, 0.01 - len * t, curl * z])
      width.push((arm ? 0.052 + 0.029 * sin(t * 18 + i) : 0.012) * (1 - t * 0.97))
    }
    m.cord(
      profile,
      width,
      (t) => mix(arm ? purple : ice, pearl, t),
      (t) => (arm ? 0.22 : 0.67) * (1 - t * 0.78),
      1,
      arm ? 6 : 3,
    )
  }
  return m.finish()
}

// The slow ascent is fastest just after contraction. Distant animals are
// deliberately dimmer than prey in the playable plane.
export function drifters(t, cam, zone, visit) {
  if (zone === 0) return
  for (let i = 0; i < 6; i++) {
    const phase = t * (1.78 + 0.071 * i) + i * 3.25
    const a = i % 2 ? -0.323 : 0.355
    const u = t * (0.015 + 0.0011 * i) + 0.37 * i + 0.24 - cam.y * 0.000071 - 0.003 * cos(phase)
    const y = (u - Math.floor(u) - 0.5) * 1.39
    if (Math.abs(y) > 0.64) continue
    const x = a + 0.069 * sin(t * 0.36 + i * 4.91 + cam.x * 0.0011) + 0.036 * cos(t * 0.65 - i)
    const scale = 0.546 + 0.335 * (1 + cos(2.59 * i))
    visit(i, x, y, scale, phase)
  }
}

// In the software path a translucent bell cannot use the opaque z-buffer.
// Trace its changing contour directly with cubic curves.
export function traceJellies(c, t, cam, zone, w, h) {
  if (!zone) return
  c.save()
  c.globalCompositeOperation = 'lighter'
  drifters(t, cam, zone, (i, x, y, size, phase) => {
    c.save()
    c.translate((x + 0.5) * w, (0.5 - y) * h)
    c.rotate(0.126 * sin(t + i))
    const unit = (size * Math.min(w, h)) / 11
    const radius = (0.46 + 0.057 * sin(phase)) * unit
    const tone = zone === 2 ? '#db8eef' : '#6edafc'
    c.strokeStyle = tone
    c.lineWidth = 0.85
    for (let j = 0; j < 10; j++) {
      const dx = (j / 10 - 0.5) * 1.79 * radius
      const k = sin(phase * 0.85 + j * 0.247)
      const len = radius * (1.81 + 0.66 * sin(j * 2.8))
      c.globalAlpha = 0.218
      c.beginPath()
      c.moveTo(dx, 0.08 * unit)
      c.bezierCurveTo(
        dx - k * radius * 0.41,
        len * 0.31,
        dx * 0.66 + k * radius * 0.66,
        len * 0.59,
        dx * 0.52 - k * radius * 0.323,
        len,
      )
      c.stroke()
    }
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, radius * 1.26)
    glow.addColorStop(0, tone + '3c')
    glow.addColorStop(0.67, tone + '10')
    glow.addColorStop(1, tone + '82')
    c.globalAlpha = 0.54
    c.beginPath()
    c.moveTo(-radius, radius * 0.14)
    c.bezierCurveTo(-radius, -radius * 0.94, radius, -radius * 0.94, radius, radius * 0.14)
    c.quadraticCurveTo(0, radius * 0.36, -radius, radius * 0.14)
    c.fillStyle = glow
    c.fill()
    c.stroke()
    c.restore()
  })
  c.restore()
}
