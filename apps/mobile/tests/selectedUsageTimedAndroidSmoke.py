"""Opt-in isolated Android QA: REAL 20/30-minute warning posts and break.

No event injection, clock shifts, shortened policy intervals or mock receipt.
Only com.android.settings on the disposable Agenda QA emulator is selected.
A long job runs on explicitly marked review checkpoints, not every push.
"""
import json
import re
import sys
import time
from pathlib import Path
import agendaAndroidSmoke as ui

FIRST=20*60
SECOND=30*60
GRACE=60
POLL=10
TARGET="com.android.settings"
TAG=re.compile(r"lq-usage-(warning|stop):(\d+):(\d+):([12])(?!\d)")


def usage_tags(records):
    """Distinct currently active tags; archived and queued records excluded
    by the actual OS notification-list reader."""
    return {(kind,int(epoch),int(episode),int(stage))
            for kind,epoch,episode,stage in TAG.findall(records)}


def validate_warning_tags(tags,elapsed):
    if not tags:return
    scopes={(epoch,episode) for _,epoch,episode,_ in tags}
    assert len(scopes)==1,"Unexpected multiple active usage episodes"
    epoch,episode=next(iter(scopes))
    assert epoch<=episode,"Invalid receipt identity"
    assert ("warning",epoch,episode,1) in tags,"Stage two/stop without actual first post"
    assert elapsed>=FIRST,"First warning observed early"
    if ("warning",epoch,episode,2) in tags:
        assert elapsed>=SECOND,"Second warning observed early"
    if any(kind=="stop" for kind,_,_,_ in tags):
        raise AssertionError("Break response while selected app still foreground")


def restore_setting(namespace,key,value):
    if value=="null":ui.adb("shell","settings","delete",namespace,key)
    else:ui.adb("shell","settings","put",namespace,key,value)


def assert_foreground(package):
    actual=ui.foreground_package(ui.adb("shell","dumpsys","window").decode(errors="replace"))
    assert actual==package,f"Unexpected isolated emulator foreground: {actual!r}"


def wait_real_posts(start):
    seen=set()
    evidence=[]
    deadline=start+SECOND+100
    while time.monotonic()<deadline:
        assert_foreground(TARGET)
        records=ui.active_notification_records()
        elapsed=time.monotonic()-start
        assert "LifeQuest app-use check active" in records,"Visible service stopped before threshold"
        tags=usage_tags(records)
        validate_warning_tags(tags,elapsed)
        assert seen.issubset(tags),"Previously observed warning vanished while still in selected app"
        new=tags-seen
        if new:
            assert "LifeQuest · X" in records,"Missing live warning title in actual OS records"
            for tag in sorted(new):
                _,_,episode,stage=tag
                assert elapsed<=(FIRST if stage==1 else SECOND)+100,"Actual post missed bounded observation window"
                wall_seconds=int(ui.adb("shell","date","+%s").decode().strip())
                # Device's whole-second timestamp can round down by <1s.
                # Use monotonic elapsed AND device tag bounds, never change clocks.
                assert wall_seconds*1000+999-episode>=(FIRST if stage==1 else SECOND)*1000
                evidence.append({"tag":tag,"elapsedSeconds":round(elapsed,3),"deviceEpochSeconds":wall_seconds})
            seen=tags
            (ui.OUTPUT/"timed-warning-posts.json").write_text(json.dumps(evidence,indent=2))
            (ui.OUTPUT/"timed-active-notification-records.txt").write_text(records)
            print(f"Observed actual warning stage(s) {[t[-1] for t in new]} after {elapsed:.1f} seconds",flush=True)
        if len(seen)==2:
            return seen
        if elapsed>=FIRST+100 and not seen:
            raise AssertionError("No actual 20-minute post within bounded poll allowance")
        time.sleep(POLL)
    raise AssertionError("No actual 30-minute post within bounded poll allowance")


