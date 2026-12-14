# lis-module 1.2.0, stage 2 of 2: grains on the CAD's own surfaces, each with its face's normal, and on its
# feature edges.
#
#   python bake/sample.py TRIANGLES.npz OUT.bin OUT.shape.bin
#
# bake/lis_module.py (stage 1, FreeCAD) calls it with the module's triangles, part by part. Seeded (7); NumPy
# and SciPy as pinned in visual.json `bake.tools`.
#
#   1. Each part's triangles are welded (vertices within WELD mm are one), so two triangles know they share
#      an edge. An edge between faces that turn more than SHARP degrees, or with a single triangle, is a
#      feature edge: the outline a drawing of the part would have.
#   2. Faces: candidates are thrown on the triangles at random, by area and the part's weight, OVER times as
#      many as wanted; then the candidate nearest to another (against the spacing wanted where it lies) is
#      dropped, again and again, until the wanted number is left. What is left is evenly spread (no clumps,
#      no holes: a mat reads as a sheet, not as speckle) and every grain is ON a triangle: none is moved.
#   3. Edges: grains along the feature edges, evenly, a share EDGE of each group's; the builder draws them
#      brighter and finer.
#   4. As 1.0.0: the mats and panels run 2.2 m from the cold box; only z > CUT is kept, thinning out over the
#      first FADE mm.
#
# Out, as 1.1.0's: OUT.bin, little-endian Int16 [x, y, z, group] in TENTHS of a millimetre, shuffled (every
# k-th grain is an even thinning); OUT.shape.bin, Uint8 [nx, ny, nz, edge] (the normal as 127.5 + 127.5 n;
# edge 254 on a feature edge, where the normal is the mean of the faces that meet there, 0 on a face).
import sys
import numpy as np
from scipy.spatial import cKDTree

SRC, OUT, OUT_SHAPE = sys.argv[1:4]
SEED = 7
# grains per group (296 000 in all: under the stage's 300 000 for one form at tier 0) and the share of them
# on feature edges. 0 mats 1 and 3, 1 panels and end pieces, 2 the cold box, 3 flex circuits, connectors and
# the electronics box, 4 cooling, 5 the light injection block, 6 mats 2 and 4, 7 the injection fibres
COUNT = {0: 56000, 1: 42500, 2: 84000, 3: 40000, 4: 2200, 5: 5800, 6: 56500, 7: 9000}
EDGE = {0: 0.06, 1: 0.14, 2: 0.20, 3: 0.22, 4: 0.15, 5: 0.25, 6: 0.06, 7: 0.0}
OVER = 3                     # candidates thrown per face grain kept
WELD = 0.02                  # mm
SHARP = 32.0                 # degrees between two faces' normals: a feature edge
CUT, FADE = -1000.0, 500.0   # keep z > CUT; thin out over the first FADE mm

rng = np.random.default_rng(SEED)
D = np.load(SRC)
V, T, PART, DENS, GROUP = D['verts'], D['tris'], D['part'], D['dens'], D['group']
fade = lambda z: np.clip((z - CUT) / FADE, 0.0, 1.0)

# ---- 1. per part: weld, normals, areas, feature edges ------------------------------------------------
tri_a, tri_b, tri_c, tri_n, tri_w, tri_g = [], [], [], [], [], []
edge_a, edge_b, edge_n, edge_w, edge_g = [], [], [], [], []
order = np.argsort(PART, kind='stable')
bounds = np.searchsorted(PART[order], np.arange(len(DENS) + 1))
for p in range(len(DENS)):
    t = T[order[bounds[p]:bounds[p + 1]]]
    if not len(t):
        continue
    ids, inv = np.unique(t, return_inverse=True)
    key = np.round(V[ids] / WELD).astype(np.int64)
    _, first, weld = np.unique(key, axis=0, return_index=True, return_inverse=True)
    P = V[ids][first]                                    # the welded vertices
    t = weld.reshape(-1)[inv.reshape(-1)].reshape(-1, 3)
    A, B, C = P[t[:, 0]], P[t[:, 1]], P[t[:, 2]]
    n = np.cross(B - A, C - A)
    area = 0.5 * np.linalg.norm(n, axis=1)
    ok = area > 1e-9
    t, A, B, C, n, area = t[ok], A[ok], B[ok], C[ok], n[ok] / (2 * area[ok, None]), area[ok]
    if not len(t):
        continue
    g, dens = int(GROUP[p]), float(DENS[p])
    tri_a.append(A); tri_b.append(B); tri_c.append(C); tri_n.append(n)
    tri_w.append(area * dens); tri_g.append(np.full(len(t), g))
    # edges: each triangle's three, as sorted vertex pairs
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1)
    owner = np.tile(np.arange(len(t)), 3)
    ek = e[:, 0] * (len(P) + 1) + e[:, 1]
    o2 = np.argsort(ek, kind='stable')
    ek, e, owner = ek[o2], e[o2], owner[o2]
    start = np.flatnonzero(np.r_[True, ek[1:] != ek[:-1]])
    count = np.diff(np.r_[start, len(ek)])
    n1 = n[owner[start]]
    two = count == 2
    n2 = np.where(two[:, None], n[owner[np.minimum(start + 1, len(owner) - 1)]], n1)
    cosang = np.einsum('ij,ij->i', n1, n2)
    feature = ~two | (np.abs(cosang) < np.cos(np.radians(SHARP)))   # (a face seen from its back is the same face)
    if feature.any():
        ea, eb = P[e[start[feature], 0]], P[e[start[feature], 1]]
        m = n1[feature] + np.where((cosang[feature] < 0)[:, None], -n2[feature], n2[feature])
        m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
        edge_a.append(ea); edge_b.append(eb); edge_n.append(m)
        edge_w.append(np.linalg.norm(eb - ea, axis=1) * dens); edge_g.append(np.full(len(ea), g))
