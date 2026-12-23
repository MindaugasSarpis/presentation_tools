// Where the world cannot run, what takes its place. Three layers under the
// slide's text, and which one is read as one table (fallbackLayer):
//
//   world-floor  the world, at its floor: under prefers-reduced-motion with
//                `stage.motion: floor` the deck asks for the world all the
//                same (T1 of the live fallback plan makes the engine honour the
//                floor; until then the world runs as it does)
//   plate        a recording of the slide's world (slidev-stage-record --plate:
//                NN-plate.mp4, the arrival from the slide before and a hold),
//                played muted under the text; it holds its last frame
//   living       the slide's still, breathing (stage/living.js)
//   still        the still alone: reduced motion respected (a plate and a
//                drifting still are motion too)
//
// The plates live beside the clips: public/<stage.plates>/ (default videos/,
// gitignored, served in dev and in a portable build) and on the talk's videos
// release, in the chain slidev-addon-videos builds for a clip — local first
// in dev or with VITE_VIDEOS_LOCAL_FIRST=1, the release first on a deploy.
// Pure, so node can hold it to account (test/fallback.test.mjs).

export const LAYERS = ['world', 'world-floor', 'plate', 'living', 'still'];
// the reasons a plate stands in for (diagnose.js FALLBACK_REASONS, all but reduced-motion)
export const PLATE_REASONS = ['no-webgl2', 'no-float-target', 'plugin', 'data', 'init', 'context-lost', 'slow', 'stall'];

const platesOn = (plates) => plates !== false && plates !== '' && plates !== null;

// reason (a FALLBACK_REASONS value, '' for none) × { motion: respect | floor,
// plates: the folder, or false } → the layer. A reason the table does not
// know is still a world that cannot run: the plate, else the living still.
export function fallbackLayer(reason, { motion = 'respect', plates = 'videos' } = {}) {
  if (!reason) return 'world';
  if (reason === 'reduced-motion') return motion === 'floor' ? 'world-floor' : 'still';
  return platesOn(plates) ? 'plate' : 'living';
}

// How slide `to`'s plate enters when the deck moves there from `from` (null:
// the layer mounting). A forward step from the slide before replays the
// arrival the recorder filmed; a back-step, a jump or a mount mid-deck holds
// the settled world, the plate's last frame: a still of the destination beats
// a flight the audience saw the other way, and after a clip slide the clip's
// end played again. The deck's opening at slide 1 is an arrival too.
export function plateEntry(from, to) {
  const f = from == null ? 0 : Number(from), t = Number(to);
  return Number.isFinite(f) && Number.isFinite(t) && t === f + 1 ? 'replay' : 'hold';
}

// One plate element's step in StagePlate's sync(): whether to seek it to its end
// now, and whether it plays or rests. The slide on screen plays unless a clip
// covers it, the tab is hidden, it has ended (play() on an ended element starts it
// over) or it was entered to hold (plateEntry): that one is seeked to its end once
// (`sought`) and rests for the whole visit, the seek in flight or landed. Letting
// go of the hold when the seek was issued played it before the seek landed (a
// back-step at Innoday read `playing`, v0.8.2). Every other slide rests.
export function plateStep({ current, hold, sought, covered, hidden, ended }) {
  const seek = !!(current && hold && !sought);
  const run = current && !covered && !hidden && !ended && !hold ? 'play' : 'pause';
  return { seek, run };
}

// Whether a plate rests on its last frame: it `ended`, or it was entered to hold
// (plateEntry), its seek to the end was issued (`sought`) and has landed (not
// `seeking`, the position at the end). `ended` alone is not enough: after a seek
// to the end on a slow machine the element can say `seeked` before `ended` reads
// true, and the plate then stayed `loading` for good (no event follows).
export function plateHeld({ ended, hold, sought, seeking, currentTime, duration }) {
  if (ended) return true;
  return !!(hold && sought && !seeking && Number.isFinite(duration) && duration > 0 && currentTime >= duration - 0.05);
}

// Where the current plate enters over a running world (StagePlate's `from`: Stage.vue's plateFrom, the seconds since the
// slide was entered). The slide's own plate plays from there; a click's plate began on its click, which `from` does not
// count from (review S1: the watchdog's hand-over on a click ran its plate from the slide's second, past its end), so
// it holds its settled world, its last frame. k: the current plate's click. → { from } | { hold: true }
export const fromEntry = (k, from) => (k ? { hold: true } : { from: Math.max(0, Number(from) || 0) });

