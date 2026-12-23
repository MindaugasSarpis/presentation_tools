# lhc-dipole

## 1.0.0 (23 Dec 2026, not published)

- New unit, kind `scienced`: the LHC's main dipole magnet, 15 steps. Why a ring needs bending magnets, the force on a moving charge, field times radius, the cut across a two-in-one dipole, the two beams in opposite directions and their opposite fields, the cos θ coil, the current for 7 TeV (design) and for 6.8 TeV (2022–2026), the forces on the coil, the Rutherford cable and a strand, 1.9 K, a quench, the circuit's protection, what limits the energy, and a stronger field (HE-LHC, FCC-hh).
- Made from the core unit `dipole` (1.1.0), which stays as it is for the talks: its radii, its coil blocks and its field tracing (traceField) are taken over in `world.mjs`; the look is new (glTF meshes for Scienced's viewer, not the core's shaders).
- Isolated objects on the model's own black backdrop (`scienced.stage`), no tunnel and no floor (`ground: none`). Colour only for the two field directions and the two beams: blue for the field that points up and the beam it bends, orange for the other; everything else in neutral tones.
- The spec is `scene.yaml`, built by the engine's Scienced target in its bare layout: one draft part (the power converter of the circuit diagram) and `world.mjs`, a `gltf-builder` part with the rest and the clips. Deterministic: two builds give the same bytes.
- `research.md` is the fact check (sources, quotes, disagreements); `facts.md` gives each claim of the text its source and lists what the model draws from sources and what is its own. A second reader checked the text and the physics; their corrections are in (among them: the coils' vertical force points toward the midplane; the diode conducts after the heaters have made the coil resistive; the field quality of 1e-4 is a requirement).
