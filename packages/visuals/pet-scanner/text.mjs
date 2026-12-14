// The explainer's words: title, summary, the steps' titles, bodies, labels and facts, and the sources.
// Every figure is from body/facts.md (the numbers in each comment are the facts' there), or is a property
// of this model and said to be ("this model", "here"). Scienced's writing rules: ../GUIDE.md, "Writing".

export const TITLE = 'How a PET scanner builds a picture from pairs of photons';
export const SUMMARY = 'A sugar that carries radioactive fluorine collects where cells use the most glucose. Each decay ends in two photons flying apart. A ring of crystals catches both and draws a line through the place they came from, and from many such lines a computer rebuilds a slice of the body.';

const L = (anchor, text) => ({ anchor, text });
const F = (label, value) => ({ label, value });

export const STEPS = [
  {
    id: 'overview',
    title: 'A camera for a tracer inside the body',
    // 1
    body: 'Positron emission tomography, PET, shows how organs and tissues are working rather than what they look like. A small amount of a radioactive tracer is injected, and the scanner records where in the body it goes.\n\nThe patient lies on a bed that slides into the gantry. Under the gantry\'s cover, round the opening, sits a ring of detectors. Most of this explainer takes place inside that ring.',
    labels: [L('label_housing', 'Gantry'), L('label_solid_torso', 'Patient'), L('label_bed_top', 'Bed')],
    facts: [],
  },
  {
    id: 'the-tracer',
    title: 'A sugar that carries fluorine-18',
    // 2, 3, 4
    body: 'The most common tracer is FDG, a molecule similar to glucose that carries an atom of radioactive fluorine-18. Cancer cells are more metabolically active and may absorb glucose at a higher rate, so a tumour can take up more of the tracer than the tissue round it and show as a hot spot.\n\nFluorine-18 is made in a cyclotron, by firing protons at water enriched in oxygen-18. Half of it has decayed after about 110 minutes, so the tracer is made shortly before it is used.',
    labels: [L('label_syringe_dose', 'Tracer dose'), L('label_hot_tumour', 'Tumour')],
    facts: [F('Tracer', 'FDG, with fluorine-18'), F('Half-life of fluorine-18', '≈ 110 minutes'), F('Made by', 'protons on oxygen-18 water')],
  },
  {
    id: 'a-positron',
    title: 'A positron, and a very short path',
    // 5, 6
    body: 'When a fluorine-18 nucleus decays it emits a positron: a particle with the mass of an electron and the opposite charge.\n\nThe positron travels only a short way through the tissue. For fluorine-18 the distance is typically less than 0.5 mm; the path here is drawn far larger than life. At its end the positron meets an electron and the two annihilate: both particles are gone, and their energy leaves as photons.',
    labels: [L('label_nucleon_0', 'Fluorine-18 nucleus'), L('label_positron', 'Positron'), L('label_track', 'Under half a millimetre'), L('label_electron', 'Electron'), L('label_tissue', 'Tissue')],
    facts: [F('Positron range, fluorine-18', '< 0.5 mm'), F('Other isotopes', 'up to several mm')],
  },
  {
    id: 'annihilation',
    title: 'Two photons, back to back',
    // 7, 16
    body: 'The annihilation gives two photons of 511 keV each, flying apart in opposite directions. They leave the patient and cross the scanner: here from the tumour to two crystals on opposite sides of the detector ring, which flash as the photons stop in them.\n\nThe two are not exactly 180° apart. The angle spreads by about 0.2°, which blurs the image by about 1.8 mm in a ring 80 cm across. The photons are drawn as slow blue pulses; real ones cover about 30 cm in a nanosecond.',
    labels: [L('label_ring_tumour', 'Tumour'), L('label_photon_a', 'Photon'), L('label_photon_b', 'Photon'), L('label_ring_hero', 'Hit crystal'), L('label_ring_far', 'Hit crystal')],
    facts: [F('Energy of each photon', '511 keV'), F('Angle between them', '180°, spread ≈ 0.2°'), F('Blur from that spread', '≈ 1.8 mm in an 80 cm ring')],
  },
  {
    id: 'the-ring',
    title: 'The detector ring',
    // 9, 20; the model's own counts
    body: 'The ring is built of flat detector modules standing side by side round the opening. This model has 48 modules and 6,720 scintillator crystals, their faces 82 cm apart across the ring, and it covers 15 cm of the body. Clinical scanners have rings 80–90 cm across that cover 15–30 cm, with smaller crystals and more of them: about 35,000 detector elements.\n\nThe patient is drawn cut at the plane of the ring, so the slice the ring looks at shows as a face with the tumour on it.',
    labels: [L('label_ring', 'Detector ring'), L('label_ring_module', 'Module'), L('label_ring_patient', 'Patient')],
    facts: [F('Modules in this model', '48'), F('Crystals in this model', '6,720'), F('Ring diameter, clinical', '80–90 cm'), F('Detector elements, clinical', '≈ 35,000')],
  },
  {
    id: 'a-module',
    title: 'One module',
    // 8; the model's own layout
    body: 'Taken out of the ring, one module shows its layers. In front, facing the patient, stand the scintillator crystals, in four blocks of 7 × 5. Behind each block lies a board of photodetectors, in this model one under each crystal, and behind the boards a plate that carries them.\n\nThis pair is the basic unit of almost every PET scanner: a dense crystal that stops a photon and gives off light, coupled to a detector that turns the light into an electrical pulse.',
    labels: [L('label_mod_block', 'Crystal block'), L('label_mod_board', 'Photodetector board'), L('label_mod_carrier', 'Carrier plate')],
    facts: [F('Blocks in a module', '4'), F('Crystals in a block', '7 × 5'), F('Crystals in a module', '140')],
  },
  {
    id: 'crystals',
    title: 'Scintillator crystals',
    // 8, 9, 10
    body: 'A scintillator gives off a short flash of visible light when it stops a photon. For photons of 511 keV the crystals are dense, narrow and deep. In this model each is 5.8 mm square and 24 mm deep, on a pitch of 7 mm; clinical scanners use crystals 3–4 mm on a side and 15–25 mm deep.\n\nThe usual materials are LSO and LYSO, which contain lutetium, and BGO, bismuth germanate.',
    labels: [L('label_blk_crystal', 'Scintillator crystal'), L('label_blk_sipm', 'Photodetectors')],
    facts: [F('Crystal in this model', '5.8 × 5.8 × 24 mm'), F('Clinical crystal, width', '3–4 mm'), F('Clinical crystal, depth', '15–25 mm'), F('Materials', 'LSO, LYSO, BGO')],
  },
  {
    id: 'photodetector',
    title: 'From a photon to a pulse',
    // 8, 9, 10, 11
    body: 'A 511 keV photon enters a crystal and stops in it. The crystal answers with a flash of visible light, which travels through the clear bar to the photodetector at its back. The photodetector turns the light into an electrical pulse, and the pulse leaves along the board.\n\nIn most current scanners the photodetector is a silicon photomultiplier, SiPM; older systems use photomultiplier tubes. In LSO and LYSO the light fades in about 40 ns, in BGO in about 300 ns. The faster crystal times the hit better.',
    labels: [L('label_sig_photon', 'Photon'), L('label_sig_light', 'Flash of light'), L('label_sig_sipm', 'Silicon photomultiplier'), L('label_sig_pulse', 'Electrical pulse')],
    facts: [F('Light fades, LSO and LYSO', '≈ 40 ns'), F('Light fades, BGO', '≈ 300 ns'), F('Photodetector', 'SiPM; earlier, PMT')],
  },
  {
    id: 'coincidence',
    title: 'Two hits at once make a line',
    // 12, 14
    body: 'The scanner sees neither the tracer nor the decay, only pulses from crystals. When two crystals report a hit at nearly the same time, within about ±2 ns in clinical imaging, the two hits are taken as the two photons of one decay.\n\nThat decay happened somewhere on the straight line between the two crystals: the line of response. From here on the patient is left out, and the dark screen in the ring shows only what the scanner has recorded.',
    labels: [L('label_hit_b', 'First hit'), L('label_hit_a', 'Second hit'), L('label_lor', 'Line of response')],
    facts: [F('Coincidence window, clinical', '≈ ±2 ns')],
  },
  {
    id: 'many-lines',
    title: 'Many lines',
    // 13, 14; the model's own count
    body: 'One line says little: the decay could be anywhere along it. But every decay adds a line, and lines from the same place cross there. Drawn one over another, the lines are densest where the tracer is. A bright spot grows at the tumour, in a faint haze from the rest of the body.\n\nHere 6,000 lines make the picture; a scan collects on the order of 10 to 100 million decays. The counts on all the lines are kept in a table called a sinogram, because a single point traces a sine curve in it.',
    labels: [L('label_lines', 'Lines of response'), L('label_hot', 'Hot spot')],
    facts: [F('Lines drawn here', '6,000'), F('Decays collected in a scan', '10–100 million')],
  },
  {
    id: 'reconstruction',
    title: 'From the lines to a slice',
    // 15, 19; the model's own reconstruction
    body: 'The plain sum of the lines is blurred, because each line spreads its decay along its whole length. Reconstruction removes that blur. Filtered back-projection is the most common analytic method; OSEM, an iterative method, is the most widely used in practice.\n\nThe picture changes between the plain sum and a filtered back-projection of four million simulated pairs from the same tracer. The hot spot shrinks to the tumour\'s size and the outline of the body shows. Modern clinical scanners resolve 3–5 mm.',
    labels: [L('label_recon', 'Reconstructed slice'), L('label_recon_hot', 'Hot spot'), L('label_recon_body', 'Body')],
    facts: [F('Analytic method', 'filtered back-projection'), F('Most used in practice', 'OSEM, iterative'), F('Resolution, clinical', '3–5 mm'), F('Pairs in this slice', '4 million, simulated')],
  },
  {
    id: 'time-of-flight',
    title: 'Time of flight',
    // 16, 17, 18
    body: 'The two photons of a pair leave together, and the one with less far to go arrives first. Light covers about 30 cm in a nanosecond, so each centimetre the decay lies from the middle of the line changes the difference in arrival times by about 67 picoseconds.\n\nScanners with silicon photomultipliers time a pair to 215–250 ps. At 214 ps the decay is placed within about 3.2 cm, the bright stretch here, instead of anywhere on the line. The image still needs reconstruction, but each pair says more.',
    labels: [L('label_hit_b', 'Earlier hit'), L('label_hit_a', 'Later hit'), L('label_tof', 'Likely origin'), L('label_lor', 'Line of response')],
    facts: [F('Light travels', '≈ 30 cm per nanosecond'), F('Per centimetre off the middle', '≈ 67 ps'), F('Timing, SiPM scanners', '215–250 ps'), F('Placed within, at 214 ps', '≈ 3.2 cm')],
  },
  {
    id: 'pet-ct',
    title: 'PET and CT in one scanner',
    // 22, 23
    body: 'PET shows where the tracer is, not the anatomy round it. A PET/CT scanner has a CT ring on the same axis, with an X-ray tube that circles the patient, and the bed carries the patient through both.\n\nThe CT image gives the anatomy on which the PET image is laid. A map of how strongly the body absorbs 511 keV photons can be made from it too, and is used to correct the PET data. A whole-body PET/CT gives an effective dose of about 22.7 mSv, as much as about 7.6 years of natural background.',
    labels: [L('label_ct_ring', 'CT ring'), L('label_ct_tube', 'X-ray tube'), L('label_ring', 'PET ring'), L('label_panel_frame', 'Fused image'), L('label_pallet_out', 'Bed')],
    facts: [F('Dose, whole-body PET/CT', '≈ 22.7 mSv'), F('Equal to natural background of', '≈ 7.6 years')],
  },
  {
    id: 'cern-1977',
    title: 'CERN, 1977: a mouse',
    // 24, 25
    body: 'In early summer 1977 at CERN, Alan Jeavons and David Townsend made a PET image of a mouse that the radiobiologist Marilena Bianchi had injected with a tracer. Jeavons had developed the detector, based on a high-density avalanche chamber; Townsend wrote the software that reconstructed the image. The model shows the principle only: two detector planes, and a line of response between them.\n\nPET was not invented at CERN, but in CERN\'s own words this work made a major contribution to its development.',
    labels: [L('label_plane_a', 'Detector plane'), L('label_plane_b', 'Detector plane'), L('label_mouse', 'Mouse'), L('label_mouse_lor', 'Line of response')],
    facts: [F('First PET image at CERN', 'early summer 1977'), F('Shown at a conference', 'October 1977')],
  },
  {
    id: 'today',
    title: 'From the mouse to the whole body',
    // 21, 26, 27
    body: 'Townsend later saw the value of joining PET with CT. His team at the University of Pittsburgh developed the PET/CT scanner with Ronald Nutt of CTI PET Systems and showed the first clinical images in 1998; the first commercial one was installed in Pittsburgh by mid-2001.\n\nThe newest scanners surround the whole body. uEXPLORER, in use since August 2018, is 194 cm long and has 564,480 crystals read by silicon photomultipliers. It works as the ring shown here does: pairs of photons, pairs of hits, lines, and a picture rebuilt from the lines.',
    labels: [L('label_housing', 'PET/CT scanner'), L('label_solid_torso', 'Patient')],
    facts: [F('First clinical PET/CT images', '1998'), F('First commercial PET/CT', 'by mid-2001'), F('uEXPLORER, length', '194 cm'), F('uEXPLORER, crystals', '564,480')],
  },
];

