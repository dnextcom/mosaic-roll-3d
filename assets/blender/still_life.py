"""What lives around the game: bowl of lemons, painted jug, dish of olives, cut olive branch and sea shells."""
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
from common import Build, move, turn


# ---------- shared ----------

def pile(dish, pieces, starts, fence, steps=170, big=10):
    """Drops pieces into a dish with Blender's rigid bodies, a fence round it, narrower above, while they roll. Returns where they rest, in game axes."""
    swap = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    scene = bpy.context.scene
    bpy.ops.rigidbody.world_add()
    world = scene.rigidbody_world
    world.collection = bpy.data.collections.new('falling')
    world.substeps_per_frame, world.solver_iterations = 20, 30
    world.point_cache.frame_end = steps
    objects = []
    ring = c.lathe(fence, 24)
    for k, ((verts, faces, _), at) in enumerate(zip([dish, ring, *pieces], [Matrix(), Matrix(), *starts])):
        me = bpy.data.meshes.new('falling')
        # Bullet keeps a margin around small things, so they fall ten times larger
        me.from_pydata([swap @ Vector(v * big) for v in np.asarray(verts, float)], [], faces)
        ob = bpy.data.objects.new('falling', me)
        scene.collection.objects.link(ob)
        world.collection.objects.link(ob)
        body = ob.rigid_body
        body.type, body.collision_shape = ('PASSIVE', 'MESH') if k < 2 else ('ACTIVE', 'CONVEX_HULL')
        body.friction, body.restitution, body.linear_damping, body.angular_damping = .8, 0, .2, .6
        m = swap @ at @ swap.inverted()
        m.translation *= big
        ob.matrix_world = m
        objects.append(ob)
    for f in range(1, steps + 1):
        scene.frame_set(f)
    out = []
    for ob in objects[2:]:
        m = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).matrix_world.copy()
        m.translation /= big
        out.append(swap.inverted() @ m @ swap)
    print('RESTING', [tuple(round(x, 2) for x in m.translation) for m in out])
    bpy.ops.rigidbody.world_remove()
    for ob in objects:
        bpy.data.objects.remove(ob)
    return out


def turned(profile, n, around=1, **kw):
    """Lathe whose picture follows the length of the section, 0 to 1 upwards, and goes round it some times."""
    verts, faces, uvs = c.lathe(profile, n, **kw)
    uvs = [np.array(u) for u in uvs]
    top = max(u[:, 1].max() for u in uvs)
    out = []
    for f, u in zip(faces, uvs):
        # Quads that close on the axis are triangles
        keep = [i for i in range(4) if np.abs(verts[f[i]] - verts[f[i - 1]]).max() > 1e-6]
        out.append((tuple(f[i] for i in keep), u[keep] * [around, 1 / top]))
    return verts, [f for f, _ in out], [u for _, u in out]


def area(x0, y0, x1, y1, n):
    """Maps 0-1 coordinates, v upwards, onto a rectangle of the picture given in pixels from its top left."""
    return lambda uv: np.asarray(uv, float) * [(x1 - x0) / n, (y1 - y0) / n] + [x0 / n, 1 - y1 / n]


def placed(piece, where):
    verts, faces, uvs = piece
    return verts, faces, [where(u) for u in uvs]


def leaf(long, wide, curl=.12, fold=.25, twist=0., steps=5, blunt=.8):
    """Blade along +X with its face up: folded along the rib, arched along its length. uv: rib along the middle of the picture."""
    t = np.linspace(0, 1, steps + 1)
    half = wide / 2 * np.sin(np.pi * np.clip(t, 0, 1) ** blunt) ** .85
    half[0] = half[-1] = 0
    y = curl * long * (np.sin(np.pi * t * .9) - t * .35)
    verts, uv = [], []
    for k in range(steps + 1):
        for s in ((0,) if k in (0, steps) else (-1, 0, 1)):
            a = twist * t[k]
            side, up = s * half[k] * np.cos(fold), abs(s) * half[k] * np.sin(fold)
            verts.append([t[k] * long, y[k] + up * np.cos(a) - side * np.sin(a), side * np.cos(a) + up * np.sin(a)])
            uv.append([t[k], .5 - .5 * s * half[k] * 2 / wide])
    faces = [(0, 2, 1), (0, 3, 2)]
    for k in range(steps - 2):
        a = 1 + 3 * k
        faces += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    a, end = 1 + 3 * (steps - 2), 1 + 3 * (steps - 1)
    faces += [(a, a + 1, end), (a + 1, a + 2, end)]
    uv = np.array(uv)
    return np.array(verts), faces, [uv[list(f)] for f in faces]


def aim(at, along, up=(0, 1, 0)):
    """Places a piece at a point, its X axis along a direction and its Y axis near another."""
    x = np.array(along, float) / np.linalg.norm(along)
    z = np.cross(x, up)
    z /= np.linalg.norm(z)
    y = np.cross(z, x)
    return Matrix([[x[i], y[i], z[i], at[i]] for i in range(3)] + [[0, 0, 0, 1]])


def back(piece, thick=.003):
    """The underside of a thin piece."""
    verts, faces, uvs = piece
    return verts - [0, thick, 0], [f[::-1] for f in faces], [u[::-1] for u in uvs]


