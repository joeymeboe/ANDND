#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
mkdir -p draft/minis draft/fontcache
export FONTCONFIG_FILE=$(mktemp "$PWD/draft/fonts.XXXXXXXX")
trap 'unlink "$FONTCONFIG_FILE"' EXIT
fonts="${FONT_DIRECTORY:-$PWD/game}"
printf '<fontconfig><include>/etc/fonts/fonts.conf</include><dir>%s</dir><cachedir>%s</cachedir></fontconfig>' "$fonts" "$PWD/draft/fontcache" > "$FONTCONFIG_FILE"
cat design/draw.cjs design/export.cjs | node - "$@"
