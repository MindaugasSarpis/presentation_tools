// Faults found by the review of the first version: each one let something wrong pass, or stopped something right.
import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, writeFileSync, chmodSync, cpSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { parse } from 'yaml'
import * as c from '../index.js'; import { coursePlugin } from '../myst/plugin.mjs'; import { cli, fix, text, variant } from './util.mjs'
import { scratchDir } from '../lib/tmp.mjs'
const S = () => c.readSite(fix('site')), L = () => c.labels(S()), dir = () => scratchDir('rev-'), page = (site, topic) => site.find((p) => p.topic === topic), add = (p, ...n) => { p.mdast.children[0].children.push(...n); return p }
const eq = (label, enumerator, more = {}) => ({ type: 'math', value: 'x', label, identifier: label.toLowerCase(), html_id: label.toLowerCase(), enumerator, ...more })
const one = (q) => ({ topic: 'G1', questions: [{ id: 'q', section: 's', ask: 'x?', ...q }] }), num = (value, tolerance, unit = '') => one({ answer: { value, tolerance, unit }, why: 'so' })

test('self-test: an option is right only if it says true', () => {
  const q = one({ options: [{ text: 'a', right: true }, { text: 'b', right: 'no', why: 'w' }] }); assert.match(c.checkSelftest(q).join(), /q: option 2: right is "no"; write true or leave it out/); assert.throws(() => c.compile(q))
})
test('self-test: small answers are really checked, tolerance 0 too', () => {
  const g = (v, t, s) => c.grade({ answer: { value: v, tolerance: t } }, s)
  assert.equal(g(1.519e-12, 0.004e-12, '0'), false); assert.equal(g(1.519e-12, 0.004e-12, '3e-10'), false); assert.equal(g(1.519e-12, 0.004e-12, '1.523e-12'), true); assert.equal(g(1.6e-19, 1e-21, '0'), false); assert.equal(g(6, 0.01, '6.01'), true); assert.equal(g(0.3, 0, '0.3'), true); assert.equal(g(0, 0, '0'), true); assert.equal(g(0, 0, '1e-15'), false)
})
test('self-test: a tolerance is a number, 0 is an answer text, a dollar sign is no formula', () => {
  assert.match(c.checkSelftest(num(6, '0.01')).join(), /no tolerance/); assert.match(c.checkSelftest(num(6, null)).join(), /no tolerance/)
  assert.deepEqual(c.checkSelftest(one({ options: [{ text: 0, right: true }, { text: 1, why: 'w' }] })), [])
  assert.match(c.checkSelftest(one({ ...num(1, 0).questions[0], ask: 'costs $5 at first and $7 later' })).join(), /write \\\$ for a dollar sign/)
  const q = one({ ...num(1, 0).questions[0], ask: 'costs \\$5, then \\$7 for $n$ people' }); assert.deepEqual(c.checkSelftest(q), []); assert.match(c.compile(q).questions[0].ask, /^costs \$5, then \$7 for <span.*<math/)
})
test('entry check: two topics may use the same id', () => {
  const t = Object.fromEntries(['G1', 'N1'].map((k) => [k, { ...num(1, 0), topic: k }])), e = c.entryCheck(c.loadMap(fix('map.yaml')), 'G4', t); assert.deepEqual(e.questions.map((q) => q.id), ['G1:q', 'N1:q']); assert.deepEqual(c.checkSelftest(e), [])
})

