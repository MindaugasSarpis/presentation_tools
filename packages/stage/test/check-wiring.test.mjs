// slidev-stage-check's wiring warnings (rc.9, the LPPM harvest's W1 and W3) and the builder types an addon
// declares in its package.json (E13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkStage, addonTypes, shadowedComponents, main as checkMain, REACH, viewHalfAngle } from '../bin/check.mjs';

const warned = (r, code) => r.issues.filter((p) => p.code === code);

// ---- W1: a station's look.target written in world coordinates --------------------------------
test('absolute-look-target on LPPM\'s station shapes: pos [400,0,0] with target [400,0,0] warns; target [0,-0.2,0] does not', () => {
  assert.equal(REACH, 30);
  const space = (target) => ({ stations: [{ id: 'hero', pos: [0, 0, 0], look: { dist: 9 } }, { id: 'lhcb', pos: [400, 0, 0], look: { dist: 12, target } }] });
  const deck = '---\ntitle: t\n---\n# a\n';
  const w = warned(checkStage({ space: space([400, 0, 0]), deck }), 'absolute-look-target');
  assert.equal(w.length, 1);
  assert.equal(w[0].level, 'warning');
  assert.equal(w[0].station, 'lhcb');
  // both readings: what the engine does (pos + target) and what was meant (the target as a place)
  assert.match(w[0].msg, /lhcb: look\.target \[400, 0, 0\] is an offset from pos \[400, 0, 0\]: the camera looks at \[800, 0, 0\], 400 from the station/);
  assert.match(w[0].msg, /read as a place it is 0 from pos/);
  assert.match(w[0].msg, /write \[0, 0, 0\]/);
  assert.deepEqual(warned(checkStage({ space: space([0, -0.2, 0]), deck }), 'absolute-look-target'), []);
  // a long offset that is not near pos as a place either (a station looking far off on purpose): no warning
  assert.deepEqual(warned(checkStage({ space: space([0, 0, 60]), deck }), 'absolute-look-target'), []);
  // a station at the origin: a target is the same read either way
  const origin = { stations: [{ id: 'o', pos: [0, 0, 0], look: { dist: 9, target: [0, 1, 0] } }] };
  assert.deepEqual(warned(checkStage({ space: origin, deck }), 'absolute-look-target'), []);
  // the limit: an offset just past reach, as a place just inside it
  const edge = { stations: [{ id: 'e', pos: [100, 0, 0], look: { dist: 9, target: [100 - 29.9, 0, 0] } }] };
  assert.equal(warned(checkStage({ space: edge, deck }), 'absolute-look-target').length, 1);
  assert.equal(checkStage({ space: space([400, 0, 0]), deck }).problems.length, 0);   // a warning, not a failure
});

