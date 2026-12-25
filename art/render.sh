#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
if ! command -v blender >/dev/null; then
    BLENDER=${BLENDER:-"$HOME/.local/share/Steam/steamapps/common/Blender/blender"}
fi
exec "${BLENDER:-blender}" -noaudio -b --factory-startup --python-exit-code 1 -P art/photograph.py -- "$@"
