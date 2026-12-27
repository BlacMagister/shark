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
    this.particles = []
    this.wakes = []
    this.labels = []
    this.vignette = 0
    this.c.clearRect(0, 0, this.w, this.h)
  }
  event(ev) {
    switch (ev.type) {
      case 'feed':
        this.splash(ev.x, ev.y, 16, '#ffeda4')
        this.labels.push({ ...ev, life: 1 })
        break
      case 'hit':
        this.vignette = 0.92
        break
      case 'dash':
        this.splash(ev.x, ev.y, 29, '#74ffff')
        break
      case 'knot': {
        this.wakes.push({ path: ev.area, life: 1, margin: ev.margin })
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
  thread(run, color) {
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
  whirlpool(wake) {
    const c = this.c,
      age = 1 - wake.life
    const p = wake.path
    const center = p.reduce((a, v) => [a[0] + v.x / p.length, a[1] + v.y / p.length], [0, 0])
    const [cx, cy] = this.xy({ x: center[0], y: center[1] })
    c.save()
    c.translate(cx, cy)
    c.rotate(age * 3.41)
    c.globalCompositeOperation = 'lighter'
    for (let n = 0; n < 3; n++) {
      const factor = 1.03 - Math.min(0.95, age * (1.05 + n * 0.25))
      c.beginPath()
      for (const point of p) {
        const [x, y] = this.xy(point)
        c.lineTo((x - cx) * factor, (y - cy) * factor)
      }
      c.closePath()
      c.globalAlpha = wake.life * 0.26
      c.fillStyle = '#13ccc8'
      if (n === 0) {
        c.lineJoin = 'round'
        c.strokeStyle = '#5bfeff'
        c.lineWidth = wake.margin * this.scale * (1 - age) * 2
        c.globalAlpha = 0.15 * wake.life
        c.stroke()
      }
      c.fill()
      c.lineWidth = 2 + n * 1.2
      c.globalAlpha = wake.life * 0.88
      c.strokeStyle = '#9efcf9'
      c.stroke()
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
      c.setLineDash([5, 7])
      c.beginPath()
      c.moveTo(x + vx * f.len * s * 0.38, y + vy * f.len * s * 0.38)
      c.lineTo(x + vx * 336 * s, y + vy * 336 * s)
      c.stroke()
      c.setLineDash([])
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
    c.font = '800 11px Jakarta, sans-serif'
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
      c.font = '800 13px Jakarta, sans-serif'
      c.fillText('!', -w * 0.5 + 8, 0.2)
    }
    c.restore()
  }
  draw(dt, run, skin) {
    const c = this.c
    this.cam = run.camera
    c.clearRect(0, 0, this.w, this.h)
    const [px, py] = this.xy(run.player)
    const tint = skins[skin].color
    const length = run.player.len * this.scale
    if (!run.started) {
      const offset = py - length * 0.32 - 9 + 2 * Math.cos(performance.now() * 0.004)
      c.save()
      c.font = '800 11px Jakarta, sans-serif'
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
    this.thread(run, tint)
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
      c.arc(x, y, p.size * progress(p.life) * 1.2, 0, TWO)
      c.fill()
    }
    c.restore()
    this.particles = this.particles.filter((p) => p.life > 0)
    c.save()
    c.textAlign = 'center'
    c.font = '800 14px Jakarta, sans-serif'
    c.shadowBlur = 3
    c.shadowColor = '#001b2b'
    c.lineJoin = 'round'
    c.lineWidth = 3.5
    c.strokeStyle = '#00354ca6'
    this.labels.forEach((lbl) => {
      lbl.life -= dt * 1.04
      const [x, y] = this.xy(lbl)
      c.globalAlpha = progress(lbl.life, 0.34)
      c.fillStyle = lbl.inKnot ? '#ffdb8e' : '#cdfff7'
      const text = '+' + lbl.gain + ' XP',
        oy = y - 29 - 33 * (1 - lbl.life)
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
