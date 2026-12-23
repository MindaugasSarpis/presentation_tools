// How the stage runs for the room: live (the world), recorded (the slides' plates, the world
// resting under them), light (the cheapest: plates, else the living still; no post-processing, 30 fps)
// and print (the stills, as export has always done). One mode per deck session, in every window.
//
// - `modeLayer` is the table that says what stands under a slide in a mode (read by
//   recorded.js layerNow, which Stage.vue's `layer` is);
// - `createModeStore` holds the mode across windows: a BroadcastChannel `slidev-stage:mode`, and
//   localStorage `slidev-stage:mode` ("mode|time", fresh for half an hour) as the fallback for a new window;
//   the tab's own sessionStorage (same key) keeps it over a reload mid-talk, whatever its age, and ends with
//   the tab: read first; each access in try/catch; a window starts at its tab's mode, else a fresh stored one,
//   else `live`, asks the others and takes their mode;
// - `installModes` is installed from setup/main.ts, so it works in every window, the presenter's
//   too (where the stage draws no world): the `R` key (recorded, and back to live) and `L` (live), in the
//   capture phase like master-sound.js; `html[data-stage-mode]`; a badge on every change (the audience
//   window briefly, as the sound badge) and a small corner label in the presenter window;
//   `slidev-stage:heat` with count 2 sets `recorded` (why `heat`);
// - `frameSkip` is the frame cap's rule (space.setMaxFps), pure so node can hold it to account.
// `R` in a deck with no plates at all does not switch: the badge says so (`noPlates`).
// A mode left less than 30 minutes before (a rehearsal) starts the talk in that mode; the presenter's corner label says which.
// Words: `stage.sound.labels` (shared with the sound badge): live, recorded, light, noPlates.
// Pure where it can be (test/modes.test.mjs); the page's behaviour is the venue suite's `recorded-key`.
import { plateUrls } from './fallback.js';

export const MODES = ['live', 'recorded', 'light', 'print'];
const KEY = 'slidev-stage:mode';
const SLOT = Symbol.for('slidev-stage/modes');
const FRESH_MS = 30 * 60 * 1000;

export const MODE_LABELS = { live: 'Live', recorded: 'Recorded', light: 'Light', print: 'Print', noPlates: 'No recordings in this deck' };
export const modeLabel = (key, labels = {}) => ({ ...MODE_LABELS, ...(labels && typeof labels === 'object' ? labels : {}) })[key] ?? String(key);

// What stands under a slide in a mode. base: the stage's own layer (a fallback's wins over live and
// recorded); hasPlate: this slide's plate can play.
export function modeLayer({ mode = 'live', base = 'world', hasPlate = false } = {}) {
  if (mode === 'print') return 'still';
  if (base !== 'world' && base !== 'world-floor') return base;   // a fallback stands (world-floor, reduced motion's, is a running world)
  if (mode === 'recorded') return hasPlate ? 'plate' : 'world-floor';
  if (mode === 'light') return hasPlate ? 'plate' : 'living';
  return base;
}

const safe = (f, d = null) => { try { return f(); } catch { return d; } };

// session: the tab's storage (by default sessionStorage where storage is the page's own, none where a caller gave one)
export function createModeStore({ channel = 'slidev-stage:mode', storage, session, now = Date.now } = {}) {
  const st = storage === undefined ? safe(() => globalThis.localStorage) : storage;
  const tab = session === undefined ? (storage === undefined ? safe(() => globalThis.sessionStorage) : null) : session;
  let mode = 'live';
  const listeners = new Set();
  const parse = (from) => String(safe(() => from?.getItem(KEY), '') ?? '').split('|');
  const read = () => {
    const [s] = parse(tab);
    if (MODES.includes(s)) return s;   // this tab's mode, over a reload
    const [m, t] = parse(st);
    return MODES.includes(m) && now() - Number(t) < FRESH_MS ? m : null;
  };
  const keep = (m) => { safe(() => tab?.setItem(KEY, `${m}|${now()}`)); };
  const write = (m) => { safe(() => st?.setItem(KEY, `${m}|${now()}`)); };
  mode = read() ?? 'live';
  const take = (m, why) => {
    if (!MODES.includes(m) || m === mode) return false;
    mode = m;
    keep(m);   // every change this tab takes, its own or another window's
    for (const f of [...listeners]) safe(() => f(m, why));
    return true;
  };
  let ch = null;
  if (channel) {
    ch = safe(() => new globalThis.BroadcastChannel(channel));
    safe(() => ch?.unref?.());
    if (ch) {
      ch.onmessage = (e) => {
        const d = e.data || {};
        if (d.hello) { if (mode !== 'live') safe(() => ch.postMessage({ mode, why: 'sync' })); return; }
        take(d.mode, d.why || 'sync');
      };
      safe(() => ch.postMessage({ hello: true }));
    }
  }
  const onStorage = (e) => { if (e?.key === KEY) { const m = String(e.newValue ?? '').split('|')[0]; take(m, 'sync'); } };
  safe(() => globalThis.addEventListener?.('storage', onStorage));
  return {
    get: () => mode,
    set(m, why = 'key') {
      if (!take(m, why)) return;
      write(m);
      safe(() => ch?.postMessage({ mode: m, why }));
    },
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    close() { safe(() => ch?.close()); safe(() => globalThis.removeEventListener?.('storage', onStorage)); listeners.clear(); },
  };
}