def blade(h, w, tones, rib, veins=9, seed=0):
    """Picture of a leaf lying along x: paler rib, veins that run forwards."""
    y, x = (np.mgrid[0:h, 0:w] + .5) / [[[h]], [[w]]]
    n = max(h, w)
    noise = c.tile_noise(n, 5, 4, .6, seed)[:h, :w]
    off = np.abs(y - .5) * 2
    vein = c.smooth(.30, .06, np.abs(((x - off * .16) * veins) % 1 - .5)) * c.smooth(1, .4, off)
    base = c.ramp(.5 + noise * .22 - vein * .10 + (1 - off) * .1, (0, tones[0]), (.5, tones[1]), (1, tones[2]))
    return c.mix(base, c.rgb(rib), c.smooth(.13, .03, off) * c.smooth(1.02, .7, x) * .85)


# ---------- lemons ----------

def lemon(n=14, seed=0):
    """Along Y, the nipple up. Uneven, like anything off a tree."""
    gen = np.random.default_rng(seed)
    profile = [(0, -.232), (.030, -.236), (.062, -.222), (.112, -.182), (.158, -.112), (.180, -.020), (.172, .070), (.140, .148), (.090, .200), (.052, .226), (.034, .250), (0, .260)]
    verts, faces, uvs = turned(profile, n, .5)
    lump = 1 + .05 * c.noise3(verts * 5 + seed * 7, 1, 2, seed=seed)
    verts = verts * np.stack([lump, 1 + 0 * lump, lump], -1) * [gen.uniform(.94, 1.04), gen.uniform(.92, 1.06), gen.uniform(.94, 1.04)]
    verts[:, 0] += gen.uniform(.1, .5) * verts[:, 1] ** 2
    return verts, faces, uvs


def lemon_picture(n=512):
    """Rind on top, then leaves and a cut face, the painted bowl below. Colour and height."""
    base, height = np.zeros((n, n, 3)), np.zeros((n, n))
    v = 1 - (np.arange(192)[:, None] + .5) / 192
    pore = c.smooth(.25, 1.25, c.tile_noise(n, 64, 2, .4, 601))[:192]
    big, mid = c.tile_noise(n, 3, 4, .55, 602)[:192], c.tile_noise(n, 11, 3, .6, 603)[:192]
    ends = np.clip(c.smooth(.20, .02, v) * .8 + c.smooth(.84, .97, v) * 1.0, 0, 1)
    rind = c.ramp(.55 + big * .28 + mid * .08, (0, '#deae22'), (.5, '#efce3a'), (1, '#f8e26a'))
    rind = c.mix(rind, c.rgb('#b9b33c'), np.clip(ends * (.55 + big * .4) + c.smooth(.9, 1.6, big) * .25, 0, 1) * .7)
    rind = c.mix(rind, rind * [.93, .86, .60], pore * .55)
    scar = c.smooth(1.25, 1.6, c.tile_noise(n, 13, 4, .7, 604))[:192]
    rind = c.mix(rind, c.rgb('#a98540'), scar * .45)
    rind = c.mix(rind, c.rgb('#6f6a35'), c.smooth(.045, .02, v) * .85)
    base[:192], height[:192] = rind, -pore * .0011 + mid * .0012

    base[192:288, :208] = blade(96, 208, ('#3d5524', '#587338', '#7d9751'), '#aeb772', 7, 605)
    base[288:384, :208] = blade(96, 208, ('#5a6f3a', '#758a50', '#93a269'), '#b9bd85', 7, 606)
    height[192:288, :208] = height[288:384, :208] = c.tile_noise(256, 8, 3, .5, 607)[:96, :208] * .001
    # Cut face: rind, white pith, ten segments of flesh with their threads
    yy, xx = (np.mgrid[0:176, 0:176] + .5) / 88 - 1
    r, a = np.hypot(xx, yy), np.arctan2(yy, xx)
    wob = c.tile_noise(256, 5, 3, .5, 608)[:176, :176]
    s = (a / (2 * np.pi) * 10 + .06 * wob) % 1
    wall = np.minimum(s, 1 - s) * r * 2 * np.pi / 10
    flesh = c.smooth(.012, .040, wall) * c.smooth(.80, .765, r + .01 * wob) * c.smooth(.07, .12, r)
    thread = c.tile_noise(256, 40, 3, .7, 609)[(np.clip(r, 0, .99) * 60).astype(int), ((a / (2 * np.pi) % 1) * 255).astype(int)]
    cut = c.ramp(.5 + thread * .28 + (r - .4) * .3, (0, '#e3c24a'), (.5, '#f1dc7a'), (1, '#fbefac'))
    cut = c.mix(c.mix(c.rgb('#f7f0d6') * np.ones((176, 176, 3)), cut, flesh), c.rgb('#e8c437'), c.smooth(.89, .93, r))
    base[200:376, 224:400], height[200:376, 224:400] = cut, flesh * (.0016 + thread * .0008)
    base[192:376, 416:] = c.rgb('#5d5531') * (1 + .2 * c.tile_noise(256, 12, 3, .6, 610)[:184, :96, None])

    # Bowl. From the top: the finger of the inside that the fruit leaves in sight, the lip, and the wall down to the foot
    h = 128
    y, x = np.mgrid[0:h, 0:n] + .5
    wash = c.tile_noise(n, 6, 4, .6, 611)[:h]
    glaze = c.ramp(.62 + wash * .16, (0, '#d6cfbe'), (1, '#f6f1e5'))
    load, gen = .80 + .20 * wash, np.random.default_rng(612)
    for at, half in ((8, 1.3), (52, 1.3), (62, 4), (73, 1.2), (118, 2.6)):
        glaze = c.pigment(glaze, c.smooth(half + .8, half - .8, np.abs(y - at + 1.2 * wash)), load)
    dab = lambda path, fat, k: c.pigment(glaze, c.stroke((h, n), path, .6 + fat * np.sin(np.pi * np.linspace(.03, .97, len(path)) ** .8), wrap=True), np.clip(load * k + gen.uniform(-.12, .1), 0, 1))
    for k in range(16):
        x0 = 32 * k + 16
        glaze = dab(c.curve([(x0, 14), (x0 + 2, 31), (x0, 48)], 6), 7.5, .95 if k % 2 else .35)
        glaze = c.pigment(glaze, c.stroke((h, n), [(x0 + 16, 24)] * 2, 2.6, wrap=True), load, c.OCHRE)
        for side in (-1, 1):
            glaze = dab(c.curve([(x0, 96), (x0 + side * 7, 90 + side * 5), (x0 + side * 14, 82 if side > 0 else 109)], 5), 4.2, .85)
    # The bottom is a stretch of the first rows, so they stay plain
    glaze[:4] = c.rgb('#e6dfd0')
    base[376:384] = c.rgb('#e6dfd0')
    base[384:], height[384:] = glaze, c.tile_noise(n, 5, 2, .5, 613)[:h] * .0016
    return base, height


