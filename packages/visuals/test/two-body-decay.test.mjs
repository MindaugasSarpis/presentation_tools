// two-body-decay (1.0.0, new on 23 Dec 2026): the kinematics computed again by other formulas, the numbers the
// steps' text quotes compared with the computed ones, and the build compared with its pins.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { ROOT, loadVisuals, problems } from '../lib/manifest.mjs'
import { compileScene } from '../lib/engine/compile.mjs'
import { buildBare, STAGE_NODE } from '../lib/engine/targets/scienced.mjs'
import { readGlb } from '../lib/scienced/gltf.mjs'
import { mathProbe, MATH_PROBE } from '../lib/scienced/shapes.mjs'
import { sciencedCheckout } from '../lib/scienced/checkout.mjs'
import { MASS, WIDTH, kallen, pstar, estar, boost, decay, invariantMass, meanLife, meanFlight, mulberry32, isotropic, add4, mass4, HBAR_MEV_S, C_M_PER_S } from '../two-body-decay/lib/kinematics.mjs'
import { LAB, MINV, PEAK, CARTS, ISO, labDecay, minvDecays, peakSample, isoDirections, resolution } from '../two-body-decay/lib/decays.mjs'

const DIR = join(ROOT, 'two-body-decay')
const sha = (b) => createHash('sha256').update(b).digest('hex')
const rel = (a, b) => Math.abs(a - b) / Math.abs(b)
const spec = parse(readFileSync(join(DIR, 'scene.yaml'), 'utf8'))
const text = (id) => { const t = spec.presets[id].text; return [t.title, t.body, ...(t.facts || []).map((f) => `${f.label}: ${f.value}`), ...(t.labels || []).map((l) => l.text)].join('\n') }
const has = (id, s) => assert.ok(text(id).includes(s), `${id}: the text should say '${s}'`)
const fix = (x, n) => x.toFixed(n)

let hasScienced = true
try { sciencedCheckout() } catch { hasScienced = false }
const NO_BUILD = (!hasScienced && 'no Scienced checkout at the pinned commit') || (mathProbe() !== MATH_PROBE.value && 'the bytes need Node 24')

const DECAYS = [['B0', 'K+', 'pi+'], ['B0', 'J/psi', 'K0'], ['D*+', 'D0', 'pi+'], ['J/psi', 'mu', 'mu'], ['J/psi', 'e', 'e'], ['H', 'gamma', 'gamma']]

test('p*: the factored formula, Källén\'s function and √(E₁² − m₁²) agree; E₁ + E₂ = M; the PDG summary tables\' values', () => {
  for (const [P, a, b] of DECAYS) {
    const M = MASS[P], m1 = MASS[a], m2 = MASS[b], p = pstar(M, m1, m2)
    const viaKallen = Math.sqrt(kallen(M * M, m1 * m1, m2 * m2)) / (2 * M)
    const E1 = estar(M, m1, m2), viaEnergy = Math.sqrt(E1 * E1 - m1 * m1)
    // squaring E = √(p² + m₁²) + √(p² + m₂²) once by hand, for p²: p² = (M² − m₁² − m₂²)²/4M² − m₁²m₂²/M²
    const viaSquares = Math.sqrt(((M * M - m1 * m1 - m2 * m2) ** 2) / (4 * M * M) - (m1 * m1 * m2 * m2) / (M * M))
    for (const q of [viaKallen, viaEnergy, viaSquares]) assert.ok(rel(q, p) < 1e-12, `${P} → ${a} ${b}: ${q} vs ${p}`)
    assert.ok(rel(Math.hypot(p, m1) + Math.hypot(p, m2), M) < 1e-14, 'energy conserved')
    assert.ok(rel(E1 + estar(M, m2, m1), M) < 1e-14)
  }
  // the PDG listing's p for each decay, MeV/c (the numbers the course notes quote: 2615, 1683, 39)
  assert.equal(Math.round(pstar(MASS.B0, MASS['K+'], MASS['pi+'])), 2615)
  assert.equal(Math.round(pstar(MASS.B0, MASS['J/psi'], MASS.K0)), 1683)
  assert.equal(Math.round(pstar(MASS['D*+'], MASS.D0, MASS['pi+'])), 39)
  assert.throws(() => pstar(1000, 600, 500), /no decay/)
})

