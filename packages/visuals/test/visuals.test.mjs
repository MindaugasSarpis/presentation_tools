// The library's plumbing: every manifest whole, the data a deck gets, the pinned fetch, the
// preview deck, the golden diff. No network, no browser, no bake (those are `visuals check` and
// `visuals shot`, which need the tools and the GPU).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { loadVisuals, problems, dataFiles, ROOT, isStage, kindOf } from '../lib/manifest.mjs';
import { usedFiles, ensure, cachedName, store } from '../lib/data.mjs';
import { decodePng, lumaDiff } from '../lib/png.mjs';
import { previewDeck } from '../bin/visuals.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'visuals-'));
// the stage builders; a `scienced` unit (an explainer built for Scienced) has no builder, object or station
const all = loadVisuals(ROOT, { kind: 'all' });
const visuals = all.filter(isStage);

test('every visual.json is whole', () => {
  assert.ok(visuals.length >= 3);
  for (const v of all) assert.deepEqual(problems(v), [], v.id);
});

test('every data file carries its visual and the version it was made at in its name, and its object names it', () => {
  for (const v of visuals) {
    // this version's files, or an earlier version's that this one still draws (a version that changed only
    // the builder bakes nothing new: lhcb-shaded 1.1.0 draws 1.0.0's grains)
    for (const f of Object.keys(v.data)) {
      const m = f.match(new RegExp(`^${v.id}-(\\d+)\\.(\\d+)\\.(\\d+)`));
      assert.ok(m, f);
      const [a, b] = [m.slice(1).map(Number), v.version.split('.').map(Number)];
      assert.ok(a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] <= b[2]))), `${f} is not newer than ${v.version}`);
      // an earlier version's name is one the bake is told to write as it is (no {version}): a bump that forgot to
      // rename its outputs, or to re-bake, does not pass
      if (m.slice(1).join('.') !== v.version) assert.ok(Object.values(v.bake?.outputs || {}).includes(f), `${f}: ${v.id}@${v.version} keeps an earlier file its bake.outputs does not name`);
    }
    const named = JSON.stringify(v.object).match(/visual-data\/[\w.-]+/g) || [];
    for (const n of named) assert.ok(v.data[n.slice('visual-data/'.length)], `${v.id}: ${n} is not one of its data files`);
  }
});

test('every committed input is the file its sha256 says', () => {
  for (const v of visuals) for (const i of v.inputs) if (i.path) {
    const got = createHash('sha256').update(readFileSync(join(v.dir, i.path))).digest('hex');
    assert.equal(got, i.sha256, `${v.id}/${i.path}`);
  }
});

test('index.js and package.json export every visual', () => {
  const index = readFileSync(join(ROOT, 'index.js'), 'utf8');
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  for (const v of visuals) {
    assert.ok(index.includes(`./${v.id}/builder.js`), `index.js imports ${v.id}`);
    assert.equal(pkg.exports[`./${v.id}`], `./${v.id}/builder.js`);
    assert.ok(existsSync(join(v.dir, 'CHANGELOG.md')), `${v.id}/CHANGELOG.md`);
    assert.match(readFileSync(join(v.dir, 'CHANGELOG.md'), 'utf8'), new RegExp(`## ${v.version.replace(/\./g, '\\.')}`), `${v.id}'s CHANGELOG has ${v.version}`);
  }
});

test('a deck gets the data of the types it uses, and the files it names', () => {
  const root = tmp();
  mkdirSync(join(root, 'public', 'data'), { recursive: true });
  writeFileSync(join(root, 'public', 'data', 'space.json'), JSON.stringify({ stations: [{ objects: [{ type: 'globe' }, { type: 'detector', src: 'lhcb' }] }] }));
  writeFileSync(join(root, 'deck.md'), '---\n---\n');
  const globe = visuals.find((v) => v.id === 'globe');
  assert.deepEqual(usedFiles(root), Object.keys(globe.data).sort());
  writeFileSync(join(root, 'deck.md'), '---\n---\n\n<img src="visual-data/lis-module-1.0.0.bin">\n');
  assert.ok(usedFiles(root).includes('lis-module-1.0.0.bin'));
  assert.deepEqual(usedFiles(tmp()), []);
});

