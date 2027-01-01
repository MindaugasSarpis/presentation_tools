# Changelog

One tag covers the whole repo: the CLI (`slidev-videos`), the player addon
(`slidev-addon-videos`), the stage addon (`slidev-addon-stage`) and the
explainers addon (`slidev-addon-explain3d`). From 1.0.0-rc.1 all four carry
the tag's version (before it the stage and the explainers had versions of
their own). A deck pins the addons it uses and the CLI to the same tag.

## Unreleased

- **slidev-addon-course**: in `DemoSym`, the bar and the hat stand clear of a capital letter (they cut through it). In a plot's label, the text after a hat drawn over a letter (b̂, X̂) is back on the line; it stayed lifted and ran into the letter.

## 1.0.0-rc.14 — 2027-01-01

slidev-videos 1.0.0-rc.14 · slidev-addon-stage 1.0.0-rc.14 · slidev-addon-videos 1.0.0-rc.14 · slidev-addon-explain3d 1.0.0-rc.14

v1.0.0-rc.14 (also the version of slidev-addon-course) with style-v0.3.0 and course-v0.4.0 (their notes: `packages/style/CHANGELOG.md`, `packages/course/CHANGELOG.md`): a look is one file, and a change to a course is checked on the slides it touches. The player, the stage and the explainers are as in rc.13.

- **slidev-addon-course**: the demo kit, the Shiki and Mermaid setup and the figure hashes take their colours from the deck's look. `DemoSym` draws a bar over a letter (`*x̄*`: x and U+0304, or ȳ): Figure Serif has no such sign, and the browser took the letter from a font of the computer. Peer: `presentation-style >=0.3.0`.
- **CI: the stage suites are three jobs** (`stage`, `stage-venue`, `stage-fidelity`) instead of one of 49 minutes, and **a commit that is already green is not run again** (the `gate` job, `.github/ci/gate.sh`; `force` on a dispatch runs everything).
- **Tests and smoke runs remove their temporary folders**, also when they fail (a `tmp.mjs` helper per package); `visuals` (bake, shot, check, fetch) no longer leaves its work folders behind on an error.

## 1.0.0-rc.13 — 2027-01-01

slidev-videos 1.0.0-rc.13 · slidev-addon-stage 1.0.0-rc.13 · slidev-addon-videos 1.0.0-rc.13 · slidev-addon-explain3d 1.0.0-rc.13

v1.0.0-rc.13 (also the version of the new slidev-addon-course) with style-v0.2.0 and course-v0.3.0 (their notes: `packages/style/CHANGELOG.md`, `packages/course/CHANGELOG.md`): the pieces the data analysis course needs so that its repository holds only content.

