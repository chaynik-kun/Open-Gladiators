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
export WINEPREFIX="$TOOLS/wine-prefix" WINEDLLOVERRIDES='winemenubuilder.exe=d;dxgi,d3d11,d3d9=n,b'
mkdir -p "$ROOT/logs/linux-compiler" "$TOOLS/tmp" "$WINEPREFIX/drive_c/windows/system32"
for DLL in dxgi d3d11 d3d9; do
  cp --remove-destination "$TOOLS/proton-official/files/lib/wine/dxvk/x86_64-windows/$DLL.dll" "$WINEPREFIX/drive_c/windows/system32/$DLL.dll"
done
to_windows() { printf 'Z:%s' "${1//\//\\}"; }
SANDBOX=(bwrap --die-with-parent --unshare-net --ro-bind / / --bind "$TOOLS" "$TOOLS" --bind "$ROOT/logs/linux-compiler" "$ROOT/logs/linux-compiler" --dev /dev --dev-bind /dev/dri /dev/dri --proc /proc --tmpfs /tmp --chdir "$WORKSPACE")
if [[ "$INPUT" == *.vmap ]] && LC_ALL=C head -c 80 "$INPUT" | grep -aq 'encoding keyvalues2'; then
  CONVERTED="$(mktemp "$TOOLS/tmp/map-XXXXXXXX.vmap")"
  trap 'rm -f "$CONVERTED"' EXIT
  "${SANDBOX[@]}" "$WINE" "$WORKSPACE/game/bin/win64/dmxconvert.exe" -allowdebug -i "$(to_windows "$INPUT")" -o "$(to_windows "$CONVERTED")" -oe binary -of vmap
  [[ -s "$CONVERTED" ]]
  mv "$CONVERTED" "$INPUT"
  trap - EXIT
fi
exec "${SANDBOX[@]}" "$WINE" "$COMPILER" -game "$(to_windows "$WORKSPACE/game/dota")" -i "$(to_windows "$INPUT")" "$@"
