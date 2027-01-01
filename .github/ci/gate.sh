#!/usr/bin/env bash
# gate.sh: writes skip=true to $GITHUB_OUTPUT when an earlier run of this workflow was green for the same commit,
# on any ref, with every job run. It fails open: an API error, an empty answer or anything unclear writes skip=false,
# and the jobs run. A run that skipped its jobs is green too, but its jobs read "skipped", so it never counts: a chain
# of skipped runs rests on a full one. A pull request's run does not count (its head_sha is the branch's head, what it
# tested is the merge commit) and is never skipped, nor is a run on a tag. FORCE=true (the dispatch input) runs everything.
# Needs GH_TOKEN with actions: read.
set -uo pipefail
answer() { echo "gate: $2"; echo "skip=$1" >> "$GITHUB_OUTPUT"; exit 0; }
[ "$GITHUB_EVENT_NAME" = pull_request ] && answer false "a pull request tests the merge commit: every job runs"
case "${GITHUB_REF:-}" in refs/tags/*) answer false "a tag: check_version.py --head reads it, so every job runs" ;; esac
[ "${FORCE:-}" = true ] && answer false "forced: every job runs"
api="repos/$GITHUB_REPOSITORY/actions"
ids=$(timeout 60 gh api "$api/workflows/ci.yml/runs?head_sha=$GITHUB_SHA&status=success&per_page=100" \
  --jq '.workflow_runs[] | select(.event != "pull_request") | .id') || answer false "the runs could not be listed: every job runs"
for id in $ids; do
  [ "$id" = "$GITHUB_RUN_ID" ] && continue
  full=$(timeout 60 gh api "$api/runs/$id/jobs?per_page=100" \
    --jq '[.jobs[] | select(.name != "gate")] | length > 0 and all(.conclusion == "success")') || continue
  [ "$full" = true ] && answer true "$GITHUB_SHA is already green in $GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$id: the jobs are skipped"
done
answer false "no earlier full green run of $GITHUB_SHA: every job runs"
