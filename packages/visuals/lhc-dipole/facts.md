# lhc-dipole: the facts and where they come from

Each claim of the text, numbered as the comments above the steps' bodies in `scene.yaml` number them, with its source
and a short quote read in the source itself (23 Dec 2026). `research.md` holds the full fact check with every
disagreement between sources. Source keys:

| key | source |
|---|---|
| JINST | L. Evans, P. Bryant (eds.), LHC Machine, JINST 3 S08001 (2008), https://jinst.sissa.it/LHC/LHCmachine/2008_JINST_3_S08001.pdf |
| DR2 | LHC Design Report Vol. 1, CERN-2004-003-V-1, ch. 2 |
| LHCPAGE | CERN, The Large Hadron Collider (facts and figures), https://home.cern/science/accelerators/large-hadron-collider/ |
| PULL | CERN, Pulling together: superconducting electromagnets |
| KAIN | V. Kain, Beam dynamics and beam losses, circular machines, CAS, arXiv:1608.02449 |
| CAS24 | O. Brüning, M. Zerlauth, LHC operation and the HL-LHC upgrade project, CAS 2024, arXiv:2505.03535 |
| IPAC22 | A. Apollonio et al., IPAC2022 MOPOPT040 |
| VERWEIJ08 | A. Verweij et al., EPAC08 WEPD029 |
| ROSSI09 | L. Rossi, PAC09 TU1RAI03 |
| LEBRUN04 | Ph. Lebrun, EPAC 2004 MOXBCH01 |
| VEDRINE | P. Védrine, Large superconducting magnet systems, CAS, arXiv:1501.07169 |
| SANF | S. Sanfilippo, Superconducting accelerator magnets, CAS 2024, arXiv:2602.19830 |
| HELHC | FCC Collaboration, HE-LHC, Eur. Phys. J. ST 228, 1109 (2019) |
| FCCFS | FCC Feasibility Study Report Vol. 2 (2025), arXiv:2505.00274 |
| ACCREP | CERN Accelerator Report, 6 July 2026 |
| SCHED | CERN, New schedule for CERN's accelerators (2024) |

## a-ring

