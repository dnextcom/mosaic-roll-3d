"""lock and level_0 to level_5: small things of the start menu, next to the bags."""
import os
import sys
from types import SimpleNamespace

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
from common import Build, move, turn

TAU = 2 * np.pi


# ---------- padlock ----------

def shield(n=28):
    """Outline of the padlock, flat shoulders and round belly, counter-clockwise."""
    t = np.arange(n) / n * TAU + TAU / n / 2
    x, y = np.cos(t), np.sin(t)
    return np.stack([.205 * np.sign(x) * np.abs(x) ** .72, -.108 + np.where(y > 0, .165, .192) * np.sign(y) * np.abs(y) ** np.where(y > 0, .62, .92)], -1)


def lock():
    c.reset()
    n = 256
    yy, xx = 1 - (np.mgrid[0:n, 0:n][0] + .5) / n, (np.mgrid[0:n, 0:n][1] + .5) / n
    # The front of the body fills the texture: half a unit wide, centred on it
    x, y = (xx - .5) * .5, (yy - .5) * .5
    big, scratch = c.tile_noise(n, 3, 5, .6, 501), c.tile_noise(n, 24, 3, .7, 502, (1, 5)) * .6 + c.tile_noise(n, 24, 3, .7, 503, (6, 1)) * .4
    r = np.hypot(x, y - .012)
    hole = np.minimum(np.hypot(x, y - .030) - .019, np.maximum(np.abs(x) - .0095 - .10 * np.maximum(.030 - y, 0) * .55, np.maximum(y - .030, -.040 - y)))
    groove = c.smooth(.0045, .0015, np.abs(r - .092)) + c.smooth(.004, .0015, np.abs(r - .106)) * .7
    ticks = c.smooth(.004, .002, np.abs(r - .099) - .004) * (np.abs((np.arctan2(y - .012, x) / TAU * 28) % 1 - .5) < .16)
    dull = np.clip(c.smooth(-.1, 1.1, big + scratch * .3) * .8 + groove * .5 + ticks * .5, 0, 1)
    base = c.mix(c.ramp(.58 + big * .2 + scratch * .16, (0, '#85602f'), (.5, '#bd9150'), (1, '#e9cb90')), c.rgb('#4b3d28'), dull * .62)
    base = c.mix(base, c.rgb('#0c0907'), c.smooth(.0015, -.0015, hole))
    height = scratch * .0007 + big * .002 - (groove + ticks) * .003 - c.smooth(.002, -.006, hole) * .02
    brass = c.material('brass', base, c.normal_map(height / .5, 1.), c.orm(np.clip(.36 + dull * .25 + scratch * .05 + (hole < 0) * .5, 0, 1), np.clip(.85 - dull * .5, 0, 1) * (hole > 0)))
    ib, ih, ir, im = c.iron(128, seed=511, rust=.35)
    iron = c.material('iron', ib, c.normal_map(ih, 1.), c.orm(ir * .9, im))
    b = Build('lock', brass, iron)

    o, mid = shield(), np.array([0, -.108])
    rings = [(.90, -.070), (1, -.054), (1, .054), (.955, .070), (.885, .070), (.85, .061)]
    m = len(o)
    verts = np.concatenate([np.column_stack([(o - mid) * k + mid, np.full(m, z)]) for k, z in rings])
    faces = c.grid_faces(m, len(rings) - 1, True) + [tuple(range((len(rings) - 1) * m, len(rings) * m)), tuple(range(m))[::-1]]
    tints = np.repeat([.6, .95, 1, 1, .8, .62], m)
    # Seen from the front; along the sides the depth shifts the texture, so that it does not smear
    uv = (verts[:, :2] - mid) / .5 + .5
    shift = verts[:, 2:] * [.3, 0]
    uvs = [uv[list(f)] + shift[list(f)] * (k < 5 * m) for k, f in enumerate(faces)]
    b.add((verts, faces, uvs), sharp=38, bias=2, tints=np.outer(tints, [1, .98, .94]))
    # Bow of forged iron, a little askew after years of use
    a = np.linspace(0, np.pi, 11)
    path = [(-.118, .02), (-.118, .10)] + [(-np.cos(t) * .118, .150 + np.sin(t) * .117) for t in a] + [(.118, .10), (.118, .02)]
    b.add(c.tube(np.column_stack([np.array(path), np.linspace(-.004, .004, len(path))]), .033, 8, (2, .5), False), mat=1, sharp=60)
    for s in (-1, 1):
        b.add(c.lathe([(.046, -.008), (.050, .004), (.044, .016), (.034, .018)], 10, (1, 2)), move(s * .118, .052, 0), sharp=40, tint=.8)
    for s, t in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        verts, faces, uvs = c.lathe([(.016, 0), (.012, .008), (0, .011)], 6, (.2, 1))
        b.add((verts, faces, uvs), move(s * (.135 if t > 0 else .105), -.108 + (.105 if t > 0 else -.115), .060) @ turn('X', 90), mat=1, sharp=60, tint=1.)
    b.make(ao=.8, reach=.12)
    c.export('lock')


