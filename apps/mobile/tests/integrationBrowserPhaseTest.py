"""Fail-closed shard accounting: missing, duplicate, stale or failed evidence is not a pass."""
import csv
import json
import os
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
        with patch.object(phase.subprocess, "run", side_effect=fake_run):
            self.assertEqual(phase.run(0, self.bundle, output), 1)
        scripts = phase.partition(0)
        self.assertEqual(len(calls), len(scripts))
        self.assertEqual([c[1] for c in calls], [f'{s["timeout_seconds"]}s' for s in scripts])
        lines = (output / "signed-in-results.tsv").read_text().splitlines()
        self.assertIn("FAIL (124)", lines[1])
        self.assertTrue(all(line.endswith("\tPASS") for line in lines[2:]))


if __name__ == "__main__":
    unittest.main()
