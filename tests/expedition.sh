#!/usr/bin/env bash
# Public fixtures only. No save folder or device access.
set -euo pipefail
cd "$(dirname "$0")/.."
node tests/expedition.cjs
node tests/expedition-handoff.cjs --write | node tests/expedition-handoff.cjs --resume
node --test tests/square.cjs tests/square-recovery.cjs tests/dm-tactics.cjs tests/tactics.cjs
python3 -B tests/frozen_release.py
