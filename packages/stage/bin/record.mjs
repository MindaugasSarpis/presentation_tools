#!/usr/bin/env node
// Record a built deck to video, one file per slide: the flight in, the
// world settling, then a hold. For a broadcaster's editor, or as the fallback
// when the live laptop cannot be used. Frames are stepped, not filmed: the
// page runs on a fake clock that moves exactly 1/fps per frame, so a frame
// that takes two seconds to render still lands on time, and two runs on the
// same renderer give the same pictures.
//
//   slidev-stage-record <dist> <out-dir> [--fps 50] [--size 1920x1080] [--slides 2-5]
//                       [--plate | --plate-only] [--plate-index public/plates.json] [--fingerprint F]
//                       [--hold 8] [--max 40] [--clicks all|world|none|'{"3":1}']
//                       [--base auto] [--seed 1] [--flash] [--skip-clips] [--cold all|6,9-10]
//                       [--events PATH] [--from-frame N] [--to-frame M]
//                       [--gl auto|gpu-nvidia|d3d12|llvmpipe|swiftshader|gl]
//                       [--chromium path] [--encoder auto|nvenc|x264]
//
//   NN.mp4        slide NN as it arrives: the flight, the settle, then --hold seconds
//   NN-cK.mp4     the same slide after its K-th click (a stop), when it has clicks
//                 (--clicks world: only the clicks on which the world changes)
//   NN-plate.mp4  with --plate: the same frames as the world alone — without
//                 the slide's text, the halo, the stop HUD, the scrim, the
//                 paper grain or the videos addon's push overlay (the list is
//                 lib/record-page.mjs's PLATE_HIDDEN) — for the editor to set
//                 their own type over, and for the stage to play under the
//                 slide where the world cannot run (stage/fallback.js), which
//                 draws its scrim and grain over the plate as over the world.
//                 Encoded on the plate profile, rate-capped at 4 Mbit/s (the
//                 stage streams a plate from the talk's release; see
//                 lib/record-ffmpeg.mjs), where the takes are near lossless.
//                 --plate-only writes the plates alone, half the frames shot.
//                 A click has a plate (NN-cK-plate.mp4) only where the world
//                 changes on it (the stage's steps, pose, stop or station before
//                 and after the click differ): a click that only brings text in
//                 has none (and, under --plate-only, no take at all), and the
//                 stage keeps the plate before it standing. A click's plate
//                 begins on the world as it stood at the click before, settled
//   plates.json   with --plate-index PATH: the plate index the stage reads
//                 (stage/fallback.js: which slides and clicks have a plate,
//                 each plate's file, seconds and fingerprint), written to PATH —
//                 the deck's public/plates.json, committed. A take of the whole
//                 deck replaces it; a take with --slides replaces those slides'
//                 entries and keeps the rest. --fingerprint F is stored with
//                 each plate of the take: a string for all, or a JSON map of
//                 slide to string ('{"4":"…"}'), for whoever tells a stale plate
//   index.json    the edit list: every file, its length, where the camera
//                 stood, the clips it shows or could not record, flash warnings;
//                 `hold` and `plateFps` (the plates' rate, the same as fps) for
//                 whoever plays the plates. The takes are silent: a clip's
//                 `sound` says where in the take it played (`start` and `end`,
//                 the take's seconds; `t`, the clip's own second at `start`;
//                 `muted`, `volume`, `loop`), for whoever lays the source clip's
//                 sound back under it (slidev-videos pptx)
//
//   --events PATH  (rc.10) the stage's event log over the takes (stage/event-log.js: a builder's moments, as the lhcb
//                 detector's start, cross, flyout, bloom, cascade and let-go; `slide` at each opening), written to
//                 PATH as one JSON array, in order: [{ name, frame, t, world, slide, click, detail, take, clicks }]:
//                 `world` the world time the event happened at (world seconds: a slide's `rate` bends them), `frame`
//                 the take's frame on which the world clock first reaches it (0-based, counted from the take's first
//                 frame whether or not --from-frame left it out; an event the take ended before is not in the file,
//                 index.json has it at frame null), `t` = frame / fps
//                 (output seconds), `take` the slide it was recorded on and `clicks` the take's click. Events from
//                 before the take's first frame are left out. index.json gives each segment its `events`, `world0`
//                 (the world time on its first frame) and `lead`.
//   frameSha1     (index.json, rc.10) each frame's picture, hashed (16 hex digits), for comparing takes frame by frame
//   opened        (index.json, rc.10) the world time the slide opened at (its `slide` event; 0 for a page's load)
//   lead          (index.json, rc.10) the world seconds the slide had run before the take's first frame was stepped,
//                 counted from its opening (its `slide` event; from the world's 0 for a slide opened by the page's
//                 load: under the recorder the world stands at 0 until the page has loaded, then steps once a frame
//                 of the take's, so a take opened by the load has lead 0): on frame i the world has run
//                 lead + (i + 1) / fps since the slide opened, at rate 1
//   --from-frame N, --to-frame M  (rc.10) a partial take, by the take's own frames (0-based, both taken): the clock
//                 runs from the take's start through every frame as in a whole take (stepped, not skipped: the world
//                 is the same frame for frame), with no picture taken before N, and stops after M (or at the take's
//                 own end: settle and hold, or --max). For re-rendering a segment; the segment says `firstFrame`,
//                 `lastFrame` and `takeFrames`
//   --seed    Math.random's seed before the deck runs, and (rc.10) the take's seed for the stage's asynchronous
//             builds (globalThis.__stageSeed, stage/random.js): two takes with one seed draw the same grains
//
// Each slide arrives from the slide before it, as a presenter's audience sees
// it: that slide at its last click, settled, and its clips played to their
// end (a presenter waits for a clip), so the arrival starts over the clip's
// last frame; the edit list names those clips (`from`).
//
//   --cold    these slides (or all) open on themselves instead: the page is
//             loaded at the slide, with nothing of the slide before it — no
//             flight in, no clip run out, none of its running effects (a
//             form still dissolving, grains in flight). For a take that has
//             to start clean (Tokyo, 12 Nov: the finale's world take came in
//             after the globe take and carried its grains across the frame;
//             the talk had put an empty slide between them). The world
//             comes up as on a page load, out of its fade-in. The segment
//             says `cold: true`
//
// A clip slide has no plate: the clip is the picture itself. The next slide's
// plate begins on the world as it stood under the clip (the clip and the push
// overlay are hidden in the plate), which is where the live world would have
// been, so the stage's advance-on-end can go straight on to it (the player
// goes on without a world only onto a loaded plate): the clip's fade lands on
// the plate's first frame, or its push, where the overlay runs, is drawn live
// over it.
//
//   --hold    seconds held once a slide has settled (camera landed, forms
//             built, type risen in); a clip slide holds for the rest of its clip
//   --max     seconds at most per file
//   --base    the base the deck was built for; auto reads it from index.html
//   --flash   a rough flash check of each file (see lib/record-flash.mjs)
//   --gl      the WebGL backend: auto ($SLIDEV_STAGE_GL, else the fastest the
//             machine reaches), gpu-nvidia, d3d12, llvmpipe, swiftshader, or
//             gl (any but SwiftShader); see lib/chromium.mjs. The launcher's
//             none (no WebGL) is refused here, from $SLIDEV_STAGE_GL as well:
//             it would record the deck without its world
//
//   --skip-clips  a clip slide (a VideoPlayer's) is not filmed: its segment
//             names the clip (`embed`, no file) with how it plays (`duration`,
//             `loop`, and `muted`, `volume` and `start` as the player played it
//             over its first 0.7 s, within 6 s of the slide; null when it did
//             not play there: autoplay off), for whoever
//             cuts the takes to use the clip file itself (slidev-videos pptx);
//             the rest of its clicks go with it. Frame by frame through the
//             browser, a 4-minute clip at 50 fps took 53 minutes. The next
//             slide still arrives over the clip's last frame (its take begins
//             on this slide with the clip run to its end), from another origin
//             too. What the slide shows over or after its clip (a ClipEnd line,
//             an exit push, an AfterFlight) is in neither
//
// A clip slide is recorded when the clip is served from the deck itself
// (build with VITE_VIDEOS_LOCAL_FIRST=1 and the clips in public/videos/): the
// clip is set to its time on the fake clock each frame. A clip from elsewhere
// (a release URL) cannot be stepped that way; the slide is skipped and the
// edit list names the clip, for the editor to cut in from the source.
//
// Needs playwright-chromium and ffmpeg. The browser comes from lib/chromium.mjs,
// the launcher every stage tool shares: the GPU where it is reached, then
// llvmpipe, then SwiftShader, with a warning (every frame is drawn here, so
// the backend sets the pace). Run it inside `flock /tmp/slidev-stage-shots.lock`
// on a machine others render on: it does not take the lock itself.
// Exit 0 when a slide was recorded or named for cutting in, 1 on a failure
// or when the deck has none of the slides asked for, 2 on a usage error (an
// option, or $SLIDEV_STAGE_GL set to none or to a value it does not take);
// on 2 nothing is written.
import { mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { serve, normaliseBase, parseSlides, checkSlides, parseSize } from './lib/record-serve.mjs';
import { launch, loadPlaywright, MODES } from './lib/chromium.mjs';
import { resolveFfmpeg, pickEncoder, plateEncoder, encoder, decodeSmall } from './lib/record-ffmpeg.mjs';
import { seedRandom, recorderHooks, PLATE_HIDDEN } from './lib/record-page.mjs';
import { findFlashes } from './lib/record-flash.mjs';
import { mergePlateIndex, readPlateIndex } from '../stage/fallback.js';

const USAGE = "usage: slidev-stage-record <dist> <out-dir> [--fps 50] [--size 1920x1080] [--slides 2-5] [--plate | --plate-only] [--plate-index public/plates.json] [--fingerprint F] [--hold 8] [--max 40] [--clicks all|world|none|'{\"3\":1}'] [--base auto] [--seed 1] [--flash] [--skip-clips] [--cold all|6,9-10] [--events PATH] [--from-frame N] [--to-frame M] [--gl auto|gpu-nvidia|d3d12|llvmpipe|swiftshader|gl] [--chromium path] [--encoder auto|nvenc|x264]";
const GL = MODES.filter((m) => m !== 'none');
const PREROLL_STEP = 83;     // ms: the engine's own frame-time clamp (12 fps), so the world gets there in the fewest frames
const NOISE = /Wake Lock/;   // page errors that say nothing about the deck

// A malformed or unknown option throws (a usage error, exit 2): a typo would
// otherwise record something other than what was asked.
export function parseArgs(argv) {
  const o = { dist: null, out: null, fps: 50, size: [1920, 1080], slides: null, plate: false, plateOnly: false, plateIndex: null, fingerprint: null, skipClips: false, cold: null, hold: 8, max: 40, clicks: 'all', base: 'auto', seed: 1, flash: false, gl: 'auto', chromium: '', encoder: 'auto', events: null, fromFrame: null, toFrame: null };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => { const v = argv[++i]; if (v === undefined || v.startsWith('--')) throw new Error(`${a} wants a value`); return v; };
    const oneOf = (...names) => { const v = value(); if (!names.includes(v)) throw new Error(`${a} wants ${names.join(', ')} (got ${v})`); return v; };
    if (a === '--fps') o.fps = Number(value());
    else if (a === '--size') o.size = parseSize(value());
    else if (a === '--slides') o.slides = checkSlides(value());
    else if (a === '--plate') o.plate = true;
    else if (a === '--plate-only') { o.plate = true; o.plateOnly = true; }   // the plates alone: the texted pipe is not shot
    else if (a === '--plate-index') o.plateIndex = value();
    else if (a === '--fingerprint') o.fingerprint = parseFingerprint(value());
    else if (a === '--hold') o.hold = Number(value());
    else if (a === '--max') o.max = Number(value());
    else if (a === '--clicks') o.clicks = parseClicks(value());
    else if (a === '--base') o.base = value();
    else if (a === '--seed') o.seed = Number(value());
    else if (a === '--flash') o.flash = true;
    else if (a === '--events') o.events = value();
    else if (a === '--from-frame') o.fromFrame = Number(value());
    else if (a === '--to-frame') o.toFrame = Number(value());
    else if (a === '--skip-clips') o.skipClips = true;
    else if (a === '--cold') {
      const v = value();
      try { o.cold = v === 'all' ? v : checkSlides(v); } catch { throw new Error(`--cold wants all or slides and ranges, e.g. 6,9-10 (got ${v})`); }
    }
    else if (a === '--gl') o.gl = oneOf(...GL);
    else if (a === '--chromium') o.chromium = value();
    else if (a === '--encoder') o.encoder = oneOf('auto', 'nvenc', 'x264');
    // slidev-stage-shots' switch: a fallback rehearsed in the browser leaves the recorder, which films the world, nothing
    else if (a === '--force') throw new Error('--force: nothing to record under a forced fallback (the recorder films the world); rehearse it with slidev-stage-shots --force');
    else if (a === '-h' || a === '--help') o.help = true;
    else if (a.startsWith('-')) throw new Error(`unknown option ${a}`);
    else rest.push(a);
  }
  if (rest.length > 2) throw new Error(`one deck and one out-dir (got ${rest.join(', ')})`);
  [o.dist, o.out] = rest;
  if (!(o.fps > 0 && o.fps <= 120)) throw new Error('--fps wants a number of frames a second, 1-120');
  if (!(o.hold >= 0) || !(o.max > 0)) throw new Error('--hold and --max want seconds');
  if (!Number.isFinite(o.seed)) throw new Error('--seed wants a number');
  if (o.fromFrame != null && !(Number.isInteger(o.fromFrame) && o.fromFrame >= 0)) throw new Error('--from-frame wants a frame of the take, 0 or more');
  if (o.toFrame != null && !(Number.isInteger(o.toFrame) && o.toFrame >= (o.fromFrame ?? 0))) throw new Error('--to-frame wants a frame of the take, not before --from-frame');
  if ((o.fromFrame != null || o.toFrame != null) && o.plateIndex) throw new Error('--from-frame and --to-frame make a part of a take: not a plate for the plate index');
  if (o.plateIndex && !o.plate) throw new Error('--plate-index wants --plate or --plate-only (it lists the plates the take writes)');
  if (o.fingerprint != null && !o.plateIndex) throw new Error('--fingerprint goes into the plate index: give --plate-index');
  return o;
}