def lemons():
    c.reset()
    n = 512
    base, height = lemon_picture(n)
    colour, relief = c.image('lemons_base', base), c.image('lemons_normal', c.normal_map(height, 1.), True)
    b = Build('lemons', c.material('fruit', colour, relief, rough=.42), c.material('bowl', colour, relief, rough=.16))
    # Foot, wall, lip, inside: the picture follows the length of the section
    outer = [(.30, .0), (.33, .0), (.335, .045), (.46, .10), (.60, .20), (.70, .33), (.742, .445), (.75, .465), (.742, .478), (.722, .474)]
    inner = [(.70, .43), (.64, .30), (.52, .19), (.32, .125), (0, .11)]
    verts, faces, uvs = turned(outer + inner, 36, 2, wobble=.004, seed=2)
    arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.array(outer + inner), axis=0).T))])
    # Most of the picture for the wall, what is left for the first finger of the inside
    lip, strip = arc[len(outer) - 1], area(0, 384, n, 512, n)
    bowl = verts, faces, [strip(np.column_stack([u[:, 0], np.interp(u[:, 1] * arc[-1], [0, lip, lip + .30, arc[-1]], [.01, .52, .98, .99])])) for u in uvs]
    b.add(bowl, mat=1, sharp=50)

    count = 9
    fruit = [lemon(seed=k) for k in range(count)]
    gen = np.random.default_rng(6)
    starts = []
    for k in range(count):
        a, far, up = (2.4 * k, .34, .6 + .12 * k) if k < 6 else (1.6 * k, .12, .45 * k - 1.2)
        starts.append(move(far * np.cos(a), up, far * np.sin(a)) @ turn('Y', gen.uniform(0, 360)) @ turn('X', gen.uniform(60, 110)) @ turn('Y', gen.uniform(0, 360)))
    rind, spin = area(0, 0, n, 192, n), gen.uniform(0, 1, count)
    rest = pile(bowl, fruit, starts, [(.72, 0), (.72, .42), (.56, .72), (.56, 5)])
    # The one nearest to the player is cut in half, its face to the light
    halved = max(range(count), key=lambda k: rest[k].translation.z + .4 * rest[k].translation.y)
    for k, ((verts, faces, uvs), at) in enumerate(zip(fruit, rest)):
        if k != halved:
            b.add((verts, faces, [rind(u * [1, .98] + [spin[k], .01]) for u in uvs]), at, sharp=80,
                  tint=np.array([1, gen.uniform(.93, 1), gen.uniform(.8, 1)]) * gen.uniform(.94, 1))
    face = np.array([.06, .80, .60])
    at = aim(np.array(rest[halved].translation) + face * .03, np.cross(face, [0, 0, 1]), face)
    verts, faces, uvs = turned([(0, -.205), (.05, -.196), (.112, -.150), (.156, -.080), (.176, -.012), (.176, 0)], 18, .5)
    b.add((verts, faces, [rind(u * [1, .5] + [.3, .08]) for u in uvs]), at, sharp=60)
    ring = np.linspace(0, 2 * np.pi, 18, endpoint=False)
    disc = np.vstack([np.column_stack([np.sin(ring) * .176, 0 * ring, np.cos(ring) * .176]), [[0, .004, 0]]])
    cut, faces = area(224, 200, 400, 376, n)(disc[:, [0, 2]] / .176 * .49 * [1, -1] + .5), [(i, (i + 1) % 18, 18) for i in range(18)]
    b.add((disc, faces, [cut[list(f)] for f in faces]), at, sharp=80)

    # Leaves still on the stem of the highest lemons, looking for the light
    shiny, dull = area(0, 192, 208, 288, n), area(0, 288, 208, 384, n)
    stems = sorted(((np.array(at @ Vector((0, -.225, 0))), np.array(at.to_3x3() @ Vector((0, -1, 0)))) for k, at in enumerate(rest) if k != halved), key=lambda q: -q[0][1])
    for root, axis in stems[:4]:
        out = axis * [1, .4, 1] + root * [.5, 0, .5]
        out /= np.linalg.norm(out)
        across = np.cross(out, [0, 1, 0])
        b.add(c.tube([root - axis * .02, root + axis * .035, root + axis * .05 + out * .04], [.017, .012, .009], 5, caps=False), sharp=80, tint=(.20, .19, .07))
        for side in (-1, 1):
            long = gen.uniform(.36, .46)
            piece = leaf(long, long * gen.uniform(.42, .5), curl=gen.uniform(.05, .14), fold=.32, twist=side * gen.uniform(-.1, .5))
            at = aim(root + axis * .035, out * gen.uniform(.35, .8) + across * side + [0, gen.uniform(.05, .35), 0], [0, 1, 0])
            b.add(placed(piece, shiny), at, sharp=60, tint=gen.uniform(.8, 1))
            b.add(placed(back(piece), dull), at, sharp=60, tint=.8)
    b.make(ao=.88, reach=.40, floor=0, rays=40)
    c.export('lemons')


