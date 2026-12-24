"""Wood-fired clay kiln. The door is exported open; adding its `close` extra to rotation.y shuts it."""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
from common import Build, move, turn

HEARTH = .78
HALF, SPRING, RISE = .98, .5, .78
ARCH_FRONT, ARCH_BACK = 1.58, .62
DOME = np.array([2.12, 2.42, 1.78])
DOME_AT = np.array([0, HEARTH, -.48])
SPAN = math.radians(250)
gen = np.random.default_rng(3)


def arch(half=HALF, spring=SPRING, rise=RISE, n=24):
    """Outline of the mouth from the right foot over the top to the left foot, hearth at y=0."""
    a = np.linspace(0, np.pi, n + 1)
    arc = np.stack([np.cos(a) * half, spring + np.sin(a) * rise], -1)
    return np.vstack([[half, 0], arc, [-half, 0]])


def arch_distance(x, y):
    """Signed distance-like value to the mouth outline, positive outside; y from the hearth."""
    up = np.maximum(y - SPRING, 0)
    r = np.hypot(x / HALF, up / RISE)
    return (r - 1) * HALF


# ---------- dome ----------

def dome_point(az, t):
    """az 0 faces the front, t runs 0 at the hearth to 1 at the top."""
    e = t * np.pi / 2
    ring = np.cos(e) ** .86
    p = np.stack([np.sin(az) * ring * DOME[0], np.sin(e) ** 1.04 * DOME[1], np.cos(az) * ring * DOME[2]], -1) + DOME_AT
    swell = 1 + .022 * c.noise3(p, .9, 2, seed=4) + .007 * c.noise3(p, 3, 2, seed=5)
    p = DOME_AT + (p - DOME_AT) * swell[..., None]
    # Clay smeared forward onto the brick arch
    d = arch_distance(p[..., 0], p[..., 1] - HEARTH) - .34
    lip = np.exp(-(np.maximum(d, 0) / .3) ** 2) * (p[..., 2] > -.2)
    p[..., 2] = np.where(lip > 0, np.maximum(p[..., 2], p[..., 2] + (1.30 - p[..., 2]) * lip), p[..., 2])
    p[..., 1] = np.maximum(p[..., 1], HEARTH - .02)
    return p


