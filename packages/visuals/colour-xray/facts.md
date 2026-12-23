# Colour X-ray imaging: verified facts

Checked 23 December 2026. Each quote is copied from the source named; "derived" means arithmetic on sourced numbers.
The steps' words in scene.yaml cite the items below by letter and number (A1a, D5, ...). The last three sections say
what the model does not claim, what it chose itself, and how its pictures are computed.

Short names: Flohr & Schmidt 2023 = T. Flohr and B. Schmidt, "Technical Basics and Clinical Benefits of Photon-Counting
CT", Invest. Radiol. 58 (2023) 441, doi:10.1097/RLI.0000000000000980. Tortora 2022 = M. Tortora et al., "Spectral
Photon-Counting Computed Tomography: A Review on Technical Principles and Clinical Applications", J. Imaging 8 (2022)
112, doi:10.3390/jimaging8040112. IAEA handbook = IAEA, Diagnostic Radiology Physics: A Handbook for Teachers and
Students (STI/PUB/1564, 2014). NIST = J. H. Hubbell and S. M. Seltzer, X-Ray Mass Attenuation Coefficients, NIST
Standard Reference Database 126 (data/nist-xcom.csv).

## A. Röntgen and ordinary X-ray pictures

**A1a. Discovery date.** Röntgen began the experiments that found X-rays on the evening of Friday 8 November 1895, in Würzburg. His paper is dated 28 December 1895.
- Value: 8 Nov 1895; publication 28 Dec 1895
- Source: German Patent and Trade Mark Office (DPMA), "A picture that changed the world", https://www.dpma.de/en/explore/milestones/inventions-that-made-history/roentgens-x-rays
- Quotes: "It all began on a late Friday evening in Würzburg, November 8, 1895"; "the groundbreaking publication in which he described his discovery on 28 December 1895"
- Verdict: confirmed

**A1b. The hand radiograph.** Röntgen radiographed his wife's left hand, with a ring, on 22 December 1895. The original plate is in the Deutsches Museum, Munich.
- Value: 22 Dec 1895
- Source: Science Museum Group collection, "Photograph of a radiograph of hand taken by Wilhelm Conrad Röntgen, Germany, 1895" (object co134691), https://collection.sciencemuseumgroup.org.uk/objects/co134691/photograph-of-a-radiograph-of-hand-taken-by-wilhelm-conrad-rontgen-germany-1895
- Quotes: "This is a photograph of a radiograph (an x-ray negative) taken by Röntgen on 22 December 1895." "It shows his wife's left hand; she is wearing a ring." "The original radiograph is at the Deutsches Museum in Munich, Germany."
- Verdict: confirmed. Her name: DPMA calls her "Anna" ("the hand bones of his (still very much alive) wife Anna"). "Anna Bertha" was not confirmed in the sources opened.

**A2. An ordinary X-ray image is grey because it adds up all energies.** A conventional detector records the total energy absorbed in each pixel, so the image shows how much got through and not which energies.
- Sources: CERN, "Spectroscopic X-ray imaging now certified for medical use" (home.cern, 31 August 2022; also on medipix.web.cern.ch), https://home.cern/news/news/knowledge-sharing/spectroscopic-x-ray-imaging-now-certified-medical-use (read via web.archive.org copy and medipix.web.cern.ch copy). Also University of Canterbury release, via Medical Xpress, 10 July 2018: https://medicalxpress.com/news/2018-07-human-scanned-next-generation-d-colour.html
- Quotes: "The X-ray beams used in medical equipment contain a wide spectrum of X-ray energies, which can be thought of as different X-ray colours. In conventional detectors, the image taken is based on the total X-ray energy absorbed by each pixel, forming a kind of black and white image." (CERN). "Traditional black-and-white x-rays only allow measurement of the density and shape of an object" (Anthony Butler, UC release).
- Verdict: confirmed

## B. Conventional (energy-integrating) vs photon-counting detectors

**B1. Energy-integrating detector.** X-rays are absorbed in a scintillator that gives off visible light, and a photodiode turns the light into a current. The signal is proportional to the total energy deposited and includes electronic noise. Higher-energy photons make more light, so they weigh more in the signal.
- Source 1: Tortora M. et al., "Spectral Photon-Counting Computed Tomography: A Review on Technical Principles and Clinical Applications", J. Imaging 8 (2022) 112, doi:10.3390/jimaging8040112 (PMC9029331, full text via Europe PMC)
- Quote: "The incident X-rays are absorbed in a scintillator, which converts the X-rays into visible light. This process generates a shower of visible light secondary photons. These are absorbed by a photodiode that generates an electrical signal proportional to the total deposited energy, including electronic noise [7]."
- Source 2: Flohr T., Schmidt B., "Technical Basics and Clinical Benefits of Photon-Counting CT", Invest. Radiol. 58 (2023) 441, doi:10.1097/RLI.0000000000000980 (PMC10259209, open access, Siemens authors)
- Quotes: "In EIDs, absorbed x-ray quanta with low x-ray energy produce less light than those with high energy, and they, therefore, contribute less to the detector signal. An EID generates a signal corresponding to the total x-ray energy registered during the measurement time of a projection." "In conventional EIDs, on the other hand, electronic noise dominates the signal at low x-ray flux"
- Source 3: FDA news release, 30 Sept 2021 (B2/F1): "as opposed to current systems which use detectors that measure the total energy contained in many X-rays at once."
- Verdict: confirmed

**B2. Photon-counting detector.** A semiconductor (CdTe, CZT or Si) under a high voltage turns each X-ray directly into a charge pulse whose height is proportional to the photon's energy. Comparators set at threshold energies count the pulses, so each pixel sorts photons into energy ranges. The lowest threshold (about 20–25 keV) sits above the electronic noise.
- Source: Flohr & Schmidt 2023 (as B1)
- Quotes: "A high voltage of 800–1000 V applied between the cathode and the individual anodes provides a strong electric field. The incident x-rays are absorbed in the semiconductor, creating charges (electron-hole pairs) that are separated in this electric field." "The pulse height of the voltage pulses is proportional to the absorbed energy E of the x-rays. As soon as the pulses exceed a threshold TL corresponding to an absorbed energy of typically 20–25 keV, they are counted by readout electronics." "To obtain spectrally resolved data, multiple counters operating at different threshold energies are read out simultaneously" "This threshold energy is well above the noise floor of electronics, so electronic noise does not affect the count rates of a PCD"
- Materials: "Photon-counting detectors are made of semiconductors such as CdTe, CZT, or silicon (Si)."
- Supporting source: Taguchi K., Iwanczyk J.S., "Vision 20/20: Single photon counting x-ray detectors in medical imaging", Med. Phys. 40 (2013) 100901, doi:10.1118/1.4820371. Abstract only (via NCBI efetch): "Using detection mechanisms that are completely different from the current energy integrating detectors and measuring the material information of the object to be imaged, these PCDs have the potential not only to improve the current CT and XR images, such as dose reduction, but also to open revolutionary novel applications such as molecular CT and XR imaging."
- Supporting source: NIBIB (NIH), "Two monumental milestones achieved in CT imaging", https://www.nibib.nih.gov/news-events/newsroom/two-monumental-milestones-achieved-ct-imaging. Quotes from Cynthia McCollough (Mayo): "Standard CT detectors use a two-step process, where x-rays are turned into light and then light is converted to an electrical signal"; "individual x-rays are recorded along with their energy level. As the x-rays rapidly enter the detector they are counted, hence the name photon-counting, and sorted according to their energy."
- Verdict: confirmed. Willemink et al. 2018 was not opened.

