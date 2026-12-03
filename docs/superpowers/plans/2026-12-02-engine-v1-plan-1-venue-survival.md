# Engine v1, plan 1 of 3: venue survival (v1.0.0-rc.1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deck on the toolkit survives an unknown venue machine: sound follows the output and answers `+`/`-`/`0` on every slide, a white or stalled world and an overheating laptop fall to the slide's recording, the presenter can force the recorded mode, and a `Shift+C` check tests the machine before the talk.

**Architecture:** Small pure modules in `packages/stage/stage/` (unit-tested with `node --test`), wired into `components/Stage.vue` and the root `components/VideoPlayer.vue`, proven end to end by a new Playwright venue suite (`packages/stage/scripts/venue.mjs`) that holds one scenario per past failure. Cross-window state goes over BroadcastChannel with localStorage as fallback, as `sound-level.js` already does.

**Tech Stack:** Vue 3 / Slidev addons, three.js ^0.185.1, Web Audio, node:test, Playwright (Chromium; WebKit in its own CI job), ffmpeg, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-02-engine-v1-design.md` (§6.3 sound, §6.4 modes, §6.5 check, §6.11 tests, §6.12–6.13 order and calls). Plans 2 (one renderer, show clock, elements) and 3 (transitions, scale, recording, MasterTalk, v1.0.0) follow.

## Global Constraints

- Work in the worktree `slidev-videos/.claude/worktrees/engine-v1` on branch `design/engine-v1` (rename to `feat/engine-v1` at Task 1). Never switch branches in the main checkout.
- Heavy renders (smokes, Playwright suites, ffmpeg) run as `flock /tmp/slidev-stage-shots.lock <cmd>`.
- PATH: `~/micromamba/envs/outreach_talks/bin` first (node, pnpm, ffmpeg).
- Nothing in outreach_talks changes in this plan; no talk is re-pinned.
- No slide advances without a press, in any mode (lint ADVANCE rule; spec anti-goal).
- No fallback is a bare still where a plate exists: plate first, then the living still (v0.8.2 rule).
- Every browser storage access is in try/catch; the deck works with storage blocked.
- Master sound: `+`/`=` up, `-`/`_` down, 10 % steps, range 0–200 %, above 100 % only the music gets louder (a `<video>` caps at 1); `0` toggles mute. Badge shows for 1.4 s, bottom-right, in every window.
- Mode keys: `R` toggles `recorded` for the rest of the talk, `L` returns to `live`; `Shift+C` (or `?check`) opens the check (plain `c` stays the stage's rebuild key); `Esc` or any slide key closes it.
- Stall: rAF gap > 1000 ms while visible and the world not paused, or a blank canvas read-back → reason `stall`.
- Slow plate hand-over: the slide's plate within 3 s of the slow condition (spec §6.11.2).
- Versions: every package and pyproject move together (`tests/test_versions.py`); this plan ends at `1.0.0-rc.1`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; no model names elsewhere.

## Review Focus

1. HDMI plugged in after the deck opened, in a browser without `AudioContext.setSinkId` → the effects context is closed and made again on the next press, and the music (a plain `<audio>`) keeps playing on the new output. Test in Task 4.
2. Focus inside a clip's native controls or on a `<video>` when `+`/`-`/`0` is pressed → the master control still acts once, and the clip's own volume handler does not act a second time. Test in Task 3.
3. Keys pressed in the presenter window (`+`, `0`, `R`, `L`, `Shift+C`) → they act in the audience window too; the mode and level read the same in both. Tests in Tasks 3, 7, 8.
4. A deck with no recorded plates → the check never recommends `recorded`; it recommends `light`, and `R` shows a badge "no recordings" instead of switching. Tests in Tasks 7, 8.
5. A hidden tab, a laptop waking from sleep, or a world paused under a covering clip → none of them is a stall; only a visible, running world that stops drawing is. Test in Task 5.

---

### Task 1: CI green and the Tokyo soundtrack fixes merged

**Files:**
- Modify: `.github/workflows/ci.yml` (stage job: install ffmpeg before `pnpm stage:smoke`)
- Merge: `origin/feat/tokyo-toolkit` (a37c453) into this branch
- Modify: `packages/stage/README.md` (nothing beyond what the merge brings)

**Interfaces:**
- Produces: a branch `feat/engine-v1` whose four CI jobs pass; `slidev-stage-record --cold all|6,9-10`; the StageSoundtrack fixes (`cancelAndHoldAtTime` during a fade, `start` after a step back via `trackPrev`).

- [ ] **Step 1:** `git branch -m design/engine-v1 feat/engine-v1`; `git merge --no-ff origin/feat/tokyo-toolkit` (resolve README conflicts by keeping both texts; its `docs/superpowers/plans/2026-11-12-tokyo-phase2.md` stays as history).
- [ ] **Step 2:** Run `pnpm install && pnpm stage:test` → all pass (the merge's tests included).
- [ ] **Step 3:** Add to the stage job, before `pnpm stage:smoke`: `- run: sudo apt-get update && sudo apt-get install -y --no-install-recommends ffmpeg   # the smoke makes synthetic plates`.
- [ ] **Step 4:** Run locally `flock /tmp/slidev-stage-shots.lock pnpm stage:build && flock /tmp/slidev-stage-shots.lock pnpm stage:smoke` → ends without `FAIL`.
- [ ] **Step 5:** Commit; push the branch (`git push -u origin feat/engine-v1`; if the push is refused, write the command to the owner and continue locally); `gh run watch` on the branch's CI → python, addon, stage, explain3d all green.

