// The gate (design §7): every check of a spec unit, its verdict, and whether it still needs a person's review.
//
//   gateUnit(dir, { render?, reviewed?: { by, why }, bin?, run?, engineDir?, git?, now?, write? }) → gate (also
//   <dir>/gate.json; with render false, <dir>/gate.partial.json: gate.json keeps the last run of every check)
//   printGate(gate) → a short table
//
// gate.json: { unit, version, at, checks: { <name>: { status: pass|fail|skipped|warn, summary, details } },
//              verdict: pass|fail, needsReview, review: { reasons }, git: { head, base, dirty? } }
// git.dirty lists the unit's files, code and checks with changes not committed when the gate ran: a review reason,
// the base does not move, and --reviewed is refused on such a tree (the record must name what was judged).
//
// The checks, in order:
//   schema   scene.yaml against lib/engine/scene.schema.json (JSON Schema 2020-12) by the compiler's validateSpec (the
//            compiler checks its expanded scene itself); skipped when lib/engine/compile.mjs is not there
//   compile  compileScene(dir) twice: the same lock and scene both times, its `source` the sha256 of scene.yaml, and
//            checkCompiled: the committed scene.json, scene.lock.json and visual.json each the compiler's bytes (a
//            missing one fails); skipped when lib/engine/compile.mjs is not there
//   budget   the lock's grains against budget.grains and the engine's tier budgets; looks against budget.drawCalls. A
//            spec that targets Scienced only (no stage): the Scienced limits instead (targets/scienced.mjs
//            sciencedBudget: the model built and held to Scienced's limits and the spec's parts, motions, triangles,
//            bytes); skipped where the pinned Scienced checkout is not
//   probe    frame times on d3d12 at tier 0 and llvmpipe at tier 2 (probe.mjs); skipped with --no-render, and for a
//            Scienced-only spec (the stage does not draw it, and Scienced's runtime has no frame probe here). The hang
//            rule (no frame over 100 ms on arrival) judges the stage probe's probe.frames.arrivalWorstMs on the strong
//            leg; on llvmpipe it is reported, not gated. A strong leg with no frame recorded (frames absent or n 0)
//            leaves it `not run` (a review reason), unless a mean is over 100 ms (then some frame was)
//   golden   `visuals shot ID --gl d3d12` and `visuals diff ID` against golden/ (the library's tolerances);
//            skipped with --no-render, without a golden, or when d3d12 is not reached
//   lint     the style lint (lint.mjs), with the compiled tier-0 grains (context-bright)
//
// Review (design §2, §7: "a spec that passes every check needs no xhigh review"): needsReview is true when a
// check was skipped (or a lint rule or the hang rule could not run), when a lint warning is not allowed, or when,
// since the commit the last review covered (`git.base`):
//   - code changed: a .js/.mjs/.py file in the unit or below it (a gltf-builder's module and the unit's libs it imports)
//     other than the three-line specUnit builder.js; the engine's code (CODE below); the shared libs it imports and
//     <VisualLabels>;
//   - the gate's own checks changed (lib/engine/checks/);
//   - a golden changed (golden/*.png: `visuals golden ID` retook it, so the golden check passes on it);
//   - a budget.* number rose or was set (`--calibrate` writes budget.frameMs.proxy);
//   - lint.allow grew (an entry that was not there, by rule, part and preset).
// `git.base` moves to HEAD when none of that happened since it, or when the gate runs with `reviewed` (`visuals gate
// ID --reviewed --by <role> --why <text>`: the review was done; who and why are recorded with the reasons it
// cleared); a unit's first gate has no base, so it goes to review once.
//
// calibrate (`visuals gate ID --calibrate`): before the checks, the probe's shots, and budget.frameMs.proxy =
// ceil(the weak leg's measured worst × 1.25) written into scene.yaml (the yaml Document API: comments and layout
// kept); the checks then run on the new scene.yaml, so the compile check asks for `visuals compile ID` until the
// lock is made again. gate.json records { calibrated: { proxyMs, measuredMs, renderer } }.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../../manifest.mjs';
import { lintSpec, lintStatus } from './lint.mjs';
import { checkBudget, engineTiers } from './budget.mjs';
import { measureUnit, judgeProbe, judgeLeg, proxyOf, runVisuals, DISPLAY_MS, HANG_MS } from './probe.mjs';

