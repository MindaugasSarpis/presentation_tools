#!/usr/bin/env node
// visuals: the library's verbs. Node built-ins only; the bakes run their own tools (Python,
// Blender, FreeCAD), the shots run the stage's slidev-stage-shots on the preview deck.
//
//   visuals list                      every visual: version, data cached, inputs present
//   visuals validate                  every visual.json whole (exit 1 if not)
//   visuals inputs ID                 fetch the public inputs into the inputs cache, check every sha256
//   visuals bake ID [--store] [--pin] bake into a temp dir and compare with visual.json's data pins;
//                                     --store puts the outputs into the data cache (the preview then
//                                     shows them), --pin writes their sha256 and size into visual.json
//                                     under this version's names (a new version: bump first)
//   visuals check ID                  bake twice; exit 0 only if both runs give the same bytes and
//                                     those match the pins
//   visuals preview [--tier N]        write preview/slides.md and preview/public/data/space.json:
//                                     a station per visual, a slide per camera preset
//   visuals shot [ID…] [--gl B] [--out DIR] [--dev] [--tier N] [--probe]
//                                     build the preview deck and photograph its slides (the stage's
//                                     shots, on the GPU when it is reached: --gl d3d12 here); the
//                                     frames land as DIR/<id>/<preset>.png (default preview/shots)
//   visuals golden ID [--from DIR]    take the last shots as the visual's golden/ (look at them first)
//   visuals diff [ID…] [--from DIR] [--max-mean N] [--max-share F]
//                                     compare the last shots with golden/: mean |Δluma| and the share
//                                     of pixels off by more than 24 levels; exit 1 over the limits
//   visuals new ID                    scaffold <id>/ (visual.json, CHANGELOG.md, builder.js, bake/, golden/)
//                                     and print the two lines index.js and package.json need
//   visuals publish ID                print the commands that upload this version's data to its
//                                     release (it never runs them: a release is the owner's call)
//
// Placeholders in a bake's cmd and env: {dir} the visual's folder, {in:NAME} an input's path,
// {indir} the folder holding every input by its plain name, {out:NAME} an output's path, and the
// tools {python} {blender} {freecadcmd} ($SLIDEV_VISUALS_PYTHON, _BLENDER, _FREECAD override them).
// A Blender or FreeCAD bake runs under flock /tmp/slidev-stage-shots.lock, the machine's render slot.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, copyFileSync, symlinkSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { loadVisuals, problems, ROOT } from '../lib/manifest.mjs';
import { cacheDir, cachedName, sha, store } from '../lib/data.mjs';
import { decodePng, lumaDiff } from '../lib/png.mjs';

