#!/bin/bash
# Rebuilds every model in assets/models and checks it against assets/README.md.
# Usage: build.sh [board specials bags menu kiln stall table still_life patio]
set -euo pipefail
cd "$(dirname "$0")"
BLENDER="${BLENDER:-$HOME/.local/bin/blender-local}"
mkdir -p ../models
export PYTHONDONTWRITEBYTECODE=1
for script in "${@:-board specials bags menu kiln stall table still_life patio}"; do
  for name in $script; do
    echo "== $name"
    "$BLENDER" --background --python-exit-code 1 --python "$name.py" > /tmp/bescuit-build.log 2>&1 || { tail -30 /tmp/bescuit-build.log; exit 1; }
    grep EXPORT /tmp/bescuit-build.log
  done
done
rm -f /tmp/bescuit-build.log
python3 verify.py
