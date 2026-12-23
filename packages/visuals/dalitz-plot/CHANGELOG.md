# dalitz-plot

## 1.1.2 (23 Dec 2026)

The computed decays are drawn as merged meshes instead of instanced ones; nothing a reader sees changes.

- Each sample's hexagons (four triangles each, 17 000 in all) are one mesh, with one material a colour as before, at the same float32 centres. No `EXT_mesh_gpu_instancing` any more.
- Why: on the phone proxy (SwiftShader, 390×844, measured alone, back to back) the instanced dots cost the frame time, not the triangles: median (p95) `interference` 50.4 (59.9) → 8.7 (14.1) ms, `spin` 47.4 (56.6) → 9.7 (14.5), `uses` 37.1 (43.7) → 8.6 (13.7). The same was found for the LHC dipole's filaments.
- Same pixels: stills of all 14 steps at 1600×1000 dark, 390×844 dark and 390×844 light are identical to 1.1.1 on every step that shows dots. The three steps with moving arrows only (`two-or-three`, `one-point`, `the-edge`) differ by as much between two runs of 1.1.1 itself (capture timing); they show none of the changed nodes. The model's nodes, transforms, materials and clips are unchanged apart from the 15 dot nodes.
- Size: 1 187 024 B (1.1.1: 745 784 B), under Scienced's guide of about 1.5 MB; merged vertices compress less well than one translation a dot. explainer.json is byte-identical to 1.1.1.
- Checks of 23 Dec 2026: `visuals gate dalitz-plot` PASS, needs review (budget at the pinned bytes, 0 instances; the 5 goldens within tolerance, unchanged); `lib/scienced/check.sh` ALL CHECKS PASS; `visuals export scienced dalitz-plot --check`: the pinned bytes; `test/dalitz-plot.test.mjs` 11 of 11; three builds give the same bytes; `scripts/check-model-names.mjs` 0 hits.

## 1.1.1 (23 Dec 2026)

The text pass after a second reader (no wrong numbers or physics found): wording of bodies, facts and labels only, no geometry or styling. `facts.md` gives the source line of each change (items marked 1.1.1).

- Labels and fact labels read correctly in capitals (all viewers uppercase them): no Greek letters or case-sensitive symbols; the decay or symbol moves into the fact's value ("Parent mass" → "Ds+: 1968.35 MeV/c²", "Spin (PDG 2026)", "Fit fraction of the phi (BaBar 2011)", "New narrow state", "Two peaks rather than one"). Scene labels "Pentaquark 4312", "Pentaquarks 4440 and 4457".
- Shorter labels for 390 px: "Two-body", "Three-body"; "K−, pion as one"; the D0 axes "Two pions", "K0S and negative pion". `phi` shows the x-axis label too.
- one-point: squared masses written with c = 1, as on LHCb's axes; a pair's mass is that of a particle decaying into the two "moving as they move".
- flat: the condition "a parent without spin, or its spin averaged over"; "once the detector's effects are corrected".
- a-band: the spread is about the width in mass, about 2mΓ (0.08 GeV²) in mass squared.
- spin: θ defined (the π− and the K0S, seen from the π+ π− rest frame).
- phi: 41.4 % named as BaBar's fit fraction, with its uncertainties.
- interference: the two invented particles' masses and width.
- lhcb-2015: both widths; the broad state too wide to make a band, the narrow one (4449.8 MeV/c², 19.8 GeV²) the state that makes it, with the 2015 paper's "near 19.5 GeV²" kept as LHCb's reading and reconciled in `facts.md` 12.8 from the 2019 paper.
- lhcb-2019: the 2019 fits "can neither confirm nor contradict" the broad state of 2015.
- uses: the amplitude analysis was LHCb's of 2015.
- `flat`, `phi`: the x title "K+ K− mass squared" stands on its own anchor, `label_ds_xaxis`, just above the x axis and right of the y axis (below the edge), so that on a 390×844 phone it clears the caption with Scienced's 14svh cap by 24 px (`flat`) and 31 px (`phi`), measured in the real viewer; before, it touched the caption. The other steps keep `label_ds_x`. No geometry moved.
- Frame times as measured in the visual pass (SwiftShader, 390×844): `uses` 39 ms, `flat` 33, `spin` 48, `interference` 53. Re-measured on the final build (5a3dbd5), alone, 23 Dec after 08:00 (SwiftShader, 390×844, `journey.mjs --mode bench`, default light page), median (p95) in ms: `interference` 48.6 (59.2), `spin` 45.7 (55.1), `uses` 36.2 (42.0), `flat` 30.3 (38.9), `a-band` 29.7 (34.5), `phi` 17.1 (20.3), `spin-two` 16.6 (21.2); the steps without computed decays 2.0–4.4 (p95 ≤ 5.4). SwiftShader renders on the CPU, so these rank the steps rather than predict a phone's GPU; the cause of the dot steps' cost is still open (line below).

## 1.1.0 (23 Dec 2026)

The visual pass: the look only. `lib/kin.mjs`, `lib/samples.mjs`, `lib/pdg2026.mjs`, the tests, and every title, body, fact, source and label text are as in 1.0.0.

