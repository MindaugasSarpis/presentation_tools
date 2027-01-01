# CLAUDE.md

The toolkit behind the talks and the lectures: the `slidev-videos` CLI
(Python, `src/slidev_videos`), the player addon `slidev-addon-videos` (repo
root), the stage `slidev-addon-stage` (`packages/stage`) and the explainers
`slidev-addon-explain3d` (`packages/explain3d`). The repo was renamed from
slidev-videos on 3 Dec 2026; the package names, the CLI name and the pins
`github:MindaugasSarpis/slidev-videos#<tag>` stay (the old address redirects).
The repo is public: no private context in commits, docs or tests.

## The main checkout

`~/claude_sessions/presentation_tools` is the editable install of the
`slidev-videos` CLI that every talk session runs
(`pip install -e` into the `outreach_talks` micromamba env). Never switch its
branch, never build or commit in it. Work in a worktree under
`.claude/worktrees/<name>` (`git worktree add .claude/worktrees/<name> -b <branch>`).

## Environment

- Put `~/micromamba/envs/outreach_talks/bin` first on PATH for node, pnpm,
  python and ffmpeg. The bare `~/.local/bin/ffmpeg`/`ffprobe` crash on HTTPS
  input, and a Windows `pnpm` shim comes first on the bare PATH.
- Heavy renders (builds for shots, `record`, Playwright suites, ffmpeg
  encodes) share one CPU-rendered machine: run each as
  `flock /tmp/slidev-stage-shots.lock <cmd>`, one at a time.