// rc.9: both readings, each by its nearest station. LPPM's `rings` (space.json at origin/main, 16 Dec) reads 47 from its
// pos as a place, past REACH, so the rule of rc.9's first cut let it through; read as an offset it lands 812 from every station
const LPPM_LINE = { stations: [
  { id: 'cover', pos: [0, 0, 0], look: { dist: 11, target: [0, 0, 0] } },
  { id: 'globe', pos: [200, 0, 0], look: { dist: 13 } },
  { id: 'lhcb', pos: [400, 0, 0], look: { dist: 6, target: [400, 0, 0] } },
  { id: 'results', pos: [800, 0, 0], look: { dist: 18.5, target: [0, -0.2, 0] } },
  { id: 'rings', pos: [1000, 0, 0], look: { dist: 61.317, target: [1010.56, -10.024, 44.912] } },
  { id: 'channels', pos: [1200, 0, 0], look: { dist: 12.8, target: [1199.25, 0, 1.45] } },
] };
test('absolute-look-target reads the target both ways, by the nearest station: LPPM\'s rings, lhcb and channels warn; results and cover do not', () => {
  const deck = '---\ntitle: t\n---\n# a\n';
  const w = warned(checkStage({ space: LPPM_LINE, deck }), 'absolute-look-target');
  assert.deepEqual(w.map((p) => p.station), ['lhcb', 'rings', 'channels']);
  const by = Object.fromEntries(w.map((p) => [p.station, p.msg]));
  // rings: as an offset nowhere near a station, as a place 47 from its own
  assert.match(by.rings, /rings: look\.target \[1010\.56, -10\.024, 44\.912\] is an offset from pos \[1000, 0, 0\]: the camera looks at \[2010\.56, -10\.024, 44\.912\], 1011\.6 from the station, 811\.9 from the nearest station \(channels\); read as a place it is 47\.2 from pos\. If the place is meant, write \[10\.56, -10\.024, 44\.912\]/);
  // lhcb: read as an offset it lands on another station
  assert.match(by.lhcb, /the camera looks at \[800, 0, 0\], 400 from the station, at station results; read as a place it is 0 from pos/);
  assert.match(by.channels, /1199\.3 from the nearest station, its own; read as a place it is 1\.6 from pos/);
  // a target written as another station's place: the absolute reading lands there
  const other = { stations: [...LPPM_LINE.stations.slice(0, 3), { id: 'pointer', pos: [600, 0, 0], look: { dist: 9, target: [400.5, 0, 0] } }] };
  const wo = warned(checkStage({ space: other, deck }), 'absolute-look-target').filter((p) => p.station === 'pointer');
  assert.equal(wo.length, 1);
  assert.match(wo[0].msg, /read as a place it is 199\.5 from pos, 0\.5 from station lhcb/);
  // an offset that looks across at another station (the relative reading lands on it, the absolute one nowhere): none
  const across = { stations: [{ id: 'a', pos: [0, 0, 0], look: { dist: 9 } }, { id: 'b', pos: [500, 0, 0], look: { dist: 9, target: [200, 0, 0] } }, { id: 'c', pos: [700, 0, 0], look: { dist: 9 } }] };
  assert.deepEqual(warned(checkStage({ space: across, deck }), 'absolute-look-target'), []);
  // a long offset into empty space, as near as a place to no station: none (the first test's [0, 0, 60] too)
  const open = { stations: [{ id: 'a', pos: [0, 0, 0], look: { dist: 9 } }, { id: 'b', pos: [500, 0, 0], look: { dist: 9, target: [0, 80, 0] } }] };
  assert.deepEqual(warned(checkStage({ space: open, deck }), 'absolute-look-target'), []);
});

// Review S5: at (or near) the origin pos + target is the target, so the two readings cannot be told apart, and the
// warning's own advice was the vector already written. The review's repro: a hub at the origin looking across at a
// station 45 off (target [0, 0, -40]): no warning. Near the origin too; past REACH from it the rule holds as before.
test('absolute-look-target says nothing for a station at the origin, where both readings are one (review S5)', () => {
  const deck = '---\ntitle: t\n---\n# a\n';
  const hub = (pos) => ({ stations: [{ id: 'hub', pos, look: { dist: 9, target: [0, 0, -40] } }, { id: 'next', pos: [0, 0, -45], look: { dist: 9 } }] });
  assert.deepEqual(warned(checkStage({ space: hub([0, 0, 0]), deck }), 'absolute-look-target'), []);
  assert.deepEqual(warned(checkStage({ space: hub([3, 0, 2]), deck }), 'absolute-look-target'), []);
  // LPPM's cover sits at the origin with target [0, 0, 0]: nothing, as before; its lhcb, lis, channels and rings still warn
  assert.deepEqual(warned(checkStage({ space: LPPM_LINE, deck }), 'absolute-look-target').map((p) => p.station), ['lhcb', 'rings', 'channels']);
});

// ---- W3: a stepped form left on ---------------------------------------------------------------
// LPPM: the board on at slide 7 (the team station), the camera at the globe on slide 9 without `team: 0`.
// (the team 200 beyond the globe, along the globe view's axis: in view; review S6 wants the form in view)
const W3_SPACE = { stations: [
  { id: 'team', pos: [200, 0, -200], look: { dist: 10 }, objects: [{ type: 'board', name: 'team', pos: [0, 0, 0] }] },
  { id: 'globe', pos: [200, 0, 0], look: { dist: 12 }, objects: [{ type: 'globe', pos: [0, 0, 0] }] },
  { id: 'far', pos: [2000, 0, 0], look: { dist: 12 } },
] };
const w3deck = (nine, ten = 'space: { at: globe }') => [
  '---', 'title: t', '---', '# 1',
  ...[2, 3, 4, 5, 6].flatMap((n) => ['---', 'space: { at: globe }', '---', `# ${n}`]),
  '---', 'space: { at: team }', 'steps: { team: 1 }', '---', '# 7',
  '---', 'space: { at: team }', '---', '# 8',
  '---', nine, '---', '# 9',
  '---', ten, '---', '# 10',
].join('\n') + '\n';
const own = { board: ['pos'], globe: ['pos'] };

