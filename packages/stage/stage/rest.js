// A slide whose picture is the page's own (looping videos in tiles, a full-frame photograph over a black world) rests
// the world under it, so the GPU is the page's and the frame-rate guard is not fed frames the world did not cost:
//
//   space: { rest: true }     the world rests REST_AFTER_S after the slide is entered (as under a covering clip);
//   space: { rest: 1.5 }      …after that many seconds
//   <StageRest />             the same from a component on the slide, while its slide is the live one
//
// Before it rests the world stands where the slide settles; the slide's rate and ambient ramps run out first, two
// seconds at most (an ambient easing to 0 rests black). The next slide wakes it at once. From LPPM's RestWorld.vue
// (16 Dec 2026), which said it by sending the videos addon's cover event from a 0 ms timeout.
import { shared } from './shared.js';

export const REST_AFTER_S = 0.6;
export const REST_RAMP_MAX_S = 2;

// a slide's `space.rest` → seconds after entry, or null (no rest)
export function restOf(r) {
  if (r === true) return REST_AFTER_S;
  if (r === false || r == null || r === '' || typeof r === 'boolean') return null;
  const n = Number(r);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

// ms from entry to the rest: the slide's wait, or the ramps still running (at most REST_RAMP_MAX_S), whichever is longer
export const restDelayMs = (after, rampsLeftS) =>
  Math.round(1000 * Math.max(after, Math.min(REST_RAMP_MAX_S, Number.isFinite(rampsLeftS) ? Math.max(0, rampsLeftS) : 0)));

// <StageRest>'s claims, one count per page whichever copy of the package claims (stage/shared.js)
const claims = shared('rest-claims', () => ({ n: 0, fns: new Set() }));
const notify = () => { for (const fn of claims.fns) { try { fn(claims.n > 0); } catch { /* a listener's */ } } };
export function claimRest() {
  let held = true;
  claims.n++;
  notify();
  return () => { if (!held) return; held = false; claims.n = Math.max(0, claims.n - 1); notify(); };
}
export const restClaimed = () => claims.n > 0;
export function onRestChange(fn) { claims.fns.add(fn); return () => claims.fns.delete(fn); }
