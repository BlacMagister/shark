import { clamp } from './loop.js'

export function isHandheld(nav = navigator) {
  const ua = nav.userAgent
  return (
    /Android|iPhone|iPad|iPod/i.test(ua) ||
    ((nav.platform === 'MacIntel' || /Macintosh/i.test(ua)) && nav.maxTouchPoints > 1)
  )
}

export class Helm {
  constructor(root, dash) {
    this.root = root
    this.joy = root.querySelector('#joy')
    this.stick = this.joy.firstElementChild
    this.dash = root.querySelector('#dash')
    this.pid = null
    root.addEventListener('pointerdown', (e) => {
      if (!this.run || e.button > 0) return
      if (e.target.closest('#dash')) {
        e.preventDefault()
        dash()
        return
      }
      if (this.pid !== null || e.target.closest('button')) return
      this.pid = e.pointerId
      root.setPointerCapture(e.pointerId)
      // The resting ring is also usable as a fixed joystick. A touch elsewhere
      // moves its centre, so the player's thumb never needs to cover the shark.
      const box = this.joy.getBoundingClientRect()
      const cx = box.left + box.width / 2,
        cy = box.top + box.height / 2
      const fixed = Math.hypot(e.clientX - cx, e.clientY - cy) < box.width * 0.6
      this.ox = fixed ? cx : e.clientX
      this.oy = fixed ? cy : e.clientY
      this.radius = box.width * 0.347
      this.joy.classList.add('drag')
      this.move(e)
    })
    root.addEventListener('pointermove', (e) => this.move(e))
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
      root.addEventListener(name, (e) => {
        if (this.pid === e.pointerId) this.release()
      })
    root.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  move(e) {
    if (this.pid !== e.pointerId || !this.run) return
    e.preventDefault()
    let x = e.clientX - this.ox,
      y = e.clientY - this.oy
    const len = Math.hypot(x, y)
    if (len > this.radius) {
      // Follow large swipes gently instead of forcing a long return trip.
      const factor = 1 - this.radius / len
      this.ox += x * factor
      this.oy += y * factor
      x *= 1 - factor
      y *= 1 - factor
    }
    const strength = clamp((len - 3) / (this.radius * 0.83), 0, 1)
    const n = Math.hypot(x, y) || 1
    this.joy.style.left = this.ox + 'px'
    this.joy.style.top = this.oy + 'px'
    this.stick.style.transform = `translate(${x}px,${y}px)`
    this.run.steer((x / n) * strength, (-y / n) * strength)
  }
  release() {
    if (this.pid !== null && this.root.hasPointerCapture(this.pid)) this.root.releasePointerCapture(this.pid)
    this.pid = null
    this.run?.steer(0, 0)
    this.joy.classList.remove('drag')
    this.joy.removeAttribute('style')
    this.stick.removeAttribute('style')
  }
}
