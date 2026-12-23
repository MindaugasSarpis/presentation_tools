# LHCb's trigger: verified facts

Checked 2026-12-23. Every figure in the explainer's text is quoted here from the source cited, or is arithmetic on
quoted numbers ("derived"), or is a property of this model and said to be. `research.md` holds the longer notes
these come from, with every number the sources give, the conflicts between them and what was not found.

Most of the trigger's numbers are design values from the Upgrade I paper (written 2022–2023); where a later paper
gives a measured or deployed value, the text uses that and says so (the GPU count, a card's throughput, the 2024
bunch count, the 2024 event sizes, the number of selections at the end of 2024). Thresholds and selections change
from year to year.

Sources, short names used below:

- UP1: LHCb collaboration, "The LHCb Upgrade I", JINST 19 (2024) P05065, arXiv:2305.10515 (v2, 23 May 2024). Page numbers are the printed ones. https://arxiv.org/abs/2305.10515
- ALLEN: R. Aaij et al., "Allen: A high level trigger on GPUs for LHCb", Comput. Softw. Big Sci. 4 (2020) 7, arXiv:1912.09161. https://arxiv.org/abs/1912.09161
- CPUGPU: LHCb collaboration, "A Comparison of CPU and GPU implementations for the LHCb Experiment Run 3 Trigger", Comput. Softw. Big Sci. 6 (2022) 1, arXiv:2105.04031. https://arxiv.org/abs/2105.04031
- RUN2: LHCb collaboration, "Design and performance of the LHCb trigger and full real-time reconstruction in Run 2 of the LHC", JINST 14 (2019) P04013, arXiv:1812.10790. https://arxiv.org/abs/1812.10790
- BWDIV: T. Evans, C. Fitzpatrick, J. Horswill, "An Automated Bandwidth Division for the LHCb Upgrade Trigger", arXiv:2502.09557 v2 (2025). https://arxiv.org/abs/2502.09557
- SEEDING: "Seeding and Matching algorithms for the first GPU-based High Level Trigger of the LHCb experiment", arXiv:2606.14480 v2 (2026). https://arxiv.org/abs/2606.14480
- SPRUCE: N. Abdelmotteleb et al., "The LHCb Sprucing and Analysis Productions", arXiv:2506.20309 v2 (2025). https://arxiv.org/abs/2506.20309
- CTD23: A. Morris for LHCb RTA, "First experiences with the LHCb heterogeneous software trigger", CTD 2023, arXiv:2412.05041. https://arxiv.org/abs/2412.05041
- SMARTHEP: "Summary of the trigger systems of the Large Hadron Collider experiments ALICE, ATLAS, CMS and LHCb", arXiv:2408.03881 v1 (2024). https://arxiv.org/abs/2408.03881
- LUMI24: LHCb collaboration, "A method for luminosity determination based on real-time hit reconstruction with the LHCb silicon pixel detector", LHCb-DP-2025-006, arXiv:2602.14067 (2026). https://arxiv.org/abs/2602.14067
- ALIGN25: M. Ruiz Díaz for LHCb, "Performance of the real-time alignment and calibration of the LHCb detector in Run 3 of the Large Hadron Collider", PoS(EPS-HEP2025)554. https://pos.sissa.it/485/554/
- STARTERKIT: LHCb Run 3 Starterkit, "The LHCb data flow" (public training page, undated, mentions 2024). https://lhcb-starterkit-run3.docs.cern.ch/first-analysis-steps/dataflow/
- PDG: Particle Data Group, Review of Particle Physics (2026); pdgLive B± (https://pdglive.lbl.gov/Particle.action?node=S041) and J/ψ(1S) (node M070) pages, and the 2026 Summary Tables (https://pdg.lbl.gov/2026/tables/rpp2026-sum-mesons.pdf).
- MONO: O. Kitouni, N. Nolte, M. Williams, "Robust and Provably Monotonic Networks", arXiv:2112.00038 (inputs of the Run 3 two-track classifier).
- CERN23: CERN news, "LHCb begins using unique approach to process collision data in real time", 1 March 2023. https://home.cern/news/news/experiments/lhcb-begins-using-unique-approach-process-collision-data-real-time
- CERNLHCB: CERN, "LHCb". https://home.cern/science/experiments/lhcb

## What the model does not claim

1. The detector is drawn as an outline of slabs, a sketch after UP1's side view (Fig. 1). Their positions and sizes are this model's approximations and are not stated as dimensions; the published LHCb detector explainer (lhcb-mesh) has the real geometry. The magnet's bending of the tracks uses a round value of 1.26 GeV/c of momentum across the beam (this model's, not quoted).
2. The bunch pattern (12 colliding crossings in 16, as two repeating patterns of full and empty slots) is this model's. It matches the design's 30 of 40 MHz in proportion, not the LHC's real filling scheme (trains of bunches with longer gaps). In 2024 the share was lower: 2133 colliding pairs of 3564 slots (LUMI24), about 24 MHz (derived).
3. The six collisions, their places along the beam, all the tracks of the crossing other than the example's three, their directions and momenta are drawn from a seeded random generator, not from data or simulation.
4. The vertex locator is drawn as square plates with a square gap round the beam, 25 mm apart, sensors from 5.1 mm out. The real modules are two retractable halves of L-shaped sensor arrangements, not evenly spaced over their whole length (UP1 §3). Where the drawn plates stand relative to the collisions is this model's.
5. The example event is not a recorded event. Its B+ momentum (100 GeV/c), direction and decay angles are this model's choice; the daughters' momenta follow from the PDG masses by energy and momentum conservation (world.mjs, exampleDecay), so the muon pair's mass is 3096.9 MeV/c² and the three tracks' 5279.41 MeV/c² exactly. Measured masses would scatter about these by the resolution.
6. The text does not say which HLT1 or HLT2 selection keeps a real B+ → J/ψ K+ decay, or in which stream it is written: "in this explainer the example is written as Turbo" is the model's choice. Which HLT1 lines such a decay can fire is discussed below (step hlt1).
7. The beams' crossing angle at the collision point is drawn about a hundred times larger than it is, so the two beams can be told apart; the bunches are drawn about 1.2 m long and 0.5 m thick, glows, not their real shape. In the detector's outline the iron of the magnet and the muon filters is cut open along the beam, its far half drawn, so that the tracks can be seen; the gap's slope is this model's. The beam pipe's radius is this model's.
8. The data path (flow) is a diagram. The sizes, distances, number of racks and cabinets, the packets' speed and spacing are not to scale. Both packet streams are drawn equally dense; the rates are in the labels and facts. The buffer's light is a symbol, not its fill. The racks are generic server racks, not the data centre's. The dashed line in read-out-everything and what-for is the ground's surface. The store's columns of 11, 4 and 1 discs stand for the design's 68, 26 and 6 % (rounded to 16 discs). The green box of five small planes in alignment is a pictogram of alignment, not a part of the detector.
9. The numeric thresholds of the deployed Run 3 HLT1 selections are not published in any paper found; the text names the quantities the selections use (transverse momentum, impact parameter, displacement), not values.

