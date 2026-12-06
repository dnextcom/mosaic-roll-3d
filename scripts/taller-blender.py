# Builds the workshop props around the game table and exports them to modelos/taller.glb.
# Run with Blender's Python module:  python scripts/taller-blender.py
# Then shrink it (quantized vertices load natively in three.js, no decoder needed):
#   npx @gltf-transform/cli weld modelos/taller.glb modelos/taller.glb && npx @gltf-transform/cli quantize modelos/taller.glb modelos/taller.glb
# Coordinates are given in the game's frame (x right, y up, z toward the player); at() converts them to Blender (z up).
import math
import os
import random

import bpy  # bmesh only exists once bpy is loaded
import bmesh

random.seed(7)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'modelos', 'taller.glb')
BENCH = -0.89  # height of the workbench top in the game


def at(x, y, z):
    return (x, -z, y)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# Start from an empty scene before any material is made (resetting later would delete them).
reset()
materials = {}


def material(name, color, roughness=.5, metallic=0., emission=None, strength=0.):
    """Flat PBR material; the game swaps names starting with Esmalte/Ladrillo/Madera/Plato for richer ones."""
    if name in materials:
        return materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1)
        bsdf.inputs['Emission Strength'].default_value = strength
    materials[name] = mat
    return mat


def srgb(hex_color):
    value = hex_color.lstrip('#')
    channels = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in channels)


GLAZES = {
    'Esmalte cobalto': srgb('#24418F'), 'Esmalte azafran': srgb('#D99A22'), 'Esmalte esmeralda': srgb('#3F7A5C'),
    'Esmalte terracota': srgb('#A9472A'), 'Esmalte crema': srgb('#EFE7D6'), 'Esmalte amatista': srgb('#5B3E7A'),
}
for name, color in GLAZES.items():
    material(name, color, .2)
TERRACOTTA = material('Terracota', srgb('#B7643F'), .85)
CLAY = material('Arcilla', srgb('#A8735A'), .8)
DAMP = material('Trapo', srgb('#E6DCCB'), .95)
WOOD = material('Madera', srgb('#8A6440'), .6)
DARK_WOOD = material('Madera oscura', srgb('#5A3A24'), .55)
BRICK = material('Ladrillo', srgb('#A9583A'), .9)
BRASS = material('Laton', srgb('#B8954A'), .3, 1.)
SOIL = material('Tierra', srgb('#3B2A1E'), 1.)
LEAF = material('Hoja', srgb('#4E7A45'), .55)
CLOTH = material('Tela', srgb('#B89B74'), .95)
CORD = material('Cordel', srgb('#D8C39A'), .9)
SPONGE = material('Esponja', srgb('#D9B66A'), 1.)
FIRE = material('Fuego', srgb('#FF8A3D'), .6, 0, srgb('#FF7A2A'), 6.)
SOOT = material('Hollin', srgb('#2A211C'), 1.)
COFFEE = material('Cafe', srgb('#3A2416'), .15)
PLATE = material('Plato', srgb('#F2ECDF'), .2)
TILE = material('Azulejo', srgb('#F2ECDF'), .3)
PAPER = material('Papel', srgb('#F4EFE4'), .9)
BRISTLE = material('Cerda', srgb('#C9B48C'), .8)
GOLD = material('Oro', srgb('#C9A227'), .3, 1.)


def finish(obj, smooth=True, bevel=0., subdivide=0):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    if bevel:
        mod = obj.modifiers.new('Bisel', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
    if subdivide:
        mod = obj.modifiers.new('Suave', 'SUBSURF')
        mod.levels = subdivide
        mod.render_levels = subdivide
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if smooth:
        bpy.ops.object.shade_smooth()
    obj.select_set(False)
    return obj


def link(name, bm, mat):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def lathe(name, profile, mat, segments=40, location=(0, 0, 0)):
    """Spins a (radius, height) profile around the vertical axis, like a pot on the wheel."""
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0, h)) for r, h in profile]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, axis=(0, 0, 1), cent=(0, 0, 0), angle=math.tau, steps=segments, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    top = max(h for _, h in profile) or 1
    uv = bm.loops.layers.uv.new()
    for face in bm.faces:
        us = [(math.atan2(loop.vert.co.y, loop.vert.co.x) / math.tau) % 1 for loop in face.loops]
        # Faces that straddle the seam would squeeze the whole texture into one strip: unwrap them past 1.
        if max(us) - min(us) > .5:
            us = [u + 1 if u < .5 else u for u in us]
        for loop, u in zip(face.loops, us):
            loop[uv].uv = (u, loop.vert.co.z / top)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = link(name, bm, mat)
    obj.location = location
    return finish(obj)


