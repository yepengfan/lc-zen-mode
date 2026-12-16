import json
import runpy
import unittest
from pathlib import Path
from unittest.mock import patch


CANDIDATE = runpy.run_path(Path(__file__).resolve().parents[1] / "scripts/release-candidate.py")
select = CANDIDATE["release_candidate"]
SHA = "a" * 40
INITIAL_SHA = CANDIDATE["INITIAL_SHA"]
CI = {
    "id": 7, "run_attempt": 1, "workflow_id": 33,
    "repository": {"id": 42}, "head_repository": {"id": 42},
}


class ReleaseCandidateTest(unittest.TestCase):
    def candidate(self, version="0.1.5", previous="0.1.4", *, attempt=1, prior="failure", tags=(),
                  main=SHA, package=None, installed=True, initial_conclusion="success"):
        def git(*args):
            name = args[-1]
            if name == f"{SHA}:manifest.json":
                return json.dumps({"version": version})
            if name == f"{SHA}^:manifest.json":
                return json.dumps({"version": previous})
            if name == f"{SHA}:package.json":
                return json.dumps({"version": package or version})
            if name == f"{SHA}:package-lock.json":
                return json.dumps({"version": version, "packages": {"": {"version": version}}})
            if args == ("ls-tree", f"{SHA}^", "--", "scripts/release-candidate.py"):
                return "release-candidate.py" if installed else ""
            self.assertEqual(args, ("merge-base", "--is-ancestor", INITIAL_SHA, SHA))
            return ""

        responses = {
            "git/ref/heads/main": {"object": {"sha": main}},
            "git/matching-refs/tags/v": [{"ref": f"refs/tags/{tag}"} for tag in tags],
            "actions/runs/7/attempts/1": {"conclusion": prior},
            f"actions/runs/{CANDIDATE['INITIAL_CI']}": {
                **CI, "head_sha": INITIAL_SHA, "event": "push", "head_branch": "main",
                "conclusion": initial_conclusion,
            },
        }
        with patch.dict(select.__globals__, {"git": git, "github": responses.__getitem__}):
            return select({**CI, "run_attempt": attempt}, SHA)

    def test_new_main_version(self):
        self.assertEqual(self.candidate(tags=("v0.1.4", "vpreview")), ("0.1.5", SHA))

    def test_bootstrap_uses_original_source_only_on_install(self):
        self.assertEqual(self.candidate("0.1.4", installed=False), ("0.1.4", INITIAL_SHA))
        self.assertIsNone(self.candidate("0.1.4"))
        with self.assertRaisesRegex(ValueError, "no matching successful"):
            self.candidate("0.1.4", installed=False, initial_conclusion="failure")

    def test_unchanged_or_stale_main(self):
        self.assertIsNone(self.candidate("0.1.5", "0.1.5"))
        self.assertIsNone(self.candidate(main="b" * 40))

    def test_already_tagged_or_superseded(self):
        for tag in ("v0.1.5", "v0.1.5.0", "v0.2.0"):
            with self.subTest(tag=tag):
                self.assertIsNone(self.candidate(tags=(tag,)))

    def test_downgrade_and_mismatched_versions_fail(self):
        with self.assertRaisesRegex(ValueError, "lower than"):
            self.candidate(previous="0.1.6")
        with self.assertRaisesRegex(ValueError, "versions must agree"):
            self.candidate(package="0.1.4")

    def test_only_first_successful_ci_attempt_is_eligible(self):
        self.assertEqual(self.candidate(attempt=2), ("0.1.5", SHA))
        self.assertIsNone(self.candidate(attempt=2, prior="success"))


if __name__ == "__main__":
    unittest.main()
