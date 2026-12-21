// scripts/check-model-names.mjs: the names and the spans let through live in scripts/model-names.json, the lines it is
// tried on in test/fixtures/model-names (this file names no model).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readConfig, compile, scanText, scanFiles, scanCommits, readCommits, skipped, defaultRange } from '../scripts/check-model-names.mjs'

const SCRIPT = new URL('../scripts/check-model-names.mjs', import.meta.url).pathname
const ROOT = new URL('..', import.meta.url).pathname
const fx = JSON.parse(readFileSync(new URL('./fixtures/model-names/lines.json', import.meta.url), 'utf8'))
const c = compile(readConfig())

test('each fixture hit is flagged, with the names it holds', () => {
  for (const h of fx.hit) {
    const got = scanText(h.line, h.path ?? 'docs/x.md', c).map((x) => x.name)
    assert.deepEqual(got, h.names, h.line)
  }
})

test('the allowed spans pass: the trailer, CLAUDE.md, .claude/, the codec (and its name only in the files allowed it)', () => {
  for (const l of fx.clean) assert.deepEqual(scanText(l.line, l.path ?? 'docs/x.md', c), [], l.line)
})

test('a hit says its line and column', () => {
  const [h] = scanText(`ok\n  ${fx.hit[0].line}`, 'a.md', c)
  assert.equal(h.line, 2)
  assert.equal(h.col, 3 + fx.hit[0].line.indexOf(fx.hit[0].names[0]))
})

test('the list and the fixtures are skipped; nothing else is', () => {
  assert.ok(skipped('scripts/model-names.json', c))
  assert.ok(skipped('test/fixtures/model-names/lines.json', c))
  assert.ok(!skipped('test/check-model-names.test.mjs', c))
  assert.ok(!skipped('scripts/check-model-names.mjs', c))
})

// The script reads GITHUB_EVENT_PATH for its default range; in CI that is the real push, whose commits are not in
// the scratch repository, so the spawned script gets an environment without the GitHub event.
const isolatedEnv = () => {
  const env = { ...process.env }
  for (const k of Object.keys(env)) if (k.startsWith('GITHUB_')) delete env[k]
  return env
}

