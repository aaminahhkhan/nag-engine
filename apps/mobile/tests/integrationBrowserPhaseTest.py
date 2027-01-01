"""Fail-closed shard accounting: missing, duplicate, stale or failed evidence is not a pass."""
import csv
import io
from contextlib import redirect_stdout, redirect_stderr
import json
import os
import re
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace
import integrationBrowserPhase as phase


class PhaseTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.bundle = self.root / "bundle"
        self.bundle.mkdir()
        self.reports = self.root / "reports"
        self.reports.mkdir()
        self.commit = "a" * 40
        self.digest = "b" * 64
        self.addCleanup(patch.stopall)
        patch.dict(os.environ, {"GITHUB_SHA": self.commit}).start()
        (self.bundle / "commit.txt").write_text(self.commit + "\n")
        (self.bundle / "sha256.txt").write_text(self.digest + "  web.tar.gz\n")
        for shard in range(phase.manifest()[0]):
            output = self.reports / f"lifequest-signed-in-phase-{shard}"
            output.mkdir()
            (output / "signed-in-provenance.json").write_text(json.dumps({
                "commit": self.commit, "bundle_sha256": self.digest, "shard": shard
            }))
            with (output / "signed-in-results.tsv").open("w", newline="") as file:
                writer = csv.writer(file, delimiter="\t")
                writer.writerow(["script", "status"])
                writer.writerows([s["name"], "PASS"] for s in phase.partition(shard))

    def ledger(self, shard=0):
        return self.reports / f"lifequest-signed-in-phase-{shard}" / "signed-in-results.tsv"

    def verify(self):
        # Dummy a/b identities are unit-fixture receipts, not hosted QA.
        with redirect_stdout(io.StringIO()):
            return phase.verify(self.bundle, self.reports)

    def test_complete(self):
        self.verify()
        count, scripts = phase.manifest()
        names = [s["name"] for i in range(count) for s in phase.partition(i)]
        self.assertEqual(set(names), {s["name"] for s in scripts})
        self.assertEqual(len(names), len(scripts))
        self.assertEqual({s["name"]: s["timeout_seconds"] for s in scripts}["profileSettingsPeerBrowserSmoke.cjs"], 270)
        self.assertLessEqual(max(len(phase.partition(i)) for i in range(count)) -
                             min(len(phase.partition(i)) for i in range(count)), 1)

    def test_offline_browser_suites_share_the_launched_server(self):
        workflow = Path(__file__).resolve().parents[3] / ".github/workflows/x-room-integration.yml"
        step = workflow.read_text().split("      - name: Test card revision and X Room interactions at phone viewports\n", 1)[1].split("\n      - name:", 1)[0]
        port = re.search(r"python3 -m http\.server (\d+) --bind 127\.0\.0\.1", step)
        self.assertIsNotNone(port, "Offline QA must launch its isolated loopback server")
        expected = "http://127.0.0.1:" + port.group(1) + "/"
        assignment = "export LIFEQUEST_QA_URL=" + expected
        self.assertIn(assignment, step)
        first_script = step.index("node apps/mobile/tests/")
        self.assertLess(step.index(assignment), first_script)
        self.assertLess(step.index('curl -fsS "$LIFEQUEST_QA_URL"'), first_script)
        routes = re.findall(r"LIFEQUEST_QA_URL=(http://127\.0\.0\.1:\d+/)", step)
        self.assertTrue(routes and all(route == expected for route in routes))
        self.assertIn("node apps/mobile/tests/androidPhoneQueuePreviewBrowserSmoke.cjs", step)

    def test_missing_script(self):
        p = self.ledger()
        p.write_text("\n".join(p.read_text().splitlines()[:-1]) + "\n")
        with self.assertRaises(ValueError):
            self.verify()

    def test_duplicate_script(self):
        p = self.ledger()
        p.write_text(p.read_text() + p.read_text().splitlines()[1] + "\n")
        with self.assertRaises(ValueError):
            self.verify()

    def test_failed_script(self):
        p = self.ledger()
        p.write_text(p.read_text().replace("PASS", "FAIL (124)", 1))
        with self.assertRaises(ValueError):
            self.verify()

    def test_wrong_shard(self):
        self.ledger().write_text(self.ledger(1).read_text())
        with self.assertRaises(ValueError):
            self.verify()

    def test_missing_shard(self):
        (self.reports / "lifequest-signed-in-phase-0").rename(self.root / "missing")
        with self.assertRaises(ValueError):
            self.verify()

    def test_stale_digest(self):
        p = self.ledger().parent / "signed-in-provenance.json"
        p.write_text(p.read_text().replace(self.digest, "c" * 64))
        with self.assertRaises(ValueError):
            self.verify()

    def test_stale_commit(self):
        (self.bundle / "commit.txt").write_text("c" * 40)
        with self.assertRaises(ValueError):
            self.verify()

    def test_runner_keeps_remaining_tests_after_failure(self):
        output = self.root / "run"
        calls = []
        def fake_run(args, check):
            calls.append(args)
            return SimpleNamespace(returncode=124 if len(calls) == 1 else 0)
        stdout, stderr = io.StringIO(), io.StringIO()
        # Keep intentionally simulated timeouts out of real workflow logs.
        # The emitted CLI failure receipt still has to be exact.
        with patch.object(phase.subprocess, "run", side_effect=fake_run), redirect_stdout(stdout), redirect_stderr(stderr):
            self.assertEqual(phase.run(0, self.bundle, output), 1)
        scripts = phase.partition(0)
        self.assertIn(scripts[0]["name"] + "\tFAIL (124)", stdout.getvalue())
        self.assertIn("Failed signed-in QA: " + scripts[0]["name"], stderr.getvalue())
        self.assertEqual(len(calls), len(scripts))
        self.assertEqual([c[1] for c in calls], [f'{s["timeout_seconds"]}s' for s in scripts])
        lines = (output / "signed-in-results.tsv").read_text().splitlines()
        self.assertIn("FAIL (124)", lines[1])
        self.assertTrue(all(line.endswith("\tPASS") for line in lines[2:]))


if __name__ == "__main__":
    unittest.main()
