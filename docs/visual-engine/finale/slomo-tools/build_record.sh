#!/usr/bin/env bash
# build_record.sh NAME MAX: build the scratch deck into work/dist-NAME, record slide 16 into work/take-NAME
set -euo pipefail
export PATH=$HOME/micromamba/envs/outreach_talks/bin:$PATH
set -a; . $HOME/.config/outreach_talks/env; set +a
N=$1; MAX=$2; W=/tmp/lppm-slomo/work
cd $HOME/claude_sessions/outreach_talks/.claude/worktrees/karjera-slomo/talks/2026_10_26_UzsikraukKarjerai
VITE_VIDEOS_LOCAL_FIRST=1 pnpm exec slidev build deck.md --out $W/dist-$N --base / > $W/build-$N.log 2>&1
flock /tmp/slidev-stage-shots.lock pnpm exec slidev-stage-record $W/dist-$N $W/take-$N --slides 16 --clicks none --hold 4 --max $MAX > $W/record-$N.log 2>&1
tail -4 $W/record-$N.log | cut -c1-250
