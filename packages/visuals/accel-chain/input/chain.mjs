// accel-chain's input: the six machines' places and numbers → chain.json (node input/chain.mjs, from the unit's folder).
// Map coordinates [u east, v north], object units; the sizes are a schematic's, not to scale (the true ones are in
// `size`). The beam goes round the Booster anticlockwise seen from above, the PS clockwise, the SPS anticlockwise, the
// LHC both ways: a transfer line is the tangent the beam leaves one ring on and meets the next on, and between two
// rings of opposite senses it is the short tangent that crosses between them, so a beam comes in on a ring's west
// side and leaves on its east side. The SPS feeds the LHC by two lines (as TI 2 and TI 8), one a beam.
import { writeFileSync } from 'node:fs'

// K: object units a layout unit (the grains look fades a grain nearer than 5 units to the camera: the closest preset stands 7 away)
const K = 3
const r3 = (x) => Math.round(x * 1000) / 1000
// dir: the beam's sense in the ring (1 anticlockwise seen from above, -1 clockwise)
const RINGS = Object.fromEntries(Object.entries({
  psb: { c: [-7.0, 0], r: 0.6, dir: 1 }, ps: { c: [-4.8, 0.3], r: 1.3, dir: -1 }, sps: { c: [-0.5, 0.75], r: 2.7, dir: 1 }, lhc: { c: [8.9, 4.6], r: 7.0, dir: 0 },
}).map(([k, g]) => [k, { c: [r3(g.c[0] * K), r3(g.c[1] * K)], r: r3(g.r * K), dir: g.dir }]))
// the tangent a beam going `from` (±1) round ring a leaves on to go `into` (±1) round ring b: the two tangent points
function tangent(a, b, from, into) {
  const d = [b.c[0] - a.c[0], b.c[1] - a.c[1]], L = Math.hypot(...d), u = [d[0] / L, d[1] / L]
  // the side of the way a → b the beam leaves on: its right going anticlockwise, its left going clockwise
  const w = [from * u[1], -from * u[0]], same = from === into
  const ca = (same ? a.r - b.r : a.r + b.r) / L, cb = Math.sqrt(1 - ca * ca), n = [ca * u[0] + cb * w[0], ca * u[1] + cb * w[1]]
  const s = same ? 1 : -1
  return { pts: [[r3(a.c[0] + a.r * n[0]), r3(a.c[1] + a.r * n[1])], [r3(b.c[0] + s * b.r * n[0]), r3(b.c[1] + s * b.r * n[1])]] }
}
const south = (k) => [RINGS[k].c[0], r3(RINGS[k].c[1] - RINGS[k].r)]
// a ring's words start a little north of its centre, so the three lines stand round the centre
const inside = (k) => [RINGS[k].c[0], r3(RINGS[k].c[1] + 0.6 * RINGS[k].r)]
const linac = { pts: [[-10.0 * K, south('psb')[1]], south('psb')] }

