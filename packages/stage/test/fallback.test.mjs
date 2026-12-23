// The fallback layers (stage/fallback.js, components/StagePlate.vue, and
// what Stage.vue wires): where the world cannot run, which of a recorded
// plate, the living still and the still alone takes its place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fallbackLayer, plateName, plateUrls, plateRelease, platesDir, plateLocalFirst, plateEntry, plateStep, plateHeld, handOverWithout, capShowsWord, LAYERS, PLATE_REASONS,
  PLATE_INDEX, plateIndexUrl, readPlateIndex, plateFor, lastPlate, plateKey, plateWindow, clickEntry, mergePlateIndex, loadPlateIndex, plateIndexNow, _resetPlateIndex } from '../stage/fallback.js';
import { STAGE_OVER_WORLD, PLATE_HIDDEN, recorderHooks } from '../bin/lib/record-page.mjs';
import { FALLBACK_REASONS } from '../stage/diagnose.js';
import { STAGE_KEYS } from '../stage/types.js';

const here = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(here(p), 'utf8');

// ---- which layer ---------------------------------------------------------------------------
test('every reason, every motion, plates on and off: one layer each', () => {
  assert.deepEqual(LAYERS, ['world', 'world-floor', 'plate', 'living', 'still']);
  assert.deepEqual(PLATE_REASONS, ['no-webgl2', 'no-float-target', 'plugin', 'data', 'init', 'context-lost', 'slow', 'stall']);
  assert.deepEqual([...PLATE_REASONS, 'reduced-motion'].sort(), [...FALLBACK_REASONS].sort());   // diagnose.js's list, whole
  const motions = ['respect', 'floor', undefined, 'bogus'];
  const on = ['videos', 'plates', undefined], off = [false, '', null];
  for (const motion of motions) {
    // reduced motion: the world at its floor when the deck says so (T1 makes the
    // engine honour it), else the still alone — a plate and a drifting still are motion too
    for (const plates of [...on, ...off]) {
      assert.equal(fallbackLayer('reduced-motion', { motion, plates }), motion === 'floor' ? 'world-floor' : 'still', `reduced-motion ${motion} ${plates}`);
    }
    for (const reason of PLATE_REASONS) {
      for (const plates of on) assert.equal(fallbackLayer(reason, { motion, plates }), 'plate', `${reason} ${motion} ${plates}`);
      for (const plates of off) assert.equal(fallbackLayer(reason, { motion, plates }), 'living', `${reason} ${motion} ${plates}`);
    }
    // a reason the table does not know is still a world that cannot run: the plate, else the living still
    assert.equal(fallbackLayer('shader', { motion, plates: 'videos' }), 'plate');
    assert.equal(fallbackLayer('shader', { motion, plates: false }), 'living');
  }
  // no reason: the world runs
  for (const none of ['', null, undefined]) assert.equal(fallbackLayer(none, { motion: 'respect', plates: 'videos' }), 'world');
  // the defaults: motion respect, plates on
  assert.equal(fallbackLayer('no-webgl2'), 'plate');
  assert.equal(fallbackLayer('reduced-motion'), 'still');
  assert.equal(fallbackLayer('no-webgl2', {}), 'plate');
});

// ---- the plates' names and URLs -----------------------------------------------------------------
test('a plate is named as the recorder names it, two digits', () => {
  assert.equal(plateName(3), '03-plate.mp4');
  assert.equal(plateName(12), '12-plate.mp4');
  assert.equal(plateName('7'), '07-plate.mp4');
  assert.equal(plateName(101), '101-plate.mp4');
  for (const bad of [0, -1, NaN, null, undefined, '']) assert.equal(plateName(bad), '', String(bad));
});

test('the plates\' folder is read as the stills\' is', () => {
  assert.equal(platesDir(undefined), 'videos');
  assert.equal(platesDir(''), 'videos');
  assert.equal(platesDir('  '), 'videos');
  assert.equal(platesDir('plates'), 'plates');
  assert.equal(platesDir('/videos/plates/'), 'videos/plates');
  for (const off of [false, 'false', null]) assert.equal(platesDir(off), '', String(off));
});

test('the chain of a plate is the player\'s: local and the release, the deck\'s base first, local first in dev', () => {
  const base = '/cern_outreach_talks/2026_10_23_Innoday/';
  const remote = 'https://github.com/MindaugasSarpis/cern_outreach_talks/releases/download/videos-2026-10-00-innoday';
  const local = `${base}videos/09-plate.mp4`;
  assert.deepEqual(plateUrls('videos', 9, { base, remote, localFirst: true }), [local, `${remote}/09-plate.mp4`]);
  assert.deepEqual(plateUrls('videos', 9, { base, remote, localFirst: false }), [`${remote}/09-plate.mp4`, local]);
  assert.deepEqual(plateUrls('videos', 9, { base, remote }), [`${remote}/09-plate.mp4`, local]);          // a deploy: the release first
  assert.deepEqual(plateUrls('videos', 9, { base, remote: '', localFirst: false }), [local]);               // no release configured: local only
  assert.deepEqual(plateUrls('videos', 9, { base }), [local]);
  // the base and the release with or without their trailing slash, the folder with or without its own
  assert.deepEqual(plateUrls('videos', 9, { base: base.slice(0, -1), remote: `${remote}/`, localFirst: true }), [local, `${remote}/09-plate.mp4`]);
  assert.deepEqual(plateUrls('/videos/', 9, { base, localFirst: true }), [local]);
  assert.deepEqual(plateUrls('videos', 9, {}), ['/videos/09-plate.mp4']);
  // plates off, or no slide: nothing to try
  assert.deepEqual(plateUrls('', 9, { base, remote }), []);
  assert.deepEqual(plateUrls(false, 9, { base, remote }), []);
  assert.deepEqual(plateUrls('videos', 0, { base, remote }), []);
  assert.deepEqual(plateUrls('videos', NaN, { base, remote }), []);
});

test('the release the plates are pulled from: stage.platesRelease, else the videos addon\'s', () => {
  const videos = { repo: 'MindaugasSarpis/cern_outreach_talks', release: 'videos-2026-10-00-innoday' };
  const dl = 'https://github.com/MindaugasSarpis/cern_outreach_talks/releases/download/videos-2026-10-00-innoday';
  assert.equal(plateRelease(undefined, videos, {}), dl);
  assert.equal(plateRelease('', videos, {}), dl);
  assert.equal(plateRelease(undefined, { repo: videos.repo }, {}), dl.replace('videos-2026-10-00-innoday', 'videos'));   // the addon's default tag
  assert.equal(plateRelease(undefined, {}, { VITE_VIDEO_REPO: 'o/r', VITE_VIDEO_RELEASE: 'v1' }), 'https://github.com/o/r/releases/download/v1');
  assert.equal(plateRelease(undefined, { release: 'v2' }, { VITE_VIDEO_REPO: 'o/r' }), 'https://github.com/o/r/releases/download/v2');   // headmatter beats env
  assert.equal(plateRelease(undefined, undefined, {}), '');           // no repo anywhere: local only
  assert.equal(plateRelease(undefined, {}, undefined), '');
  // the deck's own: a URL, or owner/repo@tag; false turns the remote off
  assert.equal(plateRelease('https://cdn.example.org/plates/', videos, {}), 'https://cdn.example.org/plates');
  assert.equal(plateRelease('o/r@plates-1', videos, {}), 'https://github.com/o/r/releases/download/plates-1');
  assert.equal(plateRelease(false, videos, {}), '');
  assert.equal(plateRelease('nonsense', videos, {}), '');            // not a URL, not a release: no remote
});

test('local first in dev, or when the build says so', () => {
  assert.equal(plateLocalFirst({ DEV: true }), true);
  assert.equal(plateLocalFirst({ DEV: false, VITE_VIDEOS_LOCAL_FIRST: '1' }), true);
  assert.equal(plateLocalFirst({ VITE_VIDEOS_LOCAL_FIRST: '0' }), false);
  assert.equal(plateLocalFirst({}), false);
  assert.equal(plateLocalFirst(undefined), false);
});

