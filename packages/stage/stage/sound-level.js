// The master sound level (from Innoday's and Užsikrauk karjerai's
// setup/soundLevel.js, Oct 2026): a multiplier on every written volume, from
// silent to twice it, in tenths. The keys, the badge and the volumes of the
// media elements are stage/master-sound.js's; this holds the level. It sticks in
// this browser (localStorage) and crosses windows: a change in one window
// reaches the others through the `storage` event and, where storage is blocked
// (a private window, a locked-down venue browser), through the BroadcastChannel
// `slidev-stage:master` (`{ level }`, beside the mute's `{ muted }`). A window
// takes a level it does not have already, from whichever comes first, and never
// passes it on: no loops.
import { shared } from './shared.js';

const KEY = 'slidev-stage:sound';
const CHANNEL = 'slidev-stage:master';
const state = shared('sound-level', () => ({ level: read(), subs: new Set(), installed: false, channel: undefined }));
const valid = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 2;

function read() {
  try {
    const v = parseFloat(localStorage.getItem(KEY));
    return valid(v) ? v : 1;
  } catch { return 1; }
}
// another window's level: taken once (the storage event and the channel both bring it)
function receive(v) { if (valid(v) && v !== state.level) apply(v); }
// the page's channel, opened once (null where there is none)
function channel() {
  if (state.channel !== undefined) return state.channel;
  state.channel = null;
  try {
    const ch = new globalThis.BroadcastChannel(CHANNEL);
    try { ch.unref?.(); } catch { /* not node */ }
    ch.onmessage = (m) => receive(m?.data?.level);
    state.channel = ch;
  } catch { /* no BroadcastChannel: storage alone */ }
  return state.channel;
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
// set the level, here and (through the `storage` event and the channel) in the other windows
export function setSoundLevel(v) {
  try { localStorage.setItem(KEY, String(v)); } catch { /* private mode */ }
  try { channel()?.postMessage({ level: v }); } catch { /* closed */ }
  apply(v);
}
// tell every listener again, the level unchanged (the master mute changed)
export const refreshSound = () => apply(state.level);
// the other windows' changes
export function installSoundKeys() {
  if (typeof window === 'undefined' || state.installed) return;
  state.installed = true;
  addEventListener('storage', (e) => { if (e.key === KEY) receive(read()); });
  channel();
}
