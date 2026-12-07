// The deck's music: one player per page (<StageSoundtrack> on each slide that
// wants it), each track a plain <audio> element on its own (never a MediaElementSource:
// a context keeps the output it opened on, and Licėjus, 2 Dec 2026, played its music to
// the Mac's speakers after the HDMI came, in silence), its clock read off the AudioContext. From Innoday's and Užsikrauk karjerai's setup/Soundtrack.vue
// (Oct 2026), with one change the finale taught: whatever has to land on the
// music is scheduled on the audio clock, never stepped on animation frames or
// timed off the world (whose clock fell behind on a long frame, and the
// accent missed).
//
//   music.track(src)                     → { e, level }: loaded, not played
//   music.track(src, { load: false })    the same, asked for no more than its metadata (until a later track(src))
//   music.unlock(src)                    (inside a press) played silent and paused, so a later play() may sound
//                                        (Safari); the file not loaded: its element let go of it again
//   music.prime(src)                     loaded, and unlocked as unlock() does
//   music.begin(src, level, { fade })    from its top, faded in; the old track out
//   music.crossfade(src, level, ms, { out }) from its top, an equal-power cross-fade (the old out over `out` ms)
//   music.fadeTo(level, ms)              the current track
//   music.set(track, level)              at once
//   musicClock(src?)                     → seconds into the playing track (the current
//                                          one, or the playing track whose path holds src),
//                                          null when none plays
//   music.accent(src, at, { level, call }) → cancel(): at `at` seconds of src, its level
//                                          set (on the context's clock) and/or call() run
//
// A level is as written, and is the element's volume; what sounds is it times the presenter's
// `+` / `-` (stage/master-sound.js, on the element's volume; stage/sound-level.js without it).
// A fade steps the element's volume on a 30 ms timer along equalPower. Without a running
// context (or before a gesture made it) the element's own time stands in for the clock.
import { shared } from './shared.js';
import { warmAudio } from './sound.js';
import { soundLevel } from './sound-level.js';
import { masterInstalled } from './master-sound.js';

const FADE_POINTS = 32;
const STEP_MS = 30;   // a fade's step: a timer, never an animation frame
// s the context-time clock may stray from the element's before it is taken again: more than the
// element's own update step (up to 250 ms in some browsers), less than any seek worth the name
export const REANCHOR = 0.3;

// an equal-power ramp, n points from → to: up along a sine, down along a cosine, so a
// track coming in and one going out over the same time keep the loudness between them
// (the talks' ramp took both along the sine, and a cross-fade dipped)
export function equalPower(from, to, n = FADE_POINTS) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = (i / (n - 1)) * Math.PI / 2;
    c[i] = to >= from ? from + (to - from) * Math.sin(k) : to + (from - to) * Math.cos(k);
  }
  c[n - 1] = to;
  return c;
}
// the context time at which the track was at its 0 s
export const anchorOf = (ctxNow, mediaT) => ctxNow - mediaT;
export const needsReanchor = (clockT, mediaT, tol = REANCHOR) => Math.abs(clockT - mediaT) > tol;

const later = (fn, ms) => setTimeout(fn, Math.max(0, ms));
const frame = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16));

