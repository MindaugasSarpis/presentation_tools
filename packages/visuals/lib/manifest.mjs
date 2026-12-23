// The library's table of contents: every <id>/visual.json under the package.
// Node built-ins only (the vite plugin, the CLI and the tests read it).
//
// A visual.json (docs/superpowers/specs/2026-12-13-visual-library-design.md §3):
//   id, version (semver), title, builders: [type, …], licence, credit,
//   inputs:  [{ name, sha256, url?, private?, licence, provenance }]
//   bake:    { cmd: [argv with {in:NAME} {out:FILE} {dir} placeholders], tools: { name: version }, seed }
//   data:    { <file>: { release, size, sha256 } }   the bake's outputs, as published
//   presets: { <id>: { at?, dist, yaw, pitch, path?, steps?, note } }   camera presets on the visual's own station
//   object:  the space.json object the preview deck and a talk start from (type, params)
//   budget:  { grains, drawCalls, frameMs, notes }
//   usedBy:  [{ talk, branch, how, pin }]
//   spec, source: a spec unit's (scene.yaml, lib/engine/): visual.json is generated from it, `source` its sha256
//
// A scene core (`kind: "core"`) is a different unit: a talk's framework-free 3D explainer module
// (components/scenes/ in outreach_talks: create<Name>Scene(canvas, container, opts) → { setPaused,
// restart, dispose }, its own rAF loop), kept byte for byte as the talk has it, but for an optional capture
// hook between two marked lines (stripCaptureHook). It has no builder, data or space.json object: the stage
// does not draw it, and the addon registers nothing for it. Its fields:
//   id, kind: "core", version, title, module (<id>.js), entry (the exported create<Name>), licence, credit
//   sha256:  the module's, as this version's goldens were shot (`visuals golden` pins it; an edit is a new version)
//   provenance: { repo, branch, commit, path, sha256 (the talk's file), version (the one that is it), introduced, changes, wrapper, copies }
//   imports: what the module imports: three, and ../kit/sound.js (kit/, the talk's components/kit/)
//   inputs:  figures, data or sounds it loads ({ name, licence, provenance }); none so far
//   presets: { <moment>: { t, note } }   the story's moments, in seconds of its own clock (lib/core/shoot.mjs)
//   budget:  { drawCalls, instances, frameMs, gpuFrameMs, proxy, notes }
//   usedBy:  [{ talk, branch, how, slide, narration, sources }]
//   export.scienced: the parked Scienced port (scripts/scienced-port.mjs): recipe, seed, slug, steps, sources
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve as resolvePath } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
// The folder holding the units the verbs work on: the package's own, or one outside it ($SLIDEV_VISUALS_ROOT, which
// `visuals --root DIR` sets): an explainers repository whose sub-folders are units built with this package's code.
export const unitsRoot = (env = process.env) => (env.SLIDEV_VISUALS_ROOT ? resolvePath(env.SLIDEV_VISUALS_ROOT) : ROOT);
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

