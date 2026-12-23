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
//   music.track(src, { load: false })    the same, its file not asked for (until a later track(src))
//   music.unlock(src)                    (inside a press) its element played silent and paused, so a later play()
//                                        may sound (Safari); its file not loaded
//   music.prime(src)                     loaded, and unlocked
//   music.unlockAll()                    (inside a press) every track unlocked, and SPARES elements unlocked for
//                                        the tracks made later
//   music.begin(src, level, { fade })    from its top, faded in; the old track out
//   music.crossfade(src, level, ms, { out }) from its top, an equal-power cross-fade (the old out over `out` ms)
//   music.fadeTo(level, ms)              the current track
//   music.set(track, level)              at once
//   musicClock(src?)                     → seconds into the playing track (the current
//                                          one, or the playing track whose path holds src),
//                                          null when none plays
//   music.voiceAt(src, s)                → the effects context's time at which a Web Audio voice started sounds
//                                          on s seconds of src (its output delay taken off: music.musicLatency())
//   music.accent(src, at, { level, call }) → cancel(): at `at` seconds of src, its level
//                                          set (on the context's clock) and/or call() run
//
// A level is as written, and is the element's volume; what sounds is it times the presenter's
// `+` / `-` (stage/master-sound.js, on the element's volume; stage/sound-level.js without it).
// A fade steps the element's volume on a 30 ms timer along equalPower. Without a running
// context (or before a gesture made it) the element's own time stands in for the clock.
import { shared } from './shared.js';
import { warmAudio, effectsContext } from './sound.js';
import { soundLevel } from './sound-level.js';
import { masterInstalled } from './master-sound.js';
import { reportMusic, resink } from './sound-status.js';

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