test('the boost: the daughters\' invariant mass is the parent\'s to 1e-9 and their momenta add up to the parent\'s', () => {
  const rnd = mulberry32(5)
  for (let i = 0; i < 500; i++) {
    const [P, a, b] = DECAYS[i % DECAYS.length]
    const M = MASS[P], m1 = MASS[a], m2 = MASS[b], mom = 10 ** (rnd() * 6), Pv = isotropic(rnd).map((x) => x * mom)
    const d = decay(M, m1, m2, Pv, isotropic(rnd))
    const sum = add4(d.lab[0], d.lab[1])
    assert.ok(rel(mass4(sum), M) < 1e-9, `mass ${mass4(sum)} vs ${M}`)
    assert.ok(Math.hypot(sum[1] - Pv[0], sum[2] - Pv[1], sum[3] - Pv[2]) <= 1e-9 * Math.hypot(M, mom))
    assert.ok(rel(sum[0], Math.hypot(M, mom)) < 1e-12)
    // each daughter stays on its mass shell
    if (m1 > 1) assert.ok(rel(mass4(d.lab[0]), m1) < 1e-6)
    // the boost back by −P returns the rest frame
    const back = boost(d.lab[0], M, Pv.map((x) => -x))
    for (let k = 0; k < 4; k++) assert.ok(Math.abs(back[k] - d.rest[0][k]) <= 1e-8 * Math.hypot(M, mom))
  }
})

test('the decays drawn: their numbers, and the text that quotes them', () => {
  const bk = [MASS.B0, MASS['K+'], MASS['pi+']], p = pstar(...bk), EK = estar(...bk), Epi = MASS.B0 - EK
  has('same-momentum', `${fix(p, 1)} MeV/c`); has('energy', `${fix(EK, 1)} MeV`); has('energy', `${fix(Epi, 1)} MeV`)
  has('same-momentum', `${fix(p / EK, 3)} c`); has('same-momentum', `${fix(p / Epi, 4)} c`)
  has('same-momentum', `${fix(MASS['K+'] / MASS['pi+'], 1)} times heavier`)
  has('energy', `mc² = ${fix(MASS['K+'], 1)} MeV`); has('energy', `${fix(EK + Epi, 1)} MeV`)
  has('masses-fix', `${fix(pstar(MASS.B0, MASS['J/psi'], MASS.K0), 1)} MeV/c`)
  has('masses-fix', `${fix(pstar(MASS['D*+'], MASS.D0, MASS['pi+']), 1)} MeV/c`)
  has('masses-fix', `${fix(MASS['D*+'] - MASS.D0 - MASS['pi+'], 2)} MeV`)
  has('any-direction', `${ISO.decays} computed decays`); has('any-direction', `${fix(p, 1)} MeV/c`)
  // the moving B0
  const L = labDecay(), [k, pi] = L.lab, deg = (q) => Math.atan2(q[2], q[1]) * 180 / Math.PI
  has('moving-parent', `${LAB.P / 1000} GeV/c`); has('moving-parent', `at ${LAB.thetaStarDeg}°`)
  has('moving-parent', `${fix(Math.hypot(k[1], k[2], k[3]) / 1000, 1)} GeV/c`); has('moving-parent', `${fix(Math.hypot(pi[1], pi[2], pi[3]) / 1000, 1)} GeV/c`)
  has('moving-parent', `${fix(deg(k), 1)}°`); has('moving-parent', `${fix(-deg(pi), 1)}°`); has('moving-parent', `${fix(deg(k) - deg(pi), 1)}°`)
  assert.ok(rel(invariantMass(k.slice(1), MASS['K+'], pi.slice(1), MASS['pi+']), MASS.B0) < 1e-9)
  // the flight: βγcτ, with τ = ħ/Γ from the PDG table; PDG Live's mean life (2026) is 1.5116 ps
  const bg = LAB.P / MASS.B0, ctau = C_M_PER_S * HBAR_MEV_S / WIDTH.B0
  assert.ok(rel(meanLife('B0'), 1.5116e-12) < 5e-4)
  assert.ok(rel(meanFlight(LAB.P, 'B0'), bg * ctau) < 1e-14)
  has('detector', `${fix(bg, 1)} × ${fix(ctau * 1000, 3)} mm = ${fix(bg * ctau * 1000, 1)} mm`); has('detector', '1.512 ps'); has('b-decay', '1.512 ps')
  // the four decays of minv: one mass
  const md = minvDecays()
  assert.deepEqual(md.map((d) => d.P), MINV.P)
  for (const d of md) assert.ok(rel(d.m, MASS.B0) < 1e-9, String(d.m))
  has('invariant-mass', `B0 momenta drawn: ${MINV.P.map((P) => P / 1000).join(', ')} GeV/c`); has('invariant-mass', `Mass of each pair: ${fix(MASS.B0, 2)} MeV/c²`)
  // the J/psi
  has('jpsi', `${fix(pstar(MASS['J/psi'], MASS.mu, MASS.mu), 1)} MeV/c`)
  has('jpsi', `${fix(meanLife('J/psi') * 1e21, 1)} × 10⁻²¹ s`)
  has('jpsi', `${fix(meanFlight(100000, 'J/psi') * 1e9, 2)} nm`)
  assert.ok(meanFlight(100000, 'J/psi') < 1e-10, 'less than a tenth of a nanometre')
  has('discovery-1974', `${fix(pstar(MASS['J/psi'], MASS.e, MASS.e), 1)} MeV/c`)
  has('what-for', `${fix(MASS.H / 2 / 1000, 1)} GeV/c`)
  // the carts
  assert.equal(CARTS.mA * CARTS.vA, CARTS.mB * CARTS.vB)
  has('carts', `${CARTS.mA} kg cart leaves at ${CARTS.vA} m/s`); has('carts', `${CARTS.mB} kg cart at ${CARTS.vB} m/s`)
  has('carts', `${fix(CARTS.mA * CARTS.vA, 1)} kg·m/s`)
  // the directions of iso: unit vectors, no preferred direction (the mean is near 0)
  const u = isoDirections(), mean = [0, 1, 2].map((i) => u.reduce((s, v) => s + v[i], 0) / u.length)
  assert.equal(u.length, ISO.decays)
  for (const v of u) assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-12)
  assert.ok(Math.hypot(...mean) < 3 / Math.sqrt(u.length), String(mean))
})

