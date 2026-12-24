"""The six special dice: rounded cubes with their own relief and painted atlas.

The game paints light numbers on volcano, tide, wild and glass, dark ones on mirror and sun.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c

SIZE = 256
R = .14


def patch(s, t, soft=.03):
    """1 on the pip area, 0 outside."""
    d = np.maximum(np.abs(s), np.abs(t))
    return 1 - c.smooth(.3, .3 + soft, d)


def has_plate(f):
    """Every face carries its number, so all of them keep a flat plate."""
    return True


def finish(name, maps, height, flat=9, round_=3, metal=0., strength=1., amount=1., mesh=None):
    """Coarse relief in the mesh, all of it in the normal map (mesh normals stay those of the plain cube)."""
    size = maps['height'].shape[0] // 2
    m = c.material(name, maps['base'], c.atlas_normal(maps['height'], size, amount), c.orm(maps['rough'], maps['metal']) if 'metal' in maps else c.orm(maps['rough'], metal),
                   emit=maps.get('emit'), strength=strength)
    c.cube(name, m, flat, round_, R, mesh or height).make(colors=False)
    c.export(name)


def mirror():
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
    finish('special_mirror', c.atlas(paint, SIZE, R), height, flat=9)


GLASS = ['#24487a', '#8a3327', '#5b6d35', '#b98a3c', '#3c727a', '#1f3a66']


def glass():
    c.reset()
    gen = np.random.default_rng(4)
    a = np.arange(8) * np.pi / 4 + np.pi / 8

    def leads(f, s, t):
        """Distance to the nearest lead and the pane it bounds: a rose around the pip area."""
        r, ang = np.maximum(np.abs(s), np.abs(t)), np.arctan2(t, s)
        k = np.floor(((ang + np.pi) / (np.pi / 4) + .5) % 8).astype(int)
        spoke = np.abs(np.sin((ang - np.pi / 8) * 4)) / 4 * np.hypot(s, t)
        if has_plate(f):
            inner, inside = np.abs(r - .315), r < .315
        else:
            q = np.abs(s) + np.abs(t)
            inner, inside = np.abs(q - .3) / 1.414, q < .3
        d = np.where(inside, inner, np.minimum(inner, spoke))
        if not has_plate(f):
            cross = np.minimum(np.abs(s), np.abs(t))
            d = np.where(inside, np.minimum(inner, cross), d)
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
        pane = order[k]
        quad = (s > 0).astype(int) + 2 * (t > 0)
        pane = np.where(inside, 5 if has_plate(f) else np.array([3, 4, 4, 3])[quad], pane)
        col = np.array([c.rgb(h) for h in GLASS])[pane]
        streak = c.noise3(p * np.array([1, .35, 1]), 9, 3, seed=2)
        col = col * (1 + .22 * streak + .12 * c.noise3(p, 3, 2, seed=9))[..., None]
        # Light caught inside: brighter away from the lead
        glow = c.smooth(.0, .09, d) * .5 + .5
        metal_px = c.ramp(.5 + c.noise3(p, 12, 3) * .4, (0, '#2c2c2d'), (1, '#6a6a69'))
        base = c.mix(np.clip(col * glow[..., None], 0, 1), metal_px, lead)
        emit = np.clip(col, 0, 1) ** 1.25 * (glow * (1 - lead))[..., None]
        return dict(base=base, emit=emit, height=height(f, s, t, p) + streak * .0012 * (1 - lead), rough=.06 + lead * .42, metal=lead * .75)
    finish('special_glass', c.atlas(paint, SIZE, R), height, flat=9, strength=.35)


def tide():
    c.reset()

    def swell(f, s, t, p):
        """0 in the trough, 1 at the crest; waves lean and break to one side."""
        if has_plate(f) or f == 3:
            r = np.maximum(np.hypot(s, t), np.maximum(np.abs(s), np.abs(t)))
            phase = (r - .33) / .155 + .06 * np.sin(np.arctan2(t, s) * 5 + 1)
            w = phase % 1
            mask = c.smooth(.31, .345, np.maximum(np.abs(s), np.abs(t)))
        else:
            along = p[..., 0] + p[..., 2] * (1 if f in (0, 1) else 1)
            phase = (t + .5) / .25 + .30 * np.sin(2 * np.pi * (s * 2 + (np.floor((t + .5) / .25) % 2) * .25)) + .05 * np.sin(along * 9)
            w = phase % 1
            mask = np.ones_like(s)
        rise = np.where(w < .78, (w / .78) ** 1.7, c.smooth(1, .78, w))
        return rise, w, mask

    def height(f, s, t, p):
        rise, _, mask = swell(f, s, t, p)
        edge = c.smooth(.5, .42, np.maximum(np.abs(s), np.abs(t)))
        return (-.036 + .036 * rise) * (mask * (.45 + .55 * edge)) - .008 * (1 - mask)

    def paint(f, s, t, p):
        rise, w, mask = swell(f, s, t, p)
        flow = c.noise3(p, 5, 4, seed=3)
        depth = np.clip(rise * .85 + flow * .16, 0, 1)
        sea = c.ramp(depth, (0, '#06263a'), (.35, '#0b4a60'), (.7, '#1f7f86'), (1, '#5fb3a6'))
        calm = c.ramp(.45 + flow * .35, (0, '#0a3b52'), (1, '#15647a'))
        base = c.mix(calm, sea, mask)
        foam = c.smooth(.62, .74, w) * c.smooth(.9, .8, w) * mask * c.smooth(-.5, .15, c.noise3(p, 16, 3, seed=6))
        base = c.mix(base, c.rgb('#e6ebe0'), foam * .9)
        return dict(base=base, height=height(f, s, t, p) + flow * .0015, rough=.12 + foam * .25)
    finish('special_tide', c.atlas(paint, SIZE, R), height, flat=11, amount=1.1)


def volcano():
    c.reset()
    gen = np.random.default_rng(12)
    d = gen.normal(size=(46, 3))
    d /= np.abs(d).max(1, keepdims=True)
    seeds = d * gen.uniform(.38, .5, (46, 1))
    seeds = np.vstack([seeds[(np.abs(seeds[:, 0]) > .3) | (np.abs(seeds[:, 2]) > .3) | (seeds[:, 1] < .3)], [[0, .42, 0]]])

    def field(f, s, t, p):
        q = p + .035 * np.stack([c.noise3(p, 6, 3, seed=k) for k in (1, 2, 3)], -1)
        edge, idx = c.cells(q, seeds)
        if has_plate(f):
            # One large plate holds the pips
            r = np.maximum(np.maximum(np.abs(s), np.abs(t)), (np.abs(s) + np.abs(t)) / 1.72) + .035 * c.noise3(p, 7, 3, seed=7)
            edge = np.where(r < .345, .345 - r, np.minimum(edge, r - .345))
        return edge, idx

    def height(f, s, t, p):
        edge, idx = field(f, s, t, p)
        top = patch(s, t, .02) if has_plate(f) else 0
        rock = c.noise3(p, 7, 4, seed=11)
        step = (np.sin(idx * 12.9) * .5 + .5) * .022
        return -.05 * c.smooth(.032, .004, edge) * (1 - top) - (step + .012 * (1 - np.abs(rock))) * (1 - top)

    def paint(f, s, t, p):
        edge, idx = field(f, s, t, p)
        top = patch(s, t, .02) if has_plate(f) else np.zeros_like(s)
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
    finish('special_volcano', c.atlas(paint, SIZE, R), height, flat=11, strength=1.6)


def sun():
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
        if has_plate(f):
            disc = c.smooth(.318, .304, m)
            groove = c.smooth(.012, .004, np.abs(m - .328))
        else:
            disc = np.sqrt(np.clip(1 - (r / .2) ** 2, 0, 1)) * .9
            groove = c.smooth(.014, .004, np.abs(r - .215))
            m = np.where(r < .215, 0, r)
        ridge = (1 - w) * np.where(long, 1, .6)
        # Rays sharpen and sink towards the edges
        rays = np.where(m > (.328 if has_plate(f) else .215), ridge, 0)
        return -.034 + .034 * np.maximum(disc, rays * .95) - .02 * groove

    def paint(f, s, t, p):
        h = height(f, s, t, p)
        wear = c.noise3(p, 6, 4, seed=2)
        leaf = c.noise3(p, 30, 3, .7, seed=4)
        low = c.smooth(-.012, -.034, h)
        base = c.ramp(.55 + wear * .22 + leaf * .14, (0, '#a9772a'), (.5, '#d6a748'), (1, '#f0cf7c'))
        base = c.mix(base, c.rgb('#5a2a16'), low * .82)
        # Red bole shows where the leaf rubbed off
        rub = c.smooth(.72, 1.0, wear + leaf * .35) * (1 - (patch(s, t) if has_plate(f) else 0))
        base = c.mix(base, c.rgb('#8a3d22'), rub * .7)
        return dict(base=base, height=h + leaf * .0009, rough=.27 + low * .3 + rub * .3 + leaf * .04, metal=np.clip(.92 - low * .55 - rub * .7, 0, 1))
    finish('special_sun', c.atlas(paint, SIZE, R), height, flat=11)


SHARDS = ['#e2dac6', '#34507c', '#95523a', '#bb8f4a', '#6b7548', '#e2dac6', '#5a8586', '#6e3d34', '#d5c8a8']


def wild():
    c.reset()
    gen = np.random.default_rng(23)
    d = gen.normal(size=(74, 3))
    d /= np.abs(d).max(1, keepdims=True)
    seeds = d * .47
    seeds = seeds[~((np.abs(seeds[:, 0]) < .33) & (np.abs(seeds[:, 2]) < .33) & (seeds[:, 1] > .3))]
    tones = gen.permutation(np.arange(len(seeds)) % len(SHARDS))
    tilt = gen.normal(size=(len(seeds), 3)) * .16

    def field(f, s, t, p):
        edge, idx = c.cells(p, seeds)
        centre = np.zeros_like(s, bool)
        if has_plate(f):
            # A whole manganese tile for the pips, corners nipped off like the rest
            r = np.maximum(np.maximum(np.abs(s), np.abs(t)), (np.abs(s) + np.abs(t)) / 1.8)
            centre = r < .325
            edge = np.where(centre, .325 - r, np.minimum(edge, r - .325))
        return edge, idx, centre

    def height(f, s, t, p):
        edge, idx, centre = field(f, s, t, p)
        lean = ((p - seeds[idx]) * tilt[idx]).sum(-1) * (~centre)
        return -.024 * c.smooth(.0165, .0095, edge) - .006 * (~centre) + np.clip(lean, -.02, .006)

    def paint(f, s, t, p):
        edge, idx, centre = field(f, s, t, p)
        grout = c.smooth(.0145, .010, edge)
        col = np.array([c.rgb(h) for h in SHARDS])[tones[idx]]
        col = np.where(centre[..., None], c.rgb('#3d2b33'), col)
        flow = c.noise3(p, 6, 3, seed=5)
        col = col * (1 + flow * .1 - c.smooth(.04, .012, edge) * .16)[..., None]
        # Remnants of brushwork on some of the pale pieces
        pale = (tones[idx] % 5 == 0) & ~centre
        stroke = c.smooth(.09, .05, np.abs(np.sin((p @ np.array([31., 23., 17.])) + flow)) * .3) * pale
        col = c.mix(col, c.rgb('#2a4f8c'), stroke * .8)
        sand = c.noise3(p, 50, 2, seed=8)
        base = c.mix(col, c.ramp(.5 + sand * .4, (0, '#8d8371'), (1, '#b9ae99')), grout)
        return dict(base=base, height=height(f, s, t, p) + sand * .002 * grout + flow * .0014 * (1 - grout), rough=.14 + grout * .74)
    
    def coarse(f, s, t, p):
        # The grid is too loose for the joints: it only gets the lean of each piece, the maps do the rest
        edge, idx, centre = field(f, s, t, p)
        return np.where(centre, 0, -.012 + .9 * np.clip(((p - seeds[idx]) * tilt[idx]).sum(-1), -.02, .006))
    finish('special_wild', c.atlas(paint, SIZE, R), height, flat=11, mesh=coarse)


if __name__ == '__main__':
    models = (mirror, glass, tide, volcano, sun, wild)
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for f in models:
        if not wanted or f.__name__ in wanted:
            f()
