#!/usr/bin/env bash
set -euo pipefail

main_sha="$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq .object.sha)"
if [[ "$main_sha" != "$GITHUB_SHA" ]]; then
  echo 'Main advanced beyond the validated commit. This run cannot start or resume publishing.' >&2
  exit 1
fi
