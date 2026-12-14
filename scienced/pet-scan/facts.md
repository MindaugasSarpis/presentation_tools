# PET scan: verified facts

Checked 2026-12-14. Quotes are copied from the page cited. "derived" means
arithmetic on sourced numbers, not a quote.

## Mechanism

1. PET is a nuclear-medicine scan: a small amount of a radioactive tracer is injected and a camera plus a computer show how organs and tissues are working.
   source: https://www.radiologyinfo.org/en/info/pet
   quote: "Positron emission tomography (PET) uses small amounts of radioactive materials called radiotracers or radiopharmaceuticals, a special camera and a computer to evaluate organ and tissue functions."

2. The most common tracer is 18F-FDG, a glucose look-alike. Cancer cells use more glucose, so they light up.
   source: https://www.radiologyinfo.org/en/info/pet
   quote: "The most common radiotracer is F-18 fluorodeoxyglucose (FDG), a molecule similar to glucose. Cancer cells are more metabolically active and may absorb glucose at a higher rate."

3. Fluorine-18 has a half-life of about 110 minutes, so FDG has to be made close to where it is used, and quickly.
   source: https://www-pub.iaea.org/MTCD/Publications/PDF/Pub1515_Web.pdf
   quote: "The 110 minute half-life of 18F necessitates the application of QC test procedures that can be completed in a relatively short time period."

4. 18F is made in a cyclotron by firing protons at water enriched in oxygen-18 (the 18O(p,n)18F reaction).
   source: https://www-pub.iaea.org/MTCD/Publications/PDF/Pub1515_Web.pdf
   quote: "[18F]fluoride production: 18O(p,n)18F Irradiation of oxygen-18 enriched water in the water targets attached to the cyclotron by a beam of protons."

5. The decaying nucleus emits a positron, the electron's antiparticle. When it meets an electron, both annihilate into energy in the form of photons.
   source: https://www.nibib.nih.gov/science-education/science-topics/nuclear-medicine
   quote: "the decay of the radiolabels used with PET scans produces small particles called positrons — particles with the same mass as electrons but oppositely charged. When positrons react with electrons in the body, the two particles combine and annihilate each other"

6. The positron travels a short distance before it annihilates. For 18F this is typically under 0.5 mm; for other isotopes it can be several mm.
   source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
   quote: "For fluorine-18 (18F), which emits relatively low-energy positrons, this distance is typically less than 0.5 mm. For most other radionuclides the range is higher and can reach values as high as several mm."

7. Annihilation gives two 511 keV photons flying back to back. They are not exactly 180° apart: the spread is about 0.2°, which blurs the image by about 1.8 mm in an 80 cm ring.
   source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
   quote: "the two 511 keV photons are not emitted exactly 180° apart, an effect called non-colinearity. Rather, there is a distribution of about 0.2° around the 180° mean value." / "Assuming a detector ring diameter of 80 cm, the blurring from this effect is ~1.8 mm."

8. Each detector is a dense scintillator crystal coupled to a light sensor. A 511 keV photon gives a short flash of visible light, which the photodetector turns into an electrical pulse.
   source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
   quote: "The basic detection unit used in almost all PET scanners is a scintillation detector, consisting of a dense scintillator crystal coupled to a sensitive light detector (photodetector)."

9. A clinical scanner: crystals about 3–4 mm across and 15–25 mm deep, read by silicon photomultipliers (SiPMs) in most current systems, in rings 80–90 cm across, covering 15–30 cm of the body along its length.
   source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
   quote: "scintillation crystals typically with dimensions of 3–4 mm on a side by 15–25 mm deep, coupled to sensitive photodetectors (most commonly, silicon photomultipliers (SiPMs)) and arranged in 80–90 cm diameter rings around the subject, while covering an axial extent along the body of 15–30 cm."

10. The crystals are LSO/LYSO (lutetium-based) or BGO (bismuth germanate). Older systems read them with photomultiplier tubes (PMTs).
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
    quote: "typically 18–25 mm thick crystals of lutetium (yttrium) oxyorthosilicate (L(Y)SO) or bismuth germanate (BGO) scintillators" / "coupled to a set of photodetectors such as silicon photomultipliers (SiPMs) or photomultiplier tubes (PMTs)"

11. LSO/LYSO light fades in about 40 ns, BGO in about 300 ns; the faster crystal makes time-of-flight possible.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC7680401/
    quote: "allowed for better TOF resolution due to their faster decay constant (40 ns, compared to 300 ns for BGO)"