### Task 2: The venue suite: one scenario per past failure

**Files:**
- Create: `packages/stage/scripts/venue.mjs` (Playwright runner, same server/browser helpers as `scripts/smoke.mjs`: `bin/lib/chromium.mjs`)
- Create: `packages/stage/example/venue.md` (a 6-slide deck: 1 cover, 2 world slide with `space:`, 3 slide with `keys` and a clip, 4 world slide with a plate, 5 music slide `<StageSoundtrack>` + clip, 6 end)
- Modify: `packages/stage/package.json` (`"venue": "node scripts/venue.mjs"`, `"build:venue": "slidev build example/venue.md --out dist/venue --base /"`), root `package.json` (`stage:venue`), `.github/workflows/ci.yml` (stage job runs `pnpm stage:venue`)

**Interfaces:**
- Produces: `scenario(name, { todo }, fn)` in `venue.mjs`; a scenario marked `todo` reports `TODO` and does not fail the run; later tasks remove `todo` from their scenario. Exit code 1 on any non-todo failure. `--only <name>` runs one.

Scenarios (exact names; later tasks refer to them):

| name | asserts | todo until |
|---|---|---|
| `no-webgl2-plays-plate` | `?stage-force=no-webgl2` on slide 4 → `html[data-stage-layer=plate]` and the plate `<video>` has `currentTime > 0` within 3 s | — (passes today) |
| `slow-hands-to-plate` | CPU throttled ×20 via CDP `Emulation.setCPUThrottlingRate` on slide 4 → `data-stage-layer=plate` within `graceS + windowS + 3` s | — (passes today) |
| `no-advance-without-press` | on every slide, every mode, 40 s idle → slide number unchanged | — |
| `master-keys-every-slide` | on slides 2, 3, 5: `+` → badge text `Sound 110 %`; the clip's `volume` and the music's `volume` both changed; `0` → both 0, badge `Sound off` | Task 3 |
| `presenter-keys-reach-audience` | two pages (`/#/2` and `/presenter/2`) in one context: `+` and `0` in the presenter → audience media volumes change | Task 3 |
| `music-follows-output` | after playback starts, dispatch `devicechange` on `navigator.mediaDevices` → spy on `AudioContext.prototype.setSinkId` called with `''`, or (with `setSinkId` deleted) the effects context replaced; music element still `!paused` | Task 4 |
| `stall-hands-to-plate` | `?stage-force=stall` on slide 4 → `data-stage-layer=plate` within 3 s, and the world rebuilt one tier lower (`window.__stage.tier` +1) | Task 5 |
| `hidden-is-not-stall` | a second page brought to front for 3 s (the deck's tab hidden), then the deck brought back → `data-stage-layer=world` | Task 5 |
| `pause-holds-music` | on slide 5, `P` pauses the clip → the music element is `paused` too; `P` again → both play | Task 4 |
| `next-clips-preloaded` | on slide 2, requests for slide 3's and slide 5's clips have started (range or full) within 5 s | Task 9 |
| `recorded-key` | `R` → `html[data-stage-mode=recorded]` and slide 4 on its plate; `L` → `live` | Task 7 |
| `check-opens-on-key` | `Shift+C` → `.stage-check` visible with 5 result lines and a recommended mode; `Esc` closes | Task 8 |
| `zip-parity` | the `slidev-videos venue` build opened over `file://` passes `master-keys-every-slide`, `recorded-key`, `check-opens-on-key` | Task 9 |

- [ ] **Step 1:** Write `example/venue.md` and `scripts/venue.mjs` with the table's scenarios; synthetic plates made with ffmpeg as `smoke.mjs` does.
- [ ] **Step 2:** Run `flock /tmp/slidev-stage-shots.lock pnpm stage:build:venue && flock /tmp/slidev-stage-shots.lock pnpm stage:venue` → the three untagged scenarios PASS, the rest TODO, exit 0. If `no-webgl2-plays-plate` or `slow-hands-to-plate` fail, stop and report: the merge broke a v0.8.2/v0.10 fix.
- [ ] **Step 3:** Commit.

### Task 3: One master sound control in the engine

**Files:**
- Create: `packages/stage/stage/master-sound.js`
- Modify: `packages/stage/stage/sound-level.js` (its key handler and presenter-only badge are replaced by master-sound's; `soundLevel`, `onSoundLevel`, `stepLevel`, `musicKeys` stay exported for 0.x callers)
- Modify: `components/VideoPlayer.vue` (root addon: skip its own `+`/`-` when `globalThis[Symbol.for('slidev-stage/master-sound')]` is set)
- Modify: `packages/stage/index.js` or `setup/main` entry (install on import)
- Test: `packages/stage/test/master-sound.test.mjs`; venue scenarios `master-keys-every-slide`, `presenter-keys-reach-audience`

**Interfaces:**
- Consumes: `soundLevel()`, `onSoundLevel(f)`, `stepLevel(v, up)` from `sound-level.js`.
- Produces:
  - `masterKey(e: KeyboardEvent) → 'up' | 'down' | 'mute' | null` (null with meta/ctrl/alt or a text input target)
  - `mediaVolume(base: number, level: number, muted: boolean, kind: 'music' | 'clip') → number` in [0, 1]
  - `installMasterSound({ labels = { level: 'Sound {n} %', off: 'Sound off' } } = {}) → () => void` (uninstall); idempotent; sets `globalThis[Symbol.for('slidev-stage/master-sound')] = { muted(): boolean }`
  - headmatter `stage.sound.labels` passes `labels` (a Lithuanian talk sets `{ level: 'Garsas {n} %', off: 'Garsas išjungtas' }`)

- [ ] **Step 1: Write the failing tests**

```js
test('keys', () => {
  assert.equal(masterKey({ key: '+' }), 'up'); assert.equal(masterKey({ key: '=' }), 'up');
  assert.equal(masterKey({ key: '-' }), 'down'); assert.equal(masterKey({ key: '_' }), 'down');
  assert.equal(masterKey({ key: '0' }), 'mute');
  assert.equal(masterKey({ key: '+', metaKey: true }), null);
  assert.equal(masterKey({ key: '0', target: { tagName: 'INPUT' } }), null);
});
test('a clip caps at full volume, the music goes to 2×', () => {
  assert.equal(mediaVolume(0.8, 1.5, false, 'clip'), 0.8);
  assert.equal(mediaVolume(0.8, 0.5, false, 'clip'), 0.4);
  assert.equal(mediaVolume(0.4, 1.5, false, 'music'), 0.6);
  assert.equal(mediaVolume(0.5, 2, false, 'music'), 1);
  assert.equal(mediaVolume(0.8, 1, true, 'clip'), 0);
});
```
(`music` = `min(1, base × level)`; `clip` = `min(base, base × level)`; muted → 0.)

- [ ] **Step 2:** `cd packages/stage && node --test test/master-sound.test.mjs` → FAIL (module missing).
- [ ] **Step 3:** Implement `master-sound.js`. A window `keydown` listener in the capture phase, added at import, so slide `keys` never see the press first. Apply the volume through an interceptor on `HTMLMediaElement.prototype.volume` (as Licėjus `setup/main.ts` `masterSound()` does: the written volume is kept as `el.__base`, the set value is `mediaVolume(...)`); an element is `music` when `el.dataset.stageMusic` is set (Task 4 sets it), else `clip`. Level changes cross windows through `sound-level.js`'s existing storage path; mute crosses through a BroadcastChannel `slidev-stage:master` message `{ muted }`. Badge in every window.
- [ ] **Step 4:** Unit tests pass; remove `todo` from `master-keys-every-slide` and `presenter-keys-reach-audience`; run `flock … pnpm stage:build:venue && flock … pnpm stage:venue --only master-keys-every-slide` and `--only presenter-keys-reach-audience` → PASS. Add to the first scenario: focus the slide-3 `<video>` element, press `+` once → its volume changed by exactly one step (Review Focus 2).
- [ ] **Step 5:** `pnpm stage:test && pnpm test` (root addon) → pass. Commit.

### Task 4: Music on its own element; effects follow the output

**Files:**
- Modify: `packages/stage/stage/soundtrack.js` (`createMusic`: no `createMediaElementSource`; the track's level is its element's `volume`; fades step the element volume on a 30 ms timer along `equalPower`; `musicClock` keeps reading the AudioContext anchored to `el.currentTime` when a running context exists, else `el.currentTime`; accents unchanged)
- Modify: `packages/stage/stage/sound.js` (`warmAudio` resumes on every `keydown`/`pointerdown`/`touchend` in the capture phase; `followOutput()`)
- Test: `packages/stage/test/soundtrack.test.mjs`, `packages/stage/test/sound.test.mjs` (new); venue `music-follows-output`

**Interfaces:**
- Consumes: Task 3's `data-stage-music` convention.
- Produces:
  - `createMusic(...)` unchanged signature; each track element gets `dataset.stageMusic = '1'`
  - `followOutput({ mediaDevices, contexts, recreate }) → () => void` in `sound.js`: on `devicechange`, for each context call `setSinkId('')` when it is a function, else `recreate(ctx)`; then resume all
  - `effectsContext() → AudioContext | null` (the one context `playCollision`, hum, whoosh, rise and decks' `ctx.audio()` use)
  - the music pauses and resumes with the slide's clip when the presenter pauses it (`P`, the player's pause): `createMusic` listens to the clip's `pause`/`play` while a clip slide is current

- [ ] **Step 1: Write the failing tests**

```js
test('a track never goes through a MediaElementSource', () => {
  const ctx = fakeContext(); const m = createMusic({ context: () => ctx, audio: fakeAudio });
  m.begin('a.mp3', 0.8); assert.equal(ctx.mediaSources, 0); assert.equal(m.tracks()[0].e.dataset.stageMusic, '1');
});
test('a fade moves the element volume and lands on the level', async () => {
  const m = createMusic({ context: () => null, audio: fakeAudio }); const t = m.begin('a.mp3', 0, {});
  m.fadeTo(0.6, 120); await sleep(200); assert.equal(t.e.volume, 0.6);
});
test('device change: setSinkId where it exists, else a new context', () => {
  const md = new EventTarget(); const a = fakeContext({ sink: true }), b = fakeContext({ sink: false }); const made = [];
  followOutput({ mediaDevices: md, contexts: () => [a, b], recreate: (c) => made.push(c) });
  md.dispatchEvent(new Event('devicechange'));
  assert.deepEqual(a.sinks, ['']); assert.deepEqual(made, [b]);
});
```

- [ ] **Step 2:** `node --test test/soundtrack.test.mjs test/sound.test.mjs` → the three FAIL.
- [ ] **Step 3:** Implement as in Files. `recreate(ctx)` closes the context and drops it, so the next press's `warmAudio()` makes a new one on the current default output.
- [ ] **Step 4:** All stage unit tests pass (existing soundtrack tests adjusted only where they asserted the MediaElementSource graph); remove `todo` from `music-follows-output` and `pause-holds-music` (run it too → PASS); run it → PASS; also run it with `delete AudioContext.prototype.setSinkId` in an init script → PASS (Review Focus 1).
- [ ] **Step 5:** Commit.

### Task 5: Stall: a world that stops drawing goes to its plate

**Files:**
- Create: `packages/stage/stage/stall.js`
- Modify: `packages/stage/stage/diagnose.js` (`FALLBACK_REASONS` gains `'stall'`; `stageOverrides` accepts `stage-force=stall`), `packages/stage/stage/fallback.js` (`PLATE_REASONS` gains `'stall'`), `packages/stage/stage/space.js` (expose `lastFrameAt()` and `readBlank()`), `components/Stage.vue` (wire: a stall is handled like `onSlow`: the slide to its plate, the world rebuilt one tier lower; at `MAX_TIER` the `stall` fallback)
- Test: `packages/stage/test/stall.test.mjs`; venue `stall-hands-to-plate`, `hidden-is-not-stall`

**Interfaces:**
- Produces:
  - `STALL = { gapMs: 1000, everyMs: 500, blankEveryS: 2 }`
  - `createStallGuard(opts?) → { tick(nowMs, { lastFrameMs, visible, paused }) → 'ok' | 'stall', reset(nowMs) }` — called from a `setInterval(everyMs)`, not from rAF
  - `isBlank(pixels: Uint8Array, expectDrawn: boolean) → boolean` — all sampled pixels alpha 0 or all exactly 255,255,255 (white) while the world is expected to draw
  - `space.readBlank() → Uint8Array` (5 sample points read with `readPixels` right after the composer renders, at most every `blankEveryS`)
  - `?stage-force=stall`: the world boots, then its rAF loop is held for 1.5 s

- [ ] **Step 1: Write the failing tests**

```js
test('a running, visible world without a frame for over 1 s stalls', () => {
  const g = createStallGuard(); g.reset(0);
  assert.equal(g.tick(900, { lastFrameMs: 0, visible: true, paused: false }), 'ok');
  assert.equal(g.tick(1100, { lastFrameMs: 0, visible: true, paused: false }), 'stall');
});
test('hidden, paused or a wake from sleep is not a stall', () => {
  const g = createStallGuard(); g.reset(0);
  assert.equal(g.tick(5000, { lastFrameMs: 0, visible: false, paused: false }), 'ok');
  assert.equal(g.tick(9000, { lastFrameMs: 0, visible: true, paused: true }), 'ok');
  // first tick after becoming visible restarts the clock
  assert.equal(g.tick(9500, { lastFrameMs: 0, visible: true, paused: false }), 'ok');
});
test('white or transparent samples are blank; a drawn world is not', () => {
  assert.equal(isBlank(new Uint8Array(20).fill(255), true), true);
  assert.equal(isBlank(new Uint8Array(20), true), true);
  assert.equal(isBlank(Uint8Array.from({ length: 20 }, (_, i) => (i % 4 === 3 ? 255 : 12)), true), false);
  assert.equal(isBlank(new Uint8Array(20), false), false);
});
test('stall is a plate reason and a forceable one', () => {
  assert.ok(FALLBACK_REASONS.includes('stall')); assert.ok(PLATE_REASONS.includes('stall'));
  assert.equal(stageOverrides({ search: '?stage-force=stall', hash: '' }).force, 'stall');
});
```

- [ ] **Step 2:** `node --test test/stall.test.mjs` → FAIL.
- [ ] **Step 3:** Implement; the guard's "restart after not visible/paused" is: any tick where `!visible || paused` sets the clock's start to `nowMs`, and a stall needs `nowMs - max(start, lastFrameMs) > gapMs`.
- [ ] **Step 4:** Unit tests pass; remove `todo` from the two venue scenarios; run them → PASS. `pnpm stage:test` → pass.
- [ ] **Step 5:** Commit.

### Task 6: Heat: a laptop slowing over minutes steps down before it fails

**Files:**
- Create: `packages/stage/stage/heat.js`
- Modify: `components/Stage.vue` (feed frame times; on `hot`: first a rebuild one tier lower; a second `hot` sets the mode to `recorded` through Task 7's store)
- Test: `packages/stage/test/heat.test.mjs`

**Interfaces:**
- Produces:
  - `HEAT = { baselineS: 120, windowS: 60, ratio: 1.6, floorMs: 20 }`
  - `createHeatMeter(opts?) → { feed(frameMs, nowS) → 'ok' | 'hot', reset(nowS) }` — baseline = median frame time over the first `baselineS` of running world after load or reset (gaps > 1000 ms skipped); hot when the median of the last `windowS` ≥ `ratio × baseline` and ≥ `floorMs`; says `hot` once per reset

- [ ] **Step 1: Write the failing tests**

```js
test('steady 60 fps for 90 minutes is never hot', () => { assert.equal(feedRun(createHeatMeter(), [[16.7, 5400]]), 'ok'); });
test('16 → 30 ms over twenty minutes is hot', () => { assert.equal(feedRun(createHeatMeter(), [[16, 300], [30, 120]]), 'hot'); });
test('a rise that stays under the floor is not hot', () => { assert.equal(feedRun(createHeatMeter(), [[8, 300], [14, 120]]), 'ok'); });
test('gaps do not count', () => { assert.equal(feedRun(createHeatMeter(), [[16, 300], [5000, 1], [16, 120]]), 'ok'); });
```
(`feedRun(meter, [[ms, seconds], …])` feeds frames of `ms` for `seconds` in order and returns the last non-ok answer or `'ok'`.)

- [ ] **Step 2:** `node --test test/heat.test.mjs` → FAIL.
- [ ] **Step 3:** Implement; wire in Stage.vue next to the watchdog (audience window only, off under the recorder as the watchdog is).
- [ ] **Step 4:** Tests pass; `pnpm stage:test` pass.
- [ ] **Step 5:** Commit.

### Task 7: Modes and the R / L keys

**Files:**
- Create: `packages/stage/stage/modes.js`
- Modify: `components/Stage.vue` (the layer reads the mode; `html[data-stage-mode]`; presenter badge), `packages/stage/stage/recorded.js` (`layerNow` takes `mode`), root `components/VideoDust.vue` (no dust transition under `data-stage-mode=light`: a fade instead)
- Test: `packages/stage/test/modes.test.mjs`; venue `recorded-key`

**Interfaces:**
- Consumes: `layerNow({ base, slide, recorded, slowSlide, plateMissing, plates })` in `recorded.js`.
- Produces:
  - `MODES = ['live', 'recorded', 'light', 'print']`
  - `modeLayer({ mode, base, hasPlate }) → 'world' | 'world-floor' | 'plate' | 'living' | 'still'`: `live` → `base`; `recorded` → `hasPlate ? 'plate' : 'world-floor'`; `light` → `hasPlate ? 'plate' : 'living'`; `print` → `'still'`; a `base` other than `world` (a fallback) always wins over `live`/`recorded`
  - `createModeStore({ channel = 'slidev-stage:mode', storage = globalThis.localStorage }) → { get(): Mode, set(m: Mode, why: 'key' | 'check' | 'heat'), on(f): () => void }` — BroadcastChannel across windows, localStorage key `slidev-stage:mode` as fallback, every access in try/catch, starts at `live`
  - `layerNow({ …, mode })` returns `modeLayer(...)` when no slide-level reason applies
  - `light` also sets `stage-post` off and caps the world at 30 fps through a new `space.setMaxFps(fps: number | null)` (null: no cap; frames are skipped in the rAF loop, the clock still steps by wall time)
  - key `R`: `set(get() === 'recorded' ? 'live' : 'recorded', 'key')`; when the deck has no plates at all: no switch, badge `No recordings in this deck` (Review Focus 4); key `L`: `set('live', 'key')`

- [ ] **Step 1: Write the failing tests**

```js
test('modeLayer table', () => {
  assert.equal(modeLayer({ mode: 'live', base: 'world', hasPlate: true }), 'world');
  assert.equal(modeLayer({ mode: 'recorded', base: 'world', hasPlate: true }), 'plate');
  assert.equal(modeLayer({ mode: 'recorded', base: 'world', hasPlate: false }), 'world-floor');
  assert.equal(modeLayer({ mode: 'light', base: 'world', hasPlate: false }), 'living');
  assert.equal(modeLayer({ mode: 'print', base: 'world', hasPlate: true }), 'still');
  assert.equal(modeLayer({ mode: 'live', base: 'plate', hasPlate: true }), 'plate');
});
test('the store survives blocked storage and crosses windows', async () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const a = createModeStore({ storage: blocked }), b = createModeStore({ storage: blocked });
  a.set('recorded', 'key'); await sleep(20); assert.equal(b.get(), 'recorded');
});
```

- [ ] **Step 2:** `node --test test/modes.test.mjs` → FAIL.
- [ ] **Step 3:** Implement and wire.
- [ ] **Step 4:** Tests pass; remove `todo` from `recorded-key`, and extend it: `R` pressed in the presenter page → the audience page reads `recorded` (Review Focus 3); a copy of the venue deck with its plates removed → `R` leaves `live` and shows the badge. Run → PASS. `pnpm stage:test && pnpm test` pass.
- [ ] **Step 5:** Commit.

### Task 8: The check (Shift+C)

**Files:**
- Create: `packages/stage/stage/check-run.js` (pure scoring and the strings), `packages/stage/components/StageCheck.vue` (the overlay and the measurements)
- Modify: `components/Stage.vue` (mount StageCheck; key `Shift+C` (`e.key === 'C'` with shiftKey), `?check`), `packages/stage/stage/types.js` (`OPTION_KEYS` gains `check`)
- Test: `packages/stage/test/check-run.test.mjs`; venue `check-opens-on-key`

**Interfaces:**
- Consumes: `probeGL()`, `deviceInfo()` (diagnose.js), the mode store (Task 7), `effectsContext()` (Task 4), the plates chain (`plateUrls`).
- Produces:
  - headmatter `stage.check: { slide: <number>, lang: 'en' | 'lt' }` (`slide`: the heaviest scene; default: the slide with the largest declared grain count in `space.json`, else 1)
  - `scoreCheck({ gl, frames: number[], tone: 'heard' | 'not-heard' | 'skipped', clips: { bytesPerS: number | null, local: boolean }, screen: { width, height, hz }, hasPlates: boolean }) → { lines: Array<{ key: 'gpu' | 'speed' | 'sound' | 'clips' | 'screen', status: 'ok' | 'weak' | 'failed', text: string }>, recommend: 'live' | 'recorded' | 'light', tier: 0 | 1 | 2 | 3 }`
  - thresholds: median frame ≤ 20 ms → `live` at the probed tier; ≤ 40 ms → `live`, tier + 1; > 40 ms or no WebGL2 → `recorded` if `hasPlates`, else `light`; clips < 1.5 MB/s on the web → `clips` weak with text recommending the zip; `tone: 'not-heard'` → `sound` failed with text naming the output and "check the sound output, then press C again"
  - `STRINGS = { en: {…}, lt: {…} }` (all user-facing text; the Lithuanian set follows the outreach_talks `lt-copy` skill's glossary)
  - Window protocol: BroadcastChannel `slidev-stage:check`, messages `{ type: 'run' }` (presenter → audience), `{ type: 'result', result }` (audience → all); the audience window measures and plays the tone

The run, in order (about 20 s): probe GL; fly to `check.slide`'s pose under the overlay and record frame times for 5 s, then fly back; play a 1 s 440 Hz tone at −18 dBFS through `effectsContext()` and show the output's label (`enumerateDevices` audiooutput label, else "system default") with keys `Y` heard / `N` not heard; time a 2 MB range fetch of the next clip URL (web) or note "local files" (`file://`); read screen size and refresh (two rAF intervals). Then show the lines and `Enter` accept / `1` live / `2` recorded / `3` light; the choice goes to the mode store with `why: 'check'`.

- [ ] **Step 1: Write the failing tests**

```js
test('a fast GPU on the web: live, tier as probed', () => {
  const r = scoreCheck({ gl: { webgl2: true, tier: 1 }, frames: Array(300).fill(14), tone: 'heard', clips: { bytesPerS: 8e6, local: false }, screen: { width: 1920, height: 1080, hz: 60 }, hasPlates: true });
  assert.equal(r.recommend, 'live'); assert.equal(r.tier, 1); assert.ok(r.lines.every((l) => l.status === 'ok'));
});
test('a slow GPU with plates: recorded; without plates: light', () => {
  const base = { gl: { webgl2: true, tier: 0 }, frames: Array(300).fill(60), tone: 'heard', clips: { bytesPerS: null, local: true }, screen: { width: 1920, height: 1080, hz: 60 } };
  assert.equal(scoreCheck({ ...base, hasPlates: true }).recommend, 'recorded');
  assert.equal(scoreCheck({ ...base, hasPlates: false }).recommend, 'light');
});
test('no WebGL2 never recommends live', () => {
  assert.notEqual(scoreCheck({ gl: { webgl2: false }, frames: [], tone: 'skipped', clips: { bytesPerS: null, local: true }, screen: { width: 1366, height: 768, hz: 60 }, hasPlates: true }).recommend, 'live');
});
test('the tone not heard fails the sound line', () => {
  const r = scoreCheck({ gl: { webgl2: true, tier: 0 }, frames: Array(300).fill(14), tone: 'not-heard', clips: { bytesPerS: 8e6, local: false }, screen: { width: 1920, height: 1080, hz: 60 }, hasPlates: true });
  assert.equal(r.lines.find((l) => l.key === 'sound').status, 'failed');
});
test('every string exists in both languages', () => { assert.deepEqual(Object.keys(STRINGS.lt).sort(), Object.keys(STRINGS.en).sort()); });
```

- [ ] **Step 2:** `node --test test/check-run.test.mjs` → FAIL.
- [ ] **Step 3:** Implement `check-run.js`, then `StageCheck.vue` (the overlay: dark panel, one line per check with ok/weak/failed, the recommendation, the keys; no text on the projector beyond that).
- [ ] **Step 4:** Unit tests pass; remove `todo` from `check-opens-on-key` and extend it: with `?stage-force=no-webgl2` the recommendation is `recorded`; `Shift+C` in the presenter page → the overlay in both pages and the tone in the audience page (spy on `OscillatorNode.start`). Run → PASS.
- [ ] **Step 5:** Commit.

### Task 9: The zip, WebKit, and the presenter's card

**Files:**
- Modify: `packages/stage/scripts/venue.mjs` (`zip-parity`: build the venue deck with `slidev-videos venue`, unzip to a temp dir, run the listed scenarios over `file://`), `.github/workflows/ci.yml` (new job `webkit`: installs Playwright WebKit and runs `pnpm stage:venue --browser webkit --only master-keys-every-slide --only check-opens-on-key --only recorded-key`; `continue-on-error: false`)
- Modify: `packages/stage/README.md` (a "At the venue" section: the keys card below, and the order: connect HDMI and set the output first, open the deck in Chrome or Edge, press `Shift+C`)

The card (exact text):

```
At the venue
Shift+C  check this machine (3D speed, a test tone, the clips) and pick a mode
R        recorded mode for the rest of the talk (L: back to live)
+ -      volume of music and clips together · 0 silence / sound back
V        clip controls on demand · [ ] back / forward 5 s
F        fullscreen
```

- [ ] **Step 1:** Add `zip-parity` and the WebKit job. In root `components/VideoPlayer.vue`, preload the clips of the next two slides once the current slide's clip has loaded (`<link rel=preload as=video>` for the web, nothing for `file://`); remove `todo` from `next-clips-preloaded`.
- [ ] **Step 2:** Run `flock … pnpm stage:venue --only zip-parity` → PASS (remove its `todo`); run the WebKit subset locally if WebKit is installed, else note it for CI.
- [ ] **Step 3:** README section. Commit, push, `gh run watch` → all jobs green, including `webkit`.

### Task 9b: Clip controls on demand (owner, 3 Dec 2026)

The owner: "I need a feature to call up video controls (in case I need to rewind, but only on demand)". The native bar today shows only while the pointer is over the clip's bottom edge, which doesn't work from the presenter window or a clicker.

**Files:**
- Create: `packages/stage/stage/clip-keys.js`
- Modify: root `components/VideoPlayer.vue` (expose the current slide's clip to clip-keys; `showControls` also true while `clipKeysShown()`), `packages/stage/setup/main.ts` (install), `packages/stage/README.md` (keys card)
- Test: `packages/stage/test/clip-keys.test.mjs`; venue scenario `clip-controls-on-demand` (new)

**Interfaces:**
- Produces:
  - `clipKey(e: KeyboardEvent) → 'toggle' | 'back' | 'forward' | null`: `v`/`V` toggle, `[` back, `]` forward; null with meta/ctrl/alt or a text-input target
  - `CLIP_STEP_S = 5`
  - `seekBy(current: number, duration: number, delta: number) → number` clamped to `[0, duration - 0.05]`
  - `installClipKeys() → () => void`: capture-phase window keydown (like master-sound); acts on the current slide's playing or paused clip only; `toggle` shows/hides the native control bar until the next toggle or a slide change; `back`/`forward` seek by `CLIP_STEP_S` and keep the play state; presses in the presenter window reach the audience window over BroadcastChannel `slidev-stage:clip` (`{ type: 'toggle' | 'seek', delta }`); a slide without a clip ignores the keys (no badge, no error)
  - Arrow keys and space keep navigating; nothing here advances or goes back a slide

- [ ] **Step 1: Write the failing tests**

```js
test('keys', () => {
  assert.equal(clipKey({ key: 'v' }), 'toggle'); assert.equal(clipKey({ key: 'V' }), 'toggle');
  assert.equal(clipKey({ key: '[' }), 'back'); assert.equal(clipKey({ key: ']' }), 'forward');
  assert.equal(clipKey({ key: 'v', ctrlKey: true }), null); assert.equal(clipKey({ key: 'ArrowLeft' }), null);
});
test('seeks clamp to the clip', () => {
  assert.equal(seekBy(3, 20, -5), 0); assert.equal(seekBy(10, 20, 5), 15); assert.equal(seekBy(18, 20, 5), 19.95);
});
```

- [ ] **Step 2:** `node --test test/clip-keys.test.mjs` → FAIL.
- [ ] **Step 3:** Implement and wire.
- [ ] **Step 4:** Venue scenario `clip-controls-on-demand` on slide 3: `V` → the `<video>` has `controls`; `]` → `currentTime` +5 s (±0.3); `[` → back; `V` → no `controls`; the slide number never changed; the same `V` and `[` from the presenter page act on the audience page's clip; on slide 2 (no clip) `V` does nothing. Run → PASS. `pnpm stage:test && pnpm test` pass.
- [ ] **Step 5:** Add to the README keys card: `V        clip controls (rewind); [ ] back / forward 5 s`. Commit, push, CI green.

### Task 10: rc.1

**Files:**
- Modify: every `package.json` version, `pyproject.toml`, README install lines (to `1.0.0-rc.1`, as `tests/test_versions.py` requires), `CHANGELOG.md` (an rc.1 entry: what changed for a deck, in plain lines; the keys card)

- [ ] **Step 1:** Bump; `python -m pytest tests -q` → pass (versions agree).
- [ ] **Step 2:** `pnpm test:all` and `flock … pnpm stage:venue` → all pass, no TODO left except those owned by plans 2–3 (none in this suite).
- [ ] **Step 3:** Commit; push `feat/engine-v1`; CI green.
- [ ] **Step 4:** Tag `v1.0.0-rc.1` on the branch head and push the tag. If the classifier refuses the push or the tag, write the exact commands to `$OUTREACH_STATE/owner-commands.md` and tell the owner; do not route around it.
- [ ] **Step 5:** Tell the owner: rc.1 exists, what it gives a talk, and the one hardware check to do on the Mac (HDMI in after opening, `Shift+C`, `+`/`-`/`0`, `R`).
