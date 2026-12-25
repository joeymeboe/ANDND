#!/usr/bin/env bash
# Reconcile public case histories against the current host. Keep only
# reproducible summaries. No provider, session, game or external source.
set -euo pipefail
cd "$(dirname "$0")/.."
out=evidence/production/spells/overnight/world-join
mkdir -p "$out"
world_receipt() {
  local key="$1" path="$2" field="${3:-}"
  local result="$out/$key.json" inputs="$out/$key.sha256"
  if [[ -s $inputs && -s $result ]] && sha256sum --status -c "$inputs" ; then
    printf 'Reusing %s\n' "$key"
    return
  fi
  local tmp
  tmp=$(mktemp -d)
  ANDND_HASH_OUT="$tmp/deps" node --no-warnings --require ./tests/overnight-inputs.cjs "$path" ${field:+"$field"} > "$tmp/result"
  node -e 'const x=JSON.parse(require("fs").readFileSync(process.argv[1])); if(!Object.keys(x).length)throw Error("empty case");console.log(process.argv[2],Object.keys(x).length)' "$tmp/result" "$key"
  mv "$tmp/result" "$result"
  sha256sum "$result" "$0" >> "$tmp/deps"
  mv "$tmp/deps" "$inputs"
  rmdir "$tmp"
}
world_receipt knowledge tests/spell-world/knowledge.cjs
world_receipt dialogue tests/spell-world/dialogue.cjs
world_receipt social tests/spell-world/local-effects.cjs order
world_receipt objects tests/spell-world/objects.cjs
world_receipt terrain tests/spell-levels/3/erupting-earth.cjs
world_receipt routes tests/spell-world/arrival-routes.cjs
world_receipt pocket tests/spell-world/pocket.cjs
world_receipt passages tests/spell-world/passage.cjs
