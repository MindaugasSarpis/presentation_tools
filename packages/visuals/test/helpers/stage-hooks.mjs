// Module hooks for the tests that build stage builders in Node (module.register): 'slidev-addon-stage' is the
// stub beside this file, 'three' the package's three, and a JSON file imported without `with { type: 'json' }`
// (as Vite lets a builder do) is read as a module.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

let STUB, THREE
export async function initialize(data) { STUB = data.stub; THREE = data.three }
export async function resolve(spec, ctx, next) {
  if (spec === 'slidev-addon-stage') return { url: STUB, shortCircuit: true }
  if (spec === 'three') return { url: THREE, shortCircuit: true }
  return next(spec, ctx)
}
export async function load(url, ctx, next) {
  if (url.startsWith('file:') && url.endsWith('.json') && ctx.importAttributes?.type !== 'json') {
    return { format: 'module', source: `export default ${await readFile(fileURLToPath(url), 'utf8')}`, shortCircuit: true }
  }
  return next(url, ctx)
}
