# colour-xray's hand: a right hand and forearm lying palm down on the detector, the pose of an ordinary PA hand X-ray,
# with the bones inside it. Written as lib/hand.mesh (skin, hand bones, forearm bones) and lib/hand.json (landmarks).
#
# Sources, both manual inputs in ~/.cache/slidev-visuals/inputs/:
#   skin   Blender Studio, Human Base Meshes v1.4.1 (CC0), human_base_meshes_bundle.blend,
#          sha256 3c121505651140ceb4d69fd1d8923f7788ffadd81672f5be14845a5f2c75c137,
#          https://www.blender.org/download/demo-files/ ("Human Base Meshes"); GEO-body_male_realistic at multires
#          level 2, its left arm (+x) mirrored into a right one (touch-screen/bake/hand.py does the same).
#   bones  NIH 3D, 3DPX-016808 "Upper Right Extremity_HUman Skeleton" by My Segmenter (CC BY 4.0),
#          https://3d.nih.gov/entries/3DPX-016808, binary STL in millimetres (a CT segmentation),
#          nih-3dpx-016808-upper-right-extremity.stl,
#          sha256 57ecca4aae56d65ad59ad7c7e8b739e1b3fa74999bdd0743d9b34481780c3f67.
#          Kept: radius and ulna (cut), the carpals, metacarpals and phalanges. The segmentation has no lunate: it is
#          modelled here as the space between radius, scaphoid, capitate, hamate and triquetrum, 1.4 mm clear of
#          each (the cartilage), and listed as modelled in the header.
#
# What is done. The skin's arm has no armature: the arm, the hand, the four finger pieces beyond the webs and the
# thumb's end are found as touch-screen's bake finds them. The bones are split into connected pieces and named by
# how they touch (rays walked back from the five bones farthest from the radius; carpals by the metacarpal bases
# and the radius they touch). Joints: the contact patch between two bones; the pivot is the centre of a sphere
# fitted to the proximal bone's patch (the head).
#   1. The bone palm (carpals and four metacarpals) is placed in the skin's palm by a similarity transform: the
#      knuckles (metacarpal heads) on the lines of the skin's fingers, as far back from the fingertips as the
#      bone fingers are long, and the capitate in the wrist; refined so that the palm's bones lie at least CLEAR
#      inside the skin (the landmarks fix the palm across and along the hand, the soft tissue fixes its depth).
#   2. Each ray then turns, phalanx by phalanx about its joints, so that the joints lie on the skin finger's
#      centre line as the base mesh holds it (slightly bent); the thumb the same from its carpometacarpal joint.
#   3. The pose. Skin and bones turn together about the same pivots: the bones rigidly, the skin with smooth
#      weights (DIP, PIP: along the finger, over 10 and 14 mm; MCP, over 22 mm: along the hand times each finger's share of the palm, diffused
#      over the mesh). Fingers straight and down onto the table plane (the palm's convex hull face below its
#      centre); the forearm flexed at the wrist (pivot: the capitate's head) onto the table and in line with the
#      middle metacarpal, then radius and ulna turned about the same pivot onto the forearm's centre line; the
#      thumb straightened and turned about its carpometacarpal joint to lie on the table, 45 degrees off the hand's
#      axis. The fingers keep the base mesh's spread.
#   4. Where a bone finger with its pad (PAD) is longer than the skin finger, the skin finger is stretched along
#      its axis (the thumb by most: the base mesh's thumb is short for this hand).
#   5. Where a bone comes closer to the skin than 2.5 mm (3.5 mm under the palm side), the skin is pushed out
#      along its normal, smoothly; the largest push is in the header.
#   6. Cut: skin SKIN_CUT and bones BONE_CUT behind the wrist, both capped. Decimated (collapse) to about
#      SKIN_TRIS and BONE_TRIS triangles; the skin gets a byte a vertex of ambient occlusion as touch-screen's.
#
# Frame (millimetres): the detector's top is y = 0, the lowest skin point touches it, +y up through the back of
# the hand; +x along the hand (the middle metacarpal) toward the fingertips, x = 0 at the middle of the line
# between the tips of the radial and ulnar styloids (about the wrist crease); z across, z = 0 there; the thumb on
# -z. The forearm runs to -x.
# File: b'MESH', uint32 LE header length, JSON header (spaces to a multiple of 4), then for each part in
# header.parts: float32 LE positions (rounded to 0.01 mm), uint16 LE indices, a uint8 a vertex if "ao", zero
# padding to a multiple of 4. No normals: the reader works them out.
#   blender -b human_base_meshes_bundle.blend --python bake/hand.py -- <outdir> <bones.stl> [look=<prefix>]
#   (Blender 4.5.14; run from anywhere; look writes Workbench renders <prefix>-*.png)
import bpy, bmesh, sys, math, json, struct, hashlib, heapq
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
OUT, STL = argv[0], argv[1]
LOOK = next((x[5:] for x in argv[2:] if x.startswith('look=')), None)
LEVEL = 2
SKIN_TRIS, BONE_TRIS, FORE_TRIS = 13000, 23000, 4000
PAD = 4.5                 # mm from the tip of a distal phalanx to the skin's tip, along the finger
CLEAR = 3.5               # mm the palm's bones are asked to lie inside the skin when the palm is placed
THICK, THICK_PALM = 2.5, 3.5
SKIN_CUT, BONE_CUT = 95.0, 90.0
THUMB_ANGLE = 45.0        # degrees between the thumb (carpometacarpal joint to tip) and the hand's axis
LUNATE_GAP = 1.4
FN = ['index', 'middle', 'ring', 'little', 'thumb']