1. 26.7 km, the tunnel built 1984–1989 for LEP. JINST ch. 1: "installed in the existing 26.7 km tunnel that was constructed between 1984 and 1989 for the CERN LEP machine."
2. Eight arcs, eight straight sections. JINST ch. 1: "The LEP tunnel has eight straight sections and eight arcs"; §2.1: "Each straight section is approximately 528 m long".
3. 1232 main dipoles "in and beside the arcs", about 15 m. JINST §3.3: "The LHC ring accommodates 1'232 main dipoles: 1'104 in the arc and 128 in the DS regions" (the dispersion suppressors at the arcs' ends); LHCPAGE: "1232 dipole magnets, 15 metres in length".

## the-push

4. The Lorentz force, at right angles to v and B, does no work. KAIN p. 2: "F = q · (E + v × B)". That a force at right angles to the motion changes the direction and not the speed, and so gives a circle in a uniform field, follows from the formula (textbook physics).

## field-and-radius

5. p [GeV/c] = 0.2998 B [T] ρ [m]. KAIN p. 2: "p/q = Bρ … 1/ρ [m] ≈ 0.3 B [T] / p [GeV/c]"; 0.2998 = c/10⁹ (c = 299 792 458 m/s, exact).
6. ρ = 2803.95 m inside the dipoles (the ring's average radius, 26.7 km / 2π = 4.24 km, is larger: 1232 × 14.3 m = 17.6 km of its 26.7 km is dipole); 8.33 T for 7 TeV. DR2 Table 2.2: "Bending radius [m] 2803.95"; JINST Table 3.4: "Nominal field (7 TeV beam energy) 8.33 T". Check: 0.299792458 × 8.33 × 2803.95 = 7002 GeV.
7. Magnetic length 14.3 m, 5.1 mrad a dipole. JINST Table 3.4: "Magnetic length at 1.9 K and at nominal field 14312 mm"; §3.3: "apical angle of 5.1 mrad". 1232 × 5.1 mrad = 2π.
8. The half cell, 53.45 m: three dipoles and a short straight section; about 35 t a dipole. JINST §2.1: "two 53.45 m long half cells, each of which contains one 5.355 m long cold mass (6.63 m long cryostat), a short straight section (SSS) assembly, and three 14.3 m long dipole magnets"; PULL: "each 15 metres long and weighing in at 35 tonnes".

## the-cut

9. Vacuum vessel 914 mm, steel. JINST §3.4: "outer diameter of 914 mm (36 inches) and a wall thickness 12 mm. It is made from alloyed low-carbon steel." The vacuum as insulation: JINST §5.5 "Insulation vacuum".
10. Thermal shield, aluminium, 55–75 K. JINST Fig. 3.3: "THERMAL SHIELD (55 to 75K)"; LEBRUN04: "made of extruded aluminum profiles including a helium cooling channel". That it stops radiated heat: its name and place (between the warm vessel and the cold mass, in vacuum, wrapped in multilayer insulation: LEBRUN04).
11. Cold mass 570 mm, about 27.5 t; shell round the yoke. JINST §3.3: "a diameter of 570 mm (at room temperature), and a mass of about 27.5 t"; VEDRINE: "The shrinking cylinder is also the outer shell of the helium tank. This cylinder is welded around the yoke".
12. Collars of steel round the coils; 194 mm between the apertures. VEDRINE p. 9: "The collars are made of high-strength austenitic steel"; JINST Table 3.4: "Distance between aperture axes at 1.9 K 194.00 mm".

## two-beams, opposite-fields

13. Same charge, opposite directions, opposite fields. CAS24 p. 2: "Featuring two counter circulating beams of the same charge requires opposite magnetic field directions in the apertures of the two beams."
14. Bunches 25 ns apart. JINST: "bunch-to-bunch distance of 25 ns". 7.5 m = c × 25 ns (computed).
15. Two-in-one, its reasons. JINST §3.1: "space limitations in the tunnel and the need to keep costs down have led to the adoption of the 'two-in-one' or 'twin-bore' design"; "with magnetic flux circulating in the opposite sense through the two channels".
16. The field lines are traced from the coil blocks' currents (the dipole core's traceField): each block as line currents, the iron's effect stood in for by mirror currents at the yoke's outer radius. A sketch of the field's shape, not a field map.

## the-coil

17. cos θ. SANF p. 26: "This geometry produces a transverse dipole field by varying the current density as J=J0cosθ".
18. Two layers, six blocks, copper wedges; 15 + 25. JINST §3.2: "two layers of different cables distributed in six blocks"; Table 3.3 "Copper wedges (4 types)"; Table 3.4: "Number of turns / pole, inner layer 15 / … outer layer 25". A pole's turn crosses the cut once in each of its two quarters, so a quarter shows 15 and 25 cables. The split into 4 inner and 2 outer blocks is read from JINST Fig. 3.1 (no sentence states it); the blocks' angles are the core's.
19. 56 mm; about 1e-4, a requirement. JINST Table 3.4: "Inner coil diameter at 293 K 56.00 mm"; §3.3: "The relative variations of the integrated field and the field shape imperfections must not exceed ∼10−4, and their reproducibility must be better than 10−4"; §3.2: "The residual errors are corrected by small sextupole and decapole magnets located at the end of each dipole."

## the-current

20. 11 850 A at 8.33 T (7 TeV); ultimate 9 T, 12 840 A. JINST Table 3.4: "Current at nominal field 11850 A … Ultimate field 9.00 T / Current at ultimate field 12840 A". (JINST Table 3.2 and WYSS99 give 11 800 A; IPAC22 uses 11 850 A.)
21. 6.8 TeV from 2022; about 11 500 A; 8.09 T. CAS24 p. 5: "The Run 3 operation period that started in 2022 therefore features a beam energy 6.8 TeV"; TRAIN (CERN, 2021): "need to sustain a current of 11 500 amps"; IPAC22: "11600 A (6.8 TeV-equivalent current, including 100 A of margin)". 8.09 T is computed from item 5. Run 3 ended in June 2026 (item 48).
22. Training; 6–12 hours a quench; lost training; the 2021 faults (IPAC22: an inter-turn short in magnet B28.L8 "following a training quench at 11585 A", and a short in the cold bypass diode of A23.R2, after which "a risk analysis" led to the 6.8 TeV decision). IPAC22 p. 2: "limit the nominal current of the main dipoles to reduce the number of training quenches, resulting in a reduced energy reach of the LHC in Run3 to 6.8 TeV"; p. 3: "Most of the quench recoveries took 6-8 hours"; CAS24 p. 5: "typically taking between 8-12 hours"; p. 4: "the considerable loss of memory after thermal cycles".

## the-forces

23. Per quarter, 1.8 MN/m sideways (outward) and 0.81 MN/m vertically, toward the midplane (SANF: "compressive forces in the vertical direction (towards the mid-plane, Fy<0) and expansive forces radially outward"; VEDRINE: "squeeze the coils azimuthally towards the mid-plane"). JINST Table 3.4: "Horizontal force component (inner and outer layer) 1.8 MN/m / Vertical force component … 0.81 MN/m". 1.8 MN is the weight of 184 t (÷ 9.81 m/s²).
24. A moving winding can quench the coil. CAS24 p. 4: "triggered by energy deposition inside the magnet either from beam losses or by mechanical movements of the coil windings".
25. Collars, yoke and shell hold the coils. VEDRINE p. 9: "The force containment consists of coil clamping collars, the iron yoke, and the shrinking cylinder"; JINST Fig. 3.3: "NON-MAGNETIC COLLARS".

## the-cable

26. Rutherford cable, keystoned. JINST §3.1: "NbTi Rutherford cables"; Table 3.1 gives thin and thick edges (1.736/2.064 mm inner, 1.362/1.598 mm outer).
27. 28 × 1.065 mm, 36 × 0.825 mm, 15.1 mm wide. JINST §3.2 and Table 3.1.
28. About 8900 filaments of 7 µm in copper; Cu/SC 1.65. JINST §3.2: "7 µm for the strand of the inner layer cable"; Table 3.1: "Number of filaments ∼8'900 … Copper to superconductor ratio 1.65".
29. About 7000 km. LEBRUN04 p. 3: "The LHC requires 7000 km high-quality super-conducting cable". (The 7600 km of some CERN pages could not be read; not used.)

## cold

30. NbTi gives more field when colder; why 1.9 K. JINST §7.1: "below 2 K to maximise the field strength of the superconducting magnets with NbTi windings"; CAS24 p. 2: "requiring an unprecedented operating temperature of 1.9 K".
31. 1.9 K, −271.3 °C, superfluid at about 1.3 bar. LHCPAGE: "Dipole operating temperature 1.9 K (-271.3°C)"; JINST §7.1: "a pressurised bath of superfluid helium at about 0.13 MPa (1.3 bar)".
32. Earlier superconducting colliders (Tevatron, HERA, RHIC) near 4.2 K at about 5 T or less; the helium seeps into the windings. JINST §3.1: "cooled by supercritical helium at temperatures slightly above 4.2 K, with fields below or around 5 T"; §7.1: "The low bulk viscosity enables the coolant to permeate the heart of the magnet windings".
33. The heat exchanger; 150 t of helium, 90 t at 1.9 K. JINST §7.4: "static bath of pressurised helium II, cooled by heat exchange with flowing saturated helium II … flowing in the full cell length heat exchanger tube"; CAS24 p. 3: "150 tonnes of He [out of which 90 tonnes at 1.9 K]".

## a-quench

34. What a quench is, what starts one. DR2 glossary: "Loss of the superconducting state in the coils"; CAS24 p. 4 (item 24).
35. 6.93 MJ a dipole at 7 TeV. JINST Table 3.4: "Stored energy (both apertures) at nominal field 6.93 MJ".
36. Detection: the voltages of the two apertures compared (JINST: "continuously compares the voltages of the two apertures"); the same signal starts the energy extraction (VERWEIJ08: "At the same time the detector triggers the opening of the two extraction systems, and switches off the power converter"); 100 mV for 10 ms; 200 mV since LS2. VERWEIJ08 p. 2: "As soon as the differential voltage U1-U2 reaches the threshold voltage of 100 mV for longer than 10 ms"; IPAC22: "using 200 mV quench detection thresholds (instead of 100 mV)". The text's "since 2021" is the post-LS2 commissioning of 2021 that IPAC22 reports.
37. Heaters, about 25 ms; the heat spread. JINST §6.4.1: "heated up and spread the quench rapidly. This, in turn, decreases the energy density, and hence the maximum temperature in the quenching coils"; VERWEIJ08 p. 3: "About 25 ms later … the transition to the normal state of a large part of the cable".

## protection

38. 154 dipoles in series, about 1.1 GJ. VERWEIJ08 p. 1: "eight independent and symmetric circuits, each containing 154 dipoles … total stored energy up to 1.1 GJ".
39. The diode, kept cold, starts to conduct at about 6 V; it does so after the heaters have made the coil resistive. JINST §6.4.5: "A special diffused diode was developed with a cold turn-on voltage of about 6 V"; VERWEIJ08 p. 3: "As soon as the voltage over the entire magnet … reaches the diode turn-on voltage of about 6 V, the diode starts to conduct, and the current in the quenching magnet commutes into the diode". (Once conducting it warms and its voltage falls: JINST.)
40. Extraction, about 100 s. JINST §6.4.3: "a time constant of 104 s"; VERWEIJ08: "about 95 s"; extraction "placed on either side of the arc cryostat" (JINST §6.2). The diagram shows one resistor.
41. (Not in the text since the review: a fact without context in the body.) 19 September 2008, sector 3-4. PR08: "a faulty electrical connection between two of the accelerator's magnets"; ROSSI09 p. 4: "53 magnets, 39 dipoles and 14 quadrupoles, were removed from the tunnel".

## what-limits

42. Energy ∝ field × radius (item 5); the tunnel fixes the radius. CAS24 p. 2: "Aiming for a proton beam energy of 7 TeV in a tunnel with 22 km of arcs, requires a magnetic bending field in excess of 8 T. … pushed the existing NbTi superconductor technology to its limits".
43. 9 T for about 7.5 TeV. DR2 §2.5: "ultimate beam energy of 7.54 TeV, corresponding to a dipole field of 9 T"; item 5's rule gives 7.57 TeV, so the text says "about 7.5".
44. 120 km with ordinary magnets. PULL: "the accelerator would have to be 120 kilometres long to reach the same energy".

## stronger-field

45. HE-LHC: 16 T Nb3Sn, 13.5 TeV a beam, near 27 TeV. HELHC p. 1128: "a target beam energy of 13.5 TeV … FCC-class 16 T dipole magnets"; p. 1129: "a collision energy above 27 TeV"; p. 1130: "rely on Nb3Sn".
46. FCC-hh: 14 T Nb3Sn, 90.7 km, 85 TeV; a later stage after an e+e- collider in the same tunnel (FCCFS: "electron-positron Higgs and electroweak factory as a possible first stage"); not approved (a proposal of a feasibility study). FCCFS p. 27: "14 Tesla Nb3Sn magnets which provide for a collision centre-of-mass energy of 85 TeV"; Table 3: "Circumference [km] 90.7".
47. HL-LHC at a design 7 TeV a beam. CAS24 p. 1: "The HL-LHC upgrade still aims for operation at the nominal beam energy of 7 TeV."
48. Stopped 29 June 2026; restart 2030. ACCREP: "the LHC has now entered LS3"; LHCC26: "LS3 start … LHC: 29.06.2026"; SCHED: "The start-up of the High-Luminosity LHC (Run 4) is now planned for June 2030."

## What is drawn from a source, and what is the model's own

From the sources, to scale: the vacuum vessel (914 mm outside, 12 mm wall), the cold mass (570 mm), the distance
between the apertures (194 mm), the coil (56 mm inside, 118.6 mm outside, WYSS99), the cold bore (50/53 mm), the beam
screen (46.5 mm across its round sides, 36.9 mm across its flats, DR2 Table 2.2, bare), the number of turns, the
cables and the strand (count, size, filaments), the half cell, the bending radius, the ring's 26.7 km and its
528 m straight sections, the forces' sizes and directions.

The model's own (from the dipole core, close to the Design Report's figure, not measured from a drawing): the yoke's
outer diameter (550 mm; the sources give only the shell's 570 mm), the thermal shield's radius and thickness, the
collars' stadium outline, the heat exchanger tube's place and size, the blocks' angles, the walls of the beam screen
(1 mm) and its gap to the cold bore. Left out: the bus-bars, the support posts, the insulation's layers, the yoke's
other holes, the beam screen's cooling tubes, the correctors at the magnet ends.

Also the model's: the field lines (item 16); the cos θ bars (the shape of the ideal, not a calculation); the force
arrows' lengths (their direction follows the two components, 1.8 and 0.81); the quench's start and speed; the
cryostats' lengths and the joins between them in the arc (the half cell is the source's); the ring drawn as a rounded
octagon with 154 dipoles spread evenly on each arc and drawn about a hundred times wider than they are (57 m
against 0.57 m), on a darker band for the rest of the arc's cryostat; the FCC ring as a circle
beside the LHC (its real shape and place differ); the cable's twist length (about 110 mm) and the strand's filaments
spread evenly (the real strand groups them); the proton's circle in the-push; the circuit diagram (six magnets, one
resistor); the speeds of everything that moves; the look of the cut (its faces unlit, each part a fixed grey, the yoke
darkest, with a pool of light on the cold mass drawn in). The text says so where it matters to the reader.

## Not claimed

The text gives no beam size, no number of bunches, no NbTi mass (LEBRUN04's 1200 t is NbTi in its copper), no
figure for how much field NbTi gains from 4.2 K to 1.9 K, and no operating energy for HL-LHC beyond its design value.
