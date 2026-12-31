// <StagePose> (stage/click-pose.js, components/StagePose.vue): a camera move on a click, asked of the stage, which
// applies it where it applies the slide's pose (components/Stage.vue apply()). From MasterTalk's setup/ClickPose.vue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addClickPose, clickPosesOf, onClickPoses, clickPoseAt, poseWithClick, settledPose, clickPlan, arrivalApply, poseFresh } from '../stage/click-pose.js';
import { dipOf } from '../stage/dip.js';
import { stageAudio, setStageAudio } from '../stage/sound.js';
import * as pkg from '../index.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('StagePose: the highest click reached wins, a click back returns to the one before, none below the first', () => {
  const a = { at: 1, pose: 'hlt1' }, b = { at: 2, pose: 'hlt2', flight: 2 };
  const list = [b, a];   // in the deck's order or not: the click decides
  assert.equal(clickPoseAt(list, 0), null, 'click 0: the slide\'s own space');
  assert.equal(clickPoseAt(list, 1), a);
  assert.equal(clickPoseAt(list, 2), b);
  assert.equal(clickPoseAt(list, 5), b, 'past the last: the last stays');
  assert.equal(clickPoseAt(list, 1), a, 'back a click: the one before');
  // entered at a later click (a back-step into the slide): that click's pose at once
  assert.equal(clickPoseAt([a, b], 3), b);
  // two at one click: the later one
  const c = { at: 2, pose: 'store' };
  assert.equal(clickPoseAt([a, b, c], 2), c);
  assert.equal(clickPoseAt([{ at: 'x', pose: 'p' }], 4), null, 'an `at` that is no number counts for nothing');
  assert.equal(clickPoseAt(null, 2), null);
});

test('StagePose: the slide\'s own space with the click\'s place; no path, the dip kept for an arrival, the slide\'s dist/yaw/pitch dropped', () => {
  const space = { at: 'hlt1', dist: 9, yaw: 20, pitch: 4, rate: 0.5, ambient: 0.4, steady: true, path: [[0, { at: 'a' }], [4, { at: 'b' }]], dip: true };
  assert.deepEqual(poseWithClick(space, { at: 1, pose: 'hlt2', flight: 3.5 }),
    { at: 'hlt2', rate: 0.5, ambient: 0.4, steady: true, dip: true, flight: 3.5 });
  assert.deepEqual(poseWithClick(space, { at: 1, pose: [1, 2, 3], dist: 4, pitch: -10 }),
    { at: [1, 2, 3], dist: 4, pitch: -10, rate: 0.5, ambient: 0.4, steady: true, dip: true });
  // the way back: the path's last key over the slide's fields, no path
  assert.deepEqual(settledPose(space), { at: 'b', dist: 9, yaw: 20, pitch: 4, rate: 0.5, ambient: 0.4, steady: true, dip: true });
  assert.deepEqual(settledPose({ at: 'x', dist: 3 }), { at: 'x', dist: 3 });
  assert.deepEqual(poseWithClick(null, { at: 1, pose: 'x', flight: 2 }), { at: 'x', flight: 2 }, 'a slide without a space');
  assert.equal(space.at, 'hlt1', 'the slide\'s own object untouched');
});

test('StagePose: the registry per slide, told on each change, emptied by its offs', () => {
  const told = [];
  const offTell = onClickPoses((page) => told.push(page));
  const e1 = { at: 1, pose: 'a' }, e2 = { at: 2, pose: 'b' };
  const off1 = addClickPose(7, e1), off2 = addClickPose('7', e2);
  assert.deepEqual(clickPosesOf(7), [e1, e2]);
  assert.deepEqual(clickPosesOf(8), []);
  off1(); off1();
  assert.deepEqual(clickPosesOf(7), [e2], 'an off twice does nothing more');
  off2();
  assert.deepEqual(clickPosesOf(7), []);
  assert.deepEqual(told, [7, 7, 7, 7]);
  offTell();
  addClickPose(7, e1)();
  assert.equal(told.length, 4, 'a listener let go hears nothing');
  assert.equal(typeof addClickPose(NaN, e1), 'function');
  assert.deepEqual(clickPosesOf(NaN), []);
});

