#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash tests/rules-expansion.sh >/dev/null
echo "PASS base resolver, history, process transfer and frozen 0.16."
python3 -B tests/rules-expansion-reference.py
node tests/rules-expansion-oracle.cjs
node tests/rules-expansion-grants.cjs produce | node tests/rules-expansion-grants.cjs verify
node tests/rules-expansion-audit.cjs
python3 -B tests/frozen_release.py
