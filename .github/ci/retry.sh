#!/usr/bin/env bash
# retry.sh CMD...: runs CMD up to 3 times, 20 s and then 60 s apart; fails when the third try fails.
# For the network steps that are not the code's: apt-get update and install, playwright install --with-deps.
set -uo pipefail
delay=20
for try in 1 2 3; do
  "$@" && exit 0
  status=$?
  if [ "$try" -eq 3 ]; then echo "::error title=retry::failed 3 times (exit $status): $*"; exit "$status"; fi
  echo "::warning title=retry::try $try of 3 failed (exit $status): $*; again in ${delay} s"
  sleep "$delay"; delay=$((delay * 3))
done
