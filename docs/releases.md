# Manual releases

## One-time setup

1. In GitHub **Settings → Environments → production**, select `yepengfan` as the sole required reviewer, disable administrator bypass, and allow only the branch `main` under **Selected branches and tags**. Leave **Prevent self-review** off if `yepengfan` also dispatches releases. GitHub Actions checks that the environment exists and verifies its reviewer, bypass, and branch settings before packaging and again before publishing.
2. Create the Chrome Web Store listing in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) and record the publisher ID and the item's extension ID. Google requires the first package upload through the dashboard. Complete that separately when ready for the first release. The API updates an existing item. [Chrome Web Store API requirements](https://developer.chrome.com/docs/webstore/api)
3. Enable the Chrome Web Store API and IAM Service Account Credentials API in Google Cloud. Create a dedicated service account and enter its email under **Account** in the Chrome Web Store Developer Dashboard. That account can manage the publisher's items. [Google service account instructions](https://developer.chrome.com/docs/webstore/service-accounts)
4. Create a GitHub OIDC Workload Identity pool and provider using issuer `https://token.actions.githubusercontent.com` and mapping `google.subject=assertion.sub`. Apply the provider condition below, and grant `roles/iam.workloadIdentityUser` on the service account to `principal://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/subject/repo:yepengfan/lc-zen-mode:environment:production`. The workflow requests a short-lived token with the `https://www.googleapis.com/auth/chromewebstore` scope. [Google federation instructions](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines)

   ```cel
   assertion.repository_owner_id == '7143356' &&
   assertion.repository_id == '1485147540' &&
   assertion.ref == 'refs/heads/main' &&
   assertion.event_name == 'workflow_dispatch' &&
   assertion.workflow_ref == 'yepengfan/lc-zen-mode/.github/workflows/release.yml@refs/heads/main' &&
   assertion.sub == 'repo:yepengfan/lc-zen-mode:environment:production'
   ```

5. Add these variables to GitHub's `production` environment.

   | Variable | Value |
   | --- | --- |
   | `CWS_WORKLOAD_IDENTITY_PROVIDER` | `projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/providers/PROVIDER_ID` |
   | `CWS_SERVICE_ACCOUNT` | Email of the linked Google service account |
   | `CWS_PUBLISHER_ID` | Publisher ID from the Developer Dashboard |
   | `CWS_ITEM_ID` | The 32-character extension ID from the item dashboard |

## Release a version

1. Review and merge a PR that raises `manifest.json` and the npm package version above the previous release. The Chrome Web Store enforces increasing versions.
2. Open **Actions → Release LC Zen Mode → Run workflow**, select `main`, and enter the exact manifest version, for example `0.1.1`.
3. Confirm the commit and ZIP in the run summary. The preparation job runs browser tests against the extracted ZIP. `yepengfan` then approves the `production` deployment. The publishing job checks the SHA-256 of the same ZIP, attaches it to a GitHub release draft, uploads it to Chrome, and submits it for review. When Chrome accepts the submission, the job publishes the GitHub release and its `v<version>` tag.
4. Check review and rollout in the Developer Dashboard. GitHub can show the release while Chrome is still reviewing it. Chrome publishes `DEFAULT_PUBLISH` submissions once it approves them. [Chrome review process](https://developer.chrome.com/docs/webstore/review-process)

## Retry a failed release

Use **Re-run failed jobs** on the original run to keep its commit and ZIP. Check the Developer Dashboard and GitHub draft first. The workflow reuses a draft only when its commit and ZIP digest match. After a confirmed upload, it can resume submission, or finish GitHub publishing if Chrome already has that version under review or live. Keep that draft and its notes intact and avoid changing the listing while a release is in progress.

If the Store shows an unfinished or rejected submission, an upload has an unknown outcome, or a GitHub tag or asset conflicts, inspect the dashboard and run log before retrying. Allow an in-progress upload to settle. If Chrome rejects a repeat upload or the dashboard package changed outside the workflow, verify that the dashboard package came from the original ZIP before resuming. If you cannot establish that provenance or recover the original artifact, settle the previous submission and prepare a higher version. Reconcile unrelated GitHub tags or assets manually.