12. Coincidence: two hits within a few nanoseconds of each other (about ±2 ns in clinical imaging) are taken as the two photons from one decay, somewhere on the line between the two detectors.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
    quote: "The detection of two events in the scanner at approximately the same time (e.g. within +/− 2 ns for clinical imaging) signifies the likely detection of both annihilation photons emitted following a decay from the positron-emitting source somewhere along the path between the coincident detectors"

13. A scan collects about 10 million to 100 million (10^7–10^8) such events.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
    quote: "On the order of 10 7 to 10 8 decay events are collected by detectors that surround"

14. The line between two hit detectors is the line of response (LOR). The counts on all lines are sorted into a sinogram, named because a single point source traces a sine curve in it.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC3039307/
    quote: "The collections of all projections for all angles are further organized into a sinogram" / "The name 'sinogram' comes from the fact that a single point in f(x, y) traces a sinusoid in the projection space."

15. Reconstruction: filtered back-projection is the most common analytic method. OSEM, an iterative method, is the most widely used in practice.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC3039307/
    quote: "Filtered backprojection is the most common method for analytic image reconstruction." / "OSEM is currently the most widely use iterative reconstruction method."

16. Time-of-flight (TOF): light covers about 30 cm per nanosecond, so the arrival-time difference changes by about 67 ps for each cm the annihilation point moves along the line.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
    quote: "as light travels at about 30 cm per nanosecond, the difference in arrival time changes by only ~67 picoseconds per 1 cm difference in location."

17. Position uncertainty along the line is Δx = c·Δt/2. Derived: 400 ps → about 6 cm; 214 ps → about 3.2 cm. TOF narrows each event to a segment of the line; the scan still needs reconstruction.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC9364348/
    quote: "where Δ X = ( c ⋅ Δ T / 2 ) is the annihilation coordinate uncertainty along each line of response"

18. Timing has improved from 500–600 ps in the first commercial TOF systems to under 400 ps. SiPM-based scanners reach 215–250 ps.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
    quote: "improvements from the 500–600 ps timing resolution of the earliest systems to well under 400 ps for the very latest generation systems"
    also: https://pmc.ncbi.nlm.nih.gov/articles/PMC7680401/ ("TOF resolutions of 215–250 ps have been achieved when small crystals are coupled to … silicon photomultipliers (SiPMs)")

19. Modern clinical scanners resolve 3–5 mm. Preclinical scanners for rodents resolve 1–2 mm.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
    quote: "Most modern systems achieve a reconstructed spatial resolution of 3–5 mm in each direction"

20. A current scanner has about 35,000 detector elements. The first total-body scanner, EXPLORER, is 2 m long and has 560,000.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC5374360/
    quote: "contain the order of 35,000 individual detector elements. Currently, the first total-body PET scanner, the EXPLORER, is being built, which is 2 m in axial length and contains 560,000 individual detector elements"

21. uEXPLORER (total-body): ring 78.6 cm across, 194 cm long, 564,480 LYSO crystals read by SiPMs. It has been in clinical and research use since August 2018.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC7680401/
    quote: "a ring diameter of 78.6 cm and an axial extent of 194 cm. There are a total of 13,440 modules (564,480 crystals)" / "has been in use for clinical and research studies since August, 2018"

22. In PET/CT, the CT image gives the anatomy and also the attenuation map used to correct the PET data.
    source: https://pmc.ncbi.nlm.nih.gov/articles/PMC3039307/
    quote: "Combined PET-CT scanners provide another solution to this problem. A 511 keV attenuation map can be generated from the CT image."

