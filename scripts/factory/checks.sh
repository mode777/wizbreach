#!/usr/bin/env bash
set -euo pipefail

# Project-specific deterministic checks for the factory.
#
# The PR gate runs this script, and the Builder is instructed to run it too.
# Replace or extend the commands below with your project's own tests, lint,
# and typecheck commands. Keep it non-interactive and safe to rerun.
#
# Agents cannot edit this file (see check_scope.py), so only humans change it.
# See docs/factory-hooks.md for the factory hook contract.

status=0

run() {
  echo "\$ $*"
  if ! "$@"; then
    status=1
  fi
}

# Auto-detect common npm scripts when a package.json is present.
if [[ -f package.json ]] && command -v node >/dev/null 2>&1; then
  has_script() {
    node -e 'const p = require("./package.json"); process.exit(p.scripts && p.scripts[process.argv[1]] ? 0 : 1)' "$1"
  }
  if has_script test; then
    run npm test
  fi
  if has_script lint; then
    run npm run lint
  fi
fi

# Project-specific checks: verify the WIZBREACH reference rules engine and
# all five 3-star walkthroughs. Requires only Python 3.10+ (stdlib).
if [[ -f tools/verify.py ]]; then
  run python3 tools/verify.py
fi

exit "$status"
