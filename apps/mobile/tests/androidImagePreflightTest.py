"""Run the actual bounded image preflight against a disposable fake SDK.
No external SDK downloads, no test-phase retries, and no developer SDK."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/prepare-qa-android-image.sh"
PACKAGE = "system-images;android-36;google_apis;x86_64"
FILES = ("package.xml", "source.properties", "system.img", "ramdisk.img", "kernel-ranchu", "vendor.img")

FAKE = r"""#!/usr/bin/env python3
import os, sys
from pathlib import Path
args=sys.argv[1:]
root=Path(args[0].split('=',1)[1])
assert root == Path(os.environ['ANDROID_SDK_ROOT'])
image=root/'system-images/android-36/google_apis/x86_64'
package='system-images;android-36;google_apis;x86_64'
log=Path(os.environ['FAKE_LOG'])
with log.open('a') as f: f.write(' '.join(args[1:])+'\n')
if '--licenses' in args: sys.exit(0)
if '--list_installed' in args:
    if (image/'registered').exists(): print(package+' | 1 | Test image')
    print('system-images;android-35;google_apis;x86_64 | 2 | Other image')
    sys.exit(0)
assert package in args
if '--uninstall' in args:
    for file in image.iterdir(): file.unlink()
    sys.exit(0)
assert '--install' in args
count=sum('--install' in line for line in log.read_text().splitlines())
mode=os.environ['FAKE_MODE']
image.mkdir(parents=True,exist_ok=True)
if mode=='always-fail' or (mode=='retry' and count==1):
    (image/'system.img').write_text('truncated')
    sys.exit(1)
if mode=='false-success':
    (image/'registered').touch()
    (image/'package.xml').write_text('partial')
    sys.exit(0)
for name in ('package.xml','source.properties','system.img','ramdisk.img','kernel-ranchu','vendor.img'):
    if name != 'vendor.img' or mode != 'missing-vendor': (image/name).write_text('verified fixture')
(image/'registered').touch()
"""

class AndroidImagePreflightTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.sdk = self.root / "sdk"
        self.image = self.sdk / "system-images/android-36/google_apis/x86_64"
        self.image.mkdir(parents=True)
        self.bin = self.root / "bin"
        self.bin.mkdir()
        for name, content in (("sdkmanager", FAKE), ("sleep", "#!/bin/sh\nexit 0\n")):
            path = self.bin / name
            path.write_text(content)
            path.chmod(0o755)
        self.log = self.root / "calls"
        self.env = dict(os.environ, GITHUB_ACTIONS="true", RUNNER_OS="Linux",
                        ANDROID_SDK_ROOT=str(self.sdk), FAKE_LOG=str(self.log),
                        PATH=f"{self.bin}:{os.environ['PATH']}")
    def run_preflight(self, mode="success", **overrides):
        return subprocess.run(["bash", str(SCRIPT), str(self.root / "evidence")],
                              env=dict(self.env, FAKE_MODE=mode, **overrides),
                              text=True, capture_output=True, timeout=20)
    def calls(self, word):
        return [line for line in self.log.read_text().splitlines() if word in line]

    def test_already_complete_never_installs_or_uninstalls(self):
        for name in FILES + ("registered",): (self.image / name).write_text("complete")
        r = self.run_preflight()
        self.assertEqual(r.returncode, 0, r.stdout+r.stderr)
        self.assertIn("already installed", r.stdout)
        self.assertEqual(self.calls("--install "), [])
        self.assertEqual(self.calls("--uninstall "), [])
    def test_observed_modern_api36_layout_accepts_vendor_not_legacy_userdata(self):
        r=self.run_preflight()
        self.assertEqual(r.returncode,0,r.stdout+r.stderr)
        self.assertTrue((self.image/"vendor.img").exists())
        self.assertFalse((self.image/"userdata.img").exists())
        self.assertEqual(len(self.calls("--install ")),1)
        self.assertEqual(self.calls("--uninstall "),[])
    def test_missing_actual_vendor_image_is_diagnosed_and_refused(self):
        r=self.run_preflight("missing-vendor")
        self.assertNotEqual(r.returncode,0)
        self.assertIn("SDK_IMAGE_FILE_MISSING: vendor.img",r.stdout)
        self.assertIn("SDK_IMAGE_REGISTERED: yes",r.stdout)
        self.assertIn("SDK_IMAGE_PREPARATION_FAILED",r.stdout)
        self.assertNotIn("SDK_IMAGE_READY",r.stdout)
    def test_actual_retry_after_failed_extraction(self):
        r = self.run_preflight("retry")
        self.assertEqual(r.returncode, 0, r.stdout+r.stderr)
        self.assertIn("SDK_IMAGE_INCOMPLETE: attempt 1", r.stdout)
        self.assertIn("SDK_IMAGE_READY", r.stdout)
        self.assertEqual(len(self.calls("--install ")), 2)
        self.assertIn("attempt 2", (self.root/"evidence/sdk-image-preflight.log").read_text())
    def test_registered_partial_image_reinstalls_exact_package(self):
        (self.image/"registered").touch()
        (self.image/"package.xml").write_text("partial")
        r=self.run_preflight()
        self.assertEqual(r.returncode, 0, r.stdout+r.stderr)
        self.assertEqual(self.calls("--uninstall "), [f"--uninstall {PACKAGE}"])
    def test_zero_exit_without_complete_image_fails_closed(self):
        r=self.run_preflight("false-success")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("SDK_IMAGE_PREPARATION_FAILED", r.stdout)
        self.assertEqual(len(self.calls("--install ")), 3)
        self.assertEqual(len(self.calls("--uninstall ")), 2)
        self.assertNotIn("SDK_IMAGE_READY", r.stdout)
    def test_three_install_failures_not_reported_as_test_pass(self):
        r=self.run_preflight("always-fail")
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual(len(self.calls("--install ")), 3)
        self.assertIn("no app tests executed", r.stdout)
    def test_refuses_non_hosted_sdk(self):
        r=self.run_preflight(GITHUB_ACTIONS="false")
        self.assertEqual(r.returncode, 2)
        self.assertFalse(self.log.exists())

if __name__ == "__main__":
    unittest.main()
