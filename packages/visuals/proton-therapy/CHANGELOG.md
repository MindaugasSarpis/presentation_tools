# proton-therapy

## 1.0.0 (23 Dec 2026)

- A new Scienced explainer, 14 steps: where X-rays and protons leave their dose, from the patient to the choice between them. Built from the core unit `bragg-peak` (its dose curves and its photon and proton streak motion, which `lib/dose.mjs` and `world.mjs` reproduce; the core unit is unchanged) and pet-scanner's realistic body (`lib/body.mesh`, `lib/body-cut.mesh`, the same bytes).
- A scene spec in the bare layout (`scienced.layout: bare`), dark stage, no ground. The draft holds the couch; `world.mjs`, a `gltf-builder` part, holds the patient, the block of tissue with its lanes and graph, the two treatment slices, the scanning nozzle, the timeline and the synchrotron sketch.
- `facts.md` holds every fact with its source and quote, what was not confirmed, and the model's own choices (the curves, the carbon sketch, the slice plans, the scan order).
- Size and checks: 1 085 280 B (scene.glb), 129 813 triangles if all were shown, 300-26 090 a step; the build is reproducible and pinned (explainer.json fd485e91…, scene.glb a22318f5…, stats.json e09ce102…). Scienced's publish checks (check.sh) pass. Goldens of six steps on d3d12. `test/scienced-bare.test.mjs` builds it against its pins and checks that the body is pet-scanner's bytes, that its labels read in capitals, and that `lib/dose.mjs` gives the numbers the text quotes.
- Phone proxy (SwiftShader, 390×844, dark, run alone): median 1.8-20.9 ms a frame by step (the synchrotron step slowest, p95 40.3 ms). The gate passes (schema, compile, budget, golden, lint; no frame probe for a Scienced-only spec).
- Not published: a preview for the owner.
