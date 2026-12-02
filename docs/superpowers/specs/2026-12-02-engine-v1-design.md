# Engine v1: one engine for the talks, with fallbacks that survive the venue

Date: 2026-12-02. Status: draft for the owner's approval.
Repo: slidev-videos (this file), talks in outreach_talks. Both repos are public:
no private context in here.

## 1. Why

Four talks in six weeks lost quality at the venue, not in the content:

| Talk | Date | Machine | What happened | Cause |
|---|---|---|---|---|
| OpenData | 21 Oct | venue Windows PC | stills instead of the world; clips "clicked themselves on" | no WebGL2; `advance-on-end` |
| Užsikrauk karjerai | 26 Oct | MacBook M2, venue zip, Chrome | choppy sound, then slide 16 white; the crash finale, the music accent and a steady point cloud all missed | ~1.1M grains at tier 0; a GPU-process crash sends no context-lost; accent on world time; builder state not cleared on stop |
| Licėjus | 2 Dec | MacBook, venue zip, HDMI | music silent, `+`/`-` dead, only clip sound | Web Audio context stuck on the output current before HDMI; every slide had `keys`, so the volume keys never reached the clips |
| LDFK | 2 Dec | the room's HDMI dead | shared through Teams: laggy video, echo | venue; the owner's verdict: "I should have shared the web version from a windows laptop" |

Innoday (23 Oct, "went great") worked because the heaviest slide was a recorded clip and one
clock (the music) drove the close.

At the same time the toolkit has drifted: talks pin v0.3.3 … v0.11.0, the newest release is
v0.12.1, `feat/tokyo-toolkit` is unmerged, CI has been red on every push since 9 Oct (the stage
job lacks ffmpeg), and the pieces the owner wants to reuse live as copies inside talks
(`Dalitz3D.vue` ×3, `grains.js` in four lineages, Licėjus's `setup/` a copy of Tokyo's).

## 2. What the owner asked for (2 Dec 2026)

- "don't touch any of the current talks but have a good modern toolkit prepared for the upcoming
  ones".
- Fallbacks, "most importantly": "both options, to test and to automatically work" — a check
  before the talk and automatic switching during it.
- Plan B at a venue is the venue's own Windows PC opening the web version.
- Reusable elements for new talks: the LHCb geometry finale (LHCb → FCC), the data-taking sketch
  with the Pc spectrum, the Dalitz plot, "maybe some more"; "easy to edit, rerecord and so on".
- Transitions looked at and improved; other improvements from the history.
- Approach C (one engine), done as a merge that keeps what was learned.
- MasterTalk becomes a ~1.5 h seminar (zoom out to the edge of the universe, then a gradual
  introduction to CERN, particle physics, knowledge transfer) and is "a test bench for the engine".

## 3. Goals, non-goals, anti-goals

Goals
1. One engine package: one renderer, one show clock, one sound path, one fallback chain.
2. A deck that runs on an unknown Windows laptop, on the owner's Mac (web and zip) and over a
   screen share, with the same behaviour everywhere.
3. A pre-talk check screen and automatic fallback during the talk, with a manual override key.
4. A library of reusable elements, each with its recorded fallback and a one-command re-record.
5. Every past failure is an automated test; CI green.
6. MasterTalk (90 min) runs end to end on the engine on the Mac, a Windows laptop and the zip.

Non-goals
- Changing, re-pinning or re-recording any existing talk or the lectures. Their tags stay.
- The data-series kit (`kit/data-series`, Data1–5): parked for Scienced by the owner.
- MasterTalk's content: it gets its own brainstorm after this design.
- Speaker notes (owner, 24 Oct: none).

Anti-goals (a failure even if it "works")
- Anything that advances a slide without a press.
- A still image as the only fallback when the world can't run (OpenData).
- A fix that lives in one talk's `setup/` instead of the engine (Licėjus's sound fix).
- A rewrite that drops a hard-won fix: plates, the watchdog, no-advance-on-end, music-as-clock,
  `ClipLoop`'s seamless hand-over, the recorder's fake clock.

