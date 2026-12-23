# colour-xray

## 1.0.0 (23 Dec 2026), not published

- New unit, kind `scienced`: colour (spectral, photon-counting) X-ray imaging, 13 steps, from the core unit `spectral-xray`. An ordinary X-ray picture as a shadow; the tube's spectrum; an energy-integrating detector; NIST's attenuation curves for soft tissue and bone; iodine's and gadolinium's K edges; the K shell of an iodine atom; counting pixels (refers to the Timepix explainer for the pixel); thresholds and counters; four energy-range pictures; soft-tissue, bone and iodine maps; the colours as a choice; MARS's first scan of a person (July 2018); what is cleared (photon-counting CT since 2021, MARS's extremity scanner on 13 March 2026) and what is still research (several contrast agents by their edges).
- Isolated objects on the model's own black backdrop (`scienced.stage`, `ground: none`); each flat piece stands on a board sized for a phone (390 × 243.75 units), with a dark plate behind it so that nothing vanishes on a cream page.
- The hand: Blender Studio's Human Base Meshes v1.4.1 (CC0) for the skin, NIH 3D 3DPX-016808 (CC BY 4.0, a CT segmentation by "My Segmenter") for the bones, fitted together by `bake/hand.py` (Blender 4.5.14). The segmentation has no lunate; the bake models one. `lib/hand.mesh` and `lib/hand.json` are committed.
- The pictures are computed, not taken: `bake/xray.py` runs NIST's attenuation coefficients (`bake/nist.py` → `data/nist-xcom.csv`, from saved NIST pages with pinned sha256) through the hand's skin, bones and drawn arteries for a Kramers spectrum at 120 kV with 2.5 mm aluminium, Poisson counts of 100 000 photons a 1 mm pixel, four ranges (20, 33, 50, 70 keV), and a Poisson fit of three materials in each pixel. Deterministic (seed 1973); the pictures are committed.
- `facts.md` quotes the source for each claim, lists what the model does not claim and which choices are its own, and records the corrections made after a second reader's check (23 Dec 2026): MARS began on Medipix2; the curves are attenuation; the clearance lists CT images, not colour maps; the third material needs an edge or an extra assumption; Roessl and Proksa 2007 beside Alvarez and Macovski 1976.
- Labels read correctly in capitals (Scienced's viewers uppercase them): units in fact values, not in labels.
- Deterministic: two builds give the same bytes (glb sha256 f732b5a8…, 1 084 540 B).

### Open

- Not published. The owner looks at the preview first; publishing, the library merge and the tag are Home's.
- The web viewer's caption covers the lower fifth of the frame on desktop; the layouts are full-frame for the phone.
- For outreach_talks' `research/facts.jsonl` (not edited here): `gave-medipix-mars-2018` should say July 2018 (announced 9 July); `ktbest-mars-fda-2026` should cite the FDA record (K252249, 13 March 2026).
