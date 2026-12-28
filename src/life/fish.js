import { seeded, clamp } from '../loop.js'
import {
  Sculpt,
  add,
  basis,
  rotated,
  hull,
  outer,
  spline,
  at,
  rgb,
  tint,
  smooth,
  sat,
  mix,
  TAU,
} from './shape.js'
import { foils, sharkBody, species } from './anatomy.js'

const { PI, sin, cos, abs, min, max } = Math
const sides = [-1, 1]
const deep = rgb('112441'),
  slate = rgb('29577c'),
  blue = rgb('4080a1'),
  light = rgb('8cbccc')
const ivory = rgb('edf5ed'),
  gold = rgb('ffbd54'),
  ink = rgb('071323')
export const lengths = {
  Niskala: 3.42,
  NiskalaLite: 3.42,
  Bara: 3.42,
  Busur: 4.21,
  Teri: 2,
  Kepe: 1.79,
  Botana: 1.8,
  Cakalang: 2.07,
  Lepu: 1.84,
  Napoleon: 1.86,
  Barakuda: 2.16,
  Pari: 2.94,
  Kawanan: 2,
}

function eye(m, profile, x, y, r, iris, hd) {
  for (const side of sides) {
    const center = [x, y, side * (outer(profile, x, y) - r * 0.055)]
    const frame = basis([0.39, 0.055, side])
    const lens = (d, rad, thick, c, e, dx = 0, dy = 0) => {
      const p = add(center, rotated(frame, [dx * r, dy * r, d * r]))
      m.orb(p, [rad * r, rad * r, thick * r], c, e, 1, hd ? 18 : 9, hd ? 9 : 5, frame)
    }
    if (hd) {
      lens(-0.18, 1.28, 0.36, rgb('183446'), 0)
      lens(0.04, 1.03, 0.38, rgb('050f22'), 0)
    }
    lens(hd ? 0.13 : 0, hd ? 0.82 : 1, 0.39, iris, 0.48)
    lens(0.31, hd ? 0.6 : 0.7, 0.31, rgb('030916'), 0, 0.065 * side, 0.045)
    lens(0.56, 0.18, 0.09, rgb('eeffff'), 0.88, 0.26 * side, 0.32)
    if (hd) lens(0.54, 0.069, 0.065, rgb('a8eeff'), 0.6, 0.025 * side, 0.46)
  }
}
function pigment(x, a, enemy) {
  const y = sin(a)
  const line =
    -0.265 +
    0.036 * sin(13 * x + 0.7) +
    0.045 * sin(5 * x) +
    0.017 * sin(19 * x - 2) +
    0.12 * smooth(0.92, 1.5, x)
  let c = mix(blue, deep, smooth(-0.24, 0.96, y))
  c = mix(c, slate, 0.24 + 0.12 * cos(x * 17 + 2 * y))
  c = mix(c, light, 0.55 * (1 - smooth(0.02, 0.32, abs(line - y))))
  c = mix(ivory, c, smooth(line - 0.065, line + 0.065, y))
  c = tint(c, 0.86 + 0.14 * smooth(-0.95, -0.1, y))
  if (enemy) {
    c = mix(c, rgb('632f47'), 0.38)
    c = mix(c, rgb('201d33'), 0.62 * smooth(0.25, 0.1, abs(sin(14 * x + 2 * y))) * smooth(-0.2, 0.32, y))
  }
  return c
}