export const ENGINE = join(ROOT, 'lib', 'engine');
export const CHECKS = ['schema', 'compile', 'budget', 'probe', 'golden', 'lint'];
// The code a spec unit runs, besides its own. Under lib/engine/: every .js and .mjs file (forms, looks, motions, the
// stage's shell stage.js, the machines steps and sequence, scene, expr, labels, paths, the compiler and what it
// imports (tiers.mjs: the lock's tiers), recipes.mjs, the Scienced target), but the checks: lib/engine/checks/ judges
// a unit and nothing outside it imports from there (the compiler's tier budgets are tiers.mjs). A change in the checks
// is its own review reason (`CHECKS_CODE`: "the gate's own checks changed"), not "code changed". Recipe YAML is not
// counted: what a recipe adds is in each unit's compiled scene.json and lock, which the compile check holds to the
// committed bytes. Then the package's shared libs the engine imports, and the labels component.
// The Scienced target's own libs count too (the glb writer and its shapes, which a gltf-builder module writes with, the
// PNG writer, the pinned checkout, the data route's encoder the merged route uses and its glb writer).
export const CODE = { engine: { exts: ['js', 'mjs'], except: ['checks'] }, shared: ['lib/grains.js', 'lib/pins.js', 'lib/defaults.js', 'lib/view.js', 'components/VisualLabels.vue', 'lib/scienced/gltf.mjs', 'lib/scienced/shapes.mjs', 'lib/scienced/checkout.mjs', 'lib/png.mjs', 'lib/export/scienced.mjs', 'lib/export/glb.mjs'] };
// the package root an engine folder sits in (packages/visuals for lib/engine)
const packageOf = (engineDir) => dirname(dirname(engineDir));
// what the gate asks git about: { code: [path | { dir, exts, except }], goldens: [{ dir, exts }], checks: [{ dir, exts }] }
// what must be committed for the gate's record to name what it judged: the unit's folder (but its gate files), the
// code and the checks
export const dirtyPaths = (dir, engineDir) => { const p = reviewPaths(dir, engineDir); return [dir, { dir, exts: [], except: ['gate.json', 'gate.partial.json'] }, ...p.code, ...p.checks]; };
export function reviewPaths(dir, engineDir) {
  const pkg = packageOf(engineDir);
  return {
    code: [...unitCode(dir), { dir: engineDir, ...CODE.engine }, ...CODE.shared.map((f) => join(pkg, f))],
    goldens: [{ dir: join(dir, 'golden'), exts: ['png'] }],
    checks: [{ dir: join(engineDir, 'checks'), exts: ['js', 'mjs'] }],
  };
}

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

// the unit's own code: its .js, .mjs and .py files, in its folder and below (a gltf-builder's module and what it
// imports from the unit: pet-scanner's world.mjs, lib/pet-ring.mjs and lib/bake.py), as one path to ask git about, so
// a file added or taken away counts too; but for a builder.js in the specUnit form and the folders that hold no code
// (golden/, a build's output, node_modules)
export function unitCode(dir) {
  const except = ['golden', 'build', 'node_modules'];
  if (existsSync(join(dir, 'builder.js')) && isSpecBuilder(readFileSync(join(dir, 'builder.js'), 'utf8'))) except.push('builder.js');
  return [{ dir, exts: ['js', 'mjs', 'py'], except }];
}

