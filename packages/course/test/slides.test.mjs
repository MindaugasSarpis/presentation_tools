// `course slides …` on a small course (test/fixtures/slides-course): the paths and settings of course.yml reach the
// generated entries, and the edition filter keeps an old deck out of the gates.
import test from 'node:test'; import assert from 'node:assert/strict'
import { chmodSync, cpSync, mkdirSync, readFileSync, existsSync, symlinkSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'; import http from 'node:http'; import { parse } from 'yaml'; import { fix } from './util.mjs'; import { doubledLook } from '../slides/doubled-look.mjs'
import { scratchDir } from '../lib/tmp.mjs'

const BIN = join(import.meta.dirname, '..', 'bin', 'course.mjs')
const copy = () => { const d = scratchDir('slides-'); cpSync(fix('slides-course'), d, { recursive: true }); return d }
const course = (cwd, ...args) => spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: 'utf8', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '' } })

test('slides entries: theme, addons, look, title template, a deck\'s head and addons, from course.yml and decks.json', () => {
  const d = copy(), r = course(d, 'slides', 'entries')
  assert.equal(r.status, 0, r.stderr)
  const e1 = readFileSync(join(d, 'content', 'deck.01-first.md'), 'utf8')
  assert.match(e1, /^---\ntheme: \.\/node_modules\/presentation-style\/slidev\nrouterMode: hash\ncolorSchema: dark\naddons:\n  - slidev-addon-course\n  - slidev-addon-python-runner\n  - slidev-addon-stage\ntitleTemplate: "%s · A Course"\nfavicon: "\/favicon.svg"\ntitle: "The First"\nduration: \d+min\ncourseTerm: "Autumn 2027"\ncourseWeek: 1\nlook: course-2027\ncourse: "A Course"\ncourseLectures: 2\nstage: seminar01\nsrc: \.\/slides\/01_First\.md\n---/)
  const e2 = readFileSync(join(d, 'content', 'deck.02-second.md'), 'utf8')
  assert.match(e2, /src: \.\/slides\/02b_More\.md/); assert.doesNotMatch(e2, /stage:/)
  assert.match(r.stderr + r.stdout, /aim "wishful-thinking" is not one of reproducibility, automation/)
  const menu = JSON.parse(readFileSync(join(d, 'content', 'public', 'lectures.json'), 'utf8'))
  assert.deepEqual(menu.decks.map((x) => [x.slug, x.seminar]), [['01-first', 1], ['02-second', null], ['old-one', null]])
})

test('slides entries: an addons block in a head file adds to the course\'s addons, each once', () => {
  const d = copy(); writeFileSync(join(d, 'content', 'slides', '01_First.head.yaml'), '# own addons\naddons:\n  - slidev-addon-python-runner\n  - slidev-addon-seminar01\nstage: x\n')
  assert.equal(course(d, 'slides', 'entries').status, 0)
  const e1 = readFileSync(join(d, 'content', 'deck.01-first.md'), 'utf8')
  assert.equal(e1.match(/^addons:/gm).length, 1)
  assert.match(e1, /addons:\n  - slidev-addon-course\n  - slidev-addon-python-runner\n  - slidev-addon-stage\n  - slidev-addon-seminar01\n/)
  assert.match(e1, /\nstage: x\nsrc:/)
  writeFileSync(join(d, 'content', 'slides', '01_First.head.yaml'), 'addons: [slidev-addon-seminar01, "slidev-addon-course"]\n')
  assert.equal(course(d, 'slides', 'entries').status, 0)
  assert.match(readFileSync(join(d, 'content', 'deck.01-first.md'), 'utf8'), /addons:\n  - slidev-addon-course\n  - slidev-addon-python-runner\n  - slidev-addon-stage\n  - slidev-addon-seminar01\ntitleTemplate/)
})