// ---- how a plate enters ---------------------------------------------------------------------
test('only a forward step from the slide before replays a plate\'s arrival; a back-step, a jump or a mount mid-deck holds the settled world', () => {
  assert.equal(plateEntry(8, 9), 'replay');
  assert.equal(plateEntry('8', '9'), 'replay');     // as a dataset would hand them
  assert.equal(plateEntry(10, 9), 'hold');           // a back-step: the flight the audience saw, the other way — and after a clip slide, the clip's end again
  assert.equal(plateEntry(9, 8), 'hold');
  assert.equal(plateEntry(8, 10), 'hold');           // a jump
  assert.equal(plateEntry(3, 12), 'hold');
  assert.equal(plateEntry(12, 3), 'hold');
  assert.equal(plateEntry(9, 9), 'hold');            // no step at all
  // the layer mounting: the deck's opening at slide 1 is an arrival; mid-deck (a reload, a late fallback) the settled world
  assert.equal(plateEntry(null, 1), 'replay');
  assert.equal(plateEntry(undefined, 1), 'replay');
  assert.equal(plateEntry(null, 2), 'hold');
  assert.equal(plateEntry(undefined, 7), 'hold');
  for (const bad of [NaN, 'x', {}]) { assert.equal(plateEntry(bad, 1), 'hold', String(bad)); assert.equal(plateEntry(1, bad), 'hold', String(bad)); }
});

// A back-step 10→9 at Innoday (v0.8.2, forced no-webgl2) read data-stage-plate="playing": sync()
// let go of the hold as soon as the seek to the end was *issued*, and in the same call, the seek
// not landed (el.ended still false), played the plate. A slide entered to hold never plays on that
// visit: the seek is made once, and it rests until the seek lands and it is ended (`held`).
test('plateStep: a slide to hold is seeked to its end once and never played on that visit, landed or not', () => {
  const base = { current: true, hold: true, sought: false, covered: false, hidden: false, ended: false };
  assert.deepEqual(plateStep(base), { seek: true, run: 'pause' });                           // the back-step: seek, rest
  assert.deepEqual(plateStep({ ...base, sought: true }), { seek: false, run: 'pause' });    // the seek in flight (the bug: played here)
  assert.deepEqual(plateStep({ ...base, sought: true, ended: true }), { seek: false, run: 'pause' });   // landed: held
  // a forward step replays; covered, hidden or ended rests; a slide not on screen rests where it stands
  assert.deepEqual(plateStep({ ...base, hold: false }), { seek: false, run: 'play' });
  for (const k of ['covered', 'hidden', 'ended']) assert.deepEqual(plateStep({ ...base, hold: false, [k]: true }), { seek: false, run: 'pause' }, k);
  assert.deepEqual(plateStep({ ...base, current: false }), { seek: false, run: 'pause' });
  assert.deepEqual(plateStep({ ...base, current: false, hold: false }), { seek: false, run: 'pause' });
});

// ---- what a plate holds ---------------------------------------------------------------------
test('a plate is the world alone: the recorder\'s text-free pass hides what the stage draws live over it, as --stills does, and the push overlay', () => {
  // what the stage draws over the world, live, over a plate and a still alike: baked in, the scrim would be drawn twice (the world at dim² of its light)
  assert.deepEqual(STAGE_OVER_WORLD, ['.stage .scrim', '.stage .grain', '.stage .hud', '.stage-dip']);
  // rc.9: a dip's black is one of them, hidden from a plate and from a still by this one list (StageDip.vue had a rule of
  // its own for plates, and a still could carry the black); the live black plays once over either (the smoke's 8→9)
  const dip = read('../components/StageDip.vue');
  assert.match(dip, /<div class="stage-dip"/);
  assert.doesNotMatch(dip, /data-rec-plate/);
  for (const s of STAGE_OVER_WORLD) assert.ok(PLATE_HIDDEN.includes(s), s);
  // the slide's own layer (its clip with it), the halo, and the videos addon's push and dust overlay (components/VideoDust.vue's class names): a plate never holds a push
  for (const s of ['.slidev-layout', '.halo-layer', '.video-dust', '.video-zoom']) assert.ok(PLATE_HIDDEN.includes(s), s);
  assert.equal(new Set(PLATE_HIDDEN).size, PLATE_HIDDEN.length);
  const dust = read('../../../components/VideoDust.vue');
  for (const c of ['video-dust', 'video-zoom']) assert.match(dust, new RegExp(`class="${c}"`), c);
  // addInitScript serialises the hooks: the list reaches the page as their argument, and the recorder passes it
  const hooks = recorderHooks.toString();
  assert.match(hooks, /^function recorderHooks\(\{ hidden = \[\] \} = \{\}\)/);
  assert.match(hooks, /hidden\.map\(\(s\) => `html\[data-rec-plate\] \$\{s\}`\)\.join\(', '\)\} \{ visibility: hidden !important; \}/);
  assert.doesNotMatch(hooks, /html\[data-rec-plate\] \.slidev-layout/);   // no list of its own
  assert.match(read('../bin/record.mjs'), /addInitScript\(recorderHooks, \{ hidden: PLATE_HIDDEN \}\)/);
  // --stills hides the same of the stage, from the same list
  const shots = read('../bin/shots.mjs');
  assert.match(shots, /import \{ STAGE_OVER_WORLD \} from '\.\/lib\/record-page\.mjs'/);
  assert.match(shots, /addInitScript\(pageInit, \{[^}]*\bover: STAGE_OVER_WORLD\b[^}]*\}\)/);
  assert.match(shots, /\$\{cfg\.over\.join\(', '\)\}, \.stage-debug \{ visibility: hidden !important; \}/);
  assert.doesNotMatch(shots, /\.stage \.scrim, \.stage \.grain/);           // no list of its own either
});

// ---- v0.9.0's hand-over without a world ----------------------------------------------------
// <StageDepthGrains> opens on a clip's last frame and fades it into grains of the world. The
// recorder's text-free pass hides the slide (the still with it), so a plate of that slide begins
// on the world with no grains yet and films them come in: the still must fade onto it as live,
// not cover it. Without a plate the still stays, as v0.9.0 has it.
test('the hand-over without a world: the still stays unless a plate plays under it; it fades as the plate plays, and is gone once the plate holds', () => {
  for (const layer of ['living', 'still', 'world-floor', 'world', '', undefined]) {
    for (const plate of ['none', 'loading', 'playing', 'paused', 'held', undefined]) {
      assert.deepEqual(handOverWithout(layer, plate), { still: 'stay', word: true }, `${layer}/${plate}`);
    }
  }
  assert.deepEqual(handOverWithout('plate', 'none'), { still: 'stay', word: true });       // no plate for this slide: the living still comes
  assert.deepEqual(handOverWithout('plate', undefined), { still: 'stay', word: true });
  assert.deepEqual(handOverWithout('plate', 'loading'), { still: 'stay', word: false });   // a plate with no frame yet is transparent: the still covers it
  assert.deepEqual(handOverWithout('plate', 'playing'), { still: 'fade', word: false });   // the arrival the recorder filmed: the grains come in under the fading still
  assert.deepEqual(handOverWithout('plate', 'paused'), { still: 'fade', word: false });
  assert.deepEqual(handOverWithout('plate', 'held'), { still: 'gone', word: true });       // the settled world (a back-step, a jump, the plate's end): the word  // a plate that stalls once it has played (venue Wi-Fi, readyState down to 2) still has its frame: the
  // fade goes on, the clip's last frame does not come back over the half-pulled-back world
  assert.deepEqual(handOverWithout('plate', 'loading', { played: true }), { still: 'fade', word: false });
  assert.deepEqual(handOverWithout('plate', 'loading', { played: false }), { still: 'stay', word: false });
  // … but a plate given up (the layer drops to the living still) brings the still back, played or not
  assert.deepEqual(handOverWithout('living', 'none', { played: true }), { still: 'stay', word: true });
  assert.deepEqual(handOverWithout('plate', 'none', { played: true }), { still: 'stay', word: true });
});