23. Dose: a whole-body PET/CT gives about 22.7 mSv effective dose, roughly 7.6 years of natural background. Most of it can come from the CT, depending on the protocol.
    source: https://www.radiologyinfo.org/en/info/safety-xray
    quote: "Positron Emission Tomography–Computed Tomography (PET/CT) Whole body protocol 22.7 mSv 7.6 years"
    (The IAEA's figure of about 8 mSv for the PET part alone could not be opened; that page returns HTTP 402. UNVERIFIED.)

## History: CERN and PET/CT

24. In early summer 1977 at CERN, Alan Jeavons (detector: a high-density avalanche chamber) and David Townsend (reconstruction software) made a PET image of a mouse that radiobiologist Marilena Bianchi had injected. The result was shown at a conference in October 1977.
    source: https://itt.cern/forty-years-since-the-first-pet-image-at-cern/ (bank URL https://kt.cern/?p=1341 redirects here)
    quote: "Jeavons had developed a new detector, based on a high-density avalanche chamber" / "The first mouse scan taken with a PET camera," / "The findings were then presented at a conference in October 1977."
    bank: gave-pet-mouse-1977, ktbest-pet-1977

25. CERN's own wording: PET was not invented at CERN, but the work there made a major contribution.
    source: https://itt.cern/forty-years-since-the-first-pet-image-at-cern/
    quote: "PET was not invented at CERN, but the work carried out by Jeavons and Townsend made a major contribution to its development"
    bank: ktbest-pet-1977 (that entry's "1,000 PET/CT scanners by 2005" is not on this page; left out)

26. Townsend was at CERN from 1970 for eight years, then at Geneva's Cantonal Hospital from 1979 to 1993, where he saw the value of combining PET with CT. The Partial Ring Tomograph prototype was built at CERN in 1989–1990.
    source: https://cerncourier.com/a/pet-and-ct-a-perfect-fit/
    quote: "Townsend began his eight years at CERN in 1970. While working at the Cantonal Hospital in Geneva from 1979 to 1993, he recognised the importance of combining the functionality of PET with that of computed tomography (CT)." / "The Partial Ring Tomograph (PRT), was developed at CERN from 1989 to 1990"
    bank: gave-pet-hospital-prt

27. The PET/CT scanner was developed by Townsend's team at the University of Pittsburgh with Ronald Nutt of CTI PET Systems. The first clinical PET/CT images were shown in 1998. TIME named it "Medical Invention of the Year" in December 2000, and the first commercial Siemens Biograph PET/CT was installed in Pittsburgh by mid-2001.
    source: https://www.siemens-healthineers.com/en-uk/molecular-imaging/news/pet-ct-25-anniversary
    quote: "At the 1998 Society of Nuclear Medicine (SNM) annual meeting in Toronto, Canada, Townsend shared the first clinical PET/CT images" / "In December of the same year, the PET/ CT concept and prototype design was honored by TIME magazine as "Medical Invention of the Year."" / "By mid-2001, the first commercially available Siemens Biograph PET/CT system was installed at the University of Pittsburgh."
    bank: gave-petct-2000

## Gaps

- I found no source for the number of crystals or the ring diameter of a specific commercial scanner. Use the typical figures in facts 9 and 20.
- The coincidence window on uEXPLORER varies from 4.5 to 6.9 ns with path length (PMC7680401), a wider window than the ±2 ns quoted in fact 12. "A few ns" covers both.

## Sources

- RadiologyInfo.org, "PET/CT": https://www.radiologyinfo.org/en/info/pet
- RadiologyInfo.org, "Radiation Dose from X-Ray and CT Exams": https://www.radiologyinfo.org/en/info/safety-xray
- NIBIB (NIH), "Nuclear Medicine": https://www.nibib.nih.gov/science-education/science-topics/nuclear-medicine
- IAEA (2012), "Cyclotron Produced Radionuclides: Guidance on Facility Design and Production of [18F]FDG": https://www-pub.iaea.org/MTCD/Publications/PDF/Pub1515_Web.pdf
- Berg & Cherry, "Innovations in instrumentation for positron emission tomography" (PMC): https://pmc.ncbi.nlm.nih.gov/articles/PMC5986096/
- "Scanner design considerations for long axial field-of-view PET systems" (PMC): https://pmc.ncbi.nlm.nih.gov/articles/PMC7680401/
- "Advances in Detector Instrumentation for PET" (PMC): https://pmc.ncbi.nlm.nih.gov/articles/PMC9364348/
- Alessio & Kinahan et al., "Image reconstruction for PET/CT scanners: past achievements and future challenges" (PMC): https://pmc.ncbi.nlm.nih.gov/articles/PMC3039307/
- Jones & Townsend, "History and future technical innovation in positron emission tomography" (PMC): https://pmc.ncbi.nlm.nih.gov/articles/PMC5374360/
- CERN ITT, "Forty years since the first PET image at CERN": https://itt.cern/forty-years-since-the-first-pet-image-at-cern/
- CERN Courier, "PET and CT: a perfect fit": https://cerncourier.com/a/pet-and-ct-a-perfect-fit/
- Siemens Healthineers, "25 years of PET/CT": https://www.siemens-healthineers.com/en-uk/molecular-imaging/news/pet-ct-25-anniversary
