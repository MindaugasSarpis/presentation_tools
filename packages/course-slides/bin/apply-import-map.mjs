#!/usr/bin/env node
// Rewrite a deck folder's relative imports of the files slidev-addon-course now carries (docs/import-map.json `files`)
// to the package's paths: `./demo/fmt.js` → `slidev-addon-course/demo/fmt.js`.
//
//   course-slides-imports <deck folder> [--dry-run] [--json]
//
// Reads every .vue, .js, .mjs and .ts file under <deck folder>/components/ but the moved files themselves, and each
// `import … from '<spec>'`, `import '<spec>'`, `export … from '<spec>'` and `import('<spec>')` whose relative <spec>
// resolves to a key of `files`. Prints one line a file (its rewrites) and the total; --json prints them as JSON.
// Exit 0, or 2 on a bad argument.
import { readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { join, posix, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const MAP = JSON.parse(readFileSync(new URL('../docs/import-map.json', import.meta.url), 'utf8'))
const EXT = /\.(vue|m?js|ts)$/
const SPEC = /(\bimport\s*\(\s*|\bfrom\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]+)\2/g

/** The source with its imports of moved files rewritten: { code, rewrites: [[from, to], …] }. */
export function rewrite(code, fileRel, files = MAP.files) {
  const dir = posix.dirname(fileRel)
  const rewrites = []
  const out = code.replace(SPEC, (all, head, q, spec) => {
    const target = posix.normalize(posix.join(dir, spec))
    const to = files[target]
    if (!to) return all
    rewrites.push([spec, to])
    return `${head}${q}${to}${q}`
  })
  return { code: out, rewrites }
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* walk(p)
    else if (EXT.test(name)) yield p
  }
}

/** Every rewrite in the deck folder `root`; with write, the files are changed. */
export function applyMap(root, { write = false, files = MAP.files } = {}) {
  const changed = []
  for (const file of walk(join(root, 'components'))) {
    const rel = relative(root, file).split(sep).join('/')
    if (files[rel]) continue
    const src = readFileSync(file, 'utf8')
    const { code, rewrites } = rewrite(src, rel, files)
    if (!rewrites.length) continue
    if (write) writeFileSync(file, code)
    changed.push({ file: rel, rewrites })
  }
  return changed
}

const main = (() => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url) } catch { return false } })()
if (main) {
  const args = process.argv.slice(2)
  const root = args.find((a) => !a.startsWith('--'))
  if (!root || args.some((a) => a.startsWith('--') && !['--dry-run', '--json'].includes(a))) {
    console.error('usage: course-slides-imports <deck folder> [--dry-run] [--json]')
    process.exit(2)
  }
  const changed = applyMap(root, { write: !args.includes('--dry-run') })
  const total = changed.reduce((n, c) => n + c.rewrites.length, 0)
  if (args.includes('--json')) console.log(JSON.stringify({ files: changed.length, rewrites: total, changed }, null, 1))
  else {
    for (const c of changed) console.log(`${c.file}: ${c.rewrites.map(([a, b]) => `${a} → ${b}`).join(', ')}`)
    console.log(`${args.includes('--dry-run') ? 'would rewrite' : 'rewrote'} ${total} imports in ${changed.length} files`)
  }
}
