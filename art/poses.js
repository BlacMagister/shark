// Render the game's own shaders and Blender models against transparent film.
// Used only by "npm run poses", never imported by the web app.
import { OrthographicCamera } from 'three'
import { Ocean } from '../src/ocean.js'
import { skins } from '../src/catalog.js'
import { frameOf, sheet } from '../src/sheet.js'

export async function setup() {
  const canvas = document.createElement('canvas')
  const world = new Ocean(canvas, 'ultra', { alpha: true })
  await world.init()
  await world.fauna()
  const { renderer, scene, sun, hero, shared, schools } = world
  scene.remove(world.bg, world.dust, world.silhouettes)
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(1)
  sun.shadow.mapSize.setScalar(512)
  Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.004
  const atlas = document.createElement('canvas')
  const ctx = atlas.getContext('2d', { willReadFrequently: true })
  return (id, skin = 0) => {
    const grid = sheet(id)
    const key = grid.hero ? 'Niskala' : id
    const half = grid.fieldWidth / 2
    const halfH = (half * grid.h) / grid.w
    const camera = new OrthographicCamera(-half, half, halfH, -halfH, 0.1, 32)
    camera.position.z = 9
    hero.visible = grid.hero
    for (const batch of Object.values(schools)) batch.visible = false
    if (!grid.hero) schools[key].visible = true
    atlas.width = grid.width
    atlas.height = grid.height
    renderer.setSize(grid.w, grid.h, false)
    shared.uSkin.value.set(skins[skin].color)
    shared.uShow.value = skin ? 1 : 0
    shared.uLive.value = 0
    const clipped = []
    for (let i = 0; i < 24; i++) {
      const [x, y, w, h] = frameOf(grid, i)
      const inspect = i >= 8
      const a = inspect ? 1.1 : (i * Math.PI) / 4 + 0.1
      const yaw = -Math.PI + 0.31 + (inspect ? ((i - 8) * Math.PI) / 8 : 0)
      const pitch = 0.052
      const roll = -0.128
      shared.uTime.value = inspect ? 1 : 2 + Math.sin(a) * 0.22
      if (grid.hero) {
        hero.scale.setScalar(2 / 3.42)
        hero.position.set(0, 0, 0)
        hero.rotation.set(roll, yaw, pitch, 'YZX')
        hero.userData.motion.set(a, 0.84, 0.045 + 0.04 * Math.cos(a), 0.26)
      } else {
        const mesh = schools[key]
        mesh.count = 0
        world.instance(key, 0, 0, 0, yaw, pitch, roll, 2, a, 0.95, 0)
        mesh.instanceMatrix.needsUpdate = true
        mesh.geometry.attributes.motion.needsUpdate = true
      }
      renderer.render(scene, camera)
      ctx.drawImage(canvas, x, y, w, h)
      // Check the alpha of the four edges, to catch clipped fins or tails.
      const edge = [
        [x, y, w, 1],
        [x, y + h - 1, w, 1],
        [x, y, 1, h],
        [x + w - 1, y, 1, h],
      ]
      if (edge.some((rect) => ctx.getImageData(...rect).data.some((v, k) => k % 4 === 3 && v >= 110)))
        clipped.push(i)
    }
    return { url: atlas.toDataURL('image/webp', 0.91), clipped }
  }
}
