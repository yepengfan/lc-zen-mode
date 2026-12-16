# LC Zen Mode releases

## One-time setup

1. In GitHub **Settings → Secrets and variables → Actions → Variables**, set `RELEASE_REPOSITORY_ID` and `RELEASE_OWNER_ID` to the intended repository's numeric `id` and `owner.id` from GitHub's repository API. Release and verification jobs only run when both values match the run's identity.
2. In GitHub **Settings → Environments → production**, select the repository owner as the sole required reviewer, disable administrator bypass, and allow only the branch `main` under **Selected branches and tags**. Leave **Prevent self-review** off so the owner can approve after merging a release PR or dispatching verification. The workflow checks the reviewer's GitHub account ID, bypass setting, and branch policy before packaging and again before publishing.
3. Create the Chrome Web Store listing in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) and record the publisher ID and the item's extension ID. Google requires the first package upload through the dashboard. Complete that separately when ready for the first release. The API updates an existing item. [Chrome Web Store API requirements](https://developer.chrome.com/docs/webstore/api)
4. Use the [release Terraform runbook](../infra/release/README.md) to provision the dedicated project, required APIs, and release identity, then verify and migrate its Terraform state. Enter the resulting service account email under **Account** in the Chrome Web Store Developer Dashboard. That account can manage the publisher's items. [Google service account instructions](https://developer.chrome.com/docs/webstore/service-accounts)
5. Review the dedicated GitHub OIDC pool and provider in the Terraform plan. The issuer is `https://token.actions.githubusercontent.com` and the subject mapping is `google.subject=assertion.repository_id`. The only impersonation grant is `roles/iam.workloadIdentityUser` on the release service account for `principal://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/subject/REPOSITORY_ID`. The workflow requests a short-lived token with the `https://www.googleapis.com/auth/chromewebstore` scope. [Google federation instructions](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines)

   ```cel
   assertion.repository_owner_id == 'OWNER_ID' &&
   assertion.repository_id == 'REPOSITORY_ID' &&
   assertion.ref == 'refs/heads/main' &&
   (assertion.event_name == 'workflow_dispatch' || assertion.event_name == 'workflow_run') &&
   assertion.workflow_ref == 'OWNER/REPOSITORY/.github/workflows/release.yml@refs/heads/main' &&
   assertion.environment == 'production'
   ```

   A provider configured for manual releases accepts `workflow_dispatch` only. Before approving the first automatic release, have the infrastructure owner review and apply the [provider event-condition update](../infra/release/main.tf). Expect a single in-place change to the provider's condition. Keep the same numeric IDs, branch, workflow path, environment, service account, and IAM binding. GitHub issues `event_name=workflow_run` for the release workflow even though the source CI event was `push`. [GitHub OIDC claims](https://docs.github.com/en/actions/reference/security/oidc)

6. Add these secrets to GitHub's `production` environment so their values are masked in workflow logs.

   | Secret | Value |
   | --- | --- |
   | `CWS_WORKLOAD_IDENTITY_PROVIDER` | `projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/providers/PROVIDER_ID` |
   | `CWS_SERVICE_ACCOUNT` | Email of the linked Google service account |
   | `CWS_PUBLISHER_ID` | Publisher ID from the Developer Dashboard |
   | `CWS_ITEM_ID` | The 32-character extension ID from the item dashboard |

## Verify the store connection

1. Open **Actions → Release LC Zen Mode → Run workflow** on `main`.
2. Review and approve the verification job through the `production` environment. It exchanges GitHub OIDC for a read-only Chrome Web Store token and calls [`fetchStatus`](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/fetchStatus) for the configured item. The prepare and publish jobs are skipped.
3. Check that the verification job reports read-only access to the configured item. On an error, check the environment secret names above and the service account linkage in the Chrome publisher dashboard.

## Release a version

1. Review and merge a PR that raises the Chrome version in `manifest.json`, `package.json`, and `package-lock.json`. Use a merge commit or squash merge so the version increases relative to the new main tip's first parent.
2. After **validate** passes on the push to `main`, **Release LC Zen Mode** checks the version and packages it automatically. Preparation runs browser tests against the extracted ZIP. Unchanged versions and versions already tagged or superseded do not prompt for approval.
3. Confirm the source commit, validated main commit, ZIP and SHA-256 in the run summary, then approve the `production` deployment. Keep main at the validated commit until publishing finishes. The publishing job checks the main tip and the SHA-256 of the tested ZIP, attaches that ZIP to a GitHub release draft, uploads it to Chrome, and submits it for review. When Chrome accepts the submission, the job publishes the GitHub release and its `v<version>` tag.
4. Check review and rollout in the Developer Dashboard. GitHub can show the release while Chrome is still reviewing it. Chrome publishes `DEFAULT_PUBLISH` submissions once it approves them. [Chrome review process](https://developer.chrome.com/docs/webstore/review-process)

On the merge that first adds the automation, the successful main CI run can prepare 0.1.4 using its original source commit, `6740c555eb5343456823b6167480aac1a1e6bda9`. The workflow verifies [that commit's successful CI run](https://github.com/yepengfan/lc-zen-mode/actions/runs/49925133709) and requires the new main package to match the original ZIP byte for byte before testing it and requesting approval. The GitHub release tag points to the original source commit.

## Retry a failed release

If source CI fails, use **Re-run failed jobs** on that validate run. Only its first successful attempt initiates release preparation. If preparation or publishing fails, use **Re-run failed jobs** on the original release run while main still matches the validated commit. This preserves the successful preparation job and its ZIP when only publishing failed. Check the Developer Dashboard and GitHub draft first. The workflow reuses a draft only when its commit and ZIP digest match. After a confirmed upload, it can resume submission or finish GitHub publishing if Chrome already has that version under review or live. Keep that draft and its notes intact and avoid changing the listing while a release is in progress.

If main advances, cancel a stale approval in GitHub. If the Store shows an unfinished or rejected submission, an upload has an unknown outcome, or a GitHub tag or asset conflicts, inspect the dashboard and run log before retrying. Allow an in-progress upload to settle. If Chrome rejects a repeat upload or the dashboard package changed outside the workflow, verify that the dashboard package came from the original ZIP before resuming. If the commit is stale, the artifact expired, or the package provenance cannot be established, settle the previous submission and prepare a higher version. Reconcile unrelated GitHub tags or assets manually.
