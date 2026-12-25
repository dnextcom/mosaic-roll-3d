"""Checks the exported .glb files against assets/README.md, in glTF axes. Usage: python3 verify.py [name ...]"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models')
DTYPES = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def quat_matrix(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


class Glb:
    def __init__(self, name):
        path = os.path.join(MODELS, name + '.glb')
        self.size = os.path.getsize(path)
        with open(path, 'rb') as f:
            data = f.read()
        length = struct.unpack_from('<I', data, 12)[0]
        self.json = json.loads(data[20:20 + length])
        self.bin = data[28 + length:]
        self.nodes, self.world = {}, {}
        for i in self.json['scenes'][0]['nodes']:
            self._walk(i, np.eye(4))

    def _walk(self, i, parent):
        node = self.json['nodes'][i]
        m = np.eye(4)
        m[:3, :3] = quat_matrix(node.get('rotation', [0, 0, 0, 1])) * np.array(node.get('scale', [1, 1, 1]))
        m[:3, 3] = node.get('translation', [0, 0, 0])
        self.nodes[node['name']] = node
        self.world[node['name']] = parent @ m
        for child in node.get('children', []):
            self._walk(child, parent @ m)

    def accessor(self, i):
        a = self.json['accessors'][i]
        view = self.json['bufferViews'][a['bufferView']]
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        n = a['count'] * WIDTH[a['type']]
        return np.frombuffer(self.bin, DTYPES[a['componentType']], n, start).reshape(a['count'], -1)

    def attribute(self, name, key):
        prims = self.json['meshes'][self.nodes[name]['mesh']]['primitives']
        return np.concatenate([self.accessor(p['attributes'][key]) for p in prims])

    def points(self, name):
        m = self.world[name]
        return self.attribute(name, 'POSITION') @ m[:3, :3].T + m[:3, 3]

    def meshes(self):
        return [n for n, node in self.nodes.items() if 'mesh' in node]

    def bounds(self, name=None):
        p = np.concatenate([self.points(n) for n in ([name] if name else self.meshes())])
        return p.min(0), p.max(0)

    def triangles(self):
        return sum(self.json['accessors'][p['indices']]['count'] // 3
                   for n in self.meshes() for p in self.json['meshes'][self.nodes[n]['mesh']]['primitives'])

    def picture(self, material):
        """Base colour of a material as linear RGB rows, its factor included."""
        pbr = self.json['materials'][material].get('pbrMetallicRoughness', {})
        factor = np.array(pbr.get('baseColorFactor', [1, 1, 1, 1])[:3])
        if 'baseColorTexture' not in pbr:
            return factor[None, None]
        source = self.json['images'][self.json['textures'][pbr['baseColorTexture']['index']]['source']]
        view = self.json['bufferViews'][source['bufferView']]
        start = view.get('byteOffset', 0)
        px = np.asarray(Image.open(io.BytesIO(self.bin[start:start + view['byteLength']])).convert('RGB')) / 255
        return np.where(px <= .04045, px / 12.92, ((px + .055) / 1.055) ** 2.4) * factor

    def probe(self, axis, sign, a, b):
        """First surface met from outside along an axis, at (a, b) of the other two: height, linear colour."""
        others = [k for k in range(3) if k != axis]
        q = np.stack([a, b], -1)
        height, color = np.full(len(q), -np.inf), np.zeros((len(q), 3))
        for n in self.meshes():
            m = self.world[n]
            for prim in self.json['meshes'][self.nodes[n]['mesh']]['primitives']:
                ids = self.accessor(prim['indices']).ravel().reshape(-1, 3)
                p = self.accessor(prim['attributes']['POSITION']) @ m[:3, :3].T + m[:3, 3]
                t = p[ids]
                x, y, z = (t[:, k][:, others] for k in range(3))
                e, f = y - x, z - x
                area = e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]
                keep = np.abs(area) > 1e-10
                t, x, e, f, area, ids = t[keep], x[keep], e[keep], f[keep], area[keep], ids[keep]
                d = q[:, None] - x[None]
                v = (d[..., 0] * f[:, 1] - d[..., 1] * f[:, 0]) / area
                w = (e[:, 0] * d[..., 1] - e[:, 1] * d[..., 0]) / area
                u = 1 - v - w
                deep = u * t[:, 0, axis] + v * t[:, 1, axis] + w * t[:, 2, axis]
                deep = np.where(np.minimum(np.minimum(u, v), w) >= -1e-6, deep * sign, -np.inf)
                best = deep.argmax(1)
                row = np.arange(len(q))
                nearer = deep[row, best] > height
                height = np.maximum(height, deep[row, best])
                weight = np.stack([u, v, w], -1)[row, best]
                px = self.picture(prim['material'])
                uv = (self.accessor(prim['attributes']['TEXCOORD_0'])[ids[best]] * weight[..., None]).sum(1) % 1
                shade = px[(uv[:, 1] * px.shape[0]).astype(int), (uv[:, 0] * px.shape[1]).astype(int)]
                if 'COLOR_0' in prim['attributes']:
                    tint = self.accessor(prim['attributes']['COLOR_0'])
                    tint = tint[:, :3] / (np.iinfo(tint.dtype).max if tint.dtype.kind == 'u' else 1)
                    shade = shade * (tint[ids[best]] * weight[..., None]).sum(1)
                color = np.where(nearer[:, None], shade, color)
        return height * sign, color


results = []


def check(label, ok, detail=''):
    results.append(ok)
    print(f"  {'pass' if ok else 'FAIL'}  {label} {detail}")


def near(a, b, tol=0.012):
    return bool(np.all(np.abs(np.asarray(a, float) - np.asarray(b, float)) <= tol))


def box(g, lo, hi, tol=0.012, name=None):
    a, b = g.bounds(name)
    check(f"bounds {name or 'all'}", near(a, lo, tol) and near(b, hi, tol), f'{a.round(3)} {b.round(3)}')


def has(g, names):
    missing = [n for n in names if n not in g.nodes]
    check('nodes ' + ' '.join(names), not missing, f'missing {missing}' if missing else '')
    return not missing


def outward(g, skip=()):
    """Back faces are culled in the game: an inside-out shell has negative volume."""
    bad = []
    for n in g.meshes():
        for prim in g.json['meshes'][g.nodes[n]['mesh']]['primitives']:
            p = g.accessor(prim['attributes']['POSITION']).astype(float)
            t = (p - p.mean(0))[g.accessor(prim['indices']).ravel()].reshape(-1, 3, 3)
            up = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
            if n not in skip and (t[:, 0] * up).sum() < 0 and up[:, 1].sum() <= 0:
                bad.append(n)
    check('faces outwards', not bad, str(bad) if bad else '')


# The two inks the game writes figures with, linear luminance
INK = {'light': 0.90, 'dark': 0.008}


def square(half, n):
    a = np.linspace(-half, half, n)
    return [q.ravel() for q in np.meshgrid(a, a)]


def figure(g, sides, a, b):
    """The ink named by the root node has to stand out everywhere it may be painted."""
    roots = g.json['scenes'][0]['nodes']
    ink = g.json['nodes'][roots[0]].get('extras', {}).get('figure')
    check('one root node with figure light or dark', len(roots) == 1 and ink in INK, f'{ink}')
    if ink in INK:
        worst = {}
        for axis, sign in sides:
            under = g.probe(axis, sign, a, b)[1] @ [.2126, .7152, .0722]
            ratio = (np.maximum(under, INK[ink]) + .05) / (np.minimum(under, INK[ink]) + .05)
            worst['+-'[sign < 0] + 'XYZ'[axis]] = np.percentile(ratio, 4)
        side = min(worst, key=worst.get)
        check('figure stands out', worst[side] >= 3, f'worst contrast {worst[side]:.1f} on {side}')


def die(g):
    if has(g, ['die']):
        box(g, [-.5] * 3, [.5] * 3, name='die')
        p, n, uv = g.points('die'), g.attribute('die', 'NORMAL'), g.attribute('die', 'TEXCOORD_0')
        order = [(0, 1), (0, -1), (1, 1), (1, -1), (2, 1), (2, -1)]
        # Image right and image down of every face, as seen from outside
        right = [(2, -1), (2, 1), (0, 1), (0, 1), (0, 1), (0, -1)]
        down = [(1, -1), (1, -1), (2, 1), (2, -1), (1, -1), (1, -1)]
        for i, (axis, sign) in enumerate(order):
            sel = n[:, axis] * sign > 0.95
            col, row = i % 3, i // 3
            u, v = uv[sel, 0] * 3 - col, uv[sel, 1] * 2 - row
            q = p[sel]
            check(f"atlas {'+-'[sign < 0]}{'XYZ'[axis]}",
                  near(u, .5 + q[:, right[i][0]] * right[i][1], .02) and near(v, .5 + q[:, down[i][0]] * down[i][1], .02))


SIDES = [(0, 1), (0, -1), (1, 1), (1, -1), (2, 1), (2, -1)]


def special(g):
    box(g, [-.5] * 3, [.5] * 3, tol=0.03)
    bad = []
    for axis, sign in SIDES:
        h = g.probe(axis, sign, *square(.3, 21))[0] * sign
        # Figures float at 0.512: a plate above it would swallow them, one far below would leave them hanging
        if np.ptp(h) > .012 or h.max() > .511 or h.min() < .465:
            bad.append(f"{'+-'[sign < 0]}{'XYZ'[axis]} {h.min():.3f} to {h.max():.3f}")
    check('six flat plates 0.6 wide', not bad, ', '.join(bad))
    figure(g, SIDES, *square(.25, 26))


def cell(g):
    a, b = g.bounds()
    check('1x1 footprint', near(a[[0, 2]], [-.5, -.5]) and near(b[[0, 2]], [.5, .5]))
    check('rim top at 0', near(b[1], 0), f'{b[1]:.3f}')
    if has(g, ['floor']):
        lo, hi = g.bounds('floor')
        check('recess 0.84 wide, floor at -0.12', near(hi[[0, 2]] - lo[[0, 2]], [.84, .84], .03) and near(hi[1], -.12), f'{lo.round(3)} {hi.round(3)}')
        uv = g.attribute('floor', 'TEXCOORD_0')
        check('floor uv 0-1', near(uv.min(0), [0, 0]) and near(uv.max(0), [1, 1]))


def outline(g):
    """Height of the rim along the four outer sides, sorted: neighbours have to share it."""
    p = g.points('rim')
    p = p[np.abs(p[:, [0, 2]]).max(1) > .4995].round(4)
    return np.unique(p, axis=0)


def special_cell(g):
    cell(g)
    if has(g, ['rim', 'floor']):
        a, b = outline(g), outline(Glb('cell'))
        check('rim joins the plain cell', a.shape == b.shape and near(a, b, .001), f'{len(a)} and {len(b)} points on the border')
        above = g.probe(1, 1, *square(.36, 15))[0]
        check('floor level, nothing in the way of a die', near(above, -.12, .014), f'{above.min():.3f} to {above.max():.3f}')


def cell_glaze(g):
    special_cell(g)
    c = np.sqrt(g.probe(1, 1, *square(.4, 40))[1])
    check('floor neutral white', np.ptp(c.mean(0)) < .02 and c.mean() > .85, f'{c.mean(0).round(3)}')


def bag(g):
    a, b = g.bounds()
    check('about 1.7 wide and 1.7 tall', 1.5 < b[0] - a[0] < 1.9 and 1.5 < b[1] < 1.9, f'{a.round(2)} {b.round(2)}')
    check('standing at 0, centred', near(a[1], 0, .02) and near((a + b)[[0, 2]] / 2, [0, 0], .08))
    hole = g.probe(1, 1, *square(.12, 5))[0]
    check('mouth open at the top', hole.max() < b[1] - .25, f'{b[1] - hole.max():.2f} deep')


def lock(g):
    a, b = g.bounds()
    check('0.6 tall, centred', near([a[1], b[1]], [-.3, .3]) and near((a + b)[[0, 2]] / 2, [0, 0], .02), f'{a.round(3)} {b.round(3)}')
    check('facing +Z', b[0] - a[0] > 1.5 * (b[2] - a[2]))


def level(g):
    a, b = g.bounds()
    check('disc 0.8 wide lying at 0', near(a, [-.4, 0, -.4]) and near(b[[0, 2]], [.4, .4]) and .1 < b[1] < .15, f'{a.round(3)} {b.round(3)}')
    x, z = square(.22, 23)
    keep = np.hypot(x, z) <= .22
    h = g.probe(1, 1, x[keep], z[keep])[0]
    check('flat centre 0.44 wide at 0.1', near(h, .1, .005) and np.ptp(h) < .004, f'{h.min():.4f} to {h.max():.4f}')
    figure(g, [(1, 1)], x[keep], z[keep])


def cell_broken(g):
    a, b = g.bounds()
    check('1x1 footprint', near(a[[0, 2]], [-.5, -.5]) and near(b[[0, 2]], [.5, .5]))
    check('nothing far above the rim', b[1] < .08, f'{b[1]:.3f}')


def frame_edge(g):
    a, b = g.bounds()
    check('1 long, 0 to 0.35 on +Z', near([a[0], b[0], a[2], b[2]], [-.5, .5, 0, .35]), f'{a.round(3)} {b.round(3)}')


def frame_corner(g):
    a, b = g.bounds()
    check('0 to 0.35 on +X +Z', near([a[0], b[0], a[2], b[2]], [0, .35, 0, .35]), f'{a.round(3)} {b.round(3)}')


def plaque(g):
    if has(g, ['face', 'body']):
        box(g, [-.5, -.04, -.5], [.5, .04, .5])
        p, uv = g.points('face'), g.attribute('face', 'TEXCOORD_0')
        check('face uv 0-1, upright from above', near(uv, p[:, [0, 2]] + .5, .02) and near(uv.min(0), [0, 0]) and near(uv.max(0), [1, 1]))


def chisel(g):
    a, b = g.bounds()
    check('tip at origin, 1.6 along +Y', near([a[1], b[1]], [0, 1.6]), f'{a.round(3)} {b.round(3)}')
    p = np.concatenate([g.points(n) for n in g.meshes()])
    tip = p[p[:, 1] < .01]
    check('tip centred', near(tip.mean(0)[[0, 2]], [0, 0], .02))


def table(g):
    a, b = g.bounds()
    check('12 x 14 centred', near([a[0], b[0], a[2], b[2]], [-6, 6, -7, 7], .05), f'{a.round(3)} {b.round(3)}')
    check('surface at 0', near(b[1], 0, .02), f'{b[1]:.3f}')


def patio(g):
    a, b = g.bounds()
    check('inside the camera range of 120', a[2] > -90)
    check('behind the table', b[2] < -7, f'{a.round(2)} {b.round(2)}')


def kiln(g):
    if not has(g, ['kiln_body', 'kiln_door', 'kiln_embers', 'kiln_tray', 'slot_a', 'slot_b', 'slot_out']):
        return
    a, b = g.bounds('kiln_body')
    check('about 5 wide, standing at 0', 4.6 < b[0] - a[0] < 5.4 and near(a[1], 0, .03), f'{a.round(2)} {b.round(2)}')
    pivot = g.world['kiln_door'][:3, 3]
    lo, hi = g.bounds('kiln_door')
    at_edge = min(abs(pivot[0] - lo[0]), abs(pivot[0] - hi[0]))
    check('door pivot on the hinge', at_edge < .12, f'pivot {pivot.round(3)} door {lo.round(2)} {hi.round(2)}')
    # Exported open and unrotated; adding extras.close to rotation.y shuts it over the mouth
    t = g.nodes['kiln_door'].get('extras', {}).get('close', 0)
    check('door has extras.close and no rest rotation', t > 0 and 'rotation' not in g.nodes['kiln_door'], f'close {t:.3f}')
    p = g.points('kiln_door') - pivot
    shut = p @ np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]]).T + pivot
    check('shut door is centred and flat on the mouth', abs(shut[:, 0].min() + shut[:, 0].max()) < .3 and np.ptp(shut[:, 2]) < .5,
          f'x {shut[:, 0].min():.2f} {shut[:, 0].max():.2f} z {shut[:, 2].min():.2f} {shut[:, 2].max():.2f}')
    tray = g.bounds('kiln_tray')
    check('door clears the tray while swinging', lo[1] > tray[1][1], f'{lo[1]:.3f} > {tray[1][1]:.3f}')
    for s in ('slot_a', 'slot_b', 'slot_out'):
        q = g.world[s][:3, 3]
        check(f'{s} above the tray', bool(tray[0][0] < q[0] < tray[1][0] and tray[0][2] < q[2] < tray[1][2] and 0 < q[1] - tray[0][1] < .3), f'{q.round(3)}')


def stall(g):
    names = ['tile_0', 'tile_1', 'tile_2', 'combo_0', 'combo_1', 'combo_2', 'special_0', 'chisel_0']
    if has(g, names):
        a, b = g.bounds()
        check('about 5 wide, standing at 0', 4.6 < b[0] - a[0] < 5.6 and near(a[1], 0, .03), f'{a.round(2)} {b.round(2)}')
        for n in names:
            print('      ', n, g.world[n][:3, 3].round(3))


CHECKS = {
    'die': (die, 1500), 'cell': (cell, 800), 'cell_broken': (cell_broken, 2000), 'frame_edge': (frame_edge, 600),
    'frame_corner': (frame_corner, 600), 'plaque': (plaque, 1000), 'chisel': (chisel, 1500),
    'cell_fragile': (special_cell, 800), 'cell_double': (special_cell, 800), 'cell_gold': (special_cell, 800), 'cell_glaze': (cell_glaze, 800),
    **{f'special_{k}': (special, 3500) for k in ('bud', 'matrix', 'glass', 'twin', 'steps', 'kiln', 'compass', 'invert', 'bridge', 'imprint',
                                                 'colossus', 'mult', 'pick', 'merchant', 'brush')},
    **{f'bag_{k}': (bag, 6000) for k in ('classic', 'saffron', 'even', 'relics')},
    'lock': (lock, 1200), **{f'level_{k}': (level, 900) for k in range(6)},
    'kiln': (kiln, 15000), 'stall': (stall, 15000), 'table': (table, 5000), 'patio': (patio, 20000),
}

total = 0
for name in sys.argv[1:] or CHECKS:
    rule, limit = CHECKS[name]
    try:
        g = Glb(name)
    except FileNotFoundError:
        print(name)
        check('exists', False)
        continue
    total += g.size
    print(f'{name}: {g.size / 1024:.0f} KB, {g.triangles()} tris, {len(g.json.get("images", []))} images')
    check('triangle budget', g.triangles() <= limit, f'<= {limit}')
    outward(g, ('kiln_embers', 'patio', 'sea', 'sky'))  # open sheets, checked by eye
    rule(g)
if not sys.argv[1:]:
    print('models')
    strays = sorted({f[:-4] for f in os.listdir(MODELS) if f.endswith('.glb')} - set(CHECKS))
    check('nothing outside the contract', not strays, ' '.join(strays))
    check('whole set under 10 MB', total < 10 * 1048576)
print(f'total {total / 1048576:.2f} MB, {results.count(False)} failed of {len(results)}')
sys.exit(results.count(False) > 0)
