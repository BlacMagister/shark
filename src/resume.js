import { Hunt } from './hunt.js'
import { paths } from './catalog.js'

const key = 'niskala.hunt.v1'
const totals = [
  'level',
  'xp',
  'health',
  'maxHealth',
  'eaten',
  'knots',
  'score',
  'maxCombo',
  'clock',
  'serial',
]
const pick = (source, fields) => Object.fromEntries(fields.map((k) => [k, source[k]]))
const finite = (obj, fields) => fields.every((k) => Number.isFinite(obj?.[k]))
const fishKeys = [
  'rank',
  'id',
  'group',
  'seed',
  'x',
  'y',
  'heading',
  'angle',
  'len',
  'speed',
  'age',
  'stun',
  'time',
  'alert',
]
const coords = ['x', 'y']

export function forgetHunt() {
  try {
    localStorage.removeItem(key)
  } catch {
    /* Optional storage. */
  }
}
export function checkpoint(run, best) {
  if (!run) return
  if (run.status === 'lost' || run.status === 'won') {
    forgetHunt()
    return
  }
  if (!run.started) return
  const data = {
    ...pick(run, totals),
    best,
    status: run.status,
    skills: [...run.skills],
    player: pick(run.player, ['x', 'y', 'heading', 'len', 'cool']),
    camera: pick(run.camera, coords),
    fish: run.fish.filter((f) => !f.dead).map((f) => pick(f, fishKeys)),
    trail: run.trail.slice(-300),
  }
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    /* Keep the current hunt in memory. */
  }
}
export function restoreHunt(width, height, emit) {
  try {
    const data = JSON.parse(localStorage.getItem(key))
    if (
      !data ||
      !finite(data, totals) ||
      !finite(data.player, ['x', 'y', 'heading', 'len', 'cool']) ||
      !finite(data.camera, coords) ||
      !Number.isInteger(data.level) ||
      data.level < 1 ||
      data.level > 9 ||
      data.health < 1 ||
      data.health > 4 ||
      !Number.isInteger(data.maxHealth) ||
      data.maxHealth > 4 ||
      data.maxHealth < data.health ||
      data.fish.length > 80 ||
      data.trail.length > 300 ||
      !['sail', 'choice'].includes(data.status) ||
      (data.status === 'choice' && !paths[data.level])
    )
      return null
    const game = new Hunt(width, height, emit)
    game.fish = []
    for (const f of data.fish) {
      if (!finite(f, fishKeys) || !Number.isInteger(f.rank) || f.rank < 1 || f.rank > 9) return null
      Object.assign(game.spawn(f.rank, f.x, f.y, f.heading), pick(f, fishKeys))
    }
    for (const i of Object.keys(paths)) {
      if (Number(i) > data.level || (Number(i) === data.level && data.status === 'choice')) continue
      const skill = data.skills.find((s) => paths[i].includes(s))
      if (!skill) return null
      game.skills.add(skill)
    }
    game.trail = data.trail.filter((v) => finite(v, ['x', 'y', 'time']))
    game.camera = pick(data.camera, coords)
    for (const key of totals) game[key] = data[key]
    game.status = data.status
    game.nextSchool = game.clock + 0.75
    game.nextThreat = game.clock + 3
    Object.assign(game.player, pick(data.player, ['x', 'y', 'heading', 'len', 'cool']), { invuln: 2.7 })
    // As on first launch, the ocean waits for a deliberate swipe.
    return { game, best: Number.isFinite(data.best) ? data.best : 0 }
  } catch {
    return null
  }
}