test('step-left-on names the slide that set it: the board on at slide 7, the camera at the globe on slide 9 without team: 0 warns on 9; with it, none', () => {
  const r = checkStage({ space: W3_SPACE, deck: w3deck('space: { at: globe }'), deckOwn: own });
  const w = warned(r, 'step-left-on');
  assert.equal(w.length, 1);
  assert.equal(w[0].slide, 9);
  assert.equal(w[0].level, 'warning');
  assert.match(w[0].msg, /^slide 9: steps\.team is 1 since slide 7: its board at station team stands 200 from where the camera looks/);
  assert.match(w[0].msg, /set team: 0 on slide 9/);
  assert.match(w[0].msg, /also on slide 10/);                             // one warning per form left on, the later slides named
  assert.equal(r.problems.length, 0);
  // put away on 9: nothing
  assert.deepEqual(warned(checkStage({ space: W3_SPACE, deck: w3deck('space: { at: globe }\nsteps: { team: 0 }'), deckOwn: own }), 'step-left-on'), []);
  // by a <StageSteps :set> in the slide's body too
  const body = w3deck('space: { at: globe }').replace('# 9', '# 9\n\n<StageSteps :set="{ team: 0 }" />');
  assert.deepEqual(warned(checkStage({ space: W3_SPACE, deck: body, deckOwn: own }), 'step-left-on'), []);
  // slide 8 looks at the board it is on: no warning there; a slide that turns it on itself, wherever it looks: none
  const self = w3deck('space: { at: globe }\nsteps: { team: 2 }');
  assert.deepEqual(warned(checkStage({ space: W3_SPACE, deck: self, deckOwn: own }), 'step-left-on').map((p) => p.slide), [10]);
  // past the far plane (400 from the camera) the form is not drawn: no warning
  assert.deepEqual(warned(checkStage({ space: W3_SPACE, deck: w3deck('space: { at: far }', 'space: { at: far }'), deckOwn: own }), 'step-left-on'), []);
  // a slide without a pose keeps the slide before's camera: 10 with no space after 9 at the globe warns on 9 (10 named with it)
  const carried = checkStage({ space: W3_SPACE, deck: w3deck('space: { at: globe }', 'title: ten'), deckOwn: own });
  assert.deepEqual(warned(carried, 'step-left-on').map((p) => p.slide), [9]);
  assert.match(warned(carried, 'step-left-on')[0].msg, /also on slide 10/);
});

