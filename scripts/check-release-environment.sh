#!/usr/bin/env bash
set -euo pipefail

environment="repos/$GITHUB_REPOSITORY/environments/production"
gh api "$environment" | jq -e '
  .name == "production" and .can_admins_bypass == false and
  .deployment_branch_policy.custom_branch_policies == true and
  .deployment_branch_policy.protected_branches == false and
  [.protection_rules[] | select(.type == "required_reviewers") | .reviewers[] |
    [.type, .reviewer.login]] == [["User", "yepengfan"]]
' > /dev/null
gh api "$environment/deployment-branch-policies" | jq -e '
  .total_count == 1 and [.branch_policies[] | [.type, .name]] == [["branch", "main"]]
' > /dev/null

echo 'Verified production requires yepengfan approval, allows only main, and disallows administrator bypass.'