## the-detector

- Data from the detector, 4 TB/s at the design luminosity ("(design)" in the facts); to storage, about 10 GB/s.
  source: UP1 §11, p. 143. quote: "The objective of the trigger system is to reduce the data volume, which reaches 4 TB/s at the nominal instantaneous luminosity in pp collisions, to around 10 GB/s which can be recorded to permanent offline storage."
- Read out at every crossing, 40 MHz.
  source: UP1 §1, p. 2. quote: "to collect events at the LHC crossing rate of 40 MHz."
  source: UP1 §10.2, p. 128. quote: "LHCb uses a synchronous readout where for every bunch-crossing all front-end elements participating in the data taking send data".
- About 21 metres in all.
  source: CERNLHCB. quote: "It is 21 metres long, 10 metres high and 13 metres wide."
- B+ → J/ψ K+ as the example: PDG (below, a-b-meson).

## bunch-crossings

- 25 ns between crossings, 40 MHz.
  source: SMARTHEP §1.1. quote: "grouped into bunches in opposing beams which cross one another every 25 ns" ... "at a rate of 40 MHz".
- 7.5 m between slots: derived, 25 ns × c = 7.49 m.
- 3564 slots in an orbit; 2133 colliding at LHCb in 2024.
  source: LUMI24 §2, p. 2. quote: "each beam is divided into 3564 bunches. During the 2024 nominal running conditions for pp collision physics, 2133 bunches were colliding at the LHCb interaction point".