test('StagePose: the stage asks for the click\'s pose where it applies the slide\'s, and the component only registers', () => {
  const stage = read('../components/Stage.vue');
  // in apply(), before the stops and the slide's own pose; the slide with no `space` too
  assert.match(stage, /const plan = clickPlan\(\{ space: sp, entries: clickPosesOf\(no\), k, visited: clickVisit, arrived: appliedSlide === no \}\)\n\s+appliedSlide = no\n\s+lastClickPose = plan\?\.entry \?\? null\n\s+if \(plan\) \{\n\s+if \(plan\.entry\) clickVisit = true[\s\S]*?space\.setPose\(plan\.pose, \{ immediate, key: no, withinSlide: plan\.withinSlide \}\)[\s\S]*?return\n\s+\}\n\s+if \(!sp\)/);
  // the visit's state is cleared as the slide changes, before any apply; an arrival that set no pose gets one
  assert.match(stage, /watch\(\(\) => nav\.currentSlideNo\.value, \(\) => \{ appliedSlide = null; clickVisit = false \}, \{ flush: 'sync' \}\)/);
  assert.match(stage, /if \(arrivalApply\(\{ entries: clickPosesOf\(n\), slide: n, appliedSlide \}\)\) apply\(false\)\n\}, \{ flush: 'post' \}\)/);
  // the slide's own pose, below the plan, is set as before (no withinSlide)
  assert.match(stage, /space\.setPose\(sp, \{ immediate, key: nav\.currentSlideNo\.value \}\)/);
  // the engine's freshness is poseFresh, on the same signature as before
  const sp = read('../stage/space.js');
  assert.match(sp, /setPose\(p, \{ immediate = false, key, withinSlide = false \} = \{\}\) \{\n\s+p = p \|\| \{\};\n\s+const sig = JSON\.stringify\(\[key \?\? null, p\.rate \?\? null, p\.rateEase \?\? null, p\.cameraRate \?\? null, p\.path \?\? null, p\.ambient \?\? null, !!p\.steady\]\);\n\s+const fresh = poseFresh\(sig, clockSig, \{ withinSlide, key: key \?\? null, clockKey \}\);\n\s+\/\/ [^\n]*\n\s+const dip = fresh && !\(immediate \|\| firstFrame\) \? dipOf\(p\.dip\) : null;/);
  assert.match(sp, /if \(fresh\) \{\n\s+clockSig = sig; clockKey = key \?\? null; setClock\(/);
  // a pose registered on the current slide is applied once it changes what holds, not on every registration
  assert.match(stage, /onClickPoses\(\(page\) => \{\n\s+if \(page !== nav\.currentSlideNo\.value\) return\n\s+if \(clickPoseAt\(clickPosesOf\(page\), clicks\.value\) !== lastClickPose\) apply\(false\)/);
  assert.match(stage, /offClickPoses\(\)/);
  const comp = read('../components/StagePose.vue');
  assert.doesNotMatch(comp, /setTimeout|setInterval|__stage|setPose|\$clicks|nav\.next|go\(/, 'no timer, no engine call, nothing that moves the deck');
  assert.match(comp, /\['slide', 'presenter'\]\.includes\(\$renderContext\?\.value\) && !nav\.isPrintMode\?\.value/);
  assert.match(comp, /addClickPose\(page\.value, \{ at: props\.at, pose: props\.pose, dist: props\.dist, yaw: props\.yaw, pitch: props\.pitch, flight: props\.flight \}\)/);
  assert.match(comp, /onUnmounted\(\(\) => off\(\)\)/);
});

test('stageAudio: the rule <Stage> sets, null without one, and exported', () => {
  assert.equal(pkg.stageAudio, stageAudio);
  assert.equal(stageAudio(), null, 'no <Stage>: no audio');
  const out = { gain: {} }, context = { currentTime: 0 };
  let on = false;
  const rule = () => (on ? { context, out } : null);
  const off = setStageAudio(rule);
  assert.equal(stageAudio(), null, 'before a press (or in the presenter\'s window, or with sound: false): null');
  on = true;
  assert.deepEqual(stageAudio(), { context, out });
  // a second stage (print mounts one a page): the first one's off leaves the second's rule
  const off2 = setStageAudio(() => ({ context, out: 'second' }));
  off();
  assert.equal(stageAudio().out, 'second');
  off2();
  assert.equal(stageAudio(), null);
  setStageAudio(() => { throw new Error('gone'); });
  assert.equal(stageAudio(), null, 'a failing rule is silence');
  setStageAudio(null);
  const stage = read('../components/Stage.vue');
  assert.match(stage, /const audioNow = \(\) => \(soundOn\.value && audioUnlocked && !nav\.isPresenter\?\.value \? \{ context: warmAudio\(\), out: stageOut\(VOICES\.level\) \} : null\)/);
  assert.match(stage, /audio: audioNow,/, 'a builder\'s ctx.audio() is the same rule');
  assert.match(stage, /offStageAudio = setStageAudio\(audioNow\)/);
});

// MasterTalk's setup/StepLater.vue is <StageSteps :at="{ 4.5: { grid: 2 } }" :at-click="0" />
test('StageSteps :at-click: timed steps that belong to one click, as StepLater had them', async () => {
  const { atClickMove, atStepsAll } = await import('../stage/steps.js');
  assert.equal(atClickMove(null, 1, true), 'keep', 'no at-click: rc.10\'s rule, the steps stay pending across clicks');
  assert.equal(atClickMove(0, 1, false), 'keep', 'entered at a later click: never armed, nothing set at that click');
  assert.equal(atClickMove(0, 0, false, 1), 'land', 'entered at a later click and clicked back to click 0: landed, the state the forward run settles in');
  assert.equal(atClickMove('2', 2, false, 3), 'land', 'a click back onto it, not armed: landed');
  assert.equal(atClickMove('2', 2, false, 1), 'keep', 'entered at click 0 or 1 and clicked forward onto it: nothing runs (as rc.11)');
  assert.equal(atClickMove('2', 2, false), 'keep', 'not armed, no previous click known: nothing runs');
  assert.equal(atClickMove('2', 2, true, 3), 'land', 'armed (entered at it), back at it from either side: landed');
  assert.equal(atClickMove('2', 2, true, 1), 'land');
  assert.equal(atClickMove(0, 2, false), 'keep', 'not armed, away from the click: nothing to drop');
  assert.equal(atClickMove(0, 1, true), 'drop', 'a click before the time cancels them');
  assert.equal(atClickMove(0, 0, true), 'land', 'back at click 0: at once');
  assert.equal(atClickMove('2', 2, true), 'land');
  assert.deepEqual(atStepsAll({ 6: { grid: 3 }, 4.5: { grid: 2, sites: 1 }, x: { bad: 1 }, '-1': { bad: 1 } }), { grid: 3, sites: 1 }, 'the later time wins');
  assert.deepEqual(atStepsAll(null), {});
  const src = read('../components/StageSteps.vue');
  assert.match(src, /watch\(\$clicks, \(k, old\) => \{[\s\S]*atClickMove\(props\.atClick, k, armed, old\)/, 'the click it came from');
  assert.match(src, /if \(move === 'drop'\) drop\(\)\n\s+else if \(move === 'land' && \['slide', 'presenter'\]\.includes\(\$renderContext\?\.value\)\) \{ drop\(\); setSteps\(atStepsAll\(props\.at\)\) \}/);
});

// ---- the fixed paths, as behaviour: the stage's apply() and the engine's setPose rule, with the pure parts they use ----
// the engine's rule (stage/space.js setPose: the signature, poseFresh, the dip on a fresh pose), the source checked above
function fakeEngine() {
  let clockSig = null, clockKey = null, dipHeld = false;
  const log = [];
  return {
    log, get dipHeld() { return dipHeld; },
    setPose(p, { immediate = false, key, withinSlide = false } = {}) {
      const sig = JSON.stringify([key ?? null, p.rate ?? null, p.rateEase ?? null, p.cameraRate ?? null, p.path ?? null, p.ambient ?? null, !!p.steady]);
      const fresh = poseFresh(sig, clockSig, { withinSlide, key: key ?? null, clockKey });
      const dip = fresh && !immediate ? dipOf(p.dip) : null;
      if (dip) dipHeld = true; else if (fresh || immediate) dipHeld = false;
      if (fresh) { clockSig = sig; clockKey = key ?? null; }
      log.push({ at: p.at, fresh, dip: !!dip, path: !!p.path });
    },
  };
}
// Stage.vue's apply(), its visit state and its arrival watcher, over the pure parts
function fakeStage(engine) {
  let appliedSlide = null, clickVisit = false;
  return {
    enter() { appliedSlide = null; clickVisit = false; },
    apply(no, sp, k, entries = [], immediate = false) {
      const plan = clickPlan({ space: sp, entries, k, visited: clickVisit, arrived: appliedSlide === no });
      appliedSlide = no;
      if (plan) { if (plan.entry) clickVisit = true; engine.setPose(plan.pose, { immediate, key: no, withinSlide: plan.withinSlide }); return 'click'; }
      if (!sp) return 'none';
      engine.setPose(sp, { immediate, key: no });
      return 'own';
    },
    arrival: (no, entries) => arrivalApply({ entries, slide: no, appliedSlide }),
  };
}
const PATH_DIP = { at: 'hlt1', rate: 0.5, ambient: 0.4, path: [[0, { at: 'a' }], [4, { at: 'b' }]], dip: { down: 0.7, hold: 0.9, up: 1.6 } };

test('StagePose on a slide with a path and a dip: a click neither re-arms the dip nor restarts the ramps, nor does the way back', () => {
  const e = fakeEngine(), st = fakeStage(e), poses = [{ at: 1, pose: 'hlt2', flight: 3.5 }];
  st.enter(); st.apply(5, PATH_DIP, 0, poses);
  assert.deepEqual(e.log.at(-1), { at: 'hlt1', fresh: true, dip: true, path: true }, 'arrival: the slide\'s own pose, its dip');
  st.apply(5, PATH_DIP, 1, poses);
  assert.deepEqual(e.log.at(-1), { at: 'hlt2', fresh: false, dip: false, path: false }, 'the click: no ramp restart, no dip');
  st.apply(5, PATH_DIP, 0, poses);
  assert.deepEqual(e.log.at(-1), { at: 'b', fresh: false, dip: false, path: false }, 'back: the path\'s last key flown to, no dip, the path not run again');
  st.apply(5, PATH_DIP, 0, poses, true);
  assert.equal(e.log.at(-1).fresh, false, 'an apply(true) at click 0 later in the visit (a mode, a rest): the same');
  // the next slide, and this one again: arrivals, fresh
  st.enter(); st.apply(6, { at: 'x' }, 0, []);
  assert.equal(e.log.at(-1).fresh, true);
  st.enter(); st.apply(5, PATH_DIP, 0, poses);
  assert.deepEqual(e.log.at(-1), { at: 'hlt1', fresh: true, dip: true, path: true });
});

test('StagePose reached on arrival: the slide\'s dip holds, in the audience\'s window and the presenter\'s alike', () => {
  // audience: the page was mounted before arrival, the pose registered; :at="0", or a step back in at click 2
  for (const [poses, k] of [[[{ at: 0, pose: 'hlt2' }], 0], [[{ at: 1, pose: 'hlt2' }], 2]]) {
    const e = fakeEngine(), st = fakeStage(e);
    st.enter(); st.apply(5, PATH_DIP, k, poses);
    assert.deepEqual(e.log.at(-1), { at: 'hlt2', fresh: true, dip: true, path: false });
    assert.equal(e.dipHeld, true);
  }
  // presenter: the page mounts after arrival; the arrival sets the slide's own pose and its dip, the registration then
  // moves the camera within the slide and the hold stays (the engine cuts to the click's pose when the page is black)
  const e = fakeEngine(), st = fakeStage(e), poses = [{ at: 0, pose: 'hlt2' }];
  st.enter(); st.apply(5, PATH_DIP, 0, []);
  assert.equal(e.dipHeld, true);
  st.apply(5, PATH_DIP, 0, poses);
  assert.deepEqual(e.log.at(-1), { at: 'hlt2', fresh: false, dip: false, path: false });
  assert.equal(e.dipHeld, true, 'still held');
});

test('StagePose on a slide without space, reached without a space or click change: the arrival applies it', () => {
  const e = fakeEngine(), st = fakeStage(e), poses = [{ at: 0, pose: 'store', flight: 2 }];
  st.enter();
  // no watcher of the space or the clicks fired (null → null, 0 → 0): nothing was applied for slide 9
  assert.equal(st.arrival(9, poses), true);
  assert.equal(st.apply(9, null, 0, poses), 'click');
  assert.deepEqual(e.log.at(-1), { at: 'store', fresh: true, dip: false, path: false });
  assert.equal(st.arrival(9, poses), false, 'once');
  st.enter();
  assert.equal(st.arrival(10, []), false, 'a slide without a StagePose: never');
  // the stage's own watchers applied first: no second apply
  st.apply(11, { at: 'y' }, 0, [{ at: 1, pose: 'z' }]);
  assert.equal(st.arrival(11, poses), false);
});

test('a deck without any StagePose: the pose and the freshness exactly as before', () => {
  for (const k of [0, 1, 3]) for (const visited of [false, true]) for (const arrived of [false, true]) {
    assert.equal(clickPlan({ space: PATH_DIP, entries: [], k, visited: false, arrived }), null);
    assert.equal(clickPlan({ space: null, entries: [], k, visited, arrived }), null, 'no space: the stage\'s own rule');
  }
  // poseFresh without withinSlide is the old rule, sig !== clockSig
  for (const [a, b] of [['x', 'x'], ['x', 'y'], ['x', null]]) for (const key of [1, 2]) assert.equal(poseFresh(a, b, { key, clockKey: 1 }), a !== b);
  assert.equal(poseFresh('x', 'y', { withinSlide: true, key: 2, clockKey: 1 }), true, 'withinSlide on another slide\'s key: fresh as before');
  // a sequence of slides and clicks: the engine sees the same as when driven directly with the slide's own space
  const direct = fakeEngine(), staged = fakeEngine(), st = fakeStage(staged);
  const steps = [[5, PATH_DIP, 0], [5, PATH_DIP, 1], [5, PATH_DIP, 0], [6, { at: 'x', rate: 2 }, 0], [6, { at: 'x', rate: 2 }, 1]];
  let was = null;
  for (const [no, sp, k] of steps) {
    if (no !== was) st.enter();
    was = no;
    st.apply(no, sp, k, []);
    direct.setPose(sp, { key: no });
  }
  assert.deepEqual(staged.log, direct.log);
});

test('StageSteps at-click: written with or without a colon, cast in one place', async () => {
  const { atClickOf, atClickEntry, atClickMove } = await import('../stage/steps.js');
  assert.equal(atClickOf('0'), 0); assert.equal(atClickOf(0), 0); assert.equal(atClickOf('2'), 2);
  assert.equal(atClickOf(null), null); assert.equal(atClickOf(''), null); assert.equal(atClickOf('x'), null); assert.equal(atClickOf(true), null);
  assert.deepEqual(atClickEntry('0', 0), { armed: true, schedule: true }, 'at-click="0", entered at click 0: armed');
  assert.deepEqual(atClickEntry(0, 0), { armed: true, schedule: true });
  assert.deepEqual(atClickEntry('0', 2), { armed: false, schedule: false });
  assert.deepEqual(atClickEntry(null, 2), { armed: false, schedule: true }, 'no at-click: scheduled on every entry, as before');
  assert.equal(atClickMove('0', 1, true), 'drop'); assert.equal(atClickMove('0', 0, true), 'land');
  assert.equal(atClickMove(null, 1, false), 'keep');
  const src = read('../components/StageSteps.vue');
  assert.match(src, /atClick: \{ type: \[Number, String\], default: null \}/);
  assert.doesNotMatch(src, /\$clicks\.value === props\.atClick/, 'no comparison of its own');
});