// The pages the facts were checked against (body/facts.md, checked 2026-12-14).
export const SOURCES = [
  { title: 'RadiologyInfo.org: PET/CT', url: 'https://www.radiologyinfo.org/en/info/pet' },
  { title: 'RadiologyInfo.org: Radiation Dose from X-Ray and CT Exams', url: 'https://www.radiologyinfo.org/en/info/safety-xray' },
  { title: 'NIBIB (NIH): Nuclear Medicine', url: 'https://www.nibib.nih.gov/science-education/science-topics/nuclear-medicine' },
  { title: 'IAEA (2012): Cyclotron Produced Radionuclides: Guidance on Facility Design and Production of [18F]FDG', url: 'https://www-pub.iaea.org/MTCD/Publications/PDF/Pub1515_Web.pdf' },
  { title: 'Berg and Cherry: Innovations in instrumentation for positron emission tomography', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/' },
  { title: 'Scanner design considerations for long axial field-of-view PET systems', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7680401/' },
  { title: 'Advances in Detector Instrumentation for PET', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9364348/' },
  { title: 'Image reconstruction for PET/CT scanners: past achievements and future challenges', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3039307/' },
  { title: 'Jones and Townsend: History and future technical innovation in positron emission tomography', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5374360/' },
  { title: 'CERN: Forty years since the first PET image at CERN', url: 'https://itt.cern/forty-years-since-the-first-pet-image-at-cern/' },
  { title: 'CERN Courier: PET and CT: a perfect fit', url: 'https://cerncourier.com/a/pet-and-ct-a-perfect-fit/' },
  { title: 'Siemens Healthineers: 25 years of PET/CT', url: 'https://www.siemens-healthineers.com/en-uk/molecular-imaging/news/pet-ct-25-anniversary' },
];
