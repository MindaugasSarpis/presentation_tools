// The explainer's words: title, summary, the steps' titles, bodies, labels and facts, and the sources.
// Every figure is from facts.md (the numbers in each comment are the facts' there), or is a property of
// this model and said to be ("here", "this model"). Scienced's writing rules: scienced/GUIDE.md, "Writing".
// Labels are drawn in capitals, so they spell units out.

export const TITLE = 'How a Timepix chip sees single particles';
export const SUMMARY = 'A Timepix detector is a camera for single particles: a silicon sensor bump-bonded to a readout chip whose 65,536 pixels each measure the charge a particle leaves or the time it arrived. Chips of this family, developed at CERN, measure radiation in space, sort X-ray colours and read out LHCb\'s vertex detector.';

const L = (anchor, text) => ({ anchor, text });
const F = (label, value) => ({ label, value });

export const STEPS = [
  {
    id: 'overview',
    title: 'A camera for single particles',
    // 6, 8, 9
    body: 'Timepix is a pixel chip developed at CERN by the Medipix collaborations. It sees single particles: each of its 65,536 pixels can count hits, measure the charge a particle leaves, or record when the particle arrived.\n\nThe model shows a Timepix module greatly enlarged: a thin silicon sensor on top of the readout chip, wire bonds from the chip to the board, and a connector that carries the data away. The sensitive area is about 14 millimetres square.',
    labels: [L('label_sensor', 'Sensor'), L('label_chip', 'Readout chip'), L('label_bonds', 'Wire bonds'), L('label_connector', 'Connector'), L('label_dim14', '14 millimetres')],
    facts: [F('Pixels', '256 × 256'), F('Pixel size', '55 µm'), F('Sensitive area', '≈ 14 × 14 mm')],
  },
  {
    id: 'two-layers',
    title: 'Two layers, joined pixel by pixel',
    // 1
    body: 'A Timepix detector is a hybrid pixel detector. A sensor layer, usually silicon, turns a passing particle into electric charge; a separate readout chip underneath, the Timepix chip itself, measures that charge.\n\nThe two layers are made separately and then joined pixel by pixel: each sensor pixel sits on its own readout pixel and is connected to it by a tiny bump bond. Here the sensor is lifted off the readout chip, and each dot on the chip is one bump bond.',
    labels: [L('label_sensor_up', 'Sensor'), L('label_chip_matrix', 'Readout chip'), L('label_bumps', 'Bump bonds')],
    facts: [],
  },
  {
    id: 'pixels',
    title: '65,536 pixels of 55 micrometres',
    // 6
    body: 'The readout chip is a grid of 256 by 256 pixels, each 55 micrometres across. Every pixel has its own electronics, so all 65,536 of them can register a particle at the same time and independently of one another.\n\nWith the sensor lifted away, each square is one readout pixel, and the bead at its centre is the bump bond that connects it to the sensor pixel above.',
    labels: [L('label_matrix', '256 × 256 pixels'), L('label_px55', '55 micrometres'), L('label_bump_one', 'Bump bond')],
    facts: [F('Pixels', '65,536'), F('Pitch', '55 µm')],
  },
  {
    id: 'a-particle-crosses',
    title: 'A charged particle crosses the sensor',
    // 3, 4
    body: 'A fast charged particle, such as a cosmic muon, crosses the sensor and goes on through the chip beneath it. On its way through the silicon it knocks electrons out of the atoms and leaves positively charged holes behind. The module is drawn cut open here, and a few pixels of the sensor are drawn clear, to show the inside.\n\nIn silicon, freeing one electron–hole pair takes 3.65 electronvolts. A fast particle crossing 300 micrometres of silicon most often frees about 23,000 electrons: a tiny charge, but enough for the pixel electronics to measure.',
    labels: [L('label_particle', 'Charged particle'), L('label_cut_sensor', 'Sensor'), L('label_cut_chip', 'Readout chip'), L('label_300', '300 micrometres')],
    facts: [F('Energy per pair', '3.65 eV'), F('Most probable charge in 300 µm', '≈ 23,000 electrons')],
  },
  {
    id: 'charge-drifts',
    title: 'The charge drifts to the pixels',
    // 1, 3, 4, 27: the chip collects either kind of charge; p-type pixels in n-type silicon under a reverse bias collect the holes
    body: 'A bias voltage across the sensor pulls the two kinds of charge apart. The chip can collect either kind, depending on the sensor. In a sensor with p-type pixels in n-type silicon, as drawn here, the holes drift down to the pixels and the electrons up to the contact on the sensor\'s back.\n\nThe charge arrives at the pixels directly beneath the particle\'s path, so the pixels that are hit trace where the particle went. The sensor in this model is 300 micrometres thick.',
    labels: [L('label_holes', 'Holes'), L('label_electrons', 'Electrons'), L('label_back', 'Back contact'), L('label_hit', 'Hit pixel')],
    facts: [F('Sensor in this model', '300 µm of silicon'), F('Collects', 'electrons or holes')],
  },
  {
    id: 'bump-bonds',
    title: 'One bump bond per pixel',
    // 2, 3, 5
    body: 'Each sensor pixel passes its charge through its own bump bond, a tiny ball of metal, into the readout pixel below. On a Medipix3 chip the bumps are 30 micrometres across.\n\nBecause every pixel has its own connection and its own electronics, each one amplifies and tests its own charge, independently of its neighbours. Pixels that are not hit stay silent.',
    labels: [L('label_spx', 'Sensor pixel'), L('label_bump', 'Bump bond'), L('label_rpx', 'Readout pixel')],
    facts: [F('Bump size (Medipix3)', '30 µm')],
  },
  {
    id: 'one-pixel',
    title: 'Inside one pixel',
    // 5, 8
    body: 'Every readout pixel holds a small circuit of its own, drawn here as a diagram on one pixel greatly enlarged. An amplifier turns the charge into a voltage pulse, and a comparator checks the pulse against a threshold set for that pixel. The noise is below about 100 electrons, so a signal above about 500 electrons is recognised cleanly.\n\nWhat the counter does next depends on the mode: count hits, measure how much charge arrived, or record when it arrived.',
    labels: [L('label_px_bump', 'Bump bond'), L('label_px_amp', 'Amplifier'), L('label_px_thr', 'Threshold'), L('label_px_comp', 'Comparator'), L('label_px_counter', 'Counter')],
    facts: [F('Noise', '< 100 electrons'), F('Threshold', '≈ 500 electrons')],
  },
  {
    id: 'time-over-threshold',
    title: 'Charge from time over threshold',
    // 8
    body: 'To measure the charge, the pixel counts clock ticks for as long as its pulse stays above the threshold. A larger charge makes a taller pulse that stays above the threshold longer, so this count, the time over threshold, measures the energy the particle left in that pixel.\n\nThe smaller pulse beside it crosses the threshold only briefly and gives a smaller count.',
    labels: [L('label_g_pulse_bead', 'Pulse'), L('label_g_thr', 'Threshold'), L('label_g_tot_big', 'Time over threshold'), L('label_g_small', 'Smaller charge'), L('label_g_clock', 'Clock')],
    facts: [],
  },
  {
    id: 'time-of-arrival',
    title: 'When each hit arrived',
    // 8, 9, 10
    body: 'The pixel can also record the moment its pulse first crosses the threshold: the time of arrival. Timepix3 keeps both numbers for every hit, with time stamps in steps of 1.56 nanoseconds.\n\nTimepix3 needs no trigger. Each hit leaves the chip at once as a packet holding its pixel address, its time and its charge, up to 40 million hits per square centimetre per second.',
    labels: [L('label_toa_mark', 'Arrival time'), L('label_g_clock', 'Clock'), L('label_px_counter', 'Counter'), L('label_packet', 'Hit data')],
    facts: [F('Time step (Timepix3)', '1.56 ns'), F('Hit rate', 'up to 40 million / cm² / s')],
  },
  {
    id: 'tracks',
    title: 'What the hit pixels show',
    // 12, 13
    body: 'Together, the hit pixels draw the particle\'s track. An X-ray photon lights only a few pixels, an electron leaves a curly track, a cosmic muon a straight line, and an alpha particle a round blob of charge. Here each lit square is one pixel, drawn on the sensor\'s top above where it lies, brighter where more charge was measured.\n\nThe shape of the track and the energy measured in each pixel together tell which kind of radiation passed through.',
    labels: [L('label_trk_gamma', 'X-ray photon'), L('label_trk_electron', 'Electron'), L('label_trk_muon', 'Muon'), L('label_trk_alpha', 'Alpha particle')],
    facts: [],
  },
  {
    id: 'a-frame',
    title: 'A frame of hits',
    // 6, 7, 9, 25, 26
    body: 'The Medipix chips act as cameras: they take a picture of the particles that hit their pixels while an electronic shutter is open, and the picture is read out afterwards. Here the whole matrix of 65,536 pixels fills with the tracks of many particles during one exposure, each lit pixel brighter the more charge it measured, and is then cleared for the next.\n\nTimepix3 can also work frame by frame, but its main readout is driven by the data: every hit is sent off the chip as it happens.',
    labels: [L('label_frame', 'Frame of hits')],
    facts: [F('Pixels in a frame', '65,536')],
  },
  {
    id: 'medipix-family',
    title: 'A family of chips',
    // 6, 11, 14, 15, 16
    body: 'Timepix grew out of the Medipix chips, made to take the pixel detectors built for the LHC into other fields. Medipix1 arrived in 1997 with 64 by 64 pixels; Medipix2 counted X-ray photons on 256 by 256 pixels of 55 micrometres.\n\nTimepix, a modified Medipix2, followed in 2006. Timepix3 added data-driven readout, and Timepix4, from 2019, has 448 by 512 pixels and time stamps finer than 200 picoseconds.',
    labels: [L('label_fam_medipix1', 'Medipix1'), L('label_fam_medipix2', 'Medipix2'), L('label_fam_timepix', 'Timepix'), L('label_fam_timepix3', 'Timepix3'), L('label_fam_timepix4', 'Timepix4')],
    facts: [F('Medipix1', '1997'), F('Timepix', '2006'), F('Timepix4', '2019')],
  },
  {
    id: 'in-space',
    title: 'Measuring radiation in space',
    // 13, 17, 18, 19
    body: 'A Timepix chip measures the energy each particle leaves and shows the shape of its track, which tells kinds of radiation apart. Timepix detectors were first tested on the International Space Station in 2012, and one flew on Orion\'s first test flight in 2014.\n\nOn Artemis II, the first crewed flight to the Moon since 1972, launched in April 2026, six Timepix chips in NASA\'s HERA system measured the radiation inside the Orion capsule.',
    labels: [L('label_cap_nose', 'Orion capsule'), L('label_cap_det', 'Timepix detector'), L('label_ray_a', 'Cosmic radiation')],
    facts: [F('First on the ISS', '2012'), F('Chips on Artemis II', '6')],
  },
  {
    id: 'lhcb-velopix',
    title: 'Back to particle physics',
    // 23
    body: 'The chips also went back into particle physics. LHCb\'s upgraded vertex detector reads out its pixels with VeloPix, a chip based on Timepix3.\n\nIn this model the detector\'s pixel modules stand in two rows, one on either side of the beam line, and the tracks of two particles from a collision cross them. Each module a particle crosses records one point of its track.',
    labels: [L('label_velo_tile_r3', 'VeloPix modules'), L('label_velo_beam', 'Beam line'), L('label_velo_pv', 'Collision'), L('label_velo_track_0', 'Particle tracks')],
    facts: [],
  },
  {
    id: 'today',
    title: 'One chip, many uses',
    // 17, 19, 21, 22, 23
    body: 'Chips of one family have measured radiation on the space station and on the way round the Moon, read out the vertex detector of LHCb, and make colour X-ray images, in which each pixel sorts photons by energy so that materials in the body show as different colours.\n\nIn 2018 MARS Bioimaging made the first 3D colour X-ray scan of a human with a Medipix3 chip. ADVACAM, founded in Prague in 2013, grew out of the same work at CERN.',
    labels: [L('label_chip', 'Timepix'), L('label_fam_plinth', 'The chip family'), L('label_cap_cabin', 'Radiation in space'), L('label_velo_rail_r', 'LHCb vertex detector')],
    facts: [F('First colour X-ray of a human', '2018'), F('ADVACAM founded', '2013')],
  },
];