// (rc.10) A track's clock: the context's time less an anchor, the anchor read off the element. An element's currentTime
// is what it plays out now (Chromium counts its output's delay in), but read on the main thread it jitters by tens of
// ms, and while its output starts, after `playing`, it crawls and then catches up. Up to rc.9 the anchor was one
// reading, the first after `playing`, and was taken again only when 0.3 s off: in Chromium the clock then ran 87-106 ms
// ahead of the element and of its sound for the whole track (LPPM's finale, 16 Dec 2026: a Web Audio boom on it came
// 33-39 ms early, the context's own output delay making up the rest). Now the anchor is the median of the readings over
// the last CLOCK_WINDOW s (those of the first CLOCK_SETTLE s after `playing` only while there are no others); for
// CLOCK_FREE s it follows them at once, after that it moves at most CLOCK_SLEW s a second (the clock runs at 98-102 %:
// smooth for the world on `clock: music`, never back), and a reading more than REANCHOR off (a seek, a stall) is taken
// at once. read(now, e): now the context's time, e the element's; reset(now): from `playing`.
export const CLOCK_WINDOW = 2;
export const CLOCK_SETTLE = 0.3;
export const CLOCK_FREE = 1.5;
export const CLOCK_SLEW = 0.02;
const median = (xs) => { const a = [...xs].sort((x, y) => x - y), n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
export function trackClock() {
  let reads = [], lastE = null, since = null, anchor = null, at = null;
  return {
    reset(now = null) { reads = []; lastE = null; anchor = null; at = null; since = now; },
    read(now, e) {
      if (since == null) since = now;
      if (e !== lastE || !reads.length) { lastE = e; reads.push([now, now - e]); }
      while (reads.length > 1 && reads[0][0] < now - CLOCK_WINDOW) reads.shift();
      let use = reads.filter((r) => r[0] >= since + CLOCK_SETTLE);
      if (use.length < 3) use = reads;
      const target = median(use.map((r) => r[1]));
      if (anchor == null || now - since < CLOCK_FREE || Math.abs(target - anchor) > REANCHOR) anchor = target;
      else { const k = Math.max(0, now - at) * CLOCK_SLEW; anchor += Math.max(-k, Math.min(k, target - anchor)); }
      at = now;
      if (needsReanchor(now - anchor, e)) { reads = [[now, now - e]]; anchor = now - e; }
      return now - anchor;
    },
  };
}

// (rc.10) The delay from a context's currentTime to its sound leaving the machine: baseLatency + outputLatency where the
// browser reports them (Chromium, Firefox), else currentTime less the output timestamp's contextTime (Safari), else 0.
// Anything outside 0..0.5 s is not believed (0). It changes with the output (an HDMI plugged): read it when needed.
export const OUTPUT_DELAY_MAX = 0.5;
export function outputDelay(c) {
  if (!c) return 0;
  const ok = (x) => Number.isFinite(x) && x >= 0 && x <= OUTPUT_DELAY_MAX;
  const base = ok(c.baseLatency) ? c.baseLatency : 0;
  if (Number.isFinite(c.outputLatency)) return ok(c.outputLatency) && ok(base + c.outputLatency) ? base + c.outputLatency : 0;
  let ts = null;
  try { ts = c.getOutputTimestamp?.(); } catch { /* none */ }
  if (ts && ts.contextTime > 0) { const d = c.currentTime - ts.contextTime; return ok(d) ? d : 0; }
  return base;
}

const later = (fn, ms) => setTimeout(fn, Math.max(0, ms));

// (rc.8 review) What an unlock plays when it does not play the track's own file: a twentieth of a second of
// silence, a WAV in the page. Nothing to hear whatever the volume (iOS and iPadOS ignore an element's volume, so an
// unlock at volume 0 would sound there), and nothing to download. Not a muted play: Safari does not count one.
function silenceWav(n = 400, rate = 8000) {
  const b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const tag = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  tag(0, 'RIFF'); v.setUint32(4, 36 + n, true); tag(8, 'WAVE'); tag(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true); tag(36, 'data'); v.setUint32(40, n, true);
  b.fill(128, 44);   // 8-bit PCM's zero
  let str = '';
  for (const x of b) str += String.fromCharCode(x);
  return `data:audio/wav;base64,${btoa(str)}`;
}
export const SILENCE = silenceWav();
// an unlock's play that has not settled by then (a stalled fetch) is given up: the element paused and let go (rc.8 review)
export const UNLOCK_MS = 3000;
// elements each press unlocks with no track yet: a track made later (a slide mounted after the press, a drop's or a
// click's file, a `start` track begun from the presenter's window) takes one, and may sound without a press of its own
export const SPARES = 12;
// (rc.11) The current track's watch. WebKit's media player (seen on Linux, its GStreamer backend, CI 22 Dec 2026) can
// say it plays (`playing`, not paused, play() resolved) and then wait for good with a minute of the file buffered, its
// clock at 0.003 s: LPPM (21 Dec 2026, a Mac over HDMI) heard the clips and not the music, and nothing said so. A track
// whose clock stands still while it should play is reloaded at its second and played again: STUCK_MS after the player
// has what it needs and still does not play (readyState HAVE_FUTURE_DATA or more, or its fetch idle, with a second or
// more buffered past its second: WebKit stood so with 14 s buffered), WAIT_MS after its clock stopped otherwise (a
// stalled fetch; a start that waits for data). WebKit on Linux starts a stream only once it has buffered some 14 s, and
// a reload before then starts that wait again: CI 22 Dec, a first watch that reloaded on data alone after 1.5 s turned
// 1.2-1.9 s starts into 5-10 s ones. The presenter's line says `stalled` meanwhile. RELOADS at most while the clock
// stands; then the next press in the audience's window tries again. A play the browser refuses waits for the next press.
// (rc.11 review) A reload that fails (`error`) or has nothing from it in ANSWER_MS (the line down) keeps the track
// `stalled` and is tried again RETRY_MS after that failure; once RELOADS tries are spent, one every SLOW_MS for as long
// as the track is wanted, and the report says `press` (the presenter's line: click once in the audience's window, whose
// hint shows). A reload with bytes arriving (`progress`) is not given up, and each one given up unanswered gives the
// next ANSWER_MS more, up to three ANSWER_MS. Data still arriving (what is buffered grows anywhere, or `progress`: a server without byte ranges
// refills the file from its top, and Chromium says nothing in `buffered` meanwhile) is no stall, and a track not heard yet since it began waits FIRST_WAIT_MS for data, not WAIT_MS;
// neither once PLENTY_S or more is buffered past its clock (WebKit stood with 65 s there while its fetch went on: a
// stall, whatever arrives), WAIT_MS then counting from the first look that saw it. The stall ends once the clock has
// moved half a second from where the reload's play took up (a seek that could not reach the second is no stall). A gap
// of more than SLEEP_MS between two looks counts as two WATCH_MS (a laptop's sleep, a clock jump), and so does any gap
// on a visible page (a long task); a hidden page's gaps (its timers throttled to 1 s) count in full. A leave, a level change, a hold or a begin during a reload is kept (`music.live()`); the
// watch stops while nothing should play, and nothing runs under the recorder or in print.
export const STUCK_MS = 1500;
export const WAIT_MS = 6000;
export const FIRST_WAIT_MS = 12000;
export const PLENTY_S = 15;
export const SLEEP_MS = 5000;
export const WATCH_MS = 250;
export const RELOADS = 3;
export const RETRY_MS = 3000;
export const SLOW_MS = 12000;
export const ANSWER_MS = 10000;
// seconds of the file buffered past `at` (0 when `at` is in no buffered range)
export function bufferedAhead(e, at) {
  const b = e?.buffered;
  if (!b || !Number.isFinite(at)) return 0;
  try {
    for (let i = 0; i < b.length; i++) if (b.start(i) <= at + 0.05 && b.end(i) > at) return b.end(i) - at;
  } catch { /* none */ }
  return 0;
}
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
// `report(patch)` (rc.10, stage/sound-status.js): what the music is doing, for the presenter's line and the audience
// window's hint: { music: 'playing', track, level } when the current track sounds, 'refused' when its play() is refused
// for want of a press, 'held' or 'paused' when it stops.
export function createMusic({ context, audio, level = () => 1, elementLevel = level, url = (s) => s, unlockMs = UNLOCK_MS, spareCount = SPARES, report = () => {},
  stuckMs = STUCK_MS, waitMs = WAIT_MS, firstWaitMs = FIRST_WAIT_MS, watchMs = WATCH_MS, reloads = RELOADS, retryMs = RETRY_MS, slowMs = SLOW_MS,
  answerMs = ANSWER_MS, sleepMs = SLEEP_MS, hidden = () => !!globalThis.document?.hidden, now = () => Date.now(), quiet = () => !!globalThis.__stageMaxDt }) {
  const tracks = new Map();
  // stalls: how many times the watch has said a track stands (a healthy run says it never; the venue suite reads it)
  const m = { current: null, pending: null, held: null, stalls: 0 };
  let lastSaid = '';
  const say = (patch) => { lastSaid = JSON.stringify(patch); try { report(patch); } catch { /* the status's */ } };
  const ctxOf = () => { const c = context?.(); return c && c.state !== 'closed' ? c : null; };
  const ctxNow = () => { const c = ctxOf(); return c && c.state === 'running' ? c.currentTime : null; };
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
  const sounding = (t) => { t.started = true; t.clock.reset(ctxNow()); for (const f of [...t.waits]) f(); aim(t); };

  // load: false (rc.8 review) — a track only unlocked, not yet wanted: no file asked for. A later track(src) (a prime,
  // a begin, a slide's load ahead) gives the element its file, preload="auto". A new track takes a spare element
  // (unlockAll) when there is one: unlocked inside an earlier press.
  const spares = [];
  const sparedAs = new WeakMap();   // a spare's element → the track made on it (a refusal that comes late takes its unlock back)
  // an unlock's play counts as soon as it is called inside the press (Safari lifts an element's gesture rule in play()
  // itself), unless it is refused: a NotAllowedError, or a throw. Any other end (an AbortError when the page cuts it
  // short, a source the browser will not decode) leaves the unlock standing.
  const refused = (err) => err?.name === 'NotAllowedError';
  const attach = (t) => { t.parked = false; t.swapped = false; t.e.src = url(t.src); t.e.load?.(); };
  const park = (t) => { t.parked = true; t.swapped = false; t.e.removeAttribute?.('src'); t.e.load?.(); };
  m.track = (src, { load = true } = {}) => {
    let t = tracks.get(src);
    if (!t) {
      const spare = spares.pop();
      const e = spare || audio(load ? url(src) : undefined);
      e.preload = load ? 'auto' : 'metadata';
      if (spare && load) e.src = url(src);
      if (load) e.load?.();
      if (e.dataset) e.dataset.stageMusic = '1';   // the master sound control lets the music past 100 %
      if (spare && !load) { e.removeAttribute?.('src'); e.load?.(); }   // the silence it may still play: stopped
      t = { src, e, level: 1, clock: trackClock(), started: false, timer: 0, step: 0, then: null, fadeEnd: 0, accent: null, waits: new Set(),
        loaded: load, parked: !load, swapped: false, unlocked: !!spare, priming: false, refused: false };
      if (spare) sparedAs.set(e, t);
      // (the watch looks again: a play the engine did not start through m.play, a refused track's press, is watched too)
      e.addEventListener?.('playing', () => { sounding(t); t.refused = false; if (t === m.current) watch(); if (!t.priming && t === m.current && !t.stalled) say({ music: 'playing', track: t.src, level: t.level }); });
      e.addEventListener?.('seeked', () => { t.clock.reset(ctxNow()); aim(t); });
      // (a reload's own pause is not a stop: the line keeps saying `stalled`)
      e.addEventListener?.('pause', () => { t.started = false; if (!t.priming && t === m.current && !t.reloading) say({ music: m.held === t ? 'held' : 'paused', track: t.src }); });
      // waiting for data (rc.10): its time stands still, the element's own until it plays again
      e.addEventListener?.('waiting', () => { t.started = false; });
      // bytes arriving (rc.11, second review): Chromium refilling a file from a server without byte ranges says nothing
      // in `buffered` until it reaches the second; the watch takes this as data coming
      e.addEventListener?.('progress', () => { t.progressed = true; });
      tracks.set(src, t);
    } else if (load && !t.loaded) {
      t.loaded = true;
      t.e.preload = 'auto';
      if (t.parked) attach(t);
    }
    // wanted while an unlock plays silence on it: its own file back now (that unlock ends on an AbortError, unlocked)
    if (load && t.swapped) attach(t);
    return t;
  };
  m.tracks = () => [...tracks.values()];
  m.playing = (t = m.current) => !!t && !t.e.paused && !t.e.ended;
  // (rc.11 review) playing, or meant to and being loaded again by the watch (paused meanwhile): what a slide's arrival
  // and leave ask (StageSoundtrack), so a leave during a reload fades the track out and a level change is kept.
  // m.playing stays as it is: the clock reads it
  m.live = (t = m.current) => !!t && (m.playing(t) || ((!!t.reloading || !!t.stalled) && t.level > 0 && !t.e.ended));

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
    // (rc.10 review) a refused track never played, so no `pause` says it went: its fade to 0 (a leave, a retire) says it
    // is paused, and the audience's hint goes; a fade up again says it is still refused
    if (t.refused && t === m.current && t.e.paused) say({ music: to > 0 ? 'refused' : 'paused', track: t.src });
    // (rc.11 review) a stalled track waiting for its next try, let go (a leave's fade): stopped, no more tries
    // (and one being loaded again: the line and the hint stop asking for a press; its answer is not played, again())
    else if (to <= 0 && t.stalled && t === m.current) say({ music: 'paused', track: t.src });
    // a level up on the current track: the watch looks again (it stops while nothing plays)
    if (to > 0 && t === m.current) watch();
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
  // (rc.11 review) a hold during a reload: the reload seeks and does not play; the unhold plays it, or tries again
  m.hold = () => {
    const t = m.current;
    if (!t || m.held || !m.live(t)) return;
    m.held = t;
    if (!t.e.paused) t.e.pause(); else say({ music: 'held', track: t.src });
  };
  m.unhold = () => {
    const t = m.held; m.held = null;
    if (!t || m.current !== t || t.e.ended) return;
    if (t.stalled && !t.reloading) { t.reloads = 0; reloadAt(t, t.stallAt); }
    else if (t.e.paused && !t.reloading) m.play(t);
  };
  m.play = (t) => {
    watch();
    let p;
    try { p = t.e.play(); } catch (err) { p = Promise.reject(err); }
    p?.catch?.((err) => {
      // no press yet in this window: again on the next one, and the presenter's line and the audience's hint say so
      console.warn('StageSoundtrack:', err?.message);
      // (rc.11 review) the page's own cut (AbortError: a pause, a reload) leaves no press behind: a track that never
      // started, reloaded and since ended, was played again from its top by the next press
      if (err?.name === 'AbortError') return;
      if (refused(err)) { t.refused = true; if (t === m.current) say({ music: 'refused', track: t.src }); }
      // a reload of the watch's that loads and then will not play: tried again
      else if (t.stalled) { trouble(t, t.stallAt); return; }
      // (rc.10 review) any other failure: a source the browser will not play
      else if (t === m.current) say({ music: 'paused', track: t.src });
      // the next press plays it, if it is still the music and still wanted (a refused track the deck has since let go,
      // faded to 0, is not started then to play on unheard)
      m.pending = () => {
        if (t !== m.current || t.level <= 0 || m.held === t) return;
        try { t.e.play()?.catch?.(() => {}); } catch { /* refused again: the next press */ }
      };
    });
  };
  // (rc.10 review) the machine's outputs changed (stage/sound-status.js): the current track to the new default. Not a
  // track being primed, held, or going out (level 0: a leave's or a retire's fade), nor one that does not play. An
  // element with setSinkId: resink. One without (Safari): loaded again and played on from where it was, through m.play
  // (a refusal is said, and waits for the next press); a load that fails or gets no answer is the watch's to try again
  // (rc.11 review: `stalled`). → 1 if moved, else 0
  m.follow = () => {
    const t = m.current;
    if (!t || t.priming || m.held === t || t.level <= 0 || !m.playing(t)) return 0;
    const e = t.e;
    if (typeof e.setSinkId === 'function') { resink(e); return 1; }
    return reloadAt(t, e.currentTime);
  };
  // the track loaded again and played on from `at` (through m.play: a refusal is said, and waits for the next press).
  // (rc.11 review) It seeks to `at` whatever comes, and plays only if the track is still the music, wanted (level above
  // 0) and not held: a leave, a hold or another track begun meanwhile is kept, and a level change during it is the
  // element's volume. One that fails (`error`) or is not answered in answerMs (the watch's look) is trouble(): still
  // `stalled`, tried again. A reload under way is replaced; restart() cancels it. Never under the recorder. → 1 if loading
  function reloadAt(t, at) {
    const e = t.e;
    if (typeof e.load !== 'function' || quiet()) return 0;
    t.reloading?.off();
    // limit: answerMs, and answerMs more for each try before it given up unanswered (a line that answers in 12 s)
    const r = { at, since: wt, limit: answerMs * Math.min(3, 1 + (t.unanswered || 0)) };
    const arriving = () => { r.since = wt; };   // bytes of it coming: not unanswered
    const off = () => {
      e.removeEventListener?.('loadedmetadata', again); e.removeEventListener?.('error', failed); e.removeEventListener?.('progress', arriving);
      if (t.reloading === r) t.reloading = null;
    };
    r.off = off;
    function again() {
      if (t.reloading !== r) return;   // replaced or cancelled (restart) meanwhile
      off();
      // (rc.11, second review) a server without byte ranges: the element cannot get to `at` (Chromium stood there through
      // every reload, CI 51223178168); it plays from its top instead
      if (at > 0.05 && reachable(e, at)) { try { e.currentTime = at; } catch { /* not seekable: from its top */ } }
      if (m.current !== t || t.level <= 0 || m.held === t) {
        // gone meanwhile: it stays stopped where it was, no longer stalled (a hold's unhold plays it from there)
        calm(t);
        if (m.current === t && m.held !== t) say({ music: 'paused', track: t.src });
        return;
      }
      t.unanswered = 0;
      // watched afresh: its first reading after the play is where it took up (from), whatever the seek reached
      if (w?.t === t) w = { t, at: NaN, since: wt, from: null, ahead: 0, total: 0 };
      m.play(t);
    }
    function failed() { if (t.reloading !== r) return; off(); trouble(t, at); }
    t.reloading = r; t.lastTry = wt; t.tries = (t.tries || 0) + 1;   // tries: every reload, for a trace
    if (w?.t === t || !w) w = { t, at, since: wt, from: at, ahead: 0, total: 0 };
    e.addEventListener?.('loadedmetadata', again); e.addEventListener?.('error', failed); e.addEventListener?.('progress', arriving);
    try { e.load(); } catch { off(); trouble(t, at); return 0; }
    watch();
    return 1;
  }

  // ---- the watch (rc.11): a current track that should play and whose clock stands still ----
  // w: the track watched, its clock when last seen to move, since when (wt), where its last reload put it (from), the
  // seconds buffered past its clock (ahead); wt: the watch's own time, at most stepCapMs a look (a sleep is not a
  // stand). On a track: stalled while the line says so, stallAt (its second then), reloads (tries since its clock last
  // moved a second, or since a press), lastTry (wt), reloading (a reload under way: { at, since, off }), heard
  let w = null, wTimer = 0, wt = 0, lastNow = null;
  const unref = (h) => { h?.unref?.(); return h; };
  // whether a seek to `at` can be made (an element that does not say: yes)
  const reachable = (e, at) => {
    const s = e.seekable;
    if (!s || typeof s.length !== 'number') return true;
    try { for (let i = 0; i < s.length; i++) if (s.start(i) <= at && s.end(i) >= at) return true; } catch { return true; }
    return false;
  };
  // seconds buffered in all
  const bufferedTotal = (e) => { let n = 0; try { const b = e.buffered; for (let i = 0; i < (b?.length || 0); i++) n += b.end(i) - b.start(i); } catch { /* none */ } return n; };
  function watch() { if (!wTimer && !quiet()) wTimer = unref(later(look, watchMs)); }
  // a track's stall is over: begun again, let go, or played on
  function calm(t) {
    t.reloading?.off();
    t.stalled = false; t.reloads = 0; t.lastTry = undefined; t.stallAt = 0;
    if (w?.t === t) w = null;
  }
  const press = (t) => (t.reloads || 0) >= reloads;
  // the line and the hint: said once for each change (rc.11 review: not four times a second)
  function stallSay(t, at, data) {
    const patch = { music: 'stalled', track: t.src, stalledAt: at, data, press: press(t) };
    if (JSON.stringify(patch) === lastSaid) return;
    m.stalls++;
    say(patch);
  }
  // the next press in the audience's window: a try now, and RELOADS quick ones again
  const pressFor = (t) => () => { if (m.current === t && t.stalled && t.level > 0 && m.held !== t && !t.e.ended) { t.reloads = 0; reloadAt(t, t.stallAt); } };
  // a reload failed or got no answer: still stalled, tried again (look), and a press tries at once
  function trouble(t, at) {
    if (m.current !== t || t.level <= 0 || t.e.ended) {
      if (m.current === t) { calm(t); if (m.held !== t) say({ music: 'paused', track: t.src }); }
      return;
    }
    t.stalled = true; t.stallAt = at; t.lastTry = wt;   // the next try retryMs (slowMs) from this failure
    if (m.held !== t) stallSay(t, at, false);
    m.pending = pressFor(t);
    watch();
  }
  function look() {
    wTimer = 0;
    const t = m.current;
    // nothing to watch (m.play, a reload, a level up start it again); the recorder's media stand by design
    if (!t || quiet() || (!t.reloading && !m.live(t) && m.held !== t)) { lastNow = null; return; }
    watch();
    const n = now(), gap = Math.max(0, n - (lastNow ?? n));
    // a visible page counts at most two looks (a main thread held by a long task is no stand); a hidden one, whose
    // timers are throttled to 1 s, its gaps in full; a gap past sleepMs (a sleep, a clock jump) as two looks
    wt += gap > sleepMs ? 2 * watchMs : hidden() ? gap : Math.min(gap, 2 * watchMs); lastNow = n;
    const e = t.e;
    // a reload under way: its answer, or trouble once its limit has gone with nothing from it
    if (t.reloading) {
      const r = t.reloading;
      if (wt - r.since >= r.limit) { r.off(); t.unanswered = (t.unanswered || 0) + 1; trouble(t, r.at); }
      return;
    }
    // not meant to move: held, ended, being primed, going out, refused (the press it waits for is said)
    if (t.priming || m.held === t || e.ended || t.level <= 0 || t.refused) { if (w?.t === t) { w.since = wt; w.ready = null; } return; }
    if (e.paused) {
      // stopped (a pause that is meant), or a stalled track whose last try failed: the next try when it is due
      if (!t.stalled) { if (w?.t === t) { w.since = wt; w.ready = null; } return; }
      if (wt - (t.lastTry ?? -Infinity) >= (press(t) ? slowMs : retryMs)) { if (!press(t)) t.reloads = (t.reloads || 0) + 1; reloadAt(t, t.stallAt); }
      else stallSay(t, t.stallAt, false);
      return;
    }
    const at = Number(e.currentTime) || 0;
    const ahead = bufferedAhead(e, at), total = bufferedTotal(e);
    if (!w || w.t !== t || !(Math.abs(at - w.at) <= 0.001)) {
      if (w?.t === t && w.from != null) {
        // heard: a quarter second played (not WebKit's 3 ms crawl, nor a reload's reset to 0)
        if (at - w.from >= 0.25) t.heard = true;
        if (t.stalled && at - w.from >= 0.5) calmSaid(t);
        if (at - w.from >= 1) t.reloads = 0;
      }
      w = { t, at, since: wt, from: w?.t === t && w.from != null ? w.from : at, ahead, total };
      return;
    }
    // data still coming (past its clock, or anywhere: a refill from the top): a slow line, not a stall, the no-data limit
    // starts again; not once PLENTY_S was there at the last look (then waitMs counts from the first look that had it)
    const wasPlenty = (w.ahead ?? 0) >= PLENTY_S;
    const progressed = !!t.progressed; t.progressed = false;
    if (!wasPlenty && (progressed || ahead > (w.ahead ?? 0) + 0.05 || total > (w.total ?? 0) + 0.05)) w.since = wt;
    w.ahead = ahead; w.total = total;
    // has what it needs: enough data, or a fetch that has stopped, and a second buffered past its clock (not seeking)
    const data = ahead >= 1, ready = data && ((e.readyState ?? 0) >= 3 || e.networkState === 1) && !e.seeking;
    if (!ready) w.ready = null; else if (w.ready == null) w.ready = wt;
    if (!(ready && wt - w.ready >= stuckMs) && wt - w.since < (t.heard || wasPlenty ? waitMs : firstWaitMs)) return;
    t.stalled = true; t.stallAt = at;
    m.pending = pressFor(t);
    // tries left: one now; else one every slowMs, and the line says to press
    if (press(t) && wt - (t.lastTry ?? -Infinity) < slowMs) { stallSay(t, at, data); return; }
    stallSay(t, at, data);
    if (!press(t)) t.reloads = (t.reloads || 0) + 1;
    reloadAt(t, at);
  }
  // played on: the stall is over, and the line says so
  function calmSaid(t) {
    t.stalled = false; t.lastTry = undefined;
    say({ music: 'playing', track: t.src, level: t.level });
  }
  // Unlock a track for a later play(): a browser that wants a gesture for sound (Safari) lets an element play with
  // sound once it has played inside one, and keeps that across a change of its source. Called inside a press (a
  // slide's entry, a key): an ordinary play at volume 0, then a pause, unless the track was begun meanwhile. Not a muted
  // play: Safari does not count one, and unmuting a playing element outside a press makes it pause and rejects the
  // promise. The play is of the track's own file when that is loaded and the volume holds at 0; else of SILENCE, after
  // which the element gets its own file back (loaded) or none (not yet wanted): an unloaded track's file is not
  // fetched, and iOS, which ignores the volume, hears nothing. A play that is not settled in UNLOCK_MS is given up
  // (paused, let go); a refused one (no gesture) is tried again on the next call. Not the current or a held track
  // (their level is the music's), nor one that plays. → the track
  const realVolume = (e) => e.__nativeVolume ?? e.volume;
  const unlockTrack = (t) => {
    if (t.unlocked || t.priming || m.playing(t) || t === m.current || t === m.held) return t;
    const e = t.e;
    t.priming = true;
    m.set(t, 0);
    if (!(t.loaded && !t.parked && realVolume(e) === 0)) { t.swapped = true; t.parked = false; e.src = SILENCE; }
    let done = false, timer = 0;
    const end = (ok) => {
      if (done) return;
      done = true; clearTimeout(timer);
      t.priming = false; t.unlocked = t.unlocked || ok;
      // begun meanwhile: it plays on (its own file: track() gave it back); its `playing` came while it was primed, so
      // the line hears it now (rc.11 review: it kept the last track's word)
      if (m.current === t) { if (m.playing(t) && t.started && !t.stalled) say({ music: 'playing', track: t.src, level: t.level }); return; }
      e.pause?.();
      if (t.swapped) { if (t.loaded) attach(t); else park(t); }
    };
    timer = later(() => end(false), unlockMs);
    // an AbortError is the play cut short by this page (a pause, its own file given back): it was called in the press
    try { const p = e.play(); if (p?.then) p.then(() => end(true), (err) => end(!refused(err))); else end(true); } catch { end(false); }
    return t;
  };
  m.prime = (src) => unlockTrack(m.track(src));
  // (rc.8 review) a clipAt track of a slide far ahead: unlocked, its file not fetched
  m.unlock = (src) => unlockTrack(m.track(src, { load: false }));
  // (rc.8 review) inside a press in the audience's window: every track there is, and SPARES elements for the tracks made
  // later. A talk driven from the presenter's window may give this window one press (to go full screen) and no more:
  // its drop's file, its click's, a `start` track and a slide mounted after that press then play from those.
  m.unlockAll = () => {
    for (const t of tracks.values()) unlockTrack(t);
    // a spare is ready as soon as its play is called (WebKit may take a while to start a WAV, and the track that needs it
    // may be made in the next second); it is let go of its silence when the play settles, unless a track took it
    for (let k = spares.length; k < spareCount; k++) {
      const e = audio(undefined);
      e.preload = 'auto'; e.volume = 0; e.src = SILENCE;
      let done = false;
      const end = (ok) => {
        if (done) return;
        done = true; clearTimeout(timer);
        const t = sparedAs.get(e);
        if (t) { if (!ok) t.unlocked = false; return; }   // a track's now: its own source, its own business
        e.pause?.(); e.removeAttribute?.('src'); e.load?.();
        const i = spares.indexOf(e);
        if (!ok && i >= 0) spares.splice(i, 1);
      };
      const timer = later(() => end(true), unlockMs);   // called in the press and never refused: the unlock stands
      try { const p = e.play(); spares.push(e); if (p?.then) p.then(() => end(true), (err) => end(!refused(err))); else end(true); } catch { done = true; clearTimeout(timer); }
    }
  };
  m.spares = () => spares.length;
  // (rc.11 review) an old track that stood (or was being loaded again) is let go, and the line no longer names it
  const retire = (old, ms) => {
    if (!old) return;
    if (old.stalled || old.reloading) { calm(old); say({ music: 'paused', track: old.src }); }
    m.fade(old, 0, ms, () => old.e.pause());
  };
  // (rc.11 review) begun again: a stall, its tries, a reload under way and a press left for it are over
  const restart = (t, from) => { calm(t); m.pending = null; t.e.currentTime = from; t.clock.reset(); t.started = false; };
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
  // the playing track's time as it plays out, on the context's clock between the element's jittery readings (trackClock;
  // the element's own until its first sample has sounded, while it waits for data, and without a running context)
  m.musicClock = (src) => {
    const t = find(src);
    if (!m.playing(t)) return null;
    const now = ctxNow();
    if (now == null || !t.started) return t.e.currentTime;
    return t.clock.read(now, t.e.currentTime);
  };
  // (rc.10) the effects context's output delay (outputDelay), and the context time at which a Web Audio voice started
  // sounds on `s` seconds of src as it is heard; null when src is not playing or there is no running context
  m.musicLatency = () => outputDelay(ctxOf());
  m.voiceAt = (src, s) => {
    const clock = m.musicClock(src), now = ctxNow();
    if (clock == null || now == null) return null;
    return now + (s - clock) - m.musicLatency();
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

// What a <StageSoundtrack> (no clipAt) does on arriving at its slide: { begin, level }, { crossfade, level, ms },
// { fadeTo, ms } or null. `tag`: its props; `now`: { forward (from an earlier slide or opened here), playing, current
// (the playing track's src), currentTime (its second) }.
//   start: with nothing playing and coming forward, `src` from its top
//   resync + tail: opened here, `tail`; `src` still before `tailAt`, a cross-fade to `tail`
//   else what plays goes to the slide's level, except (rc.10) on a slide with a drop, where the level is the drop's
//   (its file at the peak; the duck's `out` of it): a track playing that is not the tag's own `src` keeps its level
//   until the drop takes it. LPPM's finale (16 Dec 2026): the tag's src and the drop's file were the crescendo at 0.85,
//   the Starfire bed played at 0.15, and the arrive raised the bed toward 0.85 at the slide's entry, while the drop,
//   counted on the clip's clock (which starts only when the clip plays), was to duck it at 5.5 s.
export function arrivalOf(tag, { forward = true, playing = false, current = null, currentTime = 0 } = {}) {
  const { src, level, start, resync, tail, tailAt = 0, drop } = tag;
  if (start && !playing && forward) return { begin: src, level };
  if (resync && tail) {
    if (!playing) return { begin: tail, level };
    if (current === src && currentTime < tailAt) return { crossfade: tail, level, ms: 1500 };
  }
  if (!playing) return null;
  if (drop && current !== src) return null;
  return { fadeTo: level, ms: 1200 };
}
export function applyArrival(m, a) {
  if (!a) return;
  if (a.begin) m.begin(a.begin, a.level);
  else if (a.crossfade) m.crossfade(a.crossfade, a.level, a.ms);
  else if (a.fadeTo != null) m.fadeTo(a.fadeTo, a.ms);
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

// print or export (setup/main.ts's isPrint, by the location: `?print`, a route /print or /export)
const printing = () => { try { return new URLSearchParams(location.search).has('print') || /\/(print|export)(\/|$)/.test(`${location.pathname}${location.hash}`); } catch { return false; } };
// The page's player: the stage's context and output, the presenter's level.
const page = shared('music', () => ({ m: null }));
export const music = new Proxy({}, {
  get(_, k) {
    page.m ||= createMusic({
      context: () => warmAudio(),
      audio: (u) => new Audio(u),
      elementLevel: () => (masterInstalled() ? 1 : soundLevel()),
      url: (p) => (p.startsWith('/') || /^https?:/.test(p) ? p : (import.meta.env?.BASE_URL || '/') + p),
      report: reportMusic,
      // (rc.11 review) the watch stands down under the recorder and in print (where no music plays anyway)
      quiet: () => !!globalThis.__stageMaxDt || printing(),
    });
    const v = page.m[k];
    return typeof v === 'function' ? v.bind(page.m) : v;
  },
  set(_, k, v) { music.current; page.m[k] = v; return true; },
});
export const musicClock = (src) => (page.m ? page.m.musicClock(src) : null);
// (rc.10) for a deck's own Web Audio voice on the music: start it at musicVoiceAt(src, s) to be heard on s seconds of src
export const musicVoiceAt = (src, s) => (page.m ? page.m.voiceAt(src, s) : null);
export const musicLatency = () => (page.m ? page.m.musicLatency() : outputDelay(effectsContext()));

// The soundtrack's state, one per window (components/StageSoundtrack.vue): the pages with a live soundtrack, the slide
// history, the clipAt cues (src → the pages that cue it), and the press listener (installMusicPress).
export const soundtrackState = () => shared('soundtrack', () => ({ pages: new Map(), hist: null, watching: false, cues: new Map(), press: null }));

// (rc.9) The press that unlocks the music. Each key press or pointer down in the audience's window plays a track that
// was asked to play with no press yet (music.pending), primes the clipAt tracks the current slide waits on (and the next
// slide's when no clip is buffering or the press goes on to it), makes every other cue's track without loading it, and
// unlocks every track there is and the spares for the tracks made later (music.unlockAll). Installed at the stage's
// boot (Stage.vue), once a window, so a press counts before any <StageSoundtrack> has mounted: up to rc.8 the first
// soundtrack to mount installed it, and a full-screen press on a slide far from the music unlocked nothing (Safari then
// refused every track; Licėjus, MasterTalk). A soundtrack in a deck without the stage installs it on mounting.
// `live()`: false in the presenter's window and in print, where a press unlocks nothing. → uninstall()
export function installMusicPress({ nav, live = () => true, win = typeof window !== 'undefined' ? window : null, m = music } = {}) {
  const G = soundtrackState();
  if (G.press) return G.press;
  if (!win?.addEventListener) return () => {};
  const onPress = (ev) => {
    if (!live()) return;
    const p = m.pending; m.pending = null; p?.();
    const leaves = ev?.type === 'keydown' && leavesForward({ key: ev.key, code: ev.code, shiftKey: ev.shiftKey, clicks: nav?.clicks?.value, clicksTotal: nav?.clicksTotal?.value });
    const slide = nav?.currentSlideNo?.value, buffering = clipsBuffering(), primed = cuesToPrime(G.cues, slide, leaves || !buffering);
    for (const s of primed) m.prime(s);
    for (const s of G.cues.keys()) m.track(s, { load: false });
    m.unlockAll();
    // what each press made of it, for a failure's trace (the venue suite's MUSIC_STATE): the last ten
    (G.presses ||= []).push({ at: Math.round(globalThis.performance?.now?.() ?? 0), slide, clicks: nav?.clicks?.value, clicksTotal: nav?.clicksTotal?.value, leaves, buffering, primed });
    if (G.presses.length > 10) G.presses.shift();
  };
  win.addEventListener('keydown', onPress); win.addEventListener('pointerdown', onPress);
  // the player's tap-to-play stops the key it uses (components/video-dust/tap.js) and hands it here first
  G.pressNow = onPress;
  G.press = () => { win.removeEventListener('keydown', onPress); win.removeEventListener('pointerdown', onPress); G.press = null; G.pressNow = null; };
  return G.press;
}
