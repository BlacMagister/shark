import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Include the files required to finish a game, even if the player has only
// visited the first bay. Never install a cache mixing assets from two releases.
const assets = []
const files = await readdir('dist', { recursive: true, withFileTypes: true })
for (const f of files) {
  if (!f.isFile() || ['sw.js', 'credits.txt'].includes(f.name)) continue
  // A release must run entirely from code and vector paths.
  if (!/\.(html|js|css|svg|webmanifest)$/.test(f.name)) throw new Error('Unexpected runtime asset: ' + f.name)
  const path = join(f.parentPath, f.name)
  const digest = createHash('sha256')
    .update(await readFile(path))
    .digest('base64')
  const url = f.name === 'index.html' ? './' : './' + path.slice(5).replaceAll('\\', '/')
  assets.push([url, 'sha256-' + digest])
}
assets.sort((a, b) => (a[0] < b[0] ? -1 : 1))
const manifest = JSON.stringify(assets)
const worker = await readFile('scripts/worker.js', 'utf8')
const version = createHash('sha256').update(manifest).update(worker).digest('hex').slice(0, 16)
await writeFile('dist/sw.js', `const release = "${version}"\nconst assets = ${manifest}\n${worker}`)
console.log('Offline:', version, assets.length, 'files')