# ---------- jug ----------

def jug_picture(n=256):
    """Painted twice as tall as it ends up, because the wall is seen aslant. Rows: inside, lip, neck, belly and foot; strokes of the handle below."""
    h = 416
    y, x = np.mgrid[0:h, 0:n] + .5
    wash = np.vstack([c.tile_noise(n, 4, 4, .6, 621), c.tile_noise(n, 4, 4, .6, 622)])[:h]
    base = c.ramp(.68 + wash * .15, (0, '#d9d2c3'), (1, '#f7f3e8'))
    load, gen = .78 + .22 * wash, np.random.default_rng(623)
    line = lambda at, half: c.smooth(half + .9, half - .9, np.abs(y - at + 1.6 * wash))
    dab = lambda base, path, fat, k=1., tones=c.COBALT: c.pigment(base, c.stroke((h, n), path, .5 + fat * np.sin(np.pi * np.linspace(.03, .97, len(path)) ** .8), 1., wrap=True),
                                                                 np.clip(load * k + gen.uniform(-.15, .1), 0, 1), tones)
    for at, half in ((80, 5), (94, 1.4), (182, 1.5), (192, 4), (202, 1.5), (380, 4), (392, 1.5)):
        base = c.pigment(base, line(at, half), load)
    for k in range(8):
        # Tongues round the neck
        base = dab(base, c.curve([(32 * k + 16, 104), (32 * k + 18, 135), (32 * k + 16, 172)], 6), 6.5, .95 if k % 2 else .35)
        base = c.pigment(base, c.stroke((h, n), [(32 * k, 138)] * 2, 2.4, 1., wrap=True), load, c.OCHRE)
    # A flower on the belly with a spray to each side
    fx, fy = 128, 288
    for k in range(8):
        a = 2 * np.pi * k / 8
        tip = np.array([np.cos(a), np.sin(a)])
        base = dab(base, c.curve([(fx, fy) + tip * 9, (fx, fy) + tip * 23 + tip[::-1] * [-3, 3], (fx, fy) + tip * 36], 6), 7.5, 1. if k % 2 else .4)
    base = c.pigment(base, c.stroke((h, n), [(fx, fy)] * 2, 7), load, c.OCHRE)
    for s in (-1, 1):
        for t in (-1, 1):
            stem = c.curve([(fx + s * 34, fy + t * 6), (fx + s * 62, fy + t * 34), (fx + s * 96, fy + t * 38), (fx + s * 118, fy + t * 14)], 8)
            base = c.pigment(base, c.stroke((h, n), stem, 1.4, 1., wrap=True), load)
            for q, away in ((8, -1), (12, 1), (16, -1), (20, 1)):
                p, d = stem[q], stem[q + 1] - stem[q - 1]
                d = d / np.linalg.norm(d)
                side = np.array([-d[1], d[0]]) * away
                base = dab(base, c.curve([p, p + d * 9 + side * 9, p + d * 22 + side * 13], 5), 5.2, .9 if away > 0 else .55)
        base = c.pigment(base, c.stroke((h, n), [(fx + s * 60, fy)] * 2, 3.2, 1., wrap=True), load, c.OCHRE)
    base = base.reshape(h // 2, 2, n, 3).mean(1)
    grip = c.ramp(.68 + c.tile_noise(n, 4, 4, .6, 624)[:48] * .15, (0, '#d9d2c3'), (1, '#f7f3e8'))
    for k in range(9):
        x0 = 14 + 28 * k
        grip = c.pigment(grip, c.stroke((48, n), c.curve([(x0, 2), (x0 + 7, 24), (x0, 46)], 5), 3 + gen.uniform(-.6, .8)), .8)
    return np.vstack([base, grip]), c.tile_noise(n, 3, 2, .5, 625) * .0045


def jug():
    c.reset()
    n = 256
    base, height = jug_picture(n)
    b = Build('jug', c.material('jug', base, c.normal_map(height, 1.), rough=.15))
    outer = [(.235, 0), (.252, .02), (.246, .05), (.264, .085), (.336, .22), (.396, .38), (.42, .54), (.405, .70), (.35, .86), (.276, .99), (.226, 1.10), (.208, 1.21), (.215, 1.32), (.238, 1.42), (.262, 1.485), (.258, 1.5), (.245, 1.494)]
    inner = [(.215, 1.38), (.188, 1.22), (.215, 1.05), (0, .92)]
    verts, faces, uvs = turned(outer + inner, 34, 2, wobble=.005, seed=5)
    arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.array(outer + inner), axis=0).T))])
    lip, wall = arc[len(outer) - 1], area(0, 0, n, 208, n)
    uvs = [wall(np.column_stack([u[:, 0], np.interp(u[:, 1] * arc[-1], [0, lip, arc[-1]], [.005, .81, .99])])) for u in uvs]
    # Spout: the soft lip pulled out and pinched on the side opposite the handle
    a = np.arctan2(verts[:, 2], -verts[:, 0])
    pull = c.smooth(1.16, 1.5, verts[:, 1]) * (np.hypot(verts[:, 0], verts[:, 2]) > .1)
    verts[:, 0] -= pull * .150 * np.exp(-(a / .42) ** 2)
    verts[:, 2] *= 1 - pull * .28 * np.exp(-((np.abs(a) - .75) / .45) ** 2)
    verts[:, 1] -= pull * .022 * (1 - np.exp(-(a / .5) ** 2)) * (verts[:, 1] > 1.3)
    b.add((verts, faces, uvs), move(-.13, 0, 0), sharp=60)
    path = c.curve([(.214, 1.335, 0), (.36, 1.405, 0), (.52, 1.36, 0), (.625, 1.20, 0), (.638, 1.02, 0), (.565, .87, 0), (.455, .79, 0), (.375, .765, 0)], 2)
    verts, faces, uvs = c.tube(path, np.interp(np.linspace(0, 1, len(path)), [0, .15, .5, .85, 1], [.062, .060, .056, .060, .085]), 8, (.62, 1), caps=False, flat=.55)
    b.add((verts, faces, [area(0, 212, n, 252, n)(np.asarray(u)) for u in uvs]), move(-.13, 0, 0), sharp=80)
    b.make(ao=.9, reach=.40, floor=0, rays=40, paint=lambda v, k: k * (1 - .75 * c.smooth(1.40, 1.05, v[:, 1]) * (np.hypot(v[:, 0] + .13, v[:, 2]) < .19 + .05 * (v[:, 1] < 1.1)))[:, None])
    c.export('jug')