test('slides entries: aims as a map give the cover their words', () => {
  const d = copy(), f = join(d, 'content', 'decks.json'), m = JSON.parse(readFileSync(f, 'utf8'))
  m.aims = { reproducibility: 'reproducibility', automation: 'automation of the work' }; m.presenter = 'A. Lecturer'; writeFileSync(f, JSON.stringify(m))
  const r = course(d, 'slides', 'entries'); assert.equal(r.status, 0, r.stderr)
  const e1 = readFileSync(join(d, 'content', 'deck.01-first.md'), 'utf8')
  assert.match(e1, /speaker: "A\. Lecturer"\ncourseLectures: 2\naimNames: \{"reproducibility":"reproducibility","automation":"automation of the work"\}/)
  assert.match(r.stderr + r.stdout, /aim "wishful-thinking" is not one of reproducibility, automation/)
})

test('slides entries: every deck that is built has the look, whatever its edition; an old one only if it names one', () => {
  const d = copy(), f = join(d, 'content', 'decks.json'), m = JSON.parse(readFileSync(f, 'utf8')), look = () => m.decks.map((x) => readFileSync(join(d, 'content', `deck.${x.slug}.md`), 'utf8').match(/^look: (.*)$/m)?.[1])
  assert.equal(m.decks[2].slug, 'old-one'); m.decks[1].edition = 2028; writeFileSync(f, JSON.stringify(m))
  assert.equal(course(d, 'slides', 'entries').status, 0); assert.deepEqual(look(), ['course-2027', 'course-2027', undefined])
  m.decks[2].look = 'own'; delete m.decks[1].edition; writeFileSync(f, JSON.stringify(m)); writeFileSync(join(d, 'course.yml'), readFileSync(join(d, 'course.yml'), 'utf8').replace(/^ *editions:.*\n/m, ''))
  assert.equal(course(d, 'slides', 'entries').status, 0); assert.deepEqual(look(), ['course-2027', 'course-2027', 'own'])
})

test('a deck that is not built stops qa, build and demos: nothing was checked, and that passed', () => {
  const d = copy()
  for (const verb of ['qa', 'build', 'demos']) { const r = course(d, 'slides', verb, '--only', 'old-one'); assert.equal(r.status, 2, verb + r.stdout + r.stderr); assert.match(r.stderr, /no deck "old-one" among those built: 01-first, 02-second/) }
})

test('a look without presentation-style is an error, not the base look', () => {
  const d = copy(), pkg = scratchDir('pkg-'), at = join(import.meta.dirname, '..')
  for (const f of ['slides', 'lib', 'package.json']) cpSync(join(at, f), join(pkg, f), { recursive: true })
  mkdirSync(join(pkg, 'node_modules')); symlinkSync(join(at, 'node_modules', 'yaml'), join(pkg, 'node_modules', 'yaml'))
  const r = spawnSync(process.execPath, [join(pkg, 'slides', 'check-look.mjs')], { cwd: d, encoding: 'utf8', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '' } })
  assert.notEqual(r.status, 0); assert.match(r.stderr, /names the look "course-2027", and .* has no presentation-style with looks/)
})

test('the workbook\'s mkdocs: `env python3` in its first line is asked for the theme too', () => {
  const bin = scratchDir('mk-'), at = JSON.stringify(join(import.meta.dirname, '..', 'slides', 'mkdocs.mjs'))
  const put = (f, s) => { writeFileSync(join(bin, f), s); chmodSync(join(bin, f), 0o755) }
  put('mkdocs', '#!/usr/bin/env python3\n')
  const ask = (python) => { put('python3', `#!/bin/sh\nexit ${python}\n`); return JSON.parse(spawnSync(process.execPath, ['--input-type=module', '-e', `const { findMkdocs } = await import(${at}); console.log(JSON.stringify(findMkdocs()))`], { encoding: 'utf8', env: { PATH: `${bin}:/usr/bin:/bin`, HOME: bin, MKDOCS: '' } }).stdout) }
  assert.equal(ask(0).cmd, join(bin, 'mkdocs')); assert.match(ask(1).error, /no mkdocs with mkdocs-material/)
})

