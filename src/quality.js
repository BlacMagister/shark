// Keep manual tiers fixed. In Auto, measure only frames during active gameplay.
// Promotion is deliberately slower than demotion to protect steering latency.
const tiers = [
  { pixels: 690000, density: 1.3, shadows: 0 },
  { pixels: 1030000, density: 2.25, shadows: 1024 },
  { pixels: 1840000, density: 2.25, shadows: 1024 },
  { pixels: 3650000, density: 3, shadows: 1536 },
]

export class RenderQuality {
  constructor(mode) {
    this.auto = mode === 'auto'
    this.tier = mode === 'low' ? 0 : mode === 'ultra' ? 3 : 2
    this.frames = 0
    this.seconds = 0
    this.stable = 0
    this.cooldown = 0
  }
  get settings() {
    return tiers[this.tier]
  }
  observe(seconds) {
    if (!this.auto || !(seconds > 0) || seconds > 1.5) return false
    this.seconds += seconds
    this.frames++
    if (this.seconds < 2.95 || this.frames < 9) return false
    const fps = this.frames / this.seconds
    this.frames = this.seconds = 0
    if (this.cooldown > 0) this.cooldown--
    this.stable = fps >= 54 ? this.stable + 1 : 0
    if (this.tier > 0 && fps < (this.tier === 3 ? 42 : 32)) {
      this.tier--
      this.cooldown = 6
      return true
    }
    if (this.tier < 3 && this.stable >= 2 && this.cooldown === 0) {
      this.tier++
      this.stable = 0
      return true
    }
    return false
  }
}
