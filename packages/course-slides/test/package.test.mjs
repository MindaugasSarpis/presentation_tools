// The package: its version is the repository's tag, every import of the map resolves through its exports to a file,
// and the import rewrite gives the package paths.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { MAP, rewrite } from '../bin/apply-import-map.mjs'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const root = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'))

test('the version is the repository\'s', () => assert.equal(pkg.version, root.version))

test('a Slidev addon on Slidev 53, with the python runner as its own addon', () => {
  assert.ok(pkg.keywords.includes('slidev-addon'))
  assert.equal(pkg.peerDependencies['@slidev/cli'], '>=53')
  // no nested addons: Slidev resolves them in a race (Promise.all), and the order of the roots changes the build (review S16)
  assert.equal(pkg.slidev?.addons, undefined)
  assert.ok(pkg.dependencies['slidev-addon-python-runner'])
  for (const f of pkg.files) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f)
})

test('every package path of the import map resolves through the exports to a file', () => {
  for (const [from, to] of Object.entries(MAP.files)) {
    const file = fileURLToPath(import.meta.resolve(to))
    assert.ok(existsSync(file), `${from} → ${to}: ${file}`)
  }
})

test('every component and kit file of the package is in the map', () => {
  const targets = new Set(Object.values(MAP.files).map((t) => t.replace('slidev-addon-course/', '')))
  const list = (d) => readdirSync(new URL(`../${d}`, import.meta.url), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => `${d}/${e.name}`)
  for (const f of [...list('components'), ...list('components/demo'), ...list('demo'), ...list('lib')]) assert.ok(targets.has(f), f)
})

test('the rewrite: relative imports of moved files, from any folder; others left', () => {
  const src = [
    "import DemoFrame from './demo/DemoFrame.vue'",
    "import { fmt } from \"./demo/fmt.js\"",
    "import './demo/git-diagram.css'",
    "import CodeLines from './edition2027/CodeLines.vue'",
    "import { cutEnd } from './monoText.js'",
    "import Other from './Other.vue'",
    "const d = import('./demo/stats.js')",
    "import { x } from '../data2027/p1.json'",
  ].join('\n')
  const { code, rewrites } = rewrite(src, 'components/Thing.vue')
  assert.equal(rewrites.length, 6)
  assert.equal(code, [
    "import DemoFrame from 'slidev-addon-course/components/demo/DemoFrame.vue'",
    "import { fmt } from \"slidev-addon-course/demo/fmt.js\"",
    "import 'slidev-addon-course/demo/git-diagram.css'",
    "import CodeLines from 'slidev-addon-course/components/CodeLines.vue'",
    "import { cutEnd } from 'slidev-addon-course/lib/monoText.js'",
    "import Other from './Other.vue'",
    "const d = import('slidev-addon-course/demo/stats.js')",
    "import { x } from '../data2027/p1.json'",
  ].join('\n'))
  assert.equal(rewrite("import { fmt } from '../demo/fmt.js'", 'components/edition2027/X.vue').code, "import { fmt } from 'slidev-addon-course/demo/fmt.js'")
  assert.equal(rewrite("import { cutEnd } from '../monoText.js'", 'components/edition2026/X.vue').code, "import { cutEnd } from 'slidev-addon-course/lib/monoText.js'")
})