// The stage visuals (builders); { kind: 'core' } gives the scene cores, { kind: 'scienced' } the Scienced
// explainers, { kind: 'all' } every unit.
export function loadVisuals(root = ROOT, { kind = 'stage' } = {}) {
  const out = [];
  for (const d of readdirSync(root, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const f = join(root, d.name, 'visual.json');
    if (!existsSync(f)) continue;
    const v = JSON.parse(readFileSync(f, 'utf8'));
    v.dir = join(root, d.name);
    if (kind !== 'all' && (v.kind || 'stage') !== kind) continue;
    out.push(v);
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

// What is wrong with one manifest: a list of sentences, empty when it is whole.
// A unit's kind: `stage` (the default: a stage builder with data, presets on its station), `core` (a talk's
// scene core, above), `scienced` (an explainer built for Scienced from a source in the unit, its build pinned in
// `build.outputs`, its publications in `scienced`; loadVisuals(root, { kind: 'scienced' })).
export const kindOf = (v) => v.kind || 'stage';
export const isStage = (v) => kindOf(v) === 'stage';

export function problems(v) {
  const p = [];
  const kind = kindOf(v);
  if (!/^[a-z][a-z0-9-]*$/.test(v.id || '')) p.push(`id '${v.id}' is not kebab-case`);
  if (v.dir && !v.dir.endsWith('/' + v.id)) p.push(`folder ${v.dir} is not named after id ${v.id}`);
  if (!SEMVER.test(v.version || '')) p.push(`version '${v.version}' is not semver`);
  if (!v.licence) p.push('no licence');
  if (kind === 'core') return p.concat(coreProblems(v));
  if (!['stage', 'scienced'].includes(kind)) p.push(`kind '${v.kind}' is not stage, core or scienced`);
  if (kind === 'stage' && (!Array.isArray(v.builders) || !v.builders.length)) p.push('no builders');
  if (kind === 'scienced') {
    const outs = Object.entries(v.build?.outputs || {});
    if (!outs.length) p.push('no build.outputs (the pinned bytes of the build)');
    for (const [f, m] of outs) { if (!/^[0-9a-f]{64}$/.test(m.sha256 || '')) p.push(`build ${f}: no sha256`); if (!f.includes(v.id)) p.push(`build ${f}: the file name must carry the id`); }
    if (!v.bake?.cmd?.length) p.push('no bake.cmd (how the build runs)');
    if (!v.scienced?.slug) p.push('no scienced.slug');
    // an entry for an earlier version made outside this unit may carry only the hash's prefix it was reported with
    for (const x of v.scienced?.published || []) if (!/^https:\/\/scienced\.org\//.test(v.scienced.url || '') || !x.version || !(/^[0-9a-f]{64}$/.test(x.model_sha256 || '') || /^[0-9a-f]{8,63}$/.test(x.model_sha256_prefix || ''))) p.push('a scienced.published entry needs the url, version and model_sha256 (or model_sha256_prefix)');
  }
  for (const i of v.inputs || []) {
    if (!i.name) p.push('an input has no name');
    if (!i.private && !i.manual && !i.path && !i.url) p.push(`input ${i.name}: no url, path, private or manual`);
    if (!i.private && !/^[0-9a-f]{64}$/.test(i.sha256 || '')) p.push(`input ${i.name}: no sha256`);
    if (!i.licence) p.push(`input ${i.name}: no licence`);
    if (!i.provenance) p.push(`input ${i.name}: no provenance`);
  }
  for (const [f, m] of Object.entries(v.data || {})) {
    if (!/^[0-9a-f]{64}$/.test(m.sha256 || '')) p.push(`data ${f}: no sha256`);
    if (!m.release) p.push(`data ${f}: no release`);
    if (!f.includes(v.id)) p.push(`data ${f}: the file name must carry the id`);
  }
  if (!v.presets || !Object.keys(v.presets).length) p.push('no camera presets');
  if (kind === 'stage' && !v.object?.type) p.push('no object (the space.json object the preview and talks start from)');
  if (!v.budget) p.push('no budget');
  return p.concat(specProblems(v));
}

// A spec unit (<id>/scene.yaml, lib/engine/): its visual.json, scene.json and scene.lock.json are generated by
// `visuals compile ID` and carry the sha256 of the scene.yaml they came from; one that does not is stale.
export function specProblems(v) {
  const p = [];
  const file = v.dir ? join(v.dir, 'scene.yaml') : null;
  if (!file || !existsSync(file)) return v.spec ? [`visual.json is generated from ${v.spec}, which is missing`] : [];
  const source = createHash('sha256').update(readFileSync(file)).digest('hex');
  const again = `visuals compile ${v.id}`;
  if (v.spec !== 'scene.yaml') return [`${v.id} has a scene.yaml, but its visual.json was not generated from it (${again})`];
  if (v.source !== source) p.push(`visual.json is stale: compiled from another scene.yaml (${again})`);
  for (const f of ['scene.json', 'scene.lock.json']) {
    const g = join(v.dir, f);
    if (!existsSync(g)) { p.push(`no ${f} (${again})`); continue; }
    let got = null; try { got = JSON.parse(readFileSync(g, 'utf8')).source; } catch { /* reported below */ }
    if (got !== source) p.push(`${f} is stale: compiled from another scene.yaml (${again})`);
  }
  return p;
}

// The module as the talk has it: the lines from `---- capture hook` to `---- end of the capture hook ----`
// taken out (both included).
export function stripCaptureHook(src) {
  const out = [];
  let skip = false;
  for (const line of String(src).split('\n')) {
    if (!skip && line.includes('---- capture hook')) { skip = true; continue; }
    if (skip) { if (line.includes('---- end of the capture hook ----')) skip = false; continue; }
    out.push(line);
  }
  return out.join('\n');
}

// the module specifiers a core imports
export const importsOf = (src) => [...String(src).matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
export const CORE_IMPORTS = ['three', '../kit/sound.js'];

function coreProblems(v) {
  const p = [];
  if (v.builders || v.object) p.push('a core has no builders and no object (the stage does not draw it)');
  if (!v.title) p.push('no title');
  if (!v.credit) p.push('no credit');
  if (v.module !== `${v.id}.js`) p.push(`module '${v.module}' is not ${v.id}.js`);
  if (!/^create[A-Z]\w*Scene$/.test(v.entry || '')) p.push(`entry '${v.entry}' is not create<Name>Scene`);
  const pr = v.provenance || {};
  for (const k of ['repo', 'branch', 'commit', 'path', 'changes']) if (!pr[k]) p.push(`provenance has no ${k}`);
  if (!/^[0-9a-f]{40}$/.test(pr.commit || '')) p.push('provenance.commit is not a full sha');
  if (!/^[0-9a-f]{64}$/.test(pr.sha256 || '')) p.push('provenance has no sha256 of the talk\'s file');
  const file = v.dir && v.module ? join(v.dir, v.module) : null;
  if (file && !existsSync(file)) p.push(`module ${v.module} is missing`);
  else if (file) {
    const src = readFileSync(file, 'utf8');
    const sha = (x) => createHash('sha256').update(x).digest('hex');
    // the module this version's goldens were shot from (`visuals golden` pins it): an edit is a new version
    if (!/^[0-9a-f]{64}$/.test(v.sha256 || '')) p.push('no sha256 of the module (visuals golden pins it)');
    else if (sha(src) !== v.sha256) p.push(`${v.module} is not the module of ${v.version} (sha256): a change is a new version (README, "A new version of a core")`);
    // the version taken from the talk: byte for byte the talk's file, but for the marked capture hook
    if (!SEMVER.test(pr.version || '')) p.push('provenance has no version (the version that is the talk\'s file)');
    else if (v.version === pr.version && sha(stripCaptureHook(src)) !== pr.sha256) p.push(`${v.module} without its capture hook is not the talk's file (provenance.sha256)`);
    const got = importsOf(src);
    if (JSON.stringify(got) !== JSON.stringify(v.imports || [])) p.push(`imports are ${JSON.stringify(got)}, the manifest says ${JSON.stringify(v.imports)}`);
    for (const i of got) if (!CORE_IMPORTS.includes(i)) p.push(`imports ${i}: a core imports only ${CORE_IMPORTS.join(' and ')}`);
    if (!new RegExp(`export function ${v.entry}\\(`).test(src)) p.push(`${v.module} exports no function ${v.entry}`);
  }
  for (const i of v.inputs || []) if (!i.name || !i.licence || !i.provenance) p.push(`input ${i.name}: name, licence and provenance`);
  if (!v.presets || !Object.keys(v.presets).length) p.push('no presets (the story\'s key moments)');
  for (const [k, m] of Object.entries(v.presets || {})) {
    if (!/^[a-z][a-z0-9-]*$/.test(k)) p.push(`preset '${k}' is not kebab-case`);
    if (typeof m.t !== 'number' || !(m.t >= 0) || !m.note) p.push(`preset ${k}: t (seconds, ≥ 0) and note`);
  }
  const b = v.budget || {};
  if (!v.budget) p.push('no budget');
  else for (const k of ['drawCalls', 'instances', 'frameMs']) if (typeof b[k] !== 'number') p.push(`budget.${k} is not a number`);
  if (!Array.isArray(v.usedBy) || !v.usedBy.length || v.usedBy.some((u) => !u.talk || !u.branch || !u.how)) p.push('usedBy: each { talk, branch, how }');
  return p;
}

// Every data file of every visual: { file: { release, size, sha256, visual, current } }. `data` is this
// version's; `published` keeps an earlier version's files, which a deck can still name (visual-data/<file>).
export function dataFiles(visuals = loadVisuals()) {
  const out = {};
  for (const v of visuals) {
    for (const [f, m] of Object.entries(v.published || {})) out[f] = { ...m, visual: v.id, current: false };
    for (const [f, m] of Object.entries(v.data || {})) out[f] = { ...m, visual: v.id, current: true };
  }
  return out;
}
