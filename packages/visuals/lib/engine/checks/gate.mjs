// The gate (design §7): every check of a spec unit, its verdict, and whether it still needs a person's review.
//
//   gateUnit(dir, { render?, reviewed?, bin?, run?, engineDir?, git?, now?, write? }) → gate (also <dir>/gate.json; with
//   render false, <dir>/gate.partial.json: gate.json keeps the last run of every check)
//   printGate(gate) → a short table
//
// gate.json: { unit, version, at, checks: { <name>: { status: pass|fail|skipped|warn, summary, details } },
//              verdict: pass|fail, needsReview, review: { reasons }, git: { head, base } }
//
// The checks, in order:
//   schema   scene.yaml against lib/engine/scene.schema.json (JSON Schema 2020-12), and the compiler's expanded
//            scene again; skipped when the schema is not there
//   compile  compileScene(dir) twice: the same lock and scene both times, the lock equal to the committed
//            scene.lock.json and its `source` the sha256 of scene.yaml, a committed scene.json equal to the scene;
//            skipped when lib/engine/compile.mjs is not there
//   budget   the lock's grains against budget.grains and the engine's tier budgets; looks against budget.drawCalls
//   probe    frame times on d3d12 at tier 0 and llvmpipe at tier 2 (probe.mjs); skipped with --no-render
//   golden   `visuals shot ID --gl d3d12` and `visuals diff ID` against golden/ (the library's tolerances);
//            skipped with --no-render, without a golden, or when d3d12 is not reached
//   lint     the style lint (lint.mjs)
//
// Review (design §2, §7: "a spec that passes every check needs no xhigh review"): needsReview is true when a
// check was skipped (or a lint rule could not run), when a lint warning is not allowed, or when code changed
// since the commit the last review covered (`git.base`): a .js/.mjs file in the unit other than the three-line
// specUnit builder.js, or any file under lib/engine/forms, looks or motions. `git.base` moves to HEAD when nothing
// of that changed since it, or when the gate runs with `reviewed` (`visuals gate ID --reviewed`: the review of
// the code was done); a unit's first gate has no base, so it goes to review once.
//
// calibrate (`visuals gate ID --calibrate`): before the checks, the probe's shots, and budget.frameMs.proxy =
// ceil(the weak leg's measured worst × 1.25) written into scene.yaml (the yaml Document API: comments and layout
// kept); the checks then run on the new scene.yaml, so the compile check asks for `visuals compile ID` until the
// lock is made again. gate.json records { calibrated: { proxyMs, measuredMs, renderer } }.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../../manifest.mjs';
import { lintSpec, lintStatus } from './lint.mjs';
import { checkBudget, engineTiers } from './budget.mjs';
import { measureUnit, judgeProbe, judgeLeg, proxyOf } from './probe.mjs';

export const ENGINE = join(ROOT, 'lib', 'engine');
export const CHECKS = ['schema', 'compile', 'budget', 'probe', 'golden', 'lint'];
export const CODE_DIRS = ['forms', 'looks', 'motions'];

const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
// JSON with its keys sorted, for comparing what two runs give
export const canonical = (x) => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));