export const SOURCES = [
  { title: 'CERN Courier: Watch out for hybrid pixels', url: 'https://cerncourier.com/a/watch-out-for-hybrid-pixels/' },
  { title: 'Medipix Collaboration: Medipix1', url: 'https://medipix.web.cern.ch/medipix1' },
  { title: 'Medipix Collaboration: Medipix2 and Timepix', url: 'https://medipix.web.cern.ch/medipix2/' },
  { title: 'Medipix Collaboration: Medipix3 and Timepix3', url: 'https://medipix.web.cern.ch/medipix3' },
  { title: 'Medipix Collaboration: Medipix4 and Timepix4', url: 'https://medipix.web.cern.ch/medipix4' },
  { title: 'Medipix Collaboration: High-energy physics', url: 'https://medipix.web.cern.ch/high-energy-physics/' },
  { title: 'Particle Data Group: Particle detectors at accelerators (2024)', url: 'https://pdg.lbl.gov/2024/reviews/rpp2024-rev-particle-detectors-accel.pdf' },
  { title: 'CERN: CERN Timepix chips fly to the Moon', url: 'https://home.cern/cern-timepix-chips-fly-moon/' },
  { title: 'CERN ITT: NASA, CERN Timepix technology advances miniaturized radiation detection', url: 'https://itt.cern/nasa-cern-timepix-technology-advances-miniaturized-radiation-detection/' },
  { title: 'CERN ITT: First 3D colour X-ray of a human using CERN technology', url: 'https://itt.cern/first-3d-colour-x-ray-of-a-human-using-cern-technology/' },
  { title: 'ADVACAM: Company', url: 'https://advacam.com/company/' },
];