// a string for every plate of the take, or '{"4":"…"}' (slide → string)
function parseFingerprint(v) {
  if (!v.trimStart().startsWith('{')) return v;
  let m;
  try { m = JSON.parse(v); } catch { m = null; }
  if (!m || typeof m !== 'object' || Array.isArray(m) || !Object.entries(m).every(([k, f]) => /^\d+$/.test(k) && typeof f === 'string')) {
    throw new Error(`--fingerprint wants a string, or a map of slide to string, e.g. '{"4":"9f2c"}' (got ${v})`);
  }
  return m;
}

// What a click changes in the world, read off the stage (__stage.state()): the pose's target and
// station, the stop and the step bus. A click whose world is the same before and after it only
// brings the slide's text in: it has no plate, and the stage keeps the plate before it.
export const worldOf = (s) => (s ? JSON.stringify({ at: s.at ?? null, station: s.station ?? null, stop: s.stop ?? null, steps: s.steps ?? {} }) : null);
export const worldChanged = (before, after) => worldOf(before) !== worldOf(after);

// Click k of a slide (k ≥ 1) and whether the world changed on it → { skip, plate }: whether the
// click gets no take at all, and whether its take films a plate. A click that changes the world
// is taken (and filmed as a plate under --plate); one that does not gets no plate, and no take
// under --plate-only (nothing to film) or --clicks world.
export function clickPlan(o, changed) {
  if (changed) return { skip: false, plate: !!o.plate };
  return { skip: !!o.plateOnly || o.clicks === 'world', plate: false };
}

