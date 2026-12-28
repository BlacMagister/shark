// Serve the actual Pages bundle under /shark/, then shut the origin down.
// This also exercises WebKit, where Playwright's offline flag can block the
// navigation itself before handing it to the installed service worker.
import { chromium, webkit, devices } from 'playwright'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile, readdir } from 'node:fs/promises'
import { extname } from 'node:path'
import { equal, ok } from 'node:assert/strict'

const files = new Set(await readdir('./dist', { recursive: true }))
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webmanifest': 'application/manifest+json',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
}
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname
  const file = path === '/shark/' ? 'index.html' : path.slice('/shark/'.length)
  if (!path.startsWith('/shark/') || !files.has(file) || !mime[extname(file)]) {
    res.writeHead(404).end()
    return
  }
  const bytes = await readFile('dist/' + file)
  res.writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-store' })
  res.end(bytes)
})
const ios = process.env.BROWSER === 'webkit'
const browser = await (ios ? webkit : chromium).launch(
  ios
    ? {}
    : {
        executablePath: process.env.CHROMIUM_PATH,
        args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
      },
)
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/shark/'
  const page = await browser.newPage({
    ...devices[ios ? 'iPhone 13' : 'Pixel 7'],
    viewport: { width: 390, height: 785 },
    deviceScaleFactor: 1,
  })
  page.setDefaultTimeout(48000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url())
  })
  await page.addInitScript(() => {
    const proto = (window.AudioContext || window.webkitAudioContext).prototype
    window.nodes = { oscillators: 0, buffers: 0 }
    for (const [method, key] of [
      ['createOscillator', 'oscillators'],
      ['createBuffer', 'buffers'],
    ]) {
      const original = proto[method]
      proto[method] = function (...args) {
        window.nodes[key]++
        return original.apply(this, args)
      }
    }
    if (!localStorage.getItem('niskala.v1'))
      localStorage.setItem('niskala.v1', JSON.stringify({ quality: 'low' }))
  })
  const wait = () => page.waitForSelector('#boot', { state: 'hidden' })
  const tap = (name) =>
    page
      .locator('[data-action="' + name + '"]:visible')
      .first()
      .tap()
  if (process.env.COMPAT)
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : get.call(this, type, ...args)
      }
    })
  await page.goto(url)
  await wait()
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  const cached = await page.evaluate(async () => {
    const [key] = (await caches.keys()).filter((name) => name.startsWith('niskala:'))
    return (await (await caches.open(key)).keys()).map((r) => r.url)
  })
  ok(cached.every((url) => /\/(?:[^/]+\.(js|svg|css|webmanifest))?$/.test(url)))
  for (const id of ['three-core', 'reef-engine', 'ocean', 'compat', 'shore-worker'])
    ok(
      cached.some((url) => url.includes('/assets/' + id + '-')),
      id,
    )
  equal(cached.length, Array.from(files).filter((file) => file !== 'sw.js' && mime[extname(file)]).length)
  console.log('Cached', cached.length, 'game files')
  await new Promise((resolve) => server.close(resolve))
  equal(server.listening, false)
  const response = await page.reload()
  equal(response.status(), 200)
  await wait()
  const workerURL = cached.find((url) => url.includes('/assets/shore-worker-'))
  const coastline = await page.evaluate((url) => {
    if (typeof OffscreenCanvas === 'undefined') return 'synchronous'
    return new Promise((resolve, reject) => {
      const worker = new Worker(url, { type: 'module' })
      const timer = setTimeout(() => {
        worker.terminate()
        reject(new Error('Timed out waiting for submerged cliffs'))
      }, 15000)
      worker.onmessage = ({ data }) => {
        clearTimeout(timer)
        worker.terminate()
        resolve(data ? [data.width, data.height, data.pixels.length] : 'synchronous')
      }
      worker.onerror = (e) => {
        clearTimeout(timer)
        worker.terminate()
        reject(new Error(e.message || 'Worker not available offline'))
      }
      worker.postMessage({ zone: 1, wide: false })
    })
  }, workerURL)
  if (typeof coastline !== 'string') {
    equal(coastline[0], 832)
    equal(coastline[1], 1536)
    equal(coastline[2], 832 * 1536 * 4)
  }
  console.log('Reef generation', coastline)
  await tap('start')
  await page.waitForSelector('#play', { state: 'visible' })
  await tap('dash')
  await page.waitForFunction(() => Number(document.querySelector('#score').textContent) > 0)
  await tap('pause')
  await page.setViewportSize({ width: 804, height: 361 })
  await tap('resume')
  // Exercise both synthesis and a visit to the deepest biome after
  // shutting the origin down. Persisted data has the normal save format.
  await page.waitForFunction(() => window.nodes.buffers >= 1 && window.nodes.oscillators >= 4)
  await tap('pause')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('niskala.hunt.v1')))
  ok(saved.clock > 0)
  // Finish the previous hunt first. Its pagehide checkpoint would
  // otherwise correctly overwrite our synthetic resume fixture.
  await tap('leave')
  await tap('home')
  await page.evaluate((saved) => {
    const key = 'niskala.hunt.v1'
    saved.level = 9
    saved.skills = ['trail', 'armor', 'tide', 'echo']
    saved.fish = []
    saved.player.len = 384
    saved.player.cool = 0
    localStorage.setItem(key, JSON.stringify(saved))
  }, saved)
  await page.reload()
  await wait()
  await tap('start')
  await page.waitForSelector('#play', { state: 'visible' })
  await tap('dash')
  await page.waitForFunction(() => document.querySelector('#lv')?.textContent === '9')
  await page.waitForFunction(
    () => window.nodes.oscillators > 0 && document.querySelector('#dash').classList.contains('wait'),
  )
  await tap('pause')
  const boss = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('niskala.hunt.v1')).fish.some((f) => f.rank === 9),
  )
  ok(boss)
  equal(errors.length, 0, errors.join('\n'))
  console.log(
    'Offline navigation, feeding, rotation, procedural boss and synthesized audio passed in',
    ios ? 'WebKit' : 'Chromium',
  )
} finally {
  if (server.listening) server.close()
  await browser.close()
}