const LOCK = '/tmp/slidev-stage-shots.lock';
const ENV_BIN = join(homedir(), 'micromamba', 'envs', 'outreach_talks', 'bin');
export const TOOLS = {
  python: process.env.SLIDEV_VISUALS_PYTHON || (existsSync(join(ENV_BIN, 'python')) ? join(ENV_BIN, 'python') : 'python3'),
  blender: process.env.SLIDEV_VISUALS_BLENDER || join(homedir(), '.cache', 'outreach_talks', 'blender', 'blender-4.5.14-linux-x64', 'blender'),
  freecadcmd: process.env.SLIDEV_VISUALS_FREECAD || join(homedir(), 'micromamba', 'envs', 'visuals-freecad', 'bin', 'freecadcmd'),
};
export const inputsDir = (env = process.env) => env.SLIDEV_VISUALS_INPUTS || join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'slidev-visuals', 'inputs');
const PREVIEW = join(ROOT, 'preview');
// The stage tools' GPU settings (SLIDEV_STAGE_GL, _MESA_D3D12, _CHROMIUM_ENV) from the talks' settings file,
// where bootstrap.sh --mesa-d3d12 writes them, unless the environment already sets them.
const SETTINGS = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'outreach_talks', 'env');
if (existsSync(SETTINGS)) for (const line of readFileSync(SETTINGS, 'utf8').split('\n')) {
  const m = line.match(/^\s*(?:export\s+)?(SLIDEV_STAGE_[A-Z0-9_]+)=(['"]?)(.*)\2\s*$/);
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[3];
}
const SPACING = 200;   // world units between the preview's stations

const argv = process.argv.slice(2);
const verb = argv[0];
const flag = (name) => argv.includes(name);
const opt = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
const positional = () => {
  const out = [];
  for (let i = 1; i < argv.length; i++) { if (argv[i].startsWith('--')) { if (!['--store', '--pin', '--dev', '--probe'].includes(argv[i])) i++; continue; } out.push(argv[i]); }
  return out;
};
process.stdout.on('error', (e) => { if (e.code !== 'EPIPE') throw e; });
const say = (s) => process.stdout.write(s + '\n');
const fail = (s, code = 1) => { process.stderr.write('visuals: ' + s + '\n'); process.exit(code); };

const visuals = loadVisuals();
const byId = (id) => visuals.find((v) => v.id === id) || fail(`no visual '${id}' (${visuals.map((v) => v.id).join(', ')})`, 2);
const fileSha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

// ---- inputs -------------------------------------------------------------------------------------

// The path of an input, or null with the reason.
export function inputPath(v, i, dir = inputsDir()) {
  if (i.path) return { path: join(v.dir, i.path) };
  const p = join(dir, i.name);
  if (!existsSync(p)) return { path: null, why: i.private ? `private: put it at ${p}` : `not fetched (visuals inputs ${v.id})` };
  if (i.sha256 && fileSha(p) !== i.sha256) return { path: null, why: `${p} does not match its sha256 ${i.sha256.slice(0, 12)}…` };
  return { path: p };
}

async function fetchInputs(v) {
  const dir = inputsDir(); mkdirSync(dir, { recursive: true });
  let ok = true;
  for (const i of v.inputs || []) {
    const have = inputPath(v, i, dir);
    if (have.path) { say(`  ok      ${i.name}`); continue; }
    if (!i.url) { say(`  MISSING ${i.name}: ${have.why}`); ok = false; continue; }
    say(`  fetch   ${i.name} ← ${i.url}`);
    const r = await fetch(i.url, { redirect: 'follow' });
    if (!r.ok) { say(`  FAILED  HTTP ${r.status}`); ok = false; continue; }
    const buf = Buffer.from(await r.arrayBuffer());
    if (i.unzip) {
      if (sha(buf) !== i.unzip.sha256) { say(`  FAILED  the archive's sha256 ${sha(buf).slice(0, 12)}… is not ${i.unzip.sha256.slice(0, 12)}…`); ok = false; continue; }
      const tmp = mkdtempSync(join(tmpdir(), 'visuals-zip-'));
      writeFileSync(join(tmp, 'a.zip'), buf);
      const u = spawnSync('unzip', ['-o', '-q', join(tmp, 'a.zip'), i.unzip.member, '-d', tmp], { stdio: 'inherit' });
      if (u.status !== 0) { say('  FAILED  unzip'); ok = false; continue; }
      copyFileSync(join(tmp, i.unzip.member), join(dir, i.name));
      rmSync(tmp, { recursive: true, force: true });
    } else writeFileSync(join(dir, i.name), buf);
    const got = inputPath(v, i, dir);
    if (!got.path) { say(`  FAILED  ${got.why}`); ok = false; } else say(`  ok      ${i.name}`);
  }
  return ok;
}

// ---- bake ---------------------------------------------------------------------------------------

// The data file name an output gets: bake.outputs maps output → name with {version}.
const dataName = (v, out) => (v.bake.outputs?.[out] || `${v.id}-{version}-${out}`).replace('{version}', v.version);

export function bakeOnce(v, { quiet = false } = {}) {
  if (!v.bake?.cmd?.length) throw new Error(`${v.id} is procedural: nothing to bake (${v.bake?.note || 'no bake.cmd'})`);
  const work = mkdtempSync(join(tmpdir(), `visuals-${v.id}-`));
  const indir = join(work, 'in'), outdir = join(work, 'out');
  mkdirSync(indir); mkdirSync(outdir);
  const missing = [];
  for (const i of v.inputs || []) {
    const have = inputPath(v, i);
    if (!have.path) { missing.push(`${i.name} (${have.why})`); continue; }
    symlinkSync(have.path, join(indir, i.name));
  }
  if (missing.length) throw new Error(`inputs missing for ${v.id}: ${missing.join('; ')}`);
  const sub = (s) => String(s)
    .replace(/\{dir\}/g, v.dir).replace(/\{indir\}/g, indir)
    .replace(/\{in:([^}]+)\}/g, (_, n) => join(indir, n)).replace(/\{out:([^}]+)\}/g, (_, n) => join(outdir, n))
    .replace(/\{(python|blender|freecadcmd)\}/g, (_, t) => TOOLS[t]);
  const cmd = v.bake.cmd.map(sub);
  const env = { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}`, PYTHONHASHSEED: '0' };
  for (const [k, val] of Object.entries(v.bake.env || {})) env[k] = sub(val);
  // the render slot for the heavy tools (Blender, FreeCAD); a plain Python bake runs at once
  const heavy = /\{(blender|freecadcmd)\}/.test(v.bake.cmd[0]);
  const r = spawnSync(heavy ? 'flock' : cmd[0], heavy ? [LOCK, ...cmd] : cmd.slice(1), { cwd: v.dir, env, stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`bake of ${v.id} exited ${r.status}${quiet ? ': ' + String(r.stderr || '').slice(-2000) : ''}`);
  for (const [out, inp] of Object.entries(v.bake.copy || {})) copyFileSync(join(indir, inp), join(outdir, out));
  const outputs = {};
  for (const f of readdirSync(outdir)) {
    const p = join(outdir, f);
    outputs[dataName(v, f)] = { path: p, sha256: fileSha(p), size: statSync(p).size };
  }
  return { work, outputs };
}

function compare(v, outputs) {
  let same = true;
  for (const [name, o] of Object.entries(outputs)) {
    const pin = v.data?.[name];
    const verdict = !pin ? 'NEW (not pinned)' : pin.sha256 === o.sha256 ? 'matches its pin' : `DIFFERS from its pin ${pin.sha256.slice(0, 12)}…`;
    if (!pin || pin.sha256 !== o.sha256) same = false;
    say(`  ${name}  ${o.size} B  ${o.sha256.slice(0, 16)}…  ${verdict}`);
  }
  for (const name of Object.keys(v.data || {})) if (!outputs[name]) { same = false; say(`  ${name}  pinned, but the bake did not write it`); }
  return same;
}

// ---- preview ------------------------------------------------------------------------------------

export function previewDeck(list = visuals, { tier = null } = {}) {
  const stations = [], slides = [], index = [];
  const plugins = new Set();
  const allSteps = {};
  for (const v of list) for (const k of Object.keys(v.steps || {})) allSteps[k] = 0;
  list.forEach((v, i) => {
    const x = i * SPACING;
    for (const p of v.plugins || []) plugins.add(p);
    const name = v.name || Object.keys(v.steps || {})[0] || v.id;
    const objects = [{ ...v.object, name, pos: v.object.pos || [0, 0, 0] }, ...(v.companions || []).map((c) => ({ pos: [0, 0, 0], ...c }))];
    const look = v.presets.look || Object.values(v.presets)[0];
    stations.push({ id: v.id, pos: [x, 0, 0], look: { target: [x + (look.at?.[0] || 0), look.at?.[1] || 0, look.at?.[2] || 0], dist: look.dist, yaw: look.yaw, pitch: look.pitch, sway: 0 }, objects });
    for (const [pid, p] of Object.entries(v.presets)) {
      const at = [x + (p.at?.[0] || 0), p.at?.[1] || 0, p.at?.[2] || 0];
      const space = { at, dist: p.dist, yaw: p.yaw, pitch: p.pitch, sway: 0, dim: 0, ambient: 0 };
      if (p.path) space.path = p.path.map(([t, k]) => [t, { at, dist: k.dist ?? p.dist, yaw: k.yaw ?? p.yaw, pitch: k.pitch ?? p.pitch }]);
      const steps = { ...allSteps, ...(v.steps || {}), ...(p.steps || {}) };
      slides.push({ space, steps, comment: `${v.id}@${v.version} · ${pid}: ${p.note || ''}` });
      index.push({ slide: slides.length, id: v.id, version: v.version, preset: pid });
    }
  });
  const head = [
    '---',
    '# Generated by `visuals preview` from every <id>/visual.json: do not edit by hand.',
    'theme: default',
    'colorSchema: dark',
    'routerMode: hash',
    'transition: fade',
    'aspectRatio: 16/9',
    'title: slidev-addon-visuals preview',
    'addons:',
    '  - slidev-addon-stage',
    '  - ./',
    'stage:',
    '  space: data/space.json',
    '  palette: blue',
    `  plugins: [${[...plugins].join(', ')}]`,
    '  motion: full',
    ...(tier != null ? [`  tier: ${tier}`] : []),
  ];
  const md = [];
  slides.forEach((s, i) => {
    const fm = [`space: ${JSON.stringify(s.space)}`, `steps: ${JSON.stringify(s.steps)}`];
    if (i === 0) md.push(...head, ...fm, '---', '', `<!-- ${s.comment} -->`, '');
    else md.push('---', ...fm, '---', '', `<!-- ${s.comment} -->`, '');
  });
  return { md: md.join('\n'), space: { hero: list[0]?.id, stations }, index };
}

function writePreview(list = visuals) {
  const { md, space, index } = previewDeck(list, { tier: opt('--tier', null) });
  mkdirSync(join(PREVIEW, 'public', 'data'), { recursive: true });
  writeFileSync(join(PREVIEW, 'slides.md'), md + '\n');
  writeFileSync(join(PREVIEW, 'public', 'data', 'space.json'), JSON.stringify(space, null, 2) + '\n');
  writeFileSync(join(PREVIEW, 'slides.json'), JSON.stringify(index, null, 2) + '\n');
  return index;
}

// ---- shots and goldens --------------------------------------------------------------------------

// Each visual is shot in a deck of its own (only its station): the world's seeded random numbers and its
// clock are shared by every form in a deck, so a visual's frames must not depend on which others are in it.
function shoot(ids, { gl, out, dev }) {
  const list = visuals.filter((v) => !ids.length || ids.includes(v.id));
  if (!list.length) fail('no visual ' + ids.join(', '), 2);
  const stageBin = join(ROOT, 'node_modules', 'slidev-addon-stage', 'bin', 'shots.mjs');
  const env = { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}` };
  const outDir = out || join(PREVIEW, 'shots');
  const done = [], report = [];
  let failed = 0;
  try {
    for (const v of list) {
      const want = writePreview([v]);
      const raw = mkdtempSync(join(tmpdir(), 'visuals-shots-'));
      let args;
      if (dev) args = [stageBin, '--dev', join(PREVIEW, 'slides.md'), raw];
      else {
        const dist = join(PREVIEW, 'dist');
        const b = spawnSync('flock', [LOCK, join(ROOT, 'node_modules', '.bin', 'slidev'), 'build', join(PREVIEW, 'slides.md'), '--out', dist, '--base', '/'], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit'] });
        if (b.status !== 0) fail(`the preview build of ${v.id} failed`);
        args = [stageBin, dist, raw];
      }
      args.push('--slides', want.map((e) => e.slide).join(','), '--no-halo');
      if (flag('--probe')) args.push('--probe');
      if (gl) args.push('--gl', gl);
      const r = spawnSync('node', args, { cwd: ROOT, env, stdio: ['ignore', 'inherit', 'inherit'] });
      if (r.status !== 0 && r.status !== 3) { failed++; say(`  ${v.id}: slidev-stage-shots exited ${r.status}`); }
      const ndjson = join(raw, 'shots.ndjson');
      const lines = (existsSync(ndjson) ? readFileSync(ndjson, 'utf8') : '').split('\n').filter((l) => l.startsWith('{'));
      const mine = [];
      for (const l of lines) { try { mine.push({ visual: v.id, ...JSON.parse(l) }); } catch { /* not a frame line */ } }
      report.push(...mine);
      const pngs = readdirSync(raw).filter((f) => f.endsWith('.png') && f !== 'sheet.png');
      for (const e of want) {
        const n = String(e.slide).padStart(2, '0');
        const f = pngs.find((p) => p === `${n}.png`) || pngs.find((p) => p.startsWith(n));
        if (!f) { say(`  ${e.id}/${e.preset}: no frame (slide ${e.slide})`); failed++; continue; }
        mkdirSync(join(outDir, e.id), { recursive: true });
        copyFileSync(join(raw, f), join(outDir, e.id, `${e.preset}.png`));
        const frame = mine.find((x) => x.slide === e.slide && !x.fatal) || mine.find((x) => x.renderer) || {};
        done.push({ ...e, file: `${e.id}/${e.preset}.png`, renderer: frame.renderer || null, backend: frame.backend || null, settled: frame.settled ?? null, probe: frame.probe ?? null });
        say(`  ${e.id}/${e.preset}.png`);
      }
      rmSync(raw, { recursive: true, force: true });
    }
  } finally { writePreview(); }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'shots.json'), JSON.stringify({ when: new Date().toISOString(), gl: gl || 'auto', frames: done, report }, null, 2) + '\n');
  if (failed) fail(`${failed} problem(s); see above`);
  return { outDir, done };
}