const sub = () => { const s = S(); add(page(s, 'G1'), { type: 'container', kind: 'figure', label: 'fig-G1-lab', identifier: 'fig-g1-lab', enumerator: 'G1.3', children: ['a', 'b'].map((k) => ({ type: 'container', kind: 'figure', subcontainer: true, label: `fig-G1-lab-${k}`, identifier: `fig-g1-lab-${k}`, parentEnumerator: 'G1.3', enumerator: k })) }); return c.labels(s) }
test('a part of a figure has the number of the figure and its letter', () => {
  const l = sub(); assert.equal(l['fig-G1-lab-a'].number, 'G1.3a'); assert.deepEqual(c.checkNumbers(l), []); assert.equal(c.freezeRefs('\\ref{fig-G1-lab-b}', { labels: l, own: new Set() }).tex, 'G1.3b')
})
test('slides: every way to write the tag', () => {
  const l = L(), bad = (s) => c.checkSlides(s, l).errors.length
  for (const s of [`<NoteEq id='eq-zzz' />`, `<NoteEq v-if="$clicks > 1" id="eq-zzz" />`, `<NoteEq :id="'eq-zzz'" />`, '<NoteEq id=eq-zzz />', '<NoteEq id = "eq-zzz" />', '<note-eq id="eq-zzz"></note-eq>', '<NoteEq/>', '<NoteEq :id="which" />', '<NoteEq\n  size="lg"\n  id="eq-zzz"\n/>', '<note-fig id="eq-G1-area" />']) assert.equal(bad(s), 1, s)
  for (const s of [`<NoteEq id='eq-G1-area' />`, `<NoteEq v-if="$clicks > 1" id="eq-G1-area" />`, `<NoteEq :id="'eq-G1-area'" />`, '`<NoteEq id="eq-zzz" />`', '  ```\n  (G1.8)\n  ```', '`(G1.8)`']) assert.equal(bad(s), 0, s)
})
test('slides: every way to type a number', () => {
  const l = L(), bad = (s) => c.checkSlides(s, l).errors
  for (const [s, n] of [['(G1.9a)', 1], ['(G1.8, G1.9)', 2], ['(G1.1, G1.9)', 1], ['(Eq. G1.9)', 1], ['Eq. G1.9', 1], ['&#40;G1.9&#41;', 1], ['Figure G1.4', 1], ['eqs. (G1.1) and (G1.9)', 1], ['Table G1.1', 1]]) assert.equal(bad(s).length, n, s + ' -> ' + bad(s))
  for (const s of ['(G1.1, G1.3)', 'Figure G1.1', 'Eq. G1.3', 'version V2.1', 'see (G2.1)–(G3.1)']) assert.deepEqual(bad(s), [], s)
})

const deps = (site) => c.checkDeps({ map: c.loadMap(variant('map.yaml', ['kind: core, needs: [G1] }', 'kind: core, needs: [N2] }'], ['kind: core, needs: [G2] }', 'kind: core, needs: [G2] }'])), site })
test('dependencies: embedded things and page parts count', () => {
  const s = S().filter((p) => p.topic !== 'G2'), src = (label) => ({ source: { url: '/g1/triangles', label, location: '/G1/triangles.md' } }), g = page(s, 'G3'); g.mdast.children = [{ type: 'block', children: [] }]
  add(g, { type: 'embed', ...src('eq-G1-area') }, { type: 'container', kind: 'figure', enumerator: 'G1.1', ...src('fig-G1-triangle') })
  g.parts = [{ name: 'abstract', mdast: { type: 'root', children: [{ type: 'inlineMath', value: '\\nope' }, { type: 'crossReference', label: 'eq-G1-pythagoras', identifier: 'eq-g1-pythagoras', kind: 'equation', remote: true }] } }]
  const e = deps(s).errors.join('\n'); assert.match(e, /"eq-G1-area"/); assert.match(e, /"fig-G1-triangle"/); assert.match(e, /spheres\.md \(abstract\):1: equation \(G1\.1\)/)
  assert.match(c.checkPages(s, c.loadNotation(fix('notation.yml'))).join('\n'), /\(abstract\):1: \\nope is not in the registry/)
})
test('page parts are read from the page data', () => { const d = dir(); cpSync(fix('site'), d, { recursive: true }); const j = JSON.parse(text('site/g3.spheres.json')); j.frontmatter.parts = { abstract: { mdast: { type: 'root', children: [] } } }; writeFileSync(join(d, 'g3.spheres.json'), JSON.stringify(j)); assert.deepEqual(page(c.readSite(d), 'G3').parts.map((p) => p.name), ['abstract']) })
test('dependencies: pages outside a topic folder are named; no page of a topic is an error', () => {
  const s = S(); for (const p of s) if (p.topic) { p.location = '/notes' + p.location; p.topic = null }
  assert.match(deps(s).errors.join(), /no page belongs to a topic/); assert.match(c.checkNumbers(c.labels(s)).join(), /no label belongs to a topic/)
  const t = S(); page(t, 'G3').topic = null; t.find((p) => p.location === '/G3/spheres.md').location = '/notes/G3/spheres.md'; assert.match(deps(t).warnings.join('\n'), /\/notes\/G3\/spheres\.md: not checked/)
})
test('dependencies: headings with the same text in two topics', () => {
  const s = S(), h = { type: 'heading', depth: 2, label: 'Exercises', identifier: 'exercises', html_id: 'exercises', implicit: true }
  add(page(s, 'G1'), h, { type: 'crossReference', kind: 'heading', label: 'exercises', identifier: 'exercises', resolved: true }); add(page(s, 'G2'), h)
  assert.deepEqual(c.checkDeps({ map: c.loadMap(fix('map.yaml')), site: s }).errors, [])
})

