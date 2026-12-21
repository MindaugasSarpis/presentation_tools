# LPPM retrospective: where the tokens and the time went, and what changes

16 Dec 2026. The owner: "now that lppm is deployed, see where we burned tokens, what took most time, what
wasn't right at first and upgrade the engine with this." Sources: the session costs Home took from the session
records; `retro-data.md` (measured here: git history, render logs, CI); the harvest (`harvest-lppm.md`); the
finale study (`finale/finale-study.md`). Roles, not models, are named.

## 1. Cost, 13–16 Dec (USD, from the session records)

| work | USD | share |
|---|---|---|
| engine sessions (the visual engine, rc.9, v0.10–v0.11, their reviews and CI) | 434.3 | 26 % |
| design: slides 1/7/10/11 | 302.7 | 18 % |
| toolkit prep (library v0.1–0.6, exporter, Scienced units) | 282.5 | 17 % |
| design in the toolkit (Timepix, scene cores) | 230.8 | 14 % |
| design: visuals (LIS, rings, channels), incl. 35.0 for a run cut by a usage-limit stop | 166.7 | 10 % |
| audio (peak, boom, slow motion, 5 takes) | 83.1 | 5 % |
| design: globe | 51.8 | 3 % |
| Scienced study and publishing | 38.9 | 2 % |
| FF2026 site | 38.5 | 2 % |
| reach / globe / 7→8 | 10.3 | 1 % |
| SciFi facts | 2.8 | 0 % |
| **total** | **≈ 1 642** | |

Two thirds went to design work (751.9 USD) and to the engine and its reviews (434.3).

## 2. Time, measured

| sink | measured | source |
|---|---|---|
| the finale's audio and slow motion | 6 h 17 min on 16 Dec (17:02–23:19): 6 commits, 5 deploys, 4 clip versions (lhcb_to_fcc3–6), 4 booms, 6 encodes; the hit moved 4 times; one boom put back by hand 30 min after it was replaced | retro-data §2 |
| toolkit CI | 41 runs, 1 739 job-minutes, **887 (51 %) in attempts that did not pass**; 27 failed job attempts: 14 flakes, 4 infrastructure (apt 403, a lost runner), 8 real, 1 open; 6 of 17 green runs green only on a re-run; median green run 42 min | retro-data §5 |
| plates | 15 whole-deck plate runs, 125.6 min; 9 single-slide runs, 21.5 min; 36 stills re-made (`13.jpg` 6 times) | retro-data §4.4 |
| renders overall (talk CLI) | 177 logs, 309.6 min; 16 Dec alone 69 runs, 135 min (25 `check`) | retro-data §4.1 |
| the second worktree | 29 logs, 51.6 min; 10 of 11 `shots` runs failed (a 404 until clips were pulled) | retro-data §4.3 |
| library pins | the talk's pin moved by hand 7 times in 31 h over 7 library tags (0.3.0 → 0.9.0); 0.8.0 → 0.8.1 in 70 min for a fallback font | retro-data §1.7 |
| deploys | 14, all green, 44 min of Pages runs; 7 on 16 Dec; some refused when relayed, so Home deployed | retro-data §1.6; Home |
| the render lock | not measurable: wait lines go to the terminal only, no holder record existed; Home saw waits of 10–15 min with four sessions | retro-data §4.5; Home |
| usage-limit stops of the design sessions | about 1–2 h lost, helpers resumed | Home |
| finale re-takes | each 280–400k tokens and 25–40 min: rebuild an old deck at its old pin, patch it, re-record | Home; finale study §1 |
| tags | refused by the permission check in every session; three releases wait | this session |

## 3. Wrong at first (each cost a redo)