test('slides entries: a head file that is missing stops the run', () => {
  const d = copy(); cpSync(fix('slides-course/content/decks.json'), join(d, 'content', 'decks.json'))
  const m = JSON.parse(readFileSync(join(d, 'content', 'decks.json'), 'utf8')); m.decks[0].head = 'none.head.yaml'
  require_write(join(d, 'content', 'decks.json'), JSON.stringify(m))
  const r = course(d, 'slides', 'entries'); assert.notEqual(r.status, 0); assert.match(r.stderr, /names head none\.head\.yaml, which does not exist/)
})

test('slides.editions: an old deck is not timed', () => {
  const d = copy(); course(d, 'slides', 'entries')
  const r = course(d, 'timing'); assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /01_First/); assert.doesNotMatch(r.stdout, /old_One/)
})

test('a course without seminars is timed on its decks', () => {
  const d = copy(), y = join(d, 'course.yml'); writeFileSync(y, readFileSync(y, 'utf8').replace(/^( *workbook:).*$/m, '$1 none'))
  assert.match(readFileSync(y, 'utf8'), /workbook: none/); course(d, 'slides', 'entries')
  const r = course(d, 'timing'); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /01_First/); assert.doesNotMatch(r.stdout, /Seminars/)
})

test('without course.yml the defaults are the data analysis course\'s layout', async () => {
  const d = scratchDir('bare-')
  const r = spawnSync(process.execPath, ['-e', "import('" + join(import.meta.dirname, '..', 'slides', 'root.mjs') + "').then((m) => console.log(JSON.stringify([m.CONTENT, m.THEME, m.ADDONS, m.LOOK, m.EDITIONS, m.SITE.frozen])))"], { cwd: d, encoding: 'utf8', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '' } })
  const [content, theme, addons, look, editions, frozen] = JSON.parse(r.stdout)
  assert.equal(content, join(d, 'lectures', 'content')); assert.equal(theme, './theme'); assert.deepEqual(addons, ['slidev-addon-python-runner', 'slidev-addon-explain3d'])
  assert.equal(look, null); assert.equal(editions, null); assert.deepEqual(frozen, [])
})

test('course help lists the slide verbs; a verb runs from the course root found above the folder', () => {
  const r = course(fix('slides-course'), 'help'); assert.match(r.stdout, /course slides qa/); assert.match(r.stdout, /course site build/)
  const d = copy(), sub = join(d, 'content', 'slides'), r2 = course(sub, 'slides', 'entries')
  assert.equal(r2.status, 0, r2.stderr); assert.ok(existsSync(join(d, 'content', 'deck.01-first.md')))
})

import { writeFileSync as require_write } from 'node:fs'

test('decks.json redirects: old addresses in the 404 page, a target that is not a deck stops the build', () => {
  const d = copy(), out = scratchDir('landing-'), f = join(d, 'content', 'decks.json'), m = JSON.parse(readFileSync(f, 'utf8'))
  const gen = (manifest) => spawnSync(process.execPath, ['--input-type=module', '-e',
    `const { genLanding } = await import(${JSON.stringify(join(import.meta.dirname, '..', 'slides', 'gen-landing.mjs'))}); await genLanding(${JSON.stringify(manifest)}, ${JSON.stringify(out)}, '/c')`],
  { cwd: d, encoding: 'utf8', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '' } })
  let r = gen(m); assert.equal(r.status, 0, r.stderr)
  assert.doesNotMatch(readFileSync(join(out, '404.html'), 'utf8'), /"01-old"/)
  r = gen({ ...m, redirects: { '01-old': '01-first', '02-renamed': ['02-second', true] } }); assert.equal(r.status, 0, r.stderr)
  const page = readFileSync(join(out, '404.html'), 'utf8')
  assert.match(page, /"01-old":\["01-first",false\]/); assert.match(page, /"02-renamed":\["02-second",true\]/)
  r = gen({ ...m, redirects: { '01-old': '99-gone' } })
  assert.notEqual(r.status, 0); assert.match(r.stderr, /redirect 01-old → 99-gone, but 99-gone is not in decks\.json/)
})