def dome_texture(w=1024, h=512):
    az = ((np.arange(w) + .5) / w - .5) * SPAN
    t = 1 - (np.arange(h) + .5) / h
    az, t = np.meshgrid(az, t)
    p = dome_point(az, t)
    x, y = p[..., 0], p[..., 1]
    big, mid, fine = c.noise3(p, .8, 4, seed=1), c.noise3(p, 3, 4, seed=2), c.noise3(p, 16, 3, .7, seed=3)
    trowel = c.noise3(p * np.array([1, 3.2, 1]), 2.4, 3, seed=6)
    base = c.ramp(.5 + big * .3 + trowel * .16 + fine * .1, (0, '#93755a'), (.5, '#b39678'), (1, '#cbb497'))
    straw = c.smooth(.62, .8, c.noise3(p * np.array([1, 5, 1]) + trowel[..., None] * .1, 12, 2, seed=7))
    base = c.mix(base, c.rgb('#d8c08e'), straw * .3)
    height = trowel * .012 + mid * .008 + fine * .0022

    # Render fallen off, brick courses showing
    along, course = az * 2.05, (y - HEARTH) / .155
    row = np.floor(course)
    col = along / .4 + (row % 2) * .5
    fx, fy = np.abs((col % 1) - .5) * .4, np.abs((course % 1) - .5) * .155
    joint = np.maximum(c.smooth(.182, .192, fx + fine * .003), c.smooth(.062, .072, fy + fine * .003))
    tone = c._hash(np.floor(col).astype(int) + 50, row.astype(int), row.astype(int) * 0, 3)
    brick = c.ramp(tone + fine * .12, (0, '#6d4636'), (.5, '#8f604b'), (1, '#aa8069'))
    brick = c.mix(brick, c.rgb('#a89880'), joint)
    blob = np.full_like(x, -1)
    for a0, y0, r in ((-.98, 1.72, .40), (1.12, 2.12, .30), (1.42, 1.12, .34), (-.62, 2.72, .16)):
        d = np.hypot((az - a0) * 1.9, (y - y0) * 1.25)
        blob = np.maximum(blob, r - d)
    bare = c.smooth(.0, .025, blob + mid * .16 + fine * .03 - .02)
    rim = c.smooth(.0, .06, blob + mid * .16 + fine * .03 + .03) - bare
    base = c.mix(base, brick, bare)
    base = c.mix(base, base * .8, np.clip(rim, 0, 1) * .8)
    height = height * (1 - bare) - bare * (.035 + joint * .016 - fine * .002)

    # Heat cracks, denser near the mouth
    near = np.exp(-np.maximum(arch_distance(x, y - HEARTH) - .3, 0) / .8) * (np.cos(az) > 0)
    crack = c.smooth(.03, .006, np.abs(c.noise3(p, 1.7, 4, seed=8))) * c.smooth(-.35, .3, c.noise3(p, 1.3, 2, seed=9) + near * .7) * (1 - bare)
    base = c.mix(base, base * .35, crack * .85)
    height -= crack * .012

    # Soot licking up from the mouth towards the chimney
    top = HEARTH + SPRING + RISE
    rise_ = np.maximum(y - top + .15, 0)
    plume = np.exp(-(x / (.55 + rise_ * .22 + mid * .14)) ** 2) * c.smooth(-.5, .1, y - top) * np.exp(-rise_ * .32)
    halo = np.exp(-np.maximum(arch_distance(x, y - HEARTH) - .3, 0) / .22) * c.smooth(.35, .95, y - HEARTH)
    soot = np.clip(np.maximum(plume * 1.35, halo) * (np.cos(az) > .2) * (.85 + trowel * .3 + mid * .25), 0, 1)
    base = c.mix(base, c.rgb('#1b1512'), soot * .92)
    # Rain streaks and grime at the foot
    damp = c.smooth(.55, 0, y - HEARTH + mid * .2) * .4 + c.smooth(.3, 1, c.noise3(p * np.array([3, .25, 3]), 2.5, 3, seed=10)) * .22
    base = c.mix(base, base * .55, damp)
    normal = c.normal_map(height / 8.7, 1.1, wrap=False)
    return base, normal


def dome(b, mat):
    nu, nv = 52, 16
    az, t = np.meshgrid(np.linspace(-np.pi, np.pi, nu + 1), np.linspace(0, 1, nv + 1) ** .92 * .985)
    p = dome_point(az, t)
    uv = np.stack([az / SPAN + .5, t], -1).reshape(-1, 2)
    faces = []
    v = p.reshape(-1, 3)
    for f in c.grid_faces(nu, nv):
        m = v[list(f)].mean(0)
        if m[2] > 0 and arch_distance(m[0], m[1] - HEARTH) < .12:
            continue
        faces.append(f)
    cap = tuple(range(nv * (nu + 1), nv * (nu + 1) + nu))
    faces.append(cap)
    b.add((v, faces, [uv[list(f)] for f in faces]), mat=mat, sharp=80)


# ---------- brickwork ----------

def brick_tint(dark=1.):
    k = gen.uniform(.78, 1.12)
    return np.clip(np.array([k, k * gen.uniform(.93, 1.02), k * gen.uniform(.88, 1.02)]) * dark, 0, 1.2)


def brick(b, w, h, d, at, dark=1., mat=0):
    seed = int(gen.integers(1e6))
    b.add(c.block(w, h, d, .014, .006, seed, uv=1.1, chips=1.6), at @ turn('Z', gen.normal() * .5), mat=mat, tint=brick_tint(dark), sharp=50, bias=2)