**B3 (limits of real detectors).** Charge sharing between pixels and fluorescence (K-escape) blur the energy measurement.
- Source: Flohr & Schmidt 2023
- Quotes: "X-rays absorbed close to pixel borders produce electrons that generate signals in neighboring pixels (charge sharing)." "This produces fluorescence radiation, which is reabsorbed and counted in the detector cell itself or in neighboring detector cells (K-escape)."
- Link to Medipix3: its charge-summing mode exists to fix exactly this (C3).
- Verdict: confirmed

## C. Medipix history

**C1. Medipix1.** CERN and outside groups took LHC pixel-detector technology to imaging. The Medipix1 chip (64 × 64 pixels of 170 µm, one threshold, counting photons) was received in 1997 and bump-bonded to Si and GaAs sensors. A formal founding year for the Medipix1 collaboration was not found.
- Source: CERN Medipix, "Medipix1", https://medipix.web.cern.ch/medipix1 
- Quotes: "The Medipix1 Collaboration was born." "The chip was received in 1997" "It comprises a matrix of 64 x 64 identical pixels each measuring 170 μm x 170 μm. Each pixel contains a preamplifier, comparator and a 15-bit pseudorandom counter."
- Source: CERN EP Newsletter, "Designing pixel readout chips at CERN: From dream to reality", https://ep-news.web.cern.ch/designing-pixel-readout-chips-cern-dream-reality/
- Quote: "The Medipix1 chip was produced in 1997, as the outcome of an informal collaboration composed of teams from Freiburg, Germany, Pisa, Italy and Glasgow, Scotland."
- Verdict: chip date confirmed (1997). Collaboration founding year not found.

