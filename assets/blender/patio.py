"""Backdrop: tiled terrace, lime-washed wall with an arch onto the sea, pots and olive trees."""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
from common import Build, move, turn

NEAR, WALL, SIDE = -7.06, -14.0, 17.0
HALF, SPRING, RISE, HEIGHT = 1.75, 2.5, 1.75, 6.1
SEA, EDGE = -5.0, -17.2
gen = np.random.default_rng(77)


def paving(n=512):
    """Two by two worn clay floor tiles."""
    base, height, rough = c.terracotta(n, ('#7f5a46', '#a27a60', '#bd9a7e'), seed=401)
    yy, xx = (np.mgrid[0:n, 0:n] + .5) / n * 2
    wob = c.tile_noise(n, 6, 3, .5, 402) * .012
    edge = np.minimum(1 - np.abs(xx % 1 * 2 - 1), 1 - np.abs(yy % 1 * 2 - 1)) / 2 + wob
    tone = c._hash(np.floor(xx).astype(int), np.floor(yy).astype(int), 0 * xx.astype(int), 9)
    joint = c.smooth(.020, .012, edge)
    base = base * (.84 + tone * .28)[..., None]
    base = c.mix(base, c.rgb('#d2bfa4'), c.smooth(.4, 1.5, c.tile_noise(n, 3, 5, .6, 403)) * .35)
    base = c.mix(base, c.rgb('#9c8b74'), joint)
    return base, c.normal_map(height - joint * .006 + c.smooth(.0, .06, edge) * .002, 1.)


def water(n=512):
    swell = c.tile_noise(n, 9, 4, .6, 411, (.45, 1.8))
    fine = c.tile_noise(n, 34, 3, .6, 412, (.5, 1.6))
    glint = c.smooth(1.15, 1.7, fine + swell * .5)
    base = c.ramp(.5 + swell * .3 + fine * .12, (0, '#1f4a5e'), (.5, '#3a7285'), (1, '#6d9ea6'))
    return c.mix(base, c.rgb('#fbe6bd'), glint * .85), c.normal_map(swell * .004 + fine * .001, 1.)


def dusk(h=256, w=64):
    y = 1 - (np.arange(h)[:, None] + .5) / h + np.zeros((h, w))
    return c.ramp(y ** .7, (0, '#e9cfa6'), (.12, '#ecd6b4'), (.3, '#d9d3c4'), (.6, '#a9bcc6'), (1, '#7d9cb4'))


