// Browsers only allow the audio context to start after a user gesture.
export class Soundscape {
  constructor(profile) {
    this.profile = profile
    this.last = {}
  }
  async init() {
    if (!this.profile.sound && !this.profile.music) return
    if (this.ctx) {
      if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {})
      return
    }
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return
    try {
      const ctx = (this.ctx = new Context())
      this.music = ctx.createGain()
      this.water = ctx.createGain()
      this.fx = ctx.createGain()
      for (const node of [this.music, this.water, this.fx]) node.connect(ctx.destination)
      this.set(false)
      await ctx.resume()
      await Promise.all([this.track('arus', this.music), this.track('water', this.water)])
    } catch {
      /* A muted device should always remain playable. */
    }
  }
  async track(file, dest) {
    const ctx = this.ctx
    const buf = await ctx.decodeAudioData(await (await fetch('./sound/' + file + '.mp3')).arrayBuffer())
    const source = ctx.createBufferSource()
    source.buffer = buf
    source.loop = true
    source.connect(dest)
    source.start()
    if (file === 'water') this.bubbles = buf
  }
  set(soft = false) {
    if (!this.ctx) return
    const { music, sound } = this.profile
    for (const [node, value] of [
      [this.music, music ? (soft ? 0.2 : 0.55) : 0],
      [this.fx, sound ? 0.73 : 0],
      [this.water, sound ? 0.39 : 0],
    ])
      node.gain.setTargetAtTime(value, this.ctx.currentTime, 0.075)
  }
  hide() {
    this.ctx?.suspend().catch(() => {})
  }
  show() {
    if (this.ctx && (this.profile.sound || this.profile.music)) this.ctx.resume().catch(() => {})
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
    src.start(t, 8.4, d * speed)
  }
  sound(event) {
    if (!this.ctx || !this.profile.sound) return
    const now = this.ctx.currentTime
    if (now - (this.last[event] ?? -1) < 0.088) return
    this.last[event] = now
    switch (event) {
      case 'tap':
        this.pop(563, 900, 0.102, 0.065)
        break
      case 'feed':
        this.pop(310 + Math.random() * 84, 884, 0.152, 0.19)
        this.pop(176, 93, 0.108, 0.189, 0.026)
        break
      case 'dash':
        this.wash(0.71, 2.14, 1.38)
        this.pop(108, 298, 0.342, 0.103)
        break
      case 'knot':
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