// `stage.plates` → the folder under public/ ('' when off), as stills.js reads `stage.stills`
export function platesDir(cfg) {
  if (cfg === false || cfg === 'false' || cfg === null) return '';
  const d = typeof cfg === 'string' && cfg.trim() ? cfg.trim() : 'videos';
  return d.replace(/^\/+|\/+$/g, '');
}

// slide no (and the click whose plate it is, 0 for the slide's own) → the file the
// recorder wrote (bin/record.mjs: NN-plate.mp4, NN-cK-plate.mp4)
export function plateName(no, click = 0) {
  const n = Number(no), k = Number(click) || 0;
  if (!(n >= 1) || !(k >= 0)) return '';
  return `${String(Math.round(n)).padStart(2, '0')}${k >= 1 ? `-c${Math.round(k)}` : ''}-plate.mp4`;
}

// ---- the plate index ----------------------------------------------------------------------
// public/plates.json, beside the deck (a deploy strips public/videos/, so it cannot live with
// the plates), written by slidev-stage-record --plate-index and committed with the deck:
//
//   { "version": 1,
//     "plates": [
//       { "slide": 4,  "click": 0, "file": "04-plate.mp4",    "seconds": 9.6, "fingerprint": "…", "world": "3f1c09ab" },
//       { "slide": 10, "click": 0, "file": "10-plate.mp4",    "seconds": 14,  "fingerprint": "…", "world": "a07e5d21" },
//       { "slide": 10, "click": 1, "file": "10-c1-plate.mp4", "seconds": 6.2, "fingerprint": "…", "world": "a07e5d21" } ] }
//
// One entry per plate, in slide then click order: the slide, the click whose world it films (0:
// the slide's arrival and hold; K: the K-th click, recorded only when the world changes on it,
// beginning on the world as it stood before the click), the file under the plates' folder and
// on the release, its length in seconds and the take's fingerprint of it (a string the caller
// handed the recorder, null when none), and `world`, the stage's hash of the slide's space and steps
// at the take (slideWorld; null from an older recorder). With an index the stage asks for the plates
// it lists and no other: a slide it does not list has no plate (a clip slide, or one never recorded),
// and its layer goes to the living still at once. A listed slide is still vetoed by a covering clip
// on its page, and taken as not listed when its world is no longer the deck's (review L2). A deck without one (404, unreadable) keeps the rule of
// before the index: one plate per slide, asked for once the slide's page says it has no clip.
export const PLATE_INDEX = 'plates.json';
export const PLATE_INDEX_VERSION = 1;

export const plateIndexUrl = (base = '/') => `${String(base || '/').replace(/\/?$/, '/')}${PLATE_INDEX}`;

// the index file's JSON → { slides: { [no]: [clicks with a plate, ascending] } }, or null for
// anything that is not an index (the stage then keeps the old rule). An entry without a whole
// slide ≥ 1 and click ≥ 0 is left out; a slide's click plates count only beside its own plate
// (click 0): the recorder writes no click plate for a slide it has no plate of (a clip slide).
export function readPlateIndex(json) {
  if (!json || typeof json !== 'object' || !Array.isArray(json.plates)) return null;
  if (json.version != null && !(Number(json.version) <= PLATE_INDEX_VERSION)) return null;
  const by = new Map(), worlds = {};
  for (const e of json.plates) {
    const no = Number(e?.slide), k = Number(e?.click ?? 0);
    if (!Number.isInteger(no) || no < 1 || !Number.isInteger(k) || k < 0) continue;
    if (!by.has(no)) by.set(no, new Set());
    by.get(no).add(k);
    if (k === 0 && typeof e.world === 'string' && e.world) worlds[no] = e.world;
  }
  const slides = {};
  for (const [no, ks] of by) if (ks.has(0)) slides[no] = [...ks].sort((a, b) => a - b);
  for (const no of Object.keys(worlds)) if (!slides[no]) delete worlds[no];
  return { slides, worlds };
}

