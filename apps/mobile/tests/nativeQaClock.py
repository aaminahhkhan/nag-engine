"""Actual ticking time for isolated signed-in emulator tests only.

Browser tests may freeze their fixture explicitly. Native tests must never
freeze or accelerate elapsed time; a disposable emulator may start from a
safe UTC date origin, and the loopback fixture/harness use the same offset.
"""
from datetime import datetime, timezone, timedelta
import os
import re
import time

ENV = "LIFEQUEST_QA_NATIVE_CLOCK_OFFSET_SECONDS"


def native_clock_offset():
    raw = os.environ.get(ENV, "0")
    if not re.fullmatch(r"-?\d{1,5}", raw) or abs(int(raw)) > 86400:
        raise ValueError("Invalid isolated native clock offset")
    return int(raw)


def native_epoch():
    return time.time() + native_clock_offset()


def native_now():
    return datetime.fromtimestamp(native_epoch(), timezone.utc)


def safe_anchor(now, *, probe=False, rollover=False):
    """Only guard a run vulnerable to the imminent UTC date boundary.

    The 45-minute longest installed phase plus setup has generous headroom
    before midnight when starting before 22:30 UTC. Change the *origin* only,
    never the speed or any actual alarm/focus/usage interval.
    """
    z = now.astimezone(timezone.utc)
    if rollover:
        # Separate required journey deliberately crosses midnight at normal
        # speed, with enough time to open a real stale review first.
        return z.replace(hour=23,minute=45,second=0,microsecond=0)
    if not probe and (z.hour, z.minute) < (22, 30):
        return None
    return z.replace(hour=12,minute=0,second=0,microsecond=0)
