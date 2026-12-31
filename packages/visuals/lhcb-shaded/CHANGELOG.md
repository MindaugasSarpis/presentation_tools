# lhcb-shaded

## 1.1.3 (31 Dec 2026)

- `install(registerBuilder, { event })` without `trajectories` reads the event with the package's own (`lib/lhcb-event.js`, the talks' components/lhc-opening/event.js); a `pulse` detector follows a crossing that a cue moved after its start (the collision's `retime`). A collision held past its crossing (`hold`, the bus's `held`) holds the detector's front and its cascade at the same moment; let go, the front goes on from there and the crossing is not logged a second time. `api.crossing()` gives the world time of the crossing the detector lights for (null: none). Test: test/lhcb-shaded-pulse.test.mjs. The picture is 1.1.2's; nothing is re-baked. The Scienced export's four pins are taken again: the export carries the version (1.1.3), nothing else in it moved.

## 1.1.2 (21 Dec 2026)

- Every `pow()` in its shaders takes `max(…, 0.0)` of its base (the gamma step's colour, the thinning's `uThin`, the pulse, the rim): pow of a negative base is undefined in GLSL, and a deck's negative gain or colour could give NaN on some drivers. The same pixels for every base at or over 0; nothing is re-baked. The Scienced export's four pins are taken again: the export carries the version (1.1.2), nothing else in it moved.

## 1.1.1 (17 Dec 2026)

- **The stage's event log.** On slidev-addon-stage rc.10 the detector logs its collision with the names the stage's own lhcb detector gives (`emitEvent`): `start` when its `pulse` collision starts (world `at`), `cross` and `crossing` at the crossing's world time, `bloom` when the debris front first lights a grain past the vertex (the nearest of RICH1 on: crossing + (its distance along the beam − 0.3) / `light`), `cascade` at the cascade's first front, `let-go` when its step goes to 0 while shown. `slidev-stage-record --events` writes them with their frames; `visuals render` reads them. An older stage has no `emitEvent`: nothing is logged, nothing else changes.
- A step set for a world time (rc.10's `setStepAt`, `<StageSteps :at>`) starts the reveal or the let-go at that instant, not on the frame after. The picture is otherwise 1.1.0's; nothing is re-baked.
- The Scienced export's four pins are taken again: the export carries the version (1.1.1), nothing else in it moved.

## 1.1.0 (14 Dec 2026)

- **The SciFi focus (step 3) reads as three stations.** At LPPM slide 12's distance, side on, the stations' great faces lie along the line of sight: all their grains fell in a few columns of pixels and 1.0.0 drew them white and 1.2 times brighter, a bar with a halo. Now a grain of a face seen edge-on is left 0.5 of its light, the focused grains are 0.62 the size, the feature edges are brighter, and the rest of the detector keeps 0.22 (0.12) so the magnet still reads beside it. `focus: { gain, size, graze, edge, rest, person }` sets it. Steps 1 and 2 are drawn as before.
- On a lower tier (every k-th grain) the focus picture keeps its light and its balance: in the focus every grain is larger and a little brighter by the tier's thinning. Steps 1 and 2 are thinned as in 1.0.0.
- The data are 1.0.0's files (471 120 grains): nothing re-baked. The probe on d3d12: 60 fps at tier 0 and tier 2, as before.

## 1.0.0 (13 Dec 2026)

- Into the library from LPPM's `idetector`: Innoday's shaded detector (c1a826e) with LPPM's step 3 (the SciFi white) and its immediate build. The data is Innoday's 20 Oct bake (459 420 detector grains, a person, normals), re-baked byte for byte from the pinned Phoenix zip, the CC0 person and Blender 4.5.14.