test('slides entries: slides.headmatter in every entry; a theme named through a symlink is written as its real folder', () => {
  const d = copy(), yml = join(d, 'course.yml')
  mkdirSync(join(d, 'style-real', 'slidev'), { recursive: true }); mkdirSync(join(d, 'content', 'node_modules'))
  symlinkSync(join(d, 'style-real'), join(d, 'content', 'node_modules', 'presentation-style'), 'dir')
  writeFileSync(yml, readFileSync(yml, 'utf8').replace('slides:\n', 'slides:\n  headmatter: { courseData: data2027, superscripts: true }\n'))
  assert.equal(course(d, 'slides', 'entries').status, 0)
  for (const slug of ['01-first', '02-second']) {
    const e = readFileSync(join(d, 'content', `deck.${slug}.md`), 'utf8')
    assert.match(e, /\ncourseData: "data2027"\nsuperscripts: true\n/)
    assert.match(e, /^theme: \.\.\/style-real\/slidev$/m, 'the real folder, not node_modules/presentation-style')
  }
  // the head file's lines come after the course's
  assert.match(readFileSync(join(d, 'content', 'deck.01-first.md'), 'utf8'), /superscripts: true\nstage: seminar01\nsrc:/)
})

test('slides entries: an addons block in a head file in any form of YAML; a key of the head wins over the course\'s', () => {
  const d = copy(), head = join(d, 'content', 'slides', '01_First.head.yaml'), read = () => readFileSync(join(d, 'content', 'deck.01-first.md'), 'utf8')
  writeFileSync(join(d, 'course.yml'), readFileSync(join(d, 'course.yml'), 'utf8') + '  headmatter: { stage: course, courseData: data2027 }\n')
  const ADDONS = /\naddons:\n  - slidev-addon-course\n  - slidev-addon-python-runner\n  - slidev-addon-stage\n  - slidev-addon-seminar01\ntitleTemplate/
  for (const block of ['addons:\n- slidev-addon-seminar01\n- slidev-addon-course # again\n', 'addons: # ours\n  - "slidev-addon-seminar01"   # the scene\n', 'addons: [slidev-addon-seminar01] # one\n', 'addons: [\n  slidev-addon-seminar01,\n  ]\n']) {
    writeFileSync(head, block + 'stage:\n  scene: own\ntitle: "Of the head"\n')
    const r = course(d, 'slides', 'entries'); assert.equal(r.status, 0, r.stderr)
    const block1 = read().split('---')[1], m = parse(block1)  // a key given twice is an error here
    assert.match(read(), ADDONS, block); assert.deepEqual(m.stage, { scene: 'own' }); assert.equal(m.title, 'Of the head'); assert.equal(m.courseData, 'data2027')
  }
  assert.match(readFileSync(join(d, 'content', 'deck.02-second.md'), 'utf8'), /\nstage: "course"\n/)
})

test('slides serve: an address that is no address is answered 400, and the server stays up', async () => {
  const d = copy(); mkdirSync(join(d, 'dist')); writeFileSync(join(d, 'dist', 'index.html'), 'here')
  const port = 20000 + (process.pid % 20000), p = spawn(process.execPath, [BIN, 'slides', 'serve', String(port)], { cwd: d, env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '' }, detached: true })
  try {
    await new Promise((ok, no) => { p.stdout.on('data', ok); p.on('exit', () => no(new Error('the server did not start'))) })
    const get = (path) => new Promise((ok, no) => http.get({ port, path }, (r) => { let s = ''; r.on('data', (c) => { s += c }); r.on('end', () => ok([r.statusCode, s])) }).on('error', no))
    assert.equal((await get('/%zz'))[0], 400); assert.equal((await get('/%00'))[0], 400)
    assert.deepEqual(await get('/'), [200, 'here']); assert.equal((await get('/none'))[0], 404)
  } finally { process.kill(-p.pid) }
})

