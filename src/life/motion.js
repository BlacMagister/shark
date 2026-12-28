// Each row of the pose texture holds one swimmer. Two vec4s describe the
// breathing cycle and soft tissues, then 24 affine transforms from nose to tail.
// The software renderer reads the same rows directly.
import { clamp, damp } from '../loop.js'
import { sat, smooth } from './shape.js'

export const JOINTS = 24,
  CENTER = 8,
  WIDTH = 2 + JOINTS * 3,
  ROWS = 96
const MEMORY = 64
const { sin, cos, min, max } = Math
export const isShark = (id) => id === 'Niskala' || id === 'NiskalaLite' || id === 'Bara' || id === 'Busur'
export const density = (id) => (isShark(id) || id === 'Pari' ? 5 : 7.5)

// A history in seconds keeps the delay stable at 30, 60 and 120 Hz. Yaw
// remains unwrapped, including while a model is being spun in the journal.
function start(yaw, pitch, phase, speed) {
  return {
    yaw,
    pitch,
    phase,
    speed,
    bank: 0,
    h: 0,
    time: 0,
    jaw: 0,
    attack: 0,
    last: new Float64Array(MEMORY * 3),
    initialized: false,
  }
}

export class Spines {
  constructor() {
    this.data = new Float32Array(WIDTH * ROWS * 4)
    this.state = new WeakMap()
    this.count = 0
  }
  begin() {
    this.count = 0
  }
  // Sample a landmark on the same spine that drives the mesh and its shadow.
  // Effects can attach to a moving tail or mouth without estimating an angle.
  landmark(row, station, x, y, z) {
    const i = row * WIDTH * 4 + 8 + station * 12,
      m = this.data
    return {
      x: m[i] * x + m[i + 1] * y + m[i + 2] * z + m[i + 3],
      y: m[i + 4] * x + m[i + 5] * y + m[i + 6] * z + m[i + 7],
    }
  }
  pose(actor, id, dt, options = {}) {
    if (this.count === ROWS) throw new RangeError('Too many swimmers')
    const row = this.count++,
      data = this.data,
      base = row * WIDTH * 4
    const {
      heading = 0,
      seed = 0,
      speed = 0,
      strike = 0,
      stunned = 0,
      bite = 0,
      roll = 0,
      boost = 0,
      wind = 0,
      recoil = 0,
    } = options
    const shark = isShark(id),
      ray = id === 'Pari'
    const dx = cos(heading),
      dy = sin(heading),
      depth = 0.145 + 0.245 * dy * dy
    const wantY = options.yaw ?? -Math.atan2(depth, dx)
    const wantP = options.pitch ?? Math.atan2(dy, Math.hypot(dx, depth))
    let state = this.state.get(actor)
    if (!state) {
      state = start(wantY, wantP, seed, speed)
      this.state.set(actor, state)
    }
    const s = state
    const rate = options.yaw === undefined ? 24 : 16
    const prevY = s.yaw,
      prevP = s.pitch
    s.yaw = damp(s.yaw, wantY, rate, dt)
    s.pitch = damp(s.pitch, wantP, rate, dt)
    const angular = dt > 0 ? ((s.pitch - prevP) * cos(s.yaw) + 0.42 * (s.yaw - prevY)) / dt : 0
    s.bank = damp(s.bank, clamp(angular * 0.082, -0.58, 0.58), 8.4, dt)
    s.speed = damp(s.speed, speed, 8.7, dt)
    s.jaw = damp(s.jaw, max(bite, strike * 0.96, wind * 0.47), bite > s.jaw ? 36 : 21, dt)
    s.attack = damp(s.attack, boost + strike * 0.79 + wind * 0.6, 12, dt)
    const pace = s.speed
    s.time += dt
    const heavy = id === 'Busur' || id === 'Napoleon' || id === 'Lepu'
    const beat = ray
      ? 1.85
      : shark
        ? (heavy ? 2.16 : 2.56) + min(2.1, pace) * 4.47
        : (heavy ? 3.22 : id === 'Teri' ? 5.72 : 4.36) + min(2, pace) * 4.06
    s.phase += dt * (beat + 1.25 * s.attack) * (1 - 0.82 * stunned)
    const phase = s.phase,
      breath = sin(s.time * 2.16 + seed + 0.21 * sin(phase))
    if (dt > 0 || !s.initialized) {
      s.h = (s.h + 1) % MEMORY
      s.last[3 * s.h] = s.time
      s.last[3 * s.h + 1] = s.yaw
      s.last[3 * s.h + 2] = s.pitch
      s.initialized = true
    }
    // Separate rhythms for the gill pump, the hinged jaw, fin strokes and roll.
    data[base] = phase
    data[base + 1] = 0.5 + 0.5 * breath
    data[base + 2] = 0.052 + 0.043 * breath + 0.945 * s.jaw
    data[base + 3] =
      (0.195 + 0.074 * cos(phase * 0.51)) * sin(0.77 * phase + 0.42) - 0.19 * s.attack + 0.13 * recoil
    data[base + 4] = s.bank
    data[base + 5] = s.attack
    data[base + 6] = sin(phase - 0.92)
    data[base + 7] = stunned
    const inv = density(id),
      step = 1 / inv,
      stride = shark ? 1.75 : ray ? 1.53 : 1
    let k = s.h,
      age = 0
    const duration = (shark ? 0.246 : 0.181) / (1 + 0.36 * pace)
    const strength =
      (0.78 + 0.29 * min(pace, 1.65) + 0.16 * s.attack) * (1 - 0.84 * stunned) * (ray ? 0.29 : 1)
    for (let j = 0; j < JOINTS; j++) {
      const x = (CENTER - j) * step
      const aft = sat((0.62 - x / stride) * 0.586)
      const delay = duration * aft * aft
      const then = s.time - delay
      while (age < MEMORY - 1 && s.last[k * 3] > then && s.last[((k + MEMORY - 1) % MEMORY) * 3] > 0) {
        k = (k + MEMORY - 1) % MEMORY
        age++
      }
      const a = k * 3,
        b = ((k + 1) % MEMORY) * 3
      const f = k === s.h ? 0 : sat((then - s.last[a]) / max(0.000001, s.last[b] - s.last[a]))
      const yaw = clamp(s.last[a + 1] + f * (s.last[b + 1] - s.last[a + 1]) - s.yaw, -1.28, 1.28)
      const pitch = clamp(s.last[a + 2] + f * (s.last[b + 2] - s.last[a + 2]) - s.pitch, -0.98, 0.98)
      // A quiet rigid skull, a sweeping peduncle, then a flexible counter-stroking tail.
      const wave = phase - (heavy ? 4.48 : 4.91) * aft
      const bend = strength * (0.049 + (heavy ? 0.63 : 0.768) * smooth(0.12, 0.93, aft)) * sin(wave)
      const side = s.yaw + yaw + bend + 0.31 * wind * sin(phase * 0.68) * aft
      const tilt =
        s.pitch +
        pitch +
        0.035 * sin(phase * 0.88 - 0.4) +
        (0.143 + 0.052 * s.bank) * aft * cos(wave) +
        0.16 * recoil -
        0.055 * s.jaw * (1 - smooth(0.04, 0.69, aft)) +
        0.12 * stunned * cos(phase)
      const twist =
        roll +
        s.bank * (1 - 0.47 * aft) +
        0.106 * sin(wave + 0.86) +
        0.24 * recoil +
        0.51 * stunned * sin(phase)
      const cy = cos(side),
        sy = sin(side),
        cp = cos(tilt),
        sp = sin(tilt),
        cr = cos(twist),
        sr = sin(twist)
      const o = base + 8 + j * 12
      // R_y R_z R_x. Columns are the tangent, dorsal and lateral axes.
      data[o] = cy * cp
      data[o + 1] = -cy * sp * cr + sy * sr
      data[o + 2] = cy * sp * sr + sy * cr
      data[o + 4] = sp
      data[o + 5] = cp * cr
      data[o + 6] = -cp * sr
      data[o + 8] = -sy * cp
      data[o + 9] = sy * sp * cr + cy * sr
      data[o + 10] = -sy * sp * sr + cy * cr
    }
    // Integrate the unit tangent in both directions from the centre of mass.
    // A lateral offset alone would stretch the body during a sharp change of course.
    const root = base + 8 + CENTER * 12
    data[root + 3] = data[root + 7] = data[root + 11] = 0
    for (let sign = -1; sign <= 1; sign += 2) {
      let prev = root,
        px = 0,
        py = 0,
        pz = 0
      for (let j = CENTER + sign; j >= 0 && j < JOINTS; j += sign) {
        const o = base + 8 + j * 12,
          x = (CENTER - j) * step
        const tx = data[prev] + data[o],
          ty = data[prev + 4] + data[o + 4],
          tz = data[prev + 8] + data[o + 8]
        const scale = (sign * step) / Math.sqrt(tx * tx + ty * ty + tz * tz)
        px -= tx * scale
        py -= ty * scale
        pz -= tz * scale
        data[o + 3] = px - data[o] * x
        data[o + 7] = py - data[o + 4] * x
        data[o + 11] = pz - data[o + 8] * x
        prev = o
      }
    }
    return row
  }
}