def wall(b, lime, tile, stone):
    """Front face with the arch cut out, its reveal, tiled dado and stone surround."""
    a = np.linspace(np.pi, 0, 17)
    ax, ay = np.cos(a) * HALF, SPRING + np.sin(a) * RISE

    def bump(x, y):
        p = np.stack([x, y, x * 0], -1)
        return .05 * c.noise3(p, .5, 3, seed=5) + .012 * c.noise3(p, 2.4, 2, seed=6)

    def patch(xs, y0, y1, rows):
        t = np.linspace(0, 1, rows + 1)[:, None]
        x = np.broadcast_to(xs, (rows + 1, len(xs)))
        y = y0 + (y1 - y0) * t
        fade = np.clip(np.hypot(np.maximum(np.abs(x) - HALF, 0), np.maximum(y - SPRING - RISE, 0)) / .4, 0, 1)
        fade = np.where(np.abs(x) < HALF, np.clip((y - y0) / .4, 0, 1), fade)
        v = np.stack([x, y, WALL + bump(x, y) * fade], -1).reshape(-1, 3)
        faces = c.grid_faces(len(xs) - 1, rows)
        dark = 1 - .22 * c.smooth(1.6, 0, v[:, 1]) - .10 * c.smooth(.3, .9, c.noise3(v * [.8, .25, 1], 1, 3, seed=8))
        first = len(b.normals)
        b.add((v, faces, c.box_uv(v, faces, .24)), mat=lime, sharp=80, tints=np.outer(dark, (1, .99, .97)))
        # Normals lean to the low sun: the lime would go grey under so grazing a light
        for i in range(first, len(b.normals)):
            n = b.normals[i] + [-.22, .42, 0]
            b.normals[i] = n / np.linalg.norm(n, axis=1, keepdims=True)
    for s in (-1, 1):
        xs = np.concatenate([np.linspace(HALF, 5, 7), np.linspace(6, SIDE, 10)])
        patch(np.sort(s * xs), np.zeros(len(xs)), np.full(len(xs), HEIGHT), 12)
    patch(ax, ay, np.full(len(ax), HEIGHT), 5)

    o = np.vstack([[-HALF, 0], np.stack([ax, ay], -1), [HALF, 0]])
    m, deep = len(o), .75
    verts = np.vstack([np.column_stack([o, np.full(m, WALL)]), np.column_stack([o, np.full(m, WALL - deep)])])
    faces = [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)]
    b.add((verts, faces, c.box_uv(verts, faces, .24)), mat=lime, tint=.86, sharp=50)
    # Stone surround, slightly proud of the lime
    seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))])
    n = 25
    for k in range(n):
        s0 = (k + .5) / n * seg[-1]
        p = np.array([np.interp(s0, seg, o[:, i]) for i in (0, 1)])
        q = np.array([np.interp(s0 + .01, seg, o[:, i]) for i in (0, 1)])
        ang = math.degrees(math.atan2(q[1] - p[1], q[0] - p[0]))
        out = np.array([-(q - p)[1], (q - p)[0]]) / np.linalg.norm(q - p)
        verts, faces, uvs = c.block(seg[-1] / n - .012, .42 + .1 * (k % 2), .34, .02, .008, k, uv=.6)
        if p[1] > SPRING:
            verts[:, 0] *= 1 + verts[:, 1] * .5
        b.add((verts, faces, uvs), move(*(p + out * (.21 + .05 * (k % 2))), WALL - .07) @ turn('Z', ang), mat=stone, tint=gen.uniform(.85, 1.08), sharp=50, bias=2)
    # Dado of painted tiles
    for s in (-1, 1):
        x0, x1 = 2.32, SIDE
        flat = c.sheet(lambda u, v: (s * (x0 + (x1 - x0) * (u if s > 0 else 1 - u)), .10 + v * 1.4, WALL + .075 + 0 * u), 14, 1, ((x1 - x0) / 1.4, 1))
        b.add(flat, mat=tile)
        for y, h in ((.05, .12), (1.54, .09)):
            b.add(c.block(x1 - x0, h, .16, .015, 0, 3, uv=.5), move(s * (x0 + x1) / 2, y, WALL + .06), mat=stone, tint=.9, sharp=40)


def coping(b, clay):
    """Barrel tiles along the top of the wall."""
    count = 74
    step = 2 * SIDE / count
    for k in range(count):
        a = np.linspace(0, np.pi, 6)
        r = step * .56
        x = -SIDE + step * (k + .5)
        lift = gen.uniform(-.015, .02)
        front = np.column_stack([x + np.cos(a) * r, HEIGHT + .02 + np.sin(a) * r * .8 + lift, np.full(6, WALL + .42 + gen.uniform(-.03, .03))])
        back = np.column_stack([x + np.cos(a) * r * .86, HEIGHT + .34 + np.sin(a) * r * .7 + lift, np.full(6, WALL - .5)])
        v = np.vstack([front, back])
        faces = [(i, i + 6, i + 7, i + 1) for i in range(5)]
        k_ = gen.uniform(.72, 1.1)
        b.add((v, faces, c.box_uv(v, faces, .8, gen.uniform(0, 1, 2))), mat=clay, tint=(k_, k_ * .97, k_ * .92), sharp=80)
    b.add(c.block(2 * SIDE, .16, .6, .02, 0, 8, uv=.4), move(0, HEIGHT - .07, WALL - .02), mat=2, tint=1.05, sharp=40)
    strip = np.array([[-SIDE, HEIGHT - .01, WALL + .3], [SIDE, HEIGHT - .01, WALL + .3], [SIDE, HEIGHT + .33, WALL - .5], [-SIDE, HEIGHT + .33, WALL - .5]])
    b.add((strip, [(0, 1, 2, 3)], [strip[:, [0, 2]] * .6]), mat=clay, tint=.4)


