"""Pure native QA partition check; no emulator or production service access."""
import ast
from xml.etree import ElementTree as ET
import os
from pathlib import Path
import unittest
from unittest.mock import Mock,patch
import signedInAndroidSmoke as smoke

class NativePhaseFixture(unittest.TestCase):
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

    def test_fill_never_clears_or_types_until_focus_verified(self):
        with patch.object(smoke.ui,'focus_editable_input',side_effect=AssertionError('not focused')),patch.object(smoke.ui,'adb') as adb:
            with self.assertRaises(AssertionError):smoke.fill('Password','fixturepass123',clear=True,dismiss=False,verify_focus=True)
            adb.assert_not_called()
        with patch.object(smoke.ui,'focus_editable_input'),patch.object(smoke.ui,'ui_tree'),patch.object(smoke.ui,'focused_editable_input',return_value=None),patch.object(smoke.ui,'adb') as adb,patch.object(smoke.time,'sleep'):
            with self.assertRaisesRegex(AssertionError,'no replacement text'):smoke.fill('Password','fixturepass123',clear=True,dismiss=False,verify_focus=True)
            self.assertFalse(any(c.args[:3]==('shell','input','text') for c in adb.call_args_list))

    def test_explicit_ime_path_does_not_query_or_dismiss_keyboard(self):
        with patch.object(smoke.ui,'focus_editable_input') as focused,patch.object(smoke.ui,'adb',return_value=b'mInputShown=true') as adb,patch.object(smoke.time,'sleep'):
            smoke.fill('Password','ab',dismiss=False,verify_focus=True)
            focused.assert_called_once_with('Password')
            self.assertEqual([c.args for c in adb.call_args_list],[('shell','input','text','a'),('shell','input','text','b')])
        with patch.object(smoke.ui,'study_tap'),patch.object(smoke.ui,'adb',return_value=b'mInputShown=true') as adb,patch.object(smoke.time,'sleep'):
            smoke.fill('Note','x',dismiss=True)
            self.assertEqual([c.args for c in adb.call_args_list],[('shell','input','text','x'),('shell','dumpsys','input_method'),('shell','input','keyevent','KEYCODE_BACK')])

    def test_all_original_phase_routes(self):
        for phase,expected in [
            ("all",["setup_native","account_phase","domain_phase"]),
            ("account",["setup_native","account_phase"]),
            ("domain",["setup_native","domain_phase"]),
        ]:
            with self.subTest(phase=phase),patch.dict(os.environ,{"LIFEQUEST_NATIVE_QA_PHASE":phase}):
                calls=Mock()
                with patch.object(smoke,"setup_native",calls.setup_native),patch.object(smoke,"account_phase",calls.account_phase),patch.object(smoke,"domain_phase",calls.domain_phase):
                    smoke.run()
                    self.assertEqual([call[0] for call in calls.mock_calls],expected)
        with patch.dict(os.environ,{"LIFEQUEST_NATIVE_QA_PHASE":"invalid"}),patch.object(smoke,"setup_native") as setup:
            with self.assertRaises(ValueError):smoke.run()
            setup.assert_not_called()

    def test_all_named_domain_and_account_scenarios_are_in_partition(self):
        tree=ast.parse(Path(smoke.__file__).read_text())
        functions={node.name:node for node in tree.body if isinstance(node,ast.FunctionDef)}
        def top_level_calls(name):
            return [node.value.func.id for node in functions[name].body if isinstance(node,ast.Expr) and isinstance(node.value,ast.Call) and isinstance(node.value.func,ast.Name)]
        self.assertEqual(top_level_calls("domain_phase")[:-1],[
            "reviewed_agenda_schedule","historical_repeating_promise","prayer_break","focus_earning","passive_nag_claim","private_reminder_chat","focused_memory","focused_achievements","focused_first_plan"])
        calls=top_level_calls("account_phase")
        for required in ["profile_settings_peer","offline_agenda","quick_chat_tools","multi_day_study","relative_exam_review","native_folder_evidence","project_chat_capture"]:
            self.assertEqual(calls.count(required),1,required)

if __name__=="__main__":unittest.main()
