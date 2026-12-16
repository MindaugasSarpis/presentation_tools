# The LPPM harvest: what one talk made and hit, and where each piece goes

LPPM (`talks/2026_12_21_LPPM`, for 21 Dec 2026) was built between 7 and 16 Dec on stage
v1.0.0-rc.7, then rc.8, and the visual library from visuals-v0.3.0 to visuals-v0.8.1. It wrote
three components of its own (`LoopTile`, `SlowDrift`, `RestWorld`) and their helper `motion.js`,
kept seven files from MasterTalk and LDFK (`BlackDip`, `AtClipEnd`, `HexTeam`, `HexTile`,
`team.ts`, `kgrains.js`, `pentaquark.js`), replaced its own 3D forms with eleven object types
from the library, and ran into engine, recorder and tooling problems that each cost a
build-and-look cycle.
This file lists every one, with a disposition:

- **(a) library**: `packages/visuals` (a component, a primitive, a recipe for the scene spec), a visuals tag;
- **(b) engine**: `packages/stage` or the player addon at the repo root; needs a release candidate;
- **(c) talk tools**: outreach_talks `scripts/talk.py`, `talk_lint.py`, the git hooks;
- **(d) tracked**: a task with no code home yet, or a decision for the owner.

Owner roles: **engine**, **library**, **talk-tools**, **design** (new primitives and looks).
Every row names the test that proves it done.

Evidence is read at these revisions; paths below are short:

| short | means |
|---|---|
| `LPPM/` | outreach_talks `origin/main` at ccdbf1c, `talks/2026_12_21_LPPM/` |
| `talk.py` | outreach_talks ccdbf1c, `scripts/talk.py` |
| `stage/` | presentation_tools tag v1.0.0-rc.8 (6bd8ca6), `packages/stage/` |
| `visuals/` | presentation_tools tag visuals-v0.9.0 (3d31359), `packages/visuals/` |
| `CLAUDE.md:N` | `LPPM/CLAUDE.md` line N |

The wiring traps keep the ids the engine spec gives them (W1 to W3,
`docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md` §1). They are placed under (b)
because the check that catches them needs the station positions and the slides' poses, which only
`slidev-stage-check` (`stage/bin/check.mjs`) resolves; `pnpm talk check` already runs it. The spec's
§10 lists them under talk tools: it should follow this file.

## (a) Library

