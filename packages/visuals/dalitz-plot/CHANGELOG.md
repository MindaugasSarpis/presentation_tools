# dalitz-plot

## 1.0.0 (23 Dec 2026)

- New unit, kind `scienced`: what a Dalitz plot is, 14 steps. Two and three daughters of D_s+ (arrows to scale), the three momenta head to tail, one decay as one point of the plane (m²(K+K−), m²(K−π+)), the edge from PDG 2026 eq. 49.23, the six lines the edge touches once, flat phase space (eq. 49.22) with 3000 computed decays, bands of an invented particle in each pair of D0 → K0S π+π−, the patterns of spin 0, 1 and 2 along a band (|P_J(cos θ)|², the zeros of spin 2 at ±1/√3), the φ(1020) in D_s+ → K+K−π+, two crossing bands in and out of phase, LHCb's published Dalitz plots of Λb0 → J/ψ p K− (2015, Fig. 5, and 2019, Fig. 2, from the arXiv sources, CC BY 4.0), and what the plot is used for.
- The physics is in `lib/kin.mjs` (kinematics, the edge two ways, the decay angle, relabelling of pairs) and `lib/samples.mjs` (seeded, exact accept–reject sampling), apart from the drawing in `world.mjs`. The masses are lines of the PDG 2026 table, copied byte for byte into `lib/pdg2026.mjs`. `test/dalitz-plot.test.mjs` checks the edge against λ = 0, the six touching points, the massless triangle, the sum rule, the zeros of |P_2|², that no computed decay lies outside the edge, the A1 notes' numbers, and the pinned bytes.
- `facts.md` quotes the source of each claim, step by step, gives each computed number's formula, lists which drawn quantities are exact or to scale and which are the model's own choices, the licence of the two figures, and what reader controls would need.
- Built, not published: a preview for the owner. The look is a first version; a visual pass is planned.
- Checks of 23 Dec 2026: `visuals gate dalitz-plot` PASS, needs review (the probe is skipped for Scienced-only specs; the glare lint flags the white background of LHCb's 2019 figure, a published picture, not a glow); `lib/scienced/check.sh` ALL CHECKS PASS; two builds give the same bytes. Phone proxy (SwiftShader, 390×844, vsync off): 1.8–35 ms a frame on every step but `uses`, which shows six plots with 12 500 dots at once: 100 ms (p95 115).

### For the next version

- `uses`: fewer plots or dots at once (100 ms a frame on the phone proxy).
- The visual pass: cameras of `spin-two` (the top of the y axis is cut) and `phi` (close), label placement on the spin plots, colours and type.
