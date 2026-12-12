#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLS="$ROOT/tools/linux-compiler"
WORKSPACE="$TOOLS/windows-dota"
COMPILER="$WORKSPACE/game/bin/win64/resourcecompiler.exe"
WINE="$TOOLS/proton-official/files/bin/wine"
if [[ ! -f "$COMPILER" ]]; then
  printf '%s\n' "BLOCKED: official resourcecompiler.exe missing: $COMPILER" 'Workshop Tools depot 381450 requires a licensed Steam account; see reports/LINUX_TOOLCHAIN.md' >&2
  exit 3
fi
if [[ "${1:-}" == --help || $# == 0 ]]; then
  printf '%s\n' 'Usage: bash scripts/compile_resources_linux.sh <source-relative-to-isolated-workspace> [compiler flags]'
  exit 0
fi
INPUT="$(realpath -e "$WORKSPACE/$1")"
case "$INPUT" in "$WORKSPACE/content/"*) ;; *) printf '%s\n' 'Input must be inside the isolated workspace content directory' >&2; exit 2 ;; esac
shift
export HOME="$TOOLS/home" XDG_CONFIG_HOME="$TOOLS/config" XDG_DATA_HOME="$TOOLS/data" XDG_CACHE_HOME="$TOOLS/cache" TMPDIR="$TOOLS/tmp"
export WINEPREFIX="$TOOLS/wine-prefix" WINEDLLOVERRIDES='winemenubuilder.exe=d'
mkdir -p "$ROOT/logs/linux-compiler"
to_windows() { printf 'Z:%s' "${1//\//\\}"; }
exec bwrap --die-with-parent --unshare-net --ro-bind / / --bind "$TOOLS" "$TOOLS" --bind "$ROOT/logs/linux-compiler" "$ROOT/logs/linux-compiler" --dev /dev --proc /proc --tmpfs /tmp --chdir "$WORKSPACE" "$WINE" "$COMPILER" -game "$(to_windows "$WORKSPACE/game/dota")" -i "$(to_windows "$INPUT")" "$@"
