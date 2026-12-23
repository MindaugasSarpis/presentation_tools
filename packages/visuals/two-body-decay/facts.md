# two-body-decay: facts, sources and choices

What every step says, where each claim comes from, and what the model computes or chooses. Sources were read on
23 Dec 2026 (abstracts through INSPIRE, landing pages, the arXiv and APS PDFs, PDG Live). Quotes are verbatim.

## The numbers: computed, from the PDG 2026 masses

All kinematics are computed exactly in `lib/kinematics.mjs` (formulas) and `lib/decays.mjs` (the decays drawn), in
MeV with c = 1. `test/two-body-decay.test.mjs` computes the key numbers again by other formulas and checks that the text
quotes the computed values.

**Masses and widths.** These come from the PDG's machine-readable table, 2026 edition,
https://pdg.lbl.gov/2026/mcdata/mass_width_2026.txt ("MASSES, WIDTHS, AND MC ID NUMBERS FROM 2026 EDITION OF RPP"). They
are copied digit for digit; the table gives GeV and the model uses MeV.

| particle (MC id) | mass, MeV/c² | width |
|---|---|---|
| B0 (511) | 5279.72 | 4.355e-13 GeV |
| K+ (321) | 493.677 | |
| π+ (211) | 139.57039 | |
| K0 (311) | 497.611 | |
| J/ψ(1S) (443) | 3096.900 | 9.26e-05 GeV |
| D*(2010)+ (413) | 2010.27 | |
| D0 (421) | 1864.84 | |
| μ (13) | 105.6583755 | |
| e (11) | 0.51099895069 | |
| H (25) | 125130 | |

PDG Live (2026) shows the same values. Two of them need a note:
- **B0 mass.** The PDG Live summary line shows 5279.63 ± 0.20 MeV ("OUR AVERAGE"). The data block lists
  5279.72 ± 0.08 MeV ("OUR FIT"), and the MC table uses the fit. The model and the text use the fit, 5279.72; the b-decay step's fact value says "(PDG fit)".
- **B0 mean life.** PDG Live gives "(1.5116 ± 0.0031) × 10⁻¹² s". The model computes τ = ħ/Γ from the table's width:
  6.582119569e-22 MeV s / 4.355e-10 MeV = 1.5114 ps. The text says 1.512 ps, PDG Live's value rounded. cτ and the
  flight distance are computed from the model's 1.5114 ps; the two values differ by 0.01 %, which does not change any
  digit shown.

ħ = 6.582119569e-22 MeV s and c = 299 792 458 m/s are exact in the SI (PDG 2026, table of physical constants).

**Formulas.** These are the PDG review "Kinematics" (RPP 2026, Int. J. Mod. Phys. A 41 (2026) 2630011), eqs. 49.16
and 49.17. The course notes P2-kinematics, `two-body.md`, derive them and give the same numbers (`numbers.json`:
bkpi_p 2614.9, bkpi_E1 2661.1, bkpi_E2 2618.6, bjpsik_p 1683.0, dstar_p 39.36, dstar_Q 5.86, jpsi_tau 7.1).
- E₁ = (M² + m₁² − m₂²) / 2M
- p* = √([M² − (m₁+m₂)²][M² − (m₁−m₂)²]) / 2M
- E² = p² + m²
- the Lorentz boost of a 4-vector along the parent's momentum: E' = γ(E + β·p), p' = p + [(γ−1)(β̂·p) + γβE] β̂
- the invariant mass: m² = (E₁+E₂)² − |p₁+p₂|²
- the mean flight distance: λ = βγcτ, with βγ = p/m (PDG eq. 49.15)

**What the test checks.**
- p* is computed by three formulas: the factored one, Källén's function, and √(E₁² − m₁²). They agree to 1e-12.
- In 500 random boosted decays, the daughters' invariant mass equals M to 1e-9 (relative), and their momenta add up to
  the parent's.
- Every number in the steps' text equals the computed value.
- The build equals its pins.

## By step

**1. carts.** "Momentum is mass times velocity", total momentum conserved with no outside force.
- Source: OpenStax University Physics Vol. 1, 9.3: "In a closed system, the total momentum never changes." From rest
  (9.4, "Explosions"): "the net momentum of all the pieces of the object must sum to zero".
- Choices of the model: the carts are 1 kg and 2 kg and leave at 0.6 and 0.3 m/s. The text calls them an example.
  Friction is left out; the text says "no outside push along the rail".

