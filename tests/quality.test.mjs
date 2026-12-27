import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RenderQuality } from '../src/quality.js'

function sample(q, fps, seconds) {
  let changes = 0
  for (let n = 0; n < fps * seconds; n++) changes += Number(q.observe(1 / fps))
  return changes
}

test('Auto reaches Ultra only after sustained smooth gameplay', () => {
  const auto = new RenderQuality('auto')
  assert.equal(auto.settings.shadows, 1024)
  assert.equal(sample(auto, 60, 3), 0)
  assert.equal(sample(auto, 44, 3), 0)
  assert.equal(sample(auto, 60, 3), 0)
  assert.equal(sample(auto, 60, 3), 1)
  assert.deepEqual(auto.settings, new RenderQuality('ultra').settings)
  assert.equal(sample(auto, 90, 10), 0)
  // The rate changes mid-window. Allow one mixed window and one fully slow window.
  assert.equal(sample(auto, 39, 6), 1)
  assert.equal(auto.settings.shadows, 1024)
  assert.equal(sample(auto, 60, 15), 0)
  assert.equal(sample(auto, 60, 3), 1)
  assert.equal(auto.settings.shadows, 1536)
})

test('Auto reduces resolution before disabling shadows and can recover', () => {
  const auto = new RenderQuality('auto')
  const full = auto.settings
  assert.equal(sample(auto, 26, 3), 1)
  assert.equal(auto.settings.shadows, 1024)
  assert.ok(auto.settings.pixels < full.pixels)
  assert.equal(sample(auto, 25, 3), 1)
  assert.deepEqual(auto.settings, new RenderQuality('low').settings)
  assert.equal(sample(auto, 25, 10), 0)
  sample(auto, 60, 24)
  assert.equal(auto.settings.shadows, 1536)
})

test('Manual settings stay fixed and long interruptions do not affect Auto', () => {
  for (const mode of ['ultra', 'low']) {
    const manual = new RenderQuality(mode)
    assert.equal(sample(manual, 10, 60) + sample(manual, 90, 60), 0)
  }
  const auto = new RenderQuality('auto')
  for (const dt of [0, NaN, -1, 30, 86, 32, 32, 4, 7, 6, 6]) assert.equal(auto.observe(dt), false)
  assert.equal(auto.frames, 0)
})
