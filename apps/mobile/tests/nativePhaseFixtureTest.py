"""Pure native QA partition check; no emulator or production service access."""
import ast
from contextlib import ExitStack
from xml.etree import ElementTree as ET
import os
import re
from pathlib import Path
import unittest
from unittest.mock import Mock,patch
import signedInAndroidSmoke as smoke

class NativePhaseFixture(unittest.TestCase):
    def test_account_wallet_absence_uses_real_matcher_and_rejects_visible_false_zero(self):
        # Execute the actual assertion AST, so removing the assertion or
        # using a signature that fails before checking the real row is caught.
        source=ast.parse(Path(smoke.__file__).read_text())
        account=next(node for node in source.body if isinstance(node,ast.FunctionDef) and node.name=="account_phase")
        assertions=[node for node in ast.walk(account) if isinstance(node,ast.Assert)
                    and isinstance(node.msg,ast.Constant) and node.msg.value=="Unverified balance must not look like zero"]
        self.assertEqual(len(assertions),1)
        assertion=compile(ast.fix_missing_locations(ast.Module(body=assertions,type_ignores=[])),"wallet-absence","exec")
        verified_outage=ET.fromstring('<hierarchy><node text="— Coins" bounds="[1,10][80,36]"/></hierarchy>')
        false_zero=ET.fromstring('<hierarchy><node text="0 Coins" bounds="[1,10][80,36]"/></hierarchy>')
        with patch.object(smoke.ui,"ui_tree",return_value=verified_outage):
            exec(assertion,{"ui":smoke.ui})
        with patch.object(smoke.ui,"ui_tree",return_value=false_zero):
            with self.assertRaisesRegex(AssertionError,"Unverified balance must not look like zero"):
                exec(assertion,{"ui":smoke.ui})
        # No hidden signature errors elsewhere in the same runner.
        omissions=[node.lineno for node in ast.walk(source) if isinstance(node,ast.Call)
                   and isinstance(node.func,ast.Attribute) and node.func.attr=="matching_node"
                   and not {"exact","checkable"}<={kw.arg for kw in node.keywords}]
        self.assertEqual(omissions,[])
        # An Element with no children is falsey; every direct node-existence
        # predicate must explicitly test None, not Element truthiness.
        def matcher(node):
            return isinstance(node,ast.Call) and isinstance(node.func,ast.Attribute) and node.func.attr=="matching_node"
        ambiguous=[node.lineno for node in ast.walk(source) if isinstance(node,(ast.Assert,ast.If,ast.While,ast.IfExp)) and
                   (matcher(node.test) or isinstance(node.test,ast.UnaryOp) and isinstance(node.test.op,ast.Not) and matcher(node.test.operand))]
        self.assertEqual(ambiguous,[])


    def test_private_chat_copy_folder_is_exact_and_unknown_names_remain_blocked(self):
        name="LifeQuestChatCopyQA"
        # All literal calls must point to allowed names. Do not widen the
        # allowlist to arbitrary user folders or accept partial name matches.
        source=ast.parse(Path(smoke.__file__).read_text())
        names={node.args[0].value for node in ast.walk(source) if isinstance(node,ast.Call)
               and isinstance(node.func,ast.Name) and node.func.id=="open_fixture_folder"
               and node.args and isinstance(node.args[0],ast.Constant)}
        self.assertEqual(names-smoke.FIXTURE_FOLDER_NAMES,set())
        self.assertEqual(smoke.FIXTURE_FOLDER_NAMES,{"LifeQuestFolderQA","LifeQuestTextQA","LifeQuestRecallSheetQA","LifeQuestPlanCopyQA",name})
        nested=self.folder_path_tree("sdk","Download","LifeQuestTextQA")
        selected=self.folder_path_tree("sdk","Download",name)
        row=object()
        with patch.object(smoke,"wait_for_folder_picker_tree",return_value=nested),patch.object(smoke,"navigate_fixture_download") as back,patch.object(smoke,"document_node",return_value=row) as lookup,patch.object(smoke.ui,"touch") as touch,patch.object(smoke.ui,"ui_tree",return_value=selected),patch.object(smoke.ui,"capture"):
            smoke.open_fixture_folder(name)
            back.assert_called_once_with(("sdk","Download","LifeQuestTextQA"))
            lookup.assert_called_once_with([name],timeout=45,scroll=True)
            touch.assert_called_once_with(row)
        self.assertTrue(smoke.fixture_download_path(("Download",name)))
        self.assertTrue(smoke.fixture_download_path(("Download",name,"nested")))
        for invalid in [name+"-other",name+"/nested","Personal", "../"+name]:
            self.assertFalse(smoke.fixture_download_path(("Download",invalid)))
            with patch.object(smoke,"wait_for_folder_picker_tree") as wait:
                with self.assertRaisesRegex(AssertionError,"Unexpected isolated fixture folder"):
                    smoke.open_fixture_folder(invalid)
                wait.assert_not_called()

    def test_focused_month_viewport_requires_real_route_and_no_composer_or_keyboard(self):
        # The exact observed API36 screen from both failed jobs had no visible
        # composer, and these bounds for restored Chat/month/header surfaces.
        package=smoke.ui.PACKAGE
        def tree(bottom=616):
            root=ET.Element("hierarchy")
            stage=ET.SubElement(root,"node",{"package":package,"resource-id":"lifequest-route-stage","bounds":"[0,24][320,%d]"%bottom})
            ET.SubElement(stage,"node",{"package":package,"resource-id":"x-chat-screen","bounds":"[0,24][320,%d]"%bottom})
            ET.SubElement(stage,"node",{"package":package,"resource-id":"blue-hour-screen-header","bounds":"[0,24][320,86]"})
            ET.SubElement(stage,"node",{"package":package,"content-desc":"Close 30-day overview","enabled":"true","bounds":"[10,30][66,78]"})
            ET.SubElement(stage,"node",{"package":package,"text":"30-day overview","bounds":"[72,42][248,66]"})
            ET.SubElement(stage,"node",{"package":package,"resource-id":"month-life-overview","bounds":"[0,86][320,%d]"%bottom})
            ET.SubElement(stage,"node",{"package":package,"content-desc":"Previous seven dates","bounds":"[12,92][105,136]"})
            ET.SubElement(stage,"node",{"package":package,"content-desc":"Next seven dates","bounds":"[241,92][308,136]"})
            return root
        actual=tree()
        self.assertFalse(smoke.result_composer_clear(actual,640),"inline keyboard probe must not claim a full-screen review has a composer")
        self.assertTrue(smoke.month_result_keyboard_clear(actual,640))
        self.assertFalse(smoke.month_result_keyboard_clear(tree(420),640))
        panel_clipped=tree()
        next(n for n in panel_clipped.iter("node") if n.get("resource-id")=="month-life-overview").set("bounds","[0,86][320,420]")
        self.assertFalse(smoke.month_result_keyboard_clear(panel_clipped,640))
        for attr,value,change in [("resource-id","month-life-overview","wrong-route"),
                                   ("content-desc","Close 30-day overview","Close different review"),
                                   ("content-desc","Next seven dates","Next result")]:
            invalid=tree();node=next(n for n in invalid.iter("node") if n.get(attr)==value);node.set(attr,change)
            self.assertFalse(smoke.month_result_keyboard_clear(invalid,640))
        duplicate=tree();stage=next(n for n in duplicate.iter("node") if n.get("resource-id")=="lifequest-route-stage")
        ET.SubElement(stage,"node",{"package":package,"resource-id":"month-life-overview","bounds":"[0,86][320,616]"})
        self.assertFalse(smoke.month_result_keyboard_clear(duplicate,640))
        foreign=tree();next(n for n in foreign.iter("node") if n.get("resource-id")=="month-life-overview").set("package","com.other.app")
        self.assertFalse(smoke.month_result_keyboard_clear(foreign,640))
        for attrs in [{"class":"android.widget.EditText","content-desc":"Message X","focused":"true","package":package,"bounds":"[12,300][242,344]"},
                      {"class":"android.view.View","package":"com.google.android.inputmethod.latin","bounds":"[0,380][320,640]"}]:
            invalid=tree();ET.SubElement(invalid,"node",attrs);self.assertFalse(smoke.month_result_keyboard_clear(invalid,640))
        with patch.object(smoke.ui,"adb",return_value=b"Physical size: 320x640"),patch.object(smoke.ui,"ui_tree",return_value=actual):
            smoke.assert_result_keyboard_closed(focused_month=True)
        source=ast.parse(Path(smoke.__file__).read_text())
        calls=[node for node in ast.walk(source) if isinstance(node,ast.Call) and isinstance(node.func,ast.Name)
               and node.func.id=="assert_result_keyboard_closed" and any(k.arg=="focused_month" for k in node.keywords)]
        self.assertEqual(len(calls),1,"only the known full-screen month call uses the route-specific probe")

    def test_named_focus_timer_uses_real_live_reader_only_while_running(self):
        phases=[]
        def observe(label,*args,**kwargs):
            phases.append((label,os.environ.get("LIFEQUEST_QA_LIVE_SNAPSHOT")))
        with patch.dict(os.environ,{},clear=True),patch.object(smoke,"focus_live_enabled","1"),patch.object(smoke.ui,"_live_snapshot_until",0.0),patch.object(smoke,"button",side_effect=observe),patch.object(smoke.ui,"scroll_find",side_effect=observe),patch.object(smoke.ui,"capture",side_effect=observe),patch.object(smoke.ui,"find",side_effect=observe):
            smoke.exercise_named_focus_timer()
            self.assertEqual(phases,[("Start 15 minute focus","1"),("Pause focus","1"),("native-named-focus-running","1"),("Pause focus","1"),("Resume focus","1"),("native-named-focus-paused","1"),("Resume focus",None),("Discard session",None),("Confirm discard",None),("Focus discarded",None),("Return to Chat",None)])
            self.assertNotIn("LIFEQUEST_QA_LIVE_SNAPSHOT",os.environ)
            self.assertEqual(smoke.ui._live_snapshot_until,0.0)

    def test_named_focus_snapshot_failure_does_not_fake_completion_or_leak_scope(self):
        with patch.dict(os.environ,{},clear=True),patch.object(smoke,"focus_live_enabled","1"),patch.object(smoke.ui,"_live_snapshot_until",0.0),patch.object(smoke,"button") as button,patch.object(smoke.ui,"scroll_find",side_effect=ET.ParseError("no fresh hierarchy")),patch.object(smoke.ui,"capture") as capture:
            with self.assertRaisesRegex(ET.ParseError,"no fresh hierarchy"):smoke.exercise_named_focus_timer()
            button.assert_called_once_with("Start 15 minute focus",scroll=True)
            capture.assert_not_called();self.assertNotIn("LIFEQUEST_QA_LIVE_SNAPSHOT",os.environ)
            self.assertEqual(smoke.ui._live_snapshot_until,0.0)

    def test_chat_command_verifies_actual_text_without_back_or_submit(self):
        value="Plan my next learning task for Cedar roadmap tomorrow"
        focus=ET.Element("node",{"text":value})
        with patch.object(smoke,"clear_chat_composer",return_value=True) as acquire,patch.object(smoke.ui,"editable_input",return_value=focus),patch.object(smoke.ui,"adb") as adb,patch.object(smoke.time,"sleep"),patch.object(smoke,"fill_exact") as fallback:
            smoke.fill_chat_command(value)
            acquire.assert_called_once_with();fallback.assert_not_called()
            self.assertEqual(adb.call_args_list[-1].args[:3],("shell","input","text"))
            self.assertIn("learning%stask",adb.call_args_list[-1].args[3])
            self.assertFalse(any("KEYCODE_BACK" in call.args or "KEYCODE_ENTER" in call.args for call in adb.call_args_list))

    def test_chat_command_mismatch_retries_or_uses_existing_exact_guard(self):
        value="Plan my next learning task for Cedar roadmap tomorrow"
        wrong=ET.Element("node",{"text":"Plan my next learning tasks for Cedar roadmap tomorrow"})
        with patch.object(smoke,"clear_chat_composer",return_value=True) as acquire,patch.object(smoke.ui,"editable_input",return_value=wrong),patch.object(smoke.ui,"adb") as adb,patch.object(smoke.time,"sleep"),patch.object(smoke,"fill_exact",side_effect=AssertionError("still mismatched")) as fallback:
            with self.assertRaisesRegex(AssertionError,"still mismatched"):smoke.fill_chat_command(value)
            self.assertEqual(acquire.call_count,2);fallback.assert_called_once_with("Message X",value)
            self.assertFalse(any("KEYCODE_BACK" in call.args or "KEYCODE_ENTER" in call.args for call in adb.call_args_list))

    def test_long_composer_clear_verifies_empty_before_retyping(self):
        long=ET.Element("node",{"text":"Add chapters "*15,"hint":"Tell X what’s on your plate"})
        empty=ET.Element("node",{"text":"Tell X what’s on your plate","hint":"Tell X what’s on your plate"})
        with patch.object(smoke.ui,"focus_editable_input",return_value=long),patch.object(smoke.ui,"ui_tree"),patch.object(smoke.ui,"focused_editable_input",return_value=empty),patch.object(smoke.ui,"adb") as adb,patch.object(smoke.time,"sleep"):
            self.assertTrue(smoke.clear_chat_composer())
            count=sum(c.args.count("KEYCODE_DEL") for c in adb.call_args_list)
            self.assertGreaterEqual(count,len(long.get("text")))
        with patch.object(smoke,"clear_chat_composer",return_value=False),patch.object(smoke.ui,"adb") as adb,patch.object(smoke.time,"sleep"):
            with self.assertRaisesRegex(AssertionError,"exact fictional text"):smoke.fill_chat_command("Add chapters: A / B; A / C")
            adb.assert_not_called()

    def test_fresh_signup_accepts_only_real_onboarding_or_one_explicit_retry(self):
        with patch.object(smoke,"credentials") as credential,patch.object(smoke.ui,"wait_either",return_value="What X should call you"),patch.object(smoke.ui,"capture") as capture,patch.object(smoke.ui,"find") as find:
            smoke.submit_fresh_signup()
            credential.assert_called_once_with("fresh@example.invalid","fixturepass123")
            capture.assert_not_called();find.assert_not_called()
        with patch.object(smoke,"credentials") as credential,patch.object(smoke.ui,"wait_either",return_value="Invalid login credentials"),patch.object(smoke.ui,"capture") as capture,patch.object(smoke.ui,"find",side_effect=AssertionError("still rejected")) as find:
            with self.assertRaisesRegex(AssertionError,"still rejected"):smoke.submit_fresh_signup()
            self.assertEqual(credential.call_count,2)
            capture.assert_called_once_with("fresh-signup-first-credential-refusal")
            find.assert_called_once_with("What X should call you")
        with patch.object(smoke,"credentials") as credential,patch.object(smoke.ui,"wait_either",side_effect=AssertionError("unrelated error")),patch.object(smoke.ui,"capture") as capture:
            with self.assertRaisesRegex(AssertionError,"unrelated error"):smoke.submit_fresh_signup()
            credential.assert_called_once();capture.assert_not_called()

    def test_document_cancel_walks_back_only_through_real_picker(self):
        # Exact failure artifact showed Download after the first Back.
        picker=ET.fromstring('<hierarchy><node package="com.google.android.documentsui" text="Download" bounds="[0,24][320,72]"/></hierarchy>')
        returned=ET.fromstring('<hierarchy><node package="com.aaminahhkhan.lifequest.authqa" text="Review a local text file" bounds="[0,24][320,72]"/></hierarchy>')
        other=ET.fromstring('<hierarchy><node package="com.example.other" text="Other app" bounds="[0,24][320,72]"/></hierarchy>')
        with patch.object(smoke.ui,"ui_tree",side_effect=[picker,picker,returned]),patch.object(smoke.ui,"adb") as adb,patch.object(smoke.time,"sleep"),patch.object(smoke.ui,"scroll_find") as heading:
            smoke.cancel_open_document()
            heading.assert_called_once_with("Review a local text file")
            self.assertEqual(adb.call_count,2)
            self.assertTrue(all(c.args==("shell","input","keyevent","KEYCODE_BACK") for c in adb.call_args_list))
        with patch.object(smoke.ui,"ui_tree",return_value=other),patch.object(smoke.ui,"adb") as adb:
            with self.assertRaisesRegex(AssertionError,"Unexpected foreground"):smoke.cancel_open_document()
            adb.assert_not_called()

    def test_folder_save_cancel_returns_to_exact_worksheet_not_another_route(self):
        nested=ET.fromstring('<hierarchy><node package="com.google.android.documentsui" text="LifeQuestTextQA" bounds="[0,24][320,72]"/></hierarchy>')
        root=ET.fromstring('<hierarchy><node package="com.google.android.documentsui" text="Download" bounds="[0,24][320,72]"/></hierarchy>')
        returned=ET.fromstring(f'<hierarchy><node package="{smoke.ui.PACKAGE}" text="Practice sheet" bounds="[0,24][320,72]"/></hierarchy>')
        with patch.object(smoke.ui,"ui_tree",side_effect=[nested,root,returned]),patch.object(smoke.ui,"adb") as adb,patch.object(smoke.time,"sleep"),patch.object(smoke.ui,"scroll_find") as heading:
            smoke.cancel_open_document("Practice sheet")
            heading.assert_called_once_with("Practice sheet")
            self.assertEqual(adb.call_count,2)
            self.assertTrue(all(c.args==("shell","input","keyevent","KEYCODE_BACK") for c in adb.call_args_list))

    def test_onboarding_retry_requires_exact_refusal_and_missing_listener(self):
        refusal=smoke.ONBOARDING_CONNECT_REFUSAL
        with patch.object(smoke,"button") as button,patch.object(smoke.ui,"wait_either",return_value="Fresh Cedar"),patch.object(smoke.ui,"adb") as adb:
            smoke.finish_fresh_onboarding()
            button.assert_called_once_with("Start",scroll=True);adb.assert_not_called()
        with patch.object(smoke,"button") as button,patch.object(smoke.ui,"wait_either",return_value=refusal),patch.object(smoke.ui,"capture"),patch.object(smoke.ui,"foreground_package",return_value=smoke.ui.PACKAGE),patch.object(smoke.ui,"adb",side_effect=[b"window",b"emulator tcp:18765 tcp:18765"]) as adb,patch.object(smoke,"urlopen") as health:
            with self.assertRaisesRegex(AssertionError,"Reverse still exists"):smoke.finish_fresh_onboarding()
            button.assert_called_once_with("Start",scroll=True);health.assert_not_called()
        with patch.object(smoke,"button") as button,patch.object(smoke.ui,"wait_either",return_value=refusal),patch.object(smoke.ui,"capture"),patch.object(smoke.ui,"foreground_package",return_value=smoke.ui.PACKAGE),patch.object(smoke.ui,"adb",side_effect=[b"window",b"",b"",b"emulator tcp:18765 tcp:18765"]) as adb,patch.object(smoke,"urlopen"),patch.object(smoke.json,"load",return_value={"fixture":True}),patch.object(smoke.ui,"find") as find:
            smoke.finish_fresh_onboarding()
            self.assertEqual(button.call_count,2)
            self.assertEqual(adb.call_args_list[2].args,("reverse","tcp:18765","tcp:18765"))
            find.assert_any_call(refusal);find.assert_any_call("Fresh Cedar")

    def test_single_task_recovery_requires_exact_frozen_review_and_absent_listener(self):
        args=("Advice Rowan","Native paced small","2026-12-28",None,15)
        with patch.object(smoke.ui,"wait_either",return_value="Advice Rowan"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            smoke.confirm_native_single_task_receipt(*args);repair.assert_not_called();button.assert_not_called()
        with patch.object(smoke.ui,"wait_either",return_value="Check task save"),patch.object(smoke.ui,"scroll_find",side_effect=AssertionError("Wrong task")),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            with self.assertRaisesRegex(AssertionError,"Wrong task"):smoke.confirm_native_single_task_receipt(*args)
            repair.assert_not_called();button.assert_not_called()
        with patch.object(smoke.ui,"wait_either",return_value="Check task save"),patch.object(smoke.ui,"scroll_find"),patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse",side_effect=AssertionError("Reverse still exists")),patch.object(smoke,"button") as button:
            with self.assertRaisesRegex(AssertionError,"Reverse still exists"):smoke.confirm_native_single_task_receipt(*args)
            button.assert_not_called()
        with patch.object(smoke.ui,"wait_either",return_value="Check task save"),patch.object(smoke.ui,"scroll_find") as find,patch.object(smoke.ui,"find") as owner,patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            smoke.confirm_native_single_task_receipt(*args)
            find.assert_any_call("Native paced small");find.assert_any_call("28 Dec 2026 · UTC");find.assert_any_call("One-off · Any time · 15 min")
            repair.assert_called_once_with();button.assert_called_once_with("Retry same task",scroll=True);owner.assert_called_once_with("Advice Rowan",timeout=90)

    def test_mixed_task_recovery_requires_missing_listener_and_exact_review(self):
        day="2026-12-25"
        with patch.object(smoke.ui,"scroll_find",return_value={}),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            smoke.confirm_native_mixed_task_receipt(day);repair.assert_not_called();button.assert_not_called()
        with patch.object(smoke.ui,"scroll_find",side_effect=AssertionError("missing")),patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse",side_effect=AssertionError("Reverse still exists")),patch.object(smoke,"button") as button:
            with self.assertRaisesRegex(AssertionError,"Reverse still exists"):smoke.confirm_native_mixed_task_receipt(day)
            button.assert_not_called()
        with patch.object(smoke.ui,"scroll_find",side_effect=[AssertionError("missing"),{}]),patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            smoke.confirm_native_mixed_task_receipt(day);repair.assert_called_once();button.assert_not_called()
        with patch.object(smoke.ui,"scroll_find",side_effect=[AssertionError("missing"),AssertionError("missing"),{}, {}, {"text":"Cedar mixed review"},{"text":day}, {}]),patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            smoke.confirm_native_mixed_task_receipt(day);repair.assert_called_once();button.assert_any_call("Retry same review",scroll=True)
            self.assertEqual(button.call_count,2)
        with patch.object(smoke.ui,"scroll_find",side_effect=[AssertionError("missing"),AssertionError("missing"),AssertionError("no exact review")]),patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse"),patch.object(smoke,"button") as button:
            with self.assertRaisesRegex(AssertionError,"no exact review"):smoke.confirm_native_mixed_task_receipt(day)
            button.assert_called_once_with("Go to task review")

    def test_activity_calendar_uses_exact_stable_page_and_radio(self):
        latest="24 Dec – 30 Dec 2026";older="17 Dec – 23 Dec 2026"
        label="18 Dec 2026: 1 checked, 0 left open, 0 skipped; No study minutes logged"
        def tree(range_label,date=None):
            root=ET.Element("hierarchy")
            ET.SubElement(root,"node",{"text":range_label,"bounds":"[75,317][245,335]"})
            ET.SubElement(root,"node",{"content-desc":"Earlier activity dates","enabled":"true","bounds":"[25,304][69,348]"})
            if date:ET.SubElement(root,"node",{"content-desc":date,"checkable":"true","enabled":"true","bounds":"[94,406][157,464]"})
            return root
        newest=tree(latest);previous=tree(older,label)
        selected=ET.Element("node",{"checked":"true"})
        with patch.object(smoke.ui,"scroll_find"),patch.object(smoke,"button") as button,patch.object(smoke.ui,"ui_tree",side_effect=[newest,newest,previous,previous]),patch.object(smoke.ui,"touch") as touch,patch.object(smoke.ui,"find",side_effect=[selected,{}]) as find,patch.object(smoke.time,"sleep"):
            smoke.select_previous_activity_date(latest,older,label)
            button.assert_called_once_with("Earlier activity dates",scroll=True)
            self.assertEqual([c.args[0].get("content-desc") for c in touch.call_args_list],["Earlier activity dates",label])
            find.assert_any_call(label,checkable=True,timeout=3);find.assert_any_call(older)
        # Matching date but wrong page is not valid. A stopped clock avoids
        # a real 35-second wait while exercising the fail-closed branch.
        with patch.object(smoke.ui,"scroll_find"),patch.object(smoke,"button"),patch.object(smoke.ui,"ui_tree",return_value=tree("Wrong period",label)),patch.object(smoke.ui,"touch") as touch,patch.object(smoke.time,"monotonic",side_effect=[0,1,36]),patch.object(smoke.time,"sleep"):
            with self.assertRaisesRegex(AssertionError,"Exact prior calendar date"):smoke.select_previous_activity_date(latest,older,label)
            touch.assert_not_called()

    def test_scrolled_checkmark_requires_actual_visible_state_after_reorder(self):
        def tree(bounds,checked):
            return ET.fromstring(f'<hierarchy><node class="android.view.View" enabled="true" checkable="true" checked="{checked}" content-desc="Early notes 12:49 Effort 1" bounds="{bounds}"/></hierarchy>')
        clipped=tree("[23,491][247,487]","true")
        pending=tree("[23,440][247,495]","false")
        confirmed=tree("[23,440][247,495]","true")
        with patch.object(smoke.ui,"ui_tree",side_effect=[clipped,pending,confirmed]),patch.object(smoke.ui,"swipe_agenda_list",return_value=True) as swipe,patch.object(smoke.time,"sleep"):
            result=smoke.checked_scrolled("Early notes",True)
            self.assertEqual(result.get("checked"),"true")
            self.assertEqual(result.get("bounds"),"[23,440][247,495]")
            swipe.assert_called_once_with(clipped,down=True)

    def test_scrolled_checkmark_rejects_clipped_or_missing_row(self):
        clipped=ET.fromstring('<hierarchy><node checkable="true" checked="true" content-desc="Early notes" bounds="[23,491][247,487]"/></hierarchy>')
        with patch.object(smoke.ui,"ui_tree",return_value=clipped),patch.object(smoke.ui,"swipe_agenda_list",return_value=False):
            with self.assertRaisesRegex(AssertionError,"actual checkbox"):smoke.checked_scrolled("Early notes",True)

    def test_promise_result_checks_real_unfocused_composer_geometry(self):
        def tree(focused="false",bounds="[12,560][242,604]",pkg=smoke.ui.PACKAGE):
            return ET.fromstring(f'<hierarchy><node class="android.widget.EditText" package="{pkg}" content-desc="Message X" focused="{focused}" bounds="{bounds}"/></hierarchy>')
        self.assertTrue(smoke.result_composer_clear(tree(),640))
        self.assertFalse(smoke.result_composer_clear(tree(focused="true"),640))
        self.assertFalse(smoke.result_composer_clear(tree(bounds="[12,300][242,344]"),640))
        self.assertFalse(smoke.result_composer_clear(tree(pkg="com.example.other"),640))
        self.assertFalse(smoke.result_composer_clear(ET.fromstring("<hierarchy/>"),640))

    def test_care_restart_refreshes_only_verified_missing_fixture_listener(self):
        with patch.object(smoke.ui,"launch_clean_qa"),patch.object(smoke.ui,"wait_either",return_value="Agenda Birch"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            smoke.restart_online_care()
            repair.assert_not_called();button.assert_not_called()
        with patch.object(smoke.ui,"launch_clean_qa"),patch.object(smoke.ui,"wait_either",return_value="Agenda unavailable"),patch.object(smoke.ui,"capture") as capture,patch.object(smoke,"restore_missing_fixture_reverse",side_effect=AssertionError("Reverse still exists")) as repair,patch.object(smoke,"button") as button:
            with self.assertRaisesRegex(AssertionError,"Reverse still exists"):smoke.restart_online_care()
            capture.assert_called_once_with("private-care-restart-offline-transport")
            repair.assert_called_once();button.assert_not_called()
        with patch.object(smoke.ui,"launch_clean_qa"),patch.object(smoke.ui,"wait_either",return_value="Agenda unavailable"),patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button,patch.object(smoke.ui,"find") as find:
            smoke.restart_online_care()
            repair.assert_called_once();button.assert_called_once_with("Refresh")
            find.assert_called_once_with("Agenda Birch",timeout=90)

    def test_exam_restart_refreshes_only_verified_missing_fixture_listener(self):
        with patch.object(smoke.ui,"launch_clean_qa"),patch.object(smoke.ui,"wait_either",return_value="Fresh Cedar"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            smoke.restart_online_owner("Fresh Cedar","native-exam-deadline-restart-offline-transport")
            repair.assert_not_called();button.assert_not_called()
        with patch.object(smoke.ui,"launch_clean_qa"),patch.object(smoke.ui,"wait_either",return_value="Agenda unavailable"),patch.object(smoke.ui,"capture") as capture,patch.object(smoke,"restore_missing_fixture_reverse",side_effect=AssertionError("Reverse still exists")) as repair,patch.object(smoke,"button") as button:
            with self.assertRaisesRegex(AssertionError,"Reverse still exists"):smoke.restart_online_owner("Fresh Cedar","native-exam-deadline-restart-offline-transport")
            repair.assert_called_once();button.assert_not_called()
            capture.assert_called_once_with("native-exam-deadline-restart-offline-transport")
        with patch.object(smoke.ui,"launch_clean_qa"),patch.object(smoke.ui,"wait_either",return_value="Agenda unavailable"),patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button,patch.object(smoke.ui,"find") as find:
            smoke.restart_online_owner("Fresh Cedar","native-exam-deadline-restart-offline-transport")
            repair.assert_called_once();button.assert_called_once_with("Refresh")
            find.assert_called_once_with("Fresh Cedar",timeout=90)

    def test_estimate_edit_retries_only_confirmed_exact_receipt_and_missing_listener(self):
        args=("River private task","2026-12-30",18)
        with patch.object(smoke.ui,"wait_either",return_value="Back to tasks"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            smoke.confirm_native_estimate_edit(*args)
            repair.assert_not_called();button.assert_not_called()
        with patch.object(smoke.ui,"wait_either",side_effect=AssertionError("normal heading out of viewport")),patch.object(smoke.ui,"wait_scrolled_either",return_value="Back to tasks") as scroll,patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            smoke.confirm_native_estimate_edit(*args)
            scroll.assert_called_once();repair.assert_not_called();button.assert_not_called()
        with patch.object(smoke.ui,"wait_either",return_value="The edit was not confirmed. Retry this exact review; it cannot save twice."),patch.object(smoke.ui,"find"),patch.object(smoke.ui,"scroll_find",side_effect=[{},AssertionError("metadata mismatch")]),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            with self.assertRaisesRegex(AssertionError,"metadata mismatch"):smoke.confirm_native_estimate_edit(*args)
            repair.assert_not_called();button.assert_not_called()
        with patch.object(smoke.ui,"wait_either",return_value="The edit was not confirmed. Retry this exact review; it cannot save twice."),patch.object(smoke.ui,"find"),patch.object(smoke.ui,"scroll_find"),patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse",side_effect=AssertionError("Reverse still exists")) as repair,patch.object(smoke,"button") as button:
            with self.assertRaisesRegex(AssertionError,"Reverse still exists"):smoke.confirm_native_estimate_edit(*args)
            repair.assert_called_once();button.assert_not_called()
        with patch.object(smoke.ui,"wait_either",return_value="The edit was not confirmed. Retry this exact review; it cannot save twice."),patch.object(smoke.ui,"scroll_find") as fields,patch.object(smoke.ui,"capture") as capture,patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button,patch.object(smoke.ui,"find") as find:
            smoke.confirm_native_estimate_edit(*args)
            fields.assert_any_call("River private task · 30 Dec 2026 · Any time · 18 min · Effort 1 · Not important")
            fields.assert_any_call("The edit was not confirmed. Retry this exact review; it cannot save twice.")
            capture.assert_called_once_with("native-agenda-estimate-unconfirmed-transport")
            repair.assert_called_once();button.assert_called_once_with("Check or retry exact edit",scroll=True)
            find.assert_any_call("Recover task edit");find.assert_any_call("Back to tasks",timeout=90)

    def test_text_picker_navigates_physical_storage_not_virtual_downloads(self):
        labels=["qa-oversized-source.txt","qa-oversized-source"]
        show,root,download,folder,file=object(),object(),object(),object(),object()
        with patch.object(smoke,"document_node",side_effect=[AssertionError("not visible"),show,root,AssertionError("not there"),AssertionError("not there"),download,folder,file]) as find,patch.object(smoke.ui,"adb",return_value=b"sdk_gphone64_x86_64\n"),patch.object(smoke.ui,"capture"),patch.object(smoke.ui,"touch") as touch:
            self.assertIs(smoke.locate_text_fixture_document(labels[0]),file)
            self.assertEqual(find.call_args_list[2].args[0],["sdk_gphone64_x86_64","Internal storage"])
            self.assertEqual(find.call_args_list[5].args[0],["Download"])
            self.assertEqual([c.args[0] for c in touch.call_args_list],[show,root,download,folder])
            self.assertNotIn(["Downloads"],[c.args[0] for c in find.call_args_list])
        with patch.object(smoke,"document_node",return_value=file) as find,patch.object(smoke.ui,"adb") as adb,patch.object(smoke.ui,"touch") as touch:
            self.assertIs(smoke.locate_text_fixture_document(labels[0]),file)
            find.assert_called_once_with(labels,timeout=6,scroll=True)
            adb.assert_not_called();touch.assert_not_called()

    def test_documentsui_overflow_is_not_the_folder_grid(self):
        # Minimized from real API 36 failure hierarchy ae52fc0.
        menu=ET.fromstring('<hierarchy><node class="android.widget.ListView" package="com.google.android.documentsui"><node resource-id="com.google.android.documentsui:id/title" package="com.google.android.documentsui" text="Show hidden files"/></node></hierarchy>')
        self.assertTrue(smoke.document_overflow_open(menu))
        menu.find('.//node/node').set('text','Hide hidden files')
        self.assertTrue(smoke.document_overflow_open(menu))
        menu.find('.//node/node').set('package','com.example.other')
        self.assertFalse(smoke.document_overflow_open(menu))
        menu.find('.//node/node').set('package','com.google.android.documentsui')
        ET.SubElement(menu,'node',{'resource-id':'com.google.android.documentsui:id/dir_list'})
        self.assertFalse(smoke.document_overflow_open(menu))
        self.assertFalse(smoke.document_overflow_open(ET.fromstring('<hierarchy><node text="Allow" package="com.google.android.documentsui"/></hierarchy>')))

    def test_picker_target_requires_unique_real_row_above_footer(self):
        # Minimized real DocumentsUI geometry from aa2f881 artifact. Two
        # duplicate rows at the same coordinates are one control. The
        # uncompressed hierarchy omitted Download despite a visible tile.
        root=ET.fromstring(
            '<hierarchy><node package="com.google.android.documentsui" content-desc="List view" clickable="true" enabled="true" bounds="[248,24][296,66]"/>'
            '<node package="com.google.android.documentsui" resource-id="com.google.android.documentsui:id/dir_list" bounds="[0,24][320,640]" scrollable="true">'
            '<node package="com.google.android.documentsui" clickable="true" enabled="true" bounds="[24,292][156,340]"><node package="com.google.android.documentsui" text="Documents"/></node>'
            '</node><node package="com.google.android.documentsui" clickable="true" enabled="false" text="USE THIS FOLDER" bounds="[14,568][306,616]"/></hierarchy>')
        self.assertIsNone(smoke.document_picker_target(root,["Download","Downloads"],directory_only=True))
        self.assertIsNone(smoke.document_picker_target(root,["List view"],directory_only=True))
        directory=smoke.document_picker_directory(root)
        row={'package':'com.google.android.documentsui','clickable':'true','enabled':'true','bounds':'[164,292][296,340]'}
        label={'package':'com.google.android.documentsui','text':'Download'}
        for _ in range(2):
            ET.SubElement(ET.SubElement(directory,'node',row),'node',label)
        self.assertEqual(smoke.document_picker_target(root,["Download"],directory_only=True).get('bounds'),row['bounds'])
        below={**row,'bounds':'[164,580][296,628]'}
        ET.SubElement(ET.SubElement(directory,'node',below),'node',label)
        self.assertEqual(smoke.document_picker_target(root,["Download"],directory_only=True).get('bounds'),row['bounds'])
        ambiguous={**row,'bounds':'[24,348][156,396]'}
        ET.SubElement(ET.SubElement(directory,'node',ambiguous),'node',label)
        self.assertIsNone(smoke.document_picker_target(root,["Download"],directory_only=True))

    @staticmethod
    def folder_path_tree(*parts,header=True,footer=True):
        # Minimized exact API36 18239875945 geometry: ancestors are disabled
        # text, the current crumb enabled, and the actual footer pinned.
        pk="com.google.android.documentsui"
        tree=ET.Element("hierarchy")
        root=ET.SubElement(tree,"node",{"package":pk})
        bar=ET.SubElement(root,"node",{"package":pk,"resource-id":pk+":id/horizontal_breadcrumb","bounds":"[0,72][320,120]"})
        for i,label in enumerate(parts):
            parent=ET.SubElement(bar,"node",{"package":pk,"enabled":"true","clickable":"false"})
            ET.SubElement(parent,"node",{"package":pk,"resource-id":pk+":id/breadcrumb_text","text":label,
                "enabled":"true" if i==len(parts)-1 else "false","clickable":"false","bounds":f"[{i*80},72][{(i+1)*80},120]"})
        if header:
            ET.SubElement(root,"node",{"package":pk,"resource-id":pk+":id/header_title","text":"Files in "+parts[-1]})
        else:
            toolbar=ET.SubElement(root,"node",{"package":pk,"resource-id":pk+":id/toolbar"})
            ET.SubElement(toolbar,"node",{"package":pk,"class":"android.widget.TextView","enabled":"true","bounds":"[16,34][168,62]","text":parts[-1]})
        ET.SubElement(root,"node",{"package":pk,"resource-id":pk+":id/dir_list","bounds":"[0,24][320,640]","scrollable":"true"})
        if footer:
            ET.SubElement(root,"node",{"package":pk,"text":"USE THIS FOLDER","bounds":"[14,568][306,616]","clickable":"true","enabled":"true"})
        return tree

    def test_observed_disabled_download_crumb_is_parent_evidence_not_a_click_target(self):
        path=("sdk_gphone64_x86_64","Download","LifeQuestTextQA")
        tree=self.folder_path_tree(*path)
        self.assertEqual(smoke.folder_picker_breadcrumbs(tree),path)
        self.assertTrue(smoke.fixture_download_path(path))
        self.assertIsNone(smoke.document_picker_target(tree,["Download"],directory_only=True))
        self.assertIsNone(smoke.document_picker_target(tree,["Download"]))
        self.assertFalse(smoke.fixture_download_path(("Other storage","Download","unrelated")))
        self.assertIsNone(smoke.folder_picker_breadcrumbs(self.folder_path_tree(*path,footer=False)))
        self.assertEqual(smoke.folder_picker_breadcrumbs(self.folder_path_tree("sdk","Download","LifeQuestRecallSheetQA",header=False)),("sdk","Download","LifeQuestRecallSheetQA"))
        broken=self.folder_path_tree(*path)
        next(n for n in broken.iter("node") if n.get("resource-id","").endswith("header_title")).set("text","Files in unrelated")
        self.assertIsNone(smoke.folder_picker_breadcrumbs(broken))

    def test_verified_parent_navigation_uses_one_back_per_observed_level(self):
        path=("sdk_gphone64_x86_64","Download","LifeQuestTextQA","nested")
        trees=[self.folder_path_tree(*path),self.folder_path_tree(*path[:-1]),self.folder_path_tree(*path[:-1]),self.folder_path_tree(*path[:-2])]
        with patch.object(smoke.ui,"ui_tree",side_effect=trees),patch.object(smoke.ui,"adb") as adb,patch.object(smoke.ui,"capture"),patch.object(smoke.time,"sleep"):
            smoke.navigate_fixture_download(path)
            self.assertEqual([call.args for call in adb.call_args_list],[("shell","input","keyevent","KEYCODE_BACK")]*2)
        with patch.object(smoke.ui,"adb") as adb:
            smoke.navigate_fixture_download(path[:2]);adb.assert_not_called()

    def test_clipped_storage_root_can_reappear_only_with_exact_emulator_identity(self):
        path=("Download","LifeQuestRecallSheetQA")
        actual=self.folder_path_tree("sdk_gphone64_x86_64","Download")
        with patch.object(smoke.ui,"ui_tree",side_effect=[self.folder_path_tree(*path),actual]),patch.object(smoke.ui,"adb",side_effect=[b"",b"sdk_gphone64_x86_64\n"]) as adb,patch.object(smoke.ui,"capture"),patch.object(smoke.time,"sleep"):
            smoke.navigate_fixture_download(path)
            self.assertEqual([call.args for call in adb.call_args_list],[("shell","input","keyevent","KEYCODE_BACK"),("shell","getprop","ro.product.model")])
        with patch.object(smoke.ui,"ui_tree",side_effect=[self.folder_path_tree(*path),actual]),patch.object(smoke.ui,"adb",side_effect=[b"",b"unrelated\n"]) as adb,patch.object(smoke.ui,"capture"):
            with self.assertRaisesRegex(AssertionError,"exact expected parent"):smoke.navigate_fixture_download(path)
            self.assertEqual(adb.call_count,2)

    def test_parent_navigation_refuses_app_or_mismatched_breadcrumb_without_second_back(self):
        path=("sdk_gphone64_x86_64","Download","LifeQuestTextQA")
        nonpicker=ET.fromstring('<hierarchy><node package="com.aaminahhkhan.lifequest.authqa"/></hierarchy>')
        for after,error in [(nonpicker,"left the real folder chooser"),(self.folder_path_tree("sdk_gphone64_x86_64","Other"),"exact expected parent")]:
            with self.subTest(error=error),patch.object(smoke.ui,"ui_tree",side_effect=[self.folder_path_tree(*path),after]),patch.object(smoke.ui,"adb") as adb,patch.object(smoke.ui,"capture"),patch.object(smoke.time,"sleep"):
                with self.assertRaisesRegex(AssertionError,error):smoke.navigate_fixture_download(path)
                adb.assert_called_once_with("shell","input","keyevent","KEYCODE_BACK")

    def test_exact_worksheet_folder_selection_is_verified_before_permission(self):
        nested=self.folder_path_tree("sdk","Download","LifeQuestTextQA")
        selected=self.folder_path_tree("sdk","Download","LifeQuestRecallSheetQA",header=False)
        row=object()
        with patch.object(smoke,"wait_for_folder_picker_tree",return_value=nested),patch.object(smoke,"navigate_fixture_download") as back,patch.object(smoke,"document_node",return_value=row) as lookup,patch.object(smoke.ui,"touch") as touch,patch.object(smoke.ui,"ui_tree",return_value=selected),patch.object(smoke.ui,"capture"):
            smoke.open_fixture_folder("LifeQuestRecallSheetQA")
            back.assert_called_once_with(("sdk","Download","LifeQuestTextQA"))
            lookup.assert_called_once_with(["LifeQuestRecallSheetQA"],timeout=45,scroll=True)
            touch.assert_called_once_with(row)
        # Returning to the app instead of the exact folder cannot grant it.
        with patch.object(smoke,"wait_for_folder_picker_tree",return_value=nested),patch.object(smoke,"navigate_fixture_download"),patch.object(smoke,"document_node",return_value=row),patch.object(smoke.ui,"touch") as touch,patch.object(smoke.ui,"ui_tree",return_value=ET.fromstring('<hierarchy><node package="app"/></hierarchy>')),patch.object(smoke.ui,"capture"):
            with self.assertRaisesRegex(AssertionError,"unexpectedly closed"):smoke.open_fixture_folder("LifeQuestRecallSheetQA")
            touch.assert_called_once_with(row)

    def test_fixture_folder_root_fallback_chooses_physical_storage_not_virtual_downloads(self):
        root=self.folder_path_tree("sdk_gphone64_x86_64")
        selected=self.folder_path_tree("sdk_gphone64_x86_64","Download","LifeQuestPlanCopyQA")
        drawer,physical,download,row=object(),object(),object(),object()
        with patch.object(smoke,"wait_for_folder_picker_tree",side_effect=[root,root]),patch.object(smoke,"document_node",side_effect=[AssertionError("root row missing"),drawer,physical,download,row]) as lookup,patch.object(smoke.ui,"adb",return_value=b"sdk_gphone64_x86_64\n") as adb,patch.object(smoke.ui,"touch") as touch,patch.object(smoke.ui,"ui_tree",return_value=selected),patch.object(smoke.ui,"capture"):
            smoke.open_fixture_folder("LifeQuestPlanCopyQA")
            self.assertEqual([c.args[0] for c in lookup.call_args_list],[["Download"],["Show roots","Open navigation drawer"],["sdk_gphone64_x86_64","Internal storage"],["Download"],["LifeQuestPlanCopyQA"]])
            self.assertEqual([c.args[0] for c in touch.call_args_list],[drawer,physical,download,row])
            adb.assert_called_once_with("shell","getprop","ro.product.model")

    def test_compressed_tree_is_fresh_and_rejects_non_picker(self):
        directory=b'<hierarchy><node package="com.google.android.documentsui" resource-id="com.google.android.documentsui:id/dir_list" bounds="[0,24][320,640]"/></hierarchy>'
        with patch.object(smoke.ui,'adb',side_effect=[b'',b'UI hierarchy dumped',directory]) as adb:
            self.assertIsNotNone(smoke.compressed_document_picker_tree())
            path='/sdcard/lifequest-documents-compressed.xml'
            self.assertEqual([c.args for c in adb.call_args_list],[('shell','rm','-f',path),('shell','uiautomator','dump','--compressed',path),('shell','cat',path)])
        nonpicker=b'<hierarchy><node package="com.aaminahhkhan.lifequest.authqa" resource-id="com.aaminahhkhan.lifequest.authqa:id/dir_list" bounds="[0,24][320,640]"/></hierarchy>'
        with patch.object(smoke.ui,'adb',side_effect=[b'',b'UI hierarchy dumped',nonpicker]):
            self.assertIsNone(smoke.compressed_document_picker_tree())
        with patch.object(smoke.ui,'adb',side_effect=[b'',b'ERROR: could not get idle state']):
            self.assertIsNone(smoke.compressed_document_picker_tree())

    def test_fill_never_clears_or_types_until_focus_verified(self):
        with patch.object(smoke.ui,'focus_editable_input',side_effect=AssertionError('not focused')),patch.object(smoke.ui,'adb') as adb:
            with self.assertRaises(AssertionError):smoke.fill('Password','fixturepass123',clear=True,dismiss=False,verify_focus=True)
            adb.assert_not_called()
        with patch.object(smoke.ui,'focus_editable_input'),patch.object(smoke.ui,'ui_tree'),patch.object(smoke.ui,'focused_editable_input',return_value=None),patch.object(smoke.ui,'adb') as adb,patch.object(smoke.time,'sleep'):
            with self.assertRaisesRegex(AssertionError,'no replacement text'):smoke.fill('Password','fixturepass123',clear=True,dismiss=False,verify_focus=True)
            self.assertFalse(any(c.args[:3]==('shell','input','text') for c in adb.call_args_list))

    def test_fictional_secure_input_is_paced_with_exact_focus(self):
        with patch.object(smoke.ui,'focus_editable_input') as focused,patch.object(smoke.ui,'ui_tree'),patch.object(smoke.ui,'focused_editable_input',return_value=object()),patch.object(smoke.ui,'adb',return_value=b'') as adb,patch.object(smoke.time,'sleep') as sleep:
            smoke.fill('Password','fixturepass123',clear=True,dismiss=False,verify_focus=True)
            focused.assert_called_once_with('Password')
            self.assertEqual([c.args for c in adb.call_args_list if c.args[:3]==('shell','input','text')],[('shell','input','text',ch) for ch in 'fixturepass123'])
            self.assertEqual([c.args for c in sleep.call_args_list].count((.18,)),14)
            self.assertFalse(any(c.args[:2]==('shell','dumpsys') for c in adb.call_args_list))

    def test_credentials_mask_verified_fictional_text_before_submit(self):
        with patch.object(smoke,"fill") as fill,patch.object(smoke,"button") as button,patch.object(smoke.ui,"editable_input",return_value={"text":"agenda@example.invalid"}),patch.object(smoke.ui,"focus_editable_input"),patch.object(smoke.ui,"ui_tree"),patch.object(smoke.ui,"focused_editable_input",side_effect=[{"text":"mistyped"},{"text":"fixturepass123"},{"text":"•"*14}]),patch.object(smoke.ui,"adb") as adb,patch.object(smoke.time,"sleep"):
            smoke.credentials("agenda@example.invalid","fixturepass123")
            self.assertEqual([call.args for call in button.call_args_list],[("Show password",),("Hide password",)])
            self.assertEqual(len([call for call in fill.call_args_list if call.args[0]=="Password"]),2)
            self.assertEqual([call.args for call in adb.call_args_list],[("shell","input","keyevent","KEYCODE_ENTER"),("shell","input","keyevent","KEYCODE_ENTER")])
        with patch.object(smoke,"fill"),patch.object(smoke,"button") as button,patch.object(smoke.ui,"editable_input",return_value={"text":"agenda@example.invalid"}),patch.object(smoke.ui,"ui_tree"),patch.object(smoke.ui,"focused_editable_input",return_value={"text":"mistyped"}),patch.object(smoke.ui,"adb") as adb,patch.object(smoke.time,"sleep"):
            with self.assertRaisesRegex(AssertionError,"did not match before masking"):smoke.credentials("agenda@example.invalid","fixturepass123")
            button.assert_called_with("Hide password",scroll=True)
            adb.assert_called_once_with("shell","input","keyevent","KEYCODE_ENTER")

    def test_explicit_ime_path_does_not_query_or_dismiss_keyboard(self):
        with patch.object(smoke.ui,'focus_editable_input') as focused,patch.object(smoke.ui,'adb',return_value=b'mInputShown=true') as adb,patch.object(smoke.time,'sleep'):
            smoke.fill('Password','ab',dismiss=False,verify_focus=True)
            focused.assert_called_once_with('Password')
            self.assertEqual([c.args for c in adb.call_args_list],[('shell','input','text','a'),('shell','input','text','b')])
        with patch.object(smoke.ui,'study_tap'),patch.object(smoke.ui,'adb',return_value=b'mInputShown=true') as adb,patch.object(smoke.time,'sleep'):
            smoke.fill('Note','x',dismiss=True)
            self.assertEqual([c.args for c in adb.call_args_list],[('shell','input','text','x'),('shell','dumpsys','input_method'),('shell','input','keyevent','KEYCODE_BACK')])

    def test_study_tray_read_only_recovers_only_confirmed_missing_transport(self):
        with patch.object(smoke.ui,"wait_either",return_value="River tray graphs"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke,"button") as button:
            smoke.restore_study_tray_read_if_transport_lost()
            repair.assert_not_called();button.assert_not_called()
        with patch.object(smoke.ui,"wait_either",return_value="Saved plan unavailable"),patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse",side_effect=AssertionError("Reverse still exists")),patch.object(smoke,"button") as button:
            with self.assertRaisesRegex(AssertionError,"Reverse still exists"):smoke.restore_study_tray_read_if_transport_lost()
            button.assert_not_called()
        with patch.object(smoke.ui,"wait_either",return_value="Saved plan unavailable"),patch.object(smoke.ui,"capture"),patch.object(smoke,"restore_missing_fixture_reverse") as repair,patch.object(smoke.ui,"find") as find,patch.object(smoke,"button") as button:
            smoke.restore_study_tray_read_if_transport_lost()
            repair.assert_called_once_with();button.assert_called_once_with("Retry saved plan")
            find.assert_any_call("Saved plan unavailable");find.assert_any_call("River tray graphs")

    def test_ticking_clock_alignment_is_explicit_not_a_hidden_app_override(self):
        with patch.dict(os.environ,{"LIFEQUEST_QA_NATIVE_CLOCK_ANCHOR":"1"}),patch.object(smoke,"native_epoch",side_effect=[100.0,100.3]),patch.object(smoke.ui,"adb",return_value=b"100") as adb:
            smoke.verify_native_clock_alignment("unit-start")
            adb.assert_called_once_with("shell","date","+%s")
        with patch.dict(os.environ,{"LIFEQUEST_QA_NATIVE_CLOCK_ANCHOR":"1"}),patch.object(smoke,"native_epoch",side_effect=[100.0,100.3]),patch.object(smoke.ui,"adb",return_value=b"500"):
            with self.assertRaisesRegex(AssertionError,"lost alignment"):smoke.verify_native_clock_alignment("unit-end")
        with patch.dict(os.environ,{"LIFEQUEST_QA_NATIVE_CLOCK_ANCHOR":"0"}),patch.object(smoke.ui,"adb") as adb:
            smoke.verify_native_clock_alignment("local");adb.assert_not_called()

    def test_all_phase_routes(self):
        for phase,expected in [
            ("all",["setup_native","account_phase","chat_tools_phase","learning_phase","evidence_phase","word_evidence_phase","native_durable_folder_peer","engagement_phase","planning_review_phase","domain_phase","domain_outcomes_phase","care_phase","personal_history_phase","reactions_phase","planner_reminders_phase"]),
            ("account",["setup_native","account_phase"]),
            ("chat-tools",["setup_native","chat_tools_phase"]),
            ("learning",["setup_native","learning_phase"]),
            ("learning-recall",["setup_native","learning_recall_phase"]),
            ("chapter-revision",["setup_native","chapter_revision_phase"]),
            ("domain",["setup_native","domain_phase"]),
            ("domain-protected",["setup_native","domain_protected_phase"]),
            ("domain-outcomes",["setup_native","domain_outcomes_phase"]),
            ("evidence",["setup_native","evidence_phase"]),
            ("word-evidence",["setup_native","word_evidence_phase"]),
            ("folder-peer",["setup_native","native_durable_folder_peer"]),
            ("engagement",["setup_native","engagement_phase"]),
            ("care",["setup_native","care_phase"]),
            ("personal-history",["setup_native","personal_history_phase"]),
            ("reactions",["setup_native","reactions_phase"]),
            ("reminders",["setup_native","planner_reminders_phase"]),
            ("planning-review",["setup_native","planning_review_phase"]),
            ("calendar-rollover",["setup_native","native_calendar_rollover_phase"]),
        ]:
            with self.subTest(phase=phase),patch.dict(os.environ,{"LIFEQUEST_NATIVE_QA_PHASE":phase}):
                calls=Mock()
                with ExitStack() as patches:
                    for name in ('setup_native', 'account_phase', 'chat_tools_phase', 'learning_phase', 'learning_recall_phase', 'chapter_revision_phase', 'domain_phase', 'domain_protected_phase', 'domain_outcomes_phase', 'evidence_phase', 'word_evidence_phase', 'native_durable_folder_peer', 'engagement_phase', 'planning_review_phase', 'care_phase', 'personal_history_phase', 'reactions_phase', 'planner_reminders_phase', 'native_calendar_rollover_phase'):
                        patches.enter_context(patch.object(smoke,name,getattr(calls,name)))
                    smoke.run()
                    self.assertEqual([call[0] for call in calls.mock_calls],expected)
                    if phase in ("all","domain"):
                        calls.domain_phase.assert_called_once_with(include_exceptions=phase=="all")
                    if phase in ("all","chat-tools"):
                        calls.chat_tools_phase.assert_called_once_with(existing=phase=="all")
                    if phase in ("all","learning"):
                        calls.learning_phase.assert_called_once_with(existing=phase=="all")
                    if phase in ("all","evidence"):
                        calls.evidence_phase.assert_called_once_with(existing=phase=="all")
                    if phase in ("all","word-evidence"):
                        calls.word_evidence_phase.assert_called_once_with(existing=phase=="all")
                    if phase in ("all","planning-review"):
                        calls.planning_review_phase.assert_called_once_with(existing=phase=="all")
        with patch.dict(os.environ,{"LIFEQUEST_NATIVE_QA_PHASE":"invalid"}),patch.object(smoke,"setup_native") as setup:
            with self.assertRaises(ValueError):smoke.run()
            setup.assert_not_called()

    def test_selected_learning_title_is_exact_visible_and_read_only(self):
        node='<node class="android.widget.EditText" content-desc="Task title" text="Lists" enabled="false" clickable="false" bounds="[27,254][293,298]"/>'
        for xml,expected,passed in [
            (node,"Lists",True),(node,"Arrays",False),
            (node.replace('enabled="false"','enabled="true"'),"Lists",False),
            (node.replace('clickable="false"','clickable="true"'),"Lists",False),
            (node.replace('[27,254][293,298]','[27,254][293,255]'),"Lists",False),
            (node+node,"Lists",False),
        ]:
            with self.subTest(xml=xml,expected=expected),patch.object(smoke.ui,"ui_tree",return_value=ET.fromstring("<hierarchy>"+xml+"</hierarchy>")):
                if passed:smoke.readonly_task_title(expected)
                else:
                    with self.assertRaises(AssertionError):smoke.readonly_task_title(expected)

    def test_domain_partition_preserves_original_local_flow_and_standalone_protected_entry(self):
        with patch.object(smoke,"reviewed_agenda_schedule") as whole:
            smoke.domain_phase(include_exceptions=True);whole.assert_called_once_with(include_exceptions=True)
            whole.reset_mock();smoke.domain_phase();whole.assert_called_once_with(include_exceptions=False)
        with patch.object(smoke,"credentials") as login,patch.object(smoke,"reviewed_protected_exceptions") as protected,patch.object(smoke,"button") as button,patch.object(smoke,"sign_out") as logout,patch.object(smoke,"ui") as ui:
            smoke.domain_protected_phase()
            login.assert_called_once_with(smoke.AGENDA_USER,"fixturepass123");protected.assert_called_once_with();logout.assert_called_once_with()
            button.assert_any_call("Chat with X",scroll=True);ui.find.assert_any_call("0 Coins");ui.find.assert_any_call("Sign in")

    def test_memory_consent_requires_full_touch_target(self):
        # Real 862bcab clipping against the fixed footer, not an undersized
        # switch. Verify read-only scrolling and preserve the 44px assertion.
        clipped=ET.fromstring('<hierarchy><node content-desc="Let X use this in chat" checkable="true" checked="false" bounds="[22,538][298,551]"/></hierarchy>')
        visible=ET.fromstring('<hierarchy><node content-desc="Let X use this in chat" checkable="true" checked="false" bounds="[22,435][298,518]"/></hierarchy>')
        with patch.object(smoke.ui,"ui_tree",side_effect=[clipped,visible]),patch.object(smoke.ui,"swipe_agenda_list",return_value=True) as swipe:
            self.assertEqual(smoke.visible_memory_consent().get("bounds"),"[22,435][298,518]")
            swipe.assert_called_once_with(clipped,down=True)
        with patch.object(smoke.ui,"ui_tree",return_value=clipped),patch.object(smoke.ui,"swipe_agenda_list",return_value=False):
            with self.assertRaisesRegex(AssertionError,"real large switch"):smoke.visible_memory_consent()

    def test_hosted_matrix_runs_every_independent_partition(self):
        workflow=(Path(smoke.__file__).resolve().parents[3]/".github/workflows/signed-in-android.yml").read_text()
        match=re.search(r"^\s+phase: \[([^\]]+)\]$",workflow,re.M)
        self.assertIsNotNone(match)
        phases=[name.strip() for name in match.group(1).split(",")]
        self.assertEqual(phases,["account","chat-tools","learning","learning-recall","chapter-revision","domain","domain-protected","domain-outcomes","evidence","word-evidence","engagement","care","personal-history","reactions","reminders","planning-review","folder-peer","calendar-rollover"])
        self.assertIn("fail-fast: false",workflow)
        self.assertIn("needs: [android-build, android-phase]",workflow)
        self.assertIn("needs['android-phase'].result",workflow)

    def test_chat_tools_phase_bootstraps_real_owner_and_runs_every_original_chat_check(self):
        for existing in (False,True):
            with self.subTest(existing=existing),patch.object(smoke,"fresh_cedar") as fresh,patch.object(smoke,"credentials") as credentials,patch.object(smoke,"quick_chat_tools") as chat,patch.object(smoke,"native_teaching_preparation") as teaching,patch.object(smoke,"native_password_recovery_request") as recovery,patch.object(smoke,"sign_out") as logout,patch.object(smoke,"ui") as ui:
                smoke.chat_tools_phase(existing=existing)
                if existing:
                    credentials.assert_called_once_with("fresh@example.invalid","fixturepass123")
                    fresh.assert_not_called()
                else:
                    fresh.assert_called_once_with()
                    credentials.assert_not_called()
                chat.assert_called_once_with()
                teaching.assert_called_once_with()
                recovery.assert_called_once_with()
                logout.assert_called_once_with()
                ui.launch_clean_qa.assert_called_once_with()
                ui.find.assert_any_call("Sign in")

    def test_learning_phase_bootstraps_real_owner_and_runs_study_once(self):
        for existing in (False,True):
            with self.subTest(existing=existing),patch.object(smoke,"fresh_cedar") as fresh,patch.object(smoke,"credentials") as credentials,patch.object(smoke,"delayed_study_entry") as delay,patch.object(smoke,"multi_day_study") as study,patch.object(smoke,"native_free_learning_path") as free_learning,patch.object(smoke,"sign_out") as logout,patch.object(smoke,"ui") as ui:
                smoke.learning_phase(existing=existing)
                if existing:
                    credentials.assert_called_once_with("fresh@example.invalid","fixturepass123")
                    fresh.assert_not_called()
                    free_learning.assert_not_called()
                else:
                    fresh.assert_called_once_with()
                    free_learning.assert_not_called()
                    credentials.assert_not_called()
                delay.assert_called_once_with()
                study.assert_called_once_with(review_free_study=not existing,study_only=not existing)
                logout.assert_called_once_with()
                ui.launch_clean_qa.assert_called_once_with()
                ui.find.assert_any_call("Sign in")

    def test_independent_learning_partitions_keep_real_signup_order_and_cold_logout(self):
        for fn,expected in [(smoke.learning_recall_phase,["fresh_cedar","learning_roadmap_recall","sign_out","launch","find","capture"]),(smoke.chapter_revision_phase,["fresh_cedar","named_chapter_revision","sign_out","native_free_learning_path","launch","find","capture"])]:
            with self.subTest(phase=fn.__name__):
                calls=Mock()
                with patch.object(smoke,"fresh_cedar",calls.fresh_cedar),patch.object(smoke,"learning_roadmap_recall",calls.learning_roadmap_recall),patch.object(smoke,"named_chapter_revision",calls.named_chapter_revision),patch.object(smoke,"sign_out",calls.sign_out),patch.object(smoke,"native_free_learning_path",calls.native_free_learning_path),patch.object(smoke.ui,"launch_clean_qa",calls.launch),patch.object(smoke.ui,"find",calls.find),patch.object(smoke.ui,"capture",calls.capture):
                    fn()
                    self.assertEqual([call[0] for call in calls.mock_calls],expected)
                    calls.find.assert_called_once_with("Sign in")

    def test_all_named_domain_and_account_scenarios_are_in_partition(self):
        tree=ast.parse(Path(smoke.__file__).read_text())
        functions={node.name:node for node in tree.body if isinstance(node,ast.FunctionDef)}
        def top_level_calls(name):
            return [node.value.func.id for node in functions[name].body if isinstance(node,ast.Expr) and isinstance(node.value,ast.Call) and isinstance(node.value.func,ast.Name)]
        self.assertEqual(top_level_calls("domain_phase")[:-1],["reviewed_agenda_schedule"])
        self.assertEqual(top_level_calls("domain_outcomes_phase")[:-1],[
            "historical_repeating_promise","named_promise_progress","native_trust_history","prayer_break","focus_earning","passive_nag_claim","rhythm_checkin"])
        self.assertEqual(top_level_calls("care_phase")[:-1],["private_reminder_chat"])
        self.assertEqual(top_level_calls("personal_history_phase")[:-1],["focused_memory","focused_achievements","focused_first_plan"])
        self.assertEqual(top_level_calls("care_phase")[:-1]+top_level_calls("personal_history_phase")[:-1],["private_reminder_chat","focused_memory","focused_achievements","focused_first_plan"])
        self.assertEqual(top_level_calls("reactions_phase")[:-1],[
            "focused_timed_completion_checkin","focused_quick_completion_checkin","focused_calm_return_checkin"])
        calls=top_level_calls("account_phase")
        for required in ["native_agenda_estimate_repair","profile_settings_peer","offline_agenda"]:
            self.assertEqual(calls.count(required),1,required)
        self.assertNotIn("quick_chat_tools",calls)
        self.assertEqual(top_level_calls("chat_tools_phase").count("quick_chat_tools"),1)
        self.assertEqual(top_level_calls("chat_tools_phase").count("native_teaching_preparation"),1)
        self.assertEqual(top_level_calls("chat_tools_phase").count("native_password_recovery_request"),1)
        self.assertNotIn("multi_day_study",calls)
        self.assertEqual(top_level_calls("learning_phase").count("multi_day_study"),1)
        self.assertEqual(top_level_calls("planning_review_phase").count("native_local_conversation"),1)
        self.assertEqual(top_level_calls("planning_review_phase").count("native_study_order"),1)
        self.assertEqual(top_level_calls("planning_review_phase").count("native_deadline_review"),1)
        evidence=top_level_calls("evidence_phase")
        for required in ["relative_exam_review","native_folder_evidence","native_selected_text_evidence","native_recall_file_import","native_folder_transfer","native_encrypted_folder_pair","project_chat_capture"]:
            self.assertEqual(evidence.count(required),1,required)
            self.assertNotIn(required,calls)
        engagement=top_level_calls("engagement_phase")
        self.assertEqual(engagement[:-1],["focused_task_plan_advice","focused_overdue_checkin","focused_gift_keepsakes","focused_plan_checkin","focused_late_completion_checkin"])
        for required in engagement[:-1]:
            self.assertNotIn(required,evidence)
            self.assertNotIn(required,calls)

if __name__=="__main__":unittest.main()