// git, from the unit's folder. A path to ask about is a file or folder, or { dir, exts, except }: every file under
// dir with one of exts, but under the folders in except. Each becomes a pathspec from the top of the checkout
// (:(top,glob) …/**/*.js, :(top,exclude) …/checks), so lib/engine/looks.js counts as well as lib/engine/looks/.
export function gitOps(cwd) {
  const git = (...args) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26 }); return r.status === 0 ? r.stdout.replace(/\n$/, '') : null; };
  let top;
  const topDir = () => (top ??= git('rev-parse', '--show-toplevel'));
  // a path inside the checkout, from its top ('' for the top itself); null when outside it
  const rel = (p) => {
    let real = p;
    try { real = realpathSync(p); } catch { try { real = join(realpathSync(dirname(p)), basename(p)); } catch { /* a path that is not there: as given */ } }
    const r = relative(topDir(), real);
    return r.startsWith('..') || r.startsWith('/') ? null : r;
  };
  const specs = (paths) => paths.flatMap((x) => {
    if (typeof x === 'string') { const r = rel(x); return r == null ? [] : [`:(top,literal)${r}`]; }
    const r = rel(x.dir); if (r == null) return [];
    const at = r ? `${r}/` : '';
    return [...x.exts.map((e) => `:(top,glob)${at}**/*.${e}`), ...(x.except || []).map((e) => `:(top,exclude)${at}${e}`)];
  });
  return {
    head: () => git('rev-parse', 'HEAD'),
    // the paths changed between `base` and the working tree, and the untracked ones (from the checkout's top); null
    // when git cannot say
    changedSince(base, paths) {
      if (!paths.length) return [];
      if (git('cat-file', '-e', `${base}^{commit}`) == null || !topDir()) return null;
      const ps = specs(paths);
      if (!ps.some((p) => !p.startsWith(':(top,exclude)'))) return [];
      const d = git('diff', '--name-only', base, '--', ...ps), u = git('ls-files', '--others', '--exclude-standard', '--full-name', '--', ...ps);
      if (d == null || u == null) return null;
      return [...new Set([...d.split('\n'), ...u.split('\n')].filter(Boolean))].sort();
    },
    // the paths with changes not committed (staged, unstaged or untracked) among `paths`; null when git cannot say
    dirty(paths) {
      if (!topDir()) return null;
      const ps = specs(paths);
      if (!ps.some((p) => !p.startsWith(':(top,exclude)'))) return [];
      const st = git('status', '--porcelain', '--untracked-files=all', '--', ...ps);
      return st == null ? null : [...new Set(st.split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^.* -> /, '')))].sort();
    },
    // a file's text at a commit; null when it was not there (or git cannot say)
    show(base, path) {
      const r = topDir() && rel(path);
      if (r == null || r === false) return null;
      return git('show', `${base}:${r}`);
    },
  };
}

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

// scene.yaml as written, by the compiler's own validator (compile.mjs validateSpec: the schema, strict)
async function schemaCheck(engineDir, raw) {
  const file = join(engineDir, 'compile.mjs');
  if (!existsSync(file)) return { status: 'skipped', summary: 'no lib/engine/compile.mjs on this branch' };
  let spec;
  try {
    const { validateSpec } = await import(pathToFileURL(file).href);
    if (typeof validateSpec !== 'function') throw new Error('lib/engine/compile.mjs has no validateSpec');
    spec = validateSpec(raw);
  } catch (e) { return { status: 'fail', summary: `the compiler's schema check stopped: ${String(e.message || e).split('\n')[0]}` }; }
  return { status: spec.length ? 'fail' : 'pass', summary: spec.length ? `${spec.length} problem(s): ${spec.slice(0, 3).join('; ')}` : 'scene.yaml valid', details: { spec } };
}