# ---------- olives ----------

def olive_picture(n=256):
    """Pale skin with fine dots, tinted olive by olive; a leaf; and the dish, bare clay outside and honey glaze inside."""
    base, height = np.zeros((n, n, 3)), np.zeros((n, n))
    v = 1 - (np.arange(96)[:, None] + .5) / 96
    bloom, dot = c.tile_noise(n, 5, 4, .6, 631)[:96], c.smooth(1.0, 1.4, c.tile_noise(n, 34, 2, .5, 632))[:96]
    skin = c.ramp(.62 + bloom * .3, (0, '#b8b49c'), (1, '#f7f4e4'))
    base[:96] = c.mix(c.mix(skin, c.rgb('#fffbe0'), dot * .5), c.rgb('#59482e'), c.smooth(.055, .03, v) * .9)
    height[:96] = bloom * .002
    base[96:144, :128] = blade(48, 128, OLIVE_LEAF, '#b3b78c', 9, 633)
    base[96:144, 128:] = blade(48, 128, SILVER_LEAF, '#8f9579', 9, 634)
    h = 112
    y = (np.arange(h)[:, None] + .5) / h
    clay, rough, _ = c.terracotta(n, seed=635)
    clay, rough = clay[:h], rough[:h]
    drip = .60 + .035 * c.tile_noise(n, 4, 3, .5, 636)[:h]
    honey = c.ramp(.5 + .4 * c.tile_noise(n, 6, 4, .6, 637)[:h] - .35 * c.smooth(.30, .0, y), (0, '#54301a'), (.5, '#955c32'), (1, '#bd8650'))
    glazed = c.smooth(.010, -.010, y - drip)
    base[144:], height[144:] = c.mix(clay, honey, glazed), rough * (1 - glazed)
    return base, height


OLIVE_LEAF, SILVER_LEAF = ('#4c5938', '#66734c', '#87926a'), ('#76816a', '#97a188', '#b9c1ab')
SKINS = {'green': '#99a047', 'pale': '#b3ad58', 'turning': '#7a4a4a', 'black': '#3b2b2f'}


def olive(b, at, kind, skin, gen, n=8, size=1.):
    profile = np.array([(0, -.082), (.036, -.068), (.059, -.030), (.0635, .006), (.055, .044), (.031, .071), (0, .080)]) * size
    verts, faces, uvs = turned(profile, n, 1)
    tint = c.rgb(SKINS[kind]) ** 2.2 * gen.uniform(.85, 1.15)
    b.add((verts, faces, [skin(u * [.96, .97] + [.02, .015]) for u in uvs]), at, sharp=80, tint=np.clip(tint, 0, 1))
    return verts, faces, uvs


def olives():
    c.reset()
    n = 256
    base, height = olive_picture(n)
    b = Build('olives', c.material('olives', base, c.normal_map(height, 1.), rough=.27))
    profile = [(.29, 0), (.325, 0), (.345, .014), (.405, .080), (.442, .145), (.45, .162), (.444, .172), (.430, .169), (.412, .130), (.380, .070), (.31, .040), (0, .034)]
    dish = placed(turned(profile, 28, 2, wobble=.006, seed=7), area(0, 144, n, 256, n))
    b.add(dish, sharp=50)
    gen, count = np.random.default_rng(16), 23
    shape = Build('x')
    starts = [move(.22 * np.sqrt(gen.uniform()) * np.cos(2.4 * k), .28 + .17 * k, .26 * np.sqrt(gen.uniform()) * np.sin(2.4 * k))
              @ turn('Y', gen.uniform(0, 360)) @ turn('X', gen.uniform(60, 120)) for k in range(count)]
    piece = olive(shape, Matrix(), 'green', lambda u: u, gen)
    kinds = gen.permutation(['green'] * 9 + ['pale'] * 4 + ['turning'] * 3 + ['black'] * 7)
    skin = area(0, 0, n, 96, n)
    for kind, at in zip(kinds, pile(dish, [piece] * count, starts, [(.43, 0), (.43, .13), (.35, .24), (.35, 5)], 200)):
        olive(b, at @ turn('Y', gen.uniform(0, 360)) @ turn('X', 180 * gen.integers(2)), kind, skin, gen)
    tree = b.tree()
    for x, z, yaw, long in ((-.16, .10, 150, .30), (-.13, .12, 215, .27)):
        p = np.array(tree.ray_cast(Vector((x, 3, z)), Vector((0, -1, 0)))[0])
        blade_ = leaf(long, long * .24, curl=.05, fold=.3)
        at = aim(p + [0, .016, 0], [np.cos(np.radians(yaw)), .06, -np.sin(np.radians(yaw))])
        b.add(placed(blade_, area(0, 96, 128, 144, n)), at, sharp=60)
        b.add(placed(back(blade_), area(128, 96, 256, 144, n)), at, sharp=60, tint=.8)
    b.make(ao=.88, reach=.17, floor=0, rays=40)
    c.export('olives')


