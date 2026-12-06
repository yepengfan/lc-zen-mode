# LC Zen Mode release infrastructure

This Terraform root creates a dedicated Google Cloud project, enables the release APIs, and grants a single GitHub workload permission to impersonate the Chrome Web Store service account. Use a new, globally unique `project_id`. Leave the former `DELETE_REQUESTED` project alone and start with an empty state prefix for the new project.

The dedicated pool's only provider matches the [manual release workflow in PR #8](https://github.com/yepengfan/lc-zen-mode/pull/8). It checks the numeric owner and repository IDs, `refs/heads/main`, `workflow_dispatch`, the exact `release.yml` workflow ref and the `production` environment. The only release IAM grant is `roles/iam.workloadIdentityUser` on the release service account for the exact repository subject in that pool. Keep the pool dedicated to this provider because IAM principals are scoped to the pool. The release service account uses short-lived credentials and gets Chrome access through the publisher dashboard.

## Prepare the bootstrap identity and state

- Use a separate, owner-approved administrative identity with short-lived Application Default Credentials, such as `gcloud auth application-default login` as the designated operator. This identity needs project creation rights at the selected organization or folder (`roles/resourcemanager.projectCreator`) or the ability to create a project without a parent if your account permits it. It needs `roles/billing.user` on the selected billing account and permission to associate the new project with billing.
- The bootstrap identity also needs permission on the new project to enable services, create and manage the service account and workload identity pool/provider, and update the service account IAM policy. Confirm how the project creator gets these permissions in the chosen hierarchy. Creating a project without the default network uses the Google provider's Compute API cleanup, which needs permission to delete the default network and its firewall rules. The provider leaves the Compute API enabled. [Google provider project behavior](https://registry.terraform.io/providers/hashicorp/google/7.24.0/docs/resources/google_project)
- Set `bootstrap_project_id` to an existing quota project with billing and the Cloud Resource Manager, Cloud Billing, Service Usage, IAM and Compute Engine APIs enabled for Terraform calls. The bootstrap identity needs `serviceusage.services.use` on the quota project. If your ADC requires a quota project, set it to that same project with `gcloud auth application-default set-quota-project`.
- Use an existing GCS state bucket outside the target project. Enable object versioning and uniform bucket-level access and grant state operators `roles/storage.objectAdmin` scoped to the bucket. Use a dedicated prefix such as `lc-zen-mode/chrome-release/<new-project-id>`. The backend uses state locking. The release service account does not need state access. [Terraform GCS backend](https://developer.hashicorp.com/terraform/language/backend/gcs)

## Plan and approve

Before planning, confirm that the billing account is denominated in AUD and that the Terraform quota project has the Cloud Billing Budget API (`billingbudgets.googleapis.com`) enabled. If you provision the quota project with the separate bootstrap root, check this API alongside the other prerequisites above. The release operator also needs `billing.accounts.get` and permission to create, read, update and delete budgets on the billing account, such as Billing Account Costs Manager. [Budget API setup](https://docs.cloud.google.com/billing/docs/how-to/budget-api-setup) and [Budget API permissions](https://docs.cloud.google.com/billing/docs/how-to/budget-api-access-control).

Use Terraform 1.14 or later and work from `infra/release`. Keep real project, billing, parent and bucket identifiers in private local input files. Keep credentials in ADC, and restrict access to Terraform state and saved plans because they can include private values. Use `release.tfvars` and `release.tfbackend`, which are ignored by Git. The values below are placeholders.

```hcl
# release.tfvars
project_id           = "replace-with-fresh-project-id"
bootstrap_project_id = "existing-quota-project-id"
billing_account      = "000000-000000-000000"
github_owner_id      = "12345678"
github_repository_id = "87654321"
# project_parent     = "organizations/123456789"
```

Get the owner and repository IDs from the GitHub repository API and confirm they match `RELEASE_OWNER_ID` and `RELEASE_REPOSITORY_ID` from PR #8's setup. `project_parent` also accepts `folders/NUMBER`. Omit it only when intentionally creating without a parent and the bootstrap identity can do so.

```hcl
# release.tfbackend
bucket = "existing-private-state-bucket"
prefix = "lc-zen-mode/chrome-release/replace-with-fresh-project-id"
```

```sh
terraform init -backend-config=release.tfbackend
terraform plan -input=false -var-file=release.tfvars -out=release.tfplan
```

Have the repository owner review the plan and explicitly approve the infrastructure change before the bootstrap operator applies the saved plan. For the initial rollout, expect only creates for the fresh project. Check the project ID, parent, billing account, provider condition and service-account IAM grant before approval. If an API is still propagating after initial project creation, generate a fresh plan using the same backend and have it reviewed before retrying.

The release project budget is part of the same apply. Its sole project filter uses the release project number, which becomes known when Terraform creates the project and links billing. For an existing release project, use its existing state and review the plan for the budget addition. Account-wide budget policy lives in `infra-foundation`.

## Check month-to-date release spend

The budget tracks actual calendar-month spend across all release-project services with all credits included. It emails the billing account's existing Billing Account Administrators and Billing Account Users when actual spend reaches 100% of AUD 0.50. Billing data may arrive after usage, and services continue to run regardless of the alert. [Cloud Billing budgets and alerts](https://docs.cloud.google.com/billing/docs/how-to/budgets).

1. In Google Cloud Console, open **Billing** for the release project's billing account and go to **Budgets & alerts**.
2. Find **LC Zen Mode release project monthly spend** and click its spend progress bar to open the report with the budget filters.
3. Confirm the report uses the current month's **Charge period**, with only the release project selected and all credits included. Read **Actual cost-to-date**. You can also set these filters directly under **Billing > Reports**. [View a budget in Billing Reports](https://docs.cloud.google.com/billing/docs/how-to/reports/budget-in-reports).

## Connect the release workflow after the approved apply

1. Open the existing publisher in the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole). Under **Account**, use `terraform output -raw cws_service_account` to replace the linked service account. Chrome supports one service account per publisher, and the link covers items owned by that publisher. [Chrome service account setup](https://developer.chrome.com/docs/webstore/service-accounts)
2. Update both secrets under **GitHub → Settings → Environments → production**. Set `CWS_WORKLOAD_IDENTITY_PROVIDER` from `terraform output -raw cws_workload_identity_provider`. Set `CWS_SERVICE_ACCOUNT` from `terraform output -raw cws_service_account`. Retain `CWS_PUBLISHER_ID` and `CWS_ITEM_ID` for the same publisher and item.
3. Confirm `production` still requires the repository owner as its sole reviewer, disallows administrator bypass, and allows only the `main` branch. Leave **Prevent self-review** off if the owner dispatches the release. Use the workflow and normal release approval in PR #8 when ready for a separate release.

## Verify locally without cloud credentials

Run this in a clean checkout without an initialized production backend.

```sh
terraform fmt -check -recursive
terraform init -backend=false -input=false
terraform validate
terraform test
```

The tests use mocked Google provider plans to verify the release identity, budget scope and alert settings, and rejection of a non-AUD billing account. A live plan is still needed to check the chosen backend, billing access, project permissions and organization policy. The mocks cannot verify email delivery, OIDC token exchange or Chrome publisher access.
