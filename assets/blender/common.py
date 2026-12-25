"""Shared helpers. Everything is authored in game axes (Y up, front +Z) and converted on creation.

Images are numpy arrays with row 0 at the top, colours in sRGB 0-1.
"""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, '..', 'models')
rng = np.random.default_rng(7)


# ---------- numbers ----------

def lerp(a, b, t):
    return a + (b - a) * t


def smooth(lo, hi, x):
    t = np.clip((np.asarray(x, float) - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    """Blends colours or images by a mask."""
    a, b, t = np.asarray(a, float), np.asarray(b, float), np.asarray(t, float)
    return a + (b - a) * t[..., None]


def rgb(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def ramp(t, *stops):
    """stops: (position, '#hex') pairs."""
    xs = [s[0] for s in stops]
    cs = np.array([rgb(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, i]) for i in range(3)], -1)


# ---------- noise ----------

def tile_noise(n, freq, octaves=5, gain=.5, seed=0, stretch=(1, 1)):
    """Periodic noise from filtered white noise, about -1..1. stretch > 1 elongates along x, y."""
    gen = np.random.default_rng(seed)
    fx = np.fft.fftfreq(n)[None, :] * n * stretch[0]
    fy = np.fft.fftfreq(n)[:, None] * n * stretch[1]
    f = np.hypot(fx, fy)
    spectrum = sum(gain ** o * np.exp(-((np.log2(np.maximum(f, 1e-6)) - math.log2(freq * 2 ** o)) ** 2) * 2)
                   / (freq * 2 ** o) for o in range(octaves))
    out = np.fft.ifft2(np.fft.fft2(gen.standard_normal((n, n))) * spectrum).real
    return out / (out.std() * 2.2)


def _hash(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1103515245) & 0xffffffff
    h = ((h ^ (h >> 15)) * 2654435761) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffff) / 0xffffff


def noise3(p, freq=1, octaves=4, gain=.5, seed=0):
    """Value noise over 3D points, about -1..1."""
    total, amp, norm = 0, 1, 0
    for o in range(octaves):
        q = np.asarray(p, float) * freq * 2 ** o + 17.3 * o
        i = np.floor(q).astype(np.int64)
        f = q - i
        f = f * f * f * (f * (f * 6 - 15) + 10)
        x, y, z = i[..., 0], i[..., 1], i[..., 2]
        v = 0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                    v = v + w * _hash(x + dx, y + dy, z + dz, seed + o)
        total = total + amp * (v * 2 - 1)
        norm += amp
        amp *= gain
    return total / norm * 1.5


def cells(p, seeds, period=None):
    """Voronoi over explicit seeds: distance to the nearest border, index of the nearest seed."""
    p = np.asarray(p, float)
    d1 = np.full(p.shape[:-1], 1e9)
    d2 = d1.copy()
    idx = np.zeros(p.shape[:-1], int)
    for k, s in enumerate(seeds):
        d = p - s
        if period:
            d = d - np.round(d / period) * period
        d = np.sqrt((d * d).sum(-1))
        closer = d < d1
        d2 = np.where(closer, d1, np.minimum(d2, d))
        d1 = np.where(closer, d, d1)
        idx = np.where(closer, k, idx)
    return (d2 - d1) / 2, idx


def blur(a, r, wrap=True):
    """Gaussian blur through FFT; r in pixels."""
    h, w = a.shape[:2]
    pad = 0 if wrap else int(r * 3) + 1
    if pad:
        a = np.pad(a, [(pad, pad), (pad, pad)] + [(0, 0)] * (a.ndim - 2), mode='edge')
    H, W = a.shape[:2]
    k = np.exp(-2 * (np.pi * r) ** 2 * (np.fft.fftfreq(H)[:, None] ** 2 + np.fft.rfftfreq(W)[None, :] ** 2))
    if a.ndim == 3:
        out = np.stack([np.fft.irfft2(np.fft.rfft2(a[..., i]) * k, (H, W)) for i in range(a.shape[2])], -1)
    else:
        out = np.fft.irfft2(np.fft.rfft2(a) * k, (H, W))
    return out[pad:pad + h, pad:pad + w] if pad else out


def normal_map(height, strength, wrap=True):
    """height in texture widths, strength 1 = physically exact."""
    n = height.shape[1]
    if wrap:
        dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2
        dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2
    else:
        dy, dx = np.gradient(height)
    v = np.stack([-dx * n * strength, dy * n * strength, np.ones_like(height)], -1)
    return v / np.linalg.norm(v, axis=-1, keepdims=True) * .5 + .5


# ---------- painting by hand ----------

def curve(points, n=8):
    """Smooth path through a few points (Catmull-Rom), n steps between every two."""
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    parts = [.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t ** 2 + (3 * b - a - 3 * d + e) * t ** 3)
             for a, b, d, e in zip(p, p[1:], p[2:], p[3:])]
    return np.vstack(parts + [p[-2:-1]])