def unit(v): return v / np.linalg.norm(v)
def smooth01(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def kdtree(P):
    t = KDTree(len(P))
    for i, p in enumerate(P): t.insert(p, i)
    t.balance(); return t
def mindist(A, B):
    t = kdtree(B); return np.array([t.find(p)[2] for p in A])
def rot(u, v):                                            # the smallest rotation taking direction u to v
    u, v = unit(u), unit(v); c = float(u @ v); w = np.cross(u, v); s = np.linalg.norm(w)
    if s < 1e-12: return np.eye(3)
    k = w / s; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + s * K + (1 - c) * K @ K
def axisrot(k, ang):
    k = unit(k); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(ang) * K + (1 - math.cos(ang)) * K @ K
def axang(Q):
    ang = math.acos(float(np.clip((np.trace(Q) - 1) / 2, -1, 1)))
    if ang < 1e-12: return np.array([1.0, 0, 0]), 0.0
    return unit(np.array([Q[2, 1] - Q[1, 2], Q[0, 2] - Q[2, 0], Q[1, 0] - Q[0, 1]])), ang
def wturn(P, Q, p, w):                                    # turn P about p by w (one a point) times Q's angle
    k, ang = axang(Q)
    if ang == 0: return P
    r = P - p; ca, sa = np.cos(w * ang)[:, None], np.sin(w * ang)[:, None]
    return p + r * ca + np.cross(k, r) * sa + k * (r @ k)[:, None] * (1 - ca)
def umeyama(A, B, w):                                     # s, R, t minimising sum w |s R A + t - B|^2
    w = w / w.sum(); ma = w @ A; mb = w @ B; Ac = A - ma; Bc = B - mb
    U_, D_, Vt_ = np.linalg.svd((Bc * w[:, None]).T @ Ac); d = np.sign(np.linalg.det(U_ @ Vt_))
    Dm = np.diag([1, 1, d]); R = U_ @ Dm @ Vt_
    s = np.trace(np.diag(D_) @ Dm) / (w @ (Ac ** 2).sum(1)); return s, R, mb - s * R @ ma
def sphere(P):                                            # least-squares sphere: centre, radius
    A = np.c_[2 * P, np.ones(len(P))]; x = np.linalg.lstsq(A, (P ** 2).sum(1), rcond=None)[0]
    return x[:3], math.sqrt(max(x[3] + x[:3] @ x[:3], 0))
def neldermead(fn, x0, steps, iters):
    pts = [x0] + [x0 + np.eye(len(x0))[i] * steps[i] for i in range(len(x0))]; vals = [fn(p) for p in pts]
    for it in range(iters):
        o = np.argsort(vals, kind='stable'); pts = [pts[i] for i in o]; vals = [vals[i] for i in o]
        c = np.mean(pts[:-1], axis=0); xr = c + (c - pts[-1]); fr = fn(xr)
        if fr < vals[0]:
            xe = c + 2 * (c - pts[-1]); fe = fn(xe); pts[-1], vals[-1] = (xe, fe) if fe < fr else (xr, fr)
        elif fr < vals[-2]: pts[-1], vals[-1] = xr, fr
        else:
            xc = c + 0.5 * (pts[-1] - c); fc = fn(xc)
            if fc < vals[-1]: pts[-1], vals[-1] = xc, fc
            else: pts = [pts[0]] + [pts[0] + 0.5 * (q - pts[0]) for q in pts[1:]]; vals = [vals[0]] + [fn(q) for q in pts[1:]]
    i = int(np.argmin(vals)); return pts[i], vals[i]
def sdist(bvh, P):                                        # distance inside a closed surface (negative outside), normal there
    d = np.empty(len(P)); nr = np.empty((len(P), 3))
    for i, p in enumerate(P):
        loc, nm, _, dd = bvh.find_nearest(Vector(p)); nm = np.array(nm)
        d[i] = dd if (p - np.array(loc)) @ nm < 0 else -dd; nr[i] = nm
    return d, nr

# ------------------------------------------------------------------------------------------------ the skin
src = bpy.data.objects['GEO-body_male_realistic']
sc = bpy.data.scenes.new('hand'); bpy.context.window.scene = sc
o = src.copy(); o.data = src.data.copy(); sc.collection.objects.link(o)
for m in o.modifiers:
    if m.type == 'MULTIRES': m.levels = LEVEL
dg = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(dg).to_mesh()
n = len(me.vertices)
V = np.empty(n * 3); me.vertices.foreach_get('co', V); V = V.reshape(n, 3)
M = np.array(o.matrix_world); V = V @ M[:3, :3].T + M[:3, 3]
me.calc_loop_triangles()
T = np.empty(len(me.loop_triangles) * 3, dtype=np.int64); me.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3)
E = np.empty(len(me.edges) * 2, dtype=np.int64); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
o.hide_render = True
xc = 0.5 * (V[:, 0].min() + V[:, 0].max())
def parts_of(mask, least=120):
    idx = np.where(mask)[0]; loc = -np.ones(n, dtype=np.int64); loc[idx] = np.arange(len(idx))
    par = np.arange(len(idx))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for e0, e1 in E[mask[E[:, 0]] & mask[E[:, 1]]]:
        r0, r1 = find(loc[e0]), find(loc[e1])
        if r0 != r1: par[r0] = r1
    roots = np.array([find(i) for i in range(len(idx))])
    return [c for c in (idx[roots == r] for r in np.unique(roots)) if len(c) > least]
# the arm on +x: below the armpit it is a piece of its own
tipi = int(np.argmax(V[:, 0]))
arm = None
for zc in np.arange(1.45, 1.0, -0.01):
    for c in parts_of(V[:, 2] < zc, 500):
        if tipi in set(c.tolist()) and V[c][:, 0].min() > xc + 0.02 and len(c) < 0.2 * n:
            arm = np.zeros(n, bool); arm[c] = True
    if arm is not None: break
assert arm is not None
zlow = V[arm][:, 2].min()
fore = arm & (V[:, 2] < zlow + 0.42)
P0 = V[fore].mean(0)
_, _, vt = np.linalg.svd(V[fore] - P0, full_matrices=False)
a = vt[0]; a = a if a[2] < 0 else -a                     # along the arm, toward the fingertips
s = (V - P0) @ a; smax = s[arm].max()
H = 0.19 * (V[:, 2].max() - V[:, 2].min()) / 1.75         # the hand's length for this body
hand = arm & (s > smax - H)
C0 = V[hand].mean(0)
_, _, vth = np.linalg.svd(V[hand] - C0, full_matrices=False)
hax = vth[0]; hax = hax if hax @ a > 0 else -hax
sh = (V - C0) @ hax; shmax = sh[hand].max()
def pieces(back, least=120): return parts_of(hand & (sh > shmax - back), least)
comps = None
for back in np.arange(0.02, 0.11, 0.003):                 # as far back as still leaves four pieces: the webs
    c = pieces(back)
    if len(c) >= 4: comps, BACK = c, back
reach = lambda c: float(s[c].max())
comps.sort(key=lambda c: float((V[c].mean(0) - C0) @ vth[1]))
while len(comps) > 4: comps = comps[1:] if reach(comps[0]) < reach(comps[-1]) else comps[:-1]
assert len(comps) == 4
if reach(comps[0]) < reach(comps[-1]): comps = comps[::-1]   # index, middle, ring, little
thumb = None
for back in np.arange(BACK + 0.02, 0.16, 0.003):
    c = pieces(back, 60)
    if len(c) == 2 and min(len(x) for x in c) < 800: thumb = min(c, key=len); break
assert thumb is not None, 'the thumb\'s end was not found'
fing = [np.zeros(n, bool) for _ in range(4)]
for f in range(4): fing[f][comps[f]] = True
deep = [fing[f] & (sh > shmax - BACK + 0.012) for f in range(4)]   # well beyond the web
# the +x arm is the figure's left: mirrored, a right hand; millimetres from here on
V = V * 1000.0; V[:, 0] *= -1; T = T[:, ::-1].copy()
thumbtip = thumb[np.argmax(((V[thumb] - V[hand].mean(0)) ** 2).sum(1))]

def geodesic(mask, src):                                  # Dijkstra over the edges inside mask
    Em = E[mask[E[:, 0]] & mask[E[:, 1]]]
    L = np.linalg.norm(V[Em[:, 0]] - V[Em[:, 1]], axis=1)
    adj = {}
    for (i, j), l in zip(Em.tolist(), L.tolist()):
        adj.setdefault(i, []).append((j, l)); adj.setdefault(j, []).append((i, l))
    D = {src: 0.0}; h = [(0.0, src)]
    while h:
        d, i = heapq.heappop(h)
        if d > D[i]: continue
        for j, l in adj.get(i, ()):
            nd = d + l
            if nd < D.get(j, 1e18): D[j] = nd; heapq.heappush(h, (nd, j))
    g = np.full(n, np.inf); k = np.fromiter(D.keys(), np.int64); g[k] = np.fromiter(D.values(), float); return g
# a finger's centre line: centroids of bands of equal distance over the skin from its tip, every 2 mm
def centreline(mask, tip, gmax=None):
    g = geodesic(mask, tip)
    gm = g[mask & np.isfinite(g)].max() if gmax is None else gmax
    pts = []
    for b in np.arange(4.0, gm - 3, 2.0):
        sel = mask & (np.abs(g - b) < 1.5)
        if sel.sum() < 6: break
        pts.append(V[sel].mean(0))
    pts = np.array(pts); sm = pts.copy()
    for i in range(len(pts)): sm[i] = pts[max(0, i - 2):i + 3].mean(0)
    return np.vstack([V[tip], sm]), g
tips, CL = [], []
for f in range(4):
    c = np.where(fing[f])[0]; cc = V[c].mean(0)
    _, _, v = np.linalg.svd(V[c] - cc, full_matrices=False); d = v[0] if (cc - V[hand].mean(0)) @ v[0] > 0 else -v[0]
    ti = int(c[np.argmax((V[c] - cc) @ d)]); cl, _ = centreline(fing[f], ti); CL.append(cl); tips.append(ti)
