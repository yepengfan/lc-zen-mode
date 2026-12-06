#!/usr/bin/env bash
set -euo pipefail

: "${GITHUB_REPOSITORY_OWNER_ID:?GitHub did not provide the repository owner ID}"
environment="repos/$GITHUB_REPOSITORY/environments/production"
if ! gh api "$environment" 2>/dev/null | jq -e '
  .name == "production" and .can_admins_bypass == false and
  .deployment_branch_policy.custom_branch_policies == true and
  .deployment_branch_policy.protected_branches == false and
  [.protection_rules[] | select(.type == "required_reviewers") | .reviewers[] |
    [.type, (.reviewer.id | tostring)]] == [["User", env.GITHUB_REPOSITORY_OWNER_ID]]
' > /dev/null; then
  echo 'Could not verify that production requires the repository owner and disables administrator bypass.' >&2
  exit 1
fi
if ! gh api "$environment/deployment-branch-policies" 2>/dev/null | jq -e '
  .total_count == 1 and [.branch_policies[] | [.type, .name]] == [["branch", "main"]]
' > /dev/null; then
  echo 'Could not verify that production allows only the main branch.' >&2
  exit 1
fi

echo 'Verified production requires repository-owner approval, allows only main, and disallows administrator bypass.'
