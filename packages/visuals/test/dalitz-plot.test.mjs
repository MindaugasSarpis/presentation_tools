// dalitz-plot: the kinematics (dalitz-plot/lib/kin.mjs), the computed decays (lib/samples.mjs), the PDG 2026 masses
// (lib/pdg2026.mjs) and the pinned build. Every number the explainer draws is computed by these modules; the tests
// check them against each other, against limits worked out by hand, and against the A1 notes' own numbers
// (particle_physics_path, topics/A1-dalitz/numbers.json, computed by checks/kin.py, copied here as values).
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, loadVisuals, problems } from '../lib/manifest.mjs'
import { buildBare, STAGE_NODE } from '../lib/engine/targets/scienced.mjs'
import { readGlb } from '../lib/scienced/gltf.mjs'
import { mathProbe, MATH_PROBE } from '../lib/scienced/shapes.mjs'
import { sciencedCheckout } from '../lib/scienced/checkout.mjs'
import * as K from '../dalitz-plot/lib/kin.mjs'
import * as S from '../dalitz-plot/lib/samples.mjs'
import { LINES, PDG_FILE, M } from '../dalitz-plot/lib/pdg2026.mjs'
import { DS, D0, LB, TOY, PHI, samples } from '../dalitz-plot/world.mjs'

