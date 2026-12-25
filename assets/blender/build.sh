#!/bin/bash
# Rebuilds every model in assets/models and checks it against assets/README.md.
# Usage: build.sh [board specials bags menu kiln stall table patio]
set -euo pipefail
cd "$(dirname "$0")"
BLENDER="${BLENDER:-$HOME/.local/bin/blender-local}"
mkdir -p ../models
export PYTHONDONTWRITEBYTECODE=1
for script in "${@:-board specials bags menu kiln stall table patio}"; do
  for name in $script; do
    echo "== $name"
    "$BLENDER" --background --python-exit-code 1 --python "$name.py" > /tmp/biscuit-build.log 2>&1 || { tail -30 /tmp/biscuit-build.log; exit 1; }
    grep EXPORT /tmp/biscuit-build.log
  done
done
rm -f /tmp/biscuit-build.log
python3 verify.py
