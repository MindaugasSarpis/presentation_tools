// The style lint: the owner's steer of 15 Dec 2026 as rules. "Show the principle as a simplified,
// photorealistic schematic; no full environments or scenery; anything added for atmosphere comes out."
// (docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md §7.6). Node built-ins and lib/png.mjs only.
//
//   lintSpec(spec, { lock?, goldens?, grains? }) → [{ rule, level, part?, preset?, message, allowed?, why? }]
//
// spec     the scene as scene.yaml says it (parsed), or the compiler's expanded `scene`
// lock     scene.lock.json: { source, tiers: { "0": { total, parts: { <id>: { grains, sha256 } } }, … } }
// goldens  the unit's golden/ folder: <preset>.png, and an optional labels.json (below)
// grains   the compiled tier-0 grains ([{ id, look, set }]: compile.mjs compileScene(dir).grains[0]); context-bright
//          judges a part drawn in its grains' own colour and alpha from them
//
// Levels: `error` (the gate fails; lint.allow cannot silence it), `warning` (the gate warns, and a warning
// not allowed sends the unit to review), `skipped` (a rule that could not run, or a part it could not judge: what it
// needs is missing; the unit goes to review), `info` (said for the record; nothing follows from it).
//
// Rules:
//   role               error    a part's role is missing or not principle, context or label
//   scenery            error    a part's id or form names scenery (SCENERY, as a whole word or an _/- part)
//   allow              error    a lint.allow entry without a why, or one that names an error's rule
//   context-share      warning  context parts carry over 40 % of the tier-0 grains (from the lock)
//   context-bright     warning  a context part is brighter than the dimmest principle part. A part drawn in its
//                               grains' own colour and alpha (looks grains, tower: GRAIN_COLOURED) is judged from the
//                               compiled tier-0 grains: the mean over its grains of alpha × luma(colour), the
//                               statistic the whole part reads by (a few bright grains do not make a part bright; a
//                               part made of mixed colours, as a map's lines `{ per: color }`, counts each). A part
//                               whose look colours it in its shader (crisp, glow) is judged from the spec: alpha ×
//                               luma(color), a `colors` block by its brightest colour. A part that neither can judge
//                               is `skipped` (a review reason), never passed.
//                               A solid part (form: solid, Scienced's draft) has no grains and is not judged (an info),
//                               nor a gltf-builder part (the Scienced target's escape: a module writes its glTF).
//   part-count         warning  more than 12 parts
//   glare              warning  a preset's golden has over 6 % of its pixels at luma > 235 (a blown-out glow)
//   busy-behind-label  warning  the mean luma inside a label's box is over 70 (words over a busy picture)
//
// labels.json (in golden/, optional): the labels' pins in each golden's pixels, top-left origin:
//   { "<preset>": [{ "anchor": "lhc", "x": 812, "y": 300, "w"?: 160, "h"?: 40 }] }
// The box is w × h (default 160 × 40) centred on the pin.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { decodePng } from '../../png.mjs';
import { hexOf } from '../color.js';

export const ROLES = ['principle', 'context', 'label'];
export const SCENERY = ['sky', 'stars', 'starfield', 'nebula', 'fog', 'haze', 'terrain', 'landscape', 'cavern', 'room', 'building', 'tree', 'cloud', 'backdrop', 'environment'];
// whole names that hold a scenery word and are an instrument, not scenery
export const NOT_SCENERY = ['cloud chamber'];
export const LIMITS = { contextShare: 0.4, parts: 12, glareLuma: 235, glareShare: 0.06, labelLuma: 70, labelBox: [160, 40] };
const ERRORS = new Set(['role', 'scenery', 'allow']);

// the words of an id or a form: camelCase split, then on anything but letters and digits
export const wordsOf = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// the scenery word a name holds, or null: a word of SCENERY, or its plural (trees, clouds)
export function sceneryWord(name) {
  const words = wordsOf(name);
  let joined = ` ${words.join(' ')} `;
  for (const ok of NOT_SCENERY) while (joined.includes(` ${ok} `)) joined = joined.replace(` ${ok} `, ' ');
  for (const w of joined.split(' ').filter(Boolean)) {
    if (SCENERY.includes(w)) return w;
    if (w.endsWith('s') && SCENERY.includes(w.slice(0, -1))) return w.slice(0, -1);
  }
  return null;
}