function head(m, profile, hd, enemy) {
  const top = [],
    bottom = [],
    slit = []
  const n = hd ? 30 : 12
  for (const row of profile) {
    const [x, hi, lo] = row
    const lip = -0.057 - 0.081 * sin(sat((x - 0.883) / 0.49) * PI * 0.67) + 0.007 * cos((x - 0.88) * 16)
    let a0 = Math.asin(clamp((lip - (hi + lo) * 0.5) / max(0.0001, (hi - lo) * 0.5), -0.998, 0.96))
    if (x < 0.85) a0 = max(-0.5, a0)
    if (x > 1.405) a0 = -1.56
    const f = sat((x - 0.845) / 0.52)
    const opening = 0.079 * sin(f * PI * 0.79) * smooth(1.353, 1.198, x)
    const upper = [],
      lower = []
    const mandible = x > 0.845 && x < 1.405
    for (let j = 0; j <= n; j++) {
      const a = a0 + ((PI - 2 * a0) * j) / n
      upper.push(m.put(hull(row, a), pigment(x, a, enemy)))
      const b = PI - a0 + ((PI + 2 * a0) * j) / n
      const pos = hull(row, b)
      let c = pigment(x, b, enemy)
      if (mandible) {
        c = mix(c, rgb('c3adb0'), 0.55 * smooth(0.35, 0.5, abs(j / n - 0.5)))
        pos[0] -= 0.017 * f
        pos[1] -= opening * (0.6 + 0.4 * abs((2 * j) / n - 1))
        pos[2] *= 1 - 0.025 * f
      }
      if (x < 1.405) lower.push(m.put(pos, c, 0, mandible ? 0.63 : 0))
    }
    top.push(upper)
    if (x < 1.405) bottom.push(lower)
    if (x >= 0.8 && x < 1.405) {
      const [, h, w] = hull(row, a0)
      slit.push([x, h, w, opening, f])
    }
  }
  m.stitch(top, false, false)
  m.stitch(bottom, false, false)
  // Cup the inner palate and the lower gums around the opening. They follow
  // opposite lips, so the snout stays still while the mandible drops.
  for (const lower of [false, true]) {
    const rows = slit.map(([x, h, w, g, f]) => {
      const row = []
      for (let j = 0; j <= 10; j++) {
        const u = j * 0.2 - 1,
          ridge = 1 - u * u
        const pos = lower
          ? [x - 0.014 * f, h - g - 0.005 - 0.026 * ridge, w * u * (0.991 - 0.025 * f)]
          : [x, h + 0.009 + 0.044 * ridge, w * u]
        const c = lower ? mix(rgb('341626'), rgb('743246'), f * ridge) : rgb('260f1d')
        row.push(m.put(pos, c, 0, lower ? 0.63 : 0))
      }
      return row
    })
    m.stitch(rows, lower, false)
  }
  for (const side of sides) {
    const mouth = slit.map(([x, h, w, g, f]) => {
      const fold = smooth(0.88, 1.38, x)
      const inset = w * side * (0.977 - 0.69 * fold)
      return [
        m.put([x, h + 0.006, w * side * 0.995], rgb('270f21')),
        m.put([x - 0.136 * fold, h + 0.003, inset], rgb('100c18')),
        m.put([x - 0.157 * fold, h - g, inset], rgb('220f21'), 0, 0.63),
        m.put([x - 0.014 * f, h - g - 0.006, w * side * (0.991 - 0.024 * f)], rgb('602436'), 0, 0.63),
      ]
    })
    m.stitch(mouth, side === 1, false)
    for (let j = 0; j < (hd ? 11 : 7); j++) {
      const x = 0.918 + j * (hd ? 0.0365 : 0.058)
      const [, h, w, g, f] = at(slit, x)
      if (g < 0.008) continue
      const width = (hd ? 0.014 : 0.021) + 0.003 * f
      for (const upper of [true, false]) {
        const zone = upper ? 0 : 0.63,
          dx = upper ? 0 : -0.014
        const height = upper ? h + 0.002 : h - g - 0.001
        const a = m.put([x + dx - width, height, (w + 0.006 + width * 0.53) * side], ivory, 0.17, zone)
        const b = m.put([x + dx + width, height, (w + 0.006 - width * 0.53) * side], ivory, 0.17, zone)
        const c = m.put(
          [x - (upper ? 0.009 : 0.018), h - g * (upper ? 0.56 : 0.66), (w + 0.008) * side],
          rgb('f2f3e7'),
          0.09,
          zone,
        )
        m.face(side > 0 !== upper ? [a, b, c] : [a, c, b])
      }
    }
    m.orb(
      [1.397, -0.003, side * (outer(profile, 1.397, -0.003) - 0.003)],
      [0.023, 0.009, 0.01],
      rgb('172e3f'),
      0,
      0,
      8,
      4,
      basis([0.48, 0.08, side]),
    )
  }
  eye(m, profile, 1.112, 0.063, hd ? 0.055 : 0.067, enemy ? rgb('ff6944') : gold, hd)
  for (const s of sides)
    for (let i = 0; i < 5; i++) {
      const pts = [],
        radii = [],
        count = hd ? 10 : 5
      for (let j = 0; j <= count; j++) {
        const f = j / count,
          x = 0.789 - 0.062 * i + 0.023 * sin(PI * f) - 0.04 * f + 0.011 * (i - 2) * f
        const h = 0.11 - 0.014 * i - (0.271 - 0.013 * i) * f
        pts.push([x, h, s * outer(profile, x, h)])
        radii.push(0.001 + 0.0125 * sin(PI * f) ** 0.73)
      }
      m.cord(pts, radii, rgb('0b192b'), 0, 0.48, hd ? 7 : 4)
      if (hd)
        m.cord(
          pts.map(([x, y, z]) => [x - 0.01, y, z + s * 0.003]),
          radii.map((r) => r * 0.42),
          rgb('6998a8'),
          0,
          0.48,
          5,
        )
    }
}
function lights(m, profile, hd, enemy) {
  const r = seeded(1102)
  const target = enemy ? rgb('ff8957') : rgb('6affff')
  for (const side of sides) {
    const spot = (x, a, radius, glow, stretch) => {
      const shape = [],
        n = hd ? 10 : 6
      for (let k = 0; k < n; k++) {
        const angle = (k * TAU) / n
        const station = at(profile, x + radius * stretch * cos(angle))
        const [px, y, z] = hull(station, a + (sin(angle) * radius * 2) / (station[1] - station[2]), 0.0036)
        shape.push(m.put([px, y, z * side], target, glow))
      }
      m.face(side > 0 ? shape : shape.reverse())
    }
    for (let i = 0; i < (hd ? 15 : 9); i++) {
      const x = -1.22 + i * (hd ? 0.117 : 0.197)
      const line = 0.105 + 0.089 * sin(4 * x) + 0.044 * sin(10 * x)
      spot(x, line, 0.008 + 0.011 * smooth(-1.36, -0.31, x), 1, 1.17 + 0.23 * sin(16 * x))
      if (hd) {
        for (let j = 0; j < 4; j++) {
          spot(
            x + (r() - 0.5) * 0.092,
            0.37 + j * 0.23 + 0.07 * sin(x * 14) + (r() - 0.5) * 0.16,
            (0.005 + 0.008 * r()) * (0.8 + 0.27 * sin(8 * x)),
            0.31 + 0.6 * r(),
            1.28,
          )
        }
        spot(x + 0.044, line - 0.14, 0.004 + 0.005 * r(), 0.53, 1.5)
      }
    }
    if (hd)
      for (let i = 0; i < 24; i++) spot(0.525 + r() * 0.68, 0.49 + r() * 0.72, 0.004 + r() * 0.005, 0.57, 1.4)
  }
}
function shark(id) {
  const m = new Sculpt(id)
  const hd = id === 'Niskala',
    enemy = id === 'Busur' || id === 'Bara'
  const profile = spline(sharkBody, hd ? 5 : 2)
  head(m, profile, hd, enemy)
  lights(m, profile, hd, enemy)
  const pale = enemy ? rgb('ff724e') : rgb('57fff7')
  const paint = (f, s) => {
    let c = mix(slate, deep, 0.14 + 0.9 * f)
    if (enemy) c = mix(c, rgb('51233e'), 0.54)
    const rim = smooth(0.82, 0.99, f),
      edge = smooth(0.89, 1, s) * smooth(0.14, 0.85, f)
    return [mix(c, pale, 0.65 * (rim + edge * 0.82)), 0.75 * rim + 0.43 * edge]
  }
  const wing = (f, s, t) => {
    const [c, e] = paint(f, s)
    return [t < 0 ? mix(c, light, 0.56 * (1 - f)) : c, e]
  }
  foils.forEach((points, i) => {
    for (const sign of i > 4 ? sides : [0]) {
      m.fin(
        points,
        sign ? wing : paint,
        sign,
        hd ? 3 : 1,
        hd ? ([1, 2, 6].includes(i) ? 10 : 16) : 7,
        sign ? 0.27 : i >= 3 ? 0.86 : 0.1,
      )
    }
  })
  if (id === 'Busur') {
    for (let k = 0; k < m.xyz.length; k += 3) {
      const x = m.xyz[k],
        y = m.xyz[k + 1]
      const f = smooth(-1.26, -1.89, x) * smooth(0.036, 0.379, y)
      m.xyz[k] -= 0.79 * f
      m.xyz[k + 1] += 0.446 * f
      const c = m.pigment
      if (c[k] > c[k + 1] * 1.24 && c[k + 1] > 0.17) {
        c[k] = 1
        c[k + 1] = 0.792
        c[k + 2] = 0.29
        m.uv[(k / 3) * 2] = 0.94
      } else if (c[k] < 0.48) {
        c[k] = c[k + 2] * 0.44
        c[k + 1] *= 0.53
        c[k + 2] *= 0.87
      }
    }
    for (let j = 0; j < 6; j++) {
      const x = 0.43 - 0.169 * j,
        y = at(profile, x)[1] - 0.032
      for (const s of sides)
        m.fin(
          [
            [x, x - 0.18, y, 0.051, 0.028],
            [x - 0.084, x - 0.247, y + 0.119, 0.144, 0.025],
            [x - 0.46, x - 0.479, y + 0.214 + 0.042 * j, 0.266, 0.001],
          ],
          (f) => [mix(deep, gold, smooth(0.3, 0.81, f)), 0.91 * f],
          s,
          2,
          7,
          0.27,
        )
    }
  }
  return m.finish()
}

