import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { skins, types } from '../src/catalog.js'

const server = await createServer({
  server: { host: '127.0.0.1', port: 5186, watch: null, hmr: false, open: false },
  optimizeDeps: { include: ['three', 'three/addons/loaders/GLTFLoader.js'] },
})
await server.listen()
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
})
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 600 } })
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.route('**/__bake__', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Niskala poses</title>' }),
  )
  await page.goto(server.resolvedUrls.local[0] + '__bake__')
  await page.evaluate(async () => {
    window.bake = await (await import('/art/poses.js')).setup()
  })
  await mkdir('public/poses', { recursive: true })
  const targets = [...skins.map((_, i) => ['Niskala' + i, i]), ...types.slice(1).map((t) => [t.id, 0])]
  for (const [id, skin] of targets) {
    if (process.argv.length > 2 && !process.argv.includes(id)) continue
    const { url, clipped } = await page.evaluate(({ id, skin }) => window.bake(id, skin), { id, skin })
    if (!url.startsWith('data:image/webp;base64,')) throw new Error('WebP encoding unavailable')
    const data = Buffer.from(url.split(',')[1], 'base64')
    console.log(id, data.length, 'bytes', clipped.length ? 'clipped frames: ' + clipped.join(',') : 'OK')
    await writeFile('public/poses/' + id + '.webp', data)
    if (clipped.length) process.exitCode = 1
  }
} finally {
  await browser.close()
  await server.close()
}
