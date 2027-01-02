"""Pure launch diagnostics for the isolated Android QA harness."""
import unittest
from unittest.mock import patch
import tempfile
from pathlib import Path
import agendaAndroidSmoke as ui

class NativeLaunchFixture(unittest.TestCase):
    def test_current_focus_not_back_stack(self):
        self.assertEqual(ui.foreground_package("mCurrentFocus=Window{abc u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity}\nmFocusedApp=ActivityRecord{b u0 com.aaminahhkhan.lifequest.authqa/.MainActivity}"),"com.google.android.apps.nexuslauncher")
        self.assertIsNone(ui.foreground_package("mCurrentFocus=null\nmFocusedApp=ActivityRecord{b u0 com.aaminahhkhan.lifequest.authqa/.MainActivity}"))
        self.assertIsNone(ui.foreground_package("mCurrentFocus=null\nmFocusedApp=null"))
        self.assertIsNone(ui.foreground_package("Window #7 Window{728e43a u0 com.aaminahhkhan.lifequest.authqa/com.aaminahhkhan.lifequest.authqa.MainActivity}:\n imeInputTarget in display# 0 Window{728e43a u0 com.aaminahhkhan.lifequest.authqa/com.aaminahhkhan.lifequest.authqa.MainActivity}"))
        self.assertEqual(ui.foreground_package("Display: mDisplayId=0\n  mCurrentFocus=Window{728e43a u0 com.aaminahhkhan.lifequest.authqa/com.aaminahhkhan.lifequest.authqa.MainActivity}"),"com.aaminahhkhan.lifequest.authqa")
        self.assertTrue(ui.launch_error("Starting: Intent { ... }\nError type 3\nError: missing activity"))
        self.assertFalse(ui.launch_error("Starting: Intent { ... }\nStatus: ok"))
        self.assertTrue(ui.new_crash_exit("reason=10 (USER_REQUESTED)","reason=4 (CRASH)\nreason=10 (USER_REQUESTED)"))
        self.assertFalse(ui.new_crash_exit("reason=4 (CRASH)","reason=4 (CRASH)\nreason=10 (USER_REQUESTED)"))

    def test_exact_pending_record_is_not_current_foreground(self):
        pending="mCurrentFocus=null\nmFocusedApp=ActivityRecord{abc u0 qa.app/.MainActivity}"
        self.assertTrue(ui.pending_qa_focus(pending,"qa.app"))
        self.assertIsNone(ui.foreground_package(pending))
        for value in [pending.replace("qa.app","other.app"),"mCurrentFocus=null\nmFocusedApp=null",pending+"\nmCurrentFocus=null",pending.replace("mCurrentFocus=null","mCurrentFocus=Window{abc u0 other.app/.Main}")]:
            self.assertFalse(ui.pending_qa_focus(value,"qa.app"))

    def test_pending_window_gets_one_bounded_read_only_observation(self):
        pending=b"mCurrentFocus=null\nmFocusedApp=ActivityRecord{abc u0 qa.app/.MainActivity}"
        actual=b"mCurrentFocus=Window{abc u0 qa.app/.MainActivity}"
        other=b"mCurrentFocus=null\nmFocusedApp=ActivityRecord{abc u0 other.app/.Main}"
        for case,tail,crashed,success in [("late exact window",actual,False,True),("crashed",actual,True,False),("still pending",pending,False,False),("foreign transition",other,False,False)]:
            with self.subTest(case=case),tempfile.TemporaryDirectory() as folder:
                starts=0;reads=0;clock=0;commands=[]
                def monotonic():
                    nonlocal clock
                    clock+=2
                    return clock
                def adb(*args):
                    nonlocal starts,reads
                    commands.append(args)
                    if args[:4]==("shell","am","start","-W"):
                        starts+=1;return b"Status: ok"
                    if args==("shell","dumpsys","window"):
                        reads+=1
                        return pending if reads<=3 else tail
                    if args[:4]==("shell","dumpsys","activity","exit-info"):
                        return b"reason=4 (CRASH)" if starts and crashed else b""
                    return b""
                with patch.object(ui,"OUTPUT",Path(folder)),patch.object(ui,"PACKAGE","qa.app"),patch.object(ui,"adb",side_effect=adb),patch.object(ui.time,"sleep"),patch.object(ui.time,"monotonic",side_effect=monotonic):
                    if success:ui.launch_clean_qa()
                    else:
                        with self.assertRaises(AssertionError):ui.launch_clean_qa()
                    self.assertEqual(starts,1)
                    self.assertEqual(sum(c[:3]==("shell","input","keyevent") for c in commands),1)
                    self.assertLessEqual(reads,15)
                    log=Path(folder,"launch-attempts.txt").read_text()
                    self.assertEqual("Exact pending QA ActivityRecord" in log,not crashed)
                    self.assertEqual("Verified foreground" in log,success)

    def test_launch_requires_foreground_and_only_retries_launcher(self):
        cases=[("qa.app",False,1,True),("qa.app",True,1,False),("com.google.android.apps.nexuslauncher",False,2,True),("com.google.android.apps.nexuslauncher",True,1,False),("other.app",False,1,False)]
        for first,crashed,expected,success in cases:
            with self.subTest(first=first,crash=crashed),tempfile.TemporaryDirectory() as folder:
                starts=0;clock=0
                def monotonic():
                    nonlocal clock
                    clock+=4
                    return clock
                def adb(*args):
                    nonlocal starts
                    if args[:4]==("shell","am","start","-W"):
                        starts+=1;return b"Status: ok"
                    if args==("shell","dumpsys","window"):
                        pkg="qa.app" if starts>1 else first
                        return f"mCurrentFocus=Window{{abc u0 {pkg}/.Main}}".encode()
                    if args[:4]==("shell","dumpsys","activity","exit-info"):
                        return b"reason=4 (CRASH)" if starts and crashed else b""
                    return b""
                with patch.object(ui,"OUTPUT",Path(folder)),patch.object(ui,"PACKAGE","qa.app"),patch.object(ui,"adb",side_effect=adb),patch.object(ui.time,"sleep"),patch.object(ui.time,"monotonic",side_effect=monotonic):
                    if success:ui.launch_clean_qa()
                    else:
                        with self.assertRaises(AssertionError):ui.launch_clean_qa()
                    self.assertEqual(starts,expected)
                    self.assertIn("launch 1",Path(folder,"launch-attempts.txt").read_text())

if __name__=="__main__":unittest.main()
