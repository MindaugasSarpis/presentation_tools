# Timepix: verified facts

Checked 2026-12-14. Quotes are copied from the page cited. "derived" means
arithmetic on sourced numbers, not a quote.

## Mechanism

1. A hybrid pixel detector has two layers: a sensor and a readout chip. Each sensor pixel is fixed to its own readout pixel by a bump bond.
   source: https://cerncourier.com/a/watch-out-for-hybrid-pixels/
   quote: "In hybrid pixel detectors at the LHC, p-type sensor pixels are embedded in an n-type electrode with a reverse-bias and individually fixed to individual readout chips by an array of bump bonds."

2. The bump bonds are tiny: on a Medipix3 chip they are 30 µm across.
   source: https://cerncourier.com/a/watch-out-for-hybrid-pixels/
   quote: "a scanning electron microscope image of a Medipix3 chip with 30 µm-diameter bump bonds deposited"

3. A charged particle crossing silicon frees electrons and leaves "holes" behind. The bias voltage drives this charge across the bump bond into the chip.
   source: https://cerncourier.com/a/watch-out-for-hybrid-pixels/
   quote: "When a charged particle passes, electrons and holes are created as before, but thanks to the field a directed pulse of charge now flows across the bump bond into the readout chip."

4. Making one electron–hole pair in silicon takes 3.65 eV. A minimum-ionising particle frees about 23,000 electrons in 300 µm of silicon. Silicon sensors are typically 100–300 µm thick.
   source: https://pdg.lbl.gov/2024/reviews/rpp2024-rev-particle-detectors-accel.pdf
   quote: "the average energy wi needed to produce an e-h pair assumes a constant value of 3.65 eV at room temperature" / "the most probable charge deposition in a 300 µm thick silicon detector is about 3.7 fC (∼23 000 electrons)" / "Silicon detectors with active layers only 100–300 µm thick"

5. Each readout pixel compares its charge with a threshold. The noise is below about 100 electrons, so any signal above about 500 electrons is detected cleanly, and pixels that are not hit send nothing.
   source: https://cerncourier.com/a/watch-out-for-hybrid-pixels/
   quote: "the noise is typically less than a root-mean-square value of 100 electrons, and any signal higher than a threshold of about 500 electrons can be unambiguously detected. Pixels that are not hit remain silent."

6. Timepix, Medipix2 and Timepix3 have 256 × 256 pixels with a 55 µm pitch. Derived: 65,536 pixels on a sensitive area about 14.1 mm × 14.1 mm.
   source: https://medipix.web.cern.ch/medipix2/
   quote: "Pixel size 55μm x 55μm 256 x 256 pixels"

7. Medipix chips count photons: each pixel counts the hits above threshold while the shutter is open, like an electronic camera.
   source: https://medipix.web.cern.ch/medipix1
   quote: "It operates like an electronic camera counting hits above threshold while the shutter is open and permitting readout of the acquired image when the shutter is closed."

8. In Timepix, each pixel can be set to count hits, to measure Time-over-Threshold (a measure of the deposited charge, so of energy), or to measure Time-of-Arrival.
   source: https://medipix.web.cern.ch/medipix2/
   quote: "In Timepix each pixel can be programmed to count hits like Medipix2, or to record Time-Over-Threshold (providing rough analog information), or to measure arrival time of the first particle to impinge on the pixel."

9. Timepix3 (130 nm CMOS) is data-driven. Each hit leaves the chip right away with its pixel address, arrival time and charge. It needs no trigger and handles up to 40 million hits per cm² per second.
   source: https://medipix.web.cern.ch/medipix3
   quote: "In the data driven mode both arrival time information and charge deposit information are sent off chip for each hit together with the coordinates of the active pixel. The chosen architecture allows for continuous and trigger-free readout of sparsely distributed data with the rate up to 40Mhits•cm-2 •sec-1."

10. Timepix3 time stamps come in 1.56 ns steps. Each hit is 48 bits: x, y, 10-bit ToT and 18-bit ToA.
    source: https://medipix.web.cern.ch/medipix3
    quote: "TOA precision 1.56ns Number of bits per hit 48 Data sent per hit x, y TOT (10 bits) TOA (18 bits)"

11. Timepix4 (65 nm CMOS, 2019) has 448 × 512 pixels of 55 µm on about 7 cm² and time-stamps each hit to better than 200 ps (195 ps steps). It can be tiled on all four sides.
    source: https://medipix.web.cern.ch/medipix4
    quote: "The chip consists of a 448 × 512 pixel matrix with a 55 μm pitch, covering an active area of roughly 7 cm²." / "each hit is timestamped with sub-200 ps precision (Time-of-Arrival)" / "Hit arrival timing (ToA) LSB=195ps"