def leaf(b, p, direction, out, size, mat, tint, wide=.2):
    """One folded blade, lit as part of its crown."""
    d = direction / np.linalg.norm(direction)
    side = np.cross(d, out)
    if np.linalg.norm(side) < .1:
        side = np.cross(d, [0.3, 1, .2])
    side /= np.linalg.norm(side)
    lift = np.cross(side, d) * size * .05
    v = np.array([p, p + d * size * .45 + side * size * wide / 2 + lift, p + d * size, p + d * size * .45 - side * size * wide / 2 + lift])
    b.verts.append(v)
    b.faces.append(tuple(i + b.count for i in range(4)))
    b.uvs.append(np.array([[0, 0], [.5, 1], [1, 0], [.5, 1]]))
    b.normals.append(np.repeat((out / np.linalg.norm(out))[None], 4, 0))
    b.mats.append(mat)
    b.colors.append(np.broadcast_to(tint, (4, 3)))
    b.count += 4


def olive_tint(shade):
    """Dull green above, silver on the underside."""
    t = gen.uniform(0, 1)
    c_ = np.array([.30, .34, .17]) * (1 - t) + np.array([.50, .53, .38]) * t
    return c_ ** 1.5 * shade * gen.uniform(.8, 1.2)


def twig(b, bark, green, start, direction, length, leaves, droop, centre, size=.42, r=.03):
    pts, d, p = [np.array(start, float)], np.array(direction, float), np.array(start, float)
    d /= np.linalg.norm(d)
    n = 6
    for _ in range(n):
        d = d + gen.normal(size=3) * .13 + [0, -droop, 0]
        d /= np.linalg.norm(d)
        p = p + d * length / n
        pts.append(p)
    pts = np.array(pts)
    b.add(c.tube(pts, np.linspace(r, r * .3, n + 1), 4, (1, 1), caps=False), mat=bark, sharp=80, tint=.8)
    for k in range(leaves):
        s = (.12 + .9 * k / leaves) * n
        i = min(int(s), n - 1)
        q = pts[i] + (pts[i + 1] - pts[i]) * min(s - i, 1)
        along = pts[i + 1] - pts[i]
        along /= np.linalg.norm(along)
        away = gen.normal(size=3)
        away -= along * np.dot(away, along)
        away /= np.linalg.norm(away)
        out = q - centre + away * .5
        depth = np.clip(np.linalg.norm(q - centre) / 1.4, .35, 1)
        leaf(b, q, along * .7 + away * .8, out, size * gen.uniform(.7, 1.15), green, olive_tint(depth))


def tree(b, bark, green, x, z, y, height, spread, twigs, leaves):
    trunk = np.array([[x, y, z], [x + .07, y + height * .25, z + .03], [x - .06, y + height * .55, z], [x + .05, y + height * .8, z + .05], [x, y + height, z]])
    b.add(c.tube(trunk, [.17, .13, .115, .10, .07], 8, (.6, 1)), mat=bark, sharp=80)
    centre = np.array([x, y + height + spread * .35, z])
    for k in range(twigs):
        a, up = k * 2.4, gen.uniform(-.15, 1.0)
        d = np.array([math.cos(a), up, math.sin(a) * .8])
        root = np.array([x, y + height * gen.uniform(.72, 1.0), z])
        twig(b, bark, green, root, d, spread * gen.uniform(.85, 1.2), leaves, .10, centre)


def pot(b, clay, soil, x, z, r, h, tint=1., seed=0):
    prof = [(0, 0), (r * .66, 0), (r * .72, h * .05), (r * .9, h * .55), (r * .97, h * .82), (r * 1.08, h * .84), (r * 1.1, h * .97), (r * 1.04, h), (r * .92, h), (r * .88, h * .88)]
    b.add(c.lathe(prof, 22, (3, 1.2), wobble=.006, seed=seed), move(x, 0, z), mat=clay, tint=tint, sharp=45)
    disc = c.lathe([(r * .9, h * .89), (r * .5, h * .92), (0, h * .93)], 14, (1, 1))
    b.add(disc, move(x, 0, z), mat=soil, tint=(.20, .15, .11), sharp=80)