## 4. Constraints

- Slidev decks, three.js (currently ^0.185.1), Vue; Playwright + Chromium for shots and recording;
  ffmpeg; the Python `slidev-videos` CLI (stdlib only) for clips, venue zip, pptx.
- Venue PCs: Chrome or Edge on Windows, often weak integrated GPUs, maybe no WebGL2, maybe slow
  internet. The Mac: M2, Chrome (Safari possible by accident).
- Video policy: 1080p H.264 web tier, −16 LUFS (Yaga froze on 4K HEVC).
- Talks pin one repo tag; each package keeps its own semver (`test_versions.py`).
- Heavy renders on the workstation go through `flock /tmp/slidev-stage-shots.lock`.
- The owner reviews visually; he doesn't read code.

## 5. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Keep the stage, add an elements library and the check to it | quickest; keeps two engines (stage, explain3d) and the root VideoPlayer's own GL context and clock |
| B | Elements in outreach_talks `components/`, toolkit for the runtime only | easiest editing; nothing pinned, so an edit for one talk changes another |
| **C** | **One engine: stage + explain3d + VideoPlayer merged, rebuilt as a merge** | **most consistent; biggest job; risk of losing fixes, handled by tests-first** |

Picked: C, as a merge (owner, 2 Dec). The data-series kit joins later.

## 6. Design

### 6.1 Package

- `packages/stage` becomes **`slidev-addon-stage` 1.0.0** (repo tag `v1.0.0`). It takes in:
  the root addon's `VideoPlayer`, `VideoDust`, `StagePhoto` and the venue `file://` shim; the
  explain3d engine (`scene`, `svg`, `motion`, `sync`, `paint`) as a module; the elements (6.6).
- The root `slidev-addon-videos` and `slidev-addon-explain3d` stay at their last 0.x versions for
  the old talks and the lectures; v1 doesn't remove their code from history.
- The Python CLI keeps its job (clips, publish, venue, pptx, preflight) and gains `record`
  (6.7), so the talks repo's `talk record` becomes a thin call.
- A new talk is scaffolded from a template inside the toolkit (`example-v1/`), which `talk new`
  copies. During a build the talk links the toolkit worktree (`link:`), so edits show at once;
  before a deploy it pins a tag.

### 6.2 One renderer

- One WebGL2 context per page, owned by the engine. Elements register scenes or layers on it
  (the existing `registerBuilder` API, extended with `layer` for screen-space overlays). No
  element creates its own `WebGLRenderer` (today: `Dalitz3D`, `QuarkRecipes`, `VideoDust` gl.js,
  `hero/sim.js`).
- The explain3d SVG path stays for print/PDF and for the `light` mode (6.4); in the live mode
  explainers can draw through the shared renderer.
- Contract every builder must meet (tested): `stop()` clears its event state (the Karjera
  blinking), `dispose()` frees GPU memory, a declared grain cost the budget can sum.

### 6.3 One show clock

