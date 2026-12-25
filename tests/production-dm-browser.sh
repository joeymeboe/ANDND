#!/usr/bin/env bash
# The retired standalone Ask DM checks use a disposable copy of the signed 0.41 page.
set -euo pipefail
cd "$(dirname "$0")/.."
repo="$PWD"
export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
sandbox="$(mktemp -d "${TMPDIR:-/tmp}/andnd-dm-browser.XXXXXXXX")"
cd "$sandbox"
echo "Retired client cannot establish gameplay acceptance. Review the shared game fixture." >&2; exit 1
sha256sum ANDND-Play.html
for suite in "$@"; do
  case "$suite" in
    dm-link-ui|dm-story-ui|production-dm-dialogue-ui|production-dm-interrupt-ui) node "$repo/tests/$suite.cjs";;
    *) echo "Unknown fixture" >&2; exit 1;;
  esac
done
