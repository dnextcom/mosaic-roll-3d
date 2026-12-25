"""bag_classic, bag_saffron, bag_even and bag_relics: the artisan bags of the start menu.

The cloth is simulated once, finely: a round sack dropped over a lumpy filling and gathered at the neck. The game gets a
light mesh sampled from it, with the small folds, the weave, the stitching and the occlusion baked into one texture.
"""
import os
import sys
from types import SimpleNamespace

import bpy
import numpy as np
from mathutils import Matrix
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
import sculpt as z
from common import Build, move, turn

AROUND, BASE, SIDE = 112, 8, 44  # columns and rows of the simulated cloth
FRONT = .45  # how much texture the front takes from the back
SIZE = 512
GROW = 1.085  # from the simulated size to the 1.7 of the contract
TAU = 2 * np.pi


def blender(v):
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)


def game(v):
    return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


# ---------- cloth ----------

def directions(n, seed):
    d = np.random.default_rng(seed).normal(size=(n, 3))
    return d / np.linalg.norm(d, axis=1, keepdims=True)


def heap(fill, seed, slump):
    """The dice inside, as one lumpy body. fill: its three half sizes and how much the lumps show."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=56, ring_count=32, radius=1)
    ob = bpy.context.object
    q = game(np.array([v.co for v in ob.data.vertices]))
    lump, _ = c.cells(q, directions(26, seed))
    p = np.sign(q) * np.abs(q) ** .86 * np.array(fill[:3]) + np.array([slump[0] * .4, fill[1], slump[1] * .4])
    p = p + q * (.10 * c.smooth(0, .22, lump) - .05 + .05 * c.noise3(q, 2.2, 2, seed=seed))[:, None] * fill[3]
    p[:, 1] = np.maximum(p[:, 1], .02)
    ob.data.vertices.foreach_set('co', blender(p).ravel())
    return ob


def sew(girth, tall, neck, tie, mouth, fill, pleats, deep, seed, stiff=1.2, mass=.25, frames=72, slump=(0, 0), hold=.25):
    """Drops a sack of cloth `girth` around and `tall` high over its filling and gathers it `neck` above the base.

    tie and mouth: (radius, height) of the gathered ring and of the open rim. pleats and deep: how many folds the cord makes
    and their depth. slump: how far the neck leans in x and z. hold: how firmly the rim keeps its shape. Returns the settled
    grid, one row after another from the centre of the base to the rim, how far along the cloth every row is, and the radius
    of the base.
    """
    c.reset()
    scene = bpy.context.scene
    R = girth / TAU
    along = np.concatenate([R * np.arange(1, BASE + 1) / BASE, R + tall * np.arange(1, SIDE + 1) / SIDE])
    a = np.arange(AROUND) / AROUND * TAU
    way = np.stack([np.sin(a), 0 * a, np.cos(a)], -1)
    up = np.array([0, 1, 0])
    flat = np.array([way * min(s, R) + up * max(s - R, 0) for s in along])
    phase = pleats * a + .5 * np.sin(a * 2 + seed) + .4 * np.sin(a * 3 + 2 * seed)

    tied = flat.copy()
    k0 = int(np.abs(along - R - neck).argmin())
    for k in range(k0, len(along)):
        f = (k - k0) / (len(along) - 1 - k0)
        r = c.lerp(tie[0], mouth[0], f ** .8) + deep * (1 - .25 * f) * np.cos(phase) + .03 * f * np.sin(a * 2 + seed)
        tied[k] = way * r[:, None] + up * (c.lerp(tie[1], mouth[1], f) + .05 * f * np.sin(a * 3 + seed))[:, None] + np.array([slump[0], 0, slump[1]])

    rows = len(along)
    faces = c.grid_faces(AROUND, rows - 1, True) + [(rows * AROUND, i, (i + 1) % AROUND) for i in range(AROUND)]
    me = bpy.data.meshes.new('sack')
    me.from_pydata(blender(np.vstack([flat.reshape(-1, 3), np.zeros((1, 3))]) + up * .02).tolist(), [], faces)
    ob = bpy.data.objects.new('sack', me)
    scene.collection.objects.link(ob)
    ob.shape_key_add(name='flat')
    key = ob.shape_key_add(name='tied')
    key.data.foreach_set('co', blender(np.vstack([tied.reshape(-1, 3), np.zeros((1, 3))])).ravel())
    for frame, value in ((1, 0), (28, 1)):
        key.value = value
        key.keyframe_insert('value', frame=frame)
    pin = ob.vertex_groups.new(name='pin')
    pin.add([k0 * AROUND + i for i in range(AROUND)], 1, 'REPLACE')
    pin.add([(rows - 1) * AROUND + i for i in range(AROUND)], hold, 'REPLACE')

    inside = heap(fill, seed, slump)
    bpy.ops.mesh.primitive_plane_add(size=8)
    for thing in (inside, bpy.context.object):
        thing.modifiers.new('hit', 'COLLISION')
        thing.collision.thickness_outer, thing.collision.cloth_friction = .014, 14

    m = ob.modifiers.new('cloth', 'CLOTH')
    s, hit = m.settings, m.collision_settings
    s.quality, s.mass, s.air_damping = 8, mass, 2
    s.tension_stiffness = s.compression_stiffness = 18
    s.shear_stiffness, s.bending_stiffness = 6, stiff
    s.tension_damping = s.compression_damping = s.shear_damping = 8
    s.vertex_group_mass, s.pin_stiffness = 'pin', 1
    hit.use_self_collision, hit.self_distance_min, hit.distance_min, hit.collision_quality = True, .014, .014, 3
    m.point_cache.frame_end = scene.frame_end = frames
    for f in range(1, frames + 1):
        scene.frame_set(f)
    done = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    out = np.empty(len(done.vertices) * 3)
    done.vertices.foreach_get('co', out)
    out = game(out.reshape(-1, 3))[:-1].reshape(rows, AROUND, 3)
    # The filling and the ground must not travel with the bag
    c.reset()
    # Rests on the table whatever the solver left under it
    out[..., 1] = np.maximum(out[..., 1] - np.percentile(out[..., 1], 3), .004)
    lo, hi = out.min((0, 1)), out.max((0, 1))
    return out - np.array([lo[0] + hi[0], 0, lo[2] + hi[2]]) / 2, along, R


def spline(a, x, wrap=False):
    """Catmull-Rom along the first axis, at fractional positions."""
    n, i = len(a), np.floor(x).astype(int)
    f = (x - i).reshape((-1,) + (1,) * (a.ndim - 1))
    p0, p1, p2, p3 = (a[(i + k) % n if wrap else np.clip(i + k, 0, n - 1)] for k in (-1, 0, 1, 2))
    return p1 + .5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)))


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def grid_normals(p):
    """Normals of a closed grid, rows upwards and columns to the right."""
    right = np.roll(p, -1, 1) - np.roll(p, 1, 1)
    return unit(np.cross(right, np.gradient(p, axis=0)))


class Cloth:
    """The settled cloth, readable at any angle (0 at the front, to the right) and distance along it."""

    def __init__(self, grid, along, radius):
        self.grid, self.along, self.radius, self.end = grid, along, radius, along[-1]
        self.normals = grid_normals(grid)
        rows, n = grid.shape[:2]
        near = (np.roll(grid, 2, 1) + np.roll(grid, -2, 1)) / 2 - grid
        self.crease = (near * self.normals).sum(-1)
        points = grid.reshape(-1, 3)
        tree = BVHTree.FromPolygons(points.tolist(), c.grid_faces(n, rows - 1, True))
        self.light = c.shade(points + self.normals.reshape(-1, 3) * .012, self.normals.reshape(-1, 3), [tree], .55, 0, 44, .85).reshape(rows, n)

    def at(self, field, angle, s):
        """Values of a field for every distance s (rows) and angle (columns)."""
        k = np.interp(s, self.along, np.arange(len(self.along)))
        return np.moveaxis(spline(np.moveaxis(spline(field, k), 1, 0), np.asarray(angle) / TAU * AROUND, True), 0, 1)

    def spot(self, angle, s, lift=0.):
        """Point on the outside of the cloth, and its normal."""
        p, n = (self.at(f, [angle], [s])[0, 0] for f in (self.grid, self.normals))
        return p + unit(n) * lift, unit(n)

    def path(self, angles, dist, lift, soft=2.):
        """A line lying over the folds: it follows the cloth but jumps over the narrow valleys."""
        p = np.array([self.spot(a, s, up)[0] for a, s, up in zip(angles, dist, np.broadcast_to(lift, len(angles)))])
        out = p.copy()
        w = np.exp(-.5 * ((np.arange(len(p))[:, None] - np.arange(len(p))) / soft) ** 2)
        out[1:-1] = (w @ p / w.sum(1, keepdims=True))[1:-1]
        mid = np.array([0, 1, 0]) * p[:, 1:2]
        r0, r1 = (np.linalg.norm((q - mid)[:, [0, 2]], axis=1) for q in (p, out))
        out[:, [0, 2]] *= (np.maximum(r0, r1) / np.maximum(r1, 1e-6))[:, None]
        return out


# ---------- texture layout of the body ----------

def angle_of(u):
    """Angle under a texture column; the front gets more of them than the back, where the seam is."""
    a = np.linspace(-np.pi, np.pi, 4001)
    return np.interp(u, .5 + (a + FRONT * np.sin(a)) / TAU, a)


def row_of(s, cloth):
    """Texture height of a distance along the cloth: nobody looks under the bag."""
    k = .7 * cloth.radius
    return np.where(np.asarray(s) < k, np.asarray(s) / k * .04, .04 + (np.asarray(s) - k) / (cloth.end - k) * .96)


def body(b, cloth, paint, cols=64, rows=26):
    """Light mesh and baked maps of the cloth. paint(q) returns base, rough and a fine height, and may add metal.

    q holds the texels in cloth units: x around from the front, y up from the edge of the base, end (y of the rim), p, n,
    fold (1 in the creases), ridge (1 on the crests) and light.
    """
    n = SIZE
    u, v = (np.arange(n) + .5) / n, 1 - (np.arange(n) + .5) / n
    angle = angle_of(u)
    line = np.linspace(0, cloth.end, 4001)
    s = np.interp(v, row_of(line, cloth), line)
    p = cloth.at(cloth.grid, angle, s)
    # Rows run downwards in the image: the vertical derivative changes sign
    du, dv = np.gradient(p, axis=1), -np.gradient(p, axis=0)
    true = unit(np.cross(du, dv))
    crease = cloth.at(cloth.crease, angle, s) / .02
    q = SimpleNamespace(x=np.broadcast_to(angle * cloth.radius, (n, n)), y=np.broadcast_to((s - cloth.radius)[:, None], (n, n)), end=cloth.end - cloth.radius,
                        p=p, n=true, fold=np.clip(crease, 0, 1), ridge=np.clip(-crease, 0, 1), light=np.clip(cloth.at(cloth.light, angle, s), 0, 1))
    maps = paint(q)
    h = maps['height']
    hu, hv = np.gradient(h, axis=1), -np.gradient(h, axis=0)
    fine = unit(true - hu[..., None] * du / np.maximum((du * du).sum(-1, keepdims=True), 1e-9) - hv[..., None] * dv / np.maximum((dv * dv).sum(-1, keepdims=True), 1e-9))

    # Mesh: rows close together where the cloth turns, columns where the texture is
    ends = np.linspace(0, cloth.end, 400)
    mean = cloth.at(cloth.grid, np.linspace(0, TAU, 48, endpoint=False), ends)
    bend = np.linalg.norm(np.gradient(np.gradient(mean, axis=0), axis=0), axis=-1).mean(1)
    want = np.cumsum((.35 * bend.mean() + bend) * np.where(ends < cloth.radius * .75, .12, 1))
    low_s = np.interp(np.linspace(want[0], want[-1], rows + 1)[1:], want, ends)
    low_u = np.arange(cols) / cols
    low = cloth.at(cloth.grid, angle_of(low_u), low_s)
    r = len(low_s)
    flip = np.linalg.norm(low[:-1] - np.roll(low, -1, 1)[1:], axis=-1) > np.linalg.norm(np.roll(low, -1, 1)[:-1] - low[1:], axis=-1)
    faces, uvs = [], []
    low_v = row_of(low_s, cloth)
    for j in range(r - 1):
        for i in range(cols):
            quad = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
            for t in (((0, 1, 3), (1, 2, 3)) if flip[j, i] else ((0, 1, 2), (0, 2, 3))):
                faces.append(tuple(quad[k][0] * cols + quad[k][1] % cols for k in t))
                uvs.append(np.array([(quad[k][1] / cols, low_v[quad[k][0]]) for k in t]))
    verts = np.vstack([low.reshape(-1, 3), [[*low[0].mean(0)]]])
    faces += [(r * cols, i, (i + 1) % cols) for i in range(cols)]
    uvs += [np.array([(i / cols, 0), (i / cols, low_v[0]), ((i + 1) / cols, low_v[0])]) for i in range(cols)]
    first = len(b.faces)
    b.add((verts, faces, uvs), sharp=179)
    corner = np.zeros((r * cols + 1, 3))
    for f, m in zip(b.faces[first:], b.normals[first:]):
        for i, w in zip(f, m):
            corner[i - (b.count - len(verts))] = w
    corner = corner[:-1].reshape(r, cols, 3)

    # Hem: the cloth is folded inwards along the rim
    rim, inner = low[-1], cloth.at(cloth.grid, angle_of(low_u), [cloth.end - .07])[0]
    out = cloth.at(cloth.normals, angle_of(low_u), [cloth.end])[0]
    hem = np.stack([rim, rim - out * .012 + [0, .008, 0], inner - unit(cloth.at(cloth.normals, angle_of(low_u), [cloth.end - .07])[0]) * .024])
    tv = [low_v[-1], 1 - .004, float(row_of(cloth.end - .07, cloth))]
    ring = [[(j * cols + i, j * cols + (i + 1) % cols, (j + 1) * cols + (i + 1) % cols, (j + 1) * cols + i) for i in range(cols)] for j in range(2)]
    b.add((hem.reshape(-1, 3), sum(ring, []), [np.array([(i / cols, tv[j]), ((i + 1) / cols, tv[j]), ((i + 1) / cols, tv[j + 1]), (i / cols, tv[j + 1])]) for j in range(2) for i in range(cols)]), sharp=179)

    # Which light triangle every texel falls in, and what its shading lacks
    jj = np.clip(np.searchsorted(low_v, v) - 1, 0, r - 2)[:, None] * np.ones(n, int)[None]
    ii = np.floor(u * cols).astype(int)[None] * np.ones(n, int)[:, None]
    fu, fv = u[None] * cols - ii, ((v[:, None] - low_v[jj]) / (low_v[jj + 1] - low_v[jj])).clip(0, 1)
    turned = flip[jj, ii]
    second = np.where(turned, fu + fv > 1, fv > fu)
    A, B, C, D = ((jj, ii), (jj, (ii + 1) % cols), (jj + 1, (ii + 1) % cols), (jj + 1, ii))
    P, N = [low[k] for k in (A, B, C, D)], [corner[k] for k in (A, B, C, D)]
    pick = lambda one, two, three, four: np.where(turned[..., None], np.where(second[..., None], one, two), np.where(second[..., None], three, four))
    # Edges along u and along v of the four possible triangles
    eu, ev = pick(P[2] - P[3], P[1] - P[0], P[2] - P[3], P[1] - P[0]), pick(P[2] - P[1], P[3] - P[0], P[3] - P[0], P[2] - P[1])
    near = pick(N[1] * (1 - fv)[..., None] + N[2] * (fu + fv - 1)[..., None] + N[3] * (1 - fu)[..., None],
                N[0] * (1 - fu - fv)[..., None] + N[1] * fu[..., None] + N[3] * fv[..., None],
                N[0] * (1 - fv)[..., None] + N[2] * fu[..., None] + N[3] * (fv - fu)[..., None],
                N[0] * (1 - fu)[..., None] + N[1] * (fu - fv)[..., None] + N[2] * fv[..., None])
    flat = unit(np.cross(eu, ev))
    # Gradients of u and v over the triangle, from its two edges
    area = np.maximum(np.linalg.norm(np.cross(eu, ev), axis=-1, keepdims=True), 1e-12)
    gu = np.cross(ev, flat) / area / cols
    gv = np.cross(flat, eu) / area * (low_v[jj + 1] - low_v[jj])[..., None]
    normal = z.tilt(unit(near), flat, gu, gv, fine)

    base = maps['base'] * q.light[..., None] ** np.array([.85, 1., 1.1])
    # The strip nobody sees, under the bag, lends its black to the inside
    rough, metal = np.broadcast_to(maps['rough'], (n, n)).copy(), np.broadcast_to(maps.get('metal', 0.), (n, n))
    base[v < .035], normal[v < .035], rough[v < .035] = c.rgb('#0d0907'), (.5, .5, 1), 1
    half = lambda x: x.reshape(n // 2, 2, n // 2, 2).mean((1, 3))
    return base, normal, c.orm(half(rough), half(metal))


def lid(b, cloth, neck, depth=.10, cols=64):
    """Darkness inside: closes the bag a little under its neck."""
    s = cloth.radius + neck - depth
    ring = cloth.at(cloth.grid, angle_of(np.arange(cols) / cols), [s])[0]
    ring = ring - unit(cloth.at(cloth.normals, angle_of(np.arange(cols) / cols), [s])[0]) * .004
    verts = np.vstack([ring, [ring.mean(0) - [0, .08, 0]]])
    b.add((verts, [(cols, i, (i + 1) % cols) for i in range(cols)], [np.full((3, 2), .012) + [[0, 0], [.01, 0], [.01, .01]]] * cols), sharp=179)


# ---------- cords and fittings ----------

STRIP = 64  # the trim texture holds four strips of this height, repeating along their length


def strip_axes():
    u, v = np.meshgrid((np.arange(256) + .5) / 256, 1 - (np.arange(STRIP) + .5) / STRIP)
    return u, v


def cord(tones, other=None, plies=2, turns=14, seed=0):
    """Twisted strands, alternating two colours if given both."""
    u, v = strip_axes()
    twist = u * turns + v * plies
    lay = np.abs(np.sin(np.pi * twist)) ** .7
    t = .15 + lay * .65 + c.tile_noise(256, 26, 3, .7, seed, (1, 3))[:STRIP] * .16
    one, two = (c.ramp(t, (0, x[0]), (.5, x[1]), (1, x[2])) for x in (tones, other or tones))
    return dict(base=np.where((np.floor(twist) % 2 == 0)[..., None], one, two), height=lay * .010, rough=.88, metal=0.)


def hide_strip(tones, seed=0, stitched=False):
    """Leather, with a seam along both borders if stitched."""
    u, v = strip_axes()
    big, grain = c.tile_noise(256, 5, 4, .6, seed)[:STRIP], c.tile_noise(256, 34, 3, .7, seed + 1)[:STRIP]
    base = c.ramp(.5 + big * .25 + grain * .12, (0, tones[0]), (.5, tones[1]), (1, tones[2]))
    height = grain * .0012 + big * .002
    if stitched:
        seam = (np.abs(np.abs((v * 2) % 1 - .5) - .36) < .035) * (np.abs((u * 22) % 1 - .5) < .3)
        base, height = c.mix(base, c.rgb('#c9b48c'), seam * .85), height + seam * .003
    return dict(base=base, height=height, rough=.58 + grain * .06, metal=0.)


def threads(tones, seed=0):
    """Loose threads of a tassel, running down."""
    u, v = strip_axes()
    lines = c.tile_noise(256, 30, 2, .8, seed)[0][None] * np.ones((STRIP, 1))
    base = c.ramp(.5 + lines * .3 + c.tile_noise(256, 9, 3, .6, seed + 1)[:STRIP] * .1, (0, tones[0]), (.5, tones[1]), (1, tones[2]))
    return dict(base=base, height=lines * .004, rough=.9, metal=0.)


def brass(seed=0):
    big, scratch = c.tile_noise(256, 4, 4, .6, seed)[:STRIP], c.tile_noise(256, 30, 3, .7, seed + 1, (1, 8))[:STRIP]
    dull = c.smooth(.4, 1.3, big)
    base = c.ramp(.55 + big * .25 + scratch * .15, (0, '#8a6231'), (.5, '#c4934c'), (1, '#ecc887'))
    return dict(base=c.mix(base, c.rgb('#54432a'), dull * .6), height=scratch * .0006, rough=.34 + dull * .3, metal=.88 - dull * .4)


def trim(name, *strips):
    """One small material out of up to four strips."""
    maps = {k: np.zeros((256, 256) + ((3,) if k in ('base', 'normal') else ())) for k in ('base', 'normal', 'rough', 'metal')}
    for i in range(4):
        band, at = strips[i % len(strips)], slice(i * STRIP, (i + 1) * STRIP)
        maps['base'][at], maps['rough'][at], maps['metal'][at] = band['base'], band['rough'], band['metal']
        maps['normal'][at] = c.normal_map(band['height'], 1.)
    return c.material(name, maps['base'], maps['normal'], c.orm(maps['rough'], maps['metal']))


def on(k, piece):
    """Moves the UVs of a piece to strip k: u runs along it, v from 0 to 1 across."""
    verts, faces, uvs = piece
    return verts, faces, [np.stack([np.asarray(u)[:, 0], 1 - (k + 1 - np.clip(np.asarray(u)[:, 1], .03, .97)) / 4], -1) for u in uvs]


def rope(path, r, n=6, repeat=3., caps=True, flat=1.):
    return c.tube(path, r, n, (repeat, 1), caps, flat)


def facing(p, n, spin=0):
    """Placement that turns +Z towards n, keeping +Y as upright as it can."""
    side = unit(np.cross([0, 1, 0], n))
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = side, np.cross(n, side), n, p
    return Matrix(m) @ turn('Z', spin)


def hanging(p, q):
    """Placement for something that hangs from p towards q, lying on the bag."""
    down = unit(q - p)
    out = unit(p * [1, 0, 1])
    side = unit(np.cross(-down, out))
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = side, -down, np.cross(side, -down), p
    return Matrix(m)


def girdle(cloth, s, r, sink=.35, wave=.012, seed=0, start=0.):
    """Closed line tight around the gathers, `r` thick."""
    a = np.linspace(0, TAU, 44) + start
    p = cloth.at(cloth.grid, a, [s])[0]
    mid = p.mean(0)
    out = np.hypot(p[:, 0] - mid[0], p[:, 2] - mid[2])
    wide = np.max([np.roll(out[:-1], k) for k in range(-2, 3)], 0)
    wide = np.append(wide, wide[0])
    wide = np.convolve(np.concatenate([wide[-4:-1], wide, wide[1:4]]), np.ones(7) / 7, 'valid')
    rad = wide + r * (1 - sink)
    y = p[:, 1].mean() + wave * np.sin(a * 2 + seed)
    return np.stack([mid[0] + np.sin(a) * rad, y, mid[2] + np.cos(a) * rad], -1)


def knot(size, r, n=6, k=26):
    """Overhand knot facing +Z."""
    t = np.linspace(0, TAU, k)
    return rope(np.stack([np.sin(t) + 2 * np.sin(2 * t), np.cos(t) - 2 * np.cos(2 * t), -np.sin(3 * t) * .8], -1) / 3 * size, r, n, 3., False)


def tassel(length, r, n=12):
    """Hangs from the origin: a bound head and a skirt of threads."""
    L = length
    skirt = c.lathe([(0, -L * .9), (r * 1.02, -L), (r * 1.0, -L * .82), (r * .82, -L * .5), (r * .5, -L * .28)], n, (1, 1.4 / L), wobble=.07, seed=2)
    head = c.lathe([(r * .5, -L * .29), (r * .62, -L * .26), (r * .5, -L * .22), (r * .72, -L * .15), (r * .62, -L * .05), (0, 0)], n, (1, 3.))
    return skirt, head


def classic():
    cloth = Cloth(*sew(4.9, 1.85, 1.30, (.36, 1.22), (.56, 1.66), (.72, .50, .68, 1), 13, .075, 3, slump=(.03, .02)))

    def paint(q):
        n = SIZE
        warp, weft = c.tile_noise(n, 70, 2, .8, 401, (1, 7)), c.tile_noise(n, 80, 2, .8, 402, (7, 1))
        slub = c.tile_noise(n, 24, 3, .7, 403, (5, 1)) * .5 + c.tile_noise(n, 24, 3, .7, 404, (1, 5)) * .5
        big = c.noise3(q.p, 2.2, 4, seed=5)
        weave = warp * .5 + weft * .5
        base = c.ramp(.5 + big * .12 + weave * .13 + slub * .12 + q.ridge * .18 - q.fold * .2, (0, '#8f7a5f'), (.5, '#c0aa8c'), (1, '#e3d5bb'))
        height = weave * .0016 + slub * .0014 + q.fold * -.002
        # Clay: dust and splashes low down, and the swipe of four fingers
        dust = c.smooth(.42, .0, q.y + .16 * big) * .75
        base = c.mix(base, c.rgb('#93644a'), dust * (.55 + .3 * slub).clip(0, 1))
        blot = c.smooth(.42, .72, c.noise3(q.p, 5, 4, seed=8) + .25 * c.smooth(.9, .1, q.y)) * (q.y < 1.1)
        base = c.mix(base, c.rgb('#a5684a'), blot * .62)
        slip = c.smooth(.62, .8, c.noise3(q.p, 6.5, 4, seed=11)) * (q.y < 1.0)
        base = c.mix(base, c.rgb('#e0d5c2'), slip * .7)
        for k in range(4):
            x, y = q.x - .20 - k * .085, q.y - .74 - (.05, .0, .02, .08)[k]
            x = x + .10 * y + .22 * y * y
            streak = c.smooth(.036, .024, np.abs(x) + .012 * slub) * c.smooth(.20, .16, np.abs(y + .02)) * c.smooth(-.75, .5, slub + weave * .6 + y * 3.2 + .35)
            base = c.mix(base, c.rgb('#8f5238'), streak * .85)
        # A patch sewn on by hand
        t = np.radians(-9)
        x, y = q.x + .47, q.y - .46
        x, y = x * np.cos(t) - y * np.sin(t), x * np.sin(t) + y * np.cos(t)
        d = np.maximum(np.abs(x) / .22, np.abs(y) / .19)
        patch = c.smooth(1.0, .975, d)
        base = c.mix(base, c.ramp(.5 + weft * .2 + slub * .25 + big * .1 - q.fold * .2, (0, '#6c6a63'), (.5, '#8f8d84'), (1, '#b3b0a4')), patch)
        along = np.where(np.abs(x) / .22 > np.abs(y) / .19, y, x)
        whip = (np.abs(d - .98) < .11) * (np.abs((along / .062) % 1 - .5) < .17)
        base = c.mix(base, c.rgb('#4a3426'), whip * .85)
        # Rolled hem with its running stitch
        hem = c.smooth(.105, .095, q.end - q.y)
        run = (np.abs(q.end - q.y - .085) < .008) * (np.abs((q.x / .085) % 1 - .5) < .3)
        base = c.mix(base * (1 - .10 * hem)[..., None], c.rgb('#4a3426'), run * .8)
        height = height + patch * .006 + whip * .004 + hem * .005 + run * .003
        return dict(base=base, rough=.93 - slip * .1, height=height)
    dress('bag_classic', cloth, paint, 1.30, trim('leather', hide_strip(('#2c1a10', '#4d3020', '#7a5236'), 411)), classic_cord)


def classic_cord(b, cloth):
    neck = cloth.radius + 1.30
    for k, (up, wave) in enumerate(((-.028, 1), (.032, 2.4))):
        b.add(on(0, rope(girdle(cloth, neck + up, .032, wave=.010, seed=wave), .032, 6, 2., False)), mat=1, sharp=70)
    p, n = cloth.spot(.05, neck, .07)
    b.add(on(0, knot(.095, .030)), facing(p, n, 20), mat=1, sharp=70)
    for side, reach in ((-1, .56), (1, .44)):
        k = np.linspace(0, 1, 13)
        path = cloth.path(.05 + side * (.05 + .26 * k ** .8), neck - .02 - reach * k, .03 + .05 * np.exp(-k * 9))
        b.add(on(0, rope(path, .025, 5, 2.)), mat=1, sharp=70)
        b.add(on(0, knot(.050, .021, 5, 14)), facing(path[-1], unit(path[-1] * [1, 0, 1]), side * 40), mat=1, sharp=70)


def dress(name, cloth, paint, neck, extra, fittings, rows=26, cols=64):
    """Puts together cloth, inside and fittings, and exports the bag."""
    b = Build(name)
    base, normal, orm = body(b, cloth, paint, cols, rows)
    lid(b, cloth, neck, cols=cols)
    b.materials = (c.material(name, base, normal, orm, double=True), extra)
    start = len(b.verts)
    fittings(b, cloth)
    foot = np.concatenate(b.verts).min(0) * [0, 1, 0]
    b.verts = [(p - foot) * GROW for p in b.verts]
    # The cloth carries its own shade; cords and fittings get theirs from everything around them
    trees = b.tree()
    ob = b.make(paint=lambda verts, colors: shade_from(b, start, trees, verts, colors))
    c.export(name, 80)
    return ob


def shade_from(b, start, tree, verts, colors):
    first = sum(len(v) for v in b.verts[:start])
    normal = np.zeros_like(verts)
    for f, n in zip(b.faces, b.normals):
        for i, w in zip(f, n):
            normal[i] += w
    colors[first:] *= c.shade(verts[first:], unit(normal[first:]), [tree], .3, 0, 32, .8)[:, None]
    return colors


def bead(r, n=8):
    """Turned bead threaded on a vertical cord, centred."""
    return c.lathe([(r * .35, -r * .9), (r * .8, -r * .62), (r, 0), (r * .8, r * .62), (r * .35, r * .9)], n, (1, .5 / r))


def saffron():
    cloth = Cloth(*sew(4.5, 2.06, 1.40, (.28, 1.30), (.52, 1.74), (.67, .54, .63, .8), 17, .06, 7, stiff=.5, slump=(-.02, .02)))

    def paint(q):
        n = SIZE
        weave = c.tile_noise(n, 90, 2, .8, 421, (1, 6)) * .5 + c.tile_noise(n, 90, 2, .8, 422, (6, 1)) * .5
        big = c.noise3(q.p, 2.4, 4, seed=5)
        # Dyed by hand: the vat took unevenly and the crests have faded
        base = c.ramp(.5 + big * .20 + weave * .09 + q.ridge * .3 - q.fold * .3, (0, '#6b3d1a'), (.5, '#b3733a'), (.8, '#cd9659'), (1, '#e4bd88'))
        height = weave * .0010

        def braid(low, tall, step):
            """Tablet-woven band: mask, colour and relief."""
            t = (q.y - low) / tall
            k = (q.x / step) % 1 - .5
            band = c.smooth(-.012, .012, t) * c.smooth(1.012, .988, t)
            diamond = np.abs(k) * 1.0 + np.abs(t - .5) * 1.05
            col = np.broadcast_to(c.rgb('#6b2f28'), t.shape + (3,))
            col = c.mix(col, c.rgb('#e2d3b0'), c.smooth(.40, .37, diamond))
            col = c.mix(col, c.rgb('#6b2f28'), c.smooth(.29, .26, diamond))
            col = c.mix(col, c.rgb('#33435f'), c.smooth(.17, .14, diamond))
            edge = np.minimum(np.abs(t - .08), np.abs(t - .92))
            col = c.mix(col, c.rgb('#33435f'), c.smooth(.075, .06, np.minimum(np.abs(t), np.abs(1 - t))))
            col = c.mix(col, c.rgb('#e2d3b0'), c.smooth(.030, .018, np.abs(edge - .035)))
            thread = .5 + .5 * np.sin(q.x / step * TAU * 9)
            return band, col * (.86 + .16 * thread + .10 * q.ridge - .22 * q.fold + .06 * big)[..., None], band * (.005 + .0010 * thread)
        for low, tall, step in ((q.end - .27, .21, .155), (.20, .21, .155)):
            band, col, up = braid(low, tall, step)
            base, height = c.mix(base, col, band), height + up
        lines = c.smooth(.010, .006, np.abs(np.abs(q.y - .47) - .014)) + c.smooth(.010, .006, np.abs(np.abs(q.y - q.end + .32) - .014))
        base = c.mix(base, c.rgb('#6b2f28'), np.clip(lines, 0, 1) * .8)
        dust = c.smooth(.14, .0, q.y + .06 * big)
        return dict(base=c.mix(base, c.rgb('#5b4125'), dust * .5), rough=.86, height=height)

    def fittings(b, cloth):
        neck = cloth.radius + 1.40
        for up, wave in ((-.026, 0), (.028, 2)):
            b.add(on(0, rope(girdle(cloth, neck + up, .030, seed=wave), .030, 6, 1.6, False)), mat=1, sharp=70)
        p, n = cloth.spot(-.06, neck, .08)
        b.add(on(0, knot(.095, .029, 6, 28)), facing(p, n, -15), mat=1, sharp=70)
        for side, reach in ((-1, .46), (1, .66)):
            k = np.linspace(0, 1, 13)
            path = cloth.path(-.06 + side * (.06 + .24 * k ** .8), neck - .03 - reach * k, .034 + .05 * np.exp(-k * 9))
            b.add(on(0, rope(path, .021, 5, 1.6)), mat=1, sharp=70)
            for j, r in ((-1, .052), (-3, .036)):
                b.add(on(1, bead(r)), facing(path[j], unit(path[j] * [1, 0, 1])), mat=1, sharp=70)
    glaze = dict(hide_strip(('#3a1512', '#6e2a22', '#a5533f'), 425), rough=.2)
    dress('bag_saffron', cloth, paint, 1.40, trim('silk', cord(('#7d6a45', '#cdb98b', '#efe3c2'), ('#3d1613', '#75302a', '#a75a49'), seed=426), glaze), fittings)


def even():
    cloth = Cloth(*sew(4.9, 1.85, 1.30, (.35, 1.22), (.57, 1.66), (.72, .50, .68, .9), 14, .07, 12))

    def paint(q):
        n = SIZE
        twill = np.sin((np.arange(n)[None] + np.arange(n)[:, None]) * TAU / 8)
        weave = c.tile_noise(n, 80, 2, .8, 431, (1, 6)) * .6 + c.tile_noise(n, 80, 2, .8, 432, (6, 1)) * .4
        big = c.noise3(q.p, 2.4, 4, seed=5)
        shade = big * .14 + weave * .10 + q.ridge * .2 - q.fold * .28
        pale = c.ramp(.55 + shade, (0, '#a5977d'), (.5, '#d5cab4'), (1, '#efe8d8'))
        blue = c.ramp(.5 + shade * 1.3, (0, '#243247'), (.5, '#435a78'), (1, '#7f95ad'))
        # Ticking: the stripes run in pairs
        k = (q.x / (4.9 / 18)) % 1 - .5
        stripe = c.smooth(.105, .085, np.abs(np.abs(k) - .155))
        base = c.mix(pale, blue, stripe * (.93 + .07 * weave))
        base = c.mix(base, c.rgb('#8b7a5c'), c.smooth(.16, .0, q.y + .07 * big) * .45)
        hem = c.smooth(.135, .125, q.end - q.y)
        dash = np.abs((q.x / .07) % 1 - .5) < .3
        run = (np.minimum(np.abs(q.end - q.y - .115), np.abs(q.end - q.y - .085)) < .007) * dash
        base = c.mix(base * (1 - .07 * hem)[..., None], c.rgb('#2b3a50'), run * .85)
        return dict(base=base, rough=.9, height=weave * .0012 + twill * .0004 + hem * .005 + run * .003)

    def fittings(b, cloth):
        neck = cloth.radius + 1.30
        for up, wave in ((-.028, 1), (.030, 2.6)):
            b.add(on(0, rope(girdle(cloth, neck + up, .031, seed=wave), .031, 6, 1.6, False)), mat=1, sharp=70)
        for side in (-1, 1):
            a = side * .40
            p, n = cloth.spot(a, neck, .085)
            b.add(on(0, knot(.088, .029, 6, 26)), facing(p, n, side * 20), mat=1, sharp=70)
            k = np.linspace(0, 1, 9)
            reach = (.34, .26)[side > 0]
            path = cloth.path(a + side * .10 * k, neck - .03 - reach * k, .045 + .05 * np.exp(-k * 9))
            b.add(on(0, rope(path, .023, 5, 1.6)), mat=1, sharp=70)
            at = hanging(cloth.spot(a + side * .10, neck - .03 - reach, .075)[0], cloth.spot(a + side * .13, neck - .40 - reach, .085)[0])
            for k, part in zip((1, 2), tassel(.38, .098)):
                b.add(on(k, part), at, mat=1, sharp=60)
    yarn = ('#8f8268', '#d3c7ad', '#f1eadb'), ('#22304a', '#3f5676', '#7389a4')
    dress('bag_even', cloth, paint, 1.30, trim('yarn', cord(*yarn, seed=436), threads(yarn[1], 437), cord(yarn[0], turns=2, plies=9, seed=438)), fittings)


def decals():
    """Four square motifs in one strip: a wax seal with an eight-pointed star, and three brass medals."""
    u, v = strip_axes()
    k, x, y = np.floor(u * 4).astype(int), (u * 4) % 1 * 2 - 1, v * 2 - 1
    r, a = np.hypot(x, y), np.arctan2(y, x)
    star = np.minimum(np.maximum(np.abs(x), np.abs(y)), (np.abs(x) + np.abs(y)) / 2 ** .5)
    seal = c.smooth(.43, .39, star) - c.smooth(.30, .26, star) * .8 + c.smooth(.045, .02, np.abs(r - .66)) * .8
    sun = c.smooth(.30, .26, r) + c.smooth(.66, .58, r * (1.25 - .25 * np.abs(np.cos(a * 4)) ** .5 * 1.6)) * (r > .34) * .9
    moon = c.smooth(.52, .47, r) * c.smooth(.36, .41, np.hypot(x - .2, y - .08))
    leaf = c.smooth(.03, -.02, np.abs(x) - .30 * np.cos(np.clip(y / .62, -1, 1) * np.pi / 2) ** .8) * (np.abs(x) > .03)
    up = np.choose(k, [seal, sun, moon, leaf]) + (k > 0) * c.smooth(.06, .03, np.abs(r - .84)) * .8
    big, fine = c.tile_noise(256, 6, 4, .6, 451)[:STRIP], c.tile_noise(256, 30, 2, .6, 452)[:STRIP]
    wax = c.ramp(.42 + up * .22 + big * .12, (0, '#4a1816'), (.5, '#8a332c'), (1, '#bb6150'))
    gold = c.ramp(.38 + up * .4 + big * .12 + fine * .08, (0, '#5f4524'), (.5, '#b98a48'), (1, '#ecca8b'))
    return dict(base=np.where((k == 0)[..., None], wax, gold), height=up * .012, rough=np.where(k == 0, .34, .38), metal=np.where(k == 0, 0, .8))


def medal(r, k, thick=.02, n=14, wobble=0., seed=0):
    """Disc facing +Z with square motif k of the decals on its front."""
    a = np.arange(n) / n * TAU
    out = 1 + wobble * (np.sin(a * 2 + seed) + .7 * np.sin(a * 3 + seed * 2) + .5 * np.sin(a * 5))
    ring = np.stack([np.cos(a) * r * out, np.sin(a) * r * out], -1)
    verts, faces, _ = c.prism(ring, thick, thick * .4)
    return verts, faces, [np.stack([(k + .5 + verts[list(f), 0] / r * .43) / 4, np.clip(.5 + verts[list(f), 1] / r * .43, 0, 1)], -1) for f in faces]


def stud(r, n=7):
    """Domed rivet looking along +Z."""
    verts, faces, uvs = c.lathe([(r, 0), (r * .75, r * .42), (0, r * .62)], n, (1, 1))
    return verts[:, [0, 2, 1]] * [1, -1, 1], faces, uvs


def relics():
    cloth = Cloth(*sew(4.75, 1.72, 1.17, (.42, 1.10), (.64, 1.50), (.74, .47, .69, .7), 9, .095, 5, stiff=9., mass=.5, hold=.4))
    PANEL = .40

    def scallop(x):
        return PANEL + .05 * np.abs(np.sin(x / (4.75 / 14) * np.pi)) ** .6

    def paint(q):
        n = SIZE
        big, grain = c.noise3(q.p, 2.6, 4, seed=5), c.tile_noise(n, 44, 3, .7, 441)
        crease = c.smooth(.10, .0, np.abs(c.tile_noise(n, 9, 4, .6, 442))) * .6
        t = .45 + big * .2 + grain * .08 + q.ridge * .5 - q.fold * .3 - crease * .15
        base = c.ramp(t, (0, '#2b1d15'), (.45, '#573c2b'), (.8, '#8a6446'), (1, '#b89169'))
        height = grain * .0012 - crease * .0025
        # Darker foot, cut in scallops and sewn over the body
        d = scallop(q.x) - q.y
        foot = c.smooth(-.006, .006, d)
        base = c.mix(base, c.ramp(t - .06, (0, '#1f1511'), (.5, '#3c291e'), (1, '#7a5740')), foot)
        seam = (np.abs(d - .035) < .0065) * (np.abs((q.x / .052) % 1 - .5) < .3)
        base = c.mix(base, c.rgb('#c2a878'), seam * .85)
        # Tooled border above the seam
        low = q.y - PANEL
        tool = c.smooth(.007, .003, np.abs(np.abs(low - .145) - .028)) + c.smooth(.012, .006, np.hypot((q.x / .055 % 1 - .5) * .055, low - .145))
        base = base * (1 - .38 * np.clip(tool, 0, 1) * (1 - foot))[..., None]
        rim = (np.abs(q.end - q.y - .06) < .0075) * (np.abs((q.x / .062) % 1 - .5) < .3)
        base = c.mix(base, c.rgb('#c2a878'), rim * .85)
        return dict(base=base, rough=np.clip(.62 - q.ridge * .14 + grain * .06, 0, 1), height=height + foot * .010 - np.clip(tool, 0, 1) * .004 + (seam + rim) * .003)

    def fittings(b, cloth):
        neck = cloth.radius + 1.17
        belt = girdle(cloth, neck, .016, sink=.2, wave=.006)
        b.add(on(0, rope(belt, .016, 6, 1.1, False, 3.6)), mat=1, sharp=50)
        # Buckle at the front, the tail of the strap falling beside it
        p, n = cloth.spot(0, neck, .055)
        p = np.array([0, belt[:, 1].mean(), belt[:, 2].max() + .022])
        at = facing(p, np.array([0, 0, 1.]))
        t = np.linspace(0, TAU, 17)
        frame = np.stack([np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .45 * .092, np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .45 * .080, 0 * t], -1)
        b.add(on(1, rope(frame, .0155, 5, 2., False)), at, mat=1, sharp=60)
        b.add(on(1, rope([(-.085, 0, .012), (0, 0, .022), (.088, 0, .018)], .010, 5, 2.)), at, mat=1, sharp=60)
        k = np.linspace(0, 1, 9)
        tail = cloth.path(.13 + .10 * k, neck - .03 - .44 * k, .03 + .05 * np.exp(-k * 7), soft=1.4)
        b.add(on(0, rope(tail, .042, 6, 1.1, True, .30)), mat=1, sharp=50)
        for j in (3, 5, 7):
            q = unit(tail[j] * [1, .2, 1])
            b.add(on(1, stud(.017, 6)), facing(tail[j] + q * .010, q), mat=1, sharp=50)
        # Wax seal over a ribbon
        a, s = -.36, cloth.radius + .78
        ribbon = cloth.path(np.linspace(-.16, a - .03, 8), np.linspace(neck - .02, s - .20, 8), .022, soft=1.2)
        b.add(on(2, rope(ribbon, .034, 4, 2., True, .16)), mat=1, sharp=50)
        other = cloth.path(np.linspace(a, a + .10, 5), np.linspace(s, s - .24, 5), .020, soft=1.)
        b.add(on(2, rope(other, .034, 4, 2., True, .16)), mat=1, sharp=50)
        p, n = cloth.spot(a, s, .045)
        b.add(on(3, medal(.135, 0, .042, 18, .035, 1)), facing(p, unit(n * [1, .5, 1]), 14), mat=1, sharp=45)
        # The three relics: small medals hanging from the strap
        for j, a in enumerate((.50, .76, 1.02)):
            i = int(round(a / TAU * 43))
            top = belt[i] - [0, .045, 0]
            q = unit(top * [1, 0, 1])
            s0 = np.interp(top[1] - .115, cloth.at(cloth.grid, [a], cloth.along)[::-1, 0, 1][:SIDE // 2], cloth.along[::-1][:SIDE // 2])
            skin, m = cloth.spot(a, s0, .03)
            out = max(np.linalg.norm(skin * [1, 0, 1]), np.linalg.norm(top * [1, 0, 1]))
            centre = q * out + [0, top[1] - .115, 0]
            loop = np.linspace(0, TAU, 8)
            b.add(on(1, rope(np.stack([0 * loop, np.cos(loop) * .026, np.sin(loop) * .026], -1), .007, 4, 2., False)), facing(q * out + [0, top[1] - .020, 0], q), mat=1, sharp=60)
            b.add(on(3, medal(.078, j + 1, .016, 12)), facing(centre, q, (-6, 4, -3)[j]), mat=1, sharp=45)
        for i in range(14):
            x = (i + .5) * 4.75 / 14
            a = x / cloth.radius
            if np.cos(a) > -.35:
                p, n = cloth.spot(a, cloth.radius + PANEL - .075, .004)
                b.add(on(1, stud(.026, 6)), facing(p, n), mat=1, sharp=50)
    strap = hide_strip(('#1f140e', '#3f291c', '#6d4a31'), 445, True)
    dress('bag_relics', cloth, paint, 1.17, trim('fittings', strap, brass(446), dict(hide_strip(('#4a1c18', '#7d342b', '#a75a49'), 447), rough=.8), decals()), fittings, rows=25)


if __name__ == '__main__':
    models = (classic, saffron, even, relics)
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for f in models:
        if not wanted or f.__name__ in wanted:
            f()
