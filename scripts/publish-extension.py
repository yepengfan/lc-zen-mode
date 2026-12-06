import hashlib
import json
import os
import re
import sys
import time
from itertools import count
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
from zipfile import ZipFile


UPLOAD_CONFIRMED = "\n\n<!-- Chrome Web Store upload confirmed -->"
ACCEPTED_STATES = {"PENDING_REVIEW", "PUBLISHED"}


def api(url, token, *, operation, method="GET", data=None, content_type="application/json"):
    if data is not None and content_type == "application/json":
        data = json.dumps(data).encode()
    request = Request(url, method=method, data=data, headers={
        "Authorization": f"Bearer {token}",
        "Content-Type": content_type,
        "User-Agent": "lc-zen-mode-release",
    })
    try:
        with urlopen(request, timeout=60) as response:
            return json.load(response)
    except HTTPError as error:
        error.close()
        raise RuntimeError(f"{operation} returned HTTP {error.code}") from None
    except (URLError, TimeoutError):
        raise RuntimeError(f"{operation} could not reach the API") from None
    except ValueError:
        raise RuntimeError(f"{operation} returned an invalid response") from None


def publish(zip_path):
    with ZipFile(zip_path) as archive:
        version = json.loads(archive.read("manifest.json"))["version"]
    tag = f"v{version}"
    full_ref = f"refs/tags/{tag}"
    sha = os.environ["GITHUB_SHA"]
    repository = os.environ["GITHUB_REPOSITORY"]
    gh_token = os.environ["GH_TOKEN"]
    cws_token = os.environ["CWS_TOKEN"]
    publisher_id = os.environ["CWS_PUBLISHER_ID"]
    item_id = os.environ["CWS_ITEM_ID"]
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", publisher_id) or not re.fullmatch(r"[a-p]{32}", item_id):
        raise ValueError("Set CWS_PUBLISHER_ID and CWS_ITEM_ID in the production environment.")

    package = zip_path.read_bytes()
    digest = f"sha256:{hashlib.sha256(package).hexdigest()}"
    body = f"Source commit `{sha}`\n\n`{zip_path.name}` `{digest}`"
    github = f"https://api.github.com/repos/{repository}"
    store = "https://chromewebstore.googleapis.com"
    item = f"v2/publishers/{publisher_id}/items/{item_id}"
    title = f"LC Zen Mode {tag}"

    def gh(path, *, method="GET", data=None):
        resource = path.split("/", 1)[0].split("?", 1)[0]
        return api(f"{github}/{path}", gh_token, operation=f"GitHub {method} {resource}", method=method, data=data)

    def cws(path, **options):
        return api(f"{store}/{path}", cws_token, operation=f"Chrome Web Store {path.rsplit(':', 1)[1]}", **options)

    def tag_exists():
        refs = gh(f"git/matching-refs/tags/{tag}")
        target = next((ref["object"] for ref in refs if ref["ref"] == full_ref), None)
        if target is None:
            return False
        while target["type"] == "tag":
            target = gh(f"git/tags/{target['sha']}")["object"]
        if target["type"] != "commit" or target["sha"] != sha:
            raise RuntimeError(f"Tag {tag} points to a different commit. Inspect it before retrying.")
        return True

    # Listing releases with the workflow token also finds drafts, which the
    # release-by-tag endpoint only exposes after publication.
    matches = []
    for page in count(1):
        releases = gh(f"releases?per_page=100&page={page}")
        matches.extend(release for release in releases if release["tag_name"] == tag)
        if len(releases) < 100:
            break
    if len(matches) > 1:
        raise RuntimeError(f"Multiple GitHub releases for {tag}. Inspect them before retrying.")
    release = matches[0] if matches else None
    has_tag = tag_exists()
    has_asset = False
    upload_confirmed = False
    if release:
        upload_confirmed = release["body"] == body + UPLOAD_CONFIRMED
        if release["target_commitish"] != sha or release["body"] not in (body, body + UPLOAD_CONFIRMED):
            raise RuntimeError(f"GitHub release {tag} is associated with a different commit or ZIP.")
        assets = release["assets"]
        has_asset = len(assets) == 1 and all(
            assets[0][key] == value for key, value in {
                "name": zip_path.name, "digest": digest, "state": "uploaded",
            }.items()
        )
        if assets and not has_asset:
            raise RuntimeError(f"GitHub release {tag} has an unexpected asset. Inspect the release before retrying.")
        if not release["draft"]:
            if not (has_tag and has_asset and upload_confirmed):
                raise RuntimeError(f"Published GitHub release {tag} has an unexpected tag or asset.")
            print(f"GitHub release {tag} already contains the verified ZIP.")
            return
    status = cws(f"{item}:fetchStatus")
    if status.get("itemId") != item_id:
        raise RuntimeError("Chrome Web Store returned a different item ID.")
    submitted = status.get("submittedItemRevisionStatus", {})
    published = status.get("publishedItemRevisionStatus", {})
    def version_in(revision):
        return any(channel.get("crxVersion") == version for channel in revision.get("distributionChannels", []))

    accepted = (
        (submitted.get("state") == "PENDING_REVIEW" and version_in(submitted))
        or (published.get("state") == "PUBLISHED" and version_in(published))
    )
    if accepted and not (has_asset and upload_confirmed):
        raise RuntimeError(f"Chrome already knows {tag}, but no verified upload by this workflow exists.")
    if not accepted and (version_in(submitted) or submitted.get("state") in {"PENDING_REVIEW", "STAGED"}):
        raise RuntimeError("Inspect the current Chrome Web Store submission before retrying.")
    if not accepted and status.get("lastAsyncUploadState") == "IN_PROGRESS":
        raise RuntimeError("Chrome Web Store is processing an earlier upload. Wait and inspect the dashboard before retrying.")

    if not release:
        release = gh("releases", method="POST", data={
            "tag_name": tag, "target_commitish": sha, "name": title, "body": body, "draft": True,
        })
    release_path = f"releases/{release['id']}"
    if not has_asset:
        uploaded = api(
            f"https://uploads.github.com/repos/{repository}/{release_path}/assets?name={quote(zip_path.name)}",
            gh_token, operation="GitHub release asset upload", method="POST", data=package, content_type="application/zip",
        )
        if uploaded["state"] != "uploaded" or uploaded["digest"] != digest:
            raise RuntimeError("GitHub did not confirm the verified release asset digest.")

    if not accepted:
        if not upload_confirmed:
            uploaded = cws(f"upload/{item}:upload", method="POST", data=package, content_type="application/zip")
            if uploaded.get("itemId") != item_id:
                raise RuntimeError("Chrome Web Store upload returned a different item ID.")
            state = uploaded["uploadState"]
            if state == "SUCCEEDED" and uploaded.get("crxVersion") != version:
                raise RuntimeError("Chrome Web Store upload returned a different version.")
            for _ in range(18):
                if state != "IN_PROGRESS":
                    break
                time.sleep(10)
                state = cws(f"{item}:fetchStatus").get("lastAsyncUploadState")
            if state == "IN_PROGRESS":
                raise RuntimeError("Chrome Web Store is still processing the upload. Wait before retrying.")
            if state == "FAILED":
                raise RuntimeError("Chrome Web Store rejected the upload. Inspect the dashboard before retrying.")
            if state != "SUCCEEDED":
                raise RuntimeError("Chrome Web Store did not confirm the upload. Inspect the dashboard before retrying.")
            gh(release_path, method="PATCH", data={"body": body + UPLOAD_CONFIRMED})
        submission = cws(f"{item}:publish", method="POST", data={"publishType": "DEFAULT_PUBLISH"})
        if submission.get("itemId") != item_id or submission.get("state") not in ACCEPTED_STATES:
            raise RuntimeError("Unexpected Chrome Web Store submission response. Inspect the dashboard before retrying.")
        print(f"Chrome Web Store submission state: {submission['state']}")

    # Publishing a draft can retain GitHub's placeholder tag. Create the exact
    # ref first with the create-only endpoint, then name it in the release update.
    if not tag_exists():
        gh("git/refs", method="POST", data={"ref": full_ref, "sha": sha})
        if not tag_exists():
            raise RuntimeError(f"GitHub did not confirm the expected tag {tag}.")
    public_release = gh(release_path, method="PATCH", data={
        "tag_name": tag, "target_commitish": sha, "draft": False,
    })
    if public_release["draft"] or public_release["tag_name"] != tag or not tag_exists():
        raise RuntimeError(f"GitHub did not confirm the public release and expected tag {tag}.")
    print(f"Published GitHub release {tag} with the verified ZIP.")


if __name__ == "__main__":
    publish(Path(sys.argv[1]))
