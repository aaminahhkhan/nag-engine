"""Harness coverage only: no mock result substitutes for installed QA."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock,patch
from xml.etree import ElementTree as ET
import agendaAndroidSmoke as smoke
from agendaAndroidPhaseReport import check_reports,PREFIX

class AgendaPhaseTest(unittest.TestCase):
    def test_exact_original_checks_partitioned_and_invalid_rejected(self):
        expected=("agenda","selected-usage","reminder-tray","x-room","study-cards",
                  "protected-alert","profile-timezone","offline-guest","learning-path")
        self.assertEqual(smoke.agenda_phase_stages("all"),expected)
        parts=[stage for phase in smoke.AGENDA_QA_PHASES for stage in smoke.agenda_phase_stages(phase)]
        self.assertCountEqual(parts,expected)
        self.assertEqual(smoke.agenda_phase_stages("alerts"),("selected-usage","reminder-tray","protected-alert","profile-timezone"))
        with patch.object(smoke,"adb") as adb:
            with self.assertRaises(ValueError):smoke.run_agenda_qa("test.apk","typo")
            adb.assert_not_called()

    def test_each_phase_installs_once_and_runs_original_checks(self):
        mapping={"agenda":"smoke","selected-usage":"selected_usage_smoke","reminder-tray":"reminder_smoke",
                 "x-room":"room_smoke","study-cards":"study_card_smoke","protected-alert":"protected_alert_native_smoke",
                 "profile-timezone":"profile_timezone_native_smoke","offline-guest":"offline_guest_native_smoke",
                 "learning-path":"learning_path_native_smoke"}
        from contextlib import ExitStack
        for phase in ("all",*smoke.AGENDA_QA_PHASES):
            with self.subTest(phase=phase),tempfile.TemporaryDirectory() as d,ExitStack() as stack:
                stack.enter_context(patch.object(smoke,"OUTPUT",Path(d)))
                calls=Mock()
                for stage,func in mapping.items():
                    stack.enter_context(patch.object(smoke,func,getattr(calls,func)))
                adb=stack.enter_context(patch.object(smoke,"adb",side_effect=lambda *args:b"android.permission.POST_NOTIFICATIONS: granted=true" if args[:3]==("shell","dumpsys","package") else b"package:/qa.apk"))
                smoke.run_agenda_qa("qa.apk",phase)
                expected=smoke.agenda_phase_stages(phase)
                expected_adb=[("install","-r","qa.apk"),("shell","pm","path",smoke.PACKAGE)]
                if phase=="learning":expected_adb.extend([("shell","pm","grant",smoke.PACKAGE,"android.permission.POST_NOTIFICATIONS"),("shell","dumpsys","package",smoke.PACKAGE)])
                self.assertEqual([c.args for c in adb.call_args_list],expected_adb)
                self.assertEqual([c[0] for c in calls.mock_calls],[mapping[s] for s in expected])
                self.assertEqual((Path(d)/"native-stage-results.tsv").read_text().splitlines(),["stage\tstatus",*(s+"\tPASS" for s in expected)])

    def test_failed_stage_cannot_hide_remaining_stage_or_pass(self):
        with tempfile.TemporaryDirectory() as d,patch.object(smoke,"OUTPUT",Path(d)),patch.object(smoke,"adb",side_effect=lambda *args:b"android.permission.POST_NOTIFICATIONS: granted=true" if args[:3]==("shell","dumpsys","package") else b"package:/qa.apk"),patch.object(smoke,"study_card_smoke",side_effect=AssertionError("real failure")),patch.object(smoke,"learning_path_native_smoke") as later,patch.object(smoke,"record_failure") as record,patch.object(smoke,"recover_after_failure") as recover,patch.object(smoke.traceback,"print_exc"):
            with self.assertRaisesRegex(AssertionError,"study-cards"):smoke.run_agenda_qa("qa.apk","learning")
            later.assert_called_once_with()
            record.assert_called_once_with("study-cards")
            recover.assert_called_once_with("study-cards")
            self.assertEqual((Path(d)/"native-stage-results.tsv").read_text().splitlines(),["stage\tstatus","study-cards\tFAIL","learning-path\tPASS"])

    def test_missing_real_learning_permission_cannot_pass(self):
        with tempfile.TemporaryDirectory() as d,patch.object(smoke,"OUTPUT",Path(d)),patch.object(smoke,"adb",return_value=b"package:/qa.apk"),patch.object(smoke,"study_card_smoke") as study,patch.object(smoke,"record_failure") as record:
            with self.assertRaisesRegex(AssertionError,"granted phone notification permission"):smoke.run_agenda_qa("qa.apk","learning")
            study.assert_not_called();record.assert_called_once_with("install")

    def test_hash_and_exact_report_gates(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            digest="a"*64+"  /tmp/lifequest-agenda-binaries/app-release.apk\n"+"b"*64+"  /tmp/lifequest-agenda-binaries/live-snapshot.apk\n"
            for phase,stages in smoke.AGENDA_QA_PHASES.items():
                folder=root/(PREFIX+phase);folder.mkdir()
                (folder/"native-phase.txt").write_text("\n".join([phase,*stages])+"\n")
                (folder/"native-stage-results.tsv").write_text("stage\tstatus\n"+"".join(s+"\tPASS\n" for s in stages))
                (folder/"sha256.txt").write_text(digest)
            self.assertEqual(check_reports(root),[(s,"PASS") for s in smoke.AGENDA_QA_STAGES])
            room=root/(PREFIX+"room")
            (room/"native-stage-results.tsv").write_text("stage\tstatus\n")
            with self.assertRaisesRegex(AssertionError,"stage"):check_reports(root)
            (room/"native-stage-results.tsv").write_text("stage\tstatus\nx-room\tPASS\n")
            (room/"sha256.txt").write_text(digest.replace("a"*64,"c"*64))
            with self.assertRaisesRegex(AssertionError,"different QA binaries"):check_reports(root)
            (room/"sha256.txt").write_text(digest)
            (room/"native-phase.txt").write_text("room\nwrong\n")
            with self.assertRaisesRegex(AssertionError,"manifest"):check_reports(root)
            room.rename(root/"different-folder")
            with self.assertRaisesRegex(AssertionError,"phase evidence"):check_reports(root)

    def test_clipped_exact_permission_heading_requires_actual_scroll(self):
        # Minimized real failed 768844d hierarchy. Heading has inverted bounds;
        # the grant/deny assertion can pass only after a new visible node.
        def tree(bounds,text="Phone permission needed"):
            return ET.fromstring(f'<hierarchy><node class="android.widget.ScrollView" scrollable="true" bounds="[34,165][286,512]"><node text="{text}" bounds="{bounds}"/></node></hierarchy>')
        with patch.object(smoke,"ui_tree",side_effect=[tree("[55,165][265,156]"),tree("[55,205][265,224]")]),patch.object(smoke,"swipe_agenda_list",return_value=True) as scroll:
            self.assertEqual(smoke.wait_scrolled_either(["Phone permission needed","Phone alerts blocked"]),"Phone permission needed")
            self.assertFalse(scroll.call_args.kwargs["down"])
        with patch.object(smoke,"ui_tree",return_value=tree("[55,205][265,224]","Phone alerts blocked")),patch.object(smoke,"swipe_agenda_list") as scroll:
            self.assertEqual(smoke.wait_scrolled_either(["Phone permission needed","Phone alerts blocked"]),"Phone alerts blocked")
            scroll.assert_not_called()
        with patch.object(smoke,"ui_tree",return_value=tree("[55,205][265,207]")),patch.object(smoke,"swipe_agenda_list",return_value=False):
            with self.assertRaises(AssertionError):smoke.wait_scrolled_either(["Phone permission needed"])
        with patch.object(smoke,"ui_tree",return_value=tree("[55,205][265,224]","Phone status unavailable")),patch.object(smoke,"swipe_agenda_list",return_value=False):
            with self.assertRaises(AssertionError):smoke.wait_scrolled_either(["Phone permission needed","Phone alerts blocked"])

    def test_wakeup_launcher_cannot_satisfy_exact_notification_child(self):
        launcher=ET.fromstring('<hierarchy><node package="com.google.android.apps.nexuslauncher" text="Exact private alert" clickable="true" bounds="[0,0][100,80]"/></hierarchy>')
        shade=ET.fromstring('<hierarchy><node package="com.android.systemui" resource-id="com.android.systemui:id/notification_stack_scroller" bounds="[0,0][200,400]"><node resource-id="com.android.systemui:id/expandableNotificationRow" clickable="true" bounds="[0,30][200,90]"><node package="com.android.systemui" text="Exact private alert" bounds="[5,40][190,65]"/></node></node></hierarchy>')
        with tempfile.TemporaryDirectory() as d,patch.object(smoke,"OUTPUT",Path(d)),patch.object(smoke,"ui_tree",side_effect=[launcher,shade]),patch.object(smoke,"capture"),patch.object(smoke,"adb") as adb,patch.object(smoke,"touch") as touch,patch.object(smoke.time,"sleep"):
            smoke.tap_clickable_ancestor("Exact private alert")
            adb.assert_called_once_with("shell","cmd","statusbar","expand-notifications")
            self.assertEqual(touch.call_args.args[0].get("package"),"com.android.systemui")
        with tempfile.TemporaryDirectory() as d,patch.object(smoke,"OUTPUT",Path(d)),patch.object(smoke,"ui_tree",return_value=launcher),patch.object(smoke,"capture"),patch.object(smoke,"adb") as adb,patch.object(smoke,"touch") as touch,patch.object(smoke.time,"sleep"):
            with self.assertRaisesRegex(AssertionError,"exact child"):smoke.tap_clickable_ancestor("Exact private alert")
            self.assertEqual(adb.call_count,3)
            touch.assert_not_called()

if __name__=="__main__":unittest.main()
