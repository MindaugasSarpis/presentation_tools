# Three Scienced explainers: storyboards

The owner, 14 Dec 2026: "I want pet scan, timepix, bubble chamber (extended and with text) pushed to scienced
as v1". Scienced-native: each is a Scienced **draft** (`GUIDE.md`, the guide Scienced serves at
`/api/v1/explainers/guide`), compiled by Scienced into its palette and lighting, published public as v1
through the upload API.

Extended means 12–16 steps each: mechanism first, then the instrument, then history and uses. The text
(step bodies, facts, labels) follows `GUIDE.md`'s Writing rules and uses only facts in `<slug>/facts.md`.

Colour meanings hold for the whole explainer (at most three accents, from the palette):

| explainer | cobalt | vermilion | sky / other |
|---|---|---|---|
| pet-scan | the 511 keV photons (gamma rays) and lines of response | the tracer: positron, the hot spot | sky: the patient's tissue / body |
| timepix | the charge drifting to the pixels (holes, in the sensor the model draws) | the particle crossing the sensor | brass: bump bonds; copper: the readout |
| bubble-chamber | negative tracks | positive tracks | sky: the superheated liquid; copper: magnet coils |

## pet-scan: "How a PET scanner sees where cells burn sugar"

1. **overview**: a PET/CT scanner (gantry ring, bed, patient lying on it), three-quarter view.
2. **the-tracer**: a dose of FDG (sugar carrying a radioactive fluorine atom): a syringe, a small vermilion
   glow in a few organs (brain, heart, a tumour) inside a glass patient.
3. **a-positron**: close inset (floating, big scale): a nucleus emits a positron (vermilion bead) that travels
   about a millimetre (a short wiggly path).
4. **annihilation**: the positron meets an electron; two photons fly apart back to back (cobalt arrows).
   Motion: the two photons travel outward in opposite directions.
5. **the-ring**: the detector ring seen from the front: blocks of scintillator crystals around the patient
   (a ring of many small boxes), the two photons striking two crystals on opposite sides.
6. **a-crystal**: inset of one detector block: crystal array, light (glow) in the hit crystal, the
   photodetector behind it (SiPM/PMT).
7. **coincidence**: two hits within a few nanoseconds count as one event; the line between them (line of
   response, a thin cobalt tube through the body).
8. **many-lines**: many lines of response crossing at the hot spot (a fan of tubes through the tumour).
9. **reconstruction**: the image rebuilt from the lines: a slice of the patient (a flat panel) with the hot
   spot lit.
10. **time-of-flight**: the arrival-time difference places the event along the line (a short highlighted
    segment on one line).
11. **pet-ct**: the CT part (a second, thinner ring in front) adds anatomy; fused image.
12. **cern-1977**: history: CERN 1977, the first PET image at CERN, of a mouse (a small mouse model and a
    small early detector: two flat planes facing each other).
13. **today**: the clinic: PET/CT in oncology, TIME 2000, Siemens 2001 (facts); the whole scanner again.

## timepix: "How a Timepix chip sees single particles"

As built: library unit `packages/visuals/timepix-chip` (its `PLAN.md`), 15 steps; the storyboard below is the
14 Dec plan it started from.

1. **overview**: a Timepix module on a board (the chip, about 14 mm across, scaled up to ~2 m), three-quarter.
2. **two-layers**: exploded view: the sensor layer (silicon) above, the readout chip below, bump bonds between.
3. **pixels**: the pixel matrix: 256 × 256 pixels of 55 micrometres (show a patch of pixels as small tiles).
4. **a-particle-crosses**: a charged particle (vermilion arrow) passes through the sensor.
5. **charge-drifts**: the particle frees electron–hole pairs along its path; a bias voltage drifts the charge
   to the pixels (cobalt beads moving down). Motion: drift.
6. **bump-bonds**: each pixel connects through its own bump bond (brass spheres) to its own electronics.
7. **one-pixel**: inset of one pixel's electronics: amplifier, threshold, counter (simple blocks).
8. **time-over-threshold**: the pulse height measured as time over threshold (a pulse shape as a tube,
   threshold line); energy.
9. **time-of-arrival**: Timepix3 marks each hit's arrival time (clock ticks); data-driven readout.
10. **tracks**: what the chip sees: a frame of pixel hits: a straight muon line, a curly electron, a round
    alpha blob (lit pixels on the matrix).
11. **medipix-family**: from particle physics to X-ray imaging and back: Medipix, Timepix 2006 (facts).
12. **in-space**: on the ISS and Artemis (a small capsule model with the detector inside).
13. **lhcb-velopix**: back to high-energy physics: LHCb's VELO reads out with VeloPix, based on Timepix3.
14. **today**: the module again, with the uses named.

## bubble-chamber: "How a bubble chamber photographs particles"

1. **overview**: a large bubble chamber: a steel vessel with windows, magnet coils around it, cameras on
   top, the beam pipe entering.
2. **superheated**: the liquid (liquid hydrogen, sky, glass vessel) is held just above its boiling point under
   pressure.
3. **expansion**: a piston drops the pressure just before the beam arrives. Motion: the piston moves.
4. **the-beam**: beam particles enter (a row of thin tracks).
5. **bubbles**: a charged particle ionises the liquid; tiny bubbles grow along its path (a track of small
   spheres). Motion: bubbles swell.
6. **flash-and-photo**: a flash lights the chamber and several cameras photograph it from different angles
   (3D reconstruction).
7. **recompress**: the piston recompresses; the bubbles collapse; ready for the next pulse (the cycle).
8. **magnetic-field**: the magnet bends the tracks: positive one way, negative the other (vermilion and cobalt
   curves).
9. **momentum**: the radius of curvature gives the momentum; a low-energy electron spirals (a spiral tube).
10. **neutral-vees**: a neutral particle leaves no track but decays into a V of two charged tracks.
11. **an-event**: a full event picture: an interaction vertex with several tracks.
12. **gargamelle**: Gargamelle (heavy liquid, CERN) and the weak neutral currents, 1973 (facts).
13. **bebc-and-the-end**: BEBC; why bubble chambers gave way to electronic detectors (no trigger, slow).
14. **legacy**: Glaser 1952, Nobel 1960; what the photographs taught (facts).
