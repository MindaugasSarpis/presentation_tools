// A deck's own scene spec (README, "A deck's own spec"): a unit folder outside the package
// (test/fixtures/deck-spec/visuals/deck-demo, copied to a temp deck), compiled by the `visuals` bin with --root and by
// slidev-addon-visuals/compile, then registered and built through slidev-addon-visuals/spec, both imported by the
// package's name (its exports map). No GPU: three and a stand-in for slidev-addon-stage (test/helpers/).
import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, cpSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { ROOT } from '../lib/manifest.mjs'

const url = (p) => pathToFileURL(join(ROOT, p)).href
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } })

const FIXTURE = join(ROOT, 'test/fixtures/deck-spec')
function deck() {
  const d = mkdtempSync(join(tmpdir(), 'deck-spec-'))
  cpSync(FIXTURE, d, { recursive: true })
  return d
}
const visuals = (args, opts = {}) => spawnSync(process.execPath, [join(ROOT, 'bin/visuals.mjs'), ...args], { encoding: 'utf8', ...opts })

test('the exports map: slidev-addon-visuals/spec and /compile resolve by the package\'s name, and both ship', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  assert.equal(pkg.exports['./spec'], './spec.js')
  assert.equal(pkg.exports['./compile'], './lib/engine/compile.mjs')
  assert.ok(pkg.files.includes('spec.js') && pkg.files.includes('lib'))
  assert.equal(fileURLToPath(import.meta.resolve('slidev-addon-visuals/spec')), join(ROOT, 'spec.js'))
  assert.equal(fileURLToPath(import.meta.resolve('slidev-addon-visuals/compile')), join(ROOT, 'lib/engine/compile.mjs'))
  // browser-safe: no Node module in the run-time entry or what it names
  const src = readFileSync(join(ROOT, 'spec.js'), 'utf8')
  assert.doesNotMatch(src, /from 'node:|require\(/)
})

test('a deck-local unit compiles and validates through the visuals bin with --root (and $SLIDEV_VISUALS_ROOT), from the deck\'s folder', () => {
  const d = deck(), unit = join(d, 'visuals', 'deck-demo')
  let r = visuals(['compile', '--root', 'visuals', 'deck-demo'], { cwd: d })
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /^deck-demo@0\.1\.0: 2 parts, grains by tier 0: 1300, .* → scene\.json, scene\.lock\.json, visual\.json/m)
  for (const f of ['scene.json', 'scene.lock.json', 'visual.json']) assert.ok(existsSync(join(unit, f)), f)
  r = visuals(['compile', '--all', '--check'], { cwd: d, env: { ...process.env, SLIDEV_VISUALS_ROOT: join(d, 'visuals') } })
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /deck-demo@0\.1\.0: the committed files are a fresh compile/)
  r = visuals(['--root', join(d, 'visuals'), 'validate'])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /^deck-demo@0\.1\.0: ok$/m)
  assert.doesNotMatch(r.stdout, /lhc-fcc-rings/, 'only the deck\'s units')
  // an edit to scene.yaml after its compile is caught
  writeFileSync(join(unit, 'scene.yaml'), readFileSync(join(unit, 'scene.yaml'), 'utf8').replace('count: 500', 'count: 400'))
  r = visuals(['compile', '--root', 'visuals', '--all', '--check'], { cwd: d })
  assert.equal(r.status, 1); assert.match(r.stdout, /deck-demo@0\.1\.0: NOT a fresh compile/)
})

test('a spec that fails the schema: the compiler\'s problem, from slidev-addon-visuals/compile and from the bin', async () => {
  const { compileScene, CompileError } = await import('slidev-addon-visuals/compile')
  const d = deck(), unit = join(d, 'visuals', 'deck-demo')
  writeFileSync(join(unit, 'scene.yaml'), readFileSync(join(unit, 'scene.yaml'), 'utf8').replace('role: principle', 'role: atmosphere'))
  assert.throws(() => compileScene(unit), (e) => e instanceof CompileError && e.problems.some((p) => /^parts\[0\] \(core\)\.role: 'atmosphere' is not one of principle, context, label/.test(p)))
  const r = visuals(['compile', '--root', 'visuals', 'deck-demo'], { cwd: d })
  assert.equal(r.status, 1)
  assert.match(r.stdout, /deck-demo: 1 problem\(s\)\n {2}parts\[0\] \(core\)\.role: 'atmosphere' is not one of principle, context, label/)
  assert.ok(!existsSync(join(unit, 'scene.json')), 'nothing written')
})

test('slidev-addon-visuals/spec: installSpec registers the deck\'s type with fields pos and name; the build has a group and an update; the labels read the scene', async () => {
  const { compileScene, compiledFiles } = await import('slidev-addon-visuals/compile')
  const spec = await import('slidev-addon-visuals/spec')
  for (const k of ['installSpec', 'specUnit', 'resolve', 'labelsOf', 'FETCH', 'LOOKS', 'machineOf']) assert.ok(spec[k], k)
  const d = deck(), unit = join(d, 'visuals', 'deck-demo')
  const scene = JSON.parse(compiledFiles(compileScene(unit))['scene.json'])   // as the deck imports scene.json
  const got = []
  const out = spec.installSpec((type, fn, opts) => got.push({ type, fn, opts }), scene)
  assert.equal(got.length, 1)
  assert.equal(got[0].type, 'deck-demo')
  assert.deepEqual(got[0].opts, { fields: ['pos', 'name'] })
  assert.deepEqual(Object.keys(out).sort(), ['VERSION', 'layout'])
  assert.equal(out.VERSION, '0.1.0')
  assert.deepEqual(out.layout().anchors.mid.toArray(), [1, 0, -2], 'the anchor at pts.c [u, v]: east x, north -z')
  const b = got[0].fn({ name: 'demo', pos: [5, 0, 0] }, { budget: 300000, asset: (p) => p })
  assert.ok(b.group?.isGroup, 'a three Group')
  assert.equal(typeof b.update, 'function')
  assert.deepEqual(b.group.position.toArray(), [5, 0, 0])
  b.update(0); b.update(0.016)
  assert.equal(b.group.userData.grains, 1300, 'drawn at tier 0 (no data files)')
  b.dispose()
  // what <VisualLabels :scene> lays out
  const words = spec.labelsOf(spec.resolve(scene, {}))
  assert.deepEqual(words.labels.map((l) => [l.anchor, l.text]), [['mid', 'Middle']])
  // not a compiled scene: said so
  assert.throws(() => spec.installSpec(() => {}, { id: 'x' }), /not a compiled scene/)
  assert.throws(() => spec.installSpec(null, scene), /registerBuilder/)
})

test('VisualLabels.vue: a `scene` prop read before `unit`, which is then optional', async () => {
  const src = readFileSync(join(ROOT, 'components/VisualLabels.vue'), 'utf8')
  assert.match(src, /unit: \{ type: String, default: null \}/)
  assert.match(src, /scene: \{ type: Object, default: null \}/)
  assert.match(src, /const spec = props\.scene \|\| \(props\.unit \? SCENES\[`\.\.\/\$\{props\.unit\}\/scene\.json`\] : null\)/)
  assert.match(src, /resolve\(spec, props\.object \|\| \{\}\)/)
  assert.match(src, /props\.of \|\| props\.object\?\.name \|\| spec\.name/)
  const { parse, compileScript } = await import('vue/compiler-sfc')
  const { descriptor, errors } = parse(src, { filename: 'VisualLabels.vue' })
  assert.deepEqual(errors, [])
  assert.ok(compileScript(descriptor, { id: 'vl', inlineTemplate: true }).content)
})
