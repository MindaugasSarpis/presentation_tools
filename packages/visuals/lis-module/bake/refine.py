# lis-module 1.1.0: the published 1.0.0 grains made finer, each with a normal and an edge mark.
#
#   python bake/refine.py IN.bin OUT.bin OUT.shape.bin
#
# Run through `visuals bake lis-module` (packages/visuals/bin/visuals.mjs), which pins the input and
# checks the outputs' sha256. Seeded (7); NumPy and SciPy as pinned in visual.json `bake.tools`.
#
# Why not the CAD: 1.0.0 was sampled from the module's STEP file (bake/lis_module.py, FreeCAD), which is
# private and was not on this machine on 14 Dec 2026. This bake needs only the public 1.0.0 grains. When
# the STEP is here, bake/lis_module.py samples the surfaces themselves and replaces this file's step 3.
#
# What it does, per part (the fourth field's group), on neighbours of the same part only:
#   1. A plane through each grain's 16 nearest neighbours (PCA): its normal; how thin, how line-like and
#      how one-sided the neighbourhood is. One-sided (the neighbours' centre lies off the grain) is the
#      rim of a sheet, marked as an edge. A neighbourhood that is neither a sheet nor a line (a corner,
#      a small part) has no face: its normal is stored as zero and the builder draws it unshaded.
#   2. 1.0.0 stored whole millimetres, which shows as a lattice at this density: each grain is moved by
#      up to half a millimetre within its plane (along its line, for the fibre and the pipes).
#   3. More grains ON THE SAME SURFACES: each grain of a flat neighbourhood gets children at random
#      places of its own plane, within its distance to its third neighbour and CHILD mm (on a rim: only on the
#      sheet's side); a grain elsewhere gets them within 0.6 of the way to its nearest neighbour, 1.5 mm
#      at most. Nothing is placed where 1.0.0 had no surface. The factors per part are in PARTS; the
#      whole is cut to LIMIT grains.
#   4. An even spread: a sheet's grains push each other apart within their plane, so a mat reads as a
#      sheet and not as speckle. Rims stay; no grain leaves its plane or goes further than the local
#      spacing, MOVE mm at most, from where step 3 put it.
#   5. A check on the whole: a grain further than NEAR mm from every 1.0.0 grain of its own part is dropped.
#
# Out: OUT.bin, little-endian Int16 [x, y, z, group] in TENTHS of a millimetre, the builder's frame (z
# along the module, 0 at the plane of the light sensors; y across it; x through its thickness), shuffled,
# so every k-th grain is an even thinning; OUT.shape.bin, Uint8 [nx, ny, nz, edge] per grain (the normal
# as 127.5 + 127.5 n: a sheet's normal with its rim mark 0-254; a line's direction with 255; zero where
# the grain has no face).
import sys
import numpy as np
from scipy.spatial import cKDTree

SRC, OUT, OUT_SHAPE = sys.argv[1:4]
SEED = 7
RELAX = 10              # rounds of the even spread (step 4)
CHILD = 5.0             # mm: the furthest a child lies from its grain, however sparse the sheet
MOVE = 2.5              # mm: the furthest the even spread moves a grain
NEAR = 6.0              # mm: every grain of the output lies within this of a 1.0.0 grain of its own part
LIMIT = 296000          # under the stage's 300 000 for one form at tier 0, so tier 0 draws every grain
# group: (neighbours for the plane, children per grain on a sheet, children per grain elsewhere)
# 0 mats 1 and 3, 1 panels and end pieces, 2 the cold box, 3 flex circuits, connectors and the electronics
# box, 4 cooling, 5 the light injection block, 6 mats 2 and 4, 7 the injection fibres
PARTS = {0: (16, 3.1, 0.0), 6: (16, 3.1, 0.0), 1: (10, 2.0, 0.3), 2: (10, 1.0, 0.3), 3: (10, 1.0, 0.3),
         4: (10, 1.0, 0.5), 5: (10, 1.0, 0.5), 7: (16, 0.0, 0.0)}
LINES = (4, 7)          # parts drawn as lines where the neighbourhood is line-like

rng = np.random.default_rng(SEED)
raw = np.fromfile(SRC, dtype='<i2').reshape(-1, 4)
P_all = raw[:, :3].astype(np.float64)
G_all = raw[:, 3].astype(np.int64)

