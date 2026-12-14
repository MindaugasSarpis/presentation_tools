# lhcb-shaded

## 1.1.0 (14 Dec 2026)

- **The SciFi focus (step 3) reads as three stations.** At LPPM slide 12's distance, side on, the stations' great faces lie along the line of sight: all their grains fell in a few columns of pixels and 1.0.0 drew them white and 1.2 times brighter, a bar with a halo. Now a grain of a face seen edge-on is left 0.5 of its light, the focused grains are 0.62 the size, the feature edges are brighter, and the rest of the detector keeps 0.22 (0.12) so the magnet still reads beside it. `focus: { gain, size, graze, edge, rest, person }` sets it. Steps 1 and 2 are drawn as before.
- On a lower tier (every k-th grain) the focus picture keeps its light and its balance: in the focus every grain is larger and a little brighter by the tier's thinning. Steps 1 and 2 are thinned as in 1.0.0.
- The data are 1.0.0's files (471 120 grains): nothing re-baked. The probe on d3d12: 60 fps at tier 0 and tier 2, as before.

## 1.0.0 (13 Dec 2026)

- Into the library from LPPM's `idetector`: Innoday's shaded detector (c1a826e) with LPPM's step 3 (the SciFi white) and its immediate build. The data is Innoday's 20 Oct bake (459 420 detector grains, a person, normals), re-baked byte for byte from the pinned Phoenix zip, the CC0 person and Blender 4.5.14.
