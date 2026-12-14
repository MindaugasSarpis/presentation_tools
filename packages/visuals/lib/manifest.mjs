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
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

export function loadVisuals(root = ROOT) {
  const out = [];
  for (const d of readdirSync(root, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const f = join(root, d.name, 'visual.json');
    if (!existsSync(f)) continue;
    const v = JSON.parse(readFileSync(f, 'utf8'));
    v.dir = join(root, d.name);
    out.push(v);
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

// What is wrong with one manifest: a list of sentences, empty when it is whole.
// A unit's kind: `builder` (the default: a stage builder with data, presets on its station), `scienced` (an
// explainer built for Scienced from a source in the unit, its build pinned in `build.outputs`, its publications
// in `scienced`).
export const kindOf = (v) => v.kind || 'builder';
export const isBuilder = (v) => kindOf(v) === 'builder';

export function problems(v) {
  const p = [];
  const kind = kindOf(v);
  if (!/^[a-z][a-z0-9-]*$/.test(v.id || '')) p.push(`id '${v.id}' is not kebab-case`);
  if (v.dir && !v.dir.endsWith('/' + v.id)) p.push(`folder ${v.dir} is not named after id ${v.id}`);
  if (!SEMVER.test(v.version || '')) p.push(`version '${v.version}' is not semver`);
  if (!v.licence) p.push('no licence');
  if (kind === 'builder' && (!Array.isArray(v.builders) || !v.builders.length)) p.push('no builders');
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
  if (kind === 'builder' && !v.object?.type) p.push('no object (the space.json object the preview and talks start from)');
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
