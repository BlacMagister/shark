import { seeded } from '../loop.js'
import { TAU, sat } from './shape.js'

// A periodic field of wave slopes, refracted light and turbulence. No samples
// are read from disk. Bilinear splatting conserves light as rays concentrate.
export function waveField(size = 256) {
  const rng = seeded(9640),
    n = size * 2,
    mask = size - 1
  const count = new Float32Array(size * size)
  const net = new Uint8Array(count.length * 4)
  const slopes = new Float32Array(n * 4)
  const X = new Float32Array(n * n),
    Y = new Float32Array(n * n)
  for (let j = 0; j < 19; j++) {
    const a = rng() * TAU,
      k = 3 + rng() ** 1.2 * 8
    const x = Math.round(Math.cos(a) * k),
      y = Math.round(Math.sin(a) * k)
    const t = rng() * TAU,
      h = (size * 0.068 * k ** -0.74) / k
    for (let i = 0; i < n; i++) {
      slopes[i * 4] = Math.sin((i * x * TAU) / n + t)
      slopes[i * 4 + 1] = Math.cos((i * x * TAU) / n + t)
      slopes[i * 4 + 2] = Math.sin((i * y * TAU) / n)
      slopes[i * 4 + 3] = Math.cos((i * y * TAU) / n)
    }
    for (let v = 0; v < n; v++) {
      const sy = slopes[v * 4 + 2],
        cy = slopes[v * 4 + 3]
      for (let u = 0, i = v * n; u < n; u++, i++) {
        const slope = (slopes[u * 4] * cy + slopes[u * 4 + 1] * sy) * h
        X[i] += x * slope
        Y[i] += y * slope
      }
    }
  }
  for (let i = 0; i < X.length; i++) {
    const x = X[i] + (i % n) * 0.5,
      y = Y[i] + ((i / n) | 0) * 0.5
    const u = Math.floor(x),
      v = Math.floor(y),
      f = x - u,
      g = y - v
    const a = u & mask,
      b = (u + 1) & mask,
      c = (v & mask) * size,
      d = ((v + 1) & mask) * size
    count[a + c] += (1 - f) * (1 - g)
    count[b + c] += f * (1 - g)
    count[a + d] += (1 - f) * g
    count[b + d] += f * g
  }
  for (let i = 0; i < count.length; i++) net[i * 4] = 255 * sat((count[i] * 0.25 - 0.38) * 0.28)
  for (let j = 1; j < 4; j++) {
    const noise = new Float32Array(count.length)
    for (let w = j === 3 ? 16 : 4; w <= size; w *= 2) {
      const scale = w / size
      const a = (w / (j === 3 ? 16 : 4)) ** -0.56 * 0.68
      const grid = Float32Array.from({ length: w * w }, () => rng() - 0.5)
      for (let i = 0; i < count.length; i++) {
        const u = (i % size) * scale,
          v = ((i / size) | 0) * scale
        const x = u | 0,
          y = v | 0,
          p = (x + 1) % w,
          q = (y + 1) % w
        let f = u - x,
          g = v - y
        f = f * f * (3 - 2 * f)
        g = g * g * (3 - 2 * g)
        noise[i] +=
          a *
          ((1 - g) * (grid[x + w * y] * (1 - f) + grid[p + w * y] * f) +
            g * (grid[x + w * q] * (1 - f) + grid[p + w * q] * f))
      }
    }
    for (let i = 0; i < count.length; i++) net[i * 4 + j] = 255 * sat(noise[i] + 0.5)
  }
  return { net, size }
}