| # | item | what LPPM did (evidence) | root cause | disposition | owner | test |
|---|---|---|---|---|---|---|
| L1 | `<VisualAfterClip>` (exists) | Slide 14: the clip ends on the rings, the live `lhc-fcc-rings` takes over and moves on (`LPPM/deck.md:431`; CLAUDE.md:189-193). It reaches the engine through the stage element's `__space` (`visuals/components/VisualAfterClip.vue:47-52`) and wakes the world by sending the videos addon's `slidev-videos:cover` with `covered: false` (`:58`). No clicks allowed on its slide (`:20-21`). `:origin="[1000, 0, 0]"` repeats the `rings` station's `pos` by hand. | No engine call for "wake the world" or "hand the camera a preset"; the cover event is the only lever. The station is named by coordinates because the component has no station lookup. | Recipe `clip-handoff` (spec §3.8) compiling to this component. Component takes `station="rings"` in place of `origin`. Uses the engine's `space.rest`/`wake` API from E3 once rc.9 has it; keeps the event as fallback for rc.8 pins. Clicks: after the hand-off, a click re-applies the slide pose: E7's pose merge (a slide pose with `keep: handed`) lifts the no-clicks limit. | library | `visuals/test/visuals.test.mjs`: "VisualAfterClip resolves origin from station id" (origin equals the station's pos for `station="rings"`); takeover fidelity suite: "after-clip hand-off": mean absolute luma difference between the clip's last frame and the first live frame under 4 levels, no frame over 33 ms across the hand-off on the GPU runner. |
| L2 | `<VisualPin>` (exists) | "LIS", "LHC", "FCC" and the three project names follow their anchors (`LPPM/deck.md:260-262, 405, 438-439`). Where no frame is drawn the pin stands at a hand-measured `left`/`top` (`left="682px" top="69px"`, …; `visuals/components/VisualPin.vue:5-7`). | The fallback place is the projection of the anchor at the slide's rest pose; nothing computes it, so it was measured from shots. | Spec `labels:` entries (`anchor`, `dx`, `dy`) whose fallback place the compiler computes from the slide's last path key with the shared projector of L3. `left`/`top` stay as an override. | library | `visuals/test/visuals.test.mjs`: "pin fallback equals the live pin at rest" (the compiled `left/top` within 2 px of the `slidev-visuals:pin` position recorded at the settled pose of a fixture scene). |
| L3 | `<PentaquarkChannelLabels>`, `<AugustasLabels>` (exist) | Slide 10's names, rows and legend follow the towers; AUGUSTAS' words follow its parts (`LPPM/deck.md:300-301`). Each component has its own copy of `project()` with the camera's 50° hard-coded (`visuals/components/PentaquarkChannelLabels.vue:46-58`, `AugustasLabels.vue:34-46`). The deck writes the rest pose three times: in the path (`deck.md:288`, absolute `at: [1199.25, 0, 1.45]`) and in each component's `:pose` (`deck.md:300-301`, relative `at: [-0.75, 0, 1.45]`). | Labels per unit, each with its own projector; no shared notion of "the slide's rest pose". A deck with `stage.options.fov` other than 50 would misplace every fallback label. | One `<VisualLabels of= set=>` driven by the unit's `labels` spec (the unit's label table: id, anchor, text, level). Shared `visuals/lib/project.js` that reads the fov from the stage's resolved options (`canvas.__space.options` today, `ctx` later). The fallback pose defaults to the slide's last path key, converted to the object's frame by the compiler. | library | `visuals/test/visuals.test.mjs`: "project() matches three's PerspectiveCamera" (random poses, fov 40/50/60, within 0.5 px); "labels fallback pose defaults to the slide's last key". |
| L4 | `augustas-flow` (exists, 1.0.0) | Replaced the talk's SVG schematic, whose arrival cost a 267 ms frame (CLAUDE.md:303-311, 322-323; commit bc042c1). | SVG with many nodes rasterised on the first frame of the slide. | Kept as a unit; its terraces, streams and gates become primitives of the spec (`stream`, `gate`, `log-row`). | library | Existing `visuals/test/augustas-flow.test.mjs` plus the golden; "worst frame entering the slide under 50 ms" in the preview deck's frame walk. |
| L5 | `hex-board` + LDFK's `HexTeam`/`HexTile` (DOM twin) | Slide 7: the board live in the world (`LPPM/setup/main.ts:37-45, 56`); the DOM honeycomb stays where the world does not run (`LPPM/deck.md:192-194`, `.dom-only` in `styles/index.css:89-90`). The seven states are written twice: in `main.ts:37-44` and as arrays in `deck.md:193`. HexTile's depth cut from 9 to 3 layers after "a hang" entering the slide (`LPPM/setup/HexTile.vue:23`; CLAUDE.md:99-104). Names drew in a fallback font when the deck's font came after boot; fixed in hex-board 1.0.1 (CLAUDE.md:335-337). | The live board and its fallback are separate code with separate inputs. Text textures were drawn once, before `document.fonts` was ready. | Recipe `portrait-board` (spec §3.8): one board spec (tiles, states) feeds the builder and a library `<HexBoardDom>` twin, so a deck lists the states once. A primitive `text-sprite` that redraws on `document.fonts.ready` and on `loadingdone`, used by every unit that draws words. | library | `visuals/test/hex-board.test.mjs`: "DOM twin and builder read the same states" (state k of both lists the same focus ids); "text-sprite redraws after a late font" (a stub FontFaceSet firing `loadingdone` bumps the texture version). |
| L6 | `photo-panel` and `<SlowDrift>` | Slide 8: the photos stand in the world (`photo-panel`, `LPPM/public/data/space.json` `team` station) with `breathe` and `slide`; `<SlowDrift>` (CSS push-in and drift) only where the world does not run (`LPPM/setup/SlowDrift.vue`, `deck.md:222-225`). SlowDrift starts its motion two frames after the photo is painted: started with the slide it put one black frame into the 7 to 8 crossfade (`SlowDrift.vue:27-41`; CLAUDE.md:226-229). | Two implementations of one motion; an image animated in the frame it is first displayed is painted a frame late. | `photo-panel` stays the live form; `<SlowDrift>` moves to the library as `<PhotoDrift>` with the same `origin`, `breathe`, `slide` parameters as `photo-panel`, so the fallback reads the same spec. The decode-then-two-frames start is the component's rule. | library | `visuals/test/visuals.test.mjs`: "PhotoDrift reads photo-panel's parameters" (same keyframe transform at t=0, 15, 30 s within 0.5 %); chromium check: "no frame below the crossfade's luma floor" (luma of the 7 to 8 crossfade frames never drops under the lower of the two slides' luma minus 5). |
| L7 | `<LoopTile>` | Slide 3: four tiles, each a still with a muted slow-motion loop over it (`LPPM/deck.md:94-99`; CLAUDE.md:218-224). A plain `<video>` on purpose: a `<VideoPlayer>` would cover the slide, hold the bed and count toward buffering (`LPPM/setup/LoopTile.vue:5-8`). It copies the player's URL chain (release first, local first in dev and the venue zip; `LoopTile.vue:25-33`). | The player has no mode for "a decorative loop that is not the slide's clip"; the URL rule is private to the player. | Library component `<ClipTile src still>` on top of an exported `clipUrls(src)` from `slidev-addon-videos` (one URL rule). It declares itself to the stage as a page picture (E3's `rest`), so the world does not draw under it. | library (component), engine (the export) | `test/` of the player: "clipUrls matches VideoPlayer's chain" (same list for dev, a Pages build, `VITE_VIDEOS_LOCAL_FIRST=1`); venue suite: "clip-tiles-rest-world" (a slide of four ClipTiles: `__stage.state().paused` true after 700 ms, `guard` 0 after 20 s). |
| L8 | `<AtClipEnd>` (from LDFK) | Slide 14's three lines 4 s before the clip ends, the ring names at 1.5 s, "Thank you" 2.5 s after (`LPPM/deck.md:434-443`). It finds the slide's `<video>` by DOM and polls it every 100 ms (`LPPM/setup/AtClipEnd.vue:23-39`). The recorder does not show what comes over a clip's end (`stage/bin/record.mjs:81-82`). | No clip-time events from the player; two talks keep copies. | Library `<AtClipEnd lead>` reading the player's `timeupdate`/`ended` (no polling, no DOM search), and a spec timeline key `at: clip-end - 4`. | library | `visuals/test/visuals.test.mjs`: "AtClipEnd shows at duration minus lead" (a fake media element: shown flag false at d-lead-0.1, true at d-lead+0.1, reset on leave). |
| L9 | `globe` 2.0.0 (exists) | Slides 6 and 9 (CLAUDE.md:261-282): institutes lighting outward from CERN, packets from Vilnius on arcs, the talk's only object override `arcsDelay: 1.3` (CLAUDE.md:417-419). | One-off timelines inside a builder. | Recipes `sequence-light` and `packets-on-arcs` (spec §3.8). The 1.3 s delay that waits for a black dip goes away with E7 (steps applied when the dip is black). | library, design (new primitive looks) | Recipe goldens in `visuals/test/visuals.test.mjs`: "sequence-light orders by distance from the hub"; "packets-on-arcs period per arc". |
| L10 | Adopted units: `pentaquark-colour`, `pentaquark-interior`, `pentaquark-channels`, `lis-module`/`-pulse`, `lhc-fcc-rings`, `lhcb-shaded` | The talk's own `idetector`, `lis-pulse`, `pentaquark-cc`, `interior`, `collab-globe` were deleted for them (CLAUDE.md:196-197, 262-264, 319-320, 388-401). The library's review found the talk's `lis-pulse` took `pow()` of a negative base (CLAUDE.md:207-208). | Builders copied per talk; no shader check. | Done as units. Add a shader lint to `visuals check`: `pow(x, y)` whose `x` is not wrapped in `max(…, 0.)`, `abs()` or `clamp()`. | library | `visuals/test/visuals.test.mjs`: "shader lint flags pow of an unguarded base" (fixture GLSL with `pow(d, 2.)` flagged, `pow(max(d, 0.), 2.)` not). |
| L11 | The click-world picture (`.field-still`) | Without WebGL slide 10's click would show the names over black, because plates are per slide; the talk shows its own still of the click as an `<img>` (`LPPM/deck.md:296-298`, `styles/index.css:96-98`; CLAUDE.md:251-254). | E5 (plates have no click states). | Interim: each unit's golden of its preset (`<unit>/golden/<preset>.jpg`) exported as `<VisualStill unit preset>`. Retired by E5. | library | "VisualStill shows only when the layer is not world and the click is made" (DOM test with `html[data-stage-layer]` set to `plate`, `world`). |

## (b) Engine