def box(name, size, mat, location, bevel=.03, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    try:
        bpy.ops.uv.cube_project(cube_size=1.5)
    except RuntimeError:
        bpy.ops.uv.smart_project()
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.data.materials.append(mat)
    return finish(obj, smooth=False, bevel=bevel)


def cylinder(name, radius, depth, mat, location, rotation=(0, 0, 0), vertices=24):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=vertices, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return finish(obj, smooth=True, bevel=min(radius, depth) * .15)


def tube(name, points, radius, mat):
    """A bent rod along points (handles, cords)."""
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius
    curve.bevel_resolution = 4
    spline = curve.splines.new('NURBS')
    spline.points.add(len(points) - 1)
    for point, co in zip(spline.points, points):
        point.co = (*co, 1)
    spline.use_endpoint_u = True
    spline.order_u = 3
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    obj.select_set(False)
    return obj


def group(name, objects, location=(0, 0, 0), rotation_z=0.):
    """Joins pieces into one object (one draw call per material in the game)."""
    for obj in objects:
        apply(obj)
        # One texture layer per piece, all named alike, so joining keeps every piece's own mapping.
        layers = obj.data.uv_layers
        while len(layers) > 1:
            layers.remove(layers[-1])
        if not len(layers):
            layers.new(name='UVMap')
        layers[0].name = 'UVMap'
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    obj.location = location
    obj.rotation_euler[2] = rotation_z
    obj.select_set(False)
    return obj


# ---------- Pottery profiles (radius, height) ----------
def vase_profile(height, belly, neck, lip):
    wall = .07
    out = [(0, 0), (belly * .55, 0), (belly * .9, height * .12), (belly, height * .35), (belly * .85, height * .6),
           (neck, height * .82), (neck * .95, height * .92), (lip, height)]
    inner = [(lip - wall, height), (neck * .95 - wall, height * .92), (neck - wall, height * .82)]
    return out + inner + [(neck - wall * 1.2, height * .7)]


def bowl_profile(radius, height):
    wall = .06
    return [(0, 0), (radius * .45, 0), (radius * .8, height * .4), (radius, height), (radius - wall, height),
            (radius * .78 - wall, height * .42), (radius * .4, wall), (0, wall)]


def plate_profile(radius):
    return [(0, 0), (radius * .55, 0), (radius * .62, .05), (radius * .92, .1), (radius, .16), (radius - .05, .16),
            (radius * .88, .12), (radius * .6, .08), (0, .08)]


def planar_uv(obj, radius):
    """Top-down UVs for flat round pieces, so a painted plate reads as a plate."""
    uv = obj.data.uv_layers.active or obj.data.uv_layers.new()
    for loop in obj.data.loops:
        co = obj.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (co.x / (2 * radius) + .5, co.y / (2 * radius) + .5)
    return obj


def apply(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)
    return obj


def pot(name, height, belly, neck, lip, glaze, handle=False, segments=36):
    body = lathe(name, vase_profile(height, belly, neck, lip), glaze, segments)
    parts = [body]
    if handle:
        parts.append(tube(name + ' asa', [(neck * .9, 0, height * .8), (belly * 1.3, 0, height * .78), (belly * 1.38, 0, height * .52),
                                          (belly * .97, 0, height * .36)], height * .035, glaze))
    return group(name, parts)


def place(obj, x, z, turn=0., lift=0.):
    """Stands a finished prop on the bench at game coordinates (x, z), turned around the vertical axis."""
    obj.location = at(x, BENCH + lift, z)
    obj.rotation_euler[2] = turn
    return obj


def kiln():
    """Wood-fired kiln: brick dome on a plinth, arched mouth with embers, and a chimney."""
    dome = lathe('Cupula', [(0, 4.2), (1.2, 4.05), (2.1, 3.45), (2.55, 2.4), (2.65, 1.2), (2.7, 0), (0, 0)], BRICK, 36)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -2.4, 1.0))
    mouth = bpy.context.active_object
    mouth.scale = (2.2, 1.6, 2.0)
    # The cutter carries no texture layer, so the dome keeps its own brick mapping after the cut.
    while mouth.data.uv_layers:
        mouth.data.uv_layers.remove(mouth.data.uv_layers[0])
    mouth.select_set(False)
    cut = dome.modifiers.new('Boca', 'BOOLEAN')
    cut.object = mouth
    cut.operation = 'DIFFERENCE'
    bpy.context.view_layer.objects.active = dome
    dome.select_set(True)
    bpy.ops.object.modifier_apply(modifier='Boca')
    dome.select_set(False)
    bpy.data.objects.remove(mouth)
    arch = tube('Arco', [(-1.15, -2.62, 0), (-1.15, -2.62, 1.6), (0, -2.62, 2.35), (1.15, -2.62, 1.6), (1.15, -2.62, 0)], .2, BRICK)
    inner = lathe('Interior', [(0, 3.7), (2.2, 2.2), (2.3, 0), (0, 0)], SOOT, 24)
    glow = lathe('Brasas', [(0, .45), (1.4, .3), (1.8, 0), (0, 0)], FIRE, 24)
    glow.location = (0, -.6, 0)
    logs = [cylinder(f'Lena {i}', .16, 1.6, DARK_WOOD, (x, -3.6, .17 + y), rotation=(0, math.radians(90), math.radians(r)), vertices=10)
            for i, (x, y, r) in enumerate([(-.3, 0, 8), (.25, 0, -6), (0, .3, 2)])]
    chimney = cylinder('Chimenea', .42, 2.2, BRICK, (0, .9, 4.6), vertices=16)
    plinth = box('Zocalo', (6.0, 6.6, .4), BRICK, (0, -.3, -.2), bevel=.06)
    return group('Horno', [dome, arch, inner, glow, *logs, chimney, plinth])