def mouth(b, bricks, mortar):
    thick, depth = .34, ARCH_FRONT - ARCH_BACK
    outline = arch(HALF + thick / 2, SPRING, RISE + thick / 2, 200)[1:-1]
    seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(outline, axis=0), axis=1))])
    n = 17
    for k in range(n):
        s = (k + .5) / n * seg[-1]
        x, y = np.interp(s, seg, outline[:, 0]), np.interp(s, seg, outline[:, 1])
        x2, y2 = np.interp(s + .01, seg, outline[:, 0]), np.interp(s + .01, seg, outline[:, 1])
        ang = math.degrees(math.atan2(y2 - y, x2 - x))
        push = gen.uniform(-.012, .02)
        long = thick + gen.uniform(-.01, .03)
        verts, faces, uvs = c.block(seg[-1] / n - .018, long, depth, .014, .005, k, uv=1.1, chips=1.6)
        verts[:, 0] *= 1 - verts[:, 1] * (.62 + .25 * abs(math.cos(math.radians(ang))))
        b.add((verts, faces, uvs), move(x, HEARTH + y, (ARCH_FRONT + ARCH_BACK) / 2 + push) @ turn('Z', ang), mat=bricks, tint=brick_tint(), sharp=50, bias=2)
    for side in (-1, 1):
        for k in range(3):
            brick(b, thick + (.05 if k % 2 else -.01), SPRING / 3 - .014, depth, move(side * (HALF + thick / 2 + (.025 if k % 2 else 0)), HEARTH + SPRING * (k + .5) / 3, (ARCH_FRONT + ARCH_BACK) / 2 + gen.uniform(-.01, .015)), mat=bricks)
    # Mortar body between the bricks: front ring, soffit and outer skin
    inner, outer = arch(HALF + .012, SPRING, RISE + .012), arch(HALF + thick - .015, SPRING, RISE + thick - .015)
    m = len(inner)
    z = ARCH_FRONT - .02
    front = np.vstack([np.column_stack([inner, np.full(m, z)]), np.column_stack([outer, np.full(m, z)])]) + [0, HEARTH, 0]
    faces = [(i, m + i, m + i + 1, i + 1) for i in range(m - 1)]
    b.add((front, faces, c.box_uv(front, faces, 1.)), mat=mortar)
    soffit = np.vstack([np.column_stack([inner, np.full(m, z)]), np.column_stack([inner, np.full(m, ARCH_BACK - .1)])]) + [0, HEARTH, 0]
    faces = [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)]
    b.add((soffit, faces, c.box_uv(soffit, faces, 1.)), mat=mortar, tint=.35)
    skin = np.vstack([np.column_stack([outer, np.full(m, z)]), np.column_stack([outer, np.full(m, ARCH_BACK - .2)])]) + [0, HEARTH, 0]
    faces = [(i, m + i, m + i + 1, i + 1) for i in range(m - 1)]
    b.add((skin, faces, c.box_uv(skin, faces, 1.)), mat=mortar)