// context(): the AudioContext or null (only the clock reads it); audio(url): a new media element;
// level(): the presenter's multiplier; url(src): where src is served
//
// A track's `level` is the level it is headed for, as written; what sounds now is read off its
// element's volume (a fade cut short starts from there, not from the last target). An accent is
// armed once its track sounds (`playing`), timed by the track's clock (the context's, anchored to
// the element's time) and re-timed when a seek or a restart moves that time; the track's level
// becomes the accent's when it lands. A fade drops a pending accent (the slide asked for
// something else); the presenter's `+` / `-` (relevel) keeps it, and a fade under way goes on to
// the new level.
//
// `elementLevel()`: the multiplier on a track's element volume, by default `level`. With the
// master sound control installed (stage/master-sound.js) that is 1: the control multiplies every
// element's volume itself, and the music's (`data-stage-music`) by the level, so a second factor
// here would square it.
export function createMusic({ context, audio, level = () => 1, elementLevel = level, url = (s) => s }) {
  const tracks = new Map();
  const m = { current: null, pending: null, held: null };
  const ctxOf = () => { const c = context?.(); return c && c.state !== 'closed' ? c : null; };
  const ampEl = (v) => Math.max(0, Math.min(1, v * elementLevel()));
  // the level sounding now, as written
  const levelNow = (t) => {
    const k = elementLevel();
    return k > 0 ? t.e.volume / k : t.level;
  };

  // ---- accents ----
  const dropAccent = (t) => {
    const a = t.accent;
    if (!a) return;
    clearTimeout(a.land);
    t.accent = null;
  };
  // time the pending accent by the track's clock: a timer for the seconds left on it, looked at
  // again when it goes off (a timer fires late, never early; one that fires early waits the rest)
  const aim = (t) => {
    const a = t.accent;
    if (!a || m.musicClock(t.src) == null) return;
    clearTimeout(a.land);
    const land = () => {
      if (t.accent !== a) return;
      const now = m.musicClock(t.src);
      if (now == null) return;   // the track is held (paused): `playing` → sounding → aim arms it again
      const left = a.at - now;
      if (left > 0.005) { a.land = later(land, left * 1000); return; }
      t.accent = null; m.set(t, a.lvl);
    };
    a.land = later(land, (a.at - m.musicClock(t.src)) * 1000);
  };
  // the arms waiting for a track to sound, and the accents to move when its time moves
  const sounding = (t) => { t.started = true; t.anchor = null; for (const f of [...t.waits]) f(); aim(t); };

  // load: false (rc.8 review) — a track only unlocked, not yet wanted: preload="metadata". A later
  // track(src) (a prime, a begin, a slide's load ahead) asks for it in full, and gives a parked
  // element (unlock()) its source back.
  m.track = (src, { load = true } = {}) => {
    let t = tracks.get(src);
    if (!t) {
      const e = audio(url(src)); e.preload = load ? 'auto' : 'metadata'; e.load?.();
      if (e.dataset) e.dataset.stageMusic = '1';   // the master sound control lets the music past 100 %
      t = { src, e, level: 1, anchor: null, started: false, timer: 0, step: 0, then: null, fadeEnd: 0, accent: null, waits: new Set(), loaded: load, parked: false };
      e.addEventListener?.('playing', () => sounding(t));
      e.addEventListener?.('seeked', () => { t.anchor = null; aim(t); });
      e.addEventListener?.('pause', () => { t.started = false; });
      tracks.set(src, t);
    } else if (load && !t.loaded) {
      t.loaded = true;
      t.e.preload = 'auto';
      if (t.parked) { t.parked = false; t.e.src = url(src); t.e.load?.(); }
    }
    return t;
  };
  m.tracks = () => [...tracks.values()];
  m.playing = (t = m.current) => !!t && !t.e.paused && !t.e.ended;

  // at once (a pending accent stays)
  m.set = (t, v) => {
    clearTimeout(t.timer); clearTimeout(t.step); t.timer = 0; t.step = 0; t.then = null; t.fadeEnd = 0;
    t.level = v;
    t.e.volume = ampEl(v);
  };
  // to `to` over ms, equal power, from what sounds now; then() once there. keep: the pending accent stays
  m.fade = (t, to, ms, then, { keep = false } = {}) => {
    const from = levelNow(t);
    clearTimeout(t.timer); clearTimeout(t.step); t.timer = 0; t.step = 0; t.then = then || null;
    if (!keep) dropAccent(t);
    t.level = to;
    if (ms > 0) {
      // the element's volume, stepped on a timer along the equal-power curve
      const t0 = Date.now();
      t.fadeEnd = t0 / 1000 + ms / 1000;
      const go = () => {
        const k = Math.min(1, (Date.now() - t0) / ms), x = k * Math.PI / 2;
        t.e.volume = ampEl(k >= 1 ? to : to >= from ? from + (to - from) * Math.sin(x) : to + (from - to) * Math.cos(x));
        if (k < 1 && t.level === to) t.step = later(go, STEP_MS); else t.step = 0;
      };
      go();
    } else { m.set(t, to); t.then = then || null; }
    if (then) t.timer = later(() => { t.timer = 0; t.then = null; then(); }, ms);
  };
  // the presenter's `+` / `-`: every track at its level times the new multiplier; a fade under
  // way goes on to it over what is left, an accent ahead stays
  m.relevel = () => {
    const n = Date.now() / 1000;
    for (const t of tracks.values()) {
      if (t.fadeEnd > n) m.fade(t, t.level, (t.fadeEnd - n) * 1000, t.then, { keep: true });
      else m.set(t, t.level);
    }
  };
  // the presenter's pause of the slide's clip holds the music; its play lets it go on (a pause
  // that is the clip's own end, or that comes with leaving the slide, is not the presenter's: the
  // caller's to tell, StageSoundtrack's)
  m.hold = () => {
    const t = m.current;
    if (!t || m.held || !m.playing(t)) return;
    m.held = t; t.e.pause();
  };
  m.unhold = () => {
    const t = m.held; m.held = null;
    if (t && m.current === t && t.e.paused && !t.e.ended) m.play(t);
  };
  m.play = (t) => {
    let p;
    try { p = t.e.play(); } catch (err) { p = Promise.reject(err); }
    p?.catch?.((err) => {
      // no press yet in this window: again on the next one
      console.warn('StageSoundtrack:', err?.message);
      m.pending = () => { try { t.e.play()?.catch?.(() => {}); } catch { /* refused again: the next press */ } };
    });
  };
  // Unlock a track for a later play(): a browser that wants a gesture for sound (Safari) lets an element play with
  // sound once it has played inside one. Called inside a press (a slide's entry, a key): an ordinary play at volume 0
  // (not a muted one: Safari does not count a muted play, and unmuting a playing element outside a press makes it
  // pause and rejects the promise), then a pause, unless the track was begun meanwhile. A refused one (no gesture)
  // is caught and tried again on the next call. → the track
  m.prime = (src) => {
    const t = m.track(src);
    if (t.unlocked || t.priming || m.playing(t)) return t;
    t.priming = true;
    const e = t.e;
    m.set(t, 0);
    const end = (ok) => {
      t.priming = false; t.unlocked = ok;
      if (ok && m.current !== t) e.pause();
    };
    try { const p = e.play(); if (p?.then) p.then(() => end(true), () => end(false)); else end(true); } catch { end(false); }
    return t;
  };
  // Unlock a track without loading it (rc.8 review): the first press in the audience's window unlocks every clipAt
  // track in the deck, so a slide brought from the presenter's window or a clicker focused on it (no press in this
  // window: Safari refuses the entry's own unlock) still has its music; only the current and the next slide's are
  // loaded (prime). The same silent play as prime's, at volume 0 (no blip: set before the play, and the track is
  // paused as soon as it plays), then the element lets go of its file (src removed, load()): once played, Chrome
  // and Safari buffer an element as preload="auto" whatever its attribute says, and a deck's tracks are megabytes
  // each, all loading beside the clip being watched. Safari keeps an element's unlock across a change of its
  // source. Not the current or a held track (their level is the music's), nor one that plays. → the track
  m.unlock = (src) => {
    const t = m.track(src, { load: false });
    if (t.unlocked || t.priming || m.playing(t) || t === m.current || t === m.held) return t;
    const e = t.e;
    if (t.parked) { t.parked = false; e.src = url(src); e.load?.(); }
    t.priming = true;
    m.set(t, 0);
    const end = (ok) => {
      t.priming = false; t.unlocked = ok;
      if (m.current === t) return;          // begun meanwhile: it plays on
      if (ok) e.pause();
      if (ok && !t.loaded) { t.parked = true; e.removeAttribute?.('src'); e.load?.(); }
    };
    try { const p = e.play(); if (p?.then) p.then(() => end(true), () => end(false)); else end(true); } catch { end(false); }
    return t;
  };
  const retire = (old, ms) => { if (old) m.fade(old, 0, ms, () => old.e.pause()); };
  const restart = (t, from) => { t.e.currentTime = from; t.anchor = null; t.started = false; };
  m.begin = (src, lvl, { fade = 2000, out = 1500 } = {}) => {
    const t = m.track(src), old = m.current;
    if (old && old !== t) retire(old, out);
    m.current = t; m.held = null; restart(t, 0);
    m.set(t, 0); m.play(t); m.fade(t, lvl, fade);
    return t;
  };
  // out: ms for the old track to go (default: the same as the new one's coming in)
  m.crossfade = (src, lvl, ms = 600, { from = 0, out = ms } = {}) => {
    const t = m.track(src), old = m.current;
    m.current = t; m.held = null; restart(t, from);
    m.set(t, 0); m.play(t); m.fade(t, lvl, ms);
    if (old && old !== t) retire(old, out);
    return t;
  };
  m.fadeTo = (lvl, ms = 1200, then) => { if (m.current) m.fade(m.current, lvl, ms, then); };

  const find = (src) => {
    if (src == null) return m.current;
    return tracks.get(src) || [...tracks.values()].find((t) => t.src.includes(src) && m.playing(t)) || null;
  };
  // the playing track's time, on the context's clock between the element's coarse updates
  // (the element's own until its first sample has sounded: no anchor from a silent start)
  m.musicClock = (src) => {
    const t = find(src);
    if (!m.playing(t)) return null;
    const c = ctxOf();
    if (!c || c.state !== 'running' || !t.started) return t.e.currentTime;
    if (t.anchor == null || needsReanchor(c.currentTime - t.anchor, t.e.currentTime)) t.anchor = anchorOf(c.currentTime, t.e.currentTime);
    return c.currentTime - t.anchor;
  };
  // at `at` s of src: its level set on the context's clock, and/or call() — once src sounds
  m.accent = (src, at, { level: lvl, call } = {}) => {
    let done = false, timer = 0, mine = null, levelled = false;
    const fire = () => { if (!done) { done = true; call?.(); } };
    const arm = () => {
      if (done) return;
      const t = tracks.get(src) || find(src);
      if (t) t.waits.delete(arm);
      if (!t || !t.started || m.musicClock(src) == null) {
        if (t) t.waits.add(arm);
        timer = later(arm, 40);
        return;
      }
      clearTimeout(timer);
      // the level is armed once (a re-arm after a hold leaves it to aim(), which `playing` runs)
      if (lvl != null && !levelled) { levelled = true; dropAccent(t); mine = t.accent = { at, lvl, when: 0, land: 0 }; aim(t); }
      if (!call) return;
      const now = m.musicClock(src);
      if (now >= at) return fire();
      // a timer to just before, then frames on the music's own clock
      // no clock is a held (paused) track, not one past the second: wait for it to sound again (rc.6)
      const close = () => { const n = m.musicClock(src); if (n == null) arm(); else if (n >= at) fire(); else timer = frame(close); };
      timer = later(close, (at - now) * 1000 - 30);
    };
    arm();
    return () => {
      done = true; clearTimeout(timer);
      const t = tracks.get(src) || find(src);
      if (t) { t.waits.delete(arm); if (mine && t.accent === mine) dropAccent(t); }
    };
  };
  return m;
}