**C2. Medipix2, Medipix3, Medipix4 collaborations.**
- Value: Medipix2 1999, Medipix3 2005, Medipix4 2016
- Source: CERN Medipix home, https://medipix.web.cern.ch/
- Quote: "the Medipix2 Collaboration was started in 1999, the Medipix3 collaboration in 2005 and finally the Medipix4 collaboration in 2016."
- Also: "The Medipix2 Collaboration was formed in 1999 with the aim of developing a single photon counting pixel detector readout chip using a 0.25 μm CMOS process." (https://medipix.web.cern.ch/medipix2) and "The Medipix3 Collaboration was formed in 2005 to develop the Medipix3 chip in 130nm CMOS." (https://medipix.web.cern.ch/medipix3)
- Verdict: confirmed

**C3. Medipix3 chip.** 256 × 256 pixels of 55 µm, two counters per pixel, charge summing, and a 110 µm spectroscopic mode with up to 8 counters per pixel.
- Source: CERN Medipix, "Medipix3", https://medipix.web.cern.ch/medipix3
- Quotes: "Medipix3 goes much further than Medipix2 permitting colour imaging and dead time free operation. A novel charge summing and allocation scheme is implemented at the pixel level permitting proper binning of the energy of incoming photons overcoming the effects of fluorescence and charge diffusion. As there are 2 counters in each 55μm pixel the chip can be programmed such that one counter is being read out while the other is counting. It is also possible to connect the chip to a sensor matrix with a pitch of 110μm. In this way, up to 8 counters are available per pixel." The spec list reads "2 thresholds per 55mm pixel each with 5 bits of local adjustment" (sic; should be µm).
- Verdict: confirmed, with the typo noted. The page says "counters" for the 110 µm mode, not "thresholds".

**C4. Medipix3RX (Ballabriga et al., JINST 8 (2013) C02016).** In the RX version, neighbouring pixels share information event by event to rebuild a photon's full charge before assigning it to one pixel. This corrects the spectral damage from charge sharing.
- Source: Ballabriga R. et al., "The Medipix3RX: a high resolution, zero dead-time pixel detector readout chip allowing spectroscopic imaging", JINST 8 C02016 (2013), https://iopscience.iop.org/article/10.1088/1748-0221/8/02/C02016 (abstract)
- Quote: "Spectral degradation due to charge sharing in the sensor has been addressed by means of an architecture in which adjacent pixels communicate in the analog and digital domains on an event-by-event basis to reconstruct the deposited charge in a neighbourhood prior to the assignation of the hit to a single pixel."
- Verdict: confirmed

**C5. Sensor material in MARS scanners: cadmium telluride (CdTe) on Medipix3RX.**
- Source 1: FDA 510(k) summary K252249 (see D5), comparison table: "Photon counting detector with CdTe sensor and Medipix 3RX readout technology. Direct conversion of photon energies into electrical signal." "Pixel pitch 110mm" (sic, µm), detector "128 x 1536 pixels".
- Source 2: Li M. et al., "Deep Few-view High-resolution Photon-counting CT at Halved Dose for Extremity Imaging", arXiv:2403.12331v2: "The system includes CdTe-Medipix3RX photon-counting detectors (PCDs) with 110 μm pixel pitch (12 chips arranged in a non-flat arc shape), an X-ray source (up to 120 kVp, 350 μA)".
- Source 3: CERN, "Spectroscopic X-ray imaging now certified for medical use" (31 Aug 2022), image caption: "This close-up image shows the Medipix3 ASIC connected to a Cadmium Telluride sensor. CdTe is highly efficient in absorbing X-rays in the energy range used for diagnostic medical imaging."
- Verdict: confirmed (CdTe)

**C6. Timepix came out of the Medipix2 collaboration (2006).**
- Source: https://medipix.web.cern.ch/medipix2
- Quotes: "the development and immediate success of the Timepix chip in 2006 has led to a second wave of applications." "There are two chips deriving from the Medipix2 Collaboration, the Medipix2 chip and the Timepix chip." "The Timepix development was driven by the requirements for TPC readout and supported by the EUDet project."
- Verdict: confirmed (already in outreach facts.jsonl as gave-timepix-2006)

## D. MARS and the Butlers

**D1a. First human scan (July 2018).** Phil Butler was the first person scanned, with his ankle and wrist imaged on a larger version of the scanner. The well-known image is his wrist with a watch. The University of Canterbury announced it on 10 July 2018, Physics World reported it on 11 July, AFP on 12 July, and CERN's page is dated 17 July 2018.
- Source 1: University of Canterbury release, via Medical Xpress (datePublished 2018-07-10), https://medicalxpress.com/news/2018-07-human-scanned-next-generation-d-colour.html. Quotes: "Professor Phil Butler was the first person to be scanned. His ankle and wrist were imaged." "In the next few months, Christchurch orthopaedic and rheumatology patients will be scanned by the machine in a world-first clinical trial." Caption: "Pictured is Prof Phil Butler's wrist (including his watch)."
- Source 2: CERN, "First 3D colour X-ray of a human using CERN technology", home.cern/about/updates/2018/07/first-3d-colour-x-ray-human-using-cern-technology (read via web.archive.org 2018 copy; header "17 July, 2018 | By Romain Muller"). Caption: "A 3D image of a wrist with a watch showing part of the finger bones in white and soft tissue in red. (Image: MARS Bioimaging Ltd)". The same text is at https://kt.cern/?p=1333 and https://medipix.web.cern.ch (undated).
- Source 3: Phys.org/AFP, "First-ever colour X-ray on a human", July 12, 2018, https://phys.org/news/2018-07-first-ever-colour-x-ray-human.html: "New Zealand scientists have performed the first-ever 3-D, colour X-ray on a human, using a technique that promises to improve the field of medical diagnostics, said Europe's CERN physics lab".
- Verdict: corrected (the CERN page is dated 17 July 2018, not 12 July; say "July 2018")

**D1b. Who the Butlers are and the decade of work.**
- Source: CERN 2018 page (as D1a): "Father and son scientists Professors Phil and Anthony Butler from Canterbury and Otago Universities spent a decade building and refining their product." UC release: "Professor Phil Butler is a physicist working at the University of Canterbury. His son Anthony is a radiologist and Professor at both the Universities of Otago and Canterbury."
- Source: CERN Medipix, "MARS Bioimaging partners with the Hospital for Special Surgery (HSS)" (June 2023), https://medipix.web.cern.ch : "MARS Bioimaging was launched in 2007 by father and son team Professor Phil Butler, then Head of the New Zealand CERN research group, and his son Professor Anthony Butler, a clinical radiologist and Director of Radiology at the University of Otago, Christchurch."
- Source: CERN KT, "CERN's Medipix3 technology on track to help more patients" (2026), https://kt.cern . Anthony Butler, CTO: "Phil Butler [his father] had worked at CERN and convinced me that some of the new detectors would be useful in medicine by improving access to high-quality imaging. Twenty years later, with the support of the Medipix Collaboration, we are starting to have a significant impact."
- Value: MARS founded 2007; CERN–MARS cooperation since 2008 ("Since 2008, CERN and the New Zealand company MARS Bioimaging have teamed up", CERN 26 Aug 2021)
- Verdict: confirmed

**D1c. What the colours mean.** The scanner measures photon energies. Software then converts that into the amounts of materials such as fat, water and calcium, and the image assigns each material a colour. The colours are not the X-ray energies drawn directly.
- Source: CERN 2018 page: "MARS' solution couples the spectroscopic information generated by the Medipix3 enabled detector with powerful algorithms to generate 3D images. The colours represent different energy levels of the X-ray photons as recorded by the detector and hence identifying different components of body parts such as fat, water, calcium, and disease markers."
- Source: UC release (Anthony Butler): "X-ray spectral information allows health professionals to measure the different components of body parts such as fat, water, calcium, and disease markers."
- Source: Physics World, 11 July 2018, https://physicsworld.com/a/first-human-scanned-with-spectral-x-ray-scanner/: "This spectral information is used to produce 3D images that show the individual constituents of the imaged tissue"
- Verdict: confirmed. The CERN wording ("colours represent different energy levels") is loose. Physically, the colours show material maps computed from the energy data (see E3).

**D2. First European hospital: Lausanne University Hospital (CHUV), Switzerland, announced 26 August 2021.** The scanner went there for the European part of the clinical trials. In June 2021 CERN and MARS extended their licence contract by five years.
- Source: CERN, "First European hospital receives 3D colour X-ray scanner using CERN technology", https://home.cern/news/news/knowledge-sharing/first-european-hospital-receives-3d-colour-x-ray-scanner-using-cern (web.archive.org copy; header date "26 August, 2021"). Also on medipix.web.cern.ch.
- Quotes: "The scanner has now arrived in Europe, at Lausanne University Hospital (CHUV) in Switzerland. This marks the first step towards the European part of the international clinical trials being undertaken by MARS Bioimaging to get the technology certified for medical use." "In June 2021, CERN and MARS Bioimaging extended their current contract by five years". Dr Fabio Becce (CHUV): "the MARS scanner gives us a unique opportunity to better identify and quantify urate and calcium crystal deposits in and around joints" (medipix.web.cern.ch version).
- Verdict: confirmed. A year later (31 Aug 2022) CERN wrote that the CHUV scanner "is awaiting approval to start clinical trials". The trials had not started by then.

**D3. Hospital for Special Surgery (HSS), New York: partnership announced 15 June 2023.** The work goes through the HSS Innovation Institute: evaluating the MARS 5×120 Extremity Scanner and possibly co-developing new technology.
- Source: MARS Bioimaging, "MARS Bioimaging partners with the Hospital for Special Surgery (HSS), USA", page dated "15 Jun 2023", https://www.marsbioimaging.com/2023/06/15/mars-bioimaging-partners-with-the-hospital-for-special-surgery-hss-usa/ (web.archive.org copy). The same text is on CERN Medipix.
- Quotes: "Hospital for Special Surgery (HSS), the world's leading academic medical center specialized in musculoskeletal health, and New Zealand-based medical device and technology company MARS Bioimaging Limited (MARS) today announced a new collaborative relationship based on MARS's photon-counting spectral CT imaging technology." "Through the HSS Innovation Institute, HSS and MARS will collaborate to advance musculoskeletal imaging and diagnosis, including evaluation of specific aspects of the MARS 5×120 Extremity Scanner and potential co-development of new scanning technologies and systems."
- Note: the same release says MARS made "the world's first commercial (2010) photon counting 3-D color x-ray" (a pre-clinical scanner). This is a company claim, not checked.
- Verdict: confirmed

**D4. "Spectroscopic X-ray imaging now certified for medical use" (CERN, 31 August 2022).** Despite its title, the page is about the FDA's 2021 clearance of the Siemens photon-counting CT, not a MARS certification. It was written during the sixth CERN Workshop on Medical Applications of Spectroscopic X-ray Detectors (series started 2011, held every two years).
- Source: https://home.cern/news/news/knowledge-sharing/spectroscopic-x-ray-imaging-now-certified-medical-use (web.archive.org copy; header "31 August, 2022"); medipix.web.cern.ch copy
- Quotes: "the US Food and Drug Administration (FDA) approval in 2021 of "the first new major technological improvement for computed tomography imaging in nearly a decade" in the form of a photon counting scanner from Siemens. This is the first scanner using spectroscopic X-ray imaging officially approved for regular medical use in the world." "MARS Bioimaging's 3D colour X-ray wrist scanner is awaiting approval to start clinical trials at Lausanne University Hospital (CHUV, Switzerland) and is the subject of ongoing clinical trials within the Pacific Radiology Group, New Zealand's largest radiology service provider."
- Verdict: confirmed. The certification is Siemens's FDA clearance. CERN says "approval", but legally it was a 510(k) clearance.

**D5. FDA 510(k) clearance of the MARS scanner: K252249, decision date 13 March 2026.**
- Source 1: FDA 510(k) database, https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfPMN/pmn.cfm?ID=K252249. Device Name: "Extremity CT Imaging System"; Applicant: "Mars Bioimaging, Ltd."; Date Received "07/18/2025"; Decision Date "03/13/2026"; Decision "Substantially Equivalent (SESE)"; Regulation 892.1750; Product Code JAK.
- Source 2: FDA clearance letter and 510(k) summary PDF, https://www.accessdata.fda.gov/cdrh_docs/pdf25/K252249.pdf (letter dated March 13, 2026; summary prepared 11 March 2026). Indications: "The Extremity CT Imaging System is intended for x-ray computed tomography imaging of upper extremities of adult patients." Description: "The device acquires volumetric spectral CT imaging using helical rotation of a single x-ray source and photon counting detectors with the limb stationary throughout the scan." "The use of photon-counting technology in the Medipix X-ray detector enables the scanner to detect individual X-ray photons with greater precision in comparison to conventional CT scanners, which typically rely on energy-integrating detectors." Energy: "Scan acquired using one pre-programmed energy setting. Information captured in multiple energy bins, to provide spectral data". Tube: "Tube voltage: 60 to 120 kVp". Entry port 12 cm. Predicate: Carestream OnSight 3D Extremity System (K160723); reference: Siemens NAEOTOM Alpha (K233657). Output: "Cross-sectional CT imaging in Hounsfield units (HU)". Clinical testing: "Visual grading studies were conducted in which representative hand, wrist, finger and thumb MSK diagnostic images, reviewed by American Board Certified Radiologists, were obtained using the subject device and it was confirmed that the reconstructed images using the subject device were of diagnostic quality."
- Source 3: CERN KT : "MARS Bioimaging Ltd has received 510(k) clearance from the US Food and Drug Administration (FDA) for its portable photon-counting CT scanner for upper-limb imaging". The marketing name is "MARS Bioimaging Extremity Scanner System"; the FDA name is "Extremity CT Imaging System".
- Verdict: confirmed (K252249, 13 March 2026). Trade press reported it on 24 March 2026.

**D5b. First clinical sale: Reform Radiology, Christchurch (press release 4 August 2026).** Billed as the first clinical deployment worldwide.
- Source: MARS Bioimaging press release, https://www.marsbioimaging.com/article/first-clinical-sale-press-release. Also RNZ, 5 Aug 2026, https://www.rnz.co.nz/news/business/893500/christchurch-medical-tech-company-secures-milestone-sale-of-ct-scanner
- Quotes: "CHRISTCHURCH, New Zealand, August 4, 2026 – MARS Bioimaging ... has secured the first clinical sale of its portable photon-counting CT scanner for upper extremity imaging, with Christchurch-based Reform Radiology becoming the inaugural clinical customer" "The installation marks the first clinical deployment worldwide of the MARS Extremity Imaging System following U.S. Food and Drug Administration (FDA) 510(k) clearance in March." RNZ: "Until now, Mars Bioimaging had sold scanners to research institutions".
- Verdict: confirmed (company source plus RNZ)

**D6. Christchurch human trial: ANZCTR ACTRN12619000632190, registered 29 April 2019.** Sponsor: University of Canterbury. Planned first enrolment 15 May 2019, target 200 participants, extremities only. The trial compares MARS images with conventional CT by visual grading. Conditions: osteoporosis, carotid plaque, arthritis, fracture healing. Ethics 18/STH/221 (Southern HDEC).
- Source: WHO ICTRP record of the ANZCTR entry (last refreshed 15 July 2019), https://trialsearch.who.int/Trial2.aspx?TrialID=ACTRN12619000632190 (the ANZCTR page itself blocked automated access)
- Quotes: Public title "Development of a photon-count spectral (Computed Tomography) CT for human imaging; evaluation of the first human trials of the MARS Spectral CT"; "Date of registration: 29/04/2019"; "Date of first enrolment: 15/05/2019"; "Target sample size: 200"; "The MARS Human CT scanner will be used to scan the extremities of up to 200 study participants."; "Osteoporosis;carotid atherosclerotic plaque;arthritis;fracture healing"
- Supporting source: Li M. et al., arXiv:2403.12331v2 (2024): "Since 2019, the PCCT company MARS has been conducting human clinical trials for orthopaedic and cardiovascular applications, and already expanded the trials into the local acute care clinics." "Patients aged 21 years and above referred from the fracture clinic are recruited for the clinical trial (Ethics approval:18/STH/221/AM01, Health and Disability Ethics Committee, New Zealand)."
- Verdict: confirmed (registration and design). Results were not checked.

## E. K-edges and attenuation physics

**E1a. What a K-edge is.** A photon can be absorbed by ejecting a K-shell electron only if its energy exceeds that electron's binding energy. Just above that energy the photoelectric cross-section jumps, by about a factor of five for heavy elements.
- Source: IAEA, *Diagnostic Radiology Physics: A Handbook for Teachers and Students* (STI/PUB/1564, 2014), ch. 2, p. 14, https://www-pub.iaea.org/mtcd/publications/pdf/pub1564webnew-74666420.pdf
- Quote: "For example, for tungsten, the discontinuity seen at 69.5 keV represents the effect of the K shell. At an energy just less than this, the cross-section is 6.4 × 10² barn/atom, while just above this energy, the coefficient is 3.3 × 10³ barn/atom. This represents a sudden increase in cross-section of about a factor of five when the photon energy increases above that of the K shell (K edge). Thus, the major contribution to the cross-section above the K edge comes from interactions with the two K shell electrons."
- Ch. 6, p. 126: "iodine at 33 keV and barium at 37 keV. The maximum contrast that can be achieved will occur for photon energies just above the K edge of these elements"
- Verdict: confirmed

**E1b. K-edge energies and the jump (NIST, Hubbell & Seltzer tables).**
Source: NIST X-Ray Mass Attenuation Coefficients, element tables https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z53.html, z64.html, z79.html, z20.html. Values are μ/ρ in cm²/g as tabulated at the edge energy, just below and just above.

| Element | K-edge (keV) | μ/ρ just below | μ/ρ just above | jump |
|---|---|---|---|---|
| Iodine (Z 53) | 33.1694 | 6.553 | 35.82 | ×5.5 |
| Gadolinium (Z 64) | 50.2391 | 3.812 | 18.64 | ×4.9 |
| Gold (Z 79) | 80.7249 | 2.137 | 8.904 | ×4.2 |
| Calcium (Z 20) | 4.0381 | 118.7 | 1023 | ×8.6 |

- Verbatim table rows (iodine): "3.31694E-02 6.553E+00" then "K 3.31694E-02 3.582E+01"; gadolinium: "5.02391E-02 3.812E+00" / "K 5.02391E-02 1.864E+01"; gold: "8.07249E-02 2.137E+00" / "K 8.07249E-02 8.904E+00"; calcium: "4.03810E-03 1.187E+02" / "K 4.03810E-03 1.023E+03".
- Calcium's K-edge at 4.04 keV is far below the energies that cross a body (the photon-counting lowest threshold is about 20 keV, Flohr 2023). Calcium is told apart by its higher Z and density, not by a K-edge. Flohr & Schmidt 2023: "all elements naturally occurring in the human body do not have K-edges in this range [40–100 keV], because their atomic number is too low."
- Verdict: confirmed. The brief's figures (33.17, 50.24, 80.72, 4.04 keV) match.

**E1c. Mass attenuation of body materials (NIST compound tables; cm²/g).** Sources: https://physics.nist.gov/PhysRefData/XrayMassCoef/ComTab/bone.html (Bone, Cortical ICRU-44), tissue.html (Tissue, Soft ICRU-44), water.html. Densities from NIST Table 2: cortical bone 1.920, soft tissue 1.060, water 1.000 g/cm³ (quote: "Bone, Cortical (ICRU-44) 0.51478 112.0 1.920E+00"; "Tissue, Soft (ICRU-44) 0.54996 74.7 1.060E+00").

| E (keV) | water μ/ρ | soft tissue μ/ρ | cortical bone μ/ρ | soft tissue μ (cm⁻¹) | bone μ (cm⁻¹) | bone/tissue |
|---|---|---|---|---|---|---|
| 30 | 0.3756 | 0.379 | 1.331 | 0.402 | 2.556 | 6.4 |
| 40 | 0.2683 | 0.2688 | 0.6655 | 0.285 | 1.278 | 4.5 |
| 50 | 0.2269 | 0.2264 | 0.4242 | 0.240 | 0.815 | 3.4 |
| 60 | 0.2059 | 0.2048 | 0.3148 | 0.217 | 0.604 | 2.8 |
| 80 | 0.1837 | 0.1823 | 0.2229 | 0.193 | 0.428 | 2.2 |

All five energies are NIST grid points, so the values are as tabulated, not interpolated. Verdict: confirmed.

**Chart CSV** ((the build computes its own: world.mjs)): 20–120 keV in 1 keV steps, plus two extra rows at each K-edge (just below and just above, from the NIST edge rows). Columns: linear attenuation μ (cm⁻¹) of cortical bone (ρ 1.92), soft tissue ICRU-44 (ρ 1.06), water (ρ 1.00), and water + 10 mg/mL iodine, gadolinium or gold; plus μ/ρ of I, Gd and Au.
- Mixture model: μ = μ/ρ(water)·1.00 + 0.010 g/cm³·μ/ρ(element). Water displaced by the agent is ignored (under 1 % at 10 mg/mL).
- Interpolation is log-log between neighbouring NIST points. It never crosses an edge, because each edge row is a breakpoint and the below/above values are kept separate. The NIST grid is coarse (20, 30, 40, 50, 60, 80, 100, 150 keV), so values between grid points away from edges are good to about 1–2 %.
- Examples: water + 10 mg/mL I goes from 0.400 cm⁻¹ just below 33.17 keV to 0.692 cm⁻¹ just above. Water + 10 mg/mL Gd goes from 0.264 to 0.413 cm⁻¹ at 50.24 keV. Water + 10 mg/mL Au goes from 0.205 to 0.272 cm⁻¹ at 80.72 keV.
- Scripts: (the build computes its own: world.mjs), (the build computes its own: world.mjs).

**E2. Why bone shows up: photoelectric absorption grows steeply with Z and falls steeply with E; Compton scattering wins in soft tissue above about 28 keV.** Bone contains calcium (Z 20) and phosphorus (Z 15) and is denser (1.92 vs 1.06 g/cm³). Soft tissue is mostly H, C, N and O.
- Source 1: IAEA handbook (as E1a), ch. 2, p. 13–14, Eq. 2.3–2.4: τ ∝ Z^n/(hν)^m "where k is a constant; Z is the atomic number; n is an exponent in the range 3.6–5.3, being largest for low atomic numbers; and m is an exponent in the range 2.5–3.5, again being largest for low atomic numbers." It gives the typical diagnostic-range dependence as τ ∼ Z⁴/(hν)³: "This expression indicates a very strong dependence on atomic number as well as a strong inverse dependence on photon energy."
- Source 2: IAEA handbook ch. 6, p. 133: "In soft tissue, as the energy is increased, the photoelectric cross-section reduces approximately as 1/E3, whereas the scattering cross-section reduces as 1/E."
- Source 3: Goo H.W., Goo J.M., "Dual-Energy CT: New Horizon in Medical Imaging", Korean J. Radiol. 18 (2017) 555, doi:10.3348/kjr.2017.18.4.555 (PMC5447632): "The photoelectric effect is proportional to the cube of the atomic number (Z) and inversely proportional to the cube of the incident photon energy (E)." "Compton scattering strongly depends on the electron density of the material." "Only a few heavy atoms, such as calcium, iodine, barium, and xenon, having strong photoelectric effect can be easily differentiated from other body tissue having similarly weak photoelectric effect."
- Source 4 (crossover energy): NIST XCOM, water (H2O), https://physics.nist.gov/cgi-bin/Xcom/xcom3_2 (queried 23 Dec 2026). Rows (energy MeV, coherent, incoherent, photoelectric, …): "2.500E-02 6.301E-02 1.812E-01 2.640E-01" and "3.000E-02 4.694E-02 1.829E-01 1.458E-01". At 25 keV photoelectric (0.264 cm²/g) exceeds Compton (0.181). At 30 keV Compton (0.183) exceeds photoelectric (0.146). Log-log interpolation puts the crossover at about 28 keV.
- Verdict: corrected in detail. Use "roughly Z³ to Z⁴, divided by E³"; Compton dominates in water and soft tissue above about 28 keV, close to the brief's "~30 keV".

**E3. Why several energy ranges separate materials (basis-material decomposition).** Alvarez and Macovski (1976) showed that a material's attenuation at all energies can be summarised by a few constants independent of energy. A few low-resolution energy measurements are enough to compute those constants in every voxel. With two energy ranges, two basis materials (for example water and iodine) can be separated. A third material needs a K-edge inside the CT energy range.
- Source 1: Alvarez R.E., Macovski A., "Energy-selective reconstructions in X-ray computerized tomography", Phys. Med. Biol. 21 (1976) 733, PMID 967922 (abstract via Europe PMC). Quotes: "All X-ray computerized tomography systems that are available or proposed base their reconstructions on measurements that integrate over energy." "We show that for any material, complete energy spectral information may be summarized by a few constants which are independent of energy. A technique is presented which uses simple, low-resolution, energy spectrum measurements and conventional computerized tomography techniques to calculate these constants at every point within a cross-section of an object."
- Source 2: Flohr & Schmidt 2023: "With 2 energy thresholds, all currently established dual-energy applications are possible, which are based on a material decomposition into 2 base materials such as iodine and water." "If more than 2 energy thresholds are implemented, such as the 4 in Figure 2, more than 2 base materials can in principle be separated. ... However, this only works if this third material has a K-edge in the relevant CT energy range between 40 and 100 keV."
- Source 3: Tortora et al. 2022: "Basis material decomposition algorithms assume that absorption can be modeled as a linear combination of bases [26]."
- Verdict: confirmed

## F. Clinical use today and trials

**F1a. First clinical photon-counting CT: Siemens NAEOTOM Alpha, FDA 510(k) clearance 30 September 2021.** It is a whole-body dual-source CT with Siemens's own CdTe detectors (subpixels 0.275 × 0.322 mm). No source I read says it uses Medipix chips, and its pixel design differs from Medipix (55/110 µm). It is not Medipix-based in the sense of the MARS scanner. No source states this negative explicitly, so word it as "made by Siemens with its own detector".
- Source 1: FDA news release "FDA Clears First Major Imaging Device Advancement for Computed Tomography in Nearly a Decade" (GovDelivery copy dated 09/30/2021), https://content.govdelivery.com/accounts/USFDA/bulletins/2f55574 (fda.gov page now returns 404)
- Quotes: "Today, the U.S. Food and Drug Administration cleared the first new major technological improvement for Computed Tomography (CT) imaging in nearly a decade." "The device uses the emerging CT technology of photon-counting detectors which can measure each individual X-ray that passes through a patient's body, as opposed to current systems which use detectors that measure the total energy contained in many X-rays at once." "The new diagnostic imaging device, called Siemens NAEOTOM Alpha" "The FDA reviewed the Siemens NAEOTOM Alpha through the 510(k) premarket clearance pathway."
- Source 2: Flohr & Schmidt 2023: "Finally, in 2021, a first-generation PCD dual-source CT (PCD-DSCT) with 2 CdTe detectors was commercially introduced (NAEOTOM Alpha, Siemens Healthcare). Both detectors have a subpixel size of 0.275 × 0.322 mm2"
- Verdict: confirmed

**F1b. GE HealthCare Photonova Spectra: FDA 510(k) clearance announced 23 March 2026.** It uses a silicon ("Deep Silicon") detector with 8 energy bins.
- Source: GE HealthCare press release, March 23, 2026, https://www.gehealthcare.com/en-us/about/newsroom/press-releases/ge-healthcares-photonova-spectra-photon-counting-ct-receives-fda-clearance
- Quotes: "GE HealthCare (Nasdaq: GEHC) has received 510(k) clearance from the U.S. Food and Drug Administration" "Deep Silicon with 8-bin energy resolution supports advanced material separation and characterization capabilities."
- Verdict: confirmed

**F1c. Philips and Canon.** No photon-counting CT clearance was found. In April 2026 Philips got FDA clearance for Verida, a detector-based (dual-layer) spectral CT, which is not photon counting.
- Source: MedTech Dive, April 17, 2026, https://www.medtechdive.com/news/philips-secures-fda-clearance-for-ai-enabled-ct-system/817786/
- Quotes: photon counting "is not ready for the high-throughput clinical environments Philips is targeting with Verida." "Siemens Healthineers received 510(k) clearance for a photon-counting CT device in 2021." "GE HealthCare secured clearance for a rival photon-counting device in March."
- Verdict: Philips confirmed as not photon counting. Canon not found.

**F1d. What cleared PCCT is used for.** Routine clinical uses are higher spatial resolution, lower noise, and iodine maps, virtual non-contrast images and virtual monoenergetic images from two-material (iodine/water) decomposition.
- Source: Flohr & Schmidt 2023: "Thus, virtual monoenergetic images (VMIs), iodine maps, or virtual noncontrast (VNC) images can be routinely calculated in any patient examination where these results might be relevant." "a resolution of 40 lp/cm, corresponding to 0.125 mm, can be achieved ... this is about twice as sharp as with EID-CT systems."
- MARS: cleared for "x-ray computed tomography imaging of upper extremities of adult patients" (K252249). First clinical installation: Reform Radiology, Christchurch, August 2026 (D5b).
- Verdict: confirmed

**F2. Still research: K-edge imaging (gadolinium, gold, etc.) and several contrast agents at once.**
- Source 1: Flohr & Schmidt 2023: "Therefore, elements with a high atomic number, such as gadolinium, gold, hafnium, or tungsten, must be introduced into the body as contrast agents to enable multimaterial decomposition. Such applications are the subject of preclinical research."
- Source 2: Baubeta E. et al., "No gadolinium K-edge detected on the first clinical photon-counting computed tomography scanner", J. Appl. Clin. Med. Phys. (April 2024), PMC11005964 (abstract via Europe PMC). Phantom study on the clinical PCCT (NAEOTOM Alpha): "No K-edge potential or difference in attenuation curves between iodine and gadolinium contrast is detected on the first clinical available PCCT. Clinically relevant attenuation levels were barely achieved in this setting with gadolinium concentrations approved for human use. The results of this study suggest that, given current scanning technology, gadolinium is not a clinically useful contrast agent for computed tomography because no K-edge was detected."
- Source 3: Tortora et al. 2022 (review of mostly preclinical work): "By using energy-resolving detectors instead of EID, these new CT systems can substantially reduce image noise, increase the spatial resolution, and use K-edge imaging to measure the concentration of specific elements with reduced radiation doses compared to current standards." It also reports that, in preclinical cardiac imaging, "Cardiac imaging with a multi-contrast agent is possible by injecting the gadolinium-based contrast 10 min before the SPCCT and the iodinated contrast immediately before the scan."
- Exists, not read: Boccalini S., Si-Mohamed S., et al., "First in-human gadolinium K-edge imaging with spectral photon counting CT", Diagn. Interv. Imaging 106 (2025) (doi:10.1016/j.diii.2024.12.004, PMID 39818512). Abstract not available, findings not checked.
- MARS trials: the Christchurch trial (D6) compares image quality against conventional CT, not contrast-agent K-edge imaging. CHUV plans were for arthritis and crystal deposits (D2).
- Verdict: confirmed that K-edge and multi-agent imaging remains research and is not routine clinical use. No promises.

## G. Other

**G1. X-ray tube spectrum.** The tube voltage sets the electrons' kinetic energy, and bremsstrahlung photons range from zero up to that energy. At 120 kVp the highest photon energy is therefore 120 keV. Characteristic lines from the anode are added on top.
- Source: IAEA handbook (as E1a), ch. 5 (R. Nowotny), p. 89–90
- Quotes: "The production of X rays involves the bombardment of a thick target with energetic electrons. These electrons undergo a complex sequence of collisions and scattering processes during the slowing down process, which results in the production of bremsstrahlung and characteristic radiation." "Using classical theory to consider the electron bombardment of a thin target yields a constant energy fluence from zero up to the initial electron kinetic energy" "as the X ray tube voltage UA defines the kinetic energy of the electrons bombarding the anode"
- Verdict: confirmed. The "120 kVp → 120 keV maximum" step follows from the two quoted sentences; the handbook does not state it in one line.

**G2. MARS tube voltage and energy bins.** The FDA summary gives 60–120 kVp. A 2024 clinical-trial paper describes 5 energy bins: 7–40, 40–50, 50–60, 60–70 and ≥70 keV.
- Source: K252249 summary ("Tube voltage: 60 to 120 kVp"; "Tube current: 0.01 mA – 0.35 mA"; "Focal spot ... (0.07 mm)"). Li M. et al., arXiv:2403.12331v2: "Each element of the MARS PCD counts with 5 effective energy thresholds simultaneously, resulting in quasi-monochromatic projections in 5 energy bins: i.e., 7-40keV, 40-50keV, 50-60keV, 60-70keV, and 70keV above."
- Verdict: confirmed. The bin settings are for that trial protocol and may differ from the cleared product's defaults.

**G3. Photon-counting has no electronic-noise floor.** This is why low-dose scans look cleaner.
- Source: Flohr & Schmidt 2023 (B2 quote): "electronic noise does not affect the count rates of a PCD". Verdict: confirmed.

**G4. Licensing.** MARS holds an exclusive CERN licence for Medipix3 in medical imaging (point-of-care).
- Source: MARS FDA press release, https://www.marsbioimaging.com/article/mars-bioimaging-fda-clearance-photon-counting-ct: "MARS Bioimaging holds the exclusive licence from CERN to commercialize this Medipix3 technology for medical imaging." CERN 2018: "a licence agreement has been established between CERN, on behalf of the Medipix3 collaboration and MARS Bioimaging Ltd." Verdict: confirmed (company wording).

**G5. Cross-check with ~/claude_sessions/outreach_talks/research/facts.jsonl (read only).**
- gave-medipix-mars-2018 (marked corrected): its "On 12 July 2018 it was announced" should read "In July 2018" (UC 10 July, AFP 12 July, CERN page 17 July). The rest matches.
- ktbest-mars-fda-2026 (marked corrected): it cites DOTmed, 24 March 2026. The FDA decision date is 13 March 2026 (K252249), so cite the FDA record.
- gave-timepix-2006: matches C6.
- ktbest-mars-quote: matches the quote in D1b (kt_m3 page).
- ktnews-medipix-anniv (HSS trials in 2025): not re-verified. kt_m3 only says Dr John Carrino is "involved in clinical trials with MARS Bioimaging".

**G6. A photon of visible light carries about 2 to 3 electronvolts** (derived). E = hc/λ with hc = 1239.84 eV nm
(CODATA, https://physics.nist.gov/cgi-bin/cuu/Value?hcev, 1.239841984 x 10^-6 eV m): for wavelengths of 400 to 700 nm,
3.1 to 1.8 eV. The text says "about 2 electronvolts"; an X-ray photon of 20 to 120 keV carries 10 000 to 60 000 times
more.

## What the model does not claim

1. The pictures are not measurements. bake/xray.py computes them from the model's own hand (a CC0 skin with CC BY 4.0
   bones fitted into it, see bake/hand.py), NIST's attenuation coefficients and a spectrum of the model's choosing.
   They show what such a detector would record of that hand, with counting noise, and nothing about any patient.
2. It does not show MARS's scanner. The detector drawn under the hand is a plate of tiles the size of a Medipix3 chip
   (256 x 55 µm = 14.08 mm); MARS's scanner has a camera of Medipix3RX chips on CdTe, 110 µm pixels, "128 x 1536
   pixels" (K252249), that turns round the limb (D5). The turning gantry in the step "first-person" is a schematic.
3. It does not say that colour X-ray images are a cleared diagnostic claim. The FDA clearance of the MARS scanner
   (K252249) is for "x-ray computed tomography imaging of upper extremities of adult patients"; the 510(k) summary
   gives its output as CT images in Hounsfield units (D5). The text says what was cleared and no more.
4. It does not say that Siemens' scanner does not use Medipix: no source says so. It says "with its own detector"
   (F1a: Flohr & Schmidt 2023 describe Siemens' own CdTe detectors).
5. It does not promise clinical uses of K-edge imaging. Telling several contrast agents apart by their K edges is
   described as preclinical research (F2: Flohr & Schmidt 2023); a 2024 phantom study on the first clinical
   photon-counting CT found no gadolinium K edge (F2).
6. The date of the first scan of a person: "July 2018" (D1a). The University of Canterbury announced it on 10 July,
   AFP reported CERN's statement on 12 July, CERN's page is dated 17 July 2018.
7. Röntgen's wife is not named in the text: the sources opened say "his wife" and "Anna" (A1b).

## The model's own choices

- The tube: 120 kV and 2.5 mm of aluminium; a smooth spectrum by Kramers' rule (photons per keV proportional to
  (120 - E)/E), without the target's characteristic lines; the text says so (step many-energies). MARS's tube runs at
  60-120 kVp (G2).
- The thresholds: 20, 33, 50 and 70 keV, four energy ranges up to 120 keV. The lowest is at the 20-25 keV that
  Flohr & Schmidt give as typical (B2); the second sits just under iodine's K edge. A 2024 MARS trial paper used
  bins from 7, 40, 50, 60 and 70 keV (G2).
- The contrast: blood with 10 mg of iodine a millilitre in drawn arteries. The arteries (radial and ulnar arteries,
  the superficial palmar arch, the common and proper digital arteries) are routed by bake/xray.py from the bones'
  landmarks, roughly where they run, with diameters of the model's choosing (2.4 mm at the wrist down to 1.2 mm in
  the fingers). The text says the arteries are filled "here". In the computed iodine map the finger arteries stay
  below the shown floor (0.7 mm of iodine blood): at 1 mm pixels and this noise only the wrist arteries, the arch and
  the thumb's artery show.
