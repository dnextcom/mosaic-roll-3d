"""Checks the exported .glb files against assets/README.md, in glTF axes. Usage: python3 verify.py [name ...]"""
import json
import os
import struct
import sys

import numpy as np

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


def flat_patch(g):
    p = np.concatenate([g.points(n) for n in g.meshes()])
    patch = p[(np.abs(p[:, 0]) < 0.29) & (np.abs(p[:, 2]) < 0.29) & (p[:, 1] > 0.3)]
    check('flat +Y patch', len(patch) > 0 and np.ptp(patch[:, 1]) < 0.012, f'spread {np.ptp(patch[:, 1]):.4f}')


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


def special(g):
    box(g, [-.5] * 3, [.5] * 3, tol=0.03)
    flat_patch(g)


def cell(g):
    a, b = g.bounds()
    check('1x1 footprint', near(a[[0, 2]], [-.5, -.5]) and near(b[[0, 2]], [.5, .5]))
    check('rim top at 0', near(b[1], 0), f'{b[1]:.3f}')
    if has(g, ['floor']):
        lo, hi = g.bounds('floor')
        check('recess 0.84 wide, floor at -0.12', near(hi[[0, 2]] - lo[[0, 2]], [.84, .84], .03) and near(hi[1], -.12), f'{lo.round(3)} {hi.round(3)}')
        uv = g.attribute('floor', 'TEXCOORD_0')
        check('floor uv 0-1', near(uv.min(0), [0, 0]) and near(uv.max(0), [1, 1]))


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
    **{f'special_{k}': (special, 3500) for k in ('mirror', 'glass', 'tide', 'volcano', 'sun', 'wild')},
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
print(f'total {total / 1048576:.2f} MB, {results.count(False)} failed of {len(results)}')
if not sys.argv[1:]:
    check('whole set under 8 MB', total < 8 * 1048576)
sys.exit(results.count(False) > 0)
