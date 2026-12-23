// __ID__: the build is its pins, the text's numbers are the computed ones, the labels read in capitals.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadVisuals, problems } from 'slidev-addon-visuals/lib/manifest.mjs'
import { compileScene } from 'slidev-addon-visuals/lib/engine/compile.mjs'
import { buildBare } from 'slidev-addon-visuals/lib/engine/targets/scienced.mjs'
import { mathProbe, MATH_PROBE } from 'slidev-addon-visuals/lib/scienced/shapes.mjs'
import { sciencedCheckout } from 'slidev-addon-visuals/lib/scienced/checkout.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIR = join(ROOT, '__ID__')
const sha = (b) => createHash('sha256').update(b).digest('hex')
let NO_BUILD = false
try { sciencedCheckout() } catch (e) { NO_BUILD = e.message }
if (!NO_BUILD && mathProbe() !== MATH_PROBE.value) NO_BUILD = `the bytes need Node 24 (${process.version})`

test('__ID__: the text quotes the computed period', async () => {
  const { PENDULUM } = await import(join(DIR, 'world.mjs'))
  const T = 2 * Math.PI * Math.sqrt(PENDULUM.length / PENDULUM.g)
  assert.ok(Math.abs(T - 2.006) < 5e-4, String(T))
  const steps = compileScene(DIR).scene.presets
  assert.match(steps.period.text.body, new RegExp(`period is ${T.toFixed(2)} s`))
  assert.ok(steps.period.text.facts.some((f) => f.value === `${T.toFixed(2)} s`))
})

test('__ID__: labels read in capitals (no symbols, no lowercase units)', () => {
  const { presets } = compileScene(DIR).scene
  for (const [id, p] of Object.entries(presets)) for (const l of [...(p.text?.labels || []), ...(p.text?.facts || [])]) {
    assert.doesNotMatch(l.text ?? l.label, /[α-ω]|\b(mm|cm|ms|MeV|GeV)\b/, `${id}: ${l.text ?? l.label}`)
  }
})

test('__ID__: the build is the pinned bytes', { skip: NO_BUILD }, async () => {
  const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === '__ID__')
  assert.deepEqual(problems(v), [])
  const b = await buildBare(DIR)
  const pin = (f) => v.build.outputs[`__ID__-${v.version}.${f}`]?.sha256
  assert.equal(sha(b.glb), pin('glb'))
  assert.equal(sha(b.explainer), pin('explainer.json'))
  assert.ok(b.glb.length <= 1.5 * 1024 * 1024)
})
