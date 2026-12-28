import { Sculpt, rgb, mix, tint, TAU, smooth, add } from './shape.js'
import { seeded } from '../loop.js'

const { cos, sin, pow, max } = Math

// Each colony has a basalt base. Latitude rings stay irregular at every
// scale, with darker growth low on the rock and lime deposits on the ridges.
function boulder(m, r, center, w, h, d, base, cap) {
  const rings = []
  const [x, y, z] = center
  const noise = r() * TAU
  for (let j = 0; j <= 10; j++) {
    const u = j / 10,
      t = 0.001 + (Math.PI - 0.002) * u
    const ring = [],
      height = -cos(t)
    for (let i = 0; i < 19; i++) {
      const a = (i * TAU) / 19
      const k = pow(sin(t), 0.67) * (0.94 + 0.13 * sin(5 * a + u + noise) + 0.18 * r())
      const c = tint(
        mix(base, cap, smooth(0.39, 1.04, u + 0.12 * sin(a * 3.0) + 0.15 * r())),
        0.67 + r() * 0.53,
      )
      ring.push(
        m.put(
          [x + w * k * cos(a), y + h * (height + 0.066 * k * sin(3 * a) + 0.092 * r()), z + d * k * sin(a)],
          c,
        ),
      )
    }
    rings.push(ring)
  }
  m.stitch(rings)
}

// Short, stepped shelves with a folded, scalloped growing edge.
function plates(m, r, position, radius, base, top) {
  const rings = []
  for (const [f, h, w] of [
    [0.01, -0.14, 0.25],
    [0.58, -0.12, 0.43],
    [0.98, 0.01, 0.72],
    [1, 0.043, 1],
    [0.955, 0.066, 0.9],
    [0.78, 0.028, 0.31],
    [0.49, -0.009, 0.26],
    [0.001, -0.013, 0.09],
  ]) {
    const row = []
    for (let j = 0; j < 26; j++) {
      const a = (j / 26) * TAU
      const u = f * radius * (1 + 0.075 * cos(5 * a) + 0.036 * sin(11 * a))
      const ridge = 0.061 * cos(4 * a) + 0.035 * sin(9 * a)
      const p = add(position, [cos(a) * u, h * radius + u * (ridge + sin(a) * 0.21), sin(a) * u * 0.76])
      row.push(m.put(p, tint(mix(base, top, w), 0.9 + r() * 0.17), w > 0.9 ? 0.136 : 0.014))
    }
    rings.push(row)
  }
  m.stitch(rings)
}

function coral(m, r, start, scale, base, tip, fan) {
  function twig(p, angle, azimuth, len, width, depth) {
    const a = angle + 0.25 * (r() - 0.5),
      d = fan ? 0.24 : 1
    const q = add(p, [sin(a) * len, cos(a) * len, azimuth * len * d])
    const mid = add(p, [
      len * 0.54 * sin(angle) + len * 0.143 * (r() - 0.5),
      len * 0.51 * cos(angle),
      azimuth * 0.47 * len * d,
    ])
    const end = depth <= 0
    const f = Math.max(0, 1 - depth * (fan ? 0.195 : 0.32))
    const c = mix(base, tip, f * 0.68)
    m.cord(
      [p, mid, q],
      [width, width * (0.76 + r() * 0.32), width * (end ? 0.58 : 0.77)],
      (t, s) => tint(mix(c, tip, end ? t ** 3 * 0.8 : 0), 0.83 + s * 0.23),
      (t) => (end ? t * t * 0.35 : 0),
      fan ? 0.86 : 0.32,
      fan ? 4 : 5,
    )
    if (end) return
    const change = fan ? 0.29 : 0.44
    const swing = (r() - 0.5) * 0.56
    for (let i = 0; i < 2; i++) {
      const next = (i === 1 ? 1 : -1) * (change + 0.245 * r()) + 0.74 * a + swing
      twig(
        q,
        next,
        azimuth * 0.5 + (r() - 0.5) * 1.12,
        len * (0.62 + 0.27 * r()),
        width * (0.58 + 0.23 * r()),
        depth - 1,
      )
    }
    if (depth > 1 && r() < 0.28)
      twig(mid, a * 0.6 + 1.08 * (r() - 0.5), r() - 0.5, len * 0.5, width * 0.56, depth - 2)
  }
  const count = fan ? 3 : 5
  for (let i = 0; i < count; i++) {
    twig(
      start,
      (i / (count - 1) - 0.5) * 1.94,
      r() - 0.5,
      scale * (0.31 + r() * 0.117),
      scale * (fan ? 0.016 : 0.046),
      fan ? 6 : 3,
    )
  }
}

