# lhcb-mesh

## 1.0.0 (15 Dec 2026)

- Into the library: the LHCb detector as plain meshes, the model of the Scienced explainer @mindaugas/explainers/lhcb-detector (v3 and v4). The Scienced session's recipe (build_mesh.py, anchors.json, the v4 manifest; Scienced branch explainers/sync-published f4936ec) over Innoday's decimated surfaces (export_mesh.py, cern_outreach_talks 404f3a7).
- The whole chain rebuilds from pinned public inputs: Phoenix's LHCb geometry and the CC0 person through Blender 4.5.14 give Innoday's lhcb-mesh.glb byte for byte, and build_mesh.py with gltfpack 0.25.0 gives the published model (fbf53fd2..., 1,284,332 B, 144,355 triangles).
