// World coordinates are relative to a 1000-unit short edge, with +Y up.
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt)
export function turn(angle, target, limit) {
  const dif = Math.atan2(Math.sin(target - angle), Math.cos(target - angle))
  return angle + clamp(dif, -limit, limit)
}
function segmentDistance2(p, a, b) {
  const x = b.x - a.x,
    y = b.y - a.y,
    px = p.x - a.x,
    py = p.y - a.y
  const t = clamp((x * px + y * py) / (x * x + y * y || 1), 0, 1)
  return (px - x * t) ** 2 + (py - y * t) ** 2
}
// Even-odd containment plus an edge allowance for fish with large bodies.
export function contains(path, p, margin = 0) {
  let inside = false
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const a = path[i],
      b = path[j]
    if (segmentDistance2(p, a, b) <= margin * margin) return true
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}
export function closeLoop(trail) {
  if (trail.length < 12) return null
  const tip = trail[trail.length - 1]
  // Integrate signed area in tip-relative space; a U-turn must not fire a knot.
  let area2 = 0,
    perimeter = 0
  for (let j = trail.length - 2; j >= 0; j--) {
    const a = trail[j],
      b = trail[j + 1]
    area2 += (a.x - tip.x) * (b.y - tip.y) - (a.y - tip.y) * (b.x - tip.x)
    perimeter += dist(a, b)
    if (perimeter < 348 || Math.abs(area2) < 22600) continue
    if (segmentDistance2(tip, a, b) < 58 ** 2 && Math.abs(area2) / (perimeter * perimeter) > 0.035)
      return trail.slice(j)
  }
  return null
}

export function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
