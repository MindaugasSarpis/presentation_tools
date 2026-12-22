#!/usr/bin/env bash
# The LHCb detector explainer's model from source (Scienced, @mindaugas/explainers/lhcb-detector v3-v5):
#   1. bake/export_mesh.py in Blender 4.5.14: Phoenix's LHCb geometry decimated per part, a person for scale
#      → lhcb-mesh.glb (Innoday's talks/2026_10_23_Innoday/public/data/lhcb-mesh.glb, byte for byte)
#   2. bake/build_mesh.py: materials, the root's frame (mm → m), scifi_focus, the cameras and label anchors
#      (input/anchors.json), the stage's look (a black backdrop, from 1.1.0) → raw.glb
#   3. gltfpack 0.25.0 (quantised, meshopt) → scene.glb, the published model
#   and input/explainer.json (v4's, as uploaded; v5 uses the same) beside it.
#   build.sh OUTDIR IN_DIR     (visuals bake / check lhcb-mesh run it, in the render slot)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$(mkdir -p "$1" && cd "$1" && pwd)"; IN="$2"
BLENDER="${SLIDEV_VISUALS_BLENDER:-$HOME/.cache/outreach_talks/blender/blender-4.5.14-linux-x64/blender}"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
"$BLENDER" -b --factory-startup --python "$HERE/bake/export_mesh.py" -- "$IN/LHCb_light-draco.glb" "$OUT/lhcb-mesh.glb" "$IN/human_base_meshes_bundle.blend" > "$T/blender.log" 2>&1 || { tail -20 "$T/blender.log" >&2; exit 1; }
python3 "$HERE/bake/build_mesh.py" "$OUT/lhcb-mesh.glb" "$IN/anchors.json" "$T/raw.glb"
( cd "$T" && npx -y gltfpack@0.25.0 -i raw.glb -o "$OUT/scene.glb" -cc -kn -ke -km -vpf -vn 12 > gltfpack.log 2>&1 ) || { cat "$T/gltfpack.log" >&2; exit 1; }
cp "$IN/explainer.json" "$OUT/explainer.json"
