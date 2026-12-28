// The terrain is composed at the current orientation, once per biome. Each
// underwater shelf receives progressively less atmospheric scattering as it
// approaches the camera. Fine branches stay out of the 3-D triangle budget.
import { seeded } from '../loop.js'
import { TAU, sat, smooth } from './shape.js'

const { abs, sin, cos, exp, max, min, pow } = Math
let strata
const hash = (x, y) => (x & 511) | ((y & 511) << 9)
function relief() {
  const rnd = seeded(28162),
    v = new Float32Array(512 * 512)
  const grid = Float32Array.from({ length: v.length }, () => rnd() * 2 - 1)
  for (let step = 128; step >= 1; step >>= 1) {
    const amplitude = 0.42 * pow(step / 128, 0.73)
    for (let y = 0; y < 512; y++) {
      const b = y - (y % step),
        g = (y - b) / step,
        k = g * g * (3 - 2 * g)
      for (let x = 0; x < 512; x++) {
        const a = x - (x % step),
          f = (x - a) / step,
          l = f * f * (3 - 2 * f)
        const u = grid[hash(a, b)] * (1 - l) + grid[hash(a + step, b)] * l
        const w = grid[hash(a, b + step)] * (1 - l) + grid[hash(a + step, b + step)] * l
        v[y * 512 + x] += amplitude * ((1 - k) * u + k * w)
      }
    }
  }
  return v
}
function reliefAt(x, y) {
  return strata[hash(x, y)]
}

function terrain(c, w, h, zone, wide) {
  strata ??= relief()
  const image = c.createImageData(w, h),
    pixels = image.data
  const hot = zone === 2,
    gate = zone === 1
  const palettes = hot
    ? [
        [21, 27, 66],
        [21, 20, 53],
        [26, 15, 39],
        [26, 13, 27],
      ]
    : gate
      ? [
          [4, 54, 88],
          [5, 45, 76],
          [10, 32, 58],
          [12, 23, 45],
        ]
      : [
          [8, 82, 122],
          [4, 60, 93],
          [5, 44, 70],
          [10, 25, 44],
        ]
  const shapes = []
  for (let layer = 0; layer < 4; layer++) {
    const y0 = new Int32Array(w)
    const peak = wide ? 0.644 : 0.424
    const shift = 157 * layer
    const density = wide ? 0.89 : 0.685
    const cliff = wide ? 0.48 : 0.49
    for (let ix = 0; ix < w; ix++) {
      const x = ix / w,
        side = max(0, 1 - min(x, 1 - x) / cliff)
      const wall = pow(side, 1.73 + layer * 0.17) * peak
      const sharp = abs(reliefAt(ix + shift, 77 * layer + 12))
      const rough = reliefAt(ix * 2 + shift, 19 + 19 * layer)
      const rocks = reliefAt(ix * 6, 263 + layer * 62)
      const ledge = reliefAt(ix * 0.57, 127 + layer * 16)
      let y = 0.735 + layer * 0.097 - wall * (1 - layer * 0.095)
      y += density * (sharp * 0.23 + rough * 0.066 + ledge * 0.22 + rocks * 0.02) * (0.34 + 0.82 * side)
      if (hot) y -= pow(abs(rough), 2) * 0.16 + 0.12 * side
      if (gate) y -= 0.22 * side ** 2
      if (x < 0.52) y -= 0.034 * side
      y0[ix] = Math.floor(y * h)
    }
    // Widen skinny spires before adding the broken edge of the reef.
    const outline = y0.slice()
    for (let x = 0; x < w; x++) {
      let ridge = y0[x]
      for (let i = -14; i <= 14; i++)
        ridge = min(ridge, outline[Math.max(0, min(w - 1, x + i))] + abs(i) * 2.17)
      y0[x] = ridge + reliefAt(x * 4, 107 * layer - 3) * 13 + reliefAt(x * 12, 82 * layer) * 5
    }
    shapes.push(y0)
    const [red, green, blue] = palettes[layer]
    const strength = [0.54, 0.74, 0.93, 1][layer]
    for (let x = 0; x < w; x++) {
      const crest = max(0, y0[x])
      let shade = 0
      for (let y = crest; y < h; y++) {
        const i = (y * w + x) * 4
        const p = reliefAt(x + shift, y + shift),
          q = reliefAt(x * 3, y * 4 + shift)
        const u = x + shift + 14 * p + q * 4,
          v = y + shift + 8 * p + 6 * q
        const level = reliefAt(u, v)
        const slope = (level - reliefAt(u + 2, v - 3)) * 13
        const ridge = (q - reliefAt(3 * x + 2, 4 * y + shift - 2)) * 12
        const fill = sat(0.34 + slope + ridge * 0.47)
        shade = max(shade - 0.034 - fill * 0.09, p * 1.7 - q * 0.14)
        const light = max(0, fill - 0.19) * (0.58 + q + p * 0.36) * (1.13 - sat(shade))
        const top = exp(-(y - crest) / 42)
        const z = 1.031 - min(0.49, ((y - crest) / h) * 1.66)
        const material = (0.35 + layer * 0.16) * (0.62 + top * 0.52) * (light + top * 0.23)
        const warm = sat((p + 0.35 * q - 0.083) * 2.74)
        const highlight = material * (36 + layer * 16)
        const shadow = (1 - strength) * 0.43 + 0.57
        const basalt = hot && layer > 1
        const crack = basalt
          ? exp(-abs(q + p * 0.48) * 64) * 0.66 * smooth(0.58, 0.99, y / h) * smooth(0.04, 0.16, p)
          : 0
        const amount = shadow + z * 0.43 + p * 0.22 + q * 0.2
        pixels[i] = red * amount + highlight * (0.41 + warm * 0.83) * layer * 0.35 + 236 * crack
        pixels[i + 1] = green * amount + highlight * (basalt ? 0.34 : 1.03 - warm * 0.41) + 74 * crack
        pixels[i + 2] = blue * amount + highlight * (1 - warm * 0.61) + 16 * crack
        pixels[i + 3] = strength * (0.31 + 0.69 * smooth(-2, 9, y - crest)) * 255
      }
    }
  }
  if (gate) {
    // A naturally eroded limestone arch over the second hunting ground.
    for (let x = 0; x < w; x++) {
      const u = x / w
      const span = abs((u - 0.45) * 1.96)
      const curve = 0.122 + 0.32 * span ** 2.5 + reliefAt(x, 312) * 0.185 + reliefAt(x * 4, 127) * 0.046
      const limit = Math.min(h, Math.floor(h * curve))
      for (let y = 0; y < limit; y++) {
        const i = (y * w + x) * 4,
          n = reliefAt(x * 1.3, y * 1.3)
        const edge = exp(-0.017 * (limit - y))
        const k = 1 + 2 * n + 1.4 * reliefAt(x * 4, y * 3)
        const spark = smooth(0.071, 0.209, n) * (1 - smooth(0.02, 0.091, abs(reliefAt(x * 2, y * 3))))
        pixels[i] = 7 + 5 * k
        pixels[i + 1] = 17 + 13 * k + edge * 54 + spark * 41
        pixels[i + 2] = 32 + 18 * k + edge * 63 + spark * 36
        pixels[i + 3] = 248
      }
    }
  }
  c.putImageData(image, 0, 0)
  return shapes
}