clt, gthumb = centreline(hand, thumbtip, gmax=62.0); CL.append(clt); tips.append(int(thumbtip))
# the hand's frame as the base mesh holds it: along the hand, across toward the thumb, out of the back of the hand
ha = unit(hax * np.array([-1, 1, 1]))
tt = V[comps[0]].mean(0) - V[comps[3]].mean(0); tt = unit(tt - ha * (tt @ ha))
dors = np.cross(ha, tt)                                   # for a right hand
kn = hand & ((V - V[hand].mean(0)) @ ha < 0)
assert np.mean([(V[t] - V[kn].mean(0)) @ dors for t in tips[:4]]) < 0, 'the fingertips are not on the palm side'
skinbvh0 = BVHTree.FromPolygons(V.tolist(), T[arm[T].all(1)].tolist())

# ------------------------------------------------------------------------------------------------ the bones
def load_stl(path):
    b = open(path, 'rb').read(); nt = struct.unpack('<I', b[80:84])[0]
    d = np.frombuffer(b, np.dtype([('n', '<3f4'), ('v', '<9f4'), ('a', '<u2')]), count=nt, offset=84)
    U, inv = np.unique(d['v'].reshape(-1, 3), axis=0, return_inverse=True)
    return U.astype(np.float64), inv.reshape(-1, 3)
def components(nv, F):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); lab = np.arange(nv)
    while True:
        m = np.minimum(lab[e[:, 0]], lab[e[:, 1]])
        new = lab.copy(); np.minimum.at(new, e[:, 0], m); np.minimum.at(new, e[:, 1], m); new = new[new]
        if (new == lab).all(): break
        lab = new
    return np.unique(lab, return_inverse=True)[1]
BU, BF = load_stl(STL)
blab = components(len(BU), BF); nb = int(blab.max()) + 1
bverts = [np.where(blab == c)[0] for c in range(nb)]
bext = np.array([np.ptp(BU[p], 0).max() for p in bverts])
bcen = np.array([BU[p].mean(0) for p in bverts])
small = [c for c in range(nb) if bext[c] < 90]            # the hand's bones; the arm's long bones are longer
big = [c for c in range(nb) if bext[c] >= 90]
def gap(i, j):
    A, B = BU[bverts[i]], BU[bverts[j]]
    lo = np.maximum(A.min(0), B.min(0)) - 6; hi = np.minimum(A.max(0), B.max(0)) + 6
    if (lo > hi).any(): return np.inf
    A = A[((A > lo) & (A < hi)).all(1)]; B = B[((B > lo) & (B < hi)).all(1)]
    return float(mindist(A, B).min()) if len(A) and len(B) else np.inf
G = {}
for i in small:
    for j in small:
        if i < j: G[i, j] = G[j, i] = gap(i, j)
nbr = {i: [j for j in small if j != i and G[i, j] < 2.2] for i in small}
hc = bcen[small].mean(0)
radius = min(big, key=lambda c: min(gap(c, h) for h in small))   # the long bone touching the hand's bones
ulna = min([c for c in big if c != radius], key=lambda c: np.linalg.norm(BU[bverts[c]] - hc, axis=1).min())
rdist = BU[bverts[radius]][np.argmin(np.linalg.norm(BU[bverts[radius]] - hc, axis=1))]
def elong(c):
    sv = np.linalg.svd(BU[bverts[c]] - bcen[c], compute_uv=False); return sv[0] / sv[1]
# the rays: from each of the five bones farthest from the radius that touch one bone only, back while the way is
# single and the next bone long; the last long bone is the metacarpal
leaves = sorted([c for c in small if len(nbr[c]) == 1], key=lambda c: -np.linalg.norm(bcen[c] - rdist))[:5]
rays = []
for lf in leaves:
    ch = [lf]
    while True:
        nx = [j for j in nbr[ch[-1]] if j not in ch]
        if len(nx) != 1 or elong(nx[0]) < 1.8: break
        ch.append(nx[0])
    rays.append(ch[::-1])
assert sorted(len(r) for r in rays) == [3, 4, 4, 4, 4], [len(r) for r in rays]
th = [r for r in rays if len(r) == 3][0]
rays = sorted([r for r in rays if len(r) == 4], key=lambda r: np.linalg.norm(bcen[r[0]] - bcen[th[0]])) + [th]
carp = [c for c in small if not any(c in r for r in rays)]
def endof(c, toward):                                     # a long bone's end nearest a point
    P = BU[bverts[c]]; _, _, v = np.linalg.svd(P - bcen[c], full_matrices=False); ax = v[0] if (toward - bcen[c]) @ v[0] > 0 else -v[0]
    return P[np.argmax((P - bcen[c]) @ ax)]
mcb = [endof(r[0], rdist) for r in rays]
pick = lambda pt, pool: min(pool, key=lambda c: np.linalg.norm(BU[bverts[c]] - pt, axis=1).min())
names = {}
for k, f in (('trapezium', 4), ('trapezoid', 0), ('capitate', 1), ('hamate', 3)):
    names[pick(mcb[f], [c for c in carp if c not in names])] = k
byname = {v: k for k, v in names.items()}
rest = [c for c in carp if c not in names]
names[min(rest, key=lambda c: G[c, byname['trapezium']])] = 'scaphoid'
rest = [c for c in carp if c not in names]
pis = min(rest, key=lambda c: len(bverts[c]))
names[min([c for c in rest if c != pis], key=lambda c: G[c, byname['hamate']])] = 'triquetrum'; names[pis] = 'pisiform'
rest = [c for c in carp if c not in names]
if rest: names[rest[0]] = 'lunate'
for c in rest[1:]: names[c] = 'sesamoid %d' % c
for f, r in enumerate(rays):
    for c, k in zip(r, ['metacarpal', 'proximal phalanx'] + (['middle phalanx'] if f < 4 else []) + ['distal phalanx']):
        names[c] = f'{FN[f]} {k}'
names[radius] = 'radius'; names[ulna] = 'ulna'
byname = {v: k for k, v in names.items()}
MISSING = [x for x in ('scaphoid', 'lunate', 'triquetrum', 'pisiform', 'trapezium', 'trapezoid', 'capitate', 'hamate') if x not in byname]
assert MISSING in ([], ['lunate']), MISSING
print('bones', len(names), 'missing', MISSING)
def joint(pa, di):
    A, B = BU[bverts[pa]], BU[bverts[di]]
    dA = mindist(A, B); dB = mindist(B, A); g0 = min(dA.min(), dB.min())
    ka = A[dA < g0 + 2.5]; kb = B[dB < g0 + 2.5]
    c, r = sphere(ka); return dict(mid=0.5 * (ka.mean(0) + kb.mean(0)), piv=c, r=r)
def pivot(jt, ax):                                        # the head's centre if the sphere sits behind the joint, else along the axis
    d = jt['piv'] - jt['mid']; r = min(max(jt['r'], 3.0), 9.0)
    return jt['piv'] if 0.6 * r < np.linalg.norm(d) < 1.3 * r and d @ ax < 0 else jt['mid'] - ax * 0.8 * r
J = {(f, k): joint(r[k], r[k + 1]) for f, r in enumerate(rays) for k in range(len(r) - 1)}
J['cmc'] = joint(byname['trapezium'], rays[4][0])
nodes = []                                                # a ray's nodes: [point, bone]: metacarpal head, PIP, DIP (IP), tip
for f, r in enumerate(rays):
    nd = [[pivot(J[f, k], unit(J[f, k]['mid'] - bcen[r[k]])), r[k]] for k in range(len(r) - 1)]
    P = BU[bverts[r[-1]]]; nd.append([P[np.argmax(np.linalg.norm(P - J[f, len(r) - 2]['mid'], axis=1))], r[-1]])
    nodes.append(nd)
cap = bcen[byname['capitate']]
blen = [sum(np.linalg.norm(nd[k + 1][0] - nd[k][0]) for k in range(len(nd) - 1)) for nd in nodes]