test('command line: an unknown option or one without its value is wrong use', () => {
  const m = fix('map.yaml'), n = fix('notation.yml')
  for (const a of [['map', 'check', m, '--source', fix('sources.yaml')], ['notation', 'check', n, '--sites', fix('site')], ['notation', 'check', n, '--site', '--terms', fix('terms.yml')], ['deps', m, fix('site'), '--notation'], ['map', 'check', m, m], ['selftest', 'entry', m, 'G1', '/tmp', '--size', 'x']]) assert.equal(cli(...a).code, 2, a.slice(0, 2) + ' ' + a.at(-1))
  assert.equal(cli('map', 'check', m, `--sources=${fix('sources.yaml')}`).code, 0); assert.equal(cli('map', 'check', m, `--sources=${variant('sources.yaml', ['G3:', 'G4:'], ['G4: [{ cite: "Example, T', 'G5: [{ cite: "Example, T'])}`).code, 1)
})
test('command line: a file that cannot be read or parsed is exit 2 and names the file', () => {
  const d = dir(), w = (f, s) => { writeFileSync(join(d, f), s); return join(d, f) }, shut = w('shut.yaml', 'topics: []'); chmodSync(shut, 0)
  for (const a of [['map', 'check', w('a.yaml', 'topics: [')], ['equations', 'web', '--labels', w('l.json', '{')], ['map', 'check', w('e.yaml', '')], ['pdg', 'B0', 'mass', '--file', w('p.txt', 'x')], ['labels', d], ...(process.getuid?.() === 0 ? [] : [['map', 'check', shut]])]) { const r = cli(...a); assert.equal(r.code, 2, a.join(' ') + r.err); assert.ok(r.err.includes(d), r.err); assert.doesNotMatch(r.err, /\n\s+at /) }
})

const lines = (...rows) => '* MASSES 2026 EDITION\n' + rows.join('\n') + '\n'
const row = (id, m, ep, em, w, wp, wm, name, q) => [String(id).padStart(8), ' '.repeat(25), m.padEnd(18), ' ', ep.padStart(8), ' ', em.padStart(8), ' ', w.padEnd(18), ' ', wp.padStart(8), ' ', wm.padStart(8), ' ', `${name.padEnd(20)}${q}`].join('')
test('PDG: errors that differ are printed as they are, and compared', () => {
  const H = (wm) => c.parsePdg(lines(row(25, '1.2520E+02', '+1.1E-01', '-1.1E-01', '3.0E-03', '+1.5E-03', wm, 'H', '0'))), a = H('-7.0E-04'), w = c.lookup(a, 'H0', 'width')
  assert.equal(w.text, '3.0'); assert.equal(w.full, '3.0 +1.5 −0.7'); assert.equal(c.lookup(a, 'H0', 'mass').full, '125200 ± 110'); assert.equal(c.diffEditions(a, H('-9.0E-04')).length, 1)
  const t = c.lookup(a, 'H0', 'lifetime').full; assert.match(t, /^\S+e-22 \+\S+e-22 −\S+e-22$/); const [v, up, down] = t.replace('−', '+').split(' +').map(Number); assert.ok(up / v < 0.31 && down / v > 0.33, t)
})
test('PDG: the uncertainty of a precise lifetime is not lost', () => {
  const t = c.parsePdg(lines(row(13, '1.056583755E-01', '+2.3E-09', '-2.3E-09', '2.9959836E-19', '+3.0E-25', '-3.0E-25', 'mu', '-'))); assert.equal(c.lookup(t, 'mu-', 'lifetime').full, '2.1969812e-6 ± 0.0000022e-6')
})
test('PDG on a page: errors that differ', () => { const f = join(dir(), 'p.txt'); writeFileSync(f, lines(row(25, '1.2520E+02', '+1.1E-01', '-1.1E-01', '3.0E-03', '+1.5E-03', '-7.0E-04', 'H', '0'))); assert.equal(coursePlugin({ pdg: f }).roles[0].run({ body: 'H0 width ±' })[0].value, '(3.0 +1.5 −0.7)\u00a0MeV') })

test('PDF: each .aux file is compared, cleveref entries are skipped, a wrong topic is an error', () => {
  const l = L(), lab = (id, n) => `\\newlabel{${id}}{{${n}}{1}{}{equation.1}{}}\n`, ok = lab('eq-G1-pythagoras', 'G1.1') + lab('eq-G1-area', 'G1.3') + lab('fig-G1-triangle', 'G1.1')
  assert.match(c.checkPdf(l, lab('eq-G1-area', 'G1.7') + ok, 'G1').errors.join(), /eq-G1-area: PDF G1\.7, web G1\.3/); assert.deepEqual(c.checkPdf(l, ok + ok + '\\newlabel{eq-G1-area@cref}{{[equation][3][]G1.3}{1}}', 'G1'), { n: 3, errors: [] })
  assert.match(c.checkPdf(l, ok, 'G9').errors.join(), /G9: no numbered label on the web/)
})
test('freeze: capitals do not matter, \\eqref too, \\cref to another topic is an error', () => {
  const o = { labels: L(), own: new Set(['eq-X']) }; assert.equal(c.freezeRefs('\\ref{EQ-g1-area} \\eqref{eq-G1-area} \\eqref{eq-X}', o).tex, 'G1.3 (G1.3) \\eqref{eq-X}')
  assert.deepEqual(c.freezeRefs('\\cref{eq-X} \\cref{eq-G1-area}', o).missing, ['\\cref{eq-G1-area} (use \\ref)'])
})

