import { types } from './catalog.js'
import { damp, seeded } from './loop.js'
import { Horizon } from './life/horizon.js'
import { Spines } from './life/motion.js'
import { smooth, sat } from './life/shape.js'

export function composition(view, t, mode, index) {
  const inspect = mode === 'journal' || mode === 'skins'
  const wide = view.wide
  const cx = wide ? 0.182 : -0.032,
    cy = wide ? 0.022 : 0.008
  const id = types[index].id
  const showOther = mode === 'journal' && index > 0
  const large = wide ? Math.min(view.sx * 0.557, view.sy * 1.207) : Math.min(view.sx * 0.934, view.sy * 0.543)
  const tall = id === 'Lepu' || id === 'Kepe' || id === 'Botana' || id === 'Napoleon'
  const length = inspect
    ? wide
      ? Math.min(view.sx * 0.485, view.sy * (tall ? 0.615 : 0.898))
      : Math.min(view.sx * 0.688, view.sy * (tall ? 0.34 : 0.585))
    : large
  const x = (inspect ? (wide ? -0.195 : 0) : cx) * view.sx + Math.sin(t * 0.55) * 0.223
  const y = (inspect ? (wide ? -0.047 : 0.092) : cy) * view.sy + Math.cos(t * 0.86) * 0.194

  return { inspect, id, showOther, length, x, y }
}

function visitors() {
  // Keep the upper third clear for the wordmark on short phone displays.
  return [
    [-1, 0.465, 0.128, 'Teri'],
    [1, 0.372, -0.139, 'Botana'],
    [1, 0.451, 0.163, 'Kepe'],
    [-1, 0.31, -0.197, 'Kepe'],
    [-1, 0.419, -0.278, 'Botana'],
    [1, 0.458, -0.232, 'Teri'],
    [1, 0.353, 0.135, 'Botana'],
    [-1, 0.426, 0.179, 'Kepe'],
    [-1, 0.419, 0.099, 'Teri'],
    [-1, 0.34, -0.231, 'Teri'],
    [1, 0.306, -0.18, 'Teri'],
    [1, 0.468, -0.08, 'Teri'],
  ].map(([side, x, y, id], i) => ({
    side,
    x,
    y,
    id,
    speed: 0.23 + 0.021 * (i % 4),
    phase: i * 1.85,
    len: (id === 'Teri' ? 0.335 : 0.572) + 0.074 * Math.cos(i * 5),
  }))
}

const { sin, cos, abs, PI } = Math
const sample = (v, old, f) => (old === undefined ? v : old + (v - old) * f)
const wrap = (x) => x - Math.floor(x)