// The 8 s cap is for a plate that never loads (a hanging URL). A plate that plays is
// the arrival the recorder filmed, and its word comes with its end (held): the cap
// showed it at 8 s on example-lhcb's slide 5, a 17 s plate still playing. A plate
// that stalls past the cap, or never played, gets the word by it as before.
test('the 8 s cap shows the word unless the plate is playing', () => {
  assert.equal(capShowsWord('playing', true), false);
  for (const plate of ['loading', 'paused', 'none', 'held', undefined]) {
    assert.equal(capShowsWord(plate, true), true, `played/${plate}`);
    assert.equal(capShowsWord(plate, false), true, `not played/${plate}`);
  }
});

test('StageDepthGrains reads the layer and the plate off <html> where the world cannot run, and follows them', () => {
  const src = read('../components/StageDepthGrains.vue');
  assert.match(src, /import \{[^}]*\bhandOverWithout\b[^}]*\} from '\.\.\/stage\/fallback\.js'/);
  assert.match(src, /dataset\.stageLayer/);
  assert.match(src, /dataset\.stagePlate\b/);
  // it follows them as they change (loading → playing → held, or the plate given up for the living still)
  assert.match(src, /new MutationObserver\(/);
  assert.match(src, /attributeFilter: \['data-stage-layer', 'data-stage-plate'\]/);
  // the fade waits the live hand-over's `hold` and takes its `fade`: the plate was filmed on that timeline
  assert.match(src, /props\.hold/);
  // its first read waits a task: on slide enter <html> may still carry the slide before's
  // plate (`held` at its end) until StagePlate's own watch has published this slide's
  assert.match(src, /later\(0, follow\)/);
  assert.doesNotMatch(src, /attributeFilter[^\n]*\n\s*follow\(\)/);
  // once the plate has played, a stall is no reason to cover it again
  assert.match(src, /handOverWithout\(html\.dataset\.stageLayer, html\.dataset\.stagePlate, \{ played \}\)/);
  // a plate that never loads: the word by v0.9.0's 8 s all the same, not wordBy's 34
  assert.match(src, /later\(LOADING_CAP, /);
  // … and waits while the plate plays, looking again until it is not
  assert.match(src, /const cap = \(\) => \{\n\s+if \(id !== run\) return\n\s+if \(!capShowsWord\(html\.dataset\.stagePlate, played\)\) return later\(500, cap\)\n\s+word\.value = true\n\s+\}\n\s+later\(LOADING_CAP, cap\)/);
  assert.match(src, /const LOADING_CAP = 8000\b/);
  // a fallback after the hand-over began (a context lost for good, a rebuild that fails): followed at once
  assert.match(src, /addEventListener\('slidev-stage:fallback', onFallback\)/);
  assert.match(src, /removeEventListener\('slidev-stage:fallback', onFallback\)/);
  // the observer goes when the slide is left or the component unmounts
  assert.match(src, /\.disconnect\(\)/);
});

