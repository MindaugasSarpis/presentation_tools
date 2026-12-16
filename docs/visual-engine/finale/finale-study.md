# The LPPM finale as the first shot spec

A study of how `lhcb_to_fcc6.mp4` (the picture) and `starfire_lhcb.m4a` (the music, riser and boom) were made, and a proposal for a declarative shot spec that a `visuals render` command reproduces. Written 16 Dec 2026, read-only, from `outreach_talks` origin/main (8917644), branch `talk/licejus`, `presentation_tools` (tags v0.8.3 and v1.0.0-rc.8, worktree `ve-petpix`), and the take's leftovers in `/tmp/lppm-slomo/`.

## Source keys

All paths in `outreach_talks` are on origin/main unless marked otherwise. Line numbers are those files' own lines.

| key | file |
|---|---|
| `LC` | `talks/2026_12_21_LPPM/CLAUDE.md` |
| `LD` | `talks/2026_12_21_LPPM/deck.md` |
| `SL` | `talks/2026_12_21_LPPM/scripts/starfire_lhcb.py` |
| `LB` | `talks/2026_12_21_LPPM/scripts/lhcb_boom.py` |
| `P5`, `P6` | `talks/2026_12_21_LPPM/videos/recipes/karjera-slomo.patch`, `karjera-slomo6.patch` |
| `R5`, `R6` | `talks/2026_12_21_LPPM/videos/recipes/lhcb_to_fcc5.report.json`, `lhcb_to_fcc6.report.json` |
| `LM` | `talks/2026_12_21_LPPM/videos/manifest.toml` |
| `KD` | `talks/2026_10_26_UzsikraukKarjerai/deck.md` (Užsikrauk karjerai, "Karjera") |
| `KS` | `talks/2026_10_26_UzsikraukKarjerai/public/data/space.json` |
| `IL` | `talks/2026_10_26_UzsikraukKarjerai/setup/InsideLhcb.vue` |
| `LF` | `talks/2026_10_26_UzsikraukKarjerai/setup/LisFlag.vue` |
| `SB` | `talks/2026_10_26_UzsikraukKarjerai/scripts/starfire_bed.py` |
| `KM` | `talks/2026_10_26_UzsikraukKarjerai/videos/manifest.toml` |
| `CO` | `components/lhc-opening/collision.js` |
| `IM` | `talks/2026_12_02_Licejus/videos/manifest.toml` (branch `talk/licejus`) |
| `ID` | `talks/2026_12_02_Licejus/deck.md` (branch `talk/licejus`) |
| `REC` | `presentation_tools` tag v0.8.3, `packages/stage/bin/record.mjs` |
| `CLK` | `presentation_tools` tag v0.8.3, `packages/stage/stage/clock.js` |
| `SP` | `presentation_tools` tag v0.8.3, `packages/stage/stage/space.js` |
| `SR` | `presentation_tools` tag v1.0.0-rc.8, `packages/stage/README.md` |
| `VE` | `ve-petpix`: `docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md` |
| `VR` | `ve-petpix`: `packages/visuals/README.md` |
| `T6` | `/tmp/lppm-slomo/tools/poses6.json`, `apply_slomo6.py`, `take-index6.json` (not committed anywhere) |

Clocks used below:

- **T** is output time: seconds of the clip, `frame / 50`. The camera ran on this clock at rate 1 throughout (`P6:207`, `R6:48`).
- **W** is world time: the stage's `elapsed`, which advances by `frame time × rate` (`SP:521-532`). The collision, the detector, the fades and the world labels run on it.
- **M** is music time: seconds into `starfire_lhcb.m4a`. In the file, `M = track − 81.38`.

---

## 1. The finale as it was made

### 1.1 Lineage

- `lhcb_to_fcc6.mp4` is a new take of Karjera's slide 16, the live close (`KD:518-590`). It was recorded on Karjera's own pin, slidev-addon-stage v0.8.3 (commit 6f5cea7), in a detached scratch worktree of outreach_talks main at 2b5f849, with `P6` applied (`R6:87-101`).
- The baseline is Licėjus' `close2.mp4`. That is the same slide recorded on 1 Dec, with the person's grains at weight 0.3 and the two depth labels deleted (`IM:73-78`).
- On Licėjus' branch, the close is slide 21 `lis_flag_50.mp4` (`ID:563`) followed by slide 22 `close6.mp4` (`ID:590`). close6 is close2's picture with an offline mix.
- LPPM's earlier cuts were all trims of close2 (see §2):
  - `lhcb_to_fcc2` is LDFK's cut, 17.0 to 45.3 s;
  - `lhcb_to_fcc3` is `-ss 7.0 -t 38.3`;
  - `lhcb_to_fcc4` is `-t 45.3`.
- `lhcb_to_fcc5` and `lhcb_to_fcc6` are new takes with slow motion.

### 1.2 Slides, stations, objects, steps

**Karjera slide 15** (`KD:489-517`):

- `lis_flag_50.mp4`, 16.5 s, silent (`KD:494`). It is Innoday's Blender render of a SciFi module, its cold box and the Lithuanian flag, motion-interpolated from 25 to 50 fps (`KM:64-73`).
- Its last frame is the first frame of the close. The recorder plays a clip to its end before it records the next slide (`REC:37-40, 380-394`). The take's edit list records `from: {slide: 15, clipsEnded: [videos/lis_flag_50.mp4]}` (`T6` take-index6).

**Karjera slide 16**, the close (`KD:518-590`): `space: dim 0, sway 0, ambient 0`, a 23-key `path` (`KD:525-547`), `clicks: 1`. The objects on the slide:

- `<InsideLhcb det="detp" :land-y="-470" :delay="13.86" :fade-at="38.5" :sync-to="{src:'starfire_finale', at:13.52}">` (`KD:552`). It brings in the detector, starts the collision and lets both go.
- `<LisFlag :fade-at="38.5">` (`KD:555`). It takes over from the clip's last frame:
  - the still `figures/lis_last.jpg` and its depth map become 320 000 grains at the cold box (`anchor [1009.54, -482.40, 0.96]`);
  - the grains shrink to the detector's scale as the camera pulls back;
  - they bring in the room step `cavp` once the camera is 6 units from the flag (`roomAt: 6`; `LF:12-40`);
  - the still holds 400 ms and then fades over 1400 ms.
- `<Grains :set="{… accel: 1}">` (`KD:556`). This is the accelerator map.
- `<ClickBus name="bang" :click="1">` (`KD:557`). This is the click's CMS collision and "Ačiū". It is not in the take, which was recorded with `--clicks none`.
- `<Soundtrack … :drop="{clock:'world', at:16.36, file:'audio/starfire_finale.m4a', hit:16.02, duck:99, xfade:2000, quiet:0.8}">` (`KD:560`). This is the live deck's music. The take is silent.
- `<WorldLabel>` "LHC – mano greitintuvas" at `delay` 44.5 and "FCC – jūsų greitintuvas" at 47.5, both in world seconds (`KD:561-563`). In fcc6 they fall at about T 49.5 and T 52.5, after the cut. The "100 m" and "~200 m" labels were deleted by the patch (`P6:177-178`).

