"""Set an isolated GitHub Android emulator's initial calendar only if needed.

This must never be run on a physical/local device or a release app. The host
wall clock is never changed. No app data is created, and alarms/focus/timers
run against the emulator's actual ticking wall clock.
"""
from datetime import datetime, timezone
import os
import re
import subprocess
import sys
import time
from nativeQaClock import safe_anchor


def adb(*args):
    return subprocess.check_output(["adb", *args], text=True, timeout=30).strip()


def verified_emulator(env=os.environ):
    if env.get("GITHUB_ACTIONS") != "true" or env.get("LIFEQUEST_QA_NATIVE_CLOCK_ANCHOR") != "1":
        raise RuntimeError("Native date preparation is only allowed in the isolated GitHub emulator job")
    rows=[line.split() for line in adb("devices").splitlines()[1:] if line.strip()]
    if len(rows)!=1 or len(rows[0])<2 or not re.fullmatch(r"emulator-\d+",rows[0][0]) or rows[0][1]!="device":
        raise RuntimeError("Expected exactly one online disposable emulator")
    serial=rows[0][0]
    if adb("-s",serial,"shell","getprop","ro.kernel.qemu")!="1" and adb("-s",serial,"shell","getprop","ro.boot.qemu")!="1":
        raise RuntimeError("Refusing to change any non-emulator clock")
    if adb("-s",serial,"shell","getprop","ro.build.type") not in ("userdebug","eng"):
        raise RuntimeError("Expected a disposable userdebug/eng emulator image")
    return serial


def sample(serial):
    start=time.time()
    device=int(adb("-s",serial,"shell","date","+%s"))
    end=time.time()
    if end-start>4:
        raise RuntimeError("Could not measure device clock within a bounded round trip")
    # date +%s truncates to seconds; add half a second as midpoint estimate.
    offset=round((device+0.5)-(start+end)/2)
    return device,offset


def configure(serial, anchor):
    if anchor is None:
        device,offset=sample(serial)
        if abs(offset)>3:
            raise RuntimeError("Emulator and host clocks already disagree by more than three seconds")
        return 0
    rooted=False
    try:
        adb("-s",serial,"root")
        rooted=True
        adb("-s",serial,"wait-for-device")
        if adb("-s",serial,"shell","id","-u")!="0":
            raise RuntimeError("Cannot verify disposable emulator clock-change permission")
        adb("-s",serial,"shell","settings","put","global","auto_time","0")
        if adb("-s",serial,"shell","settings","get","global","auto_time")!="0":
            raise RuntimeError("Could not turn off automatic time correction on disposable emulator")
        target=int(anchor.timestamp())
        # Android toybox accepts @UNIXTIME in -s. Verify kernel readback;
        # do not continue with an unverified or silently different clock.
        try:
            adb("-s",serial,"shell","date","-u","-s",f"@{target}")
        except subprocess.CalledProcessError:
            # Some Android toybox builds accept the POSIX set-time operand
            # rather than @seconds. Only the same verified disposable origin
            # may be retried, and kernel readback remains mandatory.
            device,_=sample(serial)
            if not target<=device<=target+8:
                adb("-s",serial,"shell","date","-u",anchor.strftime("%m%d%H%M%Y.%S"))
        device,_=sample(serial)
        if not target<=device<=target+8:
            raise RuntimeError("Emulator did not accept the exact QA start clock")
    finally:
        if rooted:
            adb("-s",serial,"unroot")
            adb("-s",serial,"wait-for-device")
    if adb("-s",serial,"shell","id","-u")=="0":
        raise RuntimeError("Native app QA must run without a root adb shell")
    first,offset=sample(serial)
    before=time.monotonic()
    time.sleep(2.1)
    second,after=sample(serial)
    elapsed=time.monotonic()-before
    if abs((second-first)-elapsed)>2 or abs(after-offset)>2 or not -86400<=after<=86400:
        raise RuntimeError("Emulator clock did not advance at real elapsed speed")
    observed=datetime.fromtimestamp(second,timezone.utc)
    if observed.date()!=anchor.date() or observed.hour!=anchor.hour:
        raise RuntimeError("Emulator did not retain the guarded UTC origin")
    return after


def main():
    serial=verified_emulator()
    probe=os.environ.get("LIFEQUEST_QA_NATIVE_CLOCK_PROBE")=="1"
    rollover=os.environ.get("LIFEQUEST_QA_NATIVE_CLOCK_ROLLOVER")=="1"
    phase=os.environ.get("LIFEQUEST_NATIVE_QA_PHASE")
    if probe and phase!="planning-review" or rollover and phase!="calendar-rollover" or probe and rollover:
        raise RuntimeError("Clock probe is not scoped to its dedicated isolated phase")
    host=datetime.now(timezone.utc);anchor=safe_anchor(host,probe=probe,rollover=rollover)
    offset=configure(serial,anchor)
    device=datetime.fromtimestamp(sample(serial)[0],timezone.utc)
    print(f"QA device calendar: host={host.isoformat()} device={device.isoformat()} origin={'guarded' if anchor else 'unchanged'} offset={offset}s; elapsed clock runs normally",file=sys.stderr)
    print(offset)


if __name__ == "__main__":
    main()
