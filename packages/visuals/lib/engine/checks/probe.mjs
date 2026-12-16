// The probe (design §7.4): frame times of a unit on the strong GPU (d3d12, tier 0) and on the weak-GPU proxy
// (llvmpipe, Mesa's CPU rasteriser, tier 2), from `visuals shot ID --probe --gl G --tier N`, against
// budget.frameMs.{strong,weak}, and no frame over 100 ms (the hang rule).
//
//   probeUnit(unit, { bin, run?, budget }) → { status: pass|fail|skipped, legs: { strong, weak } }
//   readProbe(shots, { id, presets }) → { renderer, backend, presets: { <preset>: { meanMs, worstMs, capped, source } } }
//
// Run it in the render slot: the gate verb takes /tmp/slidev-stage-shots.lock (bin/visuals.mjs underLock) before
// it calls this, and each `visuals shot` child sees SLIDEV_STAGE_SHOTS_LOCKED and takes nothing again.
//
// What the shots give:
//   a stage unit (a spec unit is one)  slidev-stage-shots --probe: frames a second per slide over 2 s on the real
//       clock (shots.json `report`, `probe: true`, `fps`). The mean frame is 1000 / fps. The browser draws at the
//       display's rate at most (60 Hz), so at about 60 fps the mean says only "16.7 ms or less" (`capped`): a
//       budget below that passes there with a note, as a scene the GPU draws at the display's rate. The stage's
//       probe records no single frame: the hang rule is then judged on the mean, and the note says so.
//   a scene core  lib/core/shoot.mjs: the 30 frames before each preset, each waited for (shots.json frames[].ms:
//       median, p95, max): the mean is the median, the worst is max.
// A backend the machine does not reach (no /dev/dxg, no Mesa d3d12 driver, no display) is `skipped`, never passed.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const LEGS = [
  { name: 'strong', gl: 'd3d12', tier: 0 },
  { name: 'weak', gl: 'llvmpipe', tier: 2 },
];
export const HANG_MS = 100;
export const DISPLAY_MS = 1000 / 60;
const CAPPED_FPS = 57;   // within 5 % of the display's 60 Hz
const UNREACHED = /no browser reached|no \/dev\/dxg|no Mesa d3d12 driver|no X display|no WebGL2/i;

export function readProbe(shots, { id, presets = [] }) {
  const out = { renderer: null, backend: null, presets: {} };
  for (const f of shots?.frames || []) {
    if (f.id !== id || !f.ms) continue;
    out.renderer ??= f.renderer ?? null; out.backend ??= f.backend ?? null;
    out.presets[f.preset] = { meanMs: f.ms.median, worstMs: f.ms.max, capped: false, source: 'core: median and max of the 30 frames before the preset' };
  }
  for (const r of shots?.report || []) {
    if (r.visual !== id || !r.probe || !(r.fps > 0)) continue;
    out.renderer ??= r.renderer ?? null; out.backend ??= r.backend ?? null;
    const preset = presets[r.slide - 1] ?? `slide-${r.slide}`;
    out.presets[preset] = { meanMs: +(1000 / r.fps).toFixed(2), worstMs: null, capped: r.fps >= CAPPED_FPS, fps: r.fps, source: 'stage: 1000 / fps over 2 s' };
  }
  return out;
}