- **New package `slidev-addon-course`** (`packages/course-slides`, the repository's version): the slide parts of the data analysis course, so that the course keeps only its content. The slide forms `FormulaSteps`, `QuickCheck`, `MCQ`, `MachineCheck`, `DataCard`, `TracebackSteps`, `ShellLine`, `CodeLines`; the demo kit (`DemoFrame`, `DemoPlot`, `DemoAxes`, `DemoSlider`, `DemoButtons`, `DemoReadout`, `DemoSym`, `DemoScene3D`, `demo/*.js`, `demo.css`, `git-diagram.css`); the ⌂/☰ lecture menu; the Shiki, Mermaid, Monaco, runner and markdown setup; the chunk split and the figure content hashes. `DataCard` and `useData` read the deck's `datasets.json` and data folder through `virtual:course-datasets` and `virtual:course-data` (headmatter `courseDatasets`, `courseData`). Two of the course's pnpm patches are now Vite transforms that stop the build on any other version: the Python runner's output lines (slidev-addon-python-runner 0.1.3) and the countdown past zero (`@slidev/client` 53.0.0). `docs/import-map.json` and `course-slides-imports` rewrite the course's 1026 relative imports of the kit. A deck lists `slidev-addon-python-runner` beside the addon (no nested addon: Slidev resolves those in a race, and two builds then differ in the order of the addons' files). The demo kit's figures take the theme's `figure-look.css` and add no second copy. Peers: `presentation-style >=0.2.0`, `slidev-addon-explain3d >=0.1.1 || >=1.0.0-rc.0`. Needs `@slidev/cli` 53 (the package's own devDependency; the repository's stays on 52). Example deck, unit tests and a smoke test (`pnpm course-slides:test`, `:build`, `:smoke`, in `test:all` and CI's explain3d job); `scripts/check_version.py` reads its version.
- **explain3d: axis names clear of the tick labels** (`engine/axes.js`, `scene.js`, `svg.js`, `Explain3D.vue`). A floor axis's name is set along its edge (`name.rotate`), placed from an estimate of its tick labels' width in the figures' serif face, so it no longer lies on them at any view; the height axis's name stands above the box. A scene whose height axis has a name keeps 20 px for it above the plot: its box is about 4 % smaller and its top 20 px lower, so regenerate your goldens (`explain3d golden`); a scene without one is drawn as before. This was a patch in the data analysis course (`patches/slidev-addon-explain3d@0.1.1.patch`); the course drops it with this release. The four explainers' `golden.svg` are regenerated. Tests over 216 views: a floor name reads from the left, stays 7.5 px or more from its own tick labels, and an empty, missing or numeric label gives no NaN.

## 1.0.0-rc.12 — 2026-12-31

slidev-videos 1.0.0-rc.12 · slidev-addon-stage 1.0.0-rc.12 · slidev-addon-videos 1.0.0-rc.12 · slidev-addon-explain3d 1.0.0-rc.12

v1.0.0-rc.12 with visuals-v0.14.0 (the visuals package's own notes: `packages/visuals/CHANGELOG.md`). What the talks built for themselves and a lecture now needs from the packages: the CERN course's Lecture 1 is rebuilt as a public seminar on the toolkit, and the course repo keeps content and thin configuration only. Harvested from the talks (MasterTalk, Smart Tech from CERN, LPPM and the shared `lhc-opening`); the talks are untouched and keep their pins.

- **`<StageVideoPlayer>`** (videos addon): the player under a second name, for a deck whose own `VideoPlayer.vue` shadows the addon's. Every prop, attribute, slot and exposed method passes through to `<VideoPlayer>`. The CLI's scans (`pipeline.py`, `pptx.py`) and the visuals catalogue read both tags.
- **`<StagePose>`** (stage; MasterTalk's `ClickPose`): a camera move on a click, `<StagePose :at="1" pose="hlt2" :flight="3.5" />`: from click `at` on the camera flies to `pose` (a named pose, a station, a record or `[x, y, z]`, with `dist`, `yaw`, `pitch` if given). `Stage.vue`'s pose step asks the click poses first (`stage/click-pose.js`), in place of the talk's 40 ms timer; it applies again only when the pose that holds changes, so a flight under way is not restarted. It adds no clicks (the slide needs `clicks:` or a `v-click`). A click is a move within the slide (`setPose(…, { withinSlide })`): it does not re-arm the slide's dip or restart its ramps, and a click back brings the slide's settled pose; a dip slide whose `<StagePose>` already holds on arrival keeps its dip, the same in both windows; `:at="0"` applies on arrival also on a slide without `space`. A deck without a `<StagePose>` is as before (tested).
- **`<StageSteps :at-click>`** (stage; MasterTalk's `StepLater`): the `:at` entries count from the arrival at that click only (`:at="{ 4.5: { grid: 2 } }" :at-click="0"`), where a plain `:at` stayed pending across clicks; `at-click="0"` without the colon is read too. The rule: the timed steps are scheduled on an entry at that click, and a click away from it drops those still to come; a click back onto it lands them at once, also when the slide was entered at a later click (stepping back into it), so that click stands in the state the forward run settles in (MasterTalk's `StepLater` left it at the click's base); a forward click onto it, when the slide was entered at an earlier click, does not run them. `stage/steps.js`: `atClickOf`, `atClickMove`, `atStepsAll`.
- **`stageAudio()`** (stage, exported): the stage's audio context under the stage's own gate (silent in the presenter's window and before the first press), for a deck's or a package's own voices; `ctx.audio()` follows the same rule. `setStageAudio` returns an `off` that clears the slot only if it is still its own.
- **What a deck writes in place of MasterTalk's other pieces** (nothing new was needed): `<BlackDip>` is `space: { dip: { down, hold, up } }` (the dip holds the camera itself and skips the first slide shown); `<Count>` is `<StageCount>` (`lang="lt"` groups digits as Count.vue did); `<StepLater>` is `<StageSteps :at :at-click>`.
- **The stage's CSS kit no longer restyles another theme's slides** (`packages/stage/styles/index.css`; found building the CERN course's Lecture 1). The kit styled every slide of a stage deck, other themes' slides included: cards narrowed to 60ch, 20 px text, `h1` forced to 42 px with `!important`, the kit's typeface. Its rules for a slide's content now skip a slide with `class: stage-plain`. A deck with `stage: { kit: opt-in }` gets them only on slides with `class: stage-kit`. The halo follows the same rule. The stage's own rules still reach every slide: transparent slides over the world, a theme's cover backdrop hidden, the fade on a stop, reduced motion and print. A deck that uses neither looks as before: the scope is a `:where()`, which adds no specificity, so a deck's own overrides win as they did. On Slidev's `two-cols` and `two-cols-header` layouts `class:` goes on the columns, not the layout's root, so those slides take the class as `layoutClass: stage-plain` (or `stage-kit`). The fallback's plate (StagePlate) carries the translucent ground the kit's `.plate` rule gave it (padding, 10 px corners, the card fill, an 8 px blur), so it looks the same under either setting and as before. That rule (`html[data-stage] .plate.stage-fallback-plate`, specificity (0,3,1)) outranks a deck's own `html[data-stage] .plate { … }` (0,2,1): a deck that restyles the fallback's plate needs a more specific rule (no deck did this at the time of writing). `slidev-stage-check` warns on a `stage.kit` value other than `opt-in` or `all`, and (`kit-class`) on a two-cols slide whose `stage-plain` or `stage-kit` is in `class:` and not in `layoutClass:`. Test: `packages/stage/test/kit-scope.test.mjs`.
- **`slidev-stage-check` follows `src:`** (`packages/stage/bin/check.mjs`). On an entry file whose slides are `src: ./pages/x.md` includes it checked only the entry's own few slides, reported "0 pose(s) and 0 stop(s) resolve" and exited 0. It now reads the slides as Slidev loads them (new export `loadDeck`): relative to the including file (`/x.md` from the deck's directory), nested, with `#range`, the including slide's frontmatter merged over the included slide's, and several slides a file. Problems in an included page carry its `file` in `--json`, with the line in that file; a `<StageTakeover>` or `<Count>` tag is named by the deck slide that shows it (a page taken twice, once per slide), and tags in slides Slidev never shows (left out by a `#range`, hidden) are not read. A problem in the headmatter's `stage:` block points at the entry's line. A slide is hidden on any true `hide` or `disabled`, as Slidev reads them (before, only `true`). New errors: `no-slides` (no slide at all, exit 1, where it used to pass), `missing-page` (a `src:` naming no file) and `page-loop` (an include that includes itself again). The success line gives the slide count. Test: `packages/stage/test/check-src.test.mjs`. Known, not changed: the CLI's own reader (`src/slidev_videos/deck.py`, used by `slidev-videos pptx` for the notes) does not follow `src:` either.
- **`slidev-stage-check` warns `shadowed-component`**: a component the deck registers in `setup/` (`app.component('ClipLoop', …)`) or keeps in its `components/`, under a name one of its `addons:` also ships in its `components/`. Slidev resolves tags at build time over the addons' and the deck's `components/` folders and compiles each to an import of the file it finds, so a `setup/` registration of that name is never used, and of two files of one name the first found wins. Talks whose `setup/` registers names slidev-addon-visuals ships: MasterTalk (`AtClip`, `AtClipEnd`, `ClipCue`, `ClipLoop`, `EndDrift`), Tokyo and Licėjus (`AtClipEnd`, `ClipLoop`, `EndDrift`), Užsikrauk karjerai (`ClipCue`), LPPM (`AtClipEnd`). Of these only LPPM lists the addon, pinned to visuals 0.8.1, which ships no `AtClipEnd`: nothing changes for it until a pin bump. Test: a case in `packages/stage/test/check-wiring.test.mjs`.
- Tests: `test/stage-video-player.test.mjs`, `packages/stage/test/click-pose.test.mjs`, a case in `tests/test_frames.py`.

## 1.0.0-rc.11 — 2026-12-23

slidev-videos 1.0.0-rc.11 · slidev-addon-stage 1.0.0-rc.11 · slidev-addon-videos 1.0.0-rc.11 · slidev-addon-explain3d 1.0.0-rc.11

- **New package `presentation-course`** (`packages/course`, its own version and tag): tools for lecture notes in MyST with slides. See its README and CHANGELOG.

- **The music's watch** (stage, `stage/soundtrack.js` `createMusic`; `stage/sound-status.js`). The WebKit job failed `music-cues-unlocked-on-first-press` in 3 of 4 runs on 22 Dec ("slide 14's music is not playing", the element not paused at 0.005 s); LPPM (21 Dec, a Mac over HDMI) heard the clips and not the music. Traced on the branch `diag/webkit-music-trace`: WebKit's player on Linux (GStreamer) starts a stream once it has buffered some 14 s of it (`suspend`, then `playing`, 1.2-1.9 s after `play()` at 48 KB/s); and now and then it does not start at all: with 14 s buffered and its fetch idle (readyState 4) no `playing` comes (2 in 30 runs on an EPYC 7763 runner, CI 51118778220), or `playing` comes and 1 ms later it is `waiting` again for good, its clock at 0.0033 s while 0-65 s is buffered (1 in 26 on EPYC 9V74/9V45 runners, CI 51106560176). The engine makes no call on the element after `play()` but the volume's fade. The stall came without the seek to 0 as well (a reload that played from the top stood the same way); a page without the engine doing the same calls did not stand in 44 runs, too few to tell what sets it off. Now the current track is watched: a clock that stands while the track should play is said (`stalled`, red in the presenter's line) and the track loaded again at its second and played on: 1.5 s after the player has what it needs and still does not play (readyState 3 or more, or its fetch idle, with a second or more buffered past its second), else 6 s after its clock stopped (a stalled fetch, or a start still buffering: a first version that reloaded on buffered data alone after 1.5 s cut WebKit's 14 s wait short and turned 1.2-1.9 s starts into 5-10 s ones, CI 51118778220). Three reloads at most while it stands, then the next press in the audience's window; a refused play waits for the next press as before. `music.follow()`'s reload is the same path (`reloadAt`). Unit tests (fake element) and venue scenario `music-stall-reloads` (the file's response held mid-play: without the watch the clock stands for good; also in the WebKit job). `music-cues-unlocked-on-first-press` keeps its 4 s for slide 14's music, and gives longer only when the music has said `stalled` (the watch's reload, then WebKit's 14 s again). The WebKit job prints the runner's CPU.
  - **After its review (five blockers)**, each with a unit test that fails on the first version:
    - a reload that failed (`error`) or got no answer ended the music for good, the line at "paused" or "loading it again" and no press helping (a 20 s drop of a server without byte ranges, Chromium). Now the track stays `stalled` (red), a failed try is tried again 3 s later and one with no metadata in 10 s is given up and tried again;
    - a leave during a reload played the track on the slide without music once its file came, and a level change then was lost (the element paused, so `music.playing()` was false). `music.live()` (playing, or being loaded again) for StageSoundtrack's arrival, leave and cues; a hold during a reload is kept;
    - after three reloads nothing tried again while the line said it did, and a press in the presenter's window helped nothing (LPPM's setup). Now one try every 12 s for as long as the track is wanted, and the line reads `Music stopped at 0:05 (x.ogg): still trying; click once in the audience window` (Lithuanian: `… nėra duomenų: vis dar bandoma; spustelėkite kartą projektoriaus lange`) while the audience's window shows `Click once to start the music again`;
    - `restart()` kept the old stall, its count and a reload under way: a track begun again jumped to the old second;
    - the recorder reloaded the music in every take: no watch under `__stageMaxDt` or in print.
  - And: data still arriving is a slow line, not a stall, and a track not heard yet waits 12 s for data (a first byte after 7 s made the start 13-20 s), neither with 15 s or more buffered past the clock (WebKit's stall with 65 s there); the watch counts at most two looks of time a look (a laptop's sleep is no stand); a stall is said once, not four times a second; a reload's AbortError leaves no press behind (it played an ended track again from its top). New labels `musicStalledPress`, `musicStalledWaitPress`, `restart`; the README lists them.
  - **After a second review**, each with a unit test that fails before it: a late first byte bringing 15 s at once was reloaded the look it came (now the 6 s count starts at that look); a reload whose seek could not reach the second left the line at `stalled` while the music played from near its top, and a press sent it back (the stall now ends half a second from where the play took up); a refill from the file's top (no byte ranges) or a pending seek counted as no data; an answer limit cut a reload whose bytes were arriving, and the next try followed at once (now `progress` keeps it, the retry counts from the failure, and each try given up gives the next 10 s more, up to 30 s); a leave during an unanswered reload left the line asking for a press; a track begun over a stalled one left the line naming the old; a reload from a server without byte ranges sent the element to a second it could not reach, and it stood there through every try (now it plays from the top when `seekable` does not cover the second, and `progress` counts as data arriving: Chromium shows nothing in `buffered` while it refills from the top; CI 51223178168, 51226608737; a further try from the top after such a stand was tried and dropped: in an outage it played the cached first seconds, the quick tries started again, and the line never asked for a press, CI 51229835569). Left as it is: in that no-ranges case Chromium may still stand at the second, and the line says so; GitHub Pages and a venue copy over `file://` serve byte ranges; a throttled window's 1 s timers counted as a quarter second; WebKit's 3 ms crawl counted as heard; the watch's timer ran for the page's life. A check of these fixes found two more: a refused track that a press then played was not watched (the watch had stopped while it was refused; now `playing` starts it), and a main thread held 1.5-5 s on a visible page counted as a stand (now only a hidden page's gaps count in full); and a clipAt track primed and begun in one tick now says `playing`. The sound-status test no longer hangs on a failed assert, and the stage and WebKit jobs time out after 90 min.
  - Venue: `music-stall-ready-reloads` (the 1.5 s path: the clock stands with the data there), `music-outage-recovers` (two windows; the reloads refused until the line asks for a press, then the music back with none); both in the WebKit job. In Chromium a scenario that does not make the music stand now fails if the watch says `stalled`, and `music-cues-unlocked-on-first-press` gives a stall extra time in WebKit only.
- **Main's `stage` job, red on three checks in turn on the same engine, and two more seen on this branch** (tests only; no engine change). Each reproduced locally on llvmpipe with the browser held to fewer cores (`taskset`), before and after:
  - `clips-heard-once` "the presenter's clip was muted" (CI run 50958842655/2): the player starts a clip muted and gives it its sound when `play()` resolves; the scenario looked at the clip in the first millisecond of its playing. Now a clip counts once its latest `play()` has settled (`PLAY_SETTLED`). 1 of 20 failed with the clip polled every 1 ms on two cores; 0 of 20 after. A player that mutes the presenter's clip without a press still fails it (checked by making `audienceOwns` ignore `armed`).
  - `clips-heard-once` "the presenter's line is … not unarmed" (CI run 50892945984/1): the presenter's window draws a world of its own, and on llvmpipe its first frames link the shaders in one long task (20 s on one core), during which the window answers nothing. Now both windows' worlds are drawn before the 8 s for the line start. 6 of 16 failed on one core; 0 of 10 after.
  - `takeover-world-rebuild-keeps-still-gone` "the hand-back went dark" (CI run 50943850260/1): the luma it calls settled was taken of the still (149.7; the 'world' look settles at 42.7), since "the still is gone" also held before the slide's component had mounted. Now the grains revealed and the still gone are both waited for (`grainsNoStill`); `takeover-shots-and-plate`'s same check never awaited its still half. With slide 11's chunk held to the arrival, settled read 148.9 before and 42.9 after.
  - `recorded-key-presenter-to-audience` "the audience window did not read recorded from R in the presenter window" (CI run 51007872282/1, on this branch): R waits for the plate probe (a HEAD request) before it sets the mode, and the presenter's window began its world's shader link (one long task, 11.3 s on two cores) 58 ms after it handled R, so the mode reached the audience 12 s later. Now both windows' worlds are drawn before the first key. Locally on llvmpipe it is rare: 1 of 12 runs with the pages' long tasks traced (the trace above is that run), 0 of 30 without; 0 of 8 traced after. Those counts cannot tell before from after; the fix takes the long task out of the press's window by construction.
  - `music-refused-shown` "the presenter's line: {state: refused …}" (CI run 51054398465/1, on this branch): the same cause. The presenter's line follows the audience's reports, which its window takes only between its own tasks; traced on two cores, the line stayed 'absent' through a 10 s task of the world's first frames, and one 8 s wait took 12.6 s. Both windows' worlds are now drawn first; 8 traced runs after, each wait 0-21 ms.
  - the fidelity gate's `seamless-vs-world-past-the-cross-fade` (SSIM 0.9312 and 0.9125 against 0.97 in CI run 50958842655/1; issue #4, on the flaky list since 16 Dec): the 'world' page was taken while the engine still ramped its ambient world out to the slide's `ambient: 0`. The ramp takes 1 s of the world's real time, and a slow runner's frames advance that by at most 1/12 s each; CI run 50990280230 (EPYC 7763) took the page with its world clock at 1.32 s and measured 0.9878, its 'seamless' pictures byte-identical to a local run's and its 'world' picture brighter in the ground's glow, the nebula and the grain. A local 'world' page held at ambient 0.08 adds the same light (mean 0.456 against CI's 0.481, r 0.998 over 16-px boxes). `openWorld` now waits for the ambient to reach 0. The entry leaves the flaky list with its fix. The gate prints the runner's CPU and each page's state past the cross-fade, and CI keeps the gate's pictures 14 days (artifact `stage-fidelity`).
- **`scripts/check_version.py`**: the version in the files is the tag's. rc.8 and rc.9 were tagged with every file reading 1.0.0-rc.7; the script wants every version site (pyproject.toml, the three package.json, `__init__.py`, the READMEs' install lines) and a dated CHANGELOG section to name the tag. CI's python job runs it on the tags at HEAD; run it before tagging.
- **`node scripts/venue.mjs --repeat N`**: each chosen scenario N times over, for a failure rate.
- **`slidev-videos venue` crashed on rc.10** (`AttributeError: 'Namespace' object has no attribute 'no_plates'`): it calls `pull` with arguments of its own, which lacked rc.10's `--no-plates`, so every `pnpm venue` and the `venue` step of `pnpm talk ready` failed (MasterTalk's ready on 21 Dec). Its `pull` and `preflight` arguments now carry every option, and a test holds them to the commands' parsers.

## 1.0.0-rc.10 — 2026-12-21

slidev-videos 1.0.0-rc.10 · slidev-addon-stage 1.0.0-rc.10 · slidev-addon-videos 1.0.0-rc.10 · slidev-addon-explain3d 1.0.0-rc.10

The packages' versions read 1.0.0-rc.10; at the rc.8 and rc.9 tags they still read 1.0.0-rc.7.

- **The sound's state, where the presenter sees it** (stage, `stage/sound-status.js`; LPPM, 21 Dec 2026: at the talk the clips sounded and the music did not, and nothing on any screen said so). The music reports what it does (`createMusic`'s `report`: playing with its track and level, refused for want of a press, held, paused). The audience's window sends it over `slidev-stage:sound`; the presenter's window shows it as one line, with the effects' context when held and the output; the audience's window shows "Click once to enable sound" while the music is refused. Not under the recorder or in print. Venue scenario `music-refused-shown` (also in the WebKit job).
- **What plays follows an output change** (stage). `setSinkId('')` on each playing media element that has it; the music's element without it (Safari) is loaded again and plays on from its time. Up to rc.10 only the effects' context followed (`followOutput`). `music-follows-output` checks it.
- **The check's sound line tests the music's path too** (stage). Two tones: 660 Hz from an `<audio>` element, as the music and the clips play, then 440 Hz on the effects' context; `Y` both, `1` / `2` only the first / second, `N` none; a refused music tone says to click once in the projected window.
- **The engine review's fixes before the tag** (stage, player, visuals):
  - the music follows an output change through `music.follow()`: the current track only, not one being primed, held or fading out (a reload of a retiring track could leave it playing at volume 0, audible on iOS); a reload plays through the music's own play, so a refusal is reported and waits for a press, and a failed load says `paused`. An element with `setSinkId` goes to `'default'` and back (`resink`): `setSinkId('')` on an element already on `''` did nothing;
  - a refused track the deck lets go (a slide without music) is faded to 0 and says `paused`, so the audience's hint goes; the next press no longer starts it on a later slide. A play that fails for another reason than a press says `paused`;
  - the presenter's line is red only for a refusal and for no audience window (`data-state="absent"`, was `none`); `Music: none` is not;
  - Lithuanian words for the line and the hint by the deck's language (`STATUS_LABELS_LT`); a `@media print` rule hides both; a route change draws them again (`refreshSoundStatus`);
  - the check's music tone gives up after 2 s instead of waiting on a play that never settles;
  - tap-to-play (player) hands the key it uses to the stage's music press before stopping it (a Safari window whose one press was a key kept the music locked), and takes the click after a used `pointerup` (the native ▶ paused the clip it had just started);
  - an object's own `tier` counts under the recorder only: live, the tier the machine was measured to hold stands;
  - `<AtClipEnd>` shows its content when the clip fails (`error`, also a `<source>`'s), as at its end;
  - `<AugustasLabels>`'s fallback words take the deck's `stage.options.fov` when there is no stage canvas (no WebGL).
  - Library `<AtClipEnd>` (slidev-addon-visuals) takes the place of a deck's own `app.component('AtClipEnd')` once the deck lists the addon: LPPM's copy goes when it bumps.
  - Open: two audience windows on one origin (another deck's tab, `/overview`) both report and the line follows the last; a rebuild strands steps pending at world times; Escape uses up a tap without starting the clip, and two refused players on one slide share one press; a `<StageSteps :at>` step can undo a later click's value for the same name.
- **One window owns the clips' sound; the audience window says whether it has had a press** (player, stage; LPPM, 21 Dec 2026, after the talk). The audience's report carries `armed` (`navigator.userActivation`; null where the browser does not say). Without a press there the presenter's line reads `No press in the audience window yet: click once there` (red, `data-state="unarmed"`) from the cover on, and the audience's window shows `Click once to enable sound` while a presenter's window is open (it asks every 2 s); a deck run in one window shows no hint before its first press. Once an armed audience window reports, the presenter's window plays its clips muted (`components/video-dust/sound-owner.js`): up to now each clip sounded in both windows, heard twice, and the presenter's copy hid an audience window whose clips were paused on their sound and whose music was refused. With no report (a deck without the stage, no audience window, a browser that does not say, no press there yet) the presenter's clips keep their sound. Venue scenario `clips-heard-once` (also in the WebKit job).
- **`SLIDEV_STAGE_AUTOPLAY=gesture`** (stage tools): the toolkit's Chromium under Chrome's own autoplay rule, so a walk or a probe can see the music refused; the default stays `no-user-gesture-required`.
- **`slidev-videos pull` keeps a newer local plate.** A plate (a `generated` entry) whose local file differs from the release's is kept, with a line saying why, when it is the take the talk's `videos/plates.json` records (its size) or was written after the release's asset was uploaded (gh's `updatedAt`); `--force` takes the release's. `pull --no-plates` leaves the plates alone and pulls the clips only. LPPM's second worktree ran `videos:pull` to get its clips local and it replaced the plates just recorded with the release's (the LPPM harvest's T5, the toolkit half; `pnpm talk open --lane` is the talk CLI's).

- **`slidev-stage-check` warns `unused-type`**: a type the deck's own `setup/` registers (`registerBuilder`) that no station's object uses and no slide or page names as a type (`type: <t>`, `type="<t>"`). An addon's types are not counted. LPPM installed eight such types on every load (`kgrains.js`'s seven and `pentaquark.js`'s `kpentaquark`); the check names those eight there, and six in MasterTalk (`histogram`, `pairs`, `streams`, `ghost`, `quintet`, `spark`). A warning: the exit code is unchanged.

- **The model-name check reads messages from its own landing on** (`scripts/model-names.json` `messagesSince`). A commit committed before 16 Dec 2026 23:55 (+02:00) is not read, so merging the v1 line into `main` does not fail on messages that only a force-push could change. Tracked files are read as before. Such a commit is skipped only when it is also an ancestor of `origin/main` or has no ancestor committed after the cutoff, so a commit given an old date on top of newer history is read; the summary line counts the skipped messages, and `--verbose` lists them.

- **`slidev-videos queue`, the render slot as a queue** (`feat/render-queue`).
  Four sessions on one machine waited 10–15 min on
  `flock /tmp/slidev-stage-shots.lock`, blocked and blind. `queue submit`
  prints a job id at once; one detached worker runs the jobs by priority
  (the talk CLI's: deploy/ready, record, shots/review, the rest), then
  submit time, under the same flock, so hand-run flocks still exclude it.
  `queue wait ID [--timeout S]` follows the log and exits with the job's
  code (75 on timeout); `queue status [--json]` names the holder (the
  queue's job, the talk CLI's `<lock>.who`, or a bare flock's pid and
  command), the queue with ETAs from the median of done jobs of the same
  name, and the last 10 finished; `queue cancel ID`; `queue run [--wait-max S]
  -- CMD` is submit + wait, the one-line replacement for `flock <lock> CMD`.
  A worker that dies leaves its job `failed` ("worker lost"); racing
  submits start one worker; jobs are kept 7 days. A job file stores an
  allowlist of the submitter's environment plus `--env`/`--env-from-shell`;
  tokens, keys and secrets are never written. Stdlib only.

- **The queue's worker no longer inherits its submitter's descriptors.** Under
  `flock <lock> slidev-videos queue submit …` it kept flock(1)'s fd on the
  render lock, held the lock after flock exited and then waited on its own
  flock: the queue and every bare flock deadlocked. It now closes fd 3 and up.

- **`slidev-videos pull` no longer keeps a truncated plate.** gh downloads into a
  temporary directory beside the file, moved into place only when gh exits 0;
  and a plate smaller than the release's asset is not kept as "newer" unless
  it is the take `videos/plates.json` records.

- **Queue hardening.** A job's command gets SIGTERM from the kernel when its
  worker dies (Linux `PR_SET_PDEATHSIG`); an error on one job fails that job
  and the worker goes on; queued jobs older than 12 h or from before the boot
  expire when a worker starts (`status` lists them). Cancel and Ctrl-C send
  SIGKILL 10 s after SIGTERM, and `run` returns once the slot is free. The
  secret filter also refuses PASS, PASSWD, PAT, AUTH, APIKEY, API_KEY,
  CREDENTIAL and COOKIE; tickets and `<lock>.who` are checked by pid and start
  time; flock holders are matched by device and inode.

- **`useStageLayer()` and `<NoWorld>` (stage, harvest E8).** `useStageLayer()` returns a read-only ref of
  `html[data-stage-layer]` (`world`, `world-floor`, `plate`, `living`, `still`; `''` until the stage mounts), kept by
  one `MutationObserver` for the page whichever copy of the package asks (`stage/stage-layer.js`). `<NoWorld>` renders
  its slot only on `plate`, `living` or `still`, with no wrapper; `noWorld(layer)`, `WORLD_LAYERS` and
  `NO_WORLD_LAYERS` say the same rule. All exported from the package; `<NoWorld>` also as a component a slide uses
  without an import. LPPM watched the attribute with an observer of its own (`setup/motion.js`) and keyed `.dom-only`
  on it in CSS.

- **`space.station(id)` (stage, for harvest L1).** The engine's API gives a station as the deck placed it:
  `{ id, pos, objects: [{ type, name, pos }] }`, copies, or `null` for no such station. The library's
  `<VisualAfterClip station="rings">` reads its visual's place from it in place of a hand-written `:origin`.

Three stage bugs that LPPM's audio and finale sessions found (16-17 Dec 2026, `talks/2026_12_21_LPPM/CLAUDE.md` and
`scripts/starfire_lhcb.py` in the talks repo).

- **World labels drawn again once their face is in (stage).** A label or a text (`stage/labels.js`: the `label` and
  `text` objects, every builder's names, the hadron plugin's) was drawn to its canvas once, at build; drawn before the
  deck's web font had loaded it kept the fallback face for the talk (LPPM's slide 11: three names at weight 600 before
  any Space Grotesk face had come; the talk put words on the page instead). When `document.fonts` says the face is not
  in for the label's characters, it is asked for, and once in the label is painted again on a new canvas and texture,
  the sprite set to its new proportions; a label let go meanwhile is left alone. `labels.js` is the stage's only text
  drawn to a canvas (the emblem draws images, the halo and the living layer dots); a test keeps it so. As the library's
  hex-board 1.0.1.
- **A drop slide's arrival leaves another piece at its level (stage).** LPPM's finale tag (`src` and the drop's file
  the crescendo, `level` 0.85, the drop on the clip's clock) arrived with the Starfire bed playing at 0.15, and the
  tag's arrival faded whatever played to its own level: the bed rose toward 0.85 at the slide's entry, while the drop,
  counted on the clip's clock (which starts when the clip plays, up to ~1.5 s later), was to duck it at 5.5 s. The talk
  held the bed with a second tag. On a slide with a `drop` the level is the drop's: a track playing that is not the
  tag's own `src` keeps its level until the duck or the cross-fade (`arrivalOf`). A slide without a drop, and a drop
  slide whose own piece plays (Tokyo's), as before. LPPM's second tag can go.
- **`musicClock` on the music as it plays out (stage).** The track clock's anchor (context time less element time)
  was one reading, the first after `playing`, while the element's output starts and its time crawls and catches up;
  it was taken again only when 0.3 s off. Measured in Chromium on this module (a click in the track, a Web Audio click
  scheduled on `musicClock`, the machine's output recorded): the clock ran 87-106 ms ahead of the element's time for
  the whole track and crossed a second 93-123 ms before it was heard; a Web Audio voice on it, itself heard the
  context's ~0.1 s output delay later, came 1-22 ms early (LPPM's boom: 33-39 ms). The anchor is now the median of the
  element's readings over the last 2 s (those of the first 0.3 s after `playing` only while there are no others); it
  follows them at once for 1.5 s, then moves at most 2 % a second (the clock never steps back), and a reading 0.3 s
  off (a seek, a stall) is taken at once; while the element waits for data its own time stands in. Measured the same
  way: within 3 ms of the sound 4 s in, 17-40 ms late at 2 s (on this workstation's audio output the element's own
  time wanders by up to 90 ms in its first seconds). `space.clock: music`, the drop's clip nudge and the accents read
  it. New: `musicVoiceAt(src, s)`, the effects context's time at which a Web Audio voice started sounds on `s` seconds
  of the track, and `musicLatency()`, the context's output delay it takes off (`baseLatency + outputLatency`; Safari:
  the output timestamp; else 0; nothing over 0.5 s believed).

For `visuals render` (the LPPM finale study, `docs/visual-engine/finale/finale-study.md` §3.8 on feat/shot-render):

- **The event log (stage).** `emitEvent(name, detail?, { world }?)` records `{ name, world, slide, click, detail }`
  in the page's log (`world`: the world clock's t, or the instant a builder worked out) and dispatches
  `slidev-stage:event`; `stageEvents()` and `window.__stage.events()` read it, oldest first; cleared when the world is
  built again. The stage logs `slide` at each opening. The lhcb `detector` logs its collision at the world times its
  shader uses: `start` (detail `{ at, cross }`; no run-in, so the crossing is the start), `cross` and `crossing`,
  `flyout` (the first frame after it at more than 0.6 of the world's pace), `bloom` (the front's first light on a
  grain), `cascade` (the hits) and `let-go`. The finale's crossing was found from a step in the frames' mean luma, up
  to five frames late in slow motion; the library's lhcb-shaded and the lhc-collision unit can log through
  `emitEvent` (a visuals change).
- **Starts at a world time (stage).** `setStepAt(name, k, t)`, and `<StageSteps :at="{ 14.92: { collision: 1 } }">`
  (world seconds after the slide opened, dropped on leaving). The step lands on the first frame at or past its time and
  carries that time (`stepper().at`): the detector starts its front at the instant, not on the next frame. The finale's
  collision was started by a 50 ms poll on a fallback timer.
- **Seeded asynchronous builds (stage).** A build that waits for its data (a fetch, a decode, the gate) draws from a
  stream of its own (`ctx.random(key)`, `ctx.seeded(key, fn)`; `seededRandom`, `withRandom`), keyed by the object and
  seeded with the take's seed (`globalThis.__stageSeed`, the recorder's `--seed`). The detector and the emblem use it.
  The finale's takes differed (SSIM 0.75 at 3 s) where a takeover drew its grains whenever its data came.
- **A tier per object (stage).** An object's `tier: N` builds it at tier N or a fuller one, whatever the deck's.
- **The recorder (stage).** `--events PATH`: the event log over the takes as one JSON array `[{ name, frame, t, world,
  slide, click, detail, take, clicks }]` (`frame`: the take's frame on which the world clock first reaches the event;
  `t = frame / fps`, output seconds; `world`, world seconds). `index.json` gives each segment its `events`, `world0`,
  `opened`, `lead` (the world seconds the slide had run before the take's first frame: 0 for a slide opened by the
  page's load) and `frameSha1` (each frame's picture hash). `--from-frame N --to-frame M`: a partial take, the
  clock stepped through every earlier frame unseen. `--seed` seeds the stage's asynchronous builds too.
- **Takes the same, frame for frame (stage, recorder).** The world stepped on every animation frame, whose phase
  against the take's frames followed the instant the page's load ended (a millisecond or two apart): two takes of one
  recipe had the same world time on each frame by different steps, and the dust and the halo drew a level or so apart
  in every frame (half the takes, on llvmpipe and on d3d12). Under the recorder the world now stands at 0 until the page
  has loaded (`__stageRecGo`), then steps once for each frame of the take's, by exactly its time, and an animation
  frame's time is put on the take's frame grid. Five takes each of the events deck and the example's slide 3 on
  llvmpipe, and four on d3d12, are the same pixels. On a take's frame i the world has run `lead + (i + 1) / fps` since its slide opened, at rate 1.
- **Documented, not changed:** the world's time is a right-hand sum over frames; at rate 1/12 over 16 ms frames it lags
  the integral of the rate keys by about 0.09 s of output (README, *The clock*).
- Tests: `test/events.test.mjs` (the log, `setStepAt`, the detector's events at its shader's times from a synthetic
  .bin, the flyout after a slow motion, seeded builds, the tier); the stage smoke records `example-lhcb/events.md`'s
  slide 2 (built with the example): the crossing set for 1.5 world s after the opening lands on its predicted frame, the
  log has start, cross, flyout and bloom, two takes with one seed have the same frame hashes on llvmpipe, and `--from-frame 10 --to-frame 14` gives frames 10-14 of the whole take.

