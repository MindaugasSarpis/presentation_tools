# proton-therapy

## 1.0.0 (23 Dec 2026)

- A new Scienced explainer, 14 steps: where X-rays and protons leave their dose, from the patient to the choice between them. Built from the core unit `bragg-peak` (its dose curves and its photon and proton streak motion, which `lib/dose.mjs` and `world.mjs` reproduce; the core unit is unchanged) and pet-scanner's realistic body (`lib/body.mesh`, `lib/body-cut.mesh`, the same bytes).
- A scene spec in the bare layout (`scienced.layout: bare`), dark stage, no ground. The draft holds the couch; `world.mjs`, a `gltf-builder` part, holds the patient, the block of tissue with its lanes and graph, the two treatment slices, the scanning nozzle, the timeline and the synchrotron sketch.
- `facts.md` holds every fact with its source and quote, what was not confirmed, and the model's own choices (the curves, the carbon sketch, the slice plans, the scan order).
- Not published: a preview for the owner.