function fish(id) {
  const m = new Sculpt(id)
  const spec = species[id]
  const { height: h, width: w, pinch, nose } = spec
  const [top, flank, belly, fin, accent] = [spec.top, spec.flank, spec.belly, spec.fin, spec.accent].map(rgb)
  const tall = ['Kepe', 'Botana', 'Lepu', 'Napoleon'].includes(id)
  const low = id === 'Teri',
    barb = id === 'Barakuda',
    bump = id === 'Napoleon',
    lion = id === 'Lepu'
  const high = bump ? 0.115 : 0
  const profile = spline(
    [
      [-0.79, 0.59 * pinch, -0.59 * pinch, 0.026],
      [-0.68, pinch, -pinch, 0.18 * w],
      [-0.49, 0.54 * h, -0.49 * h, 0.382 * w],
      [-0.19, 0.865 * h, -0.874 * h, 0.76 * w],
      [0.204, h, -h, w],
      [0.446, 0.942 * h + high, -0.856 * h, 0.91 * w],
      [nose * 0.743, 0.682 * h + high * 0.75, -0.649 * h, 0.715 * w],
      [nose * 0.91, 0.196 * h, -0.433 * h, 0.427 * w],
      [nose, 0.004 * h, -0.164 * h, 0.131 * w],
      [nose * 1.015, -0.068 * h, -0.073 * h, 0.006],
    ],
    low ? 2 : tall || barb ? 4 : 3,
  )
  const segments = low ? 14 : tall ? 24 : 16
  m.stitch(
    profile.map((row) => {
      const ring = []
      for (let j = 0; j < segments; j++) {
        const a = (j * TAU) / segments,
          p = sin(a),
          x = row[0]
        let c = mix(mix(flank, top, smooth(-0.05, 0.93, p)), belly, smooth(-0.1, -0.91, p))
        let glow = 0
        if (low) {
          glow = 0.63 * smooth(0.3, 0.06, abs(p - 0.09 * sin(4.5 * x)))
          c = mix(c, accent, glow * 1.5)
          c = mix(c, rgb('ffe58f'), 0.89 * smooth(0.13, 0.033, abs(p + 0.39)))
        } else if (id === 'Kepe') {
          const k = x - 0.118 * p + 0.093 * sin(p * 3.3)
          c = mix(c, rgb('281f36'), smooth(0.102, 0.048, abs(k - 0.63)))
          const d = min(abs(k + 0.219), abs(k - 0.211))
          c = mix(mix(c, rgb('813423'), smooth(0.13, 0.074, d)), ivory, smooth(0.096, 0.042, d))
        } else if (id === 'Botana') {
          const j = 0.22 + 0.35 * cos(3.8 * x)
          const dark = max(
            smooth(0.212, 0.065, abs(p - j)),
            smooth(0.23, 0.114, abs(p + 0.02)) * smooth(0.43, -0.45, x),
          )
          c = mix(mix(c, rgb('080e2e'), dark), fin, smooth(-0.46, -0.641, x))
        } else if (id === 'Cakalang') {
          const d = abs(sin(p * 14 + 0.21 * sin(5 * x)))
          c = mix(c, top, 0.79 * smooth(-0.18, -0.33, p) * smooth(0.68, 0.12, x) * smooth(0.68, 0.12, d))
          c = mix(c, gold, smooth(0.16, 0.028, abs(p - 0.04)) * 0.6)
        } else if (lion) {
          c = mix(c, accent, smooth(0.57, 0.124, abs(sin(16 * x - 1.61 * p + 0.45 * cos(p * 4 + 3 * x)))))
        } else if (bump) {
          c = mix(c, rgb('d4fb66'), 0.58 * smooth(0.41, 0.08, abs(sin(27 * x + sin(8 * p)))))
          c = mix(
            c,
            rgb('255676'),
            smooth(0.12, 0.054, abs(p - 0.18 - 0.21 * cos(5 * x))) * smooth(0.2, 0.65, x),
          )
        } else if (barb) {
          c = mix(
            c,
            rgb('251730'),
            smooth(0.92, 0.14, abs(sin(17 * x - abs(1.6 * p)))) *
              smooth(-0.4, 0.32, p) *
              smooth(0.61, 0.27, x),
          )
          c = mix(c, rgb('fd977a'), smooth(0.11, 0.028, abs(p + 0.37)))
        }
        ring.push(m.put(hull(row, a), c, glow))
      }
      return ring
    }),
  )
  eye(m, profile, ...spec.eye, barb ? rgb('ff512e') : gold, false)
  function scale(f) {
    let c = mix(top, fin, smooth(-0.3, 0.52, f))
    c = mix(c, accent, 0.83 * smooth(0.76, 1, f))
    if (lion) c = mix(c, accent, smooth(0.68, 0.29, abs(sin(f * 13))))
    return [c, 0.21 * f]
  }
  function dorsal(f, s) {
    const c = mix(mix(top, flank, 0.35 * s), fin, smooth(0.23, 0.81, f))
    return [mix(c, accent, smooth(0.87, 1, f) * 0.63), 0.18 * f]
  }
  for (const s of sides) {
    const fork = tall
      ? [
          [-0.612, -0.948, -s * 0.024, 0, 0.04],
          [-0.683, -0.97, s * 0.125, 0, 0.025],
          [-0.841, -0.95, s * 0.237, 0, 0.02],
          [-0.909, -0.922, s * 0.253, 0, 0.001],
        ]
      : [
          [-0.636, -0.85, -s * 0.014, 0, 0.025],
          [-0.72, -0.916, s * 0.103, 0, 0.022],
          [-0.896, -0.986, s * 0.254, 0, 0.014],
          [-1.064, -1.067, s * 0.362, 0, 0.0005],
        ]
    m.fin(fork, scale, 0, low ? 1 : 2, 8, 0.86)
    if (lion)
      for (let i = 0; i < 6; i++) {
        const f = i / 5,
          span = 0.33 + f * 0.27
        m.fin(
          [
            [0.394, 0.186, -0.03, w * 0.54, 0.045],
            [0.22 - f * 0.36, 0.098 - f * 0.41, -0.09 - f * 0.24, span * 0.77, 0.018],
            [0.095 - f * 0.71, 0.082 - f * 0.71, -0.19 - f * 0.43, span, 0.002],
          ],
          scale,
          s,
          2,
          6,
          0.27,
        )
      }
    else
      m.fin(
        [
          [0.461, 0.114, -0.039, 0.77 * w, 0.062],
          [0.219, -0.093, -0.098, w * 1.31, 0.035],
          [-0.209, -0.233, -0.203, tall ? 0.337 : 0.29, 0.001],
        ],
        scale,
        s,
        low ? 1 : 2,
        7,
        0.27,
      )
    m.fin(
      [
        [0.09, -0.256, -h * 0.59, w * 0.39, 0.041],
        [-0.128, -0.307, -h, 0.84 * w, 0.023],
        [-0.341, -0.373, -h * 1.19, w, 0.001],
      ],
      dorsal,
      s,
      1,
      6,
      0.27,
    )
    if (!low) {
      const gills = [],
        radii = [],
        lip = []
      for (let j = 0; j < 8; j++) {
        const f = j / 7,
          x = 0.397 - 0.059 * sin(f * PI) + 0.112 * f,
          y = (0.458 - f * 1.05) * h
        gills.push([x, y, s * outer(profile, x, y)])
        radii.push(0.004 + sin(f * PI) * 0.009)
      }
      for (let j = 0; j < 6; j++) {
        const f = j / 5,
          x = nose * (0.793 + 0.209 * f),
          y = -h * (0.166 + 0.077 * sin(f * 2.6) - 0.098 * f)
        lip.push([x, y, s * outer(profile, x, y)])
      }
      m.cord(gills, radii, mix(top, ink, 0.36), 0, 0.48, 5)
      m.cord(lip, [0.003, 0.014, 0.012, 0.011, 0.009, 0.005], ink, 0, 0.63, 6)
    }
  }
  if (lion) {
    for (let j = 0; j < 10; j++) {
      const x = 0.52 - 0.096 * j,
        y = at(profile, x)[1] - 0.074,
        reach = 0.55 - 0.026 * j
      m.fin(
        [
          [x, x - 0.12, y, 0, 0.025],
          [x - 0.111, x - 0.223, y + reach * 0.49, 0, 0.018],
          [x - 0.298, x - 0.306, y + reach, 0, 0.002],
        ],
        scale,
        0,
        3,
        7,
        0.1,
      )
    }
    for (const s of sides)
      m.cord(
        [
          [0.616, 0.121, 0.1 * s],
          [0.571, 0.32, 0.147 * s],
          [0.633, 0.49, 0.13 * s],
        ],
        [0.045, 0.024, 0.001],
        accent,
        0.21,
        0.1,
        5,
      )
  } else if (tall) {
    m.fin(
      [
        [0.671, -0.517, 0.38 * h, 0, 0.083],
        [0.434, -0.612, h * 0.945, 0, 0.049],
        [-0.034, -0.653, h * 1.241, 0, 0.019],
        [-0.377, -0.413, h * 1.36, 0, 0.002],
      ],
      dorsal,
      0,
      2,
      10,
      0.1,
    )
  } else {
    m.fin(
      [
        [0.428, -0.272, 0.62 * h, 0, 0.048],
        [0.134, -0.167, 1.089 * h, 0, 0.032],
        [-0.128, -0.154, h + (low ? 0.127 : 0.184), 0, 0.001],
      ],
      dorsal,
      0,
      2,
      7,
      0.1,
    )
  }
  m.fin(
    [
      [0.02, -0.55, -h * 0.47, 0, 0.038],
      [-0.159, -0.61, -h * 0.991, 0, 0.029],
      [-0.587, -0.606, -h * (tall ? 1.36 : 1.26), 0, 0.001],
    ],
    dorsal,
    0,
    low ? 1 : 2,
    7,
    0.1,
  )
  if (barb || id === 'Cakalang')
    for (let j = 0; j < 5; j++)
      for (const s of sides) {
        const x = -0.113 * j,
          y = at(profile, x)[s === 1 ? 1 : 2]
        m.fin(
          [
            [x, x - 0.17, y * 0.78, 0, 0.024],
            [x - 0.169, x - 0.18, y + s * (0.107 - 0.011 * j), 0, 0.001],
          ],
          scale,
          0,
          2,
          6,
          0.1,
        )
      }
  return m.finish()
}

