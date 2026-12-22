# pet-scanner's patient: the realistic male body of Blender Studio's Human Base Meshes (CC0), laid on its back with the
# arms turned in to its sides, written as lib/body.mesh (whole) and lib/body-cut.mesh (what is beyond the cut toward
# the feet, the cut closed by a flat face), which world.mjs reads. The bundle is a manual input (lhcb-mesh uses it for
# its person, touch-screen for its hand):
#   ~/.cache/slidev-visuals/inputs/human_base_meshes_bundle.blend, v1.4.1, sha256 3c121505... (the full digest is in
#   scene.yaml, visual.bake), https://www.blender.org/download/demo-files/ ("Human Base Meshes")
# The bundle has no armature, so the pose is made here: each arm is found as the piece below the armpit and turned
# about the shoulder (smooth weights). GEO-body_male_realistic at multires level 2, decimated to TRIS triangles.
# Frame (the couch's, as the draft's body was placed in it): +x across, +y up from the pallet, +z toward the feet;
# z = 0 at LEVEL_Z of the height (the upper abdomen), the back's lowest point at y = BACK_Y; metres.
# File: 'MESH', uint32 header length, JSON header, float32 positions (rounded to 0.01 mm), uint16 indices, then a byte
# a vertex: how open it is to the light round it (ambient occlusion, 255 open; the pallet under the back counts).
# In body-cut.mesh the cut's face has vertices and triangles of its own, after `cap.vertex0` and `cap.index0`.
#   blender -b human_base_meshes_bundle.blend --python-exit-code 3 --python bake/body.py -- <outdir> [tris] [look]
#   (Blender 4.5.14; "look" also writes Workbench renders next to the meshes)
import bpy, bmesh, sys, math, json, struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]; TRIS = int(argv[1]) if len(argv) > 1 and argv[1].isdigit() else 22000; LOOK = 'look' in argv
ARMS_IN = 16.0      # degrees each arm is turned in at the shoulder
LEVEL_Z = 0.69      # of the height above the soles: the level at the frame's z = 0
BACK_Y = -0.14      # the pallet's top in the couch's frame: the back rests on it
CUT_Z = 0.03        # the cut body keeps what is beyond this, toward the feet

src = bpy.data.objects['GEO-body_male_realistic']
sc = bpy.data.scenes.new('body'); bpy.context.window.scene = sc
o = src.copy(); o.data = src.data.copy(); sc.collection.objects.link(o)
for m in o.modifiers:
    if m.type == 'MULTIRES': m.levels = 2
dg = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(dg).to_mesh()
n = len(me.vertices)
V = np.empty(n * 3); me.vertices.foreach_get('co', V); V = V.reshape(n, 3)
M = np.array(o.matrix_world); V = V @ M[:3, :3].T + M[:3, 3]
me.calc_loop_triangles()
T = np.empty(len(me.loop_triangles) * 3, dtype=np.int64); me.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3)
E = np.empty(len(me.edges) * 2, dtype=np.int64); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
print('body', n, 'vertices', len(T), 'triangles', 'x', V[:, 0].min().round(3), V[:, 0].max().round(3), 'y', V[:, 1].min().round(3), V[:, 1].max().round(3), 'z', V[:, 2].min().round(3), V[:, 2].max().round(3))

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
sm = lambda e0, e1, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - e0) / (e1 - e0), 0, 1))
def rodrigues(P, c, ax, ang):
    r = P - c; ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
    return c + r * ca + np.cross(ax, r) * sa + ax * (r @ ax)[:, None] * (1 - ca)

# the arms: below the armpit each is a piece of its own
arms = {}
for zc in np.arange(1.45, 1.0, -0.01):
    comps = parts_of(V[:, 2] < zc, 500)
    for sgn in (1, -1):
        if sgn in arms: continue
        u = sgn * (V[:, 0] - xc); tip = int(np.argmax(u))
        for c in comps:
            if tip in set(c.tolist()) and u[c].min() > 0.02 and len(c) < 0.2 * n:
                a = np.zeros(n, bool); a[c] = True; arms[sgn] = (float(zc), a)
    if len(arms) == 2: break