test('a deck with figure-look.css twice is named', () => {
  const d = scratchDir('slides-'); mkdirSync(join(d, 'assets'))
  writeFileSync(join(d, 'assets', 'a.css'), '.ixf-tl{x:1}'); assert.equal(doubledLook(d), null)
  writeFileSync(join(d, 'assets', 'b.css'), '.a{}.ixf-tl{x:1}'); assert.match(doubledLook(d), /2 times/)
})

test('look check: a typed colour, a tint no look knows, a reason for it, and a reason that is not needed', () => {
  const d = copy(), put = (f, s) => { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), s) }
  const run = () => { const r = course(d, 'look', 'check'); return { code: r.status, out: r.stdout + r.stderr } }
  assert.equal(run().code, 0, run().out)
  put('content/components/A.vue', '<template><img src="/figures/tint_a.svg"><i style="color:#7dd3fc" /></template>\n')
  put('content/public/figures/tint_a.svg', '<svg><path fill="#7fb8e6"/><path fill="#7dd3fc"/></svg>'); put('content/public/figures/first.svg', '<svg><path fill="#7fb8e6"/></svg>')
  let r = run(); assert.equal(r.code, 1); assert.match(r.out, /components\/A\.vue:1 #7dd3fc is dark\.accent/); assert.match(r.out, /tint_a\.svg: #7fb8e6 \(1 ×\)/); assert.doesNotMatch(r.out, /first\.svg/, 'a picture no slide names')
  put('content/components/A.vue', '<template><img src="/figures/tint_a.svg"><i style="color:var(--accent)" /></template>\n')
  put('config/look-allow.json', JSON.stringify({ pictures: { 'figures/tint_a.svg': 'a colour map' } }))
  r = run(); assert.equal(r.code, 0, r.out); assert.match(r.out, /1 file\(s\) kept as they are/)
  put('config/look-allow.json', JSON.stringify({ pictures: { 'figures/tint_a.svg': 'a colour map', 'figures/gone.svg': 'x' } }))
  r = run(); assert.equal(r.code, 1); assert.match(r.out, /gone\.svg" is not needed any more/)
})

test('mkdocs: one without mkdocs-material is passed over, and the site build stops before it builds anything', () => {
  const d = copy(); writeFileSync(join(d, 'mkdocs'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
  mkdirSync(join(d, 'workbook'), { recursive: true }); writeFileSync(join(d, 'workbook', 'mkdocs.yml'), 'site_name: x\n')
  const m = join(d, 'content', 'decks.json'); writeFileSync(m, JSON.stringify({ ...JSON.parse(readFileSync(m, 'utf8')), site: { url: 'https://example.org/x/' } }))
  const r = spawnSync(process.execPath, [BIN, 'site', 'build'], { cwd: d, encoding: 'utf8', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '', MKDOCS: join(d, 'mkdocs') } })
  assert.equal(r.status, 2, r.stdout + r.stderr); assert.match(r.stderr, /no mkdocs with mkdocs-material \(\$MKDOCS is /); assert.ok(!existsSync(join(d, 'dist')))
})

test('a number means the deck that is built; a course of one edition builds and lists it without --edition', () => {
  const d = copy(), f = join(d, 'content', 'decks.json'), m = JSON.parse(readFileSync(f, 'utf8'))
  m.decks.unshift({ slug: '01-old', title: 'The Old First', block: 'A', srcs: ['gone.md'] }); m.decks.find((x) => x.slug === '01-first').draft = true
  writeFileSync(f, JSON.stringify(m))
  assert.equal(course(d, 'slides', 'words', '1').status, 0, 'not the old deck, whose file is gone'); assert.equal(course(d, 'slides', 'words', '9').status, 2)
  const r = course(d, 'landing', 'build', '--out', 'l'); assert.equal(r.status, 0, r.stderr)
  const page = readFileSync(join(d, 'l', 'index.html'), 'utf8'); assert.match(page, /01-first\//); assert.doesNotMatch(page, /01-old/)
})
