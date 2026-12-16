// The budget check (design §7.3): the grains of a scene's lock against its own budget and the engine's tier
// budgets, and its draw calls (one per look in use) against budget.drawCalls.
//
//   engineTiers() → [300000, 160000, 60000, 30000]   the grains one builder may draw at tiers 0..3
//   checkBudget(spec, lock, engineTiers) → { status: pass|fail, problems: [string], notes: [string], tiers, grains, drawCalls }
//
// The tier budgets are the stage's own, read from slidev-addon-stage's stage/budget.js FORM_BUDGET
// (packages/stage/stage/budget.js:14, "clock.js BUDGETS: the grains one builder may draw, by tier"; the stage's
// test/budget.test.mjs holds it to clock.js:98 BUDGETS, the ctx.budget a builder gets). Not copied here: a change
// in the stage moves the gate with it.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const TIERS = ['0', '1', '2', '3'];
// a part of these forms is HTML (drawn by <VisualLabels>), not grains: no draw call
export const HTML_FORMS = new Set(['glyph-panel', 'label']);
// the look a grain part draws with when it names none (§3.3: the soft additive disc, lib/grains.js PLACE)
export const DEFAULT_LOOK = 'grains';

export async function engineTiers() {
  let file;
  try {
    // the package exports only its entry points; its package.json is exported, and stage/budget.js sits beside it
    const pkg = createRequire(import.meta.url).resolve('slidev-addon-stage/package.json');
    file = join(dirname(pkg), 'stage', 'budget.js');
    const { FORM_BUDGET } = await import(pathToFileURL(file).href);
    if (!Array.isArray(FORM_BUDGET) || FORM_BUDGET.length !== TIERS.length || !FORM_BUDGET.every((n) => Number.isFinite(n) && n > 0)) throw new Error(`FORM_BUDGET is ${JSON.stringify(FORM_BUDGET)}`);
    return FORM_BUDGET.slice();
  } catch (e) {
    throw new Error(`the engine's tier budgets could not be read from slidev-addon-stage's stage/budget.js${file ? ` (${file})` : ''}: ${e.message}`);
  }
}

// the looks a scene's parts draw with: one draw call each (§3.3); a `builder` part draws its own besides
export function looksInUse(spec) {
  const looks = new Set(), builders = [];
  for (const p of Array.isArray(spec?.parts) ? spec.parts : []) {
    if (!p || typeof p !== 'object' || (p.use && !p.form)) continue;
    if (p.role === 'label' || HTML_FORMS.has(p.form)) continue;
    if (p.form === 'builder') { builders.push(p.id); continue; }
    looks.add(typeof p.look === 'string' ? p.look : DEFAULT_LOOK);
  }
  return { looks: [...looks].sort(), builders };
}

const n = (x) => (Number.isFinite(Number(x)) ? Number(x) : null);
const k = (x) => Number(x).toLocaleString('en').replace(/,/g, ' ');

export function checkBudget(spec, lock, tiers) {
  const problems = [], notes = [];
  if (!Array.isArray(tiers) || tiers.length !== TIERS.length) throw new Error('checkBudget: the engine\'s four tier budgets (engineTiers())');
  const budget = spec?.budget || {};
  const out = { tiers: {}, grains: null, drawCalls: null };

  if (!lock?.tiers) problems.push('no scene.lock.json (visuals compile writes it): the grains are not known');
  else {
    for (const t of TIERS) {
      const tier = lock.tiers[t];
      if (!tier) { problems.push(`the lock has no tier ${t}`); continue; }
      const sum = Object.values(tier.parts || {}).reduce((s, p) => s + (n(p.grains) || 0), 0);
      const total = n(tier.total) ?? sum;
      if (n(tier.total) != null && sum !== total) problems.push(`tier ${t}: the lock's total ${k(total)} is not the sum of its parts ${k(sum)}`);
      out.tiers[t] = { total, budget: tiers[Number(t)] };
      if (total > tiers[Number(t)]) problems.push(`tier ${t}: ${k(total)} grains, over the engine's ${k(tiers[Number(t)])} for one builder (slidev-addon-stage stage/budget.js FORM_BUDGET)`);
    }
    const t0 = out.tiers['0']?.total;
    if (n(budget.grains) == null) problems.push('no budget.grains');
    else if (t0 != null) {
      out.grains = { tier0: t0, budget: n(budget.grains) };
      if (t0 > n(budget.grains)) problems.push(`tier 0: ${k(t0)} grains, over budget.grains ${k(budget.grains)}`);
    }
  }

  const { looks, builders } = looksInUse(spec);
  out.drawCalls = { used: looks.length, budget: n(budget.drawCalls), looks, ...(builders.length ? { builders } : {}) };
  if (n(budget.drawCalls) == null) problems.push('no budget.drawCalls');
  else if (looks.length > n(budget.drawCalls)) problems.push(`${looks.length} draw calls (looks in use: ${looks.join(', ')}), over budget.drawCalls ${budget.drawCalls}`);
  if (builders.length) notes.push(`builder part(s) ${builders.join(', ')} draw their own calls, not counted here`);

  return { status: problems.length ? 'fail' : 'pass', problems, notes, ...out };
}
