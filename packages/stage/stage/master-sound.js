// One master sound control, in every window and on every slide (Licėjus, 2 Dec 2026: `+` / `-`
// did nothing, because each slide gave the keys to the music and the clips never heard them).
//
// - `+` (or `=`) and `-` (or `_`) step the level (stage/sound-level.js: 0 to 2× in tenths), `0`
//   mutes and unmutes; the press is taken in the capture phase, before a slide's own listener;
// - what a media element sounds at is what the page wrote to its `volume` (the base, kept as
//   `el.__base`) times the level: a clip is capped at what was written (above 100 % only the music
//   gets louder), the music (an element with `data-stage-music`) goes to 2×, never past full;
// - the effects (the collision, the hum, the whoosh, the rise, a deck's ctx.audio()) go out through
//   stage/sound.js stageOut, whose gain follows the level (capped at what was written, as a clip) and the mute;
// - a clip's player (root components/VideoPlayer.vue) leaves `+` / `-` alone while this is installed;
// - the level crosses windows through sound-level.js, the mute through a BroadcastChannel
//   `slidev-stage:master`; a badge shows every change in every window;
// - a change of the machine's audio outputs (stage/sound.js watchOutputs: not a camera's or an input's) shows the
//   badge in every window, naming the output where the browser shows it (`output`, `outputChanged`), as the music
//   and the effects move to it; not under the recorder (`__stageMaxDt`).
//
// The page's own `el.volume` reads what it wrote; `el.__nativeVolume` reads what the element sounds at.
import { soundLevel, onSoundLevel, stepLevel, setSoundLevel, refreshSound, installSoundKeys } from './sound-level.js';
import { watchOutputs } from './sound.js';

const SLOT = Symbol.for('slidev-stage/master-sound');
const round = (x) => Math.round(x * 1e6) / 1e6;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// the key's meaning, or null (a modified press, or typing in a field)
export function masterKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return null;
  if (e.key === '+' || e.key === '=') return 'up';
  if (e.key === '-' || e.key === '_') return 'down';
  if (e.key === '0') return 'mute';
  return null;
}

// what an element sounds at, 0..1: `base` is what the page wrote
export function mediaVolume(base, level, muted, kind) {
  if (muted) return 0;
  const b = clamp01(base);
  return round(kind === 'music' ? Math.min(1, b * level) : Math.min(b, b * level));
}

// installed in this page (this or another copy of the package)?
export const masterInstalled = () => !!globalThis[SLOT];
export const masterMuted = () => !!globalThis[SLOT]?.muted();

export const SOUND_LABELS = { level: 'Sound {n} %', off: 'Sound off', output: 'Sound: {name}', outputChanged: 'Sound output changed' };
// the output badge's words: the output's name where there is one
export const outputText = (name, labels = {}) => {
  const L = { ...SOUND_LABELS, ...(labels && typeof labels === 'object' ? labels : {}) };
  return name ? String(L.output).replace('{name}', name) : String(L.outputChanged);
};

