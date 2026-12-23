# The Dalitz plot: verified facts

Checked 2026-12-23. Quotes are copied from the source cited (text taken from the PDF with pdftotext; the PDF's
line breaks are joined, superscripts written inline, as `m2 12` → `m12²`). "computed" means the number comes out of
this unit's own code (`lib/kin.mjs`, `lib/samples.mjs`) from the PDG 2026 masses in `lib/pdg2026.mjs`, with the
formula named; `test/dalitz-plot.test.mjs` checks it. "chosen" means the model's own choice, not a fact about nature.
Masses are in MeV/c² in the text, squared masses in GeV², as LHCb's axes write them (c = 1 for squared masses).

Sources, short names used below:

- PDG Kin 2026: Particle Data Group, Review of Particle Physics 2026, review 49 "Kinematics" ("Reviewed August 2021 by D. Miller, D.R. Tovey, written January 2000 by J.D. Jackson"). https://pdg.lbl.gov/2026/reviews/rpp2026-rev-kinematics.pdf
- PDG table 2026: PDG machine-readable masses and widths, 2026 edition, sha256 bc0f63b6ad65657ecacaa9d5df87b06a4076d7e3a14372bf9052b58fab62ac17. https://pdg.lbl.gov/2026/mcdata/mass_width_2026.txt
- PDG Dalitz 2012: D. Asner and C. Hanhart, "Dalitz plot analysis formalism", PDG 2012. https://pdg.lbl.gov/2012/reviews/rpp2012-rev-dalitz-analysis-formalism.pdf
- PDG charm 2026: PDG 2026 review "Multibody charm analyses". https://pdg.lbl.gov/2026/reviews/rpp2026-rev-d-meson-dalitz-plot-analyses.pdf
- PDG φ 2026: PDG 2026 listing φ(1020). https://pdg.lbl.gov/2026/listings/rpp2026-list-phi-1020.pdf
- PDG Pc 2026: PDG 2026 listings Pcc̄(4312)+, Pcc̄(4440)+, Pcc̄(4457)+. https://pdg.lbl.gov/2026/listings/rpp2026-list-P-c-cbar-4312-plus.pdf
- BaBar 2011: BaBar, "Dalitz plot analysis of Ds+ → K+K−π+", Phys. Rev. D 83 (2011) 052001, arXiv:1011.4190. https://arxiv.org/abs/1011.4190
- LHCb 2015: LHCb, "Observation of J/ψp resonances consistent with pentaquark states in Λb0 → J/ψK−p decays", Phys. Rev. Lett. 115 (2015) 072001, arXiv:1507.03414v2. https://arxiv.org/abs/1507.03414
- LHCb 2019: LHCb, "Observation of a narrow pentaquark state, Pc(4312)+, and of two-peak structure of the Pc(4450)+", Phys. Rev. Lett. 122 (2019) 222001, arXiv:1904.03947v2. https://arxiv.org/abs/1904.03947
- LHCb 2013: LHCb, "Measurement of CP violation in the phase space of B± → K±π+π− and B± → K±K+K− decays", Phys. Rev. Lett. 111 (2013) 101801, arXiv:1306.1246. https://arxiv.org/abs/1306.1246
- Dalitz 1953: R. H. Dalitz, "CXII. On the analysis of τ-meson data and the nature of the τ-meson", Phil. Mag. 44 (1953) 1068–1080 (Crossref metadata; the publisher's page refuses scripts). https://doi.org/10.1080/14786441008520365
- A1: the owner's own notes on the Dalitz plot (particle_physics_path, branch a1, topics/A1-dalitz: `checks/kin.py`, `numbers.json`). Used for checked numbers only; no text is taken from them.

## What is computed, and how

Daughters are numbered 1, 2, 3; x = m12², y = m23², z = m13².

| Quantity | Formula | Source of the formula |
|---|---|---|
| sum rule | x + y + z = M² + m1² + m2² + m3² | PDG Kin 2026, §49.4.3 |
| energies in the parent's rest frame | E_k = (M² + m_k² − m_ij²)/2M | PDG Kin 2026, §49.4.3 (m12² = M² + m3² − 2ME3) |
| two-body momentum | p* = λ^½(M², m1², m2²)/2M | PDG Kin 2026, eqs. 49.17, 49.21 |
| the edge | y_max,min = (E2* + E3*)² − (√(E2*² − m2²) ∓ √(E3*² − m3²))², E2* = (x − m1² + m2²)/2√x, E3* = (M² − x − m3²)/2√x | PDG Kin 2026, eq. 49.23a,b |
| the edge, second way | λ(\|p1\|², \|p2\|², \|p3\|²) ≤ 0 with every \|p_k\|² ≥ 0; = 0 on the edge (the three momenta close a triangle; λ = −16 × area²) | Heron's formula; tested against 49.23 |
| the six lines | m_ij² = (m_i + m_j)² and (M − m_k)² | follows from 49.23 (q = 0 or p3* = 0 at the ends) |
| density with constant amplitude | dΓ ∝ \|M\|² dm12² dm23² | PDG Kin 2026, eq. 49.22 |
| decay angle | cos θ = (m2² + m3² + 2E2*E3* − y)/(2 q p3*), θ between daughters 2 and 3 in the (12) rest frame; +1 on the lower edge, −1 on the upper | m23² = (p2 + p3)² written in the (12) frame |
| one resonance, spin J | \|M\|² = \|BW(m_ij²)\|² \|P_J(cos θ)\|², BW = 1/(mR² − s − i mR Γ) | PDG Dalitz 2012, Table 1 (angular part); constant-width Breit–Wigner (chosen) |
| two resonances | \|M\|² = \|c1 BW1 + c2 e^{iφ} BW2\|² | isobar sum, PDG charm 2026 |
| area | ∫ 4 q p3* dx, midpoint rule in m12 (as A1's `kin.py`) | — |

Sampling (`lib/samples.mjs`), seeded (mulberry32), exact up to 32-bit random numbers:

- flat: x, y uniform in the rectangle of the two ranges, kept if inside the edge (49.23).
- one resonance: s = m_ij² from |BW(s)|² cut to the pair's range (inverse of its Cauchy distribution), kept with
  probability L(s)/L_max where L = 4 q p3* is the length of the line at s (flat phase space along it; L_max a grid
  maximum times 1.01, tested to bound L on a 20 000-point grid); then c = cos θ uniform in [−1, 1], kept with
  probability P_J(c)² ≤ 1; y from c (y is linear in c at fixed s, so the Jacobian is constant).
- two resonances: uniform inside the edge, kept with probability |M|²/B, B = (Σ c_k/(m_k Γ_k))² ≥ |M|² because
  |BW| ≤ 1/(mR Γ).
- The test checks that no computed decay lies outside the edge (the fraction outside is 0 for all ten samples).

The angular factor: PDG Dalitz 2012 quotes, for spin 1, "(1+ζ²) cos²θ" and for spin 2 "(ζ² + 3/2)² (cos²θ−1/3)²"
(Zemach form, ζ a relativistic correction that depends on m_ab only). At fixed pair mass ζ is a constant, so the
pattern *along a band* (the zeros, the empty middle, the 1/4 of spin 2) is the same as |P_J|²; only the weighting
*across* the band changes off the resonance's mass. The model uses the helicity form |P_J|², exact for the spinless
case. Quote: "The tensor or Zemach formalism and the helicity formalism yield identical descriptions of the angular
distributions for the decay process R → rc, r → ab when a, b and c all have spin 0." / "For final-state particles
with non-zero spin (e.g., radiative decays), the helicity formalism is required." (PDG Dalitz 2012, p. 2)

## The A1 notes' numbers, recomputed (test: "the A1 notes' numbers")

| A1 key | A1 value | this unit |
|---|---|---|
| ds_phi_lo, ds_phi_hi (MeV, m(K−π+) at m(K+K−) = mφ) | 1149.903, 1421.176 | same to 10⁻⁶ MeV |
| ds_E1, ds_E2, ds_E3 (MeV, at x = mφ², y = 1.5) | 665.054, 578.175, 725.121 | same |
| ds_p1, ds_p2, ds_p3 (MeV/c) | 445.623, 300.948, 711.562 | same |
| ds_q, ds_p3s, ds_E3s (MeV) | 126.916, 1373.867, 1380.939 | same |
| ds_cos | 0.490373 | same to 10⁻⁹ |
| ds_area (GeV⁴), ds_area_frac (% of M⁴/2) | 2.36408, 31.498 | same |

## Drawn quantities: exact or to scale (they must stay so), and free choices

Exact or to scale (a restyle must keep them):

- Every plot's axes: 1 m = 1 GeV² in both directions (the same scale on x and y, so a 45° line is a line of constant
  m13²); ticks and numbers at their true values.
- Every edge (240 points a branch, crowded at the ends) from 49.23; the six dashed lines at the true range ends; the
  six rings at the true touching points. The shade inside an edge and the faint wide line under it are drawn from the
  same points (the wide line from every fourth).
- Every dot is a computed decay at its computed (x, y). The φ band's width in x (2mφΓφ = 0.0087 GeV²) is to scale.
- The spin-2 red marks lie on cos θ = ±1/√3 (computed, across m(π+π−) = 800 ± 100 MeV); the profile curves beside
  s0, s1, s2 are |P_J(cos θ)|² against y on the plot's own y scale (their width, 0.5 m for 1, is chosen; the area under each curve is shaded).
- Arrows: 1.6 m for 1 GeV/c, directions computed (`inPlane`), the two-body arrows 711.56 MeV/c each. On the edge the
  three arrows lie on one line (the along-edge clip keeps the point on the computed edge).
- The LHCb figures: the published pixels, unchanged except crop and resize; the label anchors on them are placed
  through each figure's own tick marks (`figures.json`, `axes`).

Free choices (chosen; a restyle may change them):

- Colours, line widths, dot size and shape (hexagons), cards behind the plots (the stage's own black), the numerals
  (single strokes, `lib/strokefont.mjs`), the cameras (straight on to every plot and figure).
- The places of the pieces (`world.mjs`, `PLACE`): pieces of different steps stand in the same place, since a step
  shows only its own. A plot is on the left of its frame; the triangle and the labels' chips are on its right.
- The places of the labels. On `the-limits` each of the four labels stands beside the ring where its own line touches
  the edge. On the LHCb figures a label's height is the band's (through the figure's ticks); its place along the band
  is chosen (the left end, so that the chip fits a narrow screen).
- The arrow scale (1.6 m per GeV/c), the plot scale (1 m per GeV²), the figures' width (3.8 m).
- Sample sizes and seeds: flat 3000/11, φ 1500/12, bands 3 × 1000/21–23, spin 3 × 1500/30–32, crossings 2 × 2500/40–41,
  eight decays for the arrows (the first eight of the flat sample, turned in space by seed 50, Shoemake's method).
- How many of a sample's decays a step draws: all of them, except on the last step (`uses`), which shows three plots at
  once (bands, spin 1, the crossing in phase) with the first half of each sample (3 × 500, 750, 1250 decays), for the
  frame time on a phone. The first half of a seeded sample is the same sample made half as long (checked: the same
  points).
- The invented particles: 800 MeV, 50 MeV (the A1 notes' toy, in π+π−) and 1000 MeV, 50 MeV (in π−K0S, this model's),
  spin 0 except in the spin plots; the crossing's strengths c = mRΓ (equal peaks) and phases 0 and π.
- Paths and times of the clips: 1.6 s a decay; the point of step 3 on a loop 0.62 of the way from the centroid to the
  edge; the point of step 4 on the edge.
- The decay used for steps 1–6: D_s+ → K+K−π+ with 1 = K+, 2 = K−, 3 = π+ (x = m²(K+K−), y = m²(K−π+)), as in the A1
  notes; D0 → π+π−K0S with 1 = π+, 2 = π−, 3 = K0S.

## Masses (PDG table 2026, copied line by line into lib/pdg2026.mjs; the test checks them against the file)

D_s+ 1968.35, D0 1864.84, Λb0 5619.57, K± 493.677, π± 139.57039, K0S 497.611, J/ψ 3096.900, p 938.27208943, φ(1020)
1019.460 MeV/c²; φ width 4.249 MeV.

## two-or-three

1.1 D_s+ mass 1968.35 MeV/c². source: PDG table 2026, line 431 "1.96835E+00".
1.2 Momentum in D_s+ → φ π+: 711.6 MeV/c. computed: p* = λ^½(M², mφ², mπ²)/2M = 711.56 MeV/c (PDG Kin 2026, 49.17).
1.3 "every time; only the direction changes": two-body kinematics, PDG Kin 2026 §49.4.2 (p* fixed by the masses).
1.5 "every time" holds for a φ of its nominal mass. computed: across the φ's width (mφ ± Γφ/2) the momentum
    changes by ±1.1 MeV/c (710.44 to 712.68 MeV/c). Not in the text (second reader, 23 Dec: optional).
1.6 Fact labels are shown in capitals by every viewer, so they carry no Greek letters or case-sensitive symbols
    ("Parent mass", "Momentum, two daughters"); the decay is named in the value. Scene labels "Two-body" and
    "Three-body" (shorter, for 390 px).
1.4 The eight three-body decays: computed (the first eight of the flat sample), orientations chosen at random (seed 50).

## momenta-close

2.1 The momenta add to zero in the parent's rest frame: momentum conservation. Drawn head to tail from the computed
    vectors.
2.2 "the three daughters always fly apart in one plane": three vectors that sum to zero are coplanar.
2.3 Orientation carries no information for a spinless or spin-averaged parent; two numbers fix the shape. source: PDG
    Kin 2026, before eq. 49.22: "If the decaying particle is a scalar, or we average over its spin states, then
    integration over the angles in Eq. (49.19) gives" eq. 49.22 in two variables.

## one-point

3.1 The two variables are m12², m23². source: PDG Kin 2026: "The scatter plot in m12² and m23² is called a Dalitz plot."
3.2 Sum 4.38 GeV². computed: M² + 2mK² + mπ² = 4.38132 GeV².
3.3 "The mass of a pair is the mass a single particle would need to decay into exactly those two": the invariant mass
    m_ij² = (p_i + p_j)², i.e. the mass of an object at rest in the pair's frame with the pair's total energy.
3.4 The triangle beside the plot follows the moving point: computed at every key of the clip (`inPlane`).
3.5 "squared masses written with c = 1, as on LHCb's axes": LHCb 2015 Fig. 5 and LHCb 2019 Fig. 2 label their axes
    "m²_Kp [GeV²]" and "m²_J/ψp [GeV²]" (the figures in this model).
3.6 "…moving as they move" (1.1.1): the invariant mass is that of the pair with its own momenta, m_ij² = (E_i + E_j)² −
    |p_i + p_j|² (PDG Kin 2026, §49.4.3, m12² = (p1 + p2)²).

## the-edge

4.1 Smallest and largest m23² at fixed m12² for 2 and 3 parallel or antiparallel in the (12) frame. source: PDG Kin
    2026: "For a given value of m12², the range of m23² is determined by its values when p2 is parallel or antiparallel
    to p3", eq. 49.23a,b.
4.2 On the edge the three momenta are collinear: λ(|p1|², |p2|², |p3|²) = 0, the triangle's area is 0 (tested, both ways).
4.3 Area 2.36 GeV⁴. computed: 2.36408 GeV⁴ (A1: 2.36408).

## the-limits

5.1 K+K− mass 987.4 to 1828.8 MeV/c², K−π+ 633.2 to 1474.7 MeV/c². computed: 2mK = 987.354, M − mπ = 1828.780; mK + mπ
    = 633.247, M − mK = 1474.673 MeV/c².
5.2 The K+π+ lines are diagonal because z = sum − x − y (3.2).
5.3 The edge touches each of the six lines once: tested (one run of edge points within 0.2 % of the range of each line).
5.4 At x = (m1 + m2)² the kaons have no relative motion (q = 0); at x = (M − m3)² the pion is at rest (E3 = m3, from
    E3 = (M² + m3² − x)/2M). Labels, each beside the ring where its line touches the edge: "Kaons move together" on
    x = (m1 + m2)², "Pion at rest" on x = (M − m3)², "K− at rest" on z = (M − m2)² (E2 = m2), "K− and pion move
    together" on y = (m2 + m3)². In 1.1.1 that label reads "K−, pion as one" (it must fit 390 px from its ring).

## flat

6.1 Uniform density for constant |M|². source: PDG Kin 2026: "If |M|² is constant, the allowed region of the plot will
    be uniformly populated with events [see Eq. (49.22)]. A nonuniformity in the plot gives immediate information on
    |M|²."
6.2 3000 computed decays, chosen number, seed 11; 5176 tries (acceptance 58 %, the plot's share of the rectangle).
6.3 "If the parent has no spin, or its spin is averaged over" (1.1.1): PDG Kin 2026, before eq. 49.22: "If the
    decaying particle is a scalar, or we average over its spin states, then integration over the angles in Eq.
    (49.19) gives" the flat form. "once the detector's effects are corrected": a measured plot also carries the
    detector's efficiency and background; LHCb 2019, Fig. 2 caption: "The data contain 6.4% of non-Λb0 backgrounds,
    which are distributed smoothly over the phase-space." General practice, stated without a number.

## a-band

7.1 A resonance shows as a band. source: PDG Kin 2026: "in the case of D → Kππ, bands appear when m(Kπ) = mK*(892),
    reflecting the appearance of the decay chain D → K*(892)π → Kππ."
7.2 Band width about the particle's width: in m the Breit–Wigner's full width at half maximum is ≈ Γ, in m² ≈ 2mΓ
    (0.08 GeV² for the invented particle).
7.3 Vertical (12), horizontal (23), diagonal (13): x, y or z constant; tested ("the relabelling").
7.4 Invented particle 800 MeV/c², 50 MeV: chosen (the A1 notes' toy). D0 mass 1864.84 MeV/c²: PDG table 2026, line 421.
7.5 "lives too briefly to be seen": a width of tens of MeV is a lifetime of order 10⁻²³ s (ħ/Γ); stated qualitatively.
7.6 "the pair's mass ... spreads by about the width, here 50 MeV/c², and the squared mass by about twice mass times
    width, 0.08 GeV²" (1.1.1): the Breit–Wigner's full width at half maximum is Γ in m (for Γ ≪ m) and, since
    d(m²) = 2m dm, about 2mΓ in m²; computed 2 × 0.800 × 0.050 = 0.080 GeV². Axis labels "Two pions" and "K0S and
    negative pion" (shorter, for 390 px; the step names the squared masses).

## spin

8.1 Spinless parent and daughters: the intermediate particle has helicity 0, and its decay distribution is |P_J(cos θ)|²
    (helicity formalism; d^J_00 = P_J). source: PDG Dalitz 2012, Table 1 ("for the decay process R → rc, r → ab when a,
    b and c all have spin 0"): uniform, (1+ζ²) cos²θ, (ζ² + 3/2)² (cos²θ − 1/3)²; the ζ factors are constant along a
    band (see above).
8.2 cos θ runs evenly from +1 at the bottom to −1 at the top: y is linear in cos θ at fixed x (formula above); tested.
8.3 The curves are the formula; the dots are computed (1500 a plot, seeds 30–32).
8.4 θ (1.1.1): "the angle between the π− and the K0S, seen from the rest frame of the π+ π− pair" is what
    `kin.mjs` cosTheta12 computes for D0 → π+ π− K0S (daughters 1 = π+, 2 = π−, 3 = K0S: the angle between p2* and
    p3* in the (12) frame). PDG Dalitz 2012 Table 1 takes "the angle between particles a and c in the rest frame of
    resonance r", here π+ and K0S, which is π − θ; |P_J|² is even in cos θ, so the pattern is the same. Its +1 sits
    on the lower edge, −1 on the upper (tested).

## spin-two

9.1 |P_2|² = (3c² − 1)²/4, zeros at c = ±1/√3 = ±0.577, middle 1/4 of the ends: tested. At m(π+π−) = 800 MeV the zeros
    are at y = 0.895 and 2.229 GeV², the middle at 1.562 GeV² (computed).
9.2 Number of zeros of P_J in [−1, 1] equals J (Legendre polynomials).
9.3 "In this model the zeros stay at the same angles for any mass and width": the angular factor does not depend on the
    Breit–Wigner (the model is a product); in the Zemach form too the zeros of (cos²θ − 1/3)² do not move.

## phi

10.1 φ(1020): spin 1. source: PDG φ 2026: "I^G(J^PC) = 0−(1−−)".
10.2 Mass 1019.46 MeV/c², width 4.25 MeV. source: PDG φ 2026: "1019.460 ± 0.016 OUR AVERAGE"; width "4.249 ± 0.013 OUR
     AVERAGE"; same values in the PDG table 2026, line 333.
10.3 Band at 1.04 GeV² (mφ² = 1.0393), the middle of its line at 1.671 GeV² (computed; A1's numbers agree:
     m(K−π+) 1149.9 to 1421.2 MeV at mφ).
10.4 φπ+ is 41.4 % of D_s+ → K+K−π+. source: BaBar 2011, Table V (p. 15): φ(1020)π+ fit fraction 41.4 ± 0.8 ± 0.5 %.
10.5 "crowd at both ends ... middle nearly empty": computed (spin 1, cos²θ). BaBar 2011 does not describe this pattern
     in words; the claim rests on the computation, and the text says so ("decays computed through the φ alone").
10.6 Fact label "Fit fraction of the phi (BaBar 2011)", value "41.4 ± 0.8 ± 0.5 % of Ds+ → K+ K− π+" (1.1.1): BaBar
     2011, Table V, φ(1020)π+, fit fraction 41.4 ± 0.8 ± 0.5 %. A fit fraction is the share of one amplitude's
     |A|² integrated over the plot; with interference the fractions need not add to 100 %. The x-axis label
     "K+ K− mass squared" is shown on this step too (1.1.1), at `label_ds_xaxis` (plot coordinates 1.05, 0.31 GeV²: above
     the x axis, below the edge), as on `flat`, so that a phone's caption leaves it clear. A label place, a free choice.

## interference

11.1 Amplitudes add, not probabilities. source: PDG charm 2026: "In the widely-used isobar approach, the matrix element
     M is modeled as a sum of interfering decay amplitudes, each proceeding through resonant two-body decays".
11.2 Crossing at (0.64, 1.00) GeV²: computed (the two invented masses squared; inside the edge, tested).
11.3 Four times, and zero: at the crossing each term is c·BW = c/(−i mRΓ) = i (c = mRΓ, chosen), so in phase |i + i|² = 4
     against 1 for one band alone, and in opposite phase |i − i|² = 0. Exact at the crossing point.
11.4 The two invented particles: chosen (spin 0, equal strengths).
11.5 The text gives them (1.1.1): 800 MeV/c² in π+ π− and 1000 MeV/c² in π− K0S, each 50 MeV wide (`world.mjs`
     TOY, TOY2; chosen).

## lhcb-2015

12.1 Figure: LHCb 2015, Fig. 5, from the arXiv e-print source file `dlz.pdf` (sha256 31c9a65c…; rendered at 200 dpi,
     cropped, resized to 1100 px, WebP; `figures/figures.json` holds the commands and hashes).
12.2 "about 26,000 candidate decays": "26 007±166 signal candidates containing 5.4% background" (LHCb 2015, p. 3).
12.3 Data: "1 fb−1 of integrated luminosity acquired by the LHCb experiment in pp collisions at 7 TeV center-of-mass
     energy, and 2 fb−1 at 8 TeV."
12.4 The bands: "A distinct vertical band is observed in the K−p invariant mass distribution near 2.3 GeV² corresponding
     to the Λ(1520) resonance. There is also a distinct horizontal band near 19.5 GeV²."
12.5 Masses and spins: "One has a mass of 4380 ± 8 ± 29 MeV and a width of 205 ± 18 ± 86 MeV, while the second is
     narrower, with a mass of 4449.8 ± 1.7 ± 2.5 MeV" / "The preferred J^P assignments are of opposite parity, with one
     state having spin 3/2 and the other 5/2." (abstract)
12.6 "charmonium-pentaquark states" (abstract, title line); significances "9 σ and 12 σ, for the lower and higher mass Pc+ states".
12.7 Widths and the band (1.1.1): "205 ± 18 ± 86 MeV" and "39 ± 5 ± 19 MeV" (abstract, 12.5). "too broad to show as a
     band": computed, 2mΓ = 2 × 4.380 × 0.205 = 1.80 GeV² in m²(J/ψ p), against 2 × 4.4498 × 0.039 = 0.35 GeV² for
     the narrow state.
12.8 "a narrow one at 4449.8 MeV/c² (19.8 GeV²), 39 MeV wide, which makes the band" (1.1.1): computed 4.4498² = 19.80
     GeV². The 2015 paper says only "There is also a distinct horizontal band near 19.5 GeV²" (12.4) and attributes it
     to no state in words; its Fig. 3 fit reproduces "the peaking structure in mJ/ψp" with the two states. LHCb 2019
     names what the band is: "The Pc(4450)+ pentaquark structure formerly reported by LHCb is confirmed and observed to
     consist of two narrow overlapping peaks, Pc(4440)+ and Pc(4457)+" (abstract), and "The horizontal bands
     correspond to the Pc(4312)+, Pc(4440)+, and Pc(4457)+ structures at m²J/ψp = 18.6, 19.7, and 19.9 GeV²" (Fig. 2
     caption). So the band is the narrow state's (in 2019, two narrow peaks). 19.5 against 19.8: "near 19.5" is the
     2015 paper's reading of its plot; the text keeps it as LHCb's ("which it put near 19.5 GeV²") and gives the
     state's computed 19.8 GeV² beside it. The difference, 0.3 GeV², is about the band's own width (2mΓ = 0.35 GeV²,
     before the detector's resolution).

## lhcb-2019

13.1 Figure: LHCb 2019, Fig. 2, from the arXiv e-print source file `Dalitz_plot_pc.pdf` (sha256 efc5cb0f…).
13.2 "The resulting sample contains 246k Λb0 → J/ψpK− decays ..., which is nine times more than used in the Run 1
     analyses".
13.3 The structures and their places: "The horizontal bands correspond to the Pc(4312)+, Pc(4440)+, and Pc(4457)+
     structures at m²J/ψp = 18.6, 19.7, and 19.9 GeV², respectively." (Fig. 2 caption). Masses 4311.9, 4440.3,
     4457.3 MeV (Table 1); computed squares 18.59, 19.72, 19.87 GeV².
13.4 Significances: "discovered with a statistical significance of 7.3σ"; "the statistical significance of this
     two-peak interpretation is 5.4σ" (abstract).
13.5 Spins not determined: the 2019 analysis is "Binned χ² fits ... to the one-dimensional mJ/ψp distribution", with
     "Performing a rigorous amplitude analysis of this new data sample is computationally challenging". The paper has no
     sentence "the spins were not determined"; the text's claim rests on the method (a one-dimensional mass fit measures
     no spin) and on PDG Pc 2026: "I(J^P) = ½(??)" for all three.
13.6 "The proton and the J/ψ have spin, so the simple pattern of the spinless case does not apply": PDG Dalitz 2012:
     "For final-state particles with non-zero spin (e.g., radiative decays), the helicity formalism is required."
13.7 Pc(4380)+ (1.1.1): LHCb 2019, arXiv v2, the paragraph before the Pc(4312)+ significance: "The fits with and
     without the broad Pc+ state both describe the data well. Therefore, these fits can neither confirm nor contradict
     the existence of the Pc(4380)+ state."
13.8 Fact labels (1.1.1): "New narrow state" (value "Pc(4312)+: 4311.9 MeV/c², 7.3 σ") and "Two peaks rather than
     one" (value "5.4 σ (4440 and 4457 MeV/c²)"), from the abstract: "observed to consist of two narrow overlapping
     peaks, Pc(4440)+ and Pc(4457)+, where the statistical significance of this two-peak interpretation is 5.4σ".
     Scene labels "Pentaquark 4312" and "Pentaquarks 4440 and 4457": LHCb 2019 calls them "pentaquark" states (title:
     "Observation of a narrow pentaquark state, Pc(4312)+"); in capitals "Pc" would read "PC".

## uses

14.1 What the plot shows (bands, spin, phases): steps 7–11; PDG Kin 2026, 6.1 and 7.1 above.
14.4 "as LHCb did for the pentaquarks in 2015" (1.1.1): LHCb 2015 performed "a full amplitude analysis" (12.4);
     LHCb 2019 fitted the one-dimensional mJ/ψp distribution (13.5).
14.2 CP violation across the plot. source: LHCb 2013, abstract: "In addition to the inclusive CP asymmetries, larger
     asymmetries are observed in localised regions of phase space." (B± → K±π+π− and B± → K±K+K−)
14.3 Dalitz 1953: the paper named above (title, journal and year from Crossref; the publisher's landing page could not
     be read by script).

## Licence of the LHCb figures (read 2026-12-23)

- arXiv 1507.03414v2, title page: "© CERN on behalf of the LHCb collaboration, license CC-BY-4.0." The arXiv listing
  shows CC BY 4.0. The journal version (APS) is CC BY 3.0. The figure here is the arXiv source's.
- arXiv 1904.03947v2, title page: "© 2019 CERN for the benefit of the LHCb collaboration. CC-BY-4.0 licence." The
  journal version (APS, SCOAP3) is CC BY 4.0.
- Both APS pages say some figures may be third-party; these two figures are LHCb's own data plots.
- The LHCb public pages for LHCb-PAPER-2015-029 and LHCb-PAPER-2019-014 carry no licence text of their own.
- Credit is given in each step's body, in `scene.yaml` (`licence`, `credit`, sources) and here. The pixels are cropped
  and resized only.

## Not claimed, for want of a source

- That BaBar's φ band has two dense ends: BaBar 2011 does not say it in words; the text shows the computed pattern only.
- Any year of data taking for LHCb: the papers give energies and luminosities, which the facts use.
- That the 2019 states have particular spins: PDG lists them as unknown.

## What interaction would need

A reader choosing the masses, or a resonance's mass, width and spin, and seeing the edge and the band change:

- The physics is already a function: `edge(M, m, x)`, `edgeLoop`, `resonance(...)` and `yAtCos` run in a browser in
  well under a millisecond for an edge and tens of milliseconds for 1500 decays. Nothing here needs the server.
- Scienced's viewer has no reader controls and manifest format 1 has none: a step is a fixed camera, text, a show list
  and clips. A reader input would need (1) a manifest field declaring parameters (name, range, step, unit) per step,
  which a shipped iOS build cannot read (the viewers are the contract), so it needs a manifest format 2 or an optional
  field that old viewers ignore; (2) a way for the model to change with a parameter: either geometry made at run time
  (the viewer runs a small, sandboxed recipe: draw an edge from masses, scatter points by a seeded rule) or a set of
  pre-built variants (one node per choice, toggled; 3 spins × a few masses is cheap, continuous masses are not);
  (3) labels and facts that can show a computed value (e.g. the edge's ends for the chosen masses).
- The cheap route within format 1: pre-built variants as steps (as `spin` does for J = 0, 1, 2).