// a `$name` reference to the spec's params, resolved; anything else as it is
const param = (spec, x) => (typeof x === 'string' && /^\$[A-Za-z_]\w*$/.test(x) ? spec.params?.[x.slice(1)] : x);

// a colour's luma (Rec. 709 weights on the sRGB values, 0..1, as lib/png.mjs reads a frame), or null when the
// lint cannot read it (a swatch name, an expression). A colour as the engine takes it (color.js hexOf: hex, an
// integer, a CSS name).
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export function lumaOf(color) {
  const hex = hexOf(color);
  if (!hex) return null;
  const h = parseInt(hex.slice(1), 16);
  return luma((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255);
}

// the looks that draw a grain in its own colour and alpha (the set's color and alpha): their parts are judged from
// the grains; the crisp and glow looks colour a grain in their shader from the part's `colors`
export const GRAIN_COLOURED = new Set(['grains', 'tower']);
// linear light (a GrainSet's colours, color.js) back to sRGB, 0..1
const srgb = (c) => { const x = Math.min(1, Math.max(0, c)); return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; };
// the mean over a grain set of alpha × luma(colour), or null for an empty set
export function grainBrightness(set) {
  if (!set?.count) return null;
  let s = 0;
  for (let i = 0; i < set.count; i++) s += set.alpha[i] * luma(srgb(set.color[3 * i]), srgb(set.color[3 * i + 1]), srgb(set.color[3 * i + 2]));
  return s / set.count;
}

// a part's brightness, alpha × luma(color), or { why } when it cannot be read
// A part's colour is its `color`, or, with a `colors` block ({ base, hot, lit }: the crisp and glow looks), the
// brightest of the block's colours (the brightest the part draws in: a node's core goes to `lit`).
export function brightnessOf(spec, part) {
  const alpha = param(spec, part.alpha ?? 1);
  let color = param(spec, part.color), l
  if (color == null && part.colors && typeof part.colors === 'object' && !Array.isArray(part.colors)) {
    const ls = Object.values(part.colors).map((c) => lumaOf(param(spec, c)))
    if (!ls.length || ls.some((x) => x == null)) return { why: `colors ${JSON.stringify(part.colors)} are not hex colours the lint reads` }
    color = part.colors; l = Math.max(...ls)
  }
  if (color == null) return { why: 'no color of its own (its form or input colours it)' };
  l ??= lumaOf(color);
  if (l == null) return { why: `color ${JSON.stringify(part.color)} is not a hex colour the lint reads` };
  if (typeof alpha !== 'number' || !(alpha >= 0)) return { why: `alpha ${JSON.stringify(part.alpha)} is not a number the lint reads` };
  return { value: alpha * l };
}

// the parts the lint judges: a recipe's entry (`use:` without a form) is expanded by the compiler first
const partsOf = (spec) => (Array.isArray(spec?.parts) ? spec.parts : []).filter((p) => p && typeof p === 'object' && !(p.use && !p.form));

// The mean luma inside a box of a decoded frame, the box clipped to the frame.
function boxLuma(img, x0, y0, w, h) {
  const xa = Math.max(0, Math.floor(x0)), ya = Math.max(0, Math.floor(y0));
  const xb = Math.min(img.w, Math.ceil(x0 + w)), yb = Math.min(img.h, Math.ceil(y0 + h));
  let s = 0, n = 0;
  for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) { s += img.l[y * img.w + x]; n++; }
  return n ? s / n : null;
}

// the share of a frame's pixels whose luma is over `level`
export function glareShare(img, level = LIMITS.glareLuma) {
  let n = 0;
  for (let i = 0; i < img.l.length; i++) if (img.l[i] > level) n++;
  return n / img.l.length;
}

