// Stream the actual browser meshes to Blender. Only this optional export
// samples a cycle for a timeline. The browser always solves the live rig.
import { bind, project } from '../src/life/raster.js'
import { lengths } from '../src/life/fish.js'
import { buildJelly } from '../src/life/jellies.js'
import { buildReef } from '../src/life/reef.js'
import { Spines } from '../src/life/motion.js'
import { TAU } from '../src/life/shape.js'

const coordinates = (values) => Array.from(values, (v) => Math.round(v * 1e6) / 1e6)
for (const id of [...Object.keys(lengths), 'Ubur', 'Taman', 'Palung']) {
  const reef = id === 'Taman' || id === 'Palung'
  const mesh = id === 'Ubur' ? buildJelly() : reef ? buildReef(id) : bind(id)
  const animation = []
  if (id === 'Niskala') {
    const spine = new Spines()
    const frame = new Float32Array(mesh.xyz.length)
    for (let i = 0; i < 20; i++) {
      const phase = (i * TAU) / 20
      spine.begin()
      spine.pose({}, id, 0, { yaw: 0, pitch: 0, speed: 0.61, seed: phase, roll: 0.114 * Math.cos(phase) })
      spine.data[3] = 0.196 * Math.sin(phase - 0.246)
      project(mesh, spine.data, 0, 0, 0, 0, lengths[id], 0, 0, 0, 0, 0, frame)
      animation.push(coordinates(frame))
    }
  }
  const packet = {
    id,
    reef,
    xyz: coordinates(mesh.xyz),
    pigment: Array.from(mesh.pigment),
    index: Array.from(mesh.index),
    uv: coordinates(mesh.uv),
    animation,
  }
  process.stdout.write(JSON.stringify(packet) + '\n')
}
