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
#      A grain's neighbours are those of its own part, so the parts' weights hold where two parts' sheets lie
#      on one another.
#   3. Edges: grains along the feature edges, evenly, a share EDGE of each group's; the builder draws them
#      brighter and finer.
#   4. As 1.0.0: the mats and panels run 2.2 m from the cold box; only z > CUT is kept (the same place as
#      1.0.0's cut), thinning out over the first FADE mm.
#
# Out, as 1.1.0's: OUT.bin, little-endian Int16 [x, y, z, group] in TENTHS of a millimetre, rounded to whole
# millimetres (STEP, below), shuffled (every k-th grain is an even thinning); OUT.shape.bin, Uint8 [nx, ny, nz, edge] (the normal as 127.5 + 127.5 n;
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
CUT, FADE = -1150.0, 500.0   # keep z > CUT; thin out over the first FADE mm (1.0.0's -1000 in the CAD's own z, whose sensor plane is at 150)
PIECE = 4.0                  # mm: a feature edge is laid out in pieces no longer than this
# The published grains carry positions in whole millimetres, the precision 1.0.0's grains have had in public
# since 2 Dec 2026, not the 0.1 mm the file format could hold: the CAD is the LHCb SciFi project's, and grains
# at 0.1 mm on the parts' outlines would come close to publishing its geometry (Home for the owner, 14 Dec
# 2026). The builder spreads each grain within its face's plane by up to half a step as it draws (`dither`),
# so the lattice does not show. A finer file can follow if the owner and the group agree.
STEP = 1.0                   # mm: positions are rounded to this

rng = np.random.default_rng(SEED)
D = np.load(SRC)
V, T, PART, DENS, GROUP = D['verts'], D['tris'], D['part'], D['dens'], D['group']
fade = lambda z: np.clip((z - CUT) / FADE, 0.0, 1.0)

# ---- 1. per part: weld, normals, areas, feature edges ------------------------------------------------
tri_a, tri_b, tri_c, tri_n, tri_w, tri_g, tri_p = [], [], [], [], [], [], []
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
    tri_w.append(area * dens); tri_g.append(np.full(len(t), g)); tri_p.append(np.full(len(t), p))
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
    # (a part's triangles all wind the same way, checked on this CAD: the two faces' own normals say how far the
    # surface turns, with no guess at a sign; where they are opposite, a fold, the first face's stands)
    cosang = np.einsum('ij,ij->i', n1, n2)
    feature = ~two | (cosang < np.cos(np.radians(SHARP)))
    if feature.any():
        ea, eb = P[e[start[feature], 0]], P[e[start[feature], 1]]
        m = n1[feature] + n2[feature]
        ml = np.linalg.norm(m, axis=1, keepdims=True)
        m = np.where(ml > 1e-6, m / np.maximum(ml, 1e-12), n1[feature])
        edge_a.append(ea); edge_b.append(eb); edge_n.append(m)
        edge_w.append(np.linalg.norm(eb - ea, axis=1) * dens); edge_g.append(np.full(len(ea), g))
tri_a, tri_b, tri_c, tri_n = (np.concatenate(x) for x in (tri_a, tri_b, tri_c, tri_n))
tri_w, tri_g, tri_p = np.concatenate(tri_w), np.concatenate(tri_g), np.concatenate(tri_p)
edge_a, edge_b, edge_n = (np.concatenate(x) for x in (edge_a, edge_b, edge_n))
edge_w, edge_g = np.concatenate(edge_w), np.concatenate(edge_g)
print(f'  {len(DENS)} parts, {len(tri_w)} triangles, {len(edge_w)} feature edges', file=sys.stderr)