test('in a git repository: tracked files and the range\'s commit messages, the trailer let through', () => {
  const dir = mkdtempSync(join(tmpdir(), 'model-names-'))
  const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' })
  try {
    g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@example.invalid'); g('config', 'user.name', 't')
    writeFileSync(join(dir, 'a.md'), 'nothing here\n')
    g('add', '.'); g('commit', '-q', '-m', 'first'); g('tag', 'v0')
    writeFileSync(join(dir, 'b.md'), `${fx.hit[0].line}\n`)
    writeFileSync(join(dir, 'untracked.md'), `${fx.hit[0].line}\n`)
    g('add', 'b.md')
    execFileSync('git', ['commit', '-q', '-F', '-'], { cwd: dir, input: fx.commit })
    execFileSync('git', ['commit', '-q', '--allow-empty', '-F', '-'], { cwd: dir, input: fx.commit })
    const files = scanFiles(dir, c)
    assert.deepEqual(files.map((h) => h.where), ['b.md:1:21'])
    const commits = scanCommits(dir, 'v0..HEAD', c)
    assert.equal(commits.length, 2, 'one hit in each message, the trailer let through')
    assert.ok(commits.every((h) => /message line 3$/.test(h.where)))
    assert.equal(defaultRange(dir, {}), 'v0..HEAD')
    const r = spawnSync(process.execPath, [SCRIPT, '--root', dir], { encoding: 'utf8', env: isolatedEnv() })
    assert.equal(r.status, 1)
    assert.match(r.stdout, /model names: 3 hits \(tracked files, 2 commit messages read in v0\.\.HEAD\)/)
    const clean = spawnSync(process.execPath, [SCRIPT, '--root', dir, '--range', 'v0'], { encoding: 'utf8', env: isolatedEnv() })
    assert.equal(clean.status, 1, 'b.md still names one')
    const late = compile({ ...readConfig(), messagesSince: '2999-01-01T00:00:00Z' })
    assert.equal(scanCommits(dir, 'v0..HEAD', late).length, 0, 'messages committed before messagesSince are not read')
    const early = compile({ ...readConfig(), messagesSince: '2000-01-01T00:00:00Z' })
    assert.equal(scanCommits(dir, 'v0..HEAD', early).length, 2)
    g('rm', '-q', 'b.md'); g('commit', '-q', '-m', 'second')
    assert.equal(spawnSync(process.execPath, [SCRIPT, '--root', dir, '--range', 'HEAD^!'], { encoding: 'utf8' }).status, 0)
    assert.equal(spawnSync(process.execPath, [SCRIPT, '--root', dir, '--bogus'], { encoding: 'utf8' }).status, 2)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('a push\'s and a pull request\'s range come from the event', () => {
  const dir = mkdtempSync(join(tmpdir(), 'model-names-ev-'))
  try {
    const ev = join(dir, 'event.json')
    writeFileSync(ev, JSON.stringify({ before: 'aaa', after: 'bbb' }))
    assert.equal(defaultRange(ROOT, { GITHUB_EVENT_PATH: ev, GITHUB_EVENT_NAME: 'push' }), 'aaa..bbb')
    writeFileSync(ev, JSON.stringify({ pull_request: { base: { sha: 'ccc' }, head: { sha: 'ddd' } } }))
    assert.equal(defaultRange(ROOT, { GITHUB_EVENT_PATH: ev, GITHUB_EVENT_NAME: 'pull_request' }), 'ccc..ddd')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('this repository\'s tracked files name no model', () => {
  const hits = scanFiles(ROOT, c)
  assert.deepEqual(hits.map((h) => `${h.where} ${h.name}`), [])
})

test('messagesSince skips only history that is old by its place too, and the summary counts what it skipped', () => {
  const dir = mkdtempSync(join(tmpdir(), 'model-names-since-'))
  const commit = (msg, date, extra = []) => execFileSync('git', ['commit', '-q', '--allow-empty', ...extra, '-F', '-'],
    { cwd: dir, input: msg, env: { ...process.env, ...(date ? { GIT_COMMITTER_DATE: date } : {}) } })
  const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim()
  try {
    g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@example.invalid'); g('config', 'user.name', 't')
    commit('root', '2000-01-01T00:00:00Z'); g('tag', 'v0')
    commit(fx.commit, '2000-01-02T00:00:00Z')                       // old history: skipped
    const old = g('rev-parse', 'HEAD')
    commit('the check lands', '2010-01-01T00:00:00Z')
    commit(fx.commit, '2000-01-03T00:00:00Z')                       // an old date on top of later history: read
    const backdated = g('rev-parse', 'HEAD')
    const cut = compile({ ...readConfig(), messagesSince: '2005-01-01T00:00:00Z' })
    let got = readCommits(dir, 'v0..HEAD', cut)
    assert.equal(got.read, 2)
    assert.deepEqual(got.skipped.map((x) => [x.sha, x.why]), [[old, 'no later ancestor']])
    assert.deepEqual(got.hits.map((h) => h.where.slice(7, 19)), [backdated.slice(0, 12)])
    // once on origin/main, history cannot be rewritten: the old-dated commit is skipped there
    g('update-ref', 'refs/remotes/origin/main', backdated)
    got = readCommits(dir, 'v0..HEAD', cut)
    assert.deepEqual(got.skipped.map((x) => x.why), ['on origin/main', 'on origin/main'])
    assert.equal(got.hits.length, 0)
    g('update-ref', '-d', 'refs/remotes/origin/main')
    // the command line: the count, and the list with --verbose
    const cfg = join(dir, 'cfg.json')
    writeFileSync(cfg, JSON.stringify({ ...readConfig(), messagesSince: '2005-01-01T00:00:00Z' }))
    const r = spawnSync(process.execPath, [SCRIPT, '--root', dir, '--config', cfg, '--no-files', '--range', 'v0..HEAD'], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stdout, /model names: 1 hit \(no files, 2 commit messages read in v0\.\.HEAD, 1 skipped as committed before messagesSince \(--verbose lists them\)\)/)
    assert.doesNotMatch(r.stdout, /^skipped commit/m)
    const v = spawnSync(process.execPath, [SCRIPT, '--root', dir, '--config', cfg, '--no-files', '--range', 'v0..HEAD', '--verbose'], { encoding: 'utf8' })
    assert.match(v.stdout, new RegExp(`^skipped commit ${old.slice(0, 12)} 2000-01-02T00:00:00Z \\(no later ancestor\\): `, 'm'))
    assert.match(v.stdout, /1 skipped as committed before messagesSince\)$/m)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
