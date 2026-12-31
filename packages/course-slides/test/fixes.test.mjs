// The two build-time fixes against the real files of the pinned versions (installed as this package's dependencies):
// each transform gives exactly what the course's pnpm patch gave, and any other text stops the build.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { applyFix, countdown, FixError, fixesPlugin, fixFor, runnerLines, versionOf } from '../lib/vite/fixes.mjs'

const require = createRequire(import.meta.url)
const runnerRoot = dirname(require.resolve('slidev-addon-python-runner/package.json'))
const clientRoot = dirname(createRequire(require.resolve('@slidev/cli/package.json')).resolve('@slidev/client/package.json'))
const FIXTURES = new URL('./fixtures/', import.meta.url).pathname

const cases = [
  { fix: runnerLines, root: runnerRoot, patch: 'slidev-addon-python-runner@0.1.3.patch' },
  { fix: countdown, root: clientRoot, patch: '@slidev__client@53.0.0.patch' },
]

// the file as the course's patch leaves it (git apply on a copy)
function patched(root, file, patch) {
  const dir = mkdtempSync(join(tmpdir(), 'course-fix-'))
  mkdirSync(join(dir, dirname(file)), { recursive: true })
  cpSync(join(root, file), join(dir, file))
  execFileSync('git', ['apply', '--unsafe-paths', '-p1', join(FIXTURES, patch)], { cwd: dir })
  return readFileSync(join(dir, file), 'utf8')
}

for (const { fix, root, patch } of cases) {
  test(`${fix.name}: the installed ${fix.package} is the version the fix is for`, () => {
    assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, fix.version)
    assert.equal(versionOf(join(root, fix.file), fix), fix.version)
  })

  test(`${fix.name}: the transform gives the patched file`, () => {
    const code = readFileSync(join(root, fix.file), 'utf8')
    const out = applyFix(fix, code, fix.version)
    assert.notEqual(out, code)
    assert.equal(out, patched(root, fix.file, patch))
  })

  test(`${fix.name}: the plugin rewrites the module by its id (pnpm path, query)`, () => {
    const id = join(root, fix.file) + '?v=1'
    assert.equal(fixFor(id), fix)
    const res = fixesPlugin().transform.call({ error: (m) => { throw new Error(m) } }, readFileSync(join(root, fix.file), 'utf8'), id)
    assert.equal(res.code, patched(root, fix.file, patch))
  })

  test(`${fix.name}: another text stops the build, naming both versions`, () => {
    const code = readFileSync(join(root, fix.file), 'utf8')
    const other = code.replace(fix.edits[fix.edits.length - 1].from, '/* moved */\n')
    assert.throws(() => applyFix(fix, other, '9.9.9'), (e) => e instanceof FixError
      && e.message.includes(`${fix.package} ${fix.version}`) && e.message.includes('9.9.9')
      && e.message.includes(`piece ${fix.edits.length} of ${fix.edits.length}`))
    // an already patched file is "another text" too (a patch left in place and the fix: one of them must go)
    assert.throws(() => applyFix(fix, applyFix(fix, code)), FixError)
    let said = null
    assert.throws(() => fixesPlugin().transform.call({ error: (m) => { said = m; throw new Error(m) } }, other, join(root, fix.file)))
    assert.match(said, /was written for/)
  })
}

test('the plugin leaves every other module alone', () => {
  const t = fixesPlugin().transform
  assert.equal(t.call({}, 'x', '/a/node_modules/@slidev/client/composables/useNav.ts'), null)
  assert.equal(t.call({}, 'x', '/a/src/setup/code-runners.ts'), null)
  assert.equal(fixesPlugin().enforce, 'pre')
})

test('the countdown past zero reads -2:05 (the fixed function run)', () => {
  const code = applyFix(countdown, readFileSync(join(clientRoot, countdown.file), 'utf8'))
  const body = code.slice(code.indexOf('    const signed'), code.indexOf('    return {\n      h,'))
  const run = new Function('mode', 'duration', 'passedMs', `${body.replace(/let /g, 'var ')}; return [h, min, sec].filter(Boolean).join(':')`)
  assert.equal(run({ value: 'countdown' }, { value: 60 }, { value: 185_000 }), '-2:05')
  assert.equal(run({ value: 'countdown' }, { value: 60 }, { value: 15_000 }), '0:45')
  assert.equal(run({ value: 'countdown' }, { value: 3600 }, { value: 3600_000 + 3_725_000 }), '-1:02:05')
})