out_p, out_n, out_e, out_g = [], [], [], []
dropped = 0
for g in sorted(set(G_all.tolist())):
    K, f_sheet, f_else = PARTS.get(g, (16, 0.0, 0.0))
    P = P_all[G_all == g]
    n = len(P)
    # the same millimetre holds several grains: a hair of noise, so no neighbourhood is a single point
    Q = P + rng.uniform(-0.3, 0.3, P.shape)
    k = min(K, n - 1)
    dist, idx = cKDTree(Q).query(Q, k=k + 1)
    nb = Q[idx[:, 1:]]                                   # n, k, 3
    c = nb.mean(axis=1)
    d = nb - c[:, None, :]
    cov = np.einsum('nki,nkj->nij', d, d) / k
    w, v = np.linalg.eigh(cov)                           # ascending
    normal, t1, t2 = v[:, :, 0], v[:, :, 1], v[:, :, 2]
    lam = np.maximum(w, 1e-9)
    thin = np.sqrt(lam[:, 0] / lam[:, 1])                 # a sheet: its thickness against its lesser width, near 0
    line = 1 - lam[:, 1] / lam[:, 2]                      # a wire: near 1
    reach = np.sqrt(lam[:, 2] + lam[:, 1])               # the neighbourhood's size in its plane
    off = c - Q
    off -= normal * np.einsum('ni,ni->n', off, normal)[:, None]
    rim = np.clip(np.linalg.norm(off, axis=1) / np.maximum(reach, 1e-6), 0, 1)   # ~0.25 inside a sheet (random neighbours), ~0.7 on its rim
    wire = (line > 0.9) if g in LINES else np.zeros(n, bool)
    sheet = (thin < 0.35) & ~wire
    edge = np.where(sheet, np.clip((rim - 0.45) / 0.2, 0, 1), 0.0)

    # 2. off the millimetre lattice, within the plane (along the line)
    a, b = rng.uniform(-0.5, 0.5, n), rng.uniform(-0.5, 0.5, n)
    base = P + np.where(sheet[:, None], t1 * a[:, None] + t2 * b[:, None],
                        np.where(wire[:, None], t2 * a[:, None] + (t1 * b[:, None] + normal * rng.uniform(-0.5, 0.5, n)[:, None]) * 0.3,
                                 rng.uniform(-0.35, 0.35, (n, 3))))
    # the shape: a sheet's normal and its rim; a wire's direction with 255; elsewhere no face (a zero normal)
    nrm = np.where(sheet[:, None], normal, np.where(wire[:, None], t2, 0.0))
    e8 = np.where(wire, 255, np.round(edge * 254)).astype(np.uint8)

    # 3. children: on a sheet, anywhere on the grain's plane within its third neighbour (on a rim only toward
    # the sheet); elsewhere within 0.6 of the way to its nearest neighbour, 1.5 mm at most
    f = np.where(sheet, f_sheet, np.where(wire, 0.0, f_else))
    m = np.floor(f).astype(int) + (rng.uniform(0, 1, n) < (f - np.floor(f)))
    par = np.repeat(np.arange(n), m)
    X, Nn, E8 = base, nrm, e8
    if len(par):
        r_max = np.where(sheet, np.minimum(dist[:, min(3, k)] * 0.9, CHILD), np.minimum(dist[:, 1] * 0.6, 1.5))[par]
        r = r_max * np.sqrt(rng.uniform(0, 1, len(par)))
        phi = rng.uniform(0, 2 * np.pi, len(par))
        o = t1[par] * (r * np.cos(phi))[:, None] + t2[par] * (r * np.sin(phi))[:, None]
        flip = (np.einsum('ni,ni->n', o, off[par]) < 0) & sheet[par] & (rim[par] > 0.45)
        o[flip] *= -1
        X = np.concatenate([base, P[par] + o]); Nn = np.concatenate([nrm, nrm[par]]); E8 = np.concatenate([e8, e8[par]])

    # 4. an even spread: random places clump and leave holes, which a sheet shows as speckle. The grains of a
    # sheet push each other apart WITHIN their plane (RELAX rounds; a rim's grains stay, so the outline holds;
    # none moves further than its neighbours' spacing from where it was)
    on = np.concatenate([sheet, sheet[par]]) if len(par) else sheet
    fixed = E8 > 114                                      # the rims (0.45 · 254)
    si = np.flatnonzero(on)
    if len(si) > 8:
        Y, Yn, mov = X[si].copy(), Nn[si], ~fixed[si]
        Y0, reach0 = Y.copy(), None
        for _ in range(RELAX):
            dd, ii = cKDTree(Y).query(Y, k=7)
            s6 = dd[:, 6]
            if reach0 is None:
                reach0 = s6.copy()
            diff = Y[:, None, :] - Y[ii[:, 1:]]             # n, 6, 3
            same = (np.abs(np.einsum('ni,nki->nk', Yn, Yn[ii[:, 1:]])) > 0.9) & (np.abs(np.einsum('nki,ni->nk', diff, Yn)) < 1.5)
            rr = np.maximum(dd[:, 1:], 1e-3)
            push = (same * np.maximum(0.0, 1.0 - rr / s6[:, None]) / rr)[:, :, None] * diff
            step = push.sum(axis=1)
            step -= Yn * np.einsum('ni,ni->n', step, Yn)[:, None]
            step *= (0.45 * s6)[:, None]
            ln = np.linalg.norm(step, axis=1)
            step *= np.minimum(1.0, 0.3 * s6 / np.maximum(ln, 1e-9))[:, None]
            Y[mov] += step[mov]
            away = Y - Y0
            la = np.linalg.norm(away, axis=1)
            Y = Y0 + away * np.minimum(1.0, np.minimum(1.2 * reach0, MOVE) / np.maximum(la, 1e-9))[:, None]
        X = X.copy(); X[si] = Y
        # the rims again, on the grains as they now lie and over more neighbours (16 random neighbours call
        # one grain in fourteen a rim; a sheet then sparkles): how far the neighbours' centre lies off the
        # grain, against a half-disc's 0.42 of its radius
        kk = min(24, len(Y) - 1)
        dd, ii = cKDTree(Y).query(Y, k=kk + 1)
        o2 = Y[ii[:, 1:]].mean(axis=1) - Y
        o2 -= Yn * np.einsum('ni,ni->n', o2, Yn)[:, None]
        r2 = np.linalg.norm(o2, axis=1) / np.maximum(0.42 * dd[:, kk], 1e-6)
        # (a grain out on its own, its neighbours far off, is no rim: it would be drawn as the brightest of its part)
        r2 = np.where(dd[:, kk] > 3 * np.median(dd[:, kk]), 0.0, r2)
        E8 = E8.copy(); E8[si] = np.round(np.clip((r2 - 0.55) / 0.3, 0, 1) * 254).astype(np.uint8)
    # 5. the check: no grain further than NEAR from a 1.0.0 grain of its own part (a child or a spread that left
    # its sheet's end is dropped: nothing where 1.0.0 had no surface)
    far = cKDTree(P).query(X)[0] > NEAR
    dropped += int(far.sum())
    X, Nn, E8 = X[~far], Nn[~far], E8[~far]
    out_p.append(X); out_n.append(Nn); out_e.append(E8); out_g.append(np.full(len(X), g))
    print(f'  group {g}: {n} grains, {int(sheet.sum())} on sheets, {int(wire.sum())} on lines, rims {float(((E8 > 127) & (E8 < 255)).mean()):.3f}'
          f' -> {len(X)}', file=sys.stderr)

P = np.concatenate(out_p); N = np.concatenate(out_n); E = np.concatenate(out_e); G = np.concatenate(out_g)
order = rng.permutation(len(P))[:LIMIT]
P, N, E, G = P[order], N[order], E[order], G[order]
q = np.empty((len(P), 4), dtype='<i2')
q[:, :3] = np.clip(np.round(P * 10), -32767, 32767)
q[:, 3] = G
q.tofile(OUT)
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
s = np.empty((len(P), 4), dtype=np.uint8)
s[:, :3] = np.clip(np.round(127.5 + 127.5 * N), 0, 255)
s[:, 3] = E
s.tofile(OUT_SHAPE)
print(len(P), 'grains ->', OUT, f'({dropped} dropped further than {NEAR} mm from a 1.0.0 grain)', file=sys.stderr)