// A slide's world as the stage hashes it (review L2): its frontmatter's `space` and `steps`, keys sorted, FNV-1a, 8 hex
// digits; null for a slide with neither. The recorder stores it with each plate (`world`, the probe's), so a deck whose
// slides moved after the take (a slide inserted: every later plate is another slide's) can tell.
const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v && typeof v === 'object'
  ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}` : JSON.stringify(v ?? null));
export function slideWorld(fm) {
  if (!fm || typeof fm !== 'object' || (fm.space == null && fm.steps == null)) return null;
  const text = canon({ space: fm.space ?? null, steps: fm.steps ?? null });
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
// whether the index's plates of slide no were taken of another world than the deck's slide no has now (`deckWorld(no)`);
// unknown on either side (an index without worlds, a deck that cannot say) is not stale
export function indexStale(index, no, deckWorld = () => null) {
  const was = index?.worlds?.[no], now = deckWorld(no);
  return !!(was && now && was !== now);
}
// The index's window less what the slide's page vetoes, as without an index: a slide whose page shows a covering clip
// never, one whose page has not drawn only once past its wait (review L2: a stale index listed a clip slide, and its
// plate was fetched under the clip). → the slots of `list` (plateWindow's) to ask for
// Whether a page in StagePlate's window reads otherwise than its slots last read it (`seen`, by clipOf; `now`
// clipCovers): a page drawn since (null → false or true) or gone again. Slides given up, and slides the slots never
// read (not in the index), are not watched. The rule before (recompute while some page still reads null) missed the
// mutation that drew the last page the slots had read as null: that slide stayed out of the slots for good.
export function pagesMoved(nos, { dead = {}, seen = {}, now }) {
  return nos.some((n) => !dead[n] && n in seen && now(n) !== seen[n]);
}

export function indexSlots(list, { clipOf, past = {} }) {
  return list.filter((s) => clipOf(s.no) === false || (clipOf(s.no) === null && !!past[s.no]));
}

// Which of slide no's plates stands at `click`: the highest click at or below it that has a plate
// (a text-only click keeps the plate before it), 0 for the slide's own; null where the index lists
// no plate for the slide, or the slide's own is given up (`dead(no, k)`). A click plate given up
// leaves the one below it standing.
export function plateFor(index, no, click = 0, dead = () => false) {
  const ks = index?.slides?.[no];
  if (!ks || !ks.length || dead(no, 0)) return null;
  const c = Number(click) || 0;
  let best = 0;
  for (const k of ks) if (k <= c && !dead(no, k)) best = k;
  return best;
}

// the last plate of slide no (the one a back-step into it, which lands on its last click, shows)
export const lastPlate = (index, no, dead = () => false) => plateFor(index, no, Infinity, dead);

// a plate's key in StagePlate: the slide alone for its own plate, NN-cK for a click's
export const plateKey = (no, k = 0) => (k ? `${no}-c${k}` : `${no}`);

// With an index, the plates StagePlate keeps an element for, in the order they are laid (each over
// the ones before it): the slide before's last plate (a back-step lands on its last click), every
// plate of this slide (its clicks' load under its own), and the next slide's own (it loads under
// this one). → [{ key, no, k }]. A slide the index does not list has none.
export function plateWindow(index, slide, { total = 0, dead = () => false } = {}) {
  const out = [];
  const last = total > 0 ? total : Infinity;
  const add = (no, k) => out.push({ key: plateKey(no, k), no, k });
  const prev = slide - 1, next = slide + 1;
  if (prev >= 1 && prev <= last) { const k = lastPlate(index, prev, dead); if (k != null) add(prev, k); }
  if (slide >= 1 && slide <= last && plateFor(index, slide, 0, dead) != null) for (const k of index.slides[slide]) if (!dead(slide, k)) add(slide, k);
  if (next <= last && plateFor(index, next, 0, dead) != null) add(next, 0);
  return out;
}

// How a click's plate enters, the slide the same (plateEntry is a slide step's): a forward click
// onto the click a plate was recorded for plays it from its start (it begins where the plate
// before it ended); a click that keeps the plate standing changes nothing; anything else (a click
// back, a jump over clicks) holds the plate's settled world, its last frame.
export function clickEntry(wasClick, click, wasK, k) {
  if (k === wasK) return 'stay';
  return click === wasClick + 1 && k === click ? 'replay' : 'hold';
}

// A take's plates into an index: `take` the segments the recorder wrote a plate for ({ slide,
// clicks, plate, seconds }), `taken` the slides the take was asked for (null: the whole deck, which
// replaces the index), `fingerprint` a string for every plate of the take or { [slide]: string }.
// The plates of slides outside the take stay as they were; a slide of the take that has no plate
// now (it became a clip slide) leaves the index. → the index's JSON.
export function mergePlateIndex(old, take, { taken = null, fingerprint = null } = {}) {
  const fp = (no) => (fingerprint && typeof fingerprint === 'object' ? (fingerprint[no] ?? null) : (fingerprint ?? null));
  const asked = taken ? new Set(taken.map(Number)) : null;
  const kept = asked && old && Array.isArray(old.plates) ? old.plates.filter((e) => e && !asked.has(Number(e.slide))) : [];
  const fresh = take.filter((s) => s && s.plate).map((s) => ({
    slide: s.slide, click: s.clicks || 0, file: s.plate, seconds: s.seconds, fingerprint: fp(s.slide), world: s.world ?? null,
  }));
  const plates = [...kept, ...fresh].sort((a, b) => a.slide - b.slide || a.click - b.click);
  return { version: PLATE_INDEX_VERSION, plates };
}

// The index, fetched once a page (the stage asks for it the first time a plate is wanted, so a
// deck whose world runs never asks): the parsed index, or null (no index: the old rule). A fetch
// that has not answered in `ms` is cut off and counts as none. The bound is long on purpose: a
// page whose main thread is held (a slow machine compiling its shaders) runs the cut-off's timer
// and the answer's task in either order once it is free, and a cut-off that wins there puts a deck
// that has an index on the old rule for the session (the venue suite under load: a clip slide's
// plate asked for). While it is asked for, the stage asks for no plate and the living still stands.
const indexes = new Map(), known = new Map();
export function loadPlateIndex(base = '/', { fetch: get = globalThis.fetch, ms = 15000 } = {}) {
  const url = plateIndexUrl(base);
  if (!indexes.has(url)) {
    let timer = 0;
    const stop = typeof AbortController === 'function' ? new AbortController() : null;
    const p = typeof get !== 'function' ? Promise.resolve(null) : Promise.race([
      Promise.resolve().then(() => get(url, { cache: 'no-cache', ...(stop ? { signal: stop.signal } : {}) })).then((r) => (r && r.ok ? r.json() : null)).then(readPlateIndex, () => null),
      new Promise((done) => { timer = setTimeout(() => { stop?.abort(); done(null); }, ms); }),
    ]).catch(() => null).finally(() => clearTimeout(timer));
    indexes.set(url, p.then((ix) => { known.set(url, ix); return ix; }));
  }
  return indexes.get(url);
}
// the index as loadPlateIndex settled it (null: none), undefined while it is still asked for or
// before it is: a StagePlate mounted again later has it from its first frame
export const plateIndexNow = (base = '/') => known.get(plateIndexUrl(base));
export const _resetPlateIndex = () => { indexes.clear(); known.clear(); };

// The URLs to try for slide no's plate, in order: the deck's own copy under
// its base (`<base>/<dir>/NN-plate.mp4`) and the release's (`<remote>/NN-plate.mp4`);
// local first where the player puts local first, else the release first (a
// deploy strips public/videos/, so a sure 404 would only delay the plate).
// Whether slide `no` is a clip's: a <VideoPlayer> fills it (fit cover, the addon's default; a letterboxed
// one, fit contain, leaves the slide showing round it). The clip is that slide's picture, so it has no plate
// to ask for (StagePlate). null while the slide is not drawn in the document yet (Slidev mounts the
// slides each side of the one on screen as it gets there, each page before its content). The player marks its fit (data-video-fit); one
// from an older addon has no mark and is taken at the default, cover.
export function clipCovers(no, doc = globalThis.document) {
  const page = doc?.querySelector(`.slidev-page-${no}`);
  if (!page) return null;
  if (page.querySelector('.video-player:not([data-video-fit="contain"])')) return true;
  // the page is there before its slide (an async component) has drawn: rendered once a layout's root is in
  return page.querySelector('.slidev-layout, .video-player') ? false : null;
}

// The slides of `window` whose plate gets a <video> (StagePlate): not given up, with a URL to ask, and known to have
// no covering clip, or still unknown once past their wait (`past`: a page that never draws as a layout, Slidev's
// `layout: none` or a custom layout without .slidev-layout; it stays past, so the next step keeps its element).
export function plateSlots(window, { dead = {}, urls, clipOf, past = {} }) {
  return window.filter((n) => !dead[n] && urls(n).length && (clipOf(n) === false || (clipOf(n) === null && !!past[n])));
}

export function plateUrls(dir, no, { base = '/', remote = '', localFirst = false, click = 0 } = {}) {
  const name = plateName(no, click);
  const d = typeof dir === 'string' ? dir.replace(/^\/+|\/+$/g, '') : '';
  if (!name || !d) return [];
  const b = String(base || '/').replace(/\/?$/, '/');
  const local = `${b}${d}/${name}`;
  // remote: one base, or the bases in order (plateRemotes: the CDN, then the release)
  const rems = (Array.isArray(remote) ? remote : [remote])
    .filter((r) => typeof r === 'string' && r).map((r) => `${r.replace(/\/+$/, '')}/${name}`);
  const chain = localFirst ? [local, ...rems] : [...rems, local];
  return chain.filter(Boolean);
}

// Where the plates are pulled from: `stage.platesRelease` — a URL, or
// owner/repo@tag (a GitHub release), false for none — else the videos addon's
// own release, worked out as VideoPlayer.vue does (headmatter `videos.repo`
// and `videos.release`, else VITE_VIDEO_REPO and VITE_VIDEO_RELEASE, the
// tag `videos` by default). '' when there is no repo anywhere: local only.
export function plateRelease(cfg, videos, env) {
  const dl = (repo, tag) => (repo && tag ? `https://github.com/${repo}/releases/download/${tag}` : '');
  if (cfg === false) return '';
  if (typeof cfg === 'string' && cfg.trim()) {
    const s = cfg.trim();
    if (/^https?:\/\//.test(s)) return s.replace(/\/+$/, '');
    const m = /^([^/@\s]+\/[^/@\s]+)@([^/@\s]+)$/.exec(s);
    return m ? dl(m[1], m[2]) : '';
  }
  const v = videos && typeof videos === 'object' ? videos : {};
  const e = env && typeof env === 'object' ? env : {};
  const repo = v.repo || e.VITE_VIDEO_REPO || '';
  const release = v.release || e.VITE_VIDEO_RELEASE || 'videos';
  return dl(repo, release);
}

