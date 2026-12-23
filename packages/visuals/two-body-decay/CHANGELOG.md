# two-body-decay

## 1.0.0 (23 Dec 2026, built, not published)

- New unit, kind `scienced`: a particle that decays into two, 13 steps. It starts with two carts pushed apart by a spring and goes on to:
  - a B0 at rest falling into K+ π−, back to back
  - equal momenta, to scale
  - the energies as triangles of pc and mc²
  - the momentum fixed by the masses (B0 → K+ π−, B0 → J/ψ K0, D*+ → D0 π+)
  - 240 decays in every direction
  - a B0 of 100 GeV/c, boosted
  - the same decay in a schematic detector, flying 8.6 mm
  - the invariant mass of four decays
  - J/ψ → μ+ μ−
  - a computed peak of muon pairs
  - the J/ψ's discovery in 1974
  - CLEO, LHCb and the Higgs boson in two photons
- The physics is in its own modules, apart from the drawing:
  - `lib/kinematics.mjs`: the formulas (p*, energies, the Lorentz boost, invariant mass, flight distance) and the PDG 2026 masses.
  - `lib/decays.mjs`: the decays the model draws (its choices of momenta, directions, seeds and samples).
  - `world.mjs` draws them.
- `test/two-body-decay.test.mjs` recomputes p* by three formulas and checks 500 random boosts (invariant mass equal to M to 1e-9). It compares every number in the steps' text with the computed one and checks the build against its pins.
- Isolated, schematic, on the model's own black backdrop (`scienced.stage`), with no floor (`ground: none`). Plain meshes only; 0.93 MB.
- The spec is `scene.yaml`, built by the engine's Scienced target in its bare layout: one draft part (the bench under the carts) and `world.mjs`. Deterministic: two builds give the same bytes.
- `facts.md` quotes the source for each claim and lists what is computed, what is drawn to scale (it must stay so) and what is a free choice.
- Checks on 23 Dec:
  - `visuals gate two-body-decay` passes (6 goldens; the probe is skipped, as for every Scienced-only spec).
  - `lib/scienced/check.sh` passes.
  - Two builds give the same bytes.
  - Phone proxy (SwiftShader, 390×844, dark): median 2.1–11.8 ms a frame by step, 95th centile at most 15.6 ms (`any-direction`).
  - On the phone the wide steps are drawn small and some labels near the right edge are cut off: the visual pass should look at the cameras for a portrait screen.
- Next: a visual pass by a separate helper (materials, glow, colour, composition). It may restyle `world.mjs` and must keep the quantities facts.md lists as drawn to scale.