def stroke(shape, path, radius, soft=.8, wrap=False):
    """Coverage of a brush stroke, 0-1. path: (x, y) in pixels from the top left; radius may change along it. wrap: around x."""
    h, w = shape
    p = np.asarray(path, float)
    r = np.broadcast_to(radius, len(p)).astype(float)
    best = np.full(shape, 1e3)
    for shift in ((-w, 0, w) if wrap else (0,)):
        for (x0, y0), (x1, y1), r0, r1 in zip(p[:-1] + [shift, 0], p[1:] + [shift, 0], r[:-1], r[1:]):
            m = max(r0, r1) + soft + 1
            i0, i1 = max(int(min(x0, x1) - m), 0), min(int(max(x0, x1) + m) + 1, w)
            j0, j1 = max(int(min(y0, y1) - m), 0), min(int(max(y0, y1) + m) + 1, h)
            if i0 >= i1 or j0 >= j1:
                continue
            yy, xx = np.mgrid[j0:j1, i0:i1] + .5
            dx, dy = x1 - x0, y1 - y0
            t = np.clip(((xx - x0) * dx + (yy - y0) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
            d = np.hypot(xx - x0 - t * dx, yy - y0 - t * dy) - r0 - (r1 - r0) * t
            best[j0:j1, i0:i1] = np.minimum(best[j0:j1, i0:i1], d)
    return smooth(soft, -soft, best)


COBALT, OCHRE = ('#7f9ac2', '#213c74'), ('#dfbd72', '#b17a2e')


def pigment(base, mask, load=.8, tones=COBALT):
    """Ceramic colour under the glaze: paler where the brush carried little of it."""
    load = np.clip(np.broadcast_to(load, mask.shape), 0, 1)
    return mix(base, ramp(load, (0, tones[0]), (1, tones[1])), mask * (.7 + .3 * load))


# ---------- materials ----------

def image(name, pixels, data=False):
    pixels = np.clip(pixels, 0, 1)
    h, w = pixels.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    if data:
        img.colorspace_settings.name = 'Non-Color'
    out = np.ones((h, w, 4), np.float32)
    out[..., :3] = pixels[::-1]
    img.pixels.foreach_set(out.ravel())
    img.update()
    img.pack()
    return img


def orm(rough, metal=0.):
    rough = np.asarray(rough, float)
    return np.stack([np.ones_like(rough), rough, np.broadcast_to(metal, rough.shape)], -1)


def material(name, base=None, normal=None, orm=None, color=(1, 1, 1), rough=.6, metal=0., emit=None, strength=1., emit_color=None, double=False):
    """base, normal, orm and emit are arrays or already created images. Missing maps fall back to plain factors."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = not double
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes['Principled BSDF']

    def tex(kind, px, data):
        node = nodes.new('ShaderNodeTexImage')
        node.image = px if isinstance(px, bpy.types.Image) else image(f'{name}_{kind}', px, data)
        return node.outputs['Color']

    bsdf.inputs['Base Color'].default_value = (*np.power(color, 2.2), 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if base is not None:
        links.new(tex('base', base, False), bsdf.inputs['Base Color'])
    if normal is not None:
        node = nodes.new('ShaderNodeNormalMap')
        links.new(tex('normal', normal, True), node.inputs['Color'])
        links.new(node.outputs['Normal'], bsdf.inputs['Normal'])
    if orm is not None:
        split = nodes.new('ShaderNodeSeparateColor')
        links.new(tex('orm', orm, True), split.inputs['Color'])
        links.new(split.outputs['Green'], bsdf.inputs['Roughness'])
        links.new(split.outputs['Blue'], bsdf.inputs['Metallic'])
    if emit is not None:
        links.new(tex('emit', emit, False), bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = strength
    elif emit_color is not None:
        bsdf.inputs['Emission Color'].default_value = (*np.power(emit_color, 2.2), 1)
        bsdf.inputs['Emission Strength'].default_value = strength
    return m


# ---------- transforms ----------

def move(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def turn(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def grow(x, y=None, z=None):
    y, z = x if y is None else y, x if z is None else z
    return Matrix.Diagonal((x, y, z, 1))


# ---------- mesh pieces: each returns (verts, faces, uvs per face corner) ----------

def grid_faces(nu, nv, wrap_u=False):
    """Quads over a (nv+1) x (nu or nu+1) vertex grid, counter-clockwise with u right and v up."""
    w = nu if wrap_u else nu + 1
    return [(j * w + i, j * w + (i + 1) % w, (j + 1) * w + (i + 1) % w, (j + 1) * w + i) for j in range(nv) for i in range(nu)]


def box_uv(verts, faces, scale=1., offset=(0, 0), along=0):
    """Box projection, scale in texture repeats per unit; `along` swaps so the grain follows an axis."""
    v = np.asarray(verts, float)
    out = []
    for f in faces:
        p = v[list(f)]
        n = np.zeros(3)
        for i in range(1, len(p) - 1):
            n += np.cross(p[i] - p[0], p[i + 1] - p[0])
        k = int(np.argmax(np.abs(n)))
        axes = [a for a in range(3) if a != k]
        if along in axes:
            a, b = along, [x for x in axes if x != along][0]
        else:
            a, b = axes
        q = np.stack([p[:, a], p[:, b]], -1)
        # Keep the projection unmirrored so normal maps light correctly
        e = np.zeros(3)
        e[a] = 1
        g = np.zeros(3)
        g[b] = 1
        if np.dot(np.cross(e, g), n) < 0:
            q[:, 1] *= -1
        out.append(q * scale + np.asarray(offset))
    return out


def block(w, h, d, bevel=.02, jitter=0., seed=0, uv=1., along=0, chips=0.):
    """Bevelled box centred at the origin. chips pushes some corners in, as on fired brick."""
    gen = np.random.default_rng(seed)
    half = np.array([w, h, d]) / 2
    verts, index = [], {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                s = np.array([sx, sy, sz])
                shift = gen.uniform(-jitter, jitter, 3)
                cut = bevel * (1 + (gen.uniform(0, 1) ** 3) * chips)
                for k in range(3):
                    inset = np.full(3, cut)
                    inset[k] = 0
                    index[(sx, sy, sz, k)] = len(verts)
                    verts.append(s * (half - inset) + shift)
    faces = []

    def add(ids, out):
        p = np.array([verts[i] for i in ids])
        if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), out) < 0:
            ids = ids[::-1]
        faces.append(tuple(ids))

    for k in range(3):
        a, b = [x for x in range(3) if x != k]
        for s in (-1, 1):
            ring = []
            for sa, sb in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                key = [0, 0, 0]
                key[k], key[a], key[b] = s, sa, sb
                ring.append(index[(*key, k)])
            out = np.zeros(3)
            out[k] = s
            add(ring, out)
        for sa in (-1, 1):
            for sb in (-1, 1):
                lo, hi = [0, 0, 0], [0, 0, 0]
                lo[k], hi[k] = -1, 1
                lo[a] = hi[a] = sa
                lo[b] = hi[b] = sb
                add([index[(*lo, a)], index[(*hi, a)], index[(*hi, b)], index[(*lo, b)]], np.array(lo) + np.array(hi))
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                add([index[(sx, sy, sz, k)] for k in range(3)], np.array([sx, sy, sz]))
    verts = np.array(verts)
    return verts, faces, box_uv(verts, faces, uv, gen.uniform(0, 1, 2), along)


def lathe(profile, n=24, uv=(1, 1), wobble=0., seed=0, arc=360, close=False):
    """Revolves (radius, y) points listed bottom to top on the outside."""
    prof = np.asarray(profile, float)
    full = arc == 360
    ang = np.radians(np.linspace(0, arc, n + 1))
    if full:
        ang = ang[:-1]
    seg = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(prof, axis=0).T))])
    verts = []
    for r, y in prof:
        k = 1 + wobble * np.sin(ang * 2 + seed + y * 1.7) + wobble * .6 * np.sin(ang * 3 + seed * 2.1 + y * 3.1)
        verts += list(np.stack([np.sin(ang) * r * k, np.full_like(ang, y), np.cos(ang) * r * k], -1))
    m = len(prof) - 1
    faces = grid_faces(n, m, full)
    uvs = []
    for j in range(m):
        for i in range(n):
            uvs.append([(i / n * uv[0], seg[j] * uv[1]), ((i + 1) / n * uv[0], seg[j] * uv[1]),
                        ((i + 1) / n * uv[0], seg[j + 1] * uv[1]), (i / n * uv[0], seg[j + 1] * uv[1])])
    keep = [k for k, f in enumerate(faces) if not (prof[k // n][0] < 1e-6 and prof[k // n + 1][0] < 1e-6)]
    return np.array(verts), [faces[k] for k in keep], [uvs[k] for k in keep]


def tube(path, radius, n=8, uv=(1, 1), caps=True, flat=1.):
    """Sweeps a circle along points; radius may be one value per point. flat squashes the section."""
    path = np.asarray(path, float)
    radius = np.broadcast_to(radius, len(path))
    tangent = np.gradient(path, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
    side = np.cross(tangent[0], [0, 1, 0] if abs(tangent[0][1]) < .9 else [1, 0, 0])
    verts, length = [], 0
    lengths = []
    for i, p in enumerate(path):
        side = side - tangent[i] * np.dot(side, tangent[i])
        side /= np.linalg.norm(side)
        up = np.cross(tangent[i], side)
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)
        verts += list(p + radius[i] * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up * flat))
        length += np.linalg.norm(p - path[i - 1]) if i else 0
        lengths.append(length)
    faces = grid_faces(n, len(path) - 1, True)
    uvs = []
    for j in range(len(path) - 1):
        for i in range(n):
            uvs.append([(lengths[j] * uv[0], i / n * uv[1]), (lengths[j] * uv[0], (i + 1) / n * uv[1]),
                        (lengths[j + 1] * uv[0], (i + 1) / n * uv[1]), (lengths[j + 1] * uv[0], i / n * uv[1])])
    if caps:
        for ring, flip in ((range(n), True), (range((len(path) - 1) * n, len(path) * n), False)):
            ring = list(ring)[::-1] if flip else list(ring)
            faces.append(tuple(ring))
            uvs.append([(math.cos(2 * math.pi * i / n) * .1, math.sin(2 * math.pi * i / n) * .1) for i in range(n)])
    return np.array(verts), faces, uvs


def loft(rings, uv=1., offset=(0, 0), caps=(True, True)):
    """Joins closed rings of equal length, listed bottom to top, clockwise seen from above."""
    rings = [np.asarray(r, float) for r in rings]
    n = len(rings[0])
    verts = np.concatenate(rings)
    faces = [f[::-1] for f in grid_faces(n, len(rings) - 1, True)]
    around = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([rings[0], rings[0][:1]]), axis=0), axis=1))])
    up = np.concatenate([[0], np.cumsum([np.linalg.norm(b - a, axis=1).mean() for a, b in zip(rings, rings[1:])])])
    uvs = []
    for j in range(len(rings) - 1):
        for i in range(n):
            q = [(around[i], up[j]), (around[i + 1], up[j]), (around[i + 1], up[j + 1]), (around[i], up[j + 1])]
            uvs.append((np.array(q)[::-1]) * uv + offset)
    for keep, ids in zip(caps, (list(range(n)), list(range(len(verts) - n, len(verts)))[::-1])):
        if keep:
            faces.append(tuple(ids))
            uvs.append(verts[ids][:, [0, 2]] * uv + offset)
    return verts, faces, uvs


def square_ring(half, radius, y, corner=4, side=5, warp=0., seed=0):
    """Rounded square in the XZ plane, clockwise seen from above."""
    c = half - radius
    pts = []
    for q in range(4):
        a = math.pi / 2 * q
        d = np.array([math.cos(a), math.sin(a)])
        e = np.array([-d[1], d[0]])
        for t in np.linspace(-c, c, side + 1)[1:-1]:
            pts.append(d * half + e * t)
        for t in np.linspace(0, math.pi / 2, corner + 1):
            pts.append(d * (c + radius * math.cos(t)) + e * (c + radius * math.sin(t)))
    p = np.array(pts)
    p3 = np.column_stack([p[:, 0], np.full(len(p), y), p[:, 1]])
    if warp:
        p3[:, [0, 2]] *= (1 - warp * (.5 + .5 * noise3(p3 * [1, 0, 1] + seed, 5, 2)))[:, None]
    return p3


def sheet(fn, nu, nv, uv=(1, 1), offset=(0, 0)):
    """Surface from fn(u, v) -> (x, y, z), arrays over 0-1. Front is u x v."""
    u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
    x, y, z = np.broadcast_arrays(*fn(u, v))
    verts = np.stack([x, y, z], -1).reshape(-1, 3).astype(float)
    t = np.stack([u * uv[0] + offset[0], v * uv[1] + offset[1]], -1).reshape(-1, 2)
    faces = grid_faces(nu, nv)
    return verts, faces, [t[list(f)] for f in faces]


def prism(outline, depth, bevel=0., uv=1., offset=(0, 0)):
    """Extrudes a counter-clockwise XY outline from z=-depth to z=0, bevelled at the front."""
    o = np.asarray(outline, float)
    n = len(o)
    before, after = np.roll(o, 1, 0), np.roll(o, -1, 0)

    def normal(a, b):
        d = b - a
        d = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
        return np.stack([d[:, 1], -d[:, 0]], -1)
    out = normal(before, o) + normal(o, after)
    out /= np.maximum((out ** 2).sum(1, keepdims=True) / 2, .4)
    rings = [(o, -depth), (o, -bevel), (o - out * bevel, 0)] if bevel else [(o, -depth), (o, 0)]
    verts = np.concatenate([np.column_stack([r, np.full(n, z)]) for r, z in rings])
    faces = grid_faces(n, len(rings) - 1, True)
    faces.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    return verts, faces, box_uv(verts, faces, uv, offset)


# ---------- builder ----------

class Build:
    """Collects pieces into one object with per-corner normals and vertex colours."""

    def __init__(self, name, *materials):
        self.name, self.materials = name, materials
        self.verts, self.faces, self.uvs, self.mats, self.normals, self.colors = [], [], [], [], [], []
        self.count = 0

    def add(self, piece, at=None, mat=0, tint=1., sharp=40, bias=1., tints=None, warp=None):
        """sharp: crease angle, 0 = flat. bias > 1 lets large faces own the normals. tints: per vertex."""
        verts, faces, uvs = piece
        verts = np.asarray(verts, float)
        if at is not None:
            m = np.array(at)
            verts = verts @ m[:3, :3].T + m[:3, 3]
            if np.linalg.det(m[:3, :3]) < 0:
                faces, uvs = [f[::-1] for f in faces], [u[::-1] for u in uvs]
        if warp:
            verts = warp(verts)
        self.normals += corner_normals(verts, faces, sharp, bias)
        self.faces += [tuple(i + self.count for i in f) for f in faces]
        self.uvs += [np.asarray(u, float) for u in uvs]
        self.mats += list(mat) if isinstance(mat, (list, tuple)) else [mat] * len(faces)
        self.verts.append(verts)
        c = np.broadcast_to(np.asarray(tint, float), (len(verts), 3)) if tints is None else np.asarray(tints, float)
        self.colors.append(c)
        self.count += len(verts)
        return self

    def tree(self):
        return BVHTree.FromPolygons([Vector(v) for v in np.concatenate(self.verts)], self.faces)

    def make(self, ao=0., reach=1., others=(), floor=None, origin=(0, 0, 0), paint=None, rays=48, colors=True):
        """ao: strength of the occlusion painted into vertex colours. paint(verts, colors) edits them."""
        verts = np.concatenate(self.verts)
        colors_ = np.concatenate(self.colors).copy()
        if ao:
            colors_ *= occlusion(verts, self.faces, self.normals, [self.tree(), *others], reach, floor, rays, ao)[:, None]
        if paint:
            colors_ = paint(verts, colors_)
        o = np.asarray(origin, float)
        me = bpy.data.meshes.new(self.name)
        q = verts - o
        me.from_pydata(np.stack([q[:, 0], -q[:, 2], q[:, 1]], -1).tolist(), [], self.faces)
        layer = me.uv_layers.new(name='UVMap')
        flat = np.concatenate(self.uvs)
        layer.uv.foreach_set('vector', flat.astype(np.float32).ravel())
        for m in self.materials:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', self.mats)
        me.polygons.foreach_set('use_smooth', [True] * len(self.faces))
        if colors:
            attr = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
            attr.data.foreach_set('color', np.column_stack([np.clip(colors_, 0, 1), np.ones(len(verts))]).astype(np.float32).ravel())
            me.color_attributes.active_color = attr
        n = np.concatenate(self.normals)
        me.normals_split_custom_set(np.stack([n[:, 0], -n[:, 2], n[:, 1]], -1).tolist())
        ob = bpy.data.objects.new(self.name, me)
        ob.location = (o[0], -o[2], o[1])
        bpy.context.scene.collection.objects.link(ob)
        return ob


def corner_normals(verts, faces, sharp, bias):
    fn = np.zeros((len(faces), 3))
    for k, f in enumerate(faces):
        p = verts[list(f)]
        fn[k] = np.cross(p - p[0], np.roll(p, -1, 0) - p[0]).sum(0)
    area = np.linalg.norm(fn, axis=1)
    unit = fn / np.maximum(area, 1e-12)[:, None]
    if not sharp:
        return [np.repeat(unit[k][None], len(f), 0) for k, f in enumerate(faces)]
    around = {}
    for k, f in enumerate(faces):
        for i in f:
            around.setdefault(i, []).append(k)
    limit = math.cos(math.radians(sharp))
    weight = area ** bias
    out = []
    for k, f in enumerate(faces):
        rows = np.empty((len(f), 3))
        for j, i in enumerate(f):
            ks = around[i]
            keep = [q for q in ks if q == k or unit[q] @ unit[k] >= limit]
            v = (unit[keep] * weight[keep][:, None]).sum(0)
            length = np.linalg.norm(v)
            rows[j] = v / length if length > 1e-12 else unit[k]
        out.append(rows)
    return out


def occlusion(verts, faces, normals, trees, reach, floor, rays, strength):
    normal = np.zeros_like(verts)
    for f, n in zip(faces, normals):
        for i, v in zip(f, n):
            normal[i] += v
    normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
    return shade(verts, normal, trees, reach, floor, rays, strength)


def shade(points, normal, trees, reach, floor=None, rays=48, strength=1.):
    """Light left at every point after casting a hemisphere of rays."""
    i = np.arange(rays) + .5
    r, a = np.sqrt(i / rays), i * 2.399963
    local = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], -1)
    out = np.ones(len(points))
    for k, (p, n) in enumerate(zip(points, normal)):
        t = np.cross(n, [0, 0, 1] if abs(n[2]) < .9 else [1, 0, 0])
        t /= np.linalg.norm(t)
        dirs = local @ np.stack([t, np.cross(n, t), n])
        start = Vector(p + n * .004 * max(1, reach))
        hit = 0
        for d in dirs:
            best = reach
            if floor is not None and d[1] < -1e-3:
                best = min(best, (floor - start.y) / d[1])
            dv = Vector(d)
            for tree in trees:
                h = tree.ray_cast(start, dv, best)
                if h[3] is not None:
                    best = min(best, h[3])
            hit += 1 - max(best, 0) / reach
        out[k] = 1 - strength * hit / rays
    return out


# ---------- die-like cubes with painted faces ----------

# Atlas order; image right and image up of every face as seen from outside
FACES = [((1, 0, 0), (0, 0, -1), (0, 1, 0)), ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), ((0, 1, 0), (1, 0, 0), (0, 0, -1)),
         ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (-1, 0, 0), (0, 1, 0))]


def rounded(s, t, radius, face):
    """Position and normal on a rounded unit cube for planar face coordinates in -.5..5."""
    n, r, u = (np.array(a, float) for a in FACES[face])
    c = .5 - radius
    dx, dy = s - np.clip(s, -c, c), t - np.clip(t, -c, c)
    k = np.minimum(1, radius * .8 / np.maximum(np.hypot(dx, dy), 1e-9))
    dx, dy = dx * k, dy * k
    dz = np.sqrt(np.maximum(radius ** 2 - dx ** 2 - dy ** 2, 1e-9))
    normal = (dx[..., None] * r + dy[..., None] * u + dz[..., None] * n) / radius
    pos = np.clip(s, -c, c)[..., None] * r + np.clip(t, -c, c)[..., None] * u + c * n + normal * radius
    return pos, normal


def face_pixels(size):
    """Planar coordinates of the pixels of one face, row 0 on top."""
    a = (np.arange(size) + .5) / size - .5
    s, t = np.meshgrid(a, -a)
    return s, t


def atlas(paint, size=256, radius=.14):
    """Calls paint(face, s, t, position) -> dict of arrays, and packs every map into the 3x2 layout."""
    s, t = face_pixels(size)
    maps = {}
    for f in range(6):
        for key, px in paint(f, s, t, rounded(s, t, radius, f)[0]).items():
            shape = (size * 2, size * 3) + px.shape[2:]
            row, col = divmod(f, 3)
            maps.setdefault(key, np.zeros(shape))[row * size:(row + 1) * size, col * size:(col + 1) * size] = px
    return maps


def atlas_normal(height, size, strength=1.):
    """Normal map per face, height in cube units."""
    out = np.zeros(height.shape + (3,))
    for f in range(6):
        row, col = divmod(f, 3)
        area = (slice(row * size, (row + 1) * size), slice(col * size, (col + 1) * size))
        out[area] = normal_map(height[area], strength, wrap=False)
    return out


def cube(name, mat, flat=3, round_=4, radius=.14, displace=None):
    """Rounded cube on the 3x2 atlas. displace(face, s, t, pos) moves vertices along the normal."""
    c = .5 - radius
    edge = c + radius * np.tan(np.radians(np.linspace(0, 45, round_ + 1)))[1:]
    line = np.concatenate([-edge[::-1], np.linspace(-c, c, flat + 1), edge])
    m = len(line)
    b = Build(name, mat)
    verts, faces, uvs, normals = [], [], [], []
    keys = {}
    for f, (n, r, u) in enumerate(FACES):
        n, r, u = (np.array(a, float) for a in (n, r, u))
        x, y = np.meshgrid(line, line)
        dx, dy = x - np.clip(x, -c, c), y - np.clip(y, -c, c)
        d = np.stack([dx, dy, np.full_like(dx, radius)], -1)
        d /= np.linalg.norm(d, axis=-1, keepdims=True)
        normal = d[..., :1] * r + d[..., 1:2] * u + d[..., 2:] * n
        pos = np.clip(x, -c, c)[..., None] * r + np.clip(y, -c, c)[..., None] * u + c * n + normal * radius
        s, t = pos @ r, pos @ u
        if displace:
            pos = pos + normal * displace(f, s, t, pos)[..., None]
        ids = np.empty((m, m), int)
        for j in range(m):
            for i in range(m):
                key = tuple(np.round(pos[j, i], 5))
                if key not in keys:
                    keys[key] = len(verts)
                    verts.append(pos[j, i])
                ids[j, i] = keys[key]
        row, col = divmod(f, 3)
        uu, vv = (col + s + .5) / 3, 1 - (row + .5 - t) / 2
        for j in range(m - 1):
            for i in range(m - 1):
                quad = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
                faces.append(tuple(ids[q] for q in quad))
                uvs.append(np.array([(uu[q], vv[q]) for q in quad]))
                normals.append(np.array([normal[q] for q in quad]))
    b.verts, b.faces, b.uvs, b.normals = [np.array(verts)], faces, uvs, normals
    b.mats, b.colors, b.count = [0] * len(faces), [np.ones((len(verts), 3))], len(verts)
    return b


# ---------- surfaces: tileable (base, normal, orm) ----------

def surface(name, base, height, rough, metal=0., strength=1., **kw):
    return material(name, base, normal_map(height, strength), orm(rough, metal), **kw)


def terracotta(n=512, tone=('#7a4a35', '#a06a4d', '#bb8a69'), seed=1, pits=1.):
    big, fine = tile_noise(n, 2, 5, .6, seed), tile_noise(n, 40, 3, .7, seed + 1)
    streak = tile_noise(n, 5, 4, .6, seed + 2, (1, 5))
    speck = smooth(.95, 1.35, tile_noise(n, 34, 2, .5, seed + 3))
    pit = smooth(.85, 1.2, tile_noise(n, 22, 3, .6, seed + 4)) * pits
    base = ramp(.5 + big * .3 + streak * .14 + fine * .1, (0, tone[0]), (.5, tone[1]), (1, tone[2]))
    base = mix(base, base * .45, pit * .8)
    base = mix(base, rgb('#e2b48e'), speck * .35)
    height = big * .0012 + streak * .0008 + fine * .0007 - pit * .004
    return base, height, np.clip(.84 + fine * .06 - big * .05, .6, 1)


def wood(n=512, tone=('#4a2f1a', '#8a6038', '#b98d58'), seed=11, bands=9, cracks=1., age=0., wander=1.):
    """Olive wood: grain along x, dark wandering bands, a few splits."""
    y = np.arange(n)[:, None] / n
    x = np.arange(n)[None, :] / n
    warp = (tile_noise(n, 1.4, 3, .5, seed, (1, .8)) * .055 + tile_noise(n, 3, 3, .5, seed + 1, (1.6, 1)) * .02) * wander
    w = y + warp + 0 * x
    rings = .5 + .5 * np.sin(2 * np.pi * (bands * w) + 1.8 * np.sin(2 * np.pi * 3 * w + 1))
    rings = .65 * rings ** 1.6 + .35 * (.5 + .5 * np.sin(2 * np.pi * bands * 4 * w))
    fibre = tile_noise(n, 40, 3, .7, seed + 2, (14, 1))
    patch = tile_noise(n, 2, 3, .5, seed + 3, (2.5, 1))
    split = smooth(1.05, 1.5, tile_noise(n, 9, 3, .6, seed + 4, (12, 1))) * cracks
    t = .62 - rings * .42 + fibre * .1 + patch * .13
    base = ramp(t, (0, tone[0]), (.5, tone[1]), (1, tone[2]))
    if age:
        grey = base.mean(-1, keepdims=True)
        base = lerp(base, lerp(grey * np.array([1.08, 1.0, .88]), rgb('#a4967f'), .35), age)
    base = mix(base, base * .3, split)
    height = fibre * .0007 - rings * .0008 * (1 + age) - split * .005
    return base, height, np.clip(.56 + fibre * .06 + rings * .08 + split * .3 + age * .2, .3, 1)


def stone(n=512, tone=('#8d8372', '#b5aa95', '#d0c7b3'), seed=21):
    big, mid, fine = tile_noise(n, 2, 5, .65, seed), tile_noise(n, 9, 4, .6, seed + 1), tile_noise(n, 60, 2, .7, seed + 2)
    pit = smooth(.9, 1.4, tile_noise(n, 18, 4, .7, seed + 3))
    vein = 1 - smooth(0, .07, np.abs(tile_noise(n, 2, 5, .55, seed + 4)))
    base = ramp(.5 + big * .28 + mid * .13 + fine * .08, (0, tone[0]), (.5, tone[1]), (1, tone[2]))
    base = mix(base, rgb('#a5825a'), vein * .22)
    base = mix(base, base * .5, pit * .8)
    return base, big * .001 + mid * .0011 + fine * .0004 - pit * .004, np.clip(.8 + fine * .06 - big * .06, .5, 1)


def plaster(n=512, tone=('#cfc3ac', '#e9e0cf', '#f5efe3'), seed=31):
    """Lime wash: brushed coats, faint damp stains, hairline cracks."""
    big = tile_noise(n, 1.5, 5, .6, seed)
    brush = tile_noise(n, 14, 4, .6, seed + 1, (3, 1)) * .5 + tile_noise(n, 14, 4, .6, seed + 2, (1, 3)) * .5
    lump = tile_noise(n, 5, 3, .5, seed + 3)
    crack = (1 - smooth(0, .022, np.abs(tile_noise(n, 3, 5, .6, seed + 4)))) * smooth(.1, .9, tile_noise(n, 2, 2, .5, seed + 5))
    base = ramp(.58 + big * .24 + brush * .13, (0, tone[0]), (.5, tone[1]), (1, tone[2]))
    base = mix(base, base * .62, crack * .7)
    return base, lump * .0035 + brush * .0012 + big * .003 - crack * .002, np.clip(.88 + brush * .05, .6, 1)


def azulejo(n=512, seed=61):
    """Two by two hand-painted tiles: cobalt star, ochre heart, olive leaves, on tin white."""
    yy, xx = (np.mgrid[0:n, 0:n] + .5) / n * 2
    kx, ky = np.floor(xx).astype(int), np.floor(yy).astype(int)
    x, y = (xx % 1) * 2 - 1, (yy % 1) * 2 - 1
    wob = tile_noise(n, 7, 3, .5, seed) * .018
    r, a = np.hypot(x, y) + wob, np.arctan2(y, x)
    ax, ay = np.abs(x), np.abs(y)
    wash = tile_noise(n, 9, 4, .6, seed + 1)
    hue = _hash(kx, ky, ky * 0, seed)
    base = ramp(.5 + wash * .12 + hue * .15, (0, '#d6ccb6'), (1, '#efe8d8'))

    def paint(base, code, mask, body=.88):
        return mix(base, rgb(code) * (1 + .14 * wash[..., None]), mask * (body + wash * .1))
    e = .022
    corner = np.hypot(1 - ax, 1 - ay) + wob
    base = paint(base, '#b98a3e', smooth(.30 + e, .30 - e, corner))
    base = paint(base, '#2c4a7c', smooth(.055, .055 - e, np.abs(corner - .40)))
    base = paint(base, '#2c4a7c', smooth(.028, .010, np.abs(corner - .52)), .7)
    star = .30 + .30 * np.abs(np.cos(2 * a)) ** 1.6
    base = paint(base, '#2c4a7c', smooth(star + e, star - e, r))
    base = paint(base, '#e8dfca', smooth(star * .62 + e, star * .62 - e, r))
    base = paint(base, '#b98a3e', smooth(.15 + e, .15 - e, r))
    leaf = np.hypot((np.abs(ax - ay)) * 2.6, (ax + ay) / 2 - .42)
    base = paint(base, '#6f7a4c', smooth(.13 + e, .13 - e, leaf + wob) * (r > .3))
    edge = np.minimum(1 - ax, 1 - ay)
    joint = smooth(.030, .018, edge + wob * .4)
    base = mix(base, rgb('#a79a83') * (1 + wash[..., None] * .1), joint)
    height = -joint * .004 + tile_noise(n, 5, 2, .5, seed + 2) * .0012 + (hue - .5) * (x * .001)
    return base, height, .2 + joint * .65


def iron(n=512, seed=41, rust=.5):
    big, mid, fine = tile_noise(n, 3, 5, .6, seed), tile_noise(n, 9, 4, .6, seed + 1), tile_noise(n, 50, 3, .7, seed + 2)
    r = smooth(.75 - rust, 1.5 - rust, big * .6 + mid * .6 + fine * .25)
    base = mix(ramp(.5 + mid * .3 + fine * .15, (0, '#3f3b36'), (.5, '#5f5952'), (1, '#80786d')),
               ramp(.5 + fine * .3 + mid * .2, (0, '#4a2a1a'), (.5, '#74452a'), (1, '#93613c')), r)
    dent = tile_noise(n, 5, 2, .5, seed + 3)
    return base, dent * .003 + mid * .0006 + r * fine * .001, np.clip(.5 + r * .38 + fine * .06, .3, 1), (1 - r) * .6


# ---------- scene ----------

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def empty(name, x, y, z, rx=0, ry=0):
    """Marks where the origin of an object goes, with its tilt in degrees."""
    ob = bpy.data.objects.new(name, None)
    m = move(x, y, z) @ turn('Y', ry) @ turn('X', rx)
    c = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    ob.matrix_world = c @ m @ c.inverted()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def export(name, quality=75, extras=False):
    path = os.path.join(MODELS, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='JPEG', export_image_quality=quality,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False,
                              export_apply=False, export_yup=True, export_extras=extras)
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
    print(f'EXPORT {name}: {os.path.getsize(path) / 1024:.0f} KB, {tris} tris')