def plinth(b, bricks, mortar, stone):
    front, back, top = 2.98, -2.3, HEARTH - .17
    b.add(c.block(4.72, top, front - back - .04, .01, uv=.6), move(0, top / 2, (front + back) / 2 - .02), mat=mortar)
    courses = 4
    h = top / courses
    for j in range(courses):
        x, k = -2.38, 0
        while x < 2.34:
            w = .43 if (j % 2 == 0 or k) else .215
            w = min(w, 2.38 - x)
            if w > .06:
                brick(b, w - .02, h - .02, .24, move(x + w / 2, h * (j + .5), front - .12 + gen.uniform(-.008, .012)), mat=bricks, dark=.75 + .08 * j)
            x += w
            k += 1
        for side in (-1, 1):
            for k in range(2):
                brick(b, .1, h - .02, .82, move(side * 2.35, h * (j + .5), 2.3 - k * .84 - (j % 2) * .3), mat=bricks, dark=.75 + .08 * j)
    # Worn hearth slabs
    cuts = [-2.5, -.92, .84, 2.5]
    for k in range(3):
        w = cuts[k + 1] - cuts[k]
        verts, faces, uvs = c.block(w - .014, .17, 1.62, .022, .006, 40 + k, uv=.55, chips=1.2)
        b.add((verts, faces, uvs), move((cuts[k] + cuts[k + 1]) / 2, HEARTH - .085 - .004 * (k == 1), 3.12 - .81), mat=stone, tint=(1, .92, 1.05)[k] * .95, sharp=50, bias=2)
    # Finer skins over the slabs, so the soot can fade across them
    b.add(c.sheet(lambda u, v: ((u - .5) * 1.7 - .04, HEARTH - .001 + 0 * u, 3.06 - v * 1.52), 12, 10, (.95, .84), (.3, .2)), mat=stone, tint=.92)
    b.add(c.sheet(lambda u, v: ((u - .5) * 1.95, HEARTH + .001 + 0 * u, 1.56 - v * 1.1), 10, 8, (1.07, .6), (.5, .7)), mat=stone, tint=.8)
    b.add(c.block(4.96, .16, 3.9, .02, 0, 44, uv=.55), move(0, HEARTH - .088, 1.49 - 1.95), mat=stone, tint=.86, sharp=50, bias=2)


def chimney(b, bricks, mortar, clay):
    x0, z0, base, size = 0, .12, 2.75, .66
    b.add(c.block(size - .03, 1.2, size - .03, .01), move(x0, base + .47, z0), mat=mortar, tint=.6)
    h = .155
    for j in range(7):
        y = base + h * (j + .5)
        wide = size + (.14 if j == 6 else .07 if j == 5 else 0)
        long, short = wide - .19, .18
        for k in (0, 1, 3):
            sx = -1 if j % 2 else 1
            at = move(x0, y, z0) @ turn('Y', 90 * k) @ move(sx * (wide - long) / 2, 0, wide / 2 - short / 2)
            half = (long - .012) / 2
            for q in (-1, 1):
                brick(b, half - .004, h - .016, short, at @ move(q * half / 2, 0, 0), mat=bricks, dark=.92 - .05 * j)
    top = base + h * 7
    pot = [(.2, top - .02), (.215, top), (.225, top + .05), (.2, top + .08), (.17, top + .24), (.185, top + .27), (.185, top + .3), (.155, top + .3), (.14, top + .15)]
    b.add(c.lathe(pot, 18, (2, 1), wobble=.012), move(x0, 0, z0), mat=clay, tint=.62, sharp=50)


# ---------- iron ----------

def rivets(b, points, z, mat, r=.022, face=1):
    for x, y in points:
        verts, faces, uvs = c.lathe([(r, 0), (r * .8, r * .55), (0, r * .75)], 7)
        b.add((verts, faces, uvs), move(x, y, z) @ turn('X', 90 * face), mat=mat, sharp=60, tint=1.1)


