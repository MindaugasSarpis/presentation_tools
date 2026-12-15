#!/usr/bin/env bash
# Scienced's publish checks on an explainer folder:  scienced/tools/check.sh <folder> [draft.json]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; SCIENCED="${SLIDEV_VISUALS_SCIENCED:-${XDG_CACHE_HOME:-$HOME/.cache}/slidev-visuals/scienced-prod}"   # as lib/scienced/checkout.mjs
export PATH="$HOME/micromamba/envs/outreach_talks/bin:$PATH"
cp "$HERE/check.ts" "$SCIENCED/packages/server/scripts/_visuals-check.ts"
F="$(cd "$1" && pwd)"; D="${2:+$(cd "$(dirname "$2")" && pwd)/$(basename "$2")}"
cd "$SCIENCED/packages/server" && pnpm exec tsx scripts/_visuals-check.ts "$F" ${D:+"$D"}
