// how-the-web-works (1.0.0, new on 23 Dec 2026): a kind-scienced unit from its spec, one draft part (the NeXT
// computer's case) and one escape (world.mjs). Its build is deterministic and gives the pinned bytes; the model keeps to
// what Scienced and the released iPhone app read (plain meshes and PNG textures, no grains), within 1.5 MB; and the
// text keeps the rules its facts.md sets (no https form of info.cern.ch, the measured numbers as measured).
// Its own file, not test/scienced-bare.test.mjs, so the explainers made side by side do not edit one file.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, loadVisuals, problems } from '../lib/manifest.mjs'
import { compileScene } from '../lib/engine/compile.mjs'
import { buildBare, STAGE_NODE } from '../lib/engine/targets/scienced.mjs'
import { readGlb } from '../lib/scienced/gltf.mjs'
import { mathProbe, MATH_PROBE } from '../lib/scienced/shapes.mjs'
import { sciencedCheckout } from '../lib/scienced/checkout.mjs'
import { FONT, CHARS, LEVELS, hasGlyph, drawGlyph } from '../how-the-web-works/lib/font.mjs'

const sha = (b) => createHash('sha256').update(b).digest('hex')
let hasScienced = true
try { sciencedCheckout() } catch { hasScienced = false }
const NO_BUILD = (!hasScienced && 'no Scienced checkout at the pinned commit')
  || (mathProbe() !== MATH_PROBE.value && `this node's V8 rounds ** 2.4 otherwise (${process.version}): the bytes need Node 24`)
const DIR = join(ROOT, 'how-the-web-works')

// every character inside a string of a JavaScript source (its comments apart): what world.mjs can write
const stringChars = (src) => {
  const found = new Set()
  let quote = null
  for (let i = 0; i < src.length; i++) {
    const c = src[i], two = src.slice(i, i + 2)
    if (quote) {
      if (c === '\\') { i++; continue }
      if (c === quote) { quote = null; continue }
      found.add(String.fromCodePoint(src.codePointAt(i)))
      if (src.codePointAt(i) > 0xffff) i++
    } else if (two === '//') { while (i < src.length && src[i] !== '\n') i++ }
    else if (two === '/*') { i = src.indexOf('*/', i + 2) + 1 }
    else if (c === "'" || c === '"' || c === '`') quote = c
  }
  return found
}

test('how-the-web-works: the font atlas has every character world.mjs writes, and draws it smooth', () => {
  // the atlas is Noto Sans Mono's, under the OFL, its licence beside it (lib/FONT.md)
  assert.equal(FONT.font, 'Noto Sans Mono')
  assert.match(FONT.licence, /SIL Open Font License, Version 1\.1/)
  assert.match(readFileSync(join(DIR, 'lib/OFL.txt'), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/)
  assert.ok(existsSync(join(DIR, 'lib/FONT.md')) && existsSync(join(DIR, 'bake/font-atlas.py')))
  assert.equal(sha(readFileSync(join(DIR, 'lib', FONT.atlas.file))), FONT.atlas.sha256)
  assert.deepEqual(Object.keys(FONT.glyphs.regular), Object.keys(FONT.glyphs.bold))
  // every character in a string of world.mjs (more than it draws: node names and colours are strings too)
  const written = stringChars(readFileSync(join(DIR, 'world.mjs'), 'utf8'))
  for (const ch of 'http://info.cern.ch/hypertext/WWW/TheProject.html GET 200 OK µ→ !?\',:()') assert.ok(written.has(ch), `the scan missed '${ch}'`)
  for (const ch of written) if (ch !== '\n') assert.ok(hasGlyph(ch), `no glyph for '${ch}' (U+${ch.codePointAt(0).toString(16)})`)
  assert.throws(() => drawGlyph(new Uint8Array(4), 1, 1, '\u4e16', 0, 0, 4, [0, 0, 0, 255]), /no glyph/)
  // a letter drawn black on white: ink, ground, and no more than LEVELS shades in all; the same pixels twice
  const draw = (bold) => { const px = new Uint8Array(40 * 60 * 4).fill(255); drawGlyph(px, 40, 60, 'g', 4.5, 6, 5, [0, 0, 0, 255], bold); return px }
  const a = draw(false), shades = new Set()
  for (let i = 0; i < a.length; i += 4) shades.add(a[i])
  assert.ok(shades.has(0) && shades.has(255) && shades.size > 4 && shades.size <= LEVELS, `${shades.size} shades`)
  assert.deepEqual(draw(false), a)
  const ink = (px) => px.reduce((n, v, i) => n + (i % 4 === 0 ? 255 - v : 0), 0)
  assert.ok(ink(draw(true)) > ink(a) * 1.15, 'the bold weight is heavier')
  assert.ok(CHARS.length >= 100)
})

test('how-the-web-works: its spec and its manifest entry', () => {
  const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === 'how-the-web-works')
  assert.ok(v, 'the unit is in the catalogue')
  assert.equal(v.spec, 'scene.yaml')
  assert.deepEqual(problems(v), [])
  assert.deepEqual(v.bake.cmd, ['node', '{dir}/../lib/engine/targets/scienced.mjs', '{dir}', '{outdir}'])
  const res = compileScene(DIR)
  assert.deepEqual(res.scene.parts.map((p) => [p.id, p.form]), [['next_case', 'solid'], ['world', 'gltf-builder']])
  const sc = res.scene.scienced
  assert.equal(Object.keys(res.scene.presets).length, 15)
  assert.ok(sc.sources.length <= 20 && sc.sources.every((s) => s.url.startsWith('https://')))
})