**Station `cavern`**, `pos [1000, -480, 0]` (`KS:1125`), with these objects:

- `inside`: type `lhc-collision` with `approach: 2.5` world s (`KS:1153`), `light: 4.0`, `flash: 0.05`, `pipe: 1.2`, `scale: 1.2`. `P6` adds `bunchGain: 2.2` and `bunchSize: 1.5` (`P6:186-191`).
- `det`, `floor`, `cradles`, `oc`, `omega`: other slides'.
- `detp`: type `detector`, source `data/lhcb-grains.bin` plus `.shape.bin`, `alpha 0.8`, `size 0.85`, `pulse: inside`, `cascade {after: 4, rate: 0.34, speed: 12}` (`KS:1413-1416`), `steady: true` (`KS:1418`), and a `hole` round the flag.
- `shaft`, `floorp`, `beams`, `roof`, all `of: cavp` (`KS:1428-1490`).

**Station `accel`**, `pos [1018.48, -400, -5.18]` (`KS:1510`): `accel` (the map), `bang`, `thanks`.

**Steps and triggers on slide 16:**

| what | when | source |
|---|---|---|
| `detp` on | at slide entry | `IL:60` |
| room `cavp` | by camera distance, about T 5 | `LF` `roomAt` |
| collision `inside` = 1 | when the trigger fires (§1.4) | `IL:73-75` |
| world rate ramps | on the collision's `start` and `cross` bus events | `P6:217-224` |
| collision and detector let go | world 38.5 s | `IL:70` |
| map | shows as the camera rises (no step needed) | `accel.js` header |

### 1.3 The camera path, with times

All keys are on the camera clock T.

**The deck's own path** (`KD:525-547`): 0 and 2 (the flag, `dist 2.236, yaw -90, pitch -29.74`); 5.5; 8.5; 12 (the whole detector, dist 24); 16.4; 26; 33.8; 38 (the climb); 40.5 (through the surface); 42.8 (the map); then 50 to 150, every 10 s (an orbit of 1.2° a second).

**fcc6** (`P6:61-163`; `R6:47-58`):

- Keys 0 and 2 are kept.
- 74 keys 0.3 s apart from 5.5 to 26.48 s, sampled by PCHIP from eleven control poses (`T6` poses6.json; `R6:57`). The engine times a path linearly between keys and joins them with centripetal Catmull-Rom (`CLK:49-85`), so the dense keys carry the easing.
- Some of the control poses are written relative to the crossing (c = 18.08):

| key | T | at | dist | yaw | pitch | what |
|---|---|---|---|---|---|---|
| 5.5 | 5.5 | [1009.6, -482, 0.8] | 7 | -80 | 4 | out of the module's end |
| 8.0 | 8.0 | [1010.6, -481.75, 1.6] | 14 | -50 | 4 | |
| 10.8 | 10.8 | [1012, -481.5, 2.5] | 24 | -18 | 4 | the whole detector (`P6:80`) |
| 12.2 | 12.2 | [1012, -481.5, 2.5] | 24.4 | -16.5 | 4 | the push in starts (`P6:84`) |
| c−2.6 | 15.48 | [1004.5, -480.6, 1.0] | 15.5 | -38 | 4.5 | `P6:95` |
| c−1.0 | 17.08 | [1001.1, -480.2, 0.3] | 9.8 | -36 | 5 | `P6:101` |
| c+2.2 | 20.28 | [1000.6, -480.0, 0.1] | 7.2 | -21 | 5.5 | the closest, 7.1 units from the IP at 20.3 s (`R6:53`) |
| c+4.1 | 22.18 | [1001.4, -480.1, 0.2] | 9.0 | -15.5 | 5.5 | the bloom (`P6:119`) |
| c+5.6 | 23.68 | [1006.5, -480.9, 1.4] | 17.5 | -13 | 4.5 | `P6:125` |
| c+8.4 | 26.48 | [1012, -481.5, 2.5] | 25 | -12 | 4 | the deck's 16.4 s pose (`P6:135`) |

- At the crossing the camera is 8.3 units from the interaction point; in fcc5 it was 28.6. The IP is at 44 % of the width and 49 % of the height (`R6:53`). The push in peaks at 6.8 units/s at 13.5-14 s (`R6:52, 113`).
- After 26.48 s the deck's own keys follow, each 4.06 s later: 30.06, 37.86, 42.06 (the climb), 44.56, 46.86 (the map), then 54.06 to 154.06 (`P6:136-163`).
- The 4.06 s is the world time the slow motion costs (5.05 s) less the deck's own `freeze` (0.99 s), rounded to a frame (`R6:97`).

### 1.4 The crossing: what triggers it, and when

**How the collision starts.** InsideLhcb starts it (`bus.set('inside', 1)`) from a 50 ms `setInterval` watcher (`IL:67-76`). The rule:

- with music, when the `starfire_finale` element reaches 13.52 s;
- otherwise, when the camera has been below world y −470 for `delay + 1` = 14.86 world s.

**Which rule fired in the take.** The recorder's page runs on a stepped fake clock and the takes are silent (`REC:2-7, 186-192`), so the music rule could not run. The baseline's crossing at T 17.42 is 2.5 s (the `approach`) after a start at about T 14.92 (`R5:19, 39`). That matches the fallback: 14.86 s, plus the first 50 ms poll that registers the camera as below −470. **In every take the collision was started by the no-music fallback timer, not by the music.**

**The collision's events.** At its start the collision emits `start {at, cross: at + approach}`. It emits `cross` on the first frame with `t ≥ uTc` (`CO:282-303`).

**The slow motion,** from the `slomo` prop (`P6:199-224`; `<InsideLhcb … :slomo="{ease: 0.6, pre: 0.3, rate: 0.083333, after: [[2.2, 0.083333], [4.4, 0.35], [6.347, 1]]}">`, `P6:169`):

- On `start`, `setRate([[lead, 1], [lead + ease, rate]], {camera: 1})`, where `lead = (cross − at) − (ease·(1+rate)/2 + pre·rate) = 2.5 − 0.325 − 0.025 = 2.15` s.
- On `cross`, `setRate(after, {camera: 1})`.
- Ramps ease with smoothstep between keys (`CLK:5-44`). `camera: 1` keeps the camera at rate 1.
- This replaces the deck's own `freeze` of `[[0, 0.4], [0.25, 0.15], [0.8, 0.15], [1.6, 1]]` (`IL:26`), which costs 0.99 world s.

