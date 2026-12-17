#!/usr/bin/env bash
# apt-install.sh PKG...: apt-get update and install --no-install-recommends, each retried (retry.sh); run
# apt-sources.sh first in the job.
set -euo pipefail
here=$(dirname "$0")
"$here/retry.sh" sudo apt-get update
"$here/retry.sh" sudo apt-get install -y --no-install-recommends "$@"