- Design: an average of about 30 million crossings a second with collisions, up to 40 million.
  source: CPUGPU §1, p. 1. quote: "The LHC provides a non-empty bunch crossing rate of up to 30 MHz".
  source: SMARTHEP §1.3, footnote 1. quote: "The LHCb Event Builder was designed to handle the average bunch crossing of 30 MHz, as well as the maximum crossing rate of 40 MHz."
  caveat: UP1 §11.2.1 footnote 80 ties the 30 MHz to "events with some signal visible inside the LHCb acceptance"; UP1 §3.2.4 also prints 27 MHz. The text says "about 30 million ... with collisions", the design figure.
- In 2024 at most about 24 million: derived, 2133 colliding pairs × 11.245 kHz = 24.0 MHz.
  source: LUMI24 §2. quote: "where f = 11.245 kHz is the LHC revolution frequency and Nbb the number of colliding" (bunch pairs); 2133 as above.

## pile-up

- Design luminosity 2 × 10³³ cm⁻² s⁻¹.
  source: UP1 §1, p. 2. quote: "designed to run at a nominal instantaneous luminosity L = 2 × 10^33 cm−2 s−1".
- About five to six collisions a crossing.
  source: ALLEN §1, p. 2. quote: "L = 2 × 10^33 cm−2 s−1, corresponding to an average of around 6 proton-proton (pp) collisions per LHC bunch crossing."
  source: CTD23 §1. quote: "an average pile-up of µ = 5".
  caveat: UP1 Fig. 8 uses 7.6 "interactions per crossing" for a VELO rate estimate; the definitions differ. No measured Run 3 average was found.
- 52 planes (modules), 26 on each side, at least 25 mm apart; nearest pixel 5.1 mm from the beam.
  source: UP1 §3.2.1, p. 14. quote: "52 modules are necessary"; UP1 §3, Table 1 / §3.2: "the radius of the closest active pixel edge is 5.1 mm from the beam line"; UP1 §3.2, p. 15: "The minimal, nominal spacing between modules is 25 mm and the Side A modules are displaced in z by +12.5 mm relative to the Side C modules".
  caveat: 25 mm is the smallest spacing; the downstream modules are further apart (item 4 above). 26 a side: derived, 52 in two halves.

## a-b-meson

- B+ = b̄ u: PDG quark content of B+.
- B± mass 5279.41 ± 0.07 MeV.
  source: PDG 2026 Summary Table p. 82 and pdgLive. quote: "Mass mB± = 5279.41 ± 0.07 MeV".
- Mean life 1.637 ps, cτ 490.8 µm ("1.64 picoseconds" in the text).
  source: PDG 2026 Summary Table p. 82. quote: "Mean life τ B± = (1.637 ± 0.004) × 10−12 s", "cτ = 490.8 µm".
  caveat: pdgLive shows (1.638 ± 0.004) ps; both round to 1.64.
