import test from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, goals } from '../src/hunt.js'
import { closeLoop, contains, dist } from '../src/loop.js'
import { isHandheld } from '../src/input.js'
import { paths, skins, types } from '../src/catalog.js'
import { checkpoint, restoreHunt } from '../src/resume.js'
import { readProfile, saveProfile } from '../src/profile.js'

const step = 1 / 60
const advance = (h, n) => {
  for (let i = 0; i < n; i++) h.step(step)
}
const game = (seed = 666, emit) => new Hunt(390, 844, emit, seed)
const circle = Array.from({ length: 64 }, (_, i) => {
  const a = (i * Math.PI * 2) / 63
  return { x: 170 * Math.cos(a), y: 170 * Math.sin(a) }
})

test('Device gate recognizes phones, Android tablets and iPad desktop mode', () => {
  for (const userAgent of ['Android 12', 'Mozilla iPhone', 'iPad', 'iPod touch']) {
    assert.equal(isHandheld({ userAgent }), true)
  }
  assert.equal(isHandheld({ userAgent: 'Safari', platform: 'MacIntel', maxTouchPoints: 5 }), true)
  assert.equal(isHandheld({ userAgent: 'Safari', platform: 'MacIntel', maxTouchPoints: 0 }), false)
  assert.equal(isHandheld({ userAgent: 'Windows NT 10', platform: 'Win32', maxTouchPoints: 10 }), false)
  assert.equal(isHandheld({ userAgent: 'Linux; X11' }), false)
})

test('Player is safe when waiting and can dash through the opening school', () => {
  const h = game()
  advance(h, 1800)
  assert.equal(h.clock, 0)
  assert.equal(h.score, 0)
  assert.equal(h.dash(), true)
  assert.equal(h.dash(), false)
  advance(h, 60)
  assert.equal(h.eaten, 4)
  assert.equal(h.combo, 4)
  assert.equal(h.xp, 36)
  assert.equal(h.score, 450)
  assert.equal(h.health, 3)
  assert.ok(h.player.cool > 0)
})

test('Loop detects either direction and rejects short jitter, reversals and open trails', () => {
  assert.ok(closeLoop(circle))
  assert.ok(closeLoop(circle.toReversed()))
  assert.equal(closeLoop(circle.slice(0, 48)), null)
  assert.equal(closeLoop(circle.map((p) => ({ x: p.x * 0.1, y: p.y * 0.1 }))), null)
  assert.equal(closeLoop(circle.map((p) => ({ x: p.x, y: 0 }))), null)
  assert.equal(contains(circle, { x: 1, y: -1 }), true)
  assert.equal(contains(circle, { x: 177, y: 0 }), false)
  assert.equal(contains(circle, { x: 177, y: 0 }, 10), true)
  assert.equal(contains(circle, { x: 170, y: 0 }), true)
})

test('A real circular steering sequence closes the thread; old samples expire', () => {
  const h = game()
  for (let i = 0; i < 240; i++) {
    h.steer(Math.cos(i * 0.04), Math.sin(i * 0.04))
    h.step(step)
  }
  assert.ok(h.knots > 0)
  h.steer(0, 0)
  advance(h, 324)
  assert.ok(h.trail.every((v) => h.clock - v.time <= h.threadTime + 0.0001))
})

test('Three catches in one knot heal once, award bonus XP and leave larger fish stunned', () => {
  const h = game()
  h.fish = []
  h.health = 2
  for (const x of [-60, 18, 65]) h.spawn(1, x, -13, 0)
  const big = h.spawn(2, 20, 20, 0)
  const outside = h.spawn(1, 480, 480, 0)
  h.knot(circle)
  assert.equal(h.health, 3)
  assert.equal(h.eaten, 3)
  assert.equal(h.xp, 42)
  assert.ok(big.stun > 0)
  assert.equal(outside.dead, false)
  h.knot(circle)
  assert.equal(h.eaten, 3)
  assert.equal(h.health, 3)
})

test('Evolution blocks time, rejects invalid choices and only accepts one skill', () => {
  const h = game()
  h.xp = goals[1] + 6
  h.steer(1, 0)
  advance(h, 1)
  assert.equal(h.status, 'choice')
  assert.equal(h.xp, 6)
  const elapsed = h.clock
  advance(h, 180)
  assert.equal(h.clock, elapsed)
  assert.equal(h.dash(), false)
  assert.equal(h.choose('armor'), false)
  assert.equal(h.choose('trail'), true)
  assert.equal(h.choose('dash'), false)
  assert.equal(h.threadTime, 6.8)
  assert.equal(h.skills.size, 1)
  assert.equal(h.controls.x, 0)
})