# ------------------------------------------------------------------------------------------------ 1. the palm
def fitline(P):
    c = P.mean(0); _, _, v = np.linalg.svd(P - c, full_matrices=False); return c, v[0]
anch = []
for f in range(4):
    cl = CL[f]; c, u = fitline(cl[-10:]); u = u if u @ (cl[0] - cl[-1]) > 0 else -u
    anch.append((c + u * ((cl[-1] - c) @ u), u, np.linalg.norm(np.diff(cl, axis=0), axis=1).sum()))
def skin_marks(sc_):                                      # knuckles on the finger lines; the capitate in the wrist's middle
    Ms = [c0 - u * (sc_ * blen[f] + PAD - A) + dors for f, (c0, u, A) in enumerate(anch)]
    x = Ms[1] - ha * np.linalg.norm(nodes[1][0][0] - cap) * sc_
    m = V[hand & (np.abs((V - x) @ ha) < 2.0)].mean(0)
    return np.array(Ms + [x + (m - x) - ha * ((m - x) @ ha)])
XL = np.array([nodes[f][0][0] for f in range(4)] + [cap]); WL = np.array([1, 1, 1, 1, 0.7])
SC = 1.0
for it in range(8): YL = skin_marks(SC); SC, RG, TG = umeyama(XL, YL, WL)
palmb = [rays[f][0] for f in range(4)] + [byname[k] for k in ('scaphoid', 'capitate', 'hamate', 'trapezium', 'trapezoid', 'triquetrum', 'pisiform')]
PB = np.concatenate([BU[bverts[c]][::6] for c in palmb])
proj = np.eye(3) - np.outer(dors, dors); ctr = XL.mean(0)
def params(p):
    Rd = axisrot(p[:3], np.linalg.norm(p[:3])) if np.linalg.norm(p[:3]) > 1e-12 else np.eye(3)
    s_ = SC * math.exp(p[6]); R_ = Rd @ RG
    return s_, R_, TG + SC * RG @ ctr - s_ * R_ @ ctr + p[3:6]   # turning about the palm's centre
def energy(p):
    s_, R_, t_ = params(p); L = (s_ * XL @ R_.T + t_) - YL
    e = sum(float((proj @ L[i]) @ (proj @ L[i])) * WL[i] for i in range(5))
    th, _ = sdist(skinbvh0, s_ * PB @ R_.T + t_)
    return e + 40.0 * float((np.maximum(0, CLEAR - th) ** 2).mean()) + 20.0 * (p[6] / 0.03) ** 2
pb, _ = neldermead(energy, np.zeros(7), [0.04, 0.04, 0.04, 2.0, 2.0, 2.0, 0.02], 400)
pb, _ = neldermead(energy, pb, [0.02, 0.02, 0.02, 1.0, 1.0, 1.0, 0.01], 400)
SC, RG, TG = params(pb)
print('palm: scale', round(SC, 4))
BA = {c: SC * RG for c in names}; Bb = {c: TG.copy() for c in names}   # each bone: x -> A x + b
def tf(c, p): return BA[c] @ p + Bb[c]
def turn(cs, Q, p):
    for c in cs: BA[c] = Q @ BA[c]; Bb[c] = Q @ (Bb[c] - p) + p
node = lambda f, k: tf(nodes[f][k][1], nodes[f][k][0])
def along(Q, p, L, start):                                # the first point of polyline Q past index start at distance L from p
    for i in range(start, len(Q) - 1):
        a0, a1 = Q[i], Q[i + 1]
        if np.linalg.norm(a1 - p) >= L:
            d = a1 - a0; f0 = a0 - p; A_, B_, C_ = d @ d, 2 * f0 @ d, f0 @ f0 - L * L
            return a0 + (-B_ + math.sqrt(max(B_ * B_ - 4 * A_ * C_, 0))) / (2 * A_) * d, i
    return Q[-1], len(Q) - 2

# ------------------------------------------------------------------------------------------------ 2. rays along the fingers
for f in range(4):
    Q = np.vstack([YL[f][None], CL[f][::-1]])
    arcq = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    Q = Q + dors * (0.5 - 1.5 * smooth01((arcq - (arcq[-1] - 30)) / 30))[:, None]   # joints a little to the back, the tip to the pad
    r = rays[f]; p = node(f, 0); idx = 0
    for k in range(1, len(r)):
        X_ = node(f, k); Yp, idx = along(Q, p, np.linalg.norm(X_ - p), idx)
        turn(r[k:], rot(X_ - p, Yp - p), p); p = Yp
cl = CL[4]; c, u = fitline(cl[-8:]); u = u if u @ (cl[0] - cl[-1]) > 0 else -u
Qt = np.vstack([np.array([cl[-1] - u * k for k in (40.0, 32.0, 24.0, 16.0, 8.0)]), cl[::-1]]) + dors * 0.5
r = rays[4]; p = tf(byname['trapezium'], J['cmc']['mid'])
nodes4 = [[J['cmc']['mid'], r[0]]] + nodes[4]
for k in range(1, 4):
    X_ = tf(nodes4[k][1], nodes4[k][0]); L = np.linalg.norm(X_ - p)
    if k == 1: idx = max(int(np.argmin(np.abs(np.linalg.norm(Qt - p, axis=1) - L))) - 1, 0)
    Yp, idx = along(Qt, p, L, idx); turn(r[k - 1:], rot(X_ - p, Yp - p), p); p = Yp

# ------------------------------------------------------------------------------------------------ 3. the pose
X = V.copy()
pp = np.array([node(f, 0) for f in range(4)] + [tf(rays[f][0], mcb[f]) for f in range(4)])
_, _, v = np.linalg.svd(pp - pp.mean(0), full_matrices=False); npal = v[2] if v[2] @ dors > 0 else -v[2]
lam = V @ tt
lamf = [node(f, 0) @ tt for f in range(4)]
# each finger's share of the palm: its piece and its strip of palm, diffused over the mesh so the webs blend
own = np.zeros((n, 4))
for f in range(4):
    lo = -1e9 if f == 3 else 0.5 * (lamf[f] + lamf[f + 1]); hi = lamf[0] + 13.0 if f == 0 else 0.5 * (lamf[f] + lamf[f - 1])
    own[:, f] = (lam >= lo) & (lam < hi) & hand
for f in range(4): own[fing[f]] = 0; own[fing[f], f] = 1
fixed = np.zeros(n, bool)
for f in range(4): fixed |= deep[f]
Em = E[hand[E[:, 0]] & hand[E[:, 1]]]
deg = np.zeros(n); np.add.at(deg, Em[:, 0], 1); np.add.at(deg, Em[:, 1], 1)
upd = hand & ~fixed & (deg > 0)
for it in range(40):
    acc = np.zeros_like(own); np.add.at(acc, Em[:, 0], own[Em[:, 1]]); np.add.at(acc, Em[:, 1], own[Em[:, 0]])
    own[upd] = acc[upd] / deg[upd][:, None]
for f in range(4):                                        # straight, and in the palm's plane
    N = [node(f, k) for k in range(4)]; d1, d2, d3 = N[1] - N[0], N[2] - N[1], N[3] - N[2]
    g = unit(d1 - npal * (d1 @ npal))
    Q3, Q2, Q1 = rot(d3, d2), rot(d2, d1), rot(d1, g)
    b3, b2, b1 = unit(unit(d2) + unit(d3)), unit(unit(d1) + unit(d2)), unit(unit(d1) + g)
    X = wturn(X, Q3, N[2], fing[f] * smooth01(((V - N[2]) @ b3) / 10.0 + 0.5)); turn(rays[f][3:], Q3, N[2])
    X = wturn(X, Q2, N[1], fing[f] * smooth01(((V - N[1]) @ b2) / 14.0 + 0.5)); turn(rays[f][2:], Q2, N[1])
    X = wturn(X, Q1, N[0], own[:, f] * smooth01(((V - N[0]) @ b1) / 22.0 + 0.5)); turn(rays[f][1:], Q1, N[0])
