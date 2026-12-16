// A stand-in for lib/engine/compile.mjs in the gate's tests, with the interface the gate assumes:
//   compileScene(unitDir) → { scene, lock, visual }
//   compiledFiles(result) → { 'scene.json', 'scene.lock.json', 'visual.json': text } · writeCompiled(unitDir, result)
//   checkCompiled(unitDir, result?) → { ok, files: { name: 'same' | 'differs' | 'missing' } }
//   validateSpec(spec) → [problem, …]   the stand-in schema beside this file
//   lock = { source: sha256(scene.yaml), tiers: { "0".."3": { total, parts: { <id>: { grains, sha256 } } } } }
// A part's grains at a tier: count × min(1, budget / thin.ref) ^ thin.power, rounded; a label part has none.
// globalThis.__gateFlaky = true makes every compile differ (the determinism check's failing case).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import Ajv2020 from 'ajv/dist/2020.js';

const TIERS = [300000, 160000, 60000, 30000];
const sha = (x) => createHash('sha256').update(x).digest('hex');
let runs = 0;

export function compileScene(dir) {
  const bytes = readFileSync(join(dir, 'scene.yaml'));
  const scene = parse(bytes.toString('utf8'));
  const { ref = 300000, power = 0.5 } = scene.thin || {};
  const tiers = {};
  TIERS.forEach((b, t) => {
    const parts = {};
    for (const p of scene.parts || []) {
      const grains = p.role === 'label' ? 0 : Math.round((p.count || 0) * Math.min(1, b / ref) ** power) + (globalThis.__gateFlaky ? ++runs : 0);
      parts[p.id] = { grains, sha256: sha(`${p.id}:${t}:${grains}`) };
    }
    tiers[t] = { total: Object.values(parts).reduce((s, p) => s + p.grains, 0), parts };
  });
  const visual = { id: scene.id, version: scene.version, spec: 'scene.yaml', builders: [scene.type || scene.id], presets: scene.presets || {}, budget: scene.budget };
  return { scene, lock: { source: sha(bytes), tiers }, visual };
}

export const compiledFiles = (res) => ({ 'scene.json': JSON.stringify(res.scene, null, 2), 'scene.lock.json': JSON.stringify(res.lock, null, 2), 'visual.json': JSON.stringify(res.visual, null, 2) });
export function writeCompiled(dir, res) { for (const [f, text] of Object.entries(compiledFiles(res))) writeFileSync(join(dir, f), text); }
export function checkCompiled(dir, res = compileScene(dir)) {
  const files = {};
  for (const [f, text] of Object.entries(compiledFiles(res))) { const p = join(dir, f); files[f] = !existsSync(p) ? 'missing' : readFileSync(p, 'utf8') === text ? 'same' : 'differs'; }
  return { ok: Object.values(files).every((x) => x === 'same'), files, res };
}

const schema = new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(readFileSync(new URL('./scene.schema.json', import.meta.url), 'utf8')));
export const validateSpec = (spec) => (schema(spec) ? [] : schema.errors.map((e) => `${e.instancePath || '/'} ${e.message}`));