export function installMasterSound({ labels = {}, mediaDevices = globalThis.navigator?.mediaDevices } = {}) {
  const w = globalThis;
  if (w[SLOT]) return w[SLOT].uninstall;
  const L = { ...SOUND_LABELS, ...(labels && typeof labels === 'object' ? labels : {}) };
  const M = w.HTMLMediaElement?.prototype;
  let muted = false;
  const text = () => (muted ? L.off : L.level.replace('{n}', String(Math.round(soundLevel() * 100))));

  // ---- the volumes ----
  const seen = new Set();   // WeakRefs of every element that played or had its volume set
  const refs = new WeakMap();
  // the first sight of an element fixes its base (what the page left it at), before any apply attenuates it
  const track = (el) => { if (!refs.has(el)) { const r = new WeakRef(el); refs.set(el, r); seen.add(r); el.__base ??= native.get.call(el); } };
  const native = M && Object.getOwnPropertyDescriptor(M, 'volume');
  const kindOf = (el) => (el.dataset && el.dataset.stageMusic !== undefined ? 'music' : 'clip');
  const sounding = (el, base) => mediaVolume(base, soundLevel(), muted, kindOf(el));
  const apply = (el) => { try { track(el); native.set.call(el, sounding(el, el.__base ?? native.get.call(el))); } catch { /* an element not ready */ } };
  const reapply = () => {
    for (const r of [...seen]) { const el = r.deref(); if (!el) seen.delete(r); else apply(el); }
    for (const el of w.document?.querySelectorAll?.('video,audio') || []) { track(el); apply(el); }
  };
  let oldPlay = null;
  if (M && native) {
    Object.defineProperty(M, 'volume', {
      configurable: true,
      get() { return this.__base ?? native.get.call(this); },
      set(v) {
        if (!(v >= 0 && v <= 1)) return native.set.call(this, v);   // out of range: the browser's own error
        track(this); this.__base = v; native.set.call(this, sounding(this, v));
      },
    });
    Object.defineProperty(M, '__nativeVolume', { configurable: true, get() { return native.get.call(this); } });
    oldPlay = M.play;
    M.play = function (...a) { track(this); apply(this); return oldPlay.apply(this, a); };
  }

  // ---- the badge, in every window ----
  let badge = null, timer = 0;
  const show = (words = text()) => {
    const d = w.document;
    if (!d?.body) return;
    if (!badge || !badge.isConnected) {
      badge = d.createElement('div');
      badge.className = 'stage-sound-badge';
      badge.setAttribute('aria-live', 'polite');
      Object.assign(badge.style, { position: 'fixed', right: '16px', bottom: '16px', zIndex: 2147483000, padding: '6px 12px', borderRadius: '6px',
        font: '600 15px/1.2 system-ui, sans-serif', color: '#fff', background: 'rgba(0,0,0,0.72)', transition: 'opacity 0.3s', opacity: '0', pointerEvents: 'none' });
      d.body.appendChild(badge);
    }
    badge.textContent = words;
    badge.style.opacity = '1';
    clearTimeout(timer);
    timer = setTimeout(() => { badge.style.opacity = '0'; }, 1400);
  };

  // every change, whichever window made it: the volumes follow, the badge shows
  installSoundKeys();   // another window's level change
  const off = onSoundLevel(() => { reapply(); show(); });
  // the outputs changed: say where the sound goes now (the recorder films the deck: no badge in its frames)
  const offOutputs = watchOutputs({ mediaDevices, onChange: (name) => { if (!w.__stageMaxDt) show(outputText(name, labels)); } });
  let channel = null;
  try {
    channel = new w.BroadcastChannel('slidev-stage:master');
    channel.onmessage = (m) => { if (typeof m.data?.muted === 'boolean' && m.data.muted !== muted) { muted = m.data.muted; refreshSound(); } };
  } catch { /* no BroadcastChannel: the mute stays in this window */ }
  const setMuted = (v) => { muted = v; try { channel?.postMessage({ muted }); } catch { /* closed */ } refreshSound(); };

  const onKey = (e) => {
    const k = masterKey(e);
    if (!k) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (k === 'mute') return setMuted(!muted);
    if (k === 'up' && muted) setMuted(false);
    setSoundLevel(stepLevel(soundLevel(), k === 'up'));
  };
  w.addEventListener?.('keydown', onKey, true);   // capture: before a slide's own listener

  const uninstall = () => {
    w.removeEventListener?.('keydown', onKey, true);
    off(); offOutputs(); try { channel?.close(); } catch { /* closed */ }
    clearTimeout(timer); badge?.remove();
    if (M && native) {
      const els = [...seen].map((r) => r.deref()).filter(Boolean);
      Object.defineProperty(M, 'volume', native);
      for (const el of els) { try { native.set.call(el, el.__base); } catch { /* gone */ } delete el.__base; }
      M.play = oldPlay; delete M.__nativeVolume; }
    delete w[SLOT];
  };
  w[SLOT] = { muted: () => muted, uninstall };
  return uninstall;
}
