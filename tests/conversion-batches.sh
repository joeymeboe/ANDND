#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
py="${CONVERSION_PYTHON:-python3}"
local_python="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
if [[ -z "${CONVERSION_PYTHON:-}" && -x "$local_python" ]]; then py="$local_python"; fi
bash tests/rules-expansion-modifiers.sh >/dev/null
echo 'PASS modifier oracle, single-use effects, isolated replay and adversarial cases.'
bash tests/conversion.sh
"$py" -B -m campaign.conversion.batches
"$py" -B tests/conversion-batches.py
python3 -B tests/frozen_release.py
python3 -B tests/conversion-privacy.py