export function lintSpec(spec, { lock = null, goldens = null, grains = null } = {}) {
  const out = [];
  const add = (rule, level, message, where = {}) => out.push({ rule, level, ...where, message });
  const parts = partsOf(spec);

  // ---- errors: role and scenery
  for (const p of parts) {
    const id = p.id ?? '(no id)';
    if (p.role == null) add('role', 'error', `part ${id} has no role (principle, context or label)`, { part: id });
    else if (!ROLES.includes(p.role)) add('role', 'error', `part ${id}: role '${p.role}' is not principle, context or label${p.role === 'atmosphere' ? ' (atmosphere comes out)' : ''}`, { part: id });
    for (const [what, name] of [['id', p.id], ['form', p.form]]) {
      const w = sceneryWord(name);
      if (w) add('scenery', 'error', `part ${id}: its ${what} '${name}' names scenery ('${w}'): show the principle, no environment`, { part: id });
    }
  }

  // ---- part-count
  if (parts.length > LIMITS.parts) add('part-count', 'warning', `${parts.length} parts, over ${LIMITS.parts}: a schematic shows few things`);

  // ---- context-share, from the lock's tier 0
  const t0 = lock?.tiers?.['0'] ?? lock?.tiers?.[0];
  if (!t0) add('context-share', 'skipped', 'no scene.lock.json tier 0: the grains per part are not known');
  else {
    const total = Number(t0.total) || Object.values(t0.parts || {}).reduce((s, x) => s + (Number(x.grains) || 0), 0);
    const ctx = parts.filter((p) => p.role === 'context').reduce((s, p) => s + (Number(t0.parts?.[p.id]?.grains) || 0), 0);
    const share = total ? ctx / total : 0;
    if (share > LIMITS.contextShare) add('context-share', 'warning', `context parts carry ${(share * 100).toFixed(1)} % of the tier-0 grains (${ctx} of ${total}), over ${LIMITS.contextShare * 100} %: what places the principle outweighs it`);
  }

  // ---- context-bright: from the tier-0 grains where the look draws them in their own colour, else from the spec
  // a solid part (form: solid) has no grains: Scienced paints it from its palette (a swatch and a finish), so the
  // brightness rule does not judge it; nor a gltf-builder (its module writes glTF: no grains either); each is said
  // once, for the record
  const solids = parts.filter((p) => p.form === 'solid'), modules = parts.filter((p) => p.form === 'gltf-builder');
  const grainy = parts.filter((p) => p.form !== 'solid' && p.form !== 'gltf-builder');
  if (solids.length) add('context-bright', 'info', `${solids.length} solid part(s) not judged: Scienced paints them from its palette (a swatch and a finish), they have no grains`);
  if (modules.length) add('context-bright', 'info', `${modules.length} gltf-builder part(s) not judged: a module writes their glTF (${modules.map((p) => `${p.id}: ${p.module}`).join(', ')}), they have no grains; the goldens show them`);
  const principle = grainy.filter((p) => p.role === 'principle'), context = grainy.filter((p) => p.role === 'context');
  const setOf = new Map((Array.isArray(grains) ? grains : []).map((g) => [g.id, g.set]));
  const bright = (p) => {
    if (GRAIN_COLOURED.has(p.look ?? 'grains') && setOf.has(p.id)) {
      const v = grainBrightness(setOf.get(p.id));
      return v == null ? { why: 'no grains at tier 0' } : { value: v, what: 'mean alpha × luma of its tier-0 grains' };
    }
    const b = brightnessOf(spec, p);
    if (b.why && GRAIN_COLOURED.has(p.look ?? 'grains') && !grains) b.why += ' (and no compiled grains to judge it by)';
    return b.why ? b : { ...b, what: 'alpha × luma of its colour' };
  };
  if (principle.length && context.length) {
    let dimmest = null, unjudged = 0;
    for (const p of principle) {
      const b = bright(p);
      if (b.why) { add('context-bright', 'skipped', `principle part ${p.id}: not judged, ${b.why}`, { part: p.id }); unjudged++; continue; }
      if (!dimmest || b.value < dimmest.value) dimmest = { id: p.id, ...b };
    }
    if (!dimmest) add('context-bright', 'skipped', 'no principle part could be judged: the context parts are not compared');
    else for (const p of context) {
      const b = bright(p);
      if (b.why) { add('context-bright', 'skipped', `context part ${p.id}: not judged, ${b.why}`, { part: p.id }); continue; }
      if (b.value > dimmest.value + 1e-9) add('context-bright', 'warning', `context part ${p.id} (${b.what} ${b.value.toFixed(3)}) is brighter than principle part ${dimmest.id} (${dimmest.what} ${dimmest.value.toFixed(3)})`, { part: p.id });
    }
    if (dimmest && unjudged) add('context-bright', 'info', `the dimmest principle part judged is ${dimmest.id}; ${unjudged} principle part(s) not judged could be dimmer`);
  }

  // ---- glare and busy-behind-label, from the goldens
  const pngs = goldens && existsSync(goldens) ? readdirSync(goldens).filter((f) => f.endsWith('.png')).sort() : [];
  if (!pngs.length) add('glare', 'skipped', `no golden frames${goldens ? ` in ${goldens}` : ''}: visuals shot and visuals golden first`);
  const frames = new Map();
  const frame = (preset) => {
    if (!frames.has(preset)) frames.set(preset, decodePng(readFileSync(join(goldens, `${preset}.png`))));
    return frames.get(preset);
  };
  for (const f of pngs) {
    const preset = basename(f, '.png');
    const share = glareShare(frame(preset));
    if (share > LIMITS.glareShare) add('glare', 'warning', `golden ${preset}: ${(share * 100).toFixed(1)} % of the pixels at luma > ${LIMITS.glareLuma}, over ${LIMITS.glareShare * 100} % (a blown-out glow)`, { preset });
  }
  const hasLabels = (Array.isArray(spec?.labels) && spec.labels.length > 0) || parts.some((p) => p.role === 'label');
  const sidecar = goldens ? join(goldens, 'labels.json') : null;
  if (hasLabels && !(sidecar && existsSync(sidecar))) add('busy-behind-label', 'skipped', `the spec has labels, but no golden/labels.json gives their boxes: the picture behind them is not judged`);
  else if (sidecar && existsSync(sidecar)) {
    let pins;
    try { pins = JSON.parse(readFileSync(sidecar, 'utf8')); } catch (e) { pins = null; add('busy-behind-label', 'skipped', `golden/labels.json is not JSON: ${e.message}`); }
    for (const [preset, list] of Object.entries(pins || {})) {
      if (!existsSync(join(goldens, `${preset}.png`))) { add('busy-behind-label', 'skipped', `golden/labels.json names preset ${preset}, which has no golden`, { preset }); continue; }
      const img = frame(preset);
      for (const pin of Array.isArray(list) ? list : []) {
        const [w, h] = [Number(pin.w) || LIMITS.labelBox[0], Number(pin.h) || LIMITS.labelBox[1]];
        const mean = boxLuma(img, Number(pin.x) - w / 2, Number(pin.y) - h / 2, w, h);
        if (mean == null) { add('busy-behind-label', 'info', `label ${pin.anchor ?? '?'} on ${preset}: its box is outside the frame`, { preset }); continue; }
        if (mean > LIMITS.labelLuma) add('busy-behind-label', 'warning', `golden ${preset}: mean luma ${mean.toFixed(1)} behind label ${pin.anchor ?? `at ${pin.x},${pin.y}`}, over ${LIMITS.labelLuma} (words over a busy picture)`, { preset, ...(pin.anchor ? { label: pin.anchor } : {}) });
      }
    }
  }

  // ---- lint.allow: a warning silenced with a stated reason; never an error
  const allow = Array.isArray(spec?.lint?.allow) ? spec.lint.allow : [];
  const valid = [];
  for (const a of allow) {
    const what = `lint.allow ${JSON.stringify({ rule: a?.rule, ...(a?.part ? { part: a.part } : {}), ...(a?.preset ? { preset: a.preset } : {}) })}`;
    if (!a || typeof a.rule !== 'string') { add('allow', 'error', `${what}: no rule`); continue; }
    if (ERRORS.has(a.rule)) { add('allow', 'error', `${what}: '${a.rule}' is an error, which no allow silences`); continue; }
    if (typeof a.why !== 'string' || !a.why.trim()) { add('allow', 'error', `${what}: no why (an exception states its reason)`); continue; }
    valid.push(a);
  }
  for (const f of out) {
    if (f.level !== 'warning') continue;
    const a = valid.find((x) => x.rule === f.rule && (x.part == null || x.part === f.part) && (x.preset == null || x.preset === f.preset));
    if (a) { f.allowed = true; f.why = a.why; }
  }
  return out;
}

// What the gate makes of the findings: fail on an error, warn on a warning not allowed.
export function lintStatus(findings) {
  if (findings.some((f) => f.level === 'error')) return 'fail';
  if (findings.some((f) => f.level === 'warning' && !f.allowed)) return 'warn';
  return 'pass';
}
