# Models the potter's things around the table and exports modelos/ceramica.glb.
# Run it headless: blender -b --python scripts/ceramica-blender.py -- modelos/ceramica.glb
# Shapes stay chunky and materials are flat colours: esmalte.js gives them their glaze and their ink outline.
import math
import sys

import bmesh
import bpy
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)

PALETTE = {
    'Barro': (.72, .29, .15), 'Barro oscuro': (.45, .16, .09), 'Cobalto': (.07, .2, .55), 'Crema': (.95, .88, .72),
    'Miel': (.9, .58, .1), 'Verde': (.08, .42, .27), 'Naranja': (.95, .42, .06), 'Rojo': (.75, .1, .1),
    'Laton': (.78, .55, .2), 'Tinta': (.05, .03, .06), 'Hollin': (.09, .03, .03), 'Fuego': (1, .5, .12),
    'Luz': (1, .82, .42), 'Madera': (.5, .28, .13), 'Plato': (.95, .9, .8), 'Azulejo': (.95, .9, .8),
}
materials = {}
for name, color in PALETTE.items():
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*color, 1)
    materials[name] = material


def finish(mesh, name, mats, smooth=True):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for mat in mats:
        mesh.materials.append(materials[mat])
    for polygon in mesh.polygons:
        polygon.use_smooth = smooth
    return obj


def lathe(name, profile, segments=28, squash=1.0):
    """Turns a profile of (radius, height, material) points; each material paints the band that starts at its point."""
    mats = list(dict.fromkeys(point[2] for point in profile))
    bm = bmesh.new()
    rings = []
    for radius, height, _ in profile:
        if radius < 1e-4:
            rings.append([bm.verts.new((0, 0, height))])
        else:
            rings.append([bm.verts.new((radius * math.cos(a), radius * squash * math.sin(a), height))
                          for a in (i * math.tau / segments for i in range(segments))])
    for index, (low, high) in enumerate(zip(rings, rings[1:])):
        for i in range(segments):
            j = (i + 1) % segments
            corners = [low[i % len(low)], low[j % len(low)], high[j % len(high)], high[i % len(high)]]
            face = bm.faces.new(list(dict.fromkeys(corners)))
            face.material_index = mats.index(profile[index][2])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    return finish(mesh, name, mats)


def tube(name, points, radius, mat, segments=8, closed=False):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius
    curve.bevel_resolution = segments // 4
    curve.resolution_u = 6
    curve.use_fill_caps = True
    spline = curve.splines.new('NURBS')
    spline.points.add(len(points) - 1)
    for target, point in zip(spline.points, points):
        target.co = (*point, 1)
    spline.use_endpoint_u = True
    spline.use_cyclic_u = closed
    spline.order_u = 3
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(obj)
    return finish(mesh, name, [mat])