// the page's one store (this or another copy of the package shares it)
export function modeStore() {
  const w = globalThis;
  if (!w[SLOT]) w[SLOT] = { store: createModeStore() };
  return w[SLOT].store;
}

// the key's meaning: 'r' (recorded, and back), 'l' (live), or null (a modified press, typing in a field)
export function modeKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return null;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return null;
  const k = String(e.key || '').toLowerCase();
  return k === 'r' || k === 'l' ? k : null;
}

// a key's effect → { mode, noPlates }: R in `recorded` goes back to live; R elsewhere goes to recorded
// unless the deck has no plates at all (hasPlates() false: no switch)
// The probe runs once (its answer is kept, a promise shared by presses made meanwhile), and R is applied
// to the mode the store is in when it answers, not the one it was in when pressed.
const probes = new WeakMap(), presses = new WeakMap();
export async function pressMode(k, { store, hasPlates }) {
  const seq = (presses.get(store) || 0) + 1;
  presses.set(store, seq);
  const done = () => ({ mode: store.get(), noPlates: false });
  if (k === 'l') { store.set('live', 'key'); return done(); }
  if (store.get() === 'recorded') { store.set('live', 'key'); return done(); }
  let has = true;
  if (hasPlates) {
    if (!probes.has(hasPlates)) probes.set(hasPlates, Promise.resolve().then(() => hasPlates()).catch(() => true));
    has = await probes.get(hasPlates);
  }
  if (has === false) probes.delete(hasPlates);   // a no is asked again next time (files may arrive)
  if (presses.get(store) !== seq) return done();   // a later press (a second R, an L) was made while the probe ran: it is the one that counts
  if (has === false) return { mode: store.get(), noPlates: true };
  if (store.get() === 'recorded') return done();
  store.set('recorded', 'key');
  return done();
}

// Does the deck have any plate? Off in config: no. A release holds them (not knowable without
// trying): yes. Else the deck's own files: slides' plates are asked for one at a time (HEAD), until one answers
// (a server that answers every path with its page does not count). `limit` slides at most.
// From file:// (the venue zip) fetch refuses every file: a plate answers by loading as a <video>.
export async function probePlates({ dir, total = 0, base = '/', remote = '', fetch = globalThis.fetch, limit = 40, fromFile = globalThis.location?.protocol === 'file:', loads = videoLoads } = {}) {
  if (!dir) return false;
  // one base or the bases in order (fallback.js plateRemotes); [] is none, as '' was (Cloudflare review 5)
  if (Array.isArray(remote) ? remote.some((r) => typeof r === 'string' && r) : remote) return true;
  const last = Math.min(total > 0 ? total : limit, limit);
  for (let n = 1; n <= last; n++) {
    const url = plateUrls(dir, n, { base })[0];
    if (!url) continue;
    try {
      if (fromFile) { if (await loads(url)) return true; continue; }
      const r = await fetch(url, { method: 'HEAD' });
      if (r.ok && !/text\/html/i.test(r.headers?.get?.('content-type') || '')) return true;
    } catch { /* offline, blocked: no */ }
  }
  return false;
}
// Whether a file loads as a video (its metadata arrives), within `ms`: the probe where fetch cannot ask.
export function videoLoads(url, ms = 4000, doc = globalThis.document) {
  return new Promise((done) => {
    const v = doc.createElement('video');
    const end = (ok) => { clearTimeout(t); v.removeAttribute('src'); v.load(); done(ok); };
    const t = setTimeout(() => end(false), ms);
    v.preload = 'metadata'; v.muted = true;
    v.addEventListener('loadedmetadata', () => end(true), { once: true });
    v.addEventListener('error', () => end(false), { once: true });
    v.src = url;
  });
}