def door(iron):
    """Built shut in mouth coordinates (hearth y=0, front face z=0), turned open afterwards."""
    b = Build('kiln_door', iron)
    half, spring, rise, t = HALF + .035, SPRING, RISE + .035, .05
    low, high = .62, .84

    def width(y):
        return half * math.sqrt(max(0, 1 - (max(y - spring, 0) / rise) ** 2))
    a = np.linspace(math.asin((low - spring) / rise), 0, 4)
    lower = np.vstack([[[-half, .11], [half, .11]], np.stack([np.cos(a[::-1]) * half, spring + np.sin(a[::-1]) * rise], -1),
                       np.stack([-np.cos(a) * half, spring + np.sin(a) * rise], -1)])
    a = np.linspace(math.asin((high - spring) / rise), np.pi - math.asin((high - spring) / rise), 21)
    upper = np.stack([np.cos(a) * half, spring + np.sin(a) * rise], -1)
    for shape in (lower, upper):
        for flip in (False, True):
            o = shape[::-1] * [-1, 1] if flip else shape
            b.add(c.prism(o, t / 2, .008, 1.), turn('Y', 180) if flip else None, sharp=30)
    # Vent slots: bars between the two plates let the fire show
    edges = np.linspace(-.42, .42, 8)
    w_low, w_high = width(low), width(high)
    for s in (-1, 1):
        o = np.array([[.42, low - .01], [w_low, low - .01], [w_high, high + .01], [.42, high + .01]])
        if s < 0:
            o = o[::-1] * [-1, 1]
        for flip in (False, True):
            q = o[::-1] * [-1, 1] if flip else o
            b.add(c.prism(q, t / 2, 0, 1.), turn('Y', 180) if flip else None, sharp=30)
    for x in (edges[:-1] + edges[1:]) / 2:
        b.add(c.block(.045, high - low + .02, .034, .006), move(x, (low + high) / 2, 0), sharp=30)
    for z, face in ((t / 2 + .012, 1), (-t / 2 - .012, -1)):
        for y, h in ((.2, .1), (low - .03, .05), (high + .045, .1)):
            w = width(y) - .02
            b.add(c.block(w * 2, h, .024, .006, 0, 3), move(0, y, z), tint=.85, sharp=30)
            if h > .06:
                rivets(b, [(x, y) for x in np.linspace(-w + .08, w - .08, 7)], z + face * .011, 0, face=face)
        rim_o = np.maximum(arch(half - .012, spring, rise - .012, 20), [-9, .115])
        rim_i = np.maximum(arch(half - .075, spring, rise - .075, 20), [-9, .115])
        m = len(rim_o)
        verts = np.vstack([np.column_stack([rim_i, np.full(m, z)]), np.column_stack([rim_o, np.full(m, z)]), np.column_stack([rim_i, np.zeros(m)])])
        faces = [(i, m + i, m + i + 1, i + 1) for i in range(m - 1)] + [(i, i + 1, 2 * m + i + 1, 2 * m + i) for i in range(m - 1)]
        if face < 0:
            faces = [f[::-1] for f in faces]
        b.add((verts, faces, c.box_uv(verts, faces, 1.)), tint=.8, sharp=30)
    # Handle on both sides, hinge eyes on the left
    loop = [(.66, .33, .03), (.66, .34, .11), (.66, .38, .135), (.66, .48, .135), (.66, .52, .11), (.66, .53, .03)]
    b.add(c.tube(loop, .02, 8, (3, 1)), sharp=60, tint=1.15)
    b.add(c.tube(np.array(loop) * [1, 1, -1], .02, 8, (3, 1)), sharp=60, tint=1.15)
    for y in (.2, high + .045):
        b.add(c.lathe([(0, y - .075), (.034, y - .075), (.038, y - .065), (.038, y + .065), (.034, y + .075), (0, y + .075)], 10), move(-half - .035, 0, .03), sharp=40)
        b.add(c.block(.12 + half - width(y), .09, .024, .006), move(-half + (half - width(y)) / 2 + .015, y, .037), sharp=30)
    pivot = np.array([-half - .035, 0, .03])
    place = np.array([-half - .035, HEARTH, ARCH_FRONT + .1])
    close = 2.3
    open_ = np.array(turn('Y', -math.degrees(close)))[:3, :3]
    b.verts = [(v - pivot) @ open_.T + place for v in b.verts]
    b.normals = [n @ open_.T for n in b.normals]
    return b, place, close