- Bone as one material: half cortical bone (ICRU-44, 1.92 g/cm3) and half soft tissue (the marrow) by volume.
- Counting: 100 000 photons above 20 keV a pixel of the open beam; pixels of 1 mm; a parallel beam straight down. The soft-tissue and bone maps are kept where their sum, averaged over 5 × 5 pixels, exceeds 3 mm (inside the hand); the iodine map is averaged over 3 × 3 pixels and shown from 0.7 mm of iodine blood up.
- The colours: bone white, soft tissue red, iodine yellow, in the pictures and in the 3D hand; the text says they are
  chosen (step chosen-colours). Bone white and soft tissue red are also the colours of the published MARS wrist
  picture (D1a, CERN's caption), which the model does not copy.
- The atom: shells as rings, K (2 electrons), L (8), M (18) and the outer shells as one faint ring (25); not to scale.
  The two photons (30 and 35 keV) and their paths are a diagram.
- The pulses: their shape and the eight photons' energies (26, 44, 71, 38, 58, 23, 90 and 35 keV).
- Sizes and places: the tube's housing, its focal spot 200 mm above the detector (the drawn beam spreads from it; the
  pictures are computed for a parallel beam), the detector's board, the boards the pictures and diagrams stand on,
  the gantry, and every speed. The spectrum is drawn as 2 keV bars.
