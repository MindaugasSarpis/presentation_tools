// The step bus: a named form in the world goes to a step (0 hidden, 1, 2, …)
// when its slide asks. <StageSteps :set="{ det: 1 }" /> in a slide sets it on
// slide enter and per click; a builder reads it with onStep(name, fn) and
// stepOf(name). One bus per page, whichever copy of the package sets it.
// From MasterTalk's and Užsikrauk karjerai's setup/grains.js (Oct 2026).
import { shared } from './shared.js';

const BUS = 'slidev-stage:steps';
const state = shared('steps', () => new Map());
const pending = shared('steps-later', () => new Set());
const clock = shared('steps-clock', () => ({ t: 0 }));

// A dip (stage/dip.js) defers the steps its slide sets until the page is black: deferSteps() queues every setStep (the
// last value of each name) until releaseSteps() lands them (Stage.vue, when it marks the page black); deferSteps(s)
// lands them by itself after s seconds. discardSteps() drops them; leaveDeferred(forward) picks one as the slide is
// left before its page was black.
const gate = shared('steps-gate', () => ({ on: false, queued: new Map(), timer: 0 }));
export function releaseSteps() {
  clearTimeout(gate.timer); gate.timer = 0;
  if (!gate.on) return;
  gate.on = false;
  const q = [...gate.queued];
  gate.queued.clear();
  for (const [name, step] of q) setStep(name, step);
}
export function discardSteps() {
  clearTimeout(gate.timer); gate.timer = 0;
  gate.on = false;
  gate.queued.clear();
}
// A dip slide left before its page was black: forward, what it deferred lands (its <StageSteps> values, which no
// later slide's frontmatter restates, carry on as they would have); back, it is dropped (the earlier slide's steps
// follow, and builders do not see the dip slide's values for a moment)
export function leaveDeferred(forward) { if (forward) releaseSteps(); else discardSteps(); }
export function deferSteps(seconds) {
  releaseSteps();
  gate.on = true;
  if (seconds != null && Number.isFinite(Number(seconds))) gate.timer = setTimeout(releaseSteps, Math.max(0, Number(seconds)) * 1000);
}
export const stepsDeferred = () => gate.on;

// `at` (rc.10): the world time the step is due at, when it was set for a time (setStepLater, setStepAt): a builder that
// starts something on it (the detector's front) starts it then, not on the frame that brings it (stepper's `at`)
export function setStep(name, step, { at = null } = {}) {
  if (gate.on) { gate.queued.set(name, step); return; }
  if (state.get(name) === step) return;
  state.set(name, step);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(BUS, { detail: { name, step, at } }));
}
// several at once: setSteps({ det: 1, ltFlag: 0 })
export function setSteps(steps) { for (const [name, step] of Object.entries(steps || {})) setStep(name, step); }
export const stepOf = (name) => state.get(name);
// every name's step now, as a plain object (the probes' __stage.state().steps)
export const allSteps = () => Object.fromEntries(state);
export const hasStep = (name) => state.has(name);

// fn(step) each time `name` changes; returns an unsubscribe
export function onStep(name, fn) {
  if (typeof window === 'undefined') return () => {};
  const h = (e) => { if (e.detail?.name === name) fn(e.detail.step); };
  window.addEventListener(BUS, h);
  return () => window.removeEventListener(BUS, h);
}

