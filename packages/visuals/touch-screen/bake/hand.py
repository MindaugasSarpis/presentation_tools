# touch-screen's pointing hand: a right hand and forearm (the left arm, mirrored) of Blender Studio's Human Base Meshes (CC0), posed to point
# and written as lib/hand.mesh, which world.mjs reads. The bundle is a manual input (lhcb-mesh uses it for its person):
#   ~/.cache/slidev-visuals/inputs/human_base_meshes_bundle.blend, v1.4.1,
#   sha256 3c121505... (the full digest is in scene.yaml, visual.bake.inputs), https://www.blender.org/download/demo-files/ ("Human Base Meshes")
# The bundle has no armature, so the pose is made here: the arm is found as the piece below the armpit, the fingers as
# the pieces beyond the webs, and the middle, ring and little fingers are curled as one block about three joints
# (smooth weights). GEO-body_male_realistic at multires level 2, decimated to TRIS triangles.
# Frame: origin at the index finger's pad, +y back along the finger, +z the nail's side, +x across; metres.
# File: 'MESH', uint32 header length, JSON header, float32 positions (rounded to 0.01 mm), uint16 indices, then a byte
# a vertex: how open it is to the light round it (ambient occlusion, 255 open). No normals: world.mjs works them out.
#   blender -b human_base_meshes_bundle.blend --python bake/hand.py -- <outdir> [tris] [L<multires level, 2>] [look]
#   (Blender 4.5.14; "look" also writes five Workbench renders next to the mesh)
import bpy, sys, math, json, struct
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]; TRIS = int(argv[1]) if len(argv) > 1 else 14000; LOOK = 'look' in argv
LEVEL = next((int(x[1:]) for x in argv[2:] if x[:1] == 'L' and x[1:].isdigit()), 2)
ANG = dict(mcp=62.0, pip=84.0, dip=38.0)
FOREARM = 0.27          # metres of forearm kept behind the wrist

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
    if arm is not None: print('arm below z', round(float(zc), 2), int(arm.sum()), 'verts'); break
assert arm is not None
zlow = V[arm][:, 2].min()
fore = arm & (V[:, 2] < zlow + 0.42)
P0 = V[fore].mean(0)
_, _, vt = np.linalg.svd(V[fore] - P0, full_matrices=False)
a = vt[0]; a = a if a[2] < 0 else -a                     # along the arm, toward the fingertips
s = (V - P0) @ a
smax = s[arm].max()
H = 0.19 * (V[:, 2].max() - V[:, 2].min()) / 1.75         # the hand's length for this body
hand = arm & (s > smax - H)
C0 = V[hand].mean(0)
_, _, vt = np.linalg.svd(V[hand] - (C0 + 0), full_matrices=False)
l = vt[1] - a * (vt[1] @ a); l /= np.linalg.norm(l)       # across the hand
nrm = np.cross(a, l)                                      # through the hand

# the fingers: what is beyond the webs falls apart into one piece a finger. The hand's own long axis (not the arm's:
# the fingers hang bent) measures "beyond"; the cut goes as far back as still leaves four pieces.
_, _, vth = np.linalg.svd(V[hand] - C0, full_matrices=False)
hax = vth[0]; hax = hax if hax @ a > 0 else -hax
sh = (V - C0) @ hax; shmax = sh[hand].max()
def pieces(back, least=120): return parts_of(hand & (sh > shmax - back), least)
comps = None
for back in np.arange(0.02, 0.11, 0.003):
    c = pieces(back)
    print('back', round(float(back), 3), [len(x) for x in c])
    if len(c) >= 4: comps, BACK = c, back
assert comps, 'the fingers do not fall apart'
print('cut', BACK)
lat = (V - C0) @ l
comps.sort(key=lambda c: lat[c].mean())
print('finger pieces', [(len(c), round(float(lat[c].mean()), 4), round(float(s[c].max() - smax), 4)) for c in comps])
# which end is the index finger's. The thumb's end, if it reaches past the webs at all, is the end piece that reaches
# least along the arm; of the four fingers the little one reaches least, so the index finger is at the other end. The
# thumb is the check: cut farther back, its end is a small piece of its own, and it must lie on the index finger's side.
reach = lambda c: float(s[c].max())
while len(comps) > 4: comps = comps[1:] if reach(comps[0]) < reach(comps[-1]) else comps[:-1]
assert len(comps) == 4, len(comps)
assert abs(reach(comps[0]) - reach(comps[-1])) > 0.006, [reach(c) for c in comps]
if reach(comps[0]) < reach(comps[-1]): comps = comps[::-1]   # index, middle, ring, little
thumb_side = float(np.sign(lat[comps[0]].mean() - lat[comps[3]].mean()))   # across the hand, the index finger's side
thumb = None
for back in np.arange(BACK + 0.02, 0.16, 0.003):
    c = pieces(back, 60)
    if len(c) == 2 and min(len(x) for x in c) < 800: thumb = min(c, key=len); break