From LPPM's harvest:

- **Tap to play (player, E11).** A clip slide opened straight on an iPhone stayed stopped, and a tap did not start it.
  A refused start (a play() refused, or a muted clip paused as its sound came on) arms one press on the page that
  starts the clip with its sound and is used up by it, so the deck does not also advance (`components/video-dust/
  tap.js`; `html[data-video-tap-to-play]`). Tests: `test/tap.test.mjs`; the venue scenario `clip-tap-starts-on-cold-
  open` under an iPhone rule (every play() without a press refused, muted too). Not yet in the CI's WebKit list, and
  wants one check on a real iPhone.

Not tested headless: the music's sound on a Mac, over HDMI, or in Safari (this machine's output is WSLg's; WebKit
reports no `outputLatency`); whether an accent's level change, set on the element's volume, is heard the element's
output delay after its second (not measured; an accent may land that much late now that the clock is no longer early);
the label redraw in a real deck whose font comes late (the unit test fakes `document.fonts`).
For this repository (CI; nothing a deck sees). From the LPPM retro's CI data (13–16 Dec 2026: 887 of 1,739 job-minutes
in attempts that did not pass; of 27 failed job attempts 14 flakes and 4 infrastructure; 6 of 17 green runs green only
on a manual re-run):

- **The flaky list** (`packages/stage/scripts/flaky.json`, `scripts/flaky.mjs`). A listed venue scenario or fidelity
  gate that fails runs once more in the same process and passes as "passed on retry"; the suite's last line counts the
  retries ("1 flaky retry"), each retry is a `flaky-report` JSON line (appended to `$STAGE_FLAKY_REPORT`), and the
  stage and WebKit jobs put them in their job summary with a warning annotation. A scenario not listed never retries;
  a listed one that fails twice fails the suite. Each entry names its evidence (CI run/attempt), the date, an issue and
  `until`, at most 45 days on; past it the entry is ignored and the suite warns. `STAGE_FLAKY_FORCE=name[:n]` fails a
  scenario's first n attempts to rehearse it. Listed: the venue suite's `clip-flag-cleared-at-the-cap` (no first frame
  in 15 s behind the shaping server; CI 49384882949/2, 49660784096/1; issue #3) and the fidelity gate's comparison past
  the cross-fade, `seamless-vs-world-past-the-cross-fade` (SSIM 0.9140 and 0.9207 against 0.97 on code that measured
  0.9957 and 0.9998 on a re-run; 20 of 22 runs 0.983–1.000; issue #4). Its threshold stays; its retry takes its two
  pictures again on fresh pages, not the whole 20-minute gate. The other flakes of the retro were fixed in rc.9 and are
  not listed: `clip-seek-at-end-does-not-advance` (E14), `music-after-one-early-press` (E15), `light-mode` (E16),
  `clip-controls-on-demand` (the presenter's `V`), `music-clip-at-on-arrival` (its press waits for the cue).
- **apt.** Each job drops the runner's `packages.microsoft.com` source before any `apt-get update` (it answered 403
  three times: CI 49248894125, 49736343678, 49804326024); `apt-get` and `playwright install --with-deps` are retried
  up to 3 times, 20 s and 60 s apart (`.github/ci/`).
- **A superseded run cancels itself** (`concurrency: ci-<ref>`, cancel in progress).
- **No model names** (`scripts/check-model-names.mjs`, in the addon job): the tracked files and the commit messages of
  the pushed range (a push's before..after, a pull request's base..head, else the nearest tag..HEAD). The names and the
  spans let through (the commit trailer, `CLAUDE.md`, `.claude/`, the audio codec) are in `scripts/model-names.json`.
  Its first run found two comments that named the codec after a slash with VP9; they now say "VP9 video, Opus audio".

## 1.0.0-rc.9 — 2026-12-16

From LPPM's harvest (16 Dec 2026, `docs/visual-engine/harvest-lppm.md` on the visual-engine branch: E1–E5, E7,
E10–E16, W1–W3) and the review of what came of it. Each item replaces something the talk wrote around the engine or
fixes what the review found.

Fixes from the rc.9 review (runtime):

- **A guard step up no longer reads as heat (B2).** The heat meter's baseline could be taken while the guard stood at
  0.5; its step back up then raised frame times by design and read as heat (on the review's 120 Hz laptop at 180 s: a
  rebuild a tier lower, and the second time recorded mode to the end). Each guard step starts a new baseline.
- **The guard's blame window (L1).** A step down blamed a step up only within 6 s, two windows; a load turning heavy
  3.5 s after each step up flipped the guard 37 times in 300 s. It now blames the step up until the new step has had
  its four good windows, and failures decay (one per 300 s without a blame).
- **A dip on one clock (S3).** The cut ran on the world's clock and the black on wall timers: at 3 fps the cut came
  as the black opened. One timer now marks the page black, lands the steps and cuts. Leaving a dip slide before its
  black drops its deferred steps (L3); a click while the camera holds is cut to, not flown to (L4).
- **Shots of a dip slide (S2).** `slidev-stage-shots` waits for a dip's black to open before it ends the transitions;
  a shot came out black with its after-dip words hidden. The example has a dip held 4 s (slide 10); the smoke shoots it.
- **`guard: 'hold'` from the address only (S4)**; the check's new `bad-value` warning names a deck's `guard: hold` or
  `watchdog: false`, and a slide's `dip` or `rest` the stage would drop (L8).
- The smoke's guard step up runs on a small page at the floor tier and must happen (S7).

For a deck (stage, videos):

- **The frame-rate guard steps back up (stage, E1).** It only stepped down: LPPM's slide 3 (four looping videos over a
  black world) held frames near 30 a second, the guard stepped the pixel ratio 1 → 0.7 → 0.5 within 5 s, and every
  later slide ran at half resolution with half the dust, the watchdog armed for the rest of the deck (three frames
  over 250 ms on any later slide handed it to its plate). Now a 2 s window is down (slow frames fill half of it),
  good (under 10 %) or neither; four good windows in a row step up one, never sooner than 10 s after a step down; a
  step down before the step up has had its own four good windows backs the next step up off 30 s, then 120 s, then
  holds it, and a failure decays after 300 s without a blame. Each step starts the heat meter's baseline over.
  One setter steps both ways and gives the dust back below stage 2, so the watchdog judges only while the guard is at
  2. A rest starts the guard's window over. `holdQuality()` holds the guard at full (it set stage 2 before, which
  now means half resolution). The check counts steps down; `.stage[data-stage-guard]` and the `guard` event say each
  step; `__stage.frameDelay(ms)` sets slow frames at run time for rehearsing it.
- **`?stage-guard=off|hold` (stage, E2).** `off`: the guard does not step (the watchdog judges at once, as under a
  broadcast look's `guard: false`); `hold`: neither the guard nor the watchdog steps, as `__stage.holdQuality()`.
  From the address only: a deck's `guard: 'hold'` is read as `true` (it would keep the watchdog off for the talk).
  LPPM's rehearsal check was reading `__stage.state().dpr` by hand.
- **`space.rest` and `<StageRest />` (stage, E3).** A slide whose picture is the page's own rests the world under it:
  after 0.6 s (or `rest: <s>`), once the camera has landed and the rate and ambient ramps have run out (2 s past that
  at most), the world stops drawing where it is; the next slide wakes it at once. Its own state in the stage's rest
  condition, not the videos addon's cover event, so no event order to get right (LPPM's RestWorld.vue sent a cover
  from a 0 ms timeout so it landed after the clip slide's uncover). Never under the recorder. `__stage.state().rest`.
- **`ctx.layer(name)`: picture layers (stage, E4).** A builder's scene drawn with the world's camera into a
  multisampled target and laid over the finished frame (after the finish and the overlay, kept last), or over the
  screen with post off; once a frame, on frames some user asked for (`L.frame()`). `L.away` follows a rest and the
  stage's layer (`space.setAway`); while a picture shows the paper grain fades out (the `picture` event; a class on
  `.grain`). `space.layer(name)` for a component; `PICTURE_BLEND` exported. The library's hex-board reached the
  composer through `canvas.__space`, MutationObservers and inline styles on `.grain`; it moves to the hook later.
- **`space.dip` (stage, E7).** `dip: true` (0.5 s down, 1.1 s black, 1.6 s up) or `{ down, hold, up }`: the stage
  draws the black over the slides (`StageDip`, from the global-top layer), holds the camera where the slide before
  left it until the page is black, then cuts to the slide's pose or path (at the path's time since the slide opened;
  no copied key, no flight), lands the slide's steps (frontmatter and `<StageSteps>`) when the page is black, and
  marks `html[data-stage-dip]` down, hold, open (`.stage-after-dip` words come as it opens). The audience's window
  only. A plate and a still never carry the black: it is in the list of what the stage draws live over the world
  (`STAGE_OVER_WORLD`, with the scrim, the paper grain and the HUD), which the recorder's text-free pass and
  `slidev-stage-shots --stills` hide; in the fallback the live black plays once over them. Replaces `<BlackDip>`, its
  three copied hold keys, the `.after-dip` CSS and a step left on so a form would not vanish before the black.
- **A path's hold key holds (stage, W2).** Two equal keys in a row (pos and look within 1e-6) make a constant
  segment, and the segments either side meet it at rest, as a path's own start and end. One hold key before a far key
  made the camera swing back about 7 % before leaving, so LPPM wrote the hold pose three times.
- **Plates per click, and a plate index (stage, recorder; E5).** Without a world, LPPM's slide 10 showed its click's
  channel field only as a still of its own, because a plate was the slide before its clicks. The recorder now films a
  plate for a click on which the world changes (`NN-cK-plate.mp4`: the stage's steps, pose, stop or station differ
  before and after the click), beginning on the world as it stood at the click before; a click that brings only text
  gets none (under `--plate-only` no take at all, `textOnly` in the edit list). `--clicks world` takes only the clicks
  that change the world. `--plate-index PATH` writes the plate index the stage reads, the deck's `public/plates.json`
  (committed): `{ version: 1, plates: [{ slide, click, file, seconds, fingerprint, world }] }`, one entry per plate; a take of
  the whole deck replaces it, a take with `--slides` replaces those slides' entries; `--fingerprint` (a string, or a
  JSON map of slide to string) is stored with each plate of the take. The stage reads the index once a page, the first
  time a plate is wanted, and plays the plate of the deck's click (the highest click at or below it with a plate, else
  the slide's own): a forward click onto it plays it from its start, a click back or a jump holds the plate standing
  then at its last frame, a back-step into the slide holds its last click's plate. `html[data-stage-plate-click]` says
  which. A deck without an index keeps the rule of before, with no click plates.
- **A slide the plate index does not list is never asked for a plate (stage; E16).** Its layer goes to the living still
  at once. Before, a slide was known to be a clip's only once its page had drawn, and a page not drawn in 1.5 s was
  taken to have a plate and asked for one: on a slow runner the clip slide's layer stood at `plate` until the 404 came
  (the venue suite's `light-mode` flake; CI 49669508175 went green on a re-run). The 1.5 s rule stays for decks without
  an index. The index is asked for with a 15 s bound: under load a shorter one fired before the answer was taken in,
  and the deck fell back to the old rule. A listed slide is still asked for only once its page shows no covering clip
  (or past its wait), and each plate carries `world`, the stage's hash of its slide's `space` and `steps` when it was
  recorded; a listed slide whose world the deck no longer has is taken as not listed (review L2: an index taken before
  slides were inserted fetched a clip slide's plate under the clip, the MasterTalk bandwidth failure).
- **A music-synced plate slide keeps its click's plate on the music (stage).** `recorded: { kind: plate, music }`
  steered the slide's first plate, so on a slide with click plates the plate on screen ran free. StagePlate marks the
  current plate's element `data-current` (the plate of the deck's click, as it picks it), and that is the one kept on
  the music. A click's plate counts from its click (review S1: it was steered by the slide's origin, so a click 20 s
  into the music asked a 6 s plate for 18 s and seeked it to its end): its origin is the music's second less the
  plate's own time when first seen playing (`syncOrigin`). The watchdog's hand-over plays only the slide's own plate
  from the slide's second; a click's plate holds its settled world (`fromEntry`).
- **One press before any music still unlocks it (stage).** The listener that unlocks the music on a press
  (`music.unlockAll()`, rc.8) was installed by the first `<StageSoundtrack>` to mount. A talk opened on a slide with no
  music near it got its one press in the audience's window (to go full screen) before any soundtrack had mounted, and
  under Safari's rule every track after it was refused: the venue rules of Licėjus and MasterTalk. The stage now
  installs it at its boot in the audience's window, once a window (`installMusicPress`, `stage/soundtrack.js`); a
  soundtrack installs it in a deck without the stage. The presenter's window and print unlock nothing; `sound: false`
  still silences only the stage's own voices, as before.
