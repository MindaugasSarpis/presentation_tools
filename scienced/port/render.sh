#!/usr/bin/env bash
# Render a port's steps with Scienced's real runtime (share-image, 1200x630) from a detached checkout of
# Scienced origin/main at $SCIENCED (default /tmp/scienced-main; its share-image takes SHARE_CHROME, a
# local uncommitted patch), each under the machine's render lock, and a contact sheet of the renders
# beside one of the core's own frames (original/).
#   scienced/port/render.sh <id> [step ...]   → scienced/port/<id>/renders/<step>.jpg, sheet.jpg
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ID="$1"; shift || true
SCIENCED="${SCIENCED:-/tmp/scienced-main}"
export PATH="$HOME/micromamba/envs/outreach_talks/bin:$PATH"
export SHARE_CHROME="${SHARE_CHROME:-$(ls -d "$HOME"/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome)}"
export SHARE_CHROME_ARGS="${SHARE_CHROME_ARGS:---use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader}"
D="$HERE/$ID"; mkdir -p "$D/renders"
STEPS=("$@"); if [ ${#STEPS[@]} -eq 0 ]; then mapfile -t STEPS < <(python3 -c "import json,sys;print('\n'.join(s['id'] for s in json.load(open(sys.argv[1]))['steps']))" "$D/explainer.json"); fi
for s in "${STEPS[@]}"; do
  ( cd "$SCIENCED" && flock /tmp/slidev-stage-shots.lock pnpm -s explainer:share-image "$D" --step "$s" --out "$D/renders/$s.jpg" ) | tail -1
done
# the sheet: each step's original (left, scaled to 1120x630) beside its Scienced render (right)
ROWS=()
for s in $(python3 -c "import json,sys;print(' '.join(s['id'] for s in json.load(open(sys.argv[1]))['steps']))" "$D/explainer.json"); do
  [ -f "$D/renders/$s.jpg" ] && [ -f "$D/original/$s.png" ] || continue
  ffmpeg -loglevel error -y -i "$D/original/$s.png" -i "$D/renders/$s.jpg" -filter_complex "[0]scale=1120:630[a];[a][1]hstack=2,drawtext=text='$s':x=12:y=12:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6" "$D/renders/.row-$s.png"
  ROWS+=(-i "$D/renders/.row-$s.png")
done
N=$(( ${#ROWS[@]} / 2 ))
if [ "$N" -gt 0 ]; then
  ffmpeg -loglevel error -y "${ROWS[@]}" -filter_complex "$(for i in $(seq 0 $((N-1))); do printf '[%d]' "$i"; done)vstack=$N,scale=1600:-1" -q:v 4 "$D/sheet.jpg"
  rm -f "$D"/renders/.row-*.png
  echo "sheet: $D/sheet.jpg"
fi
