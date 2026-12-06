# Manual releases

## One-time setup

1. In GitHub **Settings → Secrets and variables → Actions → Variables**, set `RELEASE_REPOSITORY_ID` and `RELEASE_OWNER_ID` to the intended repository's numeric `id` and `owner.id` from GitHub's repository API. Preparation fails before checkout if either value is missing or differs from the run's identity.
2. In GitHub **Settings → Environments → production**, select the repository owner as the sole required reviewer, disable administrator bypass, and allow only the branch `main` under **Selected branches and tags**. Leave **Prevent self-review** off if the owner also dispatches releases. The workflow checks the reviewer's GitHub account ID, bypass setting, and branch policy before packaging and again before publishing.
3. Create the Chrome Web Store listing in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) and record the publisher ID and the item's extension ID. Google requires the first package upload through the dashboard. Complete that separately when ready for the first release. The API updates an existing item. [Chrome Web Store API requirements](https://developer.chrome.com/docs/webstore/api)
4. Use the [release Terraform runbook](../infra/release/README.md) to provision the dedicated project, required APIs, and release identity, then verify and migrate its Terraform state. Enter the resulting service account email under **Account** in the Chrome Web Store Developer Dashboard. That account can manage the publisher's items. [Google service account instructions](https://developer.chrome.com/docs/webstore/service-accounts)
5. Review the dedicated GitHub OIDC pool and provider in the Terraform plan. The issuer is `https://token.actions.githubusercontent.com` and the subject mapping is `google.subject=assertion.repository_id`. The only impersonation grant is `roles/iam.workloadIdentityUser` on the release service account for `principal://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/subject/REPOSITORY_ID`. The workflow requests a short-lived token with the `https://www.googleapis.com/auth/chromewebstore` scope. [Google federation instructions](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines)

   ```cel
   assertion.repository_owner_id == 'OWNER_ID' &&
   assertion.repository_id == 'REPOSITORY_ID' &&
   assertion.ref == 'refs/heads/main' &&
   assertion.event_name == 'workflow_dispatch' &&
   assertion.workflow_ref == 'OWNER/REPOSITORY/.github/workflows/release.yml@refs/heads/main' &&
   assertion.environment == 'production'
   ```

6. Add these secrets to GitHub's `production` environment so their values are masked in workflow logs.

   | Secret | Value |
   | --- | --- |
   | `CWS_WORKLOAD_IDENTITY_PROVIDER` | `projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/providers/PROVIDER_ID` |
   | `CWS_SERVICE_ACCOUNT` | Email of the linked Google service account |
   | `CWS_PUBLISHER_ID` | Publisher ID from the Developer Dashboard |
   | `CWS_ITEM_ID` | The 32-character extension ID from the item dashboard |

## Verify the store connection

1. Open **Actions → Release LC Zen Mode → Run workflow** on `main`, select `verify`, and leave the version blank.
2. Review and approve the verification job through the `production` environment. It exchanges GitHub OIDC for a read-only Chrome Web Store token and calls [`fetchStatus`](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/fetchStatus) for the configured item. The prepare and publish jobs are skipped.
3. Check that the verification job reports read-only access to the configured item. On an error, check the environment secret names above and the service account linkage in the Chrome publisher dashboard.

## Release a version

1. Review and merge a PR that raises `manifest.json` and the npm package version above the previous release. The Chrome Web Store enforces increasing versions.
2. Open **Actions → Release LC Zen Mode → Run workflow**, select `main` and `publish`, and enter the exact manifest version, for example `0.1.1`.
3. Confirm the commit and ZIP in the run summary. The preparation job runs browser tests against the extracted ZIP. The repository owner then approves the `production` deployment. The publishing job checks the SHA-256 of the same ZIP, attaches it to a GitHub release draft, uploads it to Chrome, and submits it for review. When Chrome accepts the submission, the job publishes the GitHub release and its `v<version>` tag.
4. Check review and rollout in the Developer Dashboard. GitHub can show the release while Chrome is still reviewing it. Chrome publishes `DEFAULT_PUBLISH` submissions once it approves them. [Chrome review process](https://developer.chrome.com/docs/webstore/review-process)

## Retry a failed release

Use **Re-run failed jobs** on the original run to keep its commit and ZIP. Check the Developer Dashboard and GitHub draft first. The workflow reuses a draft only when its commit and ZIP digest match. After a confirmed upload, it can resume submission, or finish GitHub publishing if Chrome already has that version under review or live. Keep that draft and its notes intact and avoid changing the listing while a release is in progress.

If the Store shows an unfinished or rejected submission, an upload has an unknown outcome, or a GitHub tag or asset conflicts, inspect the dashboard and run log before retrying. Allow an in-progress upload to settle. If Chrome rejects a repeat upload or the dashboard package changed outside the workflow, verify that the dashboard package came from the original ZIP before resuming. If you cannot establish that provenance or recover the original artifact, settle the previous submission and prepare a higher version. Reconcile unrelated GitHub tags or assets manually.