| # | item | what LPPM did (evidence) | root cause | disposition | owner | test |
|---|---|---|---|---|---|---|
| E1 | The frame-rate guard never steps the pixel ratio back up | Slide 3's four looping `<video>` tiles over a running black world held frames near 30 a second; the guard stepped 1, 0.7, 0.5 within about 5 s and kept 0.5 and half the dust for every later slide (CLAUDE.md:325-329). LPPM's answer is `<RestWorld>` (E3). | `stage/stage/space.js:694-700` only steps down (`guardStage < 2`); `stage/stage/guard.js:21-37` returns a boolean "slow" and has no up rule. 30 fps uncapped is slow by design (33 ms over the 25 ms line, `guard.js:19`; held by `stage/test/watchdog.test.mjs:169`). Two further effects: at stage 2 the watchdog is armed for the rest of the deck (`space.js:593`), so three frames over 250 ms in 2 s on any later slide (`stage/stage/watchdog.js:17, 33`) hand that slide to its plate and rebuild the world a tier lower (`stage/components/Stage.vue:289-300`); `setPaused(false)` resets the watchdog but not the guard (`space.js:887`). Headless walks hide the watchdog (`navigator.webdriver`, `space.js:491`), so only a real machine shows it. | Recovery with hysteresis: guard windows judged as down, up or neither; a step up after 4 good windows (slow share under 10 %) and no sooner than 10 s after a step down; a step down within 6 s of a step up backs off 30 s, then 120 s, then holds. `holdQuality()` becomes a flag, not `guardStage = 2`. See "Fix sketches", E1. | engine | `stage/test/watchdog.test.mjs`: "the guard steps back up after 4 good windows, not within 10 s of a step down"; "a step down within 6 s of a step up backs off 30 s, 120 s, then holds"; "LPPM slide 3 pattern: 8 s at 33 ms then 60 s at 16.7 ms ends at stage 0"; venue suite `guard-recovers` (frame delay 40 ms for 10 s: `guard` 2 and dpr halved; delay 0: within 30 s `guard` 0 and dpr back). |
| E2 | No address switch for the guard | The rehearsal check had to be "read `window.__stage.state().dpr` on slide 6" (CLAUDE.md:329); the day-of workaround named by the coordinating session was `__stage.holdQuality()` in the console. | `stage/stage/diagnose.js:124-140` has no `stage-guard` key; the option `guard: false` exists only in a deck's options (the broadcast look, `space.js:488-489`). | `?stage-guard=off` (the guard does not step; the watchdog judges at once, as under `guard: false`) and `?stage-guard=hold` (neither steps: `holdQuality`). See "Fix sketches", E2. | engine | `stage/test/diagnose.test.mjs`: "stageOverrides reads stage-guard" (`off`, `0`, `no` give `{ guard: false }`; `hold` gives `{ guard: 'hold' }`; `on` and junk give `{}`; works after the hash); smoke: `?stage-guard=hold&stage-frame-delay=40` keeps `guard` 0 and dpr for 15 s. |
| E3 | `<RestWorld>`: resting the world under a page picture | `LPPM/setup/RestWorld.vue` dispatches `slidev-videos:cover` with `covered: true` from slide 3 in a 0 ms timeout, so it lands after the aftermovie's own `covered: false` (`RestWorld.vue:4-12, 22-30`); the stage stops drawing 600 ms later (`stage/components/Stage.vue:782-793`). It fixes the half-resolution deck of E1 by not feeding the guard on slide 3, and saves the GPU on a slide whose world is black (`ambient: 0, dim: 1`, `deck.md:86`). | The only way to say "the page is the picture here" is to impersonate a clip; ordering depends on a timeout. | Slide key `space: { rest: true }` (and `<StageRest />` for a component): Stage.vue `rest()` (`Stage.vue:657`) adds it to its pause condition; no event, no timeout. L7's `<ClipTile>` sets it. | engine | venue suite `rest-slide-pauses-world` (`__stage.state().paused` true within 700 ms on a `rest: true` slide, false 100 ms after the next slide; the cover event of the next slide's clip still works). |
| E4 | `hex-board` reaches the composer through `canvas.__space` | `visuals/hex-board/layer.js:193-198` finds the stage's canvas by scanning `document.querySelectorAll('canvas')` for a `__space` whose scene is the group's root; it adds a pass to the stage's composer (`layer.js:81`), reads `composer.passes[0].camera` (`:72`), hangs a mesh in the overlay for post-off (`:83-91`), watches `html[data-stage-layer]` and `[data-space-paused]` by MutationObserver (`:98-114`) and writes inline styles on the stage's `.grain` element (`:115-137`). Called from the builder's first update (`hex-board/builder.js:325, 409`). | The builder contract (`stage/stage/builders.js:14-35`, `ctx` at `space.js:257-266`) has no way to draw after the post chain, nor to learn that the world is not what shows. | `ctx.layer(name)`: a picture layer the engine owns (target, pass after `finish`, post-off path, away state, grain rest). hex-board uses it when present and keeps `handleOf` for rc.8 pins. See "Fix sketches", E4. | engine (hook), library (hex-board adopts) | `stage/test/layers.test.mjs`: "ctx.layer gives one handle per name, one pass after finish, removed with its last user"; "away follows setPaused and the layer mark"; `stage/test/chromium.test.mjs`: "a picture layer texel survives post on and off" (0 levels off); `visuals/test/hex-board.test.mjs`: "no canvas.__space read when ctx.layer exists". |
| E5 | Plates cannot show a world that appears on a click | Slide 10's channel field comes on a click; the plate is the slide before its click, so LPPM shows a still as an `<img>` (L11; CLAUDE.md:251-254). Also slide 12's SciFi click and slide 13's pulse click are absent from the fallback. | `talk.py:2064-2067` forces `--clicks none` ("the stage plays NN-plate.mp4 alone"); `stage/stage/fallback.js:78-81` names one plate per slide. The recorder can already write `NN-cK-plate.mp4` (`stage/bin/record.mjs:320-322`). | Plates per click state where the click changes the world, a committed plate index, and the fallback picking the click's plate. See "Fix sketches", E5. | engine (recorder, fallback), talk-tools (record, ready) | `stage/test/fallback.test.mjs`: "plateFor picks NN-cK, else NN"; recorder test `plates-clicks`: "a StageSteps click gets 02-c1-plate.mp4, a text-only click none"; venue suite `no-webgl2-click-plate` (under `stage-force=no-webgl2` the click plays `NN-c1`, a back-step shows `NN` at its last frame). |
| E6 | A plate on a slide with a long path is always "cut off unsettled" | 8 of 10 plates in `LPPM/videos/plates.json:41-52` are `capped: true`; `ready` warns on each (CLAUDE.md:111, 138-140, 341-343). LPPM's paths run to 60, 70, 137, 230 or 300 s for a slow drift (`deck.md:42-52, 151, 288, 396`). | The recorder's settle needs `!s.flying` (`stage/bin/record.mjs:293, 388`); `flying` is true until the last path key (`stage/stage/space.js:720`: `flightT0 >= 0 \|\| !pathDone`). A drift after arrival is "flying". | A path key may say `arrive: true` (or the slide `space.arrive: <s>`): `flying` turns false once the camera passes it, while the path goes on. Default: the first key after which no key moves the camera more than 5 % of `dist`. The recorder then settles on arrival and holds `--hold` seconds of the drift. | engine | `stage/test/clock.test.mjs`: "arrival is the first key after which the motion stays under 5 % of dist"; recorder test: "a 300 s drift path settles at its arrival key, capped false". |
| E7 | `<BlackDip>` and the hold keys under it | A fade through black for a change of place (`LPPM/setup/BlackDip.vue`, from MasterTalk), used on slides 6, 9-13. Each such slide copies the previous slide's last pose three times as hold keys (`deck.md:246-248, 281-283, 322-324, 353-355`; CLAUDE.md:316-318): when slide 8's pose changes, slide 9's keys must change with it (CLAUDE.md:278-279). The slide's words show at the page change, before the black covers them, so `.after-dip` CSS delays them (`styles/index.css:104-109`). A form set to 0 at the page change vanishes before the dip covers it, so slide 10 keeps `globe: 2` (`deck.md:289`). | The dip is page CSS the engine does not know of; the camera cannot be told "hold where you are"; steps apply at the page change. | Slide key `space.dip: { down, hold, up }` (or `dip: true` with 0.5/1.1/1.6): the stage draws the black, holds the camera at its current pose until `down + hold` (no copied keys), applies the slide's step changes when the page is fully black, and marks `html[data-stage-dip=open]` for words to come in. | engine | venue suite `dip-holds-and-defers-steps` (the camera position at `down` equals the previous slide's last frame within 1e-3; a step set to 0 on the dip slide is still on at `down - 0.1` and off at `down + 0.1`; `.after-dip` words opacity 0 until the mark). |
| E8 | `motion.js`, `.dom-only`, `.after-dip`: reading the stage's layer from the page | LPPM watches `html[data-stage-layer]` and `data-video-buffering` with one MutationObserver (`LPPM/setup/motion.js:10-19`) and decides "the audience's view" from Slidev's render context (`:32-36`); CSS keys on the same attribute (`styles/index.css:89-90, 97, 102-103, 107-108`). The library repeats it (`visuals/hex-board/layer.js:98-114`, `VisualAfterClip.vue:47-52`). | No public composable; the attribute is the API. | Export from `slidev-addon-stage`: `useStageLayer()` (reactive layer, plate state, paused), `useAudienceView()`, and two components `<WorldOnly>` / `<NoWorld>` (the `.dom-only` rule). | engine | `stage/test/fallback.test.mjs`: "useStageLayer follows html[data-stage-layer]"; "NoWorld renders only when the layer is plate, living or still". |
| E9 | The first frame of a heavy slide | Entering the honeycomb: 19 tiles of 9 clipped 3D layers and 19 portraits decoded on arrival, worst frame 233 ms (CLAUDE.md:99-104); fixed with depth 3 and portraits decoded ahead in `LPPM/setup/main.ts:46-50` (`window.__lppmPortraits`). The SVG schematic's first frame cost 267 ms (visual-library spec §12). | Images and SVG of the next slide decode on the frame the slide appears. | `stage.warm: next` (default on): while a slide is up, `img.decode()` every `<img>` of the next slide and rasterise its inline SVG once off screen; a talk drops its own warm-up. | engine | venue suite `next-slide-warmed` (every `<img>` of slide n+1 has `complete` and a resolved `decode()` within 3 s of arriving on n; the worst frame entering an image-heavy example slide under 50 ms on the GPU runner). |
| E10 | The still of a hand-off slide is black | "the stills tool photographs that slide under its clip, black"; slide 14's still was taken by hand after the hand-off (CLAUDE.md:201-202). | `shots --stills` photographs the world under a covering clip; it does not run the clip to its end or the `<VisualAfterClip>` hand-off. | `shots --stills` runs a slide's clip to its end (as `record.mjs` `clipsToEnd`, `:305-315`) and waits for `slidev-visuals:handed` before the shot. | engine (shots), library (the event) | shots test: "a VisualAfterClip slide's still is the live world" (still luma mean over 0.02 where the clip slide's world is lit; the event seen). |
| E11 | A clip slide opened cold does not start on a tap | Opened straight on a clip slide with no earlier gesture, the clip stays stopped and a tap does not start it (`:controls="false"`); "on the day: tap the cover once" (CLAUDE.md:426-429). | The player has no tap-to-play when the browser refuses autoplay with sound. | Player: a refused play arms a one-shot pointer/key handler on the slide that calls `play()`; the press is consumed (no slide advance), which keeps the "nothing advances without a press" rule. | engine (player) | player smoke `clip-tap-starts-on-cold-open` (fresh context with the gesture rule, open on the clip slide: paused; one tap: playing, unmuted, slide unchanged). |
| E12 | Every stage talk carries a vite config | `LPPM/vite.config.ts:1-6` excludes `slidev-addon-stage` and `three` from pre-bundling, else dev has two builder registries; the scaffold writes it "until the addon ships its own vite config (toolkit v0.6)" (outreach_talks `scripts/new_talk.py:265-272`). | Slidev pre-bundles the addon for `setup/main.ts` while `Stage.vue` imports source. | The addon ships `vite.config` (Slidev merges addon configs) with the exclusion; the scaffold stops writing it. | engine | stage smoke `dev-one-registry` (`pnpm stage:smoke:dev` on a deck without vite.config: a talk-registered builder's object is in the scene). |
| E13 | `stage:check` needs the library's types by hand | `LPPM/package.json:19`: `--types augustas-flow,globe,hex-board,…` (11 names) because the check finds types only in a deck's `setup/` (`stage/bin/check.mjs:12-15`). | The addon registers at runtime; the check is static. | An addon declares its types in its `package.json` (`"slidev-stage": { "types": [...] }` with fields); `check.mjs` reads the deck's addons. The visuals package writes it from its `visual.json` files at build. | engine (check), library (manifest) | `stage/test/` check test: "types from an addon's package.json are known" (a fixture deck with `addons: [slidev-addon-visuals]` and no `--types` has no `unknown-type`). |
| E14 | Venue flake `clip-seek-at-end-does-not-advance` | Listed as a timing flake in the coordinating session's engine backlog of 16 Dec, while LPPM's visuals tags were cut; no failing run id recorded. | `stage/scripts/venue.mjs:894-913`: the control seeks to `d - 0.6` and wants slide 8 within 6 s; the test seeks to `d - 2`, sleeps 500 ms, presses `]`, wants `ended` within 4 s, then sleeps a fixed 3 s and checks the slide. Under a loaded llvmpipe runner a seek and the decoder's catch-up exceed those budgets; the negative check proves nothing if the player's end handling has not yet run. | Wait on media events (`seeked`, `ended`) with 20 s budgets; the player marks `data-video-end="advanced"` or `"held"` once its end logic has run; the test waits for `held` instead of sleeping 3 s. | engine | The scenario itself, run 20 times under `stress-ng --cpu 4` locally (inside the render lock): 20 of 20 pass; and it still fails when `advance-on-end` is forced on. |
| E15 | Venue flake `music-after-one-early-press` | As E14 (the same backlog line; no run id). | `venue.mjs:1468-1499`: 1.5 s sleep before the press, 0.5 s after, then each slide's track must have `currentTime > 0.05` within 3 s (6 s for the drop). With `NEAR_ONLY` the cue registers only after the hash change, so fetch, decode and start of each track fall in the 3 s. | Assert the property (no play refused after the one press, `venue.mjs:1493-1495`) as now; wait for each track's `playing` event with a 15 s budget instead of a currentTime threshold in 3 s. | engine | Same: 20 of 20 under load; still fails when the unlock is removed (the gesture rule refuses the plays). |
| E16 | Venue flake `light-mode`: "slide 3 … layer plate" | CI 49669508175 went green on a re-run during visuals-v0.8.1 (the coordinating session's notes, 16 Dec). The scenario already waits 15 s because "on CI's llvmpipe the plate's 404 for slide 3 has come in after 8 s" (`venue.mjs:719-720`). | A clip slide is known only once its page has drawn (`stage/stage/fallback.js:92-98`); a page that has not drawn within `LATE_MS = 1500` is taken as plate-bearing and its plate requested (`stage/components/StagePlate.vue:78-81, 104`). On a slow runner the clip slide's page is late, the layer goes to `plate` and waits on the request. | The plate index of E5 says which slides have plates; a slide not in it is never asked for, so the layer goes to `living` at once. The DOM rule stays only for decks without an index. | engine | The scenario with its wait cut to 3 s passes 20 of 20 under load; `stage/test/fallback.test.mjs`: "a slide absent from the plate index is never a plate slot". |
| W1 | A station named by id with an absolute `look.target` | A slide's `at: <station>` put the camera about 240 units off: the board was not in the frame, no error (the talk session's notes, 16 Dec). Five of LPPM's eight stations still carry targets written in world coordinates (`lhcb` pos `[400,0,0]` target `[400,0,0]`; `lis`, `rings`, `channels` alike; `LPPM/public/data/space.json:136-150, 227-240, 357-370, 387-400`): `at: lis` would aim at x = 1199.4, next to the channels station. The deck avoids it by writing every `at` as coordinates. | `stage/stage/space.js:368` adds `look.target` to the station's `pos` (an offset); nothing checks that the sum is near the station. | `check.mjs` warning `absolute-look-target`: a station whose `pos + look.target` is farther than `reach` (30) from `pos` while `look.target` alone is within `reach` of `pos`; the message gives both readings. | engine (check) | check test: "absolute-look-target on LPPM's station shapes" (fixture with `pos [400,0,0]`, `target [400,0,0]` warns; `target [0,-0.2,0]` does not). |
| W2 | Three hold keys under a black dip | One hold key before a far key made the camera swing back about 7 % before leaving; LPPM writes the hold pose three times (`deck.md:246-248`, CLAUDE.md:316-318). | A path whose first key is later than 0 gets a key at 0 with the current pose (`space.js:811`); the curve is centripetal Catmull-Rom (`stage/stage/clock.js:55-85`): a segment between two equal keys still takes its tangent from the far neighbour. | Engine: in `pathAt`, a segment whose two keys are equal (pos and look within 1e-6) is constant, and the segment leaving it starts from rest (phantom point, as at a path's start, `clock.js:81-83`). One hold key is then enough. With E7 no hold key is written at all. Check: warning `hold-swing` for pins older than the fix. | engine | `stage/test/clock.test.mjs`: "a single hold key: no motion before it"; "leaving a hold: distance from the hold grows monotonically". |
| W3 | Steps left on | A form shown by `steps:` stays on for every later slide that does not set it to 0; LPPM's slide 9 puts the board and photographs away by hand (`deck.md:253`). | `stage/stage/steps.js:63-74` (`stepsAt`): the bus at slide n is the last value any slide up to n set. | `check.mjs` warning `step-left-on`: at slide n, a stepped object (step above 0) whose station is farther than `reach` from the slide's last camera target, and nearer than the camera's far plane (400, `space.js:201`); the message names the slide that turned it on. | engine (check) | check test: "step-left-on names the slide that set it" (fixture: board on at slide 7, camera at the globe on slide 9 without `team: 0` warns on 9; with it, none). |

## (c) Talk tools

| # | item | what LPPM did (evidence) | root cause | disposition | owner | test |
|---|---|---|---|---|---|---|
| T1 | The lockfile drops `path: /packages/stage` on a pin bump | On every toolkit move: "the lockfile keeps the other talks' `path: /packages/stage` keys" (CLAUDE.md:52-53), "restored by hand once more" (CLAUDE.md:84-86; commit 46296a5); from 14 Dec pins were moved by editing the specifier and sha in place in `pnpm-lock.yaml` and checked with `pnpm install --frozen-lockfile` (commit f701365: "moved in place, not re-resolved"). | pnpm 10.33 rewrites other talks' tarball blocks without `path:` when it re-resolves. `talk.py` detects it (`lock_subpath_problems`, `:1275-1295`; in `check`, `pin`, and Pages' plan job via `talk.py lock`, `:1298-1316`) but cannot fix it: `pin` runs plain `pnpm install` (`:2909-2911`) and then fails (`:2920-2926`); the suggested fix (`LOCK_FIX`, `:1272`) and the post-merge hook (`scripts/post-merge.sh`) run plain `pnpm install`, the operation that drops the keys. | `talk.py lock --fix`: put `path: P` back into each resolution line from its key's `#path:P` (both the git and the tarball resolution forms), then `pnpm install --frozen-lockfile` must pass. `pin` and the post-merge hook run it after their install. See "Fix sketches", T1. | talk-tools | `tests/test_lockfile.py`: "lock --fix restores path in a tarball resolution" and "… in a git resolution" (pnpm's key order kept); "lock --fix is idempotent"; "pin reports restored keys and runs --frozen-lockfile" (install mocked). |
| T2 | `pin` cannot move the library pin | `slidev-addon-visuals` moved by hand in `package.json` and the lockfile (commits ebcb8c0, f701365). | `PIN_RE` matches `slidev-addon-(?:videos\|stage)` only (`talk.py:102`); the library's tags are `visuals-vX.Y.Z`, not `vX.Y.Z` (`TAG_RE`, `:101`). | `pnpm talk pin NAME --visuals visuals-vX.Y.Z` (its own regex and tag check), with T1's lock repair. | talk-tools | `tests/test_pins.py`: "pin --visuals moves only slidev-addon-visuals"; "a visuals tag is refused for the stage pin". |
| T3 | Any edit marks the plates stale | `ready` warned "stale" after CLAUDE.md edits and after main's new `components/` (CLAUDE.md:138-140, 176-177). | `take_fingerprint` (`talk.py:838-859`) hashes every file `talk_files` yields (`:809-822`): the whole talk tree (CLAUDE.md, notes, `styles/`), `theme/`, the shared `components/`, the root `pnpm-lock.yaml` and `package.json` (so any other talk's pin bump), less only `public/videos*`, the plates and three take files. A plate hides the whole slide DOM (`stage/bin/lib/record-page.mjs:33`, `PLATE_HIDDEN` includes `.slidev-layout`), so most of that cannot change a plate. One hash covers the whole take: a partial take (`--slides`) writes a fresh fingerprint for every plate (`talk.py:2098`). | Per-plate inputs: a deck hash of what the world is (headmatter `stage:`, `public/data/*.json`, `setup/**`, the files the space references, the stage and visuals pins from `package.json`) and a per-slide hash of the slide's and the previous slide's `space`, `steps`, `clicks`, `transition` and stage tags. `ready` names the stale slides. See "Fix sketches", T3. | talk-tools | `tests/test_talk_cli.py`: "plates not stale after a notes or CLAUDE.md edit"; "a slide's space edit stales that plate and the next"; "a stage pin move stales all"; "a partial take keeps the others' inputs"; "an old plates.json falls back to the whole-take rule". |
| T4 | Render-lock contention | Two LPPM sessions (globe; slides 1, 7, 8, 10, 11) and the library session rendered on one machine on 15-16 Dec; the logs hold 33 record, 25 shots and 25 ready runs for LPPM (`$OUTREACH_STATE/logs/lppm-*`). A waiter sees only "waiting for /tmp/slidev-stage-shots.lock (another render) ..." and waits without limit. | `RenderLock` (`talk.py:1013-1041`) is a bare `flock(LOCK_EX)`: no holder record, no order, no timeout; the recorder does not take it itself (`stage/bin/record.mjs:93-94`), and suites take it by hand. | Holder file `<lock>.who` (pid, worktree, talk, verb, started) written on acquire; a waiter prints holder and age; `--wait-max S` exits 75; tickets in `<lock>.q/` give order by priority (deploy and ready 0, record 1, shots and review 2, suites 3), FIFO within one; `pnpm talk sessions` shows the holder and the queue. | talk-tools | `tests/test_talk_cli.py`: "render lock writes and clears its holder"; "a waiter reports the holder"; "tickets run in priority order" (three fake waiters); "--wait-max gives up with 75". |
| T5 | A second worktree per talk | Two sessions worked on LPPM at once: a second worktree `talk/lppm-s1-7-10-11` with its own `TALK_TMP=/tmp/lppm4`. `ready` failed its shots step on a 404 until the clips were local (`pnpm -C talks/… videos:pull`), and that pull replaced the local plates with the release's (the talk session's notes, 16 Dec). | `open` returns the first worktree that owns the talk and makes none beside it (`talk.py:1539-1550`); `build_dir` is `$TALK_TMP/talk-<slug>` (`:865-866`), shared by any two worktrees of one talk; `videos:pull` does not know which plates are newer. | `pnpm talk open NAME --lane L`: worktree `.claude/worktrees/<slug>-<L>` on `talk/<slug>-<L>` from `talk/<slug>`; `build_dir` keyed by the worktree's name; `ready` and `deploy` refuse in a lane; `videos:pull` skips a plate whose local file is newer than `plates.json`'s take (or `--no-plates`). | talk-tools (open, build_dir), engine (`slidev-videos pull` in the toolkit CLI) | `tests/test_talk_cli.py`: "open --lane makes a second worktree on its own branch"; "two lanes have two build dirs"; "ready refuses in a lane"; toolkit `tests/`: "pull keeps a newer local plate". |
| T6 | `ready` does not check the stills | 8 Dec: "Slide 8 not showing on iphone": the talk had no `public/stills` (404s) and slide 8's plate was 32 MB, black until it came (CLAUDE.md:109-114). Stills for every slide and plates capped at 30 s since. | `talk.py` has no stills step (no match for a stills check); the plate budget is 40 MB a plate, 600 MB a deck (`talk.py:112`), which a phone on a venue network does not fetch in time. | `ready` step `stills`: a stage talk with `motion: floor` or plates has `public/stills/NN.jpg` for every non-clip slide, and none older than its plate's take. Budgets: a phone tier (`PLATE_MB_PHONE = 15`) reported as a warning per plate. | talk-tools | `tests/test_talk_cli.py`: "ready fails stills when one is missing"; "ready warns a plate over the phone budget". |
| T7 | `ready`'s plate warnings are mostly expected | "five 'cut off unsettled' (expected at --max 30)", "stale … nothing the plates show" (CLAUDE.md:138-140, 178, 203-204). | E6 (drift paths never settle) and T3; the warning does not tell a cut the talk asked for from a cut it did not. | `plates.json` records the asked `--max`; a plate capped at the asked max on a slide whose arrival key (E6) is before the cap is "info", not a warning. | talk-tools | `tests/test_talk_cli.py`: "capped after arrival at the asked max is info". |
| T8 | The frame walk was done by hand | Every visuals round measured "the worst frame of each step", dpr and lost contexts in a GPU headless browser with a walk script (CLAUDE.md:204-206, 321-324); the walk found E1. The live check after a deploy walks for failed requests and lost contexts only (`talk.py:2649-2665`, `scripts/pages_check.mjs`). | No verb. | `pnpm talk walk NAME [--gpu] [--force no-webgl2] [--device iphone-15]`: every slide and click, worst frame per step, `__stage.state()` `dpr` and `guard` per step, console errors, lost contexts, failed requests; a step whose `guard` rose is reported with its slide. | talk-tools | `tests/test_talk_cli.py`: "walk reports a guard step with its slide" (a fixture deck with `?stage-frame-delay` on one slide). |
| T9 | The stream test was done by hand | Slides recorded, re-encoded as a Zoom share sends them (1280×720, 30 fps, H.264 1.5 Mbps), judged and SSIM-scored (CLAUDE.md:63-69). | No verb. | `pnpm talk stream-test NAME --slides …`: record, re-encode at a named profile (`zoom-720p`, `teams-1080p`), SSIM per slide, a contact sheet; inside the render lock. | talk-tools | `tests/test_talk_cli.py`: "stream-test writes SSIM per slide" (ffmpeg on a two-frame fixture). |
| T10 | Release assets left behind | Plates and a clip no slide used any more were deleted from the release by hand (CLAUDE.md:139-140, 180). | Nothing lists a release's orphans. | `pnpm talk release NAME --orphans` lists assets no manifest entry and no `plates.json` names; `--delete` only with the deploy grant. | talk-tools | `tests/test_talk_cli.py`: "orphans are the assets nothing names" (gh mocked). |
| T11 | One black plate run | During the globe round one recording came out black throughout (a lost context in headless suspected); the plates of a clean run were published (the coordinating session's notes, 16 Dec). | The recorder does not compare a plate with what the slide should show. | `record --plates` reads each plate's last frame (`decodeSmall`, `stage/bin/record.mjs:487`) and the slide's still; a plate with mean luma under 2 where the still is over 10 is an error. | talk-tools (with the recorder's numbers) | `tests/test_talk_cli.py`: "a black plate over a lit still fails record". |
| T12 | Which transition plays at a slide boundary | Slidev takes a forward step's transition from the slide it leaves and a backward one from the slide it lands on; LPPM put `transition: fade` on slides 7 and 8 to get 7 to 8 and 8 to 9 (`deck.md:176, 209`; CLAUDE.md:167-168). | Slidev's rule, easy to misread. | `pnpm talk map` prints, per boundary, the transition forward and backward. | talk-tools | `tests/test_talk_cli.py`: "map lists the forward transition from the slide left". |

