"""Potter's shop, lime-washed masonry in three steps: a rack for the combo cards, another for the azulejos and, on top, a niche with shutters for the odd unique die."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
from common import Build, move, turn
from table import CLAY, SPAN, lime, painted_tile

WIDE = 2.6
# Racks: height and depth of the middle of what they hold, and how far they lean back
CARDS, TILES = (1.42, .95, 52), (2.98, .10, 62)
COLUMNS = (-1.62, 0, 1.62)
SHELF, LIP = 3.82, -.06
# Upper wall and the niche in it
FRONT, BACK, TOP = -.62, -1.30, 5.56
HALF, SPRING = .78, .80
OPEN = 152
gen = np.random.default_rng(31)


def on(rack, along, out=0.):
    """Point of a rack: `along` goes down its slope, `out` leaves it."""
    y, z, a = rack[0], rack[1], np.radians(rack[2])
    return y - np.sin(a) * along + np.cos(a) * out, z + np.cos(a) * along + np.sin(a) * out


def plank(b, w, h, d, at, along=0, tint=1., mat=0):
    k = tint * gen.uniform(.86, 1.08)
    b.add(c.block(w, h, d, .012, .004, int(gen.integers(1e6)), uv=.55, along=along), at @ turn('Z', gen.normal() * .12), mat=mat,
          tint=np.array([k, k * gen.uniform(.96, 1.01), k * gen.uniform(.92, 1.02)]), sharp=50, bias=2)


def fillet(points, r=.07, n=4):
    """The same path with its corners round."""
    p = np.asarray(points, float)
    out = [p[0]]
    for a, q, b in zip(p, p[1:], p[2:]):
        u, v = a - q, b - q
        k = min(r, np.linalg.norm(u) * .45, np.linalg.norm(v) * .45)
        s, e = q + u / np.linalg.norm(u) * k, q + v / np.linalg.norm(v) * k
        t = np.linspace(0, 1, n)[:, None]
        out += list((1 - t) ** 2 * s + 2 * t * (1 - t) * q + t ** 2 * e)
    return np.array([*out, p[-1]])


def divide(points, step):
    """Adds points to long stretches, so that the painted shade has where to rest."""
    out = [points[0]]
    for a, b in zip(points, points[1:]):
        k = max(1, int(np.ceil(np.linalg.norm(b - a) / step)))
        out += [a + (b - a) * (i + 1) / k for i in range(k)]
    return np.array(out)


def arch(half=HALF, n=16):
    """Outline of the niche from the foot of one jamb to the other, height over the shelf."""
    a = np.linspace(np.pi, 0, n + 1)
    curve = np.stack([np.cos(a) * half, SPRING + np.sin(a) * half], -1)
    return np.vstack([[-half, 0], [-half, SPRING / 2], curve, [half, SPRING / 2], [half, 0]])


def steps(b, mat):
    """The two sloping steps, swept from side to side."""
    path = [(1.62, 0), (1.62, .74), on(CARDS, .80, -.115)[::-1], on(CARDS, -.72, -.115)[::-1], (.40, 2.08), on(TILES, .82, -.115)[::-1], on(TILES, -.80, -.115)[::-1], (-.44, SHELF - .04)]
    path = divide(fillet([(z, y) for z, y in path]), .3)
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    xs = np.array([-WIDE, -WIDE + .015, -WIDE + .05, *np.linspace(-2.3, 2.3, 13), WIDE - .05, WIDE - .015, WIDE])
    inward = np.interp(np.abs(xs), [WIDE - .05, WIDE - .015, WIDE], [0, .015, .05])
    verts = np.array([[x, y - k * .6 * (y > .05), z - k] for z, y in path for x, k in zip(xs, inward)])
    verts[:, 2] += .010 * c.noise3(verts, 1.1, 3, seed=5)
    uv = np.array([[x / SPAN, s / SPAN] for s in arc for x in xs])
    faces = c.grid_faces(len(xs) - 1, len(path) - 1)
    b.add((verts, faces, [uv[list(f)] for f in faces]), mat=mat, sharp=60)
    for side in (0, len(xs) - 1):
        rim = verts[side::len(xs)]
        ring = np.vstack([rim, [[rim[0][0], SHELF - .04, BACK - .1], [rim[0][0], 0, BACK - .1]]])
        ids = tuple(range(len(ring)))
        b.add((ring, [ids if side else ids[::-1]], [ring[list(ids if side else ids[::-1])][:, [2, 1]] / SPAN]), mat=mat, tint=.92)


def wall(b, mat):
    """Upper wall round the niche."""
    inner = arch() + [0, SHELF]
    n = len(inner)
    # The same number of points round the outside, matched by direction
    high = TOP - SHELF
    corner = np.array([[-WIDE, 0], [-WIDE, high * .5], [-WIDE, high], [WIDE, high], [WIDE, high * .5], [WIDE, 0]]) + [0, SHELF]
    outer = np.empty((n, 2))
    for k, (x, y) in enumerate(inner):
        t = k / (n - 1)
        if k < 2 or k > n - 3:
            outer[k] = np.sign(x) * WIDE, y
        else:
            a = np.arctan2(y - SHELF - SPRING, x)
            d = np.array([np.cos(a), np.sin(a)])
            reach = min(WIDE / max(abs(d[0]), 1e-6), (high - SPRING) / max(d[1], 1e-6))
            outer[k] = d * reach + [0, SHELF + SPRING]
    # Snap the two directions closest to the corners
    for s in (0, 3):
        target = corner[2 if s == 0 else 3]
        outer[np.argmin(np.linalg.norm(outer - target, axis=1))] = target
    rows = np.array([0, .10, .28, .55, 1])[:, None, None]
    flat = inner + (outer - inner) * rows
    verts = np.concatenate([flat, np.full((*flat.shape[:2], 1), FRONT)], -1).reshape(-1, 3)
    verts[:, 2] += .008 * c.noise3(verts, 1.3, 3, seed=6)
    faces = c.grid_faces(n - 1, len(rows) - 1)
    b.add((verts, faces, [verts[list(f)][:, :2] / SPAN for f in faces]), mat=mat, sharp=50)
    for s in (-1, 1):
        side = np.array([[s * WIDE, y, z] for y in (SHELF, TOP) for z in (FRONT, BACK - .1)])
        face = (0, 1, 3, 2) if s > 0 else (1, 0, 2, 3)
        b.add((side, [face], [side[list(face)][:, [2, 1]] / SPAN]), mat=mat, tint=.92)


def niche(lining):
    """Inside of the niche, an object of its own because it lights up."""
    b = Build('niche', lining)
    path = arch(HALF, 16) + [0, SHELF]
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    depth = np.linspace(BACK, FRONT, 4)
    verts = np.array([[x, y, z] for z in depth for x, y in path])
    uv = np.array([[s / SPAN, z / SPAN] for z in depth for s in arc])
    faces = c.grid_faces(len(path) - 1, len(depth) - 1)
    b.add((verts, faces, [uv[list(f)] for f in faces]), sharp=50)

    def back(u, v):
        y = v * (SPRING + HALF)
        half = np.where(y < SPRING, HALF, np.sqrt(np.maximum(HALF ** 2 - (y - SPRING) ** 2, 0)))
        return (u - .5) * 2 * half, SHELF + y, BACK + 0 * u
    b.add(c.sheet(back, 6, 10, (.4, .4), (.1, .3)))
    floor = np.array([[-HALF, SHELF + .004, FRONT], [HALF, SHELF + .004, FRONT], [HALF, SHELF + .004, BACK], [-HALF, SHELF + .004, BACK]])
    b.add((floor, [(0, 1, 2, 3)], [floor[:, [0, 2]] / SPAN]))
    b.make(ao=.55, reach=.9, rays=40)


def bricks(b, mat):
    """Clay bricks: the ones that frame the niche and the ones the shelf is made of."""
    ring, thick = HALF + .085, .17
    for k in range(13):
        a = np.pi * (k + .5) / 13
        at = move(ring * np.cos(a), SHELF + SPRING + ring * np.sin(a), FRONT + .015) @ turn('Z', np.degrees(a) - 90)
        b.add(c.block(np.pi * ring / 13 - .016, thick, .07, .010, .004, k, uv=.9, chips=1.2), at, mat=mat, tint=gen.uniform(.84, 1.12), sharp=50, bias=2)
    for s in (-1, 1):
        for k in range(4):
            b.add(c.block(thick, SPRING / 4 - .016, .07, .010, .004, 20 + k + 5 * s, uv=.9, chips=1.2), move(s * ring, SHELF + SPRING * (k + .5) / 4, FRONT + .015),
                  mat=mat, tint=gen.uniform(.84, 1.12), sharp=50, bias=2)
    count = 11
    step = (2 * WIDE + .08) / count
    for k in range(count):
        d = LIP - FRONT + .1
        b.add(c.block(step - .014, .085, d, .014, .004, 40 + k, uv=.7, chips=1.), move((k + .5) * step - WIDE - .04, SHELF - .0425, LIP - d / 2),
              mat=mat, tint=gen.uniform(.86, 1.1), sharp=50, bias=2)


def roof(b, clay, mortar):
    """A row of curved clay tiles along the top of the wall."""
    count, slope = 15, np.radians(17)
    step = (2 * WIDE + .12) / count
    b.add(c.block(2 * WIDE + .06, .10, .84, .02, .004, 3, uv=.25), move(0, TOP + .03, (FRONT + BACK) / 2 - .02), mat=mortar)
    for k in range(count):
        x = (k + .5) * step - WIDE - .06
        for row, (z0, z1, lift) in enumerate(((FRONT + .13, -1.08, 0), (-.98, BACK - .18, .035))):
            tone = gen.uniform(.78, 1.12)
            tint = np.array([tone, tone * gen.uniform(.94, 1.02), tone * gen.uniform(.86, 1.04)])
            r0, r1 = .168, .148
            sway = gen.normal(0, .006)

            def shell(u, v, thin=0.):
                a, z = np.pi * (1 - u), z0 + (z1 - z0) * v
                r = r0 + (r1 - r0) * v - thin
                return x + sway + np.cos(a) * r, TOP + .07 + lift - (z - z0) * np.tan(slope) + np.sin(a) * r * .86, z
            b.add(c.sheet(shell, 7, 2, (.5, .55), (gen.uniform(), gen.uniform())), mat=clay, tint=tint, sharp=80)
            if row == 0:
                a = np.linspace(np.pi, 0, 8)
                y0 = TOP + .07
                rim = np.array([[x + sway + np.cos(t) * r, y0 + np.sin(t) * r * .86, z0 - .001] for r in (r0 - .034, r0) for t in a])
                faces = c.grid_faces(7, 1)
                b.add((rim, faces, [rim[list(f)][:, :2] for f in faces]), mat=clay, tint=tint * .92)
                # Mortar plugs their mouths, as it does on real eaves
                plug = np.array([[x + sway + np.cos(t) * (r0 - .03), y0 + np.sin(t) * (r0 - .03) * .86, z0 - .05] for t in a])
                b.add((plug, [tuple(range(8))[::-1]], [plug[::-1][:, :2] / SPAN]), mat=mortar, tint=.55)


def racks(b, wood):
    for rack, long, boards, wide in ((CARDS, 4.72, 3, 1.28), (TILES, 4.86, 3, 1.48)):
        lean = turn('X', rack[2])
        for k in range(boards):
            y, z = on(rack, (k - 1) * wide / boards, -.085)
            plank(b, long, .05, wide / boards - .014, move(0, y, z) @ lean, tint=.84, mat=wood)
        # What rests on the rack stands on this lip
        y, z = on(rack, wide / 2 + .035, -.005)
        plank(b, long + .1, .20, .06, move(0, y, z) @ lean, tint=1., mat=wood)
        for s in (-1, 1):
            y, z = on(rack, .02, -.055)
            plank(b, .07, .12, wide + .06, move(s * (long / 2 + .02), y, z) @ lean, along=2, tint=.9, mat=wood)


def riser(b, mat):
    """Azulejos along the foot, the ones that also cross the table."""
    lines = np.array([-.3, -.288, -.272, .272, .288, .3])
    x, y = np.meshgrid(lines, lines)
    z = np.interp(np.minimum(.3 - np.abs(x), .3 - np.abs(y)), [0, .012, .028], [0, .018, .030])
    shade = np.interp(z, [0, .018, .030], [.55, .8, 1])
    for k in range(8):
        verts, faces = np.stack([x, y, z], -1).reshape(-1, 3), c.grid_faces(5, 5)
        uv = np.stack([(k % 2 + .5 + x / .6) / 2, 1 - (k // 2 % 2 + .5 - y / .6) / 2], -1).reshape(-1, 2)
        b.add((verts, faces, [uv[list(f)] for f in faces]), move((k - 3.5) * .6, .40, 1.622) @ turn('X', gen.normal() * .25) @ turn('Y', gen.normal() * .25), mat=mat,
              tints=np.repeat(shade.reshape(-1, 1), 3, 1), sharp=40, bias=1.5)


def geranium(b, clay, plain, x, z):
    """Pot with a red geranium: round leaves with a darker ring and a few heads of flowers."""
    y = SHELF
    prof = [(0, 0), (.15, 0), (.165, .02), (.215, .30), (.245, .31), (.25, .37), (.225, .375), (.21, .33), (0, .31)]
    verts, faces, uvs = c.lathe(prof, 18, (1.5, 1.2), wobble=.006, seed=2)
    dark = np.repeat((np.arange(len(prof)) >= 7).astype(float)[:, None], 18, 1).ravel()[:, None]
    b.add((verts, faces, uvs), move(x, y, z), mat=clay, tints=(1 - dark * .75) * np.array([1.02, .98, .95]), sharp=50)
    heart = np.array([x, y + .50, z])
    for k in range(46):
        # Spread over the upper part of a ball
        up, a = 1 - 1.15 * (k + .5) / 46, k * 2.399963
        side = np.sqrt(max(1 - up * up, 0))
        d = np.array([np.cos(a) * side, up, np.sin(a) * side])
        size = gen.uniform(.085, .13)
        at = heart + d * np.array([.29, .24, .25]) * gen.uniform(.72, 1.08)
        lie = d * [.9, .5, .9] + [0, .75, .15] + gen.normal(size=3) * .22
        lie /= np.linalg.norm(lie)
        t = np.cross(lie, [1, .1, 0])
        t /= np.linalg.norm(t)
        s = np.cross(lie, t)
        ang = np.linspace(.35, 2 * np.pi - .35, 9)
        rim = [at + size * (1 + .10 * (i % 2)) * (np.cos(q) * t + np.sin(q) * s) + lie * size * .22 for i, q in enumerate(ang)]
        stem = at - t * size * -.12
        tone = np.array([.105, .200, .060]) * gen.uniform(.75, 1.5) * (.7 + .4 * max(up, 0))
        tints = np.vstack([tone * .55, *[tone * gen.uniform(.95, 1.15)] * 9])
        ids = [(0, i + 1, i + 2) for i in range(8)]
        b.add((np.vstack([stem, rim]), ids, [np.zeros((3, 2))] * 8), mat=plain, tints=tints, sharp=80)
    for dx, dy, dz, r in ((-.13, .36, .10, .085), (.14, .40, -.02, .095), (.02, .30, .24, .08), (-.24, .22, -.04, .07), (.27, .20, .12, .07)):
        q = heart + [dx, dy, dz]
        b.add(c.tube([heart + [dx * .4, .05, dz * .4], q], .007, 4), mat=plain, tint=(.16, .22, .07))
        for k in range(15):
            up, a = 1 - 1.5 * (k + .5) / 15, k * 2.399963 + dx * 9
            side = np.sqrt(max(1 - up * up, 0))
            d = np.array([np.cos(a) * side, up, np.sin(a) * side])
            t = np.cross(d, [.3, .2, 1])
            t /= np.linalg.norm(t)
            s, at = np.cross(d, t), q + d * r * np.array([1, .75, 1])
            w = r * .52
            petals = np.array([at + w * (np.cos(p) * t + np.sin(p) * s) + d * w * .15 * (i % 2) for i, p in enumerate(np.linspace(0, 2 * np.pi, 6)[:-1])])
            tone = np.array([.56, .035, .030]) * gen.uniform(.75, 1.35)
            b.add((petals, [(0, 1, 2, 3, 4)], [np.zeros((5, 2))]), mat=plain, tint=tone, sharp=0)


def hook(b, iron, x, y):
    path = [(x, y, FRONT - .02), (x, y, FRONT + .09), (x, y - .035, FRONT + .135), (x, y - .03, FRONT + .175), (x, y + .035, FRONT + .19)]
    b.add(c.tube(path, .014, 6), mat=iron, sharp=80)
    b.add(c.block(.07, .11, .014, .004), move(x, y, FRONT + .008), mat=iron, sharp=50)
    c.empty('chisel_0', x, y - .03, FRONT + .15)


def faded(n=256, seed=81):
    """Blue paint on wood, worn by the sun and by hands."""
    wood, height, _ = c.wood(n, ('#6d5237', '#957450', '#b8976c'), seed=seed, bands=5, cracks=1., age=.4)
    wash, fine = c.tile_noise(n, 3, 4, .6, seed + 1, (3, 1)), c.tile_noise(n, 26, 3, .7, seed + 2, (6, 1))
    paint = c.ramp(.5 + wash * .22 + fine * .10, (0, '#2f5f86'), (.5, '#467da5'), (1, '#6d9dbd'))
    gone = c.smooth(1.0, 1.5, fine + wash * .55)
    return c.mix(paint, wood, gone), c.normal_map(height * .8 - gone * .0012, 1.)


def shutter(name, side, paint, iron):
    """Half of the arch, boards outside and two battens inside. Turns on its outer edge."""
    b = Build(name, paint, iron)
    half, thick, z = HALF - .012, .045, FRONT + .004
    edges = np.linspace(.004, half, 4)
    for k in range(3):
        a, e = edges[k] + .003, edges[k + 1] - .003
        xs = np.linspace(e, a, 5)
        top = np.stack([xs, SPRING + np.sqrt(np.maximum(half ** 2 - xs ** 2, 0))], -1)
        line = np.vstack([[a, .012], [e, .012], top]) * [1, 1]
        line = line[::-1] * [-1, 1] if side < 0 else line
        tone = gen.uniform(.92, 1.06)
        # Grain runs up the boards
        verts, faces, _ = c.prism(line, thick, .007)
        back = tuple(range(len(line)))[::-1]
        faces = [*faces, back]
        b.add((verts, faces, c.box_uv(verts, faces, .8, (gen.uniform(), gen.uniform()), 1)), move(0, SHELF, z), tint=tone, sharp=40, bias=2)
    for y in (.20, .92):
        long = half - .10 if y < SPRING else .50
        b.add(c.block(long, .10, .03, .006, uv=.8), move(side * (half - .05 - long / 2), SHELF + y, z - thick - .015), tint=.93, sharp=50, bias=2)
        b.add(c.block(.34, .045, .010, .003), move(side * (half - .17), SHELF + y, z + .005), mat=1, sharp=50, bias=2)
        b.add(c.tube([(side * (HALF + .002), SHELF + y - .06, z + .008), (side * (HALF + .002), SHELF + y + .06, z + .008)], .014, 6), mat=1, sharp=60)
    ring = np.linspace(0, 2 * np.pi, 11)
    b.add(c.tube(np.stack([side * .085 + np.cos(ring) * .034, SHELF + .62 + np.sin(ring) * .034, 0 * ring + z + .016], -1), .007, 5, caps=False), mat=1, sharp=80)
    ob = b.make(ao=.4, reach=.12, rays=24, origin=(side * HALF, SHELF, z))
    ob['open'] = float(np.radians(OPEN) * side)
    return ob


def stall():
    c.reset()
    wb, wh, _ = c.wood(512, ('#5a3f28', '#957047', '#bd9866'), seed=311, bands=7, cracks=.8, age=.1, wander=.6)
    wood = c.material('stall_wood', wb, c.normal_map(wh, 1.), rough=.66)
    lb, lh = lime()
    relief = c.image('stall_lime_normal', c.normal_map(lh, .4), True)
    lime_ = c.image('stall_lime_base', lb)
    white = c.material('stall_lime', lime_, relief, rough=.9)
    # The upper wall stands with its back to the sun and only gets what the terrace throws back
    shade = c.material('stall_wall', lime_, relief, rough=.9, emit_color=c.rgb('#4d453a'))
    # A coat of ochre inside the niche, warmer than the wall
    lining = c.material('niche', c.mix(lb, lb * c.rgb('#e8b872') * 1.08, .85), None, rough=.92)
    n = 256
    tb, th = np.zeros((2 * n, 2 * n, 3)), np.zeros((2 * n, 2 * n))
    for k in range(4):
        area = (slice(k // 2 * n, (k // 2 + 1) * n), slice(k % 2 * n, (k % 2 + 1) * n))
        tb[area], th[area] = painted_tile(n, k)
    tiles = c.material('stall_tiles', tb, c.normal_map(th[::2, ::2], 1.), rough=.22)
    kb, kh, _ = c.terracotta(256, CLAY, seed=321)
    clay = c.material('stall_clay', kb, c.normal_map(kh, 1.), rough=.86)
    plain = c.material('stall_plant', color=(1, 1, 1), rough=.6, double=True)
    iron = c.material('stall_iron', color=c.rgb('#4b4540'), rough=.55, metal=.6)
    pb, pn = faded()
    paint = c.material('stall_paint', pb, pn, rough=.62)

    b = Build('stall', white, tiles, wood, clay, plain, iron, shade)
    steps(b, 0)
    wall(b, 6)
    riser(b, 1)
    racks(b, 2)
    bricks(b, 3)
    roof(b, 3, 6)
    geranium(b, 3, 4, -2.1, -.36)
    hook(b, 5, 2.08, 5.30)
    niche(lining)
    b.make(ao=.68, reach=.6, floor=0, rays=40)
    shutter('niche_left', -1, paint, iron)
    shutter('niche_right', 1, paint, iron)
    for k, x in enumerate(COLUMNS):
        for name, rack in (('combo', CARDS), ('tile', TILES)):
            c.empty(f'{name}_{k}', x, rack[0], rack[1], rx=rack[2])
    c.empty('special_0', 0, SHELF + .004, (FRONT + BACK) / 2 + .06)
    c.export('stall', extras=True)


if __name__ == '__main__':
    stall()
