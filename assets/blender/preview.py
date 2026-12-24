"""Renders exported .glb files with Cycles, for review only.

blender-local --background --python preview.py -- out.png "name@x,y,z,yaw[,pitch]" ... [--cam x,y,z] [--look x,y,z]
              [--fov 35] [--size 640x480] [--samples 48] [--sun x,y,z] [--fill 0.6] [--die '#2f5f9e'] [--pose node=yaw]
"""
import argparse
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c

ap = argparse.ArgumentParser()
ap.add_argument('out')
ap.add_argument('items', nargs='+')
ap.add_argument('--cam', default='0,6,6')
ap.add_argument('--look', default='0,0,0')
ap.add_argument('--fov', type=float, default=35)
ap.add_argument('--size', default='640x480')
ap.add_argument('--samples', type=int, default=48)
ap.add_argument('--sun', default='-5,6,4')
ap.add_argument('--power', type=float, default=3.4)
ap.add_argument('--fill', type=float, default=.55)
ap.add_argument('--die', default='#2f5f9e')
ap.add_argument('--pose', action='append', default=[])
ap.add_argument('--ground', type=float)
a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])


def vec(s):
    x, y, z = map(float, s.split(','))
    return Vector((x, -z, y))


c.reset()
scene = bpy.context.scene
for item in a.items:
    name, _, at = item.partition('@')
    v = [float(x) for x in at.split(',')] if at else []
    v += [0] * (5 - len(v))
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(c.MODELS, name + '.glb'))
    m = Matrix.Translation((v[0], -v[2], v[1])) @ Matrix.Rotation(math.radians(v[3]), 4, 'Z') @ Matrix.Rotation(math.radians(v[4]), 4, 'X')
    for ob in set(bpy.data.objects) - before:
        for pose in a.pose:
            node, _, yaw = pose.partition('=')
            if ob.name == node:
                if ',' in yaw:
                    ob.location += vec(yaw)
                else:
                    ob.rotation_mode = 'XYZ'
                    ob.rotation_euler.z += math.radians(float(yaw))
        if ob.parent is None:
            ob.matrix_basis = m @ ob.matrix_basis
        if name == 'die' and ob.type == 'MESH':
            mat = ob.data.materials[0].copy()
            mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*np.power(c.rgb(a.die), 2.2), 1)
            mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .22
            ob.data.materials[0] = mat

if a.ground is not None:
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, a.ground))
    mat = bpy.data.materials.new('ground')
    mat.use_nodes = True
    mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.25, .2, .15, 1)
    bpy.context.object.data.materials.append(mat)

sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.data.angle, sun.data.color = a.power, .03, (1, .83, .62)
sun.rotation_euler = vec(a.sun).to_track_quat('Z', 'Y').to_euler()
scene.collection.objects.link(sun)

# Sky above, warm ground bounce below
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
nt = world.node_tree
coord, sep, col = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB')
half = nt.nodes.new('ShaderNodeMapRange')
half.inputs['From Min'].default_value = -1
nt.links.new(coord.outputs['Generated'], sep.inputs[0])
nt.links.new(sep.outputs['Z'], half.inputs['Value'])
nt.links.new(half.outputs[0], col.inputs[0])
el = col.color_ramp.elements
el[0].position, el[0].color = 0, (.16, .1, .06, 1)
el[1].position, el[1].color = 1, (.32, .47, .72, 1)
for pos, color in ((.48, (.3, .2, .13, 1)), (.52, (1.1, .82, .58, 1)), (.68, (.62, .68, .78, 1))):
    e = el.new(pos)
    e.color = color
nt.links.new(col.outputs[0], nt.nodes['Background'].inputs[0])
nt.nodes['Background'].inputs[1].default_value = a.fill * 1.6

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.location = vec(a.cam)
cam.rotation_euler = (vec(a.look) - vec(a.cam)).to_track_quat('-Z', 'Y').to_euler()
cam.data.sensor_fit = 'VERTICAL'
cam.data.angle = math.radians(a.fov)
cam.data.clip_end = 500
scene.collection.objects.link(cam)
scene.camera = cam
r = scene.render
r.engine = 'CYCLES'
r.resolution_x, r.resolution_y = map(int, a.size.split('x'))
r.threads_mode, r.threads = 'FIXED', 3
scene.cycles.samples, scene.cycles.use_denoising = a.samples, False
scene.cycles.max_bounces, scene.cycles.sample_clamp_indirect = 4, 2
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = .35
r.filepath = os.path.abspath(a.out)
bpy.ops.render.render(write_still=True)
