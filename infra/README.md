# LC Zen Mode release architecture

The manual release workflow and release Terraform root are on `main`. The bootstrap root adds a Terraform-managed quota project and state bucket for a first-time deployment. See the [bootstrap runbook](bootstrap/README.md), [release infrastructure runbook](release/README.md), and [manual release instructions](../docs/releases.md).

## C1 - System context

```mermaid
flowchart TB
    owner([Repository owner])
    system["LC Zen Mode release automation<br/>Provisions identity and publishes<br/>approved extension releases"]
    github["GitHub<br/>Actions, OIDC and Releases"]
    cloud["Google Cloud<br/>Projects, IAM and Cloud Storage"]
    store["Chrome Web Store<br/>Publisher dashboard and API"]

    owner -->|Approves provisioning<br/>Dispatches and approves releases| system
    system -->|Runs workflows<br/>Publishes releases and tags| github
    system -->|Provisions infrastructure<br/>Obtains scoped credentials| cloud
    system -->|Uploads extensions<br/>Submits them for review| store
```

## C2 - Containers

```mermaid
---
config:
  flowchart:
    nodeSpacing: 24
    rankSpacing: 38
    padding: 10
---
flowchart TB
    owner([Repository owner])

    subgraph system[LC Zen Mode release automation]
        direction TB
        tf["Terraform CLI<br/>Bootstrap and<br/>release roots"]
        prepare["GitHub Actions Prepare<br/>Packages and tests ZIP"]
        publish["GitHub Actions Publish<br/>Protected production job"]
        prepare -->|Tested ZIP and SHA-256| publish
    end

    subgraph cloud[Google Cloud]
        state[("Private GCS bucket<br/>Separate state prefixes")]
        identity["Release project<br/>Federation and<br/>service account"]
    end

    github["GitHub platform<br/>OIDC and Releases"]
    store["Chrome Web Store API<br/>Existing item"]

    owner -->|Approves provisioning| tf
    owner -->|Dispatches on main| prepare
    owner -->|Approves production job| publish
    tf -->|Creates bucket<br/>Stores state| state
    tf -->|Provisions identity| identity
    publish -->|Gets OIDC token<br/>Publishes release and tag| github
    publish -->|Exchanges OIDC token<br/>for scoped access token| identity
    publish -->|Uploads ZIP<br/>Submits for review| store
```

Terraform starts with local bootstrap state and migrates it to GCS after the bucket is created. The publishing job reads its connection settings from the protected GitHub environment and has no access to Terraform state. The owner links the release service account in the Chrome Web Store Publisher Dashboard before using the workflow.
