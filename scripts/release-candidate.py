import json
import os
import runpy
import subprocess
from pathlib import Path


INITIAL_SHA = "6740c555eb5343456823b6167480aac1a1e6bda9"
INITIAL_CI = 49925133709
chrome_version = runpy.run_path(Path(__file__).with_name("package-extension.py"))["chrome_version"]


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def github(path):
    return json.loads(subprocess.check_output(
        ["gh", "api", f"repos/{os.environ['GITHUB_REPOSITORY']}/{path}"], text=True,
    ))


def release_candidate(run, sha):
    if github("git/ref/heads/main")["object"]["sha"] != sha:
        print("Main advanced beyond the source CI commit.")
        return None

    version = json.loads(git("show", f"{sha}:manifest.json"))["version"]
    previous = json.loads(git("show", f"{sha}^:manifest.json"))["version"]
    number = chrome_version(version)
    old_number = chrome_version(previous)
    source_sha = sha
    if number == old_number:
        # Bootstrap only on the commit that adds this automation to main.
        parent_files = git("ls-tree", f"{sha}^", "--", "scripts/release-candidate.py")
        if version != "0.1.4" or parent_files:
            return None
        git("merge-base", "--is-ancestor", INITIAL_SHA, sha)
        source_sha = INITIAL_SHA
    elif number < old_number:
        raise ValueError(f"Release version {version} is lower than {previous}.")

    for ref in github("git/matching-refs/tags/v"):
        try:
            tagged_version = chrome_version(ref["ref"].removeprefix("refs/tags/v"))
        except ValueError:
            continue
        if tagged_version >= number:
            print(f"Version {version} is already tagged or superseded.")
            return None

    package = json.loads(git("show", f"{sha}:package.json"))
    lock = json.loads(git("show", f"{sha}:package-lock.json"))
    if any(value != version for value in (package["version"], lock["version"], lock["packages"][""]["version"])):
        raise ValueError("The manifest, npm package, and lockfile versions must agree.")

    for attempt in range(1, int(run["run_attempt"])):
        prior = github(f"actions/runs/{int(run['id'])}/attempts/{attempt}")
        if prior["conclusion"] == "success":
            print("An earlier attempt already passed source CI. Use the original release run for recovery.")
            return None

    if source_sha == INITIAL_SHA:
        initial = github(f"actions/runs/{INITIAL_CI}")
        if (initial["head_sha"], initial["workflow_id"], initial["event"], initial["head_branch"], initial["conclusion"],
                initial["head_repository"]["id"], initial["repository"]["id"]) != (
                INITIAL_SHA, run["workflow_id"], "push", "main", "success",
                run["head_repository"]["id"], run["repository"]["id"]):
            raise ValueError("The initial release commit has no matching successful main CI run.")

    return version, source_sha


if __name__ == "__main__":
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    candidate = release_candidate(event["workflow_run"], os.environ["GITHUB_SHA"])
    if candidate:
        version, source_sha = candidate
        with Path(os.environ["GITHUB_OUTPUT"]).open("a") as output:
            print(f"version={version}\nsource-sha={source_sha}", file=output)
