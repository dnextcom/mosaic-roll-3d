"""The fifteen unique dice. Each keeps six flat plates, and names in `figure` the ink that reads on them.

The first four are rounded cubes with relief. The rest are carved solids, so that they differ in outline as much as in colour.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
import sculpt as z

SIZE = 256
R = .14


def patch(s, t, soft=.03):
    """1 on the plate, 0 outside."""
    d = np.maximum(np.abs(s), np.abs(t))
    return 1 - c.smooth(.3, .3 + soft, d)


def finish(name, ink, maps, height, flat=9, round_=3, strength=1.):
    """Coarse relief in the mesh, all of it in the normal map (mesh normals stay those of the plain cube)."""
    size = maps['height'].shape[0] // 2
    m = c.material(name, maps['base'], c.atlas_normal(maps['height'], size), c.orm(maps['rough'], maps.get('metal', 0.)), emit=maps.get('emit'), strength=strength)
    ob = c.cube(name, m, flat, round_, R, height).make(colors=False)
    ob['figure'] = ink
    c.export(name, extras=True)


def invert():
    c.reset()

    def height(f, s, t, p):
        d = np.maximum(np.abs(s), np.abs(t))
        # Raised border, then a bevelled plate as on an old looking glass
        return -.018 * c.smooth(.375, .345, d) + .010 * c.smooth(.33, .30, d) - .006 * c.smooth(.012, 0, np.abs(d - .405))

    def paint(f, s, t, p):
        d = np.maximum(np.abs(s), np.abs(t))
        h = height(f, s, t, p)
        tarnish = np.clip(c.noise3(p, 4, 4, seed=1) * .5 + .5, 0, 1)
        dirt = c.smooth(.014, 0, np.abs(d - .352)) * .8 + c.smooth(.016, 0, np.abs(d - .405)) * .55 + c.smooth(.72, 1, tarnish) * .45 * (d > .33)
        scratch = c.smooth(.75, 1.1, c.noise3(p * np.array([1, 9, 1]) + p[..., ::-1] * 2, 14, 2, seed=5))
        # A faint painted sky keeps the plate readable without an environment map
        fake = c.ramp(.5 + (t + s * .55) * 1.1, (0, '#aeb0b0'), (.46, '#c4c6c6'), (.5, '#f2f2ee'), (.62, '#f4f3ee'), (.66, '#d3d9dc'), (1, '#c3ccd2'))
        base = c.mix(np.broadcast_to(c.rgb('#d8d5cd'), s.shape + (3,)), fake, c.smooth(.31, .295, d))
        base = c.mix(base, c.rgb('#3c3630'), np.clip(dirt, 0, .85))
        rough = np.where(d < .3, .05, .24) + scratch * .06 + np.clip(dirt, 0, 1) * .4
        return dict(base=base, height=h + c.noise3(p, 7, 2, seed=8) * .0012 * (d > .34), rough=rough, metal=1 - np.clip(dirt, 0, 1) * .5)
    finish('special_invert', 'dark', c.atlas(paint, SIZE, R), height)


GLASS = ['#24487a', '#8a3327', '#5b6d35', '#b98a3c', '#3c727a', '#1f3a66']


def glass():
    c.reset()

    def leads(f, s, t):
        """Distance to the nearest lead and the pane it bounds: a rose around the plate."""
        r, ang = np.maximum(np.abs(s), np.abs(t)), np.arctan2(t, s)
        k = np.floor(((ang + np.pi) / (np.pi / 4) + .5) % 8).astype(int)
        spoke = np.abs(np.sin((ang - np.pi / 8) * 4)) / 4 * np.hypot(s, t)
        inner, inside = np.abs(r - .315), r < .315
        d = np.where(inside, inner, np.minimum(inner, spoke))
        d = np.minimum(d, np.abs(np.hypot(*(np.maximum(np.abs(v) - .36, 0) for v in (s, t))) - .118))
        outer = np.hypot(*(np.maximum(np.abs(v) - .36, 0) for v in (s, t))) > .118
        return d, k, inside, outer

    def height(f, s, t, p):
        d, _, _, outer = leads(f, s, t)
        return np.where(outer, -.002, -.02 + .018 * np.sqrt(np.clip(1 - (d / .021) ** 2, 0, 1)))

    def paint(f, s, t, p):
        d, k, inside, outer = leads(f, s, t)
        lead = np.maximum(c.smooth(.021, .017, d), outer)
        order = np.array([0, 3, 1, 2, 0, 3, 1, 2]) if f % 2 else np.array([1, 2, 4, 3, 1, 2, 4, 3])
        pane = np.where(inside, 5, order[k])
        col = np.array([c.rgb(h) for h in GLASS])[pane]
        streak = c.noise3(p * np.array([1, .35, 1]), 9, 3, seed=2)
        col = col * (1 + .22 * streak + .12 * c.noise3(p, 3, 2, seed=9))[..., None]
        # Light caught inside: brighter away from the lead
        glow = c.smooth(.0, .09, d) * .5 + .5
        metal_px = c.ramp(.5 + c.noise3(p, 12, 3) * .4, (0, '#2c2c2d'), (1, '#6a6a69'))
        base = c.mix(np.clip(col * glow[..., None], 0, 1), metal_px, lead)
        emit = np.clip(col, 0, 1) ** 1.25 * (glow * (1 - lead))[..., None]
        return dict(base=base, emit=emit, height=height(f, s, t, p) + streak * .0012 * (1 - lead), rough=.06 + lead * .42, metal=lead * .75)
    finish('special_glass', 'light', c.atlas(paint, SIZE, R), height, strength=.35)


def kiln():
    c.reset()
    gen = np.random.default_rng(12)
    d = gen.normal(size=(46, 3))
    d /= np.abs(d).max(1, keepdims=True)
    seeds = d * gen.uniform(.38, .5, (46, 1))
    seeds = np.vstack([seeds[(np.abs(seeds[:, 0]) > .3) | (np.abs(seeds[:, 2]) > .3) | (seeds[:, 1] < .3)], [[0, .42, 0]]])

    def field(f, s, t, p):
        q = p + .035 * np.stack([c.noise3(p, 6, 3, seed=k) for k in (1, 2, 3)], -1)
        edge, idx = c.cells(q, seeds)
        # One large slab holds the figure
        r = np.maximum(np.maximum(np.abs(s), np.abs(t)), (np.abs(s) + np.abs(t)) / 1.72) + .035 * c.noise3(p, 7, 3, seed=7)
        return np.where(r < .345, .345 - r, np.minimum(edge, r - .345)), idx

    def height(f, s, t, p):
        edge, idx = field(f, s, t, p)
        top = patch(s, t, .02)
        rock = c.noise3(p, 7, 4, seed=11)
        step = (np.sin(idx * 12.9) * .5 + .5) * .022
        return -.05 * c.smooth(.032, .004, edge) * (1 - top) - (step + .012 * (1 - np.abs(rock))) * (1 - top)

    def paint(f, s, t, p):
        edge, idx = field(f, s, t, p)
        top = patch(s, t, .02)
        rock, grit = c.noise3(p, 7, 4, seed=11), c.noise3(p, 45, 3, .7, seed=13)
        pore = c.smooth(.55, .9, c.noise3(p, 24, 2, seed=14)) * (1 - top * .75)
        base = c.ramp(.45 + rock * .25 + grit * .22, (0, '#191716'), (.5, '#33302e'), (1, '#57524e'))
        base = base * (1 - .6 * pore)[..., None]
        width = .0105 + .007 * c.noise3(p, 5, 2, seed=15)
        core = c.smooth(width, width * .25, edge)
        halo = np.exp(-(np.maximum(edge, 0) / .022) ** 1.3)
        heat = np.clip(core * (.75 + .35 * c.noise3(p, 9, 2, seed=16)), 0, 1)
        base = c.mix(base, c.rgb('#5a1a08'), halo * .5)
        emit = c.ramp(heat, (0, '#000000'), (.25, '#8a1a04'), (.6, '#f0560e'), (1, '#ffc65a')) + (halo * .30)[..., None] * c.rgb('#c22a06')
        return dict(base=base, emit=np.clip(emit, 0, 1), height=height(f, s, t, p) + grit * .0028 - pore * .006, rough=np.clip(.86 + grit * .08, 0, 1))
    finish('special_kiln', 'light', c.atlas(paint, SIZE, R), height, flat=11, strength=1.6)


def mult():
    c.reset()
    n = 24

    def ray(s, t, f):
        r, ang = np.hypot(s, t), np.arctan2(t, s)
        k = (ang / (2 * np.pi) * n) % 1
        w = np.abs(k - .5) * 2
        long = np.floor(ang / (2 * np.pi) * n) % 2 == 0
        return r, w, long

    def height(f, s, t, p):
        r, w, long = ray(s, t, f)
        m = np.maximum(np.abs(s), np.abs(t))
        disc = c.smooth(.318, .304, m)
        groove = c.smooth(.012, .004, np.abs(m - .328))
        ridge = (1 - w) * np.where(long, 1, .6)
        # Rays sharpen and sink towards the edges
        rays = np.where(m > .328, ridge, 0)
        return -.034 + .034 * np.maximum(disc, rays * .95) - .02 * groove

    def paint(f, s, t, p):
        h = height(f, s, t, p)
        wear = c.noise3(p, 6, 4, seed=2)
        leaf = c.noise3(p, 30, 3, .7, seed=4)
        low = c.smooth(-.012, -.034, h)
        base = c.ramp(.55 + wear * .22 + leaf * .14, (0, '#a9772a'), (.5, '#d6a748'), (1, '#f0cf7c'))
        base = c.mix(base, c.rgb('#5a2a16'), low * .82)
        # Red bole shows where the leaf rubbed off
        rub = c.smooth(.72, 1.0, wear + leaf * .35) * (1 - patch(s, t))
        base = c.mix(base, c.rgb('#8a3d22'), rub * .7)
        return dict(base=base, height=h + leaf * .0009, rough=.27 + low * .3 + rub * .3 + leaf * .04, metal=np.clip(.92 - low * .55 - rub * .7, 0, 1))
    finish('special_mult', 'dark', c.atlas(paint, SIZE, R), height, flat=11)


def steps():
    def shape(p):
        a = np.sort(np.abs(p), -1)[..., ::-1]
        wear = c.noise3(p, 8, 2, seed=3)
        r = .008 + .024 * c.smooth(.1, .9, wear)
        d = np.minimum(z.box(a, (.5, .32, .32), r), z.box(a, (.44, .38, .38), r))
        # Soft beds weather back a little further than hard ones
        bed = c.noise3(p * [.5, 1, .5], 11, 2, seed=5)
        return d + (.008 * c.smooth(0, .8, bed) + .005 * c.smooth(-.2, .9, wear)) * c.smooth(.31, .335, z.beyond(p))

    def paint(q):
        bed = c.noise3(q.p * [.35, 1, .35] + .01 * c.noise3(q.p, 5, 2, seed=6)[..., None], 10, 3, seed=5)
        big, grit = c.noise3(q.p, 3, 3, seed=7), c.noise3(q.p, 60, 2, .7, seed=8)
        pore = c.smooth(.7, 1.05, c.noise3(q.p, 26, 2, seed=9)) * (1 - .7 * q.plate)
        base = c.ramp(.52 + bed * .24 * (1 - .4 * q.plate) + big * .14 + grit * .09, (0, '#9c7040'), (.45, '#c39a64'), (.75, '#d6b482'), (1, '#e8d2a8'))
        base = c.mix(base, c.rgb('#eedab4'), q.worn * .6)
        base = c.mix(base, c.rgb('#6d4a2b'), np.clip(q.deep * .8 + pore * .5, 0, 1))
        return dict(base=base, rough=.88 + grit * .06, height=grit * .0014 - pore * .005 + bed * .0015)
    z.carve('special_steps', shape, paint, 'dark')


def bud():
    gen = np.random.default_rng(8)
    reach, wide, slant = gen.uniform(.485, .53, (3, 8)), gen.uniform(.082, .108, (3, 8)), gen.uniform(-.2, .2, (3, 8))
    R = .19

    def leaves(p):
        """Distance to the two leaves lying along every edge, with the place on the leaf: along its length and across."""
        a = np.abs(p)
        bits = (p > 0).astype(int)
        sign = bits[..., 0] * 4 + bits[..., 1] * 2 + bits[..., 2]
        best, along, across = np.full(p.shape[:-1], 9.), np.zeros(p.shape[:-1]), np.zeros(p.shape[:-1])
        for k in range(3):
            u, x, y = a[..., k], a[..., (k + 1) % 3] - .5 + R, a[..., (k + 2) % 3] - .5 + R
            # Unrolls the rounded edge: v runs around it, w away from it
            corner = (x > 0) & (y > 0)
            v = np.where(corner, R * (np.arctan2(y, x) - np.pi / 4), np.where(x > y, -R * np.pi / 4 + np.minimum(y, 0), R * np.pi / 4 - np.minimum(x, 0)))
            w = np.where(corner, np.hypot(x, y), np.maximum(x, y)) - R
            v = v - slant[k][sign] * (u - .2)
            far = (u - .015) / (reach[k][sign] - .015)
            f = np.clip(far, 0, 1)
            half = wide[k][sign] * 3.16 * f ** .7 * (1 - f)
            e = np.abs(v) / np.maximum(half, 1e-3)
            top = .014 + .022 * f + .013 * (1 - np.minimum(e, 1.5) ** 2) - .008 * np.exp(-(v / .009) ** 2)
            # Rooted in the glaze, free only at the tip
            d = np.maximum(np.maximum(w - top, top - c.lerp(.075, .03, c.smooth(.62, .85, f)) - w), (np.abs(v) - half) * .8)
            d = np.where(far < 0, np.maximum(d, -far * .5), np.where(far > 1, np.maximum(d, (far - 1) * .5), d))
            near = d < best
            best, along, across = np.where(near, d, best), np.where(near, f, along), np.where(near, v / np.maximum(half, 1e-3), across)
        return best, along, across

    def shape(p):
        d = z.box(p, .5, R) + .006 * c.noise3(p, 5, 2, seed=2) * c.smooth(.31, .36, z.beyond(p))
        return z.union(d, leaves(p)[0], .008)

    def paint(q):
        d, along, across = leaves(q.p)
        leaf = c.smooth(.009, .003, d) * (q.rim > .3)
        flow, fine = c.noise3(q.p, 5, 3, seed=3), c.noise3(q.p, 22, 2, seed=4)
        body = c.ramp(.5 + flow * .3 - q.deep * .3 + q.worn * .3, (0, '#26321c'), (.5, '#455730'), (1, '#75884f'))
        vein = c.smooth(.8, 1, np.abs(np.sin((along - np.abs(across) * .16) * 24))) * .45 + np.exp(-(across / .09) ** 2)
        green = c.ramp(.42 + flow * .22 + along * .3 + fine * .1, (0, '#7b9250'), (.5, '#a9b672'), (1, '#dadba8'))
        green = c.mix(green, c.rgb('#56693a'), np.clip(vein, 0, 1) * .5)
        # Celadon breaks to the colour of the clay along the thin margins
        green = c.mix(green, c.rgb('#e6dfb8'), c.smooth(.74, 1., np.abs(across)) * .65)
        return dict(base=c.mix(body, green, leaf), rough=.17 + leaf * .12 + fine * .02, height=flow * .002 - vein * leaf * .002)
    z.carve('special_bud', shape, paint, 'light', quality=87)


def matrix():
    PITCH = .11

    def groove(t, h, deep, half):
        """Distance to the engraved rows, V cuts along the lines of constant t."""
        m = np.abs((t + PITCH / 2) % PITCH - PITCH / 2)
        return np.where(np.abs(t) < .47, (m * deep - half * (h - .5 + deep)) / np.hypot(deep, half), .1)

    def shape(p):
        a = np.abs(p)
        d = z.box(p, .5, .010 + .012 * c.smooth(.2, .9, c.noise3(p, 9, 2, seed=2)))
        # Slate splits in sheets: a few flakes have come off the outline
        d = d + .013 * c.smooth(.42, .56, c.noise3(p * [1, 2.6, 1], 4.5, 2, seed=4)) * c.smooth(.34, .40, z.beyond(p))
        d = z.cut(d, groove(p[..., 2], a[..., 1], .022, .0135))
        d = z.cut(d, groove(p[..., 1], np.maximum(a[..., 0], a[..., 2]), .022, .0135))
        # Nicked deeper where the rows meet the outline
        d = z.cut(d, np.maximum(groove(p[..., 2], a[..., 1], .055, .017), .462 - a[..., 0]))
        return z.plates(d, p, .5, .31, .006)

    def paint(q):
        cloud, fine = c.noise3(q.p, 3.5, 4, seed=5), c.noise3(q.p * [1, 5, 1], 20, 4, .6, seed=6)
        base = c.ramp(.46 + cloud * .24 + fine * (.20 - .13 * q.plate), (0, '#2a2f35'), (.5, '#424a53'), (1, '#6b757d'))
        base = c.mix(base, c.rgb('#a2abae'), q.worn * .45)
        m = np.abs((q.t + PITCH / 2) % PITCH - PITCH / 2)
        chalk = c.smooth(.0125, .0075, m) * (q.rim > .312) * (np.abs(q.t) < .47) * (.6 + .4 * c.smooth(-.9, .2, c.noise3(q.p, 14, 2, seed=7)))
        # Chalk left in the cuts stays pale even in their shade
        base = c.mix(base, c.rgb('#e2e5dd') / np.maximum(q.light, .45)[..., None] ** .8, chalk * .92)
        return dict(base=base, rough=.62 - .2 * q.plate + fine * .05 + chalk * .3, height=(fine * .0026 + cloud * .002) * (1 - .75 * q.plate))
    z.carve('special_matrix', shape, paint, 'light')


def twin():
    # Fingers of glaze that ran along the edges of the other half: place across the edge, half width, length
    RUNS = [(-.015, .115, .57), (.135, .055, .33)]

    def half(p, side):
        return z.box(p - [side * .25, 0, 0], (.25, .5, .5), .1) + .006 * c.noise3(p + side, 4, 2, seed=2) * c.smooth(.31, .37, z.beyond(p))

    def shape(p):
        return z.plates(z.union(half(p, -1), half(p, 1), .03), p, .5, .31, .014)

    def border(p):
        """How far a point is into the right glaze, following the surface around both ends."""
        x, y, w = p[..., 0], np.abs(p[..., 1]), np.abs(p[..., 2])
        along = x + np.sign(x) * (.5 - np.maximum(y, w)) * (np.abs(x) > .4)
        across = w - y + .035 * c.noise3(p, 3, 2, seed=7)
        reach = np.max([size * np.clip(1 - np.abs((across - at) / wide) ** 2.6, 0, 1) ** .5 for at, wide, size in RUNS], 0)
        edge = np.sign(p[..., 1] * p[..., 2])
        out = along - reach * edge - .014 * c.noise3(p * [0, 1, 1], 9, 3, seed=5)
        # The runs gather in a pool when they turn the corner
        pool = .215 * c.smooth(.30, .5, np.abs(x)) - np.hypot(y - .47, w - .47) - .012 * c.noise3(p, 6, 2, seed=8)
        return np.where(edge * x > 0, np.where(edge > 0, np.minimum(out, -pool), np.maximum(out, pool)), out)

    def paint(q):
        flow, streak = c.noise3(q.p, 4, 3, seed=3), c.noise3(q.p * [1, .3, 1], 13, 3, seed=6)
        speck = c.smooth(.95, 1.2, c.noise3(q.p, 34, 2, seed=4)) * (1 - .65 * q.plate)
        seam = border(q.p)
        t = .45 + (flow * .24 + streak * .12) * (1 - .55 * q.plate) - q.deep * .3 + q.worn * .45
        a = c.ramp(t, (0, '#2a504f'), (.5, '#477872'), (.85, '#8db3a4'), (1, '#cdbd96'))
        b = c.ramp(t, (0, '#2d1d28'), (.5, '#54394a'), (.85, '#8a687a'), (1, '#c09d8a'))
        base = c.mix(c.mix(a, b, c.smooth(-.003, .003, seam)), c.rgb('#2a1b16'), speck * .5)
        base = c.mix(base, c.rgb('#d6bd94'), np.exp(-(seam / .006) ** 2) * .55)
        return dict(base=base, rough=.17 + speck * .2, height=flow * .002 + .0022 * np.exp(-(seam / .014) ** 2) * (1 - .7 * q.plate))
    z.carve('special_twin', shape, paint, 'light', quality=87)


def compass():
    def rose(s, t):
        """Inlaid brass around a round dial: distance inside it, and which half of each point catches the light."""
        r, S, T = np.hypot(s, t), np.abs(s), np.abs(t)
        long, cross = np.maximum(S, T), np.minimum(S, T)
        cardinal = .145 * (1 - (long - .3) / .195) - cross
        between = .062 * (1 - ((S + T) / 2 ** .5 - .3) / .33) - np.abs(S - T) / 2 ** .5
        ring = .016 - np.abs(r - .355)
        points = np.where(r > .355, np.maximum(cardinal, between), -1)
        return np.maximum(points, ring), np.sin(np.arctan2(t, s) * 8) > 0, ring > 0

    def shape(p):
        return z.box(p, .5, .085)

    def paint(q):
        d, bright, ring = rose(q.s, q.t)
        brass = c.smooth(-.0025, .0025, d)
        flow, fine = c.noise3(q.p, 4, 3, seed=3), c.noise3(q.p, 40, 2, .6, seed=4)
        navy = c.ramp(.45 + flow * .25 - q.deep * .3 + q.worn * .35, (0, '#161c33'), (.5, '#242e4b'), (1, '#506587'))
        gold = c.ramp(.6 + flow * .2 + fine * .12, (0, '#a06f35'), (.6, '#dcab62'), (1, '#f2d495'))
        gold = np.where((bright | ring)[..., None], gold, gold * .5)
        line = np.exp(-(d / .004) ** 2)
        base = c.mix(c.mix(navy, gold, brass), c.rgb('#0b0e1c'), line * .7)
        return dict(base=base, rough=.14 + brass * .18 + fine * .03, metal=brass * .8, height=flow * .0015 * (1 - brass) - line * .0014)
    z.carve('special_compass', shape, paint, 'light', quality=87)


def bridge():
    SPRING, INNER, OUTER, SILL, N = .055, .3, .41, -.415, 9

    def arch(p):
        """Archway upright under the figure: distance out of the opening, and the ring of voussoirs with its jambs."""
        s, t, h, f = z.side(p)
        # The game writes on this side upside down
        s, t = np.where(f == 5, -s, s), np.where(f == 5, -t, t)
        out = np.where(t > SPRING, np.hypot(s, t - SPRING), np.abs(s))
        return s, t, h, f, np.maximum(out - INNER, SILL - t), out

    def stones(p):
        """Distance to the nearest joint, a number for every stone, and whether it belongs to the arch."""
        s, t, h, f, gap, out = arch(p)
        k = np.where(t > SPRING, np.arctan2(t - SPRING, s) / np.pi * N, 0)
        course = (SPRING - t) / .118
        ring = (out < OUTER) & (gap > 0) & (t > SILL)
        cut = np.where(t > SPRING, np.abs(k - np.round(k)) / N * np.pi * out, np.abs(course - np.round(course)) * .118)
        row = np.floor((t + .5) / .152)
        shift = np.where(row % 2, .0, .11)
        x = (np.abs(s) + shift) / .22
        wall = np.minimum(np.abs((t + .5) / .152 - np.round((t + .5) / .152)) * .152, np.abs(x - np.round(x)) * .22)
        joint = np.where(ring, np.minimum(cut, np.abs(out - OUTER)), np.minimum(wall, np.abs(out - OUTER)))
        number = np.where(t > SPRING, np.floor(k) + 2, np.where(s > 0, -np.floor(course) - 1 + 2, N + 2 + np.floor(course)))
        idx = np.where(ring, 200 + number, row * 11 + np.floor(x) * 3 + (s > 0) * 5).astype(int)
        return joint, idx, ring, number.astype(int) % 2 == 0

    def shape(p):
        s, t, h, f, gap, out = arch(p)
        joint, idx, ring, _ = stones(p)
        top, free = c.smooth(.40, .46, h), c.smooth(.33, .35, z.beyond(p))
        lift = np.where(ring, .0, .012 + .006 * np.sin(idx * 7.3 + f * 2.1)) + .016 * c.smooth(.013, .004, joint) + .005 * c.noise3(p, 9, 2, seed=2)
        # Barely sunk, so that the corners of the arch may enter the flat plate
        return z.box(p, .5, .022) + top * (lift * free + .008 * c.smooth(.004, -.004, gap))

    def paint(q):
        s, t, h, f, gap, out = arch(q.p)
        joint, idx, ring, odd = stones(q.p)
        tone = np.sin(idx * 12.9898 + f * 4.1) * .5 + .5
        big, grit = c.noise3(q.p, 6, 4, seed=3), c.noise3(q.p, 50, 2, .7, seed=4)
        pore = c.smooth(.75, 1.1, c.noise3(q.p, 22, 2, seed=5))
        wall = c.ramp(.3 + tone * .35 + big * .2 + grit * .1, (0, '#8f8268'), (.5, '#b5a88b'), (1, '#d3c8ae'))
        pale = c.ramp(.45 + tone * .2 + big * .2 + grit * .1, (0, '#b3a588'), (.5, '#d8ccb0'), (1, '#eee5cf'))
        brick = c.ramp(.4 + tone * .3 + big * .2 + grit * .1, (0, '#6b4032'), (.5, '#955c47'), (1, '#b98268'))
        base = np.where(ring[..., None], np.where(odd[..., None], brick, pale), wall)
        base = c.mix(base, c.rgb('#6a5c48'), np.clip(c.smooth(.009, .003, joint) * .8 + pore * .35 + q.deep * .3, 0, .9))
        base = c.mix(base, c.rgb('#ece4d0'), q.worn * .35)
        # Shade under the vault, darkest at the crown
        inside = c.smooth(.003, -.003, gap)
        brow = np.exp(gap * 14) * c.smooth(-.3, .2, t)
        shade = c.ramp(.62 - t * .7 - brow * .45 + big * .12 + grit * .05, (0, '#1c1512'), (.5, '#362b25'), (1, '#54463b'))
        base = c.mix(base, shade, inside)
        return dict(base=base, rough=.88 + grit * .05, height=(grit * .0014 + big * .002) * (1 - inside * .7) - pore * .003 * (1 - inside))
    z.carve('special_bridge', shape, paint, 'light')


def imprint():
    gen = np.random.default_rng(5)
    # Drops of wax gathered along the edges, squeezed out when the seal came down
    drops = []
    for k in range(3):
        for a in (-1, 1):
            for b in (-1, 1):
                for u in (-.22, 0, .22):
                    at, stretch = np.zeros(3), np.ones(3)
                    at[k] = u + gen.uniform(-.05, .05)
                    at[(k + 1) % 3], at[(k + 2) % 3] = a * gen.uniform(.355, .385), b * gen.uniform(.355, .385)
                    stretch[k] = gen.uniform(.6, .9)
                    drops.append((at, stretch, gen.uniform(.122, .142)))
    for corner in np.array(np.meshgrid([-1, 1], [-1, 1], [-1, 1])).reshape(3, -1).T:
        drops.append((corner * gen.uniform(.335, .36, 3), np.ones(3), gen.uniform(.135, .15)))

    def seal(p):
        """Distance from the centre of the stamp on each side, a square with round corners, and the height over it."""
        s, t, h, f = z.side(p)
        return (np.abs(s) ** 6 + np.abs(t) ** 6) ** (1 / 6), h

    def shape(p):
        m, h = seal(p)
        d = z.box(p, .47, .1)
        for at, stretch, r in drops:
            d = z.union(d, np.linalg.norm((p - at) * stretch, axis=-1) - r, .022)
        d = z.plates(d, p, .488, .34, .01)
        return np.where(m < .36, z.cut(d, np.maximum(m - .345, .488 - h), .006), d)

    def paint(q):
        m, h = seal(q.p)
        flow, fine = c.noise3(q.p, 3, 3, seed=5), c.noise3(q.p, 26, 2, seed=6)
        swirl = c.noise3(q.p + .12 * c.noise3(q.p, 4, 2, seed=7)[..., None], 6, 3, seed=8)
        # Two raised lines, the border of the stamp
        line = np.sqrt(np.clip(1 - ((m - .328) / .008) ** 2, 0, 1)) + .6 * np.sqrt(np.clip(1 - ((m - .311) / .004) ** 2, 0, 1))
        t = .47 + flow * .14 + swirl * .1 - q.deep * .4 + q.worn * .3 + line * .14
        base = c.ramp(t, (0, '#451616'), (.5, '#84302b'), (.8, '#a5483d'), (1, '#c97a66'))
        return dict(base=base, rough=.3 + fine * .03 + flow * .05, height=fine * .0006 + line * .005)
    z.carve('special_imprint', shape, paint, 'light', quality=87)


def colossus():
    def studs(p):
        a = np.sort(np.abs(p), -1)[..., ::-1]
        e = .4175
        d = np.minimum(np.linalg.norm(a - [e, e, .0], axis=-1), np.linalg.norm(a - [e, e, .215], axis=-1)) - .036
        return np.minimum(d, np.linalg.norm(a - [.385, .385, .385], axis=-1) - .046)

    def shape(p):
        a = np.sort(np.abs(p), -1)[..., ::-1]
        d = z.box(p, .487, .006)
        d = z.cut(d, -(a[..., 0] + a[..., 1] - .845) / 2 ** .5, .012)
        d = z.cut(d, -(a.sum(-1) - 1.175) / 3 ** .5, .012)
        d = d + .003 * c.noise3(p, 6, 2, seed=2)
        return z.plates(np.minimum(d, studs(p)), p, .5, .312, .008)

    def paint(q):
        big, fine = c.noise3(q.p, 4, 4, seed=3), c.noise3(q.p, 34, 3, .6, seed=4)
        pit = c.smooth(.75, 1.05, c.noise3(q.p, 20, 2, seed=5)) * (1 - .7 * q.plate)
        base = c.ramp(.42 + big * .22 + fine * .12, (0, '#3c2718'), (.5, '#6f4a2c'), (1, '#b4814c'))
        base = c.mix(base, c.rgb('#e0b479'), q.worn * .75)
        # Verdigris has taken the bevels; the plates and the worn arrises keep the metal
        run = c.noise3(q.p, 7, 4, .6, seed=6) * c.smooth(.305, .33, q.rim)
        green = np.clip(c.smooth(-.38, .22, q.deep + big * .2 + run * .75 + fine * .15) + pit * .3, 0, 1) * (1 - q.worn * .85) * (1 - .9 * q.plate)
        base = c.mix(base, c.ramp(.5 + fine * .3 + run * .3, (0, '#345a52'), (.5, '#5d897b'), (1, '#9fbfae')), green * .9)
        return dict(base=base, rough=.38 + green * .45 + fine * .05 - q.worn * .1, metal=np.clip(.9 - green * .9, 0, 1), height=fine * .0012 - pit * .003 + big * .001)
    z.carve('special_colossus', shape, paint, 'light')


def pick():
    gen = np.random.default_rng(21)
    bites = []
    for k in range(3):
        for a in (-1, 1):
            for b in (-1, 1):
                for u in np.linspace(-.33, .33, 3) + gen.uniform(-.12, .12, 3):
                    at, out = np.zeros(3), np.zeros(3)
                    at[k], at[(k + 1) % 3], at[(k + 2) % 3] = u, a / 2, b / 2
                    out[(k + 1) % 3], out[(k + 2) % 3] = a, b
                    out = out / 2 ** .5 + gen.normal(size=3) * .2
                    r = gen.uniform(.1, .26)
                    bites.append((at + out / np.linalg.norm(out) * (r - gen.uniform(.0, .1)), r))
    for corner in np.array(np.meshgrid([-1, 1], [-1, 1], [-1, 1])).reshape(3, -1).T:
        out = corner / 3 ** .5 + gen.normal(size=3) * .25
        r = gen.uniform(.16, .32)
        bites.append((corner * .5 + out / np.linalg.norm(out) * (r - gen.uniform(.09, .19)), r))
    # Where the hammer fell
    blows = gen.uniform(-.5, .5, (230, 3))
    side = gen.integers(0, 6, 230)
    blows[np.arange(230), side // 2] = np.where(side % 2, -.5, .5)

    def chips(p):
        return np.min([np.linalg.norm(p - at, axis=-1) - r for at, r in bites], 0)

    def shape(p):
        d = z.box(p, .5, .02) + .006 * (1 + c.noise3(p, 6, 2, seed=2)) * c.smooth(.31, .36, z.beyond(p))
        return z.plates(z.cut(d, chips(p) + .005 * c.noise3(p, 13, 3, .6, seed=3)), p, .5, .308, .01)

    def paint(q):
        chip = c.smooth(.007, .001, chips(q.p)) * (q.rim > .305)
        big, fine = c.noise3(q.p, 5, 4, seed=4), c.noise3(q.p, 44, 3, .7, seed=5)
        near = np.sqrt(np.min([((q.p - at) ** 2).sum(-1) for at in blows], 0))
        dent = np.minimum(near, .075) ** 2 / .4 * (1 - .75 * q.plate)
        base = c.ramp(.42 + big * .2 + fine * .1 + c.smooth(.02, .07, near) * .16 * (1 - .75 * q.plate), (0, '#3b3632'), (.5, '#665f58'), (1, '#978d82'))
        steel = c.ramp(.5 + fine * .3 + big * .1, (0, '#8b857c'), (.5, '#bbb4a9'), (1, '#e4ddd1'))
        rust = c.smooth(.45, 1.1, big + fine * .4 + q.deep * .5) * (1 - chip)
        base = c.mix(base, c.ramp(.5 + fine * .3, (0, '#4f2c1a'), (1, '#8d5434')), rust * .7 * (1 - .5 * q.plate))
        base = c.mix(base, steel, chip)
        base = c.mix(base, c.rgb('#d6cec1'), q.worn * .5)
        return dict(base=base, rough=.48 - chip * .1 + rust * .3 + fine * .06, metal=np.clip(.8 - rust * .7, 0, 1), height=dent * (1 - chip) + fine * .0012 * (1 + chip * 1.5))
    z.carve('special_pick', shape, paint, 'light')


def merchant():
    COINS = [(.386, .386, .1, .506), (.232, .405, .078, .498)]  # place, radius and height of the pair sewn at each corner

    def coins(p):
        """Distance to the coins, and the polar place on the nearest one."""
        s, t, h, f = z.side(p)
        best, rr, aa = np.full(s.shape, 9.), np.ones(s.shape), np.zeros(s.shape)
        for q in range(4):
            x, y = (s, t, -s, -t)[q], (t, -s, -t, s)[q]
            for cx, cy, r, top in COINS:
                rad = np.hypot(x - cx, y - cy)
                rise = np.where(rad > r * .8, 0, -.006)
                d = np.maximum(np.maximum(rad - r, h - top - rise), (rad - r + h - top + .008) / 2 ** .5)
                near = np.maximum(d, top - .03 - h) < best
                best = np.where(near, np.maximum(d, top - .03 - h), best)
                rr, aa = np.where(near, rad / r, rr), np.where(near, np.arctan2(y - cy, x - cx) + q, aa)
        return best, rr, aa

    def shape(p):
        d = z.box(p, .49, .13) + .006 * c.noise3(p, 5, 2, seed=2) * c.smooth(.32, .37, z.beyond(p))
        return np.minimum(z.plates(d, p, .496, .318, .014, .01), coins(p)[0])

    def paint(q):
        d, rr, aa = coins(q.p)
        coin = c.smooth(.004, .001, d) * (q.rim > .28)
        big, grain = c.noise3(q.p, 4, 4, seed=3), c.noise3(q.p, 42, 2, .6, seed=4)
        crease = c.smooth(.10, .01, np.abs(c.noise3(q.p, 8, 2, seed=5))) * (1 - .65 * q.plate)
        hide = c.ramp(.45 + big * .24 + grain * .08, (0, '#4b2a17'), (.5, '#7f4e2b'), (1, '#b27f4e'))
        hide = np.where((q.rim < .318)[..., None], hide * .68, hide)
        hide = c.mix(hide, c.rgb('#c6965f'), q.worn * .5)
        hide = c.mix(hide, c.rgb('#2c170d'), np.clip(crease * .3 + q.deep * .5, 0, 1))
        along = np.where(np.abs(q.s) > np.abs(q.t), q.t, q.s)
        stitch = c.smooth(.0065, .004, np.abs(q.rim - .303)) * (np.abs((along * 26) % 1 - .5) < .33)
        hide = c.mix(hide, c.rgb('#d8c49c'), stitch * .9)
        star = rr / np.maximum(np.abs(np.sin(aa * 4)) ** .5, .55)
        gold = c.ramp(.55 + big * .2 + grain * .1 + c.smooth(.62, .5, star) * .12, (0, '#96682f'), (.6, '#d6a357'), (1, '#f2cf8d'))
        gold = c.mix(gold, c.rgb('#5a3a1a'), np.clip(c.smooth(.06, .0, np.abs(rr - .8)) + c.smooth(.10, 0, np.abs(star - .56)), 0, 1) * .5)
        return dict(base=c.mix(hide, gold, coin), rough=.55 - coin * .22 + grain * .05 - q.worn * .1, metal=coin * .8,
                    height=(1 - coin) * (grain * .0012 - crease * .002 + stitch * .003) + coin * c.smooth(.62, .5, star) * .003)
    z.carve('special_merchant', shape, paint, 'light', tris=3440)


def brush():
    TONES = ['#2d4c86', '#c4953f', '#9a4a33', '#2f6050']  # cobalt, saffron, clay, emerald

    def shape(p):
        return z.box(p, .5, .13) + .006 * c.noise3(p, 4, 2, seed=2) * c.smooth(.31, .37, z.beyond(p))

    def paint(q):
        flow, fine = c.noise3(q.p, 3, 3, seed=3), c.noise3(q.p, 24, 2, seed=4)
        base = c.ramp(.6 + flow * .22 + q.worn * .1 - q.deep * .3, (0, '#cbc0aa'), (.5, '#e6dfcd'), (1, '#f6f1e4'))
        body = flow * .0018
        for i, (tone, turn) in enumerate(zip(TONES, (0, 90, 180, 270))):
            a = np.radians(turn)
            x, y = q.s * np.cos(a) + q.t * np.sin(a), -q.s * np.sin(a) + q.t * np.cos(a)
            wild = np.sin(q.f * 2.4 + i * 1.7)
            # One loaded stroke per side: round where the brush lands, dry and split where it leaves
            off = x - .402 - .03 * wild * y - .016 * np.sin(y * 5 + i + q.f) - .010 * c.noise3(q.p, 5, 2, seed=20 + i)
            hair = c.noise3(np.stack([off * 64, y * 2.0, i * 3.7 + q.f * 1.3 + 0 * off], -1), 1, 3, .75, seed=30 + i)
            half = .058 + .008 * np.sin(y * 7 + i * 2)
            dry = c.smooth(-.12, .40, y)
            mask = c.smooth(half, half - .009, np.abs(off) + .012 * hair) * c.smooth(-.46, -.435, y + .05 * (off / .06) ** 2) * c.smooth(.47, .38, y + .08 * hair)
            mask = mask * c.smooth(dry * 1.5 - 1.05, dry * 1.5 - .75, hair + .25)
            # Pigment gathers along the borders of the stroke and thins in the middle
            wet = c.smooth(half - .022, half - .008, np.abs(off)) * (1 - dry * .6)
            col = c.mix(c.rgb(tone) * (1 + .20 * hair)[..., None], c.rgb(tone) * .62, wet * .7)
            base = c.mix(base, np.clip(col, 0, 1), mask * np.clip(.86 + .12 * hair, 0, .96))
            body = body + mask * (.002 + .0014 * hair)
        return dict(base=base, rough=.17 + fine * .02, height=body)
    z.carve('special_brush', shape, paint, 'dark', quality=87)


if __name__ == '__main__':
    models = (invert, glass, kiln, mult, steps, bud, matrix, twin, compass, bridge, imprint, colossus, pick, merchant, brush)
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for f in models:
        if not wanted or f.__name__ in wanted:
            f()
