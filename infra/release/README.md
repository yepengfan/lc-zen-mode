# LC Zen Mode release infrastructure

This Terraform root owns the dedicated Google Cloud release project, its private Terraform state bucket and its Chrome Web Store release identity. Use a new, globally unique `project_id`. Leave the former `DELETE_REQUESTED` project alone. Keep one state lineage for this root from first apply through migration.

The dedicated pool's only provider matches the [manual release workflow in PR #8](https://github.com/yepengfan/lc-zen-mode/pull/8). It checks the numeric owner and repository IDs, `refs/heads/main`, `workflow_dispatch`, the exact `release.yml` workflow ref and the `production` environment. The only release IAM grant is `roles/iam.workloadIdentityUser` on the release service account for the exact repository subject in that pool. Keep the pool dedicated to this provider because IAM principals are scoped to the pool. The release service account uses short-lived credentials and gets Chrome access through the publisher dashboard.

## Prepare the bootstrap identity and state

- Use a separate, owner-approved administrative identity with short-lived Application Default Credentials, such as `gcloud auth application-default login` as the designated operator. This identity needs project creation rights at the selected organization or folder (`roles/resourcemanager.projectCreator`) or the ability to create a project without a parent if your account permits it. It needs `roles/billing.user` on the selected billing account and permission to associate the new project with billing.
- The operator needs permission to manage services, the workload identity pool/provider, the release service account and its IAM policy, and to create the state bucket and set its initial IAM policy. Confirm how the project creator gets these permissions in the chosen hierarchy. Use the same approved human Google identity for initial setup and Terraform backend access.
- Set `bootstrap_project_id` to the existing billing-enabled foundation quota project. The operator needs `serviceusage.services.use` there. Cloud Resource Manager, Cloud Billing, Service Usage, IAM and Cloud Storage are needed for Terraform calls. Set the same ADC quota project if your local ADC requires it. The foundation project supplies quota only.
- The release project uses Google's default network behavior so Terraform can provision it without enabling Compute Engine to remove the default network. Google may create a default network. The root provisions no compute workloads and requests no Cloud Build, Cloud Run or Compute Engine API enablement. Verify the live default APIs and service agents before writing any remote state. [Google provider project behavior](https://registry.terraform.io/providers/hashicorp/google/7.24.0/docs/resources/google_project)

## Plan the first rollout with local state

Use Terraform 1.14 or later and the default workspace in a private checkout on encrypted storage. Work from `infra/release`. Set `umask 077` before creating private input, plan, and state files. Keep credentials in ADC and the following values in ignored `release.tfvars`.

```hcl
# release.tfvars
project_id           = "replace-with-fresh-project-id"
bootstrap_project_id = "existing-quota-project-id"
billing_account      = "000000-000000-000000"
github_owner_id      = "12345678"
github_repository_id = "87654321"
state_operator_email = "operator@example.com"
# state_bucket_location = "AUSTRALIA-SOUTHEAST1"
# project_parent     = "organizations/123456789"
```

Get the owner and repository IDs from the GitHub repository API and confirm they match `RELEASE_OWNER_ID` and `RELEASE_REPOSITORY_ID` from PR #8's setup. `project_parent` also accepts `folders/NUMBER`. Omit it only when intentionally creating without a parent and the bootstrap identity can do so.

On the first run only, write this ignored `backend_override.tf` file so Terraform can plan before the bucket exists.

```hcl
terraform {
  backend "local" {}
}
```

```sh
terraform init -input=false -lockfile=readonly
terraform plan -input=false -var-file=release.tfvars -out=release.tfplan
```

Have the owner review and explicitly approve the infrastructure change before the operator applies the saved plan. For a fresh rollout, expect 13 creates and no changes or deletes. Check the project, billing, bucket location, authoritative bucket IAM, release provider condition and service account grant. The first apply records the project, state bucket and release identity together in `terraform.tfstate`. Keep that file and any backups private. If an apply stops partway, check live resources and the same local state before replanning. Import a confirmed resource into that state only if Terraform created it and failed to record it.

## Verify access and migrate the same state

Before migration, verify the expected project parent and review the effective allow and deny policies for the project, any parents, and the new bucket. Compare enabled APIs and service agents with the plan. Check for project-wide Storage permissions, inherited basic roles and convenience grants, and confirm there are no unexpected readers or writers. Resolve drift or have the owner reconsider the isolation before writing remote state. A plan cannot show service-agent grants that Google adds after project creation. [Google service agents](https://cloud.google.com/iam/docs/service-agents), [Cloud Storage IAM inheritance](https://cloud.google.com/storage/docs/access-control/iam)

The bucket policy grants the approved human operator `roles/storage.objectUser` for object list, read, create and delete, including state and locks, and `roles/storage.legacyBucketOwner` for bucket configuration and IAM readback. The policy replaces default bucket grants. Foundation deployment identities and unrelated builders receive no grant, and the Chrome publisher service account only has its dedicated OIDC impersonation binding. Confirm that none gets object access through project or parent IAM. The operator should confirm the expected object permissions with the bucket's effective permissions before migration.

Pause other Terraform operations. Choose an unused prefix and confirm it has no state or lock objects, including prior object generations. Record the bucket from `terraform output -raw release_state_bucket`. Pull a private backup while the local backend is still active, and confirm it contains all expected resources.

```sh
terraform state pull > release-pre-migration.tfstate
```

Remove the local backend override and supply the new bucket in an ignored `release.tfbackend` file.

```hcl
bucket = "replace-with-new-release-state-bucket"
prefix = "lc-zen-mode/chrome-release"
```

Run the migration interactively and confirm the expected source and empty destination. Pull the remote state and compare the lineage, resources and outputs with the local backup. Use the same Terraform version for both pulls.

```sh
terraform init -migrate-state -backend-config=release.tfbackend
terraform state pull > release-remote-verified.tfstate
jq -e -s 'length == 2 and .[0].lineage == .[1].lineage and .[0].resources == .[1].resources and .[0].outputs == .[1].outputs' \
  release-pre-migration.tfstate release-remote-verified.tfstate
terraform plan -input=false -var-file=release.tfvars -detailed-exitcode
```

Expect the final plan to acquire and release the backend lock and report no changes. Keep a protected backup outside the checkout and remove working copies of the local state and plan after verifying the migration. Subsequent checkouts use the GCS backend. If copying or verification fails, preserve both copies and establish which lineage and serial are authoritative before retrying. Use the confirmed GCS object generation for any owner-approved recovery, with other operations paused. [Terraform GCS backend](https://developer.hashicorp.com/terraform/language/backend/gcs)

## Connect the release workflow after state migration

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

The test runs a plan with a mocked Google provider. Check live billing access and project permissions before first apply, and verify live bucket access before migration. The mock cannot verify OIDC token exchange or Chrome publisher access.