def plant():
    plant_pot = lathe('Maceta', [(0, 0), (.55, 0), (.75, 1.25), (.82, 1.3), (.82, 1.42), (.72, 1.42), (.66, 1.3), (0, 1.2)], TERRACOTTA, 32)
    soil = cylinder('Tierra', .68, .05, SOIL, (0, 0, 1.3), vertices=24)
    leaves = []
    for i in range(16):
        turn = i * 2.4
        length = random.uniform(1.5, 2.6)
        tilt = random.uniform(.3, .95)
        leaf = lathe(f'Hoja {i}', [(0, 0), (.2, length * .3), (.15, length * .75), (0, length)], LEAF, 6)
        leaf.scale = (1, .22, 1)
        leaf.rotation_euler = (tilt * math.cos(turn), tilt * math.sin(turn), turn)
        leaf.location = (0, 0, 1.25)
        leaves.append(apply(leaf))
    return group('Planta', [plant_pot, soil, *leaves])


def dice_bag():
    profile = [(0, 0), (.7, .04), (1.1, .4), (1.12, .9), (.8, 1.3), (.4, 1.55), (.34, 1.68), (.52, 1.95), (.46, 2.02), (.3, 1.9), (0, 1.8)]
    bag = lathe('Saco', profile, CLOTH, 32)
    bm = bmesh.new()
    bm.from_mesh(bag.data)
    for v in bm.verts:
        # Soft folds in the cloth, stronger at the gathered neck.
        folds = .05 + .07 * max(0, v.co.z - 1.2)
        wobble = 1 + folds * math.sin(math.atan2(v.co.y, v.co.x) * 7 + v.co.z * 2)
        v.co.x *= wobble
        v.co.y *= wobble
    bm.to_mesh(bag.data)
    bm.free()
    cord = tube('Cordel', [(.37 * math.cos(a), .37 * math.sin(a), 1.62) for a in [i * math.tau / 10 for i in range(11)]], .04, CORD)
    tail = tube('Cordel cola', [(.37, 0, 1.62), (.7, .1, 1.4), (1.0, .3, .9), (1.2, .5, .1)], .04, CORD)
    return group('Bolsa de dados', [bag, cord, tail])


def score_pad():
    """The score sheet and its pencil: low, so it never hides the hand."""
    pad = box('Libreta', (2.6, 3.4, .14), PAPER, (0, 0, .07), bevel=.02)
    back = box('Tapa', (2.7, 3.5, .06), DARK_WOOD, (0, 0, .02), bevel=.02)
    rings = [tube(f'Anilla {i}', [(-.9 + i * .3, 1.62, .03), (-.9 + i * .3, 1.78, .16), (-.9 + i * .3, 1.62, .2)], .03, BRASS) for i in range(7)]
    pencil = cylinder('Lapiz', .09, 2.6, materials['Esmalte azafran'], (0, 0, 0), rotation=(0, math.radians(90), 0), vertices=6)
    tip = lathe('Punta', [(0, 0), (.09, 0), (0, .35)], materials['Esmalte crema'], 6)
    tip.rotation_euler = (0, math.radians(90), 0)
    tip.location = (1.3, 0, 0)
    apply(tip)
    lead = group('Lapiz entero', [pencil, tip])
    lead.location = (.2, -.4, .3)
    lead.rotation_euler = (0, 0, math.radians(-30))
    apply(lead)
    return group('Libreta', [pad, back, *rings, lead])


