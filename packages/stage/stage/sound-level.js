// The master sound level (from Innoday's and Užsikrauk karjerai's
// setup/soundLevel.js, Oct 2026): a multiplier on every written volume, from
// silent to twice it, in tenths. The keys, the badge and the volumes of the
// media elements are stage/master-sound.js's; this holds the level. It sticks in
// this browser (localStorage) and crosses windows: a change in one window
// reaches the others through the `storage` event.
import { shared } from './shared.js';

const KEY = 'slidev-stage:sound';
const state = shared('sound-level', () => ({ level: read(), subs: new Set(), installed: false }));

function read() {
  try {
    const v = parseFloat(localStorage.getItem(KEY));
    return Number.isFinite(v) && v >= 0 && v <= 2 ? v : 1;
  } catch { return 1; }
}
function apply(v) {
  state.level = v;
  for (const f of state.subs) { try { f(v); } catch { /* a listener */ } }
}
// the multiplier on every written level (1: as written)
export const soundLevel = () => state.level;
// f(level) on every change → unsubscribe
export function onSoundLevel(f) { state.subs.add(f); return () => state.subs.delete(f); }
// Kept for 0.x callers: the master keys act on every page now (stage/master-sound.js),
// so there is no page left to give to the music. A no-op.
export const musicKeys = () => {};
// one step, 0..2 in tenths
export const stepLevel = (v, up) => Math.max(0, Math.min(2, Math.round((v + (up ? 0.1 : -0.1)) * 10) / 10));
// set the level, here and (through the `storage` event) in the other windows
export function setSoundLevel(v) {
  try { localStorage.setItem(KEY, String(v)); } catch { /* private mode */ }
  apply(v);
}
// tell every listener again, the level unchanged (the master mute changed)
export const refreshSound = () => apply(state.level);
// the other windows' changes
export function installSoundKeys() {
  if (typeof window === 'undefined' || state.installed) return;
  state.installed = true;
  addEventListener('storage', (e) => { if (e.key === KEY) apply(read()); });
}