test('Predators can damage once per immunity window. Terminal states are inert', () => {
  const h = game()
  h.clock = 10
  const f = h.spawn(2, 80, 0, Math.PI)
  f.age = 3
  h.contact(f)
  h.contact(f)
  assert.equal(h.health, 2)
  h.player.invuln = 0
  h.contact(f)
  assert.equal(h.health, 1)
  h.player.invuln = 0
  h.contact(f)
  assert.equal(h.status, 'lost')
  assert.equal(h.dash(), false)
  const t = h.clock
  advance(h, 500)
  assert.equal(h.clock, t)
})

test('Guardian requires a real knot even at level nine and can be eaten only while stunned', () => {
  const h = game()
  h.level = 9
  h.fish = []
  h.stock()
  const f = h.boss
  assert.equal(f.rank, 9)
  f.x = 40
  f.y = 0
  h.contact(f)
  assert.equal(h.status, 'sail')
  h.knot(circle)
  assert.ok(f.stun > 6)
  assert.equal(f.dead, false)
  h.contact(f)
  assert.equal(h.status, 'sail')
  h.started = true
  advance(h, 36)
  assert.equal(h.status, 'won')
  assert.equal(h.eaten, 1)
  assert.equal(h.dash(), false)
})

test('A seeded hunter can complete a whole run using steering and skill choices only', () => {
  let completed = false
  for (const seed of [17, 34, 1343, 91]) {
    const checks = [],
      events = []
    const h = game(seed, (event) => events.push(event))
    let target,
      angle = 0,
      arrival = 0
    for (let tick = 0; tick < 60 * 140; tick++) {
      if (h.status === 'choice') {
        checks.push(h.level)
        h.choose(paths[h.level][0])
      }
      if (h.status !== 'sail') break
      if (h.boss && !h.boss.stun) {
        arrival = arrival || h.clock
        angle = (h.clock - arrival) * 2.17
      } else if (tick % 12 === 0 || !target || target.dead) {
        target =
          h.boss ||
          h.fish.filter((f) => f.rank <= h.level).sort((a, b) => dist(h.player, a) - dist(h.player, b))[0]
        if (target) angle = Math.atan2(target.y - h.player.y, target.x - h.player.x)
      }
      h.steer(Math.cos(angle), Math.sin(angle))
      h.step(step)
      assert.ok(h.fish.length <= 70)
      assert.ok(h.trail.length < 300)
      assert.ok(Number.isFinite(h.player.x + h.player.y))
    }
    if (h.status === 'won') {
      completed = true
      assert.deepEqual(checks, [2, 4, 6, 8])
      assert.equal(h.level, 9)
      assert.equal(h.zone, 2)
      assert.ok(h.score > 10000)
      assert.ok(events.some((e) => e.type === 'knot' && e.stunned))
      assert.equal(events.at(-1).type, 'won')
      break
    }
  }
  assert.equal(completed, true)
})

function mockStorage(t) {
  const db = new Map()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k) => db.get(k) || null,
      setItem: (k, v) => db.set(k, v),
      removeItem: (k) => db.delete(k),
    },
    configurable: true,
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  })
  return db
}
test('Saved history unlocks skins, handles bad data and restores the index of the chosen pattern', (t) => {
  const db = mockStorage(t)
  let p = readProfile()
  assert.equal(p.quality, 'auto')
  assert.equal(p.counts.length, types.length)
  p.skin = 3
  saveProfile(p)
  assert.equal(readProfile().skin, 0)
  Object.assign(p, { wins: 1, eaten: 32, knots: 5, quality: 'ultra', left: true })
  saveProfile(p)
  assert.ok(skins.every((s) => s.unlocked(readProfile())))
  assert.equal(readProfile().skin, 3)
  assert.equal(readProfile().left, true)
  db.set('niskala.v1', 'broken')
  assert.equal(readProfile().score, 0)
})

test('An interrupted hunt survives orientation changes without advancing or double-counting', (t) => {
  const db = mockStorage(t)
  const h = game()
  h.dash()
  advance(h, 60)
  checkpoint(h, 1620)
  const { game: r, best } = restoreHunt(844, 390, () => {})
  assert.equal(best, 1620)
  assert.ok(r.width > r.height)
  assert.equal(r.started, false)
  assert.equal(r.eaten, h.eaten)
  assert.equal(r.fish.length, h.fish.length)
  assert.equal(r.score, h.score)
  advance(r, 60)
  assert.equal(r.clock, h.clock)
  r.steer(1, 0)
  r.xp = r.xpTarget
  advance(r, 1)
  checkpoint(r, best)
  const next = restoreHunt(390, 844, () => {}).game
  assert.equal(next.status, 'choice')
  assert.equal(next.choose('dash'), true)
  next.status = 'won'
  checkpoint(next, 0)
  assert.equal(restoreHunt(360, 640), null)
  db.set('niskala.hunt.v1', '[]')
  assert.equal(restoreHunt(390, 844), null)
})
