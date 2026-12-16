// The probe (design §7.4): frame times of a unit on the strong GPU (d3d12, tier 0) and on the weak-GPU proxy
// (llvmpipe, Mesa's CPU rasteriser, tier 2), from `visuals shot ID --probe --gl G --tier N`, and no frame over
// 100 ms on arrival (the hang rule; gated on the strong leg, reported on llvmpipe).
//
// What each leg is judged against:
//   strong  budget.frameMs.strong
//   weak    budget.frameMs.proxy: ms per frame on llvmpipe at tier 2 as measured, a regression check. Without it the
//           leg is skipped ("uncalibrated") and the measured ms are recorded; `visuals gate ID --calibrate` writes
//           proxy = ceil(measured worst × 1.25) into scene.yaml. budget.frameMs.weak is the stated estimate for a
//           weak laptop GPU: reported, not gated.
//
//   probeUnit(unit, { bin, run?, budget }) → { status: pass|fail|skipped, legs: { strong, weak } }
//   measureUnit(unit, { run }) and judgeProbe(unit, measured, budget): the two halves (calibrate re-judges)
//   readProbe(shots, { id, presets }) → { renderer, backend, presets: { <preset>: { meanMs, worstMs, capped, source } } }
//   runVisuals(bin)(args) → { status, stdout, stderr, error }: `visuals <args>` in a child (the probe's shots, the gate's)
//
// Run it in the render slot: the gate verb takes /tmp/slidev-stage-shots.lock (bin/visuals.mjs underLock) before
// it calls this, and each `visuals shot` child sees SLIDEV_STAGE_SHOTS_LOCKED and takes nothing again.
//
// What the shots give:
//   a stage unit (a spec unit is one)  slidev-stage-shots --probe (rc.9 on): per slide, frames a second over 2 s on
//       the real clock (shots.json `report`, `fps`) and every frame's time from the change on (`probe.frames`:
//       arrivalWorstMs, worstMs, p95Ms, n, …; the GPU waited for after each drawn frame). The mean frame is 1000 / fps.
//       The browser draws at the display's rate at most (60 Hz), so at about 60 fps the mean says only "16.7 ms or
//       less" (`capped`): a budget below that passes there with a note, as a scene the GPU draws at the display's
//       rate. The hang rule judges `probe.frames.arrivalWorstMs`, the longest frame from the slide change through the
//       camera's landing. A row without it (an older stage's `probe: true`, `frames.n` 0, or `frames.sync` not true:
//       frames not waited for time nothing) leaves the rule `not run` (the gate makes it a review reason): a 500 ms
//       first frame inside 2 s at 60 fps averages about 21 ms. Only a mean over 100 ms judges it then (some frame was
//       over: fail).
//   a scene core  lib/core/shoot.mjs: the 30 frames before each preset, each waited for (shots.json frames[].ms:
//       median, p95, max): the mean is the median, the worst is max, and the hang rule judges the max.
// The hang rule is gated on the strong leg only. On llvmpipe most frames are drawn near 100 ms (the CPU rasteriser),
// so there the arrival's worst frame is reported (`hang: 'not gated'`, with the problems it would have raised as
// notes) and fails nothing; the weak leg's regression check is budget.frameMs.proxy.
// A backend the machine does not reach (no /dev/dxg, no Mesa d3d12 driver, no display) is `skipped`, never passed.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// key: the budget.frameMs field a leg is gated by; estimate: one reported beside it;
// hang: 'gate' judges the hang rule on the leg, 'report' records the arrival's worst frame and gates nothing
export const LEGS = [
  { name: 'strong', gl: 'd3d12', tier: 0, key: 'strong', hang: 'gate' },
  { name: 'weak', gl: 'llvmpipe', tier: 2, key: 'proxy', estimate: 'weak', hang: 'report' },
];
export const CALIBRATE_MARGIN = 1.25;
export const HANG_MS = 100;
export const DISPLAY_MS = 1000 / 60;
const CAPPED_FPS = 57;   // within 5 % of the display's 60 Hz
const UNREACHED = /no browser reached|no \/dev\/dxg|no Mesa d3d12 driver|no X display|no WebGL2/i;

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