def box(name, size, at, mat, bevel=.05, turn=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', profile=.6)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    obj = finish(mesh, name, [mat])
    obj.location = at
    obj.rotation_euler = turn
    return obj


def ball(name, radius, at, mat, scale=(1, 1, 1), turn=(0, 0, 0), detail=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=radius)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    obj = finish(mesh, name, [mat])
    obj.location, obj.scale, obj.rotation_euler = at, scale, turn
    return obj


def join(name, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    parts[0].name = parts[0].data.name = name
    return parts[0]


def subtract(target, cutter, mat):
    target.data.materials.append(materials[mat])
    cutter.data.materials.clear()
    cutter.data.materials.append(materials[mat])
    modifier = target.modifiers.new('hueco', 'BOOLEAN')
    modifier.object, modifier.operation, modifier.solver = cutter, 'DIFFERENCE', 'EXACT'
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter)


# --- Moorish kiln: a lime-washed dome with a tiled belt and a brick horseshoe mouth, facing -Y (glTF +Z).
dome = lathe('Cupula', [(0, 0, 'Barro oscuro'), (2.35, 0, 'Barro oscuro'), (2.42, .12, 'Barro'), (2.4, .62, 'Cobalto'), (2.38, .98, 'Crema'),
                        (2.3, 1.5, 'Crema'), (2.12, 2.05, 'Crema'), (1.8, 2.55, 'Crema'), (1.35, 2.95, 'Crema'), (.85, 3.2, 'Crema'),
                        (.52, 3.3, 'Barro'), (.5, 3.95, 'Barro oscuro'), (.62, 4.0, 'Barro oscuro'), (.62, 4.16, 'Hollin'), (.36, 4.16, 'Hollin'), (0, 3.9, 'Hollin')], 36)
RADIUS, CENTRE, SPRING = .86, 1.12, .42
arch = [(-RADIUS * math.cos(SPRING), .16)]
arch += [(RADIUS * math.cos(a), CENTRE + RADIUS * math.sin(a)) for a in
         (math.pi + SPRING - i * (math.pi + 2 * SPRING) / 20 for i in range(21))]
arch += [(RADIUS * math.cos(SPRING), .16)]
bm = bmesh.new()
front = [bm.verts.new((x, -3.2, z)) for x, z in arch]
back = [bm.verts.new((x, -.35, z)) for x, z in arch]
bm.faces.new(front)
bm.faces.new(back)
for i in range(len(arch)):
    j = (i + 1) % len(arch)
    bm.faces.new((front[i], front[j], back[j], back[i]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
cut_mesh = bpy.data.meshes.new('Hueco')
bm.to_mesh(cut_mesh)
cutter = bpy.data.objects.new('Hueco', cut_mesh)
bpy.context.collection.objects.link(cutter)
subtract(dome, cutter, 'Hollin')
parts = [dome]
COUNT = 13
for i in range(COUNT):
    a = math.pi + SPRING - (i + .5) * (math.pi + 2 * SPRING) / COUNT
    reach = RADIUS + .2
    parts.append(box('Dovela', (.4, .42, .245), (reach * math.cos(a), -2.2, CENTRE + reach * math.sin(a)),
                     'Barro' if i % 2 else 'Miel', .035, (0, -a, 0)))
for side in (-1, 1):
    parts.append(box('Jamba', (.4, .42, .5), (side * (RADIUS * math.cos(SPRING) + .24), -2.3, .42), 'Barro', .035))
parts.append(box('Umbral', (2.5, .7, .2), (0, -2.45, .1), 'Barro oscuro', .05))
for i, (x, y, r) in enumerate([(-.45, -1.35, .24), (0, -1.6, .28), (.42, -1.3, .25), (.2, -1.0, .3), (-.2, -.95, .28)]):
    parts.append(ball('Brasa', r, (x, y, .3), 'Fuego', (1, 1, .8), (i, i * 2, 0), 1))
join('Horno', parts)

# --- Lantern: six-sided brass frame with glowing glass.
parts = [lathe('Base', [(0, 0, 'Laton'), (.5, 0, 'Laton'), (.52, .1, 'Laton'), (.4, .16, 'Laton'), (.4, .2, 'Luz'), (.46, .7, 'Luz'), (.4, 1.2, 'Laton'),
                        (.56, 1.22, 'Laton'), (.56, 1.3, 'Laton'), (.34, 1.55, 'Laton'), (.12, 1.78, 'Laton'), (.12, 1.9, 'Laton'), (0, 1.92, 'Laton')], 6)]
for i in range(6):
    a = i * math.tau / 6
    parts.append(tube('Varilla', [(r * math.cos(a), r * math.sin(a), z) for r, z in ((.42, .15), (.49, .7), (.42, 1.24))], .035, 'Laton'))
parts.append(tube('Asa', [(.24 * math.cos(a), 0, 2.08 + .24 * math.sin(a)) for a in (i * math.tau / 10 for i in range(10))], .035, 'Laton', closed=True))
join('Farol', parts)

# --- Big jar with cobalt bands.
lathe('Tinaja', [(0, 0, 'Barro'), (.62, 0, 'Barro'), (.68, .1, 'Crema'), (1.05, .75, 'Cobalto'), (1.18, 1.05, 'Crema'), (1.24, 1.45, 'Crema'),
                 (1.18, 1.85, 'Miel'), (1.1, 2.05, 'Cobalto'), (.92, 2.3, 'Crema'), (.62, 2.55, 'Crema'), (.56, 2.75, 'Cobalto'), (.72, 2.95, 'Cobalto'),
                 (.7, 3.03, 'Hollin'), (.5, 2.92, 'Hollin'), (0, 2.7, 'Hollin')], 32)

# --- Botijo: the clay water jug, with ring handle and two spouts.
parts = [lathe('Cuerpo', [(0, 0, 'Barro'), (.5, 0, 'Barro'), (.55, .08, 'Barro'), (.86, .45, 'Crema'), (.94, .72, 'Crema'), (.88, 1.0, 'Barro'),
                          (.62, 1.28, 'Barro'), (.3, 1.42, 'Barro'), (0, 1.46, 'Barro')], 28)]
parts.append(tube('Asa', [(-.42, 0, 1.3), (-.4, 0, 1.75), (0, 0, 1.98), (.4, 0, 1.75), (.42, 0, 1.3)], .1, 'Barro'))
mouth = lathe('Boca', [(.17, 0, 'Barro'), (.14, .32, 'Barro'), (.22, .42, 'Barro oscuro'), (.12, .42, 'Hollin'), (0, .34, 'Hollin')], 14)
mouth.location, mouth.rotation_euler = (.66, 0, 1.08), (0, .75, 0)
spout = lathe('Pitorro', [(.15, 0, 'Barro'), (.06, .5, 'Barro'), (0, .52, 'Hollin')], 12)
spout.location, spout.rotation_euler = (-.64, 0, 1.08), (0, -.7, 0)
join('Botijo', parts + [mouth, spout])

# --- Stack of plates; the top one gets top-down UVs for the painted decoration.
parts = [lathe('Pila', [point for i in range(4) for point in (
    (.6, i * .13, 'Barro'), (1.15, i * .13 + .1, 'Cobalto' if i % 2 else 'Miel'), (1.17, i * .13 + .125, 'Crema'))] + [(.7, .5, 'Crema'), (0, .5, 'Crema')], 32)]
top = lathe('Plato de arriba', [(0, .5, 'Plato'), (.75, .5, 'Plato'), (1.2, .64, 'Plato'), (1.24, .68, 'Plato'), (1.18, .7, 'Plato'), (.74, .57, 'Plato'), (0, .56, 'Plato')], 36)
uv = top.data.uv_layers.new(name='UVMap')
for loop in top.data.loops:
    co = top.data.vertices[loop.vertex_index].co
    uv.data[loop.index].uv = (.5 + co.x / 2.5, .5 + co.y / 2.5)
join('Platos', [top] + parts)

# --- Bowl of oranges.
parts = [lathe('Cuenco', [(0, 0, 'Barro'), (.5, 0, 'Barro'), (.55, .1, 'Cobalto'), (.98, .42, 'Crema'), (1.16, .7, 'Cobalto'), (1.18, .78, 'Cobalto'),
                          (1.08, .78, 'Crema'), (.85, .45, 'Crema'), (0, .28, 'Crema')], 32)]
for i, (x, y, z) in enumerate([(-.42, -.3, .72), (.44, -.24, .74), (-.02, .42, .74), (.02, -.02, 1.16)]):
    parts.append(ball('Naranja', .42, (x, y, z), 'Naranja', (1, 1, .95)))
    parts.append(ball('Rabito', .06, (x, y, z + .4), 'Verde', detail=1))
for x, y, z, turn in ((.3, .12, 1.5, .5), (-.24, .16, 1.48, 2.4)):
    parts.append(ball('Hoja', .3, (x, y, z), 'Verde', (1, .46, .1), (.25, .3, turn)))
join('Naranjas', parts)

# --- Geranium in a glazed pot.
parts = [lathe('Maceta', [(0, 0, 'Barro'), (.6, 0, 'Barro'), (.78, .6, 'Verde'), (.86, .86, 'Barro'), (1.0, .9, 'Barro'), (1.02, 1.16, 'Barro'),
                          (.86, 1.16, 'Barro oscuro'), (0, 1.06, 'Barro oscuro')], 28)]
for i in range(15):
    a = i * 2.399
    r = .28 + .62 * ((i * 7) % 15) / 15
    parts.append(ball('Hoja', .4, (r * math.cos(a), r * math.sin(a), 1.35 + .55 * (1 - r) + (i % 3) * .12), 'Verde', (1, .86, .34), (.45 * math.sin(a), -.45 * math.cos(a), a)))
for x, y, z in ((.12, -.3, 2.3), (-.5, .1, 2.12), (.52, .3, 2.16), (.62, -.42, 1.86), (-.3, -.62, 1.9)):
    for i in range(5):
        a = i * math.tau / 5
        parts.append(ball('Petalo', .15, (x + .15 * math.cos(a), y + .15 * math.sin(a), z), 'Rojo', (1, 1, .7), detail=1))
    parts.append(ball('Boton', .09, (x, y, z + .09), 'Miel', detail=1))
join('Geranio', parts)

# --- Jar of brushes.
parts = [lathe('Bote', [(0, 0, 'Crema'), (.42, 0, 'Crema'), (.5, .3, 'Cobalto'), (.5, .52, 'Crema'), (.44, .9, 'Cobalto'), (.48, 1.0, 'Cobalto'), (.38, 1.0, 'Hollin'), (0, .8, 'Hollin')], 24)]
for a, lean, height, tip in ((.3, .26, 1.9, 'Rojo'), (2.2, .3, 2.1, 'Cobalto'), (3.9, .22, 2.3, 'Verde'), (5.2, .3, 1.8, 'Miel')):
    direction = Vector((math.cos(a) * lean, math.sin(a) * lean, 1)).normalized()
    parts.append(tube('Mango', [tuple(direction * d) for d in (.4, height * .6, height)], .05, 'Madera'))
    parts.append(ball('Pelo', .13, tuple(direction * (height + .16)), tip, (.75, .75, 1.7), (-math.sin(a) * lean, math.cos(a) * lean, 0)))
join('Pinceles', parts)

# --- Tiles waiting to be fired.
parts = [box('Losa', (1.5, 1.5, .16), (.05 * (i % 2), .04 * ((i + 1) % 3), .08 + i * .17), 'Barro' if i % 2 else 'Crema', .04, (0, 0, (i - 1) * .1)) for i in range(4)]
face = box('Losa pintada', (1.5, 1.5, .16), (0, 0, .76), 'Azulejo', .04, (0, 0, .35))
uv = face.data.uv_layers.new(name='UVMap')
for loop in face.data.loops:
    co = face.data.vertices[loop.vertex_index].co
    uv.data[loop.index].uv = (.5 + co.x / 1.5, .5 + co.y / 1.5)
join('Azulejos', [face] + parts)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True, export_animations=False, export_texcoords=True)
for obj in bpy.data.objects:
    print('PIEZA', obj.name, [round(v, 2) for v in obj.dimensions], len(obj.data.polygons))
