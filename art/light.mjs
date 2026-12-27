// Precompute a seamless refracted-light density map from a sum of crossing waves.
// Runtime projection uses two moving samples. This keeps trig off the pixel path.
import { writeFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { seeded } from '../src/loop.js'

const size = 384,
  oversample = 7,
  n = size * oversample
const texture = new PNG({ width: size, height: size })
const count = new Float32Array(size ** 2)
const random = seeded(9640)
const waves = []
for (let j = 0; j < 24; j++) {
  const angle = random() * Math.PI * 2,
    k = 3 + random() ** 1.2 * 9
  const x = Math.round(Math.cos(angle) * k),
    y = Math.round(Math.sin(angle) * k)
  const w = random() * n
  const h = size * 0.058 * Math.pow(k, -0.74)
  waves.push({
    x: (x / k) * h,
    y: (y / k) * h,
    sx: Float32Array.from({ length: n }, (_, i) => Math.sin(((i * x + w) * Math.PI * 2) / n)),
    cx: Float32Array.from({ length: n }, (_, i) => Math.cos(((i * x + w) * Math.PI * 2) / n)),
    sy: Float32Array.from({ length: n }, (_, i) => Math.sin((i * y * Math.PI * 2) / n)),
    cy: Float32Array.from({ length: n }, (_, i) => Math.cos((i * y * Math.PI * 2) / n)),
  })
}
for (let y = 0; y < n; y++)
  for (let x = 0; x < n; x++) {
    let rx = x / oversample,
      ry = y / oversample
    for (const wave of waves) {
      const slope = wave.sx[x] * wave.cy[y] + wave.cx[x] * wave.sy[y]
      rx += wave.x * slope
      ry += wave.y * slope
    }
    const u = (rx + size) % size,
      v = (ry + size) % size
    const i = Math.floor(u),
      j = Math.floor(v),
      k = (i + 1) % size,
      l = (j + 1) % size
    const a = u - i,
      b = v - j
    count[i + j * size] += (1 - a) * (1 - b)
    count[k + j * size] += a * (1 - b)
    count[i + l * size] += (1 - a) * b
    count[k + l * size] += a * b
  }
for (let i = 0; i < count.length; i++) {
  const l = Math.max(0, count[i] / oversample ** 2 - 0.38)
  texture.data.fill(Math.min(255, l * 67), 4 * i, 4 * i + 3)
  texture.data[4 * i + 3] = 255
}
writeFileSync('public/sea/refraction.png', PNG.sync.write(texture, { colorType: 0 }))