# ---------- olive branch ----------

def branch_picture(n=256):
    """Face and underside of the leaf, skin of the olives and bark."""
    base = np.zeros((n, n, 3))
    base[:64] = blade(64, n, OLIVE_LEAF, '#b6ba90', 11, 641)
    base[64:128] = blade(64, n, SILVER_LEAF, '#747c60', 11, 642)
    base[128:192] = olive_picture(n)[0][:96][np.linspace(0, 95, 64).astype(int)]
    bark = c.wood(n, ('#4d4335', '#857762', '#aea28b'), seed=643, bands=10, cracks=1.6, age=.4)[0]
    base[192:] = bark[:64]
    return base


def branch():
    c.reset()
    n = 256
    b = Build('branch', c.material('branch', branch_picture(n), rough=.55, double=True))
    gen = np.random.default_rng(29)
    face, under, skin, bark = area(1, 1, 255, 63, n), area(1, 65, 255, 127, n), area(0, 128, n, 192, n), area(0, 194, n, 254, n)
    lies = lambda v: np.column_stack([v[:, 0], np.where(v[:, 1] < .03, .004 + .026 * np.exp((v[:, 1] - .03) / .026), v[:, 1]), v[:, 2]])

    def shoot(points, r0, r1, start, step, long):
        """Twig with its leaves in pairs, one at each side, every pair a quarter turn from the one before."""
        path = c.curve(points, 5)
        t = np.linspace(0, 1, len(path))
        verts, faces, uvs = c.tube(path, c.lerp(r0, r1, t), 6, (.8, 1), caps=True)
        b.add((verts, faces, [bark(np.asarray(u) % [1e9, 1.0001]) for u in uvs]), sharp=60)
        arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        s, k = start, 0
        while s < arc[-1] - .02:
            p = np.array([np.interp(s, arc, path[:, i]) for i in range(3)])
            d = np.array([np.interp(s + .02, arc, path[:, i]) for i in range(3)]) - np.array([np.interp(s - .02, arc, path[:, i]) for i in range(3)])
            d /= np.linalg.norm(d)
            across = np.cross(d, [0, 1, 0])
            for side in (-1, 1):
                # Pairs open flat, then upright; those that would go into the table lie on it
                away = across * side if k % 2 == 0 else across * side * .55 + [0, .8 if side > 0 else .10, 0]
                along = d * gen.uniform(.6, 1.1) + away * gen.uniform(.6, 1.) + [0, gen.uniform(-.05, .12), 0]
                size = long * gen.uniform(.78, 1.12) * c.lerp(1, .72, s / arc[-1])
                piece = leaf(size, size * gen.uniform(.19, .24), curl=gen.uniform(-.02, .12), fold=gen.uniform(.15, .5), twist=gen.uniform(-.7, .7), steps=5, blunt=.86)
                silver = gen.uniform() < .36
                b.add(placed(piece, under if silver else face), aim(p, along, [gen.normal() * .3, 1, gen.normal() * .3]), sharp=60, warp=lies,
                      tint=np.array([1, 1, gen.uniform(.86, 1)]) * gen.uniform(.74, 1))
            s, k = s + step * gen.uniform(.85, 1.15), k + 1
        piece = leaf(long * .8, long * .16, curl=.06, fold=.3)
        b.add(placed(piece, face), aim(path[-1] - (path[-1] - path[-2]) * .1, path[-1] - path[-2]), sharp=60, warp=lies)
        return path
    main = shoot([(-1.29, .036, .06), (-.85, .05, .02), (-.35, .085, -.05), (.15, .09, -.02), (.62, .075, .06), (1.0, .06, .05)], .034, .012, .36, .125, .40)
    shoot([main[8], (-.32, .075, .20), (.02, .06, .40), (.36, .05, .50)], .018, .008, .20, .115, .36)
    shoot([main[13], (.25, .10, -.22), (.62, .07, -.38), (.86, .05, -.43)], .016, .008, .18, .115, .35)
    # Cut end, pale inside
    b.add(c.lathe([(.0338, 0), (0, .002)], 6), aim((-1.291, .036, .06), (.1, 1, .02), (-1, .1, .1)), tint=(1., .86, .62), sharp=60)
    for (x, z), kind, lean in zip(((-.60, .13), (-.44, .20), (.17, -.17), (.40, .17)), ('green', 'turning', 'green', 'black'), (20, 60, -40, 100)):
        olive(b, move(x, .066, z) @ turn('Y', lean) @ turn('X', 84), kind, skin, gen, size=1.05)
        near = main[np.argmin(np.hypot(main[:, 0] - x, main[:, 2] - z))]
        stalk = c.curve([near, ((x + near[0]) / 2, .12, (z + near[2]) / 2), (x, .10, z)], 2)
        verts, faces, uvs = c.tube(stalk, .007, 4, (1, 1), caps=False)
        b.add((verts, faces, [bark(np.asarray(u) % [1e9, 1.0001]) for u in uvs]), sharp=80, tint=(.8, .9, .6))
    verts = np.concatenate(b.verts)
    shift = (verts.max(0) + verts.min(0)) / 2 * [1, 0, 1]
    wide = 2.6 / np.ptp(verts[:, 0])
    b.verts = [(v - shift) * [wide, 1, 1] for v in b.verts]
    b.make(ao=.72, reach=.20, floor=0, rays=32)
    c.export('branch')