def tray(iron):
    b = Build('kiln_tray', iron)
    x, z, y0 = .93, .56, HEARTH + .004
    rings = []
    for half, r, y in ((.95, .1, y0), (.985, .12, y0 + .012), (1.0, .13, y0 + .075), (1.012, .13, y0 + .082), (1.0, .125, y0 + .087), (.985, .12, y0 + .078), (.968, .11, y0 + .034), (.94, .1, y0 + .026)):
        ring = c.square_ring(1, r, y, 4, 4)
        inset = 1 - half
        ring[:, 0] *= x - inset
        ring[:, 2] *= z - inset
        ring[:, 1] += .004 * c.noise3(ring * [1, 0, 1], 2, 2, seed=6)
        rings.append(ring + [0, 0, 2.34])
    b.add(c.loft(rings, uv=1.), sharp=60)
    for s in (-1, 1):
        o = s * (x - .02)
        loop = [(o, y0 + .06, 2.16), (o + s * .07, y0 + .075, 2.17), (o + s * .1, y0 + .08, 2.22), (o + s * .1, y0 + .08, 2.46), (o + s * .07, y0 + .075, 2.51), (o, y0 + .06, 2.52)]
        b.add(c.tube(loop, .018, 8, (2, 1)), sharp=60, tint=1.1)
    return b, y0 + .028


# ---------- fire ----------

