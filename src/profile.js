import { skins, types } from './catalog.js'

const key = 'niskala.v1'
const int = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0)

export function readProfile() {
  let p = {}
  try {
    p = JSON.parse(localStorage.getItem(key)) || {}
  } catch {
    /* Storage may be disabled in private tabs. */
  }
  const data = {
    score: int(p.score),
    eaten: int(p.eaten),
    knots: int(p.knots),
    wins: int(p.wins),
    maxLevel: Math.max(1, Math.min(9, int(p.maxLevel))),
    runs: int(p.runs),
    counts: types.map((_, i) => int(p.counts?.[i])),
    quality: ['auto', 'ultra', 'low'].includes(p.quality) ? p.quality : 'auto',
    sound: p.sound !== false,
    music: p.music !== false,
    haptics: p.haptics !== false,
    left: p.left === true,
    skin: 0,
  }
  if (skins[int(p.skin)]?.unlocked(data)) data.skin = int(p.skin)
  return data
}
export function saveProfile(p) {
  try {
    localStorage.setItem(key, JSON.stringify(p))
    return true
  } catch {
    return false
  }
}