test('the peak: computed muon pairs, their masses round M, the width the text quotes', () => {
  const s = peakSample()
  assert.equal(s.signal.length, PEAK.decays)
  assert.equal(s.random.length, PEAK.decays * PEAK.mixed)
  const mean = s.signal.reduce((a, b) => a + b) / s.signal.length
  const sd = Math.sqrt(s.signal.reduce((a, b) => a + (b - mean) ** 2, 0) / s.signal.length)
  assert.ok(Math.abs(mean - MASS['J/psi']) < 1.5, `mean ${mean}`)
  has('peak', `${fix(sd, 0)} MeV/c²`); has('peak', `${PEAK.decays} J/ψ decays`); has('peak', `${PEAK.bin} MeV/c²`)
  // the resolution: 0.5 % below 20 GeV/c, 0.8 % from 100 GeV/c on (LHCb detector performance, sec. 2.2.2)
  assert.equal(resolution(10000), 0.005); assert.equal(resolution(100000), 0.008); assert.equal(resolution(300000), 0.008)
  // the spread is the resolution's alone (without the errors each pair gives M), so all of them stay inside ±150 MeV/c²
  assert.equal(s.hs.reduce((a, b) => a + b), PEAK.decays, 'every pair from one J/psi falls in the window')
})

test('two-body-decay: a kind-scienced unit from its spec (one draft part, one escape); the build is the pinned bytes, not published', { skip: NO_BUILD }, async () => {
  const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === 'two-body-decay')
  assert.equal(v.spec, 'scene.yaml')
  assert.deepEqual(problems(v), [])
  const res = compileScene(DIR)
  assert.deepEqual(res.scene.parts.filter((p) => p.form === 'gltf-builder').map((p) => [p.id, p.module]), [['world', 'world.mjs']])
  const pin = (f) => v.build.outputs[`two-body-decay-${v.version}.${f}`].sha256
  const b = await buildBare(DIR)
  assert.equal(sha(b.glb), pin('glb'))
  assert.equal(sha(b.explainer), pin('explainer.json'))
  assert.equal(sha(b.stats), pin('stats.json'))
  assert.ok(b.glb.length < 1.5 * 1024 * 1024, `${b.glb.length} B`)
  const json = readGlb(b.glb).json
  assert.deepEqual(json.nodes.find((n) => n.name === STAGE_NODE).extras, { stageBackground: '#050507', fog: false })
  assert.deepEqual(json.extensionsUsed.filter((e) => /grain|instanc/i.test(e)), [], 'plain meshes only')
  assert.deepEqual(v.scienced.published, [])
  assert.equal(v.scienced.url, undefined)
})

// every viewer shows scene labels and fact labels in capitals: no lowercase Greek letters, no case-sensitive units
test('labels read correctly in capitals', () => {
  const bad = /[α-ω]|\b(?:[kMGT]?eV|mm|nm|kg|ps|fs|m\/s|mc²)\b|\/c/
  for (const [id, p] of Object.entries(spec.presets)) {
    for (const l of p.text.labels || []) assert.ok(!bad.test(l.text), `${id}: label ${l.text}`)
    for (const f of p.text.facts || []) assert.ok(!bad.test(f.label), `${id}: fact label ${f.label}`)
  }
})
