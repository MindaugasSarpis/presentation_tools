// A camera move on a click (<StagePose :at="1" pose="hlt2" :flight="3.5" />): from click `at` on, the camera flies to
// `pose` and stays; below it the slide's own `space` holds. From MasterTalk's setup/ClickPose.vue
// (talks/2026_00_00_MasterTalk, 7 Dec 2026: the data chain's trigger slide, HLT1, then on the click the buffer and
// HLT2). What changed: the talk's copy called `__stage.space.setPose` on a 40 ms timer after each click, so that it
// came after the stage's own pose for the click, and a stage that applied its pose again later (its boot, a mode, a
// rest) put the slide's pose back. Here the stage asks for the click's pose itself, in the one place it applies a
// slide's pose (components/Stage.vue apply()): no timer, no order to win. Several on one slide: the highest `at`
// reached wins; a click back below it returns to the one before, or to the slide's own `space`; a slide entered at a
// later click starts at that click's pose. It sets the camera alone: it never moves the deck or changes its clicks.
//
//   addClickPose(page, entry)        → off(): entry { at, pose, dist?, yaw?, pitch?, flight? } on slide `page`
//   clickPosesOf(page)               → the entries of slide `page`, in the order they came
//   onClickPoses(fn)                 → off(): fn(page) when a slide's entries change
//   clickPoseAt(entries, k)          → the entry that holds at click k (the highest `at` ≤ k; of two, the later), or null
//   poseWithClick(space, entry)      → the pose to set: the slide's `space` with the entry's place and flight
//   settledPose(space)               → the slide's own pose without its path: its last key over its fields
//   clickPlan({ space, entries, k, visited, arrived }) → what apply() sets, or null: the slide's own pose, as without
//                                      any <StagePose>
//   arrivalApply({ entries, slide, appliedSlide }) → whether the slide's arrival needs an apply of its own
//   poseFresh(sig, clockSig, { withinSlide, key, clockKey }) → whether setPose starts the slide's clocks over
//
// Only a slide's arrival starts its rates, ambient and steadiness over and arms its dip (space.js setPose): a pose
// set from a <StagePose> after the slide's first pose of the visit is `withinSlide`, and so is the way back from one,
// so a click never re-arms a dip hold or restarts a ramp. On arrival the click's pose keeps the slide's `dip`: the
// black holds the camera and cuts, as on the slide without a <StagePose>.
import { shared } from './shared.js';
import { readPath } from './clock.js';

const slot = shared('click-poses', () => ({ pages: new Map(), fns: new Set() }));
const tell = (page) => { for (const fn of [...slot.fns]) { try { fn(page); } catch { /* a listener's own */ } } };

export function addClickPose(page, entry) {
  const no = Number(page);
  if (!Number.isFinite(no) || !entry) return () => {};
  const list = slot.pages.get(no) || [];
  list.push(entry);
  slot.pages.set(no, list);
  tell(no);
  return () => {
    const l = slot.pages.get(no);
    const i = l ? l.indexOf(entry) : -1;
    if (i < 0) return;
    l.splice(i, 1);
    if (!l.length) slot.pages.delete(no);
    tell(no);
  };
}
export const clickPosesOf = (page) => slot.pages.get(Number(page)) || [];
export function onClickPoses(fn) {
  if (typeof fn !== 'function') return () => {};
  slot.fns.add(fn);
  return () => slot.fns.delete(fn);
}

export function clickPoseAt(entries, k) {
  const now = Number(k) || 0;
  let best = null;
  for (const e of entries || []) {
    const at = Number(e?.at);
    if (!Number.isFinite(at) || at > now) continue;
    if (!best || at >= Number(best.at)) best = e;
  }
  return best;
}

// The slide's own `space` (its rates, ambient, steadiness and `dip` stay), with the entry's place: `at` the entry's
// pose, `dist`, `yaw` and `pitch` the entry's or none (the slide's were for its own place), its `flight`; no `path`
// (it would take the camera off the pose). A `dip` acts only on arrival (poseFresh).
export function poseWithClick(space, entry) {
  const p = { ...(space || {}), at: entry.pose };
  for (const k of ['dist', 'yaw', 'pitch']) { if (entry[k] != null) p[k] = entry[k]; else delete p[k]; }
  if (entry.flight != null) p.flight = entry.flight;
  delete p.path;
  return p;
}

// Back from a <StagePose>: the slide's pose as its path leaves it (the last key), flown to, not the path run again
export function settledPose(space) {
  const path = readPath(space?.path);
  const p = { ...(space || {}), ...(path ? path[path.length - 1][1] : {}) };
  delete p.path;
  return p;
}

// What <Stage>'s apply() sets at click k of the slide: { entry, pose, withinSlide }, or null for the slide's own pose
// set as it is without any <StagePose> (no entries, and none applied on this visit). `visited`: a <StagePose> applied
// on this visit; `arrived`: apply() has set a pose for this slide on this visit already. Back below every `at` on a
// slide with `stops` at a stop click, or on a slide with no `space`, the stage's own rule (null) holds.
export function clickPlan({ space = null, entries = [], k = 0, visited = false, arrived = false } = {}) {
  const entry = clickPoseAt(entries, k);
  if (entry) return { entry, pose: poseWithClick(space, entry), withinSlide: !!arrived };
  const stops = Array.isArray(space?.stops) && space.stops.length && (Number(k) || 0) >= 1;
  if (visited && arrived && space && !stops) return { entry: null, pose: settledPose(space), withinSlide: true };
  return null;
}

// A slide with <StagePose>s whose arrival set no pose (no `space` on it nor on the slide before, no click change):
// it needs one, once the slide's own watchers have run
export const arrivalApply = ({ entries = [], slide, appliedSlide = null } = {}) => entries.length > 0 && appliedSlide !== slide;

// setPose's rule for starting the slide's clocks over (its rates, ambient, steadiness, path) and arming its dip: a
// change of what they say (`sig`); `withinSlide` and the same slide's key: never
export const poseFresh = (sig, clockSig, { withinSlide = false, key = null, clockKey = null } = {}) => (withinSlide && key === clockKey ? false : sig !== clockSig);
