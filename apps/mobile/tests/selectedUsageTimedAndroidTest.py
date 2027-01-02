"""Pure harness guard checks: not real posted/elapsed Android evidence."""
import unittest
from selectedUsageTimedAndroidSmoke import usage_tags, validate_warning_tags, FIRST, SECOND
from agendaAndroidSmoke import extract_active_records


class TimedUsageHarnessTest(unittest.TestCase):
    def test_only_current_os_records_and_distinct_tags(self):
        dump=("Notification List:\n"
              " NotificationRecord pkg=qa tag=lq-usage-warning:100:200:1\n"
              " key=lq-usage-warning:100:200:1\n"
              " NotificationRecord tag=lq-usage-warning:100:200:2\n\n"
              "Archive: lq-usage-stop:100:200:2\n"
              "Queued: lq-usage-warning:100:400:1\n")
        self.assertEqual(usage_tags(extract_active_records(dump)),
                         {("warning",100,200,1),("warning",100,200,2)})

    def test_no_early_multiple_or_out_of_order_tags(self):
        first=("warning",100,200,1);second=("warning",100,200,2)
        validate_warning_tags(set(),0)
        validate_warning_tags({first},FIRST)
        validate_warning_tags({first,second},SECOND)
        for tags,elapsed in [({first},FIRST-1),({second},SECOND),
                             ({first,second},SECOND-1),
                             ({first,("warning",100,300,1)},SECOND),
                             ({first,second,("stop",100,200,2)},SECOND)]:
            with self.subTest(tags=tags,elapsed=elapsed),self.assertRaises(AssertionError):
                validate_warning_tags(tags,elapsed)


if __name__=="__main__":
    unittest.main()