// rc.9: LPPM's own layout, the team station 20 from the globe (inside REACH): the board was drawn beside the globe on
// slide 9 and the rule by distance alone said nothing. By the nearest station it warns.
test('step-left-on by the nearest station: LPPM\'s team station 20 from the globe, slide 9 at the globe without team: 0 warns', () => {
  const space = { stations: [
    { id: 'globe', pos: [200, 0, 0], look: { dist: 13 }, objects: [{ type: 'globe', pos: [0, 0, 0] }] },
    { id: 'team', pos: [220, 0, 0], look: { dist: 9.6 }, objects: [{ type: 'board', name: 'team', pos: [0, 0, 0] }] },
    { id: 'lhcb', pos: [400, 0, 0], look: { dist: 6 } },
  ] };
  const r = checkStage({ space, deck: w3deck('space: { at: globe }', 'space: { at: lhcb }'), deckOwn: own });
  const w = warned(r, 'step-left-on');
  assert.deepEqual(w.map((p) => p.slide), [9]);
  assert.match(w[0].msg, /^slide 9: steps\.team is 1 since slide 7: its board at station team stands 20 from where the camera looks \(the nearest station there is globe, 0 from it\), 44° off the view's axis, inside the far plane/);
  assert.doesNotMatch(w[0].msg, /also on slide 10/);   // slide 10 looks at lhcb, along -z: the board 180 off to its side is out of view (S6)
  // slide 8 looks at the team: its nearest station, no warning; put away on 9: none at all
  assert.deepEqual(warned(checkStage({ space, deck: w3deck('space: { at: globe }\nsteps: { team: 0 }', 'space: { at: lhcb }'), deckOwn: own }), 'step-left-on'), []);
  // a slide that looks between the two, nearer the team: the board is where it looks
  const between = w3deck('space: { at: [212, 0, 0] }', 'space: { at: [212, 0, 0] }');
  assert.deepEqual(warned(checkStage({ space, deck: between, deckOwn: own }), 'step-left-on'), []);
});

test('step-left-on reads where a slide ends: its path\'s last key, else its last stop', () => {
  const space = { stations: [
    { id: 'team', pos: [200, 0, -200], look: { dist: 10 }, objects: [{ type: 'board', name: 'team', pos: [0, 0, 0] }, { type: 'orbs', pos: [0, 0, 0], items: [{ id: 'm', pos: [1, 0, 0] }] }] },
    { id: 'globe', pos: [200, 0, 0], look: { dist: 12 } },
  ] };
  const deck = (nine) => ['---', 'title: t', '---', '# 1', '---', 'space: { at: team }', 'steps: { team: 1 }', '---', '# 2', '---', nine, '---', '# 3'].join('\n') + '\n';
  const own2 = { board: ['pos'], orbs: ['pos'] };
  // starts at the team, flies to the globe: warns
  assert.equal(warned(checkStage({ space, deck: deck('space: { at: team, path: [[0, { at: team }], [4, { at: globe }]] }'), deckOwn: own2 }), 'step-left-on').length, 1);
  // starts at the globe, ends at the team: none
  assert.equal(warned(checkStage({ space, deck: deck('space: { at: globe, path: [[0, { at: globe }], [4, { at: team }]] }'), deckOwn: own2 }), 'step-left-on').length, 0);
  // at the globe, its stop at the team's orb: ends near the board, none
  assert.equal(warned(checkStage({ space, deck: deck('space: { at: globe, stops: [m] }'), deckOwn: own2 }), 'step-left-on').length, 0);
});

// Review S6: a form left on that is not in the view (MasterTalk's slide 15, crossing 77° off the axis; slide 6, cosmos at
// 75°) is not drawn on screen: no warning. In view: under half the view's diagonal (fov 50 at 16:9, about 43.6°) plus 5°
// and the form's own radius as seen from the camera.
test('step-left-on only for a form in view: out of the camera\'s view no warning; a wider fov or a large radius brings it in (review S6)', () => {
  const at = (pos, radius) => ({ stations: [
    { id: 'team', pos, look: { dist: 10 }, objects: [{ type: 'board', name: 'team', pos: [0, 0, 0], ...(radius ? { radius } : {}) }] },
    { id: 'globe', pos: [200, 0, 0], look: { dist: 12 }, objects: [{ type: 'globe', pos: [0, 0, 0] }] },
  ] });
  const deck = w3deck('space: { at: globe }', 'space: { at: globe }');
  const run = (space, d = deck) => warned(checkStage({ space, deck: d, deckOwn: own }), 'step-left-on');
  // the camera at the globe stands on its +z side looking to -z; a team 200 along x is about 80° off the axis
  assert.deepEqual(run(at([400, 0, 0])), []);
  assert.deepEqual(run(at([0, 0, 0])), []);                                      // behind and aside
  const w = run(at([200, 0, -200]));                                             // along the axis
  assert.deepEqual(w.map((p) => p.slide), [9]);
  assert.match(w[0].msg, /, \d+° off the view's axis, inside the far plane/);
  // a form that reaches into the view by its size: radius 150 at 200 away
  assert.deepEqual(run(at([400, 0, 0], 150)).map((p) => p.slide), [9]);
  // the deck's fov and aspect: fov 120 takes the 80° form in; a 9:5 deck is a little wider than 16:9
  const wide = deck.replace('title: t', 'title: t\nstage:\n  options: { fov: 120 }');
  assert.deepEqual(run(at([400, 0, 0]), wide).map((p) => p.slide), [9]);
  assert.equal(viewHalfAngle(50, 16 / 9).toFixed(1), '43.6');
  assert.ok(viewHalfAngle(50, 9 / 5) > viewHalfAngle(50, 16 / 9));
  assert.equal(viewHalfAngle(50, '16/9').toFixed(1), '43.6');                   // as a deck writes aspectRatio
  assert.equal(viewHalfAngle(undefined, undefined).toFixed(1), '43.6');          // the engine's 50 and Slidev's 16/9
});

// ---- E13: the types an addon declares ---------------------------------------------------------
function deckDir(addons) {
  const dir = mkdtempSync(join(tmpdir(), 'stage-check-addon-'));
  mkdirSync(join(dir, 'public/data'), { recursive: true });
  writeFileSync(join(dir, 'public/data/space.json'), JSON.stringify({ stations: [{ id: 'home', pos: [0, 0, 0], look: { dist: 9 }, objects: [
    { type: 'globe', pos: [0, 0, 0], arcs: [] }, { type: 'hex-board', pos: [0, 0, 0], radius: 20 },
  ] }] }));
  const head = addons ? `addons:\n${addons.map((a) => `  - ${a}`).join('\n')}\n` : '';
  writeFileSync(join(dir, 'deck.md'), `---\n${head}stage:\n  space: data/space.json\n---\n\n# one\n\n---\nspace: { at: home, dist: 5 }\n---\n\n# two\n`);
  // an addon from the registry, installed beside the deck's package (one directory up, as a workspace hoists it)
  mkdirSync(join(dir, 'node_modules/slidev-addon-visuals'), { recursive: true });
  writeFileSync(join(dir, 'node_modules/slidev-addon-visuals/package.json'), JSON.stringify({ name: 'slidev-addon-visuals',
    'slidev-stage': { types: [{ type: 'globe', fields: ['pos', 'arcs'] }, { type: 'hex-board', fields: ['pos'], enterable: true }] } }));
  // an addon by path, and one with no declaration (the stage itself)
  mkdirSync(join(dir, 'addons/local'), { recursive: true });
  writeFileSync(join(dir, 'addons/local/package.json'), JSON.stringify({ name: 'local', 'slidev-stage': { types: [{ type: 'beacon', fields: ['pos', 'colour'] }] } }));
  mkdirSync(join(dir, 'node_modules/slidev-addon-stage'), { recursive: true });
  writeFileSync(join(dir, 'node_modules/slidev-addon-stage/package.json'), JSON.stringify({ name: 'slidev-addon-stage' }));
  return dir;
}
const runJson = (args) => {
  const out = [], log = console.log, err = console.error;
  console.log = (s) => out.push(s); console.error = () => {};
  let code;
  try { code = checkMain([...args, '--json']); } finally { console.log = log; console.error = err; }
  return { code, r: JSON.parse(out.join('\n')) };
};

test('types from an addon\'s package.json are known: a deck with addons: [slidev-addon-visuals] and no --types has no unknown-type', () => {
  const bare = deckDir(null);
  const dir = deckDir(['slidev-addon-stage', 'visuals', './addons/local']);
  try {
    const before = runJson([bare]);
    assert.deepEqual(before.r.problems.filter((p) => p.code === 'unknown-type').map((p) => p.msg.match(/type ([\w-]+)/)[1]), ['globe', 'hex-board']);
    const { code, r } = runJson([dir]);
    assert.deepEqual(r.problems.filter((p) => p.code === 'unknown-type'), []);
    assert.equal(code, 0);
    assert.deepEqual(r.stats.addonTypes, { globe: 'slidev-addon-visuals', 'hex-board': 'slidev-addon-visuals', beacon: './addons/local' });
    // its enterable mark is read: the camera at dist 5 inside the board's radius 20 is not warned about
    assert.deepEqual(r.problems.filter((p) => p.code === 'camera-inside-form'), []);
    // the fields are the addon's: an object without one is missing it
    writeFileSync(join(dir, 'public/data/space.json'), JSON.stringify({ stations: [{ id: 'home', pos: [0, 0, 0], look: { dist: 9 }, objects: [{ type: 'globe', pos: [0, 0, 0] }] }] }));
    const miss = runJson([dir]);
    assert.equal(miss.code, 1);
    assert.match(miss.r.problems.find((p) => p.code === 'missing-field').msg, /globe: missing arcs/);
  } finally { rmSync(bare, { recursive: true, force: true }); rmSync(dir, { recursive: true, force: true }); }
});

test('addonTypes: by name (slidev-addon-<name> too), by path; a missing addon or a bad declaration is said, not thrown', () => {
  const dir = deckDir(null);
  try {
    writeFileSync(join(dir, 'addons/bad.json'), '');
    mkdirSync(join(dir, 'addons/bad'));
    writeFileSync(join(dir, 'addons/bad/package.json'), JSON.stringify({ 'slidev-stage': { types: [{ fields: ['pos'] }, { type: 'ok' }, { type: 'x', fields: 'pos' }] } }));
    const a = addonTypes(dir, ['visuals', './addons/local', './addons/bad', 'nowhere', './addons/none']);
    assert.deepEqual(a.types, { globe: ['pos', 'arcs'], 'hex-board': ['pos'], beacon: ['pos', 'colour'], ok: ['pos'] });
    assert.deepEqual(a.enterable, ['hex-board']);
    assert.deepEqual(a.from, { globe: 'slidev-addon-visuals', 'hex-board': 'slidev-addon-visuals', beacon: './addons/local', ok: './addons/bad' });
    assert.deepEqual(a.unread, ['./addons/bad: a type without a name', './addons/bad: x: fields is not a list of names']);
    assert.deepEqual(addonTypes(dir, null), { types: {}, enterable: [], from: {}, unread: [] });
    assert.deepEqual(addonTypes(dir, 'visuals').from, { globe: 'slidev-addon-visuals', 'hex-board': 'slidev-addon-visuals' });   // one addon written as a word
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---- S2 (rc.12 review): a deck's own component under a name an addon ships ----------------------------------
// MasterTalk registers AtClip, ClipLoop, EndDrift and ClipCue in setup/main.ts; slidev-addon-visuals ships all four
test('shadowed-component: a name the deck registers in setup/ or keeps in components/ that an addon\'s components/ ships', () => {
  const dir = deckDir(['slidev-addon-stage', 'visuals']);
  try {
    mkdirSync(join(dir, 'node_modules/slidev-addon-visuals/components'));
    for (const n of ['AtClip', 'ClipLoop', 'EndDrift', 'ClipCue', 'BeatCue']) writeFileSync(join(dir, `node_modules/slidev-addon-visuals/components/${n}.vue`), '<template><i /></template>');
    mkdirSync(join(dir, 'setup'));
    writeFileSync(join(dir, 'setup/main.ts'), `import { defineAppSetup } from '@slidev/types'
import AtClip from './AtClip.vue'
export default defineAppSetup(({ app }) => {
  app.component('AtClip', AtClip)
  app.component("ClipLoop", ClipLoop)
  app.component('Crossing', Crossing)
})
`);
    mkdirSync(join(dir, 'components'));
    writeFileSync(join(dir, 'components/ClipCue.vue'), '<template><b /></template>');
    writeFileSync(join(dir, 'components/Finale.vue'), '<template><b /></template>');
    const { code, r } = runJson([dir]);
    assert.equal(code, 0, 'a warning: the check still passes');
    const w = r.problems.filter((p) => p.code === 'shadowed-component');
    assert.deepEqual(w.map((p) => p.msg.match(/^<(\w+)>/)[1]), ['AtClip', 'ClipLoop', 'ClipCue'], 'the two setup/ registrations, then the components/ file; not Crossing or Finale');
    assert.ok(w.every((p) => p.level === 'warning'));
    assert.match(w[0].msg, /registers its own in setup\/, and slidev-addon-visuals ships one of that name: .*never used\. Rename/);
    assert.match(w[2].msg, /components\/ClipCue\.vue and slidev-addon-visuals's have one name: .*first.*Rename/);
    // the deck without the addon: nothing to warn about
    assert.deepEqual(shadowedComponents(dir, ["app.component('AtClip', A)"], ['slidev-addon-stage']), []);
    // an addon by path, its components beside its package.json
    mkdirSync(join(dir, 'addons/local/components'));
    writeFileSync(join(dir, 'addons/local/components/Crossing.vue'), '<template><i /></template>');
    assert.deepEqual(shadowedComponents(dir, ["app.component('Crossing', C)"], ['./addons/local']).map((p) => p.msg.match(/^<(\w+)>/)[1]), ['Crossing']);
    // no setup, no components, no addons: none
    assert.deepEqual(shadowedComponents(dir, [], null), []);
    // a registration commented out, by line or by block, is not one; one after a URL on the same line still is
    const names = (src) => shadowedComponents(dir, [src], ['visuals']).filter((p) => /setup\//.test(p.msg)).map((p) => p.msg.match(/^<(\w+)>/)[1]);
    assert.deepEqual(names(`  // app.component('AtClip', AtClip)\n  app.component('EndDrift', E) // app.component('BeatCue', B)`), ['EndDrift']);
    assert.deepEqual(names(`/* app.component('AtClip', A)\n   app.component('ClipLoop', L) */\napp.component('ClipCue', C) /* app.component('BeatCue', B) */`), ['ClipCue']);
    assert.deepEqual(names(`const u = 'https://x.org/a'; app.component('AtClip', A)`), ['AtClip']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---- D1: a type the deck registers and nothing uses ------------------------------------------
// LPPM installed kgrains.js's seven types and pentaquark.js's kpentaquark on every load; no station used any of them
test('unused-type names a registered type no station uses', () => {
  const dir = deckDir(['visuals']);
  try {
    mkdirSync(join(dir, 'setup'));
    writeFileSync(join(dir, 'setup/main.ts'), [
      "import { registerBuilder } from 'slidev-addon-stage'",
      "registerBuilder('lineup', buildLineup, { fields: ['pos'] })",
      "registerBuilder('khistogram', () => ({}))",
      "registerBuilder('kpentaquark', buildPentaquark)",
      "registerBuilder('quintet', buildQuintet)",
    ].join('\n'));
    writeFileSync(join(dir, 'public/data/space.json'), JSON.stringify({ stations: [{ id: 'home', pos: [0, 0, 0], look: { dist: 9 }, objects: [
      { type: 'lineup', pos: [0, 0, 0] }, { type: 'globe', pos: [0, 0, 0], arcs: [] },
    ] }] }));
    // a slide that names a type (an object a component puts up) uses it
    writeFileSync(join(dir, 'deck.md'), `---\naddons:\n  - visuals\nstage:\n  space: data/space.json\n---\n\n# one\n\n---\n\n<MyForm :object="{ type: 'quintet', pos: [0, 0, 0] }" />\n`);
    const { code, r } = runJson([dir]);
    const w = r.problems.filter((p) => p.code === 'unused-type');
    // khistogram and kpentaquark: registered, on no station and named by no slide; the addon's hex-board, unused too, is not the deck's own
    assert.deepEqual(w.map((p) => p.msg.match(/type ([\w-]+)/)[1]), ['khistogram', 'kpentaquark']);
    assert.ok(w.every((p) => p.level === 'warning'));
    assert.match(w[0].msg, /the deck's setup\/ registers type khistogram and no station's object or slide uses it/);
    assert.equal(code, 0);   // a warning, not a failure
    // the same through checkStage: only deckRegistered is read
    const space = { stations: [{ id: 'a', pos: [0, 0, 0], look: { dist: 9 }, objects: [{ type: 'lineup' }] }] };
    assert.deepEqual(warned(checkStage({ space, deck: '# a\n', deckOwn: { lineup: ['pos'], extra: ['pos'] }, deckRegistered: ['lineup'] }), 'unused-type'), []);
    assert.equal(warned(checkStage({ space, deck: '# a\n', deckRegistered: ['lineup', 'k-grains'] }), 'unused-type').length, 1);
    assert.deepEqual(warned(checkStage({ space, deck: '<X type="k-grains" />\n', deckRegistered: ['k-grains'] }), 'unused-type'), []);
    assert.equal(warned(checkStage({ space, deck: '<X type="k-grains-2" />\n', deckRegistered: ['k-grains'] }), 'unused-type').length, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