- **The player says what its end logic made of a clip's end, and a key's seek counts its grace from where it lands
  (videos; E14).** Once `ended` has been decided, the player's root carries `data-video-end` (`advanced` or `held`) and
  `data-video-end-reason` (the rule's, `video-dust/advance.js`), cleared as its slide is entered again. `]` seeks a hair
  before the end, where the clip ends at once; the press was stamped when it was made, and a seek that took longer
  than the 500 ms grace on a loaded machine let the clip's end go on to the next slide. The seek is now stamped again on
  its `seeked`.
- **`slidev-stage-shots --probe` times every frame (stage).** It reported only frames a second over 2 s, which the
  display caps at 60 and which hides a single slow frame, so the rule "no frame over 100 ms on arrival at a slide"
  (the venue hitch of 8 Dec 2026: 233 ms on arrival, 267 ms on an SVG-heavy slide) could not be checked, and the
  visual library's gate reported it "not run". Now each slide is probed as the talk comes to it: the page settles on
  the slide before at its last click, changes to the slide on the real clock, drawing, and records the start of every
  animation frame through the fps window and the camera's landing. Each report line carries `probe.frames:
  { arrivalWorstMs, worstMs, p95Ms, n }` (and `arrivalN`, `worstAt`, `landedFrame`, `from`, `sync`): the arrival is the
  first 30 frames after the change, or all up to the camera's landing when that is later. A frame lasts from its
  start to the next one's; after each callback that drew, the probe reads one pixel of the world's drawing buffer
  (`readPixels`; WebGL's `finish()` only flushes in Chromium), so the GPU's work falls in the frame that asked for
  it, as the library's scene cores time theirs. Only under `--probe` (`--no-gpu-sync` turns it off); on the example
  deck it cost no fps on d3d12 (a 3–5 ms wait a frame) or llvmpipe. `--probe-hitch MS` rehearses a slow frame on
  arrival through the engine's `frameDelay`. `probe` in a probe line is an object now (it was `true`); `fps` and
  `engineSecPerSec` stay, measured over the same 2 s window, 0.8 s after the change. The log flags an arrival frame
  over 100 ms; the exit code does not change. The example's slide 3 shows one frame of about 85 ms on arrival on
  d3d12, nearly all of it the GPU's.
- **`slidev-stage-check`: two wiring warnings and the addons' types (W1, W3, E13).** `absolute-look-target`: a
  station whose `look.target`, an offset from its `pos`, reads as a place. The target is read both ways, each by the
  station nearest to it: where `pos + target` is more than 30 from `pos`, it warns when the target alone lands within
  30 of a station (its own or another), or when `pos + target` lands more than 30 from every station while the target
  alone lands nearer to one; an offset that looks across at another station is left alone, and so is a station within
  30 of the origin, where the two readings are one (review S5: a hub at the origin looking across at a station was told
  to write the vector it had). On LPPM's space (origin/main,
  16 Dec) it names `lhcb` and `lis` (their offsets land on the `results` and `channels` stations), `rings` (47 from its
  `pos` as a place, 812 from every station as an offset) and `channels`; a first cut by distance alone missed `rings`.
  `step-left-on`: a form a step put on on an earlier slide, not set again since, whose station is not the one nearest
  to where the slide's camera looks at its end, or stands more than 30 from it, and inside the camera's far plane
  (400), and in view: under half the view's diagonal off the camera's axis (`stage.options.fov`, 50, at the deck's
  `aspectRatio`: about 43.6° at 16:9) plus 5° and the form's radius as seen (review S6: on MasterTalk, origin/main
  ccdbf1c, slides 15 and 6 warned of forms 77° and 75° off the axis, off screen; now only Innoday's slide 27, 36°, of
  the three); named once per form and the slide that set it. A first cut by distance alone missed LPPM's slide 9 as it was
  before the talk put the board away by hand: the team station stands 20 from the globe. An addon declares
  the builder types it registers in its `package.json` (`"slidev-stage": { "types": [{ "type", "fields",
  "enterable" }] }`), and the check reads the deck's `addons:` for them: a deck no longer needs `--types` for a
  library's types. `addon-types` warns of a declaration it cannot read.

For this repository: the example deck has a rest slide (8) and a dip slide (9); the stage smoke checks the rest, a
picture layer's pixel with post on and off, the dip's hold, cut, step and marks, and under `stage-force=no-webgl2` the
dip's black played once over slide 9's plate; it also checks the probe's frame times and an injected slow frame.

The venue suite: `clip-seek-at-end-does-not-advance` (E14) waits on the seek's `seeked`, the clip's `ended` and the
player's `data-video-end`, 20 s each, instead of fixed sleeps, and wants `held (pressed)`; its control wants
`advanced`. `music-after-one-early-press` (E15) presses once the page listens for a press (now from the stage's boot;
a fixed 1.5 s came before slide 2's soundtrack had mounted under load, and nothing was unlocked), and waits up to 15 s
for each track's `playing` event of its own file since its last pause (review L6: a spare's silent unlock and a
priming play counted; `scripts/venue-page.mjs`) (and the track unpaused, unmuted, moving, above 0) instead of `currentTime > 0.05`
within 3 s; it still fails on any play refused after the one press. `light-mode` serves the plate index and wants
slide 3 on the living still within 3 s, its plate never asked for. New: `stale-index-asks-no-clip-plate` (review L2: an index
listing clip slides 3 and 5 and slide 4 with another world; under no-webgl2 none of their plates is asked for, slide 4
stands on its living still); `no-webgl2-click-plate` (slide 16 of the venue
deck, a world click and a text click: the click plays `16-c1`, the text click keeps it, a click back holds `16` at its
last frame, slide 15 and `16-c2` are never asked for, and the element marked current is the click's plate);
`record-click-plates` (the recorder writes `16-plate.mp4` and `16-c1-plate.mp4`, no `16-c2`, and merges slide 16 into
an index, keeping the other slides' entries); `music-press-before-any-soundtrack` (slide 7 opened, one press there
before any soundtrack has mounted, then slide 2's `start` music and slide 13's clipAt music by the hash, none refused;
it fails on rc.8's code, and runs in the WebKit job too).
- **`V` in the presenter's window flips the audience's control bar (stage).** The audience's window answers with the
  state it made and the presenter's clip follows it. Before, a `V` pressed before the presenter's own player had
  registered left that player hidden while the audience's bar showed, and the next `V` sent "show" to a bar already
  showing (`clip-controls-on-demand`, an older flake, CI 49660784096). A two-window unit test holds it.

## 1.0.0-rc.8 — 2026-12-07

The package versions inside this tag still read 1.0.0-rc.7: they were not bumped for it. A talk pins the tag,
`v1.0.0-rc.8`.

- The clip being watched loads first (videos, stage). A clip on the current slide now counts as settled once it has
  12 s buffered past its playhead (or to its end), or the browser has stopped fetching it of its own accord, not at
  its first frame; until then the next slides' clips wait with `preload="metadata"`, and html[data-video-buffering]
  is set (`components/video-dust/buffer.js`). The soundtrack reads it: a press primes only the current slide's clipAt
  tracks, and the next slide's when no clip is buffering (before, every press primed every clipAt track in the deck,
  and a prime loads the file in full); a drop's or a click's file waits for the clip. Found on MasterTalk's live deck,
  7 Dec 2026: on a 12–20 Mbit/s line its 4-min zoom (≈8 Mbit/s) stalled again and again in its first 20 s under ≈31 MB
  of music, the next clip and data loading beside it. Its local build, throttled in Chromium: at 20 Mbit/s 3 stalls in
  the first 13 s on rc.7, none in 40 s with this; at 12 Mbit/s 4 stalls (≈20 s frozen in the first 27 s) on rc.7,
  3 short ones (≈4.5 s, all in the first 8 s) with this.

Fixes from the review of the above:

- **One press unlocks every track, and the tracks made after it (stage).** The change above had a press in the
  audience's window unlock only the current and the next slide's clipAt tracks; rc.7 unlocked all of them. When the
  talk is driven from the presenter's window, or by a clicker focused on it, the audience's window may get one press
  (to go full screen) and no more; Safari refuses a play outside a press, and the music waited for a press that never
  came. That held for drop, onClick and `start` tracks before this release too: a drop crossfades from an animation
  frame, and a click may be taken in the presenter's window. Now each press in the audience's window unlocks every
  track there is and 12 spare elements with no track yet (`music.unlockAll()`); a track made later (a slide mounted
  after the press, a drop's or a click's file, a `start` track) takes a spare. Safari keeps an element's unlock when its
  source changes. An unlock plays the track's own file at volume 0 only when that file is loaded and the volume holds
  at 0; otherwise it plays 50 ms of silence (a WAV in the page) and then gives the element its own file back, or none
  if it is not yet wanted. So a far track's file is not fetched, and iOS and iPadOS, which ignore an element's volume,
  hear nothing. The play is not muted: Safari does not count a muted play. An unlock that has not settled in 3 s (a
  stalled fetch) is given up and tried again on the next press. The current and the next slide's clipAt tracks are
  still loaded on a press, as before. On the venue deck in Chromium, one press on slide 2 unlocked both cues and none
  of slide 14's 2.4 MB track was fetched; after one press on slide 1, slides 2, 13, 14 and 15 brought by the hash alone
  each played their music (`start`, two clipAt tracks, a drop, a click's file), none refused under Safari's rule.
- **A slide's files load ahead only near it (stage).** A drop's and a click's files waited for the clip, but every
  slide's did so at once (all slides mount within ~3 s), so the whole deck's files started together when the flag
  cleared. Now a slide's drop, click and clipAt files load while it is the current slide or the next, once no clip is
  buffering. The next slide's clipAt track so loads no later than the current clip settles, and a press that goes on
  to the next slide (→, Space or PageDown at the slide's last click; ↓ or ⇧→ at any click) primes it whatever the clips
  are doing.
- **A clip that cannot get its buffer stops holding the others back (videos).** A network or decode error after
  `loadeddata` leaves `networkState` IDLE, so the fallback chain lets it be and its status stays 'ready'; its buffer
  never grew, no `suspend` came, and html[data-video-buffering] stayed set until the slide changed. A clip now also
  counts as settled after an `error` with a MediaError or an `abort` once it has its first frame, and in any case
  20 s after its slide became the current one (`SETTLE_CAP_MS`; a fetch that stalls for good sends no event that says
  so). On the venue deck, slide 7's clip with its fetch held past 150 KB kept the flag until 20.0 s, then let it go.
- **A `suspend` counts only after a second idle (videos).** Chromium fires one as it drops its first request for a
  WebM to read the cues at the file's end, and fetches again a moment later. That suspend made the held clip above count
  as settled with 4 s of its 40 s buffered. A suspend now counts only while `networkState` is IDLE and once the element
  has stayed so for 1 s with no `progress` since.
- **The flag goes with the last player (videos).** Only the players' watchers cleared html[data-video-buffering]. When
  the current slide's only player unmounted (a `v-if` player, a `preload: false` slide) and no other player was in the
  page, the flag stayed. A player that unmounts now clears it when the current slide has no clip left to wait for.

For this repository: the venue deck has two new slides, 14 (a second clipAt track, four minutes long, no clip) and 15
(music with a drop, a click's file, and a player that goes on that click). The venue suite has a second server in front of the
first that slows or holds a file and counts the bytes it sends, and four new scenarios:
`music-cues-unlocked-on-first-press` and `music-after-one-early-press` (both under Safari's gesture rule and in the
WebKit job), `music-loads-ahead-lazily`, `clip-flag-cleared-at-the-cap` and `clip-flag-cleared-on-unmount`. Each fails
on the code before these fixes. Slide 15 also has a drop. `music-clip-at-on-arrival` prints the page's trace of presses
and plays, and the music's tracks, when it fails.

## 1.0.0-rc.7 — 2026-12-04

slidev-videos 1.0.0-rc.7 · slidev-addon-stage 1.0.0-rc.7 · slidev-addon-videos 1.0.0-rc.7 · slidev-addon-explain3d 1.0.0-rc.7

Fixes from rc.6's review of `look: 'seamless'` and of the deck check.

For a deck (stage):

- **No dim frame when the camera leaves the pose at once.** With `'seamless'`, the world grains were added to the drawing only after the frame on which the camera left the pose, while the overlay had already started to fade. On a sudden move (a path's jump, a pose set at once, recorded mode skipping ahead) one frame was darker. The world grains are now in the scene from their placing on, with each one not drawn until its turn, so they come in on the same frame.
- **The light mode keeps the cross-fade's light.** With the post chain off (the light mode, for screen sharing), the overlay is drawn straight onto the screen, and thinning it as the world grains came in darkened it twice. On the fixture the frames through the cross-fade fell to 11.2 against an end of 12.5; they now go from 36.6 to 12.5 with no frame outside the two ends.
- The element's README says that the cross-fade goes both ways only until the overlay grains are dropped. After that, coming back to the pose shows the `'world'` look until the grains are placed again. The overlay grains are dropped early when they are fewer than the world grains.
- **A takeover slide is no longer black in `slidev-stage-shots` or in a plate.** With `'seamless'`, MasterTalk's cosmic-web slide came out black in the shot tool (mean luma 2.7) while it was right live. There were two causes. First, the shot tool runs the world without drawing it and then draws a single frame, and that frame did not include the world grains (the same cause as the dim frame above). Second, the tools did not know a hand-over was still running. They photographed as soon as the world had settled and then jumped the still's dissolve to its end: with `'world'` the grains were 9 % lit at the shot, and a plate's last frame was dim (30 against 46). The takeover now marks the page busy from its arrival until its grains are fully lit and the still has gone, at most 20 s, and both tools wait for it. On the venue deck the shots of the three looks now measure 164, 45 and 41 against 167, 46 and 41 live. Each plate's last frame matches the live pose: SSIM 0.90, 0.66 and 0.96 on 8×8 blocks (the station's own moving bodies stand elsewhere in `'world'`).
- **`src="/figures/…"` works under a base.** A root-absolute `src` on `<StageTakeover>` (and the sources of `<StageDepthGrains>`) is now resolved against the deck's base. Before, it failed with a 404 on GitHub Pages, where a deck is served under `/<repo>/<talk>/`. The same deck now works in dev (`/`), on Pages and in the venue zip (`./`).
- **Music on a clip's second starts on the slide in Safari.** `<StageSoundtrack :clip-at="0">` on a clip slide stayed silent in Safari (the owner, on the deployed preview), and the music only started on the next slide. The music was started on an animation frame, outside the key press that brought the slide, and Safari refuses sound outside a press. The slide's entry now unlocks the track inside the press and starts it there when `clip-at` is 0. Every press also unlocks the tracks a `clip-at` waits on. A refused start is still tried again on the next press.
- **`slidev-stage-check` reads a `<StageTakeover>` tag whole**: over several lines, and with a `>` inside an attribute. It now warns when `:n` is not a number it can read (a bound value), instead of counting 140 000 without a word.

For this repository: the fidelity gate also runs `'seamless'` with `?stage-post=off` through the cross-fade (no step above 6, no frame outside the two ends ±1). The venue's seamless scenario counts the world grains as drawn only once they have started. New venue scenarios: `takeover-shots-and-plate` runs `slidev-stage-shots` and `slidev-stage-record --plate-only` on slides 9, 11 and 12 against the live page; `music-clip-at-on-arrival` runs on slide 13, a recorded clip slide with `:clip-at="0"`. Headless Chromium lets any `play()` through, so for that scenario the page gets Safari's rule: sound only within a press. That scenario also runs in the WebKit job. Venue slide 12's `src` is root-absolute.

To use it, a talk pins all three at `v1.0.0-rc.7` (the README's install lines).

## 1.0.0-rc.6 — 2026-12-04

slidev-videos 1.0.0-rc.6 · slidev-addon-stage 1.0.0-rc.6 · slidev-addon-videos 1.0.0-rc.6 · slidev-addon-explain3d 1.0.0-rc.6

The takeover's look for MasterTalk's opening: the switch from the zoom's last frame does not show, and once the camera moves the grains are the bright cloud the owner chose. Fixes from rc.5's review.

For a deck (stage):

- **`look: 'seamless'`** on `<StageTakeover>`: invisible at the pose, the bright cloud as the camera moves. At the pose and while the still dissolves it is `'overlay'` (the grains are the still). When the slide has a `path`, the `'world'` grains are placed with them from the same frame and camera. As the camera leaves the pose (full at 3°) the overlay grains cross-fade into the world grains: the world grains come in one by one in a random order, each fading in, and the overlay's light is the share the world has not taken yet. After that the slide is `'world'`. Without a `path` only the overlay grains are made. `size`, `gain` and the sampler's numbers are the world part's, in rc.2's units: MasterTalk's slide is `<StageTakeover src="…" look="seamless" :n="300000" :size="2.84" :gain="0.5" />` (its numbers on rc.5's `'world'`). Measured on MasterTalk's frame at 1920×1080, at 500 000 grains: at the pose SSIM 0.978 (0.964 at 300 000) against the still and mean luma within 0.11; turned 38° over 6 s at 50 fps, the mean luma goes from 37.0 to 41.2 with no step above 1.11 between frames; half way it is 38.1, between the overlay's 36.2 and the world's 43.9; every frame past the cross-fade is the `'world'` frame (SSIM 1.000).
- **The `'world'` grains' border frays as the camera leaves the pose** (and so `'seamless'`'s past its cross-fade). Seen from the side, the picture's straight edge read as a cut against the grains round it (MasterTalk's flight). Now each grain's light goes with its distance from the border, over a width that changes along it and with each grain its own threshold, so the edge thins out grain by grain; it comes in with the turn (full at 3°) and changes nothing at the pose. On the fixture at 38° the steepest luma step across the top and bottom borders is 0.99 and 0.36, against 4.12 and 4.47 without it. `'world'` at the pose is still rc.2's.
- **The cross-fade stays in the grain budget.** The two grain sets together never draw more grains than the larger set alone: the overlay set thins as the world grains come in. A `'seamless'` slide costs `n` (by the tier's share), as either look alone.
- **`slidev-stage-check` counts a takeover's grains** in a slide's grain budget (its `n` by the tier's share, 140 000 unset). Before, a takeover's grains were not counted: MasterTalk's web slide read ~443k; it now reads ~743k (takeover 300k, the talk's cosmos 280k, the dust 124k, route 38k). It also reports a `<StageTakeover>` whose `look` is not `'overlay'`, `'world'` or `'seamless'` (`bad-prop`).
- A mistyped `look` now warns in the console with the looks' names, and the slide takes `'overlay'`. Before, the warning was Vue's "custom validator check failed", followed by a wrong message that the frame could not be read.
- With `look: 'world'`, on a slow machine's hand-back (a world rebuilt on the slide, or one that booted late) the still that covers the hand-back now fades onto the grains over 500 ms instead of going at once. The `'world'` grains are not the still, so the cut showed. `'overlay'` and `'seamless'` still remove it at once.
- **An accent's call no longer fires early when the music is held.** A presenter who paused (P) before an accent's second made its call (`StageSoundtrack`'s cue) fire at once, because a paused track has no clock. It now waits, and fires at its second once the music plays again. The level change of an accent already waited (rc.4).

For this repository: the fidelity gate (`pnpm stage:fidelity`) now also runs `'seamless'` (fidelity deck slide 3) at the pose and through a scripted 38° turn at 50 fps (each frame through the cross-fade, then every tenth): no luma step above 6, the half-way frame between the two looks, no frame drawing more grains than one set, the frames past the cross-fade against `'world'` (slide 4) at SSIM ≥ 0.97, and at 38° the top and bottom borders' steepest step at most half of the unfrayed border's. `--only overlay|seamless`, `--dpr` and `--out` (pictures and the turn's luma curve). Venue slide 12 is `'seamless'` with a plate; the `takeover-seamless-*` scenarios run rc.4's three on it (and check that the world grains are placed but not drawn at the pose), and `zip-parity` runs `takeover-seamless-grains-and-plate` over `file://`. The hand-back monitor tells the `'world'` cover's 500 ms fade from a second dissolve.

To use it, a talk pins all three at `v1.0.0-rc.6` (the README's install lines).

## 1.0.0-rc.5 — 2026-12-04

slidev-videos 1.0.0-rc.5 · slidev-addon-stage 1.0.0-rc.5 · slidev-addon-videos 1.0.0-rc.5 · slidev-addon-explain3d 1.0.0-rc.5

The takeover's look the owner chose for MasterTalk's Act 1, and fixes from rc.4's review.

For a deck (stage):

- **`look: 'world'`** (new prop on `<StageTakeover>`): rc.2's takeover. The frame is sampled where it is bright and the grains are drawn in the world, under its bloom, tone mapping and vignette, each adding its light: a bright cloud in depth as the camera turns. On the comparison of 4 Dec (A: rc.2; B, C: rc.4's `turned: 'sheet'` and `'cloud'`) the owner chose A. That look is now `look="world"` with rc.2's numbers: `<StageTakeover src="…" look="world" :n="500000" :size="2.2" :gain="0.42" />`. With them, rc.5 renders the comparison's frame turned 0°, 20° and 38° to the same pixels as rc.2 (SSIM 1.000 at each). The grains are not the still, so the switch from the still shows: the still dissolves while the grains light, as in rc.2. `size` and `gain` keep rc.2's meaning under this look (0.5 and 1.3 when unset), and so do the sampler's numbers. Neither the gain warning nor the slide warnings apply to it.
- `look: 'overlay'` (the default) is rc.3 and rc.4's takeover: the grains are the still, so the switch does not show, and turned they are softer (`turned: 'sheet'` or `'cloud'`). The fidelity gate keeps measuring it.
- The slow-machine fixes of rc.3 and rc.4 hold for both looks: the still covers the world's hand-back after a rebuild or a late boot until the grains are drawn and the canvas has faded in (3 s at most), the slide's plate plays from 8 s while the world boots, a failed load is tried again on the next arrival, and the grains are drawn by the stage's own renderer.
- **A plate slide without a layout keeps its plate.** Where the world cannot run, a slide whose page never draws a `.slidev-layout` (Slidev's `layout: none`, or a custom layout without that class) was given its plate 1.5 s after each step and lost it at the next one: on every arrival there was no plate for 1.5 s, then a load. Once such a slide is past its 1.5 s wait it now stays asked for, so the step to it keeps the loaded plate.
- The takeover's console warnings (scrim, idle sway) read the values the stage uses: the deck's `stage.dim` and `stage.layoutDim`, and a station's or named pose's `sway`. Before, a deck that set these got false warnings.

For a deck (videos, the venue zip):

- **`url(...)` in a stylesheet in the venue zip.** Vite writes a deck's `url(/figures/x.png)` as `url(../figures/x.png)` in `assets/*.css`. The venue build inlines that stylesheet into `index.html`, where the path pointed above the deck's folder. Those paths are now rewritten relative to the page, as rc.4 did for the code.
- `new URL('.', import.meta.url)` in the inlined code keeps its trailing slash (`./assets/`); rc.4 wrote `./assets`.

For this repository: venue slides 10 (`layout: none`, with a plate) and 11 (the takeover with `look="world"`). New scenarios: `plates-layout-none-keeps-its-plate`, and `takeover-world-grains-and-plate`, `takeover-world-rebuild-keeps-still-gone` and `takeover-world-late-boot-plate` (rc.4's three on slide 11). `plates-skip-clip-slides` now checks that slide 4's plate plays. `zip-parity` also runs `takeover-world-grains-and-plate` over `file://` and checks that slide 8's stylesheet image loads from the deck's folder. `stage/scrim.js` holds the scrim's rule that Stage.vue and the takeover both use. The hand-back monitor of the takeover's scenarios counts frames from when the slide's takeover is in the page (on CI's software renderer it counted one frame at the page's start, before the slide had mounted). The element README describes both looks.

To use it, a talk pins all three at `v1.0.0-rc.5` (the README's install lines).

## 1.0.0-rc.4 — 2026-12-03

slidev-videos 1.0.0-rc.4 · slidev-addon-stage 1.0.0-rc.4 · slidev-addon-videos 1.0.0-rc.4 · slidev-addon-explain3d 1.0.0-rc.4

Fixes from rc.3's review of the takeover, a choice of look for it off the pose, and two venue fixes from MasterTalk's review.

For a deck (stage):

- **The takeover's hand-back shows no black.** When the world took the slide back from its plate (a world rebuilt on the slide by a tier step, or one that booted after 8 s), the still had gone and the grains were not yet placed: the slide showed the world without its picture until they were (black, then the picture). The world's canvas also fades in over 1.2 s after a boot. Now the still comes back at once, with no transition, as soon as the world takes the slide, and goes at once when the grains are drawn and the canvas is fully in. From the pose the grains are the still, so nothing changes on screen. On the venue deck: rc.3 showed 2 to 4 frames without the picture and a mean luma of 14 against 89; rc.4 shows none. `<StageDepthGrains>` does the same, and then dissolves the still onto its grains (they are not the still). A rebuild no longer brings its still back to dissolve again.
- **Apple GPUs:** the overlay that draws the takeover's grains adds into a half-float target. In rc.3 it used 32-bit float where the GPU had it, and blending into that needs `EXT_float_blend`, which a Mac may not have: the grains would have gone once the still faded. The fidelity gate still passes: SSIM 0.978 on MasterTalk's frame.
- **`turned`** (new prop on `<StageTakeover>`): how the grains look once the camera has left the pose they were made from. `'sheet'` (the default, rc.3's look) keeps every grain as at the pose. With `'cloud'`, as the camera turns, the dimmer grains darken by their brightness and the world's vignette comes onto them, so the brighter structure stands out the way rc.2's cloud did. Both change smoothly with the turn, and at the pose both are the still.
- `layout: 'density'` grains were drawn at about half their size: they are sized by their mean spacing again.
- The console warns when the takeover's slide has a scrim (`space.dim` unset or not 0: the scrim darkens the grains and not the still; a content slide's default is 0.6) or idle sway on a slide without a path (`sway` unset or not 0: the camera leaves the pose). It also warns when `gain` is under 0.8 with the `'even'` layout (an rc.2 tuning carried over). Give the slide `space: { dim: 0, sway: 0 }`.
- At the default `n` (140 000), MasterTalk's frame measures SSIM 0.935 against the still. For a detailed full frame use `n` 500 000 (0.978). The element's README says so next to its example.
- Plates recorded on rc.2 filmed the grains coming in, in rc.2's look. Since rc.3 the grains are revealed whole as they are placed, so record those plates again.
- **No plate for a clip slide.** Where the world cannot run, the stage asked for `NN-plate.mp4` for every slide near the one on screen, clip slides included. A clip slide's plate (MasterTalk: a stale 17 MB one, after a slide was inserted) downloaded and played hidden under the clip. Now a slide whose `<VideoPlayer>` fills it (fit `cover`) gets no plate request, and a neighbouring slide's plate is requested only once that slide's page has drawn without such a clip. The player marks its fit on its root (`data-video-fit`).

For a deck (videos, the venue zip):

- **`/figures/…` in the venue zip.** A slide that names a public file from the root (`<img src="/figures/x.png">`, as decks write it) pointed, in the zip opened from the folder (`file://`), at the folder above the deck, and the image stayed black. Vite refers to such a file from `assets/` (`new URL('../figures/x.png', import.meta.url)`), but the venue build moves the code into `index.html`. The venue plugin (`venue/file.js`, which `slidev-videos venue` turns on) now rewrites those paths relative to the page. The `file://` shim also maps a root path to the deck's folder.

For this repository: the venue suite adds `takeover-late-boot-plate` (the world's data held back 12 s: the plate, then the world, with no frame without the picture) and `plates-skip-clip-slides`. `takeover-rebuild-keeps-still-gone` now checks each frame of the hand-back and the mean luma of screenshots taken during it. `zip-parity` checks over `file://` that slide 8's `/figures/venue_mark.png` loads. Venue slide 9 has `dim: 0, sway: 0`. `scripts/takeover-fidelity.mjs` reads its arguments only when run as a script (the venue suite imports `pngLuma` from it).

To use it, a talk pins all three at `v1.0.0-rc.4` (the README's install lines).

## 1.0.0-rc.3 — 2026-12-03

slidev-videos 1.0.0-rc.3 · slidev-addon-stage 1.0.0-rc.3 · slidev-addon-videos 1.0.0-rc.3 · slidev-addon-explain3d 1.0.0-rc.3

The takeover's hand-over no longer shows, and two slow-machine cases.

For a deck (stage):

- **`<StageTakeover>`: the grains are the still.** On MasterTalk's cosmic web the hand-over showed (SSIM 0.53 between the grains and the still by the talk's measure, 0.43 by the gate's; the grains brighter and more saturated: the world's bloom and vignette applied to them and not to the still). Now the frame is sampled one grain a pixel of a grid of about `n` cells (`layout: 'even'`), each grain its pixel's colour, three grain spacings wide, and the grains are drawn in the stage's new overlay: after bloom, tone mapping and the vignette, each pixel the mean of the grains over it. The same frame at 500 000 grains: SSIM 0.978 (rc.2: 0.43), mean luma within 0.12 of the still's (rc.2: +9.6). At the default 140 000 grains the same frame gives 0.935 with the same light: a frame this detailed wants about 500 000. Once the camera leaves the pose the grains part and each adds its own light; the picture's border feathers and the deck's twinkle comes in as it does.
- **Migration:** `size` is now a grain's width in grain spacings (default 3), and `gain` is 1 for the still's light. A talk that tuned `size`/`gain` on rc.2 (MasterTalk: `:size="2.2" :gain="0.42"`) drops them. New props for the sampler: `layout` (`'even'`, or rc.2's `'density'`), `jitter`, `gamma`, `floor`, `sat`, `norm`.
- **The overlay** (`stage/overlay.js`): a pass after the post chain on the stage's one renderer, run only while something in it shows; `canvas.__space.overlay` is its scene. A builder that returns `layer: 'overlay'` goes there; a talk's own `takeover` from rc.2 stays in the scene.
- **A rebuild keeps the still gone.** A world rebuilt on the takeover's slide (a watchdog's tier step, R) brought the still back at full opacity and dissolved it again; now the grains are placed again from the camera as it stands, revealed, and a still that had gone (or was going) does not come back.
- **A world that boots late.** `<StageTakeover>` and `<StageDepthGrains>` gave up on a world after 8 s and left a bare still. Now they keep waiting until it boots or the stage falls back, and after 8 s they ask for the slide's plate, which the stage plays until the world runs (`slidev-stage:plate-wanted`).
- A failed frame load is tried again on the next arrival (both components); it was kept as failed.

For this repository: `pnpm stage:build:fidelity` and `pnpm stage:fidelity` (`scripts/takeover-fidelity.mjs`, in CI's stage job) take slide 2 of `example/fidelity.md` (MasterTalk's world and frame, `test/fixtures/takeover_web.jpg`) as the still alone and as the grains alone at 1920×1080, and fail under SSIM 0.95 or a mean-luma difference over 3. The venue suite checks the takeover's grain count against the tier's share and adds `takeover-rebuild-keeps-still-gone`. The pre-release headings are dated. `shared.toml`: `webb_reel.mp4`'s note says its first 1:29 is the telescope (NASA SVS 31348).

To use it, a talk pins all three at `v1.0.0-rc.3` (the README's install lines).

## 1.0.0-rc.2 — 2026-12-03

slidev-videos 1.0.0-rc.2 · slidev-addon-stage 1.0.0-rc.2 · slidev-addon-videos 1.0.0-rc.2 · slidev-addon-explain3d 1.0.0-rc.2

The first element of engine v1: `takeover`.

For a deck (stage):

- **`<StageTakeover>`** (`packages/stage/elements/takeover/`, from Innoday's `WebTakeover`). On the slide after a clip, the clip's last frame becomes grains in the world: each bright pixel is a grain on its own line of sight from the camera as it stands on the slide, at a depth that varies smoothly across the picture. The slide opens on the frame as a still, the still fades into the grains (450 ms, then 2.4 s), and the slide's `space: path`, if it has one, moves the camera through them. Leaving the slide, the grains go in 0.8 s. It never moves the deck on by itself.
- **How a talk uses it:** one line on the slide after the clip, with the clip's last frame as a still in `public/`: `<StageTakeover src="figures/clip_last.jpg" :n="140000" />`. `src` may name the clip itself, but a clip opened from the venue zip (`file://`) or from another origin without CORS cannot be read back, and then the still stays without grains; the still works in both. The element's README has a working slide and the props.
- **One renderer.** The grains are drawn by the stage's renderer in its scene; the element makes no WebGL context (Innoday's had a second one for its dissolve). It registers a builder, `takeover`, with the builder contract: `grains` (its cost), `stop()` (clears what it shows), `dispose()` (frees its GPU memory). A talk that needs a variant registers its own `takeover` before the slide loads, and the component builds that one (`builderOf('takeover')`, new).
- **Without a world** the slide's plate plays under the still, which fades onto it as live and is gone once the plate holds (as `<StageDepthGrains>`). The plate is recorded like any slide's (`fallback.json` is its recipe: the slide's pose and path, 8 s held, 50 fps, silent).
- `sampleFrame` also takes pixels already read (`{ data, width, height }`) and a video at its frame; `makeDepthGrains` takes a per-grain size (`placed.size`). `<StageDepthGrains>` and `<StageTakeover>` share `stage/hand-over.js` for the world's handles.

For this repository: the venue deck has nine slides; slide 9 is the takeover, and the venue suite's `takeover-grains-and-plate` scenario checks the grains live (and that no other WebGL context is made), the plate under `?stage-force=no-webgl2`, and both again over `file://` in `zip-parity`.

To use it, a talk pins all three at `v1.0.0-rc.2` (the README's install lines).

## 1.0.0-rc.1 — 2026-12-03

slidev-videos 1.0.0-rc.1 · slidev-addon-stage 1.0.0-rc.1 · slidev-addon-videos 1.0.0-rc.1 · slidev-addon-explain3d 1.0.0-rc.1

First release candidate of engine v1: what the stage does when a venue's
machine is slow, hot, silent or opens the deck from a zip. The two bullets
under Unreleased below (the music on its own `<audio>`, the master sound
control) are part of it.

For a deck (stage):

- **Stall.** A world that stops drawing, or draws blank, goes to its plate. A world that has just booted or resumed (after a clip, a hidden tab) gets 4 s first: one hiccup then (shaders, an HDMI connected) does not cost a tier. The frame guard is time-weighted: a window is slow when frames past the 40 fps line fill half its wall time.
- **Heat.** A frame time that rises over minutes steps the world down one tier, then to recorded mode on a second rise (`slidev-stage:heat count 2`).
- **Modes.** live, recorded, light and print, with a badge. Light caps the world at 30 fps with no post. The mode is shared across windows and survives a reload of the tab mid-talk. `L` after recorded builds the world at the tier it had before `R`: a tier the machine lowered (a slow, a stall, a heat step) stays.
- **The check** (`Shift+C`, `?check`): GPU, a 5 s render of the heaviest scene, a test tone with its output, clip speed, screen; it recommends a mode, which the presenter accepts or overrides. English and Lithuanian (`stage.check.lang`).
- **Sound.** `+` / `-` and `0` reach the effects too (the collision, the hum, the whoosh, the rise, a deck's `ctx.audio()`; never past their written level). The level crosses windows where storage is blocked. When the machine's audio outputs change, the music and the effects move to the new one and a badge in every window names it (`stage.sound.labels`: `output: 'Garsas: {name}'`, `outputChanged: 'Garso išvestis pakeista'`). A music paused with its clip (`P`) and left for a slide without music fades out there.
- **Zip parity.** The venue zip opened over `file://` behaves like the web; the venue suite's `zip-parity` scenario checks it.
- **Clips.** The next clips are hinted with `preload="metadata"` and wait until the current clip has loaded. Clip controls are on demand.
- **Plates.** A step back no longer leaves a plate held.

For the presenter, the keys card (also in the stage README, "At the venue"):

```
At the venue
Shift+C  check this machine (3D speed, a test tone, the clips) and pick a mode
R        recorded mode for the rest of the talk (L: back to live)
+ -      volume of music and clips together · 0 silence / sound back
F        fullscreen
V        clip controls (rewind); [ ] back / forward 5 s
```

To use it, a talk pins all three at the same tag (as the README's install lines):

```
pnpm add -D github:MindaugasSarpis/slidev-videos#v1.0.0-rc.1
pnpm add -D "github:MindaugasSarpis/slidev-videos#v1.0.0-rc.1&path:/packages/stage"
pip install "slidev-videos @ git+https://github.com/MindaugasSarpis/slidev-videos@v1.0.0-rc.1"
```

Moving a talk to it:

- A deck with its own `+` / `-` handlers (a talk's `setup/soundLevel.js`) loses those keys to the master control, which takes them first on every slide and in every window. Remove the deck's own.
- A talk's own music routed through Web Audio (its own element, not `<StageSoundtrack>`) counts as a clip: it is capped at its written volume, and `+` past 100 % does not make it louder.

For this repository: the stage smokes run under xvfb with Mesa, the CI runners are pinned to ubuntu-24.04, and a WebKit job runs the venue suite's keys, modes and check scenarios.

Not in rc.1 (the next release candidates): one renderer, the show clock and elements; then transitions, scale, recording and MasterTalk.

The lectures stay on v0.12.1, and existing talks keep their pins.

## Unreleased

- **The music plays on its own `<audio>` element** (stage). No `createMediaElementSource`: the level is the element's volume (fades step it on a 30 ms timer), the presenter's level reaches it through the master control only, so it no longer goes through `stageOut` / `stage.sound.level` (that is the voices' level). The effects' context resumes on every key, pointer or touch press and follows a change of audio outputs (`setSinkId('')`, else a new context and the hum started again); the presenter's pause of a clip holds the music. `effectsContext()` and `followOutput()` are exported. From Licėjus (2 Dec 2026).
- **One master sound control** (stage). `+` / `-` / `0` act on every slide and in every window (capture phase, before a slide's `keys`), with a badge in each window; a clip stays at its written volume, the music goes to 2×; `stage.sound.labels` words the badge. The videos player leaves `+` / `-` to it. `musicKeys` is kept and does nothing. From Licėjus (2 Dec 2026).

From the Tokyo talk (2026-11-18), what it built or worked round, taken into
the stage (slidev-addon-stage):

- **StageSoundtrack: a press during a fade.** Chromium's
  `cancelAndHoldAtTime` throws ("setValueCurveAtTime … overlaps") when a press
  comes while a fade's curve runs; the error went uncaught and the level
  stayed. `release` (stage/soundtrack.js) now falls back to what the call
  means: the schedule cancelled, the value sounding now held.
- **StageSoundtrack: `start` after a step back.** After a step back and
  forward again onto a slide with `start`, the music did not start (the next
  slide started it): the slide's entry ran before the watcher that keeps the
  previous slide. The previous slide is now kept on a sync watcher for the
  page's life (`trackPrev`, stage/slide-hooks.js).
- **`slidev-stage-record --cold all|6,9-10`**: the named slides' takes open
  on the slide itself, with nothing of the slide before it (no flight in, none
  of its running effects). The segment says `cold: true`.
- **Shots: `data-full-bleed`.** The overflow check leaves out anything inside
  an element with `data-full-bleed`, as it left out a clip's player. The
  README's Headless review says the page's clock runs ahead while a frame
  settles, so a delayed animation is already under way when it is shot.
- **README: a slide's own components.** A slide's own WebGL renderer is kept
  while its component lives (never `forceContextLoss()` on leaving the
  slide); a component's name must not start with an icon set's name
  (`FlagsBehind` was read as the set `flag`).

## v0.12.1 — 2026-11-10

slidev-videos 0.12.1 · slidev-addon-stage 0.8.0 · slidev-addon-videos 0.12.1 · slidev-addon-explain3d 0.1.1

- **explain3d on a real slide.** Under a title and a caption a slide leaves
  an explainer about 870 × 300 px, and v0.12.0 drew the box small in it and
  dropped most axes while it turned. The plot keeps less margin and fills
  its rectangle; an axis is left out only when its tick labels would touch
  (17 px, not 34) or it is seen end-on; a side-anchored axis name stands
  clear of the tick labels; `neuron-plane`'s height axis has three ticks.
  `explain3d render --left` draws a view with the room a slide keeps for
  its buttons. The golden pictures are drawn again.

## v0.12.0 — 2026-11-10

slidev-videos 0.12.0 · slidev-addon-stage 0.8.0 · slidev-addon-videos 0.12.0 · slidev-addon-explain3d 0.1.0

A new package, the 3D explainers of the course's lectures; the stage and the
player are as in v0.11.0.

- **`slidev-addon-explain3d` 0.1.0, a new package** (`packages/explain3d`,
  `feat/explain3d`): 3D explainers for lecture slides, drawn as SVG (the
  owner, 10 Nov: "build a few 3D explainers for the course. Make them
  versioned and repeatable, implement in tools"). The engine is extracted
  from the course's two turning figures (`TurningSurface.vue`,
  `TurningScatter.vue`): the camera of matplotlib's `view_init` with a mild
  perspective, a scale that holds over a whole turn, the painter's order,
  surfaces cut at the box and shaded, lines and points in depth, the box
  with ticks on its outer edges, a drag to turn, glides to named views,
  morphs between states, the presenter ↔ audience sync. A scene is data
  (`spec.json`), its numbers come from a script (`make.mjs`: source file →
  `input.json` with the file's SHA-256 → `data.json`; no clock, no random
  numbers, no network), and its opening view is a committed `golden.svg`
  that the tests compare and a slide shows when the live picture cannot be
  drawn. `<Explain3D name="…" />`; the `explain3d` CLI (`list`, `reduce`,
  `make`, `golden`, `check`, `render`). One look for every explainer, that
  of the course's static figures (the owner, 10 Nov: "Make the style
  uniform"). A watchdog: slow frames draw every second grid line while it
  moves, slower still and it stops turning by itself. First explainer:
  `line-fit-valley` (Lecture 9, "The Path Downhill"): S(a, b) of a line
  through the ten yearly means as a valley, with the 500 steps of gradient
  descent. Then `neuron-plane` (Lecture 10: one neuron's z as a plane over
  3646 evenings, the boundary where it crosses 0; a surface `split` at a
  height), `xor-ridge` (Lecture 11: the trained 2-2-1 network's output as a
  ridge, its hidden neurons as two slopes) and `hours-columns` (Lecture 8:
  the 87 552 hours counted in cells of temperature × humidity; a `bars`
  layer). Node tests 52; a browser smoke on `example/` (`explain3d:smoke`,
  29 checks), and a CI job. On a machine without a GPU the valley's 6260
  paths are too slow to turn in full: the watchdog draws 1974 at 19 ms a
  frame while it moves, all of them at rest.
- **Three shared cuts in the library** (`chore/shared-karjera-cuts`; their
  upload to `videos-shared` waits on the owner): Užsikrauk karjerai's 18 s LHC
  tunnel cut as `cern_footage_2022_013_001_tunnel_cut.mp4`, its 10.8 s dipole
  as `cern_video_2019_050_008_dipole.mp4` (each beside its full clip, with its
  `trim`), and the 49 s Vilnius → cosmic web zoom `vilnius_zoom.mp4`. MasterTalk
  had copied them byte for byte; Tokyo wants them. The library's full-length
  policy gains its one exception, cuts several decks share. And Innoday's
  20 s render of the close, `lis_flag_module.mp4` (the whole SciFi module,
  then the flag; its own render, beside the library's 10 s `lis_flag.mp4`,
  whose hand-over stills it does not end on). Python 205 → 207.

## v0.11.0 — 2026-10-27

slidev-videos 0.11.0 · slidev-addon-stage 0.8.0 · slidev-addon-videos 0.11.0

What Innoday's and Užsikrauk karjerai's closes taught (the owner, 26 Oct, of
Karjera: "missed the finale with the crash, pointcloud blinking from the start
and missed soundtrack accent… update tools by taking this into account"). The
tag waits on the owner's word.

**A v0.10.0 deck behaves as under v0.10.0, except four deliberate changes:**
the lhcb detector thins to the stage's budget at tier 0 too (`lhcb-dense`:
446 400 → 223 200 grains); an Apple GPU (an M-series Mac) starts at tier 1;
the lhcb plugin's and a deck's `grainMaterial` grains follow
`options.twinkle` (a `broadcast` look's 0.35 calms them as it did the forms,
each grain at its mean light);
and the frame-time watchdog is on (`options.watchdog: false` turns it off).

- **Calm where a slide asks, and no state carried in.** The blink: Karjera's
  detector kept a collision's crossing time after its stop, so slide 10's
  collision left slide 16's `steady` off, and other grains twinkled on the
  wall clock outside it. Every grain material now shares one twinkle uniform
  (`twinkleUniform`): `options.twinkle` times the slide's new `space.steady`,
  eased. `eventLatch` puts an event's start, hide and the times beside it
  back to OFF once its fade is over (the lhcb detector and emblem use it).
  Depth grains twinkle on the world's clock (`worldTime()`).
- **State set up however a slide is reached.** The mirror case: MasterTalk's
  crossing slide was black opened directly, its collision run starting on
  the slide before. A slide's `steps: { det: 1 }` frontmatter sets the step
  bus from that slide on, worked out from the slide list on every change (0
  before the first slide that names a key), so a slide opened directly,
  jumped to or stepped back into has the state it has in order; its own
  `<StageSteps>` lands after. `__stage.state().steps` shows the bus.
  `whenEntered(useIsSlideActive(), fn)` runs once per entry (Slidev's
  `onSlideEnter` re-ran on a click); StageSteps, StageCount and
  StageDepthGrains use it.
- **A slide as its recording.** Innoday's recorded close played whole where
  Karjera's live one went white. `space.recorded: plate` plays the slide's
  plate from its top over a running world, which rests under it; `clip`
  leaves the picture to its clip; `{ kind, music, at }` keeps the video on
  the playing track's time (`slaveRate`: ±10 %, set where it belongs when a
  second off, as Innoday's drop did). A slide whose plate does not answer,
  or with plates off, runs live; under the recorder it is the world.
- **The watchdog.** The frame guard only lowers the pixel ratio and halves
  the dust. A machine still slow after it (frames past 83 ms filling half of
  two seconds, or three past 250 ms; a 4 s grace; a gap past a second is a
  resume) hands the slide to its plate from where it is and builds the world
  a tier lower behind it; at the floor tier the plates take over and the
  world rests behind them (`slow`, a new fallback reason and `--force`
  rehearsal). It judges once the guard has taken both its steps, and under a
  `broadcast` look (`guard: false`, Karjera's) too. Never under the
  recorder, after `holdQuality()` or in an automated browser.
- **`<StageSoundtrack>`.** The talks' `Soundtrack.vue` and `soundLevel.js`,
  props kept, on `stage/soundtrack.js`: one player per page through the
  stage's audio output; fades as one equal-power curve on the AudioContext
  (down along a cosine: the talks' ramp dipped in a cross-fade); accents set
  at the context time of a music second (`music.accent`), never stepped on
  frames; `musicClock(src?)` reads the playing track's time off the audio
  clock. The accent: the drop was timed off the world, whose clock falls
  behind on any frame past 83 ms. A drop on a slide without a clip now
  counts on the audio clock (`clock: music`; with a clip, `clip` as before)
  and opens on its peak file's own clock, armed once that file sounds and
  moved with a seek; a fade cut short starts from the level that sounds, and
  `+` / `-` mid-fade go on to the new level. A slide's `space.clock: music`
  makes the world's step the music's.
- **A grain budget per slide.** `slidev-stage-check` estimates the grains
  each slide lights (the dust at the deck's `density`, every object no step
  drives, the stepped ones on where their step is above 0, a deck's `.bin`
  by its size) and warns `grain-budget` past 600k / 320k / 120k / 60k by
  tier (`--tier`, else `stage.tier`). The figure is a floor where a deck's
  own builders say no `grains`: a `grains:` line after every check names the
  types it could not count. Karjera's finale counts ~582k at its broadcast
  density without seven of its own types; its builders need `grains` on
  their objects for the true figure.
- **The smoke's plate back-step check flaked** because `data-stage-plate` right after
  a slide change still held the slide before's state: a wait took slide 2's
  `held` for slide 3's, and slide 3's `playing`, landing later, counted
  against the back-step to 2. StagePlate now says whose state it is
  (`data-stage-plate-slide`), and every wait in the smoke names its slide.
- **A recorded slide reached by a back-step or a jump** holds its plate's
  settled end, as the fallback's plates do; only a forward step from the
  slide before (and the deck's opening) replays its arrival (`plateStart`).
- **The watchdog's rebuild** waits until the slide's plate stands (or is
  known missing, at most 3 s) before the world goes, so a deck that never
  recorded plates does not sit on its still while their URLs 404; its grace
  starts again when the world resumes.
- **The music:** a fade or a set holds the level in force where the engine
  has `cancelAndHoldAtTime`; without Web Audio an accent's level change is
  cancelled with it.
- **`clock: music`:** the dust's simulation steps at most 83 ms whatever the
  music's step; the world's time runs on.
- **Tests:** stage 150 → 237 (twinkle and latch, `whenEntered`, the music
  player against a faked Web Audio, `stepReal`, the recorded layer and
  `slaveRate`, the watchdog, the budget and tiers, cold entry; the compile
  check now covers every component); the stage smoke opens every example
  slide cold. `vue` joins the stage's devDependencies (its tests load it).
  Python 205 and root 24 unchanged.

## v0.10.0 — 2026-10-26

slidev-videos 0.10.0 · slidev-addon-stage 0.7.0 · slidev-addon-videos 0.10.0

v0.8.2 (the live fallback), v0.8.3 (the PPTX), v0.8.4 (a clip slide is
its clip in the PPTX; a `cut` clip rests the world under it) and v0.8.5 (a
venue zip opens by double-clicking `index.html`) on top of v0.9.0: the v0.8.x line merged as it is, its entries below.

**A v0.9.0 deck behaves as under v0.9.0 while its world runs**, with v0.8.2's
one exception (no `advance-on-end` within half a second of a press); without
a world it behaves as v0.8.2 says, and a v0.8.2 deck as under v0.8.2.

- **The hand-over over a plate.** v0.9.0's `<StageDepthGrains>` kept its
  still over everything once the world was down, so the slide's plate,
  filmed with the still hidden and the grains coming in, played unseen under
  it. Without a world it now follows `html[data-stage-layer]` and
  `[data-stage-plate]` (`handOverWithout`, `stage/fallback.js`): over a plate
  the still covers it while the plate has no frame, fades after `hold` as
  live while it plays, and is gone with the word shown once the plate holds
  the settled world. A stall after the plate has played keeps the fade
  going; a plate that never loads shows the word by 8 s, and one still
  playing then keeps it for its end (`capShowsWord`: the example-lhcb
  rehearsal saw the word at 8 s over slide 5's 17 s plate); a fallback during
  the hand-over is followed at once. Over the living still and the still
  alone it stays and the word shows at once, as before; it no longer waits
  8 s for a world that has fallen back. Without a world the word comes with
  the plate's end (about 5 s after live's) and no cue fires.
- **What else met.** The step bus, the gate and the lhcb plugin need no
  change under the fallback: without a world no builder runs, and a missing
  detector `.bin` stays a console warning with the world running, not a
  fallback. The plate's text-free pass hides `.slidev-layout`, so a hand-over
  slide's plate holds its grains and not its still or word. `deck.py` reads
  the lhcb example deck as Slidev numbers it.
- **Tests:** stage 145 → 150 (v0.8.3's plateStep for the back-step, v0.8.4's
  `--skip-clips`; the hand-over's rule over every layer and plate state, the
  component's wiring, the cap's rule; it joins the compile check); Python
  183 → 192 (v0.8.4's embedded clips), and `test_shared_registry` counts the
  44 clips v0.9.0's `lis_flag.mp4` made (main had failed on 43 since
  v0.9.0), 192 → 199 (v0.8.5's venue bundle, `serve.ps1`, the router check), and
  `tests/test_versions.py` holds `__version__` (it said 0.1.0), package.json,
  the README install lines and this heading to pyproject's version; root 11 → 24
  (v0.8.4's cut-clip cover, v0.8.5's venue plugin and shim), and v0.8.5's
  file:// smoke. example-lhcb's hand-over rehearsal passes from `file://` as
  served.

## v0.9.0 — 2026-10-20

slidev-videos 0.9.0 · slidev-addon-stage 0.6.0 · slidev-addon-videos 0.9.0

The visuals the talks built for themselves, lifted into the stage so the
next talk uses them instead of copying them.

**Every v0.8.1 deck behaves the same under v0.9.0.**
- Nothing here changes what an existing deck draws or how its steps run.
- A detector without `parts` keeps its one `color`.
- A talk's own buses (`master:grains`, `innoday:grains`) and its copies of
  these files keep working beside the kit's.
- A deck that names no data never fetches anything.

So the talks adopt this one at a time: MasterTalk first, then Tokyo; the
others after their dates.

- **The step bus** is lifted from MasterTalk's and Užsikrauk karjerai's
  `setup/grains.js`.
  - `setStep`, `setSteps`, `stepOf`, `onStep`, `stepper` and
    `setStepLater` are exported from the package for a deck's own builders.
  - `setStepLater` is a step after a delay in world seconds: the engine now
    ticks it, so a frozen world holds it.
  - `<StageSteps :set :clicks>` is the talks' `Grains.vue`. It steers the
    world only from the live slide, never from the overview or the previews.
- **Grain helpers** come from the same files: `grainMaterial`,
  `grainGeometry`, `grainPoints`, `GRAIN_GLSL`. The near fade and the size
  cap are options (`near`), not constants.
- **The gate:** `setStageGate((start) => off)` holds heavy work until a deck
  says go. It replaces Innoday's `afterCover` latch for the kit's forms.
- **`plugins: [lhcb]`**, a shipped plugin like `hadron`.
  - **`detector`** is LHCb's real Run 3 geometry as grains. It reconciles
    MasterTalk's `setup/route.js` with Innoday's `setup/detector.js`:
    MasterTalk's keys, steps and frame (lhc-collision's, `W = [z·S, y·S·T,
    x·S·T]`), plus Innoday's thinning on a lower tier, hidden while off,
    `prewarm`, `hole` and `near`.
  - **New in the detector:** `parts` colours it by sub-detector. `parts:
    lhcb` is white and light blue only, the trackers brightest and the
    magnet a frame; an object overrides single parts (Innoday's weights
    become data). Hits stay `hot`. The event's tracks come from
    `setLhcbTracks`.
  - **`emblem`, `floor` and `supports`** come from Innoday's
    `setup/emblems.js`: an image or the Lithuanian flag as grains, the
    cavern floor, the cradles.
- **The geometry's data is not in the package.** It lives on the new
  `geometry-lhcb` release: `lhcb-grains.bin` (93 000 grains, MasterTalk's
  bake) and `lhcb-grains-dense.bin` (446 400, Innoday's), with
  `lhcb-grains.NOTICE.txt`.
  - **Licence:** the grains are derived from LHCb's DD4hep description
    (GPL-3.0, © CERN for the benefit of the LHCb Collaboration) through HSF
    Phoenix's glTF (Apache-2.0), and are distributed under the GPL-3.0. The
    toolkit's code stays MIT.
  - **How a deck gets it:** `src: lhcb` / `lhcb-dense` makes a dev or build
    run fetch the file under Node (a release asset sends no CORS header),
    check it against the sha256 pinned in `stage/data.mjs` and cache it. The
    file is served in dev and written to `stage-data/` in the build, with
    its notice, so the Pages site and the venue zip carry it.
  - **Failures stop the build:** a missing network or a changed file names
    the file and the cache directory, and stops the build of that deck
    alone.
  - **Tested:** a build from a warm cache with the network off emits all
    five files, and a zip of it holds them. A cold cache offline fails with
    that message.
- **`<StageDepthGrains>`, the still-and-depth hand-over,** is lifted from
  Innoday's `<LisTakeover>`, `lisGrains.js`, and the sampling of
  `takeover.js` and `view.js`, now `stage/depth-grains.js`.
  - A clip's last frame becomes grains, each where its surface stood, at an
    anchor in the world. The camera pulls back on the slide's `path` while
    the picture shrinks to its mark.
  - **Cues** fire on the camera's distance, or once it stands: steps on the
    bus, window events, the fade-out. `reset` and `end` replace the
    talk-specific choreography.
  - The light injection system is its first use. `lis_flag.mp4` (10 s,
    silent) joins the shared library, and its last frame, depth and camera
    (`lis_last.jpg`, `lis_last.depth.png`, `lis.json`) are on
    `videos-shared` and in `stage-data` by name. All four were added; no
    asset there was replaced.
- **`tools/`** holds Blender scripts outside the packages:
  - `tools/lhcb/bake_grains.py` (with Innoday's density factor) and
    `build_scene.py`, from MasterTalk;
  - `tools/lis/lis_scene.py` and `lis_pose.py`, from Innoday.
- **The example** is a second deck, `packages/stage/example-lhcb`: the
  detector's steps, the floor, the flag and the hand-over. In headless
  Chromium (SwiftShader) it shows the sweep, the hits leaving, the 320 000
  grains of the hand-over, the detector cue at 3.2 units and the fade-out
  once the camera stands.
- **stage:check** knows the plugin's types.
- **Tests:** stage tests 98 → 119 (the bus, part colours never gold, the
  .bin's thinning and hits, the flag and image marks, the depth placement,
  the scale law, the gate, the data pins and their failures); the Python
  suite and every smoke pass.

**Not lifted yet** (still in 3–5 talks): `Count.vue`, `AfterFlight.vue`,
`WebTakeover.vue`, `CollisionStart.vue`, `OpenerStart.vue`, `Strands.vue`,
`funnel.js`, `takeover.js` (beyond its sampling), `view.js`, `strands.js`,
`plots.js`, and `components/lhc-opening`. These follow after 26 Oct.

## v0.8.5 — not tagged; released in v0.10.0

slidev-videos 0.8.5 · slidev-addon-stage 0.5.4 · slidev-addon-videos 0.8.5

**A venue zip opens by double-clicking `index.html`**, on any Windows or Mac,
downloaded from the web, with nothing installed. Audience machines said
"python not installed" (Windows) and refused `RUN_ME.command` (macOS
Gatekeeper; Sequoia has no right-click Open).

- **`slidev-videos venue`** builds with `VIDEOS_VENUE_FILE=1`.
  slidev-addon-videos' new `vite.config.js` then turns on its venue plugin
  (`venue/file.js`): the code inlined into `index.html`, in one chunk (under
  Rollup, Vite 7, the talks' Slidev 52.14, and under Rolldown, Vite 8); `public/` (but the clips) in `venue-assets.js`, a classic
  script beside it; and a shim that, on `file://` only, hands those files to
  `fetch()`, `<img>.src` and `<audio>` (and `new Audio`) as blobs. From
  `file://` Chromium refuses `fetch()`, and a sibling image, video or audio
  file taints the canvas and WebGL and gives Web Audio silence (Innoday's
  soundtrack runs through it); a blob the page made does neither. Clips stay
  files: a `<video>` plays them from `file://`, and the player reads them as
  it reads a release clip (the dust from the frame strips). The stage
  example and v0.10.0's example-lhcb run from `file://` as served, its
  hand-over rehearsal included; the presenter window drives the audience
  window. Innoday would carry ~36 MB in the sidecar (~48 MB as base64,
  loaded in ~0.35 s).
- **Opened from inside the zip** (Windows' Explorer extracts `index.html`
  alone to a temporary folder), the page says to extract it first.
- **`RUN_ME.bat` serves with Windows PowerShell, not Python**: `serve.ps1`,
  a socket on the loopback (no URL reservation, no admin), one runspace per
  connection, byte ranges for the clips, nothing outside the folder. It runs
  with `-ExecutionPolicy Bypass`: a `.ps1` from a downloaded zip carries the
  Mark of the Web, and RemoteSigned refuses it unsigned. `RUN_ME.command`
  stays, and `RUN_ME.txt` gives the two ways past Gatekeeper (Open Anyway,
  `xattr -dr com.apple.quarantine`). Both are backups now.
- A talk pinned to an older slidev-addon-videos builds no sidecar: `venue`
  warns, and `RUN_ME.txt` points at the launchers. A deck whose headmatter
  does not say `routerMode: hash` (a path router finds no slide in a
  `file://` path; every talk says it) gets a warning too.
- Tests: root 13 → 24 (the plugin under both bundlers, the sidecar written after the bundle, the HTML rewrite, the shim); a file://
  smoke (`pnpm build:example:file && pnpm smoke:file`: from `file://`, alone,
  served); Python 191 → 198 (the bundle, the launchers, the router check), with `serve.ps1` run under Windows PowerShell
  where WSL reaches it.

Not tested here: Safari and Firefox, and a double-click on the `.bat`
(SmartScreen may ask once).

## v0.8.4 — not tagged; released in v0.10.0

slidev-videos 0.8.4 · slidev-addon-stage 0.5.4 · slidev-addon-videos 0.8.4

**A clip slide is the clip itself in the PPTX**, on the v0.8.x line (the
talks pinned there); the same change goes to `main` with v0.10.0. No deck
behaves differently: the recorder gains a flag, `pptx` a kind of segment.

- **`slidev-stage-record --skip-clips`**: a clip slide is not filmed. Frame
  by frame through the browser, Innoday's 4-minute opener took 53 minutes
  at 50 fps. A clip slide is a `VideoPlayer`'s (a bare `<video>` beside text
  is still filmed). Its segment has no file and names the clip (`embed:
  true`; `src`, `duration`, `loop`, and `muted`, `volume` and `start` as the
  player played it over its first 0.7 s, sampled for up to 6 s, past a dust
  sheet's 1.9 s and the 600 ms sound ramp; `null` sound when it did not
  play there, autoplay off), and the rest of that slide's clicks go with
  it. The next slide still arrives over the clip's last frame (its
  take opens on this slide with the clip run to its end), from another
  origin too; a cross-origin clip slide is named the same way, not skipped.
- **`slidev-videos pptx` embeds the clip file** for such a segment: from the
  build, `--clips` or `public/videos/`, else downloaded from its URL (the
  release). As it is where PowerPoint plays it so (H.264 4:2:0, 16:9, within
  `--cap`, AAC), else encoded on the profile and cover-cropped to 16:9 as the
  player fills the frame; cut where the player started it (past a black
  opening); the sound at the player's `volume`, none when `muted`, by the
  deck's `<VideoPlayer>` tag when the recorder did not hear it; the slide
  as long as the clip, with all its notes. A download is kept with
  `--keep-encodes` and not fetched again. `--json` lists them under
  `embedded`.
- **Known limit:** what a clip slide shows over or after its clip — a
  `ClipEnd` line (Innoday's 27), an `exit="push"` and `AfterFlight` stats
  (Innoday's 8) — is not in the PPTX. A filmed take ended on the clip too,
  so v0.8.3's PPTX did not have them either. A looping clip plays once and
  holds its last frame; a clip with autoplay off starts on its own.
- **A `cut` clip covers its slide** (`slidev-videos:cover`) once it has
  loaded, as a `fade` or `dust` one does, and gives it back when the slide
  is left, its clip fails or the player goes. It never said so (the cut
  path never reached `enter()`), so slidev-addon-stage drew its world under
  a cut clip for the clip's whole length (160–430 draws a second, against
  none under a fade clip) — what made a MacBook Pro M2 struggle on
  Innoday's last slide. Stepping from one cut clip to the next, the slide
  stays covered: the cover waits a tick, after the slide left has given the
  world back. The example deck gains two cut-clip slides (7 and 8), and its
  smoke checks the cover.
- **Stage smoke case 15 records what it checks.** Its observer was set on
  `<html>` before the page had one, threw, and logged nothing, so its
  back-step checks held on any build; it now watches the document, and an
  empty log fails. Run red/green on 23 Oct, v0.8.2 (c456add) holds the
  back-step headless too, on synthetic and on recorded plates: the race
  Innoday met needs a slower seek than a local server gives. The
  regression test for v0.8.3's fix is `plateStep`'s unit test.
- With outreach_talks' `talk pptx` (the recorder's `--skip-clips` by default,
  the world at 25 fps), a 31-slide deck with six clip slides comes to an
  estimated half hour (25 world takes at the 0.09 s a frame Innoday's take
  measured on d3d12), where its slide 2 alone took 53 minutes.

## v0.8.3 — 2026-10-22

slidev-videos 0.8.3 · slidev-addon-stage 0.5.3 · slidev-addon-videos 0.8.3

The PPTX of a recorded talk, on the v0.8.2 line (the talks pinned there);
the same change goes to `main` with v0.10.0. **No deck behaves differently**:
the player and the stage are untouched; the recorder only writes more into
`index.json`.

- **`slidev-videos pptx <recording-dir> --deck deck.md --out talk.pptx`**
  (`src/slidev_videos/pptx.py`): one 16:9 slide per segment of
  `slidev-stage-record`'s `index.json` — a slide's clicks each a slide —
  the take full-bleed with its first frame as the poster, starting on its
  own when the slide is shown (a main-sequence `mediacall` effect,
  `playFrom(0.0)`, as PowerPoint writes "Start: Automatically";
  `--autoplay with` for "With Previous"), holding its last frame, no media
  controls in the slide show (`p14:showMediaCtrls val="0"` in presProps);
  the deck's speaker notes as plain text, a click's under a `[click K/N]`
  line. Each take is re-encoded (`--profile pptx`: NVENC VBR CQ 24 or x264
  CRF 21 under `--cap` 6M, a 12M buffer, 4:2:0 High, a key frame a second,
  faststart; `small`: the plates' 4M; `copy`). A recorder's skipped segment
  stops the build unless `--allow-skips` (a black slide naming the clip).
  Projectless; `--json`; exit 0 / 1 (a skip, ffmpeg) / 2 (usage, no
  index.json, no python-pptx). Needs the new `pptx` extra
  (`pip install "slidev-videos[pptx]"`, python-pptx ≥ 1.0), imported only
  by this command.
- **A clip slide keeps its sound.** The takes are silent (PNG frames piped
  to ffmpeg); the recorder now logs, per segment, where its clip played in
  the take — `clip.sound: { start, t, end, muted, volume, loop }`, the take's
  seconds of the first and last frame the clip played on and the clip's own
  second at the first (`bin/record.mjs` `trackClip`; the page reports each
  clip's `muted` and `volume`) — and `pptx` lays the source clip's audio
  there (from the deck's build, `--clips` or `public/videos/`), AAC at the
  web tier's -16 LUFS without a second loudnorm, at the player's `volume`,
  none for a muted clip. World segments stay silent.
- **Known limit:** the stage's own sounds — the hum, a `Soundtrack`'s music,
  the flight — are drawn by the page's audio, which the recorder does not
  capture: they are in neither the takes nor the PPTX.
- `deck.py`: Slidev's slides (hidden ones unnumbered, as the recorder
  numbers them) and their notes, ported from the talks' `talk_deck.py`.
- **A back-step holds its plate again** (a v0.8.2 bug, seen at Innoday under
  a forced `no-webgl2`: a back-step read `data-stage-plate="playing"`).
  StagePlate let go of the slide's hold as soon as the seek to the end was
  issued, and in the same `sync()`, the seek not landed and `ended` still
  false, played the plate from where it was left. The hold now lasts the
  visit: the seek is made once, and the plate rests, `loading` while the
  seek is in flight and `held` once it lands (`plateStep`,
  `stage/fallback.js`). Smoke case 15 walks it headless on synthetic plates,
  after the plate has ended and mid-way.

## v0.8.2 — 2026-10-21

slidev-videos 0.8.2 · slidev-addon-stage 0.5.2 · slidev-addon-videos 0.8.2

A patch line from v0.8.1, for the talks pinned there (Innoday on 23 Oct,
Užsikrauk karjerai on 26 Oct): what a stage deck shows where its world cannot
run, after a venue PC left Innoday on its stills and let a clip's
advance-on-end walk the deck on its own. The same change goes to `main` as
v0.10.0, on top of v0.9.0; this line carries nothing of v0.9.0.

**Every v0.8.1 deck behaves the same under v0.8.2 while its world runs**, with
one exception; without a world it differs. Precisely:
- **A clip's `advance-on-end` no longer fires within half a second of a
  press.** A navigation key, or any pointer press outside the player (the
  nav bar, the slide; a press on the player's own controls or its picture is
  not one), in the clip's last instant is the navigation; the end that
  followed used to move the deck a second time and skip a slide.
- **Without a world** (no WebGL2, no float targets, a plugin, data or engine
  failure, a context lost for good) the slide's still breathes instead of
  standing (the living still, below), and an `advance-on-end` clip stops at
  its end — the presenter goes on by hand — unless the deck has plates. A
  deck without plates asks for each slide's once (its own `public/videos/`
  and its release), is told no, and keeps the living still. Under
  `prefers-reduced-motion` the still stands alone, as before (`stage.motion`
  defaults to `respect`).
- Print, PDF export, the overview and the presenter's preview are untouched.
- `html[data-stage-layer]` is set on every stage deck now; the other marks
  only without a world. The `generated` manifest key is optional: a manifest
  without one reads as before.
- A deck's own component that times captions to the world (Innoday's
  `LhcOpening`) can show them at once without one by reading
  `html[data-stage-fallback]`; that edit is the talks', on their side.

- **Advance-on-end is decided in one place**
  (`components/video-dust/advance.js`, `shouldAdvance`): the rules in order,
  disarmed, off, loop, context, print, inactive, under the recorder, the
  page moved, a click taken, no plate, pressed. Two are new: without a world
  the clip goes on only onto the next slide's loaded plate
  (`html[data-stage-plate-next]` = page + 1: it begins on the world as it
  stood under the clip, and the clip's fade lands on it), and a press in the
  last 500 ms ends the matter. One shot per arming, and the arming also drops when the route
  moves. `slidev-videos:advance` carries `reason`.
- **Recorded plates where the world cannot run** (`stage/fallback.js`,
  `StagePlate.vue`). `slidev-stage-record --plate-only` records each slide's
  world alone — no text, halo, HUD, scrim, paper grain or push overlay: the
  stage draws its scrim and grain over the plate as over the world —
  arriving from the slide before and holding (half the frames of `--plate`;
  `index.json` gains `plateFps` and `plateOnly` beside `hold`). A plate is
  encoded on its own rate-capped profile (`bin/lib/record-ffmpeg.mjs`:
  NVENC VBR at CQ 27 or x264 at CRF 23, both under `-maxrate 4M -bufsize
  8M`, 4:2:0, faststart) where the texted takes stay near lossless: a 28 s
  plate of the example's drifting dust came to 12.8 MiB at 3.8 Mbit/s,
  where the broadcast profile gave 73.6 MiB for 20.6 s. The stage
  plays the slide's `NN-plate.mp4` muted under the text, holding its last
  frame, three slides loaded at a time (the one before, this, the next);
  only a forward step from the slide before replays a plate's arrival, a
  back-step or a jump holds its settled world. The chain is the player's
  for a clip: `public/<stage.plates>/`
  (default `videos`, gitignored) and `stage.platesRelease` (default: the
  videos addon's release), local first in dev or with
  `VITE_VIDEOS_LOCAL_FIRST=1`, the release first on a deploy. No poster: the
  plate before holds the cut until the next's first frame, which the
  recorder began on exactly that frame. A clip slide has no plate; the next
  slide's plate begins on the world as it stood under the clip, where the
  live world would have been, and the clip's fade (or its push, where the
  overlay has WebGL2) lands on it.
- **The living still** (`stage/living.js`, `StageLiving.vue`): the still on a
  48 s eased drift (to 1.045 and 1.2 % of the frame off centre, then as
  slowly back) and 600 grains of the palette's dust, additive at 30 fps;
  under a plate while it loads, alone where there is none. No shape, no
  colour of its own; paused while hidden or covered; off under reduced
  motion with `motion: respect`.
- **The layer on `<html>`:** `data-stage-layer` = `world | world-floor |
  plate | living | still`, `data-stage-fallback` (the reason, on `<html>` as
  well as the stage root), `data-stage-plate` = `loading | playing | paused |
  held | none`, `data-stage-plate-next`; `slidev-stage:fallback` on `window`
  with `{ reason, detail, layer }`. `__stage.state()` carries `layer` and
  `plate`; the shots report carries `fallback` and `layer`.
- **`stage:` keys:** `motion` (`respect`, the default: the still alone under
  reduced motion; `floor`: the world all the same — a presenter's deck sets
  it, a venue PC's accessibility setting being the venue's choice, not the
  audience's), `plates` (the folder, or `false`), `platesRelease`. The
  engine's floor under `motion: floor` (no sway, no streaks, every pose a
  cut) is not in this line: the world runs as it does.
- **`generated = true` on a manifest entry** (the CLI): a file the toolkit
  made with no raw. `sync`, `encode`, `encode-hq` and `fetch` leave it alone
  (`fetch` refuses the name), `check` accepts it unreferenced and names the
  recorder where it is missing, `publish`, `pull`, `venue` and `preflight`
  carry it, `frames` never cuts one.
- **Seeing it before the venue:** `?stage-force=<reason>` boots into that
  fallback (`context-lost` drops a live context, so the real handler runs;
  under `no-webgl2` the videos addon's dust and push overlay declines its
  WebGL2 too, so a clip leaves by its fade onto the plate, as at the venue);
  `stage-plates=off`, `stage-motion=floor|respect`; the debug panel names a
  forced reason. `slidev-stage-shots --force REASON` photographs the deck
  that way (refused with `--stills`), each frame once what stood in has
  settled on the real clock — the plate played to its end and holding
  (`data-stage-plate` = `held`), or the living still drawn — within
  `--wait` stretched to the plate's length, a plate not held by then being
  an unsettled frame (`forcedSettled` in `bin/shots.mjs`; the report line
  carries `plate` and `forcedMs`); the recorder refuses `--force`. A
  plate's 404 under a plate or the living still is no failed request to
  `slidev-stage-shots` (the stage asks for plates it may not have; a clip
  slide has none); while the world runs it is one, and a missing still is
  one everywhere. Smoke cases 12 (the example under `?stage-force=no-webgl2`:
  the living still, drawing; `--force` reports the plates refused and counts
  the stills alone), 13 (`reduced-motion&stage-motion=floor`: the world
  draws) and 14 (`context-lost&stage-debug`: the world boots, loses its
  context past the last restore, the panel names the forced reason and
  counts the three losses).
- **The venue zip's double-click launchers** (the CLI): `venue` writes
  `RUN_ME.command` (macOS; executable in the zip whatever the filesystem
  kept of the mode) and `RUN_ME.bat` (Windows; CRLF) beside `RUN_ME.txt`,
  which names them before the `python3 -m http.server` line. Each serves the
  unzipped folder on the first free port from 8000, bound to localhost, and
  opens the deck; without python it says what to install, or to open the
  talk's live URL instead. No server binary is bundled.

**To adopt the plates, a talk** pins v0.8.2 (both addons and the CLI), sets
`stage.motion: floor` in its headmatter, records `pnpm talk record <t>
--plates` (`--plate-only --fps 25 --hold 20` into `public/videos/`, the
manifest block written; about an hour for 30 slides on llvmpipe, in the
render slot), `pnpm videos:publish --only <the plates>`, `pnpm talk ready`,
`pnpm talk deploy`; `pnpm venue` after `videos:pull` for the venue zip. Then
opens the deployed deck under `?stage-force=no-webgl2` once, and
`?stage-debug` on the venue's PC first. A deck that skips all of it gets the
living still and a clip that waits for a press.

## v0.8.1 — 2026-10-11

slidev-videos 0.8.1 · slidev-addon-stage 0.5.1 · slidev-addon-videos 0.8.1

- **A printed page's scrim is its own slide's.** On Slidev 52.14's print
  route, `nav.currentSlideRoute` stays at slide 1, and the stage read `dim`
  (and the rest of `space`) from it. A deck opening at `dim: 1` therefore
  printed every page under a near-opaque scrim: Užsikrauk karjerai's PDF,
  pages 5–15 near black. On a print page the frontmatter now comes from the
  page's own slide (its context, else the slide list by number), as the
  stills already did. In an Innoday copy on 52.14 with slide 1 at `dim: 1`,
  pages 4–7 went from a mean brightness of 5.9 / 14.3 / 8.7 / 2.8 to 31.1 /
  50.6 / 29.6 / 6.7; pages 1–3 and 8–9 are unchanged. Slidev 52.19 is
  unaffected: the example exports the same before and after.

## v0.8.0 — 2026-10-11

slidev-videos 0.8.0 · slidev-addon-stage 0.5.0 · slidev-addon-videos 0.8.0

For the opening OpenData and Užsikrauk karjerai share (out of the LHC tunnel,
into a collision in the black), and the fixes the talks' renders asked for.

- **The stage's clocks.** A slide's `space.rate` sets how fast the world runs:
  every form, the dust, each builder's `t`. It takes a number, eased over
  `rateEase` seconds, or keyframes `[[s, rate], …]` from the slide's opening;
  0 freezes the world, the maximum is 8, and a slide without one eases back
  to 1.
  - `cameraRate` gives the camera a clock of its own. Bullet time is the
    world near 0 with `cameraRate: 1`.
  - `path` flies the camera through timed keys (`[[s, { at, dist, yaw,
    pitch }], …]`) on a smooth curve.
  - `space.setRate()` and the `rate` event do the same by hand.
  - stage:check reads all three.
- **`space.ambient`** (0–1, eased the same way) takes the ground and its
  glows, the nebula, the dust field, the halo, the scrim's tint and the film
  grain to true black together; the deck's own forms stay lit. Measured on
  the example: (0, 0, 0) at 0.
- **Builders get more in `ctx`:**
  - `tier` and `budget`: grains per tier, 300k / 160k / 60k / 30k.
  - `rate()`, `cameraRate()` and `on('rate', fn)`.
  - `audio()` → `{ context, out }`, the stage's output at `sound.level`,
    which the stage's own voices now go through as well.
  - Per slide, `space.hum: false` turns the hum off.
- **`exit="push"` on a VideoPlayer** pushes the camera on into a point of the
  clip's frame (`exit-at`):
  - The live clip keeps playing as it zooms, accelerating. Grains stream
    past the lens.
  - The screen ends in black, held `exit-hold` ms (600), then lifted over
    `exit-lift` ms (500).
  - A clip from a release still plays on through the push: a 2D canvas may
    draw a video it cannot read.
- **Settling under load.** A frame `--changed` caught failing (not settled,
  failed, a page error or a failed request) is no longer cached: it is shot
  again. One slow run had blocked every later `talk ready` (OpenData,
  Užsikrauk karjerai). Settle counts seconds at rate 1, waits for the last
  rate key and the end of the path, and takes a frozen world as settled. Its
  wall cap also stretches, up to fourfold, to the pace a loaded machine
  measures. Two renders on one gluon node ran at about 2 fps.
- **Docs.**
  - The README's cover example carries no text. The talks put pictures and
    numbers on screen.
  - "Animate from `t`" now covers a slide's own timers too: a `setTimeout`
    races the headless tools.
  - A deck that opens on a clip needs `layout: default` on slide 1.

## v0.7.0 — 2026-10-09

slidev-videos 0.7.0 · slidev-addon-stage 0.4.0 · slidev-addon-videos 0.7.0

The batch of the talks' findings since v0.6.6, in one release. It carries
v0.6.9's freeze fix unchanged.

- **Stills are taken at each slide's last click** (`--stills-at last`, the
  default), the moment `slidev export` prints. Before, `--stills` shot click 0,
  and a printed slide's text could describe marks its world did not show yet.
  `--stills-at first` takes click 0 as before. One still per slide, `NN.jpg`,
  serves print and the on-screen fallback alike, so the fallback shows the
  slide's world complete. **Changed:** rerun `--stills` for a deck whose
  slides have clicks.
- **`slidev-stage-check` warns about a builder on its own clock**
  (`unsaid-clock`): a deck builder whose `assemble()` calls `onDone` at once
  and plays on after it, or that plays its steps from a listener of its own
  with no `assemble()`, and never mentions `busy`. Shots, stills and the
  cover's title take such a form as standing mid-fill. Set `api.busy` (a value
  or a function, true while it moves); `busy: false` says its steps land at
  once. The README says so in bold. Only types a station uses are warned
  about: on the talks' main as of this tag, OpenData's streams, portraits and
  collision; Užsikrauk karjerai's and Innoday's none. (As tagged, this line
  named Užsikrauk karjerai's histogram, path and quintet: that came from a
  stale checkout, and they have set `api.busy` since v0.6.6.) No
  motion probe by default: the dust drifts forever and a
  form's motion lives in its shader, so the CPU has nothing cheap to watch.

In `cern_outreach_talks` (branch `fix/live-walk-retry`, not in this tag):
`pages_check` asks a slide that is slow to appear for a second time, with
20 s more, and walks to the deck's count, so a walk that stops short fails.
`talk deploy` walks the live deck once more before it reports a failure, and
reports both attempts.

## v0.6.9 — 2026-10-09

slidev-videos 0.6.9 · slidev-addon-videos 0.6.9 · slidev-addon-stage 0.3.9

- **No freeze as a dust clip arrives.** Innoday's CERN aerial clip held the
  main thread 14–20 s (under a software renderer) as it came in as dust. Two
  causes, both fixed. The frame-strip tiles the dust reads its colours from were
  GPU-backed canvases, and every `getImageData` on them waited on the GPU; they
  are CPU-backed now (`willReadFrequently`): 7 ms instead of 2.3 s for a clip's
  first tiles. And the player copied the playing `<video>` into a canvas to
  read it before finding the canvas tainted, which a release-hosted clip always
  is: the copy is skipped for a cross-origin clip, and the strip stands in as
  it did. A CPU profile of Innoday's slide 7 → 8: 14.2 s in one `drawImage`
  before, no task over 1.6 s after.

## v0.6.8 — 2026-10-09

slidev-videos 0.6.8 · slidev-addon-videos 0.6.8 · slidev-addon-stage 0.3.8

- **Grains are sized to the frame, not in raw pixels.** On a phone's ~220 px
  slide band a grain of fixed pixel size covers several times the share of the
  picture it does at 1600×900, so grains overlapped many times over and an
  additive pile-up washed out to white (after v0.6.7's guard, the white the
  owner's iPhone showed instead of black). The field, the engine's own forms
  (galaxy, collider, constellation …) and StageHero now size grains by the
  drawing buffer's height over 900. At 1600×900 nothing changes: the example's
  stills are byte-identical to v0.6.7's. At iPhone size its galaxy is fine
  grains again instead of blurred blobs.
- A talk's builder can return `frameScale` (a `{ value }` uniform the engine
  keeps at buffer height / 900) to size its grains the same way; `pixelRatio`
  stays the device pixel ratio, so a builder that sizes its own grains, as
  Innoday's now do, is not scaled twice.

## v0.6.7 — 2026-10-09

slidev-videos 0.6.7 · slidev-addon-videos 0.6.7 · slidev-addon-stage 0.3.7

- **One over-bright pixel no longer blacks out the world.** On an iPhone
  (iOS 18.7, Apple GPU) Innoday's stage ran at 60 fps with no context lost and
  drew black, after the funnel flashed once. A pixel that overflows the
  composer's half-float target (additive grains piled past 65504, a shader
  dividing by zero) becomes Inf or NaN; bloom spreads it over the frame and
  tone mapping turns it to NaN, which shows black. A guard pass after the scene
  now makes every pixel finite (NaN 0, Inf and overflow at a ceiling of 64)
  before bloom. Reproduced in Chromium by putting one quad writing 1e20 in the
  scene: on v0.6.6 the whole world went black under the slide's text, now it
  draws.
- `?stage-debug` reports `float-linear` and `float-blend`, and three switches
  narrow a fault down on the device: `stage-post=off`, `stage-targets=half`,
  `stage-tier=0..3`.

## v0.6.6 — 2026-10-09

slidev-videos 0.6.6 · slidev-addon-videos 0.6.6 · slidev-addon-stage 0.3.6

- **What ends hidden prints hidden.** v0.6.5 printed with `animation: none`,
  which also undid animations that end hidden: Innoday's part words, which
  fade out over the photos, printed on top of them. In print every animation
  now jumps to its end and holds it (duration and delay 0, one iteration,
  fill both), so text that rises in prints and text that fades out does not.
  The kit's reduced-motion and `@media print` rule does the same. StagePhoto's
  headline still shows. On a rasterised PDF: a card rising 3 s in and a word
  fading out 2 s in; on v0.6.5 both printed, now the card prints and the word
  does not.
- Worth knowing for a deck's type: Slidev's default `h1 + p { opacity: .5 }`
  greys the line after a heading.

## v0.6.5 — 2026-10-09

slidev-videos 0.6.5 · slidev-addon-videos 0.6.5 · slidev-addon-stage 0.3.5

- **Late text prints.** Slidev's export prints with screen media, so the
  kit's `@media print` rule never ran, and a page is taken as soon as it has
  loaded: text that rose or faded in late printed empty. On print pages
  (`.print-slide-container`, `html.print`) nothing animates or transitions and
  everything stands at its end state; StagePhoto's headline and photo show.
  On a rasterised PDF of a test deck, a card rising 3 s in printed empty before
  and prints now.
- **shots: a clip found in a release is no failed request.** A local-first
  build (`VITE_VIDEOS_LOCAL_FIRST=1`, as `talk ready` builds) asks
  `videos/<clip>` first and gets a 404 when `public/videos` is empty; shots
  counted it. A clip's miss is now held and dropped once the same file answers
  from any tier, as `pages_check` treats clips. OpenData's slides 1–3: two 404s
  before, none now.

## v0.6.4 — 2026-10-09

slidev-videos 0.6.4 · slidev-addon-videos 0.6.4 · slidev-addon-stage 0.3.4

- **`enterable`: a form a camera is meant to stand in.** `slidev-stage-check`
  warned camera-inside-form for every pose inside an object's radius, so a
  floor the camera walks on or strands that wrap round it warned on every
  slide (9 warnings for OpenData's floor, 5 for Innoday's strands).
  `registerBuilder(type, fn, { fields, enterable: true })` marks a type, and
  `"enterable": true` one object in space.json; `ring` is enterable as it was.
  A galaxy still warns: from inside, its grains are drawn across the screen.
  With the one-line mark, both talks check without a warning.

## v0.6.3 — 2026-10-09

slidev-videos 0.6.3 · slidev-addon-videos 0.6.3 · slidev-addon-stage 0.3.3

- **`slidev-stage-record` under 12 fps records at the live pace.** The
  engine clamps a frame to 1/12 s (StageHero's simulation to 1/30 s), so a
  take at `--fps 6` moved the world at half speed and one at 10 fps about
  20 % slow. The recorder lifts the clamp to its own frame time
  (`globalThis.__stageMaxDt`); a page outside the recorder keeps it. The
  example's flight settles at 8.3 s of video at 6 fps and 8.1 s at 24 fps
  (16.3 s at 6 fps before).

## v0.6.2 — 2026-10-09

slidev-videos 0.6.2 · slidev-addon-videos 0.6.2 · slidev-addon-stage 0.3.2

- **A slower form is no longer photographed half built.** With several
  forms that build themselves at one station, the engine announced the
  station assembled when the first finished; now it waits for the last (the
  first still gives the dust its pulse). The headless tools' settle (shots,
  `window.__stage.settle`) reads that, and also `api.busy`, a new optional
  builder flag for a form that moves on its own clock without `assemble()`.
  The example's tally station gains a second form that starts 4 s late
  (`tally`'s new `delay`), and the smoke test checks the settle waits for it:
  before, it settled with that form at 0 of 100.

### Upgrading from v0.6.1

- `html[data-space-assembled]` now comes when the last form at a station
  finishes, not the first: talk CSS keyed to it (a cover title fading in, say)
  may appear later on a station with more than one self-building form.

## v0.6.1 — 2026-10-09

slidev-videos 0.6.1 · slidev-addon-videos 0.6.1 · slidev-addon-stage 0.3.1

- **No warm text.** A palette has a text accent, `text` (CSS
  `--stage-text-accent`), which the CSS kit's kickers, the cover's and a
  section's label, StagePanel's kicker and StageHero's kicker are set in.
  It is the accent in `classic` and `blue` (unchanged), and light blue
  `#9fd8ff` in `ember`, whose kickers were amber `#ffb168`; ember's amber dust,
  glows and lights are as they were. A palette given a new `accent` and no
  `text` carries the accent into its text, as before.

## v0.6.0 — 2026-10-09

slidev-videos 0.6.0 · slidev-addon-videos 0.6.0 · slidev-addon-stage 0.3.0

v0.5.4 with the three branches that waited beside the releases: the CLI
hardened, the stage addon fit for the talks' own builders and counters, and
headless review that settles on the engine's clock.

### Headless review (`slidev-stage-shots`, feat/shots-v2)

- **Settles each frame on the engine's clock** instead of waiting: the world
  runs fast and undrawn until the camera has landed, nothing assembles and
  `--settle` engine-seconds (default 6) have passed since the slide or click
  changed; `--wait` is a wall-time cap. Randomness is seeded, so two runs with
  `--seed` and `--no-halo` give the same pictures. Under a software renderer
  a still settles in about 2 s instead of the 7–36 s v0.5.4's real-time wait
  took (and a fixed wait caught slides mid-flight).
- **`--stills`** keeps its v0.5.3 meaning on the new engine: the world alone,
  one `NN.jpg` per slide, for print, PDF export and the static fallback.
- One NDJSON line per frame (the settle, renderer and backend, overflow, page
  errors, failed requests, every text box with the luminance behind it); exit
  0 clean, 3 problems, 1 the run failed, 2 bad arguments, 128 + n a signal.
- `--changed` (only what changed, public files keyed by their bytes),
  `--sheet`, `--clicks none|last|all`, `--base` (read from index.html by
  default: a Pages build is served under its base), `--jobs`, `--probe`,
  `--draft`, `--burst`/`--every`, `--dev deck.md`, `--gl`, `--seed`,
  `--no-halo`, `--console`. Runs queue on `/tmp/slidev-stage-shots.lock`; a
  signal stops the whole run and writes the report so far.
- `window.__stage`: one documented probe (`state()`, `settle()`, `fps()`,
  `holdQuality()`); `canvas.__space` and the other handles stay as aliases.
- `bin/lib/chromium.mjs`: one launcher for shots, record, safe and the smoke
  tests, on the best WebGL the machine reaches (a native NVIDIA driver, WSL's
  GPU through Mesa d3d12, llvmpipe, then SwiftShader with a warning);
  `SLIDEV_STAGE_GL` / `--gl` force one. playwright-chromium pinned to ~1.59.1.

### The stage addon (fix/stage-addon)

- **`slidev-stage-check` names the slide and a code** for every problem
  (`unknown-station`, `missing-anchor`, `bad-pose`, `camera-inside-form`, …),
  suggests a close name, reads slides as Slidev counts them (hidden ones not),
  and finds the types and palettes a deck registers in its own `setup/`.
  `--json` prints the problems with their codes. The v0.5.1 place checks
  carry over as `duplicate-place`, `place-is-station` and `unknown-group`.
- **`<StageCount>`**: a number that counts with its slide, or with a form's
  own value (`for="grains"`), taking every prop of the talks' `Count.vue`.
- The addon ships the Vite config the talks copied (one three.js and one
  builder registry when a deck brings its own copy); `static-ground` draws
  the gradient without the world; the probe handle carries the options as
  resolved. No shader calls `smoothstep` with reversed edges (undefined in
  GLSL; black on some GPUs).

### The CLI (fix/cli-hardening)

- **`slidev-videos doctor`**: the CLI install, ffmpeg, gh, rclone and the
  deck's addons, in one report. **`contact-sheet`** tiles a candidate clip
  into one PNG.
- `--json`, `--version`, and `--project` before or after the subcommand; an
  explicit `--project` must exist.
- ffmpeg and ffprobe are picked for reading HTTPS, not taken first on PATH,
  and never a directory with one but not the other.
- `preflight` probes what the player serves, in parallel and from a cache;
  one bad probe no longer sinks the run. `venue` builds with
  `VITE_VIDEOS_LOCAL_FIRST=1`.
- `frames` cuts from the web tier a deck plays, downloads into a temporary
  directory, and a SIGTERM removes every download (exit 143). `--prune` keeps
  the whole manifest and deletes only with `--yes`.
- NVENC web encodes reach libx264's quality at its size, not twice it.

### Upgrading from v0.5.4

- Pin `#v0.6.0` for both addons and `@v0.6.0` for the CLI.
- `slidev-stage-check` output changed shape: each line starts with its slide;
  `--json` gives `{ ok, problems: [{ slide, line, code, level, msg }] }`.
- `slidev-stage-shots`: `--wait` is now a cap, not the wait; a script that
  read `report.json` reads `<out-dir>/shots.ndjson` (or passes `--json`).
- A talk that copied the addon's Vite config (`optimizeDeps.exclude`) can drop
  its copy.

## v0.5.4 — 2026-10-09

slidev-videos 0.5.4 · slidev-addon-videos 0.5.4 · slidev-addon-stage 0.2.4

Print and export, from the talks' first v0.5.3 exports:

- **Every print page showed slide 1's still** on Slidev 52.14 (the talks'
  version): its `useNav()` returns the deck's nav, which stays at 1 on the
  print route. The stage reads each page's own slide context. Checked on
  52.14.2: three pages, three stills.
- **`html[data-stage]` went missing in print**, and with it the CSS kit and
  every deck style scoped to it (the theme's background drew over the still,
  the type fell back to the theme's font): one stage mounts per page, and the
  first to unmount removed it for all. The page-wide marks are now counted.
- **A PDF a tenth the size**: the stage's paper grain (an SVG noise filter)
  printed as a page-sized raster on every page, and a filtered StagePhoto as a
  lossless one; in print the grain is left out and photos print unfiltered.
  The halo layer's canvas is not mounted in print. Innoday: 170 MB → 12.7 MB
  for 29 slides.
- **`slidev-stage-shots` settles each slide** before the shot (the camera
  landed, the forms gathered, StagePhotos handed over, transitions done),
  `--settle` seconds at most, instead of a fixed `--wait`, which caught slides
  mid-flight under a software renderer; the report names any that had not.
- **Posters** skip a speck on black: the first frame with 5 % of it lit
  (else anything lit at all), and a manifest entry's `poster = "0:24"` names
  the moment; a changed moment cuts the poster again.

## v0.5.3 — 2026-10-09

slidev-videos 0.5.3 · slidev-addon-videos 0.5.3 · slidev-addon-stage 0.2.3

- **Print and PDF export of a stage deck.** Slidev's print route mounts the
  stage once per page; each booted a WebGL world, so a long deck ran out of
  contexts and printed blank pages slowly. The stage now draws no world in
  print and shows the slide's still under the slide's own text:
  `public/stills/NN.jpg` (`stage.stills`), written by the new
  `slidev-stage-shots --stills` from a real render of the world alone. The
  example's six pages export in about 8 s.
- **The static fallback shows the same stills** (no float targets, reduced
  motion, a lost context at the lowest tier), not only the gradient.
- **`slidev export --range` works on hash-router decks**: it printed every
  slide (Slidev read the range from the hash's query); the stage addon sets
  the print range from the address. `--range 2-4` → three pages.
- **VideoPlayer in print and export** shows the clip's first lit frame, not a
  live `<video>` (a clip the exporting browser could not decode printed as a
  blank box). **`slidev-videos frames`** writes it as `<clip>.poster.jpg` beside
  the strip (up to 1280 px; `frames --all` for every clip); without one the
  strip's first lit tile is used. Strips cut before v0.5.3 are cut again once
  to add the poster.
- **Why the stage fell back, readable from a phone.** Every fallback sets
  `data-stage-fallback` on the stage root (`reduced-motion`, `no-webgl2`,
  `no-float-target`, `plugin`, `data`, `init`, `context-lost`) and logs one
  `stage: fallback — <reason>` line. `?stage-debug` in the address shows a
  panel with the reason, the GPU, float / half-float support, the render
  targets in use, the simulation size, pixel ratio, frame rate, textures,
  programs and shader errors.
- **A lost WebGL context no longer leaves the slide on black.** The stage
  stops drawing, shows its static background, and builds the world again one
  quality tier lower on a fresh canvas (photo places go back in); after two
  losses, or one at the lowest tier, the static stage stays. Shader compile
  errors are counted and logged.
- **Quality tiers** 0 (full) … 3 (floor), picked from the device: a phone
  (coarse pointer, small screen) starts at 2, a tablet or ≤ 4 GB at 1, a GPU
  with textures under 8192 at 2; `stage.tier` pins one. A tier caps the
  simulated field, the drawing buffer and a photo place's grains and textures
  (space.js `TIERS`).
- **Photo places hold far less GPU memory**: their photo and depth map are
  uploaded at about twice the grain lattice (1200 px for 600 grains, at most
  the tier's cap), not at full size (2400 px, ~23 MB a place with mipmaps
  off). The sharp picture at the front view is the page's `<img>`, unchanged.
- **Bloom follows the buffer's width**, so a phone's small buffer, or the
  frame-rate guard's lower steps, no longer wash a bright core out white.

### Upgrading from v0.5.2

- Pin `#v0.5.3` for both addons and `@v0.5.3` for the CLI.
- For print and export: `slidev-stage-shots <dist> public/stills --stills`,
  and `slidev-videos frames --all` for the posters; commit both. A talk's own
  print stills (`.print-still` over the slide) can go.
- On a phone, `?stage-debug` says how the stage runs or why it fell back.

## v0.5.2 — 2026-10-09

slidev-videos 0.5.2 · slidev-addon-videos 0.5.2 · slidev-addon-stage 0.2.2

- **Place groups.** `<StagePhoto mode="place" group="inventions">` and a
  slide's frontmatter `places: { inventions: true | false }` show or hide
  the group from that slide on, with a 1 s fade. Before the first slide that
  names a group it is the opposite, so one line on Part II's first slide keeps
  Part I's frames clear of Part II's places. The state comes from the slide
  list, so going back or jumping is right. A place the pose stands at always
  shows. `slidev-stage-check` reports a `places:` group no place is in.
  Engine: `space.setPlaceGroups()`, `placeGroups`, `placeVisibility`.
- **StagePhoto on GitHub Pages.** The photo and its depth map are resolved
  against the deck's base, so a deck served under `/<repo>/<talk>/` finds
  `/figures/x.jpg` and `x.depth.png` (they 404ed at the domain root, and a
  place had no grains). Paths that already carry the base, relative paths and
  full URLs are left as they are.
- **`humAt: all`** (or `'*'`): the hum plays on every pose, not only within
  reach of the listed stations.

## v0.5.1 — 2026-10-08

slidev-videos 0.5.1 · slidev-addon-videos 0.5.1 · slidev-addon-stage 0.2.1

- `slidev-stage-check` accepts StagePhoto places as pose targets: it reads
  every `<StagePhoto mode="place">` in the deck and the pages it pulls in
  (`src: ./pages/x.md`), by `place-id`, else the image's file stem, and stops
  reporting `space: { at: <place-id> }` as unresolved. A place-id used twice,
  or one that is also a station id, is reported.

## v0.5.0 — 2026-10-08

slidev-videos 0.5.0 · slidev-addon-videos 0.5.0 · slidev-addon-stage 0.2.0

### Clips (`slidev-addon-videos`)

- **Dust that fills the frame.** With `transition: dust` a clip now arrives as
  grains spread over the whole frame, in the clip's own colours, that
  condense in place into the full-bleed picture; leaving, it breaks up where
  it stands. `dustStyle: flight` keeps the earlier look (a card that gathers
  off in the world and flies to the frame). Dispersed grains are capped at
  luminance 0.62 and only about a third of them show, thinner toward the
  edges, so a pale picture never veils the frame and the world shows through.
- **A clip that opens on black** arrives as its first lit frame and plays
  from there (`dustFrom: lit`, the default; `start` keeps the opening). A
  frame counts as lit on the whole, or when a small subject is lit on black
  (0.2 % of its pixels), so an animation that opens on one figure in the dark
  no longer shows a second of black.
- **advance-on-end**: `<VideoPlayer advance-on-end />` (or
  `videos.advanceOnEnd`) goes to the next slide when the clip ends, once,
  from the audience's slide only (not the presenter window, overview,
  preview, print, or under the recorder), and not after the speaker has left
  the slide or clicked on it. Sends `slidev-videos:advance`.
- A leaving clip announces the mean colour it broke up from; the stage tints
  its dust with it. `videos.dustMs: [arrive, leave]`. The dust sheet is seen
  through a camera like the stage's.

### Photographs (`StagePhoto`, new)

- `<StagePhoto src focus>…</StagePhoto>` renders the kit's `.hero` markup
  (a talk's `.hero` styles apply) and arrives and leaves as grains coloured
  from the image itself (no strip file). The slot (headline, credit) waits
  for the picture: hidden while the grains gather, in over 300 ms once the
  sharp image is up, out in 250 ms before it breaks up, so two headlines
  never show at once (`:hold-text="false"` opts out).
- `arrive="camera"`: the grains condense when the stage camera is 85 %
  through its flight to the slide's pose (at most 3 s), so the flight shows.
- `mode="place"`: the photo stands in the world as a grain cloud, each pixel
  at its depth from a depth map, a relief (`relief`, default 0.2 of its
  width). A slide's pose `space: { at: <place-id> }` flies to its front view;
  there the relief flattens and the sharp image takes over. Leaving, it rises
  back into relief, dimmer, and stays in the world. In relief the grains are
  off their lattice, soft and round, with a mild depth of field.
- Presenter, overview, preview, print and reduced motion show the plain image.
- Known limit: the grains carry the bare photo, not a talk's `.hero`
  gradient, which steps in at the hand-over.

### The CLI (`slidev-videos`)

- **`slidev-videos depth <images>`** writes `<image>.depth.png` beside each
  photo (white = near) with Depth Anything V2 Small (ONNX, Apache-2.0) on
  the CPU through onnxruntime, under a second per image. Needs the `depth`
  extra; no project (`videos.toml`) needed.

### The stage (`slidev-addon-stage` 0.2.0)

- **Everything is grains**: `galaxy` and `collider` forms; whatever builds
  itself gathers on arrival at its station; `c` builds it again.
- **Flights**: streaks while the camera flies; a whoosh and a rising tone
  beside the hum (`sound: { hum, flight, clip, level }`); a slide's pose may
  set its own flight time (`space: { …, flight: 1.6 }`); the camera sends
  `slidev-stage:arrive` and exposes `flightProgress` and `camera`.
- **Broadcast**: `stage.look: broadcast` for a deck that is filmed or
  streamed (no film grain or fringes, fewer and larger grains, calmer bloom
  and flights, a ground lifted off near-black); the CSS kit scales its type
  and keeps to title-safe on air.
- **slidev-stage-record**: a deck to one video per slide on a fake clock, a
  slide after a clip recorded from the clip's last frame, and a slide counted
  as still only once its StagePhotos have arrived. **slidev-stage-safe**: the
  smallest type and the safe area per slide.
- Places: `addPhotoPlace` / `removePhotoPlace`, places as pose targets, poses
  held `still`.
- Playwright pinned to 1.59 (Chromium 147).

### Upgrading from v0.4.0

- Pin `#v0.5.0` for both addons and `@v0.5.0` for the CLI.
- A deck with `transition: dust` gets the full-frame arrival; set
  `videos.dustStyle: flight` to keep the old one.
- Run `pnpm videos:frames` again only if clips changed; strips are as before.
- For photo places: `pip install "slidev-videos[depth]"` and
  `slidev-videos depth public/figures/<photo>.jpg`, then commit the maps.
