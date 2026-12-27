import { types, zones } from './catalog.js'

// Share the same framing across live PBR and the compatibility renderer.
export const seascape = (zone, wide) => zones[zone].file + (wide ? '-wide' : '') + '.webp'

export function crop(view, width, height) {
  const ratio = view.w / view.h / (width / height)
  // Extra breathing room at either edge lets the camera drift naturally.
  const x = ratio < 1 ? Math.pow(ratio, 0.68) : 1
  const y = ratio >= 1 ? Math.pow(1 / ratio, 0.7) : 1

  return [x, y]
}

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
  const x = (inspect ? (wide ? -0.195 : 0) : cx) * view.sx + Math.sin(t * 0.41) * 0.119
  const y = (inspect ? (wide ? -0.047 : 0.092) : cy) * view.sy + Math.cos(t * 0.86) * 0.139

  return { inspect, id, showOther, length, x, y }
}

export function visitors() {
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
