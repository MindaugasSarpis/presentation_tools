# slidev-addon-visuals

## 0.2.0 (14 Dec 2026, tag visuals-v0.2.0)

- `visuals export scienced`: lis-module, lhcb-shaded and globe as Scienced explainer folders (manifest format 1; scene.glb with quantised, meshopt-compressed grains, LOD chunks and a mobile prefix; a points route for Scienced's grains hook and an instanced route for its stock viewer; dark and light themes), deterministic and pinned in each visual.json (`export.scienced`). `scripts/scienced-reference.mjs` renders an export with the hook. Contract: docs/visuals/scienced-export.md.
- meshoptimizer 0.25.0 (exact) as a dependency.

## 0.1.0 (14 Dec 2026)

- The library: `lis-module` 1.0.0, `globe` 1.0.0, `lhcb-shaded` 1.0.0, `pentaquark` 1.0.0, `pentaquark-interiors` 1.0.0; their data on the `visuals-data` release; the `visuals` CLI; the preview deck. Spec: docs/superpowers/specs/2026-12-13-visual-library-design.md.
