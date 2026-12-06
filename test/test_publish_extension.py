import hashlib
import io
import json
import os
import runpy
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import urlsplit
from zipfile import ZipFile


SCRIPT = Path(__file__).resolve().parents[1] / "scripts/publish-extension.py"
REPOSITORY = "fixture/lc-zen-mode"
SHA = "78dcf6eec06963adf7d61de67343e226dd6ccf77"
TAG = "v0.1.1"
ITEM_ID = "a" * 32
ITEM = f"/v2/publishers/fixture/items/{ITEM_ID}"
LEGACY_TAG = "untagged-6dd2f9e3a08b641c10b6"


class ReleaseFixture:
    def __init__(self, zip_path):
        self.zip_path = zip_path
        self.package = zip_path.read_bytes()
        self.digest = f"sha256:{hashlib.sha256(self.package).hexdigest()}"
        self.refs = {}
        self.annotated_tags = {}
        self.release = None
        self.uploaded = False
        self.submitted = False
        self.tag_on_submit = None
        self.fail_before_publication = False
        self.fail_after_publication = False
        self.requests = []

    def run(self):
        env = {
            "GITHUB_REPOSITORY": REPOSITORY, "GITHUB_SHA": SHA,
            "GH_TOKEN": "fixture-github", "CWS_TOKEN": "fixture-chrome",
            "CWS_PUBLISHER_ID": "fixture", "CWS_ITEM_ID": ITEM_ID,
        }
        with (
            patch.dict(os.environ, env, clear=True),
            patch.object(sys, "argv", [str(SCRIPT), str(self.zip_path)]),
            patch("urllib.request.urlopen", side_effect=self.respond),
            patch("sys.stdout", new_callable=io.StringIO) as output,
        ):
            runpy.run_path(str(SCRIPT), run_name="__main__")
        return output.getvalue()

    def respond(self, request, *, timeout):
        url = urlsplit(request.full_url)
        path = url.path.removeprefix(f"/repos/{REPOSITORY}")
        method = request.method
        self.requests.append((method, path))
        expected_token = "fixture-chrome" if url.netloc == "chromewebstore.googleapis.com" else "fixture-github"
        assert request.get_header("Authorization") == f"Bearer {expected_token}"
        data = request.data
        if data is not None and request.get_header("Content-type") == "application/json":
            data = json.loads(data)
        response = self.route(url.netloc, method, path, data, request.full_url)
        return io.BytesIO(json.dumps(response).encode())

    def route(self, host, method, path, data, url):
        match host, method, path:
            case "api.github.com", "GET", "/releases":
                return [self.release] if self.release else []
            case "api.github.com", "GET", ref_path if ref_path == f"/git/matching-refs/tags/{TAG}":
                return [{"ref": ref, "object": obj} for ref, obj in self.refs.items()
                        if ref.startswith(f"refs/tags/{TAG}")]
            case "api.github.com", "GET", tag_path if tag_path.startswith("/git/tags/"):
                return {"object": self.annotated_tags[tag_path.removeprefix("/git/tags/")]}
            case "api.github.com", "POST", "/git/refs":
                assert self.submitted
                assert data == {"ref": f"refs/tags/{TAG}", "sha": SHA}
                if data["ref"] in self.refs:
                    raise HTTPError(url, 422, "Reference already exists", {}, io.BytesIO())
                obj = self.refs.setdefault(data["ref"], {"sha": data["sha"], "type": "commit"})
                return {"ref": data["ref"], "object": obj}
            case "api.github.com", "POST", "/releases":
                assert self.release is None and data["draft"]
                assert data["tag_name"] == TAG and data["target_commitish"] == SHA
                self.release = {"id": 471478151, "assets": [], **data}
                return self.release
            case "uploads.github.com", "POST", "/releases/471478151/assets":
                assert self.release["draft"] and not self.release["assets"] and data == self.package
                asset = {"name": self.zip_path.name, "digest": self.digest, "state": "uploaded"}
                self.release["assets"].append(asset)
                return asset
            case "api.github.com", "PATCH", "/releases/471478151":
                assert self.release["draft"]
                if data.get("draft") is False:
                    assert self.submitted
                    if self.fail_before_publication:
                        self.fail_before_publication = False
                        raise HTTPError(url, 503, "Unavailable", {}, io.BytesIO())
                    # In run 47691846474, the draft-only PATCH made the
                    # release public under GitHub's generated placeholder.
                    if "tag_name" not in data:
                        self.release["tag_name"] = LEGACY_TAG
                        self.refs[f"refs/tags/{LEGACY_TAG}"] = {"sha": SHA, "type": "commit"}
                    else:
                        assert data["tag_name"] == TAG
                        assert data["target_commitish"] == SHA
                        assert f"refs/tags/{TAG}" in self.refs
                    self.release.update(data)
                    if self.fail_after_publication:
                        self.fail_after_publication = False
                        raise HTTPError(url, 503, "Unavailable", {}, io.BytesIO())
                else:
                    assert self.uploaded and not self.submitted
                    self.release.update(data)
                return self.release
            case "chromewebstore.googleapis.com", "GET", status if status == f"{ITEM}:fetchStatus":
                result = {"itemId": ITEM_ID}
                if self.submitted:
                    result["submittedItemRevisionStatus"] = {
                        "state": "PENDING_REVIEW",
                        "distributionChannels": [{"crxVersion": "0.1.1"}],
                    }
                return result
            case "chromewebstore.googleapis.com", "POST", upload if upload == f"/upload{ITEM}:upload":
                assert not self.uploaded and data == self.package
                assert self.release["assets"][0]["digest"] == self.digest
                self.uploaded = True
                return {"itemId": ITEM_ID, "uploadState": "SUCCEEDED", "crxVersion": "0.1.1"}
            case "chromewebstore.googleapis.com", "POST", publish if publish == f"{ITEM}:publish":
                assert self.uploaded and not self.submitted and data == {"publishType": "DEFAULT_PUBLISH"}
                assert self.release["body"].endswith("<!-- Chrome Web Store upload confirmed -->")
                self.submitted = True
                if self.tag_on_submit:
                    self.refs[f"refs/tags/{TAG}"] = self.tag_on_submit
                return {"itemId": ITEM_ID, "state": "PENDING_REVIEW"}
            case _:
                raise AssertionError(f"Unexpected request {method} {url}")


class PublishExtensionTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        zip_path = Path(directory.name) / "lc-zen-mode-0.1.1.zip"
        with ZipFile(zip_path, "w") as package:
            package.writestr("manifest.json", json.dumps({"version": "0.1.1"}))
        self.fixture = ReleaseFixture(zip_path)

    def assert_published(self):
        self.assertTrue(self.fixture.submitted)
        self.assertFalse(self.fixture.release["draft"])
        self.assertEqual(self.fixture.release["tag_name"], TAG)
        self.assertEqual(self.fixture.refs[f"refs/tags/{TAG}"], {"sha": SHA, "type": "commit"})
        self.assertEqual(self.fixture.release["assets"][0]["digest"], self.fixture.digest)
        self.assertNotIn(f"refs/tags/{LEGACY_TAG}", self.fixture.refs)

    def test_fresh_version(self):
        self.fixture.refs[f"refs/tags/{TAG}-other"] = {"sha": "0" * 40, "type": "commit"}
        self.assertIn("PENDING_REVIEW", self.fixture.run())
        self.assert_published()

    def test_reuses_correct_tag(self):
        self.fixture.refs[f"refs/tags/{TAG}"] = {"sha": SHA, "type": "commit"}
        self.fixture.run()
        self.assert_published()
        self.assertNotIn(("POST", "/git/refs"), self.fixture.requests)

    def test_reuses_annotated_tag_for_the_same_commit(self):
        annotated_sha = "1" * 40
        ref = {"sha": annotated_sha, "type": "tag"}
        self.fixture.refs[f"refs/tags/{TAG}"] = ref.copy()
        self.fixture.annotated_tags[annotated_sha] = {"sha": SHA, "type": "commit"}
        self.fixture.run()
        self.assertFalse(self.fixture.release["draft"])
        self.assertEqual(self.fixture.release["tag_name"], TAG)
        self.assertEqual(self.fixture.refs[f"refs/tags/{TAG}"], ref)
        self.assertNotIn(("POST", "/git/refs"), self.fixture.requests)

    def test_conflicting_tag_stops_before_writes(self):
        ref = {"sha": "0" * 40, "type": "commit"}
        self.fixture.refs[f"refs/tags/{TAG}"] = ref.copy()
        with self.assertRaisesRegex(RuntimeError, "different commit"):
            self.fixture.run()
        self.assertEqual(self.fixture.refs, {f"refs/tags/{TAG}": ref})
        self.assertTrue(all(method == "GET" for method, _ in self.fixture.requests))
        self.assertIsNone(self.fixture.release)

    def test_conflicting_tag_created_during_submission_stays_untouched(self):
        ref = {"sha": "0" * 40, "type": "commit"}
        self.fixture.tag_on_submit = ref.copy()
        with self.assertRaisesRegex(RuntimeError, "different commit"):
            self.fixture.run()
        self.assertTrue(self.fixture.submitted)
        self.assertTrue(self.fixture.release["draft"])
        self.assertEqual(self.fixture.refs, {f"refs/tags/{TAG}": ref})
        self.assertNotIn(("POST", "/git/refs"), self.fixture.requests)

    def test_retry_after_chrome_accepts(self):
        self.fixture.fail_before_publication = True
        with self.assertRaisesRegex(RuntimeError, "HTTP 503"):
            self.fixture.run()
        self.assertTrue(self.fixture.submitted)
        self.assertTrue(self.fixture.release["draft"])
        self.assertEqual(self.fixture.refs[f"refs/tags/{TAG}"]["sha"], SHA)
        self.fixture.run()
        self.assert_published()
        for path in ("/releases", "/releases/471478151/assets", f"/upload{ITEM}:upload", f"{ITEM}:publish", "/git/refs"):
            self.assertEqual(self.fixture.requests.count(("POST", path)), 1, path)

    def test_retry_after_publication_response_is_lost(self):
        self.fixture.fail_after_publication = True
        with self.assertRaisesRegex(RuntimeError, "HTTP 503"):
            self.fixture.run()
        self.assert_published()
        self.fixture.requests.clear()
        self.assertIn("already contains the verified ZIP", self.fixture.run())
        self.assertTrue(all(method == "GET" for method, _ in self.fixture.requests))


if __name__ == "__main__":
    unittest.main()
