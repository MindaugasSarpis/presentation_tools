// The stage's tier budgets: the grains one builder may draw at tiers 0..3, read from slidev-addon-stage's
// stage/budget.js FORM_BUDGET (packages/stage/stage/budget.js, "clock.js BUDGETS: the grains one builder may draw, by
// tier"; the stage's test/budget.test.mjs holds it to clock.js BUDGETS, the ctx.budget a builder gets). Not copied
// here: a change in the stage moves the compiler's lock tiers and default thin.ref, and the gate's budget check, with
// it. Node only. Engine code (the compiler imports it), not a check: the gate counts it as code.
//
//   engineTiers() → [300000, 160000, 60000, 30000]
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function engineTiers() {
  let file
  try {
    // the package exports only its entry points; its package.json is exported, and stage/budget.js sits beside it
    const pkg = createRequire(import.meta.url).resolve('slidev-addon-stage/package.json')
    file = join(dirname(pkg), 'stage', 'budget.js')
    const { FORM_BUDGET } = await import(pathToFileURL(file).href)
    if (!Array.isArray(FORM_BUDGET) || FORM_BUDGET.length !== 4 || !FORM_BUDGET.every((n) => Number.isFinite(n) && n > 0)) throw new Error(`FORM_BUDGET is ${JSON.stringify(FORM_BUDGET)}`)
    return FORM_BUDGET.slice()
  } catch (e) {
    throw new Error(`the engine's tier budgets could not be read from slidev-addon-stage's stage/budget.js${file ? ` (${file})` : ''}: ${e.message}`)
  }
}