# the table: the face of the palm's convex hull straight below its centre
def support(P, down):
    bm = bmesh.new()
    for p in P: bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=list(bm.verts)); bm.faces.ensure_lookup_table()
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    com = P.mean(0); best = None
    for fc in bm.faces:
        nrm = np.array(fc.normal)
        if nrm @ down <= 0.1: continue
        q = [np.array(v.co) for v in fc.verts]
        x = com + down * ((q[0] - com) @ nrm) / (down @ nrm)
        if all(np.cross(q[(i + 1) % len(q)] - q[i], x - q[i]) @ nrm >= -1e-9 for i in range(len(q))): best = (nrm, q[0]); break
    bm.free(); return best
palm = hand.copy()
for f in range(4): palm &= ~fing[f]
palm &= ~(gthumb < 70)
nt, p0 = support(X[palm], -npal); nt = -nt
height = lambda P: (P - p0) @ nt
for it in range(4):                                       # each finger turns about its knuckle until it lies on the table
    for f in range(4):
        N0 = node(f, 0); g = unit(node(f, 3) - N0)
        low = np.where(fing[f])[0][np.argmin(height(X[fing[f]]))]; h = height(X[low])
        d = np.linalg.norm((X[low] - N0) - nt * ((X[low] - N0) @ nt))
        Q = axisrot(np.cross(nt, g), h / d)
        X = wturn(X, Q, N0, own[:, f] * smooth01(((V - N0) @ unit(V[tips[f]] - N0)) / 24.0 + 0.5)); turn(rays[f][1:], Q, N0)
yy = nt; xx = unit(ha - nt * (ha @ nt)); zz = np.cross(xx, yy)
tside = -zz if tt @ -zz > 0 else zz
# the wrist: the forearm turns about the capitate's head onto the table, in line with the middle metacarpal
capP = BU[bverts[byname['capitate']]]; cax = unit(bcen[rays[1][0]] - cap)
cq = capP[(capP - cap) @ cax < np.percentile((capP - cap) @ cax, 25)]
WP = tf(byname['capitate'], sphere(cq)[0])
sa = (V - V[hand].mean(0)) @ ha; spiv = (WP - X[hand].mean(0)) @ xx
wf = 1 - smooth01((sa - spiv + 5.0) / 36.0 + 0.5)        # 1 on the forearm, 0 on the hand
def section(P, d, half=3.0): return P[np.abs((P - WP) @ xx + d) < half].mean(0)
c1, c2 = section(X[arm], 40.0), section(X[arm], 130.0)
mc3 = unit(node(1, 0) - tf(rays[1][0], mcb[1]))
Q = rot(c2 - c1, -unit(mc3 - yy * (mc3 @ yy))); X = wturn(X, Q, WP, wf); turn([radius, ulna], Q, WP)
for it in range(4):
    fm = arm & (sa < spiv - 45)
    low = np.where(fm)[0][np.argmin(height(X[fm]))]; h = height(X[low])
    d = np.linalg.norm((X[low] - WP) - yy * ((X[low] - WP) @ yy))
    Q = axisrot(np.cross(yy, unit(X[low] - WP)), h / d); X = wturn(X, Q, WP, wf); turn([radius, ulna], Q, WP)
for it in range(4):                                       # radius and ulna onto the forearm's centre line, 1 mm to the back
    Pb = np.concatenate([BU[bverts[c]] @ BA[c].T + Bb[c] for c in (radius, ulna)])
    cb = section(Pb, 75.0, 4.0); cs = section(X[arm & (sa < spiv - 20)], 75.0, 4.0) + yy * 1.0
    Q = rot(cb - WP, cs - WP); turn([radius, ulna], Q, WP)
# the thumb: straight, then about its carpometacarpal joint onto the table
Cn = tf(byname['trapezium'], J['cmc']['mid'])
TN = [node(4, k) for k in range(3)]
def gnear(p, r=9.0):
    d = np.linalg.norm(V - p, axis=1); m = hand & (d < r) & np.isfinite(gthumb); return float(np.median(gthumb[m]))
g_ip, g_mcp = gnear(TN[1]), gnear(TN[0]); g_cmc = g_mcp + float(np.linalg.norm(TN[0] - Cn))
thumbw = lambda g0, e: (1 - smooth01((gthumb - g0) / (2 * e) + 0.5)) * hand
Q = rot(TN[2] - TN[1], TN[1] - TN[0]); X = wturn(X, Q, TN[1], thumbw(g_ip, 6.0)); turn(rays[4][2:], Q, TN[1])
Q = rot(TN[1] - TN[0], TN[0] - Cn); X = wturn(X, Q, TN[0], thumbw(g_mcp, 9.0)); turn(rays[4][1:], Q, TN[0])
wc = (1 - smooth01((gthumb - g_mcp + 4) / (g_cmc - g_mcp + 4))) * hand * smooth01((lam - lamf[0] - 2.0) / 10.0)
ang = math.radians(THUMB_ANGLE)
Q = rot(node(4, 2) - Cn, math.cos(ang) * xx + math.sin(ang) * tside); X = wturn(X, Q, Cn, wc); turn(rays[4], Q, Cn)
thumbm = hand & (gthumb < g_mcp)
for it in range(4):
    low = np.where(thumbm)[0][np.argmin(height(X[thumbm]))]; h = height(X[low])
    d = np.linalg.norm((X[low] - Cn) - yy * ((X[low] - Cn) @ yy))
    Q = axisrot(np.cross(yy, unit(node(4, 2) - Cn)), h / d); X = wturn(X, Q, Cn, wc); turn(rays[4], Q, Cn)

# ------------------------------------------------------------------------------------------------ 4. the fingers' lengths
STRETCH = []
for f in range(5):
    N0, tipb = node(f, 0), node(f, len(rays[f]) - 1); u = unit(tipb - N0); L = (X[tips[f]] - N0) @ u
    over = PAD - (L - (tipb - N0) @ u)
    STRETCH.append(round(max(0.0, float(over)), 2))
    if over <= 0: continue
    w = own[:, f] if f < 4 else thumbw(g_mcp + 8.0, 8.0)
    sx = (X - N0) @ u
    X = X + u * (over * w * smooth01((sx + 8.0) / (L + 8.0)))[:, None]
print('fingers stretched (mm)', STRETCH)
# the thumb's metacarpal turns a little about its carpometacarpal joint (up to 8 degrees) and its phalanges follow
# without turning, wherever that leaves the three bones deepest in the posed skin
posedbvh = BVHTree.FromPolygons(X.tolist(), T[arm[T].all(1)].tolist())
TB = [(c, BU[bverts[c]][::4]) for c in rays[4]]
tax = unit(node(4, 0) - Cn); e1 = unit(np.cross(tax, yy)); e2 = np.cross(tax, e1)
def thumb_try(Q):
    m0 = node(4, 0); m1 = (m0 - Cn) @ Q.T + Cn
    P = [((BA[c] @ Pc.T).T + Bb[c] - Cn) @ Q.T + Cn if c == rays[4][0] else (BA[c] @ Pc.T).T + Bb[c] + (m1 - m0) for c, Pc in TB]
    return float(sdist(posedbvh, np.concatenate(P))[0].min())
best = (thumb_try(np.eye(3)), np.eye(3)); first = best[0]
for a1 in np.radians(np.arange(-8, 8.1, 2.0)):
    for a2 in np.radians(np.arange(-8, 8.1, 2.0)):
        Q = axisrot(e1, a1) @ axisrot(e2, a2); dval = thumb_try(Q)
        if dval > best[0] + 1e-9: best = (dval, Q)
turn(rays[4], best[1], Cn); turn(rays[4][1:], best[1].T, node(4, 0))
print('thumb: least depth', round(first, 2), '->', round(best[0], 2), 'mm; turned', round(math.degrees(axang(best[1])[1]), 1), 'degrees')