// The frame cap's rule: skip this rAF when less than a frame of the cap has passed since the last
// rendered one (sinceMs), within `slack` ms of a vsync that lands early. null or 0: no cap.
// The frame-rate guard's verdict (space.js: fewer than 40 fps over its window): under a cap the cap's
// own rate is not slow, so the line is 80 % of it where that is lower.
export const guardSlow = (fps, maxFps) => fps < (Number.isFinite(maxFps) && maxFps > 0 ? Math.min(40, 0.8 * maxFps) : 40);
export const frameSkip = (sinceMs, fps, slack = 2) => Number.isFinite(fps) && fps > 0 && sinceMs < 1000 / fps - slack;

// ---- the page: keys, the badge, the corner label, html[data-stage-mode], the heat's word ----------------
export function installModes({ labels = {}, hasPlates, isPresenter = () => false, store = modeStore(), win = globalThis } = {}) {
  const w = win;
  const doc = () => w.document;
  const html = () => doc()?.documentElement;
  let badge = null, corner = null, timer = 0;
  const mark = () => { const h = html(); if (h) h.dataset.stageMode = store.get(); };
  const style = (el, extra) => Object.assign(el.style, { position: 'fixed', zIndex: 2147483000, color: '#fff', background: 'rgba(0,0,0,0.72)', pointerEvents: 'none', ...extra });
  const show = (text) => {
    const d = doc();
    if (!d?.body) return;
    if (!badge || !badge.isConnected) {
      badge = d.createElement('div');
      badge.className = 'stage-mode-badge';
      badge.setAttribute('aria-live', 'polite');
      style(badge, { right: '16px', bottom: '64px', padding: '6px 12px', borderRadius: '6px', font: '600 15px/1.2 system-ui, sans-serif', transition: 'opacity 0.3s', opacity: '0' });
      d.body.appendChild(badge);
    }
    badge.textContent = text;
    badge.style.opacity = '1';
    clearTimeout(timer);
    timer = setTimeout(() => { badge.style.opacity = '0'; }, 1400);
  };
  // the presenter window always shows what the audience's window is in
  const refresh = () => {
    mark();
    const d = doc();
    if (!d?.body) return;
    const on = !!safe(() => isPresenter());
    if (on && (!corner || !corner.isConnected)) {
      corner = d.createElement('div');
      corner.className = 'stage-mode-label';
      style(corner, { left: '12px', bottom: '12px', padding: '2px 8px', borderRadius: '4px', font: '600 12px/1.3 system-ui, sans-serif', opacity: '0.85' });
      d.body.appendChild(corner);
    }
    if (corner) { corner.style.display = on ? 'block' : 'none'; corner.textContent = modeLabel(store.get(), labels); }
  };
  mark();
  const off = store.on((m) => { refresh(); show(modeLabel(m, labels)); });
  const onKey = (e) => {
    const k = modeKey(e);
    if (!k) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const before = store.get();
    // a change shows its own badge (the store's listener, in every window); a press that changes nothing says where it stands
    pressMode(k, { store, hasPlates }).then((r) => { if (r.noPlates) show(modeLabel('noPlates', labels)); else if (r.mode === before) show(modeLabel(r.mode, labels)); }).catch(() => {});
  };
  w.addEventListener?.('keydown', onKey, true);   // capture: before a slide's own listener
  // a second heat in one world: the machine will not hold the live world, so the recording takes over
  const onHeat = (e) => { if (e.detail?.count >= 2 && store.get() === 'live') store.set('recorded', 'heat'); };
  w.addEventListener?.('slidev-stage:heat', onHeat);
  refresh();
  const uninstall = () => {
    w.removeEventListener?.('keydown', onKey, true);
    w.removeEventListener?.('slidev-stage:heat', onHeat);
    off(); clearTimeout(timer); badge?.remove(); corner?.remove();
    const h = html(); if (h) delete h.dataset.stageMode;
  };
  uninstall.refresh = refresh;
  return uninstall;
}
