"""die, cell, cell_broken, the four special cells, frame_edge, frame_corner, plaque, chisel."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
from common import Build, move, turn


def glaze_height(n, seed=51):
    """Soft pooling and the faint orange peel of a fired glaze."""
    return c.tile_noise(n, 2.5, 2, .5, seed) * .0035 + c.tile_noise(n, 12, 2, .5, seed + 1) * .0004


def white_glaze(name, n=512, crazing=.5, strength=1., craze_scale=14, seed=52):
    big, mid = c.tile_noise(n, 2, 4, .6, seed), c.tile_noise(n, 8, 3, .5, seed + 1)
    seeds = np.random.default_rng(seed).uniform(0, 1, (craze_scale * craze_scale, 2))
    yy, xx = np.mgrid[0:n, 0:n] / n
    p = np.stack([xx + c.tile_noise(n, 6, 3, .5, seed + 2) * .012, yy + c.tile_noise(n, 6, 3, .5, seed + 3) * .012], -1)
    edge, _ = c.cells(p, seeds, period=1.)
    line = (1 - c.smooth(0, .0022, edge)) * c.smooth(-.6, .9, big) * crazing
    speck = c.smooth(1.25, 1.6, c.tile_noise(n, 26, 2, .5, seed + 4))
    base = c.ramp(.55 + big * .28 + mid * .1, (0, '#d9cfb8'), (.5, '#ebe4d3'), (1, '#f5f0e4'))
    base = c.mix(base, c.rgb('#8f7a5c'), line * .55)
    base = c.mix(base, c.rgb('#8a6a48'), speck * .5)
    return c.material(name, base, c.normal_map(glaze_height(n) - line * .0004, strength), rough=.2)


def clay(name='terracotta', n=256, **kw):
    base, height, _ = c.terracotta(n, **kw)
    return c.material(name, base, c.normal_map(height, 1.), rough=.84)


def die():
    c.reset()
    m = c.material('die', color=(.86, .84, .8), rough=.32)
    c.cube('die', m, flat=3, round_=4).make(colors=False)
    c.export('die')


RIM = [(.5, .004, -.2), (.5, .004, -.012), (.491, .012, 0), (.434, .058, 0), (.4245, .054, -.0045), (.42, .05, -.016), (.42, .05, -.126)]


def rim_rings(side=6, section=RIM):
    out = []
    for k, (half, radius, y) in enumerate(section):
        ring = c.square_ring(half, radius, y, 4, side)
        if k >= 3:
            # Hand-cut lip, never perfectly straight
            wave = c.noise3(ring * [1, 0, 1] + 3, 4, 2)
            ring[:, [0, 2]] *= (1 + .006 * wave)[:, None]
        out.append(ring)
    return out


def rim_piece(rings):
    verts, faces, _ = c.loft(rings, caps=(False, False))
    # Rings run outside in, which already turns the surface outwards
    return verts, faces, c.box_uv(verts, faces, 1., (.13, .31))


def floor_piece(y=-.12, half=.42, lines=(0, .04, .1, .2, .35, .5, .65, .8, .9, .96, 1)):
    t = np.array(lines)
    n = len(t) - 1
    u, v = np.meshgrid(t, t)
    verts = np.stack([(u - .5) * 2 * half, np.full_like(u, y), (.5 - v) * 2 * half], -1).reshape(-1, 3)
    uv = np.stack([u, v], -1).reshape(-1, 2)
    faces = c.grid_faces(n, n)
    return verts, faces, [uv[list(f)] for f in faces]


def cell():
    c.reset()
    rim = Build('rim', clay()).add(rim_piece(rim_rings()), sharp=60)
    floor = Build('floor', white_glaze('cell_floor')).add(floor_piece())
    trees = [rim.tree(), floor.tree()]
    rim.make(ao=.75, reach=.22, others=trees[1:])
    floor.make(ao=.95, reach=.2, others=trees[:1])
    c.export('cell')


def special_cell(name, floor_mat, height, rim_section=RIM, rim_mats=(), gilt_from=None, side=6, ao=.95):
    """A cell whose rim meets the plain one along its outline. height(u, v) lifts the floor a hair."""
    rings = rim_rings(side, rim_section)
    n = len(rings[0])
    piece = rim_piece(rings)
    mats = [0 if gilt_from is None or k // n < gilt_from else 1 for k in range(len(piece[1]))]
    rim = Build('rim', clay(), *rim_mats).add(piece, mat=mats, sharp=60)
    verts, faces, uvs = floor_piece()
    u, v = (np.array([.5, .5]) + verts[:, [0, 2]] / .84 * [1, -1]).T
    verts[:, 1] += np.clip(height(u, v), -.010, .010)
    floor = Build('floor', floor_mat).add((verts, faces, uvs), sharp=80)
    trees = [rim.tree(), floor.tree()]
    rim.make(ao=.75, reach=.22, others=trees[1:])
    floor.make(ao=ao, reach=.2, others=trees[:1])
    c.export(name)


def square_grid(n=256):
    """Texel centres of a floor, v upwards, and their distance to the wall in texture widths."""
    u, v = np.meshgrid((np.arange(n) + .5) / n, 1 - (np.arange(n) + .5) / n)
    return u, v, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))


GILT = (0, '#9a652f'), (.5, '#e0a75f'), (1, '#f7d59c')


def gilding(name, n=256, seed=71):
    """Burnished gold over red bole, rubbed thin here and there."""
    big, scratch = c.tile_noise(n, 3, 4, .6, seed), c.tile_noise(n, 26, 3, .7, seed + 1, (1, 6))
    rub = c.smooth(.75, 1.25, c.tile_noise(n, 9, 4, .6, seed + 2)) * .75
    base = c.mix(c.ramp(.6 + big * .2 + scratch * .1, *GILT), c.rgb('#7d3a26'), rub)
    return c.material(name, base, c.normal_map(big * .003 + scratch * .0007, 1.), c.orm(.27 + rub * .4 + scratch * .04, .75 - rub * .65))


def cell_fragile():
    """Soft sand combed by the wind, a hollow already forming where the die will sink."""
    c.reset()
    n = 256
    u, v, wall = square_grid(n)
    p = np.stack([u, v, 0 * u], -1)

    def hollow(u, v):
        return c.smooth(.10, .44, np.hypot(u - .5, v - .5))

    big = c.noise3(p, 3, 4, seed=5)
    way = u * .42 + v * .91 + .060 * c.noise3(p, 2.6, 3, seed=2) + .016 * c.noise3(p, 8, 2, seed=3) - .05 * hollow(u, v)
    wave = (way * 13) % 1
    # Long windward slope, short lee
    ripple = np.where(wave < .7, wave / .7, (1 - wave) / .3) * c.smooth(-.9, .1, c.noise3(p, 3.6, 2, seed=4)) * (.35 + .65 * hollow(u, v))
    grain, coarse = c.tile_noise(n, 90, 2, .9, 81), c.tile_noise(n, 40, 2, .7, 82)
    dark, light = c.smooth(1.2, 1.5, c.tile_noise(n, 46, 2, .5, 83)), c.smooth(1.2, 1.5, c.tile_noise(n, 46, 2, .5, 84))
    base = c.ramp(.36 + ripple * .30 + big * .09 + grain * .15 + coarse * .07 + hollow(u, v) * .08, (0, '#85725a'), (.45, '#b8a483'), (.8, '#d6c6a8'), (1, '#efe5d0'))
    base = c.mix(c.mix(base, c.rgb('#6a5743'), dark * .6), c.rgb('#f6eedb'), light * .6)
    sand = c.material('sand', base, c.normal_map(ripple * .0105 + grain * .0011 + coarse * .0009 + big * .004, 1., wrap=False), rough=.97)
    special_cell('cell_fragile', sand, lambda u, v: .016 * hollow(u, v) - .010)


def cell_double():
    """Gilded bevel, and a gilt line on the white floor."""
    c.reset()
    n = 256
    u, v, wall = square_grid(n)
    wear = c.tile_noise(n, 8, 4, .6, 91)
    line = c.smooth(.0125, .008, np.abs(wall - .062 + .0015 * wear)) * c.smooth(1.3, .8, wear)
    big, mid = c.tile_noise(n, 2, 4, .6, 52), c.tile_noise(n, 8, 3, .5, 53)
    base = c.ramp(.55 + big * .28 + mid * .1, (0, '#d9cfb8'), (.5, '#ebe4d3'), (1, '#f5f0e4'))
    base = c.mix(base, c.ramp(.6 + wear * .2, *GILT), line)
    floor = c.material('gilt_floor', base, c.normal_map(glaze_height(n) + line * .0015, 1.), c.orm(.2 + line * .1, line * .5))
    section = RIM[:3] + [(.470, .030, 0), (.463, .034, -.002), (.4245, .050, -.034), (.42, .05, -.042), (.42, .05, -.126)]
    special_cell('cell_double', floor, lambda u, v: 0 * u, section, (gilding('gilt'),), 3)


def cell_gold():
    """Floor laid with leaves of beaten gold that overlap a little, a thread of red bole showing here and there."""
    c.reset()
    n = 256
    u, v, wall = square_grid(n)
    gen = np.random.default_rng(14)
    p = np.stack([u, v, 0 * u], -1)
    wob = .007 * c.noise3(p, 9, 3, seed=2)
    tone, edge, gap, lean = np.zeros((n, n)), np.full((n, n), 9.), np.ones((n, n)), np.zeros((n, n))
    for k in gen.permutation(9):
        x0, y0, t = (k % 3 + .5) / 3 + gen.uniform(-.012, .012), (k // 3 + .5) / 3 + gen.uniform(-.012, .012), gen.uniform(-.06, .06)
        x, y = (u - x0) * np.cos(t) - (v - y0) * np.sin(t), (u - x0) * np.sin(t) + (v - y0) * np.cos(t)
        d = np.maximum(np.abs(x), np.abs(y)) + wob - .176
        on = d < 0
        tone, edge, gap = np.where(on, gen.uniform(-1, 1), tone), np.where(on, -d, np.minimum(edge, np.maximum(d, 0) + .004)), np.where(on, 0, gap)
        lean = np.where(on, x * gen.normal(0, .07) + y * gen.normal(0, .07), lean)
    big, fine = c.noise3(p, 4, 4, seed=3), c.tile_noise(n, 34, 3, .7, 95)
    crease = c.smooth(.045, .0, np.abs(c.noise3(p, 6, 4, .6, seed=6))) * c.smooth(-.2, .6, c.noise3(p, 3, 2, seed=8))
    crack = np.clip(gap * .8 + c.smooth(1.0, 1.25, c.noise3(p, 12, 4, .6, seed=7)), 0, 1)
    base = c.ramp(.56 + tone * .10 + big * .13 + fine * .06 - crease * .10, (0, '#b26f30'), (.5, '#e6aa56'), (1, '#fde0a0'))
    base = c.mix(base, base * .55, c.smooth(.008, .001, edge) * .9)
    base = c.mix(base, c.rgb('#9a4c32'), crack * .75)
    leaf = c.material('gold_leaf', base, c.normal_map(crease * -.0020 + big * .007 + fine * .0004 + lean, 1., wrap=False),
                      c.orm(np.clip(.27 + tone * .05 + crease * .1 + crack * .4, 0, 1), .78 - crack * .7))
    special_cell('cell_gold', leaf, lambda u, v: 0 * u)


def cell_glaze():
    """A pool of white enamel, thick against the walls. Neutral, because the game multiplies it by a colour."""
    c.reset()
    n = 256
    u, v, wall = square_grid(n)
    p = np.stack([u, v, 0 * u], -1)
    round_ = 1 - (np.clip(np.abs(u - .5) * 2, 0, 1) ** 5 + np.clip(np.abs(v - .5) * 2, 0, 1) ** 5) ** .2
    flow = c.noise3(p + .08 * c.noise3(p, 3, 2, seed=1)[..., None], 3.4, 3, seed=2)
    deep = c.smooth(.30, .0, round_)
    bubble = c.smooth(1.15, 1.4, c.tile_noise(n, 34, 2, .5, 97)) * c.smooth(.25, .05, round_)
    tone = .965 - deep * .20 + flow * .035 * (1 - deep) - bubble * .10
    pool = .020 * np.exp(-round_ / .10) + .006 * flow * c.smooth(0, .2, round_)
    enamel = c.material('enamel', np.repeat(tone[..., None], 3, -1), c.normal_map(pool, 1., wrap=False), rough=.07)
    special_cell('cell_glaze', enamel, lambda u, v: .010 * np.exp(-np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) / .03), ao=.8)


def clip(poly, point, normal):
    """Keeps the part of a convex polygon behind a line."""
    out = []
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        da, db = np.dot(a - point, normal), np.dot(b - point, normal)
        if da <= 0:
            out.append(a)
        if da * db < 0:
            out.append(a + (b - a) * da / (da - db))
    return np.array(out)


def shards(half, center, gen, count):
    r = half * 1.3 * gen.uniform(0, 1, count) ** .75
    a = np.arange(count) * 2.4 + gen.uniform(-.4, .4, count)
    seeds = np.clip(center + np.stack([np.cos(a) * r, np.sin(a) * r], -1), -half * .97, half * .97)
    for k, s in enumerate(seeds):
        poly = np.array([[-half, -half], [half, -half], [half, half], [-half, half]])
        for j, q in enumerate(seeds):
            if j != k and len(poly):
                poly = clip(poly, (s + q) / 2, q - s)
        if len(poly) > 2:
            yield poly


def cell_broken():
    """Everything stays above y=-0.12: in the game the table top starts right there."""
    c.reset()
    gen = np.random.default_rng(5)
    center = np.array([.05, -.04])
    rings = rim_rings(18)
    for k, ring in enumerate(rings[2:-1]):
        # Two bites out of the lip
        for (x, z), size in (((.45, .12), .17), ((-.2, -.46), .13), ((-.45, .36), .08)):
            d = np.hypot(ring[:, 0] - x, ring[:, 2] - z)
            bite = c.smooth(size, size * .45, d + c.noise3(ring, 26, 2, seed=3) * .025)
            ring[:, 1] -= bite * (.012, .075, .085, .08)[k] * (1 + .35 * c.noise3(ring, 22, 2, seed=4))
    b = Build('cell_broken', clay(), white_glaze('glaze', 256, .3))
    b.add(rim_piece(rings), sharp=28)
    bed = c.sheet(lambda u, v: ((u - .5) * .86, -.109 + .005 * c.noise3(np.stack([u, v, u * 0], -1), 7, 3), (.5 - v) * .86), 9, 9)
    b.add(bed, tint=(.30, .25, .22), sharp=30)
    for k, poly in enumerate(shards(.418, center, gen, 26)):
        mid = poly.mean(0)
        away = np.linalg.norm(mid - center)
        if away < .12 or (away < .2 and k % 3 == 0):
            continue
        near = float(c.smooth(.42, .1, away))
        local = (poly - mid) * (.972 - .06 * near)
        piece = c.prism(local, .026, .004, 1.2, (k * .37, k * .21))
        mats = [0] * (len(piece[1]) - 1) + [1]
        lean = np.array([mid[1] - center[1], -(mid[0] - center[0])]) / away
        tilt = gen.uniform(2, 9) * near
        at = (move(mid[0], -.078 - .006 * near - gen.uniform(0, .007), -mid[1]) @ turn('Y', gen.uniform(-6, 6) * near)
              @ turn('X', -lean[0] * tilt) @ turn('Z', -lean[1] * tilt) @ turn('X', -90))
        b.add(piece, at, mat=mats, sharp=20)
    for k in range(7):
        a, r = gen.uniform(0, 6.28), gen.uniform(.02, .16)
        o = np.array([[np.cos(t), np.sin(t)] for t in np.sort(gen.uniform(0, 6.28, 5))]) * gen.uniform(.02, .038)
        piece = c.prism(o, .02, .003, 1.2)
        b.add(piece, move(center[0] + r * np.cos(a), -.094, -center[1] + r * np.sin(a)) @ turn('Y', k * 50) @ turn('X', -90 + gen.uniform(-16, 16)),
              mat=[0] * (len(piece[1]) - 1) + [k % 2], sharp=20)
    b.make(ao=.9, reach=.2)
    c.export('cell_broken')


# Frame section: distance from the inner side, height
SECTION = [(0, -.2), (0, .012), (.012, .03), (.034, .036), (.046, .062), (.075, .088), (.12, .1), (.2, .102), (.214, .092),
           (.228, .102), (.27, .1), (.318, .086), (.342, .058), (.35, .02), (.35, -.2)]


def frame_wood():
    base, height, rough = c.wood(512, ('#35241a', '#5f452e', '#86684a'), seed=15, bands=6, cracks=.6, wander=.35)
    return c.material('olive_wood', base, c.normal_map(height, 1.), c.orm(np.clip(rough - .14, .2, 1)))


def section_arc():
    s = np.array(SECTION)
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(s, axis=0).T))])


def frame_edge():
    c.reset()
    s, arc = np.array(SECTION), section_arc()
    xs = np.linspace(-.5, .5, 7)
    n, m = len(s), len(xs)
    verts, uv = [], []
    for x in xs:
        wear = .0022 * np.sin(2 * np.pi * x + s[:, 0] * 30) * (s[:, 1] > .03)
        verts.append(np.column_stack([np.full(n, x), s[:, 1] + wear, s[:, 0]]))
        uv.append(np.column_stack([np.full(n, x + .5), arc]))
    verts, uv = np.concatenate(verts), np.concatenate(uv)
    faces = c.grid_faces(n - 1, m - 1)
    b = Build('frame_edge', frame_wood()).add((verts, faces, [uv[list(f)] for f in faces]), sharp=50)
    # Occlusion depends only on the section, so repeated edges join without steps
    shade = np.interp(np.arange(n), [0, 1, 2, 4, 6, 7, 8, 9, 12, 13, 14], [.35, .6, .72, .85, 1, 1, .55, 1, 1, .9, .4])
    b.colors = [np.repeat(np.tile(shade, m)[:, None], 3, 1)]
    b.make()
    c.export('frame_edge')


def frame_corner():
    c.reset()
    s, arc = np.array(SECTION), section_arc()
    n = len(s)
    shade = np.interp(np.arange(n), [0, 1, 2, 4, 6, 7, 8, 9, 12, 13, 14], [.35, .6, .72, .85, 1, 1, .55, 1, 1, .9, .4])
    b = Build('frame_corner', frame_wood())
    ts = np.array([0, .5, .97, 1])
    for side in (0, 1):
        verts, uv, col = [], [], []
        for t in ts:
            a = s[:, 0] * t
            verts.append(np.column_stack([a, s[:, 1], s[:, 0]] if side == 0 else [s[:, 0], s[:, 1], a]))
            # First half continues the edge arriving from -X, second the one along Z
            uv.append(np.column_stack([a if side == 0 else -a, arc]))
            col.append(shade * (.45 if t == 1 else 1))
        verts, uv = np.concatenate(verts), np.concatenate(uv)
        faces = c.grid_faces(n - 1, len(ts) - 1)
        if side == 1:
            faces = [f[::-1] for f in faces]
        b.add((verts, faces, [uv[list(f)] for f in faces]), sharp=50, tints=np.repeat(np.concatenate(col)[:, None], 3, 1))
    b.make()
    c.export('frame_corner')


def plaque():
    c.reset()
    n = 256
    lines = np.array([0, .012, .035, .08, .2, .35, .5, .65, .8, .92, .965, .988, 1])
    k = len(lines) - 1
    u, v = np.meshgrid(lines, lines)
    x, z = u - .5, .5 - v
    d = .5 - np.maximum(np.abs(x), np.abs(z))
    y = .04 - .012 * (1 - c.smooth(0, .05, d)) - .0012 * (1 + c.noise3(np.stack([x, x * 0, z], -1), 3, 2)) * c.smooth(0, .2, d) * .5
    y += .04 - y.max()
    # Only the outline wobbles: the art stays where the UVs say
    wob = .5 * (1 + c.noise3(np.stack([x, x * 0, z], -1), 6, 2, seed=2)) * .008 * (1 - c.smooth(0, .05, d))
    wob = wob * (np.abs(np.abs(x) - np.abs(z)) > .02)
    fx, fz = x * (1 - wob * (np.abs(x) >= np.abs(z))), z * (1 - wob * (np.abs(z) >= np.abs(x)))
    verts = np.stack([fx, y, fz], -1).reshape(-1, 3)
    uv = np.stack([u, v], -1).reshape(-1, 2)
    faces = c.grid_faces(k, k)
    face = Build('face', white_glaze('glaze', 512, .45, .8, 18)).add((verts, faces, [uv[list(f)] for f in faces]), sharp=80)
    grid = verts.reshape(k + 1, k + 1, 3)
    ring = np.concatenate([grid[0, :-1], grid[:-1, -1], grid[-1, :0:-1], grid[:0:-1, 0]])
    # Glaze overlaps the biscuit in an uneven line
    drip = .016 + .01 * c.noise3(ring * [1, 0, 1], 9, 2, seed=5)
    levels = []
    for f, inset in ((0, 0), (.5, 0), (1, .0), (1.05, .004)):
        r = ring.copy()
        r[:, 1] -= drip * f
        r[:, [0, 2]] *= 1 - inset
        levels.append(r)
    low = ring * [.99, 0, .99] + [0, -.034, 0]
    base = ring * [.978, 0, .978] + [0, -.04, 0]
    levels += [low, base]
    rings = [r[::-1] for r in levels[::-1]]
    piece = c.loft(rings, caps=(True, False))
    m = len(ring)
    verts, faces, _ = piece
    mats = [0] * (2 * m) + [0] * m + [1] * (2 * m) + [0]
    b = Build('body', clay(), white_glaze('glaze_edge', 128, 0))
    b.add((verts, faces, c.box_uv(verts, faces, 1.)), mat=mats, sharp=50)
    b.make(colors=False)
    face.make(colors=False)
    c.export('plaque')


def chisel():
    c.reset()
    n = 256
    big, scratch = c.tile_noise(n, 3, 4, .6, 61), c.tile_noise(n, 30, 3, .7, 62, (1, 14))
    spot = c.smooth(.6, 1.3, c.tile_noise(n, 7, 4, .6, 63))
    steel_px = c.mix(c.ramp(.5 + big * .25 + scratch * .2, (0, '#77736c'), (.5, '#a5a29b'), (1, '#cfccc4')), c.rgb('#5b4030'), spot * .7)
    steel = c.material('steel', steel_px, c.normal_map(scratch * .0009 + spot * .001, 1.), c.orm(np.clip(.36 + big * .08 + spot * .4, .2, 1), .95 - spot * .7))
    base, height, rough = c.wood(256, ('#5b3a1e', '#9a6c3e', '#c79c64'), seed=17, bands=5, cracks=.8)
    handle = c.material('handle', base, c.normal_map(height, 1.), rough=.45)
    b = Build('chisel', steel, handle)

    def section(w, t, y, power):
        a = np.linspace(0, 2 * np.pi, 16, endpoint=False) + np.pi / 16
        e = 2 / power
        return np.column_stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** e * w / 2, np.full(16, y), np.sign(np.sin(a)) * np.abs(np.sin(a)) ** e * t / 2])
    blade = [(.23, .004, 0, 9), (.226, .026, .045, 9), (.214, .05, .11, 8), (.185, .062, .24, 7), (.14, .07, .37, 5), (.1, .078, .48, 3), (.086, .084, .57, 2.2), (.084, .084, .78, 2)]
    b.add(c.loft([section(*s) for s in blade], uv=2.), sharp=35)
    b.add(c.lathe([(.05, .765), (.074, .77), (.08, .785), (.08, .87), (.074, .885), (.06, .886)], 20, (1, 2)), tint=(.92, .72, .42), sharp=40)
    grip = [(.07, .875), (.075, .9), (.092, .95), (.1, 1.02), (.094, 1.12), (.088, 1.2), (.094, 1.3), (.106, 1.4), (.106, 1.47), (.1, 1.5)]
    verts, faces, uvs = c.lathe(grip, 20, (1, 1), wobble=.012, seed=2)
    b.add((verts, faces, [np.asarray(u)[:, ::-1] * [1.6, 1] for u in uvs]), mat=1, sharp=60)
    b.add(c.lathe([(.09, 1.47), (.11, 1.472), (.114, 1.48), (.114, 1.535), (.108, 1.545), (.09, 1.546)], 20, (1, 2)), tint=.62, sharp=40)
    crown = [(.1, 1.54), (.106, 1.56), (.098, 1.585), (.06, 1.597), (0, 1.6)]
    verts, faces, uvs = c.lathe(crown, 20, (1, 1), wobble=.02, seed=4)
    b.add((verts, faces, uvs), mat=1, tint=.72, sharp=60)
    # Slimmer than turned, blade facing up when the tool lies on its side
    b.verts = [v[:, [2, 1, 0]] * [.88, 1, -.88] for v in b.verts]
    b.normals = [n[:, [2, 1, 0]] * [1, 1, -1] for n in b.normals]
    b.make(ao=.8, reach=.12)
    c.export('chisel')


if __name__ == '__main__':
    models = (die, cell, cell_broken, cell_fragile, cell_double, cell_gold, cell_glaze, frame_edge, frame_corner, plaque, chisel)
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for f in models:
        if not wanted or f.__name__ in wanted:
            f()
