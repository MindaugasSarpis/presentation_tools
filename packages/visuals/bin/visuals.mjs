#!/usr/bin/env node
// visuals: the library's verbs. Node built-ins only; the bakes run their own tools (Python,
// Blender, FreeCAD), the shots run the stage's slidev-stage-shots on the preview deck.
//
//   visuals list                      every visual: version, data cached, inputs present; every scene core
//   visuals types                     every builder type, comma-separated, for a talk's stage:check --types
//   visuals pose ID PRESET [--origin x,y,z]
//                                     a camera preset as a slide's `space:` (and `steps:`), in the deck's world:
//                                     --origin is the station's pos; every path key gets its own `at`
//   visuals validate                  every visual.json whole (exit 1 if not)
//   visuals inputs ID                 fetch the public inputs into the inputs cache, check every sha256
//   visuals bake ID [--store] [--pin] bake into a temp dir and compare with visual.json's data pins;
//                                     --store puts the outputs into the data cache (the preview then
//                                     shows them), --pin writes their sha256 and size into visual.json
//                                     under this version's names (a new version: bump first)
//   visuals check ID                  bake twice; exit 0 only if both runs give the same bytes and
//                                     those match the pins. A scene core: shoot it twice; exit 0 only if
//                                     the two runs give the same pixels and match its golden/. First, for
//                                     every unit, the shader lint (lib/shader-lint.mjs): a pow(x, …) in its
//                                     own .js, .mjs or shader files whose x is not wrapped in max(…, 0.0),
//                                     abs(…) or clamp(…) fails the check (pow of a negative base is undefined)
//   visuals check --shaders [ID…]     the shader lint alone (no bake, no shots); every unit with no ID
//   visuals preview [--tier N]        write preview/slides.md and preview/public/data/space.json:
//                                     a station per visual, a slide per camera preset
//   visuals shot [ID…] [--gl B] [--out DIR] [--dev] [--tier N] [--probe] [--words]
//                                     build the preview deck and photograph its slides (the stage's
//                                     shots, on the GPU when it is reached: --gl d3d12 here); the
//                                     frames land as DIR/<id>/<preset>.png (default preview/shots).
//                                     A spec unit with labels: its words are laid out on each slide but
//                                     not drawn (<VisualLabels measure>), and their boxes in each frame go
//                                     to DIR/<id>/labels.json and <id>/golden/labels.json (the gate's lint);
//                                     --words draws them, to look at the words over the picture (give it
//                                     an --out of its own: such frames are not the goldens')
//                                     A scene core (kind core) is mounted alone in a page and driven
//                                     frame by frame to each preset on a seeded clock (lib/core/);
//                                     --probe times its frames before each preset (shots.json `ms`)
//   visuals clip [ID…] [--seconds N] [--fps 30] [--out DIR] [--gl B]
//                                     a scene core's story as DIR/<id>.mp4 (default preview/clips), from the
//                                     same page and seeded clock as its shots: 4 s past its last preset
//                                     unless --seconds says; no ids: every core
//   visuals golden ID [--from DIR]    take the last shots as the visual's golden/ (look at them first);
//                                     built, on d3d12, unless --any-renderer
//   visuals diff [ID…] [--from DIR] [--max-mean N] [--max-share F]
//                                     compare the last shots with golden/: mean |Δluma| and the share
//                                     of pixels off by more than 24 levels; exit 1 over the limits
//   visuals gate ID [--no-render] [--reviewed --by ROLE --why TEXT] [--calibrate]
//                                     a spec unit's checks (schema, compile, budget, probe, golden, lint) into
//                                     <id>/gate.json, a table, exit 1 on a failure; --no-render skips the probe and
//                                     the golden; --reviewed records that the review of what changed since the last
//                                     reviewed commit was done, by whom (a role) and why; --calibrate writes
//                                     budget.frameMs.proxy from llvmpipe's frame times (README, "The gate")
//   visuals new ID                    scaffold <id>/ (visual.json, CHANGELOG.md, builder.js, bake/, golden/)
//                                     and print the two lines index.js and package.json need
//   visuals export scienced ID [--route points|instanced] [--theme dark|light] [--out DIR] [--presets a,b] [--max-grains N]
//                                     [--mobile-grains N] [--slug S] [--no-focus]: the visual as a Scienced explainer folder
//                                     (explainer.json, scene.glb, scene-contract.json, share.jpg, fallback/);
//                                     deterministic: --pin records scene.glb's sha256, --check compares
//                                     (docs/visuals/scienced-export.md); a spec unit (scene.yaml with scienced in its targets)
//                                     goes through the engine's Scienced target (lib/engine/targets/scienced.mjs), its pin
//                                     into scene.yaml's scienced.sha256; a whole draft (scienced.compile: draft, a kind
//                                     scienced unit) writes Scienced's explainer.json and scene.glb, and the bare layout
//                                     (scienced.layout: bare) explainer.json, scene.glb and its module's stats.json,
//                                     --check against the build's pins (scene.yaml visual.build.outputs)
//   visuals catalogue [list | search WORDS | show ID | build [--fetch curated|all] [--no-fetch]]
//                                     what exists, before building anything: units, shots, sounds, the talks' clips
//                                     and the curated finales and sounds (catalogue/accepted.yaml); build writes
//                                     catalogue/index.json and index.html with a preview per entry (README, "Catalogue")
//   visuals compile ID… | --all [--check]
//                                     a scene spec (<id>/scene.yaml, lib/engine/) → scene.json, scene.lock.json and a
//                                     generated visual.json; --check writes nothing and exits 1 if the committed files
//                                     are not what a fresh compile gives. A shot (shots/<id>/shot.yaml, lib/shot/) →
//                                     shots/<id>/shot.json (events in world and output time, their frames, the warp,
//                                     the camera's keys, the steps, the cues) and warp.png; --all takes the shots too
//   visuals render SHOT [--out DIR] [--tier N] [--fps 50] [--size 1920x1080] [--gl B] [--audio-only] [--no-compare] [--keep]
//                                     the shot's deck recorded by the installed stage's slidev-stage-record, its sound
//                                     mixed from cues bound to its events: DIR/<shot>.mp4, .m4a, .deck.m4a,
//                                     .events.json, .sheet.png, .report.json (default shots/<shot>/render/); in the
//                                     render slot. --audio-only: no picture, the events as scheduled
//   visuals sound [ID…] [--fetch]     the shots' sounds (sounds/<id>/sound.yaml): make the synthesised ones into the
//                                     sounds cache and check every one against its pin; --fetch takes a file sound
//                                     from its url into the inputs cache
//   visuals publish ID                print the commands that upload this version's data to its
//                                     release (it never runs them: a release is the owner's call)
//
// Units outside the package: --root DIR (or $SLIDEV_VISUALS_ROOT) is the folder whose sub-folders are the units
// (each with its visual.json or scene.yaml), as the package's own are; the verbs then see that folder's units only,
// write shots under DIR/.visuals/ and keep the package for the code. Scienced explainers and spec units work there;
// the stage builders and the shots of a talk stay in the package (their preview deck has to be in it).
//
//   visuals explainer new ID          a Scienced explainer from the template (lib/scienced/template/): scene.yaml,
//                                     world.mjs on lib/scienced/kit.mjs, facts.md, CHANGELOG.md and a test
//   visuals explainer pin ID          build it and write the build's sha256 and size into scene.yaml (visual.build.outputs),
//                                     then compile; refuses a name already pinned to other bytes (bump the version)
//   visuals explainer gate ID [--no-render] [--long]
//                                     every check of one explainer, one line a fault (lib/scienced/gate-short.mjs):
//                                     manifest, files, the build twice = its pins, size, Scienced's checks, the spec gate
//                                     (golden unless --no-render), the unit's test (unless --no-test)
//   visuals explainer publish ID --visibility private|public [--share FILE] [--build DIR] [--send]
//                                     a dry run unless --send: what would go to Scienced's upload API
//                                     (lib/scienced/publish.mjs; the token from ~/.config/scienced/token)
//
// Placeholders in a bake's cmd and env: {visuals} this package's folder, {dir} the visual's folder, {in:NAME} an input's path,
// {indir} the folder holding every input by its plain name, {out:NAME} an output's path, and the
// tools {python} {blender} {freecadcmd} ($SLIDEV_VISUALS_PYTHON, _BLENDER, _FREECAD override them).
// Scene cores (`kind: "core"`, lib/core/) have no builder, data or bake: shot, golden, diff, check, list and
// validate take them; the stage's verbs (types, preview, pose, inputs, bake, export, publish) do not.
//
// A shot run, and a Blender or FreeCAD bake, hold flock /tmp/slidev-stage-shots.lock (the machine's render
// slot) once for the whole run; under a parent that already holds it they take nothing.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, copyFileSync, symlinkSync, readdirSync, rmSync, statSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { homedir, tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { loadVisuals, problems, ROOT, isStage, kindOf, unitsRoot } from '../lib/manifest.mjs';
import { cacheDir, cachedName, sha, store } from '../lib/data.mjs';
import { decodePng, lumaDiff, pixelDelta } from '../lib/png.mjs';
import { poseOf } from '../lib/pose.mjs';
import { ensure } from '../lib/data.mjs';
import { resolve as resolveScene } from '../lib/engine/scene.js';
import { labelsOf, labelBoxes, hasLabels } from '../lib/engine/labels.js';
import { lintUnitShaders, describe as describePow } from '../lib/shader-lint.mjs';