- Step adds-up's nine numbers: nine pixels of the grey picture drawn large, each with the energy that reaches it as a
  percentage of the open beam's, read back from the computed grey picture. The nine are chosen by a rule (among the
  fingers, the largest spread of values).

- The hand (bake/hand.py): the skin is Blender Studio's realistic male base mesh (CC0), the right hand mirrored from
  its left; the bones are NIH 3D 3DPX-016808 (CC BY 4.0), a CT segmentation by "My Segmenter" whose source and patient
  are not documented. The bones are scaled (0.939) and posed into the skin, the skin pushed out where a bone came
  closer than 2.5 mm (3.5 mm on the palm side), and four fingers and the thumb lengthened by 0 to 11 mm so that the
  bones fit. The segmentation has no lunate; the model's lunate is a smooth shape filling its place. The radial and
  ulnar styloids lie almost level (the CT's pose), where in most wrists the radial one reaches about 1 cm further.
  A hand of an adult, not of any named person.

## How the pictures are computed (bake/xray.py)

1. Path lengths: for each 1 mm pixel, the length of the vertical line through the skin, through the bones and through
   the arteries (meshes of lib/hand.mesh, tubes of lib/vessels.json); soft tissue is the skin's length less the others.
2. Expected photons at each energy (1 keV steps): the spectrum times exp(-sum of mu x length), mu from NIST
   (data/nist-xcom.csv; log-log between NIST's rows, the K edges kept as steps).
3. Poisson noise, seeded (1973).
4. The grey picture: the energy of all photons that arrive (an energy-integrating detector), against the open beam's,
   shown as -ln of that fraction. The four ranges: the photons counted in each, shown the same way, on one scale.
5. The material maps: in each pixel, the lengths of soft tissue, bone and iodine-blood that best explain the four
   counts (Poisson weights, Gauss-Newton, 12 iterations from zero), with the spectrum known.
6. The colour picture: each map scaled to its own range and given its colour.

## Second reader (23 Dec 2026): corrections made to the text

A second reader who had not written the text checked every claim against the sources. Changed after that review:

- MARS began on Medipix2, not Medipix3: "We developed a desktop spectral CT, dubbed MARS, based around the Medipix2 photon-counting energy-discriminating detector" (N. G. Anderson et al., Spectroscopic (multi-energy) CT distinguishes iodine and barium contrast material in mice, Eur. Radiol. 20 (2010) 2126, https://pubmed.ncbi.nlm.nih.gov/20309554/). Step first-person: "first Medipix2, later Medipix3".
- The curves are NIST's μ/ρ, attenuation (absorption and scattering), not absorption alone; iodine's ×5.5 is in μ/ρ (its μen/ρ jumps ×2.1). Steps materials-differ and the-edge and the chart's axis say attenuation.
- First human scan: the primary release is dated 9 July 2018 and says the first person "has been scanned", not the day (University of Otago and University of Canterbury, https://www.eurekalert.org/news-releases/858363). The text says the University of Canterbury announced it in July 2018. The kt.cern page carries no date, so its source line has none.
- The sensor: CdTe is confirmed for the cleared scanner (K252249: "Photon counting detector with CdTe sensor and Medipix 3RX readout") and the trial scanner; MARS's preclinical scanners mostly use CZT. The facts now say "MARS's cleared scanner"; the 2018 chip is given as Medipix3 only (the 2018 sources do not name the sensor).
- The clearance covers CT images, multiplanar views and 3D rendering of the upper extremities of adults; it does not list colour material maps. Step today says so.
- Three materials: Flohr and Schmidt 2023 say a third basis material "only works if this third material has a K-edge in the relevant CT energy range"; clinical dual-energy CT separates three materials by adding a constraint such as volume conservation (Liu et al., Med. Phys. 36 (2009) 1602). The text says "without an extra assumption". The K-edge decomposition with several bins is E. Roessl and R. Proksa, Phys. Med. Biol. 52 (2007) 4679, added beside Alvarez and Macovski.
- Bins of the trial: "quasi-monochromatic projections in 5 energy bins: i.e., 7−40 keV, 40−50 keV, 50−60 keV, 60−70 keV, and 70 keV above", MARS Extremity 5X120, CdTe-Medipix3RX (M. Li, C. Niu et al., arXiv:2403.12331, 19 March 2024; IEEE Trans. Med. Imaging 45 (2026) 1193). The trial runs since 2019; the fact names it "MARS's Christchurch trial".
- The lowest threshold: the Medipix3RX noise floor is a few keV and MARS sets its lowest threshold at about 7 keV (PLoS One 2024, https://pmc.ncbi.nlm.nih.gov/articles/PMC11398698/). The text no longer gives 20 keV as the noise cut; this model's 20 keV is its own choice.
- Smaller wording: gadolinium is a contrast agent used mostly in MRI; the amounts are worked out from the counts, not measured directly; the chip sorts photons by energy against thresholds rather than measuring it; pulse height is proportional to the energy left in the pixel; calcium is no longer called a light element; the iodine map is noisy because its signal is small beside the counting noise.
