"""Worn plank tabletop."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
from common import Build, move


def table():
    c.reset()
    n = 1024
    base, height, rough = c.wood(n, ('#574636', '#877059', '#a99478'), seed=211, bands=11, cracks=.8, age=.35, wander=.4)
    # Dried clay rubbed into the grain, and a few old scratches
    dust = c.smooth(.1, 1.3, c.tile_noise(n, 3, 5, .65, 215)) * (.55 + .45 * c.tile_noise(n, 30, 3, .6, 216, (4, 1)))
    base = c.mix(base, c.rgb('#b59a7e'), np.clip(dust, 0, 1) * .3)
    scratch = c.smooth(1.7, 2.3, c.tile_noise(n, 26, 2, .6, 217, (1, 16)) + .25 * c.tile_noise(n, 3, 2, .5, 218))
    base = c.mix(base, c.rgb('#c0aa8c'), scratch * .4)
    wood = c.material('table_wood', base, c.normal_map(height - scratch * .001, 1.), rough=.72)
    b = Build('table', wood)
    gen = np.random.default_rng(9)
    widths = gen.uniform(.95, 1.35, 12)
    widths *= 14 / widths.sum()
    z = -7
    for k, w in enumerate(widths):
        verts, faces, uvs = c.block(12, .3, w - .014, .016, 0, k, uv=.3)
        tone = gen.uniform(.84, 1.06)
        b.add((verts, faces, uvs), move(0, -.156 - gen.uniform(0, .005), z + w / 2), tint=np.array([tone, tone * gen.uniform(.97, 1.01), tone * gen.uniform(.93, 1.02)]), sharp=50, bias=2)
        z += w
    under = np.array([[-5.98, -.05, -6.98], [-5.98, -.05, 6.98], [5.98, -.05, 6.98], [5.98, -.05, -6.98]])
    b.add((under, [(0, 1, 2, 3)], [np.zeros((4, 2))]), tint=.12)
    b.make()
    c.export('table', quality=84)


if __name__ == '__main__':
    table()
