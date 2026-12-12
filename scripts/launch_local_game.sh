#!/usr/bin/env bash
set -euo pipefail
if pgrep -x dota2 >/dev/null; then
    printf 'Dota 2 is already running. Close it normally, or run dota_launch_custom_game open_gladiators dota in its console.\n' >&2
    exit 1
fi
dota=${DOTA_GAME_DIR:-"$HOME/.local/share/Steam/steamapps/common/dota 2 beta/game"}
test -f "$dota/dota_addons/open_gladiators/scripts/vscripts/og_native_probe.lua" || { printf 'Install the test addon first.\n' >&2; exit 1; }
command -v steam >/dev/null
steam -applaunch 570 -insecure -dev -console -condebug -novid -windowed -w 1280 -h 720 +dota_launch_custom_game open_gladiators dota
printf 'Launch requested; verify [OG-NATIVE] in %s/dota/console.log.\n' "$dota"