12. Track shapes: cosmic muons leave straight lines, low-energy X-rays light up a few pixels, electrons leave curly tracks, and alpha particles leave a blob of charge.
    source: https://cerncourier.com/a/watch-out-for-hybrid-pixels/
    quote: "Cosmic muons leave a straight track. Low-energy X-rays interact in a point-like fashion, lighting up only a small number of pixels. Electrons interact with atomic electrons in the sensor material, leaving a curly track. Alpha particles deposit a large quantity of charge in a characteristic blob."

13. The energy each pixel measures, together with the shape of the track, tells which kind of radiation passed through.
    source: https://home.cern/cern-timepix-chips-fly-moon/
    quote: "each chip consists of a matrix of pixels capable of detecting individual particles and measuring the energy they deposit. Combined with the characteristic shapes of the tracks left in the sensor, this allows different types of radiation to be identified."

## History

14. Medipix1 began as a way to take pixel technology built for the LHC experiments into other fields. The chip, 64 × 64 pixels of 170 µm, arrived in 1997.
    source: https://medipix.web.cern.ch/medipix1
    quote: "Researchers from CERN and some external collaborating groups saw the opportunity to transfer the technology being developed for the LHC experiments to applications outside the field of high-energy physics." / "The chip was received in 1997" / "a matrix of 64 x 64 identical pixels each measuring 170 μm x 170 μm"

15. The Medipix2 Collaboration formed in 1999 (0.25 µm CMOS). Timepix, a modified Medipix2 built for reading out gas detectors (TPCs), came in 2006.
    source: https://medipix.web.cern.ch/medipix2/
    quote: "The Medipix2 Collaboration was formed in 1999" / "the development and immediate success of the Timepix chip in 2006 has led to a second wave of applications" / "The Timepix development was driven by the requirements for TPC readout and supported by the EUDet project."
    bank: gave-timepix-2006