export function readProbe(shots, { id, presets = [] }) {
  const out = { renderer: null, backend: null, presets: {} };
  for (const f of shots?.frames || []) {
    if (f.id !== id || !f.ms) continue;
    out.renderer ??= f.renderer ?? null; out.backend ??= f.backend ?? null;
    out.presets[f.preset] = { meanMs: f.ms.median, worstMs: f.ms.max, arrivalWorstMs: f.ms.max, capped: false, source: 'core: median and max of the 30 frames before the preset' };
  }
  for (const r of shots?.report || []) {
    if (r.visual !== id || !r.probe || !(r.fps > 0)) continue;
    out.renderer ??= r.renderer ?? null; out.backend ??= r.backend ?? null;
    const preset = presets[r.slide - 1] ?? `slide-${r.slide}`;
    // rc.9's per-frame times (probe.frames); an older stage wrote `probe: true`, n 0 means no frame was recorded, and a
    // frame not waited for (sync not true: the GPU's work not finished before the clock read) times nothing: not run
    const fr = typeof r.probe === 'object' ? r.probe.frames : null;
    const frames = fr && fr.n > 0 && fr.sync === true && typeof fr.arrivalWorstMs === 'number' ? fr : null;
    out.presets[preset] = { meanMs: +(1000 / r.fps).toFixed(2), worstMs: null, arrivalWorstMs: frames ? frames.arrivalWorstMs : null, capped: r.fps >= CAPPED_FPS, fps: r.fps,
      ...(frames ? { frames: pick(frames, ['arrivalWorstMs', 'worstMs', 'worstAt', 'p95Ms', 'n', 'arrivalN', 'landedFrame', 'from', 'sync']) } : {}),
      source: frames ? 'stage: 1000 / fps over 2 s; probe.frames, every frame from the change on' : 'stage: 1000 / fps over 2 s; no single frame recorded' };
  }
  return out;
}

// One leg's verdict from its readout: every preset's mean against the budget, and, where the leg gates it
// (leg.hang 'gate', the strong leg), the arrival's worst frame against the hang rule. hang: 'pass' | 'fail' | 'not run'
// (a preset with no single frame recorded and a mean under the limit), or 'not gated' on a leg that reports it only.
export function judgeLeg(leg, readout, budgetMs) {
  const problems = [], notes = [];
  const rows = Object.entries(readout.presets);
  const key = leg.key || leg.name;
  const gated = leg.hang !== 'report';
  if (budgetMs == null) notes.push(`no budget.frameMs.${key}${gated ? ': only the hang rule is judged' : ''}`);
  let capNoted = false, worstNoted = false, hang = 'pass';
  const over = (msg) => { if (gated) { problems.push(msg); hang = 'fail'; } else notes.push(`${msg}: reported, not gated on ${leg.gl}`); };
  for (const [preset, p] of rows) {
    if (budgetMs != null && p.meanMs > budgetMs) {
      if (p.capped && budgetMs < DISPLAY_MS) { if (!capNoted) notes.push(`at the display's 60 fps cap the stage's probe says only ≤ ${DISPLAY_MS.toFixed(1)} ms; the budget ${budgetMs} ms is below what it resolves: passed as drawn at the display's rate`); capNoted = true; }
      else problems.push(`${preset}: mean ${p.meanMs} ms, over budget.frameMs.${key} ${budgetMs} ms`);
    }
    if (p.arrivalWorstMs != null) { if (p.arrivalWorstMs > HANG_MS) over(`${preset}: a frame of ${p.arrivalWorstMs} ms on arrival, over ${HANG_MS} ms (the hang rule)`); }
    else if (p.meanMs > HANG_MS) over(`${preset}: a mean frame of ${p.meanMs} ms, so some frame was over ${HANG_MS} ms (the hang rule)`);
    else if (gated) {
      if (hang === 'pass') hang = 'not run';
      if (!worstNoted) { notes.push(`no single frame recorded on arrival (probe.frames absent, n 0 or not synced): the hang rule (no frame over ${HANG_MS} ms) is not run; a mean under it does not say every frame was`); worstNoted = true; }
    }
  }
  // the worst single frame where the probe recorded one (a core's), else null
  const recorded = rows.filter(([, p]) => p.worstMs != null);
  const worstMs = recorded.length ? Math.max(...recorded.map(([, p]) => p.worstMs)) : null;
  // the arrival's worst frame over the presets (the stage's probe.frames.arrivalWorstMs, a core's max), else null
  const arrivals = rows.filter(([, p]) => p.arrivalWorstMs != null);
  const arrivalWorstMs = arrivals.length ? Math.max(...arrivals.map(([, p]) => p.arrivalWorstMs)) : null;
  const meanMs = rows.length ? +(rows.reduce((s, [, p]) => s + p.meanMs, 0) / rows.length).toFixed(2) : null;
  // the slowest the leg measured: the worst frame where recorded, else the worst preset's mean (what calibrate takes)
  const measuredMs = rows.length ? Math.max(...rows.map(([, p]) => p.worstMs ?? p.meanMs)) : null;
  return { status: problems.length ? 'fail' : 'pass', problems, notes, worstMs, arrivalWorstMs, meanMs, measuredMs, hang: !gated ? 'not gated' : rows.length ? hang : 'not run' };
}