test('INSPIRE: a changed field is written so that BibTeX reads it', async () => {
  const get = async (u) => (u.includes('format=bibtex') ? text('inspire/1124337.bib') : text('inspire/search.json')), run = (set) => c.sync([{ kind: 'key', id: 'ATLAS:2012yve', set }], { get, wait: 0 }).then((r) => r.bib)
  assert.match(await run({ title: 'The "God" particle' }), /title = \{The "God" particle\},/); assert.match(await run({ note: "mass of $\\eta$'s and $& $$" }), /note = \{mass of \$\\eta\$'s and \$& \$\$\}\n\}/); assert.match(await run({ year: 2013 }), /year = \{2013\}\n\}/)
  await assert.rejects(run({ collaboration: null }), /ATLAS:2012yve: "collaboration" is empty/); await assert.rejects(run({ title: 'a } b' }), /braces/)
})

const reg = (...s) => s.map((x, i) => ({ id: `s${i}`, macro: `\\sym${'abcdef'[i]}`, read: 'r', meaning: 'm', unit: '1', topic: 'G1', ...x })), typed = (tex, bare) => { const s = S().slice(0, 1); s[0].mdast = { type: 'root', children: [{ type: 'inlineMath', value: tex }] }; return c.checkPages(s, reg({ tex: 'Q', bare: [bare] })) }
test('notation: a typed-out symbol is found with other scripts around it, and not inside words and units', () => {
  for (const [t, b] of [['p^2_T', 'p_T'], ['p^{\\mu}_T', 'p_T'], ["r'_0", 'r_0'], ['r^{2}_{0}', 'r_0'], ['\\frac{1}{p_{T}}', 'p_T'], ['e^{-m r}', 'm'], ['m^2', 'm'], ['{p}_T', 'p_T'], ['p_{\\mathrm T}', 'p_{\\mathrm{T}}']]) assert.equal(typed(t, b).length, 1, t)
  for (const [t, b] of [['5\\,\\text{ mm}', 'm'], ['\\mathrm{m}', 'm'], ['\\text{momentum}', 'm'], ['\\begin{matrix} a \\end{matrix}', 'm'], ['m_1', 'm'], ['r_{01}', 'r_0'], ['\\bar r_0', 'x'], ['\\operatorname{am}', 'm']]) assert.deepEqual(typed(t, b), [], t)
})
test('notation: printed alike in another way of writing', () => {
  const alike = (a, b) => c.checkNotation(reg({ tex: a }, { tex: b })).filter((e) => /printed as/.test(e)).length
  for (const [a, b] of [['p^*_1', 'p_1^*'], ["p'", 'p^\\prime'], ['p_{\\rm T}', 'p_{\\mathrm{T}}'], ['x \\ne y', 'x \\neq y']]) assert.equal(alike(a, b), 1, a); for (const [a, b] of [['p_T', 'p_{\\mathrm T}'], ['p_1', 'p^1'], ['c', 'C']]) assert.equal(alike(a, b), 0, a)
})
test('notation: names LaTeX has, though KaTeX does not', () => { for (const m of ['\\L', '\\O', '\\time', '\\year', '\\part', '\\date', '\\ref']) assert.match(c.checkNotation(reg({ tex: 'x', macro: m })).join(), /TeX command already/, m) })
test('notation: macros are not written from a faulty registry', () => { const r = cli('notation', 'macros', variant('notation.yml', ["tex: 'R', ", '']), '--for', 'latex'); assert.equal(r.code, 1); assert.equal(r.out, '') })

test('map: hours are a number; a route names all it lacks, also what the map does not have', () => {
  assert.match(c.checkMap(c.loadMap(variant('map.yaml', ['hours: 4', 'hours: "3-4"']))).errors.join(), /G3: hours is "3-4", not a number/)
  assert.deepEqual(c.route(c.loadMap(fix('map.yaml')), { topics: 'G3', assumes: 'N1' }).missing, ['N2', 'G1', 'G2']); assert.deepEqual(c.route(c.loadMap(variant('map.yaml', ['needs: [G2] }', 'needs: [G2, Z1] }'])), 'spheres').missing, ['Z1'])
})