const sha = (b) => createHash('sha256').update(b).digest('hex')
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (tol ${tol})`)
let hasScienced = true
try { sciencedCheckout() } catch { hasScienced = false }
const NO_BUILD = (!hasScienced && 'no Scienced checkout at the pinned commit') || (mathProbe() !== MATH_PROBE.value && `the bytes need Node 24 (${process.version})`)
const DECAYS = { 'D_s+ → K+ K− π+': DS, 'D0 → π+ π− K0S': D0, 'Λb0 → K− p J/ψ': LB, 'unequal masses': { M: 2.5, m: [0.2, 0.5, 0.9] } }

test('the masses are the PDG 2026 table\'s lines (and, when the file is at hand, its bytes)', () => {
  assert.equal(M.Ds, 1.96835); assert.equal(M.D0, 1.86484); assert.equal(M.Lb, 5.61957)
  assert.equal(M.K, 0.493677); assert.equal(M.pi, 0.13957039); assert.equal(M.KS, 0.497611)
  assert.equal(M.Jpsi, 3.0969); assert.equal(M.p, 0.93827208943); assert.equal(M.phi, 1.01946)
  const file = process.env.DALITZ_PDG_FILE
  if (!file || !existsSync(file)) return
  const bytes = readFileSync(file)
  assert.equal(sha(bytes), PDG_FILE.sha256)
  const rows = bytes.toString('latin1').split('\n')
  for (const l of LINES) assert.ok(rows.includes(l), `not a line of ${file}: ${l}`)
})

test('the edge two ways: PDG (49.23) at each x, and λ(|p1|², |p2|², |p3|²) = 0 there, < 0 between', () => {
  for (const [name, { M: Mp, m }] of Object.entries(DECAYS)) {
    const [x0, x1] = K.range(Mp, m, '12'), scale = Mp ** 8
    for (let i = 1; i < 200; i++) {
      const x = x0 + (x1 - x0) * i / 200, [lo, hi] = K.edge(Mp, m, x)
      assert.ok(hi > lo, `${name}: y_max > y_min at ${x}`)
      for (const y of [lo, hi]) close(K.triangle(Mp, m, x, y) / scale, 0, 1e-12, `${name}: λ on the edge at x=${x}`)
      assert.ok(K.triangle(Mp, m, x, (lo + hi) / 2) < 0 && K.inside(Mp, m, x, (lo + hi) / 2), `${name}: inside between`)
      const d = (hi - lo) * 1e-3
      assert.ok(!K.inside(Mp, m, x, hi + d) && !K.inside(Mp, m, x, lo - d), `${name}: outside beyond the edge at ${x}`)
      close(hi - lo, K.lineLength(Mp, m, x), 1e-12, `${name}: y_max − y_min = 4 q p3*`)
    }
  }
})

test('the edge touches each of the six lines m_ij = m_i + m_j and m_ij = M − m_k once, at one point', () => {
  for (const [name, { M: Mp, m }] of Object.entries(DECAYS)) {
    const loop = K.edgeLoop(Mp, m, 4000), Sum = K.massSum(Mp, m)
    const coord = { 12: ([x]) => x, 23: ([, y]) => y, 13: ([x, y]) => Sum - x - y }
    for (const pair of ['12', '23', '13']) {
      const [lo, hi] = K.range(Mp, m, pair), v = loop.map(coord[pair]), span = hi - lo
      // the edge stays within the two lines …
      assert.ok(Math.min(...v) >= lo - 1e-9 * span && Math.max(...v) <= hi + 1e-9 * span, `${name} ${pair}: inside its range`)
      // … reaches each, and touches it at one place only (one run of loop points within a hair of the line)
      for (const lim of [lo, hi]) {
        const near = v.map((u) => Math.abs(u - lim) < 2e-3 * span)
        assert.ok(near.some(Boolean), `${name} ${pair}: reaches ${lim}`)
        let runs = 0
        near.forEach((b, i) => { if (b && !near[(i - 1 + near.length) % near.length]) runs++ })
        assert.equal(runs, 1, `${name} ${pair}: touches ${lim} once`)
      }
      // and the touching point of the relabelled pair's x-range ends is on the line, on the edge
      const { m: mm, toPlot } = K.relabel(Mp, m, pair)
      for (const s of K.range(Mp, mm, '12')) {
        const [lo2, hi2] = K.edge(Mp, mm, s)
        close(lo2, hi2, 1e-7 * Sum, `${name} ${pair}: one point at the end of the range`)
        const [x, y] = toPlot(s, lo2)
        close(K.triangle(Mp, m, x, y) / Mp ** 8, 0, 1e-10, `${name} ${pair}: the touching point is on the edge`)
      }
    }
  }
})

test('massless daughters: the plot is the triangle (0, 0), (M², 0), (0, M²)', () => {
  const Mp = 1.7, m = [0, 0, 0]
  assert.deepEqual(K.range(Mp, m, '12'), [0, Mp * Mp])
  for (let i = 1; i < 100; i++) {
    const x = Mp * Mp * i / 100, [lo, hi] = K.edge(Mp, m, x)
    close(lo, 0, 1e-12, 'lower edge y = 0'); close(hi, Mp * Mp - x, 1e-12, 'upper edge x + y = M²')
  }
  close(K.area(Mp, m), Mp ** 4 / 2, 1e-6, 'area M⁴/2')
})

test('the sum rule x + y + z = M² + Σ m_k², and the energies add to M', () => {
  close(K.massSum(DS.M, DS.m), 4.3813, 1e-4, 'D_s: 4.3813 GeV²')
  for (const { M: Mp, m } of Object.values(DECAYS)) {
    const [x0, x1] = K.range(Mp, m, '12')
    for (let i = 1; i < 20; i++) {
      const x = x0 + (x1 - x0) * i / 20, [lo, hi] = K.edge(Mp, m, x), y = (lo + 2 * hi) / 3
      const E = K.energies(Mp, m, x, y)
      close(E[0] + E[1] + E[2], Mp, 1e-12, 'ΣE = M')
      // each pair mass from the energies: m_ij² = M² + m_k² − 2 M E_k
      close(Mp * Mp + m[2] ** 2 - 2 * Mp * E[2], x, 1e-12, 'm12²'); close(Mp * Mp + m[0] ** 2 - 2 * Mp * E[0], y, 1e-12, 'm23²')
      close(Mp * Mp + m[1] ** 2 - 2 * Mp * E[1], K.third(Mp, m, x, y), 1e-12, 'm13²')
    }
  }
})

test('the A1 notes\' numbers (topics/A1-dalitz/numbers.json, MeV), recomputed', () => {
  const { M: Mp, m } = DS, x = M.phi ** 2, [lo, hi] = K.edge(Mp, m, x)
  close(Math.sqrt(lo) * 1e3, 1149.9029238071105, 1e-6, 'ds_phi_lo'); close(Math.sqrt(hi) * 1e3, 1421.1756229061245, 1e-6, 'ds_phi_hi')
  close(x, 1.0392986916, 1e-12, 'ds_x')
  const E = K.energies(Mp, m, x, 1.5).map((e) => e * 1e3)
  close(E[0], 665.0541577537024, 1e-6, 'ds_E1'); close(E[1], 578.175074937447, 1e-6, 'ds_E2'); close(E[2], 725.1207673088506, 1e-6, 'ds_E3')
  const p = K.momenta2(Mp, m, x, 1.5).map((v) => Math.sqrt(v) * 1e3)
  close(p[0], 445.62321799529985, 1e-6, 'ds_p1'); close(p[1], 300.94756511711887, 1e-6, 'ds_p2'); close(p[2], 711.5618268413675, 1e-6, 'ds_p3')
  close(K.cosTheta12(Mp, m, x, 1.5), 0.49037250844248564, 1e-9, 'ds_cos')
  const { q, p3s, E3s } = K.pairFrame(Mp, m, x)
  close(q * 1e3, 126.91608476075834, 1e-6, 'ds_q'); close(p3s * 1e3, 1373.8672648884763, 1e-6, 'ds_p3s'); close(E3s * 1e3, 1380.938505255355, 1e-6, 'ds_E3s')
  close(K.area(Mp, m), 2.3640800989618125, 1e-6, 'ds_area')
  close(100 * K.area(Mp, m) / (Mp ** 4 / 2), 31.49799317096825, 1e-4, 'ds_area_frac: % of the massless triangle M⁴/2')
  close(K.twoBody(Mp, M.phi, M.pi) * 1e3, 711.56, 0.01, 'p*(D_s → φ π)')
})

test('cos θ12 is +1 on the lower edge, −1 on the upper, and yAtCos inverts it', () => {
  for (const { M: Mp, m } of Object.values(DECAYS)) {
    const [x0, x1] = K.range(Mp, m, '12')
    for (let i = 1; i < 20; i++) {
      const x = x0 + (x1 - x0) * i / 20, [lo, hi] = K.edge(Mp, m, x)
      close(K.cosTheta12(Mp, m, x, lo), 1, 1e-9, 'lower'); close(K.cosTheta12(Mp, m, x, hi), -1, 1e-9, 'upper')
      for (const c of [-0.7, 0, 0.3]) close(K.cosTheta12(Mp, m, x, K.yAtCos(Mp, m, x, c)), c, 1e-9, 'inverse')
    }
  }
})

test('|P_2(cos θ)|²: zero at ±1/√3, 1/4 in the middle, 1 at the ends; |P_1|² zero in the middle', () => {
  const c0 = 1 / Math.sqrt(3)
  close(K.legendre(2, c0) ** 2, 0, 1e-30, '+1/√3'); close(K.legendre(2, -c0) ** 2, 0, 1e-30, '−1/√3')
  close(K.legendre(2, 0) ** 2, 0.25, 0, 'middle'); assert.equal(K.legendre(2, 1) ** 2, 1); assert.equal(K.legendre(2, -1) ** 2, 1)
  assert.equal(K.legendre(1, 0), 0)
  // the zeros on the plot of D0 → π+ π− K0S at m(π+π−) = 800 MeV, the numbers facts.md gives
  const x = TOY.mR ** 2
  close(K.yAtCos(D0.M, D0.m, x, c0), 0.89535, 5e-5, 'zero, low'); close(K.yAtCos(D0.M, D0.m, x, -c0), 2.22886, 5e-5, 'zero, high')
  close(K.yAtCos(D0.M, D0.m, x, 0), 1.56210, 5e-5, 'middle')
})

test('the relabelling: the band of a pair is vertical (12), horizontal (23) or diagonal (13) on the plot', () => {
  const Sum = K.massSum(D0.M, D0.m), s = 0.64
  for (const c of [-0.9, 0, 0.9]) {
    const at = (pair) => { const { m, toPlot } = K.relabel(D0.M, D0.m, pair); return toPlot(s, K.yAtCos(D0.M, m, s, c)) }
    close(at('12')[0], s, 1e-12, '(12): x = s'); close(at('23')[1], s, 1e-12, '(23): y = s'); close(Sum - at('13')[0] - at('13')[1], s, 1e-12, '(13): z = s')
    for (const pair of ['12', '23', '13']) assert.ok(K.inside(D0.M, D0.m, ...at(pair), 1e-12), `${pair} inside`)
  }
})

test('the computed decays: none outside the edge, the same points from the same seed, the bounds hold', () => {
  const a = samples(), b = samples()
  for (const [key, { points }] of Object.entries(a)) {
    assert.deepEqual(points, b[key].points, `${key}: seeded`)
    const dec = key === 'flat' || key === 'phi' ? DS : D0
    const out = points.filter(([x, y]) => !K.inside(dec.M, dec.m, x, y, 1e-9 * dec.M ** 8))
    assert.equal(out.length, 0, `${key}: the fraction outside the edge is zero`)
  }
  for (const d of [DS, D0]) {
    const [x0, x1] = K.range(d.M, d.m, '12'), B = S.lineBound(d.M, d.m)
    for (let i = 0; i <= 20000; i++) assert.ok(K.lineLength(d.M, d.m, x0 + (x1 - x0) * i / 20000) <= B, 'line bound')
  }
  // the φ band sits at m(K+K−)² = mφ² within a few widths: its median within 2 mΓ
  const xs = a.phi.points.map(([x]) => x).sort((u, v) => u - v)
  close(xs[xs.length >> 1], PHI.mR ** 2, 2 * PHI.mR * PHI.G, 'φ median')
})

test('dalitz-plot: the spec route gives the pinned files; built, not published', { skip: NO_BUILD }, async () => {
  const dir = join(ROOT, 'dalitz-plot')
  const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === 'dalitz-plot')
  assert.deepEqual(problems(v), [])
  const pin = (f) => v.build.outputs[`dalitz-plot-${v.version}.${f}`].sha256
  const b = await buildBare(dir)
  assert.equal(sha(b.glb), pin('glb'))
  assert.equal(sha(b.explainer), pin('explainer.json'))
  assert.equal(sha(b.stats), pin('stats.json'))
  assert.deepEqual(readGlb(b.glb).json.nodes.find((n) => n.name === STAGE_NODE).extras, { stageBackground: '#050507', fog: false })
  assert.deepEqual(v.scienced.published, [])
})
