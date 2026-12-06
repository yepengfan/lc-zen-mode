# Bootstrap the Terraform backend

Use this root when there is no active Google Cloud project or state bucket. It creates a billing-enabled project without an organization or folder, enables the APIs used for state storage and release provisioning, and creates the GCS state bucket. The project and bucket are protected from Terraform destruction. The bucket enforces public access prevention, uniform bucket-level access and object versioning. It has no bucket retention lock so Terraform can delete its lock objects after an operation finishes.

## First-run identity and inputs

- Use an owner-approved Google user identity that can create a project **with No organization**. Check this choice in the Google Cloud project creation screen without submitting. Google can infer a parent from the account's domain when the API request omits it. The root checks project placement before enabling APIs or creating the bucket. [Google Cloud project creation](https://cloud.google.com/resource-manager/docs/creating-managing-projects)
- Have an open Cloud Billing account and `roles/billing.user` or equivalent permission to read it and associate the new project. The operator also needs permission in the new project to associate billing, enable services, and create and manage the bucket. A project creator typically has these resource permissions in a no-organization project. [Cloud Billing access control](https://cloud.google.com/billing/docs/how-to/billing-access)
- Set up Application Default Credentials for that same user with `gcloud auth application-default login --disable-quota-project`. Use a dedicated local CLI configuration. If you use a non-default config directory, point `GOOGLE_APPLICATION_CREDENTIALS` to the ADC file in that directory. Use a shell free of inherited credential or quota overrides from other projects. The Google provider starts with `user_project_override = false` so creating the first project and enabling its APIs can use the credential's initial quota context. A CLI login alone does not set up ADC. [ADC login](https://cloud.google.com/sdk/gcloud/reference/auth/application-default/login), [Google Cloud Terraform bootstrap pattern](https://firebase.google.com/docs/projects/terraform/get-started)
- Use Terraform 1.14 or later. Choose new globally unique project and bucket names, plus a storage location approved for Terraform state. Keep the inputs, ADC file, plan, backend configuration and any state copies private. Work from `infra/bootstrap` in a private checkout on encrypted storage with `umask 077`. The ignored local files below may contain sensitive values. Keep them out of Git and shared logs.

Create `bootstrap.tfvars` with private values in place of these placeholders.

```hcl
project_id            = "replace-with-fresh-bootstrap-id"
billing_account       = "000000-000000-000000"
state_bucket_name     = "replace-with-unique-state-bucket"
state_bucket_location = "US"
```

## Plan with local state

Use the default workspace and start without `backend_override.tf`. The first plan uses the local backend and needs neither an existing project for quota nor an existing state bucket in the Terraform configuration.

```sh
terraform init -input=false
terraform plan -input=false -var-file=bootstrap.tfvars -out=bootstrap.tfplan
```

Have the owner review the saved plan and explicitly approve the infrastructure change before anyone applies it. Expect only creates for the new project, its API enablement, and the state bucket. The project uses Google's default network behavior to avoid requiring the Compute API during project creation. This root creates no compute workloads. It enables Compute for the release root's default network cleanup, along with Cloud Billing, Cloud Resource Manager, IAM, Service Usage and Cloud Storage. The owner-approved first apply writes private local state. Keep the same checkout and state until migration is verified.

## Migrate bootstrap state to GCS

After the approved first apply, check that `terraform state list` includes the project, enabled APIs and bucket. Get the bucket with `terraform output -raw state_bucket` and the prefix with `terraform output -raw bootstrap_state_prefix`. The operator needs object read, list, create and delete permissions on the bucket for migration and state locking. If someone other than the bootstrap operator will manage state, authorize that identity separately with bucket-scoped `roles/storage.objectAdmin` or equivalent. The Chrome release service account needs no bucket access. Confirm the destination prefix has no live state or lock and has never been used before. [Terraform GCS backend](https://developer.hashicorp.com/terraform/language/backend/gcs)

With other Terraform operations paused and the local backend still active, take a private state backup and verify it contains all expected resources.

```sh
terraform state pull > bootstrap-pre-migration.tfstate
```

Then create the ignored `backend_override.tf` and `bootstrap.tfbackend` files below. The override replaces the bootstrap root's local backend. The partial config supplies the real bucket name locally.

```hcl
# backend_override.tf
terraform {
  backend "gcs" {}
}
```

```hcl
# bootstrap.tfbackend
bucket = "replace-with-unique-state-bucket"
prefix = "lc-zen-mode/bootstrap"
```

Run the migration interactively. Accept the copy only when Terraform identifies the expected source and empty destination. Compare the pulled remote state with the private backup. This check assumes the same Terraform version on both pulls.

```sh
terraform init -migrate-state -backend-config=bootstrap.tfbackend
terraform state pull > bootstrap-remote-verified.tfstate
jq -e -s 'length == 2 and .[0].lineage == .[1].lineage and .[0].resources == .[1].resources and .[0].outputs == .[1].outputs' \
  bootstrap-pre-migration.tfstate bootstrap-remote-verified.tfstate
```

Once verified, keep a protected recovery copy outside the checkout and remove working copies of the local state and plan. Always install the same private backend files before initializing a fresh checkout for the established bootstrap project. Keep using the default workspace. Initializing a fresh checkout without the override selects an empty local backend.

## Use the bootstrap project for releases

Set `infra/release`'s `bootstrap_project_id` from `terraform output -raw bootstrap_project_id`. Use the same state bucket and set the release prefix to `lc-zen-mode/chrome-release/<new-release-project-id>`. The release project must have a different ID. Give its Terraform operator `serviceusage.services.use` on the bootstrap project and access to the state bucket. Follow the [release infrastructure runbook](../release/README.md) for the separate plan and approval.

## Recover safely

- If the first apply stops partway through, keep the local state. Inspect the state and the new project's actual resources before generating a fresh plan. If a resource was created but was never recorded, verify its identity and import it into the same state before retrying. Leave any former deleted project alone.
- First-run API acceptance, quotas, parent selection, billing linkage and API propagation require live verification. If the initial credential is rejected for quota before the project exists, stop and verify the identity and its supported quota context. If the project exists, check that Service Usage is enabled and the caller has `serviceusage.services.use` before selecting the bootstrap project for ADC quota. Use the same state for the next reviewed plan.
- If migration fails or the verification differs, stop and compare the local backup and the expected GCS objects before another write. Keep both copies and establish which lineage and serial are authoritative. For remote state recovery, inspect the versioned GCS state object and recover the confirmed generation after owner approval with other writers paused. Never overwrite an existing prefix blindly or apply against empty state to recover ownership.

## Verify without credentials

From a clean checkout without `backend_override.tf`, run:

```sh
terraform fmt -check -recursive
terraform init -input=false
terraform validate
terraform test
```

The test plans with a mocked Google provider. This validates the desired resources and protections. Actual GCS migration and first-run Google API access require the approved live rollout.