const LOCK = '/tmp/slidev-stage-shots.lock';
// --root is taken out of the arguments here and handed to every child (the gate's shots run `visuals` again)
{
  const i = process.argv.findIndex((a) => a === '--root' || a.startsWith('--root='));
  if (i >= 0) {
    const val = process.argv[i].includes('=') ? process.argv[i].slice(7) : process.argv[i + 1];
    if (!val || val.startsWith('--')) { process.stderr.write('visuals: --root takes a folder\n'); process.exit(2); }
    process.env.SLIDEV_VISUALS_ROOT = resolve(val);
    process.argv.splice(i, process.argv[i].includes('=') ? 1 : 2);
  }
}
export const UNITS = unitsRoot();
const OUTSIDE = UNITS !== ROOT;
const ENV_BIN = join(homedir(), 'micromamba', 'envs', 'outreach_talks', 'bin');
export const TOOLS = {
  python: process.env.SLIDEV_VISUALS_PYTHON || (existsSync(join(ENV_BIN, 'python')) ? join(ENV_BIN, 'python') : 'python3'),
  blender: process.env.SLIDEV_VISUALS_BLENDER || join(homedir(), '.cache', 'outreach_talks', 'blender', 'blender-4.5.14-linux-x64', 'blender'),
  freecadcmd: process.env.SLIDEV_VISUALS_FREECAD || join(homedir(), 'micromamba', 'envs', 'visuals-freecad', 'bin', 'freecadcmd'),
};
export const inputsDir = (env = process.env) => env.SLIDEV_VISUALS_INPUTS || join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'slidev-visuals', 'inputs');
const PREVIEW = OUTSIDE ? join(UNITS, '.visuals', 'preview') : join(ROOT, 'preview');
// The stage tools' GPU settings (SLIDEV_STAGE_GL, _MESA_D3D12, _CHROMIUM_ENV) from the talks' settings file,
// where bootstrap.sh --mesa-d3d12 writes them, unless the environment already sets them.
const SETTINGS = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'outreach_talks', 'env');
if (existsSync(SETTINGS)) for (const line of readFileSync(SETTINGS, 'utf8').split('\n')) {
  const m = line.match(/^\s*(?:export\s+)?(SLIDEV_STAGE_[A-Z0-9_]+)=(['"]?)(.*)\2\s*$/);
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[3];
}
const SPACING = 200;   // world units between the preview's stations

// Arguments: `--name value` or `--name=value`; the flags below take no value; a bare `--` (pnpm
// forwards one to scripts) is dropped.
const FLAGS = new Set(['--store', '--pin', '--dev', '--probe', '--words', '--any-renderer', '--check', '--no-focus', '--all', '--no-render', '--reviewed', '--calibrate', '--audio-only', '--no-compare', '--keep', '--fetch', '--shaders', '--send', '--again', '--no-test', '--long']);
const argv = [];
for (const a of process.argv.slice(2)) {
  if (a === '--') continue;
  const m = a.match(/^(--[\w-]+)=(.*)$/);
  if (m) argv.push(m[1], m[2]); else argv.push(a);
}
const verb = argv[0];
const flag = (name) => argv.includes(name);
const opt = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 && i + 1 < argv.length && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt; };
const positional = () => {
  const out = [];
  for (let i = 1; i < argv.length; i++) { if (argv[i].startsWith('--')) { if (!FLAGS.has(argv[i])) i++; continue; } out.push(argv[i]); }
  return out;
};
process.stdout.on('error', (e) => { if (e.code !== 'EPIPE') throw e; });
const say = (s) => process.stdout.write(s + '\n');
const fail = (s, code = 1) => { process.stderr.write('visuals: ' + s + '\n'); process.exit(code); };
class Stop extends Error {}   // thrown inside a try whose finally must still run; main() turns it into exit 1

// ---- the render slot ----------------------------------------------------------------------------
// One machine-wide lock (the stage tools' /tmp/slidev-stage-shots.lock) for a whole bake or shot run,
// taken once: if this process or an ancestor already holds it (`flock <lock> visuals …`, `pnpm talk
// render -- …`), nothing is taken again; else the run re-executes itself under flock. The children
// (slidev-stage-shots) see SLIDEV_STAGE_SHOTS_LOCKED and do not wait on it either.
const onPath = (b) => (process.env.PATH || '').split(':').some((d) => d && existsSync(join(d, b)));
function lockHeldByAncestor(lock) {
  let ino; try { ino = statSync(lock).ino; } catch { return false; }
  let locks; try { locks = readFileSync('/proc/locks', 'utf8'); } catch { return false; }
  const holders = new Set();
  for (const line of locks.split('\n')) {
    const m = line.match(/^\d+:\s+FLOCK\s+\S+\s+\S+\s+(\d+)\s+[0-9a-f]+:[0-9a-f]+:(\d+)/i);
    if (m && Number(m[2]) === ino) holders.add(Number(m[1]));
  }
  for (let pid = process.pid, n = 0; pid > 1 && n < 64; n++) {
    if (holders.has(pid)) return true;
    try { pid = Number(readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /s, '').split(' ')[1]); } catch { return false; }
  }
  return false;
}
function underLock() {
  if (process.env.SLIDEV_STAGE_SHOTS_LOCKED === LOCK || lockHeldByAncestor(LOCK)) { process.env.SLIDEV_STAGE_SHOTS_LOCKED = LOCK; return; }
  if (!onPath('flock')) { process.stderr.write('visuals: note: no flock(1) on PATH; running without the shared render slot\n'); return; }
  if (spawnSync('flock', ['-n', LOCK, 'true']).status !== 0) process.stderr.write(`visuals: waiting for ${LOCK} (another render holds it)\n`);
  const r = spawnSync('flock', [LOCK, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SLIDEV_STAGE_SHOTS_LOCKED: LOCK } });
  process.exit(r.status ?? 1);
}

const visuals = loadVisuals(UNITS);                     // the stage visuals (builders)
const cores = loadVisuals(UNITS, { kind: 'core' });     // the scene cores
const sciUnits = loadVisuals(UNITS, { kind: 'scienced' }); // the Scienced explainers
const everything = [...visuals, ...cores, ...sciUnits].sort((a, b) => a.id.localeCompare(b.id));
const byId = (id) => everything.find((v) => v.id === id) || fail(`no visual '${id}' in ${UNITS} (${everything.map((v) => v.id).join(', ') || 'none'})`, 2);
const isCore = (v) => v.kind === 'core';
// a verb for the units that are baked (stage visuals and Scienced explainers), not for a scene core
const notCore = (v, verb) => { if (isCore(v)) fail(`${v.id} is a scene core: \`visuals ${verb}\` is for the units that are baked (a core has no bake)`, 2); return v; };
const stageOnly = (v, verb) => { if (kindOf(v) === 'scienced') fail(`${v.id} is a Scienced explainer: \`visuals ${verb}\` is for the stage visuals`, 2); if (isCore(v)) fail(`${v.id} is a scene core: \`visuals ${verb}\` is for the stage visuals (a core has no builder, data or camera poses)`, 2); return v; };
const fileSha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
// the stage units by id, as a shot names them (lib/shot/plan.mjs takes them as data)
const unitManifests = () => Object.fromEntries(visuals.map((v) => [v.id, v]));
const soundList = async () => (await import('../lib/shot/sounds.mjs')).loadSounds(ROOT);