def wait_break_post(start,warnings):
    first=next(t for t in warnings if t[-1]==1)
    expected=("stop",first[1],first[2],2)
    deadline=start+GRACE+100
    while time.monotonic()<deadline:
        assert_foreground(ui.PACKAGE)
        records=ui.active_notification_records()
        assert "LifeQuest app-use check active" in records,"Visible service ended before verified break"
        tags=usage_tags(records)
        assert warnings.issubset(tags),"Prior posts no longer active before break"
        unexpected=tags-warnings-{expected}
        assert not unexpected,f"Unexpected extra reminder tags: {unexpected}"
        if expected in tags:
            elapsed=time.monotonic()-start
            assert elapsed>=GRACE,"Break response posted before sustained departure"
            assert "You stepped away." in records,"Actual break notification text missing"
            (ui.OUTPUT/"timed-break-notification-records.txt").write_text(records)
            (ui.OUTPUT/"timed-break-result.json").write_text(json.dumps({"tag":expected,"elapsedSeconds":round(elapsed,3)}))
            print(f"Observed actual break response after {elapsed:.1f} seconds",flush=True)
            return
        time.sleep(POLL)
    raise AssertionError("No actual sustained-break response within bounded poll allowance")


def run(apk):
    ui.OUTPUT=Path("/tmp/lifequest-usage-timed-android")
    ui.OUTPUT.mkdir(parents=True,exist_ok=True)
    # Refuse an arbitrary package or a physical device. The workflow installs
    # exclusively the Agenda QA APK on its own fresh emulator.
    serial=ui.adb("get-serialno").decode().strip()
    assert serial.startswith("emulator-"),"Timed usage QA requires isolated Android emulator"
    assert ui.PACKAGE=="com.aaminahhkhan.lifequest.agendaqa"
    assert ui.adb("shell","getprop","ro.kernel.qemu").strip()==b"1","Not an Android emulator"
    stay=ui.adb("shell","settings","get","global","stay_on_while_plugged_in").decode().strip()
    timeout=ui.adb("shell","settings","get","system","screen_off_timeout").decode().strip()
    try:
        ui.adb("install","-r",apk)
        assert ui.adb("shell","pm","path",ui.PACKAGE).strip(),"QA APK missing"
        ui.adb("shell","settings","put","global","stay_on_while_plugged_in","7")
        ui.adb("shell","settings","put","system","screen_off_timeout","2400000")
        ui.prepare_selected_usage_session()
        ui.scroll_tap("Start live break reminders")
        ui.wait_usage_service(True)
        ui.scroll_find("Live status: active",exact=False)
        ui.capture("timed-explicit-live-consent")
        assert not usage_tags(ui.active_notification_records())
        start=time.monotonic()
        ui.adb("shell","am","start","-W","-a","android.settings.SETTINGS")
        warnings=wait_real_posts(start)
        departure=time.monotonic()
        ui.adb("shell","am","start","-W","-n",f"{ui.PACKAGE}/.MainActivity")
        wait_break_post(departure,warnings)
        ui.stop_usage_from_tray()
        ui.wait_usage_service(False)
        ui.adb("shell","cmd","statusbar","collapse")
        assert not usage_tags(ui.active_notification_records()),"Live warning remained after tray Stop"
        ui.scroll_tap("Review posted reminders")
        ui.scroll_find("Live status: off",exact=False)
        ui.scroll_find("2 posted reminders")
        ui.scroll_find("Second break reminder posted")
        ui.scroll_find("X posted a response after a verified break",exact=False)
        ui.capture("timed-posted-and-break-review")
        ui.scroll_find("First break reminder posted")
        ui.capture("timed-first-post-review")
        ui.scroll_tap("Close reminder review")
        ui.scroll_tap("Stop and remove selection")
        ui.scroll_find("Private session stopped.",exact=False)
        print("PASS: real 20-minute and 30-minute Android posts, sustained departure response, exact reviewed OS receipts and tray cancellation",flush=True)
        (ui.OUTPUT/"timed-result.txt").write_text("PASS\n")
    except Exception:
        ui.record_failure("timed-selected-usage")
        (ui.OUTPUT/"timed-live-state.txt").write_bytes(ui.adb("logcat","-d","-s","LifeQuestUsage:I","*:S"))
        (ui.OUTPUT/"timed-result.txt").write_text("FAIL\n")
        raise
    finally:
        # Always stop or revoke the isolated selection even if a real
        # lifecycle/transport assertion failed. Restore test device settings.
        for args in [("shell","cmd","statusbar","collapse"),
                     ("shell","am","force-stop",ui.PACKAGE),
                     ("shell","cmd","appops","set",ui.PACKAGE,"GET_USAGE_STATS","ignore")]:
            try:ui.adb(*args)
            except Exception as error:print(f"Cleanup failed: {error}",file=sys.stderr)
        restore_setting("global","stay_on_while_plugged_in",stay)
        restore_setting("system","screen_off_timeout",timeout)


if __name__=="__main__":
    run(sys.argv[1])