function golden(id, from) {
  const v = byId(id);
  const src = join(from, id);
  if (!existsSync(src)) fail(`no shots of ${id} in ${from}: visuals shot ${id} first`);
  const meta = JSON.parse(readFileSync(join(from, 'shots.json'), 'utf8'));
  const gdir = join(v.dir, 'golden'); mkdirSync(gdir, { recursive: true });
  const frames = {};
  for (const f of readdirSync(src).filter((f) => f.endsWith('.png'))) {
    copyFileSync(join(src, f), join(gdir, f));
    const fr = meta.frames.find((x) => x.file === `${id}/${f}`) || {};
    frames[f] = { sha256: fileSha(join(gdir, f)), renderer: fr.renderer, backend: fr.backend };
  }
  writeFileSync(join(gdir, 'golden.json'), JSON.stringify({ id, version: v.version, when: meta.when, gl: meta.gl, frames }, null, 2) + '\n');
  say(`golden of ${id}@${v.version}: ${Object.keys(frames).length} frames in ${gdir}`);
}

function diff(ids, from, maxMean, maxShare) {
  let bad = 0;
  for (const v of visuals.filter((v) => !ids.length || ids.includes(v.id))) {
    const gdir = join(v.dir, 'golden');
    if (!existsSync(join(gdir, 'golden.json'))) { say(`${v.id}: no golden`); continue; }
    for (const f of readdirSync(gdir).filter((f) => f.endsWith('.png'))) {
      const now = join(from, v.id, f);
      if (!existsSync(now)) { say(`${v.id}/${f}: no new shot`); bad++; continue; }
      const d = lumaDiff(decodePng(readFileSync(join(gdir, f))), decodePng(readFileSync(now)));
      const over = d.mean > maxMean || d.share > maxShare;
      if (over) bad++;
      say(`${v.id}/${f}: mean |Δluma| ${d.mean.toFixed(2)}, ${(d.share * 100).toFixed(2)} % of pixels off by > 24 ${over ? '  OVER' : '  ok'}`);
    }
  }
  return bad;
}

