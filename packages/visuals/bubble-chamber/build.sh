#!/usr/bin/env bash
# The bubble-chamber explainer from source: the draft (make_draft.py + text.json), then Scienced's own compiler
# at the pinned commit. Writes draft.json, explainer.json and scene.glb into OUTDIR.
#   build.sh OUTDIR        (visuals bake / check bubble-chamber run it)
# $SLIDEV_VISUALS_SCIENCED: a detached checkout of AntanasMisiunas/scienced at the pinned commit with its
# dependencies installed (`git worktree add --detach <dir> da3c6b3 && pnpm install --frozen-lockfile`);
# default ~/.cache/slidev-visuals/scienced-prod.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$(mkdir -p "$1" && cd "$1" && pwd)"
PIN="da3c6b3"
SCI="${SLIDEV_VISUALS_SCIENCED:-${XDG_CACHE_HOME:-$HOME/.cache}/slidev-visuals/scienced-prod}"
have="$(git -C "$SCI" rev-parse --short=7 HEAD 2>/dev/null || true)"
[ "$have" = "$PIN" ] || { echo "build.sh: the Scienced checkout at $SCI is at '${have:-none}', not $PIN" >&2; exit 1; }
python3 "$HERE/make_draft.py" "$OUT/draft.json" >/dev/null
( cd "$SCI" && pnpm -s explainer:compile "$OUT/draft.json" --out "$OUT" )