assert thumb is not None, 'the thumb\'s end was not found'
mid = 0.5 * (lat[comps[0]].mean() + lat[comps[3]].mean())
print('thumb side', thumb_side, 'reach', [round(reach(c) - smax, 4) for c in comps], 'the thumb\'s end', len(thumb), 'verts at', round(float(lat[thumb].mean() - mid), 4), 'from the fingers\' middle')
assert np.sign(lat[thumb].mean() - mid) == thumb_side, 'the thumb is not on the index finger\'s side'
tips = [V[c][np.argmax(s[c])] for c in comps]
# which way the fingers curl: the tips lie on the palm's side of the knuckles
kn = hand & (s < smax - 0.5 * H)
palm = np.sign(np.mean([(t - V[kn].mean(0)) @ nrm for t in tips])); nrm = nrm * palm
print('a', a.round(3), 'l', l.round(3), 'palm normal', nrm.round(3))

FR = [0.92, 1.0, 0.94, 0.76]                              # finger lengths against the middle's
def joint(f, back):
    c = comps[f]; st = s[c].max() - back * FR[f] * H / 0.19
    band = np.abs(s - st) < 0.004
    inside = np.zeros(n, bool); inside[c] = True
    lo, hi = lat[c].min(), lat[c].max()
    sel = band & (inside if (inside & band).sum() > 20 else (hand & (lat > lo) & (lat < hi)))
    return V[sel].mean(0)
J = {k: [joint(f, b) for f in (1, 2, 3)] for k, b in (('dip', 0.026), ('pip', 0.052), ('mcp', 0.098))}
block = np.zeros(n, bool)
for f in (1, 2, 3): block[comps[f]] = True
index = np.zeros(n, bool); index[comps[0]] = True
# across the hand, where the index finger's side ends and the block's begins
edge = 0.5 * ((lat[comps[0]].max() if thumb_side < 0 else lat[comps[0]].min()) + (lat[comps[1]].min() if thumb_side < 0 else lat[comps[1]].max()))
sm = lambda e0, e1, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - e0) / (e1 - e0), 0, 1))
side = sm(-0.005, 0.005, (lat - edge) * (-thumb_side))    # 1 on the block's side
side = np.where(block, 1.0, np.where(index, 0.0, side))
def rodrigues(P, c, ax, ang):
    r = P - c; ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
    return c + r * ca + np.cross(ax, r) * sa + ax * (r @ ax)[:, None] * (1 - ca)
W = V.copy()
for k, delta, only_block in (('dip', 0.005, True), ('pip', 0.006, True), ('mcp', 0.013, False)):
    pts = np.array(J[k]); c = pts.mean(0)
    _, _, vt = np.linalg.svd(pts - c, full_matrices=False)
    ax = vt[0]; ax = ax if ax @ l > 0 else -ax
    fwd = np.cross(nrm, ax); fwd = fwd if fwd @ a > 0 else -fwd   # in the hand's plane, toward the tips
    d = (V - c) @ fwd
    w = sm(-delta, delta, d) * (block.astype(float) if only_block else side * hand)
    # the sign that takes the fingers toward the palm
    test = rodrigues((c + a * 0.03)[None], c, ax, np.array([0.3]))[0]
    sign = 1.0 if (test - c) @ nrm > 0 else -1.0
    W = rodrigues(W, c, ax, sign * math.radians(ANG[k]) * w)