tri_a, tri_b, tri_c, tri_n = (np.concatenate(x) for x in (tri_a, tri_b, tri_c, tri_n))
tri_w, tri_g = np.concatenate(tri_w), np.concatenate(tri_g)
edge_a, edge_b, edge_n = (np.concatenate(x) for x in (edge_a, edge_b, edge_n))
edge_w, edge_g = np.concatenate(edge_w), np.concatenate(edge_g)
print(f'  {len(DENS)} parts, {len(tri_w)} triangles, {len(edge_w)} feature edges', file=sys.stderr)


def throw(n, a, b, c, w):
    """n points on the triangles (a, b, c), by weight w, kept by the fade at their z: → the points and their triangles."""
    cdf = np.cumsum(w); cdf /= cdf[-1]
    pts, idx, have = [], [], 0
    while have < n:
        k = max(1024, int((n - have) * 1.6))
        i = np.minimum(np.searchsorted(cdf, rng.uniform(0, 1, k)), len(w) - 1)
        u, v = rng.uniform(0, 1, k), rng.uniform(0, 1, k)
        over = u + v > 1
        u, v = np.where(over, 1 - u, u), np.where(over, 1 - v, v)
        p = a[i] + (b[i] - a[i]) * u[:, None] + (c[i] - a[i]) * v[:, None]
        keep = rng.uniform(0, 1, k) < fade(p[:, 2])
        pts.append(p[keep]); idx.append(i[keep]); have += int(keep.sum())
    return np.concatenate(pts)[:n], np.concatenate(idx)[:n]


out_p, out_n, out_e, out_g = [], [], [], []
for g in sorted(COUNT):
    n_edge = int(round(COUNT[g] * EDGE[g])) if (edge_g == g).any() else 0
    n_face = COUNT[g] - n_edge
    tm = tri_g == g
    if not tm.any():
        raise SystemExit(f'no part of group {g} in the CAD: the part rules no longer match it')
    a, b, c, nn, w = tri_a[tm], tri_b[tm], tri_c[tm], tri_n[tm], tri_w[tm]
    # ---- 2. faces: throw OVER times too many, then drop the nearest of neighbours until n_face are left
    X, ti = throw(n_face * OVER, a, b, c, w)
    want = np.sqrt((w / np.maximum(0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1), 1e-12))[ti] * np.maximum(fade(X[:, 2]), 1e-3))   # ∝ 1 / the spacing wanted there
    alive = np.arange(len(X))
    while len(alive) > n_face:
        d, j = cKDTree(X[alive]).query(X[alive], k=2)
        dn = d[:, 1] * want[alive]
        r = min(len(alive) - n_face, max(1, int(0.15 * len(alive))))
        cand = np.zeros(len(alive), bool)
        cand[np.argpartition(dn, r - 1)[:r]] = True
        me, nb = np.arange(len(alive)), j[:, 1]
        drop = cand & ((me < nb) | ~cand[nb])             # of two that are each other's nearest, one goes
        if not drop.any():
            drop = cand
        alive = alive[~drop]
    out_p.append(X[alive]); out_n.append(nn[ti[alive]]); out_e.append(np.zeros(len(alive), np.uint8)); out_g.append(np.full(len(alive), g))
    # ---- 3. edges: evenly along the feature edges
    if n_edge:
        em = edge_g == g
        ea, eb, en, ew = edge_a[em], edge_b[em], edge_n[em], edge_w[em]
        cdf = np.cumsum(ew); total = cdf[-1]
        pts, nrm, have = [], [], 0
        while have < n_edge:
            k = max(1024, int((n_edge - have) * 1.6))
            s = (np.arange(k) + rng.uniform(0, 1, k)) / k * total          # one in each of k equal runs of edge
            i = np.minimum(np.searchsorted(cdf, s), len(ew) - 1)
            f = np.clip((s - (cdf[i] - ew[i])) / np.maximum(ew[i], 1e-12), 0, 1)
            p = ea[i] + (eb[i] - ea[i]) * f[:, None]
            keep = rng.uniform(0, 1, k) < fade(p[:, 2])
            pts.append(p[keep]); nrm.append(en[i][keep]); have += int(keep.sum())
        P = np.concatenate(pts); N = np.concatenate(nrm)
        pick = np.sort(rng.permutation(len(P))[:n_edge])
        out_p.append(P[pick]); out_n.append(N[pick]); out_e.append(np.full(n_edge, 254, np.uint8)); out_g.append(np.full(n_edge, g))
    print(f'  group {g}: {n_face} on faces, {n_edge} on edges', file=sys.stderr)

P = np.concatenate(out_p); N = np.concatenate(out_n); E = np.concatenate(out_e); G = np.concatenate(out_g)
order = rng.permutation(len(P))
P, N, E, G = P[order], N[order], E[order], G[order]
q = np.empty((len(P), 4), dtype='<i2')
q[:, :3] = np.clip(np.round(P * 10), -32767, 32767)
q[:, 3] = G
q.tofile(OUT)
s = np.empty((len(P), 4), dtype=np.uint8)
s[:, :3] = np.clip(np.round(127.5 + 127.5 * N), 0, 255)
s[:, 3] = E
s.tofile(OUT_SHAPE)
print(len(P), 'grains ->', OUT, file=sys.stderr)