## (d) Tracked

| # | item | what LPPM did (evidence) | root cause | disposition | owner | test |
|---|---|---|---|---|---|---|
| D1 | `kgrains.js` and `pentaquark.js` are dead code in LPPM | Installed on every load (`LPPM/setup/main.ts:54-55`): `khistogram`, `pairs`, `path`, `streams`, `ghost`, `map`, `quintet` (`setup/kgrains.js:1083-1091`) and `kpentaquark` (`setup/pentaquark.js:198-199`); no station in `public/data/space.json` uses any of them; `kpentaquark` "on no slide since 8 Dec" (CLAUDE.md:400). `kgrains.js:5-6` says the toolkit takes the forms over in v0.11. | Lifted whole from MasterTalk on day one. | After 21 Dec: remove both from LPPM. `check.mjs` warning `unused-type`: a type a deck registers and no station uses. Whether MasterTalk or Karjera still need the forms decides if the library takes them. | talk-tools (removal), engine (check) | check test: "unused-type names a registered type no station uses". |
| D2 | The soundtrack is declared twice on every slide | `<StageSoundtrack … start />` and `<StageSoundtrack … :clip-at="0" />` on slides 3 and 6-15 (`deck.md:90-91, 156-157, …, 462`). | The bed is per slide; a deck-wide bed with "pause under clips" has no declaration. | Design question for the engine: `stage.soundtrack: { src, level, from: 3, under: clips }`. Decide in the spec before rc.9. | engine | (when decided) venue suite: "deck bed plays from its slide, pauses under clips, resumes". |
| D3 | Rehearsal on the show machine | Open: dpr on slide 6 after slide 3 (`__stage.state().dpr`, CLAUDE.md:329), tier 1 on the Mac, slide entries and clicks listed in CLAUDE.md:339-340; never measured on an Apple GPU; the iPhone fallback seen only in emulation (CLAUDE.md:114, 128-134). | Measurements so far on an RTX 5080 and in emulation. | The owner's rehearsal; results into LPPM's Status. T8's walk on the Mac when it exists. | talk-tools | The walk's report on the Mac: no step with `guard` above 0, worst frame per step. |
| D4 | Visual points still open | The person on slide 12 stands at the muon end, baked into the grains (CLAUDE.md:122-123); the cover's title did not grow with a CSS change, cause not found (CLAUDE.md:122). | Data of `lhcb-shaded`; a talk CSS question. | The person's place becomes a part of `lhcb-shaded`'s spec (a `figure` part with a position), placed by the design role; the title: one look in dev tools. | design (person), talk-tools (title) | `lhcb-shaded` golden with the figure at the stated position. |
| D5 | Deploy grants | A push and a deploy were refused by the auto-mode classifier until the owner's word was given in the session that ran them (the coordinating session's notes, 13 Dec). | Permission design, not code. | Write the grant path into the `talk-deploy` skill: who says "deploy", where, and that the session that deploys must hold the owner's word. | talk-tools | none (process). |
| D6 | A fact whose source is a private report | `lhcb-week-vilnius-media-reach` has no URL (a university communication report) and `facts add` refused it (the coordinating session's notes, 14 Dec). | The facts bank requires a URL. | `facts add --source-kind private` with a citation and no URL; `facts check` reports such facts separately. Owner's decision whether the bank takes them. | talk-tools | `tests/test_facts.py`: "a private-source fact is accepted with a citation and listed by check". |
| D7 | Stale lines in LPPM's notes | The plate-09 note (CLAUDE.md:341-343) describes slide 9 under the honeycomb, the order before 13 Dec; "Deferred minors … 7 Dec" (CLAUDE.md:344). | Notes not pruned after reorders. | Tidy after 21 Dec. | talk-tools | none. |

## Fix sketches

### E1. Guard recovery with hysteresis

**`stage/stage/guard.js`** (whole file, 38 lines today). `feed` returns `'down'`, `'up'` or `null`
instead of a boolean, and takes the current step:

```js
export const GUARD = {
  startS: 4, windowS: 2, gapS: 1, share: 0.5,   // as today: a window is slow when slow frames fill half of it
  upShare: 0.1,                                  // a window is good when slow frames fill under 10 % of it
  upWindows: 4,                                  // good windows in a row before a step up (8 s)
  coolS: 10,                                     // no step up sooner than this after a step down
  probeS: 6,                                     // a step down this soon after a step up blames the step up…
  backoffS: [30, 120, Infinity],                 // …and the next step up waits this long (the third time: never)
};

export function createFrameGuard(opts = {}) {
  const o = { ...GUARD, ...opts };
  let up = 0, time = 0, slow = 0, good = 0, sinceDown = Infinity, sinceUp = Infinity, fails = 0, wait = 0;
  return {
    feed(dtS, maxFps = null, level = 0) {        // level: the guard's step now (0 full … 2)
      if (!(dtS > 0) || dtS > o.gapS) return null;
      up += dtS;
      if (up <= o.startS) return null;
      time += dtS; sinceDown += dtS; sinceUp += dtS;
      if (dtS > slowFrameS(maxFps)) slow += dtS;
      if (time < o.windowS) return null;
      const share = slow / time;
      time = 0; slow = 0;
      if (share >= o.share) {
        good = 0;
        if (level >= 2) return null;
        if (sinceUp < o.probeS) wait = o.backoffS[Math.min(fails++, o.backoffS.length - 1)];
        sinceDown = 0;
        return 'down';
      }
      good = share < o.upShare ? good + 1 : 0;
      if (level > 0 && good >= o.upWindows && sinceDown >= Math.max(o.coolS, wait)) {
        good = 0; sinceUp = 0;
        return 'up';
      }
      return null;
    },
    reset() { time = 0; slow = 0; good = 0; },   // the warm-up stays once per world, as today
  };
}
```

A good window at 0.5 does not prove 1.0 will hold: the probe and back-off catch a step up that
brings the slowness back, and after the third such failure the step holds for the rest of the world.

**`stage/stage/space.js`**

- Near `:484`: `let guardStage = 0, qualityHeld = opt.guard === 'hold';` and, after the field's
  geometry exists, a helper:

  ```js
  const GUARD_SCALE = [1, 0.7, 0.5];
  let fullDraw = null;
  function setGuard(s) {
    const was = guardStage;
    guardStage = s; guardScale = GUARD_SCALE[s];
    applyDpr();
    if (s >= 2) { fullDraw ??= fieldGeo.drawRange.count; fieldGeo.setDrawRange(0, Math.floor(count / 2)); }
    else if (fullDraw != null) { fieldGeo.setDrawRange(0, fullDraw); fullDraw = null; }
    if (s > was) dog.reset(performance.now() / 1000, { grace: 0 });   // as today
    onEvent?.('guard', { stage: s, from: was, dpr: renderer.getPixelRatio() });
  }
  ```

- `:694-700` becomes:

  ```js
  if (opt.guard !== false && !qualityHeld) {
    const v = guard.feed(wallDt, maxFps, guardStage);
    if (v === 'down' && guardStage < 2) setGuard(guardStage + 1);
    else if (v === 'up' && guardStage > 0) setGuard(guardStage - 1);
  }
  ```

  `applyDpr` runs before this frame's render, as the comment at `:690-692` requires, so a step up
  shows no cleared frame either.
- `:436` `holdQuality() { guardStage = 2; saidSlow = true; }` becomes
  `holdQuality() { qualityHeld = true; saidSlow = true; if (guardStage) setGuard(0); }`.
  `guardStage = 2` meant "the guard is done"; with recovery that would now mean "half resolution".
- `:887` (`setPaused(false)`): add `guard.reset()` beside `dog.reset(…)`, so a window never spans a rest.
- `:593` stays: the watchdog is armed only at stage 2. A step up disarms it again, which is the
  point: one slow slide no longer leaves the deck one hitch away from a plate.

**`stage/components/Stage.vue`**: on the engine's `guard` event set `root.dataset.stageGuard`;
`probeState()` already reports `guard` and `dpr` (`:951-952`).

**Tests to change**: `stage/test/watchdog.test.mjs:96` (source match on `holdQuality`) and `:174`
(source match on `guardStage < 2 && guard.feed(wallDt, maxFps)`), and `:136-169` (`feed` now
returns a string). New: the four guard tests and the venue scenario named in E1. The venue
scenario needs the frame delay to change at run time: `opt.frameDelay` is read every frame
(`space.js:598`), so a debug setter `__stage.frameDelay(ms)` in Stage.vue's probe is enough.

### E2. `?stage-guard=off|hold`

**`stage/stage/diagnose.js`**: in the comment block `:104-123` add

```
//   stage-guard=off     the frame-rate guard does not step the pixel ratio (the watchdog
//                       judges at once, as under a broadcast look's `guard: false`)
//   stage-guard=hold    neither the guard nor the watchdog steps (as __stage.holdQuality())
```

and in `stageOverrides` after `:138`:

```js
const g = (q.get('stage-guard') || '').trim().toLowerCase();
if (/^(off|0|false|no)$/.test(g)) out.guard = false;
else if (g === 'hold') out.guard = 'hold';
```

**`stage/components/Stage.vue:569`**: add `...(OVERRIDES.guard !== undefined ? { guard: OVERRIDES.guard } : {})`
to the options spread. `space.js` reads `opt.guard === 'hold'` into `qualityHeld` (E1) and sets
`saidSlow = true` with it. The panel lists overrides already (`diagnose.js:62`). Because the
override is in the options, a rebuild at another tier keeps it.

### E4. `ctx.layer(name)`

New **`stage/stage/layers.js`**, holding what `visuals/hex-board/layer.js` does today against the
stage's internals:

```js
// A layer drawn after the world's post chain, for pictures that must keep their own colours.
//   const L = ctx.layer('picture', { samples })   any number of builders; one per name
//   L.scene        what to draw (object.visible says whether it shows)
//   L.camera       the world's camera
//   L.frame()      call in update(); the layer draws once a frame, whoever called
//   L.upload(tex), L.warm()
//   L.away         true while the world is not what shows (paused, a plate or still, fallback)
//   L.on('away', fn) → off()
//   L.release()    in the builder's dispose
export function createLayers({ renderer, getComposer, overlay, camera, tier, post, onShows }) { … }
```

- **`space.js:257-266`** (`ctx`): add `layer: (name, o) => layers.get(name, o)`. The composer is
  made later (`space.js:420`), so the handle resolves the composer at its first `frame()`; builders
  already take their layer on their first update (`hex-board/layer.js:21`).
- The pass is appended after `finish` (`space.js:426`) and kept last; with post off
  (`opt.post === false`, `space.js:704`, or `setPost(false)`), the layer's target is laid over the
  screen by a mesh in `overlay`, as hex-board does now.
- **away**: `setPaused` (`space.js:880-888`) and a new `space.setAway(bool)` that Stage.vue calls
  when `layer` is not `world`/`world-floor` or the stage falls back. No MutationObserver in the
  library.
- **grain**: each frame the layers report whether any picture shows; on a change the engine emits
  `onEvent('picture', { shows })`, and Stage.vue puts a class on its own `.grain` element
  (`opacity: 0` with a 0.4 s transition). This replaces the inline-style writes at
  `hex-board/layer.js:121-137`.
- `resize()` (`space.js:466-477`) resizes the layers' targets; `dispose()` (`space.js:889-905`)
  disposes them before the composer.
- **hex-board**: `builder.js:325, 409` take `ctx.layer?.('picture') ?? layerOf(group)`; `layerOf`
  and `handleOf` stay for pins older than rc.9 and go when the library's minimum stage is rc.9.

### E5. Plates per click state, and a plate index

1. **`talk.py` `record_plates` (`:2043-2110`)**: the default `--clicks none` (`:2065`) becomes
   `--clicks world` unless the talk passes `--clicks`. `PLATE_RE` (`:114`) becomes
   `^(\d{2,})(?:-c(\d+))?-plate\.mp4$`; `plates.json` gains `"clicks": {"10": [1], "12": [1]}`.
   The take also writes **`public/plates.json`** (committed, a few hundred bytes):
   `{ "slides": [1, 6, …], "clicks": { "10": [1] } }`. `public/videos/` is stripped from a Pages
   build (`talk.py:1779-1780`), so the index cannot live there.
2. **`stage/bin/record.mjs`**: `--clicks world` steps through each slide's clicks and records the
   segment of click k only if the world changes on it: `__stage.state()` before and after the
   click differ in `steps`, `at`, `stop` or `station` (`Stage.vue:927-955`). A text-only click is
   skipped. The segment begins on the world as it stood at click k-1, settled, so plate `NN-cK`
   continues from the end of `NN` (or `NN-c(k-1)`). File naming exists (`record.mjs:321-322`).
3. **`stage/stage/fallback.js`**: `plateName(no, click = 0)` gives `NN-cK-plate.mp4` for k > 0;
   new `plateFor(index, no, click)` returns the largest k' ≤ click with a plate, else 0, or
   `null` when the index lists no plate for the slide (a clip slide).
4. **`stage/components/Stage.vue`**: fetch `${base}plates.json` once at boot (absent: today's
   behaviour). Pass `click` and the index to `<StagePlate>`.
5. **`stage/components/StagePlate.vue`**: the window (`:83-88`) includes the current slide's click
   plates; on a click whose `plateFor` changes, cross-fade to that plate's `<video>` (preloaded);
   on a back-step show the lower plate at its last frame. With an index, `clipOf` (`:82`) and the
   `LATE_MS` guess (`:78-81, 104`) are not used: a slide not in the index is never a plate slot
   (this removes E16's cause).
6. **`shots --stills`**: for a slide with click plates, shoot the still before the clicks
   (`--stills-at first`), since the still stands under the first plate.

### T3. A plate's fingerprint: what the plate draws

Replace `take_fingerprint` (`talk.py:838-859`) for plates with:

```python
def plate_inputs(root: Path, talk: str) -> dict:
    """{"deck": hash, "slides": {n: hash}}: what the world of each plate is made of. A plate is the
    world alone (the recorder hides .slidev-layout), so slide text, notes, styles, theme/, the
    shared components/ and this talk's CLAUDE.md are not inputs."""
    d = root / "talks" / talk
    deck = talk_deck.read(d / "deck.md")                       # headmatter + slides (frontmatter, body)
    h = hashlib.sha1()
    h.update(canon(deck.headmatter.get("stage", {})))           # json.dumps(sort_keys=True)
    for p in sorted(files(d / "setup") + files(d / "public" / "data")):
        h.update(f"{rel(p)}\0{digest(p)}\n".encode())
    for src in space_sources(d / "public" / "data" / "space.json"):   # every "src" an object names
        h.update(f"{src}\0{digest(d / 'public' / src)}\n".encode())
    pins = read_json(d / "package.json").get("devDependencies", {})
    for name in ("slidev-addon-stage", "slidev-addon-visuals"):
        h.update(f"{name}\0{pins.get(name, '')}\n".encode())
    deck_hash = h.hexdigest()
    per = {}
    for n, s in enumerate(deck.slides, 1):
        prev = deck.slides[n - 2] if n > 1 else None
        per[str(n)] = sha1(deck_hash, world_of(prev), world_of(s))
    return {"deck": deck_hash, "slides": per}

def world_of(slide) -> str:
    """The slide's frontmatter keys space, steps, clicks, transition, and its stage tags with their
    attributes (StageSteps, StageTakeover, VisualAfterClip, BlackDip or space.dip, StageRest, and the
    VideoPlayer src: a plate arrives over the clip's last frame). HTML comments are not read."""
```

- `record_plates` writes `"inputs": plate_inputs(...)` into `plates.json`; a partial take updates
  only the slides it took (today `:2098` writes one fingerprint for all).
- `plates_step` (`:1778-1840`): stale plates are those whose slide hash, or the deck hash,
  differs; the warning names them ("stale: 07, 08 (slide 7's space changed)").
- A `plates.json` with only `"fingerprint"` keeps today's rule, so old takes still read.
- The PPTX's take (`:2388-2418`) keeps `take_fingerprint`: the PPTX shows slide text.

### T1. The lockfile's lost `path:` keys

`talk.py lock --fix` (beside `cmd_lock`, `:1311-1316`):

```python
def lock_fix(text: str) -> tuple[str, int]:
    """Put `path: P` back into every `packages:` resolution whose key ends in `#path:P` or `&path:P`.
    Keys inside the braces stay in pnpm's order (alphabetical): path goes before the first of
    repo, tarball, type that follows it."""
    lines, fixed = text.splitlines(keepends=True), 0
    for p in lock_subpath_problems(text):            # [{package, missing, line}] (:1275-1295)
        i = p["line"] - 1
        head, body = lines[i].split("{", 1)
        items = [x.strip() for x in body.rstrip().rstrip("}").split(",")]
        items.append(p["missing"])                    # "path: /packages/stage"
        items.sort(key=lambda kv: kv.split(":", 1)[0])
        lines[i] = head + "{" + ", ".join(items) + "}\n"
        fixed += 1
    return "".join(lines), fixed
```

Both resolution forms occur on main today (git: `{commit: …, path: /packages/stage, repo: …,
type: git}`, tarball: `{path: /packages/stage, tarball: …}`), and both sort with `path` in that
place. After writing, run `pnpm install --frozen-lockfile`; a failure means the lockfile is
inconsistent for another reason, and `--fix` says so and restores the file.

Wire it in three places:

- `cmd_pin` (`:2909-2926`): after `install()`, if `lock_step` fails, `lock --fix`, then
  `pnpm install --frozen-lockfile`; report "restored N `path:` keys" and succeed.
- `LOCK_FIX` (`:1272`): "pnpm talk lock --fix" instead of "take main's, pnpm install".
- `scripts/post-merge.sh`: after its `pnpm install`, `python3 scripts/talk.py lock --fix`.

The Pages plan job keeps `talk.py lock` (check only): a red check there means a commit skipped
the fix.
