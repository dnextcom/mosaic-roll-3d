"""Potter's market stall. Empties give the centre and tilt of whatever the shop puts there."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c
from common import Build, move, turn

TOP = .7
LEDGE = 1.5
SLOPE = 57
gen = np.random.default_rng(31)


def linen(n=256):
    yy, xx = np.mgrid[0:n, 0:n] / n
    weave = np.sin(xx * 2 * np.pi * 64) * .5 + np.sin(yy * 2 * np.pi * 64) * .5
    fade = c.tile_noise(n, 2, 4, .6, 301)
    stripe = c.smooth(.235, .225, np.abs((xx * 2) % 1 - .5)) + c.smooth(.02, .012, np.abs(np.abs((xx * 2) % 1 - .5) - .3))
    base = c.ramp(.6 + fade * .25 + weave * .05, (0, '#b9a98c'), (1, '#e2d7c0'))
    base = c.mix(base, c.ramp(.5 + fade * .4 + weave * .08, (0, '#4d5c72'), (1, '#7d8b9c')), np.clip(stripe, 0, 1) * .85)
    return base, c.normal_map(weave * .0009 + c.tile_noise(n, 3, 3, .5, 302) * .006, 1.)


def plank(b, w, h, d, at, along=0, tint=1., mat=0):
    k = tint * gen.uniform(.84, 1.08)
    b.add(c.block(w, h, d, .012, .004, int(gen.integers(1e6)), uv=.55, along=along), at @ turn('Z', gen.normal() * .15), mat=mat,
          tint=np.array([k, k * gen.uniform(.96, 1.01), k * gen.uniform(.92, 1.02)]), sharp=50, bias=2)


def pot(b, profile, at, mat, tint=1., n=20, seed=0, inside=.35):
    """Lathe with its inner wall, so an open mouth reads as hollow."""
    prof = [(0, profile[0][1]), *profile]
    r, y = profile[-1]
    inner = [(r - .03, y), (max(q[0] for q in profile) * .8, y - .25 * (y - profile[0][1])), (0, y - .45 * (y - profile[0][1]))]
    verts, faces, uvs = c.lathe(prof + inner, n, (2, 1.5), wobble=.006, seed=seed)
    tints = np.repeat((np.arange(len(prof + inner)) >= len(prof) + 1).astype(float)[:, None], n, 1).ravel()
    b.add((verts, faces, uvs), at, mat=mat, tints=np.outer(1 - tints * (1 - inside), np.broadcast_to(tint, 3)), sharp=55)


def stall():
    c.reset()
    wb, wh, wr = c.wood(512, ('#46331f', '#7b5d3e', '#a3845c'), seed=311, bands=7, cracks=1., age=.15, wander=.6)
    wood = c.material('stall_wood', wb, c.normal_map(wh, 1.), rough=.7)
    ab, ah, ar = c.azulejo(512)
    tiles = c.material('azulejo', ab, c.normal_map(ah, 1.), rough=.24)
    lb, ln = linen()
    cloth = c.material('linen', lb, ln, rough=.95, double=True)
    gb, gh, _ = c.terracotta(256, ('#7d503c', '#a06f54', '#bd917a'), seed=321)
    clay = c.material('pot_clay', gb, c.normal_map(gh, 1.), rough=.85)
    flow = c.tile_noise(256, 3, 4, .6, 331, (1, 2.5))
    glaze = c.material('pot_glaze', c.ramp(.5 + flow * .35, (0, '#b9b5aa'), (.5, '#dedacd'), (1, '#f4f1e8')), c.normal_map(c.tile_noise(256, 4, 2, .5, 333) * .004, 1.), rough=.18)
    b = Build('stall', wood, tiles, cloth, clay, glaze)

    # Counter: planks on top, tiled front, plank sides
    z0, z1 = -.05, 1.62
    d = (z1 - z0) / 5
    for k in range(5):
        plank(b, 5, .07, d - .012, move(0, TOP - .035, z0 + d * (k + .5)))
    front = c.sheet(lambda u, v: ((u - .5) * 4.72, .06 + v * .56, 1.5 + 0 * u), 16, 2, (4.72 / 1.12, .5), (0, 0))
    b.add(front, mat=1)
    plank(b, 4.8, .07, .06, move(0, .035, 1.49), tint=.8)
    for s in (-1, 1):
        plank(b, .12, TOP - .07, .12, move(s * 2.40, (TOP - .07) / 2, 1.46), along=1)
        plank(b, .06, TOP - .08, 1.4, move(s * 2.38, (TOP - .08) / 2, .75), along=2, tint=.8)

    # Open shelf behind the counter with stock in it
    plank(b, 4.8, TOP + .7, .05, move(0, (TOP + .7) / 2, -.62), tint=.45)
    plank(b, 4.8, .06, .62, move(0, LEDGE - .06, -.32))
    for x in (-2.37, -.8, .8, 2.37):
        plank(b, .07, LEDGE - TOP - .08, .55, move(x, (LEDGE + TOP) / 2 - .05, -.33), along=1, tint=.85)

    # Sloping rack for the three tiles, with the chisel leaning at the end
    a = np.radians(SLOPE)
    normal, down = np.array([0, np.cos(a), np.sin(a)]), np.array([0, -np.sin(a), np.cos(a)])
    centre = np.array([0, LEDGE + .06 + .5 * np.sin(a) + .02, -.40])
    for k in range(4):
        q = centre - normal * .085 - down * (-.5 + .345 * k)
        plank(b, 4.5, .05, .32, move(*q) @ turn('X', SLOPE), tint=.72)
    lip = centre + down * .53 - normal * .01
    plank(b, 4.6, .13, .06, move(*lip) @ turn('X', SLOPE))
    for k, x in enumerate((-1.68, -.58, .52)):
        c.empty(f'tile_{k}', x, centre[1], centre[2], rx=SLOPE)
    c.empty('chisel_0', 1.42, *(centre + down * .47 + normal * .02)[1:])

    # Easels for the three combo tiles
    e = np.radians(40)
    for k, x in enumerate((-1.86, -.66, .54)):
        y, z = TOP + .035 + .4 * np.sin(e) + .035, .72
        c.empty(f'combo_{k}', x, y, z, rx=40)
        n, dn = np.array([0, np.cos(e), np.sin(e)]), np.array([0, -np.sin(e), np.cos(e)])
        for s in (-1, 1):
            plank(b, .05, .04, .8, move(x + s * .22, *(np.array([y, z]) - n[1:] * .055)) @ turn('X', 40), along=2, tint=.8)
            leg = np.array([y, z]) - n[1:] * .07 - dn[1:] * .34
            plank(b, .05, leg[0] - TOP, .04, move(x + s * .22, (leg[0] + TOP) / 2, leg[1]), along=1, tint=.7)
        q = np.array([y, z]) + dn[1:] * .425 - n[1:] * .01
        plank(b, .6, .08, .035, move(x, *q) @ turn('X', 40), tint=.95)

    # Turned stand for the special die
    foot = [(.30, TOP), (.32, TOP + .02), (.31, TOP + .045), (.24, TOP + .06), (.22, TOP + .09), (.30, TOP + .115), (.34, TOP + .13), (.34, TOP + .155), (.32, TOP + .165), (0, TOP + .165)]
    b.add(c.lathe(foot, 28, (2, 1)), move(1.74, 0, .85), sharp=40, tint=.95)
    c.empty('special_0', 1.74, TOP + .21, .85)

    # Blank tiles waiting for their glaze
    for k in range(4):
        b.add(c.block(.5, .055, .5, .01, .004, k, uv=1.), move(2.1, TOP + .03 + k * .058, .22) @ turn('Y', gen.uniform(-9, 9)), mat=3, tint=gen.uniform(.85, 1.05), sharp=50, bias=2)

    # Stock
    bowl = [(.07, 0), (.08, .02), (.15, .07), (.2, .15), (.215, .2)]
    jar = [(.11, 0), (.17, .08), (.2, .2), (.18, .32), (.12, .4), (.115, .44), (.14, .47)]
    jug = [(.1, 0), (.15, .06), (.18, .17), (.15, .3), (.09, .38), (.085, .46), (.11, .5)]
    blue, green, honey = (.30, .42, .62), (.42, .50, .30), (.78, .55, .28)
    y = TOP
    for x, prof, mat, tint in ((-2.08, jar, 4, blue), (-1.62, bowl, 4, 1.), (-1.62, None, 4, 1.), (-1.15, jar, 3, 1.), (-.48, bowl, 4, green), (.0, jug, 4, 1.), (.46, bowl, 3, 1.),
                              (1.12, jar, 4, honey), (1.62, jug, 3, .95), (2.06, jar, 4, green)):
        if prof is None:
            pot(b, bowl, move(x, y + .075, -.28), mat, tint, 18, 5)
        else:
            pot(b, prof, move(x, y, -.28), mat, tint, 18, int(x * 10))
    pot(b, [(.13, 0), (.22, .1), (.27, .28), (.25, .46), (.16, .58), (.15, .64), (.19, .68)], move(-2.24, TOP, .22), 4, (.9, .92, .95), 22, 3)

    # Posts, beam and a short awning that leaves the goods in the sun
    for s in (-1, 1):
        b.add(c.tube([(s * 2.42, 0, -.95), (s * 2.41, 1.8, -.96), (s * 2.42, 3.50, -.95)], .062, 8, (.5, .4)), sharp=60, tint=.8)
        b.add(c.tube([(s * 2.42, 3.05, -.95), (s * 2.42, 3.42, -.52)], .035, 6, (.5, .4)), sharp=60, tint=.75)
        b.add(c.tube([(s * 2.42, 3.58, -1.55), (s * 2.42, 3.34, -.45)], .035, 6, (.5, .4)), sharp=60, tint=.8)
    for y, z in ((3.62, -1.5), (3.42, -.5)):
        b.add(c.tube([(-2.52, y, z), (0, y - .02, z), (2.52, y, z)], .04, 7, (.5, .4)), sharp=60, tint=.8)

    def awning(u, v):
        x = (u - .5) * 4.95
        sag = np.sin(v * np.pi) * (.06 + .05 * np.sin(u * np.pi * 5) ** 2)
        return x, 3.74 - .27 * v - sag, -1.55 + 1.06 * v

    def valance(u, v):
        x = (u - .5) * 4.95
        fold = np.sin(u * 47 + np.sin(u * 13)) * .03 * v
        return x, 3.47 - v * (.27 + .012 * np.sin(u * 31)), -.49 + fold + .03 * np.sin(v * 2)
    verts, faces, uvs = c.sheet(awning, 30, 5, (6.2, 1.3))
    b.add((verts, [f[::-1] for f in faces], [u[::-1] for u in uvs]), mat=2, sharp=80)
    b.add(c.sheet(lambda u, v: valance(u, 1 - v), 44, 2, (6.2, .34), (0, .3)), mat=2, sharp=80)

    b.make(ao=.85, reach=.6, floor=0, rays=40)
    c.export('stall')


if __name__ == '__main__':
    stall()
