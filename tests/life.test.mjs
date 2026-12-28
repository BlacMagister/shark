import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { buildFish, lengths } from '../src/life/fish.js'
import { buildJelly } from '../src/life/jellies.js'
import { buildReef } from '../src/life/reef.js'
import { Spines, JOINTS, CENTER, ROWS, WIDTH, density } from '../src/life/motion.js'
import { bind, project, triangles } from '../src/life/raster.js'
import { waveField } from '../src/life/waves.js'
import { School } from '../src/stage.js'
import { Hunt } from '../src/hunt.js'

test('Runtime assets are code, metadata or vector paths with no embedded raster images', async () => {
  const files = await readdir('public', { recursive: true, withFileTypes: true })
  for (const file of files) {
    if (!file.isFile()) continue
    assert.match(file.name, /\.(svg|webmanifest|txt)$/)
    const source = await readFile(file.parentPath + '/' + file.name, 'utf8')
    assert.doesNotMatch(source, /base64,|<image(?:\s|>)/i)
  }
})

test('All fish, fins and reefs are complete parametric meshes with valid indices', () => {
  for (const id of [...Object.keys(lengths), 'Ubur', 'Taman', 'Palung']) {
    const m = id === 'Ubur' ? buildJelly() : id in lengths ? buildFish(id) : buildReef(id)
    assert.equal(m.id, id)
    const count = m.xyz.length / 3
    assert.ok(count >= 50)
    assert.equal(m.pigment.length, 3 * count)
    assert.equal(m.uv.length, 2 * count)
    assert.equal(m.normal.length, 3 * count)
    assert.ok(m.xyz.every(Number.isFinite))
    assert.ok(m.normal.every(Number.isFinite))
    assert.ok(m.uv.every(Number.isFinite))
    assert.equal(m.index.length % 3, 0)
    assert.ok(m.index.every((index) => index < count))
    if (id === 'Niskala') {
      const regions = new Set(m.uv.filter((_, i) => i % 2 === 1).map((x) => Math.round(x * 100)))
      for (const zone of [0, 10, 27, 48, 63, 86, 100]) assert.ok(regions.has(zone))
    }
  }
  assert.deepEqual(buildFish('Teri'), buildFish('Teri'))
  assert.throws(() => buildFish('Unknown'), RangeError)
})

test('Wave field is repeatable with focused light and independent noise channels', () => {
  const a = waveField(128)
  const b = waveField(128)
  assert.deepEqual(a, b)
  for (let k = 0; k < 4; k++) {
    const channel = a.net.filter((_, i) => i % 4 === k)
    assert.ok(Math.max(...channel) - Math.min(...channel) > 175)
  }
  assert.notEqual(a.net[1], a.net[2])
})

function centerline(rig, row, id) {
  const points = []
  for (let j = 0; j < JOINTS; j++) {
    const base = row * WIDTH * 4 + 8 + j * 12
    const x = (CENTER - j) / density(id)
    points.push([0, 4, 8].map((axis) => rig.data[base + axis] * x + rig.data[base + axis + 3]))
  }
  return points
}
const distance = (a, b) => Math.hypot(...a.map((u, i) => u - b[i]))
test('Vertebrae keep their real length through fast figure eights and bursts', () => {
  const rig = new Spines()
  for (const id of ['Niskala', 'Botana', 'Busur', 'Pari']) {
    const fish = {}
    for (let frame = 0; frame < 360; frame++) {
      rig.begin()
      const row = rig.pose(fish, id, 1 / 60, {
        heading: Math.sin(frame * 0.058) * 3.15,
        speed: 1.8,
        boost: frame < 90 ? 1 : 0,
      })
      const chain = centerline(rig, row, id)
      assert.ok(chain[CENTER].every((x) => x === 0))
      for (let j = 1; j < chain.length; j++) {
        assert.ok(Math.abs(distance(chain[j], chain[j - 1]) - 1 / density(id)) < 0.000002, id)
      }
    }
  }
})

