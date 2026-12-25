#!/usr/bin/env bash
# Publish to the enrolled phone. Only 0.45 needs the final KDE bootstrap.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $# -le 1 ]] || exit 2
case "${1:-}" in
  --dry-run|--prepare|"") ;;
  *) echo "Usage: bash android/release.sh [--prepare|--dry-run]" >&2; exit 2 ;;
esac
if [[ -z "${NODE_PATH:-}" && -d "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules" ]]; then
  export NODE_PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
fi
version="$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' android/AndroidManifest.xml)"
[[ "$version" =~ ^[0-9]+(\.[0-9]+){1,3}$ ]] || exit 2
[[ ${ANDND_AUDIT_53:-} != 1 ]] || exit 2
# Preparation writes the client. Publication consumes only the reviewed bytes.
if [[ ${1:-} == --prepare ]]; then
  node tools/architecture_audit/guidance/gate.cjs assembly
  node game/build.cjs
fi
node tools/architecture_audit/guidance/gate.cjs package
node tests/quest-bundle.cjs
case "${1:-}" in
  --prepare) bash android/build.sh --prepare ;;
  --dry-run) python3 -I -B android/publish.py --publish "ANDND-$version.apk" --dry-run ;;
  "") python3 -I -B android/publish.py --publish "ANDND-$version.apk" ;;
esac
