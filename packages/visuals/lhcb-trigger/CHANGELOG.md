# lhcb-trigger

## 1.0.0 (23 Dec 2026)

- New unit, kind `scienced`: how LHCb chooses which collisions to keep, 15 steps. It starts from the published LHCb detector explainer (lhcb-mesh) as an outline and does not repeat it: bunch crossings every 25 ns, several collisions per crossing, one B+ → J/ψ K+ (J/ψ → μ+μ−) decay from the collision to storage (flight, impact parameter, transverse momentum), the read-out of the whole detector at every crossing, HLT1 on graphics cards, the disk buffer, alignment and calibration, HLT2 on a processor farm, the Turbo, Full and TurCal streams, what is lost for good and what the trigger is for.
- The numbers are published ones: the LHCb Upgrade I paper (arXiv:2305.10515), the Allen, CPU/GPU, Run 2 trigger, bandwidth-division, HLT1 seeding, Sprucing and luminosity papers, PoS(EPS-HEP2025)554, the Run 3 Starterkit, PDG 2026 and two CERN pages. `facts.md` quotes the source of each claim, says which figures are design values and which were measured, and lists what the model does not claim and which choices are its own; `research.md` holds the longer notes and the conflicts between sources (4 or 5 TB/s, about 200 or 500 GPUs, 68 or 73 % Turbo, 30 MHz design or about 24 MHz in 2024).
- The example decay is not a recorded event: its B+ momentum (100 GeV/c) and decay angles are the model's, the daughters follow from the PDG masses (`world.mjs`, `exampleDecay`), the flight is 9 mm, the impact parameters 0.41, 0.41 and 0.61 mm, the transverse momenta 2.4, 1.9 and 3.2 GeV/c (`stats.json`, `example`).
- Isolated objects on the model's own black backdrop (`scienced.stage`), no room and no floor (`ground: none`); checked on cream as well. Four groups in one model, each shown only by its steps: the detector's outline at its real size (iron cut open along the beam), the bunches at the collision point, the collision region at 1:20 and the data path as a diagram.
- The spec is `scene.yaml`, built by the engine's Scienced target in its bare layout: one draft part (the beam pipe; Scienced's compiler needs one) and `world.mjs`, a `gltf-builder` part with the rest and the clips. Deterministic: two builds give the same bytes. scene.glb 665 868 B, 90 699 triangles, 2 832 to 27 180 a step.
- A second reader who had not seen the text checked every figure against the sources; their findings are applied (design figures marked as design, the HLT2 event rate dropped, the alignment step says what is updated each fill, the vertex locator's 25 mm is a minimum, the candidate's masses said to be the model's).
- Scene labels and fact labels read correctly in capitals, as the viewers write them: names instead of symbols ("Muon +", "Mass, muon pair"), units in the fact values or in words ("30 million a second", "9 millimetres"); the symbols stay in the titles, bodies and fact values.
- Phone proxy (390×844, SwiftShader, vsync off, run alone, 23 Dec 2026): median 3.6–16.9 ms a frame by step (displaced fastest, the-detector slowest), p95 at most 20.3 ms.
- The impact-parameter bars and the transverse-momentum arrows are measured in the built model by the test (test/scienced-bare.test.mjs): each bar meets its track at a right angle and ends on it, its length is the stats' impact parameter; the example's arrows lie across the beam at 2 mm per GeV/c.

### Open

- The HLT2 output in events a second: one source gives ∼100 kHz, the 2024 event sizes give about 240 kHz at 10 GB/s; the text gives none (`facts.md`, hlt2).
- At phone size the labels cover much of the frame in the steps with five labels.