// Corals grow by bifurcation with unequal children. The branching bias turns
// the young tips toward the current, just above the sediment.
function branch(c, r, x, y, length, tilt, colors, order, fan = false) {
  const count = fan ? 9 : 4
  const width = length * (fan ? 0.029 : 0.089)
  for (let j = 0; j < count; j++) {
    const q = j / (count - 1) - 0.5
    twig(
      x,
      y,
      (0.82 + 0.31 * r()) * (fan ? 0.213 : 0.31) * length,
      tilt + q * (fan ? 2.19 : 1.68),
      width,
      order,
      tilt + q * 1.52,
    )
  }
  function twig(px, py, len, a, w, rank, dir) {
    const theta = a + (r() - 0.5) * 0.45
    const nx = px + sin(theta) * len,
      ny = py - cos(theta) * len
    const k = (r() - 0.5) * 0.32 * len
    const mx = (px + nx) * 0.5 + k,
      my = (py + ny) * 0.5 + k * 0.5
    c.lineWidth = max(0.5, w)
    c.beginPath()
    c.moveTo(px, py)
    c.quadraticCurveTo(mx, my, nx, ny)
    c.strokeStyle =
      colors[min(colors.length - 1, Math.floor((1 - rank / order) * (colors.length - 1) + r() * 0.59))]
    c.stroke()
    if (w > 2) {
      c.beginPath()
      c.moveTo(px + w * 0.2, py - w * 0.11)
      c.quadraticCurveTo(mx + w * 0.17, my - w * 0.1, nx + w * 0.16, ny)
      c.lineWidth = w * 0.228
      c.strokeStyle = colors[colors.length - 1]
      c.stroke()
    }
    if (rank === 0) return
    const da = 0.227 + r() * 0.65
    const course = theta * 0.64 + dir * 0.36
    const t = fan ? 0.81 : 0.69,
      widthDecay = fan ? 0.729 : 0.684
    twig(nx, ny, len * (t + 0.12 * r()), course - da * 0.69, w * widthDecay, rank - 1, dir)
    twig(nx, ny, len * (t + 0.12 * r()), course + da * 0.69, w * widthDecay, rank - 1, dir)
    if (!fan && rank >= 2 && r() < 0.45) twig(mx, my, len * 0.64, theta + r() - 0.5, w * 0.58, rank - 2, dir)
  }
}
function shelf(c, r, x, y, s, colors) {
  const slope = 0.1 * (r() - 0.5)
  for (let j = 0; j < 5; j++) {
    const px = x + (r() - 0.5) * s * 0.71,
      py = y - j * s * 0.129,
      rad = s * (0.53 + r() * 0.46)
    const g = c.createLinearGradient(px, py - 0.2 * rad, px, py + 0.32 * rad)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    c.fillStyle = g
    c.strokeStyle = colors[0]
    c.lineWidth = s * 0.019
    c.beginPath()
    for (let i = 0; i < 73; i++) {
      const a = (i / 72) * TAU,
        f = rad * (1 + 0.09 * sin(a * 8 + j) + 0.045 * sin(a * 21) + 0.042 * r())
      c.lineTo(px + cos(a) * f, py + sin(a) * f * 0.18 + f * slope * cos(a))
    }
    c.closePath()
    c.fill()
    c.stroke()
    c.strokeStyle = '#ffdeae53'
    c.lineWidth = 0.83
    c.beginPath()
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU
      c.moveTo(px + rad * (r() - 0.5) * 0.4, py + rad * (r() - 0.5) * 0.054)
      c.lineTo(px + cos(a) * rad * 0.9, py + 0.16 * rad * sin(a))
    }
    c.stroke()
  }
}

