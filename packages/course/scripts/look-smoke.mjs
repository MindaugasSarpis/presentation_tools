// course look in a browser, on test/fixtures/project: a first run without accepted pictures, --accept, a run with
// nothing changed, then planted faults (a page wider than the phone, grey on white, a picture that is not there, an
// error in the console, a blank band, a box cut at the edge) and a changed page; a deck with a line below its slide.
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadConfig } from '../lib/config.mjs'
import { look } from '../lib/look.mjs'

const fix = (p) => new URL(`../test/fixtures/${p}`, import.meta.url).pathname, d = mkdtempSync(join(tmpdir(), 'course-look-'))
for (const f of ['map.yaml', 'sources.yaml', 'notation.yml', 'terms.yml']) cpSync(fix(f), join(d, f))
cpSync(fix('project'), join(d, 'project'), { recursive: true })
const p = join(d, 'project'), c = loadConfig(p), page = join(p, 'html/g2/circles/index.html')

let r = await look(c, 'pages', ['G2'])
assert.deepEqual(r.counts, { pictures: 6, changed: 0, suspect: 0, new: 6 }, r.lines.join('\n')); assert.equal(r.sheet, null)
r = await look(c, 'pages', ['G2'], { accept: true }); assert.equal(r.counts.new, 6)
r = await look(c, 'pages', ['G2']); assert.deepEqual(r.counts, { pictures: 6, changed: 0, suspect: 0, new: 0 }, r.lines.join('\n'))

writeFileSync(page, readFileSync(page, 'utf8').replace('<svg', '<p style="color:#bbb">Grey on white.</p><div style="width:900px;height:20px;background:#08c"></div><img src="missing.png" alt="gone"><div style="height:1200px"></div><p>After a gap.</p><script>console.error("planted")</script><div style="overflow-x:auto;width:200px"><span style="display:inline-block;width:600px">a formula too wide</span></div><svg'))
r = await look(c, 'pages', ['G2'])
const text = r.lines.join('\n')
assert.match(text, /^\/g2\/circles\/ phone-dark: changed .*px wider than the screen/m)
const desk = r.lines.find((l) => l.startsWith('/g2/circles/ desktop-light: changed')) ?? ''
for (const want of [/missing: \/g2\/circles\/missing\.png \(404\)/, /console: planted/, /low contrast 1\.\d:1 "Grey on white\."/, /blank band \d+ px/, /picture not loaded: missing\.png/, /1 box cut at the edge, scrolling inside \(400 px: "a formula too wide"\)/]) assert.match(desk, want)
assert.doesNotMatch(text, /Failed to load resource/)
assert.doesNotMatch(text, /tangents/)
assert.deepEqual([r.counts.changed, r.counts.suspect], [2, 2]); assert.ok(existsSync(r.sheet))

r = await look(c, 'deck', ['G2', '1'])
assert.deepEqual(r.lines, ['decks/G2-1/2 deck-light: text outside the slide: "This line is below the slide."']); assert.equal(r.counts.pictures, 2)
console.log('course look: first run, accept, unchanged, planted faults, deck: in order')
