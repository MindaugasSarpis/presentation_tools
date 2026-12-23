// The masses and widths this explainer uses, as lines of the Particle Data Group's machine-readable table of the 2026
// edition of the Review of Particle Physics, copied byte for byte (the PDG's own format: masses and widths in GeV).
//   https://pdg.lbl.gov/2026/mcdata/mass_width_2026.txt  (sha256 bc0f63b6ad65657ecacaa9d5df87b06a4076d7e3a14372bf9052b58fab62ac17,
//   "generated on 11-May-2026"; read on 23 Dec 2026). Columns as the file's header gives them: 1-8 the Monte Carlo id,
//   34-51 the mass, 71-88 the width, 108-128 the name and charge. Nothing here is typed by hand: test/dalitz-plot.test.mjs
//   checks each line against that file when it is at hand ($DALITZ_PDG_FILE).
export const PDG_FILE = { url: "https://pdg.lbl.gov/2026/mcdata/mass_width_2026.txt", sha256: "bc0f63b6ad65657ecacaa9d5df87b06a4076d7e3a14372bf9052b58fab62ac17", edition: 2026 };
export const LINES = [
  "     211                          1.3957039E-01     +1.8E-07 -1.8E-07  2.5284E-17        +5.0E-21 -5.0E-21 pi                  +",
  "     333                          1.019460E+00      +1.6E-05 -1.6E-05  4.249E-03         +1.3E-05 -1.3E-05 phi(1020)           0",
  "     321                          4.93677E-01       +1.5E-05 -1.5E-05  5.317E-17         +9.0E-20 -9.0E-20 K                   +",
  "     310                          4.97611E-01       +1.3E-05 -1.3E-05  7.3508E-15        +2.9E-18 -2.9E-18 K(S)                0",
  "     421                          1.86484E+00       +4.0E-05 -4.0E-05  1.604E-12         +4.0E-15 -4.0E-15 D                   0",
  "     431                          1.96835E+00       +7.0E-05 -7.0E-05  1.313E-12         +6.0E-15 -6.0E-15 D(s)                +",
  "     443                          3.096900E+00      +6.0E-06 -6.0E-06  9.26E-05          +1.7E-06 -1.7E-06 J/psi(1S)           0",
  "    2212                          9.3827208943E-01  +2.9E-10 -2.9E-10  0.E+00            +0.0E+00 -0.0E+00 p                   +",
  "    5122                          5.61957E+00       +1.6E-04 -1.6E-04  4.493E-13         +2.8E-15 -2.8E-15 Lambda(b)           0",
];
/** { id: { mass, width, name } } in GeV, read from LINES by the columns of the file's header. */
export const PDG = Object.fromEntries(LINES.map((l) => {
  const id = parseInt(l.slice(0, 8), 10), mass = parseFloat(l.slice(33, 51)), w = l.slice(70, 88).trim();
  return [id, { mass, width: w ? parseFloat(w) : null, name: l.slice(107).trim().replace(/\s+/g, " ") }];
}));
/** The masses in GeV, by name. */
export const M = {
  Ds: PDG[431].mass, D0: PDG[421].mass, Lb: PDG[5122].mass,
  K: PDG[321].mass, pi: PDG[211].mass, KS: PDG[310].mass, Jpsi: PDG[443].mass, p: PDG[2212].mass,
  phi: PDG[333].mass,
};
export const WIDTH = { phi: PDG[333].width };