test('how-the-web-works: two builds give the same bytes, and they are the pinned ones', { skip: NO_BUILD }, async () => {
  const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === 'how-the-web-works')
  const a = await buildBare(DIR), b = await buildBare(DIR)
  assert.equal(sha(a.glb), sha(b.glb))
  assert.equal(sha(a.explainer), sha(b.explainer))
  const pin = (f) => v.build.outputs[`how-the-web-works-${v.version}.${f}`]?.sha256
  assert.equal(sha(a.glb), pin('glb'))
  assert.equal(sha(a.explainer), pin('explainer.json'))
  assert.equal(sha(a.stats), pin('stats.json'))

  const { json } = readGlb(a.glb)
  assert.deepEqual(json.nodes.find((n) => n.name === STAGE_NODE).extras, { stageBackground: '#050507', fog: false })
  assert.ok(a.glb.length <= 1.5e6, `${a.glb.length} B: the brief's limit is about 1.5 MB`)
  // plain meshes and PNG textures only: no points (the released iPhone app has no grain clouds), no WebP
  for (const m of json.meshes) for (const p of m.primitives) assert.ok(p.mode == null || p.mode === 4, `${m.name}: triangles only`)
  assert.ok((json.images || []).every((i) => i.mimeType === 'image/png'))
  assert.ok(!(json.extensionsRequired || []).includes('EXT_texture_webp'))
  assert.ok(!JSON.stringify(json.extras || {}).includes('grains'))

  const ex = JSON.parse(a.explainer.toString('utf8'))
  assert.equal(ex.steps.length, 15)
  const words = (s) => s.split(/\s+/).filter(Boolean).length
  for (const s of ex.steps) {
    assert.ok(words(s.body) >= 40 && words(s.body) <= 110, `${s.id}: ${words(s.body)} words`)
    assert.ok((s.labels || []).length <= 8 && (s.facts || []).length <= 4, s.id)
  }
  const text = JSON.stringify(ex)
  // info.cern.ch's https certificate had expired when this was made (facts.md, encryption): the text shows http only
  assert.ok(!/https:\/\/info\.cern\.ch/.test(text))
  // the measured numbers, as measured on 23 Dec 2026 (facts.md, "The measurement")
  for (const n of ['41.9 ms', '84 ms', '2217 bytes', '188.184.67.127', '1645 km', '30 April 1993']) assert.ok(text.includes(n), n)
})