**Times in fcc6** (`R6:15-46`):

| event | T (clip s) | frame | W (world s) | how known |
|---|---|---|---|---|
| collision starts (the run-in) | ≈14.92 | 746 | 14.92 | derived (`R5:39`, `R6:43`) |
| bunches visible | 16.2 far, 16.9 from the left edge | | | `R6:59` |
| rate starts falling | 17.07 | | 17.07 | computed (`R6:34`) |
| rate at 1/12 | 17.67 | | 17.395 | computed (`R6:36`) |
| **crossing** | **18.08** | **904** | **17.42** | measured: mean luma 30.07 → 25.33 in one frame as the detector's steady light goes off (`R6:16-19`) |
| first debris visible | 19.8 | | | `R6:24` |
| 1/12 hold ends | 20.28 | | | `R6:38` |
| rate 0.35 | 22.48 | | | `R6:40` |
| **bloom** (the debris' first light on the detector) | **22.22** | **1111** | ≈17.99 | measured (`R6:25-32`), peak 22.58; W derived (below) |
| rate back to 1 | 24.43 | | | `R6:41` |
| cascade starts | 26.45 | | 21.42 | `KS:1414`, `R6:44` |
| detector, floor and flag let go | ≈43.5 | | 38.5 | `KD:552`, `IL:70`; T derived |
| last frame | 49.34 | 2467 | ≈44.3 | `R6:67-68` |

**The bloom in world time.** In all three takes the bloom comes about 0.55-0.58 world s after the crossing. These are integrals of each take's rate keys from its crossing to its first bright frame:

- close2/fcc4: 1.54 s under `freeze`, which is ≈0.55 world s (`R5:19`);
- fcc5: 4.02 s, ≈0.58 world s (`R5:26-28`);
- fcc6: 4.14 s, ≈0.57 world s.

**An unexplained offset at the crossing.** Integrating the rate keys from the start puts the crossing at T 17.97, but the luma step is at 18.08 (in fcc5: 18.89 computed against 18.98 measured).

- The 0.09-0.11 s is under 0.01 world s. At rate 1 it is invisible; at 1/12 it is five frames.
- The luma step is a proxy, the detector's steady light switching off. The engine's own `cross` time was never logged.

**After the crossing, the warp is fixed in output time.** W lags T by 0.66 s at the crossing and by about 5.03-5.05 s from T 24.43 on (`R6:97`).

### 1.5 The recording command and its options

The commands are listed at `R6:98-106`:

1. `git worktree add --detach .claude/worktrees/karjera-slomo main`
2. `pnpm install --frozen-lockfile --filter 'talk-2026-10-26-uzsikraukkarjerai...'`
3. `git apply karjera-slomo6.patch`
4. Download `lis_flag_50.mp4` from release `videos-2026-10-26-uzsikraukkarjerai` into `public/videos`.
5. `VITE_VIDEOS_LOCAL_FIRST=1 pnpm exec slidev build deck.md --out …/dist-d --base /`
6. `flock /tmp/slidev-stage-shots.lock pnpm exec slidev-stage-record …/dist-d …/take-d --slides 16 --clicks none --hold 4 --max 51`

**The recorder** (`REC:9-13, 95`). Its options are `--fps` (default 50), `--size` (1920×1080), `--slides`, `--plate`/`--plate-only`, `--hold` (8), `--max` (40), `--clicks all|none|{…}`, `--base`, `--seed` (1), `--flash`, `--gl`, `--chromium` and `--encoder`. **It has no rate, clock or slow-motion option.**

- The page runs on Playwright's installed clock, paused at load. It is fast-forwarded exactly 1/fps per frame (`REC:186-187, 275`).
- `__stageMaxDt = 1/fps` (`REC:192`), so one frame is one frame of the world.
- `Math.random` is seeded (`REC:188`).
- So all of the slow motion came from the deck's world-rate keys; the recorder only filmed them.
- The current recorder (`ve-petpix` `record.mjs:127`) adds `--plate-index`, `--fingerprint`, `--clicks world`, `--skip-clips` and `--cold`. It still has no time options.

**The take** (`T6` take-index6):

- slide 16, 2550 frames, 51 s, `capped: true` (hit `--max`);
- d3d12 on an RTX 5080, Chromium 147.0.7727.15, `h264_nvenc` take, 0.078 s a frame, look `broadcast`, seed 1, no page errors;
- takes a, b and c were trials; d is the clip (`R6:107`).

**Karjera's stage options in the take** (`KD:17-22`): palette blue on `#000206`, `look: broadcast`, `reach 22`, `nebula 0.12`, `aberration 0`, `vignette 0.45`, `bloom 0.42`.

### 1.6 Post-processing

One command: a head-anchored trim and an encode, with no retiming (`R6:105`):

```
ffmpeg -i take-d/16.mp4 -frames:v 2468 -an -r 50 -c:v libx264 -preset slow -crf 18 -maxrate 8M -bufsize 16M \
  -pix_fmt yuv420p -color_range tv -colorspace bt709 -color_trc bt709 -color_primaries bt709 -movflags +faststart lhcb_to_fcc6.mp4
```

- The result is 2468 frames, 49.36 s, 8.03 Mbit/s, 49 578 797 bytes, sha256 `fdd1ddf0…6e36e` (`R6:4-13`). The release asset on `videos-2026-12-21-lppm` has the same digest.
- The trim is chosen so the last frame equals fcc4's and fcc5's last frame: SSIM (yuv) 0.995, luma 0.981-0.985, RGB 0.965-0.972 (`R6:66-85`). That frame comes before Karjera's Lithuanian world labels.
- All speed changes are in the engine.
- In the deck (`LD:410-428`), the clip plays muted. Under it the world stands at `lhc-fcc-rings` preset `clip-end`; `<VisualAfterClip preset="after">` takes over at the clip's end.

### 1.7 The audio pipeline

**Stems.**

- Scott Buckley, "Starfire" (CC BY 4.0). The master itself is in neither repo.
- `starfire_finale.m4a` is Karjera's cut: track 1:21.38 to the end at −0.5 dB (`SB:18-23`). It is the input to `SL` (`SL:35, 43`).
- `starfire_bed.m4a` is the deck's bed (`SB:8-17`): track 0:00-1:21.83, then 2:27.84-5:00.87, then 0:12.82-1:21.83, joined with one-bar equal-power cross-fades on the 80 bpm grid (a bar is 3.0005 s, anchored on 2:54.85; `SB:31-40`). It is ridden to one loudness and set to −16 LUFS. LPPM, Karjera and MasterTalk carry the same blob (ed1c860).
- `audio/lhcb_riser.wav` and `audio/lhcb_boom.wav` are synthesised (`LB`), so there is no licence to clear (`LB:1-3`).

**The music file** (`SL`; output `public/audio/starfire_lhcb.m4a`, 12.5 min, AAC 160k, `SL:66, 75-77`):

- `M = track − 81.38`. The file starts at the finale file's 0: `f0 = ARRIVAL − HIT = 16.00 − 16.0` (`SL:43-46, 107`).
- **Build:** a linear gain from `BUILD_DB` −2 dB under the bed's median short-term loudness to `ARRIVAL_DB` +9 dB over it, across the 16 s crescendo (`SL:60-61, 113-116`).
- **Arrival:** Starfire's 1:37.38 (the full orchestra's chord change) at M 16.00 (`SL:44`).
- **Hold and release:** held 2.5 s, then released over 8.5 s by a cos² blend into a ride (70 % of the way to the join's gain) (`SL:62-63, 117-124`). The first 0.1 s is faded in (`SL:126`).
- **Join:** at track 156.84 (2:36.84, a bar line 6 bars before 2:54.85), M 75.46. A one-bar linear cross-fade into the bed at bed position track − 66.011 s (measured r = 0.997), then the bed to 750 s, with a 6 s fade at the end (`SL:56-58, 128-138`).
- **Level for the deck:** everything is scaled by `K_DB = 20·log10(0.15/0.85)` = −15.07 dB. The deck plays the file at `LEVEL` 0.85, where it sounds as the bed at 0.15 (`SL:64-65, 139`).

**The suspense and the boom,** bound to `CROSS = HIT − DEBRIS = 16.0 − 4.14 = 11.86` (`SL:47-48`). `DEBRIS` 4.14 s is measured in the clip, from the crossing at 18.08 to the bloom at 22.22.

| M | track | T in the deck | what | gain | source |
|---|---|---|---|---|---|
| 8.52-11.72 | 89.90-93.10 | 14.71-17.91 | riser (3.2 s), and the music pulls back by a raised cosine to `DIP_DB` | riser −13 dB; music to −4 dB | `SL:50, 52, 55, 144-146, 152-153` |
| 11.72-11.86 | 93.10-93.24 | 17.91-18.05 | the breath (`GAP` 0.14 s) | music −9 dB (`GAP_DB`) | `SL:51, 53, 147` |
| **11.86** | **93.24** | **18.05** | **the boom** | −1 dB (`BOOM_DB`) | `SL:49, 154-155` |
| 11.86-16.00 | 93.24-97.38 | 18.05-22.19 | the music returns: amplitude `a0 + (1−a0)·sin²(π/2·u)` over `DEBRIS`, from −6 dB (`BACK_DB`) | | `SL:54, 148-150` |
| 16.00 | 97.38 | 22.19 | Starfire's arrival, on the bloom (22.22) | | |

- **Peak guards:** the script stops if the true peak round the boom goes over −1 dBFS or the sample peak over 0.89 (`SL:157-162`).
- **The boom is mixed into the file.** As a separate Web Audio voice it came 33-39 ms before the music's arrival in a headless walk (`SL:29-31`).

**The boom and the riser** (`LB`; seed 21, one RNG drawn by the boom first, then the riser, `LB:29, 85-88`):

- The boom is 12 s, 48 kHz mono, true peak −1 dBFS (`LB:26, 28, 33-34`). Its parts:
  - **body:** a sine gliding `31 + 54·e^(−t/0.11)` Hz (85 → 31 Hz), a 3 ms raised-cosine attack, envelope `0.4·e^(−t/0.8) + 0.6·e^(−t/3.4)`, half of it through `tanh(5x)` saturation (`LB:42-47`);
  - **octave:** τ 0.35 s ×0.42 (`LB:48`);
  - **knock:** 210 → 90 Hz, τ 0.07 s sweep, decay τ 0.2 s ×0.62 (`LB:49-50`);
  - **thud:** 1 kHz low-passed noise, τ 25 ms ×0.75 (`LB:51`);
  - **roll:** noise below 140 Hz, swelling in 0.12 s, decaying with τ 2.5 s, wandering, ×0.55 (`LB:52-54`);
  - **room:** a 7 s noise impulse response, low-passed at 500 Hz, τ 1.3 s, 30 % wet (`LB:56-59`);
  - a 25 Hz high-pass, a 2.5 kHz low-pass, and the last 2.5 s faded with cos² (`LB:60-62`).
- The riser is 3.2 s, true peak −3 dBFS (`LB:27, 88`): amplitude `(e^(3.2u)−1)/(e^3.2−1)`, noise band-passed at `fc = 70·10^u` (70 → 700 Hz, 0.7-1.4 fc, 50 ms blocks), a sine `30 + 32u^1.5` Hz ×0.6, a 3 kHz low-pass, a 0.3 s fade-in, and a hard 4 ms cut at the end (`LB:66-82`).

**In the deck** (`LD:422-424`):

```
<StageSoundtrack src="audio/starfire_lhcb.m4a" :level="0.85"
  :drop="{clock:'clip', at:18.05, file:'audio/starfire_lhcb.m4a', hit:11.86, duck:5.5, out:0, fade:3000, xfade:5000, quiet:1}">
```

- A second tag, `starfire_bed.m4a` at 0.15, holds the bed through the clip's opening (`LD:423-424`).
- The bed fades out from T 5.5 as the file comes in by a 5 s cross-fade from T 6.19 (`LC:366-368`).
- The drop counts on the clip's clock. The stage nudges the clip's rate by up to ±10 % to the music (`SR:454`).
- `at` 18.05 is 30 ms before the crossing frame (18.08). In a GPU walk with the sound captured, the boom came 17.8 and 22.5 ms after the crossing frame; the clip's rate was 0.968-1.009 and the capture matched the file (r 1.0000) (`LC:388-390`).

**Levels as played** (BS.1770 momentary; `LC:384-387`):

- the bed about −33 LUFS;
- the riser and the music round the crossing about −28.5;
- the boom −13.6 (+14.9 LU). The aftermovie's loudest moment is −10.5;
- through a 150 Hz high-pass −23.1; through a Zoom-like path (the Opus audio codec at 32 kb/s, 16 kHz mono) −13.8;
- the file's true peak −2.0 dBFS.

---

## 2. What went wrong at first and was redone

### 2.1 The sequence of attempts (all 16 Dec, then 17 Dec)

1. **7a8b287** (17:34). The culmination was on the detector slide, not the outlook. The drop was on the world clock (`at 12, hit 11.12`). The owner: "for audio has to be slide 14, boom is too short and not substantial, no suspence, and not slide 12 or 11" (`LC:342-344`).
2. **e390c4a** (21:04). The music moved to the outlook clip `lhcb_to_fcc3` (close2 from 7.0 s), with the drop at clip 11.96 (`hit 11.12`). The changes:
   - the boom made 6.5 s;
   - the riser (3.2 s) added;
   - the music pulled back 10 dB, then 0.14 s of silence.

   11.96 is close2's first bright frame (18.96 − 7.0). The crossing was at 10.42.
3. **9e081e1** (21:19). `lhcb_to_fcc4` (close2 from frame 0, `-t 45.3`), with the drop at 18.93 and `hit 16.02`. The commit message calls 18.96 "LHCb's collision", and the walk measured the boom +11.5 and +24.4 ms after "the collision's first bright frame". **That frame is the bloom; the bunches cross 1.54 s earlier, at 17.42** (`R5:19, 126`). Licėjus' close5 and close6 had already put their hit at 18.75 s on the same picture, also not on the crossing (`IM:73`). The owner: "Boom is nice but it was not on bunch crossing but on first interaction with detector. I want slowmo effect and the sound on bunch crossing" (`LC:407-408`; `SL:21-22`).
4. **b0bb078** (22:28). `lhcb_to_fcc5`, the first slow-motion take (`P5`):
   - `slomo {ease: 1.2, pre: 1.0, rate: 1/12, after: [[2.0, 1/12], [4.2, 0.35], [6.157, 1]]}` (`P5:47`);
   - the deck's own wide camera;
   - the crossing at 18.98, the bloom at 23.00 (`R5:15-29`);
   - Tokyo's gliding hit, with a 2.6 s run-in swell (b0bb078's `SL`: `BOOM_DB -2.6`, `RUNIN 2.6`, `BREATH 1.2`);
   - the drop at 18.95.

   **It read as a stall** (`LC:364-365`). The take's own report shows why:
   - The bunches were "a spot in a 50-pixel lit stretch of beam pipe", and "for 2 s after it little changes but the detector's light" (`R5:124`).
   - Between 16.4 and 30.78 s the camera's orbit ran at two thirds of close2's pace (`R5:125`).
   - The stall metric (SSIM between frames 0.5 s apart, half-second means) was 0.83-0.88 over 12-30 s. The grains' twinkle alone gives about 0.88, so the picture was near a still. fcc6 scores 0.71-0.79 (`R6:60-65`).
   - The brief asked for a 2 s return to rate 1. The take used 4.16 s through 0.35, as Tokyo did (`R5:46`); the 2 s version was kept only in `/tmp` (`LC:611`).
