# LPPM preparation, 13–16 Dec 2026: measured data for the retrospective

Gathered 16 Dec 2026, about 23:30 EET, read-only. Times are local (EET, +0200) unless marked UTC.
The talk: `talks/2026_12_21_LPPM`. "Repo" is outreach_talks (GitHub `MindaugasSarpis/cern_outreach_talks`; the
brief's `MindaugasSarpis/outreach_talks` resolves to it). "Toolkit" is presentation_tools.
Sessions are named by role: the main talk session (worktree `lppm`), the globe session (also in `lppm`,
15 Dec evening), the four-slides design session (lane worktree `lppm-s1-7-10-11`), the audio session (16 Dec
afternoon and evening, in `lppm`), the library sessions (toolkit worktrees), the coordinating session (Home).

Parsing was done in a scratch dir, deleted afterwards; every number here can be re-derived with the commands named.

---

## 1. Commits

### 1.1 Branches

| Branch | Head | Ahead of origin/main | Behind | Source |
|---|---|---|---|---|
| talk/lppm, origin/talk/lppm | 8917644 | 0 | 0 | `git rev-list --count` |
| talk/lppm-s1-7-10-11 (lane) | ccdbf1c | 0 | 6 | same |
| backup/lppm-s1-7-10-11-wip | 6adcedf | 5 (all `wip(lppm)`, never merged) | 14 | same |
| tools/lppm-harvest | 8867385 | 9 (talk.py fixes from the harvest, not merged) | 6 | same |

`git log --all --since=2026-12-12 -- talks/2026_12_21_LPPM`: **30 commits** (25 on origin/main + 5 wip on the
backup branch). No commits on 12 Dec. The talk was started 7 Dec (1c48e19); 13–16 Dec is the last of three
build bursts (7–8 Dec, 10 Dec, 13–16 Dec).

Size of the change 13–16 Dec: `git diff --shortstat f9ab11d origin/main -- talks/2026_12_21_LPPM`:
52 files, +2,156 / −2,045 lines. CLAUDE.md alone: +379 / −32 (19 commits touch it).

### 1.2 Commits per day (talk dir, all branches)

| Day | Commits | of which deploy-status/stills/pin chores | Source |
|---|---|---|---|
| 13 Dec | 7 | 2 (fff20fd, f548629) | `git log --all --since=2026-12-12 --format='%h %ad %s' -- talks/2026_12_21_LPPM` |
| 14 Dec | 3 | 0 | same |
| 15 Dec | 2 | 0 (7e2a1f4 is wip, off main) | same |
| 16 Dec | 18 | 6 (ebcb8c0, 7b98237, c5fd44d, f701365, 7e5bed5, ccdbf1c) + 4 wip off main | same |

### 1.3 Commits per slide (deck sections changed)

Method: `deck.md` at each commit and its parent split into slides (Slidev separators and per-slide
frontmatter), each slide identified by its content (clip name, component, `steps:`), not by its number, since the
order changed three times (16 → 15 → 16 → 15 slides). A slide counts as touched when its text (including notes)
changed. Final numbering (origin/main):

| # | Slide | Commits touching it 13–16 Dec | Shas (day hh:mm; * = wip, off main) |
|---|---|---|---|
| 14 | outlook clip (lhcb_to_fcc*) + audio | **8** | 1d55348 (13 21:46), c14dfd6 (14 19:28), 7a8b287 (16 17:34), e390c4a (16 21:04), 9e081e1 (16 21:19), b0bb078 (16 22:28), 7a50874 (16 22:58), 8917644 (16 23:16) |
| 1 | cover | 6 | e45ef45, c14dfd6, 94a0fa3, 7e2a1f4*, bc042c1, b0bb078 |
| 8 | students | 6 | 956435c (moved), 188430c (photos instead of hexes), 4ffa97a (SlowDrift), 7e2a1f4*, 4882885*, bc042c1 (photo-panel in the world) |
| 10 | AUGUSTAS / channel field | 6 | 94a0fa3, 7e2a1f4*, 4882885*, bc042c1, b0bb078, 7a50874 |
| 15 | credits | 6 | 188430c, c14dfd6, 76fecce, 7a8b287, e390c4a, b0bb078 |
| – | detector (removed) | 6 incl. removal | e45ef45, 4882885*, bc042c1, 7a8b287, e390c4a, b0bb078 (removed) |
| 7 | group board / directions | 5 (+1 merge) | 188430c (directions merged into the honeycomb as clicks 4–6; the separate directions slide removed), bbc3b18, 7e2a1f4*, 4882885*, bc042c1 |
| 13 | SciFi module (LIS) | 5 | c14dfd6, 4ffa97a, 7a8b287, e390c4a, b0bb078 |
| 11 | three interiors | 5 | 94a0fa3, 7e2a1f4*, 4882885*, bc042c1, b0bb078 |
| 6 | globe, institutes | 3 | 188430c, 76fecce, b0bb078 |
| 3 | the week (tiles) | 3 | 4ffa97a, 6adcedf*, bc042c1 |
| 9 | projects globe | 2 | 76fecce, bc042c1 |
| 12 | Veritasium (new 16 Dec) | 2 | e390c4a (added), b0bb078 |
| 4, 5 | LRT clips | 1 each | b0bb078 (review wording) |
| 2 | aftermovie | 0 | – |

Commit with the widest reach: b0bb078 (16 Dec 22:28) touched 10 slides and removed one (the review's fixes plus
the slow-motion take). bc042c1 (16 Dec 02:09) touched 8.

### 1.4 Fix-after-fix chains (same slide changed 3+ times in 13–16 Dec)

| Slide | Times | Chain, with the reason recorded in CLAUDE.md / commit subject |
|---|---|---|
| 14 outlook + audio | 8 | 13 Dec three outlook lines (1d55348) → 14 Dec live rings after the clip (c14dfd6) → 16 Dec music culmination first on the detector slide (7a8b287) → moved to slide 14, "boom is too short and not substantial, no suspence" (e390c4a) → Blender SciFi clip (9e081e1) → slow-motion take, Tokyo glide boom (b0bb078) → "it was not on bunch crossing … I want slowmo effect and the sound on bunch crossing" (7a50874) → "a slightly longer boom … don't quiet the soundtrack that much" (8917644). Details §2. |
| detector | 6 → removed | SciFi facts on its click (e45ef45) → hold keys (wip) → world adoption (bc042c1) → music culmination placed here and deployed (7a8b287) → music moved off it (e390c4a) → slide removed, "show scifi module directly and only at the very end the full detector" (b0bb078) |
| 8 students | 6 | moved after the honeycomb (956435c) → VU photos instead of hexes (188430c) → "too static" → CSS push-in (4ffa97a) → photographs in the world, camera flies through the board (bc042c1, replacing 4ffa97a's look within ~28 h) |
| 10 AUGUSTAS | 6 | channel field on the click (94a0fa3) → SVG schematic replaced by `augustas-flow` (bc042c1; the SVG's arrival cost a 267 ms frame) → labels cut to 18 px floor after the review (b0bb078) → "slide 10's click legible" (7a50874) |
| 1 cover | 6 | full title (e45ef45) → library pentaquark (c14dfd6 / 94a0fa3 notes) → `pentaquark` 1.1.0, particle 22 % smaller (bc042c1) → review wording (b0bb078) |
| 7 board | 5 | directions folded in (188430c) → a student on the Spectroscopy click (bbc3b18) → `hex-board` in the world (bc042c1; library 0.8.0 drew names in a fallback face → 0.8.1) |
| 13 SciFi module | 5 | `lis-module` 1.1.0 (c14dfd6, 14 Dec 19:28) → 1.2.0 from the CAD STEP file (9417e28, 14 Dec 22:07: 2 h 39 min later) → SciFi + three numbers moved here when the detector slide went (b0bb078) |
| 11 interiors | 5 | talk's own forms → `pentaquark-interiors` 2.0.0 (bc042c1) → names moved from canvas labels to DOM pins because the canvas drew them in a fallback face (b0bb078) |
| 6 globe | 3 | talk's own re-bake for UK coastlines, `bake/globe_hires.py` (188430c, 13 Dec 18:58) → replaced by library `globe` 2.0.0, talk's globe deleted (76fecce, 15 Dec/16 Dec 00:36, −700 lines) |
| 3 week | 3 | "too static" → looping tiles (4ffa97a) → the loops made the frame-rate guard drop the pixel ratio to 0.5 for the rest of the deck → `<RestWorld>` (6adcedf wip, landed in bc042c1) |

### 1.5 Reverts

| Kind | Count | Source |
|---|---|---|
| `git revert` commits, repo, since 12 Dec | 0 | `git log --all --since=2026-12-12 -i --grep=revert` |
| `git revert` commits, toolkit, since 12 Dec | 0 | same in presentation_tools |
| Manual reverts (content restored to an earlier blob) | 1: `audio/lhcb_boom.wav`, `lhcb_riser.wav`, `scripts/lhcb_boom.py` restored to 9e081e1/e390c4a's blobs (cabec24, 738bd0d, 9f68005) in 7a50874, 30 min after b0bb078 replaced them | `git rev-parse <sha>:talks/2026_12_21_LPPM/audio/lhcb_boom.wav` per commit |
| Work done and re-made | 5 wip commits on `backup/lppm-s1-7-10-11-wip` (dev pins f345179, 6b31c3a) re-made on tags as bc042c1, 7e5bed5, ccdbf1c ("dev pin, to be re-made on the tag", 7e2a1f4's subject) | `git log origin/main..backup/lppm-s1-7-10-11-wip` |

### 1.6 Deploys (13–16 Dec)

14 deploys, all green, all `pnpm talk deploy` with exit 0. Only one "status after the deploy of" commit in the
window (f548629 for fff20fd, 13 Dec); the other deploys were recorded inside feature/docs commits or not at all.

| Pushed (UTC) | Sha | What | Pages run | Run min | deploy log s |
|---|---|---|---|---|---|
| 13 Dec 13:31 | e45ef45 | cover title, SciFi facts | 49115768246 | 2.3 | 228 |
| 13 Dec 13:43 | 956435c | students slide moved | 49117001551 | 2.3 | 282 |
| 13 Dec 17:09 | fff20fd | stills + plates, 15-slide order | 49138624425 | 2.2 | 169 |
| 13 Dec 18:51 | bbc3b18 | slide 7 click | 49149503953 | 9.8 | 628 |
| 14 Dec 17:31 | c14dfd6 | slides 12–15 on the library | 49348710493 | 3.1 | 298 |
| 14 Dec 20:15 | 32f1404 | facts for slide 10 | 49382516977 | 2.4 | 188 |
| 14 Dec 22:46 | 94a0fa3 | slide 10 channel field | 49412216786 | 2.3 | 206 |
| 15 Dec 22:43 | c5fd44d | globe (slides 6, 9) | 49666138747 | 2.6 | 200 |
| 16 Dec 00:33 | ccdbf1c | slides 1, 7, 8, 10, 11 | 49684576255 | 2.7 | 367 |
| 16 Dec 15:36 | 7a8b287 | audio v1 (detector slide) | 49834865850 | 2.7 | 191 |
| 16 Dec 19:07 | e390c4a | audio v2 (outlook), Veritasium | 49880476266 | 2.8 | 244 |
| 16 Dec 19:22 | 9e081e1 | Blender SciFi clip | 49883630376 | 2.6 | 190 |
| 16 Dec 21:01 | 7a50874 | slow motion, hit on crossing | 49903929518 | 3.1 | 223 |
| 16 Dec 21:19 | 8917644 | longer boom | 49907553102 | 3.5 | 237 |

Totals: Pages run wall 44.4 min (median 2.6, max 9.8); `deploy` verb logs 60.9 min (median 225 s).
16 Dec alone: 7 deploys, 5 of them audio rounds within 5 h 43 min (17:36–23:19 local).
b0bb078 (the Tokyo-glide boom, slow-motion take 5) was never deployed: replaced 30 min later.
Sources: `gh run list --repo MindaugasSarpis/cern_outreach_talks --limit 100 --json …` (14 runs since 12 Dec, 14
success, 0 re-runs); `~/.local/state/outreach_talks/logs/lppm-deploy-*`; `.git/talk-status/lppm.json` (last: 8917644,
run 49907553102, live walk 15 slides, 22.5 s, no failures).

### 1.7 Library pins moved by hand (talk `package.json`)

| Commit | Time | `slidev-addon-visuals` pin |
|---|---|---|
| c14dfd6 | 14 Dec 19:28 | visuals-v0.3.0 |
| 9417e28 | 14 Dec 22:07 | visuals-v0.4.0 |
| 94a0fa3 | 15 Dec 00:32 | visuals-v0.5.0 |
| 7e2a1f4* | 15 Dec 23:25 | dev sha f345179 (wip) |
| fdbc1b5* | 16 Dec 00:20 | dev sha 6b31c3a (wip) |
| ebcb8c0 | 16 Dec 00:36 | visuals-v0.7.0 (globe session) |
| f701365 | 16 Dec 02:09 | visuals-v0.8.1 (design session) |

7 pin moves in 31 h, 7 of the period's commits touch `pnpm-lock.yaml`. Toolkit tags in the window:
visuals-v0.3.0 (14 Dec 19:22) → v0.4.0 (22:06) → v0.5.0 (15 Dec 00:06) → v0.6.0 (03:13) → v0.7.0 (16 Dec 00:00)
→ v0.8.0 (00:59) → v0.8.1 (02:09, `hex-board` names in the deck's font: 70 min after 0.8.0) → v0.9.0 (02:48).
Source: `git for-each-ref refs/tags` in presentation_tools.

---

## 2. Audio and the outlook clip (16 Dec, the audio session)

Window: first working file `/tmp/lppm-audio/arrival.png` 17:02; last commit 8917644 23:16; last deploy 23:19.
**≈ 6 h 17 min, 6 commits, 5 deploys.**

### 2.1 Takes and versions

| Commit | Time | Slide carrying the hit | Clip | Boom blob (size) | Riser | starfire_lhcb.m4a blob | Hit placement (`drop`) | Owner feedback that followed (CLAUDE.md Status, 16 Dec) |
|---|---|---|---|---|---|---|---|---|
| 7a8b287 | 17:34 | detector slide (then 12) | – (world) | v1 2fcbf43 (211 kB) | – | 370a230 | world clock at 12, hit 11.12 | "for audio has to be slide 14, boom is too short and not substantial, no suspence, and not slide 12 or 11" |
| e390c4a | 21:04 | outlook (then 15) | lhcb_to_fcc3 (cut of fcc2) | v2 cabec24 (624 kB) | 738bd0d new | 852b892 | clip 11.96, hit 11.12 | "Also can use that blender rendered scifi" |
| 9e081e1 | 21:19 | outlook | lhcb_to_fcc4 (Blender SciFi) | v2 (same) | same | fe2983e | clip 18.93, hit 16.02 | "there was a slomo effect both in sound and collision …" (Tokyo); later "Boom is nice but it was not on bunch crossing but on first interaction with detector" |
| b0bb078 | 22:28 | outlook (14) | lhcb_to_fcc5 (slow motion, wide camera) | v3 7508414 (1.79 MB, Tokyo glide) | removed | f52dff4 | clip 18.95, hit 16.02 (the bloom) | not deployed; fcc5 "read as a stall" |
| 7a50874 | 22:58 | outlook | lhcb_to_fcc6 (slow motion, camera in on the vertex) | **v2 restored** cabec24 | 738bd0d restored | 7c9e085 | clip 18.05, hit 11.86 (crossing at 18.08 s) | "a slightly longer boom … don't quiet the soundtrack that much, it's a bit of a junp"; "timing and animation is all good" |
| 8917644 | 23:16 | outlook | lhcb_to_fcc6 | v4 1429a97 (1.15 MB, 12 s) | 7c10bcb | fc39cdc | same | (none recorded yet) |

Counts: clip versions made on 16 Dec **4** (fcc3, fcc4, fcc5, fcc6; fcc2 predates); slow-motion takes **2**
(fcc5 rendered by 22:03, fcc6 by 22:50, file mtimes in `/tmp/lppm-slomo/`); boom versions **4 distinct, 5
states** (v1, v2, v3, v2 again, v4); `starfire_lhcb.m4a` **6** distinct encodes (15.2 MB each); `lhcb_boom.py`
rewritten 5 times (+58, ±122, ±141, ±141, ±23 lines); patches `karjera-slomo.patch` (106 lines),
`karjera-slomo6.patch` (241 lines); reports `lhcb_to_fcc5.report.json`, `lhcb_to_fcc6.report.json`. Screen+sound
recordings in `/tmp/lppm-audio/`: 5 mp4 (17:30, 21:19, 22:11, 22:26, 23:16).
Placement of the hit moved 4 times: detector arrival → outlook crescendo → whole crescendo on the Blender clip →
debris bloom → bunch crossing.
Sources: `git show --stat` of the six commits; `git rev-parse <c>:talks/2026_12_21_LPPM/audio/lhcb_boom.wav`;
`git show <c>:…/deck.md | grep ':drop='`; `videos/recipes/lhcb_to_fcc6.report.json` (crossing frame 904, 18.08 s;
vs fcc5 −0.9 s, vs fcc4 +0.66 s).

Intervals between audio commits: 3 h 30 min, 15 min, 69 min, 30 min, 18 min.

Note: CLAUDE.md Status dates the "longer boom" feedback and change "17 Dec"; the commit that carries it (8917644)
is 16 Dec 23:16 +0200.

---

## 3. CLAUDE.md: redone or reversed items, with the reason given

Source: `git show origin/main:talks/2026_12_21_LPPM/CLAUDE.md`, Status (l. 48–423) and Decisions (l. 512–615).

| # | Item | First version | Redone/reversed | Reason given |
|---|---|---|---|---|
| 1 | Students slide position | before "Thank you" (run sheet A, 10 Dec) | after the honeycomb, 956435c (13 Dec) | owner: "slide 14 belongs with overall group picture" |
| 2 | Students slide content | honeycomb with students forward | two VU photos, 188430c | owner: "maybe … photos about these 13 students, not the hexes" |
| 3 | Directions slide | its own slide | clicks 4–6 of the honeycomb, 188430c | owner: "11 should be after 7"; "7 -> 8 shouldn't be a strong jump" |
| 4 | Globe | talk's re-bake, UK coastline at 1:10m (188430c, 13 Dec) | library globe 2.0.0, talk's copy deleted (76fecce) | owner, 15 Dec: globe is the next 3D-session visual ("Make UK better resolved and the earth less blurry overall") |
| 5 | Slide 13 module | `lis-module` 1.1.0, 296k grains refined from published grains (c14dfd6) | 1.2.0 from the CAD STEP (9417e28), same evening | the STEP file was given in the session |
| 6 | Slides 3 and 8 | stills | looping tiles / CSS push-in (4ffa97a) | owner: "too static after a nice dynamic movie", "same for slide 8" |
| 7 | Slide 8 motion | CSS `<SlowDrift>` (4ffa97a, 14 Dec) | `photo-panel` in the world (bc042c1, 16 Dec) | owner, 15 Dec: yes to all the 3D-session visuals |
| 8 | Slide 3 world | world drawing under the tiles | `<RestWorld>` rests it (bc042c1) | the frame-rate guard dropped the pixel ratio to 0.5 within ~5 s and kept it for every later slide |
| 9 | AUGUSTAS | SVG schematic | `augustas-flow` world (bc042c1) | SVG arrival cost a 267 ms frame; owner's "yes to all" |
| 10 | Cover particle | Tokyo pentaquark, dist 10.8 | `pentaquark` 1.1.0, dist 13.9 (22 % smaller) | a quark crossed the title and left the frame |
| 11 | Slide 7 names (library 0.8.0) | names in a fallback face | 0.8.1, `hex-board` 1.0.1 | the deck's font arrives after the stage boots |
| 12 | Slide 11 names | stage canvas labels | DOM words pinned to the forms (b0bb078) | drawn at weight 600 before any Space Grotesk face loaded |
| 13 | Slide 10 line | owner's 8 / 17 / 24 | 9 / 18 / 23 | the review before the library tag found two published decays missing |
| 14 | Slide 10 labels | 27 channel names, 7–12 px | only observed/evidence names, ≥ 18 px | the review; owner "Yes for slide 10" |
| 15 | Slide 6 reach line | "combined audience" (13 Dec) | "~12 million potential audience" (16 Dec review) | the source's figure is a potential audience |
| 16 | Music culmination | detector slide, deployed 7a8b287 | outlook slide | owner: "has to be slide 14 … no suspence" |
| 17 | Detector slide | in the deck, SciFi click | removed (b0bb078); its numbers to slide 13 | owner: "show scifi module directly and only at the very end the full detector" |
| 18 | Hit timing | on the debris' bloom | on the bunch crossing (7a50874) | owner: "not on bunch crossing but on first interaction with detector" |
| 19 | Boom | Tokyo glide (b0bb078) | 9e081e1's boom restored (7a50874) | owner called 9e081e1's "nice" |
| 20 | Boom length / music dip | 6.5 s; music −10 dB under riser, silence before hit | 12 s; −4 dB, −9 dB (8917644) | owner: "slightly longer boom … don't quiet the soundtrack that much" |
| 21 | Slow-motion take | lhcb_to_fcc5, wide camera | lhcb_to_fcc6, camera 8 units from the vertex | fcc5 "read as a stall" |
| 22 | Slide 15 | `start` on credits | no `start` (b0bb078) | the review: a reload there replayed the hit |
| 23 | Slide 14 bed | one tag | a second tag holding the bed at 0.15 | the review: arrive() raised the bed toward 0.85 until the clip started |

Decisions section, 13–16 Dec entries: 7 (13 Dec ×2, 14 Dec ×2, 15 Dec ×2, 16 Dec ×1 — the 16 Dec entry records
the slow-motion choices but not the later restore of 9e081e1's boom; the Status section has it).

---

## 4. Render logs (`~/.local/state/outreach_talks/logs`)

2,612 files in all. In 12–16 Dec: **177 logs, all `lppm`**, first 13 Dec 15:26, last 16 Dec 23:19 (no log on 12 Dec).
Duration = file mtime − the header's start time (`# talk <verb> lppm at <sha> in <worktree>, <ISO time>`).

### 4.1 Per verb, 13–16 Dec

| Verb | Count | Total min | Median s | Max s | Non-zero final exit |
|---|---|---|---|---|---|
| record | 24 | 147.2 | 467 | 616 | 0 |
| deploy | 14 | 60.9 | 225 | 628 | 0 |
| ready | 18 | 45.8 | 152 | 506 | 0 |
| shots | 26 | 37.7 | 53 | 422 | 11 (exit 3) |
| render | 11 | 8.8 | 37 | 160 | 0 |
| build | 36 | 4.6 | 8 | 10 | 1 |
| check | 33 | 4.5 | 8 | 10 | 0 |
| lint | 15 | 0.1 | 1 | 1 | 0 |
| **all** | **177** | **309.6** | | | 12 |

### 4.2 Per day

| Day | Logs | Min | Verbs | Non-zero exit |
|---|---|---|---|---|
| 13 Dec | 28 | 48.6 | build 8, lint 6, deploy 4, ready 4, record 3, shots 2, check 1 | 0 |
| 14 Dec | 49 | 52.2 | build 22 (12 between 22:16 and 23:07), render 9, shots 4, ready 4, record 3, lint 3, check 2, deploy 2 | 0 |
| 15 Dec | 31 | 73.6 | shots 11, record 9, check 5, build 2, deploy 1, lint 1, ready 1, render 1 | 5 |
| 16 Dec | 69 | 135.1 | check 25 (10 in 22:00–22:59), ready 9, record 9, shots 9, deploy 7, lint 5, build 4, render 1 | 7 |

### 4.3 Per worktree

| Worktree | Logs | Min | First – last |
|---|---|---|---|
| lppm (main talk, globe, audio sessions) | 148 | 258.0 | 13 Dec 15:26 – 16 Dec 23:19 |
| lppm-s1-7-10-11 (design-session lane) | 29 | 51.6 | 15 Dec 20:44 – 16 Dec 02:21 |

Lane failures: 10 of its 11 `shots` runs exit 3 ("1 failed request(s)" on slide 07 or 10; three also "runs 2–6 px off
the bottom" on 07-c1), 15 Dec 20:44 – 16 Dec 01:13; 1 `build` exit 1 (`Unknown argument: rebuild`, 16 Dec 01:03).
In the main worktree one `shots` exit 3 (15 Dec 23:17, 07-c1 off the bottom).

### 4.4 Plate re-records

| Kind | Runs | Min | Detail |
|---|---|---|---|
| Whole deck (`record --plates -- --max 30`) | 15 | 125.6 | 13 Dec ×2, 14 Dec ×2, 15 Dec ×3, 16 Dec ×8; pairs within 25 min: 14 Dec 20:13/20:25, 15 Dec 00:07/00:23, 16 Dec 20:29/20:53 |
| Single slides | 9 | 21.5 | slides 6 and 9 (globe session) ×7 = 15.6 min; slide 1 ×1; slides 8–15 ×1 |

Stills re-made and committed: 36 JPEGs over 8 commits (956435c 7, fff20fd 8, c14dfd6 4, 9417e28 1, 7b98237 2,
7e5bed5 5, e390c4a 5, b0bb078 4); the file `13.jpg` was re-made 6 times (numbering shifted between commits).
`plates.json` changed in 10 commits.
Source: `git log --all --since=2026-12-12 -- talks/2026_12_21_LPPM/public/stills`.

### 4.5 Render lock

| Check | Result | Source |
|---|---|---|
| "waiting for /tmp/slidev-stage-shots.lock" lines in the log dir | **0** (in 12–16 Dec and in all 2,612 files) | `grep -l 'waiting for' ~/.local/state/outreach_talks/logs/*` |
| Why | `talk.py` prints the wait with `OUT.say`, which goes to stderr, not to the log file | `scripts/talk.py:140-141, 1034` |
| Holder record `/tmp/slidev-stage-shots.lock.who` | absent | `ls /tmp` |
| Queue dir | absent | same |
| The lock file | exists, 0 bytes, mtime 28 Oct 2026 | `stat /tmp/slidev-stage-shots.lock` |
| Holder naming + priority queue | written on `tools/lppm-harvest` (3a94e64, 16 Dec 03:19), not merged | `git log origin/main..tools/lppm-harvest` |
| Toolkit side | `slidev-stage-shots` (`packages/stage/bin/shots.mjs:307,311`), the visuals CLI (`packages/visuals/bin/visuals.mjs:146`) and `hex-board/check/fidelity.mjs:46-47` take the same lock and print their wait to stderr only; none writes to the log dir. Toolkit renders (bakes, goldens, library shots) are therefore not in the counts above. The one toolkit log found: `/tmp/visuals-bake-locked.log` (Blender import, 14 Dec 10:55, no wait lines). | grep in the `visual-engine` worktree |
| Untracked hand runs | the slow-motion takes (fcc5, fcc6) were rendered in a copy of another talk's deck by a subagent; no log in the log dir. Many hand-run logs sit in `/tmp/lppm*.log` (59 older than 12 Dec; `/tmp/lppm-audio/ready*.log` ×6, `plates*.log` ×3 on 16 Dec duplicate logged runs) | `find /tmp -maxdepth 1 -name 'lppm*.log'`; `ls /tmp/lppm-audio` |

---

## 5. CI

### 5.1 Toolkit (`MindaugasSarpis/presentation_tools`, workflow `ci`), runs created from 12 Dec

`gh run list --limit 200 --json …` → 41 runs (first 13 Dec 20:08 UTC). All `workflow_dispatch`. Five jobs each:
python, addon, explain3d, stage, webkit.

| Branch | Runs | Success | Failure | Cancelled | Runs re-run (attempts) | Wall min* |
|---|---|---|---|---|---|---|
| fix/engine-rc9 | 10 | 3 | 5 | 2 | 0 | 242 |
| feat/visuals-3d† | 8 | 3 | 2 | 3 | 2 (2, 2) | 249 |
| feat/ve-petpix | 6 | 1 | 3 | 2 | 1 (3) | 146 |
| feat/visual-engine | 3 | 1 | 0 | 2 | 1 (2) | 109 |
| feat/visuals-export | 3 | 2 | 1 | 0 | 0 | 87 |
| feat/visuals-0.8 | 2 | 2 | 0 | 0 | 1 (2) | 108 |
| feat/visuals-cores-3d† | 2 | 0 | 2 | 0 | 0 | 105 |
| feat/visuals-0.6 | 2 | 1 | 1 | 0 | 0 | 79 |
| feat/visual-library | 2 | 2 | 0 | 0 | 2 (2, 2) | 116 |
| feat/visuals-0.9 | 1 | 1 | 0 | 0 | 0 | 35 |
| feat/visuals-globe | 1 | 1 | 0 | 0 | 0 | 43 |
| diag/rc9-webkit-music | 1 | 0 | 1 | 0 | 0 | 4 |
| **all** | **41** | **17** | **15** | **9** | **7 runs, 8 extra attempts** | **1,321** |

*Wall = updatedAt − createdAt, which spans all attempts of a re-run. Of the 17 green runs, 6 were green only on a
re-run after a failed attempt (49157616248, 49248894125, 49359756544, 49669508175, 49718075972, 49804326024 — the
last on its third attempt); 49384882949 was re-run and failed again.
Median wall of a first-attempt green run: 42.4 min.
† Two branch names end in the name of the model their session ran on; that suffix is replaced by "3d" here. The run ids identify them.

Job-minutes (all 49 attempts, from `gh api …/runs/<id>/attempts/<n>/jobs`): **1,739**; in attempts that were not
green: **887 (51 %)**. By job: stage success 857 / failure 401 / cancelled 111; webkit success 133 / failure 53;
addon 75 + 8 cancelled; explain3d 59; python 37.

Cancellations (9): three runs dispatched and cancelled within 1–2 min at 16 Dec 13:09 UTC (49804131800,
49804218956, 49804225530) and re-dispatched at 13:10; the others are runs superseded by a newer dispatch on the
same branch (49350891642, 49357345430, 49394239279, 49709529484, 49714895935, 49754536097). The reason is not
recorded in CI.

### 5.2 Every failed job attempt (27), with the failing scenario and a class

Scenario names from the job log (`gh api repos/…/actions/jobs/<id>/logs | grep -E 'FAIL |✗|not ok|403'`).
Class: **flake** = the same scenario passed on a re-run of the same commit somewhere in the window;
**infra** = apt/runner; **real** = a code or data fault fixed by a later commit.

| Run/attempt | Branch | Job, step | Failing scenario / error | Class |
|---|---|---|---|---|
| 49157616248/1 | visual-library | stage, venue | clip-seek-at-end-does-not-advance | flake (attempt 2 green) |
| 49248894125/1 | visual-library | python, apt-get | packages.microsoft.com 403 | infra (attempt 2 green) |
| 49274051424/1 | visuals-export | stage, visuals:test | ERR_MODULE_NOT_FOUND `lib/export/glb.mjs` | real (next commit green, 4 min) |
| 49295511056/1 | visuals-3d† | stage, visuals:test | `lis-module-1.1.0.bin` HTTP 404 from release `visuals-data` | real (data not yet published) |
| 49359756544/1 | visuals-3d† | webkit, venue | music-clip-at-on-arrival; music-after-one-early-press | flake (attempt 2 green) |
| 49359756544/1 | visuals-3d† | stage, fidelity | takeover-fidelity ✗ SSIM 0.9140 | flake (attempt 2 green) |
| 49384882949/1 | visuals-3d† | stage, venue | clip-controls-on-demand | flake (passed in attempt 2) |
| 49384882949/2 | visuals-3d† | stage, venue | clip-flag-cleared-at-the-cap | flake (passed in attempt 1) |
| 49427741398/1 | visuals-0.6 | stage, venue | clip-seek-at-end-does-not-advance | flake |
| 49427741398/1 | visuals-0.6 | webkit, venue | music-after-one-early-press | flake |
| 49660784096/1 | visuals-cores-3d† | stage, venue | clip-flag-cleared-at-the-cap; clip-controls-on-demand | flake |
| 49667878558/1 | visuals-cores-3d† | stage, fidelity | "The hosted runner lost communication with the server" (82 min) | infra |
| 49667878558/1 | visuals-cores-3d† | webkit, venue | music-after-one-early-press | flake |
| 49669508175/1 | visuals-0.8 | stage, venue | light-mode ("slide 3 … layer plate") | flake (attempt 2 green) |
| 49714895935/1 | visual-engine | webkit, venue | music-after-one-early-press | flake |
| 49718075972/1 | visual-engine | webkit, venue | music-after-one-early-press | flake (attempt 2 green) |
| 49736343678/1 | fix/engine-rc9 | stage, playwright install-deps | packages.microsoft.com 403 | infra |
| 49746428516/1 | fix/engine-rc9 | stage, smoke | guard "steps back up to full … not back" (dpr 0.5) | real (E1, in progress) |
| 49756647164/1 | ve-petpix | stage, smoke | same | real |
| 49762175368/1 | fix/engine-rc9 | stage, smoke | same | real |
| 49762355645/1 | ve-petpix | stage, smoke | same | real |
| 49767337368/1 | fix/engine-rc9 | stage, smoke | same ("not back … in 71 s") | real |
| 49779544247/1 | fix/engine-rc9 | webkit, venue | music-clip-at-on-arrival (`refused: 1`) | unresolved by the data: next run on a new commit green; a diag branch was opened |
| 49779645320/1 | ve-petpix | stage, venue | clip-controls-on-demand | flake |
| 49789583679/1 | diag/rc9-webkit-music | stage, stage:test | unit test 295 "StageSoundtrack, clipAt: the entry unlocks …" | real (diagnostic branch) |
| 49804326024/1 | ve-petpix | stage, fidelity | takeover-fidelity ✗ SSIM 0.9207 | flake (attempt 3 green) |
| 49804326024/2 | ve-petpix | stage, apt-get | packages.microsoft.com 403 | infra |

Totals: **flake 14, infra 4, real 8, unresolved 1.** Scenario frequency: music-after-one-early-press 5,
guard-recovery smoke 5, clip-controls-on-demand 3, apt 403 3, clip-seek-at-end 2, clip-flag-cleared-at-the-cap 2,
takeover-fidelity SSIM 2, music-clip-at-on-arrival 2, light-mode 1, runner lost 1.

### 5.3 Repo deploy workflow (`cern_outreach_talks`, "Deploy talks to GitHub Pages")

14 runs since 12 Dec, all push to main, all success, no re-runs; 44.4 min wall, median 2.6, max 9.8 (bbc3b18).
All 14 are LPPM pushes (table §1.6).

---

## 6. The harvest mapped to measured evidence

Source: `presentation_tools/.claude/worktrees/visual-engine/docs/visual-engine/harvest-lppm.md` (49 items, commit
aee5670, 16 Dec 03:05). "–" = nothing measurable found in commits, logs or CI.

| Item | Harvest title (short) | Time / redo evidence found |
|---|---|---|
| L1 | `<VisualAfterClip>` | outlook slide touched 8 times (§1.3); c14dfd6 |
| L2 | `<VisualPin>` hand-measured left/top | slide 11 names moved to DOM pins in b0bb078 |
| L3 | channel / AUGUSTAS labels | slide 10 labels redone after the review (b0bb078, 7a50874) |
| L4 | `augustas-flow` | replaced the SVG in bc042c1; library commit landed twice (e0b13a4 15 Dec 21:21 on feat/visuals-lppm4, 624c945 16 Dec 00:14 on feat/visuals-0.8; different patch ids) |
| L5 | `hex-board` | 0.8.0 → 0.8.1 in 70 min (fallback face); library commit landed 3 times (36581d6, 1b45bbb, f6f8a56) |
| L6 | `photo-panel` / `<SlowDrift>` | slide 8: CSS drift 4ffa97a (14 Dec 22:07) replaced by photo-panel bc042c1 (16 Dec 02:09) |
| L7 | `<LoopTile>` | 9 `render` logs 14 Dec 20:54–21:09 (loop encodes, slide 3/8 recordings, 5.9 min); led to E1/E3 |
| L8 | `<AtClipEnd>` | – |
| L9 | `globe` 2.0.0 | talk's own re-bake (188430c) superseded in ~29 h; 7 single-slide plate records of slides 6/9, 15.6 min |
| L10 | adopted library units | talk code deleted: c14dfd6 −664, 76fecce −700, bc042c1 −667 (and wip 7e2a1f4 −666) |
| L11 | click-world picture | fdbc1b5* (fallback picture of slide 10's click) |
| E1 | guard never steps back up | RestWorld (6adcedf*, bc042c1); 5 CI smoke failures on the fix (§5.2) |
| E2 | no guard switch | – |
| E3 | `<RestWorld>` | 6adcedf* → bc042c1 |
| E4 | `canvas.__space` | – |
| E5 | plates cannot show a click world | – (see L11) |
| E6 | every long-path plate "cut off unsettled" | 15 whole-deck records at `--max 30` (125.6 min); warning counts not in the log files |
| E7 / W2 | black dip, three hold keys | 4882885* "fades through black that hold still"; CLAUDE.md "three hold keys" |
| E8 | `motion.js`, `.dom-only` | – |
| E9 | heavy first frame | before the window (8 Dec) |
| E10 | still of a hand-off slide is black | c14dfd6 notes: slide 14's still taken by hand |
| E11 | clip slide opened cold | – |
| E12, E13 | vite config, `stage:check --types` | – |
| E14 | flake clip-seek-at-end | harvest says no run id; found: 49157616248 attempt 1, 49427741398 |
| E15 | flake music-after-one-early-press | harvest says no run id; found 5: 49359756544/1, 49427741398/1, 49667878558/1, 49714895935/1, 49718075972/1 |
| E16 | flake light-mode | 49669508175/1 (matches) |
| W1 | station by id with absolute target | 4882885* "the board 20 units from the globe" |
| W3 | steps left on | – |
| T1 | lockfile loses `path:` keys | 7 commits touch `pnpm-lock.yaml`; fix d1ffde4 unmerged |
| T2 | `pin` cannot move the library | 7 hand pin moves (§1.7) |
| T3 | any edit marks plates stale | not in log files (stderr summary) |
| T4 | render-lock contention | not measurable (§4.5). Harvest's counts ("33 record, 25 shots, 25 ready") match neither 13–16 Dec (24 / 26 / 18) nor all LPPM logs (36 / 26 / 31) |
| T5 | second worktree per talk | 29 logs, 51.6 min; 10 of 11 shots exit 3; 1 build exit 1; 5 wip commits re-made |
| T6 | ready does not check stills | before the window (8 Dec) |
| T7 | plate warnings expected | not in log files |
| T8 | frame walk by hand | 1 `render` log of a walk script (16 Dec 00:08, 159 s); others outside the log dir |
| T9 | stream test by hand | before the window (7 Dec) |
| T10 | orphaned release assets | deleted by Home 13 Dec (CLAUDE.md) |
| T11 | one black plate run | three pairs of whole-deck records within 25 min (§4.4); which was black is not in the logs |
| T12 | transition at a boundary | 188430c (`transition: fade` on 7 and 8) |
| D1–D4, D6, D7 | dead code, double soundtrack, rehearsal, open points, private source, stale notes | – |
| D5 | deploy grants refused until the owner's word | not measurable (no record in logs or CI) |

---

## 7. Status files

| File | Session/timing content | Source |
|---|---|---|
| `~/.local/state/outreach_talks/status.md` (mtime 16 Dec 02:31) | 2 LPPM lines: `lppm` (still at 94a0fa3, slide 10, "Home's deploy"), `lppm-s1-7-10-11` ("pushed talk/lppm ccdbf1c, ready passed"). No line for the globe or audio sessions; nothing after 02:31 on 16 Dec. | `cat status.md` |
| `owner-commands.md` (mtime 13 Nov) | nothing from December | `grep -n 'Dec' owner-commands.md` |

---

## 8. Not measurable from these sources

- Lock waits: no wait lines are written to any log (stderr only); no holder record or queue exists.
- Toolkit-side render time (visuals CLI bakes and shots, stage suites run locally): not logged to the log dir.
- The slow-motion takes' render time (only output mtimes: fcc5 22:03, fcc6 22:50 on 16 Dec).
- Session wall time and idle time, except where bracketed by file mtimes and commits (audio ≈ 6 h 17 min; lane
  worktree 15 Dec 20:44 – 16 Dec 02:21).
- Time from an owner request to its commit: requests carry dates, not times.
- Counts of `ready` warnings ("stale", "cut off unsettled"): printed to the terminal, not the log file.
- Cause of the 9 cancelled CI runs.
