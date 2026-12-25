"""Lime-washed tabletop and what is set in it or lies on it: azulejo band, rack, esparto mats, saucer and linen cloth."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
from common import Build, move, turn

CLAY = ('#7f4e39', '#a56d50', '#c08d6d')


# ---------- tabletop ----------

# The lime texture covers 4 units. Each of its quarters can be swapped for a damaged one, so no mark is seen twice
SPAN = 4
EDGE = .28
CRACKED, WORN, SPLIT = {(-2, -3), (0, -1), (-2, 1)}, {(0, -4), (-2, -2), (0, 2), (-4, 0)}, {(-1, 0), (1, -4), (-3, -2)}


def lime(n=512, seed=500):
    """Laid with a trowel: long flat passes that lean a little, one over another, under a thin brushed wash."""
    gen = np.random.default_rng(seed)
    yy, xx = (np.mgrid[0:n, 0:n] + .5) / n
    height, tone = np.zeros((n, n)), np.zeros((n, n))
    for _ in range(64):
        a, bend = gen.uniform(0, np.pi), gen.normal(0, .9)
        x, y = ((d - gen.uniform() + .5) % 1 - .5 for d in (xx, yy))
        along, across = x * np.cos(a) + y * np.sin(a), y * np.cos(a) - x * np.sin(a)
        across = (across + bend * along ** 2) / gen.uniform(.06, .10)
        on = c.smooth(1, .86, np.abs(across)) * c.smooth(1, .5, np.abs(along) / gen.uniform(.22, .36))
        height, tone = c.lerp(height, across * gen.normal(0, .0017), on), c.lerp(tone, gen.normal(), on)
    brush = (c.tile_noise(n, 20, 4, .65, seed + 1, (6, 1)) + c.tile_noise(n, 20, 4, .65, seed + 2, (1, 6))) * .5
    grain, pit = c.tile_noise(n, 90, 2, .7, seed + 3), c.smooth(1.35, 1.7, c.tile_noise(n, 46, 2, .5, seed + 4))
    base = c.ramp(.62 + tone * .07 + brush * .12 + grain * .05, (0, '#cec6b7'), (.5, '#e7e0d4'), (1, '#f8f5ef'))
    return c.mix(base, base * .7, pit * .6), height + brush * .00022 + grain * .00008 - pit * .0006


def crack(n, gen, start, angle, length, width=.75):
    """A hairline that wanders, thins out and forks. All in pixels."""
    p, a, points = np.array(start, float), angle, [np.array(start, float)]
    for _ in range(int(length / 8)):
        a += gen.normal(0, .42) + (angle - a) * .3
        p = p + 8 * np.array([np.cos(a), np.sin(a)])
        points.append(p)
    out = c.stroke((n, n), points, width * (1 - .8 * np.linspace(0, 1, len(points)) ** 2), .75)
    if length > 80:
        fork = points[int(len(points) * gen.uniform(.3, .6))]
        out = np.maximum(out, crack(n, gen, fork, angle + gen.choice([-1, 1]) * gen.uniform(.6, 1), length * .45, width * .75))
    return out


def damage(base, seed=510):
    """The same lime with a bare patch, a crack and a second crack in its quarters, and four border bricks in the last one."""
    n = len(base)
    h = n // 2
    gen = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:n, 0:n] + .5
    # Marks die out before the side of their quarter, where fresh lime may follow
    inside = c.smooth(4, 34, np.minimum(np.minimum(xx % h, h - xx % h), np.minimum(yy % h, h - yy % h)))
    lines = np.maximum(crack(n, gen, (22, h + 58), .62, 250), crack(n, gen, (h + 236, 30), 2.45, 230)) * inside
    lip = np.roll(lines, (1, 1), (0, 1))
    out = c.mix(base, c.rgb('#fffaf0'), lip * .35)
    out = c.mix(out, c.rgb('#7d6b57'), lines * .58)

    # Wash rubbed off by years of elbows: the render below shows, and the clay under it at the heart
    away = np.hypot((xx - 130) / 84, (yy - 128) / 58) + .30 * c.tile_noise(n, 8, 3, .5, seed + 1) + .05 * c.tile_noise(n, 40, 3, .7, seed + 2)
    bare = c.smooth(1.0, .84, away) * inside
    deep = c.smooth(.50, .36, away + .16 * c.tile_noise(n, 16, 3, .6, seed + 3)) * inside
    sand = c.ramp(.5 + .22 * c.tile_noise(n, 60, 3, .8, seed + 4) + .2 * c.tile_noise(n, 7, 3, .6, seed + 5), (0, '#c3ad90'), (1, '#e4d5bb'))
    out = c.mix(out, sand, bare * .8)
    out = c.mix(out, c.terracotta(n, ('#a2735a', '#bd9073', '#d1aa8d'), seed=seed + 6)[0], deep * .5)
    step = bare - np.roll(bare, (2, 2), (0, 1))
    out = np.clip(out * (1 - .17 * np.clip(step, 0, 1) + .06 * np.clip(-step, 0, 1))[..., None], 0, 1)

    clay = c.terracotta(n, CLAY, seed=seed + 7)[0]
    for k in range(4):
        y = h + 24 + k * 52
        edge = np.minimum(np.minimum(xx - h - 24, n - 24 - xx), np.minimum(yy - y, y + 48 - yy)) + 1.2 * c.tile_noise(n, 30, 3, .6, seed + 8)
        brick = clay * gen.uniform(.86, 1.08)
        brick = c.mix(brick, c.rgb('#dcceb6'), c.smooth(.5, 1.5, c.tile_noise(n, 8, 5, .7, seed + 9 + k)) * .45)
        out = c.mix(out, c.mix(c.rgb('#bfb198') * np.ones(3), brick, c.smooth(2, 5, edge)), (edge > -3).astype(float))
    return out


def table():
    c.reset()
    fresh, height = lime()
    relief = c.image('lime_normal', c.normal_map(height, 1.), True)
    b = Build('table', c.material('lime', fresh, relief, rough=.9), c.material('lime_worn', damage(fresh), relief, rough=.88))
    xs = np.array([EDGE - 6, *(np.arange(16) * 2 / 3 - 5), 6 - EDGE])
    zs = np.array([7 - EDGE, *(19 / 3 - np.arange(20) * 2 / 3), EDGE - 7])
    x, z = np.meshgrid(xs, zs)
    verts, faces = np.stack([x, 0 * x, z], -1).reshape(-1, 3), c.grid_faces(len(xs) - 1, len(zs) - 1)
    uv = np.stack([(x - 1) / SPAN, (1 - z) / SPAN], -1).reshape(-1, 2)
    quarter = np.floor((np.array([verts[list(f)].mean(0) for f in faces])[:, [0, 2]] - 1) / (SPAN / 2)).astype(int)
    # Broad stains of damp and sun, far larger than the texture
    broad, warm = c.noise3(verts, .42, 3, seed=3), c.noise3(verts + 40, .3, 2, seed=5)
    tints = np.clip(.94 + .06 * broad, 0, 1)[:, None] * (1 - np.outer(np.clip(.5 + .5 * warm, 0, 1), (0, .012, .045)))
    b.add((verts, faces, [uv[list(f)] for f in faces]), mat=[int(tuple(q) in CRACKED | WORN | SPLIT) for q in quarter.tolist()], tints=tints)
    # Hand-laid, so the light rolls over it. Only the normals lean: things have to stand level
    e = .05
    lean = np.stack([(c.noise3(verts + d, .5, 2, seed=9) - c.noise3(verts - d, .5, 2, seed=9)) / (2 * e) for d in ([e, 0, 0], [0, 0, e])], -1) * .05
    normal = np.column_stack([-lean[:, 0], np.ones(len(verts)), -lean[:, 1]])
    normal /= np.linalg.norm(normal, axis=1, keepdims=True)
    b.normals = [normal[list(f)] for f in faces]

    # Border of bricks laid flat, rounded outside. Section: distance from the outer side, height
    section = np.array([(0, -.3), (0, -.05), (.014, -.014), (.05, 0), (EDGE, 0)])
    arc = np.interp(section[:, 0] + (section[:, 1] + .3) * .2, [0, EDGE + .06], [0, 1])
    gen = np.random.default_rng(12)
    for side in range(4):
        reach, half, count = ((7, 6, 15), (6, 7 - EDGE, 16))[side % 2]
        for k in range(count):
            ends = -half + 2 * half * np.array([k, k + 1]) / count
            verts = np.array([[s, y, reach - d] for d, y in section for s in ends])
            row, flip = gen.integers(4), gen.integers(2)
            uvs = np.array([[(280 + 208 * abs(s - flip)) / 512, 1 - (280 + row * 52 + 48 * (1 - a)) / 512] for a in arc for s in (0, 1)])
            faces = c.grid_faces(1, len(section) - 1)
            b.add((verts, faces, [uvs[list(f)] for f in faces]), turn('Y', 90 * side), mat=1, tint=gen.uniform(.86, 1), sharp=60)
            if side % 2 == 0 and k in (0, count - 1):
                s = 0 if k == 0 else 1
                cap = np.array([[ends[s], y, reach - d] for d, y in (*section, (EDGE, -.3))])
                b.add((cap, [tuple(range(6))[::1 if s else -1]], [np.tile(uvs[4], (6, 1))]), turn('Y', 90 * side), mat=1, tint=.8)
    b.make()
    c.export('table')


# ---------- azulejo band ----------

def painted_tile(n, k):
    """One tile of the band, -1 to 1 across. The drawing goes on in the next one, but each has its own hand and wear."""
    yy, xx = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1
    wash, hand = c.tile_noise(n, 6, 4, .6, 520 + k), c.tile_noise(n, 3, 3, .5, 530 + k)
    x, y = xx + .012 * hand, yy + .012 * np.roll(hand, n // 3, 0)
    r, a = np.hypot(x, y), np.arctan2(y, x)
    base = c.ramp(.62 + wash * .16 + .1 * (k % 2), (0, '#d8cfbb'), (1, '#f5efe2'))
    soft = 2.2 / n

    def lay(d, load=.85, tones=c.COBALT):
        """Fills where d < 0. Colour gathers along the side of every stroke."""
        nonlocal base
        base = c.pigment(base, c.smooth(soft, -soft, d), load + .12 * wash + .16 * c.smooth(-.05, 0, d), tones)

    def petal(px, py, angle, start, end, wide):
        along, across = (px * np.cos(angle) + py * np.sin(angle)), np.abs(py * np.cos(angle) - px * np.sin(angle))
        s = np.clip((along - start) / (end - start), 0, 1)
        return np.where((along > start) & (along < end), across - wide * np.sin(np.pi * s ** .85) ** .8, .2)

    # Two lines run along the strip
    lay(np.abs(np.abs(y) - .895) - .043)
    lay(np.abs(np.abs(y) - .785) - .017, .7, c.OCHRE)
    # Rosette: dark petals on the axes, washed ones with an outline between them
    for q in range(4):
        d = petal(x, y, np.pi / 4 + q * np.pi / 2, .17, .70, .115)
        lay(d, .12)
        lay(np.abs(d + .010) - .012, .8)
    for q in range(4):
        d = petal(x, y, q * np.pi / 2, .15, .655, .15)
        lay(d, .92)
        vein = petal(x, y, q * np.pi / 2, .23, .52, .022)
        base = c.mix(base, c.rgb('#efe8d8'), c.smooth(soft, -soft, vein) * .9)
    lay(np.abs(r - .155) - .022)
    lay(r - .10, .75, c.OCHRE)
    # Medallion and sprigs shared with the next tile
    for s in (-1, 1):
        far = np.hypot(x - s, y)
        lay(np.abs(far - .285) - .024)
        lay(far - .175, .2)
        lay(far - .095, .75, c.OCHRE)
        for t in (-1, 1):
            lay(petal(x - s, y, t * np.pi / 2, .34, .72, .055))
            lay(petal(x - s, y - t * .40, t * np.pi / 2 + s * t * .95, .03, .33, .055), .45)

    height = c.tile_noise(n, 3, 2, .5, 540 + k) * .0022
    if k in (1, 3):
        # Glaze lost at a corner, down to the biscuit
        at = ((.96, -.92, .42, .30), None, (-.30, .98, .34, .20))[k - 1]
        chip = c.smooth(1.04, .96, np.hypot((xx - at[0]) / at[2], (yy - at[1]) / at[3]) + .22 * c.tile_noise(n, 9, 4, .6, 550 + k))
        ring = c.smooth(.0, .5, chip) * c.smooth(1, .5, chip)
        base = c.mix(base, c.terracotta(n, ('#8d6148', '#b3866a', '#cba487'), seed=551)[0], chip)
        base = c.mix(base, c.rgb('#5e4a3a'), ring * .5)
        height = height - chip * .008
    if k in (0, 3):
        # Rubbed by use, with fine crazing
        rubbed = c.smooth(.35, 1.3, c.tile_noise(n, 4, 4, .65, 556 + k))
        base = c.mix(base, c.rgb('#e9e0cd'), rubbed * .5)
        seeds = np.random.default_rng(558 + k).uniform(-1, 1, (90, 2))
        craze = 1 - c.smooth(0, .012, c.cells(np.stack([x, y], -1), seeds)[0])
        base = c.mix(base, c.rgb('#8b7a60'), craze * .30)
    joint = c.smooth(.034, .022, np.minimum(1 - np.abs(xx), 1 - np.abs(yy)))
    return c.mix(base, c.rgb('#b7a88d') * (1 + .08 * wash[..., None]), joint), height - joint * .004


def band():
    c.reset()
    n = 256
    base, height = np.zeros((2 * n, 2 * n, 3)), np.zeros((2 * n, 2 * n))
    for k in range(4):
        area = (slice(k // 2 * n, (k // 2 + 1) * n), slice(k % 2 * n, (k % 2 + 1) * n))
        base[area], height[area] = painted_tile(n, k)
    b = Build('band', c.material('band', base, c.normal_map(height[::2, ::2], 1.), rough=.22))
    lines = np.array([-.3, -.292, -.279, -.1, .1, .279, .292, .3])
    x, z = np.meshgrid(lines, lines[::-1])
    # From the border of a tile inwards: joint, foot, rounded shoulder, top. Along the table the joint sinks into the lime
    steps = [0, .008, .021, .2]
    y = np.minimum(np.interp(.3 - np.abs(x), steps, [.017, .0185, .0276, .0294]), np.interp(.3 - np.abs(z), steps, [-.004, .012, .0276, .0294]))
    shade = np.interp(y, [-.004, .017, .0276], [.55, .72, 1])
    gen = np.random.default_rng(23)
    for k in range(4):
        lean = gen.uniform(-.0022, .0022, 2)
        tile = (.3 - np.abs(x) > .001) & (.3 - np.abs(z) > .001)
        top = y + tile * np.minimum(lean[0] * x / .3 + lean[1] * z / .3 - np.abs(lean).sum() + .0006, .0006)
        verts, faces = np.stack([x - .9 + .6 * k, top, z], -1).reshape(-1, 3), c.grid_faces(7, 7)
        uv = np.stack([(k % 2 + .5 + x / .6) / 2, 1 - (k // 2 + .5 + z / .6) / 2], -1).reshape(-1, 2)
        b.add((verts, faces, [uv[list(f)] for f in faces]), sharp=40, bias=1.5, tints=np.repeat(shade.reshape(-1, 1), 3, 1))
    b.make()
    c.export('band')


# ---------- rack ----------

def rim_clay():
    """A strip of clay that goes round every 0.95 units, one slot."""
    base, height, _ = c.terracotta(256, seed=1)
    return base[:64], height[:64]


# Rounded shoulder of the rim: distance from its side, height, light left on it
SHOULDER = [(0, -.01, .55), (0, .048, .82), (.006, .062, .95), (.018, .07, 1)]


def rack_slot():
    c.reset()
    n = 256
    base, height = np.zeros((n, n, 3)), np.zeros((n, n))
    base[:64], height[:64] = rim_clay()
    # Bed of mortar: two sweeps of a notched trowel, the second one over the end of the first
    v, u = (np.mgrid[0:n - 64, 0:n] + .5) / [[[n - 64]], [[n]]]
    big, fine = c.tile_noise(n, 5, 4, .6, 571)[:n - 64], c.tile_noise(n, 48, 3, .8, 572)[:n - 64]
    first, second = np.hypot(u + .55, v - 1.75), np.hypot(u - 1.6, v + .9)
    over = c.smooth(.0, .012, v - .66 - .20 * (u - .5) ** 2 + .02 * big)
    comb = lambda way, k: c.smooth(.12, .36, np.abs(((way + .004 * big) * k) % 1 - .5) * -1 + .5)
    ridge = c.lerp(comb(first, 15), comb(second, 15), over) * c.smooth(1.25, .5, c.tile_noise(n, 12, 3, .6, 573)[:n - 64])
    # The trowel leaves a smooth margin and a little heap where a sweep ends
    wall = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    ridge = ridge * c.smooth(.015, .05, wall)
    heap = c.smooth(.02, .0, np.abs(over - .5)) * (over > .02) * (over < .98)
    base[64:] = c.ramp(.20 + ridge * .52 + fine * .09 + big * .07 + heap * .1, (0, '#8f7d64'), (.45, '#c0b096'), (1, '#efe5d1'))
    height[64:] = ridge * .010 + heap * .004 + fine * .0008 + big * .001
    b = Build('rack_slot', c.material('rack', base, c.normal_map(height, 1.), rough=.9))

    lines = np.array([0, .03, .1, .25, .5, .75, .9, .97, 1])
    x, y = np.meshgrid(lines, lines)
    verts, faces = np.stack([(x - .5) * .9, 0 * x + .01, (.5 - y) * .9], -1).reshape(-1, 3), c.grid_faces(8, 8)
    uv = np.stack([.002 + x * .996, .002 + y * (.75 - .008)], -1).reshape(-1, 2)
    near = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)).ravel()
    # The sun comes from the left, so the left side of the recess is the dark one
    light = np.interp(near, [0, .03, .1, .25], [.42, .70, .92, 1]) * np.interp(x.ravel(), [0, .03, .12], [.8, .92, 1])
    b.add((verts, faces, [uv[list(f)] for f in faces]), tints=np.repeat(light[:, None], 3, 1))

    def strip(points, lights, along, offset=0.):
        """Rows of points, each a step further round the rim. Clay runs along an axis."""
        points = np.asarray(points, float)
        rows, cols = points.shape[:2]
        verts, faces = points.reshape(-1, 3), c.grid_faces(cols - 1, rows - 1)
        arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points.mean(1), axis=0), axis=1))])
        uv = np.stack([points[..., along] / .95 + .5, .99 - (offset + np.repeat(arc[:, None], cols, 1)) / .2 * .235], -1).reshape(-1, 2)
        b.add((verts, faces, [uv[list(f)] for f in faces]), tints=np.repeat(np.repeat(np.asarray(lights, float), cols)[:, None], 3, 1), sharp=50)
    out = [(.53 - d, y, k) for d, y, k in SHOULDER]
    hole = [(.45 + d, y, k) for d, y, k in ((.014, .07, 1), (.005, .064, .92), (0, .052, .8), (0, .008, .45))]
    # Front and back run right through, so that slots join; the sides are half of a bar shared with the neighbour
    for s in (1, -1):
        strip([[[-.475 * s, y, z * s], [.475 * s, y, z * s]] for z, y, _ in out] + [[[-.464 * s, .07, .464 * s], [.464 * s, .07, .464 * s]]], [k for *_, k in out] + [1], 0)
        strip([[[-q * s, y, q * s], [q * s, y, q * s]] for q, y, _ in hole], [k for *_, k in hole], 0, .13)
        strip([[[.475 * s, .07, .512 * s], [.475 * s, .07, -.512 * s]], [[.464 * s, .07, .464 * s], [.464 * s, .07, -.464 * s]]], [1, 1], 2, .05)
        strip([[[q * s, y, q * s], [q * s, y, -q * s]] for q, y, _ in hole], [k for *_, k in hole], 2, .13)
    b.make()
    c.export('rack_slot')


def rack_end():
    c.reset()
    base, height = rim_clay()
    b = Build('rack_end', c.material('rack_clay', base, c.normal_map(height, 1.), rough=.84))
    a = np.linspace(0, np.pi / 2, 5)
    corner = np.stack([.07 + .07 * np.sin(a), .46 + .07 * np.cos(a)], -1)
    plan = np.vstack([[0, .53], corner, corner[::-1] * [1, -1], [0, -.53]])
    out = np.vstack([[0, 1], np.stack([np.sin(a), np.cos(a)], -1), np.stack([np.sin(a), -np.cos(a)], -1)[::-1], [0, -1]])
    around = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(plan, axis=0), axis=1))])
    m, verts, uv = len(plan), [], []
    for k, (d, y, _) in enumerate(SHOULDER):
        q = plan - out * d
        verts.append(np.column_stack([q[:, 0], np.full(m, y), q[:, 1]]))
        uv.append(np.column_stack([around / .95, np.full(m, .05 + .3 * k / 3)]))
    verts, uv, faces = np.concatenate(verts), np.concatenate(uv), c.grid_faces(m - 1, len(SHOULDER) - 1)
    uvs = [uv[list(f)] for f in faces]
    top = list(range(3 * m, 4 * m))
    # The far half comes before the near one round the outline: two halves keep the cap convex
    for ids in (top[:m // 2 + 1], [top[0], *top[m // 2:]]):
        faces.append(tuple(ids))
        uvs.append(np.stack([verts[ids][:, 2] / .95 + .5, .4 + verts[ids][:, 0] / .2], -1))
    b.add((verts, faces, uvs), sharp=50, tints=np.repeat(np.repeat([k for *_, k in SHOULDER], m)[:, None], 3, 1))
    b.make()
    c.export('rack_end')


# ---------- esparto mats ----------

# The texture goes round every 2.45 units: twice along a mat. Widths of the braided hem and of the plaits sewn inside it
ROUND, HEM, PLAIT = 2.45, .195, .24


def esparto(rows, seed=560):
    """The hem in the first rows, below it flat plaits sewn side by side. Colour and height."""
    n = 512
    y, x = (np.mgrid[0:rows, 0:n] + .5) * ROUND / n
    noise = lambda freq, k, **kw: np.tile(c.tile_noise(n, freq, 3, .6, seed + k, **kw), (1, 1))[:rows]
    drift, broad, fine = noise(5, 0) * .007, noise(2, 1), noise(70, 2)

    # Plaits: strands from both sides at 45 degrees, each going over two and under two
    z = y - HEM
    lane = np.floor(z / PLAIT).astype(int)
    t = ROUND / 36
    p, q = (x + z + drift) / t + lane * 1.7, (x - z + drift) / t + lane * 1.7
    i, j = np.floor(p).astype(int), np.floor(q).astype(int)
    over = (i - j) % 4 < 2
    across = np.where(over, p % 1, q % 1) * 2 - 1
    run = np.where(over, (i - q + 1) % 4, (p - j) % 4 - 2) / 2
    tone = c._hash(np.where(over, i % 36, j % 36 + 50), lane, 0 * i, seed) - .5
    height = .55 * np.sqrt(np.clip(1 - .96 * across ** 2, 0, 1)) + .45 * np.sin(np.pi * np.clip(run, .02, .98)) ** .6
    blades = np.cos(across * 3 * np.pi)
    # Cord that sews one plait to the next
    gap = np.abs(z - np.round(z / PLAIT) * PLAIT)
    groove = c.smooth(.016, .005, gap) * (z > -.001)
    stitch = groove * c.smooth(.42, .22, np.abs(((x + 1.4 * (z - np.round(z / PLAIT) * PLAIT)) * 24 / ROUND) % 1 - .5))
    height = height * (1 - groove * .75) + stitch * .55
    tone = tone * (1 - groove)

    # Hem: braid of three thick strands
    v = y / HEM * 2 - 1
    way = 2 * np.pi * 9 * x / ROUND
    best, hem_tone, hem_blades = np.full(x.shape, -1.), np.zeros(x.shape), np.zeros(x.shape)
    for k in range(3):
        a = way + 2 * np.pi * k / 3
        slope = .50 * np.cos(a) * 2 * np.pi * 9 / ROUND * HEM / 2
        e = (v - .50 * np.sin(a) + drift * 4) / np.hypot(1, slope) / .40
        h = .34 * np.sin(2 * a) + .62 * np.sqrt(np.clip(1 - e * e, 0, 1))
        on = (np.abs(e) < 1) & (h > best)
        best, hem_blades = np.where(on, h, best), np.where(on, np.cos(e * 4 * np.pi), hem_blades)
        hem_tone = np.where(on, .28 * (c._hash(np.floor(a / np.pi + .5).astype(int) % 18, 0 * i + k, 0 * i, seed + 1) - .5), hem_tone)
    hem = z < 0
    height = np.where(hem, np.clip(best, 0, 1.2), height)
    tone, blades = np.where(hem, hem_tone, tone * .8), np.where(hem, hem_blades, blades)
    shade = .50 + tone * .34 + (height - .75) * .42 + blades * .035 + fine * .05 + broad * .07
    return c.ramp(shade, (0, '#8f7346'), (.35, '#b99c69'), (.65, '#d3ba88'), (1, '#ecdcb4')), height * .0042 + blades * .0002


def mat(name, plaits):
    c.reset()
    rows = 256 * (1 + (plaits > 4))
    base, height = esparto(rows)
    b = Build(name, c.material('esparto', base, c.normal_map(height, 1.), rough=.92))
    wide, deep = ROUND, HEM + plaits * PLAIT / 2
    in_x, in_z = wide - HEM, deep - HEM
    row = lambda y: 1 - y * 512 / ROUND / rows

    def tone(p):
        return 1 - .07 * np.clip(.5 + .5 * c.noise3(p * [1, 0, 1] + 9, 1.1, 2, seed=plaits), 0, 1)
    # Inside, a thumb lower along the hem
    xs = np.array([-in_x, .06 - in_x, *np.linspace(.35 - in_x, in_x - .35, 16), in_x - .06, in_x])
    zs = np.array([in_z, in_z - .06, *np.linspace(in_z - .2, .2 - in_z, plaits), .06 - in_z, -in_z])
    x, z = np.meshgrid(xs, zs)
    near = np.minimum(in_x - np.abs(x), in_z - np.abs(z)).ravel()
    verts = np.stack([x.ravel(), np.interp(near, [0, .06], [.0172, .0197]), z.ravel()], -1)
    uv = np.column_stack([verts[:, 0] / ROUND, row(HEM + in_z + verts[:, 2])])
    faces = c.grid_faces(len(xs) - 1, len(zs) - 1)
    b.add((verts, faces, [uv[list(f)] for f in faces]), sharp=80, tints=np.outer(np.interp(near, [0, .06], [.72, 1]) * tone(verts), [1, 1, 1]))
    # The hem, mitred at the corners. Section: distance from the outside, height, light
    section = np.array([(0, 0, .5), (.02, .0125, .85), (.075, .02, 1), (.135, .0197, 1), (HEM, .0172, .72)])
    for side in range(4):
        half, reach = ((wide, deep), (deep, wide))[side % 2]
        count = 18 if side % 2 == 0 else 5 + 2 * (plaits > 4)
        s, d = np.meshgrid(np.linspace(-1, 1, count + 1), section[:, 0])
        along = s * (half - d)
        # Never quite straight outside
        wave = .009 * (.5 + .5 * c.noise3(np.stack([along * 2.3, 0 * d + side * 7, 0 * d], -1), 1, 2, seed=4)) * (1 - d / HEM) * c.smooth(1, .9, np.abs(s))
        verts = np.stack([along, np.repeat(section[:, 1:2], count + 1, 1), reach - d - wave], -1).reshape(-1, 3)
        uv = np.stack([(along + side * .31) / ROUND, row(np.clip(d, .002, HEM - .004))], -1).reshape(-1, 2)
        faces = c.grid_faces(count, len(section) - 1)
        b.add((verts, faces, [uv[list(f)] for f in faces]), turn('Y', 90 * side), sharp=80, tints=np.outer(np.repeat(section[:, 2], count + 1) * tone(verts + side), [1, 1, 1]))
    b.make()
    c.export(name)


# ---------- saucer ----------

def saucer():
    """Manises ware: a garland of leaves round the rim and hardly anything in the middle."""
    c.reset()
    n = 256
    y, x = (np.mgrid[0:n, 0:n] + .5) / n - .5
    r = np.hypot(x, y)
    wash = c.tile_noise(n, 5, 4, .6, 581)
    # Tin glaze gathers, bluish, where the rim rises
    base = c.ramp(.70 + wash * .12, (0, '#d9d2c2'), (1, '#f8f4ea'))
    base = c.mix(base, c.rgb('#cdd3d6'), np.exp(-((r - .385) / .016) ** 2) * .45)
    spot = lambda a, d: ((.5 + d * np.sin(a)) * n, (.5 - d * np.cos(a)) * n)
    load = .74 + .22 * wash
    ring = lambda at, half: c.smooth(half + .003, half - .002, np.abs(r - at + wash * .0016))
    for at, half, k in ((.478, .0062, .9), (.352, .0045, .8), (.337, .0018, .5)):
        base = c.pigment(base, ring(at, half), load * k + .1)
    gen, count = np.random.default_rng(583), 18
    for k in range(count):
        a, w = 2 * np.pi * (k + gen.normal() * .05) / count, 2 * np.pi / count
        vine = [spot(a + w * t, .412 + .013 * np.sin(2 * np.pi * (k + t) / 2)) for t in np.linspace(0, 1.02, 7)]
        base = c.pigment(base, c.stroke((n, n), vine, .75), load * .8)
        up = 1 if k % 2 else -1
        # A pressed brush: thin, fat and thin again
        leaf = c.curve([spot(a + w * .15, .412), spot(a + w * .62, .412 + up * .022), spot(a + w * 1.05, .412 + up * .043)], 6)
        base = c.pigment(base, c.stroke((n, n), leaf, .5 + 3.5 * np.sin(np.pi * np.linspace(.02, .97, len(leaf)) ** .8)), load + gen.uniform(-.2, .12))
        base = c.pigment(base, c.stroke((n, n), [spot(a + w * .45, .412 - up * .024)] * 2, 1.5), load * .75)
    # A sprig, nearly washed away
    for k in range(5):
        a = 2 * np.pi * k / 5 + .2
        petal = c.curve([spot(a, .022), spot(a + .22, .055), spot(a, .086)], 5)
        base = c.mix(base, c.rgb('#b9c6da'), c.stroke((n, n), petal, .4 + 3.4 * np.sin(np.pi * np.linspace(.02, .98, len(petal)))) * .75)
    # The edge wears down to the clay
    base = c.mix(base, c.rgb('#a9805f'), c.smooth(.4858, .4895, r + .003 * c.tile_noise(n, 12, 3, .6, 584)) * .75)
    glaze = c.material('manises', base, c.normal_map(c.tile_noise(n, 4, 2, .5, 585) * .0022 + c.tile_noise(n, 14, 2, .5, 586) * .0003, 1.), rough=.16)
    b = Build('saucer', glaze)
    profile = [(.24, .010), (.25, 0), (.275, 0), (.29, .014), (.40, .034), (.483, .086), (.49, .094), (.486, .0995), (.474, .0985), (.432, .066), (.398, .0445), (.381, .04), (0, .04)]
    verts, faces, _ = c.lathe(profile, 32)
    verts[:, [0, 2]] *= (1 + .004 * np.sin(2 * np.arctan2(verts[:, 0], verts[:, 2]) + 1) * c.smooth(.38, .49, np.hypot(verts[:, 0], verts[:, 2])))[:, None]
    verts[:, [0, 2]] *= .98 / np.ptp(verts[:, [0, 2]], axis=0)
    uv = np.column_stack([.5 + verts[:, 0], .5 - verts[:, 2]])
    b.add((verts, faces, [uv[list(f)] for f in faces]), sharp=60)
    b.make(ao=.8, reach=.14, floor=0)
    c.export('saucer')


# ---------- linen cloth ----------

def linen():
    """Off-white cloth with thin woven stripes along its sides, hems, and the marks of clay hands."""
    n = 256
    v, u = (np.mgrid[0:n, 0:n] + .5) / n
    slub = c.tile_noise(n, 30, 3, .8, 591, (9, 1)) * .5 + c.tile_noise(n, 30, 3, .8, 592, (1, 9)) * .5
    fade, x, y = c.tile_noise(n, 2, 4, .6, 593), u + .0016 * c.tile_noise(n, 4, 2, .5, 594), v + .003 * c.tile_noise(n, 4, 2, .5, 595)
    base = c.ramp(.62 + fade * .15 + slub * .22, (0, '#c9c3b7'), (1, '#f3f0e8'))
    blue = np.zeros((n, n))
    for way, at in ((y, .115), (y, .885), (x, .075), (x, .925)):
        k = 1 if way is y else .62
        for off, half in ((-.034 * k, .0036), (0, .0095 * k), (.034 * k, .0036)):
            line = c.smooth(half + .0045, half - .001, np.abs(way - at - off))
            blue = blue + line * (1 - .5 * blue)
    base = c.mix(base, c.ramp(.5 + slub * .5, (0, '#48638f'), (1, '#8298b9')), np.clip(blue, 0, 1) * .85)
    # Hem: a seam a finger from the edge
    side = np.minimum(np.minimum(u, 1 - u) * 1.6, np.minimum(v, 1 - v))
    seam = c.smooth(.006, .002, np.abs(side - .034)) * (.4 + .6 * (np.sin((u + v) * 2 * np.pi * 60) > -.2))
    base = c.mix(base, c.rgb('#a69c89'), seam * .55)
    smear = lambda at, size, tilt, k: c.smooth(1, .2, np.hypot(((u - at[0]) * np.cos(tilt) + (v - at[1]) * np.sin(tilt)) / size[0], ((v - at[1]) * np.cos(tilt) - (u - at[0]) * np.sin(tilt)) / size[1])
                                              + .45 * c.tile_noise(n, 6, 5, .7, k)) * c.smooth(-1.3, .4, slub)
    clay = np.maximum(smear((.66, .33), (.12, .13), .5, 596), .8 * smear((.24, .70), (.06, .09), 0, 597))
    base = c.mix(base, c.rgb('#b07a58'), clay * .55)
    # Creases of the ironing board and of the pocket, with the light they get from the left painted in
    fold = sum(np.exp(-((way - at) / .007) ** 2) for way, at in ((u, .34), (u, .67), (v, .5)))
    swell, bend = c.tile_noise(n, 1.8, 2, .35, 598), c.tile_noise(n, 2.2, 3, .45, 599)
    crease = np.exp(-(bend / .10) ** 2) * c.smooth(-.3, .8, c.tile_noise(n, 2, 2, .5, 600))
    height = slub * .0006 - seam * .002 + fold * .0035 + swell * .011 + crease * .0060
    lit = (np.roll(height, -2, 1) - np.roll(height, 2, 1)) * .8 - (np.roll(height, -2, 0) - np.roll(height, 2, 0)) * .3
    return np.clip(base * (1 + np.clip(c.blur(lit, 1.6, wrap=False) * n * .20, -.10, .05))[..., None], 0, 1), height


def cloth():
    """Folded over itself: a layer below that shows along two sides, and the upper one laid a little askew with a corner turned back."""
    c.reset()
    base, height = linen()
    b = Build('cloth', c.material('linen', base, c.normal_map(height, 1., wrap=False), rough=.95))
    askew = turn('Y', 1.4)
    half_x, half_z, shift = .895, .528, np.array([-.030, -.016])
    # Soft folds left by handling: point, direction, width, height
    ridges = [((-.55, .05), 1.15, .060, .015), ((.12, -.25), .35, .075, .013), ((.42, .10), 1.9, .055, .012), ((-.2, .35), 2.7, .065, .012)]

    def top(x, z):
        y = .0245 + .003 * c.noise3(np.stack([x, 0 * x, z], -1), 2.4, 2, seed=8)
        for (px, pz), a, wide, tall in ridges:
            along, off = (x - px) * np.cos(a) + (z - pz) * np.sin(a), (z - pz) * np.cos(a) - (x - px) * np.sin(a)
            y = y + tall * np.exp(-(off / wide) ** 2 - (along / .42) ** 2)
        return np.minimum(y, .0445)

    def lay(x, z, y, uv, tint=None, at=None):
        """A sheet from rows of points, first the front one."""
        m = x.shape[1]
        verts, uv = np.stack([x, y, z], -1).reshape(-1, 3), np.asarray(uv).reshape(-1, 2)
        # Quads flattened by a fold go
        faces = [f for f in c.grid_faces(m - 1, len(x) - 1) if len({tuple(verts[i].round(5)) for i in f}) > 2]
        light = np.ones(len(verts)) if tint is None else tint.ravel()
        b.add((verts, faces, [uv[list(f)] for f in faces]), at, sharp=80, tints=np.outer(light, [1, 1, 1]))

    # Upper layer. What lies beyond a slanting line is turned back over it
    slant, line = np.array([np.cos(.9), np.sin(.9)]), .80
    u, v = np.meshgrid(np.linspace(0, 1, 23), np.linspace(0, 1, 13))
    x, z = half_x * (2 * u - 1), half_z * (1 - 2 * v)
    wave = lambda t, k: .012 * c.noise3(np.stack([t * 2.2, 0 * t + k, 0 * t], -1), 1, 2, seed=3)
    x, z = x + wave(z, 1) * (np.abs(u - .5) > .49), z + wave(x, 5) * (np.abs(v - .5) > .49)
    beyond = np.clip(x * slant[0] + z * slant[1] - line, 0, None)
    x, z = x - beyond * slant[0] + shift[0], z - beyond * slant[1] + shift[1]
    y, e = top(x, z), .01
    light = np.clip(.95 + .75 * (top(x + e, z) - top(x - e, z)) / (2 * e) - .3 * (top(x, z + e) - top(x, z - e)) / (2 * e), .6, 1)
    uv = np.stack([u, v], -1)
    lay(x, z, y, uv, light, askew)
    for row in ((0, slice(None)), (slice(None), -1), (-1, slice(None, None, -1)), (slice(None, None, -1), 0)):
        # Sides of the layer, rounded down to the one below
        edge = [np.stack([q[row]] * 2) for q in (x, z)]
        lay(*edge, np.stack([0 * y[row] + .009, y[row]]), np.stack([uv[row]] * 2), np.stack([light[row] * .7, light[row]]), askew)
    # The turned corner, seen from its back
    corner, tangent = np.array([half_x, half_z]), np.array([-slant[1], slant[0]])
    deep = corner @ slant - line
    ends = [corner - deep * slant + tangent * k for k in (deep / np.tan(.9), -deep * np.tan(.9))]
    s, t = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 6))
    q = c.lerp(c.lerp(ends[0], ends[1], s[..., None]), corner - 2 * deep * slant, t[..., None])
    source = q + 2 * (line - q @ slant)[..., None] * slant
    uv = np.stack([(source[..., 0] / half_x + 1) / 2, (1 - source[..., 1] / half_z) / 2], -1)
    q = q + shift
    lay(q[..., 0], q[..., 1], np.minimum(top(q[..., 0], q[..., 1]) + .004 + .011 * np.sin(np.pi * np.clip(t * 1.3 + .10, 0, 1)), .0485), uv, .93 - .25 * np.exp(-(t / .12) ** 2), askew)

    # Layer below
    x, z = np.meshgrid([-.946, -.4, .2, .7, .83, .865, .946], [.571, .535, .505, .38, -.2, -.571])
    uv = np.stack([(x + .946) / 1.892, (.571 - z) / 1.142], -1)
    lay(x, z, 0 * x + .010, uv)
    lay(np.stack([x[0]] * 2), np.stack([z[0] + .004, z[0]]), np.stack([0 * x[0], 0 * x[0] + .010]), np.stack([uv[0]] * 2))
    lay(np.stack([x[:, -1] + .004, x[:, -1]]), np.stack([z[:, -1]] * 2), np.stack([0 * z[:, -1], 0 * z[:, -1] + .010]), np.stack([uv[:, -1]] * 2))
    b.make(ao=.85, reach=.09, floor=0, rays=40)
    c.export('cloth')


MODELS = {'table': table, 'band': band, 'rack_slot': rack_slot, 'rack_end': rack_end, 'mat_1': lambda: mat('mat_1', 4), 'mat_2': lambda: mat('mat_2', 9),
          'saucer': saucer, 'cloth': cloth}

if __name__ == '__main__':
    for name in sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else MODELS:
        MODELS[name]()
