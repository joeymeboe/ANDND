#!/usr/bin/env bash
# Use a disposable copy for browser artifacts. The stock HTML, saves and phone are untouched.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  ''|--browser) ;;
  *) echo 'Usage: bash tests/independent.sh [--browser]' >&2; exit 2 ;;
esac
for suite in math combat encounter world trials spells wolf-rules bell-combat bell-replay characters character-combat party tactics-map tactics tactics-quest exploration exploration-import; do node "tests/$suite.cjs"; done
node tests/mara-delivery.cjs
node tests/street-party.cjs
node tests/area.cjs
node tests/area-faults.cjs
node tests/square.cjs
node tests/square-handoff.cjs
node tests/square-victory-upgrade.cjs
node tests/square-recovery.cjs
node tests/area-timeline.cjs
node tests/dm-journal.cjs
node tests/dm-host.cjs
node tests/dm-keyring.cjs
node tests/dm-dice.cjs
node tests/dm-tactics.cjs
node tests/dm-tactics-storage.cjs
node tests/regions.cjs
node tests/regions-linked.cjs
node tests/linked-campaign.cjs
node tests/linked-rules.cjs
node tests/npc-story.cjs
node tests/npc-story-loss.cjs
node tests/lockhouse-geometry.cjs
node tests/autoplay-handoff.cjs
node tests/autoplay-slots.cjs | cmp - evidence/autoplay-next/slots.log
node tests/autoplay-next.cjs | cmp - evidence/autoplay-next/report.json
node campaign/export-area.cjs | cmp - game/ferry.json
python3 -B tests/source_review.py
python3 -B tests/source_replay.py
python3 -B -W error -m unittest discover -s campaign/memory -t .
python3 -B tests/bridge.py
python3 -B tests/dm-bridge.py
python3 -B campaign/check.py
python3 -B tests/push.py
if [[ ${1:-} == --browser ]]; then
  export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
  temp="$(mktemp -d "${TMPDIR:-/tmp}/andnd-tests.XXXXXXXX")"
  printf 'Disposable browser results in %s\n' "$temp"
  mkdir -p "$temp/android" "$temp/campaign"
  cp campaign/square.json campaign/lockhouse-{map,story}.json "$temp/campaign/"
  cp campaign/{game-runtime,autoplay,autoplay-linked,regions}.cjs "$temp/campaign/"
  cp android/AndroidManifest.xml "$temp/android/"
  cp -R game views tests "$temp/"
  repo="$PWD"
  cd "$temp"
  node game/build.cjs
  bash tests/run.sh
  echo "Retired client cannot establish gameplay acceptance. Review the shared game fixture." >&2; exit 1
fi