# ---------- medallions ----------

# Section of every medallion: a plump rim, a channel, and the flat field for the figure
PROFILE = [(.382, 0), (.399, .014), (.400, .080), (.393, .101), (.377, .1145), (.360, .1145), (.345, .106), (.333, .095), (.318, .0925), (.304, .0975), (.290, .1), (0, .1)]
SPAN = .84  # width of the texture


def disc_texels(n=256):
    x, y = np.meshgrid(((np.arange(n) + .5) / n - .5) * SPAN, (.5 - (np.arange(n) + .5) / n) * SPAN)
    return x, y, np.hypot(x, y), np.arctan2(y, x)


def relief(r, a):
    """Shared by the six: soft lobes on the rim and a thread of pearls in the channel."""
    lobes = np.abs(np.cos(a * 12)) ** .55 * c.smooth(.347, .362, r)
    k = (a / TAU * 48) % 1 - .5
    pearl = np.sqrt(np.clip(1 - (k * TAU / 48 * r / .0125) ** 2 - ((r - .321) / .0125) ** 2, 0, 1))
    return lobes, pearl


def medallion(name, ink, paint):
    """paint(q) returns base, rough and optionally metal, emit and height on top of the shared relief.

    q holds the texels: x, y, r and a around the centre, p for noise, `field` (1 on the flat middle), `low` and `high`.
    """
    c.reset()
    x, y, r, a = disc_texels()
    lobes, pearl = relief(r, a)
    p = np.stack([x, 0 * x, y], -1)
    field = c.smooth(.300, .286, r)
    channel = c.smooth(.345, .333, r) * c.smooth(.296, .306, r) * (1 - pearl)
    valley = (1 - lobes) * c.smooth(.347, .362, r)
    crest = lobes * c.smooth(.35, .37, r) * c.smooth(.40, .385, r) + pearl * .8
    maps = paint(SimpleNamespace(x=x, y=y, r=r, a=a, p=p, field=field, low=np.clip(channel + valley * .6, 0, 1), high=np.clip(crest, 0, 1)))
    height = lobes * .0075 + pearl * .0075 + maps.get('height', 0)
    m = c.material(name, maps['base'], c.normal_map(height / SPAN, 1., wrap=False), c.orm(maps['rough'], maps.get('metal', 0.)), emit=maps.get('emit'), strength=1.)
    n = 36
    verts, faces, _ = c.lathe(PROFILE, n)
    # Seen from above, the wall spread as a thin ring around the rest
    flat = np.hypot(verts[:, 0], verts[:, 2])
    out = np.where((flat > .38) & (verts[:, 1] < .09), .400 + (.09 - verts[:, 1]) * .16, flat)
    uv = verts[:, [0, 2]] * (out / np.maximum(flat, 1e-6))[:, None] / SPAN * [1, -1] + .5
    faces = faces + [tuple(range(n))[::-1]]
    b = Build(name, m).add((verts, faces, [uv[list(f)] for f in faces]), sharp=60, bias=1)
    shade = np.interp(np.arange(len(PROFILE)), [0, 1, 2, 4, 6, 7, 8, 9, 10, 11], [.45, .6, .9, 1, .95, .82, .78, .86, 1, 1])
    b.colors = [np.repeat(np.repeat(shade, n)[:, None], 3, 1)]
    ob = b.make()
    ob['figure'] = ink
    # Mirror-like metal would show the blocks of a stronger compression
    c.export(name, 92, extras=True)


def clay_level():
    def paint(q):
        big, grit = c.noise3(q.p, 6, 4, seed=1), c.noise3(q.p, 70, 2, .8, seed=2)
        speck, pit = c.smooth(.85, 1.1, c.noise3(q.p, 48, 2, seed=3)), c.smooth(.8, 1.05, c.noise3(q.p, 40, 2, seed=4)) * (1 - .7 * q.field)
        smoke = c.smooth(-.1, .9, c.noise3(q.p, 3, 3, seed=5)) * (1 - .5 * q.field)
        base = c.ramp(.46 + big * .2 + grit * .12 + q.high * .2 - q.low * .3, (0, '#6d3f2b'), (.5, '#a4694c'), (1, '#c99372'))
        base = c.mix(c.mix(base, c.rgb('#5b3a2c'), smoke * .35 + pit * .4), c.rgb('#dbb596'), speck * .35)
        return dict(base=base, rough=.9 + grit * .05, height=grit * .0007 - pit * .002)
    medallion('level_0', 'light', paint)


