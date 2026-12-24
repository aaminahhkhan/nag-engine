"""Pure native QA partition check; no emulator or production service access."""
import ast
import os
from pathlib import Path
import unittest
from unittest.mock import Mock,patch
import signedInAndroidSmoke as smoke

class NativePhaseFixture(unittest.TestCase):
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
