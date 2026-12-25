#!/usr/bin/env bash
# Optional local rehearsal board. Foreground only, never the system service.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
base="$PWD/private/local-agents/paperclip"
bin="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin"
test -x "$bin/node" || bin="$(dirname "$(command -v node)")"
test -f "$base/state/instances/default/config.json"
test -x "$base/node_modules/.bin/paperclipai"
exec env -i HOME="$base/home" USER="$(id -un)" PATH="$bin:/usr/bin:/bin" \
  LANG=C.UTF-8 PAPERCLIP_HOME="$base/state" PORT=41719 \
  HEARTBEAT_SCHEDULER_ENABLED=false PAPERCLIP_TELEMETRY_DISABLED=1 \
  NO_BROWSER=1 BROWSER=/usr/bin/true "$base/node_modules/.bin/paperclipai" \
  run --bind loopback --data-dir "$base/state" --no-repair > "$base/home/pilot.log" 2>&1
