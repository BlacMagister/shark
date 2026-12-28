import { types, paths } from './catalog.js'
import { clamp, closeLoop, contains, damp, dist, seeded, turn } from './loop.js'

export const goals = [0, 54, 94, 150, 217, 286, 363, 449, 537, 0]
const TAU = Math.PI * 2
export const sizeAt = (level) => 231 + level * 17
const fishLength = (rank, level) => {
  if (rank === 9) return 485
  if (rank > level) return sizeAt(level) * (1.18 + 0.075 * Math.min(3, rank - level - 1))
  return Math.max(
    81,
    sizeAt(level) * (0.605 - 0.198 * Math.min(1, (level - rank) * 0.42)) * (rank === 1 ? 0.73 : 1),
  )
}

// Simulation runs at 60 Hz independent of GPU frame rate. No DOM or Three imports.
export class Hunt {
  constructor(w, h, emit = () => {}, seed = Date.now()) {
    this.random = seeded(seed)
    this.emit = emit
    this.resize(w, h)
    this.status = 'sail'
    this.clock = 0
    this.started = false
    this.level = 1
    this.xp = 0
    this.score = 0
    this.eaten = 0
    this.knots = 0
    this.combo = 0
    this.comboTime = 0
    this.maxCombo = 0
    this.health = 3
    this.maxHealth = 3
    this.skills = new Set()
    this.player = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      heading: 0,
      len: sizeAt(1),
      invuln: 0,
      burst: 0,
      cool: 0,
      bite: 0,
      recoil: 0,
    }
    this.camera = { x: 0, y: 0 }
    this.trail = []
    this.fish = []
    this.serial = 0
    this.nextThreat = 5
    this.nextSchool = 1
    this.controls = { x: 0, y: 0 }
    this.firstSchool()
  }
  resize(w, h) {
    const scale = 1000 / Math.min(w, h)
    this.width = w * scale
    this.height = h * scale
  }
  get zone() {
    return Math.floor((this.level - 1) / 3)
  }
  get dashTime() {
    return this.skills.has('dash') ? 1.68 : 2.8
  }
  get threadTime() {
    return this.skills.has('trail') ? 6.8 : 4.8
  }
  get boss() {
    return this.fish.find((f) => f.rank === 9)
  }
  get speed() {
    return (323 + 7 * this.level) * (this.skills.has('swift') ? 1.18 : 1)
  }
  get xpTarget() {
    return goals[this.level]
  }

  steer(x, y) {
    const norm = Math.max(1, Math.hypot(x, y))
    this.controls.x = x / norm
    this.controls.y = y / norm
    if (x || y) this.started = true
  }
  dash() {
    const p = this.player
    if (this.status !== 'sail' || p.cool > 0 || p.recoil > 0) return false
    this.started = true
    p.cool = this.dashTime
    p.burst = 0.39
    this.emit({ type: 'dash', x: p.x, y: p.y })
    return true
  }
  choose(id) {
    if (this.status !== 'choice' || !paths[this.level]?.includes(id)) return false
    this.skills.add(id)
    if (id === 'armor') this.health = ++this.maxHealth
    this.status = 'sail'
    this.steer(0, 0)
    this.player.invuln = 2.45
    this.player.cool = 0
    this.emit({ type: 'chosen', id })
    return true
  }
  spawn(rank, x, y, heading, group = 0) {
    const f = {
      id: ++this.serial,
      rank,
      x,
      y,
      heading,
      group,
      seed: this.random() * TAU,
      len: fishLength(rank, this.level),
      speed: types[rank].speed,
      age: 0,
      stun: 0,
      mode: 'roam',
      time: 0,
      dead: false,
      alert: 0,
      angle: heading,
    }
    this.fish.push(f)
    return f
  }
  firstSchool() {
    // An inviting opening line lies in front of the shark, even on narrow phones.
    this.spawn(1, 220, 9, 3.04, 1)
    this.spawn(1, 310, 79, 3.33, 1)
    this.spawn(1, 366, -26, 3.18, 1)
    this.spawn(1, 457, 46, 3.25, 1)
    for (const [x, y, angle] of [
      [-0.31, 0.29, 0.3],
      [0.19, 0.348, 3.12],
      [-0.346, -0.19, 0.58],
      [0.25, -0.32, 2.76],
    ]) {
      const base = this.serial + 1
      for (let i = 0; i < 3; i++) {
        this.spawn(
          1,
          this.width * x + 93 * i + (this.random() - 0.5) * 41,
          this.height * y + (i % 2) * 86 - 43 + (this.random() - 0.5) * 73,
          angle + 0.18 * (this.random() - 0.5),
          base,
        )
      }
    }
    this.spawn(2, -this.width * 0.364, this.height * 0.092, 0.27).time = 4.5
  }
  stock() {
    if (this.level === 9) {
      if (!this.boss) {
        this.spawn(9, this.camera.x + this.width * 0.42, this.camera.y + this.height * 0.13, Math.PI)
        this.player.invuln = 3
      }
      // Isolate the guardian. The last few shoals disperse instead of respawning.
      return
    }
    const cam = this.camera,
      level = this.level
    const random = this.random
    let threatCount = 0,
      preyCount = 0,
      closePrey = 0
    for (const f of this.fish) {
      if (f.rank === 9) continue
      if (f.rank > level) threatCount++
      else {
        preyCount++
        if (Math.abs(f.x - cam.x) < this.width * 0.47 && Math.abs(f.y - cam.y) < this.height * 0.42)
          closePrey++
      }
    }
    const entry = (forwardChance = 0) => {
      const a = random() < forwardChance ? this.player.heading + (random() - 0.5) * 1.93 : TAU * random()
      const dx = Math.cos(a),
        dy = Math.sin(a)
      const len = 0.56 * Math.min(this.width / Math.abs(dx), this.height / Math.abs(dy))
      return [cam.x + dx * len, cam.y + dy * len, a + Math.PI + random() - 0.5]
    }
    const desired = Math.min(40, Math.round(12 + (7 * this.width * this.height) / 1e6))
    if (this.clock > this.nextSchool && (preyCount < desired || closePrey < 7) && preyCount < desired + 13) {
      const [x, y, a] = entry(0.66)
      const count = 2 + Math.floor(random() * 3)
      const rank = Math.max(1, Math.min(8, level - Math.floor(random() ** 1.5 * Math.min(level, 4))))
      const group = this.serial + 1
      for (let i = 0; i < count; i++) {
        this.spawn(
          rank,
          x + Math.sin(a) * i * 101 + (random() - 0.5) * 93,
          y - Math.cos(a) * i * 97 + (random() - 0.5) * 83,
          a,
          group,
        )
      }
      this.nextSchool = this.clock + (closePrey < 6 ? 0.5 : 1.08)
    }
    const limit = level < 3 ? 2 : level < 6 ? 3 : 4
    if (threatCount < limit && this.clock > this.nextThreat) {
      const [x, y, a] = entry(0.2)
      const rank = Math.min(8, level + 1 + Math.floor(random() * (1 + this.zone)))
      this.spawn(rank, x, y, a)
      this.nextThreat = this.clock + 2.48 + random() * 1.76
    }
  }

  movePlayer(dt) {
    const p = this.player,
      ctrl = this.controls
    for (const key of ['cool', 'invuln', 'burst', 'bite', 'recoil']) p[key] = Math.max(0, p[key] - dt)
    const input = Math.hypot(ctrl.x, ctrl.y)
    const burst = p.burst > 0
    const pace = burst ? this.speed * 2.42 : this.speed * input
    if (p.recoil <= 0) {
      if (input > 0.04) {
        const goal = turn(p.heading, Math.atan2(ctrl.y, ctrl.x), Math.PI)
        const aim = damp(p.heading, goal, burst ? 14 : 19, dt)
        p.heading = turn(p.heading, aim, dt * (burst ? 7 : 11.45))
      }
      // Strong purchase on a live stroke, then glide under water resistance.
      const response = burst ? 25 : input > 0.04 ? 13 : 5.7
      p.vx = damp(p.vx, Math.cos(p.heading) * pace, response, dt)
      p.vy = damp(p.vy, Math.sin(p.heading) * pace, response, dt)
    }
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.len = damp(p.len, sizeAt(this.level), 3, dt)
    this.camera.x = damp(this.camera.x, p.x + p.vx * 0.198, 6.4, dt)
    this.camera.y = damp(this.camera.y, p.y + p.vy * 0.198, 6.4, dt)
    this.camera.x = clamp(this.camera.x, p.x - 127, p.x + 127)
    this.camera.y = clamp(this.camera.y, p.y - 127, p.y + 127)
    const path = this.trail
    while (path.length && path[0].time < this.clock - this.threadTime) path.shift()
    if (!path.length || dist(path[path.length - 1], p) > 15) {
      path.push({ x: p.x, y: p.y, time: this.clock })
      const area = closeLoop(path)
      if (area) this.knot(area)
    }
  }
  moveFish(f, dt) {
    const p = this.player
    const dx = p.x - f.x,
      dy = p.y - f.y,
      gap = Math.hypot(dx, dy)
    const towards = Math.atan2(dy, dx)
    const prey = f.rank <= this.level && f.rank !== 9
    const boss = f.rank === 9
    const wave = f.age * 1.32 + f.seed
    f.age += dt
    f.stun = Math.max(0, f.stun - dt)
    f.time -= dt
    f.alert = 0
    f.len = damp(f.len, fishLength(f.rank, this.level), 3.4, dt)
    let speed = types[f.rank].speed
    let target = f.heading,
      turning = 1.78
    if (f.stun > 0) {
      speed = 8
      target = f.heading + 0.04 * Math.sin(wave * 8)
      f.mode = 'rest'
      f.time = 1.2
    } else if (prey) {
      // A loose shoal shares a bearing, with local separation and predator flight.
      if (f.mode !== 'roam') {
        f.mode = 'roam'
        f.angle = f.heading
      }
      let flowX = Math.cos(f.angle + 0.248 * Math.sin(wave))
      let flowY = Math.sin(f.angle + 0.248 * Math.sin(wave))
      for (const g of this.fish) {
        if (f === g || g.dead || g.rank > this.level) continue
        const sx = g.x - f.x,
          sy = g.y - f.y,
          d2 = sx * sx + sy * sy
        const spacing = 0.56 * (f.len + g.len)
        if (d2 < spacing * spacing && d2 > 0.1) {
          const force = (1.3 * (spacing / Math.sqrt(d2) - 1)) / spacing
          flowX -= sx * force
          flowY -= sy * force
        } else if (f.group && g.group === f.group && d2 < 340 ** 2) {
          flowX += sx * 0.0011
          flowY += sy * 0.0011
        }
      }
      target = Math.atan2(flowY, flowX)
      if ((this.level === 9 || gap < p.len * 0.77) && f.age > 0.37 && f.group !== 1) {
        target = towards + Math.PI + 0.34 * Math.sin(wave)
        speed *= f.rank === 3 ? 1.97 : 1.47
        turning = 3.8
      }
      if (f.rank === 2 && Math.sin(wave * 0.58) > 0.997) f.angle = f.id % 2 ? Math.PI : 0
    } else {
      const huntRange = boss ? 624 : 526
      const ready = p.invuln <= 0 && this.clock > 4.5
      if (f.mode === 'wind') {
        speed = 14
        f.alert = 1
        if (f.time <= 0) {
          f.mode = 'strike'
          f.time = boss ? 0.65 : 0.66
        }
      } else if (f.mode === 'strike') {
        speed = boss ? 477 : 393 + this.level * 16
        f.alert = 1
        if (f.time <= 0) {
          f.mode = 'rest'
          f.time = 2.2
        }
      } else if (f.mode === 'rest' && f.time > 0) {
        target = towards + Math.PI
        speed = 114
      } else if (!ready && gap < 370) {
        target = towards + Math.PI
        speed = 117
      } else if (gap < huntRange && ready && f.time <= 0) {
        f.mode = 'stalk'
        target = towards
        turning = 2.75
        speed = boss ? 108 : 147 + this.level * 9
        if (gap < 327 && Math.cos(f.heading - towards) > 0.86 && f.age > 1) {
          f.mode = 'wind'
          f.time = boss ? 0.93 : 0.79
          f.heading = target
          f.alert = 1
          this.emit({ type: 'warn', x: f.x, y: f.y })
        }
      } else {
        target = gap > huntRange ? towards + 0.36 * Math.sin(wave) : f.heading + 0.016 * Math.sin(wave)
        if (boss && gap > huntRange) speed = clamp((gap - 385) * 1.6, 160, 560)
        f.mode = 'roam'
      }
    }
    f.heading = turn(f.heading, target, turning * dt)
    f.speed = damp(f.speed, speed, 10, dt)
    f.x += Math.cos(f.heading) * f.speed * dt
    f.y += Math.sin(f.heading) * f.speed * dt
  }
  knot(area) {
    this.trail = []
    this.knots++
    const margin = this.skills.has('echo') ? 218 : 121
    let count = 0,
      stunned = 0
    for (const f of this.fish) {
      const edge = f.rank === 9 ? margin * 0.51 : f.rank <= this.level ? margin : margin * 0.31
      if (f.dead || !contains(area, f, edge + f.len * 0.185)) continue
      if (f.rank <= this.level && f.rank !== 9) {
        this.consume(f, true)
        count++
      } else {
        f.stun = f.rank === 9 ? 7 : 4.1
        f.alert = 0
        f.mode = 'rest'
        stunned++
      }
    }
    if (count >= 3 && this.health < this.maxHealth) {
      this.health++
      this.emit({ type: 'heal' })
    }
    this.emit({ type: 'knot', area, count, stunned, margin })
  }
  consume(f, inKnot = false) {
    if (f.dead) return
    f.dead = true
    this.eaten++
    this.combo = this.comboTime > 0 ? Math.min(this.combo + 1, 8) : 1
    this.maxCombo = Math.max(this.combo, this.maxCombo)
    this.comboTime = 3.35
    const gain = Math.ceil(types[f.rank].xp * (inKnot ? 1.5 : 1) * (this.skills.has('tide') ? 1.25 : 1))
    const points = gain * this.combo * 5
    this.score += points
    this.xp += gain
    if (!inKnot) this.player.bite = 0.24
    if (this.skills.has('leech') && this.eaten % 6 === 0 && this.health < this.maxHealth) {
      this.health++
      this.emit({ type: 'heal' })
    }
    this.emit({ type: 'feed', x: f.x, y: f.y, gain, points, rank: f.rank, inKnot, fish: f })
    if (f.rank === 9) {
      this.status = 'won'
      this.emit({ type: 'won' })
    }
  }
  checkLevel() {
    if (this.level >= 9 || this.xp < this.xpTarget || this.status !== 'sail') return
    this.xp -= this.xpTarget
    this.level++
    this.player.invuln = 1.75
    this.nextThreat = this.clock + 2.8
    if (this.level === 4 || this.level === 7 || this.level === 9) this.health = this.maxHealth
    if (paths[this.level]) this.status = 'choice'
    this.emit({ type: 'level', level: this.level, choices: paths[this.level] })
  }
  contact(f) {
    const p = this.player
    const edible = f.rank === 9 ? f.stun > 0 : f.rank <= this.level
    const x = f.x - p.x,
      y = f.y - p.y
    if (edible) {
      if (f.rank === 9 && f.stun > 6.55) return
      const range = p.len * (this.skills.has('jaw') ? 0.29 : 0.2) + f.len * 0.305
      const nose = p.len * 0.289
      if (
        (x - nose * Math.cos(p.heading)) ** 2 + (y - nose * Math.sin(p.heading)) ** 2 < range ** 2 ||
        x * x + y * y < (f.len * 0.24 + p.len * 0.16) ** 2
      )
        this.consume(f)
    } else if (p.invuln <= 0 && f.stun <= 0 && this.clock > 4.5 && f.age > 0.86) {
      const bite = f.len * 0.26
      const radius = f.len * 0.172 + p.len * 0.171
      if ((x + bite * Math.cos(f.heading)) ** 2 + (y + bite * Math.sin(f.heading)) ** 2 < radius ** 2) {
        this.health--
        this.combo = this.comboTime = 0
        const norm = Math.hypot(x, y) || 1
        p.vx = (-x / norm) * 422
        p.vy = (-y / norm) * 422
        p.burst = 0
        p.recoil = 0.276
        p.invuln = 2.97
        f.mode = 'rest'
        f.time = 2.4
        this.emit({ type: 'hit', rank: f.rank })
        if (this.health <= 0) {
          this.status = 'lost'
          this.emit({ type: 'lost', rank: f.rank })
        }
      }
    }
  }
  step(dt) {
    if (this.status !== 'sail' || !this.started) return
    // Render between fixed simulation ticks on high-refresh displays.
    for (const swimmer of [this.player, this.camera, ...this.fish]) {
      swimmer.oldX = swimmer.x
      swimmer.oldY = swimmer.y
    }
    this.clock += dt
    this.comboTime = Math.max(0, this.comboTime - dt)
    if (!this.comboTime) this.combo = 0
    this.movePlayer(dt)
    for (const f of this.fish) {
      if (f.dead) continue
      this.moveFish(f, dt)
      this.contact(f)
      if (this.status !== 'sail') break
    }
    const c = this.camera
    this.fish = this.fish.filter(
      (f) =>
        !f.dead &&
        (f.rank === 9 ||
          (Math.abs(f.x - c.x) < this.width * 0.77 + 160 && Math.abs(f.y - c.y) < this.height * 0.77 + 160)),
    )
    this.checkLevel()
    if (this.status === 'sail') this.stock()
  }
}