function manta() {
  const m = new Sculpt('Pari')
  const profile = spline(
    [
      [-0.85, 0.01, -0.01, 0.033],
      [-0.39, 0.117, -0.096, 0.183],
      [0.027, 0.212, -0.168, 0.315],
      [0.37, 0.15, -0.135, 0.354],
      [0.58, 0.023, -0.023, 0.261],
    ],
    4,
  )
  m.stitch(
    profile.map((row) =>
      Array.from({ length: 20 }, (_, i) =>
        m.put(hull(row, (i * TAU) / 20), mix(ivory, deep, smooth(-0.24, 0.043, sin((i * TAU) / 20)))),
      ),
    ),
  )
  eye(m, profile, 0.451, 0.049, 0.049, light, false)
  for (const s of sides) {
    m.cord(
      [
        [0.29, 0.019, 0.285 * s],
        [0.54, 0.031, 0.32 * s],
        [0.74, 0.051, 0.281 * s],
        [0.92, 0.105, 0.243 * s],
      ],
      [0.08, 0.098, 0.072, 0.009],
      deep,
      0,
      0,
      8,
    )
    m.fin(
      [
        [0.45, -0.48, 0, 0.12, 0.159],
        [0.373, -0.543, 0.034, 0.363, 0.107],
        [0.198, -0.452, 0.078, 0.789, 0.057],
        [-0.092, -0.523, 0.11, 1.23, 0.028],
        [-0.436, -0.588, 0.237, 1.506, 0.014],
        [-0.649, -0.658, 0.325, 1.67, 0.001],
      ],
      (f, s, t) => [
        t > 0
          ? mix(mix(deep, slate, 0.45 * f), ivory, smooth(0.18, 0.46, f) * smooth(0.57, 0.94, s) * 0.65)
          : light,
        0,
      ],
      s,
      4,
      14,
      0.27,
    )
  }
  m.cord(
    [
      [-0.592, 0.035, 0],
      [-0.991, 0.012, 0],
      [-1.38, -0.116, 0],
      [-2.04, -0.18, 0.043],
    ],
    [0.072, 0.032, 0.019, 0.004],
    slate,
  )
  return m.finish()
}
function distant() {
  const m = new Sculpt('Kawanan')
  const profile = [
    [-0.71, 0.067, -0.067, 0.039],
    [-0.36, 0.18, -0.18, 0.09],
    [0.27, 0.232, -0.228, 0.132],
    [0.681, 0.147, -0.132, 0.11],
    [0.919, 0.008, -0.009, 0.01],
  ]
  m.stitch(profile.map((row) => Array.from({ length: 6 }, (_, i) => m.put(hull(row, (i * TAU) / 6), slate))))
  for (const s of sides)
    m.fin(
      [
        [-0.551, -0.84, -0.031 * s, 0, 0.024],
        [-1.045, -1.055, 0.332 * s, 0, 0.001],
      ],
      () => [slate, 0],
      0,
      1,
      4,
      0.86,
    )
  m.fin(
    [
      [0.268, -0.234, 0.127, 0, 0.029],
      [-0.092, -0.098, 0.374, 0, 0.001],
    ],
    () => [slate, 0],
    0,
    1,
    4,
    0.1,
  )
  return m.finish()
}
export function buildFish(id) {
  if (id === 'Kawanan') return distant()
  if (id === 'Pari') return manta()
  if (species[id]) return fish(id)
  if (['Niskala', 'NiskalaLite', 'Busur', 'Bara'].includes(id)) return shark(id)
  throw new RangeError('Unknown swimmer ' + id)
}