# the frame the scene places it in: origin at the index finger's pad, y back along the finger, z to the nail's side
ic = comps[0]
tipv = W[ic][np.argmax(s[ic])]
end = ic[s[ic] > s[ic].max() - 0.03]                      # the last 3 cm of the index finger
_, _, vt = np.linalg.svd(W[end] - W[end].mean(0), full_matrices=False)
fy = vt[0]; fy = fy if fy @ a < 0 else -fy                # back along the finger
fz = -nrm - fy * (-nrm @ fy); fz /= np.linalg.norm(fz)    # the nail's side
fx = np.cross(fy, fz)
pad = W[end][np.argmin((W[end] - W[end].mean(0)) @ (fz + 0.75 * fy))]   # the lowest point with the finger about 37 degrees off a surface, tip down
keep = arm & (s > smax - H - FOREARM)
Rm = np.stack([fx, fy, fz])                               # rows: world → local
L = (W - pad) @ Rm.T
L[:, 0] *= -1                                             # the +x arm is the figure's left: mirrored, a right hand
# write the piece as a mesh, decimate, smooth normals
kidx = np.where(keep)[0]; remap = -np.ones(n, dtype=np.int64); remap[kidx] = np.arange(len(kidx))
tk = T[keep[T].all(1)]; tk = remap[tk][:, ::-1]           # mirrored, so the winding turns
m2 = bpy.data.meshes.new('hand'); m2.from_pydata(L[kidx].tolist(), [], tk.tolist()); m2.update()
ho = bpy.data.objects.new('hand', m2); sc.collection.objects.link(ho)
for p in m2.polygons: p.use_smooth = True
bpy.context.view_layer.objects.active = ho; ho.select_set(True)
dec = ho.modifiers.new('dec', 'DECIMATE'); dec.ratio = min(1.0, TRIS / len(tk))
bpy.ops.object.modifier_apply(modifier='dec')
m2 = ho.data; m2.calc_loop_triangles()
nv = len(m2.vertices)
P = np.empty(nv * 3, dtype=np.float32); m2.vertices.foreach_get('co', P)
I = np.empty(len(m2.loop_triangles) * 3, dtype=np.int32); m2.loop_triangles.foreach_get('vertices', I)
assert nv < 65536
# how open each vertex is to the light round it (ambient occlusion): rays over the hemisphere of its normal, to 6 cm.
# The same 64 directions for every vertex (seeded), then one pass of smoothing over the edges. world.mjs shades with it.
from mathutils.bvhtree import BVHTree
Nv = np.empty(nv * 3, dtype=np.float32); m2.vertices.foreach_get('normal', Nv); Nv = Nv.reshape(nv, 3).astype(np.float64)
Pv = P.reshape(nv, 3).astype(np.float64)
tree = BVHTree.FromPolygons(Pv.tolist(), I.reshape(-1, 3).tolist())
rs = np.random.RandomState(7); K = 64
u1, u2 = rs.rand(K), rs.rand(K)
D = np.stack([np.sqrt(u1) * np.cos(2 * np.pi * u2), np.sqrt(u1) * np.sin(2 * np.pi * u2), np.sqrt(1 - u1)], 1)   # cosine-weighted, about +z
AO = np.empty(nv)
for i in range(nv):
    nz = Nv[i]; t = np.cross(nz, [1.0, 0, 0] if abs(nz[0]) < 0.9 else [0, 1.0, 0]); t /= np.linalg.norm(t); b = np.cross(nz, t)
    org = Vector(Pv[i] + nz * 0.0006); hit = 0
    for d in D:
        w = t * d[0] + b * d[1] + nz * d[2]
        if tree.ray_cast(org, Vector(w), 0.06)[0] is not None: hit += 1
    AO[i] = 1 - hit / K
Ed = np.empty(len(m2.edges) * 2, dtype=np.int64); m2.edges.foreach_get('vertices', Ed); Ed = Ed.reshape(-1, 2)
acc = AO.copy(); cnt = np.ones(nv)
np.add.at(acc, Ed[:, 0], AO[Ed[:, 1]]); np.add.at(acc, Ed[:, 1], AO[Ed[:, 0]]); np.add.at(cnt, Ed[:, 0], 1); np.add.at(cnt, Ed[:, 1], 1)
AO8 = np.clip(np.round(acc / cnt * 255), 0, 255).astype('<u1')
P = np.round(P.astype(np.float64), 5).astype('<f4')
head = dict(vertices=nv, triangles=len(I) // 3, units='m', index='u16', ao='u8', frame='origin: the index finger\'s pad; +y back along the finger; +z the nail\'s side; +x across',
            angles=ANG, forearm=FOREARM, source=f'Blender Studio Human Base Meshes v1.4.1 (CC0), GEO-body_male_realistic, multires level {LEVEL}, the left arm mirrored',
            bbox=[P.reshape(-1, 3).min(0).round(4).tolist(), P.reshape(-1, 3).max(0).round(4).tolist()])
hb = json.dumps(head).encode(); hb += b' ' * ((4 - len(hb) % 4) % 4)
open(f'{OUT}/hand.mesh', 'wb').write(b'MESH' + struct.pack('<I', len(hb)) + hb + P.tobytes() + I.astype('<u2').tobytes() + AO8.tobytes())
print(json.dumps(head))
# a look at it
if not LOOK: sys.exit(0)
sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.show_cavity = True
sc.render.resolution_x = 1000; sc.render.resolution_y = 800
o.hide_render = True
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 0.34
for fn, pos in (('nail', (0.25, -0.2, 0.9)), ('side', (1, 0.08, 0.0)), ('under', (0.2, 0.3, -0.9)), ('front', (0.3, -1, 0.25)), ('other', (-1, -0.2, 0.3))):
    look = Vector((0, 0.09, 0.0)); cam.location = look + Vector(pos)
    cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{OUT}/{fn}.png'; bpy.ops.render.render(write_still=True)
