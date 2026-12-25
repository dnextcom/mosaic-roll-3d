"""Solids carved from a distance function, then decimated and baked onto the 3x2 atlas of the dice.

A shape takes points (..., 3) in game axes and returns their distance to the surface, negative inside.
"""
from types import SimpleNamespace

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import common as c
from common import Build

AXES = np.array(c.FACES, float)  # normal, image right and image up of every side


# ---------- distances ----------

def box(p, half, r=0.):
    """Box with rounded edges; r may change from point to point."""
    q = np.abs(p) - np.asarray(half, float) + np.asarray(r)[..., None]
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def union(a, b, k=0.):
    """Joins two shapes, with a fillet of size k."""
    if not k:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def cut(a, b, k=0.):
    """Removes b from a, rounding the edge by k."""
    return -union(-a, b, k)


def plates(d, p, half=.5, wide=.31, r=.012, k=.0):
    """Adds the six flat plates."""
    return union(d, box(np.sort(np.abs(p), -1), (wide, wide, half), r), k)


def beyond(p):
    """How far out from the centre of its side a point is: 0.3 at the border of the plate, 0.5 at the outline."""
    return np.sort(np.abs(p), -1)[..., 1]


def side(p):
    """Planar coordinates on the side each point belongs to: s and t as painted, height above the centre, side."""
    k = np.abs(p).argmax(-1)
    f = k * 2 + (np.take_along_axis(p, k[..., None], -1)[..., 0] < 0)
    n, r, u = (AXES[f, i] for i in range(3))
    return (p * r).sum(-1), (p * u).sum(-1), (p * n).sum(-1), f


# ---------- meshing ----------

