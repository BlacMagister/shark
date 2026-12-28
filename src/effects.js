import { clamp, dist } from './loop.js'
import { skins } from './catalog.js'

const TWO = Math.PI * 2
const progress = (v, cap = 1) => clamp(v / cap, 0, 1)
const danger = '#ff795f'

export class Current {
  constructor(canvas) {
    this.canvas = canvas
    this.c = canvas.getContext('2d')
    this.resize()
    this.reset()
  }
  resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 2)
    this.w = innerWidth
    this.h = innerHeight
    this.scale = Math.min(this.w, this.h) / 1000
    this.canvas.width = Math.round(this.w * this.dpr)
    this.canvas.height = Math.round(this.h * this.dpr)
    this.c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
  }
  reset() {
    this.air = []
    this.pulse = 0
    this.scatter = 0
    this.particles = []
    this.wakes = []
    this.labels = []
    this.vignette = 0
    this.c.clearRect(0, 0, this.w, this.h)
  }
  event(ev) {
    switch (ev.type) {
      case 'feed':
        this.splash(ev.x, ev.y, 11, '#ffeda4')
        this.labels.push({ ...ev, life: 1 })
        break
      case 'level':
      case 'heal':
      case 'chosen':
        this.pulse = 1
        break
      case 'hit':
        this.vignette = 0.92
        break
      case 'dash':
        this.splash(ev.x, ev.y, 21, '#74ffff')
        break
      case 'knot': {
        this.startVortex(ev)
        for (let i = 0; i < ev.area.length; i += 3) {
          const p = ev.area[i]
          this.splash(p.x, p.y, 2, '#9ffffa')
        }
      }
    }
  }
  splash(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TWO,
        speed = 42 + Math.random() * 129
      this.particles.push({
        x,
        y,
        dx: speed * Math.cos(a),
        dy: speed * Math.sin(a),
        size: Math.random() * 4.2 + 0.74,
        color,
        life: 0.66 + Math.random() * 0.33,
      })
    }
    if (this.particles.length > 295) this.particles.splice(0, this.particles.length - 295)
  }
  xy(p) {
    return [(p.x - this.cam.x) * this.scale + this.w * 0.5, (this.cam.y - p.y) * this.scale + this.h * 0.5]
  }
  // Two interwoven strands taper toward the oldest portion of a swimmer's path.
  thread(run, color, tip) {
    const c = this.c,
      s = this.scale,
      p = run.player,
      path = run.trail
    const rate = p.burst > 0 ? 1.95 : 1
    let end = path.length - 1
    while (end > 1 && dist(p, path[end]) < p.len * 0.34) end--
    if (end < 2) return
    c.save()
    c.lineJoin = c.lineCap = 'round'
    c.globalCompositeOperation = 'lighter'
    const line = (side, thickness, shade, opacity) => {
      c.beginPath()
      for (let i = 0; i <= end; i++) {
        const a = path[i],
          b = path[i + 1] || p
        const [x, y] = this.xy(a)
        const f = Math.sin(a.time * 8 - run.clock * 4)
        const v = (side * f * 7) / (dist(a, b) || 1)
        c.lineTo(x + v * s * (b.y - a.y), y + v * s * (b.x - a.x))
      }
      if (tip && dist(tip, path[end]) < p.len * 0.52) {
        const [x, y] = this.xy(tip),
          [ax, ay] = this.xy(path[end])
        c.quadraticCurveTo((ax + x) * 0.5, (ay + y) * 0.5 + side * 4, x, y)
      }
      c.lineWidth = Math.max(0.9, thickness * s * rate)
      c.strokeStyle = shade
      c.globalAlpha = opacity
      c.stroke()
    }
    line(0, 28, color, 0.096)
    line(0, 13, color, 0.168)
    line(1, 4.6, color, 0.68)
    line(-1, 2.7, '#caffff', 0.56)
    for (let j = 1; j < end; j += 4) {
      const [x, y] = this.xy(path[j])
      const age = (run.clock - path[j].time) / run.threadTime
      const wave = Math.cos(22 * j - run.clock * 4)
      c.beginPath()
      c.arc(x, y + wave * 4, 1 + Math.sin(j + 6 * run.clock) * 0.68, 0, TWO)
      c.fillStyle = '#d0ffff'
      c.globalAlpha = 0.6 * (1 - age)
      c.fill()
    }
    c.restore()
  }
  startVortex({ area, margin }) {
    let x = 0,
      y = 0,
      spin = 0
    for (let i = 0; i < area.length; i++) {
      const p = area[i],
        q = area[(i + 1) % area.length]
      x += p.x
      y += p.y
      spin += (p.x - area[0].x) * (q.y - area[0].y) - (q.x - area[0].x) * (p.y - area[0].y)
    }
    const center = { x: x / area.length, y: y / area.length }
    const radius = area.reduce((sum, p) => sum + dist(center, p), 0) / area.length
    this.wakes.push({ path: area, center, radius, life: 1, margin, sign: spin > 0 ? -1 : 1 })
  }
  whirlpool(wake) {
    const { life, center, sign } = wake,
      c = this.c
    const age = 1 - life
    const [cx, cy] = this.xy(center)
    const reach = (wake.radius + wake.margin) * this.scale
    const radius = (wake.radius * this.scale + 16 * age) * life ** 0.42
    c.save()
    c.translate(cx, cy)
    c.globalCompositeOperation = 'lighter'
    c.lineJoin = c.lineCap = 'round'
    // Preserve the actual captured outline before the strands spiral inward.
    c.beginPath()
    for (const p of wake.path) c.lineTo((p.x - center.x) * this.scale, (center.y - p.y) * this.scale)
    c.closePath()
    c.globalAlpha = life ** 3 * 0.68
    c.lineWidth = 1.7
    c.strokeStyle = '#acfef4'
    c.stroke()
    c.globalAlpha = life ** 2 * 0.084
    c.lineWidth = wake.margin * this.scale * 1.7
    c.strokeStyle = '#28dbc0'
    c.stroke()
    c.globalAlpha = life ** 2 * 0.38
    c.lineWidth = 1.16
    c.strokeStyle = '#ffd476'
    c.beginPath()
    c.arc(0, 0, reach * (0.7 + 0.31 * progress(age, 0.36)), 0, TWO)
    c.stroke()
    c.rotate(sign * (age * 5.95 + 0.093))
    for (let j = 0; j < 3; j++) {
      c.rotate(TWO / 3)
      c.beginPath()
      for (let i = 0; i <= 36; i++) {
        const u = i / 36
        const r = radius * (0.18 + u * (0.99 - 0.26 * age))
        const a = sign * (1 - u) * (2.72 + 2.1 * age)
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      c.globalAlpha = life * 0.178
      c.strokeStyle = '#07ead3'
      c.lineWidth = 6.8 * life
      c.stroke()
      c.globalAlpha = life * 0.82
      c.strokeStyle = j === 2 ? '#ffdf8f' : '#acfff8'
      c.lineWidth = 1.26 * life + 0.66
      c.stroke()
      c.beginPath()
      c.arc(radius * (1.17 - 0.26 * age), 0, 1.16 + 1.43 * life, 0, TWO)
      c.fillStyle = '#fff3c0'
      c.fill()
    }
    c.restore()
  }
  marker(run, f) {
    const c = this.c,
      s = this.scale
    const boss = f.rank === 9,
      stun = f.stun > 0
    let [x, y] = this.xy(f)
    const h = f.len * s * (f.rank === 2 || f.rank === 3 || f.rank === 5 || f.rank === 6 ? 0.34 : 0.25)
    const accent = stun ? '#7fffea' : boss ? '#ffdc89' : danger
    const outside = x < -15 || x > this.w + 15 || y < -10 || y > this.h + 10
    if (outside && !boss) return
    c.save()
    if (f.alert && !stun) {
      const vx = Math.cos(f.heading),
        vy = -Math.sin(f.heading)
      c.strokeStyle = danger
      c.lineWidth = 2
      c.globalAlpha = 0.73
      c.lineDashOffset = -(run.clock * 68) % 12
      c.setLineDash([5, 7])
      c.beginPath()
      c.moveTo(x + vx * f.len * s * 0.38, y + vy * f.len * s * 0.38)
      c.lineTo(x + vx * 336 * s, y + vy * 336 * s)
      c.stroke()
      c.setLineDash([])
      c.globalAlpha = 1
    }
    if (stun && !outside) {
      const fraction = progress(f.stun, boss ? 7 : 4.1)
      const radius = f.len * s * 0.51
      c.lineWidth = 1.8
      c.strokeStyle = accent
      c.globalAlpha = 0.75
      c.beginPath()
      c.arc(x, y, radius, -TWO * 0.25, TWO * (fraction - 0.25))
      c.stroke()
      c.fillStyle = '#d9fff4'
      for (let i = 0; i < 3; i++) {
        const k = run.clock * 3.6 + (TWO * i) / 3
        const a = x + Math.cos(k) * radius * 0.41,
          b = y - h + Math.sin(k) * 5
        c.beginPath()
        c.arc(a, b, 2.29 + Math.sin(k), 0, TWO)
        c.fill()
      }
      c.globalAlpha = 1
    }
    if (outside) {
      const angle = Math.atan2(y - this.h * 0.5, x - this.w * 0.5)
      x = clamp(x, 34, this.w - 34)
      y = clamp(y, 97, this.h - 119)
      c.translate(x, y)
      c.rotate(angle)
      c.fillStyle = accent
      c.beginPath()
      c.moveTo(18, 0)
      c.lineTo(0, -11)
      c.lineTo(3, 0)
      c.lineTo(0, 11)
      c.fill()
      c.restore()
      return
    }
    const text = stun ? (boss ? 'GIGIT!' : 'Terhenti') : boss ? 'SANG BUSUR' : 'Lv. ' + f.rank
    c.font = '800 11px system-ui, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const w = Math.max(48, c.measureText(text).width + 24)
    c.translate(clamp(x, w * 0.5 + 4, this.w - w * 0.5 - 4), clamp(y - h - 15, 75, this.h - 22))
    if (f.alert && !stun) {
      const pulse = 1 + 0.058 * Math.cos(run.clock * 22)
      c.scale(pulse, pulse)
    }
    c.fillStyle = stun ? '#053942dd' : boss ? '#33152dd9' : '#471222dc'
    c.strokeStyle = accent
    c.lineWidth = 1.25
    c.beginPath()
    if (c.roundRect) c.roundRect(-w / 2, -10, w, 20, 8)
    else c.rect(-w / 2, -10, w, 20)
    c.fill()
    c.stroke()
    c.fillStyle = accent
    c.beginPath()
    c.moveTo(-5, 10)
    c.lineTo(0, 15)
    c.lineTo(5, 10)
    c.fill()
    c.fillStyle = '#fff'
    c.fillText(text, stun || boss ? 0 : 5, 0.6)
    if (!stun && !boss) {
      c.fillStyle = accent
      c.font = '800 13px system-ui, sans-serif'
      c.fillText('!', -w * 0.5 + 8, 0.2)
    }
    c.restore()
  }
  // A ribbon of bubbles is emitted at the actual tail joint. Each air pocket
  // keeps a little momentum and then rises independently of its parent.
  foam(dt, run, tip, tint) {
    const p = run.player
    const c = this.c
    const speed = Math.hypot(p.vx, p.vy) / run.speed
    this.scatter += dt * (p.burst > 0 ? 103 : 15) * Math.min(1, speed)
    const len = p.len * this.scale
    while (this.scatter >= 1 && tip) {
      this.scatter--
      const spread = p.burst > 0 ? 53 : 16
      const a = Math.random() * TWO
      const f = Math.random()
      this.air.push({
        x: tip.x + Math.cos(a) * spread * f,
        y: tip.y + Math.sin(a) * spread * f,
        dx: -p.vx * 0.117 + Math.cos(a) * 43,
        dy: -p.vy * 0.117 + Math.sin(a) * 57,
        radius: (0.85 + Math.random() ** 1.6 * 3.88) * (p.burst > 0 ? 1 : 0.61),
        life: 0.73 + 0.27 * f,
      })
    }
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.lineWidth = 0.87
    c.strokeStyle = tint
    c.fillStyle = '#dcffff'
    for (const bubble of this.air) {
      bubble.x += dt * bubble.dx
      bubble.y += dt * bubble.dy
      bubble.dy += dt * 107
      bubble.life -= dt * 1.15
      if (bubble.life <= 0) continue
      const [x, y] = this.xy(bubble)
      const radius = bubble.radius * (0.38 + 0.73 * bubble.life)
      c.globalAlpha = bubble.life * 0.48
      c.beginPath()
      c.arc(x, y, radius, 0, TWO)
      c.stroke()
      c.beginPath()
      c.arc(x + radius * 0.36, y - radius * 0.48, Math.min(0.91, radius * 0.33), 0, TWO)
      c.fill()
    }
    this.air = this.air.filter((b) => b.life > 0)
    if (p.burst > 0) {
      const [x, y] = this.xy(p)
      c.translate(x, y)
      c.rotate(-p.heading)
      const force = Math.sin(Math.PI * progress(p.burst, 0.39)) ** 0.6
      c.lineCap = 'round'
      for (let j = 0; j < 12; j++) {
        const u = (0.73 * j + run.clock * 2.35) % 1
        const side = j % 2 ? 1 : -1
        const gap = len * side * (0.151 + 0.164 * Math.sin(j * 2.25) ** 2)
        const pos = len * (0.245 - 1.18 * u)
        c.globalAlpha = force * (1 - u) * 0.68
        c.strokeStyle = j % 3 ? tint : '#ebffff'
        c.lineWidth = 0.71 + 1.32 * (1 - u)
        c.beginPath()
        c.moveTo(pos, gap)
        c.quadraticCurveTo(pos - len * 0.21, gap * 1.27, pos - len * 0.424, gap * 1.07)
        c.stroke()
      }
    }
    c.restore()
  }
  bloom(dt, x, y, length, color) {
    this.pulse = Math.max(0, this.pulse - dt * 1.04)
    if (this.pulse <= 0) return
    const c = this.c,
      age = 1 - this.pulse
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.translate(x, y)
    c.rotate(age * 0.57)
    for (let j = 0; j < 2; j++) {
      const r = length * (0.36 + 0.84 * (1 - this.pulse ** 2)) * (1 - 0.31 * j)
      c.globalAlpha = this.pulse * 0.56
      c.lineWidth = 1.26 + this.pulse
      c.strokeStyle = j ? '#ffda8e' : color
      c.beginPath()
      c.arc(0, 0, r, 0, TWO)
      c.stroke()
      for (let i = 0; i < 13; i++) {
        c.rotate(TWO / 13)
        const a = r * (0.86 + 0.17 * Math.cos(i * 5.6 + age * 3.7))
        c.fillStyle = j ? color : '#ffe7a2'
        const w = this.pulse * (2 + 0.83 * Math.cos(i * 8))
        c.beginPath()
        c.moveTo(-w, a)
        c.lineTo(0, a + w * 2.9)
        c.lineTo(w, a)
        c.lineTo(0, a - w * 2.9)
        c.fill()
      }
    }
    c.restore()
  }
  draw(dt, run, skin, school) {
    const c = this.c
    const cam = run.camera,
      blend = run.interpolation ?? 1
    this.cam = {
      x: cam.x + ((cam.oldX ?? cam.x) - cam.x) * (1 - blend),
      y: cam.y + ((cam.oldY ?? cam.y) - cam.y) * (1 - blend),
    }
    c.clearRect(0, 0, this.w, this.h)
    const [px, py] = this.xy(run.player)
    const tint = skins[skin].color
    const length = run.player.len * this.scale
    if (!run.started && school.dive < 0.21) {
      const offset = py - length * 0.32 - 9 + 2 * Math.cos(performance.now() * 0.004)
      c.save()
      c.font = '800 11px system-ui, sans-serif'
      c.textAlign = 'center'
      c.shadowColor = '#00192e'
      c.shadowBlur = 4
      c.fillStyle = '#fff7ce'
      c.fillText('KAMU', px, offset - 7)
      c.beginPath()
      c.moveTo(px - 6, offset - 2)
      c.lineTo(px, offset + 5)
      c.lineTo(px + 6, offset - 2)
      c.fillStyle = '#ffd779'
      c.fill()
      c.restore()
    }
    const aura = c.createRadialGradient(px, py, 0.05 * length, px, py, 0.61 * length)
    aura.addColorStop(0, tint + '03')
    aura.addColorStop(0.53, tint + (run.player.burst > 0 ? '49' : '22'))
    aura.addColorStop(1, tint + '00')
    c.fillStyle = aura
    c.fillRect(px - length, py - length, length * 2, length * 2)
    this.thread(run, tint, school.tail)
    this.foam(dt, run, school.tail, tint)
    this.bloom(dt, px, py, length, tint)
    for (const w of this.wakes) {
      this.whirlpool(w)
      w.life -= dt * 1.38
    }
    this.wakes = this.wakes.filter((w) => w.life > 0)
    for (const f of run.fish) if (f.rank > run.level || f.rank === 9) this.marker(run, f)
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (const p of this.particles) {
      p.x += dt * p.dx
      p.y += dt * p.dy
      p.dy += dt * 51
      p.life -= dt * 1.43
      const [x, y] = this.xy(p)
      c.globalAlpha = progress(p.life)
      c.beginPath()
      c.fillStyle = p.color
      c.arc(x, y, p.size * progress(p.life) * 0.91, 0, TWO)
      c.fill()
    }
    c.restore()
    this.particles = this.particles.filter((p) => p.life > 0)
    c.save()
    c.textAlign = 'center'
    c.font = '800 14px system-ui, sans-serif'
    c.shadowBlur = 3
    c.shadowColor = '#001b2b'
    c.lineJoin = 'round'
    c.lineWidth = 3.5
    c.strokeStyle = '#00354ca6'
    this.labels.forEach((lbl) => {
      lbl.life -= dt * 1.04
      const [x, y] = this.xy(lbl)
      c.globalAlpha = progress(lbl.life, 0.34) * progress(1 - lbl.life, 0.089)
      c.fillStyle = lbl.inKnot ? '#ffdb8e' : '#cdfff7'
      const text = '+' + lbl.gain + ' XP',
        oy = y - 21 - 42 * Math.sqrt(1 - lbl.life)
      c.strokeText(text, x, oy)
      c.fillText(text, x, oy)
    })
    this.labels = this.labels.filter((l) => l.life > 0)
    c.restore()
    if (this.vignette > 0) {
      c.save()
      c.translate(this.w * 0.5, this.h * 0.5)
      c.scale(this.w, this.h)
      const g = c.createRadialGradient(0, 0, 0.1, 0, 0, 0.62)
      g.addColorStop(0, '#ff191900')
      g.addColorStop(1, '#ff231bbb')
      c.fillStyle = g
      c.globalAlpha = this.vignette
      c.fillRect(-0.5, -0.5, 1, 1)
      c.restore()
      this.vignette = Math.max(0, this.vignette - dt * 1.72)
    }
  }
}
