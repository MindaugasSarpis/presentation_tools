#!/usr/bin/env bash
# Compile a Scienced draft with Scienced's own compiler and render every step with its real runtime
# (share-image, 1200x630), from a detached checkout of Scienced origin/main at $SCIENCED (default
# /tmp/scienced-main; its share-image script takes SHARE_CHROME locally, an uncommitted patch).
#   scienced/render-steps.sh <slug> [step ...]      → scienced/<slug>/build/{scene.glb,explainer.json}, renders/<step>.jpg
# Runs under the machine's render lock.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; SLUG="$1"; shift || true
SCIENCED="${SCIENCED:-/tmp/scienced-main}"
export PATH="$HOME/micromamba/envs/outreach_talks/bin:$PATH"
export SHARE_CHROME="${SHARE_CHROME:-$(ls -d "$HOME"/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome)}"
export SHARE_CHROME_ARGS="${SHARE_CHROME_ARGS:---use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader}"
D="$HERE/$SLUG"; mkdir -p "$D/build" "$D/renders"
( cd "$SCIENCED" && pnpm -s explainer:compile "$D/draft.json" --out "$D/build" )
STEPS=("$@"); if [ ${#STEPS[@]} -eq 0 ]; then mapfile -t STEPS < <(python3 -c "import json,sys;print('\n'.join(s['id'] for s in json.load(open(sys.argv[1]))['steps']))" "$D/build/explainer.json"); fi
for s in "${STEPS[@]}"; do
  ( cd "$SCIENCED" && flock /tmp/slidev-stage-shots.lock pnpm -s explainer:share-image "$D/build" --step "$s" --out "$D/renders/$s.jpg" ) | tail -1
done