// (rc.8) The clip being watched loads first. While the current slide's clips are short of their
// buffer, slidev-addon-videos' VideoPlayer sets html[data-video-buffering] (its
// components/video-dust/buffer.js); the music loads nothing ahead of need meanwhile. Before
// rc.8 every press primed (played silent, so loaded in full) every clipAt track in the deck,
// and on a 12–20 Mbit/s line MasterTalk's zoom stalled under four tracks it did not need yet.
export const clipsBuffering = (doc = typeof document !== 'undefined' ? document : null) => !!doc?.documentElement?.dataset?.videoBuffering;
// fn() now, or once no clip is buffering → cancel()
export function afterClips(fn, doc = typeof document !== 'undefined' ? document : null) {
  if (!clipsBuffering(doc) || typeof MutationObserver === 'undefined') { fn(); return () => {}; }
  const mo = new MutationObserver(() => { if (!clipsBuffering(doc)) { mo.disconnect(); fn(); } });
  mo.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-video-buffering'] });
  return () => mo.disconnect();
}
// the clipAt tracks a press unlocks (cues: src → the pages that cue it): the current slide's
// always (Safari wants the gesture; the slide waits on its track), the next slide's only when
// no clip is buffering (`open`), none further ahead
export function cuesToPrime(cues, current, open) {
  const out = [];
  for (const [src, pages] of cues) if (pages.has(current) || (open && pages.has(current + 1))) out.push(src);
  return out;
}
// (rc.8 review) whether a key press takes the deck on to the next slide (Slidev's own keys,
// setup/shortcuts.ts): ↓ and ⇧→ always, →, Space and PageDown from the slide's last click. That press
// primes the next slide's clipAt tracks whatever the clips are doing: the slide it brings waits on them.
export function leavesForward({ key, code, shiftKey = false, clicks = 0, clicksTotal = 0 } = {}) {
  if (key === 'ArrowDown' || (key === 'ArrowRight' && shiftKey)) return true;
  const next = key === 'ArrowRight' || key === 'PageDown' || ((key === ' ' || code === 'Space') && !shiftKey);
  return next && clicks >= clicksTotal;
}
// (rc.8 review) a slide's files that wait for a press or a second (its drop's, its click's, its clipAt
// track) load ahead only while it is the current slide or the next, once no clip is buffering: not all
// at once on mounting (every slide mounts within ~3 s, and the whole deck's files came down together
// beside the clip being watched)
export const loadsAhead = (current, page) => current === page || current === page - 1;

// The page's player: the stage's context and output, the presenter's level.
const page = shared('music', () => ({ m: null }));
export const music = new Proxy({}, {
  get(_, k) {
    page.m ||= createMusic({
      context: () => warmAudio(),
      audio: (u) => new Audio(u),
      elementLevel: () => (masterInstalled() ? 1 : soundLevel()),
      url: (p) => (p.startsWith('/') || /^https?:/.test(p) ? p : (import.meta.env?.BASE_URL || '/') + p),
    });
    const v = page.m[k];
    return typeof v === 'function' ? v.bind(page.m) : v;
  },
  set(_, k, v) { music.current; page.m[k] = v; return true; },
});
export const musicClock = (src) => (page.m ? page.m.musicClock(src) : null);