def glaze_jar(index, glaze):
    jar = lathe(f'Bote {index}', bowl_profile(.85, 1.4), materials['Esmalte crema'], 32)
    fill = cylinder(f'Esmalte {index}', .74, .05, materials[glaze], (0, 0, 1.15), vertices=32)
    return group(f'Bote de esmalte {index}', [jar, fill])


def brush():
    handle = cylinder('Mango', .07, 2.6, DARK_WOOD, (0, 0, 1.3), vertices=10)
    ferrule = cylinder('Virola', .09, .3, BRASS, (0, 0, -.08), vertices=12)
    bristles = lathe('Cerdas', [(0, -.8), (.04, -.75), (.12, -.45), (.1, -.22), (0, -.18)], BRISTLE, 12)
    return group('Pincel', [handle, ferrule, bristles])


def mug():
    cup = lathe('Taza', [(0, 0), (.62, 0), (.72, .15), (.75, 1.5), (.68, 1.5), (.64, .2), (0, .16)], materials['Esmalte terracota'], 32)
    coffee = cylinder('Cafe', .64, .03, COFFEE, (0, 0, 1.22), vertices=32)
    ear = tube('Asa taza', [(.7, 0, 1.22), (1.2, 0, 1.12), (1.24, 0, .6), (.72, 0, .45)], .09, materials['Esmalte terracota'])
    return group('Taza de cafe', [cup, coffee, ear])


def tile_crate():
    parts = [box('Caja fondo', (3.4, 2.4, .14), WOOD, (0, 0, .07))]
    for x, y, sx, sy in [(0, 1.2, 3.4, .14), (0, -1.2, 3.4, .14), (1.7, 0, .14, 2.4), (-1.7, 0, .14, 2.4)]:
        parts.append(box('Caja lado', (sx, sy, 1.0), WOOD, (x, y, .5)))
    for i in range(7):
        parts.append(box(f'Azulejo {i}', (.14, 1.9, 1.9), TILE, (-1.2 + i * .38, 0, 1.0), bevel=.02, rotation=(0, math.radians(-14), 0)))
    return group('Caja de azulejos', parts)


def clay_block():
    clay = box('Arcilla', (2.0, 1.4, 1.1), CLAY, (0, 0, .55), bevel=.3)
    cloth = box('Trapo', (2.2, 1.6, .1), DAMP, (.1, 0, 1.14), bevel=.05, rotation=(0, 0, math.radians(6)))
    wire = tube('Alambre', [(-1.2, -.9, .02), (-.4, -1.3, .02), (.6, -1.1, .02), (1.3, -1.4, .02)], .025, BRASS)
    toggles = [cylinder(f'Taco {i}', .09, .5, DARK_WOOD, (x, y, .09), rotation=(math.radians(90), 0, 0), vertices=8)
               for i, (x, y) in enumerate([(-1.2, -.9), (1.3, -1.4)])]
    return group('Bloque de arcilla', [clay, cloth, wire, *toggles])


def plates(count=5, radius=1.9):
    stack = [planar_uv(lathe(f'Plato {i}', plate_profile(radius), PLATE, 48, (0, 0, i * .15)), radius) for i in range(count)]
    return group('Platos', stack)


