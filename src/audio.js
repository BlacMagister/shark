import { seeded } from './loop.js'

// Stereo filtered noise with independently modulated current and surface hiss.
// A cosine splice keeps both channels continuous across the loop.
function current(ctx, rng) {
  const length = Math.round(ctx.sampleRate * 5.8)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let i = 0; i < 2; i++) {
    let drift = 0,
      spray = 0
    const a = buffer.getChannelData(i)
    for (let j = 0; j < length; j++) {
      const white = rng() * 2 - 1
      drift = 0.987 * drift + 0.013 * white
      spray += 0.085 * (white - spray)
      const phase = (j / length) * Math.PI * 2
      const weight = 0.67 + 0.22 * Math.cos(2 * phase) + 0.11 * Math.cos(5 * phase + i)
      const fade = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.min(j, length - j - 1) / 1200))
      a[j] = fade * weight * (0.96 * drift + 0.18 * spray + 0.01 * white)
    }
  }
  return buffer
}

// Original generative score. A bass drone breathes below two independent
// plucked voices. Depth changes the interval set, register and rate.
const modes = [
  [0, 2, 4, 7, 9],
  [0, 2, 5, 7, 10],
  [0, 3, 5, 7, 10],
]
export class Soundscape {
  constructor(profile) {
    this.profile = profile
    this.random = seeded(248027)
    this.last = {}
    this.zone = 0
    this.beat = 0
    this.root = 0
    this.direction = 1
    this.motif = 7
  }
  init() {
    if (!this.profile.sound && !this.profile.music) return
    if (this.ctx) {
      if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {})
      return
    }
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return
    try {
      const ctx = (this.ctx = new Context())
      const master = ctx.createDynamicsCompressor()
      master.threshold.value = -14
      master.ratio.value = 4
      master.connect(ctx.destination)
      this.music = ctx.createGain()
      this.water = ctx.createGain()
      this.fx = ctx.createGain()
      for (const node of [this.music, this.water, this.fx]) {
        node.gain.value = 0
        node.connect(master)
      }
      const delay = ctx.createDelay(1),
        feedback = ctx.createGain()
      this.send = ctx.createGain()
      this.send.gain.value = 0.43
      delay.delayTime.value = 0.437
      feedback.gain.value = 0.33
      this.send.connect(delay).connect(this.music)
      delay.connect(feedback).connect(delay)
      this.low = ctx.createBiquadFilter()
      this.low.type = 'lowpass'
      this.low.frequency.value = 1430
      this.bubbles = current(ctx, this.random)
      const flow = ctx.createBufferSource()
      flow.buffer = this.bubbles
      flow.loop = true
      flow.connect(this.low).connect(this.water)
      flow.start()
      this.next = ctx.currentTime + 0.052
      this.air = ctx.currentTime + 0.73
      this.set(this.soft)
      ctx.resume().catch(() => {})
    } catch {
      // Sound is optional, including in WebViews that deny audio contexts.
      this.ctx?.close().catch(() => {})
      this.ctx = null
    }
  }
  set(soft = false) {
    this.soft = soft
    if (!this.ctx) return
    const { music, sound } = this.profile
    for (const [node, value] of [
      [this.music, music ? (soft ? 0.18 : 0.58) : 0],
      [this.fx, sound ? 0.74 : 0],
      [this.water, sound ? (soft ? 0.16 : 0.32) : 0],
    ])
      node.gain.setTargetAtTime(value, this.ctx.currentTime, 0.065)
  }
  hide() {
    this.ctx?.suspend().catch(() => {})
  }
  show() {
    if (this.ctx && (this.profile.music || this.profile.sound)) this.ctx.resume().catch(() => {})
  }
  note(degree, t, duration, level, pad) {
    const ctx = this.ctx,
      scale = modes[this.zone]
    const hz = 110 * 2 ** (Math.floor(degree / 5) + scale[((degree % 5) + 5) % 5] / 12)
    const volume = ctx.createGain()
    const attack = pad ? 0.78 : 0.009
    volume.gain.setValueAtTime(0.0001, t)
    volume.gain.linearRampToValueAtTime(level, t + attack)
    volume.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    const bus = ctx.createStereoPanner?.() || ctx.createGain()
    if (bus.pan) bus.pan.value = (this.random() - 0.5) * (pad ? 0.34 : 1.2)
    volume.connect(bus).connect(this.music)
    bus.connect(this.send)
    for (let i = 0; i < 3; i++) {
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      const overtones = pad ? [1, 1.006, 2.004] : [1, 2.015, 3.997]
      oscillator.frequency.value = hz * overtones[i]
      const power = pad ? [0.65, 0.34, 0.19] : [0.88, 0.38, 0.172]
      gain.gain.setValueAtTime(power[i], t)
      if (!pad && i > 0) gain.gain.exponentialRampToValueAtTime(0.001, t + duration / (i + 2))
      oscillator.connect(gain).connect(volume)
      oscillator.start(t)
      oscillator.stop(t + duration + 0.035)
    }
  }
  advance(run) {
    if (!this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const zone = run?.zone || 0
    if (zone !== this.zone) {
      this.zone = zone
      this.low.frequency.setTargetAtTime([1430, 882, 452][zone], now, 0.83)
    }
    if (this.profile.sound && now >= this.air) {
      this.air = now + 2.4 + this.random() * 4.6
      const p = 246 + this.random() * 166
      for (let i = 0; i < 3; i++)
        this.pop(p + 77 * i, p * 1.8 + 242 * i, 0.12 + this.random() * 0.18, 0.031 / (1 + i), i * 0.096)
    }
    if (!this.profile.music) return
    this.next = Math.max(this.next, now + 0.012)
    while (this.next < now + 0.32) {
      const t = this.next,
        pace = [0.436, 0.485, 0.373][zone]
      const j = this.beat % 16
      if (j === 0) {
        this.root = (this.root + 1 + Math.floor(this.random() * 3)) % 5
        this.note(this.root - 2, t, pace * 20, 0.14, true)
        this.note(this.root + 1, t + pace * 0.41, pace * 17, 0.073, true)
      }
      const strong = j % 4 === 0
      if (strong || this.random() < (zone === 2 ? 0.34 : 0.21)) {
        if (this.random() < 0.38) this.direction *= -1
        this.motif += this.direction * (this.random() < 0.71 ? 1 : 2)
        if (this.motif < 4 || this.motif > 12) {
          this.direction *= -1
          this.motif = 6 + this.root
        }
        const degree = strong ? this.root + 5 + (j === 8 ? 2 : 0) : this.motif
        this.note(
          degree + (zone === 2 ? -3 : 1),
          t,
          pace * (strong ? 5.1 : 3.7),
          strong ? 0.093 : 0.058,
          false,
        )
        if (j === 12 && this.random() < 0.59) this.note(degree + 5, t + pace * 1.475, pace * 4, 0.046, false)
      }
      this.next += pace
      this.beat++
    }
  }
  // Short hydrophonic effects. A resonant sweep follows the pressure change of a bubble.
  pop(freq, end, duration, volume, delay = 0) {
    const ctx = this.ctx,
      t = ctx.currentTime + delay
    const o = ctx.createOscillator(),
      v = ctx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(freq, t)
    o.frequency.exponentialRampToValueAtTime(end, t + duration * 0.78)
    v.gain.setValueAtTime(0.0001, t)
    v.gain.exponentialRampToValueAtTime(volume, t + 0.009)
    v.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    o.connect(v).connect(this.fx)
    o.start(t)
    o.stop(t + duration + 0.02)
  }
  wash(d, speed, volume) {
    if (!this.bubbles) return
    const ctx = this.ctx,
      t = ctx.currentTime
    const src = ctx.createBufferSource(),
      env = ctx.createGain()
    src.buffer = this.bubbles
    src.playbackRate.value = speed
    env.gain.setValueAtTime(0.001, t)
    env.gain.linearRampToValueAtTime(volume, t + 0.046)
    env.gain.exponentialRampToValueAtTime(0.001, t + d)
    src.connect(env).connect(this.fx)
    src.start(t, 0.3 + this.random() * 1.75, d * speed)
  }
  sound(event) {
    if (!this.ctx || !this.profile.sound) return
    const now = this.ctx.currentTime
    if (now - (this.last[event] ?? -1) < 0.088) return
    this.last[event] = now
    switch (event) {
      case 'greet':
        this.pop(183, 674, 0.28, 0.074)
        this.pop(271, 952, 0.24, 0.065, 0.097)
        this.wash(0.67, 1.62, 0.78)
        break
      case 'tap':
        this.pop(563, 900, 0.102, 0.065)
        break
      case 'feed':
        this.wash(0.184, 1.42, 0.72)
        this.pop(310 + this.random() * 84, 884, 0.152, 0.19)
        this.pop(176, 93, 0.108, 0.189, 0.026)
        break
      case 'dash':
        this.wash(0.71, 2.14, 1.38)
        this.pop(108, 298, 0.342, 0.103)
        break
      case 'knot':
        this.note(8 + this.zone, now, 0.9, 0.077, false)
        this.note(11 + this.zone, now + 0.109, 1.73, 0.056, false)
        this.wash(1.2, 1.68, 1.85)
        this.pop(92, 332, 0.62, 0.16)
        break
      case 'warn':
        this.pop(242, 142, 0.39, 0.097)
        break
      case 'hit':
        this.pop(169, 48, 0.52, 0.38)
        this.wash(0.56, 0.82, 1.45)
        break
      case 'lost':
        this.wash(1.7, 0.64, 1.49)
        this.pop(115, 41, 1.5, 0.15)
        break
      case 'won':
      case 'level':
      case 'heal':
        this.wash(1.32, 1.8, 1.18)
        this.pop(483, 2370, 0.5, 0.104)
        break
    }
  }
}
