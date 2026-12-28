"""Send the JavaScript geometry and a swim cycle to an editable Blender scene.

Run with npm run models. This is a one-way export for inspection. The game
does not read this file or load data from Blender.
"""
from pathlib import Path
import json
import subprocess
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.image_settings.file_format = 'PNG'
scene.render.resolution_percentage = 100
scene.render.resolution_x = 1600
scene.render.resolution_y = 1000
scene.world = bpy.data.worlds.new('Laut')
scene.world.color = (.035, .1, .16)
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
creatures = bpy.data.collections.new('01  •  Penghuni laut')
reef = bpy.data.collections.new('02  •  Terumbu')
studio = bpy.data.collections.new('03  •  Cahaya dan kamera')
for col in (creatures, reef, studio):
    scene.collection.children.link(col)

def pbr(name,rough,metal):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    pigment = nodes.new('ShaderNodeVertexColor')
    pigment.layer_name = 'Pigmen'
    pigment.location = (-310,260)
    mat.node_tree.links.new(pigment.outputs['Color'],bsdf.inputs['Base Color'])
    return mat

skin = pbr('Sisik  •  sutra',.38,.17)
stone = pbr('Karang  •  kapur',.79,.02)


positions = {
    'Niskala': (0, 0, 1.23),
    'NiskalaLite': (0, 0, -4.1),
    'Busur': (.15, 0, -2.34),
    'Bara': (0, 0, -.52),
    'Pari': (-4.4, 0, 2.24),
    'Ubur': (3, 0, -4.01),
    'Kawanan': (5.43, 0, -2.95),
    'Taman': (-4.63, 0, -1.43),
    'Palung': (-4.63, 0, -4.49),
}
for i, name in enumerate(('Teri', 'Kepe', 'Botana', 'Cakalang', 'Lepu', 'Napoleon', 'Barakuda')):
    positions[name] = (3 + (i % 2) * 2.43, 0, 2.54 - (i // 2) * 1.83)

regions = {0:'Badan', 10:'Sirip punggung', 27:'Sirip dada', 48:'Insang',
           63:'Rahang', 86:'Ekor', 100:'Mata'}
scene.frame_start, scene.frame_end = 1, 60
scene.render.fps = 30


def coordinates(flat):
    # Game coordinates +Y up, +Z toward camera -> Blender +Z up, -Y toward camera.
    return [(x, -z, y) for x, y, z in zip(flat[::3], flat[1::3], flat[2::3])]


def timeline(obj, samples):
    if not samples:
        return
    obj.shape_key_add(name="Basis", from_mix=False)
    for i, frame in enumerate(samples):
        key = obj.shape_key_add(name=f"Kayuh {i+1:02}", from_mix=False)
        key.data.foreach_set('co', [v for p in coordinates(frame) for v in p])
        t = i*3+1
        for offset, value in ((-3, 0), (0, 1), (3, 0)):
            key.value = value
            key.keyframe_insert('value', frame=t+offset)
            if i == 0:
                key.keyframe_insert('value', frame=t+offset+60)
    for curve in obj.data.shape_keys.animation_data.action.fcurves:
        for point in curve.keyframe_points:
            point.interpolation = 'LINEAR'


def create(spec):
    name = spec['id']
    mesh = bpy.data.meshes.new(name)
    faces = spec['index']
    mesh.from_pydata(coordinates(spec['xyz']), [], list(zip(faces[::3], faces[1::3], faces[2::3])))
    mesh.update()
    mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
    colors = mesh.color_attributes.new(name='Pigmen', type='BYTE_COLOR', domain='POINT')
    c = spec['pigment']
    colors.data.foreach_set('color_srgb', [v/255 for i in range(0,len(c),3) for v in (*c[i:i+3],255)])
    mesh.color_attributes.active_color_index = 0
    uv = mesh.uv_layers.new(name='Arus')
    pairs = spec['uv']
    uv.data.foreach_set('uv', [v for loop in mesh.loops for v in pairs[loop.vertex_index*2:loop.vertex_index*2+2]])
    obj = bpy.data.objects.new(name, mesh)
    (reef if spec['reef'] else creatures).objects.link(obj)
    mesh.materials.append(stone if spec['reef'] else skin)
    obj.location = positions[name]
    if name == 'Pari':
        obj.rotation_euler.x = .7
    if name == 'NiskalaLite':
        obj.hide_render = True
        obj.hide_set(True)
    groups = {}
    for i, k in enumerate(pairs[1::2]):
        if name == 'Ubur':
            group = 'Lengan' if k > 0 else 'Lonceng'
        elif spec['reef']:
            group = 'Lentur' if k > 0 else 'Batu'
        else:
            group = regions[round(k*100)]
        groups.setdefault(group, []).append(i)
        if pairs[i*2] > .2:
            groups.setdefault('Pendar', []).append(i)
    for group, ids in groups.items():
        obj.vertex_groups.new(name=group).add(ids, 1, 'REPLACE')
    timeline(obj, spec['animation'])
    print(name, len(mesh.vertices), 'vertices,', len(mesh.polygons), 'faces')
    return obj


with subprocess.Popen(['node', str(ROOT/'art'/'geometry.mjs')], cwd=ROOT,
                      text=True, stdout=subprocess.PIPE) as node:
    for line in node.stdout:
        create(json.loads(line))
    if node.wait():
        raise RuntimeError('The JavaScript geometry generator failed')

assert len(creatures.objects) == 14 and len(reef.objects) == 2
hero = creatures.objects['Niskala']
scene.frame_set(1)

def look(o,p,target):
    o.location=p
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()

def softbox(pos,c,power,width):
    lamp=bpy.data.lights.new('Pendar',type='AREA')
    lamp.energy=power
    lamp.color=c
    lamp.shape='DISK'
    lamp.size=width
    ob=bpy.data.objects.new('Cahaya',lamp)
    studio.objects.link(ob)
    look(ob,pos,(0,0,0))

softbox((3,-4,6),(.81,.97,1),1200,6)
softbox((-3,-3,2),(.54,.85,1),491,5)
softbox((0,3,4),(.21,.82,1),1266,4)
softbox((3,-3,-6),(.37,.65,1),425,6)
camera=bpy.data.objects.new('Kamera',bpy.data.cameras.new('Katalog'))
studio.objects.link(camera)
camera.data.type='ORTHO'
camera.data.ortho_scale=15.68
scene.camera=camera
look(camera,(0,-17,1.94),(0,0,-.79))
scene.render.engine='CYCLES'
scene.cycles.samples=32
scene.cycles.use_denoising=False
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.014,.081,.181,1)
scene.render.resolution_x=1680
scene.render.resolution_y=1080
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='VERTEX'
        space.shading.light='STUDIO'
        space.shading.show_cavity=True
        space.overlay.show_overlays=False
        space.region_3d.view_perspective='CAMERA'
        space.region_3d.view_camera_zoom=8
bpy.ops.object.select_all(action='DESELECT')
hero.select_set(True)
bpy.context.view_layer.objects.active=hero
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art'/'Niskala.blend'),compress=True)