// The backend the launcher will look for, worked out as launch() does: --gl,
// else $SLIDEV_STAGE_GL, else auto. The recorder films the world, so the
// launcher's none (no WebGL) would record a deck without it; that and a value
// the launcher does not know are usage errors.
export function glMode(o, env = process.env) {
  const mode = o.gl && o.gl !== 'auto' ? o.gl : env.SLIDEV_STAGE_GL || 'auto';
  if (mode === 'none') throw new Error('slidev-stage-record: SLIDEV_STAGE_GL=none leaves nothing to record (the recorder draws every frame of the world); unset it or pass --gl');
  if (!GL.includes(mode)) throw new Error(`slidev-stage-record: SLIDEV_STAGE_GL wants ${GL.join(', ')} (got ${mode})`);
  return mode;
}

// The slide whose page a take of slide n is opened on: the one before it (the
// arrival an audience sees), or n itself where --cold names it.
export function arrivesFrom(o, n) {
  const cold = o.cold === 'all' || (o.cold != null && parseSlides(o.cold, 500).includes(n));
  return cold ? n : Math.max(1, n - 1);
}

// 'all' | 'world' | 'none' | '{"3":1}' (slide → how many of its clicks)
function parseClicks(v) {
  if (v === 'all' || v === 'world' || v === 'none') return v;
  let m;
  try { m = JSON.parse(v); } catch { m = null; }
  if (!m || typeof m !== 'object' || Array.isArray(m) || !Object.entries(m).every(([k, n]) => /^\d+$/.test(k) && Number.isInteger(n) && n >= 0)) {
    throw new Error(`--clicks wants all, world, none or a map of slide to clicks, e.g. '{"3":1}' (got ${v})`);
  }
  return m;
}

