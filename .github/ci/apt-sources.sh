#!/usr/bin/env bash
# Drops the runner image's third-party apt sources before any apt-get update (Playwright's --with-deps runs one too).
# packages.microsoft.com answered 403 to apt-get update three times on 13-16 Dec 2026 (CI 49248894125, 49736343678,
# 49804326024) and failed the job; no job needs a package from it. Only files under sources.list.d are touched.
set -euo pipefail
shopt -s nullglob
for f in /etc/apt/sources.list.d/*.list /etc/apt/sources.list.d/*.sources; do
  if grep -qF 'packages.microsoft.com' "$f"; then
    echo "apt: dropping the third-party source $f"
    sudo rm -f "$f"
  fi
done
