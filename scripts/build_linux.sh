#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
command -v npm >/dev/null
command -v luac5.1 >/dev/null
npm --prefix "$root/addon" run build
npm --prefix "$root/addon" test
python3 -m unittest discover -s "$root/scripts/tests" -v
