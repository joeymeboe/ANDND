#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -B tests/rules-expansion-scope.py
node tests/rules-expansion-math.cjs
node tests/rules-expansion-history.cjs
node tests/rules-expansion-handoff.cjs --pending | node tests/rules-expansion-handoff.cjs --resume
python3 -B tests/frozen_release.py
