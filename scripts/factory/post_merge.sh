#!/usr/bin/env bash
set -euo pipefail

# Project-specific post-merge actions for auto-merged factory PRs.
# See docs/factory-hooks.md for the factory hook contract.
#
# Events created by GITHUB_TOKEN merges do not trigger new push workflows,
# so dispatch the GitHub Pages deployment explicitly after factory auto-merges.
pr="${1:-unknown}"
if [[ -f ".github/workflows/pages.yml" ]]; then
  gh workflow run pages.yml --repo "$GITHUB_REPOSITORY" --ref main
  echo "Dispatched GitHub Pages deployment (pages.yml) after PR #${pr}."
else
  echo "No .github/workflows/pages.yml found; skipping deploy for PR #${pr}."
fi
