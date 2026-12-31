// Where the addon's imports come from.
//
// katex-css: KaTeX's stylesheet (and its fonts), for <FormulaSteps>. Slidev loads it only in a deck that has a formula
// between dollar signs; a deck whose formulas are all <FormulaSteps> was drawn in the fallback serif. KaTeX is a
// dependency of Slidev, so it is resolved from the deck's @slidev/cli: the same file Slidev uses.
//
// One copy: `slidev-addon-explain3d` (DemoScene3D) and `presentation-style` (the figure look of the demo kit) are taken
// from the deck's own install when it has one (Vite's resolve.dedupe), so the kit draws with the engine and the look the
// deck pins, not a second copy that came with this addon.
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

export const SHARED = ['slidev-addon-explain3d', 'presentation-style']

const requireFrom = (dir) => createRequire(join(dir, 'noop.js'))

/** `pkg` as the deck at `root` would resolve it (its package.json), or null. */
export function fromDeck(root, pkg) {
  for (let dir = root; ; dir = join(dir, '..')) {
    const file = join(dir, 'node_modules', pkg, 'package.json')
    if (existsSync(file)) return file
    if (join(dir, '..') === dir) return null
  }
}

export function katexCss(root) {
  const own = new URL('.', import.meta.url).pathname
  for (const from of [root, own]) {
    try {
      const cli = requireFrom(from).resolve('@slidev/cli/package.json')
      return createRequire(cli).resolve('katex/dist/katex.min.css')
    } catch {}
  }
  return null
}

export function resolvePlugin() {
  return {
    name: 'slidev-addon-course:resolve',
    config(config) {
      const root = config.root ?? process.cwd()
      const katex = katexCss(root)
      return {
        resolve: {
          alias: katex ? { 'katex-css': katex } : {},
          dedupe: SHARED.filter((pkg) => fromDeck(root, pkg)),
        },
      }
    },
  }
}
