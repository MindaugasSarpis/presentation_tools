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
//
// A scene core (`kind: "core"`) is a different unit: a talk's framework-free 3D explainer module
// (components/scenes/ in outreach_talks: create<Name>Scene(canvas, container, opts) → { setPaused,
// restart, dispose }), kept as it was in the talk except a marked capture hook. It has no builder and no
// space.json object: the stage does not draw it. Its fields:
//   id, kind: "core", version, title, module (the file), entry (the exported function), licence, credit,
//   provenance: { repo, branch, commit, path, sha256 (the talk's file), changes }
//   imports: what the module imports (three, ../kit/sound.js)
//   inputs:  [] (figures or data it loads, as above)
//   presets: { <moment>: { t, note } }   the story's key moments, in seconds of its own clock
//   budget:  { drawCalls, frameMs, notes }
//   export.scienced: the port (scripts/scienced-port.mjs): recipe, seed, slug, title, summary, steps, sources
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

// The stage visuals (builders); { kind: 'core' } gives the scene cores instead, { kind: 'all' } both.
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
export function problems(v) {
  const p = [];
  if (!/^[a-z][a-z0-9-]*$/.test(v.id || '')) p.push(`id '${v.id}' is not kebab-case`);
  if (v.dir && !v.dir.endsWith('/' + v.id)) p.push(`folder ${v.dir} is not named after id ${v.id}`);
  if (!SEMVER.test(v.version || '')) p.push(`version '${v.version}' is not semver`);
  if (!v.licence) p.push('no licence');
  if (v.kind === 'core') return p.concat(coreProblems(v));
  if (v.kind && v.kind !== 'stage') p.push(`kind '${v.kind}' is neither stage nor core`);
  if (!Array.isArray(v.builders) || !v.builders.length) p.push('no builders');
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
  if (!v.object?.type) p.push('no object (the space.json object the preview and talks start from)');
  if (!v.budget) p.push('no budget');
  return p;
}

function coreProblems(v) {
  const p = [];
  if (v.builders || v.object) p.push('a core has no builders and no object (the stage does not draw it)');
  if (!v.module || !/^[\w.-]+\.js$/.test(v.module)) p.push('no module');
  else if (v.dir && !existsSync(join(v.dir, v.module))) p.push(`module ${v.module} is missing`);
  if (!/^create[A-Z]\w*$/.test(v.entry || '')) p.push(`entry '${v.entry}' is not create<Name>`);
  const pr = v.provenance || {};
  for (const k of ['repo', 'branch', 'commit', 'path']) if (!pr[k]) p.push(`provenance has no ${k}`);
  if (!/^[0-9a-f]{40}$/.test(pr.commit || '')) p.push('provenance.commit is not a full sha');
  if (!/^[0-9a-f]{64}$/.test(pr.sha256 || '')) p.push('provenance has no sha256 of the talk\'s file');
  for (const i of v.inputs || []) if (!i.name || !i.licence || !i.provenance) p.push(`input ${i.name}: name, licence and provenance`);
  if (!v.presets || !Object.keys(v.presets).length) p.push('no presets (the story\'s key moments)');
  for (const [k, m] of Object.entries(v.presets || {})) if (typeof m.t !== 'number' || !m.note) p.push(`preset ${k}: t and note`);
  if (!v.budget) p.push('no budget');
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