- Plots: the card behind a plot is the stage's own black, so a plot stands on the stage with no panel; the allowed region is a shade lighter; the edge is one pale line on a faint wider one; the axes are two lines with ticks outward, and the numerals and "GeV²" are single strokes (`lib/strokefont.mjs`, in place of the 5×7 cells of `lib/font5x7.mjs`, removed). Every camera looks straight on at its plot or figure.
- Colours: K+ orange, K− pink, π+ blue, φ green; computed decays amber; the three bands of `a-band` amber, blue and pink; the φ decays green; the spin-2 zeros red. Momenta are lit rods with slimmer heads; the label of an arrow in a closed triangle sits at the middle of its shaft.
- Labels (places only). `the-limits`: each of the four labels stands beside the ring where its own line touches the edge (before, three stood where two lines cross). `a-band`: the three band labels stand outside the edge at their bands' ends, and the camera shows them. LHCb figures: a label stands at the left end of its band, at the band's height read through the figure's ticks; the frame round a figure is gone, the picture itself is unchanged.
- Spin: the profile beside each plot is 0.5 m wide for 1, with the area under it shaded; `spin-two` shows the whole y axis.
- `uses` draws three plots (bands, spin 1, the crossing in phase) with the first half of each sample, in place of six plots whole: 22 638 triangles for 85 530. The first half of a seeded sample is the same sample made half as long (checked: the same points); `facts.md` lists it under the model's own choices. Dots are hexagons of four triangles (six before).
- Pieces of different steps stand in the same places (`world.mjs`, `PLACE`), since a step shows only its own.
- Size: 745 728 B (689 104 B in 1.0.0).
- Checks of 23 Dec 2026: `visuals gate dalitz-plot` PASS, needs review (schema, compile, budget and golden pass; the probe is skipped for Scienced-only specs; the glare lint flags the white background of LHCb's 2019 figure); `lib/scienced/check.sh` ALL CHECKS PASS; `visuals export scienced dalitz-plot --check`: the pinned bytes; `test/dalitz-plot.test.mjs` 11 of 11; two builds give the same bytes; `scripts/check-model-names.mjs` 0 hits.
- Phone proxy (SwiftShader, 390×844, vsync off): `uses` 39 ms a frame (p95 52), from 100 (p95 115). The other steps with computed decays came out slower than 1.0.0 in a run of both builds one after the other, though they draw fewer triangles: `flat` 33 ms (1.0.0: 20), `spin` 48 (35), `interference` 53 (40); steps without decays 2–6 ms. The cause is not found yet: the dot's four triangles, the shade under the dots and the cameras straight on are the candidates, not yet measured one by one.

### Known, for the text pass

- Labels are shown in capitals, about 11.5 px a letter. At 390 px wide the frame cannot hold "Kaon and negative pion, mass squared" (36 letters), and "K− and pion move together" runs off the right side from its ring on `the-limits`. "Two daughters" and "Three daughters" do not fit side by side, so the viewer puts the second a line lower.
- `phi` lists the y title but not the x title ("K+ K− mass squared").
- A plot is on the left of its frame because the labels' chips open to the right and need the room at 390 px; with shorter labels the plots could be centred.
- The glare lint flags the white background of LHCb's 2019 figure: a published picture, kept as published.

## 1.0.0 (23 Dec 2026)

- New unit, kind `scienced`: what a Dalitz plot is, 14 steps. Two and three daughters of D_s+ (arrows to scale), the three momenta head to tail, one decay as one point of the plane (m²(K+K−), m²(K−π+)), the edge from PDG 2026 eq. 49.23, the six lines the edge touches once, flat phase space (eq. 49.22) with 3000 computed decays, bands of an invented particle in each pair of D0 → K0S π+π−, the patterns of spin 0, 1 and 2 along a band (|P_J(cos θ)|², the zeros of spin 2 at ±1/√3), the φ(1020) in D_s+ → K+K−π+, two crossing bands in and out of phase, LHCb's published Dalitz plots of Λb0 → J/ψ p K− (2015, Fig. 5, and 2019, Fig. 2, from the arXiv sources, CC BY 4.0), and what the plot is used for.
- The physics is in `lib/kin.mjs` (kinematics, the edge two ways, the decay angle, relabelling of pairs) and `lib/samples.mjs` (seeded, exact accept–reject sampling), apart from the drawing in `world.mjs`. The masses are lines of the PDG 2026 table, copied byte for byte into `lib/pdg2026.mjs`. `test/dalitz-plot.test.mjs` checks the edge against λ = 0, the six touching points, the massless triangle, the sum rule, the zeros of |P_2|², that no computed decay lies outside the edge, the A1 notes' numbers, and the pinned bytes.
- `facts.md` quotes the source of each claim, step by step, gives each computed number's formula, lists which drawn quantities are exact or to scale and which are the model's own choices, the licence of the two figures, and what reader controls would need.
- Built, not published: a preview for the owner. The look is a first version; a visual pass is planned.
- Checks of 23 Dec 2026: `visuals gate dalitz-plot` PASS, needs review (the probe is skipped for Scienced-only specs; the glare lint flags the white background of LHCb's 2019 figure, a published picture, not a glow); `lib/scienced/check.sh` ALL CHECKS PASS; two builds give the same bytes. Phone proxy (SwiftShader, 390×844, vsync off): 1.8–35 ms a frame on every step but `uses`, which shows six plots with 12 500 dots at once: 100 ms (p95 115).

### For the next version

- `uses`: fewer plots or dots at once (100 ms a frame on the phone proxy).
- The visual pass: cameras of `spin-two` (the top of the y axis is cut) and `phi` (close), label placement on the spin plots, colours and type.
