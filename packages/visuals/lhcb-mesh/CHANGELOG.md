# lhcb-mesh

## 1.2.0 (30 Dec 2026)

- Concise text in `input/explainer.json`: bodies cut to one short sentence or two (16 to 20 words a step, was 37 to 49), the owner's word of 30 Dec 2026; published on Scienced, 31 Dec 2026 (v6, public). Facts: side keeps length and height (width and weight out), scifi keeps fibre and layers (readout channels out). Titles, labels, the summary and the sources are 1.1.0's.
- explainer.json is only copied by the bake, so the decimated mesh and the model are 1.1.0's bytes (rebuilt with Blender to check).
- Scienced's version 5 stays 1.1.0's model and text; this version is published on Scienced as v6 (31 Dec 2026).

## 1.1.0 (22 Dec 2026)

- Dark mode (the owner, 22 Dec 2026): `build_mesh.py` adds a top-level node `stage_look` whose extras (`stageBackground: #050507`, `fog: false`) Scienced's viewer reads, so the detector is drawn on black on the light page and the dark one. A viewer without that reader draws the page's colour, as before. gltfpack keeps the node and its extras (`-kn -ke`).
- The geometry, the materials, the cameras, the labels and the text are 1.0.0's: the decimated mesh (4281faee…) and explainer.json (5dac4c09…) are the same files; the model is 0b5cec88… (1 284 408 B, 76 B more).
- Reproducible: `visuals check lhcb-mesh` rebuilds it from the pinned inputs twice to the pinned bytes.
- Scienced's `check.sh` passes; three new goldens. Phone proxy (SwiftShader, 390×844, dark): 117–175 ms a frame, a software rasteriser's cost for 144 355 triangles; the binary buffer is version 4's byte for byte, so a phone draws it as it drew version 4.
- Published on scienced.org as version 5 (public, 22 Dec 2026): https://scienced.org/@mindaugas/explainers/lhcb-detector. The served model is the pinned one (sha256 0b5cec88…).

## 1.0.0 (15 Dec 2026)

- Into the library: the LHCb detector as plain meshes, the model of the Scienced explainer @mindaugas/explainers/lhcb-detector (v3 and v4). The Scienced session's recipe (build_mesh.py, anchors.json, the v4 manifest; Scienced branch explainers/sync-published f4936ec) over Innoday's decimated surfaces (export_mesh.py, cern_outreach_talks 404f3a7).
- The whole chain rebuilds from pinned public inputs: Phoenix's LHCb geometry and the CC0 person through Blender 4.5.14 give Innoday's lhcb-mesh.glb byte for byte, and build_mesh.py with gltfpack 0.25.0 gives the published model (fbf53fd2..., 1,284,332 B, 144,355 triangles).