// a budget.frameMs field, or null: { strong, weak, proxy }; the library's older plain number is an estimate, never gated
export function frameBudget(budget, key) {
  const x = budget?.frameMs?.[key];
  return typeof x === 'number' ? x : null;
}

// proxy = ceil(measured × 1.25): the regression limit calibrate writes
export const proxyOf = (measuredMs) => Math.ceil(measuredMs * CALIBRATE_MARGIN);

export const runVisuals = (bin) => (args) => {
  const r = spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', error: r.error?.message };
};

// Each leg's shots: its readout, or why there is none ({ status: skipped|fail, why }).
export function measureUnit(unit, { bin, run = runVisuals(bin), legs = LEGS } = {}) {
  const presets = Object.keys(unit.presets || {});
  const out = {};
  for (const leg of legs) {
    const dir = mkdtempSync(join(tmpdir(), `visuals-gate-probe-${leg.name}-`));
    try {
      const r = run(['shot', unit.id, '--probe', '--gl', leg.gl, '--tier', String(leg.tier), '--out', dir]);
      const text = `${r.stdout}\n${r.stderr}\n${r.error || ''}`;
      const shots = existsSync(join(dir, 'shots.json')) ? JSON.parse(readFileSync(join(dir, 'shots.json'), 'utf8')) : null;
      const readout = readProbe(shots, { id: unit.id, presets });
      const lastLine = (re) => text.split('\n').reverse().find((l) => re.test(l))?.trim();
      let none = null;
      if (!Object.keys(readout.presets).length) {
        const why = lastLine(UNREACHED);
        none = why ? { status: 'skipped', why: `${leg.gl} not reached on this machine: ${why}` } : { status: 'fail', why: `the probe gave no numbers (visuals shot exited ${r.status}): ${lastLine(/\S/) || 'no output'}` };
      } else if (readout.backend && readout.backend !== leg.gl) none = { status: 'skipped', why: `drawn on ${readout.backend} (${readout.renderer}), not ${leg.gl}` };
      out[leg.name] = { leg, readout, none, missing: presets.filter((p) => !readout.presets[p]) };
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  return out;
}

// The legs' verdicts from their measurements and the spec's budget.
export function judgeProbe(unit, measured, budget = {}) {
  const out = { status: 'pass', legs: {} };
  for (const [name, m] of Object.entries(measured)) {
    const { leg, readout } = m;
    const base = { gl: leg.gl, tier: leg.tier, renderer: readout.renderer, backend: readout.backend, key: leg.key, budgetMs: frameBudget(budget, leg.key),
      ...(leg.estimate ? { estimateMs: frameBudget(budget, leg.estimate) } : {}) };
    if (m.none) { out.legs[name] = { ...base, ...m.none }; continue; }
    const j = judgeLeg(leg, readout, base.budgetMs);
    if (m.missing.length) j.problems.push(`no numbers for preset(s) ${m.missing.join(', ')}`);
    let status = j.problems.length ? 'fail' : 'pass', why;
    if (leg.estimate) j.notes.push(`budget.frameMs.${leg.estimate} ${base.estimateMs ?? '(none)'} ms is the estimate for a weak laptop GPU: reported, not gated`);
    // the proxy leg without its measured limit: nothing to regress against
    if (leg.key === 'proxy' && base.budgetMs == null && status === 'pass') { status = 'skipped'; why = `uncalibrated: run visuals gate ${unit.id} --calibrate`; }
    out.legs[name] = { ...base, ...j, status, ...(why ? { why } : {}), presets: readout.presets };
  }
  const s = Object.values(out.legs).map((l) => l.status);
  out.status = s.includes('fail') ? 'fail' : s.includes('skipped') ? 'skipped' : 'pass';
  return out;
}

export function probeUnit(unit, { bin, run = runVisuals(bin), budget = {}, legs = LEGS } = {}) {
  return judgeProbe(unit, measureUnit(unit, { run, legs }), budget);
}