def lump(size, seed):
    """Broken charcoal: a jittered icosahedron."""
    g = (1 + 5 ** .5) / 2
    v = np.array([(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)]) / 1.9
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
         (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    r = np.random.default_rng(seed)
    v = v * r.uniform(.72, 1.15, (12, 1)) * np.array([1.35, .8, 1]) * size
    return v, f, c.box_uv(v, f, 1.6, r.uniform(0, 1, 2))


def coal_maps(n=256):
    big, mid, fine = c.tile_noise(n, 2.5, 4, .6, 71), c.tile_noise(n, 7, 4, .6, 72), c.tile_noise(n, 30, 3, .7, 73)
    crack = c.smooth(.13, .01, np.abs(mid))
    ash = c.smooth(.1, 1., big * .8 + fine * .5)
    base = c.mix(c.ramp(.5 + fine * .3, (0, '#120e0c'), (1, '#352c27')), c.rgb('#a39a90'), ash * .75)
    heat = np.clip(crack * .8 + c.smooth(-.1, 1.1, -big + mid * .4) * .75 - ash * .25, 0, 1)
    emit = c.ramp(heat, (0, '#1a0300'), (.3, '#7d1503'), (.6, '#dd4a0a'), (.85, '#ff8d2a'), (1, '#ffcf78'))
    return base, emit, c.normal_map(mid * .006 + fine * .002, 1.)


def embers(coal, wall):
    b = Build('kiln_embers', coal, wall)
    r = np.random.default_rng(8)
    # Glowing bed under the loose coals
    def bed(u, v):
        x, z = (u - .5) * 2.3, .52 - v * 1.7
        h = .05 + .30 * c.smooth(.45, -.5, z) + .22 * c.smooth(.55, 1.05, np.abs(x))
        return x, HEARTH + h + .03 * c.noise3(np.stack([x, x * 0, z], -1), 5, 2), z
    b.add(c.sheet(bed, 14, 10, (2.3, 1.7)), sharp=70)
    for k in range(84):
        u, v = r.uniform(.02, .98), r.uniform(0, 1) ** 1.1
        x, y, z = (float(q) for q in bed(np.array(u), np.array(v)))
        if abs(x) < .68 and z > .42:
            continue
        s = r.uniform(.055, .115)
        b.add(lump(s, k), move(x, y + s * .3, z) @ turn('Y', r.uniform(0, 360)) @ turn('X', r.uniform(-30, 30)), sharp=0)
    # Vault behind the mouth, lit by the fire
    rings = []
    for z, sx, sy in ((ARCH_BACK + .12, 1.0, 1.0), (.45, 1.16, 1.02), (0, 1.42, 1.12), (-.5, 1.5, 1.15), (-1.0, 1.35, 1.05), (-1.4, 1.0, .8), (-1.6, .5, .4)):
        o = arch(HALF * sx, SPRING, RISE * sy + SPRING * (sy - 1), 16)
        rings.append(np.column_stack([o[:, 0], HEARTH + o[:, 1], np.full(len(o), z)]))
    m = len(rings[0])
    verts = np.vstack(rings)
    faces = [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(len(rings) - 1) for i in range(m - 1)]
    uvs = [[(verts[i][2] * .5 + verts[i][0] * .25, np.clip((verts[i][1] - HEARTH) / 1.5, .01, .99)) for i in f] for f in faces]
    b.add((verts, faces, uvs), mat=1, sharp=80)
    floor = np.array([[-1.5, HEARTH + .001, .5], [-1.5, HEARTH + .001, -1.6], [1.5, HEARTH + .001, -1.6], [1.5, HEARTH + .001, .5]])
    b.add((floor[::-1], [(0, 1, 2, 3)], [[(.1, .02), (.9, .02), (.9, .05), (.1, .05)]]), mat=1)
    return b


def wall_maps(n=256):
    y = 1 - (np.arange(n)[:, None] + .5) / n + np.zeros((n, n))
    x = np.arange(n)[None, :] / n + np.zeros((n, n))
    mid = c.tile_noise(n, 5, 4, .6, 75)
    row = np.floor(y * 9)
    col = x * 4 + (row % 2) * .5
    joint = np.maximum(c.smooth(.42, .47, np.abs(col % 1 - .5)), c.smooth(.38, .46, np.abs(y * 9 % 1 - .5)))
    base = c.ramp(.4 + mid * .3 - joint * .3, (0, '#0d0907'), (1, '#4a2c20'))
    heat = np.clip(np.exp(-y * 3.4) * (.85 + mid * .35) - joint * .12, 0, 1)
    emit = c.ramp(heat, (0, '#000000'), (.25, '#3a0b02'), (.6, '#a8330a'), (1, '#f0762a'))
    return base, emit


def logs(b, bark, cut):
    r = np.random.default_rng(14)
    spots = [(1.70, .14), (1.99, .15), (2.27, .13), (1.86, .39), (2.13, .38)]
    for k, (x, y) in enumerate(spots):
        rad, z0, z1 = r.uniform(.125, .15), r.uniform(1.25, 1.4), r.uniform(2.35, 2.6)
        path = np.array([[x + r.normal() * .012, HEARTH + y + r.normal() * .008, z] for z in np.linspace(z0, z1, 5)])
        verts, faces, uvs = c.tube(path, rad * r.uniform(.93, 1.07, 5), 11, (1, 1.), caps=True)
        verts = verts + (c.noise3(verts, 7, 2, seed=k)[:, None] * .012) * (verts - np.repeat(path, 11, 0)) / rad
        mats = [bark] * (len(faces) - 2) + [cut] * 2
        ends = [(np.array([(math.cos(a), math.sin(a)) for a in np.linspace(0, 2 * np.pi, 11, endpoint=False)]) * .17 + [.5, .5])] * 2
        b.add((verts, faces, uvs[:-2] + ends), mat=mats, sharp=50, tint=r.uniform(.85, 1.05))


def rings_texture(n=128):
    yy, xx = (np.mgrid[0:n, 0:n] + .5) / n - .5
    r = np.hypot(xx * 1.05, yy) + c.tile_noise(n, 2, 3, .5, 81) * .012
    a = np.arctan2(yy, xx)
    ring = .5 + .5 * np.sin(r * 190 + 2 * np.sin(r * 40))
    split = c.smooth(.05, .0, np.abs(np.sin(a * 2.5 + 1 + r * 3))) * c.smooth(.02, .15, r)
    base = c.ramp(.7 - ring * .3 - c.smooth(.12, .02, r) * .35 + c.tile_noise(n, 20, 2, .5, 82) * .1, (0, '#5c4430'), (.5, '#a08262'), (1, '#c9b08c'))
    return c.mix(base, c.rgb('#2c1c10'), split * .7)


def kiln():
    c.reset()
    b1, h1, _ = c.terracotta(512, ('#6e4738', '#94644e', '#b38a71'), seed=91, pits=1.4)
    bricks = c.material('brick', b1, c.normal_map(h1, 1.3), rough=.9)
    b2, h2, _ = c.stone(256, ('#80735f', '#a4967e', '#bcae95'), seed=95)
    mortar = c.material('mortar', b2, c.normal_map(h2, 1.5), rough=.95)
    b3, h3, _ = c.stone(512, seed=97)
    slab = c.material('hearth_stone', b3, c.normal_map(h3, 1.2), rough=.78)
    dbase, dnormal = dome_texture()
    clay = c.material('clay_render', dbase, dnormal, rough=.92)
    b4, h4, r4, m4 = c.iron(256, rust=.45)
    iron = c.material('iron', b4, c.normal_map(h4, 1.), c.orm(r4, m4))
    b5, h5, _ = c.wood(256, ('#2b211a', '#54443a', '#7d6d5e'), seed=99, bands=12, cracks=2., age=.5)
    bark = c.material('bark', b5, c.normal_map(h5 * 2.5, 1.), rough=.95)
    cut = c.material('log_end', rings_texture(), rough=.85)
    cb, ce, cn = coal_maps()
    coal = c.material('coal', cb, cn, rough=.95, emit=ce, strength=1.)
    wb, we = wall_maps()
    wall = c.material('vault', wb, rough=1., emit=we, strength=1.)

    body = Build('kiln_body', bricks, mortar, slab, clay, iron, bark, cut)
    plinth(body, 0, 1, 2)
    dome(body, 3)
    mouth(body, 0, 1)
    chimney(body, 0, 1, 0)
    logs(body, 5, 6)
    # Pintles the door hangs from
    for y in (.2, .885):
        x = -HALF - .07
        body.add(c.tube([(x, HEARTH + y - .13, ARCH_FRONT + .1), (x, HEARTH + y + .1, ARCH_FRONT + .1)], .016, 7), mat=4)
        body.add(c.block(.05, .04, .12, .006), move(x, HEARTH + y - .1, ARCH_FRONT + .05), mat=4)

    door_, pivot, close = door(iron)
    tray_, deck = tray(iron)
    fire = embers(coal, wall)

    def soot(verts, colors):
        """Smoke stain on the arch bricks and the hearth in front of the mouth."""
        x, y, z = verts[:, 0], verts[:, 1] - HEARTH, verts[:, 2]
        d = arch_distance(x, y)
        n = c.noise3(verts, 3, 3, seed=21)
        ring = np.exp(-np.maximum(d, 0) / (.27 + .14 * n)) * c.smooth(.0, .8, y + n * .2) * (z > .3) * (d > -.1)
        above = np.exp(-(x / .62) ** 2) * c.smooth(1.1, 1.35, y) * c.smooth(2.4, 1.5, y) * (z > .5) * .8
        inside = c.smooth(1.52, 1.2, z) * (d < .1) * (z > .3) * (y > -.02)
        floor = np.exp(-(x / (.95 + .2 * n)) ** 4) * c.smooth(2.75, 1.55, z + n * .3) * (np.abs(y) < .02) * .86
        s = np.clip(np.maximum.reduce([ring * .93, above, inside * .85, floor]), 0, .93)
        return colors * (1 - s)[:, None]

    trees = [door_.tree(), tray_.tree()]
    body.make(ao=.85, reach=.55, floor=0, others=trees[1:], paint=soot)
    door_ob = door_.make(ao=.6, reach=.15, origin=pivot)
    door_ob['close'] = close
    tray_.make(ao=.7, reach=.2)
    fire.make(colors=False)
    c.empty('slot_a', -.45, deck, 2.32)
    c.empty('slot_b', .45, deck, 2.32)
    c.empty('slot_out', 0, deck, 2.36)
    c.export('kiln', extras=True)


if __name__ == '__main__':
    kiln()