**2. b-decay.**
- The B0's quark content (a down quark and a bottom antiquark) is from the PDG listing heading, B0 = d b̄.
- Mean life 1.512 ps: from PDG Live, see the note above.
- B0 → K+ π− is a listed decay mode of the B0 (PDG).
- The masses are in the table above.
- Back to back: momentum conservation, as in step 1.
- Choice of the model: the spheres' sizes. They grow with the cube root of the mass, up to 0.4 m (the Higgs boson's
  in step 13), and are not to scale; the text says so.

**3. same-momentum.** All numbers are computed.
- p* = 2614.902 MeV/c for each daughter.
- Speeds β = p/E: kaon 0.98265, pion 0.99858. The text gives 0.983 c and 0.9986 c.
- The kaon is m_K/m_π = 3.537 times heavier than the pion; the text says 3.5.

**4. energy.** All numbers are computed.
- E_K = 2661.096 MeV and E_π = 2618.624 MeV; their sum is 5279.72 MeV.
- The triangle with sides pc and mc² is the relation E² = (pc)² + (mc²)².

**5. masses-fix.** All numbers are computed.

| decay | p* |
|---|---|
| B0 → K+ π− | 2614.9 MeV/c |
| B0 → J/ψ K0 | 1683.0 MeV/c |
| D*+ → D0 π+ | 39.36 MeV/c (shown as 39.4) |

- The D*+'s energy left for motion: Q = M − m₁ − m₂ = 5.86 MeV.
- The PDG summary tables print p = 2615, 1683 and 39 MeV/c for these modes (as quoted in the notes). The test checks
  that the computed values round to these.
- The threshold M ≥ m₁ + m₂ follows from the formula: the first bracket must not be negative.

**6. any-direction.** 240 decays (`ISO`, seed 2026), each kaon direction uniform on the sphere.
- B0 spin 0: PDG, I(J^P) = 1/2(0−).
- "No direction is special" for a spinless parent: the notes, two-body.md, "What was assumed".
- The sphere's radius is p*.

**7. moving-parent.**
- Source: LHCb review, arXiv:2605.03745, p. 11, sec. 3.2: "Given an expected average B-meson momentum of around
  100 GeV, this corresponds to a decay distance resolution of σ(d) = 200 µm." The text quotes "an expected average
  B-meson momentum of around 100 GeV/c" (the review writes GeV with c = 1).
- The summary says the pair "almost always" flies forward. Computed: the pion goes backward in the laboratory when
  cos θ* < −β(B0)/β*(π). At 20 GeV/c, β(B0) = 0.96688 and β*(π) = 0.99858, so 1.6 % of isotropic decays send the
  pion backward. At 100 GeV/c, β(B0) = 0.99861 is above 0.99858, so none do, by a small margin.
- The model's choices: the B0 has exactly 100 GeV/c, and its kaon left at 50° to the flight in the B0's frame.
- Computed by the boost:
  - kaon: 82.306 GeV/c at 1.39°
  - pion: 17.831 GeV/c at −6.45°
  - opening angle: 7.84°
- The sum of the two momenta equals the B0's momentum.

**8. detector.**
- Computed:
  - βγ = 100 000 / 5279.72 = 18.94
  - cτ = 453.1 µm
  - λ = βγcτ = 8.58 mm
- The decay drawn happens at exactly λ; the text says so.
- The B0 is neutral (it has no charge), so it leaves no track.
- Time dilation: PDG review, eq. 49.15 and the text before it.
- Silicon planes near the collision: LHCb's vertex detector (LHCb detector performance, arXiv:1412.6352).
- The model's choices, said in the text:
  - the planes' places (15, 25, 35 and 45 mm) and their size (20 mm squares)
  - the B0's direction, 10° off the beam
  - seven prompt tracks (seed 31) in random directions within 16° of the beam
- Lengths are to scale.
- A hit is drawn where a track crosses a plane inside its square, and nowhere else.
- The tracks are straight lines; a magnetic field is not drawn.

**9. invariant-mass.** Four decays (`MINV`). The B0 momenta are 0, 20, 50 and 120 GeV/c. Their directions and the kaon
angles are the model's choices. Each pair's invariant mass is computed and equals 5279.72 MeV/c² to 1e-9.
- The decay at rest is drawn 6 times larger; the text says so.