async function compileCheck(engineDir, dir, yamlBytes) {
  const file = join(engineDir, 'compile.mjs');
  if (!existsSync(file)) return { check: { status: 'skipped', summary: 'no lib/engine/compile.mjs on this branch' } };
  let a, b, checkCompiled;
  try {
    const mod = await import(pathToFileURL(file).href);
    checkCompiled = mod.checkCompiled;
    if (typeof checkCompiled !== 'function') throw new Error('lib/engine/compile.mjs has no checkCompiled');
    a = await mod.compileScene(dir); b = await mod.compileScene(dir);
  } catch (e) { return { check: { status: 'fail', summary: `the compiler stopped: ${String(e.message || e).split('\n')[0]}` } }; }
  const problems = [];
  if (canonical(a.lock) !== canonical(b.lock)) problems.push('two compiles gave different locks');
  if (canonical(a.scene) !== canonical(b.scene)) problems.push('two compiles gave different scenes');
  if (canonical(a.visual) !== canonical(b.visual)) problems.push('two compiles gave different visual.json');
  if (a.lock?.source !== sha256(yamlBytes)) problems.push('the compiled lock\'s source is not the sha256 of scene.yaml');
  // the committed files, byte for byte as the compiler writes them (compile.mjs checkCompiled: visuals compile --check)
  const { files } = checkCompiled(dir, a);
  for (const [f, state] of Object.entries(files)) {
    if (state === 'missing') problems.push(`no committed ${f} (visuals compile writes it)`);
    else if (state === 'differs') problems.push(`the committed ${f} is not what the compiler gives (visuals compile, then look at the difference)`);
  }
  return { compiled: a, check: { status: problems.length ? 'fail' : 'pass', summary: problems.length ? problems.join('; ') : `deterministic, and equal to the committed ${Object.keys(files).join(', ')}`, details: { problems, files } } };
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

// the numbers under `budget` (grains, drawCalls, frameMs.strong, …) by their dotted path
function budgetNumbers(b, at = 'budget', out = {}) {
  if (b && typeof b === 'object' && !Array.isArray(b)) for (const [k, v] of Object.entries(b)) budgetNumbers(v, `${at}.${k}`, out);
  else if (typeof b === 'number' && Number.isFinite(b)) out[at] = b;
  return out;
}
const allowKey = (a) => JSON.stringify([a?.rule ?? null, a?.part ?? null, a?.preset ?? null]);

// What changed since the reviewed commit that a person must look at: the code, the goldens, a budget that rose, a
// lint.allow that grew. → { reasons, base, head, changed? }
export function reviewSince(dir, engineDir, prev, { git, reviewed, raw, parse }) {
  const head = git.head();
  if (!head) return { reasons: ['not in a git checkout: the changes since the review cannot be told'], base: null, head: null };
  const base = prev?.git?.base || null;
  if (!base) return { reasons: reviewed ? [] : ['no earlier gate records a reviewed commit (visuals gate ID --reviewed --by <role> --why <text> after the review)'], base: reviewed ? head : null, head };
  const paths = reviewPaths(dir, engineDir);
  const code = git.changedSince(base, paths.code);
  if (code == null) return { reasons: reviewed ? [] : [`the reviewed commit ${base.slice(0, 12)} is not in this checkout`], base: reviewed ? head : base, head };
  const reasons = [];
  if (code.length) reasons.push(`code changed since ${base.slice(0, 12)}: ${code.join(', ')}`);
  const checks = git.changedSince(base, paths.checks) || [];
  if (checks.length) reasons.push(`the gate's own checks changed since ${base.slice(0, 12)} (what judged this unit is not what the review saw): ${checks.join(', ')}`);
  const goldens = git.changedSince(base, paths.goldens) || [];
  if (goldens.length) reasons.push(`goldens changed since ${base.slice(0, 12)} (the golden check passes on what was retaken: look at them): ${goldens.join(', ')}`);
  // scene.yaml as the review saw it
  const text = git.show?.(base, join(dir, 'scene.yaml'));
  let then = null;
  try { then = text == null ? null : parse(text); } catch { then = null; }
  const was = budgetNumbers(then?.budget), now = budgetNumbers(raw?.budget);
  for (const [k, v] of Object.entries(now)) {
    if (!(k in was)) reasons.push(`${k} is ${v}, set since ${base.slice(0, 12)} (a limit no review saw)`);
    else if (v > was[k]) reasons.push(`${k} rose since ${base.slice(0, 12)}: ${was[k]} → ${v}`);
  }
  const had = new Set((Array.isArray(then?.lint?.allow) ? then.lint.allow : []).map(allowKey));
  for (const a of Array.isArray(raw?.lint?.allow) ? raw.lint.allow : []) {
    if (!had.has(allowKey(a))) reasons.push(`lint.allow grew since ${base.slice(0, 12)}: ${a?.rule}${a?.part ? ` (part ${a.part})` : ''}${a?.preset ? ` (preset ${a.preset})` : ''}: "${a?.why ?? ''}"`);
  }
  if (!reasons.length) return { reasons: [], base: head, head };
  return { reasons: reviewed ? [] : reasons, cleared: reviewed ? reasons : [], base: reviewed ? head : base, head, changed: [...code, ...checks, ...goldens] };
}

export async function gateUnit(dir, { render = true, reviewed = null, bin = join(ROOT, 'bin', 'visuals.mjs'), run = runVisuals(bin), engineDir = ENGINE, git = gitOps(dir), now = new Date(), write = true, tiers = null, calibrate = false } = {}) {
  const yamlFile = join(dir, 'scene.yaml');
  if (!existsSync(yamlFile)) throw new Error(`${dir} has no scene.yaml: the gate is for spec units`);
  if (calibrate && !render) throw new Error('--calibrate measures on llvmpipe: it does not go with --no-render');
  if (reviewed && !(typeof reviewed.by === 'string' && reviewed.by.trim() && typeof reviewed.why === 'string' && reviewed.why.trim())) throw new Error('--reviewed records who reviewed and why: --reviewed --by <role> --why <text>');
  // a tree with changes not committed: the record's head is not what was judged, so it is said, and no review is recorded on it
  const dirty = git.dirty ? git.dirty(dirtyPaths(dir, engineDir)) : [];
  if (reviewed && dirty == null) throw new Error('--reviewed: git cannot say whether the tree is committed; a review is recorded on a commit');
  if (reviewed && dirty.length) throw new Error(`--reviewed: the tree has changes not committed (${dirty.join(', ')}): commit them, run the gate, and record the review on that commit`);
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
  if (!checks.schema) checks.schema = await schemaCheck(engineDir, raw);
  checks.compile = comp.check;

  // budget and lint judge the expanded scene when the compiler gave one (recipes expanded), with the spec's own
  // lint.allow, params and budget where the scene does not carry them
  const spec = compiled?.scene && Array.isArray(compiled.scene.parts)
    ? { ...compiled.scene, lint: compiled.scene.lint ?? raw.lint, params: compiled.scene.params ?? raw.params, budget: compiled.scene.budget ?? raw.budget, labels: compiled.scene.labels ?? raw.labels }
    : raw;
  const lock = readJson(join(dir, 'scene.lock.json')) || compiled?.lock || null;
  // a spec that targets Scienced only: the stage never draws it, so its budget is Scienced's (and no stage probe)
  const sciOnly = Array.isArray(raw.targets) && raw.targets.length > 0 && !raw.targets.includes('stage');
  if (sciOnly) checks.budget = await (await import('../targets/scienced.mjs')).sciencedBudget(dir, spec.budget || {});
  else {
    const b = checkBudget(spec, lock, tiers || (await engineTiers()));
    checks.budget = { status: b.status, summary: b.problems.length ? b.problems.join('; ') : `tier 0 ${b.grains?.tier0} of ${b.grains?.budget} grains; ${b.drawCalls.used} of ${b.drawCalls.budget} draw call(s)`, details: b };
  }

  const visual = readJson(join(dir, 'visual.json')) || compiled?.visual || null;
  const unit = { id: raw.id || visual?.id || basename(dir), presets: visual?.presets || raw.presets || {} };
  if (!render) {
    checks.probe = { status: 'skipped', summary: '--no-render' };
    checks.golden = { status: 'skipped', summary: '--no-render' };
  } else if (!visual) {
    checks.probe = { status: 'fail', summary: 'no visual.json (visuals compile writes it): nothing to shoot' };
    checks.golden = { status: 'fail', summary: 'no visual.json (visuals compile writes it): nothing to shoot' };
  } else if (sciOnly) {
    checks.probe = { status: 'skipped', summary: 'a Scienced-only spec: the stage does not draw it, and Scienced\'s runtime has no frame probe here' };
    checks.golden = goldenCheck(unit, dir, run);
  } else {
    // the budget as scene.yaml now says it (calibrate may have written proxy since the compiler's scene was made)
    const p = judgeProbe(unit, measured || measureUnit(unit, { run }), { ...spec.budget, frameMs: { ...spec.budget?.frameMs, ...raw.budget?.frameMs } });
    const leg = (n) => {
      const l = p.legs[n]; if (!l) return '';
      const capped = l.presets && Object.values(l.presets).some((x) => x.capped);
      const arrival = l.arrivalWorstMs != null ? `arrival worst ${l.arrivalWorstMs} ms${l.hang === 'not gated' ? ', not gated' : ''}` : '';
      const nums = l.meanMs == null ? '' : [`mean ${l.meanMs} ms`, capped ? `at the display's 60 fps cap, so ≤ ${DISPLAY_MS.toFixed(1)} ms is all it resolves` : '', l.worstMs != null && l.worstMs !== l.arrivalWorstMs ? `worst frame ${l.worstMs} ms` : '', arrival, l.hang === 'not run' ? 'hang rule not run' : ''].filter(Boolean).join(', ');
      const lim = [l.budgetMs != null ? `${l.key} ${l.budgetMs} ms` : '', l.estimateMs != null ? `estimate ${l.estimateMs} ms, not gated` : ''].filter(Boolean).join(', ');
      return `${n} ${l.status}${nums || lim ? ` (${[nums, lim].filter(Boolean).join('; ')})` : ''}${l.why ? `: ${l.why}` : ''}${l.problems?.length ? ': ' + l.problems.join('; ') : ''}`;
    };
    const notRun = Object.entries(p.legs).filter(([, l]) => l.hang === 'not run').map(([n]) => n);
    checks.probe = { status: p.status, summary: ['strong', 'weak'].map(leg).filter(Boolean).join(' · ') + (notRun.length ? `; not run: the hang rule (${notRun.join(', ')}: no frame recorded on arrival)` : ''), details: { ...p, notRun: notRun.length ? ['hang'] : [] } };
    checks.golden = goldenCheck(unit, dir, run);
  }

  const findings = lintSpec(spec, { lock, goldens: join(dir, 'golden'), grains: compiled?.grains?.[0] ?? null });
  const count = (pred) => findings.filter(pred).length;
  const errors = count((f) => f.level === 'error'), open = count((f) => f.level === 'warning' && !f.allowed), allowed = count((f) => f.allowed), skippedRules = [...new Set(findings.filter((f) => f.level === 'skipped').map((f) => f.rule))];
  checks.lint = { status: lintStatus(findings), summary: [`${errors} error(s)`, `${open} warning(s)`, allowed ? `${allowed} allowed` : '', skippedRules.length ? `not run: ${skippedRules.join(', ')}` : ''].filter(Boolean).join(', '), details: { findings } };

  const reasons = [];
  for (const name of CHECKS) if (checks[name].status === 'skipped') reasons.push(`${name} skipped: ${checks[name].summary}`);
  for (const r of skippedRules) reasons.push(`lint rule ${r} not run: ${findings.find((f) => f.rule === r && f.level === 'skipped').message}`);
  for (const f of findings) if (f.level === 'warning' && !f.allowed) reasons.push(`lint ${f.rule}: ${f.message}`);
  if (checks.probe.details?.notRun?.length) reasons.push(`probe: the hang rule (no frame over ${HANG_MS} ms on arrival) not run: the strong leg's probe recorded no frame on arrival (probe.frames absent, n 0 or not synced: a slidev-addon-stage before rc.9, no frame drawn, or frames not waited for)`);
  const { parse } = await import('yaml');
  const code = reviewSince(dir, engineDir, prev, { git, reviewed, raw, parse });
  reasons.push(...code.reasons);
  if (dirty?.length) reasons.push(`the tree has changes not committed (${dirty.join(', ')}): this run judged them, not ${String(code.head).slice(0, 12)}`);
  else if (dirty == null) reasons.push('git cannot say whether the tree is committed: this run may not be what its head names');

  const gate = {
    unit: unit.id,
    version: raw.version ?? visual?.version ?? null,
    at: now.toISOString(),
    checks,
    verdict: CHECKS.some((n) => checks[n].status === 'fail') ? 'fail' : 'pass',
    needsReview: reasons.length > 0,
    review: { reasons, ...(reviewed ? { recorded: { by: reviewed.by.trim(), why: reviewed.why.trim(), at: code.head, cleared: code.cleared || [] } } : {}) },
    // on a tree with changes not committed the base stays where the last clean run left it
    git: { head: code.head, base: dirty?.length || dirty == null ? (prev?.git?.base ?? null) : code.base, ...(dirty?.length ? { dirty } : dirty == null ? { dirty: 'unknown' } : {}) },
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
  if (g.review?.recorded) lines.push(`  reviewed by ${g.review.recorded.by}: ${g.review.recorded.why}${g.review.recorded.cleared?.length ? ` (cleared: ${g.review.recorded.cleared.length} reason(s))` : ''}`);
  if (dir) { const f = g.file || 'gate.json'; lines.push(`  → ${relative(process.cwd(), join(dir, f)) || f}${f === 'gate.json' ? '' : ' (a partial run: gate.json keeps the last full one)'}`) }
  return lines.join('\n');
}
