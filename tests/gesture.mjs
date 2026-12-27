// A real sequence of circular thumb movements. Use the lightweight renderer so
// a software GPU in CI cannot distort a gesture timed in wall-clock seconds.
import { chromium, devices } from 'playwright'
import { ok, equal } from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { Hunt, sizeAt } from '../src/hunt.js'
import { checkpoint } from '../src/resume.js'

const game = new Hunt(390, 786, () => {}, 28)
Object.assign(game, {
  level: 2,
  started: true,
  clock: 7,
  status: 'choice',
  fish: [],
  health: 2,
  eaten: 6,
  score: 945,
})
game.player.len = sizeAt(game.level)
let state
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    setItem: (k, v) => {
      state = v
    },
  },
  configurable: true,
})
checkpoint(game, 945)
delete globalThis.localStorage
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--disable-webgl'],
})
try {
  const out = 'test-results/gesture'
  await mkdir(out, { recursive: true })
  const page = await browser.newPage({
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 786 },
    deviceScaleFactor: 1,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript((save) => {
    localStorage.setItem('niskala.hunt.v1', save)
    localStorage.setItem('niskala.v1', JSON.stringify({ sound: false, music: false, quality: 'low' }))
  }, state)
  const tap = (name) =>
    page
      .locator('[data-action="' + name + '"]:visible')
      .first()
      .tap()
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/')
  await page.waitForSelector('#boot', { state: 'hidden' })
  await tap('start')
  await tap('learn:trail')
  await page.waitForSelector('.knot-lesson')
  await page.screenshot({ path: out + '/lesson.png' })
  const session = await page.context().newCDPSession(page)
  const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  const box = await page.locator('#joy').boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2,
    r = box.width * 0.33
  await touch('touchStart', [{ id: 1, x, y }])
  const start = performance.now()
  const period = 2730
  for (let n = 0; n < 72; n++) {
    const a = (n * 2 * Math.PI) / 60
    const due = start + (n * period) / 60
    const remaining = due - performance.now()
    if (remaining > 0) await page.waitForTimeout(remaining)
    await touch('touchMove', [{ id: 1, x: x + r * Math.cos(a), y: y - r * Math.sin(a) }])
    if (n === 46) await page.screenshot({ path: out + '/trail.png' })
  }
  await touch('touchEnd', [])
  await page.screenshot({ path: out + '/knot.png' })
  await tap('pause')
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('niskala.hunt.v1')))
  console.log({ level: after.level, knots: after.knots, clock: after.clock, score: after.score })
  equal(after.knots, 1)
  ok(after.skills.includes('trail'))
  equal(errors.length, 0, errors.join('\n'))
  console.log('Touch gesture formed one Simpul Arus')
} finally {
  await browser.close()
}