assert len(arms) == 2, 'the arms were not found'
W = V.copy(); arm_any = np.zeros(n, bool)
for sgn, (zc, arm) in arms.items():
    u = sgn * (V[:, 0] - xc); z = V[:, 2]
    top = arm & (z > zc - 0.03)
    xa = float(u[top].min())                               # the armpit: the arm's inner edge where it parts from the chest
    c = np.array([xc + sgn * (xa + 0.04), V[top][:, 1].mean(), zc + 0.05])   # the shoulder's joint, near enough
    w = sm(xa - 0.015, xa + 0.05, u) * sm(zc + 0.17, zc + 0.05, z)
    w = np.where(arm, np.maximum(w, sm(zc, zc - 0.06, z)), np.where(z >= zc - 0.005, w, 0.0))
    ax = np.array([0.0, 1.0, 0.0])
    test = rodrigues((c + np.array([0, 0, -0.3]))[None], c, ax, np.array([0.3]))[0]
    sign = 1.0 if sgn * (test[0] - c[0]) < 0 else -1.0     # the sign that brings the hand toward the hip
    W = rodrigues(W, c, ax, sign * math.radians(ARMS_IN) * w)
    arm_any |= arm
    uw = sgn * (W[:, 0] - xc); low = arm & (W[:, 2] < 1.0)
    hip = (~arm_any) & (W[:, 2] > 0.7) & (W[:, 2] < 1.0) & (uw > 0)
    print('arm', sgn, 'armpit at z', round(zc, 2), 'u', round(xa, 3), 'verts', int(arm.sum()), '| after the turn: the arm below z 1.0 spans u', round(float(uw[low].min()), 3), round(float(uw[low].max()), 3), 'the hip reaches', round(float(uw[hip].max()), 3))
    assert uw[low].min() > uw[hip].max() - 0.06, 'the arm goes into the hip'

# lying on its back in the couch's frame
z0 = V[:, 2].min(); H = V[:, 2].max() - z0
toes = V[:, 2] < z0 + 0.03; ankle = (V[:, 2] > z0 + 0.06) & (V[:, 2] < z0 + 0.14)
fwd = float(np.sign(V[toes][:, 1].mean() - V[ankle][:, 1].mean()))     # the way the body faces, along y
L = np.stack([-fwd * (W[:, 0] - xc), fwd * W[:, 1], (z0 + LEVEL_Z * H) - W[:, 2]], 1)
L[:, 1] += BACK_Y - L[:, 1].min()
print('faces', fwd, 'height', round(float(H), 3), 'lying: x', L[:, 0].min().round(3), L[:, 0].max().round(3), 'y', L[:, 1].min().round(3), L[:, 1].max().round(3), 'z', L[:, 2].min().round(3), L[:, 2].max().round(3))
band = (~arm_any) & (np.abs(L[:, 2]) < 0.02)
section = dict(x=[round(float(L[band][:, 0].min()), 4), round(float(L[band][:, 0].max()), 4)], y=[round(float(L[band][:, 1].min()), 4), round(float(L[band][:, 1].max()), 4)])
print('the trunk at z = 0', section)

m2 = bpy.data.meshes.new('body'); m2.from_pydata(L.tolist(), [], T.tolist()); m2.update()
bo = bpy.data.objects.new('body', m2); sc.collection.objects.link(bo)
for p in m2.polygons: p.use_smooth = True
bpy.context.view_layer.objects.active = bo; bo.select_set(True)
dec = bo.modifiers.new('dec', 'DECIMATE'); dec.ratio = min(1.0, TRIS / len(T))
bpy.ops.object.modifier_apply(modifier='dec')

rs = np.random.RandomState(7); K = 64
u1, u2 = rs.rand(K), rs.rand(K)
D = np.stack([np.sqrt(u1) * np.cos(2 * np.pi * u2), np.sqrt(u1) * np.sin(2 * np.pi * u2), np.sqrt(1 - u1)], 1)   # cosine-weighted, about +z
def occlusion(P, I, Nv, reach=0.12):
    """How open each vertex is: rays over the hemisphere of its normal; the pallet under the back counts."""
    nv = len(P); y = float(P[:, 1].min()) - 0.001
    pal = [[-0.28, y, -0.9], [0.28, y, -0.9], [0.28, y, 1.5], [-0.28, y, 1.5]]
    tree = BVHTree.FromPolygons(P.tolist() + pal, I.tolist() + [[nv, nv + 2, nv + 1], [nv, nv + 3, nv + 2]])
    AO = np.empty(nv)
    for i in range(nv):
        nz = Nv[i]; t = np.cross(nz, [1.0, 0, 0] if abs(nz[0]) < 0.9 else [0, 1.0, 0]); t /= np.linalg.norm(t); b = np.cross(nz, t)
        org = Vector(P[i] + nz * 0.001); hit = 0
        for d in D:
            if tree.ray_cast(org, Vector(t * d[0] + b * d[1] + nz * d[2]), reach)[0] is not None: hit += 1
        AO[i] = 1 - hit / K
    acc = AO.copy(); cnt = np.ones(nv)
    Ed = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]])
    np.add.at(acc, Ed[:, 0], AO[Ed[:, 1]]); np.add.at(cnt, Ed[:, 0], 1)
    return np.clip(np.round(acc / cnt * 255), 0, 255).astype('<u1')
