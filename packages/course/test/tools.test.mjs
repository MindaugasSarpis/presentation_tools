// brief, check and publish on a small project (test/fixtures/project); look runs in a browser: scripts/look-smoke.mjs.
import test from 'node:test'; import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'; import { join } from 'node:path'
import { loadConfig, fill, matching } from '../lib/config.mjs'
import { brief } from '../lib/brief.mjs'
import { check, faults } from '../lib/check.mjs'
import { deployed, plan, privacy, publish } from '../lib/publish.mjs'
import { BIN, fix } from './util.mjs'

/** A copy of the project with the files it names one folder up. */
const project = () => {
  const d = mkdtempSync(join(tmpdir(), 'course-project-'))
  for (const f of ['map.yaml', 'sources.yaml', 'notation.yml', 'terms.yml']) cpSync(fix(f), join(d, f))
  cpSync(fix('project'), join(d, 'project'), { recursive: true }); return join(d, 'project')
}
const run = (cwd, ...a) => { const r = spawnSync(process.execPath, [BIN, ...a], { cwd, encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr } }

test('the project file is found from a folder below it; {id} and {lower} are filled in', () => {
  const p = project(), c = loadConfig(join(p, 'topics/G2-circles'))
  assert.equal(c.root, p); assert.equal(fill('/{lower}/{id}', { id: 'G2', lower: 'g2' }), '/g2/G2')
  assert.deepEqual(matching(c, '{dir}/*.md', { dir: 'topics/G2-circles' }), ['topics/G2-circles/circles.md', 'topics/G2-circles/tangents.md'])
  assert.throws(() => loadConfig(tmpdir()), /no course\.yml/)
})

test('brief of a written topic: its place, what it may assume, symbols, labels, sources, sections, rules, check', () => {
  const p = project(), r = brief(loadConfig(p), 'G2'), t = r.text
  assert.equal(r.cut.length, 0); assert.equal(r.size, t.length)
  assert.match(t, /^# Brief: G2 Circles\n/)
  assert.match(t, /Geometry · BSc · 3 h · core · written, state draft: topics\/G2-circles/)
  assert.match(t, /Needs directly: G1 Triangles\nNeeded by: G3 Spheres/)
  assert.match(t, /## May assume\n- N1 Whole numbers\n- N2 Roots\n- G1 Triangles/)
  assert.match(t, /Symbols G2 defines \(2\):\n\\radius  = R  the radius/)
  assert.match(t, /G1  \\hyp  = c/); assert.match(t, /G1  hypotenuse \(longest side\): The side opposite/)
  assert.doesNotMatch(t, /great circle/) // a term of G3, which G2 does not need
  assert.match(t, /eq-G1-pythagoras  G1\.1  a\^2 \+ b\^2 = c\^2/); assert.doesNotMatch(t, /eq-G3-area/)
  assert.match(t, /Labels of G2 \(1\), by page:\nCircles: eq-area G2\.1/)
  assert.match(t, /- Example, Circles <https:\/\/example\.org\/g2>/)
  assert.match(t, /circles\.md: Circles\n  6: The radius\n  10: The area\ntangents\.md: Tangents\n  6: A tangent\nproblems\.md \(not written yet\)/)
  assert.match(t, /### rules\.md\n### How a topic is written\n\n#### Labels/); assert.match(t, /# not a heading/) // headings move below the brief's, code stays
  assert.match(t, /More detail, when a question needs it: course\.yml\n\n## How to check\ncourse check G2\n$/) // a file that is not there is not named
})

test('brief of a topic not written: its skeleton; of an unknown one: an error', () => {
  const c = loadConfig(project())
  assert.match(brief(c, 'G3').text, /not written; skeleton skeletons\/G3\.md[\s\S]*## Sections\n#### What it is about[\s\S]*##### Area of a sphere \(2 h\)/)
  assert.match(brief(c, 'G4').text, /not written, no skeleton[\s\S]*No skeleton and no pages yet\./)
  assert.throws(() => brief(c, 'G9'), /G9 is not in/)
})

test('brief over its limit: the least needed parts are shortened first, and it says which', () => {
  const c = loadConfig(project()), full = brief(c, 'G2').size
  const r = brief(c, 'G2', { limit: full - 50 })
  assert.ok(r.size <= full - 50 && r.cut.length); assert.ok(!r.cut.some(([n]) => n === 'owned' || n === 'place')) // the most needed stay whole
  // a part shortened and then not needed short is given back
  const loose = brief(c, 'G2', { limit: full }); assert.deepEqual(loose.cut, [])
  const tiny = brief(c, 'G2', { limit: 100 })
  assert.equal(tiny.over, true); assert.ok(tiny.cut.some(([, l]) => l === 'pointer')); assert.match(tiny.text, /## Format rules \(see the file\)\nRead before writing: rules\.md/)
  const cli = run(c.root, 'brief', 'G2', '--limit', String(full - 50))
  assert.equal(cli.code, 0); assert.match(cli.err, /^brief G2: [\d,]+ characters \(~[\d,]+ tokens\), limit [\d,]+; shortened: [a-z ]+ \((short form|direct needs only|pointer to the file)\)[^\n]*\n$/)
  assert.equal(run(c.root, 'brief', 'G2', '--limit', 'many').code, 2)
})

test('faults: file:line in several forms, made relative; a failed step without a place gives its last lines', () => {
  const c = { root: '/p' }
  assert.deepEqual(faults(c, '/p/a/b.md:12 word simply\n⛔️ c.md:3:4: no target\n  - topics/x.yml:7: bad\nat f (node:internal/x.js:1:2)', false).map((f) => `${f.file}:${f.line} ${f.text}`), ['a/b.md:12 word simply', 'c.md:3 no target', 'topics/x.yml:7 bad'])
  assert.deepEqual(faults(c, 'one\ntwo\n', true), [{ text: 'one' }, { text: 'two' }])
  assert.deepEqual(faults(c, 'all fine', false), [])
})

test('check: quiet when in order; a planted fault named by file and line; only what changed runs again', () => {
  const p = project(), c = loadConfig(p), page = join(p, 'topics/G2-circles/circles.md')
  let r = check(c, 'G2'); assert.deepEqual([r.lines, r.ran, r.failed], [[], ['words, 2 files', 'pages: the pages of topic.yml'], []])
  r = check(c, 'G2'); assert.deepEqual(r.ran, []); assert.deepEqual(r.skipped.map((x) => x.replace(/ at \d\d:\d\d$/, '')), ['words', 'pages'])
  appendFileSync(page, '\nThe area is simply larger.\n')
  r = check(c, 'G2'); assert.deepEqual(r.lines, ['topics/G2-circles/circles.md:14: word a filler word (simply)  [words]']); assert.deepEqual([r.ran, r.failed], [['words, 1 file'], ['words']])
  assert.match(readFileSync(join(p, r.log), 'utf8'), /=== words .*exit 1.*\n.*circles\.md:14 word/)
  // the step that failed runs again although nothing changed; the other stays quiet
  r = check(c, 'G2'); assert.deepEqual([r.ran, r.lines.length], [['words, 1 file'], 1])
  writeFileSync(page, readFileSync(page, 'utf8').replace(' simply', ''))
  r = check(c, 'G2'); assert.deepEqual([r.ran, r.lines, r.failed], [['words, 1 file'], [], []])
  // a step that fails and names no place: its last lines
  writeFileSync(join(p, 'topics/G2-circles/topic.yml'), 'id: G2\nstate: draft\npages: [circles.md, tangents.md, gone.md, problems.md]\n')
  r = check(c, 'G2'); assert.deepEqual(r.lines, ['pages not written: gone.md  [pages]'])
  // --all runs everything; --only one; an optional step only when asked
  assert.deepEqual(check(c, 'G2', { all: true }).ran, ['words, 2 files', 'pages: the pages of topic.yml'])
  assert.deepEqual(check(c, 'G2', { only: ['words'] }).ran, [])
  assert.deepEqual(check(c, 'G2', { with: ['slides'] }).ran, ['pages: the pages of topic.yml', 'slides'])
  // a topic without its folder: the steps that need it do not run
  const t0 = Date.now(); const g3 = check(c, 'G3'); assert.deepEqual([g3.skipped, g3.notHere], [['words'], ['pages']]); assert.ok(Date.now() - t0 < 2000) // {dir}/*.md is not /*.md
})

test('check on the command line: exit 1 and one line per fault, a summary line, the log', () => {
  const p = project(); appendFileSync(join(p, 'topics/G2-circles/tangents.md'), 'It simply touches.\n')
  const r = run(p, 'check', 'G2', '--log', join(p, 'all.log'))
  assert.equal(r.code, 1); assert.equal(r.out, 'topics/G2-circles/tangents.md:9: word a filler word (simply)  [words]\nG2: 1 fault in words (ran words, 2 files, pages: the pages of topic.yml; the full output: all.log)\n')
  assert.ok(existsSync(join(p, 'all.log')))
  writeFileSync(join(p, 'topics/G2-circles/tangents.md'), readFileSync(join(p, 'topics/G2-circles/tangents.md'), 'utf8').replace(' simply', ''))
  const ok = run(p, 'check', 'G2'); assert.equal(ok.code, 0); assert.match(ok.out, /^G2: in order, no fault found \(ran words, 2 files; unchanged since they passed \(UTC\): pages at \d\d:\d\d\)\. Nothing more to run\n$/)
  assert.equal(run(p, 'check', 'G2', '--all=yes').code, 2)
})

test('privacy: home paths and e-mail addresses in any file, the project\'s own patterns, what is allowed', () => {
  const d = mkdtempSync(join(tmpdir(), 'course-site-'))
  writeFileSync(join(d, 'index.html'), '<p>Built in /home/someone/site and sent to a.b@example.com</p>')
  writeFileSync(join(d, 'ok.html'), '<p>Questions to the editor; issues: noreply@github.com</p>')
  writeFileSync(join(d, 'x.js'), 'const internal = "for the lecturer only"')
  writeFileSync(join(d, 'lib.js'), '// write to dev@library.org; TODO: faster; see https://www.iso.org/en/home/tables/a1.html')
  const bad = privacy(d, { patterns: [{ name: 'internal text', pattern: 'for the lecturer' }, { name: 'a note', pattern: 'TODO', in: ['html', 'md'] }], allow: ['noreply@github\\.com'] })
  assert.deepEqual(bad.map((b) => b.split(': ').slice(0, 2).join(': ')), ['index.html: a path of this computer', 'index.html: an e-mail address', 'x.js: internal text'])
})

test('plan: what a copy adds, changes, leaves; and which files are gone from the build', () => {
  const a = mkdtempSync(join(tmpdir(), 'course-a-')), b = mkdtempSync(join(tmpdir(), 'course-b-'))
  for (const [d, f, s] of [[a, 'same.html', '1'], [b, 'same.html', '1'], [a, 'new.html', '2'], [a, 'x/changed.html', '3'], [b, 'x/changed.html', '4'], [b, 'old.html', '5']]) { mkdirSync(join(d, 'x'), { recursive: true }); writeFileSync(join(d, f), s) }
  mkdirSync(join(b, '.git')); writeFileSync(join(b, '.git/HEAD'), 'ref')
  assert.deepEqual(plan(a, b), { add: ['new.html'], change: ['x/changed.html'], same: ['same.html'], gone: ['old.html'] })
})

test('deployed: the state of the Pages deployment of a commit, through gh', () => {
  const gh = (answers) => (cmd, args) => ({ ok: true, out: answers.shift() })
  assert.equal(deployed('o/r', 'abc', gh(['42', 'success'])), 'success')
  assert.equal(deployed('o/r', 'abc', gh(['', ''])), null)
  assert.equal(deployed('o/r', 'abc', gh(['42', 'in_progress'])), null)
})

test('publish: a dry run changes nothing; the real run copies without deleting, commits, pushes, waits, tests', async () => {
  const d = mkdtempSync(join(tmpdir(), 'course-pub-')), git = (cwd, ...a) => { const r = spawnSync('git', a, { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim() }
  git(d, 'init', '-q', '--bare', '-b', 'main', 'remote.git'); git(d, 'clone', '-q', 'remote.git', 'clone')
  const clone = join(d, 'clone'); git(clone, 'config', 'user.email', 'test@example.org'); git(clone, 'config', 'user.name', 'Test')
  writeFileSync(join(clone, 'old.html'), 'old'); writeFileSync(join(clone, 'index.html'), 'before'); git(clone, 'add', '-A'); git(clone, 'commit', '-q', '-m', 'first'); git(clone, 'push', '-q', 'origin', 'main')
  const src = join(d, 'src'); mkdirSync(join(src, 'site'), { recursive: true }); git(src, 'init', '-q'); git(src, 'config', 'user.email', 'test@example.org'); git(src, 'config', 'user.name', 'Test')
  writeFileSync(join(src, 'course.yml'), `publish:\n  build: "echo built > {out}/built.txt"\n  out: site\n  clone: ${clone}\n  repo: o/r\n  url: https://o.example/r\n  test: [/, /a/]\n  message: 'Build of {date}'\n`)
  writeFileSync(join(src, 'site/index.html'), 'after'); git(src, 'add', '-A'); git(src, 'commit', '-q', '-m', 'src')
  const c = loadConfig(src), lines = [], log = (l) => lines.push(l)
  let r = await publish(c, { log }); assert.equal(r.ok, true, lines.join('\n'))
  assert.deepEqual(r.plan, { add: ['built.txt'], change: ['index.html'], same: [], gone: ['old.html'] })
  assert.equal(readFileSync(join(clone, 'index.html'), 'utf8'), 'before'); assert.match(lines.join('\n'), /gone: old\.html[\s\S]*dry run: nothing copied/)
  // the real run, with GitHub answered here
  const asked = [], gh = (cmd, args) => (args[1].includes('/statuses') ? { ok: true, out: 'success' } : { ok: true, out: '7' })
  const get = async (u) => { asked.push(u); return { status: 200 } }
  r = await publish(c, { real: true, log, gh, fetch: get, sleep: async () => {} }); assert.equal(r.ok, true, lines.join('\n'))
  assert.equal(readFileSync(join(clone, 'index.html'), 'utf8'), 'after'); assert.ok(existsSync(join(clone, 'old.html')))
  assert.equal(git(join(d, 'remote.git'), 'log', '-1', '--format=%s', 'main'), `Build of ${new Date().toISOString().slice(0, 10)}`)
  assert.deepEqual(asked, ['https://o.example/r/', 'https://o.example/r/a/'])
  // a private path stops it before anything is copied
  writeFileSync(join(src, 'site/index.html'), 'made in /home/someone/x'); git(src, 'commit', '-qam', 'leak')
  r = await publish(c, { real: true, log, gh, fetch: get, sleep: async () => {} }); assert.equal(r.ok, false); assert.match(r.lines.at(-1), /^stop: private text in 1 files:\n  index\.html: a path of this computer/)
  assert.equal(readFileSync(join(clone, 'index.html'), 'utf8'), 'after')
  // --delete removes what is gone; a Pages failure is reported
  writeFileSync(join(src, 'site/index.html'), 'third'); git(src, 'commit', '-qam', 'third')
  r = await publish(c, { real: true, delete: true, log, gh: (cmd, args) => (args[1].includes('/statuses') ? { ok: true, out: 'failure' } : { ok: true, out: '8' }), fetch: get, sleep: async () => {} })
  assert.equal(r.ok, false); assert.ok(!existsSync(join(clone, 'old.html'))); assert.match(r.lines.at(-1), /GitHub Pages reports failure/)
  rmSync(d, { recursive: true, force: true })
})