def copper_level():
    def paint(q):
        flow, fine = c.noise3(q.p, 6, 4, seed=11), c.noise3(q.p, 30, 3, seed=12)
        seeds = np.random.default_rng(3).uniform(-.42, .42, (150, 2))
        edge, _ = c.cells(np.stack([q.x, q.y], -1) + .01 * np.stack([flow, fine], -1), seeds)
        craze = c.smooth(.0016, .0003, edge) * c.smooth(-.4, .5, flow)
        t = .47 + flow * .20 + fine * .05 - q.low * .42 + q.high * .20
        base = c.ramp(t, (0, '#25433b'), (.5, '#4d7768'), (.85, '#86aa93'), (1, '#b9c7a8'))
        # The glaze thins over the crests and lets the copper through
        base = c.mix(base, c.rgb('#a5653c'), c.smooth(.62, .95, q.high + fine * .14) * .85)
        return dict(base=c.mix(base, c.rgb('#17332b'), craze * .5), rough=.13 + fine * .02, height=flow * .0012 - craze * .0004)
    medallion('level_1', 'light', paint)


def metal_level(name, tones, dirt, seed, metal, rough):
    def paint(q):
        big, line = c.noise3(q.p, 5, 4, seed=seed), c.noise3(q.p * [1, 1, 6], 26, 3, .7, seed=seed + 1)
        tarnish = np.clip(q.low * .95 + c.smooth(.35, 1.1, big) * .30 * (1 - .75 * q.field), 0, 1)
        base = c.ramp(.62 + big * .12 + line * .07 + q.high * .12, (0, tones[0]), (.5, tones[1]), (1, tones[2]))
        return dict(base=c.mix(base, c.rgb(dirt), tarnish * .8), rough=np.clip(rough + tarnish * .35 + line * .04, 0, 1), metal=metal * (1 - tarnish * .75), height=line * .0003 + big * .0008)
    medallion(name, 'dark', paint)


def silver_level():
    metal_level('level_2', ('#a9a8a4', '#cfcdc7', '#f3f1ea'), '#3a3632', 21, .85, .25)


def gold_level():
    metal_level('level_3', ('#b97434', '#e8ab59', '#ffe0a4'), '#5d2f1a', 31, .72, .27)


def lapis_level():
    def paint(q):
        warp = q.p + .035 * np.stack([c.noise3(q.p, 6, 3, seed=k) for k in (41, 42, 43)], -1)
        big, mid, fine = c.noise3(warp, 5, 5, .6, seed=44), c.noise3(warp, 16, 3, seed=45), c.noise3(q.p, 60, 2, seed=46)
        vein = c.smooth(.10, .0, np.abs(c.noise3(warp, 4, 4, seed=47))) * c.smooth(.0, .7, c.noise3(q.p, 5, 2, seed=48))
        base = c.ramp(.45 + big * .28 + mid * .12 + fine * .05 - q.low * .2 + q.high * .1, (0, '#1b2340'), (.5, '#2f406f'), (.85, '#4d6394'), (1, '#8494b4'))
        base = c.mix(base, c.rgb('#a9b2c2'), vein * .45 * (1 - .55 * q.field))
        # Pyrite gathers along the veins
        fleck = c.smooth(.86, 1.02, c.noise3(q.p, 64, 3, .7, seed=49) + .42 * c.smooth(.22, .0, np.abs(c.noise3(warp, 4, 4, seed=47))) - .04) * (1 - .45 * q.field)
        base = c.mix(base, c.ramp(.6 + fine * .3, (0, '#a87832'), (1, '#f3cf83')), fleck)
        return dict(base=base, rough=.13 + fleck * .15, metal=fleck * .8, height=fleck * .0006)
    medallion('level_4', 'light', paint)


def ruby_level():
    def paint(q):
        cloud, silk = c.noise3(q.p, 5, 3, seed=51), c.noise3(q.p, 12, 3, seed=52)
        # Light lost inside: facets of the back glimmer through
        k = np.abs((q.a / TAU * 12) % 1 - .5) * 2
        facet = np.where((q.a / TAU * 24) % 1 < .5, 1, -1) * c.smooth(.10, .20, q.r) * c.smooth(.33, .28, q.r)
        star = c.smooth(.02, -.02, q.r - .17 - .11 * k)
        t = .47 + cloud * .10 + facet * .022 * (.4 + k) + star * .035 - q.r * .35 + q.high * .36 - q.low * .30
        base = c.ramp(t, (0, '#22070a'), (.4, '#571820'), (.75, '#822a31'), (1, '#b9605c'))
        glow = c.ramp(t, (0, '#000000'), (.45, '#1d0205'), (1, '#4c0a10'))
        return dict(base=base, emit=glow, rough=.06 + silk * .01, height=cloud * .0004)
    medallion('level_5', 'light', paint)


if __name__ == '__main__':
    models = (lock, clay_level, copper_level, silver_level, gold_level, lapis_level, ruby_level)
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for f in models:
        if not wanted or f.__name__ in wanted:
            f()