def shrub(b, green, x, y, z, r, count, size, tone):
    """Low mound of leaves for the small pots."""
    for k in range(count):
        a, e = k * 2.39996, math.acos(1 - (k + .5) / count)
        out = np.array([math.cos(a) * math.sin(e), math.cos(e), math.sin(a) * math.sin(e)])
        q = np.array([x, y, z]) + out * r * gen.uniform(.35, .85)
        d = out + gen.normal(size=3) * .45 + [0, .35, 0]
        leaf(b, q, d, out, size * gen.uniform(.7, 1.2), green, np.array(tone) * gen.uniform(.65, 1.2) * (.5 + .5 * out[1]), .42)


def patio():
    c.reset()
    pb, ph, _ = c.plaster(512, ('#d9d0bd', '#f0e9db', '#faf6ec'), seed=421)
    lime = c.material('lime_wash', pb, c.normal_map(ph, .38), rough=.92)
    ab, ah, _ = c.azulejo(512)
    tile = c.material('azulejo', ab, c.normal_map(ah, 1.), rough=.24)
    sb, sh, _ = c.stone(512, ('#86785f', '#ab9b80', '#c6b89d'), seed=431)
    stone = c.material('stone', sb, c.normal_map(sh, 1.2), rough=.85)
    fb, fn = paving()
    floor = c.material('paving', fb, fn, rough=.8)
    tb, th, _ = c.terracotta(256, ('#7d523e', '#a27258', '#bf967c'), seed=441)
    clay = c.material('pot_clay', tb, c.normal_map(th, 1.2), rough=.88)
    kb, kh, _ = c.wood(256, ('#3b3128', '#6a5c4c', '#8f8170'), seed=451, bands=10, cracks=2., age=.5)
    bark = c.material('bark', kb, c.normal_map(kh * 2.5, 1.), rough=.95)
    green = c.material('leaves', color=(1, 1, 1), rough=.62, double=True)
    wb, wn = water()
    sea = c.material('sea', wb, wn, rough=.3)
    sky = c.material('sky', color=(0, 0, 0), rough=1., emit=dusk(), strength=1.)
    hills = c.material('hills', color=(1, 1, 1), rough=1.)

    b = Build('patio', lime, tile, stone, floor, clay, bark, green)
    # Terrace, running through the arch to a low parapet over the sea
    b.add(c.sheet(lambda u, v: ((u - .5) * 2 * SIDE, -.012 + 0 * u, NEAR + (WALL - NEAR) * v), 34, 7, (2 * SIDE / 1.9, (NEAR - WALL) / 1.9)), mat=3)
    b.add(c.sheet(lambda u, v: ((u - .5) * 10, -.014 + 0 * u, WALL + (EDGE - WALL) * v), 8, 3, (10 / 1.9, 3.2 / 1.9), (.2, .65)), mat=3)
    lip = np.array([[-SIDE, -.4, NEAR], [SIDE, -.4, NEAR], [SIDE, -.012, NEAR], [-SIDE, -.012, NEAR]])
    b.add((lip, [(0, 1, 2, 3)], [lip[:, :2] * .5]), mat=2, tint=.7)
    b.add(c.block(10, .52, .34, .03, 0, 5, uv=.24), move(0, .24, EDGE), mat=0, tint=.93, sharp=40)
    b.add(c.block(10.1, .08, .46, .02, 0, 6, uv=.5), move(0, .54, EDGE), mat=2, sharp=40)
    wall(b, 0, 1, 2)
    coping(b, 4)

    pot(b, 4, 4, 2.45, -12.75, .62, .95, seed=1)
    tree(b, 5, 6, 2.45, -12.75, .85, 2.1, 1.35, 24, 24)
    pot(b, 4, 4, -1.05, -16.4, .34, .5, .95, seed=2)
    shrub(b, 6, -1.05, .55, -16.4, .42, 60, .3, (.24, .30, .13))
    for k, (x, z, r, h, tone) in enumerate(((-6.25, -9.0, .40, .58, (.22, .30, .13)), (-6.75, -8.2, .27, .40, (.36, .42, .27)), (6.35, -8.8, .33, .46, (.24, .31, .14)),
                                             (8.55, -9.3, .46, .68, (.23, .30, .13)), (-8.6, -9.1, .46, .66, (.34, .40, .25)), (9.35, -8.3, .28, .4, (.36, .42, .27)), (-9.4, -8.2, .3, .42, (.22, .30, .13)))):
        pot(b, 4, 4, x, z, r, h, gen.uniform(.85, 1.05), seed=k + 5)
        shrub(b, 6, x, h * .95, z, r * 1.35, 70, r * .8, tone)
    # Oil jar beside the arch
    jar = [(0, 0), (.34, 0), (.42, .15), (.66, .75), (.72, 1.15), (.66, 1.55), (.44, 1.85), (.36, 1.95), (.40, 2.03), (.45, 2.08), (.42, 2.13), (.34, 2.12), (.30, 1.95), (0, 1.7)]
    b.add(c.lathe(jar, 26, (3, .7), wobble=.008, seed=3), move(-6.3, 0, -12.95), mat=4, tint=(.96, .93, .88), sharp=60)
    # Olive boughs hanging over the wall
    for x, s in ((8.6, -1), (-8.6, 1), (5.4, -1), (-5.2, 1)):
        root = np.array([x + s * -.8, HEIGHT + .9, WALL - .2])
        for k in range(7):
            d = np.array([s * gen.uniform(-.3, 1.), gen.uniform(-.5, .15), gen.uniform(.35, 1.)])
            twig(b, 5, 6, root + gen.normal(size=3) * .25, d, gen.uniform(1.4, 2.3), 30, .10, root + [0, -.4, -.5], .46, .04)
    before = b.count

    def shade(verts, colors):
        # Damp and shadow where the paving meets the wall
        near = np.exp(-np.abs(verts[:, 2] - WALL) / .7) * (np.abs(verts[:, 1]) < .05)
        return colors * (1 - .4 * near)[:, None]
    solid = Build('x')
    solid.verts, solid.faces = b.verts, [f for f, m in zip(b.faces, b.mats) if m != 6]
    trees = solid.tree()
    leafy = np.zeros(before, bool)
    for f, m in zip(b.faces, b.mats):
        if m == 6:
            leafy[list(f)] = True
    ao = c.occlusion(np.concatenate(b.verts), b.faces, b.normals, [trees], 1.1, None, 24, .75)
    # Coarse wall vertices next to the leaves would leave blotches
    limed = np.zeros(before, bool)
    for f, m in zip(b.faces, b.mats):
        if m == 0:
            limed[list(f)] = True
    ao = np.where(limed, np.maximum(ao, .84), ao)
    b.colors = [np.concatenate(b.colors) * np.where(leafy, 1, ao)[:, None]]
    b.make(paint=shade)

    far = Build('sea', sea, hills)

    def swell(u, v):
        z = -18 - 62 * v ** 2
        return (u - .5) * (60 + 130 * v), SEA + 0 * u, z
    verts, faces, _ = c.sheet(swell, 12, 14)
    haze = c.smooth(20, 76, -verts[:, 2])[:, None]
    far.add((verts, faces, c.box_uv(verts, faces, .16)), tints=np.clip(np.array([.85, .92, .95]) * (1 - haze) + np.array([1.25, 1.12, 1.0]) * haze, 0, 1))
    for x0, x1, top, z, tone in ((-46, -3, 6.5, -77, (.40, .45, .47)), (-56, -17, 4.5, -69, (.26, .31, .27))):
        x = np.linspace(x0, x1, 26)
        t = (x - x0) / (x1 - x0)
        h = SEA + top * np.sin(t * np.pi) ** .7 * (1 + .35 * c.noise3(np.stack([x * .16, x * 0, x * 0], -1), 1, 3, seed=int(top)))
        v = np.vstack([np.column_stack([x, np.full(26, SEA), np.full(26, z)]), np.column_stack([x, np.maximum(h, SEA), np.full(26, z - 4.)])])
        f = c.grid_faces(25, 1)
        far.add((v, f, c.box_uv(v, f, .1)), mat=1, sharp=80, tint=np.array(tone) ** 2.2)
    far.make()

    # The game camera clips at 120
    dome = Build('sky', sky)
    a = lambda u: (u - .5) * 2.6
    dome.add(c.sheet(lambda u, v: (np.sin(a(u)) * 88, SEA - 8 + v * 68, -np.cos(a(u)) * 88 + 4), 20, 4))
    dome.make(colors=False)
    c.export('patio')


if __name__ == '__main__':
    patio()