# ---------- shells ----------

def shell_picture(n=256):
    """Growth lines run along x. Above, rosy bands of a scallop; below, the cream and tan of a sea snail."""
    y, x = (np.mgrid[0:n, 0:n] + .5) / n
    wave, fine = c.tile_noise(n, 3, 3, .5, 651), c.tile_noise(n, 30, 3, .7, 652, (8, 1))
    band = lambda k, off: .5 + .5 * np.sin(2 * np.pi * (y * k + off + .035 * wave) + 1.2 * np.sin(2 * np.pi * (y * k * .5 + off)))
    rosy = c.ramp(.25 + band(10, .1) * .55 + fine * .16 + wave * .10, (0, '#a86a52'), (.4, '#d2a283'), (.75, '#efdcc6'), (1, '#fbf4e8'))
    fleck = c.smooth(.15, .7, c.tile_noise(n, 9, 3, .6, 653, (1, 3)) + band(8, .3) - .75)
    snail = c.mix(c.ramp(.6 + fine * .22 + wave * .2, (0, '#d9c3a0'), (1, '#f8efdf')), c.rgb('#9b6a45'), fleck * .6)
    line = np.sin(2 * np.pi * (y * 44 + wave * .3))
    return np.where((y < .5)[..., None], rosy, snail), line * .0007 + fine * .0008