// ---- inputs -------------------------------------------------------------------------------------

// The path of an input, or null with the reason.
export function inputPath(v, i, dir = inputsDir()) {
  if (i.path) return { path: join(v.dir, i.path) };
  const p = join(dir, i.name);
  if (!existsSync(p)) return { path: null, why: i.private || i.manual ? `${i.private ? 'private' : 'no download link'}: put it at ${p}` : `not fetched (visuals inputs ${v.id})` };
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

export const heavyBake = (v) => !!v.bake?.heavy || /\{(blender|freecadcmd)\}/.test(v.bake?.cmd?.[0] || '');   // `heavy`: a build script that runs Blender itself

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
    .replace(/\{visuals\}/g, ROOT).replace(/\{dir\}/g, v.dir).replace(/\{indir\}/g, indir).replace(/\{outdir\}/g, outdir)
    .replace(/\{in:([^}]+)\}/g, (_, n) => join(indir, n)).replace(/\{out:([^}]+)\}/g, (_, n) => join(outdir, n))
    .replace(/\{(python|blender|freecadcmd)\}/g, (_, t) => TOOLS[t]);
  const cmd = v.bake.cmd.map(sub);
  const env = { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}`, PYTHONHASHSEED: '0', PYTHONDONTWRITEBYTECODE: '1' };
  for (const [k, val] of Object.entries(v.bake.env || {})) env[k] = sub(val);
  // a Blender or FreeCAD bake runs in the render slot, which main() takes once for the whole verb
  const r = spawnSync(cmd[0], cmd.slice(1), { cwd: v.dir, env, stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit', maxBuffer: 1 << 28 });
  if (r.error) throw new Error(`bake of ${v.id}: ${r.error.message} (${cmd[0]})`);
  if (r.status !== 0) throw new Error(`bake of ${v.id} exited ${r.status}${quiet ? ': ' + String(r.stderr || '').slice(-2000) : ''}`);
  for (const [out, inp] of Object.entries(v.bake.copy || {})) copyFileSync(join(indir, inp), join(outdir, out));
  const outputs = {};
  for (const f of readdirSync(outdir)) {
    const p = join(outdir, f);
    if (f.startsWith('.') || statSync(p).isDirectory()) continue;   // a build's own work folders (.body, .bake) are not outputs
    outputs[dataName(v, f)] = { path: p, sha256: fileSha(p), size: statSync(p).size };
  }
  // a tool that fails and still exits 0 (freecadcmd does) must not pass for a bake: every output the manifest
  // declares has to be there, with something in it
  const unwritten = Object.keys(v.bake.outputs || {}).filter((f) => !existsSync(join(outdir, f)) || statSync(join(outdir, f)).size === 0);
  if (unwritten.length) { rmSync(work, { recursive: true, force: true }); throw new Error(`bake of ${v.id} wrote no ${unwritten.join(', ')} (the tool exited 0: look at its output above)`); }
  return { work, outputs };
}

function compare(v, outputs) {
  let same = true;
  for (const [name, o] of Object.entries(outputs)) {
    const pin = (kindOf(v) === 'scienced' ? v.build?.outputs : v.data)?.[name];
    const verdict = !pin ? 'NEW (not pinned)' : pin.sha256 === o.sha256 ? 'matches its pin' : `DIFFERS from its pin ${pin.sha256.slice(0, 12)}…`;
    if (!pin || pin.sha256 !== o.sha256) same = false;
    say(`  ${name}  ${o.size} B  ${o.sha256.slice(0, 16)}…  ${verdict}`);
  }
  for (const name of Object.keys((kindOf(v) === 'scienced' ? v.build?.outputs : v.data) || {})) if (!outputs[name]) { same = false; say(`  ${name}  pinned, but the bake did not write it`); }
  return same;
}

// ---- preview ------------------------------------------------------------------------------------

export function previewDeck(list = visuals, { tier = null, words: drawn = false } = {}) {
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
    const words = labelled(v) ? `<VisualLabels of="${name}" unit="${v.id}"${drawn ? '' : ' measure'} />` : '';
    for (const [pid, p] of Object.entries(v.presets)) {
      // the preset where the preview put the station (lib/pose.mjs: a key may carry an `at` of its own, a pan)
      const { at, path, ...rest } = poseOf(p, [x, 0, 0]);
      const space = { at, ...rest, sway: 0, dim: 0, ambient: 0 };
      if (path) space.path = path;
      const steps = { ...allSteps, ...(v.steps || {}), ...(p.steps || {}) };
      // a preset may carry `clicks: { 1: { name: step } }` (the slide gets that many clicks and a <StageSteps>) and
      // `body` (what a talk's slide puts over the visual: its labels' components), so a click's movement and the
      // words can be shot and recorded here as a talk shows them (augustas-flow)
      // a spec unit's words, laid out and not drawn, so a shot measures their boxes (labels.json) over its picture;
      // they leave the slide's layout as it was (a first slide is a cover: its frame differs from a default slide's)
      slides.push({ space, steps, clicks: p.clicks || null, body: p.body || '', words: p.body ? '' : words, comment: `${v.id}@${v.version} · ${pid}: ${p.note || ''}` });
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
    if (s.clicks) fm.push(`clicks: ${Math.max(...Object.keys(s.clicks).map(Number))}`);
    if (s.clicks || s.body) fm.push('layout: default');   // a deck's first slide is a cover otherwise, which centres what the body holds
    const body = [...(s.clicks ? [`<StageSteps :set='${JSON.stringify(s.steps)}' :clicks='${JSON.stringify(s.clicks)}' />`] : []), ...(s.body ? [s.body] : []), ...(s.words ? [s.words] : [])];
    if (i === 0) md.push(...head, ...fm, '---', '', `<!-- ${s.comment} -->`, ...body, '');
    else md.push('---', ...fm, '---', '', `<!-- ${s.comment} -->`, ...body, '');
  });
  return { md: md.join('\n'), space: { hero: list[0]?.id, stations }, index };
}

// A spec unit's compiled scene with words for <VisualLabels>, or null.
function labelled(v) {
  const f = v.spec && v.dir ? join(v.dir, 'scene.json') : null;
  if (!f || !existsSync(f)) return null;
  const scene = JSON.parse(readFileSync(f, 'utf8'));
  return hasLabels(scene) ? scene : null;
}

// The label boxes of a spec unit's shots (lib/engine/labels.js labelBoxes): per preset, from each frame's measured
// text boxes, in the format the gate's lint reads (checks/lint.mjs busy-behind-label). → { <preset>: [{ anchor, x, y,
// w, h }] } or null when the unit has no labels.
export function labelsJson(v, lines, want) {
  const scene = labelled(v);
  if (!scene) return null;
  const model = labelsOf(resolveScene(scene, v.object || {}));
  const out = {};
  for (const e of want) {
    const line = lines.find((x) => x.slide === e.slide && Array.isArray(x.textBoxes));
    if (line) out[e.preset] = labelBoxes(model, line.textBoxes);
  }
  return out;
}

// A deck lives in a folder directly under the package, so its `addons: [./]` is the package (Slidev
// resolves a relative addon against the parent of the deck's folder).
function writePreview(list = visuals, dir = PREVIEW) {
  const { md, space, index } = previewDeck(list, { tier: opt('--tier', null), words: flag('--words') });
  mkdirSync(join(dir, 'public', 'data'), { recursive: true });
  writeFileSync(join(dir, 'slides.md'), md + '\n');
  writeFileSync(join(dir, 'public', 'data', 'space.json'), JSON.stringify(space, null, 2) + '\n');
  writeFileSync(join(dir, 'slides.json'), JSON.stringify(index, null, 2) + '\n');
  return index;
}

// ---- shots and goldens --------------------------------------------------------------------------

// Each visual is shot in a deck of its own (only its station): the world's seeded random numbers and its
// clock are shared by every form in a deck, so a visual's frames must not depend on which others are in it.
// A Scienced unit is shot in Scienced's own runtime (lib/scienced/capture.mjs): its build, the steps listed in
// `goldens`, at 1600×1000 (Scienced's 16:10) with labels, on the GPU.
function shootScienced(v, { gl, outDir }) {
  const res = bakeOnce(v, { quiet: true });
  const folder = join(res.work, 'folder'); mkdirSync(folder);
  // the model and its manifest by their pinned names (a unit may build other .glb files: lhcb-mesh's decimated mesh)
  const model = res.outputs[`${v.id}-${v.version}.glb`], manifest = res.outputs[`${v.id}-${v.version}.explainer.json`];
  if (!model || !manifest) throw new Stop(`${v.id}: the build wrote no ${v.id}-${v.version}.glb and .explainer.json`);
  copyFileSync(manifest.path, join(folder, 'explainer.json')); copyFileSync(model.path, join(folder, 'scene.glb'));
  const steps = v.goldens || Object.keys(v.presets).slice(0, 4);
  const raw = join(res.work, 'shots');
  const r = spawnSync(process.execPath, [join(ROOT, 'lib/scienced/capture.mjs'), folder, '--steps', steps.join(','), '--out', raw, '--mode', 'still', '--gl', gl || 'd3d12'], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}` } });
  if (r.status !== 0) throw new Stop(`capture of ${v.id} failed`);
  const rep = JSON.parse(readFileSync(join(raw, 'still.json'), 'utf8'));
  mkdirSync(join(outDir, v.id), { recursive: true });
  const frames = steps.map((s) => { copyFileSync(join(raw, `${s}.png`), join(outDir, v.id, `${s}.png`)); say(`  ${v.id}/${s}.png`); return { id: v.id, preset: s, file: `${v.id}/${s}.png`, renderer: rep.renderer, backend: rep.backend, scienced: rep.scienced }; });
  rmSync(res.work, { recursive: true, force: true });
  return frames;
}

