#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
py="${CONVERSION_PYTHON:-python3}"
local_python="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
if [[ -z "${CONVERSION_PYTHON:-}" && -x "$local_python" ]]; then py="$local_python"; fi
"$py" -B -c 'import pypdf' || { echo 'Select an offline Python with pypdf using CONVERSION_PYTHON.' >&2; exit 1; }
bash tests/rules-expansion.sh > /dev/null
echo "PASS prerequisite rules, history, handoff and 0.16 checksums."
"$py" -B campaign/conversion/compile.py
"$py" -B tests/conversion.py
python3 -B tests/frozen_release.py
python3 -B tests/conversion-privacy.py
