#!/usr/bin/env bash
# Exercise the active release client and store. The optional historical
# preflight checks reviewed assets without launching an emulator or desktop.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
if (( $# > 1 )) || [[ -n ${1:-} && ${1:-} != --reference ]]; then
  echo 'Usage: bash tests/downloadable-content-review.sh [--reference]' >&2
  exit 2
fi
ready(){
  test ! -e private/windfall/PAUSE && test ! -e private/windfall/TIMING ||
    { echo 'Review deferred during pause or timing work.' >&2; exit 2; }
}
ready
tmp=$(mktemp -d /tmp/andnd-dlc36-XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
root=$PWD
mkdir "$tmp/game"
cp game/build-imports.js "$tmp/game/"
ANDND_AUDIT_53=1 node --no-warnings - "$tmp/ANDND-Play.html" <<'JS'
require('node:fs').writeFileSync(process.argv[2],require('./game/build.cjs').assemble(),{flag:'wx'});
JS
(cd "$tmp" && node "$root/tests/quest-bundle.cjs")
for id in compat install; do
  node --no-warnings "tests/overnight-packs-$id.cjs" > "$tmp/$id.json"
  echo "PASS pack $id"
done
if [[ ${1:-} == --reference ]]; then
  ready
  node --no-warnings tests/downloadable-content-shared.cjs prepare "$tmp" private/windfall/packs36/frozen --strict-indexed
fi
ready
export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
node --no-warnings tests/downloadable-content-indexed.cjs
