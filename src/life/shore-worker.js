import { shore } from './shore.js'

// This worker has no game state. If offscreen rendering is unsupported the
// exact same generator is available on the main thread.
self.onmessage = ({ data: { zone, wide } }) => {
  try {
    const canvas = shore(zone, wide, new OffscreenCanvas(1, 1))
    const { width, height } = canvas
    const image = canvas.getContext('2d').getImageData(0, 0, width, height)
    self.postMessage({ width, height, pixels: image.data }, [image.data.buffer])
  } catch {
    self.postMessage(null)
  }
}