const seaFan = ['#713c38', '#a95431', '#e47c34', '#ffb055', '#ffd281']
const violet = ['#422649', '#8c3670', '#d85b98', '#fb85b6', '#ffe0da']
const cyan = ['#244057', '#29677b', '#309c99', '#53ddc9', '#9bfff1']
const ivory = ['#473d3c', '#705048', '#a37c5c', '#cfa86d', '#ffebcf']
const flame = ['#521639', '#cb314b', '#eb4528', '#ff8154', '#ffdb7e']

export function shore(zone, wide, canvas = document.createElement('canvas')) {
  const large = 1536,
    short = 832
  const w = (canvas.width = wide ? large : short)
  const h = (canvas.height = wide ? short : large)
  const c = canvas.getContext('2d')
  const r = seeded(4917 + zone * 391)
  const shapes = terrain(c, w, h, zone, wide)
  const hot = zone === 2
  c.lineCap = c.lineJoin = 'round'
  for (const side of [0, 1]) {
    const at = (u) => Math.floor((side ? 1 - u : u) * w)
    for (let i = 0; i < 120; i++) {
      const layer = i < 47 ? 1 : i < 84 ? 2 : 3
      const x = at(0.038 + 0.411 * r())
      const y = shapes[layer][x] + short * (0.021 + r() * 0.242)
      if (y > h + 48) continue
      const a = Math.max(0, 0.054 + 0.058 * r()) * short * (0.54 + 0.167 * layer)
      const color = hot ? (i % 2 ? flame : violet) : [ivory, cyan, seaFan, violet][i % 4]
      c.globalAlpha = 0.15 + 0.116 * layer
      branch(c, r, x, y, a, r() - 0.5, color, 3)
    }
    c.globalAlpha = 0.79
    const left = side === 0
    const pos = left ? (wide ? 0.38 : 0.741) : wide ? 0.705 : 0.86
    const x = at(left ? 0.042 : 0.061)
    branch(
      c,
      r,
      x,
      pos * h,
      (left ? 0.251 : 0.175) * short,
      left ? 0.37 : -0.37,
      hot ? flame : zone === 1 ? cyan : left ? seaFan : violet,
      7,
      true,
    )
    if (wide || !left) {
      c.globalAlpha = 0.84
      branch(
        c,
        r,
        at(0.111),
        h * (wide ? 0.702 : 0.814),
        short * (wide ? 0.194 : 0.122),
        left ? 0.12 : -0.22,
        hot ? violet : ivory,
        4,
      )
    }
    for (let i = 0; i < 14; i++) {
      const x = at(0.032 + r() * 0.238)
      const y = (wide ? 0.779 : 0.842) * h + r() * h * 0.211
      const a = short * (0.045 + 0.075 * r())
      c.globalAlpha = 0.41 + 0.43 * r()
      if (i % 3 === 0)
        shelf(c, r, x, y, a, hot ? ['#ff9091', '#8b2137', '#290e26'] : ['#ffcb90', '#b66156', '#382334'])
      else branch(c, r, x, y, a, 0.75 * (r() - 0.5), hot ? flame : [ivory, cyan, seaFan, violet][i % 4], 4)
    }
  }
  c.globalAlpha = 1
  return canvas
}