def shelves(back):
    """Two wall shelves on brackets, filled with finished pieces grouped by glaze."""
    boards = []
    for level, height in enumerate([2.4, 5.2]):
        boards.append(box(f'Balda {level}', (24.0, 1.6, .2), DARK_WOOD, (0, 0, height), bevel=.04))
        for x in (-10.5, -3.5, 3.5, 10.5):
            boards.append(box('Escuadra', (.18, 1.3, .9), DARK_WOOD, (x, .1, height - .55), bevel=.03))
    rack = group('Estanteria', boards)
    place(rack, 0, back + .85)
    names = list(GLAZES.keys())
    pieces = []
    for level, height in enumerate([2.5, 5.3]):
        x = -11.4
        while x < 11.2:
            kind = random.choice(['jarron', 'cuenco', 'jarra', 'botella', 'plato'])
            glaze = materials[random.choice(names)]
            if kind == 'jarron':
                piece, width = lathe('Jarron', vase_profile(random.uniform(1.4, 2.2), .55, .22, .3), glaze, 24), 1.2
            elif kind == 'cuenco':
                piece, width = lathe('Cuenco', bowl_profile(.7, .55), glaze, 24), 1.5
            elif kind == 'jarra':
                piece, width = lathe('Jarra', vase_profile(random.uniform(1.1, 1.6), .5, .3, .36), glaze, 24), 1.1
            elif kind == 'botella':
                piece, width = lathe('Botella', vase_profile(random.uniform(1.6, 2.3), .45, .12, .14), glaze, 20), 1.0
            else:
                piece, width = planar_uv(lathe('Plato de estante', plate_profile(.8), PLATE, 32), .8), .55
                piece.rotation_euler = (math.radians(78), 0, 0)
                piece.location.z = .78
            piece.location.x = x + width / 2
            piece.location.y = .15
            piece.location.z += height
            pieces.append(apply(piece))
            x += width + random.uniform(.15, .5)
    # One object per glaze keeps the shelf to a handful of draw calls.
    by_material = {}
    for piece in pieces:
        by_material.setdefault(piece.data.materials[0].name, []).append(piece)
    for name, objects in by_material.items():
        place(group(f'Estante {name}', objects), 0, back + .85)


def coin_dish():
    """A shallow glazed dish holding the workshop's gold coins."""
    dish = lathe('Cuenco de monedas', bowl_profile(1.5, .5), materials['Esmalte esmeralda'], 36)
    coins = []
    for i in range(9):
        a, r = i * 2.3, .25 + (i % 3) * .32
        coin = cylinder(f'Moneda {i}', .32, .07, GOLD, (r * math.cos(a), r * math.sin(a), .1 + i * .045),
                        rotation=(random.uniform(-.25, .25), random.uniform(-.25, .25), 0), vertices=20)
        coins.append(coin)
    loose = cylinder('Moneda suelta', .32, .07, GOLD, (2.0, .6, .035), vertices=20)
    return group('Monedas', [dish, *coins, loose])


def build():
    back = -10.0  # back wall of the nook, just behind the power shelf

    # Back left corner: the big cobalt vase and the terracotta jug.
    place(pot('Jarron cobalto', 5.2, 1.45, .55, .75, materials['Esmalte cobalto']), -11.6, -6.6)
    place(pot('Jarra terracota', 3.4, 1.15, .62, .74, TERRACOTTA, handle=True), -12.4, -2.4, turn=2.4)
    # Left: a stack of Manises plates, the dice bag with two dice spilled out, and the score sheet in front.
    place(plates(), -9.2, .8)
    place(dice_bag(), -9.6, 5.0, turn=.4)
    place(score_pad(), -7.6, 9.2, turn=-.25)
    sponge = box('Esponja', (1.3, .8, .5), SPONGE, (0, 0, 0), bevel=.16)
    place(sponge, -12.6, 8.0, turn=.5, lift=.25)

    # Behind the board: a crate of finished tiles and the clay block with its cutting wire.
    place(tile_crate(), -5.2, -8.0, turn=.1)
    place(clay_block(), 4.6, -7.9, turn=-.2)

    # Right: glaze jars with a brush, the coffee mug and a potted plant; the kiln fills the back right corner.
    for index, (glaze, x, z) in enumerate([('Esmalte cobalto', 9.0, -3.0), ('Esmalte azafran', 10.8, -1.6), ('Esmalte esmeralda', 9.2, -.2)]):
        place(glaze_jar(index, glaze), x, z)
    tool = brush()
    tool.rotation_euler = (math.radians(24), math.radians(-12), 0)
    tool.location = at(9.0, BENCH + .7, -3.0)
    place(mug(), 9.4, 4.4, turn=-.8)
    place(coin_dish(), 9.8, 8.4, turn=.3)
    place(plant(), 13.2, 2.2)
    place(kiln(), 12.0, -6.2, turn=math.radians(-40), lift=.4)

    shelves(back)

    bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT), export_format='GLB', use_selection=False, export_apply=True,
                              export_yup=True, export_materials='EXPORT', export_texcoords=True, export_normals=True)
    print('written', os.path.abspath(OUT))


if __name__ == '__main__':
    os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
    build()
