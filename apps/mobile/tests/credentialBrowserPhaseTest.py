import contextlib
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re
import tempfile
import time
import unittest
from unittest.mock import patch
import credentialBrowserPhase as qa

class CredentialBrowserPhaseTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.root=Path(self.tmp.name)
        self.bundle=self.root/"bundle";self.bundle.mkdir()
        (self.bundle/"web.tar.gz").write_bytes(b"fixture-only exact archive bytes")
        self.hash=hashlib.sha256((self.bundle/"web.tar.gz").read_bytes()).hexdigest()
        self.commit="a"*40
        (self.bundle/"sha256.txt").write_text(self.hash+"  web.tar.gz\n")
        (self.bundle/"commit.txt").write_text(self.commit+"\n")
        self.env=patch.dict(os.environ,{"GITHUB_SHA":self.commit})
        self.env.start()
        self.reports=self.root/"reports";self.reports.mkdir()
        self.small=self.root/"manifest.json"
        self.source={"version":1,"shards":2,"groups":[{
            "id":f"credential-{n:03d}","name":f"Test {n}","env":{},
            "timeout_seconds":60,
            "lines":["set -euo pipefail","node apps/mobile/tests/signedInAuthBrowserSmoke.cjs"]
        } for n in range(1,6)]}
        self.small.write_text(json.dumps(self.source))

    def tearDown(self):
        self.env.stop();self.tmp.cleanup()

    def receipts(self, results=None):
        result=iter(results or [0]*5)
        with patch.object(qa,"execute_group",side_effect=lambda group:next(result)), contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
            return [qa.run(i,self.bundle,self.reports/f"lifequest-credential-web-phase-{i}",self.small) for i in range(2)]

    def test_original_groups_unique_and_all_assigned(self):
        shards,groups,_=qa.load_plan()
        self.assertEqual(shards,4)
        # The old monolithic gate contained 83 named independent blocks;
        # future additions are welcome but no baseline blocks may disappear.
        self.assertGreaterEqual(len(groups),83)
        self.assertEqual(len({g["id"] for g in groups}),len(groups))
        self.assertEqual(len({g["name"] for g in groups}),len(groups))
        p=qa.partitions(shards,groups)
        self.assertCountEqual([g["id"] for rows in p for g in rows],[g["id"] for g in groups])
        self.assertTrue(all(rows==sorted(rows,key=lambda g:g["id"]) for rows in p))
        weights=[sum(qa.weight(g) for g in rows) for rows in p]
        self.assertLessEqual(max(weights)-min(weights),max(qa.weight(g) for g in groups))
        # The former real-clock dynamic loop is retained, not flattened into
        # the calendar fixture. The grouped auth variants are also distinct.
        real=next(g for g in groups if g["name"]=="Real-clock gift and X completion reactions")
        self.assertIn("unset LIFEQUEST_QA_FIXED_NOW", "\n".join(real["lines"]))
        self.assertEqual(len(qa.scripts_for_group(real)),5)
        self.assertEqual(len(qa.scripts_for_group(groups[0])),8)
        self.assertEqual(len(qa.scripts_for_group(groups[1])),9)
        workflow=(qa.HERE.parents[2]/".github/workflows/signed-in-android.yml").read_text()
        m=re.search(r"^\s+shard: \[([^\]]+)\]$",workflow,re.M)
        self.assertIsNotNone(m)
        self.assertEqual([int(x.strip()) for x in m[1].split(",")],list(range(shards)))
        self.assertIn("  web:\n",workflow)
        self.assertIn("needs: [web-build, web-phase]",workflow)
        self.assertIn("credentialBrowserPhase.py verify",workflow)
        self.assertIn("credentialBrowserPhase.py run",workflow)
        self.assertIn("playwright@1.62.1",workflow)

    def test_full_manifest_receipt_coverage_without_claiming_browser_execution(self):
        shards,groups,_=qa.load_plan()
        with patch.object(qa,"execute_group",return_value=0) as fake, contextlib.redirect_stdout(io.StringIO()):
            for i in range(shards):
                self.assertEqual(qa.run(i,self.bundle,self.reports/f"lifequest-credential-web-phase-{i}"),0)
            qa.verify(self.bundle,self.reports)
        self.assertCountEqual([call.args[0]["id"] for call in fake.call_args_list],[g["id"] for g in groups])

    def test_complete_exact_receipts(self):
        self.assertEqual(self.receipts(),[0,0])
        with contextlib.redirect_stdout(io.StringIO()):qa.verify(self.bundle,self.reports,self.small)

    def test_failed_group_does_not_skip_later_groups_and_not_pass(self):
        # The later groups in the same shard still run, and the other
        # independent shard still runs. Aggregate does not accept a failure.
        result=self.receipts([7,0,0,0,0])
        self.assertEqual(result,[1,0])
        first=self.reports/"lifequest-credential-web-phase-0"/"credential-results.tsv"
        self.assertIn("FAIL (7)",first.read_text())
        self.assertEqual(len(first.read_text().splitlines()),4)
        with self.assertRaisesRegex(ValueError,"Missing, failed"):qa.verify(self.bundle,self.reports,self.small)

    def test_missing_duplicate_reordered_or_wrong_group_receipts_refused(self):
        self.receipts()
        f=self.reports/"lifequest-credential-web-phase-0"/"credential-results.tsv"
        original=f.read_text();head,*rows=original.splitlines()
        for malformed in (rows[:-1],rows+[rows[-1]],rows[::-1],["credential-999\tOther\tPASS",*rows[1:]]):
            with self.subTest(malformed=malformed):
                f.write_text("\n".join([head,*malformed])+"\n")
                with self.assertRaisesRegex(ValueError,"Missing, failed"):qa.verify(self.bundle,self.reports,self.small)
        f.write_text(original)
        (self.reports/"lifequest-credential-web-phase-1").rename(self.reports/"extra")
        with self.assertRaisesRegex(ValueError,"shard artifacts mismatch"):qa.verify(self.bundle,self.reports,self.small)

    def test_wrong_manifest_commit_or_archive_bytes_fails(self):
        self.receipts()
        f=self.reports/"lifequest-credential-web-phase-0"/"credential-provenance.json"
        original=json.loads(f.read_text())
        for key in ("commit","bundle_sha256","manifest_sha256","shard"):
            with self.subTest(key=key):
                f.write_text(json.dumps({**original,key:"bad"}))
                with self.assertRaisesRegex(ValueError,"Wrong credential bundle"):qa.verify(self.bundle,self.reports,self.small)
        f.write_text(json.dumps(original))
        (self.bundle/"web.tar.gz").write_bytes(b"other archive")
        with self.assertRaisesRegex(ValueError,"archive digest mismatch"):qa.verify(self.bundle,self.reports,self.small)

    def test_stale_workflow_checkout_rejected(self):
        with patch.dict(os.environ,{"GITHUB_SHA":"b"*40}):
            with self.assertRaisesRegex(ValueError,"Invalid credential bundle"):qa.provenance(self.bundle,"c"*64)

    def test_manifest_refuses_duplicate_groups_invalid_flags_and_missing_script(self):
        for patch_fields in ({"name":"Test 2"},{"id":"credential-002"},{"env":{"PRODUCTION_URL":"bad"}},{"timeout_seconds":0},{"lines":["set -euo pipefail","node apps/mobile/tests/NonexistentBrowserSmoke.cjs"]}):
            with self.subTest(patch_fields=patch_fields):
                updated={**self.source,"groups":[{**self.source["groups"][0],**patch_fields},*self.source["groups"][1:]]}
                self.small.write_text(json.dumps(updated))
                with self.assertRaises(ValueError):qa.load_plan(self.small)

    def test_real_shell_explicit_environment_and_timeout(self):
        with patch.dict(os.environ,{"LIFEQUEST_QA_OUTSIDE":"stale","LIFEQUEST_QA_CLOCK":"old"}):
            group={"id":"local-test","name":"local shell no service","env":{"LIFEQUEST_QA_CLOCK":"fresh"},"timeout_seconds":5,
                   "lines":["set -euo pipefail",'test "$LIFEQUEST_QA_CLOCK" = fresh','test -z "${LIFEQUEST_QA_OUTSIDE:-}"']}
            self.assertEqual(qa.execute_group(group),0)
        start=time.monotonic()
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(qa.execute_group({"id":"timeout-test","name":"isolated local timeout","env":{},"timeout_seconds":.05,
                                              "lines":["set -euo pipefail","sleep 10"]}),124)
        self.assertLess(time.monotonic()-start,9)

if __name__=="__main__":
    unittest.main()