- At 100 GeV/c (the model's choice) βγ = 100/5.27941 = 18.94, γ = 18.97 ("about 19 times slower"); mean flight βγcτ = 9.30 mm. Derived.
- BR(B+ → J/ψ K+) = (1.019 ± 0.019) × 10⁻³ ("about one in a thousand").
  source: PDG 2026 Summary Table p. 96. quote: "J/ψ(1S)K+ (1.019± 0.019) × 10−3".
- J/ψ mass 3096.900 ± 0.006 MeV; BR(J/ψ → μ+μ−) = (5.961 ± 0.033) % ("about 6 %").
  source: pdgLive J/ψ(1S). quote: "J/ψ(1S) MASS 3096.900 ±0.006 MeV"; "Γ7 μ+μ− (5.961 ±0.033) %".
- "the J/ψ at once becomes": its width is 92.6 keV (pdgLive), a mean life of about 7 × 10⁻²¹ s (derived, ħ/Γ); it flies no measurable distance.

## displaced

- The example's impact parameters 0.41, 0.41, 0.61 mm: properties of this model's event (stats.json, example).
- About 0.1 mm typical for beauty and charm; pT above 2 GeV/c typical.
  source: BWDIV §1.3, p. 3. quote: "tracks originating from pp collisions typically have small IPs, given by the finite resolution of the vertex locator. Conversely, particles originating from heavy-flavour decays will have larger IPs of around 100 µm and typically have pT greater than 2 GeV/c."
- Resolution σ_IP ≈ 12 + 13/pT µm in each direction across the beam, in simulation (25 µm at a transverse momentum of 1 GeV/c, derived). The text says "1 GeV/c of momentum across the beam": transverse momentum is the next step.
  source: UP1 Fig. 135, p. 188 (fit labels on the plot, "LHCb simulation"): σ_IPx = 12.34 + 13.27/pT µm, σ_IPy = 12.06 + 13.11/pT µm.

## transverse-momentum

- The example's transverse momenta 2.4, 1.9 and 3.2 GeV/c: this model's event (stats.json).
- "2 GeV/c and more as typical": BWDIV §1.3 (above).
- Because of the B+'s mass its products usually have more momentum across the beam.
  source: MONO §4, p. 6. quote: "The signatures of a heavy-flavor DV are substantial separation from the pp collision point, due to the relatively long heavy-flavor particle lifetimes, and sizable transverse momenta, pT, of the component particles, due to the large heavy-flavor particle [mass]".

## read-out-everything

- The hardware trigger of Runs 1 and 2: calorimeters and muons, fixed latency of 4 µs, about 1 MHz read out.
  source: RUN2 §1, p. 1. quote: "During Run 2 LHCb operated at µ = 1.1 ... which limited the actual readout rate to about 1 MHz. A system of field-programmable gate arrays with a fixed latency of 4 µs (the L0 trigger) determines which events are kept."
  source: CPUGPU §1. quote: "A fixed-latency hardware trigger (L0), based on calorimeter and muon system information, reduced the 30 MHz LHCb bunch crossing rate to ∼1 MHz at which the detector readout operated."
- Five times the luminosity; simple choices would lose efficiency.
  source: UP1 abstract: "an instantaneous luminosity five times larger than that of the previous running periods"; UP1 §1, p. 1: "The simple inclusive selection criteria implemented in the L0 trigger stage, based essentially on particle transverse momentum, would result in an effective loss of efficiency with increasing luminosity".
- About 4 TB/s (up to 5 TB/s at peak).
  source: UP1 §11 (above); ENERGY (arXiv:2106.07701) abstract: "With a peak data rate of 5 TB/s and an expected average rate of 4 TB/s".
- 190,000 fibres, about 250 m, to a data centre on the surface.
  source: UP1 §2.4.4, p. 7. quote: "A new modular data centre has been built on the surface of the experimental site ... The two central modules house the event-builder servers, connected to the front-end electronics underground via 190 thousand OM3 multimode optical fibres over a length of ∼250 m".
- Nearly 500 readout boards in 162 servers (up to three a server, so at most 486).
  source: CPUGPU §1.1. quote: "around 500 custom backend FPGA “TELL40” boards hosted in a farm of EB servers, with three TELL40 boards per server."
  source: UP1 §10.2.4, p. 133. quote: "The PCIe40 cards needed to read out all the LHCb subdetectors are hosted in 162 servers with up to three cards per server".
  caveat: CPUGPU gives "around 173" servers (2020); a 2025 paper "up to 190" GPU-hosting servers.
- An event about 100 kB.
  source: ALLEN §2.2, p. 3. quote: "LHCb raw events have an average size of 100 kB."

## hlt1

- HLT1 runs on GPUs in the event-builder servers.
  source: UP1 §10.2, p. 128. quote: "a farm of event builder (EB) servers hosting the back-end receiver boards (TELL40 boards) and the graphics processing units (GPUs) running the HLT1 application."
- About 500 NVIDIA RTX A5000.
  source: SEEDING §6.1. quote: "The Run 3 HLT1 system is composed of about 500 such cards"; SEEDING §1: "fully implemented on commercial NVIDIA A5000 GPUs"; UP1 §13.1, p. 178: "The GPU card used by LHCb for the first data taking run is the A5000."
  caveat: UP1 §11.2.1 says the baseline needs "only around 200" GPUs; 2025–2026 papers give about 500 installed (BWDIV: "HLT1 runs on ∼500 GPUs").
- Thousands of events at once.
  source: ALLEN §2.2: each GPU "handles several thousand events at once".
- What HLT1 reconstructs: VELO tracks, primary vertices, tracks through UT and SciFi with momentum, muon identification, two-track vertices.
  source: UP1 §11.3.1, pp. 147–148. quote: "tracks are reconstructed in the VELO and are used to locate the positions of the primary vertices"; "tracks are extrapolated to the UT, and subsequently to the SciFi Tracker"; "tracks are identified as muons or non-muons and fitted to a common origin to form two-body displaced vertex candidates".
  caveat: the UT was not used in 2022–2023 (CTD23 §2); the text says "the trackers".
- About one in thirty kept, roughly a million a second.
  source: BWDIV abstract. quote: "reduces the event rate from 30 MHz to approximately 1 MHz"; SEEDING §1: "by a factor of 30".
- At least 60 kHz a card; about 90 kHz measured (2026, simulated minimum bias: "on simulated collisions" in the text). The 30 MHz in is the design figure ("(design)" in the facts; bunch-crossings above).
  source: SEEDING §6.1. quote: "each card must run above 60 kHz to meet the 30 MHz requirement. The measured 90 kHz per card is well above this value" (Fig. 12: 89.7 ± 0.2 kHz).
- The example passes. The design's HLT1 includes a displaced dimuon trigger, a high-mass dimuon trigger and displaced one- and two-track triggers on pT and displacement (UP1 §11.3.2, p. 149: "a high-mass dimuon trigger, which does not make any track displacement requirements, but requires that the dimuon invariant mass be above 2900 MeV; this trigger is particularly important for the study of charmonia, whether in prompt production or from the decays of beauty hadrons"). The example's muon pair (3097 MeV/c², from a point 9 mm from its collision, pT 2.4 and 1.9 GeV/c) fits the high-mass and the displaced dimuon triggers' description. No paper opened gives the Run 3 thresholds, so "passes" is the model's statement about its own event, consistent with the published kinds of selection. "Their mass alone would also pass": the high-mass dimuon trigger quoted here, which requires no displacement.

## disk-buffer

- About 30 PB, about 80 hours at 1 MHz; for alignment and for processing between fills.
  source: UP1 §11.2.1, pp. 145–146. quote: "The online disk buffer serves two purposes: it stores events selected by HLT1 while real-time alignment and calibrations are being performed, and it allows events selected by HLT1 to be buffered for processing between LHC fills ... an optimal buffer size of around 30 PB, which allows around 80 hours of LHC collisions to be buffered at an HLT1 output rate of 1 MHz."
- With all their detector data.
  source: CTD23 §3. quote: "At this stage, the full detector output (the ‘raw banks’) is persisted along with information about which lines passed".
- Days, sometimes weeks; collisions about half the time.
  source: BWDIV §1.2, p. 3. quote: "HLT2 processes HLT1-filtered data from the buffer days, or sometimes weeks, after the data is processed by HLT1 ... since protons are collided in the LHC for approximately half of the operational time".

## alignment

- At the start of every fill, from events selected into the buffer; VELO, trackers, RICH mirrors; RICH and ECAL calibrated.
  source: PoS(ICHEP2024)900 (Z. Xu for LHCb), https://pos.sissa.it/476/900/. quote: "alignment (applied to VELO, RICH mirrors, UT, SciFi, and Muon systems) and calibration (for RICH and ECAL)"; "Both processes are initiated at the start of each LHC fill".
  source: ALIGN25. quote: VELO misalignments from closing "are corrected in real time at the beginning of each LHC fill".
- The VELO halves close each fill.
  source: UP1 §11.5. quote: alignment "performed at the start of each fill to account for the opening and closing of the VELO".
- The constants change only when a part has moved; the muon stations are realigned "only rarely": at the start of data taking or after an opening.
  source: UP1 §11.5.1, p. 155. quote: "The alignment parameters used by the reconstruction are only updated if the observed changes exceed a certain tolerance".
  source: UP1 §11.5.1, p. 156. quote: "the muon detector alignment should only need to be updated at the beginning of the data taking and in case of an opening of the muon stations due to a hardware intervention."
  caveat: ALIGN25 §3.1: the VELO modules and sensors "are not updated in real time ... but continuously monitored"; what is aligned each fill is the two halves' position.
- J/ψ and D0 decays as references.
  source: UP1 §11.5. quote: "signal tracks from the decays of well known resonances (notably D0 and J/ψ)".
- Minutes for HLT1, within an hour for most of HLT2's, a few hours for RICH mirrors; HLT2 waits.
  source: UP1 §10.5.2, p. 140. quote: "The constants are typically available in a few minutes for the parameters which need to be updated as soon as possible in HLT1 ... The other parameters used only in HLT2 processing are usually available less than one hour after data taking and can be immediately fed into the HLT2 algorithms, which can start event processing, organised by LHC run and fill, only after these parameters are available."
  source: UP1 §11.5. quote: RICH mirror samples "may take up to a few hours".
- Runs on the second stage's farm.
  source: UP1 §10.5.2: events "accessed by sampling processes running on the event-filter farm nodes normally used for the HLT2 selection algorithms".

## hlt2

- More than 3000 servers.
  source: UP1 §10.6, p. 141. quote: "the second level selection (HLT2), as well as calibration and alignment processes, are running on a large farm of general purpose CPU servers called the event-filter farm ... More than 3000 servers are available."
  caveat: UP1 §13.1 fn. 91: "About 3500 HLT2 nodes are installed".
- Full reconstruction: tracks, RICH, calorimeter, muon PID; offline quality.
  source: UP1 §11.4.1, p. 150: "charged particle pattern recognition, calorimeter reconstruction, particle identification, and the Kalman fit of reconstructed tracks"; PID from "its two RICH detectors, the ECAL, and the muon system". UP1 §11.4: "to perform an offline-quality reconstruction".
- About a thousand selections (design), about 3000 at the end of 2024.
  source: UP1 §11.4.2: "about one thousand different selection algorithms". SPRUCE §2.1: HLT2 lines at the end of 2024 FULL 401, TURBO 2502, TURCAL 147 (sum 3050, derived).
- About 10 GB/s (design).
  source: SMARTHEP §1.3. quote: "This selection reduces the output bandwidth to 10 GB/s, corresponding to an event rate of ∼100 kHz".
  caveat: the text gives no event rate. SMARTHEP's ∼100 kHz does not fit the 2024 event sizes: SPRUCE Tables 1 and 2 give 5.19 PB in 1.25 × 10¹¹ events, about 42 kB an event (derived), so 10 GB/s would be about 240 kHz.

## found

- 3097 and 5279 MeV/c²: the model's event built from the PDG masses (item 5 above); the text and the facts say the masses are this model's and exact. The RICH identifies kaons: UP1 §11.4.1 (above).
- "while the data were still in the buffer": HLT2 reads from the buffer (disk-buffer, above).

## what-is-written

- Turbo records the candidate and collision points, not raw data.
  source: SPRUCE §2.1. quote: "In the TURBO stream, HLT2 selection lines are generally exclusive to a particular decay channel and persist only a custom set of physics objects and their reconstruction, minimally the triggering candidate and primary vertices in an event."
  source: CTD23 §3. quote: "At this stage, the raw banks typically are not persisted (though they can be upon request), rather only ‘physics objects’ are persisted".
- 2024 average sizes before Sprucing: Turbo 13.4 kB, Full 114.9 kB, TurCal 176.9 kB.
  source: SPRUCE Table 2, p. 8.
- Full keeps the whole reconstructed event; TurCal keeps raw detector information.
  source: SPRUCE §2.1. quote: "The FULL stream contains inclusive HLT2 selection lines such as the topological lines, and the full event reconstruction persists in perpetuity"; "these lines additionally persist raw detector information (CALO or MUON for instance)".
- Design: 68 % Turbo, 26 % Full, 6 % calibration events; 2.5, 5.9 and 1.6 GB/s.
  source: UP1 Fig. 108 (p. 146) and Fig. 120: "68% TURBO EVENTS 26% FULL EVENTS ... 6% CALIB EVENTS 2.5 GB/s 5.9 GB/s 1.6 GB/s".
  caveat: UP1 Table 14 and SPRUCE give 73 % for Turbo (of events / of the physics programme).
- In 2024 about three events in four were Turbo: derived from SPRUCE Tables 1 and 2 (stream size before Sprucing ÷ average event size): Full 3.08 PB / 114.9 kB = 2.7 × 10¹⁰, Turbo 1.25 PB / 13.4 kB = 9.3 × 10¹⁰, TurCal 0.86 PB / 176.9 kB = 4.9 × 10⁹ events; Turbo 75 %, Full 21 %, TurCal 4 %.
- "By default" not the raw data: CTD23 §3 (above), "though they can be upon request"; the same in lost-for-good ("unless a selection asks for some").

## lost-for-good

- Only accepted events go on.
  source: UP1 §10.2: "Accepted events are stored on the HLT1 buffer storage ... Accepted events are consolidated into files and sent to permanent storage." No source says in so many words that rejected events are lost; nothing else is written.
- About 4 TB/s in, 10 GB/s out, a factor 400.
  source: UP1 §11, p. 143. quote: "this reduction of a factor 400".
- A Turbo event cannot be reconstructed again later.
  source: STARTERKIT. quote: "As the majority of LHCb Upgrade's physics does not retain the necessary information for offline reconstruction, it is imperative that the online reconstruction performs at an offline-quality."
  source: SPRUCE §2.1. quote: "The TURCAL stream, like the FULL stream, maintains the option for re-processings and even re-running the reconstruction due to the presence of raw detector information."
  source: CPUGPU §1.2. quote: Turbo "can discard a user-specified fraction of both the raw and reconstructed detector data. Consequently, HLT2 must be able to run the complete offline-quality reconstruction."
  caveat: the Starterkit says Full also has raw banks removed; the text says only Full and TurCal "leave room" for reprocessing, as SPRUCE does (Full: re-processed "with new or updated selection lines"; TurCal: also "re-running the reconstruction").

## what-for

- Over 300,000 crossings a second with a partly reconstructable beauty hadron, almost a million with a charm hadron.
  source: UP1 §11, p. 143. quote: "Over 300 kHz of bunch crossings contain a partially reconstructed beauty hadron and almost 1 MHz of bunch crossings contain a partially reconstructed charm hadron".
- Simple cuts either do not reject or throw signal away.
  source: UP1 §1, p. 1. quote: "simple cuts based on displaced vertices or on pT would be either not effective in rejecting background or, once enough purity is reached, would amount to downscaling the signal".
- Designed for about twice the trigger efficiency for most decays (a design aim, said so in the text and the facts).
  source: UP1 §1, p. 2. quote: "improving the trigger efficiency for most modes by a factor of two".
- Particles with a beauty or charm quark, among them the slight differences between matter and antimatter.
  source: UP1 §11, p. 143: the trigger's signals include beauty and charm hadrons ("Over 300 kHz ... beauty ... almost 1 MHz ... charm", above).
  source: CERNLHCB (undated page). quote: "specializes in investigating the slight differences between matter and antimatter by studying a type of particle called the “beauty quark”, or “b quark”."
- The hardware trigger removed; the whole detector read at 40 MHz; about 10 GB a second recorded (a check of the numbers above).
  source: CERN23. quote: "the hardware trigger has been removed and the whole detector is read out at the full LHC bunch-crossing rate of 40 MHz."; "around 10 gigabytes of data are permanently recorded each second".

## The model's own choices (no source fixes these)

- Everything in "What the model does not claim" above.
- The colours: amber for the example's muons, rose for its kaon, gold for the B+; pale blue for everything else (the trigger core's).
- The time everything takes: bunches, the decay, the packets, the pulses are drawn far slower than they are.
- The arrows' scale (2 mm for 1 GeV/c) and the rings of 1 GeV/c.
- The three widths of the tracks in the collision region, chosen for the three camera distances; real tracks have no width.
