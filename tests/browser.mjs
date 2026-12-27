// Test an actual build at a /shark/ subpath with mobile touch input.
// Run BROWSER=webkit npm run test:browser or npm run test:browser.
import { chromium, webkit, devices } from 'playwright'
import { equal, ok } from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { Hunt, sizeAt } from '../src/hunt.js'
import { paths } from '../src/catalog.js'
import { checkpoint } from '../src/resume.js'

const url = process.env.GAME_URL || 'http://127.0.0.1:4173/'
const isWebKit = process.env.BROWSER === 'webkit'
const kind = isWebKit ? 'webkit' : 'chromium'
const out = 'test-results/' + kind + (process.env.COMPAT ? '-compat' : '')
await mkdir(out, { recursive: true })
const browser = await (isWebKit ? webkit : chromium).launch(
  isWebKit
    ? { headless: true }
    : {
        executablePath: process.env.CHROMIUM_PATH,
        args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
      },
)
const errors = []
const page = await browser.newPage({
  ...devices[isWebKit ? 'iPhone 13' : 'Pixel 7'],
  viewport: { width: 390, height: 786 },
  deviceScaleFactor: 1,
})
page.setDefaultTimeout(40000)
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
})
const button = (id) => page.locator('[data-action="' + id + '"]:visible').first()
const tap = (id) => button(id).tap()
const capture = async (name) => {
  await page.waitForTimeout(500)
  await page.screenshot({ path: out + '/' + name + '.png' })
  console.log('OK', name)
}
const boot = () => page.waitForSelector('#boot', { state: 'hidden' })
const reload = async () => {
  await page.reload()
  await boot()
}
const profile = () => page.evaluate(() => JSON.parse(localStorage.getItem('niskala.v1')))
const takeSave = () => page.evaluate(() => JSON.parse(localStorage.getItem('niskala.hunt.v1')))
const setSave = async (data) => {
  await page.evaluate((data) => localStorage.setItem('niskala.hunt.v1', data), data)
  await reload()
}
// Use the same checkpoint format as a suspended mobile tab. No test hook is shipped.
function fixture(level, kind) {
  const run = new Hunt(390, 786, () => {}, 75)
  run.level = level
  run.player.len = sizeAt(level)
  run.clock = 65
  run.started = true
  run.status = kind === 'choice' ? 'choice' : 'sail'
  for (const n of [2, 4, 6, 8])
    if (level > n || (level === n && kind !== 'choice')) run.skills.add(paths[n][0])
  if (run.skills.has('armor')) run.maxHealth = 4
  run.health = kind === 'loss' ? 1 : 3
  run.eaten = 18
  run.score = 3450
  run.fish = []
  if (kind === 'win') {
    run.spawn(9, 216, 132, Math.PI).stun = 5
  } else if (kind === 'loss') {
    const f = run.spawn(level + 1, 158, 0, Math.PI)
    f.age = 6
    f.speed = 130
  } else run.stock()
  let save
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      setItem: (k, v) => {
        save = v
      },
    },
    configurable: true,
  })
  checkpoint(run, 1200)
  delete globalThis.localStorage
  return save
}
try {
  await page.addInitScript(() => {
    if (!localStorage.getItem('niskala.v1'))
      localStorage.setItem('niskala.v1', JSON.stringify({ quality: 'low' }))
  })
  if (process.env.COMPAT)
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : get.call(this, type, ...args)
      }
    })
  await page.goto(url)
  await boot()
  await capture('01-title')
  equal(await button('start').isVisible(), true)
  await tap('settings')
  await tap('pref:left')
  await tap('pref:music')
  await tap('close')
  equal((await profile()).left, true)
  equal((await profile()).music, false)
  await tap('journal')
  await tap('page:5')
  await capture('02-journal')
  ok((await page.locator('.notes').innerText()).toLowerCase().includes('lepu'))
  await tap('close')
  await tap('guide')
  await tap('close')
  await tap('start')
  await capture('03-playing')
  equal(await page.locator('#score').innerText(), '0')
  if (!isWebKit) {
    // The first contact is held while a second finger triggers the dash.
    const devtools = await page.context().newCDPSession(page)
    const touch = (type, touchPoints) => devtools.send('Input.dispatchTouchEvent', { type, touchPoints })
    const j = { x: 144, y: 487, id: 1 },
      move = { x: 182, y: 487, id: 1 }
    const b = await button('dash').boundingBox()
    const d = { x: Math.round(b.x + b.width * 0.5), y: Math.round(b.y + b.height * 0.5), id: 2 }
    await touch('touchStart', [j])
    await touch('touchMove', [move])
    await touch('touchStart', [move, d])
    await page.waitForFunction(() => document.querySelector('#dash').classList.contains('wait'))
    await touch('touchEnd', [move])
    await touch('touchEnd', [])
  } else await tap('dash')
  await page.waitForFunction(() => Number(document.querySelector('#score').textContent) > 0)
  await tap('pause')
  const before = await takeSave()
  ok(before.eaten >= 1)
  ok(before.player.cool > 0)
  await capture('04-paused')
  await tap('settings')
  await tap('pref:left')
  await tap('close')
  await tap('resume')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.waitForSelector('.paused')
  const frozen = await takeSave()
  await page.waitForTimeout(480)
  equal((await takeSave()).clock, frozen.clock)
  await reload()
  ok((await button('start').innerText()).includes('Lanjut'))
  await tap('start')
  await page.waitForFunction(() => !document.querySelector('#play').hidden)
  equal(await page.locator('#score').innerText(), frozen.score.toLocaleString('id-ID'))
  await page.setViewportSize({ width: 812, height: 375 })
  await capture('05-resumed')
  await tap('pause')
  await tap('leave')
  await tap('home')
  equal(await takeSave(), null)
  await setSave(fixture(4, 'choice'))
  await tap('start')
  await capture('06-choice')
  await tap('learn:armor')
  await page.waitForSelector('#hearts span:nth-child(4)')
  await capture('07-grotto')
  await tap('pause')
  await tap('leave')
  await tap('home')
  await page.setViewportSize({ width: 375, height: 716 })
  await setSave(fixture(9, 'win'))
  await tap('start')
  await capture('08-guardian')
  await tap('dash')
  await page.waitForSelector('.result')
  await capture('09-win')
  equal((await profile()).wins, 1)
  equal(await takeSave(), null)
  await tap('home')
  await tap('skins')
  await tap('page:3')
  await tap('equip')
  equal((await profile()).skin, 3)
  await capture('10-unlocked')
  await tap('close')
  equal(errors.length, 0, errors.join('\n'))
  console.log(kind, 'mobile browser checks passed')
} finally {
  if (errors.length) console.log(errors)
  await browser.close()
}
