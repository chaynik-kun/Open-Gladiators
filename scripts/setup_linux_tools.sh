#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLS="$ROOT/tools/linux-compiler"
STEAM_ROOT="${OG_STEAM_ROOT:-/home/chaynik/.local/share/Steam}"
PROTON="${OG_PROTON_ROOT:-$TOOLS/proton-official}"
mkdir -p "$TOOLS"/{home,config,data,cache,tmp,compatdata,windows-dota} "$ROOT/logs/linux-compiler"
export HOME="$TOOLS/home"
export XDG_CONFIG_HOME="$TOOLS/config"
export XDG_DATA_HOME="$TOOLS/data"
export XDG_CACHE_HOME="$TOOLS/cache"
export TMPDIR="$TOOLS/tmp"
unset STEAM_COMPAT_DATA_PATH WINEPREFIX STEAM_COMPAT_CLIENT_INSTALL_PATH
sandbox=(bwrap --die-with-parent --ro-bind / / --bind "$TOOLS" "$TOOLS" --bind "$ROOT/logs/linux-compiler" "$ROOT/logs/linux-compiler" --dev /dev --proc /proc --tmpfs /tmp --chdir "$TOOLS")
case "${1:-help}" in
  wine-version)
    "${sandbox[@]}" "$PROTON/files/bin/wine" --version
    ;;
  proton-smoke)
    export STEAM_COMPAT_DATA_PATH="$TOOLS/compatdata"
    export STEAM_COMPAT_CLIENT_INSTALL_PATH="$STEAM_ROOT"
    export LD_LIBRARY_PATH="$STEAM_ROOT/linux64${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
    export STEAM_COMPAT_APP_ID=0 SteamAppId=0 SteamGameId=0
    export PROTON_LOG=1 PROTON_LOG_DIR="$ROOT/logs/linux-compiler"
    export WINEDLLOVERRIDES='winemenubuilder.exe=d'
    "${sandbox[@]}" --unshare-net "$PROTON/proton" run cmd.exe /c echo OPEN_GLADIATORS_PROTON_OK
    ;;
  wine-smoke)
    export WINEPREFIX="$TOOLS/wine-prefix"
    export WINEDLLOVERRIDES='winemenubuilder.exe=d'
    export WINEDEBUG=-all
    "${sandbox[@]}" --unshare-net "$PROTON/files/bin/wine" cmd.exe /c echo OPEN_GLADIATORS_WINE_OK
    ;;
  app-info)
    "${sandbox[@]}" "$TOOLS/steamcmd/steamcmd.sh" +login anonymous +app_info_update 1 +app_info_print 313250 +app_info_print 570 +quit
    ;;
  acquire-anonymous)
    "${sandbox[@]}" "$TOOLS/steamcmd/steamcmd.sh" +@sSteamCmdForcePlatformType windows +force_install_dir "$TOOLS/windows-dota" +login anonymous +app_update 570 validate +quit
    ;;
  depot-anonymous)
    case "${2:-373303}" in 373301|373303|381450) ;; *) exit 2 ;; esac
    "${sandbox[@]}" "$TOOLS/steamcmd/steamcmd.sh" +login anonymous +download_depot 570 "${2:-373303}" +quit
    ;;
  *)
    printf '%s\n' 'Usage: bash scripts/setup_linux_tools.sh {wine-version|wine-smoke|proton-smoke|app-info|acquire-anonymous|depot-anonymous [373301|373303|381450]}'
    ;;
esac
