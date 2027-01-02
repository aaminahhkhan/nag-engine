from datetime import datetime, timezone, timedelta
import os
import subprocess
import unittest
from unittest.mock import patch, Mock
import nativeQaClock as clock
import prepareNativeQaClock as prepare
import signedInFixture as fixture


class NativeQaClockTest(unittest.TestCase):
    def test_anchor_only_before_midnight_risk(self):
        for hour,minute in [(0,0),(12,0),(22,29)]:
            self.assertIsNone(clock.safe_anchor(datetime(2026,12,30,hour,minute,tzinfo=timezone.utc)))
        for hour,minute in [(22,30),(23,59)]:
            self.assertEqual(clock.safe_anchor(datetime(2026,12,30,hour,minute,tzinfo=timezone.utc)),datetime(2026,12,30,12,tzinfo=timezone.utc))

        self.assertEqual(clock.safe_anchor(datetime(2026,12,30,6,45,tzinfo=timezone.utc),probe=True),datetime(2026,12,30,12,tzinfo=timezone.utc))
        self.assertEqual(clock.safe_anchor(datetime(2026,12,30,6,45,tzinfo=timezone.utc),rollover=True),datetime(2026,12,30,23,45,tzinfo=timezone.utc))

    def test_native_clock_ticks_with_wall_time_and_refuses_bad_offset(self):
        with patch.dict(os.environ,{clock.ENV:'-41400'}),patch.object(clock.time,'time',side_effect=[1_800_000_000.0,1_800_000_002.25]):
            first=clock.native_now();second=clock.native_now()
        self.assertEqual((second-first).total_seconds(),2.25)
        self.assertEqual(first,datetime.fromtimestamp(1_800_000_000-41400,timezone.utc))
        for bad in ['NaN','1.5','86401','-86401','123456']:
            with patch.dict(os.environ,{clock.ENV:bad}):
                with self.assertRaises(ValueError): clock.native_clock_offset()

    def test_aligned_fixture_keeps_same_real_ticking_date_as_harness(self):
        host=datetime(2026,12,31,0,1,tzinfo=timezone.utc).timestamp()
        with patch.dict(os.environ,{clock.ENV:'-41400'}),patch.object(fixture,'_FROZEN_CLOCK',None),patch.object(clock.time,'time',return_value=host):
            self.assertEqual(fixture.now(),clock.native_now())
            self.assertEqual(fixture.now().date().isoformat(),'2026-12-30')
            account=fixture.account('clock-test@example.invalid','Fictional Clock')
            self.assertEqual(account['user']['created_at'],fixture.now().isoformat())
            self.assertEqual(account['profile']['onboarded_at'],fixture.now().isoformat())
        with patch.dict(os.environ,{clock.ENV:'86280'}),patch.object(fixture,'_FROZEN_CLOCK',None),patch.object(clock.time,'time',side_effect=[host,host+120]):
            self.assertEqual(fixture.now().isoformat(),'2026-12-31T23:59:00+00:00')
            self.assertEqual(fixture.now().isoformat(),'2027-01-01T00:01:00+00:00')

    def test_physical_or_non_ci_device_never_reaches_clock_change(self):
        with patch.object(prepare,'adb') as adb:
            with self.assertRaisesRegex(RuntimeError,'only allowed'):
                prepare.verified_emulator({})
            adb.assert_not_called()
        ci={'GITHUB_ACTIONS':'true','LIFEQUEST_QA_NATIVE_CLOCK_ANCHOR':'1'}
        for rows in ['List of devices attached\nR3C9 device','List of devices attached\nemulator-5554 offline','List of devices attached\nemulator-5554 device\nemulator-5556 device']:
            with patch.object(prepare,'adb',return_value=rows) as adb:
                with self.assertRaisesRegex(RuntimeError,'exactly one'):
                    prepare.verified_emulator(ci)
                adb.assert_called_once_with('devices')
        with patch.object(prepare,'adb',side_effect=['List of devices attached\nemulator-5554 device','0','0']):
            with self.assertRaisesRegex(RuntimeError,'non-emulator'):
                prepare.verified_emulator(ci)
        with patch.object(prepare,'adb',side_effect=['List of devices attached\nemulator-5554 device','1','user']):
            with self.assertRaisesRegex(RuntimeError,'userdebug'):
                prepare.verified_emulator(ci)

    def test_ordinary_safe_clock_not_modified(self):
        with patch.object(prepare,'sample',return_value=(1_800_000_000,1)),patch.object(prepare,'adb') as adb:
            self.assertEqual(prepare.configure('emulator-5554',None),0)
            adb.assert_not_called()
        with patch.object(prepare,'sample',return_value=(1_800_000_000,4)):
            with self.assertRaisesRegex(RuntimeError,'already disagree'):
                prepare.configure('emulator-5554',None)

    def test_guarded_emulator_preflight_checks_exact_origin_and_unroots(self):
        anchor=datetime(2026,12,30,12,tzinfo=timezone.utc);target=int(anchor.timestamp())
        def command(*args):
            if args[-2:]==('id','-u'):return '0' if not unrooted[0] else '2000'
            if args[-1]=='auto_time':return '0'
            if args[-1]=='unroot':unrooted[0]=True
            return ''
        unrooted=[False]
        with patch.object(prepare,'adb',side_effect=command) as adb,patch.object(prepare,'sample',side_effect=[(target+1,-41400),(target+4,-41400),(target+6,-41400)]),patch.object(prepare.time,'sleep'),patch.object(prepare.time,'monotonic',side_effect=[10,12.1]):
            self.assertEqual(prepare.configure('emulator-5554',anchor),-41400)
            arguments=[x.args[2:] for x in adb.call_args_list]
            self.assertIn(('shell','date','-u','-s',f'@{target}'),arguments)
            self.assertIn(('unroot',),arguments)
        unrooted=[False]
        with patch.object(prepare,'adb',side_effect=command) as adb,patch.object(prepare,'sample',return_value=(target+50,-41400)):
            with self.assertRaisesRegex(RuntimeError,'exact QA start clock'):
                prepare.configure('emulator-5554',anchor)
            self.assertIn(('unroot',),[x.args[2:] for x in adb.call_args_list])

    def test_exact_posix_fallback_only_for_the_same_guarded_origin(self):
        anchor=datetime(2026,12,30,12,tzinfo=timezone.utc);target=int(anchor.timestamp());unrooted=[False]
        def command(*args):
            if args[-2:]==('id','-u'):return '2000' if unrooted[0] else '0'
            if args[-1]=='auto_time':return '0'
            if args[-1]=='unroot':unrooted[0]=True
            if args[-2:]==('-s',f'@{target}'):raise subprocess.CalledProcessError(1,args)
            return ''
        with patch.object(prepare,'adb',side_effect=command) as adb,patch.object(prepare,'sample',side_effect=[(target+500,-41000),(target+1,-41400),(target+4,-41400),(target+6,-41400)]),patch.object(prepare.time,'sleep'),patch.object(prepare.time,'monotonic',side_effect=[10,12.1]):
            self.assertEqual(prepare.configure('emulator-5554',anchor),-41400)
            self.assertIn(('shell','date','-u',anchor.strftime('%m%d%H%M%Y.%S')),[x.args[2:] for x in adb.call_args_list])

    def test_guard_rejects_a_frozen_or_jumping_emulator(self):
        anchor=datetime(2026,12,30,12,tzinfo=timezone.utc);target=int(anchor.timestamp());unrooted=[False]
        def command(*args):
            if args[-2:]==('id','-u'):return '2000' if unrooted[0] else '0'
            if args[-1]=='auto_time':return '0'
            if args[-1]=='unroot':unrooted[0]=True
            return ''
        for third in [(target+4,-41402),(target+30,-41375)]:
            unrooted[0]=False
            with patch.object(prepare,'adb',side_effect=command),patch.object(prepare,'sample',side_effect=[(target+1,-41400),(target+4,-41400),third]),patch.object(prepare.time,'sleep'),patch.object(prepare.time,'monotonic',side_effect=[10,12.1]):
                with self.assertRaisesRegex(RuntimeError,'real elapsed speed'):
                    prepare.configure('emulator-5554',anchor)

if __name__=='__main__':unittest.main()
