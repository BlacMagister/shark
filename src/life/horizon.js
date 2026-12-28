import { shore } from './shore.js'

// Keep at most one upcoming shelf in memory. Prefetch by doing the actual
// terrain work locally before the player crosses a depth boundary.
export class Horizon {
  constructor() {
    this.enabled = typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined'
  }
  clear() {
    this.worker?.terminate()
    this.worker = null
    this.next = null
  }
  prepare(run, wide) {
    if (!this.enabled) return
    if (!run) {
      if (this.next) this.clear()
      return
    }
    if (run.zone === 2 || run.level % 3 === 1) return
    const zone = run.zone + 1
    if (this.next?.zone === zone && this.next.wide === wide) return
    this.clear()
    const job = (this.next = { zone, wide })
    const finish = () => {
      if (this.next !== job) return
      this.worker?.terminate()
      this.worker = null
      if (!job.canvas) this.enabled = false
    }
    try {
      const worker = (this.worker = new Worker(new URL('./shore-worker.js', import.meta.url), {
        type: 'module',
      }))
      worker.onmessage = ({ data }) => {
        if (this.next !== job) return
        try {
          if (!data) return
          const canvas = document.createElement('canvas')
          canvas.width = data.width
          canvas.height = data.height
          canvas.getContext('2d').putImageData(new ImageData(data.pixels, data.width, data.height), 0, 0)
          job.canvas = canvas
        } catch {
          /* Use the synchronous generator if this WebView cannot receive pixels. */
        } finally {
          finish()
        }
      }
      worker.onerror = (event) => {
        event.preventDefault()
        finish()
      }
      worker.postMessage({ zone, wide })
    } catch {
      finish()
    }
  }
  take(zone, wide) {
    if (this.next?.zone === zone) {
      const cached = this.next.wide === wide && this.next.canvas
      this.clear()
      if (cached) return cached
    }
    return shore(zone, wide)
  }
}
