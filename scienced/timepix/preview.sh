#!/usr/bin/env bash
# Local check for the timepix draft: build draft.json, compile it with Scienced's compiler, and render steps
# WITH their labels (Scienced's share-image render hides them) at a chosen animation time and theme.
#   timepix/preview.sh [--steps a,b] [--t 1.2] [--theme dark] [--suffix _dark] [--labels 0]
# Renders land in timepix/renders/preview/. Needs /tmp/scienced-main with scripts/explainer-preview-tp
# (a local harness beside Scienced's explainer-share-image; not part of Scienced).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCIENCED="${SCIENCED:-/tmp/scienced-main}"
export PATH="$HOME/micromamba/envs/outreach_talks/bin:$PATH"
export SHARE_CHROME="${SHARE_CHROME:-$(ls -d "$HOME"/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome)}"
export SHARE_CHROME_ARGS="${SHARE_CHROME_ARGS:---use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader}"
python3 "$HERE/build_draft.py" --stats
mkdir -p "$HERE/build" "$HERE/renders/preview"
( cd "$SCIENCED" && pnpm -s explainer:compile "$HERE/draft.json" --out "$HERE/build" )
( cd "$SCIENCED/apps/web" && flock /tmp/slidev-stage-shots.lock pnpm exec tsx scripts/explainer-preview-tp/render.ts "$HERE/build" --out "$HERE/renders/preview" "$@" )