test('ensure: the cache first, then the release, checked by sha256; a clear failure', async () => {
  const dir = tmp();
  const bytes = Buffer.from('grains');
  const files = { 'x-1.0.0.bin': { release: 'r', size: 6, sha256: createHash('sha256').update(bytes).digest('hex'), visual: 'x' } };
  let calls = 0;
  const ok = async () => { calls++; return new Response(bytes); };
  assert.deepEqual(await ensure('x-1.0.0.bin', { files, dir, fetchImpl: ok }), bytes);
  assert.ok(existsSync(join(dir, cachedName('x-1.0.0.bin', files['x-1.0.0.bin'].sha256))));
  await ensure('x-1.0.0.bin', { files, dir, fetchImpl: ok });
  assert.equal(calls, 1, 'the second read is the cache');
  const bad = async () => new Response(Buffer.from('other'));
  await assert.rejects(ensure('x-1.0.0.bin', { files, dir: tmp(), fetchImpl: bad }), /sha256 .* pinned .*visuals bake x/);
  // a bake's store() is what ensure() then finds
  const d2 = tmp(); store('x-1.0.0.bin', bytes, d2);
  assert.deepEqual(await ensure('x-1.0.0.bin', { files, dir: d2, fetchImpl: bad }), bytes);
});

test('the preview deck: a station per visual, a slide per preset, only that visual lit', () => {
  const { md, space, index } = previewDeck(visuals);
  assert.equal(space.stations.length, visuals.length);
  const presets = visuals.reduce((n, v) => n + Object.keys(v.presets).length, 0);
  assert.equal(index.length, presets);
  assert.equal((md.match(/^steps: /gm) || []).length, presets);
  assert.match(md, /addons:\n {2}- slidev-addon-stage\n {2}- \.\//);
  const lis = index.find((e) => e.id === 'lis-module' && e.preset === 'end');
  const block = md.split(/^---$/m).filter((b) => b.includes('steps:'))[lis.slide - 1];
  const steps = JSON.parse(block.match(/^steps: (.*)$/m)[1]);
  assert.equal(steps.lis, 1); assert.equal(steps.globe, 0); assert.equal(steps.det, 0);
  const st = space.stations.find((s) => s.id === 'lis-module');
  assert.equal(st.objects[0].type, 'lis-module');
  assert.ok(st.objects.some((o) => o.type === 'lis-module-pulse'));
});

// a w×h greyscale PNG of one value, or of a function of (x, y)
function png(w, h, f) {
  const raw = Buffer.alloc(h * (w + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = typeof f === 'function' ? f(x, y) : f;
  const chunk = (kind, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(kind, 'ascii'), data, Buffer.alloc(4)]);   // the CRC is not read here
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

test('the golden diff: the same frame is 0 apart; a changed corner shows as a share', () => {
  const a = decodePng(png(10, 10, 100)), b = decodePng(png(10, 10, (x, y) => (x < 5 && y < 2 ? 200 : 100)));
  assert.deepEqual(lumaDiff(a, a), { mean: 0, share: 0 });
  const d = lumaDiff(a, b);
  assert.equal(d.share, 0.1);
  assert.equal(d.mean, 10);
  assert.equal(lumaDiff(a, decodePng(png(5, 5, 0))).share, 1);
});

test('an earlier version stays reachable by name, never by type; notes and setup/ are read as the build reads them', () => {
  const v = structuredClone(visuals.find((x) => x.id === 'globe'));
  v.published = { 'globe-0.9.0.json': { release: 'visuals-data', size: 1, sha256: 'a'.repeat(64) } };
  const root = tmp();
  mkdirSync(join(root, 'setup'), { recursive: true });
  writeFileSync(join(root, 'slides.md'), '---\n---\n');
  writeFileSync(join(root, 'CLAUDE.md'), 'notes: { type: globe }\n');
  assert.deepEqual(usedFiles(root, [v]), [], 'a note in CLAUDE.md pulls nothing in');
  writeFileSync(join(root, 'setup', 'main.ts'), "space.add({ type: 'globe' })\n");
  assert.deepEqual(usedFiles(root, [v]), Object.keys(v.data).sort(), 'a type in setup/ counts');
  writeFileSync(join(root, 'slides.md'), '---\n---\n<!-- visual-data/globe-0.9.0.json -->\n');
  assert.ok(usedFiles(root, [v]).includes('globe-0.9.0.json'), 'an older file by name');
  assert.equal(dataFiles([v])['globe-0.9.0.json'].current, false);
});

test('a deck object over a visual\'s defaults: its fields win, objects merge a level down', async () => {
  const { withDefaults } = await import('../lib/defaults.js');
  const d = { size: 1, parts: { a: { c: 1 }, b: { c: 2 } }, person: { gain: 1, color: 'x' }, arr: [1, 2] };
  const o = withDefaults(d, { size: 2, parts: { a: { c: 9 } }, person: { gain: 0.5 }, arr: [3] });
  assert.deepEqual(o, { size: 2, parts: { a: { c: 9 }, b: { c: 2 } }, person: { gain: 0.5, color: 'x' }, arr: [3] });
  assert.deepEqual(d.parts.a, { c: 1 }, 'the defaults are not changed');
});

test('no library type is one a talk registers for itself', () => {
  const talkTypes = ['lis-pulse', 'pentaquark', 'pentaquark-cc', 'interior', 'collab-globe', 'idetector', 'detector', 'kpentaquark'];
  for (const v of visuals) for (const b of v.builders) assert.ok(!talkTypes.includes(b), `${v.id}: ${b}`);
});

test('a preset in a deck\'s world: the station\'s place added to it and to each key; a key\'s own `at` is a pan', async () => {
  const { poseOf } = await import('../lib/pose.mjs');
  assert.equal(poseOf(null), null);
  const p = { at: [1, 2, 3], dist: 5, yaw: 10, pitch: 4, path: [[0, { dist: 9 }], [3, { at: [0, 1, 0], yaw: 20 }]] };
  assert.deepEqual(poseOf(p, [100, 0, 0]), { at: [101, 2, 3], dist: 5, yaw: 10, pitch: 4, path: [[0, { at: [101, 2, 3], dist: 9, yaw: 10, pitch: 4 }], [3, { at: [100, 1, 0], dist: 5, yaw: 20, pitch: 4 }]] });
  assert.deepEqual(poseOf({ at: [0, 0, 0], dist: 1, yaw: 0, pitch: 0 }), { at: [0, 0, 0], dist: 1, yaw: 0, pitch: 0 });
});

test('lhc-fcc-rings: the hand-off path starts on the clip\'s last frame, at speed, and comes to rest where `drift` stands', () => {
  const v = visuals.find((x) => x.id === 'lhc-fcc-rings'), { 'clip-end': end, after, drift } = v.presets;
  const [k0, k1] = after.path;
  // two keys at 0 s: the stage starts on the second, and the first gives the curve its speed there
  assert.equal(k0[0], 0); assert.equal(k1[0], 0);
  assert.deepEqual(k1[1], { at: end.at, dist: end.dist, yaw: end.yaw, pitch: end.pitch });
  assert.notDeepEqual(k0[1].at, k1[1].at);
  // evenly spaced keys (the stage's curve takes no account of their times), ending at the rest pose
  const ts = after.path.slice(1).map((k) => k[0]);
  for (let i = 2; i < ts.length; i++) assert.ok(Math.abs((ts[i] - ts[i - 1]) - (ts[1] - ts[0])) < 1e-6, `key ${i}`);
  const last = after.path.at(-1)[1];
  for (const p of [after, drift]) assert.deepEqual({ at: p.at, dist: p.dist, yaw: p.yaw, pitch: p.pitch }, last);
  assert.equal(end.path.length, 1);   // one key: the stage's idle breathing does not move it
  assert.equal(after.steps.rings, 2);
});

test('lis-module: the camera\'s move keeps the fibre in the frame and ends where it rests', () => {
  const v = visuals.find((x) => x.id === 'lis-module'), { orbit } = v.presets, fibre = v.object.anchors.fibre;
  const last = orbit.path.at(-1);
  assert.ok(last[0] >= 120, 'a move for a couple of minutes of talking');
  assert.deepEqual({ dist: last[1].dist, yaw: last[1].yaw, pitch: last[1].pitch }, { dist: orbit.dist, yaw: orbit.yaw, pitch: orbit.pitch });
  for (const [, k] of orbit.path) {
    // on the mats' side with the fibre (yaw 90-180), never far off the fibre's axis
    assert.ok(k.yaw > 100 && k.yaw < 175, `yaw ${k.yaw}`);
    const at = k.at || orbit.at;
    assert.ok(Math.hypot(at[0] - fibre[0], at[2] - fibre[2]) < 0.6, `at ${at}`);
  }
  // the pulse and the module turn together
  assert.equal(v.companions[0].turn, undefined);
});

test('pentaquark-channels: every channel has a status of the five, a source with a URL, and the table is the pinned input', async () => {
  const v = visuals.find((x) => x.id === 'pentaquark-channels');
  const table = JSON.parse(readFileSync(join(v.dir, 'input', 'channels.json'), 'utf8'));
  const STATUS = ['observed', 'evidence', 'searched', 'decay_seen', 'unexplored'];
  assert.deepEqual(Object.keys(table.status), STATUS);
  const all = table.families.flatMap((f) => f.channels);
  assert.equal(new Set(all.map((c) => c.id)).size, all.length, 'ids are unique');
  const count = Object.fromEntries(STATUS.map((s) => [s, 0]));
  for (const c of all) {
    assert.ok(STATUS.includes(c.status), `${c.id}: ${c.status}`);
    count[c.status]++;
    assert.ok(c.parent && c.final, c.id);
    assert.ok(c.sources.length && c.sources.every((s) => /^https:\/\//.test(s.url || '') && s.accessed), `${c.id}: every source has a URL and the day it was read`);
    // a state is claimed only where the status says one was seen; an unexplored channel names who proposed it
    if (c.status === 'unexplored') assert.ok(c.proposed_by.length, `${c.id}: proposed by`);
    if (['decay_seen', 'unexplored'].includes(c.status)) assert.equal(c.states.length, 0, `${c.id}: no state`);
    if (['observed', 'evidence'].includes(c.status)) assert.ok(c.significance, `${c.id}: a significance`);
  }
  // the totals the changelog and the decks' notes state
  assert.deepEqual(count, { observed: 2, evidence: 3, searched: 4, decay_seen: 10, unexplored: 8 });
  // rows in the order of their status, so the known stand at the left
  for (const f of table.families) { const k = f.channels.map((c) => STATUS.indexOf(c.status)); assert.deepEqual(k, [...k].sort((a, b) => a - b), f.system); }
  // the layout: a tower a channel, no two on one place, each with its turn; the levels end at 1 for every label
  const { layout, levelsAt, span } = await import('../pentaquark-channels/layout.js');
  const L = layout(table, {});
  assert.equal(L.towers.length, all.length);
  assert.equal(new Set(L.towers.map((t) => `${t.x.toFixed(3)},${t.z.toFixed(3)}`)).size, all.length);
  assert.equal(L.rows.length, table.families.length);
  const start = levelsAt(0, L), end = levelsAt(span(L), L);
  assert.ok([start.field, start.known, start.searched, start.open, ...Object.values(start.ids)].every((v) => v === 0));
  assert.ok([end.field, end.known, end.searched, end.open, ...Object.values(end.ids)].every((v) => v === 1));
  // the first known tower's label is up before the last one's starts: each comes with its own tower
  const known = L.towers.filter((t) => t.stage === 0), mid = levelsAt(1.5 + 0.6 + 1.0, L);
  assert.equal(mid.ids[known[0].id], 1);
  assert.equal(mid.ids[known.at(-1).id], 0);
});

test('a Scienced unit: its build is pinned, it says where it is published, and it is not a stage builder', () => {
  const sci = all.filter((v) => kindOf(v) === 'scienced');
  assert.ok(sci.length >= 1);
  for (const v of sci) {
    assert.deepEqual(problems(v), [], v.id);
    assert.ok(!v.builders?.length, `${v.id} registers no builder`);
    for (const [f, m] of Object.entries(v.build.outputs)) assert.match(m.sha256, /^[0-9a-f]{64}$/, f);
    const glb = v.build.outputs[`${v.id}-${v.version}.glb`];   // the model (a unit may pin intermediates too)
    for (const pub of v.scienced.published || []) if (pub.visual === v.version) assert.equal(pub.model_sha256, glb.sha256, `${v.id}: the published model is this version's build`);
    // published: where; built and not published: it says so, and names no page that does not exist
    if (v.scienced.published?.length) assert.match(v.scienced.url, /^https:\/\/scienced\.org\/@[\w-]+\/explainers\//);
    else { assert.equal(v.scienced.url, undefined, `${v.id} is not published: no url`); assert.match(v.scienced.status || '', /not published/, v.id); }
  }
  // the five published ones stay published; a new unit may be built and not published yet (a preview, its status says so)
  const pubd = new Set(sci.filter((v) => v.scienced.published?.length).map((v) => v.id));
  for (const id of ['bubble-chamber', 'pet-scanner', 'lhcb-mesh', 'timepix-chip', 'touch-screen']) assert.ok(pubd.has(id), `${id} is published`);
});

test('the CLI bakes a Scienced unit and refuses a core: `inputs` and `bake` route by kind', async () => {
  const { spawnSync } = await import('node:child_process');
  const cli = join(ROOT, 'bin', 'visuals.mjs');
  const run = (...a) => spawnSync(process.execPath, [cli, ...a], { encoding: 'utf8', env: { ...process.env, SLIDEV_STAGE_SHOTS_LOCKED: '/tmp/slidev-stage-shots.lock' } });
  const sci = run('inputs', 'bubble-chamber');   // a Scienced unit with no fetched inputs: no network, no Scienced checkout
  assert.equal(sci.status, 0, sci.stderr);
  const core = run('bake', 'pet-ring');
  assert.equal(core.status, 2); assert.match(core.stderr, /scene core/);
  const stageVerb = run('pose', 'bubble-chamber', 'overview');
  assert.equal(stageVerb.status, 2); assert.match(stageVerb.stderr, /Scienced explainer/);
});

test('one Scienced checkout for every script: the same variable, default and pinned commit', async () => {
  const { SCIENCED_PIN, sciencedDir } = await import('../lib/scienced/checkout.mjs');
  // beside the data cache, so a reboot keeps it; the variable still points anywhere (a checkout left in /tmp)
  assert.equal(sciencedDir({ HOME: '/home/x' }), '/home/x/.cache/slidev-visuals/scienced-prod');
  assert.equal(sciencedDir({ HOME: '/home/x', XDG_CACHE_HOME: '/c' }), '/c/slidev-visuals/scienced-prod');
  assert.equal(sciencedDir({ SLIDEV_VISUALS_SCIENCED: '/tmp/scienced-prod' }), '/tmp/scienced-prod');
  assert.equal(sciencedDir({ SLIDEV_VISUALS_SCIENCED: '/x' }), '/x');
  for (const f of ['lib/scienced/check.sh']) {
    const s = readFileSync(join(ROOT, f), 'utf8');
    assert.ok(s.includes('${SLIDEV_VISUALS_SCIENCED:-${XDG_CACHE_HOME:-$HOME/.cache}/slidev-visuals/scienced-prod}'), f);
    assert.ok(!/scienced-main|\$\{SCIENCED:-/.test(s), `${f} reads no other checkout`);
  }
  // bubble-chamber builds through the engine's Scienced target (its build.sh is retired in 1.0.1)
  // pet-scanner and timepix-chip build through the engine's Scienced target too (their build.mjs is retired in 1.0.1)
  for (const f of ['lib/scienced/capture.mjs', 'lib/scienced/journey.mjs', 'lib/engine/targets/scienced.mjs']) {
    const s = readFileSync(join(ROOT, f), 'utf8');
    assert.match(s, /sciencedCheckout\(\)/, f); assert.ok(!/scienced-main|process\.env\.SCIENCED\b/.test(s), `${f} reads no other checkout`);
  }
  for (const v of all.filter((x) => kindOf(x) === 'scienced')) {
    const g = JSON.parse(readFileSync(join(v.dir, 'golden', 'golden.json'), 'utf8'));
    for (const fr of Object.values(g.frames)) assert.equal(fr.scienced, SCIENCED_PIN, `${v.id}'s goldens were shot on the pinned Scienced`);
  }
});

test('shader lint flags pow of an unguarded base', async () => {
  const { lintUnitShaders, powFindings, guarded } = await import('../lib/shader-lint.mjs');
  const bad = lintUnitShaders(join(ROOT, 'test', 'fixtures', 'shader-lint', 'bad'));
  assert.deepEqual(bad.map((x) => `${x.file}:${x.line} ${x.base}`), [
    'builder.js:4 ${\'uK\'} - 0.5',
    'shader.frag:5 vD',
    'shader.frag:6 1.0 - max(dot(vColor, vColor), 0.0)',
    'shader.frag:7 max(vD, 0.0) - 0.5',
    'shader.frag:8 vColor * uGain',
  ]);
  assert.deepEqual(lintUnitShaders(join(ROOT, 'test', 'fixtures', 'shader-lint', 'good')), []);
  assert.deepEqual(powFindings('pow(d, 2.)').map((x) => x.base), ['d']);
  assert.deepEqual(powFindings('pow(max(d, 0.), 2.)'), []);
  for (const b of ['max(d, 0.)', 'abs(d)', 'clamp(d, 0., 1.)', '2.0', '.5', '1e3']) assert.ok(guarded(b), b);
  for (const b of ['-2.0', 'max(d, 0.) * k', 'hash(d)', 'd']) assert.ok(!guarded(b), b);
});

test('every stage unit and Scienced unit passes the shader lint (`visuals check`)', async () => {
  const { lintUnitShaders, describe } = await import('../lib/shader-lint.mjs');
  for (const v of [...loadVisuals(), ...loadVisuals(ROOT, { kind: 'scienced' })]) assert.deepEqual(lintUnitShaders(v.dir).map(describe), [], v.id);
});

// L8 (LPPM harvest): <AtClipEnd lead> hears the player's media events, as a fake media element sends them
const fakeMedia = (duration) => {
  const ls = new Map()
  return {
    currentTime: 0, duration, ended: false,
    addEventListener(t, fn, capture) { assert.equal(capture, true, 'captured on the way down: media events do not bubble'); (ls.get(t) ?? ls.set(t, new Set()).get(t)).add(fn) },
    removeEventListener(t, fn) { ls.get(t)?.delete(fn) },
    send(t, at) { if (at != null) this.currentTime = at; for (const fn of ls.get(t) || []) fn({ type: t, target: this }) },
    get listening() { return [...ls.values()].reduce((n, s) => n + s.size, 0) },
  }
}

test('AtClipEnd shows at duration minus lead, on the media\'s own events, and is reset on leave', async () => {
  const { atClipEnd, watchClipEnd } = await import('../lib/clip-end.js')
  const d = 12, lead = 4, m = fakeMedia(d)
  let shown = false, shows = 0
  const enter = () => { shown = false; return watchClipEnd(m, { lead: () => lead, show: () => { shown = true; shows++ } }) }
  let off = enter()
  m.send('timeupdate', d - lead - 0.1); assert.equal(shown, false)
  m.send('timeupdate', d - lead + 0.1); assert.equal(shown, true)
  m.send('timeupdate', d - 0.5); m.send('ended'); assert.equal(shows, 1, 'shown once')
  off(); assert.equal(m.listening, 0, 'left: no listener stays')
  // the slide entered again: hidden until the clip comes round to its end again
  m.currentTime = 0; off = enter(); assert.equal(shown, false)
  m.send('timeupdate', 3); assert.equal(shown, false)
  m.ended = true; m.send('ended'); assert.equal(shown, true, 'ended shows whatever the time says')
  off()
  // no duration yet (metadata not in): never at its end before it has one
  const n = fakeMedia(NaN); n.currentTime = 99
  assert.equal(atClipEnd(n, 4), false); assert.equal(atClipEnd({ ...n, duration: 0 }, 4), false)
  assert.equal(atClipEnd({ currentTime: 8, duration: 12, ended: false }, 4), true); assert.equal(atClipEnd(null, 4), false)
  // another element's event on the page (no currentTime) is not the clip's
  const page = fakeMedia(d); let other = false
  page.currentTime = d   // the page's own fields are not read: only the event's target's
  const fns = []
  watchClipEnd({ addEventListener: (t, fn) => fns.push(fn), removeEventListener() {} }, { lead: 4, show: () => { other = true } })
  for (const fn of fns) fn({ type: 'timeupdate', target: { ended: true } })
  assert.equal(other, false)
  for (const fn of fns) fn({ type: 'ended', target: page })
  assert.equal(other, true)
  // rc.10 review: a clip that fails shows it too, its own error or its <source>'s
  let failed = 0
  const fe = []
  watchClipEnd({ addEventListener: (t, fn) => fe.push([t, fn]), removeEventListener() {} }, { lead: 0, show: () => { failed++ } })
  assert.ok(fe.some(([t]) => t === 'error'))
  const vid = fakeMedia(NaN)
  for (const [t, fn] of fe) if (t === 'error') fn({ type: 'error', target: { tagName: 'SOURCE', parentElement: vid } })
  assert.equal(failed, 1)
})

test('AtClipEnd: no timer and no search for the <video>; LDFK\'s class and fade kept', () => {
  const src = readFileSync(join(ROOT, 'components/AtClipEnd.vue'), 'utf8')
  assert.match(src, /watchClipEnd\(page, \{ lead: \(\) => props\.lead/)
  assert.ok(!/setInterval|querySelector\(/.test(src), 'no polling, no DOM search')
  assert.match(src, /\['slide', 'presenter'\]\.includes\(\$renderContext\?\.value\) && !isPrintMode\?\.value/)
  assert.match(src, /class="at-clip-end" :class="\{ on: shown \}"/)
})

// L1 (LPPM harvest): <VisualAfterClip station="rings"> in place of a hand-written :origin="[1000, 0, 0]"
test('VisualAfterClip resolves origin from station id', async () => {
  const { stationOrigin, poseOf } = await import('../lib/pose.mjs')
  const rings = visuals.find((x) => x.id === 'lhc-fcc-rings')
  // LPPM's station as the stage's space.station('rings') gives it
  const station = { id: 'rings', pos: [1000, 0, 0], objects: [{ type: 'lhc-fcc-rings', name: 'rings', pos: [0, 0, 0] }] }
  assert.deepEqual(stationOrigin(station, rings.builders), [1000, 0, 0])
  assert.deepEqual(poseOf(rings.presets.after, stationOrigin(station, rings.builders)), poseOf(rings.presets.after, [1000, 0, 0]))
  // the object's own pos is added; the first object of one of the visual's types counts; another type's is not read
  const team = { id: 'team', pos: [220, 0, 0], objects: [{ type: 'photo-panel', pos: [-2.07, 0, -16] }, { type: 'hex-board', pos: [1, 2, 3] }] }
  assert.deepEqual(stationOrigin(team, ['hex-board']), [221, 2, 3])
  assert.deepEqual(stationOrigin(team, ['globe']), [220, 0, 0], 'no object of the type: the station\'s pos')
  assert.equal(stationOrigin(null, rings.builders), null, 'no such station (or a stage without space.station): the caller keeps :origin')
  const src = readFileSync(join(ROOT, 'components/VisualAfterClip.vue'), 'utf8')
  assert.match(src, /station: \{ type: String, default: '' \}/)
  assert.match(src, /origin: \{ type: Array, default: \(\) => \[0, 0, 0\] \}/, ':origin still works')
  assert.match(src, /originAt\(props\.visual, typeof api\.station === 'function' \? api\.station\(props\.station\) : null\)/)
  assert.match(src, /presetPose\(props\.visual, props\.preset, originOf\(api\)\)/)
  // the stage has no wake call (space.rest only rests): the cover event stays the lever
  assert.match(src, /new CustomEvent\('slidev-videos:cover', \{ detail: \{ covered: false/)
  assert.match(readFileSync(join(ROOT, 'lib/presets.js'), 'utf8'), /export function originAt\(visual, station\) \{\n  return stationOrigin\(station, MANIFESTS\.find\(\(m\) => m\.id === visual\)\?\.builders \|\| \[\]\)/)
})