// builder.js as a spec unit has it (design §4): three lines, quotes and semicolons as one likes, comments aside
const SPEC_BUILDER = [
  /^import scene from ['"]\.\/scene\.json['"];?$/,
  /^import \{ ?specUnit ?\} from ['"]\.\.\/lib\/engine\/stage\.js['"];?$/,
  /^export const \{ ?install, ?VERSION, ?layout ?\} = specUnit\(scene\);?$/,
];
export function isSpecBuilder(src) {
  const lines = String(src).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//'));
  return lines.length === SPEC_BUILDER.length && lines.every((l, i) => SPEC_BUILDER[i].test(l));
}

// the unit's own code: its .js and .mjs files, but for a builder.js in the specUnit form
export function unitCode(dir) {
  return readdirSync(dir).filter((f) => /\.m?js$/.test(f)).filter((f) => !(f === 'builder.js' && isSpecBuilder(readFileSync(join(dir, f), 'utf8')))).map((f) => join(dir, f));
}

// git, from the unit's folder
export function gitOps(cwd) {
  const git = (...args) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };
  return {
    head: () => git('rev-parse', 'HEAD'),
    // the paths changed between `base` and the working tree, and the untracked ones; null when git cannot say
    changedSince(base, paths) {
      if (!paths.length) return [];
      if (git('cat-file', '-e', `${base}^{commit}`) == null) return null;
      const d = git('diff', '--name-only', base, '--', ...paths), u = git('ls-files', '--others', '--exclude-standard', '--', ...paths);
      if (d == null || u == null) return null;
      return [...new Set([...d.split('\n'), ...u.split('\n')].filter(Boolean))].sort();
    },
  };
}

const runVisuals = (bin) => (args) => {
  const r = spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', error: r.error?.message };
};

// budget.frameMs.proxy = ms into scene.yaml's text. The yaml Document API finds the nodes; only the text at the
// proxy (or where it goes) changes, so comments, flow or block style and spacing stay as they were (a whole
// re-stringify would re-pad every flow sequence). The result is parsed again and must say proxy = ms.
export function setProxy(text, ms, { parseDocument, isMap, isScalar }) {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new Error(`scene.yaml: ${doc.errors[0].message.split('\n')[0]}`);
  const col = (at) => at - (text.lastIndexOf('\n', at - 1) + 1);
  // a key: value pair added to a mapping node, in its own style
  const add = (map, key, val) => {
    if (map.flow) {
      const close = text.lastIndexOf('}', map.range[1]);
      const body = text.slice(map.range[0], close).trimEnd(), at = map.range[0] + body.length;
      return text.slice(0, at) + (map.items.length ? `, ${key}: ${val}` : ` ${key}: ${val} `) + text.slice(map.items.length ? at : close);
    }
    const last = map.items.at(-1), end = last.value?.range?.[1] ?? last.key.range[1];
    const eol = text.indexOf('\n', end) < 0 ? text.length : text.indexOf('\n', end);
    return text.slice(0, eol) + `\n${' '.repeat(col(map.items[0].key.range[0]))}${key}: ${val}` + text.slice(eol);
  };
  const budget = doc.get('budget', true), fm = doc.getIn(['budget', 'frameMs'], true), proxy = doc.getIn(['budget', 'frameMs', 'proxy'], true);
  let out;
  if (budget != null && !isMap(budget)) throw new Error('budget is not a mapping');
  if (fm != null && !isMap(fm)) throw new Error('budget.frameMs is not a mapping: write it as { strong, weak } first');
  if (proxy != null) { if (!isScalar(proxy)) throw new Error('budget.frameMs.proxy is not a number'); out = text.slice(0, proxy.range[0]) + String(ms) + text.slice(proxy.range[1]); }
  else if (fm) out = add(fm, 'proxy', ms);
  else if (budget) out = add(budget, 'frameMs', `{ proxy: ${ms} }`);
  else out = text.replace(/\n*$/, '\n') + `budget: { frameMs: { proxy: ${ms} } }\n`;
  const check = parseDocument(out);
  if (check.errors.length || check.getIn(['budget', 'frameMs', 'proxy']) !== ms) throw new Error('scene.yaml: the proxy could not be written in place (write budget.frameMs.proxy by hand)');
  return out;
}

export async function writeProxy(file, ms) {
  const yaml = await import('yaml');
  writeFileSync(file, setProxy(readFileSync(file, 'utf8'), ms, yaml));
}

async function loadYaml(file) {
  const { parse } = await import('yaml');
  return parse(readFileSync(file, 'utf8'));
}

async function schemaCheck(engineDir, raw, expanded) {
  const file = join(engineDir, 'scene.schema.json');
  if (!existsSync(file)) return { status: 'skipped', summary: 'no lib/engine/scene.schema.json on this branch' };
  const { default: Ajv2020 } = await import('ajv/dist/2020.js');
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const validate = ajv.compile(JSON.parse(readFileSync(file, 'utf8')));
  const errs = (x) => (validate(x) ? [] : validate.errors.map((e) => `${e.instancePath || '/'} ${e.message}`));
  const details = { spec: errs(raw) };
  if (expanded) details.expanded = errs(expanded);
  const n = details.spec.length + (details.expanded?.length || 0);
  return { status: n ? 'fail' : 'pass', summary: n ? `${n} problem(s): ${[...details.spec, ...(details.expanded || []).map((e) => `expanded ${e}`)].slice(0, 3).join('; ')}` : `scene.yaml${expanded ? ' and the expanded scene' : ''} valid`, details };
}

async function compileCheck(engineDir, dir, yamlBytes) {
  const file = join(engineDir, 'compile.mjs');
  if (!existsSync(file)) return { check: { status: 'skipped', summary: 'no lib/engine/compile.mjs on this branch' } };
  let a, b;
  try {
    const { compileScene } = await import(pathToFileURL(file).href);
    a = await compileScene(dir); b = await compileScene(dir);
  } catch (e) { return { check: { status: 'fail', summary: `the compiler stopped: ${String(e.message || e).split('\n')[0]}` } }; }
  const problems = [];
  if (canonical(a.lock) !== canonical(b.lock)) problems.push('two compiles gave different locks');
  if (canonical(a.scene) !== canonical(b.scene)) problems.push('two compiles gave different scenes');
  if (a.lock?.source !== sha256(yamlBytes)) problems.push('the compiled lock\'s source is not the sha256 of scene.yaml');
  const committed = readJson(join(dir, 'scene.lock.json'));
  if (!committed) problems.push('no committed scene.lock.json (visuals compile writes it)');
  else if (canonical(committed) !== canonical(a.lock)) problems.push('the committed scene.lock.json is not what the compiler gives (visuals compile, then look at the difference)');
  const scene = readJson(join(dir, 'scene.json'));
  if (scene && canonical(scene) !== canonical(a.scene)) problems.push('the committed scene.json is not what the compiler gives');
  return { compiled: a, check: { status: problems.length ? 'fail' : 'pass', summary: problems.length ? problems.join('; ') : 'deterministic, and equal to the committed lock', details: { problems } } };
}

function goldenCheck(unit, dir, run) {
  if (!existsSync(join(dir, 'golden', 'golden.json'))) return { status: 'skipped', summary: `no golden (visuals shot ${unit.id} --gl d3d12, look, visuals golden ${unit.id})` };
  const out = mkdtempSync(join(tmpdir(), 'visuals-gate-golden-'));
  try {
    const s = run(['shot', unit.id, '--gl', 'd3d12', '--out', out]);
    const text = `${s.stdout}\n${s.stderr}\n${s.error || ''}`;
    if (!existsSync(join(out, 'shots.json')) || s.status !== 0) {
      const why = text.split('\n').reverse().find((l) => /no browser reached|no \/dev\/dxg|no Mesa d3d12 driver|no X display/i.test(l));
      if (why) return { status: 'skipped', summary: `d3d12 not reached on this machine: ${why.trim()}` };
      return { status: 'fail', summary: `visuals shot exited ${s.status}: ${text.split('\n').reverse().find((l) => /\S/.test(l))?.trim() || 'no output'}` };
    }
    const d = run(['diff', unit.id, '--from', out]);
    const lines = d.stdout.split('\n').filter((l) => l.startsWith(`${unit.id}/`));
    const over = lines.filter((l) => !/ ok$/.test(l));
    return { status: d.status === 0 ? 'pass' : 'fail', summary: d.status === 0 ? `${lines.length} frame(s) within the tolerances` : `${over.length} frame(s) off: ${over.slice(0, 2).join('; ')}`, details: { lines } };
  } finally { rmSync(out, { recursive: true, force: true }); }
}

function reviewOfCode(dir, engineDir, prev, { git, reviewed }) {
  const head = git.head();
  if (!head) return { reasons: ['not in a git checkout: the code\'s changes cannot be told'], base: null, head: null };
  const paths = [...unitCode(dir), ...CODE_DIRS.map((d) => join(engineDir, d)).filter(existsSync)];
  const base = prev?.git?.base || null;
  if (!base) return { reasons: reviewed ? [] : ['no earlier gate records a reviewed commit (visuals gate ID --reviewed after the review)'], base: reviewed ? head : null, head };
  const changed = git.changedSince(base, paths);
  if (changed == null) return { reasons: reviewed ? [] : [`the reviewed commit ${base.slice(0, 12)} is not in this checkout`], base: reviewed ? head : base, head };
  if (!changed.length) return { reasons: [], base: head, head };
  return { reasons: reviewed ? [] : [`code changed since ${base.slice(0, 12)}: ${changed.join(', ')}`], base: reviewed ? head : base, head, changed };
}

export async function gateUnit(dir, { render = true, reviewed = false, bin = join(ROOT, 'bin', 'visuals.mjs'), run = runVisuals(bin), engineDir = ENGINE, git = gitOps(dir), now = new Date(), write = true, tiers = null, calibrate = false } = {}) {
  const yamlFile = join(dir, 'scene.yaml');
  if (!existsSync(yamlFile)) throw new Error(`${dir} has no scene.yaml: the gate is for spec units`);
  if (calibrate && !render) throw new Error('--calibrate measures on llvmpipe: it does not go with --no-render');
  let measured = null, calibrated = null;
  if (calibrate) {
    const pre = await loadYaml(yamlFile), visual0 = readJson(join(dir, 'visual.json'));
    if (!visual0) throw new Error('--calibrate: no visual.json (visuals compile writes it): nothing to shoot');
    measured = measureUnit({ id: pre?.id || visual0.id || basename(dir), presets: visual0.presets || {} }, { run });
    const w = measured.weak;
    if (!w || w.none) throw new Error(`--calibrate: the weak leg gave no numbers: ${w?.none?.why || 'not measured'}`);
    const measuredMs = judgeLeg(w.leg, w.readout, null).measuredMs;
    calibrated = { proxyMs: proxyOf(measuredMs), measuredMs, renderer: w.readout.renderer };
    await writeProxy(yamlFile, calibrated.proxyMs);
  }
  const yamlBytes = readFileSync(yamlFile);
  const prev = readJson(join(dir, 'gate.json'));
  const checks = {};

  let raw = null;
  try { raw = await loadYaml(yamlFile); } catch (e) { checks.schema = { status: 'fail', summary: `scene.yaml is not YAML: ${e.message.split('\n')[0]}` }; }
  if (!raw || typeof raw !== 'object') {
    checks.schema ??= { status: 'fail', summary: 'scene.yaml holds no mapping' };
    raw = {};
  }

  const comp = await compileCheck(engineDir, dir, yamlBytes);
  const compiled = comp.compiled || null;
  // the compiled scene.json is the normalised form, not the schema's: the compiler validates its own expansion
  // (a CompileError's problems fail the compile check), so the schema check judges scene.yaml as written
  if (!checks.schema) checks.schema = await schemaCheck(engineDir, raw, null);
  checks.compile = comp.check;

  // budget and lint judge the expanded scene when the compiler gave one (recipes expanded), with the spec's own
  // lint.allow, params and budget where the scene does not carry them
  const spec = compiled?.scene && Array.isArray(compiled.scene.parts)
    ? { ...compiled.scene, lint: compiled.scene.lint ?? raw.lint, params: compiled.scene.params ?? raw.params, budget: compiled.scene.budget ?? raw.budget, labels: compiled.scene.labels ?? raw.labels }
    : raw;
  const lock = readJson(join(dir, 'scene.lock.json')) || compiled?.lock || null;
  const b = checkBudget(spec, lock, tiers || (await engineTiers()));
  checks.budget = { status: b.status, summary: b.problems.length ? b.problems.join('; ') : `tier 0 ${b.grains?.tier0} of ${b.grains?.budget} grains; ${b.drawCalls.used} of ${b.drawCalls.budget} draw call(s)`, details: b };

  const visual = readJson(join(dir, 'visual.json')) || compiled?.visual || null;
  const unit = { id: raw.id || visual?.id || basename(dir), presets: visual?.presets || raw.presets || {} };
  if (!render) {
    checks.probe = { status: 'skipped', summary: '--no-render' };
    checks.golden = { status: 'skipped', summary: '--no-render' };
  } else if (!visual) {
    checks.probe = { status: 'fail', summary: 'no visual.json (visuals compile writes it): nothing to shoot' };
    checks.golden = { status: 'fail', summary: 'no visual.json (visuals compile writes it): nothing to shoot' };
  } else {
    // the budget as scene.yaml now says it (calibrate may have written proxy since the compiler's scene was made)
    const p = judgeProbe(unit, measured || measureUnit(unit, { run }), { ...spec.budget, frameMs: { ...spec.budget?.frameMs, ...raw.budget?.frameMs } });
    const leg = (n) => {
      const l = p.legs[n]; if (!l) return '';
      const nums = l.meanMs == null ? '' : l.worstMs != null ? `mean ${l.meanMs} ms, worst frame ${l.worstMs} ms` : `mean ${l.meanMs} ms; worst-frame needs the shots tool's per-frame timing`;
      const lim = [l.budgetMs != null ? `${l.key} ${l.budgetMs} ms` : '', l.estimateMs != null ? `estimate ${l.estimateMs} ms, not gated` : ''].filter(Boolean).join(', ');
      return `${n} ${l.status}${nums || lim ? ` (${[nums, lim].filter(Boolean).join('; ')})` : ''}${l.why ? `: ${l.why}` : ''}${l.problems?.length ? ': ' + l.problems.join('; ') : ''}`;
    };
    checks.probe = { status: p.status, summary: ['strong', 'weak'].map(leg).filter(Boolean).join(' · '), details: p };
    checks.golden = goldenCheck(unit, dir, run);
  }

  const findings = lintSpec(spec, { lock, goldens: join(dir, 'golden') });
  const count = (pred) => findings.filter(pred).length;
  const errors = count((f) => f.level === 'error'), open = count((f) => f.level === 'warning' && !f.allowed), allowed = count((f) => f.allowed), skippedRules = [...new Set(findings.filter((f) => f.level === 'skipped').map((f) => f.rule))];
  checks.lint = { status: lintStatus(findings), summary: [`${errors} error(s)`, `${open} warning(s)`, allowed ? `${allowed} allowed` : '', skippedRules.length ? `not run: ${skippedRules.join(', ')}` : ''].filter(Boolean).join(', '), details: { findings } };

  const reasons = [];
  for (const name of CHECKS) if (checks[name].status === 'skipped') reasons.push(`${name} skipped: ${checks[name].summary}`);
  for (const r of skippedRules) reasons.push(`lint rule ${r} not run: ${findings.find((f) => f.rule === r && f.level === 'skipped').message}`);
  for (const f of findings) if (f.level === 'warning' && !f.allowed) reasons.push(`lint ${f.rule}: ${f.message}`);
  const code = reviewOfCode(dir, engineDir, prev, { git, reviewed });
  reasons.push(...code.reasons);

  const gate = {
    unit: unit.id,
    version: raw.version ?? visual?.version ?? null,
    at: now.toISOString(),
    checks,
    verdict: CHECKS.some((n) => checks[n].status === 'fail') ? 'fail' : 'pass',
    needsReview: reasons.length > 0,
    review: { reasons, ...(reviewed ? { recorded: 'the review of the code was done at this commit (--reviewed)' } : {}) },
    git: { head: code.head, base: code.base },
    render,
    ...(calibrated ? { calibrated } : {}),
  };
  // gate.json is the record of the last run of every check (committed with the unit); a --no-render run, which
  // skips the probe and the golden, goes to gate.partial.json (not committed) and leaves that record as it was
  gate.file = render ? 'gate.json' : 'gate.partial.json'
  if (write) writeFileSync(join(dir, gate.file), JSON.stringify(gate, null, 2) + '\n');
  return gate;
}

export function printGate(g, { dir = null } = {}) {
  const lines = [`gate ${g.unit}@${g.version}: ${g.verdict.toUpperCase()}${g.needsReview ? ', needs review' : ', no review needed'}`];
  if (g.calibrated) lines.push(`  calibrated: budget.frameMs.proxy ${g.calibrated.proxyMs} ms written to scene.yaml (measured ${g.calibrated.measuredMs} ms on ${g.calibrated.renderer}); visuals compile ${g.unit}, then the gate again`);
  for (const n of CHECKS) { const c = g.checks[n]; lines.push(`  ${n.padEnd(8)} ${c.status.padEnd(8)} ${c.summary || ''}`); }
  if (g.needsReview) { lines.push('  review, because:'); for (const r of g.review.reasons) lines.push(`    - ${r}`); }
  if (dir) { const f = g.file || 'gate.json'; lines.push(`  → ${relative(process.cwd(), join(dir, f)) || f}${f === 'gate.json' ? '' : ' (a partial run: gate.json keeps the last full one)'}`) }
  return lines.join('\n');
}
