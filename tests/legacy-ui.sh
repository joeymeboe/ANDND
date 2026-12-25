#!/usr/bin/env bash
# Archive checks. Run from the isolated directory prepared by independent.sh --browser.
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
if [[ -z "${CHROME:-}" && -x /tmp/chromium ]]; then export CHROME=/tmp/chromium; fi
echo "Retired client cannot establish gameplay acceptance. Review the shared game fixture." >&2; exit 1
node tests/bell-ui.cjs
node tests/bell-startup.cjs
node tests/characters-ui.cjs
COMBAT_SHOTS="${BELL_SHOTS:-}" node tests/character-combat-ui.cjs

node tests/characters-matrix.cjs
node tests/tactics-ui.cjs
node tests/board3d-camera.cjs
node tests/explore-ui.cjs
node tests/controls-ui.cjs
node tests/interior-controls.cjs
node tests/transitions-ui.cjs
node tests/street-party-ui.cjs
node tests/area-ui.cjs
node tests/square-ui.cjs
node tests/square-journey.cjs
node tests/square-handoff-ui.cjs
node tests/square-lift.cjs
node tests/square-label-touch.cjs
node tests/area-isolation.cjs
node tests/dm-tactics-ui.cjs
node tests/dm-story-ui.cjs
node tests/square-steady-ui.cjs
node tests/linked-ui.cjs
node tests/lockhouse-geometry-ui.cjs
node tests/npc-story-ui.cjs
node tests/npc-story-loss-ui.cjs
node tests/regions-linked-ui.cjs
