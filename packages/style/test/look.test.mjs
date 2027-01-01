// Looks: one file, read by everything.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from '../gen/index.mjs'
import { loadLook, lookCss, lookFiles, pageVars, ruleFaults, recolourer, recolourTree, report, strays, workbookCss } from '../look/index.mjs'
import { scratchDir } from './tmp.mjs'
import { lookName, lookPlugin } from '../look/vite.mjs'
import { paletteLint } from '../lint/palette-lint.mjs'

const EXAMPLE = [`${ROOT}/example/looks`], deep = () => loadLook('deep', { dirs: EXAMPLE })
const folder = (files) => { const d = scratchDir('look-'); for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), typeof t === 'string' ? t : JSON.stringify(t)) } return d }

test('without a name: the base look, tokens.json as it is', () => {
  const l = loadLook(), t = JSON.parse(fs.readFileSync(`${ROOT}/tokens.json`, 'utf8'))
  assert.deepEqual(l.tokens, t); assert.equal(lookCss(l), ''); assert.equal(recolourer(l).identity, true)
})

test('course-2027: its own greys on the slides, the base colours in the figures', () => {
  const l = loadLook('course-2027')
  assert.equal(l.css, 'course-2027'); assert.equal(l.slides.bg, '#0a0c10'); assert.equal(l.colours.bg, l.base.dark.bg)
  assert.equal(recolourer(l).identity, true, 'no figure changes')
  assert.match(lookCss(l), /^html\.course-2027 \{\n {2}--bg: #0a0c10;/)
  assert.deepEqual(report(l).near, [])
})

test('a look that changes the accent changes it in every output, with the first series colour and the tints', () => {
  const l = deep(), a = '#3786f6'
  assert.equal(l.css, 'course-2027'); assert.equal(l.slides.bg, '#0a0c10', 'the rest is the look it extends')
  for (const o of [l.colours, l.slides, l.tokens.dark]) { assert.equal(o.accent, a); assert.equal(o.c1, a) }
  assert.match(lookCss(l), /--accent: #3786f6;[\s\S]*--c1: #3786f6;[\s\S]*--c4: #7dd3fc;[\s\S]*--accent-rgb: 55, 134, 246;/)
  assert.match(workbookCss(l), /--md-accent-fg-color: #3786f6;[\s\S]*rgba\(55, 134, 246, 0\.35\)/)
  assert.doesNotMatch(workbookCss(l), /7dd3fc|125, ?211/)
  assert.match(pageVars(l).join('\n'), /--accent-tint: 0\.44 0\.6351 0\.9762;/)
  assert.match(pageVars(loadLook('course-2027')).join('\n'), /--accent-tint: 1 1 1;/)
})

test('a course\'s own look is found before the package\'s; a fault in a look names the file and the key', () => {
  const d = folder({ 'course-2027.json': { slides: { bg: '#101010' } }, 'a.json': { extends: 'b' }, 'b.json': { extends: 'a' }, 'bad.json': '{', 'c1.json': { colours: { c1: '#123456' } },
    'word.json': { colours: { acent: '#123456' } }, 'short.json': { colours: { accent: '#abc' } }, 'twice.json': { colours: { accent: '#fb9584' } }, 'key.json': { colors: {} }, 'css.json': { css: 'course-2072' }, 'inject.json': { css: 'x{} body' }, 'my look.json': {}, 'v1.2.json': {} })
  assert.equal(loadLook('course-2027', { dirs: [d] }).slides.bg, '#101010'); assert.ok('course-2027' in lookFiles([d]))
  for (const [n, re] of [['none', /no look "none": a, b/], ['a', /extends goes round \(a → b → a\)/], ['bad', /bad\.json/], ['c1', /c1 is always the accent/], ['word', /colours\.acent is no colour/],
    ['short', /colours\.accent is "#abc"/], ['twice', /accent and c2 are both #fb9584/], ['key', /unknown key "colors"/], ['css', /css is "course-2072": there is no such file .*\(course-2027\)/], ['inject', /css is "x\{\} body"/], ['my look', /the name of a look is letters/], ['v1.2', /the name of a look is letters/]]) assert.throws(() => loadLook(n, { dirs: [d] }), re, n)
})

test('faces: font stacks of the slides, taken over by extends; a look needs no rules of its own', () => {
  const d = folder({ 'talk.json': { slides: { bg: '#000000', accent: '#9fd8ff' }, faces: { sans: "'Helvetica Neue', Arial, sans-serif", serif: 'Georgia, serif' } }, 'two.json': { extends: 'talk', faces: { serif: 'Times, serif' } },
    'face.json': { faces: { sansserif: 'Arial' } }, 'inject.json': { faces: { sans: 'Arial; } body {' } } })
  const l = loadLook('talk', { dirs: [d] })
  assert.match(lookCss(l), /^html:root \{[\s\S]*--accent: #9fd8ff;[\s\S]*--font-sans: 'Helvetica Neue', Arial, sans-serif;\n {2}--font-serif: Georgia, serif;/)
  assert.equal(recolourer(l).identity, true, 'colours of the slides only: no figure changes')
  assert.deepEqual(loadLook('two', { dirs: [d] }).faces, { sans: "'Helvetica Neue', Arial, sans-serif", serif: 'Times, serif' })
  assert.doesNotMatch(lookCss(loadLook('course-2027')), /--font-/)
  const over = loadLook('over', { dirs: [folder({ 'over.json': { extends: 'course-2027', faces: { sans: 'Georgia, serif' } } })] })
  assert.match(over.rules, /^html\.course-2027 \{\n {2}--font-sans: Georgia, serif;\n\}/, 'after the rules that set it'); assert.deepEqual(over.classes, ['course-2027'])
  assert.throws(() => loadLook('face', { dirs: [d] }), /faces\.sansserif is no face/); assert.throws(() => loadLook('inject', { dirs: [d] }), /not a list of font names/)
})

test('rules of a look\'s own: added to those it extends, each with its class; what would leak or not be found stops the build', () => {
  const g = loadLook('glass', { dirs: EXAMPLE })
  assert.equal(g.css, 'course-2027', 'the rules of the look it extends stay'); assert.deepEqual(g.classes, ['course-2027', 'look-glass'])
  assert.match(g.rules, /html\.look-glass \.card \{\n {2}background: linear-gradient\([^;]*;\n {2}background-origin: border-box;\n {2}border-color: transparent;\n {2}border-left: 5px solid var\(--card-tone\);\n\}/)
  assert.ok(g.rules.indexOf('border-left:') < g.rules.indexOf('.look-glass .card h2'), 'glass.css after the cards of glass.json'); assert.ok(g.files.some((f) => f.endsWith('glass.css')), 'watched by slidev dev')
  assert.deepEqual(deep().classes, ['course-2027']); assert.deepEqual(loadLook().classes, [])
  const d = folder({ 'one.json': { extends: 'course-2027' }, 'one.css': '.look-one .card { color: red }', 'two.json': { extends: 'one' }, 'two.css': '.look-two .card { color: blue }', 'leak.json': {}, 'leak.css': '.card { color: red }' })
  const two = loadLook('two', { dirs: [d] })
  assert.deepEqual(two.classes, ['course-2027', 'look-one', 'look-two']); assert.ok(two.rules.indexOf('red') < two.rules.indexOf('blue'), 'the look\'s own rules after those of the look it extends')
  assert.throws(() => loadLook('leak', { dirs: [d] }), /leak\.css: "\.card" does not start with \.look-leak/)
  const card = (c) => loadLook('k', { dirs: [folder({ 'k.json': { card: c } })] })
  assert.deepEqual(card({ rule: '4px', tone: 'var(--warn)' }).classes, ['look-k']); assert.match(card({ rule: '4px', tone: 'var(--warn)' }).rules, /border-left: 4px solid var\(--warn\);[\s\S]*box-shadow: none/)
  assert.doesNotMatch(card({ fill: '#101010' }).rules, /border-(left|color|radius)|shadow/, 'what is not given stays')
  for (const [c, re] of [[{ color: '#fff' }, /card\.color is no part of a card \(fill, line/], [{ rule: 5 }, /card\.rule is 5, not a width in px/], [{ fill: 'red; } body {' }, /card\.fill/], [{ fill: 'url(a.png)' }, /card\.fill/], [{ line: 'solid red' }, /not a colour/]]) assert.throws(() => card(c), re)
  // a look that extends one with a card: what is not given stays, each line in its place
  const red = { rule: '5px', tone: '#ff0000', fill: '#101010', line: 'transparent' }
  const over = (c, css = '') => { const d = folder({ 'a.json': { card: red }, ...(css && { 'a.css': css }), 'b.json': { extends: 'a', card: c } }); return loadLook('b', { dirs: [d] }).rules.split('html.look-b .card {')[1].split('}')[0].trim() }
  assert.equal(over({ tone: '#00ff00' }), 'border-left: 5px solid #00ff00;'); assert.equal(over({ rule: '3px' }), 'border-left: 3px solid #ff0000;')
  assert.equal(over({ line: '#333333' }), 'border-color: #333333;\n  border-left: 5px solid #ff0000;', 'the thin line, and the left one kept')
  assert.equal(over({ radius: '0px' }, '.look-a .card { background: #202020 }'), 'border-radius: 0px;', 'the ground a.css gives is not undone')
  assert.throws(() => card({ tone: '#00ff00' }), /k\.json: card\.tone is the colour of the line on the left: give its width/)
  const faults = (css) => ruleFaults(css, 'look-a')
  for (const ok of ['html.look-a { --x: 1 }', '.look-a .b, .look-a:is(.c, .d) .e { }', '@media print { .look-a p { } }', '@keyframes k { from { top: 0 } to { top: 1px } } .look-a { }', '.look-a .b { &:hover { top: 0 } .c { top: 0 } }',
    '/* .b { } */ .look-a::before { content: "{"; background: url("/figures/x.svg") }', '@font-face { font-family: X; src: url(data:font/woff2;base64,AA) }', '.look-a::before { content: "\\"" }', '@starting-style { .look-a .b { top: 0 } }',
    '.look-a { background: image-set("/a.png" 1x, url("/b.png") 2x, "data:image/png;base64,A)A" type("image/png") 3x) }']) assert.deepEqual(faults(ok), [], ok)
  for (const [bad, re] of [['.look-a .b, .c { }', /"\.c" does not start/], ['.look-ab .b { }', /does not start/], ['@media print { p { } }', /"p" does not/], ['.look-a { background: url(x.png) }', /url\(x\.png\)/], ['@import "x.css";', /@import/], ['.look-a {', /not closed/],
    ['@starting-style { .card { } }', /"\.card" does not/], ['@MEDIA print { .card { } }', /"\.card" does not/], ['.look-a { background: URL(x.png) }', /url\(x\.png\)/], ['.look-a { background: image-set("x.png" 1x) }', /url\(x\.png\)/],
    ['.look-a { background: image-set("/a.png" 1x, "x.png" 2x) }', /^url\(x\.png\)/], ['.look-a { background: image-set("/a.png" type("image/png"), url(x.png) 2x) }', /^url\(x\.png\)/], ["@media print { .look-a { background: -webkit-image-set(url(/a.png) 1x, 'x.png' 2x) } }", /^url\(x\.png\)/]]) assert.match(faults(bad).join('\n'), re, bad)
})

test('report: two colours too close to each other are named', () => {
  const d = folder({ 'b.json': { extends: 'course-2027', colours: { accent: '#4696f8' } } })
  const { near } = report(loadLook('b', { dirs: [d] }))
  assert.deepEqual(near.map((n) => `${n.a} ${n.b}`), ['accent c4']); assert.ok(near[0].distance < 2, String(near[0].distance))
})

test('recolouring: exact values, tints over the ground, every way of writing a colour; nothing else, and each once', () => {
  const r = recolourer(deep())
  const t = (s) => r.text(s)
  assert.equal(t('a #7dd3fc b'), 'a #3786f6 b'); assert.equal(t('#7DD3FC'), '#3786f6'); assert.equal(t("fill='%237dd3fc'"), "fill='%233786f6'")
  assert.equal(t('#7dd3fc33'), '#3786f633'); assert.equal(t('rgba(125,211,252,0.5) rgb(125, 211, 252)'), 'rgba(55, 134, 246,0.5) rgb(55, 134, 246)'); assert.equal(t('rgb(125 211 252 / 40%)'), 'rgb(55 134 246 / 40%)')
  assert.equal(t('#8a8cfe #7dd3fc'), '#7dd3fc #3786f6', 'the new c4 is the old accent: it is not replaced again')
  // as style.py draws them: a half to the even number (55 %: 32.5 → 32)
  for (const [p, old, now] of [[10, '#111a20', '#0a121f'], [16, '#18262e', '#0d1a2d'], [18, '#1b2a33', '#0e1c32'], [55, '#47768e', '#204c8a']]) assert.equal(t(old), now, `${p} %`)
  for (const s of ['#fb9584', '#2d708e', '#45beee', '#f2f5f9', 'url(#p7dd3fca1)', '#7dd3fc1', 'rgb(125, 211, 25)']) assert.equal(t(s), s)
})

test('strays: what has the accent\'s hue and would not change', () => {
  assert.deepEqual(strays('#7dd3fc #111a20 #62b4e4 #fb9584 #888888 #45beee #45beee #a9d1e5', deep()), { '#45beee': 2, '#a9d1e5': 1 })
})

test('recolourTree changes SVG and JSON of a folder, and no file when the colours are the base\'s', () => {
  const d = folder({ 'a.svg': '<path fill="#7dd3fc"/>', 'sub/b.json': '["#7dd3fc"]', 'c.css': '#7dd3fc', 'd.svg': '#fb9584' })
  assert.equal(recolourTree(d, loadLook('course-2027')), 0)
  assert.equal(recolourTree(d, deep()), 2)
  assert.deepEqual(['a.svg', 'sub/b.json', 'c.css'].map((f) => fs.readFileSync(path.join(d, f), 'utf8')), ['<path fill="#3786f6"/>', '["#3786f6"]', '#7dd3fc'])
})

test('the look of a deck: its headmatter\'s; $PRESENTATION_LOOK replaces it, and only where there is one', () => {
  assert.equal(lookName({ look: 'a' }, {}), 'a'); assert.equal(lookName({ look: 'a' }, { PRESENTATION_LOOK: 'b' }), 'b'); assert.equal(lookName({}, { PRESENTATION_LOOK: 'b' }), '')
})

test('two copies of the plugin in a deck: the second stands back', () => {
  const two = [1, 2].map(() => lookPlugin({ root: '/x', headmatter: { look: 'course-2027' } }))
  for (const p of two) p.configResolved({ plugins: two, root: '/x', build: { outDir: 'dist' }, publicDir: '' })
  const id = '/x/node_modules/presentation-style/look/colours.js'
  assert.match(two[0].load(id), /export const css = "course-2027"[\s\S]*export const classes = \["course-2027"\]/); assert.equal(two[1].load(id), null)
})

test('a small picture in a script: as an address with %23, and in base64 when it holds text', () => {
  const d = folder({ 'looks/own.json': { extends: 'course-2027', colours: { accent: '#3786f6' } } }), q = lookPlugin({ root: d, headmatter: { look: 'own' } })
  q.configResolved({ plugins: [q], root: d, build: { outDir: 'dist' }, publicDir: '' })
  const svg = (c) => `<svg><text fill="${c}">σ = 1</text></svg>`, b64 = (c) => `export default "data:image/svg+xml;base64,${Buffer.from(svg(c)).toString('base64')}"`
  assert.equal(q.transform(b64('#7dd3fc'), '/x/a.svg').code, b64('#3786f6')); assert.equal(q.transform(b64('#123456'), '/x/a.svg'), null)
  assert.equal(q.transform(`export default "data:image/svg+xml,%3csvg fill='%237dd3fc'/%3e"`, '/x/a.svg').code, `export default "data:image/svg+xml,%3csvg fill='%233786f6'/%3e"`)
})

test('slidev dev: the rules of a look made while it runs are taken up, and go again with their file', () => {
  const d = folder({ 'looks/one.json': {} }), css = path.join(d, 'looks/one.css'), on = {}, sent = []
  const p = lookPlugin({ root: d, headmatter: { look: 'one' } })
  p.configResolved({ plugins: [p], root: d, build: { outDir: 'dist' }, publicDir: '' })
  p.configureServer({ middlewares: { use() {} }, watcher: { on: (e, f) => { on[e] = f }, add() {} }, moduleGraph: { invalidateAll() {} }, ws: { send: (m) => sent.push(m.type) }, config: { logger: { error: assert.fail } } })
  fs.writeFileSync(css, '.look-one p { top: 0 }'); on.add(css); assert.match(p.api.look.rules, /look-one p/)
  fs.unlinkSync(css); on.unlink(css); assert.equal(p.api.look.rules, ''); on.change(path.join(d, 'looks/other.css')); assert.equal(sent.length, 2)
})

test('a built deck in another look: page, picture, 3D and class, with the headmatter unchanged', { timeout: 240000 }, async (t) => {
  const repo = path.join(ROOT, '../..'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'style-look-')); t.after(() => fs.rmSync(out, { recursive: true, force: true }))
  const built = {}
  for (const look of ['', 'deep', 'glass']) {
    const to = path.join(out, look || 'own'), b = spawnSync(path.join(repo, 'node_modules/.bin/slidev'), ['build', 'look.md', '--out', to, '--base', '/'], { cwd: `${ROOT}/example`, encoding: 'utf8', env: { ...process.env, PRESENTATION_LOOK: look } })
    assert.equal(b.status, 0, b.stdout + b.stderr)
    const css = fs.readdirSync(to, { recursive: true }).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(to, f), 'utf8')).join('\n')
    const js = fs.readdirSync(to, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(to, f), 'utf8')).filter((s) => s.includes('cx=')).join('\n')
    built[look || 'own'] = { css, js, svg: fs.readFileSync(path.join(to, 'accent.svg'), 'utf8') }
  }
  assert.equal(built.own.svg, fs.readFileSync(`${ROOT}/example/public/accent.svg`, 'utf8'), 'the look the picture was drawn for: the same bytes')
  assert.match(built.deep.svg, /fill: #0a121f; stroke: #3786f6/); assert.match(built.deep.svg, /fill="#7dd3fc"/)
  const rule = (css) => css.match(/html\.course-2027\s*\{[^}]*--accent:\s*(#\w+)/)?.[1]
  assert.equal(rule(built.own.css), '#7dd3fc'); assert.equal(rule(built.deep.css), '#3786f6')
  // the look's own rules are in its deck only, after the rules they add to
  const last = (css, re) => [...css.matchAll(re)].at(-1)?.index ?? -1, card = last(built.glass.css, /\.course-2027 \.card h2\s*\{/g)
  assert.ok(card > -1 && last(built.glass.css, /html\.look-glass \.card[\s,{]/g) > card && last(built.glass.css, /\.look-glass \.card h2\s*\{/g) > card, 'loaded last'); assert.doesNotMatch(built.deep.css, /look-glass/)
  const sans = (css) => [...css.matchAll(/html\.course-2027\s*\{[^}]*?--font-sans:\s*([^;}]+)/g)].at(-1)[1]
  assert.match(sans(built.deep.css), /Lecture Sans/); assert.match(sans(built.glass.css), /^Georgia/, 'the last rule of this weight')
  // a small picture a component imports: its address (data:) and its text
  assert.equal(built.own.js.match(/7dd3fc/g)?.length, 2); assert.equal(built.deep.js.match(/3786f6/g)?.length, 2); assert.doesNotMatch(built.deep.js, /7dd3fc/)
  assert.doesNotMatch(built.deep.css, /rgba\(125, ?211, ?252/, 'no tint is typed in a rule')
})

test('no colour of a look is typed by hand in the packages of a course', () => {
  const at = ['style', 'course', 'course-slides'].map((p) => path.join(ROOT, '..', p))
  const own = (f) => /\/(test|example|example-course|scripts)\/|CHANGELOG\.md$/.test(f)
  assert.deepEqual(paletteLint(at, { skip: own }).map((f) => `${path.relative(path.join(ROOT, '..'), f.file)}:${f.line} ${f.colour} (${f.name})`), [])
})

test('the gate names file, line and the colour\'s name; a line can say why it is let through', () => {
  const d = folder({ 'a.css': 'a {}\na { color: #7DD3FC }\n', 'b.vue': 'x rgba(125,211,252,0.1)', 'c.py': 'A = "#fb9584"  # palette-ignore: a lesson about this colour', 'd.js': '0x7dd3fc', 'public/e.svg': '#7dd3fc', 'f.md': 'grey #666666' })
  assert.deepEqual(paletteLint([d]).map((f) => [path.basename(f.file), f.line, f.name]), [['a.css', 2, 'dark.accent of tokens.json'], ['b.vue', 1, 'dark.accent of tokens.json'], ['d.js', 1, 'dark.accent of tokens.json']])
})

test('typed colours: three numbers in data are numbers; `looks` limits the colours to those of a course', () => {
  assert.equal(paletteLint([folder({ 'a.css': 'a{color:rgb(125 211 252 / 40%);margin:125 211 252}' })]).length, 1)
  const d = folder({ 'h.json': '{"n": [5, 5, 7], "c": "rgb(125, 211, 252)"}', 'a.css': 'a{color:rgb(5, 5, 7)}', 'b.css': 'b{color:#f6f8fa}' })
  assert.deepEqual(paletteLint([d]).map((x) => `${path.basename(x.file)} ${x.colour}`).sort(), ['a.css 5, 5, 7', 'b.css #f6f8fa', 'h.json 125, 211, 252'])
  assert.deepEqual(paletteLint([d], { looks: [] }).map((x) => path.basename(x.file)).sort(), ['a.css', 'h.json'])
})