// ---- the components -------------------------------------------------------------------------
test('StagePlate plays the slide\'s plate muted, holds its last frame, says on <html> what it has, and keeps a slide each side', () => {
  const src = read('../components/StagePlate.vue');
  const propsBlock = /defineProps\(\{([\s\S]*?)\n\}\)/.exec(src)[1];
  const props = Object.fromEntries([...propsBlock.matchAll(/^\s+(\w+): \{ type: (\w+|\[[\w, ]+\])(?:, default: ([^}]+?))? \},?$/gm)].map((m) => [m[1], { type: m[2], def: m[3]?.trim() }]));
  assert.deepEqual(props, {
    slide: { type: 'Number', def: '1' },
    total: { type: 'Number', def: '0' },
    dir: { type: 'String', def: "'videos'" },
    base: { type: 'String', def: "'/'" },
    remote: { type: '[String, Array]', def: "''" },
    localFirst: { type: 'Boolean', def: 'false' },
    cdn: { type: 'String', def: "''" },                                  // (Cloudflare) the base the watchdog watches
    covered: { type: 'Boolean', def: 'false' },
    from: { type: 'Number', def: 'null' },                               // v0.11: over a running world, from that second
  });
  assert.match(src, /defineEmits\(\['state', 'exhausted'\]\)/);
  const tpl = /<template>([\s\S]*?)<\/template>/.exec(src)[1];
  const videos = [...tpl.matchAll(/<video\b[\s\S]*?<\/video>/g)].map((m) => m[0]);
  assert.equal(videos.length, 1);                                          // one element per plate of the window, from one tag
  const video = videos[0];
  assert.match(video, /\bv-for="s in slots"/);
  assert.match(video, /:key="s\.key"/);                                    // keyed by the slide and its click (plateKey): a step keeps the elements it has
  assert.match(video, /:data-slide="s\.no" :data-click="s\.k"/);
  assert.match(video, /ahead: s\.no === slide && currentK != null && s\.k > currentK/);   // this slide's plates of clicks still to come are not seen
  assert.match(src, /\.plate video\.next, \.plate video\.ahead \{ visibility: hidden; \}/);
  assert.match(video, /\bmuted\b/);
  assert.match(video, /\bplaysinline\b/);
  assert.match(video, /preload="auto"/);
  assert.doesNotMatch(video, /\bloop\b/);                                 // ended: the last frame holds
  assert.doesNotMatch(video, /\bposter\b/);                               // the living still under it is the poster, and a held plate before it (continuity)
  assert.doesNotMatch(video, /\bautoplay\b/);                             // play() is the stage's own call, after the cover and the tab are read
  assert.doesNotMatch(video, /\bcontrols\b/);
  assert.match(src, /plateUrls\(/);                                         // the chain, fall-through on error
  assert.match(src, /@error="/);
  assert.match(src, /@canplay="/);
  assert.match(src, /@ended="/);
  assert.match(src, /@loadedmetadata="sync"/);                             // a slide to hold is seeked as soon as it has its duration
  assert.match(src, /@seeked="sync"/);                                     // and says `held` once the seek has landed
  assert.match(src, /dataset\.stagePlate = /);
  assert.match(src, /dataset\.stagePlateNext = String\(/);
  assert.match(src, /delete html\.dataset\.stagePlateNext/);
  assert.match(src, /delete html\.dataset\.stagePlate\b/);
  assert.match(src, /document\.hidden/);
  assert.match(src, /props\.covered/);
  assert.match(src, /visibilitychange/);
  assert.match(src, /const KEEP_BEHIND = 1\b/);                             // n−1 stays loaded for a back-step
  assert.match(src, /const PRELOAD_AHEAD = 1\b/);                           // n+1 loads under this slide
  // how a plate enters is plateEntry's: a forward step replays from 0, anything else seeks to the end and holds; the next slide's element goes back to its start while hidden
  assert.match(src, /import \{[^}]*\bplateEntry\b[^}]*\} from '\.\.\/stage\/fallback\.js'/);
  assert.match(src, /watch\(\(\) => props\.slide, \(n, was\) => \{/);
  assert.match(src, /enter\(currentKey\.value, plateEntry\(was, n\) === 'replay' && !currentK\.value \? 'replay' : 'hold'\)/);   // a slide entered on a click's plate (a back-step lands on the last click) holds it
  assert.match(src, /if \(how === 'hold'\) hold\.add\(key\); else hold\.delete\(key\)/);
  assert.match(src, /else if \(plateEntry\(null, props\.slide\) === 'hold' \|\| currentK\.value\) hold\.add\(key\)/);   // mounted mid-deck, or on a click's plate
  // a click within the slide: clickEntry's (a forward click onto a recorded click replays; a click back holds; a text-only click stays)
  assert.match(src, /import \{[^}]*\bclickEntry\b[^}]*\} from '\.\.\/stage\/fallback\.js'/);
  assert.match(src, /const how = clickEntry\(wasC, c, wasK, k\)\n\s+if \(how !== 'stay'\) enter\(currentKey\.value, how\)/);
  assert.match(src, /el\.currentTime = el\.duration/);
  assert.match(src, /if \(el && el\.readyState > 0 && !hold\.has\(key\)\) \{ try \{ el\.currentTime = 0 \}/);
  assert.match(src, /const ahead = els\.get\(plateKey\(props\.slide \+ 1\)\)\n\s+if \(ahead && ahead\.readyState > 0 && ahead\.currentTime > 0\) \{ try \{ ahead\.currentTime = 0 \}/);
  // each element's step is plateStep's; the hold lasts the visit (it is not let go when the seek is issued), the seek is made once per visit
  assert.match(src, /const step = plateStep\(\{ current: key === currentKey\.value, hold: hold\.has\(key\), sought: sought\.has\(key\), covered: props\.covered, hidden, ended: el\.ended \}\)/);
  assert.match(src, /if \(step\.seek && seekEnd\(key\)\) sought\.add\(key\)/);
  assert.doesNotMatch(src, /hold\.delete\(no\)/);
  assert.equal([...src.matchAll(/hold\.delete\(key\)/g)].length, 2);         // only an entry to replay, and playFrom (an entry decision)
  assert.match(src, /sought\.delete\(key\)/);                              // a new visit seeks again
  // the plate index: asked for once under the base; the current plate is the one for the deck's click
  assert.match(src, /const index = ref\(plateIndexNow\(props\.base\)\)\nif \(index\.value === undefined\) loadPlateIndex\(props\.base\)\.then/);
  assert.match(src, /plateFor\(index\.value, props\.slide, click\.value, isDead\)/);
  assert.match(src, /plateWindow\(ix, props\.slide, \{ total: props\.total, dead: isDead \}\)/);   // under the page's veto (review L2)
  assert.match(src, /html\.dataset\.stagePlateClick = String\(currentK\.value \?\? 0\)/);
  assert.match(src, /delete html\.dataset\.stagePlateClick/);
  assert.match(src, /if \(!s\.k\) emit\('exhausted', s\.no\)/);          // a click's plate given up leaves the one below; the slide's own says so
  assert.match(src, /emit\('exhausted'/);
  assert.match(src, /emit\('state'/);
  assert.doesNotMatch(src, /\bconfigs\b/);                                  // it reads no headmatter: Stage.vue hands it everything
  assert.doesNotMatch(src, /#[0-9a-f]{3,8}\b/i);
  // the states it publishes
  for (const s of ['loading', 'playing', 'paused', 'held', 'none']) assert.match(src, new RegExp(`'${s}'`), s);
});

test('Stage.vue wires the layers: the still, the living still, the plate, then the scrim; the reason on <html> and on window', () => {
  const src = read('../components/Stage.vue');
  assert.match(src, /import StageLiving from '\.\/StageLiving\.vue'/);
  assert.match(src, /import StagePlate from '\.\/StagePlate\.vue'/);
  assert.match(src, /import \{[^}]*\bfallbackLayer\b[^}]*\} from '\.\.\/stage\/fallback\.js'/);
  // the order in the template: still, living, plate, scrim, grain
  const tpl = /<template>([\s\S]*?)<\/template>/.exec(src)[1];
  const at = (re) => { const m = re.exec(tpl); assert.ok(m, String(re)); return m.index; };
  const still = at(/<img v-if="[^"]*stillShown[^"]*" class="still"/), living = at(/<StageLiving\b/), plate = at(/<StagePlate\b/), scrim = at(/<div class="scrim"/), grain = at(/class="grain"/);
  assert.ok(still < living && living < plate && plate < scrim && scrim < grain, 'still < living < plate < scrim < grain');
  // the living still: the slide's still, its number as the seed, rests under a cover, the deck's motion, a missing still reported as the stage's own
  const livingTag = /<StageLiving\b([^>]*)\/>/.exec(tpl)[1];
  for (const p of [':src="', ':seed="nav.currentSlideNo.value"', ':covered="', ':motion="MOTION"', '@error="onStillError"']) assert.ok(livingTag.includes(p), p);
  const plateTag = /<StagePlate\b([^>]*)\/>/.exec(tpl)[1];
  for (const p of [':slide="nav.currentSlideNo.value"', ':total="', ':dir="PLATES"', ':base="', ':remote="PLATE_REMOTE"', ':local-first="PLATE_LOCAL_FIRST"', ':covered="covered"', '@state="', '@exhausted="']) assert.ok(plateTag.includes(p), p);
  // the plate stays mounted while the base layer is plate: a slide without one drops to the living still, the loaded neighbours stay
  assert.match(plateTag, /v-if="[^"]*layerBase === 'plate'/);
  assert.match(livingTag, /v-if="livingOn"/);
  assert.match(src, /const livingOn = computed\(\(\) => !printing\.value && \(layerBase\.value === 'plate' \|\| layerBase\.value === 'living' \|\| layer\.value === 'living'\)\)/);   // …or the mode's: light puts it over a resting world
  assert.match(tpl, /<img v-if="stillShown && !livingOn" class="still"/);     // the still is drawn once: the living still carries its own
  // the reason on <html> (T4's player reads it) and on window (the talks' LhcOpening listens), cleared on a rebuild and on unmount
  assert.match(src, /html\.dataset\.stageFallback = reason/);
  assert.match(src, /new CustomEvent\('slidev-stage:fallback', \{ detail: \{ reason, detail, layer/);
  assert.match(src, /dataset\.stageLayer = /);
  assert.equal((src.match(/delete html\.dataset\.stageFallback/g) || []).length >= 2, true);    // rebuild and unmount
  assert.equal((src.match(/delete html\.dataset\.stagePlateNext/g) || []).length, 1);          // unmount alone: a rebuild has no StagePlate to take it from (the layer is `still` while restoring)
  assert.equal((src.match(/delete html\.dataset\.stageLayer/g) || []).length >= 1, true);
  // the new keys, read where the validator can see them
  for (const k of ['motion', 'plates', 'platesRelease']) assert.match(src, new RegExp(`CFG\\.${k}\\b`), k);
  assert.match(src, /plateRemotes\(CFG\.platesRelease, configs(?:\s*&&\s*configs|\?\.)?\.videos, import\.meta\.env\)/);
  // reduced motion with motion: floor runs the world (at its floor once T1 lands) rather than stopping it
  assert.match(src, /world-floor/);
  // covered became a ref (the living still and the plate take it as a prop)
  assert.match(src, /const covered = ref\(false\)/);
  assert.doesNotMatch(src, /let covered\b/);
});

test('the stage keys the new config reads are the validator\'s', () => {
  for (const k of ['motion', 'plates', 'platesRelease']) assert.ok(STAGE_KEYS.includes(k), k);
});

// ---- the SFCs compile -----------------------------------------------------------------------
// @vue/compiler-sfc is vue's own (a peer of the addon), reachable here only
// through the workspace's pnpm store; where it is not installed the check is
// skipped, not failed.
function compilerSfc() {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const store = join(dir, 'node_modules', '.pnpm');
    if (existsSync(store)) {
      const hit = readdirSync(store).filter((d) => d.startsWith('@vue+compiler-sfc@')).sort().pop();
      if (hit) {
        const pkg = join(store, hit, 'node_modules', '@vue', 'compiler-sfc');
        return createRequire(pathToFileURL(join(pkg, 'package.json')))(pkg);
      }
    }
    dir = dirname(dir);
  }
  return null;
}

test('every component compiles', (t) => {
  const sfc = compilerSfc();
  if (!sfc) { t.skip('@vue/compiler-sfc not installed'); return; }
  const all = readdirSync(here('../components')).filter((f) => f.endsWith('.vue'));
  assert.ok(all.includes('StageSoundtrack.vue') && all.includes('Stage.vue'));
  for (const f of all) {
    const { descriptor, errors } = sfc.parse(read(`../components/${f}`), { filename: f });
    assert.deepEqual(errors, [], f);
    const id = f.replace(/\W/g, '');
    const script = sfc.compileScript(descriptor, { id, inlineTemplate: false });
    assert.ok(script.content.length > 0, f);
    const tpl = sfc.compileTemplate({ id, filename: f, source: descriptor.template.content, compilerOptions: { bindingMetadata: script.bindings } });
    assert.deepEqual(tpl.errors, [], f);
    for (const s of descriptor.styles) assert.deepEqual(sfc.compileStyle({ id, filename: f, source: s.content, scoped: s.scoped }).errors, [], f);
  }
});

// The plate's state names its slide (v0.11.1): a probe reading data-stage-plate right after a
// slide change read the slide before's value (the smoke's back-step check took slide 2's `held`
// for slide 3's, and slide 3's `playing` then counted against the back-step to 2).
test('StagePlate says whose state data-stage-plate is: data-stage-plate-slide, set with it, gone with it', () => {
  const src = read('../components/StagePlate.vue');
  assert.match(src, /html\.dataset\.stagePlate = s\n\s+html\.dataset\.stagePlateSlide = String\(props\.slide\)/);
  assert.match(src, /delete html\.dataset\.stagePlateSlide/);
  const smoke = read('../scripts/smoke.mjs');
  assert.match(smoke, /attributeFilter: \['data-stage-plate', 'data-stage-plate-slide'\]/);
  assert.doesNotMatch(smoke, /await untilPlate\(\[[^\]]*\]\)\n/);    // every wait names its slide
});

test('plateHeld: a held plate whose seek landed rests even when `ended` has not read true (slow machine: seeked before ended, nothing follows)', () => {
  const landed = { ended: false, hold: true, sought: true, seeking: false, currentTime: 2, duration: 2 };
  assert.equal(plateHeld(landed), true);
  assert.equal(plateHeld({ ...landed, ended: true, hold: false, sought: false, currentTime: 0 }), true);   // ended is held
  assert.equal(plateHeld({ ...landed, seeking: true }), false);                 // the seek still in flight
  assert.equal(plateHeld({ ...landed, sought: false }), false);                 // the seek not issued yet
  assert.equal(plateHeld({ ...landed, hold: false }), false);                   // a plate that replays is not held at its end
  assert.equal(plateHeld({ ...landed, currentTime: 1 }), false);                // not at the end
  assert.equal(plateHeld({ ...landed, duration: NaN }), false);                 // no metadata
});

test('StagePlate states `held` through plateHeld, not `ended` alone', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../components/StagePlate.vue', import.meta.url), 'utf8');
  assert.match(src, /plateHeld\(\{[^}]*seeking: el\.seeking/);
  assert.doesNotMatch(src, /if \(el\.ended\) return 'held'/);
});

// ---- the plate index (E5, E16) ------------------------------------------------------------------
// public/plates.json: which slides and clicks have a plate. With it the stage asks for those and no
// other (a slide it does not list goes to the living still at once); without it, the old rule.
const INDEX = { version: 1, plates: [
  { slide: 4, click: 0, file: '04-plate.mp4', seconds: 9.6, fingerprint: 'a' },
  { slide: 10, click: 0, file: '10-plate.mp4', seconds: 14, fingerprint: 'b' },
  { slide: 10, click: 1, file: '10-c1-plate.mp4', seconds: 6.2, fingerprint: 'b' },
  { slide: 10, click: 3, file: '10-c3-plate.mp4', seconds: 5, fingerprint: 'b' },
  { slide: 11, click: 0, file: '11-plate.mp4', seconds: 8, fingerprint: null },
] };

test('a click\'s plate is named as the recorder names it: NN-cK-plate.mp4', () => {
  assert.equal(plateName(10, 1), '10-c1-plate.mp4');
  assert.equal(plateName(3, 12), '03-c12-plate.mp4');
  assert.equal(plateName(3, 0), '03-plate.mp4');
  assert.equal(plateName(3), '03-plate.mp4');
  assert.equal(plateName(3, -1), '');
  assert.deepEqual(plateUrls('videos', 10, { base: '/d/', remote: 'https://r', click: 1 }), ['https://r/10-c1-plate.mp4', '/d/videos/10-c1-plate.mp4']);
  assert.deepEqual(plateUrls('videos', 10, { base: '/d/', remote: 'https://r' }), ['https://r/10-plate.mp4', '/d/videos/10-plate.mp4']);
  assert.equal(plateIndexUrl('/cern_outreach_talks/2026_12_21_LPPM'), '/cern_outreach_talks/2026_12_21_LPPM/plates.json');
  assert.equal(plateIndexUrl('/'), '/plates.json');
  assert.equal(plateIndexUrl(), '/plates.json');
  assert.equal(PLATE_INDEX, 'plates.json');
});

test('readPlateIndex: the slides and their clicks with a plate; anything else is no index', () => {
  assert.deepEqual(readPlateIndex(INDEX), { worlds: {}, slides: { 4: [0], 10: [0, 1, 3], 11: [0] } });
  assert.deepEqual(readPlateIndex({ plates: [] }), { worlds: {}, slides: {} });                     // an index that lists none: no slide has a plate
  assert.deepEqual(readPlateIndex({ plates: [{ slide: 2 }] }), { worlds: {}, slides: { 2: [0] } });  // click defaults to the slide's own
  // a click plate without its slide's own plate is not counted (the recorder writes none such)
  assert.deepEqual(readPlateIndex({ plates: [{ slide: 5, click: 1 }, { slide: 6, click: 0 }] }), { worlds: {}, slides: { 6: [0] } });
  // junk entries are left out, the rest kept; a duplicate counts once
  assert.deepEqual(readPlateIndex({ plates: [null, { slide: 0 }, { slide: 1.5 }, { slide: 'x' }, { slide: 2, click: -1 }, { slide: 3 }, { slide: 3, click: 0 }] }), { worlds: {}, slides: { 3: [0] } });
  // not an index: the old rule
  for (const bad of [null, undefined, 1, 'x', [], {}, { plates: {} }, { version: 2, plates: [] }, { version: 'x', plates: [] }]) assert.equal(readPlateIndex(bad), null, JSON.stringify(bad));
  assert.deepEqual(readPlateIndex({ version: 1, plates: [] }), { worlds: {}, slides: {} });
});

test('plateFor picks NN-cK, else NN: the highest click at or below the deck\'s with a plate', () => {
  const ix = readPlateIndex(INDEX);
  assert.equal(plateFor(ix, 10, 0), 0);
  assert.equal(plateFor(ix, 10, 1), 1);
  assert.equal(plateFor(ix, 10, 2), 1);          // a text-only click keeps the plate before it
  assert.equal(plateFor(ix, 10, 3), 3);
  assert.equal(plateFor(ix, 10, 9), 3);
  assert.equal(plateFor(ix, 4, 2), 0);           // no click plates: the slide's own at every click
  assert.equal(plateFor(ix, 3, 0), null);        // not in the index: no plate at all
  assert.equal(plateFor(ix, 3, 2), null);
  assert.equal(plateFor(null, 4, 0), null);
  assert.equal(lastPlate(ix, 10), 3);            // a back-step into slide 10 lands on its last click
  assert.equal(lastPlate(ix, 4), 0);
  assert.equal(lastPlate(ix, 5), null);
  // a click plate given up leaves the one below it; the slide's own given up leaves none
  const dead = (no, k) => no === 10 && k === 3;
  assert.equal(plateFor(ix, 10, 3, dead), 1);
  assert.equal(lastPlate(ix, 10, dead), 1);
  assert.equal(plateFor(ix, 10, 3, (no, k) => no === 10 && k === 0), null);
});

test('a slide absent from the plate index is never a plate slot; the window is the slide before\'s last plate, this slide\'s plates, the next\'s own', () => {
  const ix = readPlateIndex(INDEX);
  const keys = (slide, o) => plateWindow(ix, slide, o).map((s) => s.key);
  assert.deepEqual(keys(10), ['10', '10-c1', '10-c3', '11']);          // slide 9 is not in the index
  assert.deepEqual(keys(11), ['10-c3', '11']);                         // a back-step from 11 lands on 10's last click
  assert.deepEqual(keys(5), ['4']);
  assert.deepEqual(keys(3), ['4']);                                    // slide 3 itself: no slot, never asked for
  assert.deepEqual(keys(4), ['4']);
  assert.deepEqual(keys(7), []);
  assert.deepEqual(keys(10, { total: 10 }), ['10', '10-c1', '10-c3']); // nothing past the deck's end
  assert.deepEqual(plateWindow(ix, 10)[1], { key: '10-c1', no: 10, k: 1 });
  const dead = (no, k) => (no === 10 && k === 1) || (no === 11 && k === 0);
  assert.deepEqual(keys(10, { dead }), ['10', '10-c3']);
  assert.deepEqual(keys(11, { dead }), ['10-c3']);
  assert.deepEqual(plateWindow(readPlateIndex({ plates: [] }), 4).map((s) => s.key), []);
  assert.equal(plateKey(10, 0), '10');
  assert.equal(plateKey(10, 2), '10-c2');
});

test('clickEntry: a forward click onto a recorded click replays its plate; a click back or a jump holds; a text-only click stays', () => {
  assert.equal(clickEntry(0, 1, 0, 1), 'replay');
  assert.equal(clickEntry(1, 2, 1, 1), 'stay');      // click 2 has no plate: 1's stands
  assert.equal(clickEntry(2, 3, 1, 3), 'replay');    // 3's plate begins where 1's ended (2 changed nothing in the world)
  assert.equal(clickEntry(1, 0, 1, 0), 'hold');      // a click back: the settled world before the click
  assert.equal(clickEntry(3, 2, 3, 1), 'hold');
  assert.equal(clickEntry(0, 3, 0, 3), 'hold');      // a jump over clicks (#/10?clicks=3)
  assert.equal(clickEntry(0, 2, 0, 1), 'hold');      // a jump landing past the plate's own click
  assert.equal(clickEntry(4, 4, 3, 3), 'stay');
});

test('mergePlateIndex: a whole take replaces the index; a partial take replaces its slides and keeps the rest', () => {
  const take = [
    { slide: 4, clicks: 0, plate: '04-plate.mp4', seconds: 9.6 },
    { slide: 5, clicks: 0, plate: null, skipped: true },                 // a clip slide: no plate
    { slide: 10, clicks: 1, plate: '10-c1-plate.mp4', seconds: 6.2 },
    { slide: 10, clicks: 0, plate: '10-plate.mp4', seconds: 14 },
    { slide: 10, clicks: 2, plate: null, skipped: true, textOnly: true },
  ];
  const whole = mergePlateIndex({ version: 1, plates: [{ slide: 2, click: 0, file: '02-plate.mp4', seconds: 1, fingerprint: 'old' }] }, take, { fingerprint: 'fp' });
  assert.deepEqual(whole, { version: 1, plates: [
    { slide: 4, click: 0, file: '04-plate.mp4', seconds: 9.6, fingerprint: 'fp', world: null },
    { slide: 10, click: 0, file: '10-plate.mp4', seconds: 14, fingerprint: 'fp', world: null },
    { slide: 10, click: 1, file: '10-c1-plate.mp4', seconds: 6.2, fingerprint: 'fp', world: null },
  ] });
  // --slides 4-5: slide 2 and 10 kept as they were, 5 (now a clip) gone, 4 the new take's
  const old = { version: 1, plates: [
    { slide: 2, click: 0, file: '02-plate.mp4', seconds: 1, fingerprint: 'x' },
    { slide: 4, click: 0, file: '04-plate.mp4', seconds: 3, fingerprint: 'x' },
    { slide: 4, click: 1, file: '04-c1-plate.mp4', seconds: 3, fingerprint: 'x' },
    { slide: 5, click: 0, file: '05-plate.mp4', seconds: 3, fingerprint: 'x' },
    { slide: 10, click: 0, file: '10-plate.mp4', seconds: 2, fingerprint: 'x' },
  ] };
  const part = mergePlateIndex(old, take.slice(0, 2), { taken: [4, 5], fingerprint: { 4: 'h4', 5: 'h5' } });
  assert.deepEqual(part.plates.map((e) => [e.slide, e.click, e.fingerprint, e.seconds]), [[2, 0, 'x', 1], [4, 0, 'h4', 9.6], [10, 0, 'x', 2]]);
  // no fingerprint given: null; no old index: the take alone
  assert.deepEqual(mergePlateIndex(null, take.slice(0, 1), { taken: [4] }).plates, [{ slide: 4, click: 0, file: '04-plate.mp4', seconds: 9.6, fingerprint: null, world: null }]);
  // what it writes reads back
  assert.deepEqual(readPlateIndex(whole), { worlds: {}, slides: { 4: [0], 10: [0, 1] } });
});

test('loadPlateIndex: fetched once a page; a 404, junk or no answer is no index', async () => {
  _resetPlateIndex();
  assert.equal(plateIndexNow('/d/'), undefined);   // not asked for yet
  const calls = [];
  const ok = (body) => async (url, init) => { calls.push([url, init?.cache, init?.signal instanceof AbortSignal]); return { ok: true, json: async () => body }; };
  assert.deepEqual(await loadPlateIndex('/d/', { fetch: ok(INDEX) }), readPlateIndex(INDEX));
  assert.deepEqual(await loadPlateIndex('/d', { fetch: ok({}) }), readPlateIndex(INDEX));   // the same URL: asked once
  assert.deepEqual(calls, [['/d/plates.json', 'no-cache', true]]);
  assert.deepEqual(plateIndexNow('/d/'), readPlateIndex(INDEX));   // settled: a StagePlate mounted later has it at once
  assert.equal(await loadPlateIndex('/a/', { fetch: async () => ({ ok: false, status: 404 }) }), null);
  assert.equal(await loadPlateIndex('/b/', { fetch: async () => ({ ok: true, json: async () => { throw new SyntaxError('x') } }) }), null);
  assert.equal(await loadPlateIndex('/c/', { fetch: async () => { throw new TypeError('file://') } }), null);
  // no answer in time: none, and the request is cut off (a late answer cannot change the rule mid-session)
  let aborted = false;
  assert.equal(await loadPlateIndex('/e/', { fetch: (u, init) => { init.signal.addEventListener('abort', () => { aborted = true; }); return new Promise(() => {}); }, ms: 20 }), null);
  assert.equal(aborted, true);
  // the default bound is long: a held main thread runs the cut-off and the answer in either order once free
  assert.match(read('../stage/fallback.js'), /export function loadPlateIndex\(base = '\/', \{ fetch: get = globalThis\.fetch, ms = 15000 \} = \{\}\)/);
  assert.equal(await loadPlateIndex('/f/', { fetch: null }), null);
  assert.equal(plateIndexNow('/a/'), null);        // settled as none: the old rule
  _resetPlateIndex();
  assert.equal(plateIndexNow('/d/'), undefined);
});

// Review S1, the watchdog's hand-over: Stage.vue's plateFrom is the seconds since the slide was entered, and a click's
// plate began on its click. Only the slide's own plate plays from there; a click's plate holds its settled world.
test('fromEntry: over a running world the slide\'s own plate plays from `from`, a click\'s plate holds (review S1)', async () => {
  const { fromEntry } = await import('../stage/fallback.js');
  assert.deepEqual(fromEntry(0, 12.5), { from: 12.5 });
  assert.deepEqual(fromEntry(0, -1), { from: 0 });
  assert.deepEqual(fromEntry(1, 12.5), { hold: true });
  assert.deepEqual(fromEntry(3, 0), { hold: true });
  assert.deepEqual(fromEntry(null, 4), { from: 4 });
  const src = read('../components/StagePlate.vue');
  assert.match(src, /watch\(\(\) => props\.from, \(at\) => \{ if \(at != null && currentKey\.value != null\) \{ enterFrom\(currentKey\.value, at\); nextTick\(sync\) \} \}\)/);
  assert.match(src, /if \(props\.from != null\) enterFrom\(key, props\.from\)/);
  assert.match(src, /const enterFrom = \(key, at\) => \{ const e = fromEntry\(currentK\.value, at\); if \(e\.hold\) \{ hold\.add\(key\); sought\.delete\(key\); startAt = null \} else playFrom\(key, e\.from\) \}/);
});

// Review L2: with an index the stage asked for a listed slide's plate without looking at its page. An index taken
// before slides were inserted lists a clip slide, and its plate was fetched under the clip, beside it (MasterTalk's
// bandwidth failure, 7 Dec). The clip on the page still vetoes a listed plate (asked for once the page says no clip,
// or past its wait, as without an index), and each plate carries the stage's hash of its slide's world (`world`, the
// slide's space and steps, written by the recorder): a listed slide whose world the deck no longer has is stale.
test('a stale plate index cannot fetch a plate under a clip or of another slide (review L2)', async () => {
  const { slideWorld, indexSlots, indexStale } = await import('../stage/fallback.js');
  // the world: the slide's space and steps, whatever their key order; null with neither
  const w = slideWorld({ space: { at: 'far', dim: 0 }, steps: { a: 1 }, layout: 'default' });
  assert.match(w, /^[0-9a-f]{8}$/);
  assert.equal(slideWorld({ steps: { a: 1 }, space: { dim: 0, at: 'far' }, title: 'x' }), w);
  assert.notEqual(slideWorld({ space: { at: 'near', dim: 0 }, steps: { a: 1 } }), w);
  assert.equal(slideWorld({ layout: 'cover' }), null);
  assert.equal(slideWorld(null), null);
  // the index keeps each slide's world, from its own plate; the take writes it
  const ix = readPlateIndex({ version: 1, plates: [
    { slide: 3, click: 0, file: '03-plate.mp4', seconds: 4, fingerprint: null, world: 'aaaa0003' },
    { slide: 4, click: 0, file: '04-plate.mp4', seconds: 4, fingerprint: null, world: w },
    { slide: 5, click: 0, file: '05-plate.mp4', seconds: 4, fingerprint: null },
  ] });
  assert.deepEqual(ix.worlds, { 3: 'aaaa0003', 4: w });
  assert.deepEqual(mergePlateIndex(null, [{ slide: 4, clicks: 0, plate: '04-plate.mp4', seconds: 2, world: w }]).plates[0].world, w);
  assert.equal(mergePlateIndex(null, [{ slide: 4, clicks: 0, plate: '04-plate.mp4', seconds: 2 }]).plates[0].world, null);
  // stale: the index's world for the slide is not the deck's; unknown on either side is not stale
  const deck = { 3: w, 4: w, 5: w };
  assert.equal(indexStale(ix, 3, (n) => deck[n]), true);
  assert.equal(indexStale(ix, 4, (n) => deck[n]), false);
  assert.equal(indexStale(ix, 5, (n) => deck[n]), false);
  assert.equal(indexStale(ix, 4, () => null), false);
  // the clip veto on the index's window: a page that shows a covering clip never; one not drawn yet only past its wait
  const win = plateWindow(readPlateIndex(INDEX), 10);
  const keys = (clips, past = {}) => indexSlots(win, { clipOf: (n) => (n in clips ? clips[n] : false), past }).map((s) => s.key);
  assert.deepEqual(keys({}), ['10', '10-c1', '10-c3', '11']);
  assert.deepEqual(keys({ 11: true }), ['10', '10-c1', '10-c3']);
  assert.deepEqual(keys({ 10: null }), ['11']);
  assert.deepEqual(keys({ 10: null }, { 10: true }), ['10', '10-c1', '10-c3', '11']);
  // StagePlate: the veto and the staleness in the index's road, the page observed with an index too
  const src = read('../components/StagePlate.vue');
  assert.match(src, /if \(ix\) return indexSlots\(plateWindow\(ix, props\.slide, \{ total: props\.total, dead: isDead \}\)\.filter\(\(s\) => urlsOf\(s\)\.length\), \{ clipOf, past \}\)/);
  assert.match(src, /if \(ix \? plateFor\(ix, n, 0\) == null \|\| clipOf\(n\) === true \|\| indexStale\(ix, n, deckWorld\) : clipOf\(n\) === true\)/);
  assert.match(src, /const deckWorld = \(n\) => slideWorld\(nav\.slides\?\.value\?\.\[n - 1\]\?\.meta\?\.slide\?\.frontmatter\)/);
  assert.doesNotMatch(src, /if \(pagesRaf \|\| index\.value \|\|/);
});

// ---- the layer for a deck's own code (E8, LPPM harvest) -------------------------------------
// LPPM read html[data-stage-layer] through a MutationObserver of its own (setup/motion.js) and keyed `.dom-only` on it
test('useStageLayer follows html[data-stage-layer]', async () => {
  const { useStageLayer, _resetStageLayer, WORLD_LAYERS, NO_WORLD_LAYERS, noWorld } = await import('../stage/stage-layer.js');
  assert.deepEqual(WORLD_LAYERS, ['world', 'world-floor']);
  assert.deepEqual(NO_WORLD_LAYERS, ['plate', 'living', 'still']);
  assert.deepEqual([...LAYERS].sort(), [...WORLD_LAYERS, ...NO_WORLD_LAYERS].sort(), 'every layer is one or the other');
  for (const l of ['', undefined, 'world', 'world-floor', 'elsewhere']) assert.equal(noWorld(l), false, String(l));
  const html = { dataset: {} }, observers = [];
  const was = { document: globalThis.document, MutationObserver: globalThis.MutationObserver };
  globalThis.document = { documentElement: html };
  globalThis.MutationObserver = class { constructor(fn) { this.fn = fn; observers.push(this); } observe(el, o) { this.el = el; this.o = o; } disconnect() { this.off = true; } };
  try {
    _resetStageLayer();
    const layer = useStageLayer();
    assert.equal(layer.value, '', 'before the stage mounts: no layer');
    assert.equal(useStageLayer(), layer, 'one ref for the page');
    assert.equal(observers.length, 1, 'one observer for the page');
    assert.equal(observers[0].el, html);
    assert.deepEqual(observers[0].o, { attributes: true, attributeFilter: ['data-stage-layer'] });
    for (const l of ['world', 'plate', 'living', 'world-floor', 'still']) { html.dataset.stageLayer = l; observers[0].fn(); assert.equal(layer.value, l); }
    delete html.dataset.stageLayer; observers[0].fn(); assert.equal(layer.value, '');
    const warn = console.warn; console.warn = () => {};
    try { layer.value = 'world'; } finally { console.warn = warn; }
    assert.equal(layer.value, '', 'read-only to the deck');
    // a second copy of the package (Vite's pre-bundle beside the addon's source) reads the same ref
    const other = await import('../stage/stage-layer.js?copy=2');
    assert.equal(other.useStageLayer(), layer);
    assert.equal(observers.length, 1);
    // the attribute already set when the first call comes
    _resetStageLayer(); assert.equal(observers[0].off, true);
    html.dataset.stageLayer = 'plate';
    assert.equal(useStageLayer().value, 'plate');
  } finally {
    _resetStageLayer();
    globalThis.document = was.document; globalThis.MutationObserver = was.MutationObserver;
  }
});

test('NoWorld renders only when the layer is plate, living or still', async () => {
  const { NoWorld, _resetStageLayer } = await import('../stage/stage-layer.js');
  const html = { dataset: {} }, observers = [];
  const was = { document: globalThis.document, MutationObserver: globalThis.MutationObserver };
  globalThis.document = { documentElement: html };
  globalThis.MutationObserver = class { constructor(fn) { observers.push(fn); } observe() {} disconnect() {} };
  try {
    _resetStageLayer();
    const render = NoWorld.setup({}, { slots: { default: () => ['the slide\'s own picture'] } });
    const at = (l) => { if (l == null) delete html.dataset.stageLayer; else html.dataset.stageLayer = l; observers.at(-1)(); return render(); };
    assert.equal(at(null), null, 'nothing before the stage says which');
    for (const l of ['world', 'world-floor']) assert.equal(at(l), null, l);
    for (const l of ['plate', 'living', 'still']) assert.deepEqual(at(l), ['the slide\'s own picture'], l);
    assert.equal(NoWorld.setup({}, { slots: {} })(), undefined, 'no slot: nothing');
  } finally {
    _resetStageLayer();
    globalThis.document = was.document; globalThis.MutationObserver = was.MutationObserver;
  }
  // a slide writes it without an import; the deck's script imports both from the package
  const sfc = read('../components/NoWorld.vue');
  assert.match(sfc, /import \{ useStageLayer, noWorld \} from '\.\.\/stage\/stage-layer\.js'/);
  assert.match(sfc, /<template><slot v-if="noWorld\(layer\)" \/><\/template>/);
  assert.match(read('../index.js'), /import \{ useStageLayer, NoWorld, noWorld, WORLD_LAYERS, NO_WORLD_LAYERS \} from '\.\/stage\/stage-layer\.js'/);
});

test('(Cloudflare) plateRemotes: the CDN copy of the release first, then the release; github off drops it', async () => {
  const { plateRemotes } = await import('../stage/fallback.js');
  const videos = { repo: 'o/talks', release: 'videos-x' };
  const gh = 'https://github.com/o/talks/releases/download/videos-x';
  assert.deepEqual(plateRemotes(undefined, videos, {}), [gh]);
  assert.deepEqual(plateRemotes(undefined, videos, { VITE_VIDEO_CDN: 'https://m.example.org/' }), ['https://m.example.org/talks/videos-x', gh]);
  assert.deepEqual(plateRemotes(undefined, { ...videos, cdn: 'https://h.example.org' }, { VITE_VIDEO_CDN: 'https://m.example.org' }), ['https://h.example.org/talks/videos-x', gh]);
  assert.deepEqual(plateRemotes(undefined, { ...videos, cdn: false }, { VITE_VIDEO_CDN: 'https://m.example.org' }), [gh]);
  assert.deepEqual(plateRemotes(undefined, videos, { VITE_VIDEO_CDN: 'https://m.example.org', VITE_VIDEO_GITHUB: '0' }), ['https://m.example.org/talks/videos-x']);
  assert.deepEqual(plateRemotes('https://cdn.example.org/plates/', videos, { VITE_VIDEO_CDN: 'https://m.example.org' }), ['https://cdn.example.org/plates']);
  assert.deepEqual(plateRemotes(false, videos, {}), []);
  assert.deepEqual(plateUrls('videos', 3, { remote: ['https://a/x', 'https://b/y/'] }), ['https://a/x/03-plate.mp4', 'https://b/y/03-plate.mp4', '/videos/03-plate.mp4']);
  assert.deepEqual(plateUrls('videos', 3, { remote: ['https://a/x'], localFirst: true }), ['/videos/03-plate.mp4', 'https://a/x/03-plate.mp4']);
});

test('(Cloudflare review 2) a plate on the CDN that hangs moves on: only a CDN source, not the last, fetching, no metadata, quiet', async () => {
  const { plateHung, plateCdn, HANG_MS } = await import('../stage/fallback.js');
  const cdn = 'https://m.example.org';
  const hung = { url: `${cdn}/talks/v/03-plate.mp4`, watch: cdn, last: false, readyState: 0, networkState: 2, quietMs: HANG_MS };
  assert.equal(plateHung(hung), true);
  assert.equal(plateHung({ ...hung, quietMs: HANG_MS - 1 }), false, 'not yet');
  assert.equal(plateHung({ ...hung, readyState: 1 }), false, 'it has its metadata');
  assert.equal(plateHung({ ...hung, networkState: 1 }), false, 'the browser is not fetching it (idle, e.g. preload none)');
  assert.equal(plateHung({ ...hung, last: true }), false, 'nothing to move on to');
  assert.equal(plateHung({ ...hung, url: 'https://github.com/o/talks/releases/download/v/03-plate.mp4' }), false, 'a slow release waits, as before');
  assert.equal(plateHung({ ...hung, watch: '' }), false, 'no CDN: nothing is watched');
  assert.ok(HANG_MS >= 4000 && HANG_MS <= 8000);
  const videos = { repo: 'o/talks', release: 'v' };
  assert.equal(plateCdn(undefined, videos, { VITE_VIDEO_CDN: cdn + '/' }), `${cdn}/talks/v`);
  assert.equal(plateCdn(undefined, { ...videos, cdn: false }, { VITE_VIDEO_CDN: cdn }), '');
  assert.equal(plateCdn(undefined, videos, {}), '');
  assert.equal(plateCdn('https://x.example.org/p', videos, { VITE_VIDEO_CDN: cdn }), '');
});

test('(Cloudflare review 2) StagePlate runs the watchdog on its plates and passes on a hung one', async () => {
  const src = readFileSync(new URL('../components/StagePlate.vue', import.meta.url), 'utf8');
  assert.match(src, /plateWatchStep\(heard, live, \{ now, watch: props.cdn, hidden: document.hidden \}\)/);
  assert.match(src, /noRemoteAfter\(urlsOf\(s\), tries\[s.key\] \|\| 0\)/);
  assert.match(src, /@progress="touch\(s\)"/);
  assert.match(src, /if \(props.cdn\) watchTimer = setInterval\(watchdog, 1000\)/);
  assert.match(src, /clearInterval\(watchTimer\)/);
  const stage = readFileSync(new URL('../components/Stage.vue', import.meta.url), 'utf8');
  assert.match(stage, /:cdn="PLATE_CDN"/);
});

test('(second review 1, 2) plateWatchStep: a revisited plate, a new element, a hidden page and the last remote are never taken as hung', async () => {
  const { plateWatchStep, noRemoteAfter, HANG_MS } = await import('../stage/fallback.js');
  const cdn = 'https://m.example.org/t/v';
  const url = `${cdn}/05-plate.mp4`;
  const elA = { readyState: 0, networkState: 2 }, elB = { readyState: 0, networkState: 2 };
  const slot = (el, last = false) => ({ key: '5', url, last, el, readyState: el.readyState, networkState: el.networkState });
  const heard = new Map();
  const opts = (now, more = {}) => ({ now, watch: cdn, hidden: false, ...more });
  assert.deepEqual(plateWatchStep(heard, [slot(elA)], opts(0)), []);
  // the slide is left: its slot goes, and so does what was heard of it
  assert.deepEqual(plateWatchStep(heard, [], opts(1000)), []);
  assert.equal(heard.size, 0);
  // back 40 s later with a new element: timed from now, not from the first visit
  assert.deepEqual(plateWatchStep(heard, [slot(elB)], opts(41000)), []);
  assert.deepEqual(plateWatchStep(heard, [slot(elB)], opts(41000 + HANG_MS - 1)), []);
  assert.deepEqual(plateWatchStep(heard, [slot(elB)], opts(41000 + HANG_MS)), ['5']);
  // the same key with another element (re-bound) starts over
  heard.clear();
  plateWatchStep(heard, [slot(elA)], opts(0));
  assert.deepEqual(plateWatchStep(heard, [slot(elB)], opts(HANG_MS * 2)), []);
  // a hidden page: no plate is hung, and the time starts again when it shows
  heard.clear();
  plateWatchStep(heard, [slot(elA)], opts(0));
  assert.deepEqual(plateWatchStep(heard, [slot(elA)], opts(HANG_MS * 2, { hidden: true })), []);
  assert.deepEqual(plateWatchStep(heard, [slot(elA)], opts(HANG_MS * 2 + 1000)), []);
  // the last remote: nothing but the local copy after it
  heard.clear();
  plateWatchStep(heard, [slot(elA, true)], opts(0));
  assert.deepEqual(plateWatchStep(heard, [slot(elA, true)], opts(HANG_MS * 3)), []);
  assert.equal(noRemoteAfter([url, '/videos/05-plate.mp4'], 0), true);
  assert.equal(noRemoteAfter([url, 'https://github.com/o/t/releases/download/v/05-plate.mp4', '/videos/05-plate.mp4'], 0), false);
  assert.equal(noRemoteAfter(['./videos/05-plate.mp4', url], 1), true);
});

test('(second review 7) the plates read the GitHub switch as the player does', async () => {
  const { plateRemotes } = await import('../stage/fallback.js');
  const videos = { repo: 'o/talks', release: 'v' };
  const env = { VITE_VIDEO_CDN: 'https://m.example.org' };
  for (const off of ['0', 'false', 'FALSE', 'no', 'off']) assert.deepEqual(plateRemotes(undefined, videos, { ...env, VITE_VIDEO_GITHUB: off }), ['https://m.example.org/talks/v'], off);
  for (const off of [false, 'false', 0, '0']) assert.deepEqual(plateRemotes(undefined, { ...videos, github: off }, env), ['https://m.example.org/talks/v'], String(off));
});