5. **7a50874** (22:58). `lhcb_to_fcc6` (`P6`):
   - the camera draws back to the whole detector 1.2 s sooner, then pushes in on the interaction point and arcs round it;
   - the bunches made brighter, with two new collision options, `bunchGain` 2.2 and `bunchSize` 1.5 (`P6:1-43, 182-194`);
   - a shorter ease (`ease 0.6, pre 0.3`) and a longer hold (`after [[2.2, 1/12], [4.4, 0.35], [6.347, 1]]`, `P6:169`).

   The crossing came at 18.08, 0.90 s sooner than in fcc5, "the music's timing has to move with it" (`R6:117`). The 9e081e1 boom came back, and the music was rebuilt round `CROSS = HIT − DEBRIS` with `DEBRIS = 4.14` measured in this take (`SL:47-48`). The drop moved to `at 18.05, hit 11.86, duck 5.5`.
6. **8917644** (17 Dec, 23:16). The owner: "a slightly longer boom sound, and don't quiet the soundtrack that much, it's a bit of a junp"; "timing and animation is all good, zooming in is really good, boom can continue a bit with the music" (`LC:378-383`). The changes:
   - the boom from 6.5 to 12 s: the body τ 0.55/0.6 → 0.8 and 0.45/2.0 → 3.4, the roll τ 1.3 → 2.5, the room τ 0.75 → 1.3 (`LB:45, 54, 57`);
   - the dips: `DIP_DB` −10 → −4, `GAP_DB` silence → −9, `BACK_DB` silence → −6 (`SL:52-54`).

