// Probe the actual mobile drawing buffer and depth allocation. A changed
// settings label is insufficient to establish that a higher tier rendered.
import { chromium, webkit, devices } from 'playwright'
import { equal, ok } from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const url = process.env.GAME_URL || 'http://127.0.0.1:4173/'
const ios = process.env.BROWSER === 'webkit'
const kind = ios ? 'webkit' : 'chromium'
const folder = 'test-results/' + kind + '-graphics'
await mkdir(folder, { recursive: true })
const browser = await (ios ? webkit : chromium).launch(
  ios
    ? {}
    : {
        executablePath: process.env.CHROMIUM_PATH,
        args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
      },
)
try {
  const errors = []
  const page = await browser.newPage({
    ...devices[ios ? 'iPhone 13' : 'Pixel 7'],
    viewport: { width: 360, height: 690 },
    deviceScaleFactor: 3,
  })
  page.setDefaultTimeout(60000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.addInitScript(() => {
    window.depthSizes = []
    const proto = WebGL2RenderingContext.prototype
    for (const method of ['texImage2D', 'texStorage2D']) {
      const standard = proto[method]
      proto[method] = function (...args) {
        const [, , format, w, h] = args
        if (
          w === h &&
          [
            this.DEPTH_COMPONENT16,
            this.DEPTH_COMPONENT24,
            this.DEPTH_COMPONENT32F,
            this.DEPTH24_STENCIL8,
          ].includes(format)
        )
          window.depthSizes.push(w)
        return standard.apply(this, args)
      }
    }
  })
  const tap = (id) =>
    page
      .locator('[data-action="' + id + '"]:visible')
      .first()
      .tap()
  await page.goto(url)
  await page.waitForSelector('#boot', { state: 'hidden' })
  const rendering = async (name) => {
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))),
        ),
    )
    const info = await page.evaluate(() => {
      const c = document.querySelector('#ocean')
      const gl = c.getContext('webgl2')
      return { width: c.width, height: c.height, shadows: window.depthSizes, gl: gl.getError() }
    })
    console.log(name, info)
    equal(info.gl, 0)
    return info
  }
  const first = await rendering('Automatic')
  ok(first.shadows.includes(1024))
  await tap('settings')
  await tap('quality:ultra')
  const hi = await rendering('Ultra')
  ok(hi.width > first.width)
  ok(hi.shadows.includes(1536))
  await tap('close')
  await page.screenshot({ path: folder + '/ultra.png' })
  await tap('start')
  await page.waitForSelector('#play', { state: 'visible' })
  await rendering('Hunt')
  await page.screenshot({ path: folder + '/ultra-hunt.png', scale: 'css' })
  await tap('pause')
  await tap('settings')
  await tap('quality:low')
  const low = await rendering('Low')
  ok(low.width < first.width)
  await tap('quality:auto')
  const after = await rendering('Auto restored')
  equal(after.width, first.width)
  equal(after.shadows.at(-1), 1024)
  await tap('close')
  await tap('resume')
  await tap('dash')
  await page.waitForFunction(() => Number(document.querySelector('#score').textContent) > 0)
  await tap('pause')
  equal(errors.length, 0, errors.join('\n'))
  console.log(kind, 'graphics changes and gameplay passed')
} finally {
  await browser.close()
}