// ---- main ---------------------------------------------------------------------------------------

const MAIN = !!process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname);
if (MAIN) {
  if (!verb || verb === '--help' || verb === 'help') { say(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 32).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(verb ? 0 : 2); }
  if (verb === 'list') {
    for (const v of visuals) {
      const data = Object.entries(v.data || {}).map(([f, m]) => `${f}${existsSync(join(cacheDir(), cachedName(f, m.sha256))) ? '' : ' (not cached)'}`);
      const ins = (v.inputs || []).map((i) => `${i.name}${inputPath(v, i).path ? '' : ' (missing)'}`);
      say(`${v.id}@${v.version}  builders: ${v.builders.join(', ')}\n  data: ${data.join(', ')}\n  inputs: ${ins.join(', ')}`);
    }
  } else if (verb === 'validate') {
    let n = 0;
    for (const v of visuals) { const p = problems(v); n += p.length; say(`${v.id}@${v.version}: ${p.length ? p.join('; ') : 'ok'}`); }
    process.exit(n ? 1 : 0);
  } else if (verb === 'inputs') {
    const [id] = positional(); if (!id) fail('visuals inputs ID', 2);
    process.exit((await fetchInputs(byId(id))) ? 0 : 1);
  } else if (verb === 'bake') {
    const [id] = positional(); if (!id) fail('visuals bake ID', 2);
    const v = byId(id);
    let res;
    try { res = bakeOnce(v); } catch (e) { fail(e.message); }
    const same = compare(v, res.outputs);
    if (flag('--store')) for (const [name, o] of Object.entries(res.outputs)) say(`  stored ${store(name, readFileSync(o.path))}`);
    if (flag('--pin')) {
      const f = join(v.dir, 'visual.json');
      const j = JSON.parse(readFileSync(f, 'utf8'));
      j.data = {};
      for (const [name, o] of Object.entries(res.outputs)) j.data[name] = { release: 'visuals-data', size: o.size, sha256: o.sha256, from: `visuals bake ${id}, ${new Date().toISOString().slice(0, 10)}` };
      writeFileSync(f, JSON.stringify(j, null, 2) + '\n');
      say(`  pinned in ${f}: look at the object's src names too`);
    }
    rmSync(res.work, { recursive: true, force: true });
    process.exit(same || flag('--pin') ? 0 : 1);
  } else if (verb === 'check') {
    const [id] = positional(); if (!id) fail('visuals check ID', 2);
    const v = byId(id);
    if (!v.bake?.cmd?.length) { say(`${id}@${v.version}: procedural, nothing to bake (its shots are its check: visuals shot ${id} && visuals diff ${id})`); process.exit(0); }
    let a, b;
    try { a = bakeOnce(v, { quiet: true }); b = bakeOnce(v, { quiet: true }); } catch (e) { fail(e.message); }
    let ok = true;
    for (const [name, o] of Object.entries(a.outputs)) {
      const twice = b.outputs[name]?.sha256 === o.sha256;
      if (!twice) ok = false;
      say(`  ${name}: run 1 ${o.sha256.slice(0, 16)}…, run 2 ${(b.outputs[name]?.sha256 || 'missing').slice(0, 16)}…  ${twice ? 'same' : 'NOT THE SAME'}`);
    }
    if (!compare(v, a.outputs)) ok = false;
    rmSync(a.work, { recursive: true, force: true }); rmSync(b.work, { recursive: true, force: true });
    say(ok ? `${id}@${v.version}: reproducible, and matches its pins` : `${id}@${v.version}: NOT reproducible or not as pinned`);
    process.exit(ok ? 0 : 1);
  } else if (verb === 'preview') {
    const index = writePreview();
    say(`preview: ${index.length} slides, ${visuals.length} stations → ${PREVIEW}/slides.md`);
    for (const e of index) say(`  ${String(e.slide).padStart(2)}  ${e.id}@${e.version} ${e.preset}`);
  } else if (verb === 'shot') {
    shoot(positional(), { gl: opt('--gl', process.env.SLIDEV_STAGE_GL), out: opt('--out'), dev: flag('--dev') });
  } else if (verb === 'golden') {
    const [id] = positional(); if (!id) fail('visuals golden ID', 2);
    golden(id, opt('--from', join(PREVIEW, 'shots')));
  } else if (verb === 'diff') {
    process.exit(diff(positional(), opt('--from', join(PREVIEW, 'shots')), Number(opt('--max-mean', 3)), Number(opt('--max-share', 0.02))) ? 1 : 0);
  } else if (verb === 'new') {
    const [id] = positional(); if (!id || !/^[a-z][a-z0-9-]*$/.test(id)) fail('visuals new ID (kebab-case)', 2);
    const dir = join(ROOT, id);
    if (existsSync(dir)) fail(`${dir} exists`);
    for (const d of ['bake', 'input', 'golden']) mkdirSync(join(dir, d), { recursive: true });
    writeFileSync(join(dir, 'visual.json'), JSON.stringify({
      id, version: '0.1.0', title: 'TODO: what it shows, in one line', builders: [id],
      licence: 'TODO: of the data and its inputs', credit: 'TODO: the small print a deck carries',
      inputs: [], bake: { cmd: ['{python}', '{dir}/bake/bake.py', '{indir}', '{out:data.bin}'], outputs: { 'data.bin': `${id}-{version}.bin` }, tools: {}, seed: 7 },
      data: {}, object: { type: id }, steps: { [id]: 1 }, name: id,
      presets: { look: { at: [0, 0, 0], dist: 12, yaw: 0, pitch: 8, note: 'the station look' } },
      budget: { grains: 0, drawCalls: 1, frameMs: 4, notes: '' }, usedBy: [],
    }, null, 2) + '\n');
    writeFileSync(join(dir, 'CHANGELOG.md'), `# ${id}\n\n## 0.1.0\n\n- First version.\n`);
    writeFileSync(join(dir, 'builder.js'), `// ${id}: TODO what it shows.\n//   { type: ${id}, name, pos, … }\n// Steps: 0 hidden; 1 shown.\nimport { Group } from 'three'\nimport { stepper } from 'slidev-addon-stage'\nimport meta from './visual.json'\n\nexport const VERSION = meta.version\nconst { type: _type, ...DEFAULTS } = meta.object\n\nfunction build(o, ctx) {\n  o = { ...DEFAULTS, ...o }\n  const group = new Group()\n  group.position.set(...(o.pos || [0, 0, 0]))\n  const s = stepper(o.name || '${id}')\n  return { group, update(t) { group.visible = s.step > 0 }, dispose() { s.off() } }\n}\n\nexport function install(registerBuilder) {\n  registerBuilder('${id}', build, { fields: ['pos', 'name'] })\n}\n`);
    const camel = id.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
    say(`scaffolded ${dir}. Add to index.js:\n  import { install as ${camel}, VERSION as ${camel}Version } from './${id}/builder.js'\n  '${id}': { install: ${camel}, version: ${camel}Version },\nand to package.json's exports: "./${id}": "./${id}/builder.js"`);
  } else if (verb === 'publish') {
    const [id] = positional(); if (!id) fail('visuals publish ID', 2);
    const v = byId(id);
    say(`# ${id}@${v.version}: upload its data (needs Home's grant; never replaces a published asset)`);
    const rel = [...new Set(Object.values(v.data).map((m) => m.release))];
    for (const r of rel) say(`gh release view ${r} --repo MindaugasSarpis/slidev-videos >/dev/null 2>&1 || gh release create ${r} --repo MindaugasSarpis/slidev-videos --title ${r} --notes 'Data of slidev-addon-visuals (packages/visuals); each file pinned by sha256 in its visual.json. Assets are never replaced: a new bake is a new version and a new file name.'`);
    for (const [f, m] of Object.entries(v.data)) {
      const p = join(cacheDir(), cachedName(f, m.sha256));
      say(existsSync(p) ? `ln -sf ${p} /tmp/${f} && gh release upload ${m.release} /tmp/${f} --repo MindaugasSarpis/slidev-videos   # no --clobber` : `# ${f}: not in the cache; visuals bake ${id} --store first`);
    }
  } else fail(`unknown verb '${verb}'; visuals --help`, 2);
}