### 2.2 The takes

- fcc5 was recorded as take-main3, after take-v1, take-main and take-main2. A baseline (take-base) and an alternative (alt, the 2 s return) were kept (`R5:107-118`).
- fcc6's takes were a, b and c (trials) and d (the clip) (`R6:107`).
- `apply_slomo6.py`'s defaults (`--tc 18.16`, last rate key 6.396) differ from the final values (18.08, 6.347) (`T6`). This is a closed loop: the camera keys were written relative to a crossing time that only a take could measure, and the last rate key was tuned until the cascade's pulses fell on the baseline's frames (`R6:97`).
- **Run-to-run noise between identical recipes.** Per-frame SSIM against close2 dips to 0.753 at 3 s and 0.835 at 8 s, where the flag's 320 000 grains differ run to run. Two takes of the same recipe score 0.976 (RGB) at the end frame (`R5:55, 61-78`). This sets the floor for any reproduction check.

### 2.3 The patches

Both apply with `git apply` on outreach_talks 2b5f849 (index 6c43745 for `deck.md`).

`P5`:

- `deck.md`: deletes the two depth labels; adds `:slomo` to `<InsideLhcb>`; moves the path keys from 26 s on by +4.78 s (`P5:5-56`);
- `InsideLhcb.vue`: adds the `slomo` prop (`P5:60-92`);
- `detector.js`: the person's grains (part 10) at weight 0.3 (`P5:94-106`).

`P6`: P5's changes plus:

- `components/lhc-opening/collision.js`: the `bunchGain` and `bunchSize` uniforms (`P6:1-43`);
- `space.json`: `bunchGain 2.2`, `bunchSize 1.5` (`P6:182-194`);
- `deck.md`: the 74 dense path keys and the +4.06 shift.

Neither change exists in any committed deck. They live only as these patches.

---

## 3. Proposal: the shot spec

### 3.1 Principles

1. **Events are defined in world time.** The warp maps them to output time, and the camera and audio follow the events. That removes the two manual loops seen above: measuring the crossing to place the camera keys, and measuring `DEBRIS` to build the music.
2. **The warp needs no new stage feature.** rc.8 already lets a slide set `rate` as keyframes in seconds from the slide's opening, with `cameraRate: 1` for bullet time (`SR:51-52, 65-67`; `space.js` rc.8:792-795). The shot compiler writes those keys. What the stage lacks:
   - starts scheduled in world time; today the collision starts from a 50 ms poll on a fallback timer (`IL:67-76`);
   - an event log;
   - seeded randomness in asynchronously built talk builders.
3. **The library units are used where they exist, with explicit escape hatches where not.** A shot that reproduces fcc6 needs Karjera's builders, either as `builder` escapes or moved into the library.

### 3.2 Units and stations

