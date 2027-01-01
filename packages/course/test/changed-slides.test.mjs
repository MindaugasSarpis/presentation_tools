// The slides a change touches (slides/changed-slides.mjs), on a small course in a git repository of its own.
import test from 'node:test'; import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'; import { BIN } from './util.mjs'
import { atOf, atText, deckOf, deckSlides, gitChanges, isDemo, parseAt, selectSlides, slidesAt } from '../slides/changed-slides.mjs'

const ONE = `---
layout: cover
title: One
---

# One

---

# A **Picture**

<img src="/figures/viz_a.svg" />

---
class: demo
---

# A Demo

<LineFit />

---

# Code

\`\`\`python
---
x = 1
\`\`\`
`
const FILES = {
  'course.yml': "slides:\n  content: c\n  editions: ['2027']\n", 'package.json': JSON.stringify({ dependencies: { 'presentation-course': 'v1', vue: '3' } }), 'pnpm-lock.yaml': 'packages:\n  presentation-course@1: { r: 1 }\n  vue@3: { r: 1 }\n',
  'c/decks.json': JSON.stringify({ term: 'A', decks: [{ slug: '01-one', srcs: ['01.md'], edition: 2027 }, { slug: '02-two', srcs: ['02.md', '02b.md'], edition: 2027 }, { slug: '02-old', srcs: ['old.md'] }] }, null, 1),
  'c/slides/01.md': ONE, 'c/slides/02.md': '# Two\n\n---\n\n# Card\n\n<DataCard id="a" />\n', 'c/slides/02b.md': '# More\n\n<line-fit/>\n', 'c/slides/old.md': '# Old\n\n<LineFit />\n',
  'c/glossary.02-two.md': '# Glossary\n', 'c/glossary/2027/02.md': '| Term | Meaning | First on |\n| --- | --- | --- |\n| a card | a thing | Card |\n',
  'c/components/LineFit.vue': "<template><Axis /></template>\n<script setup>\nimport { f } from './lib/fit.js'\nconst d = useData('p1_line')\n</script>\n",
  'c/components/Axis.vue': '<template><svg /></template>\n', 'c/components/lib/fit.js': "export * from './sum.js'\n", 'c/components/lib/sum.js': 'export const f = 1\n', 'c/components/Unused.vue': '<template />\n',
  'c/data/p1_line.json': '{}', 'c/public/figures/viz_a.svg': '<svg/>', 'c/public/figures/viz_ab.svg': '<svg/>', 'c/datasets.json': '{}', 'c/notation.json': '{ "symbols": [], "words": [], "retired": [], "budget": {} }', 'c/terms.json': '{ "terms": [] }', 'c/theme/a.css': '', 'scripts/x.mjs': '', 'landing/a.js': '', 'docs/a.md': '',
}
const repo = (t) => {
  const d = mkdtempSync(join(tmpdir(), 'course-changed-')); t.after(() => rmSync(d, { recursive: true, force: true }))
  const put = (f, s) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), s) }
  const git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@b', ...a], { cwd: d, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr) }
  for (const [f, s] of Object.entries(FILES)) put(f, s)
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'a')
  const read = (f) => readFileSync(join(d, f), 'utf8')
  return { d, put, git, read, has: (f) => existsSync(join(d, f)), commit: () => { git('add', '-A'); git('commit', '-qm', 'b') }, change: (f, a, b) => { const s = readFileSync(join(d, f), 'utf8'); assert.ok(s.includes(a), a); put(f, s.replace(a, b)) },
    pick: () => { const decks = JSON.parse(read('c/decks.json')).decks.filter((x) => x.edition), g = gitChanges('HEAD', d); const r = selectSlides({ ...g, decks, root: d, content: join(d, 'c'), ignore: [/^docs\//] }); return { ...r, at: atText(r.slides) } } }
}

test('the slides of a deck: numbered over its files, the glossary last; a --- in code is no new slide', (t) => {
  const { d } = repo(t), two = deckSlides({ slug: '02-two', srcs: ['02.md', '02b.md'] }, join(d, 'c')), one = deckSlides({ slug: '01-one', srcs: ['01.md'] }, join(d, 'c'))
  assert.deepEqual(two.map((s) => [s.n, s.title]), [[1, 'Two'], [2, 'Card'], [3, 'More'], [4, 'Glossary']])
  assert.deepEqual(one.map((s) => [s.n, s.title, s.from, s.to, isDemo(s)]), [[1, 'One', 1, 7, false], [2, 'A Picture', 8, 13, false], [3, 'A Demo', 14, 21, true], [4, 'Code', 22, 30, false]])
})

test('a slide\'s own lines: that slide; a deletion: the slides on both sides of it', (t) => {
  const a = repo(t); a.change('c/slides/01.md', 'x = 1', 'x = 2'); assert.equal(a.pick().at, '01-one:4')
  const b = repo(t); b.change('c/slides/01.md', 'class: demo\n', ''); assert.equal(b.pick().at, '01-one:3')
  const c = repo(t); c.put('c/slides/01.md', ONE.replace(/---\n\n# A \*\*Picture[\s\S]*?\/>\n\n/, '')); assert.match(c.pick().at, /^01-one:1-2$/)
})

test('a component, its module, its data and a figure are followed to the slides that use them, only of the built editions', (t) => {
  for (const [f, at] of [['c/components/LineFit.vue', '01-one:3,02-two:3'], ['c/components/Axis.vue', '01-one:3,02-two:3'], ['c/components/lib/sum.js', '01-one:3,02-two:3'], ['c/data/p1_line.json', '01-one:3,02-two:3'], ['c/public/figures/viz_a.svg', '01-one:2'], ['c/datasets.json', '02-two:2'], ['c/glossary/2027/02.md', '02-two:4']]) {
    const r = repo(t); r.put(f, FILES[f] + '\n '); const p = r.pick(); assert.equal(p.at, at, f); assert.deepEqual(p.unused, [], f)
  }
})

test('what a layout, a setup file or a global layer uses is on every slide', (t) => {
  for (const [user, text] of [['c/layouts/two.vue', '<template><Axis /></template>'], ['c/global-bottom.vue', '<template><Axis /></template>'], ['c/setup/main.ts', "import '../components/Axis.vue'"]]) {
    const r = repo(t); r.put(user, text); r.commit(); r.put('c/components/Axis.vue', '<template><svg></svg></template>')
    const p = r.pick(); assert.equal(p.at, '01-one:1-4,02-two:1-4', user); assert.match(p.why.join('\n'), new RegExp(`every slide, as ${user.slice(2)} uses it`))
  }
})

test('a file nothing names is listed; one that reaches no slide is not', (t) => {
  const r = repo(t); r.put('c/public/figures/viz_ab.svg', '<svg />'); r.put('c/components/Unused.vue', '<template></template>'); r.put('docs/a.md', 'x')
  const p = r.pick(); assert.equal(p.at, ''); assert.deepEqual(p.unused, ['c/components/Unused.vue', 'c/public/figures/viz_ab.svg'])
  const g = repo(t); g.git('rm', '-q', 'c/components/Unused.vue'); assert.deepEqual(g.pick().unused, [], 'a deleted file')
})

test('shared files: every slide of every built deck; the gates: one deck, the one with a demo; the lecture list: its page', (t) => {
  const ALL = '01-one:1-4,02-two:1-4'
  for (const [f, s] of [['c/theme/a.css', 'a{}'], ['c/looks/mine.json', '{}'], ['c/looks/mine.css', '.look-mine p {}'], ['course.yml', FILES['course.yml'] + '#'], ['package.json', JSON.stringify({ dependencies: { 'presentation-course': 'v1', vue: '4' } })], ['pnpm-lock.yaml', 'b\n']]) { const r = repo(t); r.put(f, s); assert.equal(r.pick().at, ALL, f) }
  const gates = repo(t); gates.put('package.json', JSON.stringify({ scripts: { qa: 'x' }, dependencies: { 'presentation-course': 'v2', vue: '3' } })); gates.put('pnpm-lock.yaml', 'packages:\n  presentation-course@2: { r: 1 }\n  vue@3: { r: 1 }\n'); gates.put('scripts/x.mjs', '1')
  assert.equal(gates.pick().at, '01-one:1-4'); assert.equal(gates.pick().tools, true)
  gates.put('pnpm-lock.yaml', 'packages:\n  presentation-course@2: { r: 1 }\n  vue@3.1: { r: 1 }\n'); assert.equal(gates.pick().at, ALL, 'another dependency moved with it')
  const both = repo(t); both.put('scripts/x.mjs', '1'); both.put('c/datasets.json', '{} '); assert.equal(both.pick().at, '02-two:2', 'slides are checked already: no sample')
  const land = repo(t); land.put('landing/a.js', '1'); assert.equal(land.pick().landing, true); assert.equal(land.pick().at, '')
  const words = repo(t); words.put('c/notation.json', '{} '); assert.equal(words.pick().source, true)
})

test('decks.json: the deck whose entry changed', (t) => {
  const r = repo(t); r.change('c/decks.json', '"02-two",', '"02-two", "title": "x",'); assert.equal(r.pick().at, '02-two:1-4'); assert.equal(r.pick().landing, true, 'its title is on the list page')
  const k = repo(t); k.change('c/decks.json', '"term": "A"', '"term": "B"'); const p = k.pick(); assert.equal(p.sample, true); assert.equal(p.landing, true); assert.equal(p.at, '01-one:1-4')
})

test('no hole in the map: words of the glossary, a head file, an addon folder, what the gates read, a file without a rule', (t) => {
  const ALL = '01-one:1-4,02-two:1-4', make = () => { const r = repo(t); r.change('c/decks.json', '"02-two",', '"02-two", "head": "02.head.yaml",'); r.put('c/slides/02.head.yaml', 'addons:\n  - addon-two\nstage: { stills: figures/s02/stills }\n'); r.put('c/two/package.json', '{ "name": "addon-two" }'); r.put('c/two/setup/main.ts', '1'); r.put('c/public/figures/s02/stills/07.jpg', '1'); r.commit(); return r }
  for (const [f, at] of [['c/terms.json', '02-two:4'], ['c/notation.json', '02-two:4'], ['c/slides/02.head.yaml', '02-two:1-4'], ['c/two/setup/main.ts', '02-two:1-4'], ['c/public/figures/s02/stills/07.jpg', '02-two:1-4'], ['c/style.css', ALL], ['c/slide-bottom.vue', ALL], ['other.toml', ALL]]) { const r = make(); r.put(f, r.has(f) ? r.read(f) + '\n' : 'x'); assert.equal(r.pick().at, at, f) }
  const c = make(); c.put('config/fidelity-allow.json', '{}'); assert.equal(c.pick().source, true); assert.equal(c.pick().at, '01-one:1-4')
})

test('slides are numbered as Slidev does: a hidden slide, a --- in a comment, an import', (t) => {
  const r = repo(t); r.put('c/slides/02.md', '# A\n\n---\nhide: true\n---\n\n# Hidden\n\n---\n\n# B\n\n<!--\n---\n-->\n\n---\nsrc: ./01.md\n---\n\n---\n\n# C\n')
  assert.deepEqual(deckSlides({ slug: '02-two', srcs: ['02.md'] }, join(r.d, 'c')).map((s) => `${s.n} ${s.title} ${s.file}`), ['1 A slides/02.md', '2 B slides/02.md', '3 One slides/01.md', '4 A Picture slides/01.md', '5 A Demo slides/01.md', '6 Code slides/01.md', '7 C slides/02.md', '8 Glossary glossary.02-two.md'])
  r.commit(); r.change('c/slides/02.md', '# C', '# C2'); assert.equal(r.pick().at, '02-two:7')
})

test('a part of a file (`src: ./part.md#2-3`): its numbers count hidden slides; the settings of the slide that imports it hold', (t) => {
  const r = repo(t), at = (src) => { r.put('c/slides/02.md', `# A\n\n---\nclass: demo\nsrc: ${src}\n---\n\n---\n\n# Z\n`); return deckSlides({ slug: '02-x', srcs: ['02.md'] }, join(r.d, 'c')).map((s) => s.title).join(' ') }
  r.put('c/slides/part.md', '# P1\n\n---\nhide: true\n---\n\n# P2\n\n---\n\n# P3\n\n---\n\n# P4\n')
  // as @slidev/parser's parseRangeString
  for (const [range, want] of [['', 'P1 P3 P4'], ['#2-3', 'P3'], ['#3-', 'P3 P4'], ['#1,4', 'P1 P4'], ['#all', 'P1 P3 P4'], ['#9', '']]) assert.equal(at(`./part.md${range}`), ['A', want, 'Z'].filter(Boolean).join(' '), range)
  at('./part.md#3'); const s = deckSlides({ slug: '02-x', srcs: ['02.md'] }, join(r.d, 'c')); assert.deepEqual(s.map(isDemo), [false, true, false])
  r.commit(); r.change('c/slides/02.md', '#3', '#4'); assert.equal(r.pick().at, '02-two:2', 'the line that names the part')
  // the style gate and the word count number them alike
  const two = spawnSync(process.execPath, [BIN, 'slides', 'words', '02-two', '--all'], { cwd: r.d, encoding: 'utf8', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '' } }).stdout
  assert.match(two, /^ +2 +\d+ +P4$/m); assert.match(two, /^ +3 +\d+ +Z$/m)
})

test('slide lists: 07:20-25,31 and back; a deck by number, the newest edition first', () => {
  const decks = [{ slug: '07-old' }, { slug: '07-new', edition: 2027 }, { slug: '08-x', edition: 2027 }]
  assert.deepEqual([...parseAt('07:20-22,31,08:')], [['07', [20, 21, 22, 31]], ['08', null]])
  assert.equal(deckOf('7', decks).slug, '07-new'); assert.equal(deckOf('old', decks).slug, '07-old'); assert.throws(() => deckOf('9', decks), /no deck "9"/)
  const at = atOf('07:1,3', decks); assert.deepEqual(at('07-new'), [1, 3]); assert.equal(at('08-x'), undefined); assert.equal(atOf(null, decks)('08-x'), null)
  const lists = (s) => [...slidesAt(s, [...decks, { slug: '12-c', edition: 2027 }])]
  assert.deepEqual(lists('07:20,07:'), [['07-new', null]], 'the whole deck wins'); assert.deepEqual(lists('7:1,07:3,7:2'), [['07-new', [1, 2, 3]]], 'one deck under two names'); assert.throws(() => lists('2:1'), /no deck "2"/, '2 is not 12')
  for (const bad of ['x', '07:5-3', '07:a']) assert.throws(() => parseAt(bad), /is no slide/)
  assert.equal(atText(new Map([['a', [1, 2, 3, 7]], ['b', [2]]])), 'a:1-3,7,b:2')
})

test('a glossary edit is checked on a fresh checkout too: the slides are written first', (t) => {
  const r = repo(t); r.git('rm', '-q', '--cached', 'c/glossary.02-two.md'); r.put('.gitignore', 'c/glossary.*.md\nc/deck.*.md\n'); r.commit(); rmSync(join(r.d, 'c/glossary.02-two.md'))
  r.change('c/glossary/2027/02.md', 'a thing', 'another thing')
  const x = spawnSync(process.execPath, [BIN, 'check', '--changed', '--plan'], { cwd: r.d, encoding: 'utf8', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '' } })
  assert.match(x.stdout, /2 slide\(s\) in 1 deck\(s\): 02-two:4-5/, x.stdout + x.stderr)
})

test('course check --changed --plan names the slides; a wrong slide or ref is an error; course check <topic> is the other command', (t) => {
  const r = repo(t), course = (...a) => { const x = spawnSync(process.execPath, [BIN, ...a], { cwd: r.d, encoding: 'utf8', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '' } }); return { code: x.status, out: x.stdout + x.stderr } }
  assert.match(course('check', '--changed').out, /no slide changed: nothing to check/)
  r.change('c/slides/01.md', '<LineFit />', '<LineFit  />')
  const p = course('check', '--changed', '--plan'); assert.equal(p.code, 0); assert.match(p.out, /1 slide\(s\) in 1 deck\(s\), 1 of them demos: 01-one:3/)
  assert.match(course('check', '--slides', '02:2-3', '--plan').out, /2 slide\(s\) in 1 deck\(s\), 0|2 slide\(s\) in 1 deck\(s\): 02-two:2-3/)
  for (const [a, re] of [[['--slides', '02:9'], /02-two has 5 slides: no 9/], [['--changed', 'nope'], /does not know "nope"/], [['--slides', '9:1'], /no deck "9"/], [['--changed', '--wrong'], /unknown option --wrong/]]) { const x = course('check', ...a); assert.equal(x.code, 2, x.out); assert.match(x.out, re) }
  assert.match(course('slides', 'changed', 'HEAD').out, /01-one:3/)
})