def shells():
    c.reset()
    n = 256
    base, height = shell_picture(n)
    b = Build('shells', c.material('shell', base, c.normal_map(height, 1.), rough=.38, double=True))
    # Scallop, face down: ribs fan out from the hinge
    ribs, rows = 13, 8
    u, v = np.meshgrid(np.linspace(0, 1, 2 * ribs + 1), np.linspace(0, 1, rows + 1) ** .8)
    a, crest = (u - .5) * 2 * np.radians(66), np.where(np.arange(2 * ribs + 1) % 2 == 1, 1., -1.) * (np.abs(u - .5) < .49)
    reach = .50 * (.24 + .76 * np.cos(a) ** .8) * v * (1 + .018 * crest)
    y = .155 * np.sin(np.pi * np.clip(v, 0, 1) ** .66) ** .8 * np.cos((u - .5) * np.pi) ** .45 + .0075 * crest * v ** .7 + .010
    verts = np.stack([-np.sin(a) * reach, y, np.cos(a) * reach], -1).reshape(-1, 3)
    uv, faces = np.stack([u * .5, .52 + .46 * v], -1).reshape(-1, 2), c.grid_faces(2 * ribs, rows)
    at = move(-.20, 0, -.27) @ turn('Y', 14)
    b.add((verts, faces, [uv[list(f)] for f in faces]), at, sharp=70, tints=np.outer((.80 + .20 * (crest > 0)).ravel(), [1, .97, .94]))
    for s in (-1, 1):
        ear = np.array([[0, .030, -.012], [s * .125, .016, -.020], [s * .105, .010, .060], [s * .04, .034, .075]])
        b.add((ear, [(0, 1, 2, 3)[::-s]], [np.array([[.1, .6], [.2, .6], [.2, .66], [.1, .66]])[::-s]]), at, sharp=60, tint=(.95, .88, .80))

    def coil(turns, steps, m, radius, width, drop, shrink, squash=1.):
        """Tube wound on a cone, wide at the mouth. Rows follow the growth of the shell."""
        t = np.linspace(0, turns, steps + 1)
        k = shrink ** t
        ring = np.linspace(0, 2 * np.pi, m, endpoint=False)
        tt, pp = np.meshgrid(t * 2 * np.pi, ring, indexing='ij')
        kk = np.repeat(k[:, None], m, 1)
        far = radius * kk + width * kk * np.cos(pp)
        verts = np.stack([far * np.cos(tt), drop * (1 - kk) + width * squash * kk * np.sin(pp), far * np.sin(tt)], -1).reshape(-1, 3)
        faces = [f[::-1] for f in c.grid_faces(m, steps, True)]
        uvs = [np.array([[.02 + .46 * ((i % m) + (q in (1, 2))) / m, .03 + .42 * ((j + (q > 1)) * 3 / steps % 1)] for q in (3, 2, 1, 0)]) for j in range(steps) for i in range(m)]
        return verts, faces, uvs, list(range(m))
    def spire(whorls, n, long, radius, shrink):
        """Slender shell along Y. Three rows of points for each whorl, joined to the next one after a whole turn."""
        rows = 3 * whorls
        q, i = np.meshgrid(np.arange(rows + 1), np.arange(n), indexing='ij')
        t = q // 3 + np.array([0, .28, .80])[q % 3] + i / n
        r = radius * shrink ** t * np.array([.80, 1, 1.02])[q % 3]
        a = 2 * np.pi * i / n
        verts = np.stack([r * np.sin(a), long * (1 - shrink ** t), r * np.cos(a)], -1).reshape(-1, 3)
        # Going once round climbs three rows
        at = lambda j, i: (j + 3 * (i // n)) * n + i % n
        faces = [(at(j, i), at(j, i + 1), at(j + 1, i + 1), at(j + 1, i)) for j in range(rows - 2) for i in range(n) if at(j + 1, i + 1) < len(verts)]
        uv = np.stack([.05 + .4 * i / n, .04 + .40 * ((q * .19) % 1)], -1).reshape(-1, 2)
        return verts, faces, [uv[list(f)] for f in faces], [at(0, i) for i in range(n)][::-1]

    def outside(faces, uvs, verts):
        """Turns a closed skin so that it looks outwards."""
        t = np.array([verts[list(f[:3])] for f in faces]) - verts.mean(0)
        if np.einsum('ij,ij->', t[:, 0], np.cross(t[:, 1], t[:, 2])) < 0:
            return [f[::-1] for f in faces], [u[::-1] for u in uvs]
        return faces, uvs
    # Moon snail on its side, then a slender auger
    verts, faces, uvs, mouth = coil(2.9, 36, 9, .066, .092, .150, .40)
    faces, uvs = outside(faces, uvs, verts)
    shade = np.tile([[1., .97, .92]], (len(verts), 1))
    # Mouth to the back and the spiral to the light
    snail = move(.28, .098, .10) @ turn('X', 32) @ turn('Y', 25)
    b.add((verts, faces, uvs), snail, sharp=80, tints=shade)
    hole = verts[mouth] * .96 + verts[mouth].mean(0) * .04
    b.add((hole, [tuple(range(9))], [np.tile([[.25, .2]], (9, 1))]), snail, sharp=0, tint=(.22, .13, .08))
    verts, faces, uvs, mouth = spire(8, 10, .47, .070, .76)
    faces, uvs = outside(faces, uvs, verts)
    row = np.arange(len(verts)) // 10 % 3
    b.add((verts, faces, uvs), move(-.04, .066, .31) @ turn('Y', 10) @ turn('Z', -97), sharp=80, tints=np.where((row == 0)[:, None], (.62, .44, .30), (1., .92, .80)))
    b.add((verts[mouth], [tuple(range(10))], [np.tile([[.25, .2]], (10, 1))]), move(-.04, .066, .31) @ turn('Y', 10) @ turn('Z', -97), sharp=0, tint=(.24, .15, .09))
    verts = np.concatenate(b.verts)
    shift = np.array([(verts[:, 0].max() + verts[:, 0].min()) / 2, verts[:, 1].min(), (verts[:, 2].max() + verts[:, 2].min()) / 2])
    b.verts = [(v - shift) * [.9 / np.ptp(verts[:, 0]), 1, 1] for v in b.verts]
    b.make(ao=.85, reach=.16, floor=0, rays=40)
    c.export('shells')


# ---------- hourglass ----------

def hourglass():
    """Stands at 0, one unit tall. The glass is a material of its own, that the game makes see-through."""
    c.reset()
    wb, wh, _ = c.wood(256, ('#5a3a22', '#8f653c', '#b98d58'), seed=711, bands=5, cracks=.4, wander=.6)
    wood = c.material('hourglass_wood', wb, c.normal_map(wh, 1.), rough=.5)
    brass = c.material('hourglass_brass', color=c.rgb('#c79a45'), rough=.3, metal=.9)
    grain = c.tile_noise(128, 40, 2, .8, 712)
    sand = c.material('hourglass_sand', c.ramp(.5 + grain * .3, (0, '#c08a3c'), (1, '#efc983')), rough=.95)
    glass = c.material('hourglass_glass', color=c.rgb('#cfe4ea'), rough=.05)
    b = Build('hourglass', wood, brass, sand)
    cap = [(0, 0), (.285, 0), (.30, .015), (.30, .045), (.275, .06), (.255, .07), (.25, .095), (0, .095)]
    for low in (0, .905):
        prof = cap if low == 0 else [(r, .095 - y) for r, y in cap[::-1]]
        b.add(c.lathe(prof, 28, (2, 1.5)), move(0, low, 0), sharp=40)
        b.add(c.lathe([(0, 0), (.185, 0), (.19, .012), (.185, .026), (0, .026)], 24), move(0, .092 if low == 0 else .882, 0), mat=1, sharp=50)
    post = [(.026, 0), (.032, .06), (.022, .12), (.030, .30), (.036, .40), (.030, .50), (.022, .68), (.032, .74), (.026, .80)]
    for k in range(3):
        a = np.radians(40 + 120 * k)
        b.add(c.lathe(post, 9, (.4, 1)), move(np.sin(a) * .235, .10, np.cos(a) * .235), sharp=60, tint=.92)
    # What is left above, the thread and the heap below
    b.add(c.lathe([(0, .515), (.02, .53), (.07, .58), (.122, .64), (.135, .68), (.06, .662), (0, .655)], 20, (2, 2)), mat=2, sharp=70)
    b.add(c.tube([(0, .53, 0), (0, .30, 0)], .009, 5), mat=2)
    b.add(c.lathe([(0, .121), (.142, .121), (.146, .16), (.10, .215), (.04, .28), (0, .30)], 20, (2, 2)), mat=2, sharp=70)
    b.make(ao=.5, reach=.2, rays=32)
    bulb = Build('hourglass_glass', glass)
    side = [(.150, .118), (.166, .17), (.160, .27), (.120, .37), (.060, .45), (.024, .50), (.060, .55), (.120, .63), (.160, .73), (.166, .83), (.150, .882)]
    r, y = np.array(side).T
    t = np.linspace(0, len(side) - 1, 25)
    bulb.add(c.lathe(list(zip(np.interp(t, range(len(side)), r), np.interp(t, range(len(side)), y))), 24), sharp=80)
    bulb.make()
    c.export('hourglass')


MODELS = {'hourglass': hourglass, 'lemons': lemons, 'jug': jug, 'olives': olives, 'branch': branch, 'shells': shells}

if __name__ == '__main__':
    for name in sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else MODELS:
        MODELS[name]()