def throw(n, a, b, c, w):
    """n points on the triangles (a, b, c), by weight w, kept by the fade at their z: → the points and their triangles."""
    cdf = np.cumsum(w); cdf /= cdf[-1]
    pts, idx, have, rounds = [], [], 0, 0
    while have < n:
        rounds += 1
        if rounds > 400:
            raise SystemExit('the fade keeps nothing of these triangles: no grain can be thrown on them')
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
    tm &= np.maximum(np.maximum(tri_a[:, 2], tri_b[:, 2]), tri_c[:, 2]) > CUT      # nothing is thrown on what the cut removes whole
    if not tm.any():
        raise SystemExit(f'group {g} lies wholly beyond the cut')
    a, b, c, nn, w, tp = tri_a[tm], tri_b[tm], tri_c[tm], tri_n[tm], tri_w[tm], tri_p[tm]
    # ---- 2. faces: throw OVER times too many, then drop the nearest of neighbours until n_face are left
    X, ti = throw(n_face * OVER, a, b, c, w)
    want = np.sqrt((w / np.maximum(0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1), 1e-12))[ti] * np.maximum(fade(X[:, 2]), 1e-3))   # ∝ 1 / the spacing wanted there
    # a grain's neighbours are those of its own part (a fourth coordinate sets the parts far apart): sheets of
    # two parts that lie on one another each keep their own grains, so the parts' weights hold
    X4 = np.column_stack([X, tp[ti].astype(np.float64) * 1e5])
    alive = np.arange(len(X))
    while len(alive) > n_face:
        d, j = cKDTree(X4[alive]).query(X4[alive], k=2)
        dn = d[:, 1] * want[alive]
        r = min(len(alive) - n_face, max(1, int(0.15 * len(alive))))
        cand = np.zeros(len(alive), bool)
        cand[np.argpartition(dn, r - 1)[:r]] = True
        me, nb = np.arange(len(alive)), j[:, 1]
        drop = cand & ((me < nb) | ~cand[nb])             # of two that are each other's nearest, one goes
        if not drop.any():                                # (two candidates on one spot can each be the other's "neighbour")
            drop = cand
        alive = alive[~drop]
    out_p.append(X[alive]); out_n.append(nn[ti[alive]]); out_e.append(np.zeros(len(alive), np.uint8)); out_g.append(np.full(len(alive), g))
    # ---- 3. edges: evenly along the feature edges
    if n_edge:
        em = edge_g == g
        ea, eb, en, ew = edge_a[em], edge_b[em], edge_n[em], edge_w[em]
        # each edge in pieces of PIECE mm at most, a piece weighing its length, its part's weight and the fade
        # where it lies; then one grain in each of n_edge equal runs of that weight: evenly along the edges
        length = np.linalg.norm(eb - ea, axis=1)
        k = np.maximum(1, np.ceil(length / PIECE).astype(np.int64))
        own = np.repeat(np.arange(len(ea)), k)
        j0 = np.arange(len(own)) - np.repeat(np.cumsum(k) - k, k)
        f0, f1 = j0 / k[own], (j0 + 1) / k[own]
        mid = ea[own] + (eb[own] - ea[own]) * ((f0 + f1) / 2)[:, None]
        pw = ew[own] / k[own] * fade(mid[:, 2])
        if pw.sum() <= 0:
            raise SystemExit(f'group {g}: every feature edge lies beyond the cut')
        cdf = np.cumsum(pw)
        s = (np.arange(n_edge) + rng.uniform(0, 1, n_edge)) / n_edge * cdf[-1]
        i = np.minimum(np.searchsorted(cdf, s), len(pw) - 1)
        f = f0[i] + (f1[i] - f0[i]) * np.clip((s - (cdf[i] - pw[i])) / np.maximum(pw[i], 1e-12), 0, 1)
        out_p.append(ea[own[i]] + (eb[own[i]] - ea[own[i]]) * f[:, None]); out_n.append(en[own[i]])
        out_e.append(np.full(n_edge, 254, np.uint8)); out_g.append(np.full(n_edge, g))
    print(f'  group {g}: {n_face} on faces, {n_edge} on edges', file=sys.stderr)

P = np.concatenate(out_p); N = np.concatenate(out_n); E = np.concatenate(out_e); G = np.concatenate(out_g)
order = rng.permutation(len(P))
P, N, E, G = P[order], N[order], E[order], G[order]
q = np.empty((len(P), 4), dtype='<i2')
q[:, :3] = np.clip(np.round(P / STEP) * (STEP * 10), -32767, 32767)
q[:, 3] = G
q.tofile(OUT)
s = np.empty((len(P), 4), dtype=np.uint8)
s[:, :3] = np.clip(np.round(127.5 + 127.5 * N), 0, 255)
s[:, 3] = E
s.tofile(OUT_SHAPE)
print(len(P), 'grains ->', OUT, file=sys.stderr)