- Prefer `slidev-videos queue run -- …` to a bare flock (README, "Render
  queue"): same lock, but a queue with priorities, `queue status` and ETAs;
  `queue submit` + `queue wait ID` keep a session's turn free.

## Install and test

    pnpm install --frozen-lockfile
    pnpm exec playwright install chromium

| What | Command |
|---|---|
| Python CLI | `PYTHONPATH=$PWD/src python -m pytest tests -q` (without it the tests run the main checkout's code) |
| player unit | `pnpm test` |
| player smoke | `pnpm make:clip && pnpm build:example && pnpm smoke` |
| player, venue zip (file://) | `pnpm build:example:file && pnpm smoke:file` |
| stage unit | `pnpm stage:test` (and `node packages/stage/bin/check.mjs packages/stage/example`) |
| stage smoke | `pnpm stage:build && pnpm stage:smoke`; dev server: `pnpm stage:smoke:dev` |
| venue suite, Chromium | `pnpm stage:build:venue && pnpm stage:venue` |
| venue suite, WebKit | `pnpm stage:venue --browser webkit --only …` (the list in `.github/workflows/ci.yml`) |
| takeover fidelity | `pnpm stage:build:fidelity && pnpm stage:fidelity` |
| explain3d | `pnpm explain3d:test && pnpm explain3d:build && pnpm explain3d:smoke` |
| course slide addon (`packages/course-slides`) | `pnpm course-slides:test && pnpm course-slides:build && pnpm course-slides:smoke` |
| course (lecture-note tools; own version and tag) | `pnpm course:test && pnpm course:smoke` |
| everything but Python and WebKit | `pnpm test:all` |
| no model names (tracked files, the range's commit messages) | `node scripts/check-model-names.mjs` |

CI (`.github/workflows/ci.yml`) runs nine jobs: python, addon, stage (unit,
visuals, smoke), stage-venue, stage-fidelity, explain3d, course, style,
webkit; the stage suites under `xvfb-run` with Mesa (llvmpipe). A `gate` job
runs first: when an earlier run was green for the same commit with every job
run, the others are skipped (`.github/ci/gate.sh`; it runs them all on an API
error and on pull requests; `gh workflow run ci --ref <branch> -f force=true`
forces them). A run on a tag is never skipped (`check_version.py --head`
reads the tag), and the model-name check is in the `gate` job, so it always
runs.
It runs on pushes to `main`, on pull requests and by `workflow_dispatch`;
for a branch, dispatch it (`gh workflow run ci --ref <branch>`).
A superseded run on the same ref cancels itself; the jobs drop the
`packages.microsoft.com` apt source and retry apt and `playwright install
--with-deps` (`.github/ci/`).

The flaky list, `packages/stage/scripts/flaky.json`: venue scenarios and
fidelity gates that failed on CI and passed on a re-run of the same commit.
A listed one that fails runs once more in the same process and passes as
"passed on retry"; the summary line counts the retries and each is a
`flaky-report` JSON line (in `$STAGE_FLAKY_REPORT`, the job summary on CI).
One not listed never retries; a listed one that fails twice fails. An entry
names the scenario, the evidence (CI run/attempt), the date added, `until`
(at most 45 days on) and an issue; past `until` it is ignored and the suites
warn. Add one only with evidence of a pass on the same commit; remove it with
its fix. `STAGE_FLAKY_FORCE=name[:n]` fails a scenario's first n attempts
(rehearsal); `node packages/stage/scripts/flaky.mjs check` checks the list.

WebKit can't run on this workstation (Playwright needs system libraries
that need sudo), so the WebKit job in CI is its only run. Headless WebKit
does not enforce Safari's autoplay rule: sound unlock changes also need one
check in real Safari on the owner's Mac.

## Release candidates

- The v1 engine is built on `feat/engine-v1`, not merged into `main` (main
  is at v0.12.1). Each candidate is an annotated tag `v1.0.0-rc.N` on that
  branch, pushed to origin; the branch is fast-forwarded to it.
- No GitHub release: talks pin the tag, `github:MindaugasSarpis/slidev-videos#<tag>`
  (and `&path:/packages/stage`, `&path:/packages/explain3d`).
- Tag only after CI is green on the exact commit (WebKit included) and a
  review of the changes since the last tag, and after
  `python scripts/check_version.py v1.0.0-rc.N` (every version site and a dated
  CHANGELOG section name the tag; rc.8 and rc.9 shipped reading rc.7). Notes go under "Unreleased" in
  `CHANGELOG.md` and move under the tag's heading.
- Tags, merges and pushes to `main` need the owner's word, relayed by Home.

## Venue failures that must stay fixed

Each is a scenario in the venue suite (`pnpm stage:venue`); a change that
turns one red is not done. Details: `CHANGELOG.md` and
`docs/superpowers/specs/2026-12-02-engine-v1-design.md` §1.

- OpenData, 21 Oct 2026, venue Windows PC without WebGL2: stills instead of
  the world, and clips advanced on their own (`advance-on-end`). Nothing
  advances a slide without a press; the fallback is recorded plates, not a
  lone still.
- Užsikrauk karjerai, 26 Oct, MacBook, venue zip: choppy sound, then a white
  slide 16 (too many grains at tier 0; a GPU-process crash sends no
  context-lost); the music accent ran on world time; builder state was not
  cleared on a stop.
- Licėjus, 2 Dec, MacBook over HDMI: music silent and `+`/`-` dead (the
  audio context stayed on the output from before HDMI; slides' `keys` kept
  the volume keys from the clips).
- LDFK, 2 Dec: the room's HDMI was dead and the deck was shared through
  Teams (lag, echo). Plan B is the venue's Windows PC opening the web deck.
- MasterTalk web deck, 7 Dec: the playing clip stalled on a 12–20 Mbit/s
  line while music and other files loaded beside it; the clip being watched
  loads first. In Safari one press in the audience window must unlock every
  music track.
- LPPM, 21 Dec: MacBook over HDMI, a hybrid Zoom meeting, the screen shared
  again mid-talk: the clips sounded, the music did not, and nothing said so.
  A refused or stopped music shows in the presenter's line and the audience's
  hint (`music-refused-shown`); what plays follows an output change.
