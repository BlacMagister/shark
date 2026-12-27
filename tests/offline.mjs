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
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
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
  equal(
    cached.some((path) => path.includes('/poses/')),
    !!process.env.COMPAT,
  )
  equal(
    cached.some((path) => path.includes('/models/')),
    !process.env.COMPAT,
  )
  equal(
    cached.some((path) => path.includes('/assets/three-core-')),
    !process.env.COMPAT,
  )
  console.log('Cached', cached.length, 'game files')
  await new Promise((resolve) => server.close(resolve))
  equal(server.listening, false)
  const response = await page.reload()
  equal(response.status(), 200)
  await wait()
  await tap('start')
  await page.waitForSelector('#play', { state: 'visible' })
  await tap('dash')
  await page.waitForFunction(() => Number(document.querySelector('#score').textContent) > 0)
  await tap('pause')
  await page.setViewportSize({ width: 804, height: 361 })
  await tap('resume')
  const resources = await page.evaluate(async (fallback) => {
    const paths = [
      'sea/teluk-wide.webp',
      'sea/gerbang.webp',
      'sea/gerbang-wide.webp',
      'sea/palung-wide.webp',
      'sea/palung.webp',
      'sound/water.mp3',
      'sound/arus.mp3',
      fallback ? 'poses/Busur.webp' : 'models/Busur.glb',
    ]
    return Promise.all(paths.map(async (v) => (await (await fetch('./' + v)).arrayBuffer()).byteLength))
  }, !!process.env.COMPAT)
  ok(resources.every((n) => n > 10000))
  equal(errors.length, 0, errors.join('\n'))
  console.log(
    'Offline navigation, feeding, rotation, deep sea assets and audio passed in',
    ios ? 'WebKit' : 'Chromium',
  )
} finally {
  if (server.listening) server.close()
  await browser.close()
}
