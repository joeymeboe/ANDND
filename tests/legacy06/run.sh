#!/bin/bash
set -eu
export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
if [ -z "${CHROME:-}" ] && [ -x /tmp/chromium ]; then export CHROME=/tmp/chromium; fi
# Use the archived 0.6 assets, never replace the current quest build.
cd "$(dirname "$0")/../.."
temp="$(mktemp -d "${TMPDIR:-/tmp}/andnd-legacy.XXXXXXXX")"
cp -R tests "$temp/"
echo "Retired client cannot establish gameplay acceptance. Review the shared game fixture." >&2; exit 1
cd "$temp"
mkdir -p draft evidence/v02
node tests/trials-ui.cjs
node tests/spells-ui.cjs
node tests/wolf-ui.cjs
node tests/wolf-flow.cjs
node tests/sizes.cjs
node tests/layout.cjs
node tests/play.cjs
node tests/end-turn.cjs
node tests/updates.cjs