# ------------------------------------------------------------------------------------------------ the frame
RF = np.stack([xx, yy, zz])                               # rows: posed space -> the frame's axes
def bone_pts(c): return BU[bverts[c]] @ BA[c].T + Bb[c]
rsty = max(bone_pts(radius), key=lambda p: p @ xx); usty = max(bone_pts(ulna), key=lambda p: p @ xx)
O = 0.5 * (rsty + usty)
keep = arm & ((X - O) @ xx > -SKIN_CUT - 15)
O = O + yy * ((X[keep] - O) @ yy).min()                   # the lowest skin point on y = 0
toF = lambda P: (P - O) @ RF.T
SX = toF(X)
BP = {c: toF(bone_pts(c)) for c in names}
assert (SX[tips[4]] @ np.array([0, 0, 1.0])) < 0         # the thumb is on -z
print('wrist at x = 0; skin from x =', round(float(SX[keep][:, 0].min()), 1), 'to', round(float(SX[keep][:, 0].max()), 1))

# ------------------------------------------------------------------------------------------------ the lunate (modelled)
# The segmentation has none. Grown from a small sphere in the gap between radius, scaphoid, capitate, hamate and
# triquetrum: each step every point moves out along its normal while it is more than LUNATE_GAP from every
# neighbour and inside a lunate-sized ellipsoid (17 x 19 x 16 mm across, dorsal-palmar, along), and the surface is
# relaxed toward its neighbours' average.
LUN = None
if 'lunate' not in byname:
    nbrs = [radius, ulna] + [byname[k] for k in ('scaphoid', 'capitate', 'hamate', 'triquetrum', 'pisiform')]
    NP = np.concatenate([BP[c] for c in nbrs]); kd = kdtree(NP)
    cp = BP[byname['capitate']]; pole = cp[np.argmin(cp[:, 0])]
    rp = BP[radius]; q = rp[np.argmin(np.linalg.norm(rp - pole, axis=1))]
    ax_ = unit(q - pole); e1 = unit(np.cross(ax_, [0, 1.0, 0])); e2 = np.cross(ax_, e1)
    best = (-1, None)
    for t in np.linspace(0.2, 0.8, 13):
        for u1 in np.arange(-6, 6.5, 0.5):
            for u2 in np.arange(-6, 6.5, 0.5):
                p = pole + (q - pole) * t + e1 * u1 + e2 * u2; c = kd.find(p)[2]
                if c > best[0]: best = (c, p)
    seed = best[1]
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.5)
    LP = np.array([v.co for v in bm.verts]) + seed; bm.faces.ensure_lookup_table()
    LT = np.array([[v.index for v in f_.verts] for f_ in bm.faces]); bm.free()
    LE = np.unique(np.sort(np.concatenate([LT[:, [0, 1]], LT[:, [1, 2]], LT[:, [2, 0]]]), axis=1), axis=0)
    ldeg = np.zeros(len(LP)); np.add.at(ldeg, LE[:, 0], 1); np.add.at(ldeg, LE[:, 1], 1)
    semi = np.array([8.0, 9.5, 8.5])
    for it in range(160):
        fn_ = np.cross(LP[LT[:, 1]] - LP[LT[:, 0]], LP[LT[:, 2]] - LP[LT[:, 0]])
        vn = np.zeros_like(LP)
        for k in range(3): np.add.at(vn, LT[:, k], fn_)
        vn /= np.linalg.norm(vn, axis=1)[:, None]
        clr = np.array([kd.find(p)[2] for p in LP])
        inside = (((LP - seed) / semi) ** 2).sum(1) < 1
        step = np.where((clr > LUNATE_GAP + 0.1) & inside, 0.15, 0.0) - np.where(clr < LUNATE_GAP - 0.05, 0.15, 0.0)
        LP = LP + vn * step[:, None]
        acc = np.zeros_like(LP); np.add.at(acc, LE[:, 0], LP[LE[:, 1]]); np.add.at(acc, LE[:, 1], LP[LE[:, 0]])
        LP = LP + 0.2 * (acc / ldeg[:, None] - LP)
    LUN = (LP, LT)
    print('lunate: seed clearance', round(best[0], 1), 'size', np.round(np.ptp(LP, 0), 1), 'least clearance', round(float(min(kd.find(p)[2] for p in LP)), 2))

# ------------------------------------------------------------------------------------------------ meshes: cut, cap, decimate
def to_bm(P, Tr):
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in P]
    for t in Tr:
        try: bm.faces.new([vs[i] for i in t])
        except ValueError: pass
    return bm
