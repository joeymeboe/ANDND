#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
py="${CONVERSION_PYTHON:-python3}"
local_python="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
if [[ -z "${CONVERSION_PYTHON:-}" && -x "$local_python" ]]; then py="$local_python"; fi
bash tests/conversion-batches.sh
python3 -B tests/conversion_variant_oracle.py
"$py" -B tests/conversion-variants.py
python3 -B tests/frozen_release.py
python3 -B tests/conversion-privacy.py
