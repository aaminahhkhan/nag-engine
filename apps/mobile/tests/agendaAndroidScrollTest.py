"""Fast QA harness contract test; does not simulate app behavior or Android delivery."""
import unittest
import subprocess
import base64
import tempfile
from pathlib import Path
from unittest.mock import patch
import xml.etree.ElementTree as ET
import agendaAndroidSmoke as smoke


def tree(height, text="Study start time"):
    return ET.fromstring(f'<hierarchy><node text="{text}" bounds="[10,100][310,{100+height}]"/></hierarchy>')


class ScrollContract(unittest.TestCase):
    def test_plane_home_waits_for_actual_launcher_focus(self):
        pending = b"mCurrentFocus=null"
        launcher = b"mCurrentFocus=Window{abc u0 com.android.launcher3/.Launcher}"
        with patch.object(smoke,"adb",side_effect=[pending,launcher]) as adb, patch.object(smoke.time,"sleep"):
            self.assertEqual(smoke.wait_for_plane_home_launcher(),"com.android.launcher3")
            self.assertEqual([c.args for c in adb.call_args_list],[("shell","dumpsys","window")]*2)
        with patch.object(smoke,"adb",return_value=pending), patch.object(smoke.time,"monotonic",side_effect=[0,3]):
            with self.assertRaisesRegex(AssertionError,"did not expose the Android launcher"):
                smoke.wait_for_plane_home_launcher()
        foreign = b"mCurrentFocus=Window{abc u0 com.other/.Activity}"
        with patch.object(smoke,"adb",return_value=foreign) as adb:
            with self.assertRaisesRegex(AssertionError,"com.other"):
                smoke.wait_for_plane_home_launcher()
            adb.assert_called_once_with("shell","dumpsys","window")

    def test_plane_interrupt_requires_live_same_window_evidence_and_strict_deadline(self):
        label = "Paper airplane flying across X's room"
        raw = f'<hierarchy source="qa-live"><node package="{smoke.PACKAGE}" content-desc="{label}"/></hierarchy>'
        evidence = b"INSTRUMENTATION_RESULT: lifequest_xml=" + base64.b64encode(raw.encode())

        def receipt(observed, home):
            return evidence + (
                f"\nINSTRUMENTATION_RESULT: plane_observed_ms={observed}\n"
                f"INSTRUMENTATION_RESULT: plane_home_ms={home}\n"
                "INSTRUMENTATION_CODE: -1\n"
            ).encode()

        with tempfile.TemporaryDirectory() as folder, patch.object(smoke, "OUTPUT", Path(folder)):
            with patch.object(smoke, "adb", return_value=receipt(360, 750)) as adb:
                smoke.interrupt_native_room_plane(201, 407)
                adb.assert_called_once_with("shell", *smoke.snapshot_command_args(plane_tap=(201, 407)))
                self.assertEqual(adb.call_args.args[-3:-1], ("lifequest_plane_tap", "201,407"))
                self.assertIn(label, (Path(folder) / "room-plane-airborne-before-home.xml").read_text())
            for observed, home in [(360, 2300), (751, 750), (0, 750)]:
                with self.subTest(observed=observed, home=home), patch.object(smoke, "adb", return_value=receipt(observed, home)):
                    with self.assertRaisesRegex(AssertionError, "before the flight duration"):
                        smoke.interrupt_native_room_plane(201, 407)
            with patch.object(smoke, "adb", return_value=b"INSTRUMENTATION_CODE: 0"):
                with self.assertRaisesRegex(AssertionError, "probe failed"):
                    smoke.interrupt_native_room_plane(201, 407)

    def test_clean_activity_launch_uses_supported_intent_flag_argument(self):
        foreground=f"mCurrentFocus=Window{{abc u0 {smoke.PACKAGE}/.MainActivity}}".encode()
        with tempfile.TemporaryDirectory() as folder,patch.object(smoke,"OUTPUT",Path(folder)),patch.object(smoke,"adb",side_effect=[b"",b"",b"",b"Status: ok",foreground,b""]) as adb:
            smoke.launch_clean_qa()
            launches=[c.args for c in adb.call_args_list if c.args[:4]==("shell","am","start","-W")]
            self.assertEqual(launches,[("shell","am","start","-W","-f","0x10008000","-n",smoke.PACKAGE+"/.MainActivity")])
            self.assertIn(("shell","dumpsys","window"),[c.args for c in adb.call_args_list])
            self.assertEqual(adb.call_args.args,("shell","dumpsys","activity","exit-info",smoke.PACKAGE))

    def test_ime_transport_retry_is_read_only_and_fail_closed(self):
        offline=subprocess.CalledProcessError(255,["adb"])
        foreground=f"mCurrentFocus=Window{{abc u0 {smoke.PACKAGE}/.MainActivity}}".encode()
        with patch.object(smoke,"adb",side_effect=[offline,foreground,b"mInputShown=true"]) as adb,patch.object(smoke.subprocess,"check_output") as reconnect:
            self.assertEqual(smoke.read_ime_visibility(),b"mInputShown=true")
            reconnect.assert_called_once_with(["adb","wait-for-device"],timeout=30)
            self.assertEqual([c.args for c in adb.call_args_list],[("shell","dumpsys","input_method"),("shell","dumpsys","window"),("shell","dumpsys","input_method")])
        with patch.object(smoke,"adb",side_effect=[offline,b"mCurrentFocus=Window{abc u0 com.android.launcher3/.Launcher}"]),patch.object(smoke.subprocess,"check_output"):
            with self.assertRaisesRegex(AssertionError,"different foreground"):smoke.read_ime_visibility()

    def test_letter_keyboard_checks_displayed_insets_and_foreground(self):
        focus=f"mCurrentFocus=Window{{id u0 {smoke.PACKAGE}/.MainActivity}}"
        shown="mSource=InsetsSource id=3 type=ime frame=[0,400][320,640] visible=true flags="
        hidden="mSource=InsetsSource id=3 type=ime frame=[0,0][0,0] visibleFrame=[0,640][320,640] visible=false flags="
        def dump(source):
            return f"{focus}\n{source}\nmInputShown=true".encode()
        with patch.object(smoke,"adb",side_effect=[dump(shown),dump(shown),dump(hidden)]) as adb,patch.object(smoke.time,"sleep"):
            smoke.wait_for_room_keyboard(visible=True)
            smoke.wait_for_room_keyboard(visible=False)
            self.assertEqual([c.args for c in adb.call_args_list],[("shell","dumpsys","window")]*3)
        with patch.object(smoke,"adb",return_value=dump("mType=ime mInitiallyVisible=true")),patch.object(smoke.time,"monotonic",side_effect=[0,0,8]),patch.object(smoke.time,"sleep"):
            with self.assertRaisesRegex(AssertionError,"did not close"):
                smoke.wait_for_room_keyboard(visible=False)
        with patch.object(smoke,"adb",return_value=dump(hidden).replace(smoke.PACKAGE.encode(),b"com.other")):
            with self.assertRaisesRegex(AssertionError,"lost the foreground"):
                smoke.wait_for_room_keyboard(visible=False)

    def test_ui_tree_never_accepts_stale_dump(self):
        fresh=b'<hierarchy><node text="Fresh" bounds="[0,0][44,44]"/></hierarchy>'
        with patch.object(smoke,"adb",side_effect=[b"",b"ERROR: could not get idle state",b"",b"dumped",fresh]) as adb, patch.object(smoke.time,"sleep"):
            self.assertEqual(next(smoke.ui_tree().iter("node")).get("text"),"Fresh")
            self.assertEqual(adb.call_args_list[0].args,("shell","rm","-f","/sdcard/lifequest-agenda.xml"))
            self.assertEqual(adb.call_args_list[2].args,("shell","rm","-f","/sdcard/lifequest-agenda.xml"))

    def test_live_snapshot_requires_exact_foreground_qa_package(self):
        def response(package):
            raw=f'<hierarchy source="qa-live"><node package="{package}" text="Focus session running" bounds="[0,0][44,44]"/></hierarchy>'.encode()
            return b"INSTRUMENTATION_RESULT: lifequest_xml="+base64.b64encode(raw)+b"\nINSTRUMENTATION_CODE: -1\n"
        with patch.object(smoke,"adb",return_value=response(smoke.PACKAGE)):
            self.assertEqual(next(smoke.live_qa_tree().iter("node")).get("text"),"Focus session running")
            self.assertIn(smoke.PACKAGE, smoke.adb.call_args.args)
        with patch.object(smoke,"adb",return_value=response("com.android.settings")):
            with self.assertRaises(ET.ParseError):smoke.live_qa_tree()
        with patch.object(smoke,"adb",return_value=response(smoke.PACKAGE).replace(b"CODE: -1",b"CODE: 0")):
            with self.assertRaises(ET.ParseError):smoke.live_qa_tree()

    def test_live_snapshot_arguments_follow_current_qa_package(self):
        for package in ("com.aaminahhkhan.lifequest.agendaqa", "com.aaminahhkhan.lifequest.authqa"):
            with self.subTest(package=package),patch.object(smoke,"PACKAGE",package):
                args=smoke.snapshot_command_args()
                self.assertEqual(args[args.index("lifequest_package")+1],package)
                self.assertEqual(args[-1],"com.aaminahhkhan.lifequest.qasnapshot/.SnapshotInstrumentation")

    def test_read_can_find_visible_label_without_swiping(self):
        with patch.object(smoke, "ui_tree", return_value=tree(7)), patch.object(smoke, "swipe_agenda_list") as swipe:
            self.assertEqual(smoke.scroll_find("Study start time").get("text"), "Study start time")
            swipe.assert_not_called()

    def test_study_tap_scrolls_clipped_input_then_taps_full_bounds(self):
        with patch.object(smoke, "ui_tree", side_effect=[tree(7),tree(46)]), patch.object(smoke, "swipe_agenda_list", return_value=True) as swipe, patch.object(smoke,"touch") as touch:
            smoke.study_tap("Study start time")
            swipe.assert_called_once()
            self.assertEqual(smoke.visible_bounds(touch.call_args.args[0]), (10,100,310,146))

    def test_selected_app_tap_uses_same_actionable_path(self):
        with patch.object(smoke, "ui_tree", side_effect=[tree(3,"Open selected app QA"),tree(44,"Open selected app QA")]), patch.object(smoke, "swipe_agenda_list", return_value=True), patch.object(smoke,"touch") as touch:
            smoke.scroll_tap("Open selected app QA")
            self.assertEqual(smoke.visible_bounds(touch.call_args.args[0]), (10,100,310,144))

    def test_another_matching_fully_visible_node_is_not_hidden_by_first_clipped_match(self):
        root=ET.fromstring('<hierarchy><node text="Add" bounds="[0,0][100,2]"/><node content-desc="Add" bounds="[0,50][100,94]"/></hierarchy>')
        node=smoke.matching_node(root,"Add",exact=True,checkable=False,min_height=28)
        self.assertEqual(smoke.visible_bounds(node),(0,50,100,94))

    def test_editable_input_never_returns_static_matching_label(self):
        root=ET.fromstring('<hierarchy><node class="android.widget.TextView" text="Task date" bounds="[0,0][200,44]"/><node class="android.widget.EditText" content-desc="Task date" text="2026-12-25" enabled="true" bounds="[0,50][200,100]"/></hierarchy>')
        self.assertEqual(smoke.matching_editable_input(root,"Task date").get("text"),"2026-12-25")
        with patch.object(smoke,"ui_tree",return_value=root),patch.object(smoke,"swipe_agenda_list") as swipe:
            self.assertEqual(smoke.editable_input("Task date").get("text"),"2026-12-25")
            swipe.assert_not_called()

    def test_agenda_search_submits_single_line_without_back_navigation(self):
        target=ET.fromstring('<node class="android.widget.EditText" bounds="[0,50][200,100]"/>')
        with patch.object(smoke,"focus_editable_input",return_value=target) as field, patch.object(smoke,"adb") as adb:
            smoke.agenda_search("Grade 10")
            field.assert_called_once_with("Search today's tasks")
            self.assertEqual([c.args for c in adb.call_args_list],[('shell','input','text','Grade%s10'),('shell','input','keyevent','KEYCODE_ENTER')])

    def test_focus_reacquires_new_geometry_before_typing(self):
        # Native a6bc failures had the wrong field focused after keyboard resize.
        def input_node(label,top,focused=False,package=None):
            return ET.Element('node',{'class':'android.widget.EditText','content-desc':label,'package':package or smoke.PACKAGE,'enabled':'true','focused':str(focused).lower(),'bounds':f'[31,{top}][289,{top+48}]'})
        def tree_with(*nodes):
            root=ET.Element('hierarchy');root.extend(nodes);return root
        wrong=tree_with(input_node('Email',75,True),input_node('Password',155))
        correct=tree_with(input_node('Email',42),input_node('Password',118,True))
        stale=input_node('Password',391);fresh=input_node('Password',155)
        with patch.object(smoke,'editable_input',side_effect=[stale,fresh]),patch.object(smoke,'ui_tree',side_effect=[wrong,correct,correct]),patch.object(smoke,'touch') as touch,patch.object(smoke.time,'sleep'),patch.object(smoke,'adb') as adb:
            focused=smoke.focus_editable_input('Password')
            self.assertEqual(smoke.visible_bounds(focused),(31,118,289,166))
            self.assertEqual([c.args[0] for c in touch.call_args_list],[stale,fresh]);adb.assert_not_called()

    def test_focus_does_not_succeed_on_other_app_or_persistently_wrong_target(self):
        wrong=ET.fromstring(f'<hierarchy><node class="android.widget.EditText" content-desc="Email" package="{smoke.PACKAGE}" enabled="true" focused="true" bounds="[0,50][200,100]"/></hierarchy>')
        target=ET.fromstring(f'<node class="android.widget.EditText" content-desc="Password" package="{smoke.PACKAGE}" enabled="true" focused="false" bounds="[0,150][200,200]"/>')
        with patch.object(smoke,'editable_input',return_value=target),patch.object(smoke,'ui_tree',return_value=wrong),patch.object(smoke,'touch') as touch,patch.object(smoke.time,'sleep'),patch.object(smoke,'adb') as adb:
            with self.assertRaisesRegex(AssertionError,'no text injected'):smoke.focus_editable_input('Password')
            self.assertEqual(touch.call_count,3);adb.assert_not_called()
        target.set('package','com.other')
        with patch.object(smoke,'editable_input',return_value=target),patch.object(smoke,'touch') as touch:
            with self.assertRaisesRegex(AssertionError,'different app'):smoke.focus_editable_input('Password')
            touch.assert_not_called()

    def test_study_input_verifies_text_and_never_sends_back(self):
        foreground=f"mCurrentFocus=Window{{abc u0 {smoke.PACKAGE}/.MainActivity}}".encode()
        for label,value,multiline in (("Chapter title","Regression",False),("Revision question","QA question",True)):
            with self.subTest(label=label),patch.object(smoke,"focus_editable_input") as focus,patch.object(smoke,"verify_study_text") as verify,patch.object(smoke,"study_tap") as tap,patch.object(smoke,"ui_tree",return_value=tree(44,"Project cards")),patch.object(smoke,"adb",return_value=foreground) as adb,patch.object(smoke.time,"sleep"):
                smoke.study_input(label,value)
                focus.assert_called_once_with(label)
                verify.assert_called_once_with(label,value)
                if multiline:tap.assert_called_once_with("Hide keyboard")
                else:tap.assert_not_called()
                expected=[("shell","input","text",value.replace(" ","%s"))]
                if not multiline:expected.append(("shell","input","keyevent","KEYCODE_ENTER"))
                expected.append(("shell","dumpsys","window"))
                self.assertEqual([c.args for c in adb.call_args_list],expected)

    def test_study_input_refuses_wrong_text_and_wrong_foreground(self):
        wrong=ET.fromstring(f'<hierarchy><node class="android.widget.EditText" content-desc="Chapter title" package="{smoke.PACKAGE}" focused="true" enabled="true" text="Wrong" bounds="[0,20][200,70]"/></hierarchy>')
        with patch.object(smoke,"ui_tree",return_value=wrong),patch.object(smoke.time,"sleep"),patch.object(smoke,"adb") as adb:
            with self.assertRaisesRegex(AssertionError,"could not verify typed value"):smoke.finish_study_input("Chapter title","Regression")
            adb.assert_not_called()
        with patch.object(smoke,"verify_study_text"),patch.object(smoke,"adb",return_value=b"mCurrentFocus=Window{abc u0 com.android.launcher/.Main}"),patch.object(smoke.time,"sleep"):
            with self.assertRaisesRegex(AssertionError,"left the active app"):smoke.finish_study_input("Chapter title","Regression")

    def test_missing_action_never_fakes_a_tap(self):
        with patch.object(smoke,"ui_tree",return_value=tree(2)),patch.object(smoke,"swipe_agenda_list",return_value=False),patch.object(smoke,"touch") as touch:
            with self.assertRaises(AssertionError):
                smoke.study_tap("Study start time")
            touch.assert_not_called()


if __name__ == "__main__":
    unittest.main()