**10. jpsi.**
- Quark content c c̄: PDG.
- Mean life: τ = ħ/Γ = 6.582e-22 MeV s / 0.0926 MeV = 7.108e-21 s. The width 92.6 ± 1.7 keV is from PDG Live 2026.
- Flight at 100 GeV/c: βγcτ = 0.069 nm. The text gives 0.07 nm and says "less than a tenth of a nanometre".
- The decay J/ψ → μ+ μ− is a listed mode (PDG).
- Muon p* = 1544.84 MeV/c, computed.
- Title "J/ψ → μ+ μ−".
- "In iron a muon loses at least 11.4 MeV per centimetre, about 1.1 GeV per metre, so muons with a few GeV cross
  metres of it". Source: PDG, Atomic and nuclear properties of materials, iron (Fe),
  https://pdg.lbl.gov/2024/AtomicNuclearProperties/HTML/iron_Fe.html: density 7.874 g/cm³, minimum ionisation
  1.451 MeV cm²/g, so 1.451 × 7.874 = 11.43 MeV/cm, 1.14 GeV/m. "At least": the minimum of the energy loss; a muon of
  a few GeV loses somewhat more, and still crosses metres.

**11. peak.** This is the model's own computed sample (`PEAK`, seed 1974), and the text says so.
- 4000 J/ψ decays.
  - Momenta are uniform between 20 and 100 GeV/c, within 0.25 rad of one axis (the model's choice).
  - Each decay is isotropic in the J/ψ frame.
- Each muon's momentum is scaled by 1 + σ·N(0,1), with σ = 0.5 % below 20 GeV/c, 0.8 % from 100 GeV/c, and linear
  between. The direction is kept exact.
  - Source: LHCb detector performance, arXiv:1412.6352, sec. 2.2.2: "The momentum resolution is about 5 per mille
    for particles below 20 GeV/c, rising to about 8 per mille for particles around 100 GeV/c."
- Random pairs: each μ+ paired with the μ− of 30 other decays (120 000 pairs, of which 4647 fall in the window).
- Window 2950–3250 MeV/c², bins of 5 MeV/c².
- Result of this sample: mean 3096.7 MeV/c², standard deviation 12.1 MeV/c². The text says 12 MeV/c².
  - LHCb's measured J/ψ → μ+ μ− mass resolution is 14.3 ± 0.1 MeV/c² (arXiv:1412.6352, sec. 2.2.2, p. 27, Table 2).
    The text: "Its peak has a spread σ of 12 MeV/c². LHCb measures 14.3 MeV/c² in its data, where the muons'
    directions are also measured with errors, which this model leaves out." The text says "spread", not "width", so
    that it is not confused with the J/ψ's natural width (92.6 keV) or with the 1974 paper's "width".
- The height of the random-pair floor against the peak is a choice of the model (it follows from the 30 pairings). It
  is not a measured ratio.

**12. discovery-1974.**
- Aubert et al., PRL 33 (1974) 1404, received 12 Nov, published 2 Dec 1974. Abstract: "We report the observation of
  a heavy particle J, with mass m=3.1 GeV and width approximately zero. The observation was made from the reaction
  p+Be→e++e−+x by measuring the e+e− mass spectrum with a precise pair spectrometer at the Brookhaven National
  Laboratory's 30-GeV alternating-gradient synchrotron." Text: "As seen from Fig. 2 the width of the particle is
  consistent with zero."
  - The author list includes "Ting, Samuel C.C." (INSPIRE). The text says "a group that included Samuel Ting", not
    "led by".
- Augustin et al., PRL 33 (1974) 1406, received 13 Nov, published 2 Dec 1974. Abstract: "We have observed a very sharp
  peak in the cross section for e+e−→hadrons, e+e−, and possibly μ+μ− at a center-of-mass energy of 3.105±0.003
  GeV."
  - The author list includes "Richter, Burton".
  - SLAC's peak is in the rate (cross section) as the beams' energy was changed, not in a pair mass; the text says
    "As they changed the beams' energy, the rate of events rose in a very sharp peak at a collision energy of 3.105
    GeV". Only Brookhaven's was a peak in a pair mass ("by measuring the e+e− mass spectrum"), and the text and the
    summary credit the pair-mass method to Brookhaven alone.
  - The mass is written 3.1 GeV/c² (the abstract writes GeV, with c = 1).
- Electron p* = 1548.45 MeV/c, computed.

**13. what-for.**
- CLEO, PRL 50 (1983) 881. Abstract: "B-meson decays to final states consisting of a D0 or D*± and one or two charged
  pions have been observed. The charged-B mass is 5270.8 ± 2.3 ± 2.0 MeV and the neutral-B mass is 5274.2 ± 1.9 ± 2.0
  MeV."
- LHCb, PRD 98 (2018) 032004:
  - "N(B0→π+π−) = 28650 ± 230"
  - "integrated luminosity of 3.0 fb−1, collected with the LHCb detector at center-of-mass energies of 7 and 8 TeV"
- ATLAS, PLB 716 (2012) 1. Abstract: "Individual searches in the channels H→ZZ(*)→4ℓ, H→γγ and H→WW(*)→eνμν … Clear
  evidence for the production of a neutral boson with a measured mass of 126.0 ± 0.4(stat) ± 0.4(sys) GeV".
- CMS, PLB 716 (2012) 30. Abstract: "The search is performed in five decay modes: γγ, ZZ, W+W−, τ+τ−, and bb̄ … a
  fit to these signals gives a mass of 125.3 ± 0.4(stat.) ± 0.5(syst.) GeV."
- Photon p* = M_H/2 = 62.565 GeV/c, computed from the PDG 2026 mass, 125.13 GeV.
- "found a new boson, the Higgs boson": the CMS title says "Observation of a new boson"; ATLAS's abstract says
  "a neutral boson". Their masses are written in GeV/c² (the abstracts write GeV, with c = 1).

## Labels

Every viewer shows scene labels and fact labels in capitals (web CSS and the iOS app). So they carry no lowercase Greek
letters and no units: particles are named (Kaon, Pion, Muon, Photon; both carts' arrows read "Momentum", since a longer label ran off a phone screen), the scale bars are labelled "Scale bar" with
their size given in the step's body, the peak's ticks read 3.0, 3.1 and 3.2 with the unit in a fact value, and every
unit sits in a fact value or the body. Titles, bodies and fact values keep their case. The test checks this.

## Drawn to scale (these must stay so)

| piece | scale | what is to scale |
|---|---|---|
| `rest`, `compare`, `jpsi`, `ee` | 1 m of scene a GeV/c | the arrows' lengths, from the origin to the tip of the cone |
| `rest`, `compare`, `jpsi` | same | the scale bars (1 GeV/c) |
| `energy` | 1 m a GeV (and a GeV/c) | each triangle: pc along the arrow, mc² up from its tip, E from the arrow's start to the top |
| `energy` | same | the bars: Mc² above; E_K and E_π end to end below it |
| `iso` | 1 m a GeV/c | the radius of the sphere, p*. The directions are computed (seeded). |
| `lab` | 0.05 m a GeV/c | the three arrows (B0, K+, π−), their angles, and the copy of the pion's arrow from the kaon's tip; the 10 GeV/c bar |
| `det` | 0.1 m a millimetre | the flight of the B0 (8.58 mm); the tracks' directions from the boost, turned with the B0 10° off the beam; the planes' places; hits where a track crosses a plane |
| `minv` | 0.04 m a GeV/c | the arrows' lengths and directions; the 10 GeV/c bar. The decay at rest is at 6 times that scale, and the text says so. |
| `higgs` | 0.04 m a GeV/c | the photons' arrows (each 62.565 GeV/c) and the 50 GeV/c bar |
| `peak` | 0.01 m a MeV/c² across | the bin edges, the ticks at 3.0, 3.1 and 3.2 GeV/c², the dashed line at 3096.9; heights are proportional to the counts |
| `carts` | life size, metres | the momentum arrows, 1 m a kg·m/s; the clip's speeds (0.6 and 0.3 m/s) |

In the animated decays at rest (clips `b_decays`, `jpsi_decays`, `ee_decays`, `h_decays`), each daughter's distance
travelled is proportional to its speed β = p/E.

## Free choices (the visual pass may change these)

- The colours.
- The particles' spheres and glows: their sizes grow with the cube root of the mass and are not to scale.
- The thickness of arrows and lines, and the cones' sizes.
- The cart and spring shapes, the rail, the bench, and how long the carts roll (1.4 s, at their speeds).
- The camera of each step.
- Where labels sit.
- Where the pieces of a step stand: in `energy` the two triangles are one above the other, both drawn to the right from
  one left edge, so that their equal pc sides line up (a diagram of sizes, not of directions).
- The planes' size and their look in `det`.
- The prompt tracks.
- The clips' timing, and the trails.
- The histogram's bar width and colours, and its height scale (maxH).
- The model's choices named in the text (keep the text in step with them if they change):
  - the B0's 100 GeV/c, the kaon's 50° and the 10° to the beam
  - the four `minv` decays
  - the sample sizes and seeds
  - the 0.25 rad cone and the 20–100 GeV/c range of the peak's sample
  - the cart masses and speeds

## What the model does not claim

- The histogram is not data. Its random-pair floor is not a background model of any experiment.
- The detector picture is not LHCb's layout.
- Momentum resolution is applied to the magnitude only. Multiple scattering, the magnetic field, efficiencies and the
  J/ψ's own width (92.6 keV, far below the resolution) are left out.