| what | why it went wrong | the change |
|---|---|---|
| the boom on the debris' first bloom, not the bunch crossing | no event said where the crossing was; it was found from frame brightness, after the slow motion moved it (1.54 s → 4.14 s between crossing and bloom) | **named events** in world time, logged by the engine; audio cues bound to events (§5.1) |
| slow motion that read as a stall | a speed patch on the deck changed the world clock while the camera ran on; no preview of the curve | a **time-warp curve** in the spec with a plotted preview and a `stall` check (frames with no motion) (§5.1) |
| the board's names in a fallback font (0.8.0 → 0.8.1) | text drawn to a canvas before the web font loaded; the same class of bug in the stage's labels | engine fix in rc.10 (all canvas-text paths wait for `document.fonts`) |
| globe 1.0 blurry, the UK unresolved, then 2.0 | a talk copy re-baked, then the library's | a visual is changed in one place (the library), previewed before a pin |
| the dpr guard halving after slide 3 | the guard never stepped back up | fixed in rc.9 (recovery with hysteresis) |
| model names in files | no check | a CI check for model names in files and commit messages (§5.3) |
| "LPPM slide 14" after renumbering | slides addressed by number | stable slide ids in `talk map`, and reports name the id (§5.4) |
| the misread "upgraded plan" | an ambiguous word taken one way | a one-line restatement of an ambiguous ask before work (process) |
| PET for Scienced built twice (design vs World of Particles), conflicting explainers | no catalogue of what exists | the **catalogue** of units, shots and sounds with previews; a new piece starts by searching it (§5.2) |
| LHCb explainer on iPhone needed meshes | the app lacks the grains hook | the Scienced target's default route for a phone is instanced meshes; the export says which route it wrote |
| the facts bank blocked by one entry without a URL | `facts check` fails the whole bank | a missing URL is an error only for the talk that cites it (talk tools) |
| the finale's boom 33–39 ms off in the browser | the stage's music clock runs ahead of the element's sound | engine fix in rc.10 (output latency); and the deck plays the mix with the boom baked in |
| StageSoundtrack raised the level before a clip-clocked drop | ramp scheduled on the wrong clock | engine fix in rc.10 |
| two takes of one recipe differ (SSIM 0.75 at 3 s) | unseeded randomness in a talk's builder | seeded builders are a gate rule; `visuals render` takes are deterministic or refused |

## 4. Ranked: what changes, by expected saving

1. **Shots as specs, rendered by the engine** (design 751.9 USD, audio 83.1, the 6 h 17 min, every finale re-take).
   A shot names its units, stations, events, time warp, camera keys (bound to events), LOD and audio cues;
   `visuals render` records the clip and mixes its audio on the current pin, and writes the event times. A
   change of angle, timing or level of detail is an edit to the spec and one render, not a session that
   rebuilds an old deck. The owner's ask: "having a 3d scene set up, and then being able to change angles,
   level of detail, timing … hand over to an engine and keep [the assistant] as an orchestrator".
2. **CI and review cost** (engine 434.3 USD; 51 % of CI minutes wasted). Known flakes quarantined (a named list,
   one automatic retry per scenario, the retry recorded and counted, a flake that fails twice is red); apt made
   robust (retries, no third-party apt source); a superseded run cancelled by CI itself; one xhigh review per
   tag and a diff-only verification after fixes; specs by the gate.
3. **The render queue** (10–15 min waits, unmeasured). Jobs are submitted and run in order by priority; a
   session does not wait in a blocking call; the holder, the queue and every wait are logged, so the next
   retro can measure them.
4. **Plates** (147 min re-recorded, 36 stills). Per-plate fingerprints (built, talk tools); plates recorded
   through the queue; a shot's render reused as its slide's plate.
5. **Pins and releases** (7 pins in 31 h). A talk previews a library branch locally (a link, no tag) while it
   iterates; tags are cut per milestone; the tag decision is the owner's (a permission rule or a word).
6. **Usage-limit stops.** Work held in specs and committed per step can be resumed by any session; a session's
   handover note names the spec and the last gate result.
7. **Process.** Stable slide ids; a model-name check; restating ambiguous asks; the catalogue before new work.

## 5. Built in the second pass (16 Dec, on branches; tags wait for the owner)

### 5.1 Events, time warp, camera, LOD and audio in the spec; `visuals render`
A shot spec (`shots/<id>/shot.yaml`): units at stations; `events` (named, in world time: `crossing`, `bloom`,
…); `warp` (output time → world time, keys with eases; the 1/12 slow motion is a warp, not a deck patch);
`camera` keys at events or offsets from them; `lod` per segment; `audio` cues bound to events (a riser that ends
on `crossing`, a boom at `crossing`, ducks), mixed at render time with loudness targets. `visuals render <shot>`
records with the stage's recorder on the current pin, logs the events the engine fired, mixes the audio with
ffmpeg, and writes `<shot>.mp4`, `<shot>.m4a` (and the deck's mix with the hits baked in), `<shot>.events.json`
and a report (event times, loudness, a contact sheet). The first shot is the LPPM finale, checked against
lhcb_to_fcc6 and starfire_lhcb.

### 5.2 The catalogue
`visuals catalogue` lists accepted units, shots, finales and sounds with a preview each (a still, a short clip, a
waveform), where they are used, and their licences; `catalogue search` before a new piece.

### 5.3 CI and review
Flake quarantine with recorded retries; apt hardening; self-cancelling superseded runs; a model-name check;
`routing.md` gets the review budget (one xhigh per tag, diff-only verification, the gate for specs).

### 5.4 Talk tools
Stable slide ids in `talk map` and reports; `facts check` scoped to the citing talk; the render verb through the
queue.

### 5.5 Engine (rc.10)
Canvas text after the font loads; the soundtrack's ramp on the clip's clock; the music clock corrected for output
latency; the recorder's event log and world-time starts for `visuals render`.