// the numbers: what CERN gives for the beam as it leaves each machine, and its speed there as a share of the speed
// of light. The source's, Linac4's and the Booster's figures are kinetic energies T: β = √(1 − 1/γ²), γ = 1 + T/(m c²).
// The PS's 26 GeV and the SPS's 450 GeV are the beam's momentum p (26 GeV/c, 450 GeV/c): β = p/√(p² + m²c²). The LHC's
// 6.8 TeV is the beam's energy E: β = √(1 − (m c²/E)²). m: the proton's mass (938.272 088 MeV/c², CODATA 2018), or the
// H⁻ ion's (939.294 MeV/c²) for the source and Linac4. Only the PS's figure shows the difference in the digits
// written (99.935 %; read as a kinetic energy it would give 99.939 %).
const M = { p: 938.27208816, h: 939.2941 }
const BETA = {
  kinetic: (T, m) => { const g = 1 + T / m; return Math.sqrt(1 - 1 / (g * g)) },
  momentum: (p, m) => p / Math.hypot(p, m),
  energy: (E, m) => Math.sqrt(1 - (m / E) ** 2),
}
const pct = (b, digits) => `${(b * 100).toFixed(digits)}%`
const stages = [
  { id: 'source', name: 'Ion source', short: 'Source', particle: 'H⁻ ion', energy: '45 keV', given: 'kinetic', MeV: 0.045, m: M.h, digits: 3, size: '' },
  { id: 'linac4', name: 'Linac4', short: 'Linac4', particle: 'H⁻ ion', energy: '160 MeV', given: 'kinetic', MeV: 160, m: M.h, digits: 0, size: '86 m long' },
  { id: 'psb', name: 'Proton Synchrotron Booster', short: 'PSB', particle: 'proton', energy: '2 GeV', given: 'kinetic', MeV: 2000, m: M.p, digits: 1, size: '157 m around' },
  { id: 'ps', name: 'Proton Synchrotron', short: 'PS', particle: 'proton', energy: '26 GeV/c', given: 'momentum', MeV: 26000, m: M.p, digits: 3, size: '628 m around' },
  { id: 'sps', name: 'Super Proton Synchrotron', short: 'SPS', particle: 'proton', energy: '450 GeV/c', given: 'momentum', MeV: 450000, m: M.p, digits: 5, size: 'nearly 7 km around' },
  { id: 'lhc', name: 'Large Hadron Collider', short: 'LHC', particle: 'proton', energy: '6.8 TeV', given: 'energy', MeV: 6800000, m: M.p, digits: 8, size: '26.7 km around' },
].map(({ m, digits, ...s }) => { const b = BETA[s.given](s.MeV, m); return { ...s, beta: b, speed: pct(b, digits) } })

const out = {
  about: 'The LHC injector chain for protons: where each machine is drawn (a schematic, not to scale) and the energy and speed its beam leaves it with.',
  sources: {
    chain: 'https://home.cern/science/accelerators/accelerator-complex',
    linac4: 'https://home.cern/science/accelerators/linear-accelerator-4',
    psb: 'https://home.cern/science/accelerators/proton-synchrotron-booster',
    ps: 'https://home.cern/science/accelerators/proton-synchrotron',
    sps: 'https://home.cern/science/accelerators/super-proton-synchrotron',
    lhc: 'https://home.cern/science/accelerators/large-hadron-collider',
  },
  how: 'the speed from what CERN gives for the beam leaving the machine (`given`, `MeV`): a kinetic energy T: beta = sqrt(1 - 1/gamma^2), gamma = 1 + T/(m c^2); a momentum p: beta = p/sqrt(p^2 + m^2 c^2); an energy E: beta = sqrt(1 - (m c^2/E)^2); m the proton mass (CODATA 2018), or the H- ion\'s for the source and Linac4',
  stages,
  source: [linac.pts[0][0] - 0.2 * K, linac.pts[0][1]],
  rings: RINGS,
  lines: {
    linac: [linac],
    ps: [tangent(RINGS.psb, RINGS.ps, 1, -1)],
    sps: [tangent(RINGS.ps, RINGS.sps, -1, 1)],
    lhc: [tangent(RINGS.sps, RINGS.lhc, 1, 1), tangent(RINGS.sps, RINGS.lhc, 1, -1)],
  },
  // where a machine's words go: beside the source, over the linac and the booster, inside the three larger rings
  at: {
    source: [r3(linac.pts[0][0] - 0.45 * K), linac.pts[0][1]],
    linac4: [r3((linac.pts[0][0] + linac.pts[1][0]) / 2 - 0.3 * K), r3(linac.pts[0][1] + 0.18 * K)],
    psb: [RINGS.psb.c[0], r3(RINGS.psb.c[1] + RINGS.psb.r + 0.15 * K)],
    ps: inside('ps'), sps: inside('sps'), lhc: inside('lhc'),
  },
}
writeFileSync(new URL('./chain.json', import.meta.url), JSON.stringify(out, null, 1) + '\n')
