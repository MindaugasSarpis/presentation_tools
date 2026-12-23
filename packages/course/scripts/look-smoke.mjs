// course look in a browser, on test/fixtures/project: a first run without accepted pictures, --accept, a run with
// nothing changed, then planted faults (a page wider than the phone, grey on white, a picture that is not there, an
// error in the console, a blank band, a box cut at the edge) and a changed page; figures with small text on the phone
// and a background of their own in dark, a side menu that cuts a line; a deck with a line below its slide.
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

// figures: matplotlib-style labels (paths scaled by size/100) at 13 units in a 400-unit picture, and an SVG <text>:
// readable at full size on the desktop, below 2/3 of the 18 px text on the phone; a picture on a near-white box of its
// own, seen on the dark page and not on the white one; a fixed side menu of 30 px lines, 100 px high
const tan = join(p, 'html/g2/tangents')
writeFileSync(join(tan, 'small.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200"><g id="text_1"><g transform="translate(20 100) scale(0.13 -0.13)"><path d="M0 0h500v700h-500z"/></g></g><text x="200" y="100" font-size="14">label</text></svg>')
writeFileSync(join(tan, 'box.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 300 200"><rect width="300" height="200" fill="#f4f4f4"/><circle cx="150" cy="100" r="60" fill="none" stroke="#333"/></svg>')
const tp = join(tan, 'index.html')
writeFileSync(tp, readFileSync(tp, 'utf8').replace('</body>', '<figure style="margin:0"><img src="small.svg" style="max-width:100%"><figcaption>Figure G2.1: small labels.</figcaption></figure><figure style="margin:0"><img src="box.svg" style="max-width:100%"><figcaption>Figure G2.2: a box.</figcaption></figure><nav style="position:fixed;top:0;right:0;width:120px;height:100px;overflow-y:auto;font:16px/30px sans-serif"><div>One</div><div>Two</div><div>Three</div><div>Four</div><div>Five</div></nav></body>'))
r = await look(c, 'pages', ['G2'])
const ph = r.lines.find((l) => l.startsWith('/g2/tangents/ phone-dark')) ?? '', dk = r.lines.find((l) => l.startsWith('/g2/tangents/ desktop-light')) ?? ''
assert.match(ph, /figure text 10\.\d px, below 12 \(2\/3 of the text\): Figure G2\.1 small\.svg \(2 of 2 labels\)/, ph)
assert.match(ph, /figure on a background of its own, #f4f4f4 on the page's #111111: Figure G2\.2 box\.svg/, ph)
assert.match(ph + dk, /side menu cuts a line at its lower edge: "Four"/)
assert.doesNotMatch(dk, /figure text|background of its own/, dk)

r = await look(c, 'deck', ['G2', '1'])
assert.deepEqual(r.lines, ['decks/G2-1/2 deck-light: text outside the slide: "This line is below the slide."']); assert.equal(r.counts.pictures, 2)
console.log('course look: first run, accept, unchanged, planted faults, figures and side menu, deck: in order')