// A shared director for the WebGL and software paths. All positions below
// are in world space, with the shorter edge spanning ten units.
export class School {
  constructor(view) {
    this.view = view
    this.rig = new Spines()
    this.horizon = new Horizon()
    this.gallery = types.map(() => ({}))
    this.peers = visitors()
    this.rays = [{}, {}, {}]
    this.catches = []
    this.minnows = shoal()
    this.entrance = 0
    this.t = 0
    this.react = 0
    this.tilt = 0
    this.dive = 0
    this.flash = 0
  }
  event(e) {
    if (e.type === 'feed' && e.fish) this.catches.push({ fish: e.fish, time: 0, knot: e.inKnot })
    if (e.type === 'level' || e.type === 'knot') this.shine = 1
  }
  pose(actor, id, x, y, z, size, opts, mark = 0, growth = 0) {
    const row = this.rig.pose(actor, id, this.dt, opts)
    this.view.swimmer(id, x, y, z, size, row, mark, growth)
    return row
  }
  greet(y) {
    this.react = 1
    this.tilt = (0.5 - y / this.view.h) * 0.92
  }
  frame(dt, { run = null, mode, index = 0, drag = 0, lean = 0, halt = false, reduced = false }) {
    this.rig.begin()
    this.horizon.prepare(run, this.view.wide)
    if (this.active !== run) {
      this.catches.length = 0
      this.shine = 0
      this.dive = run && !run.started && run.clock === 0 && !reduced && this.last === 0 ? 1 : 0
      this.active = run
    }
    this.dt = halt ? 0 : dt
    this.t += this.dt
    this.shine = Math.max(0, this.shine - this.dt * 1.4)
    this.flash = this.shine * 0.235
    this.dive = Math.max(0, this.dive - this.dt * (run?.started ? 10 : 1.94))
    this.react = Math.max(0, this.react - this.dt * 1.23)
    this.decorate(run, mode)
    if (run) this.live(run)
    else this.lounge(mode, index, drag, lean)
  }
  lounge(mode, index, drag, lean) {
    const t = this.t
    const { inspect, id, showOther, length, x, y } = composition(this.view, t, mode, index)
    const actor = showOther ? index : 0
    if (this.last !== actor || this.inspect !== inspect) {
      this.entrance = this.last === undefined ? 0 : 1
      this.last = actor
      this.inspect = inspect
      this.gallery[actor] = {}
    }
    this.entrance = damp(this.entrance, 0, 7.4, this.dt)
    const idle = 0.57 * sin(0.754 * t) + 0.43 * sin(0.427 * t + 0.18)
    const swim = sin(2.29 * t)
    const arc = sin(this.react * PI) ** 2
    const look = arc * sin(PI * this.react * 1.5)
    this.flash = arc * 0.104
    this.pose(
      this.gallery[actor],
      showOther ? id : 'Niskala',
      x + 0.46 * this.entrance - 0.26 * look,
      y + 0.038 * swim + this.tilt * arc,
      0,
      length * (1 - 0.15 * this.entrance + 0.047 * arc),
      {
        yaw:
          -PI +
          0.412 +
          0.49 * arc +
          0.17 * idle +
          0.038 * sin(2 * t) -
          this.entrance * 0.39 +
          (inspect ? drag : 0),
        pitch: 0.074 + this.tilt * arc + (inspect ? lean : 0) + 0.076 * sin(0.91 * t) + 0.018 * cos(1.4 * t),
        roll: -0.18 + 0.34 * look + 0.145 * sin(0.79 * t + 0.5) + 0.065 * swim,
        speed: 0.16 + 0.93 * arc + 0.093 * sin(1.067 * t) + this.entrance * 0.73,
        bite: showOther ? 0 : Math.max(0.591 * arc, smooth(0.8, 1, cos(0.86 * t - 2.32)) * 0.319),
        seed: 1.32,
      },
      0,
      0.21,
    )
  }
  live(run) {
    const t = this.t,
      { player: p, camera: c, level } = run
    const a = run.interpolation ?? 1
    const x = sample(p.x, p.oldX, a),
      y = sample(p.y, p.oldY, a)
    const cx = sample(c.x, c.oldX, a),
      cy = sample(c.y, c.oldY, a)
    const speed = Math.hypot(p.vx, p.vy) / run.speed
    const boost = smooth(0, 0.096, p.burst)
    const surge = sin(((0.24 - p.bite) * PI) / 0.24)
    const coast = 1 - sat(speed)
    const bob = sin(t * 1.92) * coast
    const vx = cos(p.heading),
      vy = sin(p.heading)
    const mx = x + p.len * 0.36 * vx,
      my = y + p.len * 0.36 * vy
    let ready = 0
    for (const f of run.fish) {
      const fx = sample(f.x, f.oldX, a),
        fy = sample(f.y, f.oldY, a)
      const px = (fx - cx) * 0.01,
        py = (fy - cy) * 0.01
      const size = f.len * 0.01
      if (abs(px) > this.view.sx * 0.5 + size * 0.77 || abs(py) > this.view.sy * 0.5 + size * 0.72) continue
      const danger = f.rank > level || f.rank === 9
      if (!danger || f.stun > 0) {
        const gap = Math.hypot(mx - fx, my - fy) - 0.29 * f.len
        if ((fx - x) * vx + (fy - y) * vy > 0)
          ready = Math.max(ready, smooth(p.len * 0.51, p.len * 0.13, gap))
      }
      const wind = f.mode === 'wind' ? 1 - sat(f.time / 0.94) : 0
      const strike = f.mode === 'strike' ? 1 : 0
      const stunned = smooth(0, 0.39, f.stun)
      const mark = f.stun > 0 ? 0.93 : danger ? (f.alert ? -1 : -0.33) : 0
      const tilt = f.seed + t * 1.45
      const drift = (run.started ? 0.012 : 0.06) * sin(tilt)
      this.pose(
        f,
        types[f.rank].id,
        px - 0.09 * wind * cos(f.heading),
        py + drift - 0.09 * wind * sin(f.heading),
        -0.105 - 0.013 * (f.id % 4),
        size,
        {
          heading: f.heading + 0.053 * sin(tilt * 0.72),
          speed: f.speed / 178,
          seed: f.seed,
          wind,
          strike,
          stunned,
          roll: 0.094 * cos(tilt),
          bite: strike,
        },
        mark,
      )
    }
    // Dive away from the title camera in a single continuous banking motion.
    // Any steering input immediately takes priority over the entrance.
    const intro = smooth(0, 1, this.dive)
    const turnIn = sin(intro * PI)
    const fx = x + p.len * 0.034 * surge * vx
    const fy = y + p.len * 0.034 * surge * vy + bob * 6.6
    const length = p.len + (Math.min(935, this.view.sy * 106) - p.len) * intro
    const heading = p.heading + bob * 0.04
    this.flash +=
      p.recoil > 0
        ? -0.56 * (p.recoil / 0.276)
        : p.invuln > 0
          ? 0.09 + 0.064 * sin(t * 22)
          : boost * 0.175 + surge * 0.083
    const row = this.pose(
      p,
      'Niskala',
      (fx - cx) * 0.01,
      (fy - cy) * 0.01 + turnIn * 0.44,
      0.16,
      length * 0.01,
      {
        heading,
        speed: speed + 0.74 * turnIn,
        boost,
        bite: Math.max(ready * 0.67, surge),
        yaw: this.dive > 0 ? -0.15 - 2.57 * intro : undefined,
        pitch: this.dive > 0 ? 0.08 * intro - 0.31 * turnIn : undefined,
        recoil: sat(p.recoil / 0.276),
        roll: coast * 0.116 * cos(t * 1.48) + 0.51 * turnIn,
      },
      0,
      (level - 1) * 0.125,
    )
    const tail = this.rig.landmark(row, 15, -1.4, 0.102, 0)
    const mouth = this.rig.landmark(row, 2, 1.19, -0.131, 0)
    this.tail = { x: fx + (tail.x * length) / 3.42, y: fy + (tail.y * length) / 3.42 }
    const targetX = fx + (mouth.x * length) / 3.42,
      targetY = fy + (mouth.y * length) / 3.42
    for (let i = this.catches.length - 1; i >= 0; i--) {
      const catchup = this.catches[i],
        f = catchup.fish
      catchup.time += this.dt
      const u = sat(catchup.time / (catchup.knot ? 0.41 : 0.205))
      if (u >= 1) {
        this.catches.splice(i, 1)
        continue
      }
      const pull = smooth(0, 1, u)
      const orbit = catchup.knot ? sin(PI * u) * 95 : 0
      const fx = f.x + (targetX - f.x) * pull + cos(f.seed + u * 4) * orbit
      const fy = f.y + (targetY - f.y) * pull + sin(f.seed + u * 4) * orbit
      this.pose(
        f,
        types[f.rank].id,
        (fx - cx) * 0.01,
        (fy - cy) * 0.01,
        0.19,
        f.len * 0.01 * (1 - 0.997 * pull),
        {
          heading: f.heading + u * 1.14,
          speed: 1.33,
          roll: u * 2.86,
          seed: f.seed,
        },
        u * 0.61,
      )
    }
  }
  decorate(run, mode) {
    const { sx, sy, simple } = this.view,
      t = this.t
    const c = run?.camera || { x: 0, y: 0 }
    if (run) {
      if (!simple && run.zone < 2) {
        const x = (wrap(t * 0.022 - c.x * 0.000035 + 0.041) - 0.5) * sx * 2.36
        if (abs(x) < sx * 0.98) {
          const y = sy * (0.19 + 0.067 * cos(t * 0.24 + c.y * 0.001))
          this.pose(this.rays[0], 'Pari', x, y, -10, 2.38, { yaw: -0.29, pitch: 0.14, roll: -0.49 })
          this.pose(this.rays[1], 'Pari', x - 1.9, y + 0.61, -11, 1.57, {
            yaw: -0.26,
            pitch: 0.07,
            roll: -0.53,
            seed: 0.94,
          })
        }
      }
      return
    }
    if (mode !== 'home') return
    for (let i = 0; i < this.peers.length; i++) {
      const v = this.peers[i]
      if (simple && i > 7) break
      const orbit = t * v.speed + v.phase
      const x = v.side * (v.x + 0.071 * sin(orbit)) * sx
      const y = (v.y + sin(orbit * 2.1) * 0.018) * sy
      const turn = v.side * cos(orbit)
      const yaw = -PI * 0.5 + 1.34 * Math.tanh(turn * 3.3)
      this.pose(v, v.id, x, y, -0.8, v.len, {
        yaw,
        pitch: 0.138 * cos(orbit * 2.1),
        roll: 0.09,
        speed: 0.46,
        seed: i,
      })
    }
    const x = (wrap(t * 0.029 + 0.173) - 0.5) * sx * 1.64
    this.pose(this.rays[2], 'Pari', x, sy * (-0.172 + 0.026 * cos(t * 0.32)), -6, 2.63, {
      yaw: -0.19,
      pitch: 0.08,
      roll: -0.72,
    })
  }
}
function shoal() {
  const random = seeded(179)
  return Array.from({ length: 61 }, (_, i) => {
    const direction = i % 2 ? 1 : -1
    const f = random(),
      centre = direction > 0 ? 0.03 : -0.33
    return {
      direction,
      bias: centre + 0.326 * f,
      speed: direction * (0.022 + 0.003 * random()),
      seed: f * 3 + random() * 0.7,
      scale: 0.186 + random() * 0.234,
      y: (random() - 0.5) * 0.068 * (0.44 + f) + 0.04 * Math.cos(f * 3),
    }
  })
}