def arrays(mesh):
    mesh.calc_loop_triangles(); nv = len(mesh.vertices)
    P = np.empty(nv * 3); mesh.vertices.foreach_get('co', P); P = P.reshape(nv, 3)
    N = np.empty(nv * 3); mesh.vertices.foreach_get('normal', N); N = N.reshape(nv, 3)
    I = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64); mesh.loop_triangles.foreach_get('vertices', I)
    return P, N, I.reshape(-1, 3)
def write(name, P, I, AO, more):
    assert len(P) < 65536
    P = np.round(P, 5).astype('<f4')
    head = dict(vertices=len(P), triangles=len(I), units='m', index='u16', ao='u8',
                frame='the couch\'s: +x across, +y up from the pallet, +z toward the feet; z = 0 at %.2f of the height, the back at y = %.2f' % (LEVEL_Z, BACK_Y),
                arms_in=ARMS_IN, source='Blender Studio Human Base Meshes v1.4.1 (CC0), GEO-body_male_realistic, multires level 2',
                bbox=[P.min(0).round(4).tolist(), P.max(0).round(4).tolist()], trunk_at_0=section, **more)
    hb = json.dumps(head).encode(); hb += b' ' * ((4 - len(hb) % 4) % 4)
    open(f'{OUT}/{name}', 'wb').write(b'MESH' + struct.pack('<I', len(hb)) + hb + P.tobytes() + I.astype('<u2').tobytes() + AO.tobytes())
    print(name, json.dumps(head))

P, N, I = arrays(bo.data)
write('body.mesh', P, I, occlusion(P, I, N), {})

# the cut body: what is beyond CUT_Z toward the feet, the cut closed
bm = bmesh.new(); bm.from_mesh(bo.data)
r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, CUT_Z), plane_no=(0, 0, 1), clear_inner=True)
edges = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
bmesh.ops.triangulate(bm, faces=bm.faces[:])             # the plane cut triangles into quads
before = set(bm.faces)
bmesh.ops.holes_fill(bm, edges=edges, sides=0)
cap = [f for f in bm.faces if f not in before]
assert cap, 'the cut was not closed'
rt = bmesh.ops.triangulate(bm, faces=cap)
capf = set(rt['faces']); bm.verts.index_update()
skin_tris = [[v.index for v in f.verts] for f in bm.faces if f not in capf]
assert all(len(t) == 3 for t in skin_tris)
cap_tris = [[v.index for v in f.verts] for f in capf]
Pc = np.array([v.co[:] for v in bm.verts]); Nc = np.array([v.normal[:] for v in bm.verts])
bm.normal_update(); Nc = np.array([v.normal[:] for v in bm.verts])
used = sorted({i for t in cap_tris for i in t}); re = {v: len(Pc) + k for k, v in enumerate(used)}
Pall = np.concatenate([Pc, Pc[used]]); Nall = np.concatenate([Nc, np.tile([0.0, 0.0, -1.0], (len(used), 1))])
Iall = np.array(skin_tris + [[re[i] for i in t] for t in cap_tris])
# the cap faces the head's side
a, b, c = Pall[Iall[len(skin_tris):, 0]], Pall[Iall[len(skin_tris):, 1]], Pall[Iall[len(skin_tris):, 2]]
flip = np.cross(b - a, c - a)[:, 2] > 0
Iall[len(skin_tris):][flip] = Iall[len(skin_tris):][flip][:, ::-1]
# the cap's triangles in one order, whatever order Blender's set of faces gave them in: each from its lowest vertex, then sorted
capI = np.array([np.roll(t, -int(np.argmin(t))) for t in Iall[len(skin_tris):]])
Iall[len(skin_tris):] = capI[np.lexsort((capI[:, 2], capI[:, 1], capI[:, 0]))]
print('cut: loops closed by', len(cap_tris), 'triangles;', len(skin_tris), 'of skin')
write('body-cut.mesh', Pall, Iall, occlusion(Pall, Iall, Nall), dict(cut_z=CUT_Z, cap=dict(vertex0=len(Pc), index0=len(skin_tris) * 3)))
bm.free()

if not LOOK: sys.exit(0)
sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.show_cavity = True
sc.render.resolution_x = 1400; sc.render.resolution_y = 800
o.hide_render = True
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0
for fn, pos in (('top', (0, 3, 0.001)), ('side', (3, 0.4, 0)), ('three', (2, 2, 1.5)), ('head', (1.2, 1.2, -2.5))):
    look = Vector((0, -0.03, 0.33)); cam.location = look + Vector(pos)
    cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{OUT}/{fn}.png'; bpy.ops.render.render(write_still=True)