// (Cloudflare) the bases the plates are tried from, in order: the CDN copy of the release
// (headmatter videos.cdn, else VITE_VIDEO_CDN: <cdn>/<repo>/<tag>), then the release unless
// videos.github is false or VITE_VIDEO_GITHUB=0 (a release that no longer answers). An explicit
// stage.platesRelease URL stands alone; false: none. Same rule as the player's
// (components/video-dust/sources.js), kept here so the stage has no import from the root addon.
// the player's reading of a switch (components/video-dust/sources.js): false, 0, '0', 'false', 'no', 'off'
const switchedOff = (v) => v === false || v === 0 || ['0', 'false', 'no', 'off'].includes(String(v ?? '').trim().toLowerCase());

export function plateRemotes(cfg, videos, env) {
  const gh = plateRelease(cfg, videos, env);
  if (!gh) return [];
  const m = /^https:\/\/github\.com\/[^/]+\/([^/]+)\/releases\/download\/(.+)$/.exec(gh);
  if (!m) return [gh];
  const v = videos && typeof videos === 'object' ? videos : {};
  const e = env && typeof env === 'object' ? env : {};
  const raw = v.cdn === false || v.cdn === '' ? '' : (typeof v.cdn === 'string' ? v.cdn : (e.VITE_VIDEO_CDN || ''));
  const cdn = String(raw).trim().replace(/\/+$/, '');
  const github = !switchedOff(v.github) && !switchedOff(e.VITE_VIDEO_GITHUB);
  return [/^https?:\/\//.test(cdn) ? `${cdn}/${m[1]}/${m[2]}` : '', github ? gh : ''].filter(Boolean);
}

// (Cloudflare) the CDN base the plates are tried from first ('' when none): the watchdog watches it alone
export function plateCdn(cfg, videos, env) {
  const gh = plateRelease(cfg, videos, env);
  const all = plateRemotes(cfg, videos, env);
  return all.length && all[0] !== gh ? all[0] : '';
}

// (Cloudflare review 2) A CDN that accepts the connection and never answers gives no error: the
// element stays at readyState 0 for as long as the OS keeps the socket. A plate from the CDN that
// is not the last of its chain, which the browser is fetching (NETWORK_LOADING) with no metadata
// and nothing received for HANG_MS, has hung: the next URL is tried. Only the CDN is watched, so a
// slow release waits as it did before.
export const HANG_MS = 6000;
export function plateHung({ url, watch, last, readyState, networkState, quietMs, hangMs = HANG_MS } = {}) {
  if (!watch || last || typeof url !== 'string' || !url.startsWith(`${String(watch).replace(/\/+$/, '')}/`)) return false;
  return readyState === 0 && networkState === 2 && quietMs >= hangMs;
}

// (second review 2) whether no remote URL comes after urls[i]: the rest are the deck's own copies, which a
// deployed deck may not have. A CDN source with nothing remote after it is never skipped by the watchdog.
export function noRemoteAfter(urls, i) {
  return !(Array.isArray(urls) ? urls : []).slice(i + 1).some((u) => /^https?:\/\//.test(String(u)));
}

// (second review 1, 2) one tick of the plates' watchdog. `heard`: plate key → { url, el, at } (when that
// element began on that URL, or last received data); `slots`: { key, url, last, el, readyState,
// networkState } of the plates with a <video>. A plate gone from the slots is forgotten, a new element
// or URL starts over, and a hidden page holds every clock (a browser defers media in a hidden page).
// Returns the keys that hung.
export function plateWatchStep(heard, slots, { now, watch, hidden = false, hangMs = HANG_MS } = {}) {
  const keys = new Set(slots.map((s) => s.key));
  for (const k of [...heard.keys()]) if (!keys.has(k)) heard.delete(k);
  const hung = [];
  for (const s of slots) {
    const seen = heard.get(s.key);
    if (hidden || !seen || seen.url !== s.url || seen.el !== s.el) { heard.set(s.key, { url: s.url, el: s.el, at: now }); continue; }
    if (plateHung({ url: s.url, watch, last: s.last, readyState: s.readyState, networkState: s.networkState, quietMs: now - seen.at, hangMs })) {
      heard.delete(s.key);
      hung.push(s.key);
    }
  }
  return hung;
}

// the player's rule: local copies first in dev, or in a build that keeps its videos
export function plateLocalFirst(env) {
  const e = env && typeof env === 'object' ? env : {};
  return !!e.DEV || e.VITE_VIDEOS_LOCAL_FIRST === '1';
}

// <StageDepthGrains> (v0.9.0's hand-over: a clip's last frame fading into grains of
// the world) where the world cannot run: its still stays over the living still and
// the still alone, and the word shows at once. A plate of that slide was filmed by
// the recorder's text-free pass, the still hidden: it begins on the world with no
// grains yet and films them coming in, so over a plate the still keeps covering it
// while the plate has no frame (loading), fades as the live hand-over does while it
// plays, and is gone once it holds the settled world (its end, a back-step, a jump),
// where the word shows. layer: html[data-stage-layer]; plate: html[data-stage-plate];
// played: the plate has played on this slide, so a stall (loading again) keeps its
// frame on screen and the fade goes on. The word comes with the plate's end, which
// is the recorder's --hold (8 s) after the camera stood: later than live's wordAfter.
export function handOverWithout(layer, plate, { played = false } = {}) {
  if (layer !== 'plate' || !plate || plate === 'none') return { still: 'stay', word: true };
  if (plate === 'loading') return { still: played ? 'fade' : 'stay', word: false };
  if (plate === 'held') return { still: 'gone', word: true };
  return { still: 'fade', word: false };
}

// The hand-over's 8 s cap (LOADING_CAP) is for a plate that never loads: it shows
// the word unless the plate is playing, whose word comes with its end (held). A
// plate that stalls past it, or never played, gets the word by it.
export function capShowsWord(plate, played = false) {
  return !(played && plate === 'playing');
}
