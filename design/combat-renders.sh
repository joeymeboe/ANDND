#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
mkdir -p draft/minis draft/fontcache renders/combat
export FONTCONFIG_FILE=$(mktemp "$PWD/draft/fonts.XXXXXXXX")
trap 'unlink "$FONTCONFIG_FILE"' EXIT
printf '<fontconfig><include>/etc/fonts/fonts.conf</include><dir>%s</dir><cachedir>%s</cachedir></fontconfig>' "${FONT_DIRECTORY:-$PWD/game}" "$PWD/draft/fontcache" > "$FONTCONFIG_FILE"
cat design/draw.cjs design/combat-renders.cjs | node - "$@"
if [ "${1:-}" != "--draft" ]; then node design/combat-review.cjs; fi