test('The head leads the tail into a turn. Idle, bite, sprint and freeze have independent timing', () => {
  const rig = new Spines(),
    p = {}
  const step = (opts, dt = 1 / 60) => {
    rig.begin()
    rig.pose(p, 'Niskala', dt, opts)
    return rig.data.slice(0, WIDTH * 4)
  }
  for (let i = 0; i < 40; i++) step({ yaw: 0, pitch: 0 })
  const before = step({ yaw: 0, pitch: 0 })
  const turned = step({ yaw: 0, pitch: 0.8, bite: 1 })
  const pitch = (j) => 8 + j * 12 + 4
  assert.ok(turned[pitch(1)] - before[pitch(1)] > 0.16)
  assert.ok(Math.abs(turned[pitch(17)] - before[pitch(17)]) < 0.02)
  assert.ok(turned[2] > before[2] + 0.3)
  const still = step({ yaw: 0, pitch: 0.8, bite: 1 }, 0)
  assert.deepEqual(still, turned)
  for (let i = 0; i < 35; i++) step({ yaw: 0, pitch: 0.8, speed: 2, boost: 1 })
  const swimming = step({ yaw: 0, pitch: 0.8, speed: 2, boost: 1 })
  assert.ok(swimming[5] > 0.9)
  assert.ok(swimming[pitch(17)] > 0.49)
  assert.ok(swimming[2] < 0.11)
  assert.ok(step({ speed: 2 })[0] - swimming[0] > 2 * (turned[0] - before[0]))
})

test('A second of swimming gives the same phase and spine at 30, 60 and 120 Hz', () => {
  const simulate = (fps) => {
    const rig = new Spines(),
      fish = {}
    for (let frame = 0; frame < fps; frame++) {
      rig.begin()
      rig.pose(fish, 'Niskala', 1 / fps, { heading: 1.22, speed: 0.8 })
    }
    return rig.data.slice(0, WIDTH * 4)
  }
  assert.deepEqual(simulate(30), simulate(60))
  assert.deepEqual(simulate(60), simulate(120))
})

test('Software path resolves depth per pixel and animates a continuous 3-D jaw', () => {
  const m = bind('NiskalaLite'),
    p = {},
    rig = new Spines()
  const jaw = []
  for (let i = 0; i < 32; i++) {
    rig.begin()
    rig.pose(p, m.id, 1 / 60, { yaw: 0, pitch: 0, bite: i > 15 ? 1 : 0 })
    const points = new Float32Array(m.xyz.length)
    project(m, rig.data, 0, 0, 0, 0, 3.42, 0, 0, 0, 0, 0, points)
    assert.ok(points.every(Number.isFinite))
    let low = 0
    for (let v = 0; v < points.length; v += 3) {
      if (m.xyz[v] > 1.19 && Math.round(m.uv[(v / 3) * 2 + 1] * 100) === 63)
        low = Math.min(low, points[v + 1])
    }
    jaw.push(low)
  }
  assert.ok(jaw[31] < jaw[12] - 0.09)
  const pixels = new Uint8ClampedArray(4 * 4 * 4)
  const depth = new Float32Array(16).fill(-Infinity)
  const face = (z, r) => ({
    index: [0, 1, 2],
    output: [0, 0, z, r, 0, 0, 3, 0, z, r, 0, 0, 0, 3, z, r, 0, 0],
  })
  triangles(face(4, 217), pixels, depth, 4, 4)
  triangles(face(-1, 12), pixels, depth, 4, 4)
  assert.equal(pixels[5 * 4], 217)
  assert.equal(pixels[15 * 4 + 3], 0)
})

test('A defeated fish follows the bite briefly with no second scoring event or memory retained', () => {
  const seen = []
  const school = new School({ w: 390, h: 844, sx: 10, sy: 21.6, swimmer: (...args) => seen.push(args) })
  const run = new Hunt(390, 844, (e) => school.event(e), 627)
  run.fish = run.fish.slice(0, 1)
  const draw = () => {
    seen.length = 0
    school.frame(1 / 60, { run, mode: 'play' })
    return seen.find((v) => v[0] === 'Teri')?.[4] ?? 0
  }
  const size = draw()
  const f = run.fish[0]
  run.consume(f)
  run.fish.length = 0
  assert.ok(draw() < size)
  for (let i = 0; i < 20; i++) draw()
  assert.equal(draw(), 0)
  assert.equal(school.catches.length, 0)
  assert.equal(run.eaten, 1)
  assert.equal(run.score, 45)
  assert.ok(school.rig.count < ROWS)
})