// a step `s` seconds of world time from now (the world's clock: tickSteps(t) each frame) → cancel()
export function setStepLater(name, step, s) { return setStepAt(name, step, clock.t + s); }
// (rc.10) a step at world time `t` (the clock the event log and __stage.state().elapsed read): it lands on the first
// frame whose world time reaches t, carrying t (setStep's `at`), so a builder starts its run at t itself. A start at a
// world time, with no poll, no music and no fallback timer. A world built again starts its clock at 0. → cancel()
export function setStepAt(name, step, t) {
  const p = { name, step, at: Number(t) };
  pending.add(p);
  return () => pending.delete(p);
}
// <StageSteps :at :at-click="n"> (from MasterTalk's <StepLater>, 7 Dec 2026): timed steps that belong to click n. They
// are scheduled only on an entry at that click (`armed`); a click away from it drops those still to come, and coming
// back to it lands them all at once (the click's <StageSteps> base has just been put back). Coming to it by a click
// back after an entry at a later click (stepping back into the slide) lands them too, so the click stands in the
// state the forward run settles in. A forward click onto it after an entry at an earlier click runs nothing (the
// steps were never scheduled: they belong to an entry at that click).
//   atClickOf(v)                   → the prop as a click number (`at-click="0"` is the string '0'), or null
//   atClickEntry(atClick, k)       → { armed, schedule }: on entry at click k, whether the timed steps are the slide's
//                                    and whether to schedule them (no at-click: always, rc.10's rule)
//   atClickMove(atClick, k, armed, prev) → 'land' (at that click: armed, or not armed and come down from a later
//                                    click `prev`) | 'drop' (away from it, armed) | 'keep' (no at-click; not armed and
//                                    away from it, or come up onto it from an earlier click)
//   atStepsAll(at)                 → every step of `at` merged, the later times over the earlier
export function atClickOf(v) {
  if (v == null || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
export function atClickEntry(atClick, k) {
  const c = atClickOf(atClick);
  if (c == null) return { armed: false, schedule: true };
  const armed = (Number(k) || 0) === c;
  return { armed, schedule: armed };
}
export function atClickMove(atClick, k, armed, prev = null) {
  const c = atClickOf(atClick);
  if (c == null) return 'keep';
  if ((Number(k) || 0) === c) return armed || (prev != null && Number(prev) > c) ? 'land' : 'keep';
  return armed ? 'drop' : 'keep';
}
export function atStepsAll(at) {
  const out = {};
  const times = Object.keys(at || {}).filter((s) => Number.isFinite(Number(s)) && Number(s) >= 0).sort((a, b) => Number(a) - Number(b));
  for (const s of times) Object.assign(out, at[s] || {});
  return out;
}
export function tickSteps(t) {
  clock.t = t;
  for (const p of [...pending].sort((a, b) => a.at - b.at)) if (t >= p.at) { pending.delete(p); setStep(p.name, p.step, { at: p.at }); }
}
// the world's clock as tickSteps last saw it (0 before the world has run)
export const worldTime = () => clock.t;
export const stepWaiting = (name) => [...pending].some((p) => p.name === name);

// A builder's view of one name: { step, prev, fresh, off }. `fresh` turns true on
// each change (and at once when the name already has a step); the builder clears
// it once it has applied the step on a frame.
// `at`: the world time the last change was due at (a step set for a time), else null (rc.10)
export function stepper(name, initial = 0) {
  const s = { step: state.get(name) ?? initial, prev: initial, fresh: state.has(name), at: null, off: () => {} };
  if (typeof window === 'undefined') return s;
  const h = (e) => { if (e.detail?.name === name) { s.prev = s.step; s.step = e.detail.step; s.at = e.detail.at ?? null; s.fresh = true; } };
  window.addEventListener(BUS, h);
  s.off = () => window.removeEventListener(BUS, h);
  return s;
}

// A slide's state that must hold however the slide is reached (opened directly, a jump, a
// back-step): its frontmatter `steps: { det: 1 }`, holding from that slide on. decls: each
// slide's `steps` in order (null where it says nothing); no: the slide's 1-based number.
// → { name: step } for every name any slide steps: from the last slide up to `no` that names
// it, 0 before its first. Worked out from the slide list, as `places:` is (place-groups.js),
// so a slide entered cold is set up as one reached in order. (MasterTalk's crossing slide was
// black opened directly: its collision ran only from the slide before it.)
export function stepsAt(decls, no) {
  const out = {};
  (decls || []).forEach((d, i) => {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return;
    for (const [k, v] of Object.entries(d)) {
      if (!Number.isFinite(Number(v)) || v === null || v === '' || typeof v === 'boolean') continue;
      if (!(k in out)) out[k] = 0;
      if (i < no) out[k] = Number(v);
    }
  });
  return out;
}

// tests only
export function _resetSteps() { state.clear(); pending.clear(); clock.t = 0; clearTimeout(gate.timer); gate.timer = 0; gate.on = false; gate.queued.clear(); }
