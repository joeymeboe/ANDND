#!/usr/bin/env bash
# Exercise the active campaign client with disposable, offline browser profiles.
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
if [[ -z "${CHROME:-}" && -x /tmp/chromium ]]; then export CHROME=/tmp/chromium; fi
node tests/quest-bundle.cjs
node tests/production-home42.cjs
node tests/production-creator-ui41.cjs