| id | unit | station / frame | notes |
|---|---|---|---|
| `flag` | escape: Karjera `LisFlag` takeover (`lisGrains.js`, `figures/lis_last.jpg` + `.depth.png`, 320 000 grains) | `cavern`, anchor [9.54, -2.40, 0.96] | No library unit. `lis-module` 1.2.0 is the CAD module end, a different picture; switching to it is a deliberate re-baseline, not a reproduction |
| `lhcb` | `lhcb-shaded` 1.1.0 (the successor of Karjera's `detp`: same lineage, keeps `pulse` and `cascade`, `uCrossT`) | `cavern` [1000, -480, 0] | Override its defaults to the take's: `alpha 0.8, size 0.85, edgeGain 0.9, steady, hole, cascade {after 4, rate 0.34, speed 12}`, person weight 0.3. The library's defaults are 0.5 / 1.5 / 0.8 |
| `room` | escape: Karjera `cavern-floor` (`floorp`, `roof`), `shaft`, `beamline` | `cavern` | The style lint calls `cavern` scenery (`VE` §7.6), so this needs `lint.allow` with "reproduction of a published clip" |
| `collision` | `lhc-collision`, from outreach_talks `components/lhc-opening` (event: `event.json`, from CERN open data) plus `P6`'s `bunchGain` and `bunchSize` | `cavern` | Not in the library; it should move there first, with `approach`, `light`, `flash`, `bunchGain`, `bunchSize` as params. It already emits `start`, `cross` and `flyout` (`CO:282-306`) |
| `rings` | `lhc-fcc-rings` 1.0.1 (a spec unit) | `accel` [1018.48, -400, -5.18] | Library frame = Karjera world − accel.pos + [1000, 0, 0]. Checked: Karjera's path at 45.21 s maps to about (1010.5, −8, 34.1); the library's `clip-end` preset is at (1010.41, −8.124, 35.181) |

`look` is Karjera's headmatter (§1.5), `space: dim 0, sway 0, ambient 0`.

### 3.3 Named events, in world seconds from the shot's first frame

```yaml
events:
  open:     0
  room:     { when: { camera-distance: [flag, 6] } }   # ≈5.2; or pin it: 5.2
  run-in:   14.92            # collision.start (the take's fallback start, made explicit)
  crossing: { from: run-in, add: $collision.approach }          # 17.42
  bloom:    { from: crossing, add: 0.57 }   # measured 0.55-0.58; better: lhcb emits front:velo
  cascade:  { from: crossing, add: $lhcb.cascade.after }        # 21.42
  letgo:    38.5             # collision 0, lhcb 0, flag 0, room 0
  rings-up: { when: { camera-height: [accel, -60] } }           # the map's own `show.below`
```

- A unit may declare derived events: the detector's front reaching a part is `crossing + x_part / light`. The compiler checks them against the log.
- Events can be fixed numbers, or relations (`from`/`add`) that resolve through unit params.

### 3.4 The time warp, in place of the `slomo` patch

The warp gives world rate against output time as rate keys anchored on one event's output time, with the stage's own smoothstep segments:

```yaml
warp:
  anchor: crossing
  keys:                       # [T − T(crossing), rate]
    - [-0.90, 1]              # ease 0.6 + pre 0.3
    - [-0.30, 0.083333]
    - [ 2.20, 0.083333]
    - [ 4.40, 0.35]
    - [ 6.347, 1]
```

The compiler:

1. integrates `W(T) = ∫ r dT` and solves `W(T_crossing) = 17.42` for `T_crossing` (17.97 by the stage's arithmetic);
2. maps every event to T;
3. writes the slide's `rate:` keys from the slide's opening and `cameraRate: 1`;
4. prints the table of events in W and T.

`after` and `freeze` then come from the spec. The talk-local `slomo` prop is no longer needed.

Two choices remain open:

- whether to reproduce fcc6's measured 18.08 by setting `run-in: 15.03` (pinning T), or keep 17.97 (pinning W). See §1.4;
- whether the warp may change the musical interval (below).

### 3.5 Camera keys referring to events

```yaml
camera:
  clock: output
  interp: pchip           # per parameter; written out as keys every 0.3 s from 5.5 to crossing+8.4
  step: 0.3
  keys:
    - [0,             { at: [1009.54, -482.702, 0.96], dist: 2.236, yaw: -90, pitch: -29.74 }]
    - [2,             { same: 0 }]
    - [5.5,           { at: [1009.6, -482, 0.8], dist: 7, yaw: -80, pitch: 4 }]
    - [8.0,           { at: [1010.6, -481.75, 1.6], dist: 14, yaw: -50, pitch: 4 }]
    - [10.8,          { at: [1012, -481.5, 2.5], dist: 24, yaw: -18, pitch: 4 }]
    - [12.2,          { at: [1012, -481.5, 2.5], dist: 24.4, yaw: -16.5, pitch: 4 }]
    - [crossing-2.6,  { at: [1004.5, -480.6, 1.0], dist: 15.5, yaw: -38, pitch: 4.5 }]
    - [crossing-1.0,  { at: [1001.1, -480.2, 0.3], dist: 9.8, yaw: -36, pitch: 5 }]
    - [crossing+2.2,  { at: [1000.6, -480.0, 0.1], dist: 7.2, yaw: -21, pitch: 5.5 }]
    - [bloom-0.04,    { at: [1001.4, -480.1, 0.2], dist: 9.0, yaw: -15.5, pitch: 5.5 }]
    - [crossing+5.6,  { at: [1006.5, -480.9, 1.4], dist: 17.5, yaw: -13, pitch: 4.5 }]
    - [crossing+8.4,  { at: [1012, -481.5, 2.5], dist: 25, yaw: -12, pitch: 4 }]
    - [cascade+3.61,  { at: [1012, -481.5, 2.5], dist: 28, yaw: 0, pitch: 5 }]      # 30.06
    - [cascade+11.41, { at: [1012, -481.5, 2.5], dist: 31, yaw: 10, pitch: 6 }]     # 37.86
    - [letgo-1.48,    { at: [1018, -470, 2.5], dist: 38, yaw: 10, pitch: 45 }]      # 42.06, the climb
    - [letgo+1.02,    { at: [1023.7, -404, 2.5], dist: 32, yaw: 10, pitch: 76 }]    # 44.56
    - [letgo+3.32,    { at: [1028, -407, 24], dist: 72, yaw: 2, pitch: 54 }]        # 46.86
    - { recipe: orbit-keys, from: letgo+10.52, every: 10, … }                      # 54.06 on: the deck's 50 to 150 s keys
```

- An event in a key means that event's output time.
- Tying the climb to `letgo` keeps the camera and the world's let-go in step under any warp. That is the arithmetic `why_4.06` did by hand.
- The last frame's camera is written out as the rings' `clip-end` preset, so the live hand-off (`<VisualAfterClip>`) matches by construction rather than by a fit (correlation 0.98 today).

### 3.6 Level of detail per segment

The take had a single LOD: tier 0, the guard held (`holdQuality`, `REC:197`), RTX 5080. It drew about 320 000 flag grains, 459 420 detector grains and 11 700 person grains at once in the first seconds, above the stage's 300 000 per form. That is fine offline, since the frames are stepped.

```yaml
lod:
  - { from: open,    to: room,    units: { flag: { grains: 320000 }, lhcb: { tier: 0 } } }
  - { from: room,    to: letgo,   units: { lhcb: { tier: 0 }, room: { tier: 0 }, collision: { tier: 0 } } }
  - { from: letgo,   to: end,     units: { rings: { tier: 0 } } }
  render: { supersample: 1 }      # 2 for a master; 1 to reproduce fcc6
```

A change of LOD is only allowed while the unit is hidden or at a cut. The compiler rejects a switch in mid-view, which would pop.

### 3.7 Audio cues bound to events, mixed at render time

```yaml
audio:
  rate: 48000
  stems:
    finale: { file: starfire_finale.m4a, sha256: 95143c39…485d, origin: { track: 81.38 }, licence: CC BY 4.0 }
    bed:    { file: starfire_bed.m4a,    sha256: 8286c0b3…b214, licence: CC BY 4.0, map: { track_minus: 66.011, from_track: 147.84 } }
    riser:  { synth: lhcb_boom.riser, seed: 21, after: boom, length: 3.2, peak: -3 dBTP }
    boom:   { synth: lhcb_boom.boom,  seed: 21, length: 12.0, peak: -1 dBTP }
  cues:
    - { stem: finale, place: { track: 97.38, at: bloom }, in: { track: 81.38 } }       # file starts at T(bloom) − 16.0
    - { stem: finale, gain: { ramp: [[in, -2 dB vs bed median], [bloom, +9 dB]], hold: 2.5, release: { over: 8.5, to: ride(0.7) } } }
    - { stem: bed, duck: { at: { output: 5.5 }, fade: 3.0 } }                           # the deck's duck 5.5 / fade 3000
    - { xfade: [bed, finale], at: finale.in, over: 5.0 }
    - { stem: riser, end: crossing-0.14, gain: -13 dB }
    - { duck: finale, from: crossing-3.34, to: crossing-0.14, to_db: -4, shape: raised-cosine }
    - { duck: finale, from: crossing-0.14, to: crossing, db: -9 }
    - { duck: finale, from: crossing, to: bloom, from_db: -6, shape: sin2 }
    - { stem: boom, at: crossing, gain: -1 dB }
    - { join: [finale, bed], at: { track: 156.84 }, over: { bars: 1 }, bar: 3.0005 }
  outputs:
    deck:  { file: starfire_lhcb.m4a, length: 750, fade_out: 6, k_db: -15.07, level: 0.85, codec: aac 160k,
             drop: { clock: clip, at: crossing-0.03, hit: file(crossing) } }   # writes the StageSoundtrack tag's numbers
    video: { mux: true, loudness: -16 LUFS, true_peak: -1 dBTP }               # a preview or a broadcast master
```

What this changes:

- The riser, the breath, the boom and the return follow `crossing` and `bloom` wherever the warp puts them.
- The deck output keeps the boom baked into the file, because the browser misplaces a separate voice by 33-39 ms (`SL:29-31`). The video output mixes the stems sample-exact.

Rules the compiler enforces:

- the 16 s crescendo must fit: `T(bloom) − 16 ≥ 0`, after the bed's duck;
- the riser must end before `crossing − 0.14`;
- the true peak round the boom must be at most −1 dBTP (`SL:157-162`).
- If a warp moves `bloom − crossing` far from 4.14 s, the music's return (the sin² from −6 dB) stretches with it. The compiler states the new interval rather than moving the arrival off the bloom.

### 3.8 What the stage and the recorder must add

**1. An event log** (recorder and stage).

- The stage gathers its own and its builders' events: bus `start`/`cross`/`flyout`, step and bus values, `rate` ramps, path done, a unit's declared derived events such as the detector front reaching a part.
- Each event records `{name, frame, t: output s, world: elapsed}`.
- The recorder writes them to `index.json` as `events`, next to the clip `sound` it already logs (`REC:151-167`).
- This replaces the luma-step detection, which lags by 0.09-0.11 s at 1/12 (§1.4). The lhc-opening bus is a talk component, so the collision needs to emit on the stage's or the library's bus (`lib/bus.js`).

**2. Starts scheduled in world time.** For example, a slide `cues: [{world: 14.92, set: {collision: 1}}]`, evaluated in the frame loop on `elapsed`. This replaces InsideLhcb's 50 ms `setInterval` and its music-or-fallback rule (`IL:67-76`).

**3. Deterministic builders.** Builders get a per-unit seeded RNG from ctx, as spec units already have (`VE` §3.2). The takeover's `gauss()` draws from the global `Math.random` during an asynchronous build, so its 320 000 grains differ between takes (SSIM 0.753 at 3 s, `R5:64-76`).

**4. Partial takes:** `--from-frame`/`--to-frame`, or `--frames a-b`. At 0.078 s a frame, a full 51 s take is about 200 s of rendering. Iterating on the 5 s round the crossing should not need it. The warp itself needs nothing new: slide `rate` keyframes plus `cameraRate: 1` exist in rc.8.

**What can live in the visuals CLI.** `visuals render <shot.yaml>`, modelled on `visuals shot` (which builds the preview deck) and `visuals clip` (the seeded, frame-stepped clock for scene cores, `ve-petpix` `packages/visuals/lib/core/clock.mjs`):

1. **Compile.** Validate against `shot.schema.json`. Resolve unit params and events. Solve the warp, then map the events to T. Write the rate keys. Sample the camera control poses with PCHIP into path keys. Expand the LOD. Print the event table.
2. **Generate a one-slide deck** in a temp dir: the stations with the pinned units, the slide's `space:` (`rate`, `cameraRate: 1`, `path`), the cues and `look`. A single slide records fresh (`REC:384`); the flag still is shown at open, so no previous clip slide is needed.
3. **Record.** `slidev-stage-record --slides 1 --clicks none --hold 0 --max <len> --fps 50 --size 1920x1080 --seed 1 --gl d3d12`, under `flock /tmp/slidev-stage-shots.lock`.
4. **Encode.** Trim to the spec's frame count with §1.6's settings.
5. **Audio.** Synthesise the stems (port `LB`), mix by the cues (port `SL`), write the deck file and the `drop` numbers, and mux a preview with sound.
6. **Check** (§3.9), and write `<shot>.report.json` in the shape of `R5` and `R6`.

### 3.9 How to check the reproduction

**Picture against `lhcb_to_fcc6.mp4`** (sha256 `fdd1ddf0…6e36e`):

- **Event times within one frame,** from the event log: `crossing` at frame 904 (T 18.08); the rate keys at 17.07, 17.67, 20.28, 22.48 and 24.43; `bloom` at frame 1111 (22.22); the cascade at 26.45; the last frame at 2467. Separately, re-measure the luma proxies with `ffmpeg signalstats` YAVG: the step 30.07 → 25.33 on the crossing frame, the bloom rising about 0.5 a frame from 22.20 (`R6:19, 28`). The log and the luma should agree to one frame. Today they would not (§1.4), which is the first thing the reproduction should settle.
- **Frame SSIM** (ffmpeg yuv420p, plus luma and RGB as the reports give them) at frames 0, 540 (10.8), 610 (12.2), 904, 1014 (20.28), 1111, 1322 (26.45), 2177 (≈43.54, let-go) and 2467. Thresholds:
  - ≥ 0.975 (yuv) from 10 s on, the run-to-run floor of `R5:55, 77`;
  - ≥ 0.75 before 10 s until the takeover is seeded, then ≥ 0.975 there too;
  - the end frame ≥ 0.995 (yuv) against fcc6, fcc5 and fcc4.
- **The stall metric:** mean SSIM over 0.5 s within 0.71-0.79 over 12-29.5 s (`R6:60-63`).

**Audio against the published files** (decoded, not bytes):

- `lhcb_boom.wav` and `lhcb_riser.wav` regenerate bit-identically with seed 21. Pin numpy and scipy. The sha256 values are `504e96f3…34d0` and `ef628e19…9431`.
- `starfire_lhcb.m4a` (sha256 `a50c89f7…86b2`) against the render:
  - cross-correlation r ≥ 0.999 over 0-90 s;
  - the boom onset at M 11.860 ± 1 ms;
  - the riser's start 8.52 and its hard cut 11.72;
  - the join at M 75.46 (track 156.84) and the bed at track − 66.011;
  - short-term loudness against the bed within 0.5 LU at `SL`'s own checkpoints (1.5, 4, 8, 15.5, 17.5, 20, 24, 28, 32, 41, 56, 76, 82, 88, 106 s; `SL:172-173`);
  - the true peak round the boom ≤ −1 dBTP;
  - played at 0.85: the bed about −33 LUFS momentary, the crossing about −28.5, the boom −13.6 (`LC:384-387`).
- **Alignment in the muxed preview:** the boom onset minus the crossing frame's time within ±10 ms. The deck's browser walk gave +17.8 and +22.5 ms (`LC:388-390`).

---

## 4. Inputs to pin

| input | where | pin | licence / provenance |
|---|---|---|---|
| Karjera deck (slide 16) | outreach_talks 2b5f849, `talks/2026_10_26_UzsikraukKarjerai` + `P6` | commit + patch sha | the talk's own |
| stage | slidev-addon-stage v0.8.3 (6f5cea7) | tag | MIT (the toolkit) |
| browser and renderer | Chromium 147.0.7727.15, d3d12 RTX 5080, Mesa d3d12 under WSL | the version in the report | |
| `lis_flag_50.mp4` (its last frame is `figures/lis_last.jpg`) | release `videos-2026-10-26-uzsikraukkarjerai` | sha256 `938821c2cfc5bab2ed097ba2c6e952256e5ed61c29370762acc172b2f0f72c31`, 7 146 967 B | Innoday's Blender render of a SciFi module (the module design: LHCb SciFi project), 25 → 50 fps by minterpolate (`KM:68-73`); the flag is the group's addition. Pin `lis_last.jpg` and `lis_last.depth.png` too |
| LHCb grains | Karjera `public/data/lhcb-grains.bin`, `.shape.bin` (now `lhcb-shaded` 1.0.0 data on `visuals-data`) | sha256 of each | GPL-3.0 (LHCb DD4hep geometry, © CERN for the LHCb Collaboration), via HSF Phoenix (Apache-2.0); person: Blender Human Base Meshes, CC0 |
| collision event | `components/lhc-opening/event.json` | blob sha | from CERN Open Data (the header says so); the record's licence is not written in the component: record it with the pin |
| accelerator map | Karjera `public/data/accel_map.json` → `lhc-fcc-rings` `input/accel_map.json` (sha256 in its `scene.yaml`) | sha256 | OpenStreetMap (ODbL 1.0), Natural Earth (public domain) |
| reference clips | `videos-2026-12-21-lppm`: `lhcb_to_fcc6.mp4`, `lhcb_to_fcc5.mp4`, `lhcb_to_fcc4.mp4`; `videos-2026-12-02-licejus`: `close2.mp4` | fcc6 `fdd1ddf0…6e36e`, fcc5 `d78c1294…4b93`, fcc4 `3ddcf71b…8b96`, close2 `a283513f…f959` | |
| Starfire master | not in either repo, not found on this machine's Linux file system; `SB:6, 25` says it came from `scottbuckley.com.au/library/starfire` (5:41) | needs a sha256 once fetched | **Scott Buckley, "Starfire", CC BY 4.0**, as recorded: `LD:462` ("Music: Scott Buckley, "Starfire" (scottbuckley.com.au), CC BY 4.0, cut"), `LD:446`, `LC:500, 542` ("Starfire (CC BY 4.0, already cleared in MasterTalk)"), `SB:1`, Karjera `CLAUDE.md:43` |
| `starfire_finale.m4a` | Karjera `public/audio/` | sha256 `95143c3986aefea83c81115673c6ea9efdbb6d8750e58259dfa62f918d03485d`, 5 257 094 B | CC BY 4.0, cut (track 1:21.38 to the end, −0.5 dB) |
| `starfire_bed.m4a` | LPPM, Karjera and MasterTalk `public/audio/` (one blob, ed1c860) | sha256 `8286c0b3263923f97cf0b1bf89f50dcdb0ba72ca20f45447e1d145be6fedb214`, 22 778 772 B | CC BY 4.0, cut and joined (`SB`) |
| `lhcb_boom.wav`, `lhcb_riser.wav` | LPPM `audio/` (not served) | `504e96f32aed64c8b3bba48a86969dade72beddd32de2931bff5417d213234d0`, `ef628e196dc39a44f0e146ead524e459e3c0b772af19c7ea1749206d5fb59431` | synthesised by `LB` (seed 21): no licence |
| output `starfire_lhcb.m4a` | LPPM `public/audio/` | `a50c89f7886c5dea18f490282e31a424ab34f1fffdc6383cb0e198025fe186b2`, 15 243 704 B | CC BY 4.0 (Starfire), with the synthesised hit mixed in |
| take tooling | `/tmp/lppm-slomo/tools/` (`poses6.json`, `apply_slomo6.py`, `yavg.py`, `stall.py`, `ssim_still.py`) and `take-index6.json` | none: commit them, or fold them into `visuals render` before `/tmp` is cleared | |

**Licence note.** The deck's credit says "cut". The file now also carries the synthesised riser and boom and a remix of the bed, so "cut and mixed" states the change more fully, as CC BY 4.0 asks. The owner's call.