// The clip's sound, for whoever cuts the take (slidev-videos pptx lays the
// source clip's audio under it): fed every frame with the slide's clip as
// state() reads it. → null until the clip plays, then { start, t, end, muted,
// volume, loop }: `start` the take's second of the first frame the clip played
// on, `t` the clip's own second there (a clip already running when the take
// began, or seeked into, has t > 0), `end` the take's second of the last frame
// it played on; `muted` while it never played with its sound, `volume` the
// loudest it played at (a player ramps its sound in, from 0).
export function trackClip(track, i, fps, c) {
  if (!c || !c.playing) return track;
  const at = +(i / fps).toFixed(3);
  const volume = c.muted ? 0 : +(c.volume ?? 1).toFixed(3);
  if (!track) return { start: at, t: +(c.t || 0).toFixed(3), end: at, muted: !(volume > 0), volume, loop: !!c.loop };
  track.end = at;
  if (volume > 0) { track.muted = false; track.volume = Math.max(track.volume, volume); }
  return track;
}

// (rc.10) The stage's events over a take, each on the frame on which the world clock first reaches it: `worlds` the
// world time of each frame (0-based), `before` the world time just before the first. An event from before the take is
// left out; one the take ended before has frame null. → [{ name, frame, t, world, slide, click, detail }]
export function eventsOnFrames(events, worlds, before, fps) {
  const out = [];
  for (const e of events || []) {
    if (!Number.isFinite(e.world) || (before != null && e.world <= before)) continue;
    let frame = null;
    for (let i = 0; i < worlds.length; i++) if (worlds[i] != null && worlds[i] >= e.world - 1e-9) { frame = i; break; }
    out.push({ name: e.name, frame, t: frame == null ? null : +(frame / fps).toFixed(6), world: e.world, slide: e.slide ?? null, click: e.click ?? null, detail: e.detail ?? null });
  }
  return out;
}
const worldNow = (page) => page.evaluate(() => window.__stage?.probe?.elapsed ?? null);

// The segment's `clip`: by its path in the dist (`named`), and its sound.
export const clipEntry = (clip, track, named) => (clip ? { src: named(clip.src), recorded: true, sound: track } : null);

// --skip-clips: the segment of a clip slide that was not filmed, naming its
// clip and how it plays, from the sampled window (`track`, trackClip's): the
// sound as the player played it, and `start`, the clip's own second where the
// player started it (a dust sheet seeks past a black opening). A clip that
// did not play in the window (autoplay off) leaves its sound unknown (null):
// the player holds every clip muted until it plays.
export function embedEntry(n, k, clip, track, named, s) {
  const muted = track ? !!track.muted : null;
  const volume = track ? (muted ? 0 : track.volume) : null;
  return {
    slide: n, clicks: k, file: null, plate: null, embed: true,
    clip: { src: named(clip.src), recorded: false, embed: true, duration: clip.duration ?? null, loop: !!clip.loop, muted, volume, start: track ? track.t : 0 },
    at: s?.at ?? null, station: s?.station ?? null,
  };
}

// The sample of an embedded clip, 100 ms a look: until it has played past the
// player's sound ramp (600 ms, after a dust sheet's 1.9 s), 6 s at most
const EMBED_WAIT = 6000;
const EMBED_PLAYED = 0.7;

const pad = (n) => String(n).padStart(2, '0');
const snap = (cdp) => cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true }).then((r) => Buffer.from(r.data, 'base64'));
const look = (page, n) => page.evaluate((n) => ({ ...window.__rec.sync(), ...window.__rec.state(n) }), n);
// A seek that takes over 30 s is let go with a warning: the frame shows the clip where it stands.
const seeked = (page, warn) => page.waitForFunction(() => window.__rec.seeked(), null, { polling: 10, timeout: 30000 })
  .catch(async () => { const srcs = await page.evaluate(() => window.__rec.seeking()); warn?.(`a clip did not seek in 30 s: ${srcs.join(', ')}`); });