def cut_cap(bm, x0):                                      # keep x >= x0, close the cut with flat faces
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(x0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
    bnd = [e for e in bm.edges if e.is_boundary]
    if bnd:
        bmesh.ops.holes_fill(bm, edges=bnd, sides=0)
        bmesh.ops.triangulate(bm, faces=[f_ for f_ in bm.faces if len(f_.verts) > 3])
def from_bm(bm, name, tris):
    m = bpy.data.meshes.new(name); bm.to_mesh(m); bm.free()
    ob = bpy.data.objects.new(name, m); sc.collection.objects.link(ob)
    nt_ = sum(len(p.vertices) - 2 for p in m.polygons)
    if tris < nt_:
        bpy.context.view_layer.objects.active = ob
        for x_ in bpy.context.view_layer.objects: x_.select_set(False)
        ob.select_set(True)
        d = ob.modifiers.new('dec', 'DECIMATE'); d.ratio = tris / nt_; bpy.ops.object.modifier_apply(modifier='dec')
    m = ob.data; m.calc_loop_triangles()
    P = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', P)
    I = np.empty(len(m.loop_triangles) * 3, dtype=np.int64); m.loop_triangles.foreach_get('vertices', I)
    return P.reshape(-1, 3), I.reshape(-1, 3), ob
kidx = np.where(keep)[0]; rm = -np.ones(n, np.int64); rm[kidx] = np.arange(len(kidx))
bm = to_bm(SX[kidx], rm[T[keep[T].all(1)]]); cut_cap(bm, -SKIN_CUT)
SP, ST, sob = from_bm(bm, 'skin', SKIN_TRIS)
order = [c for c in sorted(names, key=lambda c: (c in (radius, ulna), names[c]))]
area = {}
for c in order:
    Pc = BP[c]; loc = -np.ones(len(BU), np.int64); loc[bverts[c]] = np.arange(len(bverts[c]))
    Tc = loc[BF[blab[BF[:, 0]] == c]]
    area[c] = (Pc, Tc, 0.5 * np.linalg.norm(np.cross(Pc[Tc[:, 1]] - Pc[Tc[:, 0]], Pc[Tc[:, 2]] - Pc[Tc[:, 0]]), axis=1).sum())
pieces_ = {}
for part, members, total in (('bones', [c for c in order if c not in (radius, ulna)], BONE_TRIS), ('forearm', [radius, ulna], FORE_TRIS)):
    items = [(names[c], area[c][0], area[c][1]) for c in members]
    if part == 'bones' and LUN is not None: items.append(('lunate', LUN[0], LUN[1]))
    def ar(P, Tr): return 0.5 * np.linalg.norm(np.cross(P[Tr[:, 1]] - P[Tr[:, 0]], P[Tr[:, 2]] - P[Tr[:, 0]]), axis=1).sum()
    wsum = sum(ar(P, Tr) ** 0.7 for _, P, Tr in items)
    out = []
    for nm, P, Tr in items:
        bm = to_bm(P, Tr)
        if part == 'forearm':
            bisect_x = -BONE_CUT; cut_cap(bm, bisect_x)
        tris = int(round(total * ar(P, Tr) ** 0.7 / wsum)) if part == 'bones' else total // 2
        Pd, Td, ob = from_bm(bm, nm, tris); out.append((nm, Pd, Td))
    pieces_[part] = out
print('skin', len(SP), 'vertices', len(ST), 'triangles;', {k: sum(len(x[2]) for x in v) for k, v in pieces_.items()}, 'bone triangles')

# ------------------------------------------------------------------------------------------------ 5. soft tissue: push the skin out
RAY = Vector((0.1234, 0.9871, 0.1012)).normalized()
def sdist_closed(bvh, P, VN, Tr):                         # the closed skin: inside by the parity of a ray's crossings
    d = np.empty(len(P)); nr = np.empty((len(P), 3))
    for i, p in enumerate(P):
        loc, _, fi, dd = bvh.find_nearest(Vector(p)); org = Vector(p); hits = 0
        while True:
            h = bvh.ray_cast(org, RAY)
            if h[0] is None: break
            hits += 1; org = h[0] + RAY * 1e-4
        d[i] = dd if hits % 2 else -dd; nr[i] = VN[Tr[fi]].mean(0)
    return d, nr
ALLB = np.concatenate([P for v in pieces_.values() for _, P, _ in v])
if 'dump' in argv: np.savez('/tmp/cxr-hand/prepush.npz', SP=SP, ST=ST, ALLB=ALLB, owner=np.concatenate([[nm] * len(P) for v in pieces_.values() for nm, P, _ in v])); sys.exit(0)
SP0 = SP.copy()
def vnormals(P, Tr):
    fn_ = np.cross(P[Tr[:, 1]] - P[Tr[:, 0]], P[Tr[:, 2]] - P[Tr[:, 0]]); vn = np.zeros_like(P)
    for k in range(3): np.add.at(vn, Tr[:, k], fn_)
    return vn / np.maximum(np.linalg.norm(vn, axis=1), 1e-12)[:, None]
SE = np.unique(np.sort(np.concatenate([ST[:, [0, 1]], ST[:, [1, 2]], ST[:, [2, 0]]]), axis=1), axis=0)
sdeg = np.ones(len(SP)); np.add.at(sdeg, SE[:, 0], 1); np.add.at(sdeg, SE[:, 1], 1)
def esmooth(Fv, k):                                       # k passes of averaging over the skin's edges
    for _ in range(k):
        acc = Fv.copy(); np.add.at(acc, SE[:, 0], Fv[SE[:, 1]]); np.add.at(acc, SE[:, 1], Fv[SE[:, 0]]); Fv = acc / sdeg[:, None]
    return Fv
def snormals(P):
    vn = esmooth(vnormals(P, ST), 3); return vn / np.linalg.norm(vn, axis=1)[:, None]
def required(nr): return THICK + (THICK_PALM - THICK) * smooth01((-nr[:, 1] - 0.3) / 0.4)
capmask = SP[:, 0] < -SKIN_CUT + 0.5
# each bone point too near the skin moves the skin round its nearest point out along the (smoothed) normal by what
# is missing, less with distance (to 6 mm and 2.5 mm more for each mm missing); only skin facing the same way moves (not the far side of a thin web)
for it in range(10):
    bvh = BVHTree.FromPolygons(SP.tolist(), ST.tolist()); vn = snormals(SP)
    t, nr = sdist_closed(bvh, ALLB, vn, ST); req = required(nr) + 0.1
    bad = np.where(t < req)[0]
    print('push', it, len(bad), 'bone points too shallow, least', round(float(t.min()), 2))
    if len(bad) == 0: break
    kds = kdtree(SP); disp = np.zeros(len(SP))
    for i in bad:
        loc, _, fi, _ = bvh.find_nearest(Vector(ALLB[i])); nm = vn[ST[fi]].mean(0); dd = req[i] - t[i]
        R = 6.0 + 2.5 * dd
        for (co, j, dist) in kds.find_range(loc, R):
            if vn[j] @ nm >= 0.5: disp[j] = max(disp[j], dd * (1 - smooth01(dist / R)))
    disp[capmask] = 0
    SP = SP + vn * disp[:, None]
PUSH = float(np.linalg.norm(SP - SP0, axis=1).max())
lift = SP[:, 1].min(); SP[:, 1] -= lift                   # the lowest skin point back on y = 0
for k in pieces_: pieces_[k] = [(nm, P - np.array([0, lift, 0]), Tr) for nm, P, Tr in pieces_[k]]
ALLB = np.concatenate([P for v in pieces_.values() for _, P, _ in v])

# ------------------------------------------------------------------------------------------------ rounding, AO, stats
SP = np.round(SP, 2)
pieces_ = {k: [(nm, np.round(P, 2), Tr) for nm, P, Tr in v] for k, v in pieces_.items()}
ALLB = np.concatenate([P for v in pieces_.values() for _, P, _ in v])
SN = vnormals(SP, ST)
bvh = BVHTree.FromPolygons(SP.tolist(), ST.tolist())
t, nr = sdist_closed(bvh, ALLB, snormals(SP), ST)
palmside = nr[:, 1] < -0.5
stats = dict(min=round(float(t.min()), 2), p1=round(float(np.percentile(t, 1)), 2), median=round(float(np.median(t)), 2),
             palm_side_min=round(float(t[palmside].min()), 2), push_max=round(PUSH, 2), fingers_stretched=dict(zip(FN, STRETCH)))
per = {}
k0 = 0
for part in ('bones', 'forearm'):
    for nm, P, Tr in pieces_[part]: per[nm] = round(float(t[k0:k0 + len(P)].min()), 2); k0 += len(P)
stats['per_bone_min'] = per
print('soft tissue over the bones (mm):', json.dumps({k: v for k, v in stats.items() if k != 'per_bone_min'}))
# how open each vertex is to the light round it (ambient occlusion): 64 seeded directions over the hemisphere of its
# normal, rays to 60 mm, then one pass of smoothing over the edges (touch-screen's, in millimetres)
rs = np.random.RandomState(7); K = 64
u1, u2 = rs.rand(K), rs.rand(K)
D = np.stack([np.sqrt(u1) * np.cos(2 * np.pi * u2), np.sqrt(u1) * np.sin(2 * np.pi * u2), np.sqrt(1 - u1)], 1)
AO = np.empty(len(SP))
for i in range(len(SP)):
    nz = SN[i]; tg = np.cross(nz, [1.0, 0, 0] if abs(nz[0]) < 0.9 else [0, 1.0, 0]); tg /= np.linalg.norm(tg); bt = np.cross(nz, tg)
    org = Vector(SP[i] + nz * 0.6); hit = 0
    for d in D:
        if bvh.ray_cast(org, Vector(tg * d[0] + bt * d[1] + nz * d[2]), 60.0)[0] is not None: hit += 1
    AO[i] = 1 - hit / K
Ed = np.unique(np.sort(np.concatenate([ST[:, [0, 1]], ST[:, [1, 2]], ST[:, [2, 0]]]), axis=1), axis=0)
acc = AO.copy(); cnt = np.ones(len(SP))
np.add.at(acc, Ed[:, 0], AO[Ed[:, 1]]); np.add.at(acc, Ed[:, 1], AO[Ed[:, 0]]); np.add.at(cnt, Ed[:, 0], 1); np.add.at(cnt, Ed[:, 1], 1)
AO8 = np.clip(np.round(acc / cnt * 255), 0, 255).astype('<u1')

# ------------------------------------------------------------------------------------------------ write hand.mesh
def sha(path): return hashlib.sha256(open(path, 'rb').read()).hexdigest()
parts, blobs = [], []
def add(name, P, Tr, ao=None, pieces=None):
    assert len(P) < 65536, (name, len(P))
    e = dict(name=name, vertices=len(P), triangles=len(Tr), ao=ao is not None)
    if pieces: e['pieces'] = pieces
    parts.append(e)
    b = P.astype('<f4').tobytes() + Tr.astype('<u2').tobytes() + (ao.tobytes() if ao is not None else b'')
    blobs.append(b + b'\0' * ((4 - len(b) % 4) % 4))
add('skin', SP, ST, AO8)
for part in ('bones', 'forearm'):
    Ps, Ts, pc, vo, to_ = [], [], [], 0, 0
    for nm, P, Tr in pieces_[part]:
        pc.append(dict(name=nm, firstVertex=vo, vertices=len(P), firstTriangle=to_, triangles=len(Tr), **({'modelled': True} if nm == 'lunate' and LUN is not None else {})))
        Ps.append(P); Ts.append(Tr + vo); vo += len(P); to_ += len(Tr)
    add(part, np.concatenate(Ps), np.concatenate(Ts), None, pc)
allp = np.concatenate([SP, ALLB])
head = dict(parts=parts, units='mm', thumb='-z',
            frame='millimetres; y = 0 is the detector (table) top, the lowest skin point on it, +y up through the back of the '
                  'hand (palm down); +x along the hand (the middle metacarpal) toward the fingertips, x = 0 at the middle of the '
                  'line between the tips of the radial and ulnar styloids (about the wrist crease), the forearm to -x; z across, '
                  'z = 0 there, the thumb on -z; a right hand',
            cuts=dict(skin=-SKIN_CUT, bones=-BONE_CUT, capped=True),
            sources=[dict(part='skin', title='Human Base Meshes v1.4.1, GEO-body_male_realistic (multires level %d), left arm mirrored' % LEVEL,
                          author='Blender Studio', licence='CC0', url='https://www.blender.org/download/demo-files/',
                          file='human_base_meshes_bundle.blend', sha256='3c121505651140ceb4d69fd1d8923f7788ffadd81672f5be14845a5f2c75c137'),
                     dict(part='bones, forearm', title='Upper Right Extremity_HUman Skeleton (3DPX-016808)', author='My Segmenter',
                          licence='CC BY 4.0', url='https://3d.nih.gov/entries/3DPX-016808',
                          file='nih-3dpx-016808-upper-right-extremity.stl', sha256=sha(STL),
                          note='lunate not in the segmentation: modelled (see bake/hand.py)' if LUN is not None else '')],
            soft_tissue=dict((k, v) for k, v in stats.items() if k != 'per_bone_min'),
            bbox=[allp.min(0).round(2).tolist(), allp.max(0).round(2).tolist()])
hb = json.dumps(head).encode(); hb += b' ' * ((4 - len(hb) % 4) % 4)
open(f'{OUT}/hand.mesh', 'wb').write(b'MESH' + struct.pack('<I', len(hb)) + hb + b''.join(blobs))

# ------------------------------------------------------------------------------------------------ hand.json: landmarks
FB = {nm: P for v in pieces_.values() for nm, P, _ in v}
def F(p): return toF(p) - np.array([0, lift, 0])
def r2(p): return np.round(np.asarray(p, float), 2).tolist()
def midsection(P, a0, a1):                                # the centre of a bone halfway between two points on its axis
    m = 0.5 * (a0 + a1); ax = unit(a1 - a0); return P[np.abs((P - m) @ ax) < 1.5].mean(0)
digits = {}
for f in range(5):
    r = rays[f]
    base_ = F(tf(r[0], mcb[f]))
    js = [F(node(f, k)) for k in range(len(r))]           # MCP, PIP, DIP (thumb: MCP, IP), tip
    chain = [base_] + js
    pts = []
    for k, c in enumerate(r):                             # a joint (the metacarpal's base: a section near it), then the bone's middle
        P = FB[names[c]]; a0, a1 = chain[k], chain[k + 1]
        pts += [midsection(P, a0, a0 + 0.2 * (a1 - a0)) if k == 0 else a0, midsection(P, a0, a1)]
    pts.append(js[-1])
    u = unit(js[-1] - js[0]); near = np.linalg.norm(np.cross(SP - js[-1], u), axis=1) < 6
    stip = SP[near][np.argmax((SP[near] - js[-1]) @ u)]
    digits[FN[f]] = dict(centreline=r2(pts), centreline_points=(['metacarpal base', 'metacarpal', 'MCP', 'proximal phalanx', 'PIP', 'middle phalanx', 'DIP', 'distal phalanx', 'tip']
                                                               if f < 4 else ['metacarpal base', 'metacarpal', 'MCP', 'proximal phalanx', 'IP', 'distal phalanx', 'tip']), joints=dict(zip(['mcp', 'pip', 'dip', 'tip'] if f < 4 else ['mcp', 'ip', 'tip'], [r2(p) for p in js])),
                         skin_tip=r2(stip))
def section_centre(P, x):
    s_ = P[np.abs(P[:, 0] - x) < 1.0]; return r2(s_.mean(0)) if len(s_) else None
FR, FU = FB['radius'], FB['ulna']
wsec = SP[np.abs(SP[:, 0]) < 1.0]
mids = [digits[FN[f]]['centreline'][1] for f in range(4)]
land = dict(units='mm', frame=head['frame'], thumb='-z', digits=digits,
            wrist=dict(centre=r2(wsec.mean(0)), radial_styloid=r2(F(rsty)), ulnar_styloid=r2(F(usty)), pivot=r2(F(WP))),
            radius=dict(cut=section_centre(FR, -BONE_CUT + 1.5), wrist=section_centre(FR, -12.0)),
            ulna=dict(cut=section_centre(FU, -BONE_CUT + 1.5), wrist=section_centre(FU, -12.0)),
            pisiform=r2(FB['pisiform'].mean(0)), hamate=r2(FB['hamate'].mean(0)), scaphoid=r2(FB['scaphoid'].mean(0)),
            trapezium=r2(FB['trapezium'].mean(0)), lunate=r2(FB['lunate'].mean(0)),
            palm_centre=r2(np.mean(mids, axis=0)), skin_thickness=stats)
open(f'{OUT}/hand.json', 'w').write(json.dumps(land, indent=1) + '\n')
print(json.dumps(dict((k, v) for k, v in head.items() if k in ('parts', 'bbox')))[:600])

# ------------------------------------------------------------------------------------------------ a look
if LOOK:
    for ob in list(sc.collection.objects): sc.collection.objects.unlink(ob)
    def mk(name, P, Tr, col):
        m = bpy.data.meshes.new(name); m.from_pydata((P * 0.001).tolist(), [], Tr.tolist()); m.update()
        for p in m.polygons: p.use_smooth = True
        ob = bpy.data.objects.new(name, m); sc.collection.objects.link(ob); ob.color = col; return ob
    sk = mk('skin', SP, ST, (0.93, 0.72, 0.62, 0.3))
    bo = [mk(nm, P, Tr, (0.97, 0.96, 0.9, 1)) for v in pieces_.values() for nm, P, Tr in v]
    sc.render.engine = 'BLENDER_WORKBENCH'; shd = sc.display.shading
    shd.light = 'STUDIO'; shd.color_type = 'OBJECT'; shd.show_cavity = False
    sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.color = (0.05, 0.05, 0.06)
    sc.render.resolution_x = 1600; sc.render.resolution_y = 1000
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 0.33; cam.data.clip_end = 10
    cen = Vector((0.04, 0.02, -0.025))
    from mathutils import Matrix
    def shoot(fn, fwd, up):
        fwd, up = Vector(fwd), Vector(up); right = fwd.cross(up)
        cam.matrix_world = Matrix.Translation(cen - fwd * 1.0) @ Matrix((right, up, -fwd)).transposed().to_4x4()
        sc.render.filepath = f'{LOOK}-{fn}.png'; bpy.ops.render.render(write_still=True)
    views = (('dorsal', (0, -1, 0), (0, 0, -1)), ('palm', (0, 1, 0), (0, 0, -1)), ('side', (0, 0, 1), (0, 1, 0)), ('ulnar', (0, 0, -1), (0, 1, 0)))
    for fn, fw, up in views: shoot(fn, fw, up)
    sk.color = (0.93, 0.72, 0.62, 1.0)
    for b in bo: b.hide_render = True
    for fn, fw, up in views: shoot('skin-' + fn, fw, up)
    sk.hide_render = True
    for b in bo: b.hide_render = False
    for fn, fw, up in views[:3]: shoot('bones-' + fn, fw, up)
