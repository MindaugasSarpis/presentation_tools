"""The LHCb detector explainer's model: plain meshes that every shipped Scienced
viewer draws (published as v3-v5 of @mindaugas/explainers/lhcb-detector).

  python3 build_mesh.py <lhcb-mesh.glb> anchors.json raw.glb
  npx -y gltfpack@0.25.0 -i raw.glb -o scene.glb -cc -kn -ke -km -vpf -vn 12

Inputs:
- lhcb-mesh.glb: the decimated LHCb surfaces from cern_outreach_talks,
  talks/2026_10_23_Innoday/public/data/lhcb-mesh.glb (commit 404f3a7,
  sha256 4281faee127f02014f7ab7cb02cb8753a6751e93923716fadb37162c1f455a77),
  made by talks/2026_10_23_Innoday/hero/export_mesh.py in Blender 4.5 LTS.
  GPL-3.0 (LHCb DD4hep geometry via HSF Phoenix); see NOTICE.txt.
- anchors.json: cameras (cam_*/look_*) and label anchors (label_*) in world
  metres, taken from presentation_tools visuals-v0.3.0
  `visuals export scienced lhcb-shaded` (same world frame).

Output: scene.glb, 1,284,332 bytes, sha256
fbf53fd256f267bf1814fb5bf7463c408208a1bf2be9210ce195f98fbc587910
(the published model). scene.glb is not committed: it is GPL-3.0 data and
lives in Scienced's R2 store.
"""
import json, struct, sys
MESH, ANCHORS, OUT = sys.argv[1:4]

def read(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    g = json.loads(b[20:20 + n]); binl = struct.unpack('<I', b[20 + n:24 + n])[0]
    return g, b[28 + n:28 + n + binl]

g, binchunk = read(MESH)

def hexrgb(h, a=1.0):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return lin + [a]

COLORS = {'velo': '#3b6fd4', 'rich1': '#4f86e0', 'ut': '#6a9be6', 'magnet': '#8e98a8', 'scifi': '#2f6fd6',
          'rich2': '#4f86e0', 'ecal': '#5b8fe6', 'hcal': '#4a78c8', 'muon': '#3a5fa8', 'person': '#c9a27e'}
mats = []
def mat(name, color, emissive=None):
    m = {'name': name, 'pbrMetallicRoughness': {'baseColorFactor': hexrgb(color), 'metallicFactor': 0.1, 'roughnessFactor': 0.55},
         'doubleSided': True}
    if emissive:
        m['emissiveFactor'] = hexrgb(emissive)[:3]
    mats.append(m); return len(mats) - 1

part_nodes = []
for i, node in enumerate(g['nodes']):
    name = node['name']
    for p in g['meshes'][node['mesh']]['primitives']:
        p['material'] = mat(name, COLORS[name])
    part_nodes.append(i)
# the SciFi highlighted: a second mesh over the same accessors, in orange
sci = next(i for i, n in enumerate(g['nodes']) if n['name'] == 'scifi')
prims = [dict(p, material=mat('scifi_focus', '#f08a24', '#c05a10')) for p in g['meshes'][g['nodes'][sci]['mesh']]['primitives']]
g['meshes'].append({'name': 'scifi_focus', 'primitives': prims})
g['nodes'].append({'name': 'scifi_focus', 'mesh': len(g['meshes']) - 1}); part_nodes.append(len(g['nodes']) - 1)
# LHCb (x, y, z) mm -> world (z, y, x) m, as the grain exports; column-major
root = {'name': 'lhcb', 'matrix': [0, 0, 0.001, 0, 0, 0.001, 0, 0, 0.001, 0, 0, 0, 0, 0, 0, 1],
        'children': part_nodes, 'extras': {'castShadow': False}}
g['nodes'].append(root); scene_nodes = [len(g['nodes']) - 1]
# the model's own backdrop (1.1.0): Scienced's viewer reads these extras from a top-level node, and then draws the
# detector on black on the light page and the dark one (a viewer without that reader draws the page's colour)
g['nodes'].append({'name': 'stage_look', 'extras': {'stageBackground': '#050507', 'fog': False}}); scene_nodes.append(len(g['nodes']) - 1)

# cameras and label anchors from the export, in world metres
pts = json.load(open(ANCHORS))
for name, p in sorted(pts.items()):
    g['nodes'].append({'name': name, 'translation': [round(x, 5) for x in p]}); scene_nodes.append(len(g['nodes']) - 1)
g['materials'] = mats
g['scenes'] = [{'name': 'lhcb-detector', 'nodes': scene_nodes}]; g['scene'] = 0
g['asset'] = {'version': '2.0', 'generator': 'lhcb-mesh-v3 (Innoday export_mesh.py mesh, visuals-v0.3.0 cameras)'}
j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * ((4 - len(j) % 4) % 4)
pad = binchunk + b'\0' * ((4 - len(binchunk) % 4) % 4)
total = 12 + 8 + len(j) + 8 + len(pad)
open(OUT, 'wb').write(struct.pack('<III', 0x46546c67, 2, total) + struct.pack('<II', len(j), 0x4e4f534a) + j + struct.pack('<II', len(pad), 0x004e4942) + pad)
print('nodes', len(g['nodes']), 'empties', len(pts), 'bytes', total)