// A fresh page on the deck at slide `n`, its clock paused at load: nothing
// moves until the recorder moves it.
async function openDeck(browser, o, url, n, errors) {
  const context = await browser.newContext({ viewport: { width: o.size[0], height: o.size[1] }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (e) => { if (!NOISE.test(e.message)) errors.push(`pageerror: ${e.message.slice(0, 200)}`); });
  page.on('console', (m) => { if (m.type() === 'error' && !NOISE.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.addInitScript(seedRandom, o.seed);
  await page.addInitScript((seed) => { globalThis.__stageSeed = seed; }, o.seed);   // the stage's asynchronous builds (stage/random.js)
  await page.addInitScript(recorderHooks, { hidden: PLATE_HIDDEN });
  // one recorded frame is 1/fps of the world: the engine's frame-time clamp
  // (1/12 s, the hero's 1/30 s) would make a take under 12 fps run slow
  await page.addInitScript((dt) => { globalThis.__stageMaxDt = dt; }, 1 / o.fps);
  // (rc.10) an animation frame's time on the take's frame grid: what draws from it (the halo, the living layer, a
  // count) draws the same in every take, whatever the phase of the page's frames against the take's (it followed the
  // instant the page's load ended)
  await page.addInitScript((step) => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((t) => cb(Math.floor(t / step + 1e-6) * step));
  }, 1000 / o.fps);
  await page.goto(`${url}#/${n}`);
  // the world boots on the paused clock (data and shaders load in real time)
  await page.waitForFunction(() => window.__rec && window.__rec.state(0).ready, null, { polling: 50, timeout: 90000 });
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.evaluate(() => window.__rec.holdQuality());
  // the clock starts where load left it, a few ms in: square it to 100 ms, so
  // whatever reads the absolute time reads the same in every run
  const t = await page.evaluate(() => performance.now());
  if (t % 100) await page.clock.fastForward(100 - (t % 100));
  // (rc.10) the world steps from here, once a frame of the take's (stage/space.js recTick): before, it stood at 0
  await page.evaluate(() => { globalThis.__stageRecGo = true; });
  const cdp = await context.newCDPSession(page);
  return { context, page, cdp };
}

// Slidev's own navigation, by the URL: the slide, and how many of its clicks.
async function goTo(page, n, clicks = 0) {
  await page.evaluate(([n, c]) => { location.hash = c ? `#/${n}?clicks=${c}` : `#/${n}`; }, [n, clicks]);
  // wait until Slidev has taken it in (clicks included): the clock does not move before
  return page.waitForFunction(([n, c]) => { const s = window.__rec.state(n); return s.slide === n && s.shown && (!s.stage || s.clicks === c); }, [n, clicks], { polling: 20, timeout: 10000 }).then(() => true, () => false);
}

// Slide n is on screen: its page mounted and displayed. The hash says
// nothing at the deck's end, where Slidev may leave #/98 standing over a
// deck of six.
const shown = (page, n) => page.waitForFunction((n) => window.__rec.state(n).shown, n, { polling: 20, timeout: 5000 }).then(() => true, () => false);

// Slide n's clips have their first data in, or never will. Data comes in
// real time: a clip still loading when the clock moves on is taken up by its
// player a varying number of frames in, and the take with it. 30 s at most.
const loaded = (page, n, warn) => page.waitForFunction((n) => window.__rec.loaded(n), n, { polling: 50, timeout: 30000 })
  .catch(() => warn?.(`slide ${n}: a clip had not loaded in 30 s and is taken where it stands`));

// Run the world forward until slide n stands still (flown, built, type risen),
// at 12 frames a second and without a picture. A slide under a clip counts
// as still once the clip covers it; the clock waits for the clip to load, and
// a clip still arriving (a sheet of dust) keeps the slide from being still.
async function settle(page, n, { min = 1.5, max = 30, warn } = {}) {
  await loaded(page, n, warn);
  let t = 0;
  while (t < max * 1000) {
    await page.clock.fastForward(PREROLL_STEP);
    t += PREROLL_STEP;
    const s = await look(page, n);
    if (s.seeking) await seeked(page);
    const clip = s.clips.some((c) => c.src);
    if (t >= min * 1000 && s.running === 0 && !s.photosHeld && s.clips.every((c) => c.up) && ((!s.flying && s.assembled) || (clip && s.cover))) break;
  }
  return t / 1000;
}

// The clips playing on slide n played to their end, before the recorder
// leaves it for the next: a presenter waits for a clip, so the next slide
// arrives over its last frame (and a slide that carries that frame on starts
// seamlessly). The end is two seeks into the last frame (see toEnd() and
// again() in lib/record-page.mjs), from another origin too; the recorder
// waits until the last frame is on screen, 10 s at most. → the clips moved,
// [{ src, duration }]
async function clipsToEnd(page, n, warn) {
  const moved = await page.evaluate((n) => window.__rec.toEnd(n), n);
  if (moved.length) {
    await seeked(page, warn);
    await page.waitForFunction(() => window.__rec.presented(), null, { polling: 20, timeout: 10000 })
      .catch(() => warn(`slide ${n}: a clip's last frame was not on screen after 10 s`));
    await page.evaluate(() => window.__rec.again());
    await seeked(page, warn);
  }
  return moved;
}

// Frames of the slide on screen until it has settled and held, into one file
// (and its plate, on the plate encoder; with --plate-only the plate alone).
// → the segment's entry for the edit list, or a skip.
async function recordSegment({ page, cdp }, n, k, o, ff, enc, plateEnc, named, { plate = true } = {}) {
  const name = k ? `${pad(n)}-c${k}` : pad(n);
  const file = join(o.out, `${name}.mp4`), plateFile = join(o.out, `${name}-plate.mp4`);
  const step = 1000 / o.fps;
  let pipe = null, platePipe = null, opened = false;
  const hash = createHash('sha1'), plateHash = createHash('sha1');
  let i = 0, settledAt = -1, holdFrames = Math.round(o.hold * o.fps), capped = false, last = null, clip = null, sound = null;
  const warnings = [];
  const t0 = Date.now();
  // (rc.10) the world's time on each frame, for the events; --from / --to: the frames taken
  const worlds = [], before = await worldNow(page);
  const firstFrame = o.fromFrame ?? 0, endFrame = o.toFrame != null ? o.toFrame + 1 : Infinity;
  let taken = 0;
  const frameSha1 = [];   // each frame's picture, for comparing takes frame by frame (two takes, a partial one)
  try {
    for (;;) {
      await page.clock.fastForward(Math.round((i + 1) * step) - Math.round(i * step));
      const s = await look(page, n);
      last = s;
      clip = s.clips.find((c) => c.src) || clip;
      sound = trackClip(sound, i, o.fps, s.clips.find((c) => c.src));
      // --skip-clips: the clip is the slide's picture; named, not filmed (from another origin too)
      if (o.skipClips && !opened && clip && clip.player) {
        let track = sound, c = clip, rested = clip.playing ? null : clip.t;
        for (let j = 1; j <= EMBED_WAIT / 100 && !(track && track.end - track.start >= EMBED_PLAYED); j++) {
          await page.clock.fastForward(100);
          const t = await look(page, n);
          if (t.seeking) await seeked(page);
          const x = t.clips.find((y) => y.src);
          c = x || c;
          const was = track;
          track = trackClip(track, j, 10, x);
          // the player seeks, then plays: it started where it rested, up to a look before this one saw it
          if (!was && track && rested != null && rested <= track.t && track.t - rested <= 0.15) track.t = +rested.toFixed(3);
          if (x && !x.playing) rested = x.t;
        }
        return embedEntry(n, k, { ...c, src: clip.src }, track, named, s);
      }
      // a clip this browser cannot decode, or one from another origin, cannot be
      // stepped: hand the editor the source instead
      const undecodable = s.clips.find((c) => c.src && !c.decodable);
      if (undecodable || (clip && !clip.sameOrigin)) {
        pipe?.kill(); platePipe?.kill();
        await rm(file, { force: true }); await rm(plateFile, { force: true });
        const note = undecodable
          ? 'this browser cannot decode the clip: cut in the source clip, or record with --chromium pointing at a build that can'
          : 'the clip comes from another origin and cannot be stepped frame by frame: cut in the source clip';
        return { slide: n, clicks: k, skipped: true, note, clip: { src: (undecodable || clip).src }, at: s.at, station: s.station };
      }
      if (s.seeking) await seeked(page, (w) => warnings.push(`frame ${i}: ${w}`));
      if (!opened) {
        opened = true;
        // a clip is the picture itself: no plate for a clip slide (the next
        // slide's plate begins on the world under the clip: see the head of this file)
        if (o.plateOnly && clip) {
          return { slide: n, clicks: k, skipped: true, note: 'a clip slide has no plate: the clip is the picture itself, and the next slide\'s plate begins on the world as it stood under the clip', clip: { src: clip.src }, at: s.at, station: s.station };
        }
        if (!o.plateOnly) pipe = encoder(ff, enc, { fps: o.fps, out: file });
        if (o.plate && !clip && plate) platePipe = encoder(ff, plateEnc, { fps: o.fps, out: plateFile });
      }
      worlds.push(await worldNow(page));
      const take = i >= firstFrame;
      if (pipe && take) {
        const png = await snap(cdp);
        hash.update(png);
        frameSha1.push(createHash('sha1').update(png).digest('hex').slice(0, 16));
        await pipe.write(png);
      }
      if (platePipe && take) {
        await page.evaluate(() => window.__rec.plate(true));
        const plain = await snap(cdp);
        await page.evaluate(() => window.__rec.plate(false));
        plateHash.update(plain);
        await platePipe.write(plain);
      }
      if (take) taken++;
      i++;
      if (i >= endFrame) break;
      if (settledAt < 0 && s.running === 0 && !s.photosHeld && ((!s.flying && s.assembled && !clip) || (clip && s.cover))) {
        settledAt = i;
        // a clip that plays to its end holds for the rest of it
        if (clip && !clip.loop && clip.duration) holdFrames = Math.max(1, Math.ceil((clip.duration - clip.t) * o.fps));
      }
      if (settledAt >= 0 && i - settledAt >= holdFrames) break;
      if (i >= Math.round(o.max * o.fps)) { capped = true; break; }
    }
    if (pipe) await pipe.close();
    if (platePipe) await platePipe.close();
  } catch (e) {
    pipe?.kill(); platePipe?.kill();
    throw e;
  }
  const seconds = (Date.now() - t0) / 1000;
  const pageLog = await page.evaluate(() => window.__stage?.events?.() ?? []);
  const events = eventsOnFrames(pageLog, worlds, before, o.fps);
  // the slide's head start: its world seconds before the take's first frame, from its opening (or the world's 0)
  const openedAt = [...pageLog].reverse().find((e) => e.name === 'slide' && e.slide === n && (before == null || e.world <= before));
  const lead = before == null ? null : +(before - (openedAt ? openedAt.world : 0)).toFixed(6);
  return {
    slide: n, clicks: k, file: pipe ? `${name}.mp4` : null, plate: platePipe ? `${name}-plate.mp4` : null,
    frames: taken, seconds: +(taken / o.fps).toFixed(3), settle: settledAt >= 0 ? +(settledAt / o.fps).toFixed(3) : null, capped,
    ...(o.fromFrame != null || o.toFrame != null ? { firstFrame, lastFrame: i - 1, takeFrames: i } : {}),
    world0: worlds[0] ?? null, opened: openedAt ? openedAt.world : 0, lead, events,
    at: last?.at ?? null, station: last?.station ?? null,
    clip: clipEntry(clip, sound, named),
    sha1: pipe ? hash.digest('hex') : null, plateSha1: platePipe ? plateHash.digest('hex') : null, frameSha1: pipe ? frameSha1 : null,
    secondsPerFrame: +(seconds / Math.max(1, taken)).toFixed(3),
    ...(warnings.length ? { warnings: warnings.slice(0, 10) } : {}),
  };
}

export async function record(o, log = console.log) {
  // before anything is served, launched or written
  const gl = glMode(o);
  const { chromium } = loadPlaywright('slidev-stage-record');
  const dist = resolve(o.dist);
  o.out = resolve(o.out);
  const ff = resolveFfmpeg();
  const enc = pickEncoder(ff, o.encoder);
  const plateEnc = o.plate ? plateEncoder(enc) : null;   // the same codec, capped at 4 Mbit/s
  // the plate index this take goes into: read before anything is recorded (one that is there and
  // is not an index would lose the other slides' entries on a partial take)
  const indexPath = o.plateIndex ? resolve(o.plateIndex) : null;
  const oldIndex = indexPath ? await readIndex(indexPath) : null;
  const base = normaliseBase(o.base, dist);
  const { server, url, misses } = await serve(dist, { base });
  // a backend asked for and not reached is an error before anything is written
  const launched = await launch({ chromium, backend: gl, executable: o.chromium || undefined, tool: 'slidev-stage-record' })
    .catch((e) => { server.close(); throw e; });
  const { browser, renderer, backend, warning, executablePath, version } = launched;
  await mkdir(o.out, { recursive: true });
  // what the backend set for the browser; a path by its name only
  const set = Object.entries(launched.env).map(([k, v]) => (v.length > 32 ? k : `${k}=${v}`)).join(' ');
  log(`renderer: ${renderer}  (${backend}, Chromium ${version}${set ? `, ${set}` : ''})\nbrowser:  ${executablePath}\nffmpeg:   ${ff} (${enc.name}${plateEnc ? '; the plates capped at 4 Mbit/s' : ''})`);
  const errors = [];
  const report = {
    deck: dist, base, size: o.size, fps: o.fps, seed: o.seed, hold: o.hold, plateFps: o.plate ? o.fps : null, plateOnly: o.plateOnly, renderer, backend, browser: version, ffmpeg: ff, encoder: enc.name,
    ...(warning ? { warning } : {}), look: null, segments: [],
  };
  const save = () => writeFile(join(o.out, 'index.json'), JSON.stringify(report, null, 2) + '\n');
  const clicksFor = (n, total) => {
    if (o.clicks === 'none') return 0;
    if (o.clicks && typeof o.clicks === 'object') return Number(o.clicks[n] ?? 0);
    return total;
  };
  // a clip the deck serves itself goes by its path in the dist: the
  // recorder's server and its port are gone once the run ends
  const named = (src) => (src && src.startsWith(url) ? src.slice(url.length) : src);
  let frames = 0, wall = 0;
  try {
    for (const n of parseSlides(o.slides, 500)) {
      // each slide starts fresh, from the slide before it (at its last click),
      // settled and with its clips played out: the arrival is the one a
      // presenter's audience would see; a --cold slide on itself
      const from = arrivesFrom(o, n), cold = from === n && n > 1;
      const deck = await openDeck(browser, o, url, from, errors);
      let ended = [];
      try {
        if (cold && !(await shown(deck.page, n))) { log(`slide ${n} not found: the deck ends before it`); break; }
        if (from < n) {
          if (!(await shown(deck.page, from))) { log(`slide ${n} not found: the deck ends before slide ${from}`); break; }
          const before = await look(deck.page, from);
          if (before.clicksTotal) await goTo(deck.page, from, before.clicksTotal);
          const warn = (w) => log(`  ${w}`);
          await settle(deck.page, from, { warn });
          ended = await clipsToEnd(deck.page, from, warn);
          // slide n's own clip, preloading by now, is in before it is shown
          await loaded(deck.page, n, warn);
          if (!(await goTo(deck.page, n))) { log(`slide ${n} not found: the deck ends at ${from}`); break; }
          for (const c of ended) log(`slide ${from}'s clip run to its end (${c.src.split('/').pop()}, ${c.duration.toFixed(2)} s): slide ${n} arrives over its last frame`);
        }
        const first = await look(deck.page, n);
        report.look = first.look;
        // the slide's world as the stage hashes it, stored with its plates in the index (review L2)
        const world = await deck.page.evaluate(() => window.__stage?.state?.()?.world ?? null);
        const total = clicksFor(n, first.clicksTotal);
        for (let k = 0; k <= total; k++) {
          let plan = { skip: false, plate: true };
          if (k > 0) {
            const before = await stageState(deck.page);
            await deck.page.keyboard.press('ArrowRight');
            await deck.page.waitForFunction((k) => window.__rec.state(0).clicks >= k, k, { polling: 20, timeout: 10000 }).catch(() => {});
            plan = clickPlan(o, worldChanged(before, await stageState(deck.page)));
            if (plan.skip) {
              log(`${pad(n)}-c${k}  the world does not change on this click: no plate${o.plateOnly ? '' : ', no take (--clicks world)'}`);
              report.segments.push({ slide: n, clicks: k, skipped: true, textOnly: true, note: 'the world does not change on this click: the stage keeps the plate before it', file: null, plate: null });
              await save();
              continue;
            }
          }
          const t0 = Date.now();
          const seg = await recordSegment(deck, n, k, o, ff, enc, plateEnc, named, { plate: plan.plate });
          if (seg.skipped && seg.clip) seg.clip.src = named(seg.clip.src);
          if (seg.plate) seg.world = world;
          // the arrival begins on the last frame of these
          if (k === 0 && ended.length) seg.from = { slide: from, clipsEnded: ended.map((c) => named(c.src)) };
          if (cold) seg.cold = true;
          if (seg.embed) log(`${pad(n)}${k ? `-c${k}` : ''}  the clip, not filmed (--skip-clips): ${seg.clip.src}, ${seg.clip.duration?.toFixed?.(2) ?? '?'} s${seg.clip.muted ? ', muted' : `, volume ${seg.clip.volume}`}`);
          else if (!seg.skipped) {
            if (o.flash) {
              const small = await decodeSmall(ff, join(o.out, seg.file || seg.plate));
              const { transitions, warnings } = findFlashes(small, { w: 48, h: 27, fps: o.fps });
              seg.flash = { transitions: transitions.length, warnings };
            }
            frames += seg.frames ?? 0; wall += (Date.now() - t0) / 1000;
            log(`${seg.file || seg.plate}  ${seg.frames} frames  ${seg.seconds} s  settled at ${seg.settle ?? '-'} s${seg.capped ? ' (capped by --max)' : ''}  ${seg.secondsPerFrame} s/frame${seg.flash?.warnings.length ? `  FLASH: ${seg.flash.warnings.map((w) => `${w.flashes}/s at ${w.t} s`).join(', ')}` : ''}${seg.warnings ? `\n  ${seg.warnings.join('\n  ')}` : ''}`);
          } else log(`${pad(n)}${k ? `-c${k}` : ''}  skipped: ${seg.note} (${seg.clip.src})`);
          report.segments.push(seg);
          await save();
          // the clip covers the slide's clicks too (and a clip slide has no plates of its clicks either)
          if (seg.embed || (o.plateOnly && seg.skipped && seg.clip)) break;
        }
      } finally {
        await deck.context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  // where each file falls in a straight cut of them all, in order
  let at = 0;
  for (const s of report.segments) if (!s.skipped && (s.file || s.plate)) { s.start = +at.toFixed(3); at += s.seconds; }
  report.skipClips = o.skipClips;
  report.secondsPerFrame = frames ? +(wall / frames).toFixed(3) : null;
  report.errors = [...new Set(errors)].slice(0, 20);
  report.missing = [...new Set(misses)].slice(0, 20);
  if (indexPath) {
    const ix = mergePlateIndex(oldIndex, report.segments, { taken: o.slides ? parseSlides(o.slides, 500) : null, fingerprint: o.fingerprint });
    await mkdir(dirname(indexPath), { recursive: true });
    await writeFile(indexPath, JSON.stringify(ix, null, 2) + '\n');
    report.plateIndex = { path: indexPath, plates: ix.plates.length };
    log(`plate index: ${indexPath} (${ix.plates.length} plate(s)${o.slides ? `; slides ${o.slides} from this take, the rest kept` : ''})`);
  }
  if (o.events) {
    const path = resolve(o.events);
    // the events each take reached (index.json keeps those it ended before, at frame null)
    const all = report.segments.filter((x) => x.events).flatMap((x) => x.events.filter((e) => e.frame != null).map((e) => ({ ...e, take: x.slide, clicks: x.clicks })));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(all, null, 2) + '\n');
    report.eventsFile = path;
    log(`events: ${path} (${all.length})`);
  }
  await save();
  return report;
}

// the plate index at `path` → its JSON, null when there is none; one that is there and unreadable is an error
async function readIndex(path) {
  let text;
  try { text = await readFile(path, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  let json = null;
  try { json = JSON.parse(text); } catch { /* below */ }
  if (!readPlateIndex(json)) throw new Error(`--plate-index ${path}: there is a file and it is not a plate index (stage/fallback.js); move it away`);
  return json;
}

// the stage's own state (its probe), for what a click changes
const stageState = (page) => page.evaluate(() => window.__stage?.state?.() ?? null);

export async function main(argv = process.argv.slice(2)) {
  let o;
  try { o = parseArgs(argv); } catch (e) { console.error(`${e.message}\n${USAGE}`); return 2; }
  if (o.help || !o.dist || !o.out) { console.log(USAGE); return o.help ? 0 : 2; }
  try { glMode(o); } catch (e) { console.error(e.message); return 2; }
  let r;
  try { r = await record(o); } catch (e) { console.error(e.message || e); return 1; }
  if (r.errors.length) console.log(`\npage errors:\n  ${r.errors.join('\n  ')}`);
  if (r.missing.length) console.log(`\nnot in the dist: ${r.missing.join(', ')}`);
  const done = r.segments.filter((s) => !s.skipped && (s.file || s.plate));
  const named = r.segments.filter((s) => s.embed).length;
  console.log(`\n${done.length} file(s), ${r.segments.filter((s) => s.skipped).length} skipped,${named ? ` ${named} clip slide(s) left to the clip,` : ''} ${r.secondsPerFrame ?? '-'} s a frame on ${r.backend}, in ${o.out} (index.json)`);
  if (r.warning) console.error(r.warning);
  // nothing recorded and nothing to cut in: none of the slides asked for is in the deck
  if (!r.segments.length) { console.error('no slide recorded: the deck has none of --slides'); return 1; }
  return 0;
}

const invoked = (() => { try { return pathToFileURL(realpathSync(process.argv[1] || '')).href; } catch { return ''; } })();
if (import.meta.url === invoked) process.exit(await main());