function shoot(list, { gl, out, dev }) {
  if (OUTSIDE) throw new Stop(`${list.map((v) => v.id).join(', ')}: a stage visual is shot in the package's preview deck, not under --root ${UNITS}`);
  const deckDir = mkdtempSync(join(ROOT, '.shot-'));   // this run's own deck: the committed preview/ is never touched
  const stageBin = join(ROOT, 'node_modules', 'slidev-addon-stage', 'bin', 'shots.mjs');
  const env = { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}` };
  const outDir = out || join(PREVIEW, 'shots');
  const done = [], report = [];
  let failed = 0;
  try {
    for (const v of list) {
      const want = writePreview([v], deckDir);
      const raw = mkdtempSync(join(tmpdir(), 'visuals-shots-'));
      let args;
      if (dev) args = [stageBin, '--dev', join(deckDir, 'slides.md'), raw];
      else {
        const dist = join(deckDir, 'dist');
        const b = spawnSync(join(ROOT, 'node_modules', '.bin', 'slidev'), ['build', join(deckDir, 'slides.md'), '--out', dist, '--base', '/'], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit'] });
        if (b.status !== 0) throw new Stop(`the preview build of ${v.id} failed`);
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
      const boxes = flag('--probe') ? null : labelsJson(v, mine, want);
      if (boxes) {
        const text = `{\n${Object.entries(boxes).map(([k, list]) => `  ${JSON.stringify(k)}: [\n${list.map((b) => `    ${JSON.stringify(b)}`).join(',\n')}\n  ]`).join(',\n')}\n}\n`;
        mkdirSync(join(outDir, v.id), { recursive: true });
        writeFileSync(join(outDir, v.id, 'labels.json'), text);
        // the boxes are where the words stand on the frame, whatever drew it: they go beside the goldens for the lint
        if (existsSync(join(v.dir, 'golden'))) writeFileSync(join(v.dir, 'golden', 'labels.json'), text);
        say(`  ${v.id}/labels.json: ${Object.entries(boxes).map(([k, b]) => `${k} ${b.length}`).join(', ')} boxes`);
      }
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
  } finally { rmSync(deckDir, { recursive: true, force: true }); }
  return { done, report, failed };
}

// The shot verb: the stage visuals through the preview deck, the scene cores through their own page; one
// shots.json for the run. No ids: every visual and every core.
async function shotRun(ids, { gl, out, dev, probe = 0, quiet = false }) {
  for (const id of ids) byId(id);
  const pick = (list) => list.filter((v) => !ids.length || ids.includes(v.id));
  // a Scienced unit is rebuilt to be shot (its build needs Blender or a Scienced checkout): only when named
  const stage = pick(visuals), core = pick(cores), sci = ids.length ? pick(sciUnits) : [];
  const outDir = out || join(PREVIEW, 'shots');
  const res = { done: [], report: [], failed: 0, harness: {} };
  for (const v of sci) { try { res.done.push(...shootScienced(v, { gl, outDir })); } catch (e) { res.failed++; say(`  ${v.id}: ${e.message}`); } }
  if (stage.length) { const r = shoot(stage, { gl, out: outDir, dev }); res.done.push(...r.done); res.report.push(...r.report); res.failed += r.failed; }
  if (core.length) {
    if (dev) say('  (the scene cores have no dev server: shot from their own page)');
    const { shootCores } = await import('../lib/core/shoot.mjs');
    try {
      const r = await shootCores(core, { gl, out: outDir, probe, log: quiet ? () => {} : say });
      res.done.push(...r.frames); Object.assign(res.harness, r.harness);
    } catch (e) { res.failed++; say(`  ${e.message}`); }
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'shots.json'), JSON.stringify({ when: new Date().toISOString(), gl: gl || 'auto', dev: !!dev && !!stage.length, frames: res.done, report: res.report, harness: res.harness }, null, 2) + '\n');
  return { outDir, ...res };
}

function golden(id, from) {
  const v = byId(id);
  const src = join(from, id);
  if (!existsSync(src)) fail(`no shots of ${id} in ${from}: visuals shot ${id} first`);
  const meta = JSON.parse(readFileSync(join(from, 'shots.json'), 'utf8'));
  if (meta.dev) fail('these shots come from the dev server (shot --dev): a golden is shot from a build');
  const mine = meta.frames.filter((x) => x.id === id);
  if (!mine.length) fail(`${from}/shots.json lists no frame of ${id} (a later shot run of other ids?): visuals shot ${id} again`);
  if (mine.some((x) => !x.renderer)) fail(`a frame of ${id} has no renderer recorded: shoot again`);
  const backends = [...new Set(mine.map((x) => x.backend))];
  if (backends.some((b) => b !== 'd3d12') && !flag('--any-renderer')) fail(`shot on ${backends.join(', ')}, not d3d12 (the GPU); --any-renderer to keep them anyway`);
  const gdir = join(v.dir, 'golden'); mkdirSync(gdir, { recursive: true });
  // the version the goldens in golden/ were taken at (a new version may change the module, see below)
  const pinnedAt = existsSync(join(gdir, 'golden.json')) ? JSON.parse(readFileSync(join(gdir, 'golden.json'), 'utf8')).version : null;
  if (isCore(v)) {
    // a core's golden is every preset of this version, shot by this version's module
    const want = Object.keys(v.presets).map((p) => `${p}.png`).sort(), have = readdirSync(src).filter((f) => f.endsWith('.png')).sort();
    if (want.join() !== have.join()) fail(`the shots of ${id} are ${have.join(', ') || 'none'}, its presets ${want.join(', ')}: visuals shot ${id} again`);
    const h = meta.harness?.[id], mod = fileSha(join(v.dir, v.module));
    if (!h || h.version !== v.version || h.moduleSha256 !== mod) fail(`these shots of ${id} are not of its module as it is now: visuals shot ${id} again`);
    // the module is pinned with its goldens; a pinned version's module does not change under the same number,
    // and a new version (its number bumped since the goldens were taken) pins its own
    if (v.sha256 && v.sha256 !== mod && pinnedAt === v.version) fail(`${id}/${v.module} is not the module pinned at ${v.version}: bump the version (and its CHANGELOG) first`);
    if (!v.sha256 || v.sha256 !== mod) {
      const f = join(v.dir, 'visual.json'), j = JSON.parse(readFileSync(f, 'utf8'));
      j.sha256 = mod;
      writeFileSync(f, JSON.stringify(Object.fromEntries(Object.entries(j).flatMap(([k, x]) => k === 'sha256' ? [] : k === 'entry' ? [[k, x], ['sha256', mod]] : [[k, x]])), null, 2) + '\n');
      say(`  pinned ${v.module} ${mod.slice(0, 16)}… in ${f}`);
    }
  }
  // every check has passed: now the old frames go (a preset renamed or dropped leaves no stale frame)
  for (const f of readdirSync(gdir)) if (f.endsWith('.png')) rmSync(join(gdir, f));
  const frames = {};
  for (const f of readdirSync(src).filter((f) => f.endsWith('.png'))) {
    copyFileSync(join(src, f), join(gdir, f));
    const fr = meta.frames.find((x) => x.file === `${id}/${f}`) || {};
    frames[f] = { sha256: fileSha(join(gdir, f)), renderer: fr.renderer, backend: fr.backend, ...(isCore(v) ? { t: fr.t, frame: fr.frame } : {}), ...(fr.scienced ? { scienced: fr.scienced } : {}) };
  }
  const extra = isCore(v) ? { kind: 'core', harness: meta.harness[id] } : {};
  writeFileSync(join(gdir, 'golden.json'), JSON.stringify({ id, version: v.version, ...extra, when: meta.when, gl: meta.gl, frames }, null, 2) + '\n');
  say(`golden of ${id}@${v.version}: ${Object.keys(frames).length} frames in ${gdir}`);
}

function diff(ids, from, maxMean, maxShare) {
  let bad = 0;
  for (const id of ids) byId(id);
  for (const v of everything.filter((v) => !ids.length || ids.includes(v.id))) {
    const gdir = join(v.dir, 'golden');
    if (!existsSync(join(gdir, 'golden.json'))) { say(`${v.id}: no golden`); continue; }
    // with no ids, a unit that was not shot into `from` is not compared (named, it is a failure below)
    if (!ids.length && !existsSync(join(from, v.id))) { say(`${v.id}: not shot in ${from}`); continue; }
    const gold = JSON.parse(readFileSync(join(gdir, 'golden.json'), 'utf8'));
    const shots = existsSync(join(from, 'shots.json')) ? JSON.parse(readFileSync(join(from, 'shots.json'), 'utf8')) : { frames: [] };
    for (const f of readdirSync(gdir).filter((f) => f.endsWith('.png'))) {
      const now = join(from, v.id, f);
      if (!existsSync(now)) { say(`${v.id}/${f}: no new shot`); bad++; continue; }
      const was = gold.frames?.[f]?.renderer, is = shots.frames.find((x) => x.file === `${v.id}/${f}`)?.renderer;
      if (was !== is && !flag('--any-renderer')) { say(`${v.id}/${f}: not compared, the renderers differ (golden: ${was || '?'}; now: ${is || '?'}); --any-renderer to compare anyway`); bad++; continue; }
      if (shots.dev && !flag('--any-renderer')) { say(`${v.id}/${f}: not compared, these shots come from the dev server (shot --dev)`); bad++; continue; }
      const d = lumaDiff(decodePng(readFileSync(join(gdir, f))), decodePng(readFileSync(now)));
      const over = d.mean > maxMean || d.share > maxShare;
      if (over) bad++;
      say(`${v.id}/${f}: ${d.why ? d.why : `mean |Δluma| ${d.mean.toFixed(2)}, ${(d.share * 100).toFixed(2)} % of pixels off by > 24`} ${over ? '  OVER' : '  ok'}`);
    }
  }
  return bad;
}

// The shader lint of one unit, said line by line: the number of findings.
function shaderLint(v) {
  const found = lintUnitShaders(v.dir);
  for (const x of found) say(`  SHADER ${v.id}/${describePow(x)}`);
  if (found.length) say(`${v.id}@${v.version}: ${found.length} pow(…) with an unguarded base`);
  return found.length;
}

// A scene core's check: two runs from scratch, each in a browser of its own, compared pixel for pixel, then
// with the golden (its tolerances, the same renderer only). On llvmpipe two runs are byte for byte the same,
// and must be. On a GPU (d3d12) the driver's rounding moves a few pixels, in different frames each run: mostly
// by one level; in dipole's far view, where the vertex shader bends the magnets onto a 2.9 km circle, by up to 15
// levels on the edges of thin lines. There a frame passes with at most 0.1 % of its pixels apart and none by
// more than 24 levels (the golden diff's own step), and the count is reported.
const PROBE_FRAMES = 30;
const SOFTWARE = /llvmpipe|swiftshader|softpipe|lavapipe/i;
const GPU_ROUNDING = { share: 0.001, levels: 24 };
async function checkCore(v, gl) {
  const dirs = [];
  try {
    let renderer = '';
    for (const k of [1, 2]) {
      const dir = mkdtempSync(join(tmpdir(), `visuals-check-${v.id}-`)); dirs.push(dir);
      const r = await shotRun([v.id], { gl, out: dir, quiet: true });
      if (r.failed) { say(`${v.id}@${v.version}: run ${k} failed`); return false; }
      renderer = r.done[0]?.renderer || '';
    }
    const exact = SOFTWARE.test(renderer);
    say(`  ${renderer}`);
    let same = true, rounded = 0;
    for (const p of Object.keys(v.presets)) {
      const [a, b] = dirs.map((d) => readFileSync(join(d, v.id, `${p}.png`)));
      const A = decodePng(a), d = pixelDelta(A, decodePng(b));
      const within = d.count <= GPU_ROUNDING.share * A.w * A.h && d.max <= GPU_ROUNDING.levels;
      const ok = d.count === 0 || (!exact && within);
      if (!ok) same = false;
      if (d.count && ok) rounded++;
      const what = `${d.count} pixel(s) apart, by at most ${d.max} level(s)`;
      say(`  ${p}: ${d.count === 0 ? 'the same pixels' : ok ? `${what} (the GPU's rounding)` : `NOT THE SAME: ${what}${exact && within ? ' (a CPU renderer is exact)' : ''}`}`);
    }
    const how = rounded ? `the same pixels but for the GPU's rounding in ${rounded} of ${Object.keys(v.presets).length} frames` : 'the same pixels in every frame';
    if (!existsSync(join(v.dir, 'golden', 'golden.json'))) { say(`${v.id}@${v.version}: ${same ? `reproducible (${how})` : 'NOT reproducible'}; no golden yet (visuals shot ${v.id} && visuals golden ${v.id})`); return false; }
    say('  against golden/:');
    const bad = diff([v.id], dirs[0], Number(opt('--max-mean', 3)), Number(opt('--max-share', 0.02)));
    say(same && !bad ? `${v.id}@${v.version}: reproducible (${how}), and matches its golden` : `${v.id}@${v.version}: NOT reproducible or not as its golden`);
    return same && !bad;
  } finally { for (const d of dirs) rmSync(d, { recursive: true, force: true }); }
}