16. The Medipix3 Collaboration formed in 2005, building Medipix3 (colour X-ray imaging) and Timepix3. The Medipix4 Collaboration produced Timepix4 (2019) and Medipix4 (2022).
    source: https://medipix.web.cern.ch/medipix3 and https://medipix.web.cern.ch/medipix4
    quote: "The Medipix3 Collaboration was formed in 2005 to develop the Medipix3 chip in 130nm CMOS. Thanks to the success of the Collaboration and its organic growth it also developed the Timepix3 chip." / "Two chips resulted: Timepix4 (2019) … and Medipix4 (2022)"
    (Medipix4's start year differs between pages: "launched in 2016" on /medipix4 and in CERN Courier, "launched in 2017" on /about-0. Use 2016 or leave it out.)

## Uses

17. Timepix detectors have measured radiation on the International Space Station since 2012.
    source: https://itt.cern/nasa-cern-timepix-technology-advances-miniaturized-radiation-detection/ (bank URL https://kt.cern/?p=1312 redirects here)
    quote: "Initial testing of the Timepix system derived from CERN technology began in 2012 on the space station"
    bank: gave-timepix-iss-orion

18. A battery-powered version flew on Orion's first test flight (EFT-1) in 2014.
    source: https://itt.cern/nasa-cern-timepix-technology-advances-miniaturized-radiation-detection/
    quote: "a battery-powered version was flown aboard EFT-1 in 2014 and provided the first radiation belt data from beyond low-Earth orbit within a human-rated space vehicle since the Apollo missions"
    bank: gave-timepix-iss-orion

19. Artemis II launched at 00:35 CEST on 2 April 2026, the first crewed trip to the Moon since 1972. Six Timepix chips in NASA's HERA system measured the radiation inside Orion, deployed with ADVACAM.
    source: https://home.cern/cern-timepix-chips-fly-moon/
    quote: "At 00:35 CEST today, the Artemis II mission successfully launched, marking the first human journey to the Moon since 1972." / "This is precisely the role of the six Timepix chips on board Artemis II. Developed at CERN, they have been deployed through a collaboration with ADVACAM"
    bank: ktbest-artemis-timepix, gave-timepix-artemis (that entry's Artemis I numbers were not re-checked; left out)

20. The four Artemis II astronauts were expected to receive tens of millisieverts, more than ten times what most people receive in a year on Earth.
    source: https://home.cern/cern-timepix-chips-fly-moon/
    quote: "the four astronauts are expected to receive tens of millisieverts of radiation, more than ten times what most people experience in an entire year on Earth"

21. ADVACAM, a Prague company founded in 2013, came out of the Medipix work at CERN.
    source: https://advacam.com/company/
    quote: "Founded in 2013, our breakthrough technology grew from research as part of the original scientific collaboration for high-energy physics launched in the 1990s at CERN"
    bank: ktbest-advacam

22. Colour X-ray: with Medipix3 each pixel sorts photons by energy, so materials in the body show as different colours. In 2018, MARS Bioimaging (New Zealand) made the first 3D colour X-ray scan of a human with it.
    source: https://itt.cern/first-3d-colour-x-ray-of-a-human-using-cern-technology/ (bank URL https://kt.cern/?p=1333 redirects here)
    quote: "a New-Zealand company that scanned, for the first time, a human body using a breakthrough colour medical scanner based on the Medipix3 technology developed at CERN"
    bank: gave-medipix-mars-2018

23. Back to particle physics: VeloPix, the readout chip of LHCb's upgraded vertex detector, is based on Timepix3.
    source: https://medipix.web.cern.ch/high-energy-physics/ (bank URL https://medipix.web.cern.ch/?p=994 redirects here)
    quote: "A direct 'spin back' to high-energy physics is VELOpix, based on Timepix3."
    bank: lhcb-velopix (its numbers, 900 million hits/s and >4 MGy, are not on this page; not re-verified)

24. Medipix/Timepix chips hold 30 active commercial licences.
    bank: ktbest-medipix-licences (source_url https://kt-report-2025.web.cern.ch/wp-content/uploads/2026/04/CERN-socio-economic-final.pdf; not re-opened)

## Added 15 Dec 2026 (pages read again that day)

25. Medipix2 and Medipix3 act as cameras: they take an image of the particles that hit the pixels while an electronic shutter is open.
    source: https://medipix.web.cern.ch/medipix3
    quote: "Like its predecessor, Medipix2, it acts as a camera taking images based on the number of particles which hit the pixels when the electronic shutter is open."

26. Timepix3's main readout is data-driven; it can also be read out frame by frame. It records arrival time and charge together.
    source: https://medipix.web.cern.ch/medipix3
    quote: "Timepix3 uses a data driven architecture to send hot information off chip." / "For imaging applications and for calibrations the possibility exists of operating in frame-based (non-continuous) data readout mode." / "simultaneous 10 bit ToT and 18 bit TOA"

27. Medipix2 and Timepix collect either electrons or holes, so they work with various sensor materials.
    source: https://medipix.web.cern.ch/medipix2/
    quote: "Electron or hole collection -> compatible with various sensor materials"

Also read again: fact 19's page names HERA ("The chips form part of NASA's Hybrid Electronic Radiation Assessor (HERA) system which is designed to monitor the radiation environment inside the Orion spacecraft."), and fact 17's page says testing on the space station began in 2012, which the text now says ("first tested").

## Gaps

- No page read says in so many words that the first Timepix (2006) is read out frame by frame. The `a-frame` step therefore says it of the Medipix chips (fact 25) and of the model.
- Which charge a given Timepix sensor collects depends on the sensor (fact 27). The model draws p-type pixels in n-type silicon, as fact 1's quote describes, and the text says "as drawn here".

- No CERN/Medipix page gives a 300 µm sensor specifically for Timepix. Fact 4 gives the typical silicon thickness (PDG).
- Artemis I HERA dose results (bank: gave-timepix-artemis) were not re-checked.

## Sources

- CERN Courier, "Watch out for hybrid pixels" (Ballabriga, Campbell, Llopart, 2024): https://cerncourier.com/a/watch-out-for-hybrid-pixels/
- Medipix Collaboration, Medipix1: https://medipix.web.cern.ch/medipix1
- Medipix Collaboration, Medipix2 and Timepix: https://medipix.web.cern.ch/medipix2/
- Medipix Collaboration, Medipix3 and Timepix3: https://medipix.web.cern.ch/medipix3
- Medipix Collaboration, Medipix4 and Timepix4: https://medipix.web.cern.ch/medipix4
- Medipix Collaboration, High-energy physics: https://medipix.web.cern.ch/high-energy-physics/
- Particle Data Group, "Particle detectors at accelerators" (2024): https://pdg.lbl.gov/2024/reviews/rpp2024-rev-particle-detectors-accel.pdf
- CERN, "CERN Timepix chips fly to the Moon": https://home.cern/cern-timepix-chips-fly-moon/
- CERN ITT, "NASA, CERN Timepix technology advances miniaturized radiation detection": https://itt.cern/nasa-cern-timepix-technology-advances-miniaturized-radiation-detection/
- CERN ITT, "First 3D colour X-ray of a human using CERN technology": https://itt.cern/first-3d-colour-x-ray-of-a-human-using-cern-technology/
- ADVACAM, Company: https://advacam.com/company/