// One leg's verdict from its readout: every preset's mean against the budget, every frame against the hang rule.
export function judgeLeg(leg, readout, budgetMs) {
  const problems = [], notes = [];
  const rows = Object.entries(readout.presets);
  if (budgetMs == null) notes.push(`no budget.frameMs.${leg.name}: only the hang rule is judged`);
  let capNoted = false, worstNoted = false;
  for (const [preset, p] of rows) {
    if (budgetMs != null && p.meanMs > budgetMs) {
      if (p.capped && budgetMs < DISPLAY_MS) { if (!capNoted) notes.push(`at the display's rate (about 60 fps) the stage's probe says only ≤ ${DISPLAY_MS.toFixed(1)} ms; the budget ${budgetMs} ms is below what it resolves: passed as drawn at the display's rate`); capNoted = true; }
      else problems.push(`${preset}: mean ${p.meanMs} ms, over budget.frameMs.${leg.name} ${budgetMs} ms`);
    }
    const worst = p.worstMs ?? p.meanMs;
    if (worst > HANG_MS) problems.push(`${preset}: ${p.worstMs != null ? 'a frame of' : 'a mean frame of'} ${worst} ms, over ${HANG_MS} ms (the hang rule)`);
    if (p.worstMs == null && !worstNoted) { notes.push('the stage\'s probe records no single frame: the hang rule is judged on the mean'); worstNoted = true; }
  }
  // the worst single frame where the probe recorded one (a core's), else null: the stage's probe gives means only
  const recorded = rows.filter(([, p]) => p.worstMs != null);
  const worstMs = recorded.length ? Math.max(...recorded.map(([, p]) => p.worstMs)) : null;
  const meanMs = rows.length ? +(rows.reduce((s, [, p]) => s + p.meanMs, 0) / rows.length).toFixed(2) : null;
  return { status: problems.length ? 'fail' : 'pass', problems, notes, worstMs, meanMs };
}

// a budget.frameMs as the spec gives it: { strong, weak }, or a number (the library's older form: the weak GPU)
export function frameBudget(budget, name) {
  const f = budget?.frameMs;
  if (typeof f === 'number') return name === 'weak' ? f : null;
  const x = f?.[name];
  return typeof x === 'number' ? x : null;
}

const runVisuals = (bin) => (args) => {
  const r = spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', error: r.error?.message };
};

export function probeUnit(unit, { bin, run = runVisuals(bin), budget = {}, legs = LEGS } = {}) {
  const presets = Object.keys(unit.presets || {});
  const out = { status: 'pass', legs: {} };
  for (const leg of legs) {
    const dir = mkdtempSync(join(tmpdir(), `visuals-gate-probe-${leg.name}-`));
    try {
      const r = run(['shot', unit.id, '--probe', '--gl', leg.gl, '--tier', String(leg.tier), '--out', dir]);
      const text = `${r.stdout}\n${r.stderr}\n${r.error || ''}`;
      const shots = existsSync(join(dir, 'shots.json')) ? JSON.parse(readFileSync(join(dir, 'shots.json'), 'utf8')) : null;
      const readout = readProbe(shots, { id: unit.id, presets });
      const base = { gl: leg.gl, tier: leg.tier, renderer: readout.renderer, backend: readout.backend, budgetMs: frameBudget(budget, leg.name) };
      const lastLine = (re) => text.split('\n').reverse().find((l) => re.test(l))?.trim();
      if (!Object.keys(readout.presets).length) {
        const why = lastLine(UNREACHED);
        out.legs[leg.name] = why
          ? { ...base, status: 'skipped', why: `${leg.gl} not reached on this machine: ${why}` }
          : { ...base, status: 'fail', why: `the probe gave no numbers (visuals shot exited ${r.status}): ${lastLine(/\S/) || 'no output'}` };
        continue;
      }
      if (readout.backend && readout.backend !== leg.gl) { out.legs[leg.name] = { ...base, status: 'skipped', why: `drawn on ${readout.backend} (${readout.renderer}), not ${leg.gl}` }; continue; }
      const missing = presets.filter((p) => !readout.presets[p]);
      const j = judgeLeg(leg, readout, base.budgetMs);
      if (missing.length) j.problems.push(`no numbers for preset(s) ${missing.join(', ')}`);
      out.legs[leg.name] = { ...base, ...j, status: j.problems.length ? 'fail' : 'pass', presets: readout.presets };
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  const s = Object.values(out.legs).map((l) => l.status);
  out.status = s.includes('fail') ? 'fail' : s.includes('skipped') ? 'skipped' : 'pass';
  return out;
}