// ---- main ---------------------------------------------------------------------------------------

// run as a program (also through a symlink: node_modules/.bin/visuals, a linked package), not imported by a test
const realOr = (p) => { try { return realpathSync(p); } catch { return resolve(p); } };
const MAIN = !!process.argv[1] && realOr(process.argv[1]) === realOr(fileURLToPath(import.meta.url));
if (MAIN) {
  if (!verb || verb === '--help' || verb === 'help') { say(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1).filter((l, i, a) => a.slice(0, i + 1).every((x) => x.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(verb ? 0 : 2); }
  if (verb === 'list') {
    for (const v of [...visuals, ...sciUnits]) {
      const data = Object.entries(v.data || {}).map(([f, m]) => `${f}${existsSync(join(cacheDir(), cachedName(f, m.sha256))) ? '' : ' (not cached)'}`);
      const ins = (v.inputs || []).map((i) => `${i.name}${inputPath(v, i).path ? '' : ' (missing)'}`);
      say(`${v.id}@${v.version}  ${isStage(v) ? `builders: ${v.builders.join(', ')}` : `kind: ${kindOf(v)}`}\n  data: ${data.join(', ')}\n  inputs: ${ins.join(', ')}`);
    }
    for (const v of cores) {
      const g = existsSync(join(v.dir, 'golden', 'golden.json')) ? JSON.parse(readFileSync(join(v.dir, 'golden', 'golden.json'), 'utf8')) : null;
      say(`${v.id}@${v.version}  core: ${v.module} (${v.entry}), slidev-addon-visuals/${v.id}\n  presets: ${Object.entries(v.presets).map(([k, p]) => `${k} ${p.t} s`).join(', ')}\n  golden: ${g ? `${Object.keys(g.frames).length} frames at ${g.version}` : 'none'}`);
    }
  } else if (verb === 'explainer') {
    const { explainerVerb } = await import('./explainer.mjs');
    try { process.exitCode = await explainerVerb(positional()[0], { UNITS, ROOT, byId, bakeOnce, say, fail, flag, opt, positional, underLock, sciUnits }); } catch (e) { fail(String(e.message).split('\n')[0]); }
  } else if (verb === 'catalogue') {
    process.exitCode = (await import('../lib/catalogue-cli.mjs')).main(argv.slice(1), say, fail, OUTSIDE ? { root: UNITS } : {});
  } else if (verb === 'validate') {
    let n = 0;
    for (const v of everything) { const p = problems(v); n += p.length; say(`${v.id}@${v.version}${isCore(v) ? ' (core)' : kindOf(v) === 'scienced' ? ' (scienced)' : ''}: ${p.length ? p.join('; ') : 'ok'}`); }
    process.exit(n ? 1 : 0);
  } else if (verb === 'inputs') {
    const [id] = positional(); if (!id) fail('visuals inputs ID', 2);
    process.exit((await fetchInputs(notCore(byId(id), 'inputs'))) ? 0 : 1);
  } else if (verb === 'bake') {
    const [id] = positional(); if (!id) fail('visuals bake ID', 2);
    const v = notCore(byId(id), 'bake');
    if (heavyBake(v)) underLock();
    let res;
    try { res = bakeOnce(v); } catch (e) { fail(e.message); }
    const same = compare(v, res.outputs);
    if (flag('--store')) for (const [name, o] of Object.entries(res.outputs)) say(`  stored ${store(name, readFileSync(o.path))}`);
    if (flag('--pin') && v.spec) { rmSync(res.work, { recursive: true, force: true }); fail(`${id}'s visual.json is generated from its scene.yaml: write the build's sha256 and size under visual.build.outputs there (a new version's names), then visuals compile ${id}`); }
    if (flag('--pin')) {
      const f = join(v.dir, 'visual.json');
      const j = JSON.parse(readFileSync(f, 'utf8'));
      if (kindOf(j) === 'scienced') {   // a Scienced unit's build is pinned in build.outputs, its files hosted by Scienced
        const clash = Object.entries(res.outputs).filter(([name, o]) => j.build?.outputs?.[name] && j.build.outputs[name].sha256 !== o.sha256).map(([name]) => name);
        if (clash.length) { rmSync(res.work, { recursive: true, force: true }); fail(`${clash.join(', ')} already pinned to other bytes: bump ${id}'s version before --pin`); }
        j.build = { ...(j.build || {}), outputs: Object.fromEntries(Object.entries(res.outputs).map(([name, o]) => [name, { sha256: o.sha256, size: o.size }])) };
        writeFileSync(f, JSON.stringify(j, null, 2) + '\n');
        say(`  pinned the build in ${f}`); rmSync(res.work, { recursive: true, force: true }); process.exit(0);
      }
      // a name already pinned (or published) to other bytes is a published file: never re-pinned, bump the version
      const known = { ...(j.published || {}), ...(j.data || {}) };
      const clash = Object.entries(res.outputs).filter(([name, o]) => known[name] && known[name].sha256 !== o.sha256).map(([name]) => name);
      if (clash.length) { rmSync(res.work, { recursive: true, force: true }); fail(`${clash.join(', ')} already pinned to other bytes: bump ${id}'s version (its outputs carry it) before --pin`); }
      // this version's files become `data`; the previous version's stay reachable by name under `published`
      j.published = { ...(j.published || {}) };
      for (const [name, m] of Object.entries(j.data || {})) if (!res.outputs[name]) j.published[name] = m;
      j.data = {};
      for (const [name, o] of Object.entries(res.outputs)) j.data[name] = { release: 'visuals-data', size: o.size, sha256: o.sha256, from: `visuals bake ${id}, ${new Date().toISOString().slice(0, 10)}` };
      writeFileSync(f, JSON.stringify(j, null, 2) + '\n');
      say(`  pinned in ${f}: point the object's src (and shape, outline …) at the new names`);
    }
    rmSync(res.work, { recursive: true, force: true });
    process.exit(same || flag('--pin') ? 0 : 1);
  } else if (verb === 'check') {
    if (flag('--shaders')) {
      const ids = positional();
      let n = 0;
      for (const v of ids.length ? ids.map(byId) : everything) { const f = shaderLint(v); n += f; if (!f) say(`${v.id}@${v.version}: shaders ok`); }
      process.exit(n ? 1 : 0);
    }
    const [id] = positional(); if (!id) fail('visuals check ID | visuals check --shaders [ID…]', 2);
    const v = byId(id);
    const lint = shaderLint(v);   // reported first; the rest of the check still runs
    if (isCore(v)) {
      underLock();
      process.exit(await checkCore(v, opt('--gl', process.env.SLIDEV_STAGE_GL)) && !lint ? 0 : 1);
    }
    if (!v.bake?.cmd?.length) { say(`${id}@${v.version}: procedural, nothing to bake (its shots are its check: visuals shot ${id} && visuals diff ${id})`); process.exit(lint ? 1 : 0); }
    if (heavyBake(v)) underLock();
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
    process.exit(ok && !lint ? 0 : 1);
  } else if (verb === 'preview') {
    const index = writePreview();
    say(`preview: ${index.length} slides, ${visuals.length} stations → ${PREVIEW}/slides.md`);
    for (const e of index) say(`  ${String(e.slide).padStart(2)}  ${e.id}@${e.version} ${e.preset}`);
  } else if (verb === 'pose') {
    // a preset as a slide's `space:` takes it, every key with its own `at`, in the deck's world
    const [id, preset] = positional();
    const v = stageOnly(byId(id || fail('visuals pose ID PRESET [--origin x,y,z]', 2)), 'pose');
    const p = v.presets[preset] || fail(`${id} has no preset '${preset}' (${Object.keys(v.presets).join(', ')})`, 2);
    const origin = String(opt('--origin', '0,0,0')).split(',').map(Number);
    const pose = poseOf(p, origin), flow = (k) => `{ at: [${k.at.join(', ')}], dist: ${k.dist}, yaw: ${k.yaw}, pitch: ${k.pitch} }`;
    say(`# ${id}@${v.version} · ${preset}${p.note ? ': ' + p.note : ''}`);
    if (!pose.path) say(`space: { ${flow(pose).slice(2, -2)}, sway: 0 }`);
    else { say('space:\n  sway: 0\n  path:'); for (const [t, k] of pose.path) say(`    - [${t}, ${flow(k)}]`); }
    if (p.steps) say(`steps: { ${Object.entries(p.steps).map(([k, n]) => `${k}: ${n}`).join(', ')} }`);
  } else if (verb === 'types') {
    // for a talk's stage:check script (`slidev-stage-check . --types …`): the engine's check knows its own
    // types and the deck's setup/ registrations, not an addon's
    say(visuals.flatMap((v) => v.builders || []).join(','));
  } else if (verb === 'shot') {
    underLock();
    let r;
    try { r = await shotRun(positional(), { gl: opt('--gl', process.env.SLIDEV_STAGE_GL), out: opt('--out'), dev: flag('--dev'), probe: flag('--probe') ? PROBE_FRAMES : 0 }); } catch (e) { if (e instanceof Stop) fail(e.message); throw e; }
    if (r.failed) fail(`${r.failed} problem(s); see above`);
  } else if (verb === 'clip') {
    const ids = positional();
    for (const id of ids) if (!isCore(byId(id))) fail(`${id} is not a scene core: \`visuals clip\` records the cores`, 2);
    underLock();
    const { clipCores } = await import('../lib/core/shoot.mjs');
    const seconds = opt('--seconds') == null ? undefined : Number(opt('--seconds'));
    if (seconds != null && !(seconds > 0)) fail('--seconds takes a positive number', 2);
    try {
      await clipCores(cores.filter((v) => !ids.length || ids.includes(v.id)), { gl: opt('--gl', process.env.SLIDEV_STAGE_GL), out: opt('--out', join(PREVIEW, 'clips')), seconds, fps: Number(opt('--fps', 30)),
        ffmpeg: existsSync(join(ENV_BIN, 'ffmpeg')) ? join(ENV_BIN, 'ffmpeg') : 'ffmpeg', log: say });
    } catch (e) { fail(e.message); }
  } else if (verb === 'golden') {
    const [id] = positional(); if (!id) fail('visuals golden ID', 2);
    golden(id, opt('--from', join(PREVIEW, 'shots')));
  } else if (verb === 'diff') {
    process.exit(diff(positional(), opt('--from', join(PREVIEW, 'shots')), Number(opt('--max-mean', 3)), Number(opt('--max-share', 0.02))) ? 1 : 0);
  } else if (verb === 'gate') {
    const [id] = positional(); if (!id) fail('visuals gate ID [--no-render] [--reviewed --by ROLE --why TEXT] [--calibrate]', 2);
    const reviewed = flag('--reviewed') ? { by: opt('--by', ''), why: opt('--why', '') } : null;
    if (reviewed && !(reviewed.by.trim() && reviewed.why.trim())) fail('--reviewed records who reviewed and why: visuals gate ID --reviewed --by <role> --why <text>', 2);
    const dir = join(UNITS, id);
    if (!/^[a-z][a-z0-9-]*$/.test(id) || !existsSync(join(dir, 'scene.yaml'))) fail(`no spec unit '${id}' (no ${id}/scene.yaml): the gate is for spec units`, 2);
    if (!flag('--no-render')) underLock();   // the probe's and the golden's shots, in one hold of the render slot
    const { gateUnit, printGate } = await import('../lib/engine/checks/gate.mjs');
    let g;
    try { g = await gateUnit(dir, { render: !flag('--no-render'), reviewed, calibrate: flag('--calibrate') }); } catch (e) { fail(e.message); }
    say(printGate(g, { dir }));
    process.exit(g.verdict === 'pass' ? 0 : 1);
  } else if (verb === 'new') {
    const [id] = positional(); if (!id || !/^[a-z][a-z0-9-]*$/.test(id)) fail('visuals new ID (kebab-case)', 2);
    if (OUTSIDE) fail(`visuals new scaffolds a stage visual in the package; a Scienced explainer under --root: visuals explainer new ${id}`, 2);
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
  } else if (verb === 'export') {
    const [target, id] = positional();
    if (target !== 'scienced' || !id) fail('visuals export scienced ID [--route points|instanced] [--out DIR] [--presets a,b] [--max-grains N] [--mobile-grains N]', 2);
    // a Scienced explainer made from a scene spec (scienced.compile: draft, or scienced.layout: bare) goes through the spec's target too
    const v0 = byId(id), v = v0.spec && kindOf(v0) === 'scienced' ? v0 : stageOnly(v0, 'export');
    const { exportScienced } = await import('../lib/export/scienced.mjs');
    const bytes = new Map();
    for (const f of Object.keys(v.data || {})) bytes.set(f, await ensure(f));
    const data = (name) => { const f = String(name).replace(/^\/?visual-data\//, ''); const b = bytes.get(f); if (!b) throw new Error(`${id}: no data file ${f}`); return b; };
    const route = opt('--route', 'points'), theme = opt('--theme', 'dark');
    const presets = opt('--presets') ? opt('--presets').split(',') : undefined;
    for (const p of presets || []) if (!v.presets[p]) fail(`${id} has no preset '${p}' (${Object.keys(v.presets).join(', ')})`, 2);
    const num = (name, dflt) => { const x = opt(name); if (x == null) return dflt; const n = Number(x); if (!(n > 0)) fail(`${name} takes a positive number`, 2); return n; };
    const maxGrains = num('--max-grains', route === 'instanced' ? 36000 : Infinity), mobileGrains = num('--mobile-grains', 120000);
    if (!['dark', 'light'].includes(theme)) fail('--theme dark|light', 2);
    if (!['points', 'instanced'].includes(route)) fail('--route points|instanced', 2);
    let res;
    try {
      res = await exportScienced(v, { data, route, theme, out: opt('--out', join(OUTSIDE ? join(UNITS, '.visuals') : ROOT, 'export', 'scienced', route + (theme === 'light' ? '-light' : ''))), slug: opt('--slug'),
        presets, maxGrains, mobileGrains, focus: !flag('--no-focus'),
        ffmpeg: existsSync(join(ENV_BIN, 'ffmpeg')) ? join(ENV_BIN, 'ffmpeg') : 'ffmpeg' });
    } catch (e) { fail(e.message); }
    if (res.contract.build) {
      // a whole draft, or the bare layout: the build's files, against its pins (visual.build.outputs, from scene.yaml)
      if (flag('--pin')) fail(`${id} is built as a Scienced explainer (${res.contract.route}): its pins are the build's (scene.yaml visual.build.outputs, by hand, a new version's names), not an export pin`);
      say(res.dir);
      let same = true;
      for (const [f, b] of Object.entries(res.contract.build)) {
        if (!b.pinned?.same) same = false;
        say(`  ${f}  ${b.bytes} B  ${b.sha256.slice(0, 16)}…  ${!b.pinned ? 'not pinned' : b.pinned.same ? `the bytes ${b.pinned.name} pins` : `DIFFERS from ${b.pinned.name} (${b.pinned.sha256.slice(0, 16)}…)`}`);
      }
      say(`  ${res.manifest.steps.length} steps: ${res.manifest.steps.map((s) => s.id).join(', ')}`);
      if (flag('--check') && !same) fail(`${id}: the export is not the pinned build`);
      process.exit(0);
    }
    const st = res.contract.stats;
    // the export's pin: the scene.glb's sha256 for this route and theme (visual.json export.scienced.sha256)
    const key = `${route}-${theme}${flag('--no-focus') ? '-nofocus' : ''}`;
    const pinned = v.export?.scienced?.sha256?.[key];
    if (flag('--pin') && v.spec) {
      // a spec unit's pin goes into its scene.yaml (scienced.sha256), and the unit is compiled again
      const { pinSpec } = await import('../lib/engine/targets/scienced.mjs');
      pinSpec(v.dir, key, st.sha256);
      say(`  pinned ${key} ${st.sha256.slice(0, 16)}… in ${join(v.dir, 'scene.yaml')} (compiled again)`);
    } else if (flag('--pin')) {
      const f = join(v.dir, 'visual.json'), j = JSON.parse(readFileSync(f, 'utf8'));
      j.export.scienced.sha256 = { ...(j.export.scienced.sha256 || {}), [key]: st.sha256 };
      writeFileSync(f, JSON.stringify(j, null, 2) + '\n');
      say(`  pinned ${key} ${st.sha256.slice(0, 16)}… in ${f}`);
    } else if (flag('--check')) {
      if (pinned !== st.sha256) fail(`${id} ${key}: scene.glb ${st.sha256.slice(0, 16)}…, pinned ${pinned ? pinned.slice(0, 16) + '…' : 'nothing'}`);
      say(`  ${key}: matches its pin`);
    }
    say(`${res.dir}\n  scene.glb ${st.bytes} B (sha256 ${st.sha256.slice(0, 16)}…), ${st.points} grains in ${st.groups.length} groups, route ${route}`);
    say(`  mobile prefix: ${st.groups.reduce((s, g) => s + g.mobile, 0)} grains · theme ${theme} · ${st.extensions.join(', ')}`);
    say(`  ${res.manifest.steps.length} steps: ${res.manifest.steps.map((s) => s.id).join(', ')}`);
  } else if (verb === 'compile') {
    // scene specs (lib/engine/compile.mjs): no GPU, no lock; the lock file is their renderer-free golden. Shots
    // (lib/shot/shots.mjs): their plan and the warp's plot
    const { compileScene, writeCompiled, checkCompiled, isSpecUnit, CompileError, fetchFiles } = await import('../lib/engine/compile.mjs');
    const shots = await import('../lib/shot/shots.mjs');
    const units = readdirSync(UNITS, { withFileTypes: true }).filter((d) => d.isDirectory() && isSpecUnit(join(UNITS, d.name))).map((d) => d.name).sort();
    const shotIds = OUTSIDE ? [] : shots.shotIds(ROOT);
    const ids = flag('--all') ? [...units, ...shotIds] : positional();
    if (!ids.length) fail('visuals compile ID… | --all [--check]', 2);
    for (const id of ids) if (!units.includes(id) && !shotIds.includes(id)) fail(`${id} has no scene.yaml or shots/${id}/shot.yaml (the spec units: ${units.join(', ') || 'none'}; the shots: ${shotIds.join(', ') || 'none'})`, 2);
    let bad = 0;
    for (const id of ids) {
      if (shotIds.includes(id) && !units.includes(id)) {
        try {
          const res = shots.compileShot(ROOT, id, { units: unitManifests(), sounds: await soundList() });
          if (flag('--check')) { const c = shots.checkShot(res); if (!c.ok) bad++; say(`shot ${id}: ${c.ok ? 'the committed files are a fresh compile' : `NOT a fresh compile: ${Object.entries(c.files).filter(([, x]) => x !== 'same').map(([f, x]) => `${f} ${x}`).join(', ')} (visuals compile ${id})`}`); }
          else {
            shots.writeShot(res);
            const ev = Object.entries(res.json.events).filter(([n]) => n !== 'open').map(([n, e]) => `${n} W ${e.world} T ${e.t.toFixed(3)} f ${e.frame}`);
            say(`shot ${id}: ${res.json.frames} frames; ${ev.join('; ')} → shot.json, warp.png`);
          }
          for (const w of res.warnings) say(`  warning: ${w}`);
        } catch (e) { if (!/ShotError/.test(e.constructor.name)) throw e; bad++; say(e.message); }
        continue;
      }
      const dir = join(UNITS, id);
      try {
        await fetchFiles(dir);   // a data file (globe's .bin) into the cache, from its release if need be
        const { ok, files, res } = flag('--check') ? checkCompiled(dir) : { res: compileScene(dir) };
        const t = res.lock.tiers, counts = Object.keys(t).map((k) => `${k}: ${t[k].total}`).join(', ');
        if (flag('--check')) { if (!ok) bad++; say(`${id}@${res.scene.version}: ${ok ? 'the committed files are a fresh compile' : `NOT a fresh compile: ${Object.entries(files).filter(([, x]) => x !== 'same').map(([f, x]) => `${f} ${x}`).join(', ')} (visuals compile ${id})`}`); }
        else { writeCompiled(dir, res); say(`${id}@${res.scene.version}: ${res.scene.parts.length} parts, grains by tier ${counts} → scene.json, scene.lock.json, visual.json`); }
      } catch (e) { if (!(e instanceof CompileError)) throw e; bad++; say(e.message); }
    }
    process.exit(bad ? 1 : 0);
  } else if (verb === 'render') {
    const [id] = positional(); if (!id) fail('visuals render SHOT [--out DIR] [--tier N] [--fps 50] [--size 1920x1080] [--gl B] [--audio-only] [--no-compare] [--keep]', 2);
    const shots = await import('../lib/shot/shots.mjs');
    if (!shots.isShot(ROOT, id)) fail(`no shot '${id}' (shots/${id}/shot.yaml; the shots: ${shots.shotIds(ROOT).join(', ') || 'none'})`, 2);
    const size = opt('--size') ? opt('--size').split('x').map(Number) : null;
    if (size && !(size.length === 2 && size.every((x) => Number.isInteger(x) && x >= 16))) fail('--size WxH, e.g. 1920x1080', 2);
    const tier = opt('--tier') != null ? Number(opt('--tier')) : null;
    if (tier != null && ![0, 1, 2, 3].includes(tier)) fail('--tier 0..3', 2);
    const fps = opt('--fps') != null ? Number(opt('--fps')) : null;
    if (fps != null && !(Number.isInteger(fps) && fps > 0 && fps <= 120)) fail('--fps 1..120', 2);
    if (!flag('--audio-only')) underLock();
    const { renderShot } = await import('../lib/shot/render.mjs');
    let rep;
    try {
      rep = await renderShot(ROOT, id, { units: unitManifests(), sounds: await soundList(), out: opt('--out') ? resolve(opt('--out')) : null, tier, fps, size, gl: opt('--gl', process.env.SLIDEV_STAGE_GL), audioOnly: flag('--audio-only'), compare: !flag('--no-compare'), keep: flag('--keep'), log: say });
    } catch (e) { fail(e.message); }
    for (const [n, e] of Object.entries(rep.events)) if (n !== 'open') say(`  ${n.padEnd(12)} T ${String(e.t).padEnd(7)} frame ${String(e.frame).padEnd(5)} W ${String(e.world).padEnd(9)} ${e.source}${e.scheduled ? ` (scheduled ${e.scheduled.frame}, ${e.delta >= 0 ? '+' : ''}${e.delta})` : ''}`);
    if (rep.audio) say(`  audio: deck ${rep.audio.deck.lufs} LUFS, true peak ${rep.audio.deck.truePeak} dBTP; video ${rep.audio.video.lufs} LUFS, ${rep.audio.video.truePeak} dBTP (${rep.audio.video.normalization})`);
    say(`  → ${opt('--out') || join(ROOT, 'shots', id, 'render')}/${id}.report.json`);
    if (rep.failed) fail(`${rep.eventCheck.errors.length} event(s) more than 3 frames from the schedule (the report's eventCheck)`);
  } else if (verb === 'sound') {
    const { soundPath } = await import('../lib/shot/sounds.mjs');
    const list = await soundList();
    const ids = positional();
    for (const id of ids) if (!list.some((s) => s.id === id)) fail(`no sound '${id}' (sounds/: ${list.map((s) => s.id).join(', ')})`, 2);
    let bad = 0;
    for (const s of list.filter((x) => !ids.length || ids.includes(x.id))) {
      const p = await soundPath(s, { make: true, fetch: flag('--fetch'), log: say });
      if (!p.path) bad++;
      say(`${s.id}@${s.spec.version} (${s.spec.synth ? 'synthesised' : s.spec.file.private ? 'a private input' : 'a file'}; ${s.spec.licence}): ${p.path ? `${p.made ? 'made, ' : ''}the pinned bytes ${s.spec.file.sha256.slice(0, 12)}… at ${p.path.replace(homedir(), '~')}` : `NOT READY: ${p.why}`}`);
    }
    process.exit(bad ? 1 : 0);
  } else if (verb === 'publish') {
    const [id] = positional(); if (!id) fail('visuals publish ID', 2);
    if (kindOf(byId(id)) === 'scienced') {
      const v = byId(id);
      say(v.scienced?.published?.length
        ? `${id} is published on Scienced through its upload API by the owner's publisher session, not to a release: ${v.scienced.url}`
        : `${id} is not published. A Scienced unit goes to Scienced through its upload API, by the owner's publisher session and on the owner's word, not to a release (${v.scienced?.status || 'no status'})`);
      process.exit(0);
    }
    const v = stageOnly(byId(id), 'publish');
    say(`# ${id}@${v.version}: upload its data (needs Home's grant; never replaces a published asset)`);
    const rel = [...new Set(Object.values(v.data).map((m) => m.release))];
    for (const r of rel) say(`gh release view ${r} --repo MindaugasSarpis/slidev-videos >/dev/null 2>&1 || gh release create ${r} --repo MindaugasSarpis/slidev-videos --title ${r} --notes 'Data of slidev-addon-visuals (packages/visuals); each file pinned by sha256 in its visual.json. Assets are never replaced: a new bake is a new version and a new file name.'`);
    for (const [f, m] of Object.entries(v.data)) {
      const p = join(cacheDir(), cachedName(f, m.sha256));
      say(existsSync(p) ? `ln -sf ${p} /tmp/${f} && gh release upload ${m.release} /tmp/${f} --repo MindaugasSarpis/slidev-videos   # no --clobber` : `# ${f}: not in the cache; visuals bake ${id} --store first`);
    }
  } else fail(`unknown verb '${verb}'; visuals --help`, 2);
}