def net(shape, res=120, half=.545, block=8):
    """Surface nets over a cubic grid. Only the blocks that may hold the surface are evaluated."""
    n = -(-res // block) * block
    a = np.linspace(-half, half, n + 1)
    step = a[1] - a[0]
    mid = a[:-1:block] + step * block / 2
    centre = np.stack(np.meshgrid(mid, mid, mid, indexing='ij'), -1)
    rough = shape(centre)
    d = np.repeat(np.repeat(np.repeat(np.sign(rough), block, 0), block, 1), block, 2)
    d = np.pad(d, (0, 1), mode='edge')
    todo = np.zeros_like(d, bool)
    for i, j, k in np.argwhere(np.abs(rough) < step * block * 1.35):
        todo[i * block:(i + 1) * block + 1, j * block:(j + 1) * block + 1, k * block:(k + 1) * block + 1] = True
    ids = np.argwhere(todo)
    d[todo] = np.concatenate([shape(a[part]) for part in np.array_split(ids, max(1, len(ids) // 250000))])
    inside = d < 0
    total, count, quads = np.zeros((n ** 3, 3)), np.zeros(n ** 3), []
    for axis in range(3):
        e = np.eye(3, dtype=int)
        u, v = e[(axis + 1) % 3], e[(axis + 2) % 3]
        lo = tuple(slice(0, -1) if k == axis else slice(None) for k in range(3))
        hi = tuple(slice(1, None) if k == axis else slice(None) for k in range(3))
        g = np.argwhere(inside[lo] != inside[hi])
        g = g[((g > 0) | (e[axis] == 1)).all(1) & (g < n).all(1)]
        d0, d1 = d[tuple(g.T)], d[tuple((g + e[axis]).T)]
        at = a[g] + (d0 / (d0 - d1))[:, None] * step * e[axis]
        around = np.stack([(q[:, 0] * n + q[:, 1]) * n + q[:, 2] for q in (g, g - u, g - u - v, g - v)], -1)
        for ring in around.T:
            count += np.bincount(ring, minlength=n ** 3)
            for k in range(3):
                total[:, k] += np.bincount(ring, at[:, k], n ** 3)
        quads.append(np.where((d0 < 0)[:, None], around, around[:, ::-1]))
    used = np.flatnonzero(count)
    where = np.zeros(n ** 3, int)
    where[used] = np.arange(len(used))
    return total[used] / count[used][:, None], where[np.concatenate(quads)]


def reduce(verts, faces, tris):
    """Collapses edges until the triangle budget is met."""
    faces = np.asarray(faces)
    m, size = faces.shape
    me = bpy.data.meshes.new('raw')
    me.vertices.add(len(verts))
    me.vertices.foreach_set('co', verts.ravel())
    me.loops.add(m * size)
    me.loops.foreach_set('vertex_index', faces.ravel())
    me.polygons.add(m)
    me.polygons.foreach_set('loop_start', np.arange(m) * size)
    me.update(calc_edges=True)
    ob = bpy.data.objects.new('raw', me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new('less', 'DECIMATE')
    mod.ratio, mod.use_collapse_triangulate = tris / (m * (size - 2)), True
    low = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    v, f = np.empty(len(low.vertices) * 3), np.empty(len(low.loops), int)
    low.vertices.foreach_get('co', v)
    low.loops.foreach_get('vertex_index', f)
    bpy.data.objects.remove(ob)
    v, f = v.reshape(-1, 3), f.reshape(-1, 3)
    area = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1)
    return v, f[area > 1e-9]


# ---------- baking ----------

def slope(shape, p, e=.0025):
    """Outward normal of the shape."""
    g = np.stack([shape(p + d) - shape(p - d) for d in np.eye(3) * e], -1)
    return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)


def shoot(tree, start, way):
    way = Vector(way)
    hits = [tree.ray_cast(q, way) for q in start.reshape(-1, 3).tolist()]
    far = np.array([np.nan if h[3] is None else h[3] for h in hits])
    return far.reshape(start.shape[:-1]), np.array([-1 if h[2] is None else h[2] for h in hits]).reshape(start.shape[:-1])


def seen(tree, size):
    """What every texel of the six sides looks at: position on the solid. Texels past the outline borrow from inside."""
    s, t = c.face_pixels(size)
    out = np.empty((6, size, size, 3))
    for f, (n, r, u) in enumerate(AXES):
        a, b = s.copy(), t.copy()
        far = np.full(s.shape, np.nan)
        for _ in range(40):
            miss = np.isnan(far)
            if not miss.any():
                break
            q = a[miss][:, None] * r + b[miss][:, None] * u + n
            far[miss] = shoot(tree, q, -n)[0]
            miss = np.isnan(far)
            a[miss] *= .975
            b[miss] *= .975
        out[f] = a[..., None] * r + b[..., None] * u + (1 - far)[..., None] * n
    return out


def unwrap(verts, faces, look):
    """Every triangle goes to the side it faces, or to the next one if something hides it from there."""
    size = look.shape[1]
    p = verts[faces]
    mid = p.mean(1)
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    facing = n @ AXES[:, 0].T
    col = np.clip(((mid @ AXES[:, 1].T + .5) * size).astype(int), 0, size - 1)
    row = np.clip(((.5 - mid @ AXES[:, 2].T) * size).astype(int), 0, size - 1)
    f = np.arange(6)
    top = (look[f[None], row, col] * AXES[:, 0]).sum(-1)
    hidden = top - mid @ AXES[:, 0].T > .015
    home = np.where((facing > .05) & ~hidden, facing + 2, facing).argmax(1)
    s, t = (p * AXES[home, 1][:, None]).sum(-1), (p * AXES[home, 2][:, None]).sum(-1)
    uv = np.stack([(home[:, None] % 3 + s + .5) / 3, 1 - (home[:, None] // 3 + .5 - t) / 2], -1)
    return home, uv


def tilt(smooth, flat, gu, gv, target):
    """Tangent-space normals that turn the interpolated normal of a triangle into `target`.

    Uses the frame three.js derives from the UVs: gu and gv are their gradients over the triangle, `flat` its own normal.
    """
    across = (smooth * flat).sum(-1, keepdims=True)
    tu = gu * across - flat * (smooth * gu).sum(-1, keepdims=True)
    tv = gv * across - flat * (smooth * gv).sum(-1, keepdims=True)
    scale = 1 / np.sqrt(np.maximum(np.maximum((tu * tu).sum(-1), (tv * tv).sum(-1)), 1e-12))[..., None]
    frame = np.stack([tu * scale, tv * scale, smooth], -1)
    good = np.abs(np.linalg.det(frame)) > .02
    out = np.zeros_like(target)
    out[..., 2] = 1
    out[good] = np.linalg.solve(frame[good], target[good][..., None])[..., 0]
    out[..., 2] = np.maximum(out[..., 2], .08)
    return out / np.linalg.norm(out, axis=-1, keepdims=True) * .5 + .5


def lean(faces, verts, normals, look, target):
    """Normal map of the six sides: what the light mesh is missing."""
    tree = BVHTree.FromPolygons(verts.tolist(), faces.tolist())
    out = np.empty(look.shape)
    corner = np.array(normals)
    for f, (n, r, u) in enumerate(AXES):
        q = look[f]
        start = q + n * (1.2 - (q @ n))[..., None]
        far, k = shoot(tree, start, -n)
        # Texels just past the light mesh take the nearest triangle
        for j, i in np.argwhere(k < 0):
            k[j, i] = tree.find_nearest(q[j, i])[2]
        a, b, d = (verts[faces[k, i]] for i in range(3))
        g = np.cross(b - a, d - a)
        area = np.maximum((g * g).sum(-1), 1e-16)
        hit = np.where(np.isnan(far)[..., None], q, start - n * np.nan_to_num(far)[..., None])
        w1 = (np.cross(hit - a, d - a) * g).sum(-1) / area
        w2 = (np.cross(b - a, hit - a) * g).sum(-1) / area
        w = np.clip(np.stack([1 - w1 - w2, w1, w2], -1), 0, 1)
        smooth = (corner[k] * w[..., None]).sum(-2)
        smooth /= np.maximum(np.linalg.norm(smooth, axis=-1, keepdims=True), 1e-9)
        g /= np.sqrt(area)[..., None]
        out[f] = tilt(smooth, g, np.broadcast_to(r / 3, g.shape), np.broadcast_to(u / 2, g.shape), target[f])
    return out


def pack(tiles):
    """Six square images into the 3x2 atlas."""
    return np.concatenate([np.concatenate(list(tiles[k:k + 3]), 1) for k in (0, 3)], 0)


def carve(name, shape, paint, ink, tris=3300, res=128, size=256, shadow=.75, reach=.22, quality=75):
    """Builds, bakes and exports a die. paint(q) returns base, rough and optionally metal and a fine height.

    q holds p, n, the side f with its planar s and t, `rim` (distance from the centre of the side, as in beyond),
    `plate` (fades from 1 to 0 past the plate), `worn` (1 on edges that stick out) and `deep` (1 in recesses).
    """
    c.reset()
    raw = net(shape, res)
    look = seen(BVHTree.FromPolygons(raw[0].tolist(), raw[1].tolist()), size)
    verts, faces = reduce(*raw, tris)
    home, uv = unwrap(verts, faces, look)
    b = Build(name)
    # One normal per vertex keeps the file small; the baked map restores the creases
    b.add((verts, faces.tolist(), list(uv)), sharp=179, bias=2)

    n = slope(shape, look)
    s, t = (np.broadcast_to(a, look.shape[:-1]) for a in c.face_pixels(size))
    h = .02
    rim = np.maximum(np.abs(s), np.abs(t))
    q = SimpleNamespace(p=look, n=n, s=s, t=t, f=np.arange(6)[:, None, None] * np.ones_like(s, int), rim=rim, plate=c.smooth(.34, .295, rim),
                        worn=np.clip((shape(look - n * h) + h) / h * 1.6, 0, 1), deep=np.clip((h - shape(look + n * h)) / h * 1.6, 0, 1))
    k = 4
    coarse = look[:, k // 2::k, k // 2::k].reshape(-1, 3)
    low = BVHTree.FromPolygons(verts.tolist(), faces.tolist())
    light = c.shade(coarse + n[:, k // 2::k, k // 2::k].reshape(-1, 3) * .004, n[:, k // 2::k, k // 2::k].reshape(-1, 3), [low], reach, None, 40, shadow)
    q.light = np.stack([enlarge(x, k) for x in light.reshape(6, size // k, size // k)])
    maps = paint(q)

    fine = maps.get('height')
    if fine is not None:
        gy, gx = np.gradient(fine, 1 / size, axis=(1, 2))
        g = gx[..., None] * AXES[:, 1][:, None, None] - gy[..., None] * AXES[:, 2][:, None, None]
        n = n - (g - n * (g * n).sum(-1, keepdims=True))
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
    base = maps['base'] * c.mix(np.array([.62, .55, .5]), np.ones(3), q.light) ** (1 - q.light[..., None])
    base = base * q.light[..., None] ** .8
    # Gloss changes slowly: half the pixels are enough
    rough, metal = (np.broadcast_to(x, s.shape).reshape(6, size // 2, 2, size // 2, 2).mean((2, 4)) for x in (maps['rough'], maps.get('metal', 0.)))
    m = c.material(name, pack(base), pack(lean(faces, verts, b.normals, look, n)), c.orm(pack(rough), pack(metal)))
    b.materials = (m,)
    ob = b.make(colors=False)
    ob['figure'] = ink
    c.export(name, quality, extras=True)


def enlarge(a, k):
    """Smooth upscaling of a small square image."""
    n = a.shape[0]
    x = np.clip((np.arange(n * k) + .5) / k - .5, 0, n - 1)
    i = np.minimum(x.astype(int), n - 2)
    f = x - i
    a = a[i] * (1 - f)[:, None] + a[i + 1] * f[:, None]
    return a[:, i] * (1 - f) + a[:, i + 1] * f