function sponge(m, r, start, radius, h, base, tip, glow) {
  const rings = [],
    skew = r() - 0.5
  for (const [f, w, l] of [
    [0, 1, 0],
    [0.48, 0.95, 0.13],
    [0.88, 0.82, 0.33],
    [0.986, 1, 0.69],
    [1, 0.97, 1],
    [1, 0.69, 0.91],
    [0.953, 0.61, 0.52],
    [0.66, 0.48, 0.013],
    [0.52, 0.001, 0],
  ]) {
    const row = []
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12
      const d = radius * w * (1 + 0.077 * cos(a * 5))
      const p = add(start, [cos(a) * d + skew * h * f, h * f + d * 0.11 * sin(a * 3), sin(a) * d])
      row.push(m.put(p, mix(tint(base, 0.7 + r() * 0.42), tip, l), l * glow, f * 0.11))
    }
    rings.push(row)
  }
  m.stitch(rings)
}

function kelp(m, r, start, length, width, color) {
  for (let k = 0; k < 7; k++) {
    const angle = r() * TAU,
      h = length * (0.48 + r() * 0.57)
    const rows = []
    for (let i = 0; i <= 10; i++) {
      const u = i * 0.1,
        v = sin(3.14 * u) ** 0.7 * width
      const s = angle + u * 2.16
      const reach = h * (0.32 * cos(3.67 * u + angle) + 0.3) * u
      const root = add(start, [cos(angle) * reach, u * h, sin(angle) * reach])
      rows.push(
        [-1, 0, 1].map((j) =>
          m.put(
            add(root, [j * v * cos(s), v * (j === 0 ? 0.5 : 0), j * v * sin(s)]),
            tint(color, (j === 0 ? 0.72 : 0.49) + u * 0.59),
            u * 0.11,
            u * 1.45,
          ),
        ),
      )
    }
    m.stitch(rows, false, false)
  }
}

export function buildReef(id) {
  const m = new Sculpt(id)
  const hot = id === 'Palung',
    r = seeded(hot ? 497102 : 3752)
  const base = rgb(hot ? '1c1731' : '12263e'),
    cap = rgb(hot ? '623953' : '467070')
  boulder(m, r, [0.02, 0.055, 0], 1.41, 0.976, 0.876, base, cap)
  boulder(m, r, [-0.49, 0.47, -0.194], 0.616, 0.948, 0.69, base, cap)
  for (let j = 0; j < 14; j++) {
    const a = (j / 14) * TAU
    boulder(
      m,
      r,
      [1.08 * cos(a), 0.29 + 0.28 * r(), 0.69 * sin(a)],
      0.304 + r() * 0.239,
      0.22 + r() * 0.29,
      0.18 + 0.19 * r(),
      base,
      cap,
    )
  }
  const colors = hot ? ['cc3b58', '765391', '1a988e', '622a55'] : ['d76847', 'd2aa6a', '8f4d97', '429ea8']
  for (let i = 0; i < 16; i++) {
    const a = i * 0.42
    const p = [1.09 * cos(a), 0.61 + 0.31 * r(), 0.58 * sin(a)]
    plates(m, r, p, 0.22 + r() * 0.37, rgb(colors[i % 4]), rgb(hot ? 'ffbc70' : 'ffd489'))
  }
  coral(
    m,
    r,
    [-0.427, 1.19, -0.076],
    1.28,
    rgb(hot ? '5b1b49' : '923936'),
    rgb(hot ? 'ff645f' : 'ffad4b'),
    true,
  )
  coral(
    m,
    r,
    [0.521, 0.855, 0.074],
    0.975,
    rgb(hot ? '773066' : '8e483c'),
    rgb(hot ? 'ff8a90' : 'fdd984'),
    false,
  )
  coral(m, r, [0.132, 0.717, 0.528], 0.67, rgb('4a2d74'), rgb(hot ? 'f87aff' : 'fd81b9'), false)
  kelp(m, r, [-0.921, 0.727, 0.06], 1.07, 0.088, rgb(hot ? '5374bd' : '27958b'))
  kelp(m, r, [0.841, 0.524, 0.37], 0.86, 0.055, rgb(hot ? '644296' : '448676'))
  for (let i = 0; i < 23; i++) {
    const x = (r() - 0.5) * 2.11,
      z = 0.78 - 0.23 * x * x + r() * 0.122
    const p = [x, 0.58 + 0.19 * r(), z]
    sponge(
      m,
      r,
      p,
      0.053 + 0.07 * r(),
      (0.28 + 0.387 * r()) * (hot ? 1.45 : 1),
      rgb(hot ? '4f204d' : i % 2 ? '6953a9' : '2f8a94'),
      rgb(hot ? 'ff7b32' : i % 2 ? 'ff9f97' : '7bffe4'),
      hot ? 1.5 : 0.44,
    )
  }
  return m.finish()
}