- Each slide has one clock source: `music` (an `<audio>` element), `clip` (the slide's video),
  or `wall`. World time, camera, fades, accents (`bang`, cues), step timers and clip
  playbackRate slaving all read it. Accents are scheduled on that clock, never on rAF or world
  time (the Karjera miss).
- The music is a plain `<audio>` element (Licėjus's fix), so it follows the system output as clips
  do. Effects (collision sounds, heartbeat, ticks) go through one AudioContext that is resumed on
  every press and moved with `setSinkId` on `devicechange` where supported.
- One master sound control in the engine: `+`/`-` (10 % steps, 0–200 %, above 100 % only the
  music), `0` mute; a short badge on the presenting screen. The engine's key handler runs before
  slide `keys`, so no slide can swallow it (the Licejus `+`/`-` bug). `P`/pause pauses clip and
  music together (Innoday's open issue).

### 6.4 Modes and the fallback chain

Modes (one name each, shown in the check and in a corner badge in presenter view):
- `live`: the world runs at the tier the check picked.
- `recorded`: every heavy slide plays its plate (recorded per-slide video), the rest live at a
  floor tier.
- `light`: for screen sharing and very weak PCs: plates, no grain/noise post-processing (it
  compresses badly over Teams), no dust transitions, 30 fps; living stills where no plate exists.
- `print`: stills and SVG, for PDF/PPTX.

Automatic switching during the talk (extends today's `fallback.js` + `watchdog.js`):
- Existing reasons stay (`no-webgl2`, `no-float-target`, `context-lost`, `plugin`, `data`,
  `init`, `slow`, `reduced-motion`).
- New `stall`: rAF gap > 1 s or the canvas reads back blank after a frame (the white slide 16)
  → the current slide's plate, and the world rebuilds one tier lower in the background.
- New `heat`: a sustained frame-time rise over minutes (thermal throttling on a 90 min talk) →
  lower tier first, then `recorded` for heavy slides.
- Output change (`devicechange`) → sound re-routed, a badge says which output.
- Slow network → clips preload from the next two slides; the zip plays local first.
- A key (`R`) toggles `recorded` for the rest of the talk; `L` returns to `live`.
- Rule kept from v0.8.2: no fallback is a bare still; plates first, then the living still.

### 6.5 The check screen

- Opens before slide 1 when the deck loads (also `?check`, and a key from anywhere). Any slide key
  skips it and starts on the automatic choice.
- Runs, in about 20 s: WebGL2/feature probe; a 5 s render of the deck's heaviest scene with frame
  times; a test tone through the current output, with the device name where the browser gives
  it and a "heard it?" key; a timed fetch of the next clips (web) or a file read (zip); screen
  size and refresh.
- Shows a result per line (ok / weak / failed) and a recommended mode. The presenter accepts or
  picks another; the choice lasts for the session (sessionStorage, with try/catch).
- Text is short and in the talk's language.

### 6.6 Elements

An element is a folder in `packages/stage/elements/<name>/`:
`index.js` (builders/components it registers), `data/`, `fallback.json` (how its plate is
recorded: pose, duration, fps, sound), `still.jpg` (made by the recorder, not by hand), a test,
and a `README.md` with a working example slide. A talk uses one with one frontmatter line or
component; a talk that needs a variant copies the folder into its own `setup/` ("eject").

First set (owner's list first):
1. `finale-lhcb-fcc`: LHCb geometry → LHC ring 100 m down → FCC at ~200 m, the collision, a closing
   word in grains. Default is the recorded clip with the mix baked in (Licėjus `close6` is the
   model); live only at tier 0–1 with the 600k budget.
2. `data-taking`: LHCb, a person for scale, a collision, grains arcing into the J/ψp histogram,
   the 2019 fit, three Pc peaks lit (Tokyo `takes/histogram.js`, `jpsip-2019-fit.json` from
   HEPData ins1728691 Table 3). Axis and names drawn by the engine in world space, not HTML over a
   frame (they broke when a pose moved).
3. `dalitz-3d`: the 2019 Dalitz plot as instanced columns, fly-in, fly-over the Pc bands,
   draw-back with ticks; on the shared renderer; `dalitz-2019.json` included.
4. Next, from the talks: `collision` (lhc-opening), `lhcb-detector` (plugins/lhcb, Run 3 geometry),
   `collab-globe`, `pentaquark` and `interiors`, `quark-recipes`, `takeover` (a clip's last frame
   becomes grains), `funnel`, `lis-flag`. The best version of each, taken from the talk that did
   most with it (the survey of 2 Dec lists the lineages).
5. New for MasterTalk: `scale-zoom` (6.9).

### 6.7 Recording

- `slidev-videos record` (moved from talk.py into the toolkit, same fake clock and encoders):
  `record <talk> [--slides 6,9-10] [--plates] [--element NAME] [--cold]`. It records with each
  slide started cold, so a take doesn't carry the previous slide's effects.
- Output names carry a content hash, so a re-cut never plays the browser's cached old cut (Tokyo's
  "not timed" hit).
- A `plates.json` per talk lists every plate with its source fingerprint; `check` flags a plate
  older than its slide.
- Re-recording one element in one talk is one command.

### 6.8 Transitions

Made engine primitives from the talk helpers that worked, with their lessons:
- `handoff`: a clip's last frame to the live world at the matching camera pose (from
  `ClipLoop`/`AtClipEnd`/`EndDrift`/takeover), no pixelation, automatic (Licėjus, slide 3).
- `loop`: a loop cut to begin on the frame after the clip's last (`ClipLoop`, Tokyo's
  `loopAfter`).
- `at-end`: content appears a set time before a clip ends (`AtClipEnd`).
- `zoom`/`pan` on a photo or frame starting at the photo's own crop (Licėjus "photo jumps").
- `fade` and `dust` stay; `cut` on a clip announces cover too (Innoday).
- Timed segments inside one press stay as one clip (`ClipSteps` failed on the owner's browser).
- Each transition has a test that the first and last frames match within a tolerance.

### 6.9 Across scales (for MasterTalk)

- A `scale` axis: the camera's distance is logarithmic, from about 10⁻¹⁵ m to 10²⁶ m, with a
  floating origin so precision holds at every scale.
- Per-scale layers (grains, photos, clips) fade in by the camera's scale; real imagery where it
  exists (the owner's SpaceEngine edits, as in Innoday/Karjera/Licėjus), grains in between.
- Optional "a tick per power of ten" on the show clock (`docs/spectacle.md` idea).
- Recordable like any slide, so `recorded` mode has it.

### 6.10 Power for 90 minutes

- Render on demand: a world at rest renders nothing new; a cap of 30 fps when only slow drift is
  moving; full rate only during motion.
- The tier is chosen by the check's measurement, not only by GPU name.
- Grain budget enforced at run time (not only a check warning): over-budget builders are reduced.
- A soak test runs the whole deck for 90 min (sped up where the clock allows) and fails on a rising
  frame-time or memory trend.

### 6.11 Tests (failures first)

Written before any code moves, red on the current engine where it has the bug:
1. No WebGL2 → plates, never a bare still (OpenData).
2. Slow GPU (CPU throttle / SwiftShader) → the slide's plate within 3 s.
3. rAF stall / blank canvas → plate, then recovery (Karjera 16).
4. Builder `stop()` clears event state; the next slide shows steady grains (Karjera blinking).
5. Accent on the show clock within ±40 ms of its mark with a busy main thread (Karjera accent).
6. Output device change → music and effects follow (fake devices) (Licėjus).
7. `+`/`-`/`0` work on every slide, including slides with `keys` (Licėjus).
8. No slide advances without a press, in every mode (OpenData/Innoday).
9. Web, zip (`file://`) and presenter + audience windows behave the same.
10. WebKit smoke (Safari by accident).
11. 90-min soak (6.10).
12. A re-cut clip under the same slide plays the new cut.
- CI: fix the stage job (install ffmpeg) first; all jobs green on every push.
- Hardware acceptance, by the owner: the check + the full MasterTalk on the Mac (web and zip,
  HDMI plugged in after opening) and on a Windows laptop (Chrome/Edge).

### 6.12 Order of work

1. CI green on main; the failure tests written (red where expected).
2. Engine core: one renderer, the show clock, sound path and master control.
3. Modes, automatic switching, the check screen.
4. Elements: the owner's three first, then the rest.
5. Transitions and the scale axis.
6. MasterTalk built on it (after its own brainstorm); soak; hardware acceptance; tag v1.0.0.
`feat/tokyo-toolkit`'s StageSoundtrack fixes and `--cold` are merged in step 2; its phase-2 plan
items are covered by 6.8 and 6.6.

## 7. Left to the builder

Module names and file layout inside `packages/stage`; exact thresholds (stall, heat, budget per
tier) tuned by measurement; how explain3d's motion/sync fold into the engine's; the template's
contents; whether `light` mode skips post-processing entirely or keeps a minimal pass.
