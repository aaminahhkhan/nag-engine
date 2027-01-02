"""Exercise the isolated Agenda fixture through the Android accessibility tree."""
from datetime import datetime, timedelta, timezone
import re
import base64
import binascii
import os
import subprocess
import sys
import time
import traceback
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "com.aaminahhkhan.lifequest.agendaqa"
def snapshot_command_args(*, plane_tap=None):
    # The signed-in harness selects its own package after importing this module.
    return (
        "am", "instrument", "-w", "-r", "-e", "lifequest_package", PACKAGE,
        *(("-e", "lifequest_plane_tap", f"{plane_tap[0]},{plane_tap[1]}") if plane_tap is not None else ()),
        "com.aaminahhkhan.lifequest.qasnapshot/.SnapshotInstrumentation",
    )
OUTPUT = Path("/tmp/lifequest-agenda-android")
_live_snapshot_until = 0.0


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=45)


def read_ime_visibility():
    """Read-only IME visibility. Offline emulator transport is not an app
    failure or permission to replay typed text. Retry only this observation."""
    try:
        return adb("shell","dumpsys","input_method")
    except subprocess.CalledProcessError:
        print("IME read failed; checking emulator transport before one read-only retry",flush=True)
        subprocess.check_output(["adb","wait-for-device"],timeout=30)
        actual=foreground_package(adb("shell","dumpsys","window").decode(errors="replace"))
        if actual!=PACKAGE:raise AssertionError("Emulator returned to a different foreground app; no key was sent")
        return adb("shell","dumpsys","input_method")



def wait_for_room_keyboard(visible):
    # The input-method service can claim its view is shown even after the
    # displayed IME insets have been removed and the composer has expanded.
    deadline = time.monotonic() + 8
    while time.monotonic() < deadline:
        window_dump = adb("shell", "dumpsys", "window").decode(errors="replace")
        if foreground_package(window_dump) != PACKAGE:
            raise AssertionError("Letter composer lost the foreground while checking the Android keyboard")
        sources = re.findall(r"mSource=InsetsSource [^\n]*?\btype=ime\b[^\n]*?\bvisible=(true|false)\b", window_dump)
        if len(sources) == 1 and (sources[0] == "true") == visible:
            return
        time.sleep(.25)
    expected = "show" if visible else "close"
    raise AssertionError(f"Letter keyboard did not {expected} in the actual Android window")


def foreground_package(window_dump):
    """Use the actual current window, not an installed app or task back stack."""
    # Android 36 prints mCurrentFocus in the display/root part of the
    # full window dump, not in the "windows" subcommand. FocusedApp alone
    # can remain cached while a different system window owns focus.
    for line in window_dump.splitlines():
        if "mCurrentFocus=" not in line:continue
        match=re.search(r"\bu\d+\s+([A-Za-z0-9_.]+)/",line)
        if match:return match[1]
    return None


def wait_for_plane_home_launcher():
    launchers = ("com.google.android.apps.nexuslauncher", "com.android.launcher3")
    deadline = time.monotonic() + 3
    while True:
        foreground = foreground_package(adb("shell", "dumpsys", "window").decode(errors="replace"))
        if foreground in launchers:
            return foreground
        if foreground not in (None, PACKAGE) or time.monotonic() >= deadline:
            raise AssertionError(f"Home did not expose the Android launcher: {foreground!r}")
        time.sleep(.15)


def pending_qa_focus(window_dump, package):
    """A system transition can hold the exact QA ActivityRecord without a
    current window. This is permission to observe longer, never foreground
    acceptance or permission to send input/relaunch the app."""
    focus=[line.strip() for line in window_dump.splitlines() if "mCurrentFocus=" in line]
    apps=[line.strip() for line in window_dump.splitlines() if "mFocusedApp=" in line]
    if focus!=["mCurrentFocus=null"] or len(apps)!=1:return False
    match=re.search(r"\bu\d+\s+([A-Za-z0-9_.]+)/",apps[0])
    return bool(match and match[1]==package)


def launch_error(output):
    return bool(re.search(r"(?im)^\s*(?:Error(?: type [0-9]+)?[: ]|Exception|SecurityException)",output))


def new_crash_exit(before,after):
    """A new recorded crash/ANR must never be hidden by a launch retry."""
    previous=set(before.splitlines())
    return any(line not in previous and re.search(r"(?i)reason=.*(?:CRASH|ANR|SIGNALED)",line) for line in after.splitlines())


def launch_clean_qa():
    # Only the isolated test app is affected. HOME + force-stop + new-task /
    # clear-task flags reset the activity stack, not saved local records.
    adb("shell","input","keyevent","KEYCODE_HOME")
    adb("shell","am","force-stop",PACKAGE)
    baseline=adb("shell","dumpsys","activity","exit-info",PACKAGE).decode(errors="replace")
    OUTPUT.mkdir(parents=True,exist_ok=True)
    log=OUTPUT/"launch-attempts.txt"
    for attempt in range(1,3):
        started=time.monotonic()
        try:
            output=adb("shell","am","start","-W","-f","0x10008000","-n",f"{PACKAGE}/.MainActivity").decode(errors="replace")
        except subprocess.TimeoutExpired as err:
            partial=err.output or b""
            output="ADB am start timed out after 45 seconds; "+(partial.decode(errors="replace") if isinstance(partial,bytes) else str(partial))
        with log.open("a",encoding="utf-8") as f:f.write(f"{PACKAGE} launch {attempt} elapsed={time.monotonic()-started:.2f}s\n{output}\n")
        if launch_error(output):raise AssertionError("Native activity launch returned an explicit error: "+output[:500])
        def observe_foreground(seconds, pending_only=False):
            deadline=time.monotonic()+seconds
            foreground=None;dump=""
            while time.monotonic()<deadline:
                dump=adb("shell","dumpsys","window").decode(errors="replace")
                foreground=foreground_package(dump)
                if foreground==PACKAGE:
                    after=adb("shell","dumpsys","activity","exit-info",PACKAGE).decode(errors="replace")
                    if new_crash_exit(baseline,after):
                        raise AssertionError("Native QA activity recorded a crash/ANR during launch")
                    with log.open("a",encoding="utf-8") as f:f.write("Verified foreground QA activity.\n")
                    return foreground,dump
                if pending_only and not pending_qa_focus(dump,PACKAGE):break
                time.sleep(.4)
            return foreground,dump
        foreground,dump=observe_foreground(8)
        if foreground==PACKAGE:return
        after=adb("shell","dumpsys","activity","exit-info",PACKAGE).decode(errors="replace")
        crashed=new_crash_exit(baseline,after)
        # Exact f85f8be care artifact 18104583345: null current focus,
        # exact QA focused ActivityRecord, black screenshot and SystemUI
        # initialization/lock contention, no app crash. Allow one bounded
        # observation of that pending window, not another launch or input.
        if not crashed and foreground is None and pending_qa_focus(dump,PACKAGE):
            with log.open("a",encoding="utf-8") as f:f.write("Exact pending QA ActivityRecord; observing up to 25 additional seconds without input.\n")
            foreground,dump=observe_foreground(25,pending_only=True)
            if foreground==PACKAGE:return
            after=adb("shell","dumpsys","activity","exit-info",PACKAGE).decode(errors="replace")
            crashed=new_crash_exit(baseline,after)
        with log.open("a",encoding="utf-8") as f:f.write(f"Foreground after launch {attempt}: {foreground or 'unknown'}; new crash/ANR={crashed}\n")
        # One retry is allowed only for a verified launcher still on top,
        # and no evidence of a new app crash/ANR. This does not satisfy any
        # product assertion: callers must still see the actual app content.
        if attempt==1 and foreground in ("com.google.android.apps.nexuslauncher","com.android.launcher3") and not crashed:
            print("Native launch left the launcher foreground; retrying the exact QA activity once",flush=True)
            continue
        raise AssertionError(f"Native QA activity did not become foreground: {foreground or 'unknown'}; new crash/ANR={crashed}")


def live_qa_tree():
    # Only enabled in the isolated CI emulator with a standalone instrumentation
    # package. Platform UiAutomation reads the real foreground accessibility
    # tree without waiting for a running countdown to become idle.
    return parse_live_qa_tree(adb("shell", *snapshot_command_args()).decode(errors="replace"))


def parse_live_qa_tree(output):
    match=re.search(r"^INSTRUMENTATION_RESULT: lifequest_xml=([A-Za-z0-9+/=]+)\s*$",output,re.M)
    if not match or not re.search(r"^INSTRUMENTATION_CODE: -1\s*$",output,re.M):
        raise ET.ParseError("No fresh instrumented QA snapshot")
    try:root=ET.fromstring(base64.b64decode(match.group(1),validate=True))
    except (ValueError,binascii.Error,ET.ParseError) as err:raise ET.ParseError("Invalid instrumented QA snapshot") from err
    nodes=list(root.iter("node"))
    if root.tag!="hierarchy" or root.get("source")!="qa-live" or not nodes or any(n.get("package")!=PACKAGE for n in nodes):
        raise ET.ParseError("Instrumented snapshot belongs to a different window")
    return root


def ui_tree():
    global _live_snapshot_until
    live_enabled=os.environ.get("LIFEQUEST_QA_LIVE_SNAPSHOT")=="1"
    if live_enabled and time.monotonic()<_live_snapshot_until:
        try:return live_qa_tree()
        except (subprocess.CalledProcessError,ET.ParseError):_live_snapshot_until=0.0
    # uiautomator sometimes returns a zero exit status after "could not get
    # idle state", leaving an old hierarchy file intact. Never use stale
    # coordinates. Retry only fresh dumps; keep actual UI failures visible.
    path = "/sdcard/lifequest-agenda.xml"
    last = None
    for _ in range(3):
        try:
            adb("shell", "rm", "-f", path)
            output = adb("shell", "uiautomator", "dump", path)
            if b"error" in output.lower():
                raise ET.ParseError("Native hierarchy dump failed")
            return ET.fromstring(adb("shell", "cat", path))
        except (subprocess.CalledProcessError, ET.ParseError) as err:
            last = err
            if live_enabled:
                try:
                    root=live_qa_tree()
                    _live_snapshot_until=time.monotonic()+30
                    print("Used fresh QA live accessibility snapshot after idle failure",flush=True)
                    return root
                except (subprocess.CalledProcessError,ET.ParseError) as live_err:
                    last=live_err
            time.sleep(.15)
    raise ET.ParseError("Could not obtain a fresh native hierarchy") from last


def visible_bounds(node):
    values = list(map(int, re.findall(r"\d+", node.get("bounds", ""))))
    if len(values) != 4:
        return None
    left, top, right, bottom = values
    if left >= right or top >= bottom:
        return None
    return left, top, right, bottom


def matching_node(tree, label, *, exact, checkable, min_height=1):
    for node in tree.iter("node"):
        values = [node.get("text", ""), node.get("content-desc", "")]
        matches = label in values if exact else any(label in value for value in values)
        bounds = visible_bounds(node)
        if matches and (not checkable or node.get("checkable") == "true") and bounds and bounds[3] - bounds[1] >= min_height:
            return node
    return None


def find(label, *, exact=True, checkable=False, timeout=30):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            node = matching_node(ui_tree(), label, exact=exact, checkable=checkable)
        except (subprocess.CalledProcessError, ET.ParseError):
            continue
        if node is not None:
            return node
    raise AssertionError(f"Android Agenda did not show {label!r}")


def swipe_agenda_list(tree, *, down):
    for node in tree.iter("node"):
        if node.get("class") != "android.widget.ScrollView" or node.get("scrollable") != "true":
            continue
        bounds = visible_bounds(node)
        if bounds is None:
            continue
        left, top, right, bottom = bounds
        x = (left + right) // 2
        first, last = top + (bottom-top)//5, bottom - (bottom-top)//5
        begin, end = (last, first) if down else (first, last)
        adb("shell", "input", "swipe", str(x), str(begin), str(x), str(end), "450")
        return True
    return False


def touch(node):
    left, top, right, bottom = visible_bounds(node)
    adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))


def tap(label, *, exact=True, checkable=False):
    touch(find(label, exact=exact, checkable=checkable))


def tap_clickable_ancestor(label, capture_prefix='medication'):
    # API 36 groups the three alerts. A collapsed preview contains child
    # title text, but its child row is NOT clickable. The clickable ancestor
    # is the group summary, which does not carry the medication payload.
    # Evidence fd4bc3d: the medication record remained after a summary tap.
    expanded = False
    shade_reopens = 0
    for attempt in range(9):
        tree = ui_tree()
        capture(f"{capture_prefix}-shade-{attempt}")
        (OUTPUT / f"{capture_prefix}-shade-{attempt}.xml").write_bytes(ET.tostring(tree))
        # After KEYCODE_WAKEUP the emulator may still be on the launcher.
        # The first expand-notifications command can be lost during the
        # lock-screen transition (actual 52202515323 failure screenshot).
        # Wait for a *fresh* shade hierarchy; never tap a launcher badge.
        shade = any(n.get("package")=="com.android.systemui" and
                    n.get("resource-id","").endswith((":id/notification_stack_scroller",":id/expandableNotificationRow"))
                    for n in tree.iter("node"))
        if not shade and shade_reopens < 3:
            shade_reopens += 1
            adb("shell","cmd","statusbar","expand-notifications")
            time.sleep(0.8)
            continue
        parents = {child: parent for parent in tree.iter("node") for child in parent}
        node = next((n for n in tree.iter("node")
                     if n.get("package") == "com.android.systemui"
                     and n.get("text") == label and visible_bounds(n)), None)
        row = node
        while row is not None and not row.get("resource-id", "").endswith(":id/expandableNotificationRow"):
            row = parents.get(row)
        # Never climb past the nearest child row when deciding to click.
        if row is not None and row.get("clickable") == "true" and visible_bounds(row):
            touch(node)
            return
        if row is not None:
            group = parents.get(row)
            while group is not None and not group.get("resource-id", "").endswith(":id/expandableNotificationRow"):
                group = parents.get(group)
            if group is not None and not expanded:
                expand = next((child for child in group.iter("node")
                               if child.get("resource-id", "").endswith(":id/expand_button")
                               and child.get("content-desc", "").lower() == "expand"
                               and child.get("clickable") == "true" and visible_bounds(child)), None)
                if expand is not None:
                    touch(expand)
                    expanded = True
                    time.sleep(0.8)
                    continue
        # Expanded children can extend past the bottom of a short emulator.
        # Scroll the notification stack and look for the exact child again.
        if expanded:
            stack = next((n for n in tree.iter("node") if n.get("resource-id", "").endswith(":id/notification_stack_scroller") and visible_bounds(n)),None)
            if stack is not None:
                left,top,right,bottom=visible_bounds(stack)
                x=(left+right)//2
                adb("shell","input","swipe",str(x),str(top+(bottom-top)*4//5),str(x),str(top+(bottom-top)//3),"450")
                time.sleep(0.5)
                continue
        raise AssertionError(f"Android notification shade did not expose an exact child for {label!r}")
    raise AssertionError(f"Could not expand and tap the exact Android notification child {label!r}")


def undo_completed_task(label):
    # Completing a task intentionally re-sorts it below pending work. On a
    # short screen its row is no longer in the accessibility tree until scrolled.
    for _ in range(5):
        tree = ui_tree()
        node = matching_node(tree, label, exact=False, checkable=True)
        if node is not None:
            assert node.get("checked") == "true", "Undo must target the completed occurrence"
            touch(node)
            break
        if not swipe_agenda_list(tree, down=True):
            raise AssertionError("Agenda list could not scroll to the completed task")
    else:
        raise AssertionError(f"Completed task {label!r} remained missing after scrolling")
    for _ in range(5):
        tree = ui_tree()
        if matching_node(tree, "0 of 5 done", exact=True, checkable=False) is not None:
            return
        if not swipe_agenda_list(tree, down=False):
            break
    find("0 of 5 done")


def capture(name):
    (OUTPUT / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p"))


def active_notification_records():
    dump = adb("shell", "dumpsys", "notification", "--noredact", "--package", PACKAGE).decode(
        "utf-8", errors="replace"
    )
    return extract_active_records(dump)


def extract_active_records(dump):
    # Only current OS records count. Archive, queued entries, and suggested/logged
    # notifications cannot prove that a notification actually reached the tray.
    start = re.search(r"(?m)^[ \t]*Notification List:[ \t]*$", dump)
    if not start:
        return ""
    return re.split(r"(?m)^[ \t]*$", dump[start.end():].lstrip("\n"), maxsplit=1)[0]


def wait_for_sleep_reminders(timeout=150, interval=0.5):
    expected = ("QA moved reminder", "Time for your study session.", "LifeQuest medication reminder")
    seen = {}
    wakefulness = None
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        records = active_notification_records()
        assert "QA original reminder" not in records, "The replaced reminder posted"
        new = [label for label in expected if label in records and label not in seen]
        if new:
            power = adb("shell", "dumpsys", "power").decode("utf-8", errors="replace")
            asleep = re.search(r"mWakefulness=(Asleep|Dozing)", power)
            assert asleep, "Notification posted without verification of screen sleep"
            wakefulness = asleep.group(0)
            for label in new:
                seen[label] = wakefulness + "\n" + records
            # Save evidence even if only one reminder arrives before the timeout.
            (OUTPUT / "reminders-posted.txt").write_text(
                "\n\n".join(label + "\n" + snapshot for label, snapshot in seen.items()),
                encoding="utf-8",
            )
            if len(seen) == len(expected):
                return
        time.sleep(interval)
    missing = ", ".join(label for label in expected if label not in seen)
    raise AssertionError(f"Did not observe these Android notifications while asleep: {missing}")


def reminder_smoke():
    permission = "android.permission.POST_NOTIFICATIONS"
    adb("shell", "pm", "revoke", PACKAGE, permission)
    adb("shell", "pm", "set-permission-flags", PACKAGE, permission, "user-set", "user-fixed")
    # The preceding real usage test opened Android Settings. A plain start
    # can restore that external activity's task on top (2a9ca12 evidence).
    # Start the app's own clean activity; never treat Settings as Agenda.
    launch_clean_qa()
    if wait_either(["Agenda", "Android reminder QA"]) == "Agenda":
        tap("Home", exact=False)
    find("Android reminder QA")
    find("Background task: registered", exact=False)
    tap("Schedule original reminder")
    find("Notifications blocked · 0 queued")
    capture("notifications-denied")
    assert "QA original reminder" not in active_notification_records()

    adb("shell", "pm", "clear-permission-flags", PACKAGE, permission, "user-fixed")
    adb("shell", "pm", "grant", PACKAGE, permission)
    adb("shell", "cmd", "appops", "set", PACKAGE, "SCHEDULE_EXACT_ALARM", "allow")
    tap("Schedule original reminder")
    find("Original scheduled · 1 queued")
    tap("Move reminder and add study control")
    find("Replacement scheduled · 3 queued")
    capture("notifications-replacement")
    # The new game-only break must not trap a real OS health notification.
    tap("Start X break QA")
    find("Give me a minute.")
    find("Open Agenda")
    find("Open health log")
    capture("cooldown-before-medication-tray")

    adb("shell", "input", "keyevent", "KEYCODE_HOME")
    adb("shell", "input", "keyevent", "KEYCODE_SLEEP")
    try:
        # An OEM or notification listener may clear one before the other posts.
        # Require independent OS evidence for both, not coexistence in the tray.
        wait_for_sleep_reminders()
        print("PASS: Android API 36 blocked permission, restored it, replaced a task reminder, "
              "and posted task, study and medication reminders with the screen asleep")
    finally:
        adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")
    adb("shell", "wm", "dismiss-keyguard")
    adb("shell", "cmd", "statusbar", "expand-notifications")
    assert "LifeQuest medication reminder" in active_notification_records(), "Expected actual active medication alert"
    tap_clickable_ancestor("LifeQuest medication reminder")
    deadline=time.monotonic()+10
    while "LifeQuest medication reminder" in active_notification_records() and time.monotonic()<deadline:
        time.sleep(0.25)
    remaining=active_notification_records()
    (OUTPUT / "medication-after-tap.txt").write_text(remaining, encoding="utf-8")
    assert "LifeQuest medication reminder" not in remaining, "The exact AUTO_CANCEL medication alert was not opened"
    find("Medication & supplements")
    find("Opened medication reminder", exact=False)
    find("Fictional QA item")
    capture("medication-notification-opened")
    # The 320px native viewport originally clipped the action. Scroll the
    # real medication screen as a person would; never tap a clipped row.
    for _ in range(5):
        tree=ui_tree()
        node=matching_node(tree,"Not sure: Fictional QA item",exact=False,checkable=False)
        bounds=visible_bounds(node) if node is not None else None
        if bounds and bounds[3]-bounds[1]>=32:
            touch(node)
            break
        if not swipe_agenda_list(tree,down=True):
            raise AssertionError("Medication action could not be scrolled into view")
    else:
        raise AssertionError("Exact medication outcome was not visible")
    find("· Not sure", exact=False)
    for _ in range(5):
        tree=ui_tree()
        if matching_node(tree,"Correction history",exact=True,checkable=False) is not None:
            break
        if not swipe_agenda_list(tree,down=True):
            raise AssertionError("Medication correction history was not visible")
    else:
        raise AssertionError("Saved medication outcome was not in history")
    capture("medication-outcome-during-break")
    print("PASS: actual medication tray notification bypassed the isolated X break and opened the saved item for recording")
    tap("Home", exact=True)
    find("Android reminder QA")
    # A real delayed notification must open its previous day, not today's slot.
    for _ in range(5):
        tree=ui_tree()
        button=matching_node(tree,"Schedule delayed medication QA",exact=True,checkable=False)
        if button is not None:
            touch(button)
            break
        if not swipe_agenda_list(tree,down=True):
            raise AssertionError("Delayed notification control unavailable")
    else:
        raise AssertionError("Delayed notification control could not be reached")
    # Result can be above the control after scrolling.
    tree=ui_tree()
    swipe_agenda_list(tree,down=False)
    scheduled=find("Delayed control scheduled ·",exact=False)
    scheduled_text=scheduled.get("text","")+" "+scheduled.get("content-desc","")
    previous_day=re.search(r"\d{4}-\d{2}-\d{2}",scheduled_text).group(0)
    deadline=time.monotonic()+30
    while "QA delayed medication reminder" not in active_notification_records():
        if time.monotonic()>deadline:
            raise AssertionError("Delayed control did not reach the Android notification service")
        time.sleep(0.25)
    adb("shell","cmd","statusbar","expand-notifications")
    tap_clickable_ancestor("QA delayed medication reminder")
    find("Opened medication reminder for 21:00 on "+previous_day,exact=False)
    find("Fictional delayed item")
    for _ in range(5):
        tree=ui_tree()
        assert matching_node(tree,"Snoozed: Fictional delayed item",exact=False,checkable=False) is None
        assert matching_node(tree,"Taken: Fictional delayed item at 09:00",exact=True,checkable=False) is None
        node=matching_node(tree,"Not sure: Fictional delayed item at 21:00",exact=True,checkable=False)
        bounds=visible_bounds(node) if node is not None else None
        if bounds and bounds[3]-bounds[1]>=32:
            touch(node)
            break
        if not swipe_agenda_list(tree,down=True):
            raise AssertionError("Delayed exact slot unavailable")
    else:
        raise AssertionError("Delayed slot action could not be reached")
    find("21:00 · Not sure")
    capture("medication-delayed-exact-slot")
    print("PASS: delayed tray notification retained its historical date and exact time, with no snooze offered")
    tap("Home",exact=True)
    find("Android reminder QA")


def smoke():
    adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")
    find("Agenda")
    find("0 of 5 done")
    capture("today")
    tap("Draft the Grade 10 test", exact=False, checkable=True)
    find("1 of 5 done")
    tap("Filter & find")
    # On the 320px installed QA display the expanded rows extend below the
    # list viewport. The ae95930 artifact shows the launcher, no app crash,
    # after the earlier unscrolled tap. Bring each control into the actual
    # scrolling viewport before touching it; keep the same strict counts.
    scroll_find("Filter & find")
    capture("agenda-filters-open")
    scroll_tap("Show done tasks")
    scroll_find("Showing 1 of 5 tasks")
    capture("agenda-filter-done")
    undo_completed_task("Draft the Grade 10 test")
    scroll_find("No matching tasks")
    scroll_tap("Clear task filters")
    scroll_tap("Find tasks")
    # Search is a single-line input with an IME Search action. On b2be258
    # the keyboard was still transitioning when study_input sent BACK; the
    # log shows that key closed MainActivity, not the keyboard (no crash).
    # Submit the actual focused search field instead of navigating Back.
    agenda_search("Grade 10")
    scroll_find("Showing 1 of 5 tasks")
    scroll_find("Draft the Grade 10 test",exact=False)
    assert find("Draft the Grade 10 test",exact=False,checkable=True).get("checked")=="false"
    capture("agenda-task-search")
    scroll_tap("Clear task filters")
    scroll_find("0 of 5 done")

    tap("Plan or rest", exact=False)
    tap("Rest")
    find("Take a break. Your tasks will still be here.")
    capture("rest")
    tap("Coming up", exact=False)
    find("Review tomorrow’s lesson")
    tap("Move upcoming Review tomorrow’s lesson")
    find("Move task")
    adb("shell", "input", "keyevent", "4")
    tap("Timeline")
    find("Open Tuition class", exact=False)
    find("Open Arrays", exact=False)
    tap("Complete task: Tuition class", checkable=True)
    find("Undo task: Tuition class", checkable=True)
    tap("Undo task: Tuition class", checkable=True)
    find("Complete task: Tuition class", checkable=True)
    tap("Complete study: Arrays", checkable=True)
    find("Undo study: Arrays", checkable=True)
    tap("Undo study: Arrays", checkable=True)
    find("Complete study: Arrays", checkable=True)
    capture("timeline")
    tap("Open Tuition class", exact=False)
    find("Edit task")
    adb("shell", "input", "keyevent", "4")
    find("Open Arrays", exact=False)
    tap("Open Arrays", exact=False)
    find("Study sessions")
    find("Open project cards")
    assert matching_node(ui_tree(),"Add task",exact=True,checkable=False) is None, "Study must not show the task-only dock"
    capture("study")
    tap("Today")
    tap("Add task")
    find("New task")
    capture("add-task")


def wait_either(labels, timeout=30):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            tree = ui_tree()
        except (subprocess.CalledProcessError, ET.ParseError):
            continue
        for label in labels:
            if matching_node(tree, label, exact=True, checkable=False) is not None:
                return label
    raise AssertionError(f"Android room did not reach one of {labels!r}")


def tap_room_panel(label):
    for _ in range(5):
        tree = ui_tree()
        node = matching_node(tree, label, exact=True, checkable=False)
        if node is not None:
            touch(node)
            return
        if not swipe_agenda_list(tree, down=True):
            break
    raise AssertionError(f"Room panel did not expose {label!r}")


def open_hide_seek():
    tap("More room actions")
    tap("Play with X")
    tap("Hide and seek with X")
    find("Hide and seek")


def hide_seek_round(labels, screenshot):
    open_hide_seek()
    tap("Hide, X")
    for i, label in enumerate(labels):
        tap(label)
        result = wait_either(["Play again", f"{i+1} / 3 places checked"])
        if result == "Play again":
            find("1 round found")
            capture(screenshot)
            break
    else:
        raise AssertionError("Every hiding place was checked without revealing X")
    tap("End game")


def hide_seek_back_smoke(first_place, room_control):
    open_hide_seek()
    tap("Hide, X")
    find(first_place)
    find("0 / 3 places checked")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find(room_control)
    find("More room actions")
    if matching_node(ui_tree(), "End game", exact=True, checkable=False) is not None:
        raise AssertionError("Hide and seek still exposes its controls after Android Back")


def find_scrolled(label, *, exact, actionable, max_swipes):
    # Never tap the few visible pixels of a clipped field or button. Check
    # every matching node, then scroll the real UI and re-read its bounds.
    for down in [True, False]:
        for _ in range(max_swipes):
            tree = ui_tree()
            node = matching_node(tree, label, exact=exact, checkable=False,
                                 min_height=28 if actionable else 1)
            if node is not None:
                return node
            if not swipe_agenda_list(tree, down=down):
                break
    raise AssertionError(f"Android scroll QA did not find {label!r}")


def wait_scrolled_either(labels, *, max_swipes=6, min_height=12):
    """Find one of the exact visible labels, including a clipped heading
    above the current viewport. Never count zero/negative bounds as visible.
    Try upwards first (Settings expansions often leave the section scrolled
    down), then downwards; inspect a fresh tree after every movement."""
    if not labels or max_swipes<1 or min_height<1:
        raise ValueError("Expected exact labels and a positive scroll bound")
    for down in (False, True):
        for step in range(max_swipes+1):
            try:
                tree=ui_tree()
            except (subprocess.CalledProcessError, ET.ParseError):
                continue
            for label in labels:
                if matching_node(tree,label,exact=True,checkable=False,min_height=min_height) is not None:
                    return label
            if step==max_swipes or not swipe_agenda_list(tree,down=down):
                break
    raise AssertionError(f"Android scroll QA did not expose any exact visible heading from {labels!r}")


def scroll_find(label, exact=True):
    return find_scrolled(label, exact=exact, actionable=False, max_swipes=6)


def scroll_tap(label):
    touch(find_scrolled(label, exact=True, actionable=True, max_swipes=6))


def wait_usage_service(active, timeout=25):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        records = active_notification_records()
        if ("LifeQuest app-use check active" in records) == active:
            return
        time.sleep(.5)
    (OUTPUT / "selected-usage-notifications.txt").write_text(records)
    (OUTPUT / "selected-usage-native-state.txt").write_bytes(adb("logcat", "-d", "-s", "LifeQuestUsage:I", "*:S"))
    raise AssertionError(f"Live selected-app foreground notification active={active} not observed")


def stop_usage_from_tray():
    adb("shell", "cmd", "statusbar", "expand-notifications")
    # Expand the exact persistent notification if its Stop action is collapsed.
    for _ in range(5):
        tree = ui_tree()
        stop = next((n for n in tree.iter("node")
                     if n.get("package")=="com.android.systemui" and
                     (n.get("text")=="Stop" or n.get("content-desc")=="Stop") and visible_bounds(n)), None)
        if stop is not None:
            touch(stop)
            return
        title=matching_node(tree,"LifeQuest app-use check active",exact=True,checkable=False)
        parents={child:parent for parent in tree.iter("node") for child in parent}
        row=title
        while row is not None and not row.get("resource-id","").endswith(":id/expandableNotificationRow"):
            row=parents.get(row)
        if row is None:
            break
        exp=next((n for n in row.iter("node") if n.get("resource-id","").endswith(":id/expand_button")
                  and n.get("clickable")=="true" and visible_bounds(n)),None)
        if exp is not None:
            touch(exp)
        else:
            box=visible_bounds(row)
            x=(box[0]+box[2])//2
            adb("shell","input","swipe",str(x),str(box[1]+8),str(x),str(box[3]+70),"300")
        time.sleep(.5)
    raise AssertionError("Stop action for visible selected-app notification not found")


def prepare_selected_usage_session():
    # Actual Android Usage Access, actual Settings lifecycle events. Only the
    # isolated emulator and fictional QA owner are used; no historical replay.
    adb("shell", "am", "force-stop", PACKAGE)
    adb("shell","pm","grant",PACKAGE,"android.permission.POST_NOTIFICATIONS")
    adb("shell", "cmd", "appops", "set", PACKAGE, "GET_USAGE_STATS", "ignore")
    adb("shell", "wm", "dismiss-keyguard")
    launch_clean_qa()
    find("Agenda")
    tap("Home", exact=False)
    scroll_tap("Open selected app QA")
    find("App-use promise")
    scroll_tap("Other app package")
    scroll_tap("App package ID")
    adb("shell", "input", "text", "com.android.settings")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    scroll_tap("Open Android Usage Access")
    # Ensure the actual Settings activity opened before granting the test
    # app-op. ADB grants only to this isolated emulator APK.
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        if any(n.get("package") == "com.android.settings" for n in ui_tree().iter("node")):
            break
        time.sleep(.3)
    else:
        raise AssertionError("Android Usage Access settings did not open")
    capture("selected-usage-os-permission")
    adb("shell", "cmd", "appops", "set", PACKAGE, "GET_USAGE_STATS", "allow")
    adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")
    scroll_tap("Check permission again")
    scroll_tap("Start private session")
    scroll_find("Your private session")
    scroll_find("com.android.settings")
    scroll_find("Private session started.",exact=False)
    capture("selected-usage-consent")


def selected_usage_smoke():
    prepare_selected_usage_session()
    adb("shell", "am", "start", "-W", "-a", "android.settings.SETTINGS")
    time.sleep(7)
    adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")
    time.sleep(2)
    # Require positive observed duration from the real device. A temporarily
    # delayed lifecycle event can be queried again; no invented fixture.
    observed = None
    for _ in range(3):
        scroll_tap("Check selected app activity")
        try:
            observed = scroll_find("Observed duration", exact=False)
            break
        except AssertionError:
            time.sleep(2)
    assert observed is not None, "Real Android selected-package activity did not produce a closed interval"
    value = observed.get("content-desc", "") or observed.get("text", "")
    assert re.search(r"Observed duration (?:[1-9]\d* min|[1-9]\d* sec)", value), value
    capture("selected-usage-observed")

    # Separate explicit live-service consent, real OS ongoing notification,
    # no premature break warning, and actual tray Stop action.
    scroll_tap("Start live break reminders")
    wait_usage_service(True)
    scroll_find("Live status: active",exact=False)
    capture("selected-usage-live-active")
    adb("shell", "am", "start", "-W", "-a", "android.settings.SETTINGS")
    time.sleep(17)  # allow a real polling cycle while the selected app is active
    assert "LifeQuest · X" not in active_notification_records(), "Warned before observed 20-minute threshold"
    adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")
    stop_usage_from_tray()
    wait_usage_service(False)
    adb("shell","cmd","statusbar","collapse")
    # No manual status tap: the real visible screen must reflect tray Stop.
    scroll_find("Live status: off",exact=False)
    capture("selected-usage-live-stopped")
    # Explicit read of native in-memory notification receipts; the real short
    # activity must not fabricate a 20-minute warning or kept promise.
    scroll_tap("Review posted reminders")
    scroll_find("No posted reminders recorded for this private session.")
    capture("selected-usage-empty-receipt-review")
    scroll_tap("Close reminder review")

    # Restart explicitly, then OS permission revocation must stop the service
    # and invalidate previously displayed review evidence.
    scroll_tap("Start live break reminders")
    wait_usage_service(True)

    # Revocation invalidates consent and removes any visible old evidence.
    adb("shell", "cmd", "appops", "set", PACKAGE, "GET_USAGE_STATS", "ignore")
    wait_usage_service(False)
    scroll_tap("Check selected app activity")
    scroll_find("Session or permission changed.", exact=False)
    assert not any("Observed duration" in (n.get("content-desc","")+" "+n.get("text","")) for n in ui_tree().iter("node"))
    assert not matching_node(ui_tree(), "Review posted reminders", exact=True, checkable=False)
    capture("selected-usage-revoked")
    adb("shell", "cmd", "appops", "set", PACKAGE, "GET_USAGE_STATS", "allow")
    scroll_tap("Check permission again")
    scroll_find("Choose one app")
    assert not matching_node(ui_tree(), "Your private session", exact=True, checkable=False)

    # Owner switch clears the native saved selection even if permission stays.
    scroll_tap("YouTube")
    scroll_tap("Start private session")
    scroll_find("Your private session")
    tap("Switch fictional usage owner")
    scroll_find("Choose one app")
    tap("Switch fictional usage owner")
    scroll_find("Choose one app")
    scroll_tap("Reddit")
    scroll_tap("Start private session")
    scroll_find("Your private session")
    scroll_tap("Stop and remove selection")
    scroll_find("Private session stopped.", exact=False)
    capture("selected-usage-cleared")
    adb("shell", "cmd", "appops", "set", PACKAGE, "GET_USAGE_STATS", "ignore")
    adb("shell", "am", "force-stop", PACKAGE)
    adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")
    print("PASS: selected-app native consent, real closed Settings activity, actual foreground notification and tray Stop, permission revocation, owner isolation and stop")


def room_plane_aim_smoke():
    opener = "Fold paper airplane on X's desk"
    pickup = "Pick up airplane from the floor"
    tap(opener)
    find("Fold the paper")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find(opener)
    tap(opener)
    tap("Fold the paper")
    tap("Aim: Balanced")
    find("Aim: High arc")
    capture("room-plane-high-aim")
    tap("Throw folded airplane into room")
    far_plane = find(pickup)
    far_left, far_top, far_right, far_bottom = visible_bounds(far_plane)
    capture("room-plane-far-landing")
    for label in ("X: “It actually flew. Do you want it back?”", "Pick it up and try again"):
        left, top, right, bottom = visible_bounds(find(label))
        assert far_right <= left or right <= far_left or far_bottom <= top or bottom <= far_top, (
            f"{label} must leave the floor airplane visible and touchable"
        )
    adb("shell", "input", "tap", str((far_left + far_right) // 2), str(far_bottom - 4))
    tap("Aim: High arc")
    find("Aim: Low glide")
    tap("Throw folded airplane into room")
    near_plane = find(pickup)
    near_left, _, near_right, _ = visible_bounds(near_plane)
    assert (far_left + far_right) - (near_left + near_right) > near_right - near_left, (
        "The high and low throws must land at different in-room positions"
    )
    capture("room-plane-near-landing")
    touch(near_plane)
    held_left, held_top, held_right, held_bottom = visible_bounds(find("Throw folded airplane into room"))
    held_width = held_right - held_left
    x, y = (held_left + held_right) // 2, (held_top + held_bottom) // 2
    assert y > held_width * 3, "The upward gesture must remain inside the screen"
    adb("shell", "input", "swipe", str(x), str(y), str(x), str(y - held_width * 2), "300")
    find("Throw folded airplane into room", timeout=5)
    find("Aim: Low glide", timeout=5)
    adb("shell", "input", "swipe", str(x), str(y),
        str(x + held_width * 2), str(y - held_width * 3), "300")
    flick_left, _, flick_right, _ = visible_bounds(find(pickup))
    capture("room-plane-flick-landing")
    flick_x = (flick_left + flick_right) / 2
    far_x = (far_left + far_right) / 2
    near_x = (near_left + near_right) / 2
    # This gesture is over 180 dp from down to release, so both it and the
    # High arc preset should land at the same x. The low preset still differs.
    assert abs(flick_x - far_x) <= 2 and flick_x - near_x > (near_right - near_left) / 2, (
        f"Native full-distance swipe must match the high preset: "
        f"flick={flick_x}, high={far_x}, low={near_x}"
    )
    tap("‹ Back")
    find(opener)
    tap(opener)
    tap("Fold the paper")
    for label in ("Balanced", "High arc", "Low glide"):
        tap(f"Aim: {label}")
    find("Aim: Side table")
    tap("Throw folded airplane into room")
    find("X: “It landed on the side table.”")
    tap("Pick up airplane from the side table")
    find("Throw folded airplane into room")
    tap("‹ Back")
    find(opener)
    print("PASS: native airplane aim, physical flick, and side-table pickup")
    # The emulator action disables animations. React Native uses the global
    # transition scale as the actual reduced-motion preference on Android.
    # Enable it for the timed flight only and restore the exact setting.
    scale = "transition_animation_scale"
    original_scale = adb("shell", "settings", "get", "global", scale).decode().strip()
    try:
        adb("shell", "settings", "put", "global", scale, "1")
        assert float(adb("shell", "settings", "get", "global", scale).decode().strip()) == 1
        room_animated_plane_interruption(opener, pickup, far_x)
    finally:
        if original_scale == "null":
            adb("shell", "settings", "delete", "global", scale)
        else:
            adb("shell", "settings", "put", "global", scale, original_scale)


def interrupt_native_room_plane(x, y):
    # Start the input driver first. Its real foreground accessibility query
    # observes the plane before Home without dumping an entire live hierarchy.
    output = adb("shell", *snapshot_command_args(plane_tap=(x, y))).decode(errors="replace")
    if not re.search(r"^INSTRUMENTATION_CODE: -1\s*$", output, re.M):
        raise AssertionError(f"Native airplane interruption probe failed: {output}")
    tree = parse_live_qa_tree(output)
    ET.ElementTree(tree).write(OUTPUT / "room-plane-airborne-before-home.xml", encoding="unicode")
    assert any(n.get("content-desc") == "Paper airplane flying across X's room" for n in tree.iter("node")), (
        "The animated plane must be airborne in the live window before pressing Home"
    )
    observed = re.findall(r"^INSTRUMENTATION_RESULT: plane_observed_ms=(\d+)\s*$", output, re.M)
    home = re.findall(r"^INSTRUMENTATION_RESULT: plane_home_ms=(\d+)\s*$", output, re.M)
    assert len(observed) == len(home) == 1, "Missing Android tap/Home timing evidence"
    observed_ms, home_ms = int(observed[0]), int(home[0])
    print(f"Airplane observed at {observed_ms}ms; Home input complete at {home_ms}ms", flush=True)
    assert 0 < observed_ms <= home_ms < 2300, "Home input did not finish before the flight duration"


def room_animated_plane_interruption(opener, pickup, far_x):
    find(opener)
    tap(opener)
    tap("Fold the paper")
    tap("Aim: Balanced")
    find("Aim: High arc")
    left, top, right, bottom = visible_bounds(find("Throw folded airplane into room"))
    x, y = (left + right) // 2, (top + bottom) // 2
    interrupt_native_room_plane(x, y)
    foreground = wait_for_plane_home_launcher()
    print(f"Airplane Home foreground {foreground!r}", flush=True)
    time.sleep(2.5)
    adb("shell", "am", "start", "-W", "-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER",
        "-f", "0x10000000", "-n", f"{PACKAGE}/.MainActivity")
    find("X held on to the plane. Throw again when you’re ready.")
    find("Aim: High arc")
    capture("room-plane-held-after-android-home")
    tap("Throw folded airplane into room")
    replay_plane = find(pickup)
    replay_left, _, replay_right, _ = visible_bounds(replay_plane)
    assert abs((replay_left + replay_right) / 2 - far_x) <= 2, (
        "The fresh throw must land at the previously selected high-arc position"
    )
    touch(replay_plane)
    left, top, right, bottom = visible_bounds(find("Throw folded airplane into room"))
    x, y = (left + right) // 2, (top + bottom) // 2
    print("PASS: Android Home interrupts the throw and a new throw can land after returning")
    # A single shell dispatches Back during the committed throw, before a
    # full UI hierarchy dump could outlast the 2.3-second flight.
    adb("shell", f"input tap {x} {y}; sleep 0.4; input keyevent KEYCODE_BACK")
    find(opener)
    find("X’s room")
    print("PASS: native airplane aim, physical flick, side-table pickup and Android Back before folding and during a throw")


def weather_activity_back_smoke():
    tap("Window curtains, Open")
    find("Window curtains, Closed")
    tap("More room actions")
    tap("Play with X")
    find("Open curtains to watch falling stars")
    tap("Open curtains to draw")
    tap("Zoom window")
    glass = find("Rain on X’s window. Draw with a finger.")
    left, top, right, bottom = visible_bounds(glass)
    start = (round(left + (right - left) * .22), round(top + (bottom - top) * .18))
    end = (round(left + (right - left) * .37), round(top + (bottom - top) * .30))
    adb("shell", "input", "swipe", *map(str, (*start, *end)), "450")
    find("1 stroke kept")
    left, top, right, bottom = visible_bounds(find("Clear"))
    clear_x, clear_y = (left + right) // 2, (top + bottom) // 2
    adb("shell", "input", "tap", str(clear_x), str(clear_y))
    review_left, review_top, review_right, review_bottom = visible_bounds(find("Confirm clear"))
    if review_left <= clear_x < review_right and review_top <= clear_y < review_bottom:
        raise AssertionError("Rain clear confirmation overlaps the first tap")
    adb("shell", "input", "tap", str(clear_x), str(clear_y))
    find("Confirm clear")
    find("1 stroke kept")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Return to window")
    find("Clear")
    find("1 stroke kept")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Zoom window")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Play in the room")
    tap("Draw on the rainy window")
    find("1 stroke kept")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Play in the room")
    tap("Watch for falling stars")
    start = find("Start catching")
    left, top, right, bottom = visible_bounds(start)
    x, y = (left + right) // 2, (top + bottom) // 2
    adb("shell", f"input tap {x} {y}; sleep 0.4; input keyevent KEYCODE_BACK")
    find("Play again", timeout=10)
    capture("room-stars-stopped-by-android-back")
    left, top, right, bottom = visible_bounds(find("Play again"))
    x, y = (left + right) // 2, (top + bottom) // 2
    adb("shell", f"input tap {x} {y}; sleep 0.4; input keyevent KEYCODE_HOME")
    if foreground_package(adb("shell", "dumpsys", "window").decode(errors="replace")) == PACKAGE:
        raise AssertionError("Home did not background the stars round")
    adb("shell", "am", "start", "-W", "-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER",
        "-f", "0x10000000", "-n", f"{PACKAGE}/.MainActivity")
    find("Round paused", timeout=10)
    capture("room-stars-paused-after-android-home")
    left, top, right, bottom = visible_bounds(find("Resume round"))
    x, y = (left + right) // 2, (top + bottom) // 2
    adb("shell", f"input tap {x} {y}; sleep 0.4; input keyevent KEYCODE_BACK")
    find("Play again", timeout=10)
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Play in the room")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("More room actions")
    find("X’s room")
    print("PASS: Android Back preserved rain art and stepped through the stars result and room objects")


def furniture_panel_back_smoke(return_control):
    tap("More room actions")
    tap("Furniture")
    find("Touch an object")
    find("Back to room")
    for label in (return_control, "More room actions"):
        if matching_node(ui_tree(), label, exact=True, checkable=False) is not None:
            raise AssertionError(f"Room control {label!r} leaked behind the furniture panel")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find(return_control)
    find("More room actions")


def room_puzzle_clues_smoke():
    tap("More room actions")
    tap("Play with X")
    tap("Search this side of the room")
    find("0 / 5 secrets")
    for count, (prop, hint) in enumerate((
        ("Search the rainy window", "The moon is halfway through its cycle."),
        ("Search the desk", "The beginning of the page is still blank."),
        ("Search the bookshelf", "Look for the small bright star with four points."),
    ), 1):
        tap(prop)
        find(hint)
        find(f"{count} / 5 secrets")
    tap("Search the bookshelf")
    find("Look for the small bright star with four points.")
    find("3 / 5 secrets")
    capture("room-bookshelf-puzzle-clue")
    tap("✕")

    tap("More room actions")
    tap("Play with X")
    tap("Inspect the secret box on the shelf")
    tap("Lift the brass latch")
    find("Still locked. The dials haven’t moved.")
    for dial in ("1: new moon", "1: quarter moon", "3: dot", "3: outline star", "3: full star"):
        tap(f"Rotate puzzle dial {dial}")
    find("Rotate puzzle dial 1: half moon")
    find("Rotate puzzle dial 2: blank page")
    find("Rotate puzzle dial 3: small bright star")
    tap("Lift the brass latch")
    find("A brass star. Saved in Keepsakes.")
    find("Opened puzzle box with a brass star")
    capture("room-puzzle-prize")
    tap("‹ Back to room objects")
    tap("✕")
    find("More room actions")
    print("PASS: native room props reveal three puzzle clues, a repeat keeps three secrets, and the real dials save the prize")


def room_mic_replay_smoke():
    tap("More room actions")
    tap_room_panel("Replay moment")
    find("Skip moment")
    # The final pose stays on screen even on a slow emulator. Capture it
    # before Back so the test proves the actual scene played.
    find("X is hiding behind the armchair, gripping the sides")
    capture("room-microphone-replay")
    tree = ui_tree()
    for label in ("‹ Home", "More room actions", "Tap X in the room"):
        if matching_node(tree, label, exact=True, checkable=False) is not None:
            raise AssertionError(f"{label!r} was exposed behind the microphone replay")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("X’s room")
    find("Tap X in the room")
    find("More room actions")
    if matching_node(ui_tree(), "Skip moment", exact=True, checkable=False) is not None:
        raise AssertionError("Android Back left the microphone replay open")
    tap("More room actions")
    tap_room_panel("Replay moment")
    tap("Skip moment")
    find("Tap X in the room")
    find("More room actions")
    print("PASS: native microphone replay, final chair grips, Android Back and on-screen Skip", flush=True)


def room_quiet_replay_back_smoke():
    tap("Desk")
    tap("More moments")
    tap("Replay window moment")
    find("X turns toward the rainy window")
    find("Stay a minute? I like the quiet better when you’re here.")
    capture("room-window-replay")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Desk")
    find("More room actions")

    tap("Desk")
    tap("More moments")
    tap("Replay mat nap")
    find("You were here the whole time? …Did I snore?")
    find("X is awake and standing on the rug")
    capture("room-nap-replay-awake")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Desk")
    find("Tap X in the room")
    find("More room actions")
    print("PASS: native window and mat nap replays return to the Room with Android Back", flush=True)


def room_star_fold_back_smoke():
    jar = "Paper star jar on the shelf"
    fold = "Fold a paper star with X"
    empty = "Empty for now. Fold one with X and keep it here."
    tap(jar)
    find(empty)
    tap_room_panel(fold)
    tap("Watch him finish")
    tap("Hold the star")
    find("Folded paper star in close-up")
    find("Set it down")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("X’s room")
    tap(jar)
    find(empty)
    tap_room_panel(fold)
    tap("Watch him finish")
    tap("Keep in the jar")
    find("There. It can’t get crushed now.")
    capture("room-physical-star-saved")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find(jar)

    launch_clean_qa()
    if wait_either(["Agenda", "Android reminder QA"]) == "Agenda":
        tap("Home", exact=False)
    tap("Open X Room QA")
    tap(jar)
    find("1 star kept")
    find("You already folded one together today.")
    if matching_node(ui_tree(), fold, exact=True, checkable=False) is not None:
        raise AssertionError("The installed jar offered a second fold after cold restart")
    tap("Back to room")
    find(jar)
    print("PASS: native paper star Back cancels without saving, then one kept star survives a cold restart", flush=True)


def room_smoke():
    # The only route into this fixture is the hard-coded .invalid Android QA
    # build. No personal account or real reward ledger is accessed.
    adb("shell", "wm", "dismiss-keyguard")
    launch_clean_qa()
    if wait_either(["Agenda", "Android reminder QA"]) == "Agenda":
        tap("Home", exact=False)
    tap("Open X Room QA")
    find("X’s room")
    tap("Pick up the folded note")
    tap("Return unread")
    tap("Inspect X’s recycle bin")
    find("The basket is empty.", exact=False)
    if matching_node(ui_tree(), "Crossed-out draft", exact=True, checkable=False) is not None:
        raise AssertionError("The recycle bin exposed an unopened note's draft")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Inspect X’s recycle bin")
    tap("Window curtains, Open")
    find("Window curtains, Closed")
    capture("room-window-curtains-closed")
    tap("Window curtains, Closed")
    find("Window curtains, Open")
    capture("room-window-curtains-open")
    room_mic_replay_smoke()
    furniture_panel_back_smoke("‹ Home")
    tap("More room actions")
    tap("Decorate the room")
    find("Make it yours")
    if matching_node(ui_tree(), "‹ Home", exact=True, checkable=False) is not None:
        raise AssertionError("Home was exposed behind the decoration panel")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("‹ Home")
    find("More room actions")
    if matching_node(ui_tree(), "Make it yours", exact=True, checkable=False) is not None:
        raise AssertionError("Android Back left the decoration panel open")
    tap("Drawer")
    find("The drawer")
    tap("Inspect the future-letter envelope")
    find("Letters to future you")
    find("Write a future letter")
    capture("room-letters-from-drawer")
    tap("Write a future letter")
    focus_editable_input("Letter message")
    adb("shell", "input", "text", "Window%splan")
    find("Window plan")
    wait_for_room_keyboard(visible=True)
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    wait_for_room_keyboard(visible=False)
    find("Window plan")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Leave this draft?")
    capture("room-letter-native-leave-review")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Window plan")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Leave this draft?")
    tap("Discard draft and close")
    find("The drawer")
    tap("Inspect the future-letter envelope")
    find("Write a future letter")
    tap("Back to drawer")
    find("The drawer")
    find("Inspect the future-letter envelope")
    tap("Inspect X’s photo packet")
    find("3 of 3 photos earned")
    tap("Inspect photo: Caught napping")
    # This label appears only after both native image load callbacks succeed.
    find("Photo of X: Caught napping")
    find("Return photo to album")
    capture("room-earned-photo")
    tap("Return photo to album")
    tap_room_panel("Back to drawer")
    tap("Inspect note in the drawer: When the room gets quiet")
    tap_room_panel("Open folded note")
    find("I pretend not to notice when you come back", exact=False)
    tap("Back to room")
    tap("Inspect X’s recycle bin")
    tap_room_panel("Crossed-out draft")
    find("I didn’t notice you were gone.", exact=False)
    capture("room-recycle-bin")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("X’s room")
    find("Inspect X’s recycle bin")
    print("PASS: Android recycle-bin touch, folded privacy, and Back")
    tap("Paper star jar on the shelf")
    find("Keepsake shelf")
    find("Paper star jar")
    capture("room-physical-star-jar")
    tap("Inspect paper star jar")
    find("Back to shelf")
    find("Paper star jar")
    capture("room-physical-star-jar-inspection")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Inspect paper star jar")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("X’s room")
    find("Paper star jar on the shelf")
    capture("room-returned-from-star-jar")
    tap("Paper star jar on the shelf")
    find("Keepsake shelf")
    tap("Back to room")
    find("Paper star jar on the shelf")
    room_quiet_replay_back_smoke()
    room_star_fold_back_smoke()
    tap("Kettle on the side table")
    tap("Pour tea")
    tap("Take your cup")
    tap("Finish the moment")
    find("Moments shared: 1")
    capture("room-tea-receipt")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Kettle on the side table")
    tap("Kettle on the side table")
    find("Pour tea")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Kettle on the side table")
    room_plane_aim_smoke()
    weather_activity_back_smoke()
    room_puzzle_clues_smoke()
    hide_seek_round(["Look behind the desk", "Look behind the armchair",
                     "Look behind the table plant"], "room-hide-seek-chair")
    hide_seek_back_smoke("Look behind the desk", "Cupboard ›")
    tap("Cupboard ›")
    find("X is standing beside the cupboard.")
    furniture_panel_back_smoke("‹ Chair")
    tap("Open X's cupboard doors")
    tap("Old olive coat, free starter outfit")
    find("X’s wardrobe")
    find("Try on Everyday coat")
    capture("room-physical-wardrobe")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Old olive coat, free starter outfit")
    tap("Close cupboard doors")
    find("Open X's cupboard doors")
    hide_seek_round(["Look behind the wardrobe", "Look behind the blanket stool",
                     "Look behind the book stack"], "room-hide-seek-cupboard")
    hide_seek_back_smoke("Look behind the wardrobe", "‹ Chair")
    find("X is standing beside the cupboard.")
    tap("‹ Chair")
    find("X’s room")
    tap("‹ Home")
    find("Android reminder QA")
    tap("Open X Room QA")
    tap("Drawer")
    tap("Inspect X’s photo packet")
    tap("Inspect photo: Caught napping")
    find("Photo of X: Caught napping")
    find("X: “again? really?”")
    capture("room-earned-photo-restored")
    tap("Return photo to album")
    tap_room_panel("Back to drawer")
    tap("Back to room")
    tap("Desk")
    find("Study with X")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("Desk")
    tap("Desk")
    tap("Start 10 min")
    find("X is reading alongside you")
    # Let real native Image layout settle before recording the lap book.
    time.sleep(.5)
    capture("room-focus-book-open")
    tap("Open desk timer")
    tap("Pause study")
    find("Resume study")
    tap("End study early")
    find("End and bookmark")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    find("X is keeping your place in his book")
    tap("Open desk timer")
    find("Resume study")
    if matching_node(ui_tree(), "End and bookmark", exact=True, checkable=False) is not None:
        raise AssertionError("The reopened desk retained a dismissed stop confirmation")
    tap("Close")
    find("X is keeping your place in his book")
    capture("room-focus-book-paused")
    print("PASS: native isolated X Room loaded and restored earned photo, physical hide-and-seek on both room sides, and Android Back for decoration and desk with the paused session preserved")


def matching_editable_input(tree,label):
    # A form often has a separate visible Text label and an identically
    # named accessibility input. Never read the static label as its value.
    for node in tree.iter("node"):
        if node.get("class")!="android.widget.EditText" or label not in (node.get("content-desc",""),node.get("text","")):
            continue
        bounds=visible_bounds(node)
        if bounds and bounds[3]-bounds[1]>=28 and node.get("enabled","true")=="true":
            return node
    return None


def editable_input(label):
    for down in (True,False):
        for _ in range(12):
            tree=ui_tree()
            node=matching_editable_input(tree,label)
            if node is not None:return node
            if not swipe_agenda_list(tree,down=down):break
    raise AssertionError(f"No visible editable input {label!r}")


def focused_editable_input(tree,label):
    # Restrict this check to the isolated foreground QA app's actual focused
    # EditText. The previous auth artifacts showed a still-focused Email while
    # stale password coordinates had been tapped during IME resize.
    node=matching_editable_input(tree,label)
    return node if node is not None and node.get("package")==PACKAGE and node.get("focused")=="true" else None


def focus_editable_input(label):
    # Never inject a character (or clear a field) on the assumption that a tap
    # succeeded. Each retry obtains fresh, scroll-aware coordinates and is
    # allowed only after a fresh hierarchy confirms the target was not focused.
    for attempt in range(3):
        target=editable_input(label)
        if target.get("package")!=PACKAGE:
            raise AssertionError(f"Editable field {label!r} belongs to a different app")
        if target.get("focused")!="true":touch(target)
        # Two actual reads allow an IME resize to settle before the next input.
        time.sleep(.25)
        first=ui_tree()
        if focused_editable_input(first,label) is not None:
            time.sleep(.20)
            second=ui_tree()
            focused=focused_editable_input(second,label)
            if focused is not None:return focused
        if attempt<2:time.sleep(.25)
    raise AssertionError(f"Native QA could not confirm focus on {label!r}; no text injected")


def agenda_search(value):
    focus_editable_input("Search today's tasks")
    adb("shell", "input", "text", value.replace(" ", "%s"))
    adb("shell", "input", "keyevent", "KEYCODE_ENTER")


def study_find(label, exact=True, actionable=False):
    # Project cards can have several real collapsible sections.
    return find_scrolled(label, exact=exact, actionable=actionable, max_swipes=12)


def study_edit_field(test_id, label, checkable=False):
    # Exact editor-only resource ID, not the same-labelled Add session controls
    # above it. Artifact 18001184086 shows those clipped and the chapter
    # editor's clock/reminder below the viewport. Scroll down from the opened
    # editor and verify the real controls instead of reusing a stale node.
    for _ in range(12):
        tree=ui_tree()
        for node in tree.iter("node"):
            bounds=visible_bounds(node)
            if (node.get("resource-id","").split(":id/")[-1]==test_id
                and node.get("content-desc")==label and node.get("package")==PACKAGE
                and (not checkable or node.get("checkable")=="true")
                and bounds and bounds[3]-bounds[1]>=16):
                return node
        if not swipe_agenda_list(tree,down=True):break
    raise AssertionError(f"Android exact study editor did not show {label!r}")

def study_card_section(section,optional=False):
    label="Card "+section.lower()
    if optional and matching_node(ui_tree(),label,exact=True,checkable=False) is None:return
    study_tap(label)


def study_tap(label, exact=True):
    touch(study_find(label, exact=exact, actionable=True))


# The native 48a3654 learning artifact is a launcher screenshot with no
# crash; the IME log shows KEYCODE_BACK closed MainActivity immediately after
# editing Chapter title. The older input-method dump flags are not proof that
# BACK will be consumed by the keyboard. Use the actual focused input instead.
_STUDY_MULTILINE={"Revision question","Revision answer","Revision explanation","Option A","Option B","Option C","Option D"}

def verify_study_text(label,value):
    for _ in range(3):
        node=focused_editable_input(ui_tree(),label)
        if node is not None and node.get("text")==value:return
        time.sleep(.25)
    raise AssertionError(f"Native QA could not verify typed value for {label!r}")

def finish_study_input(label,value):
    verify_study_text(label,value)
    if label not in _STUDY_MULTILINE:
        # Single-line RN input accepts Done/Enter, which blurs the field but
        # never navigates out of the activity.
        adb("shell","input","keyevent","KEYCODE_ENTER")
        time.sleep(.25)
    else:
        # 59a44f5's actual 320x640 artifact shows the keyboard covering the
        # revision form, leaving less than 80px of scroll viewport. Use the
        # app's fixed header action, not Back or a newline in authored text.
        study_tap("Hide keyboard")
        for _ in range(8):
            if matching_node(ui_tree(),"Hide keyboard",exact=True,checkable=False) is None:break
            time.sleep(.25)
        else:raise AssertionError("Native QA keyboard dismissal did not finish")
    foreground=foreground_package(adb("shell","dumpsys","window").decode(errors="replace"))
    if foreground!=PACKAGE:
        raise AssertionError(f"Native QA left the active app after editing {label!r}: {foreground!r}")

def study_input(label, value):
    focus_editable_input(label)
    adb("shell","input","text",value.replace(" ","%s"))
    finish_study_input(label,value)


def study_replace_input(label, value, old_length):
    focus_editable_input(label)
    adb("shell","input","keyevent","KEYCODE_MOVE_END")
    adb("shell","input","keyevent",*(["KEYCODE_DEL"]*old_length))
    # React Native controlled empty value must settle before new typing.
    time.sleep(.25)
    for character in value:
        adb("shell","input","text","%s" if character==" " else character)
        time.sleep(.06)
    finish_study_input(label,value)


def open_native_study():
    launch_clean_qa()
    if wait_either(["Agenda", "Android reminder QA"]) == "Agenda":
        tap("Home", exact=False)
    scroll_tap("Open study cards QA")
    find("Project cards", timeout=60)


def study_card_smoke():
    # This *real* ProjectCardsScreen uses the actual account-scoped native
    # AsyncStorage adapter, not the in-memory Agenda fixture's sample projects.
    open_native_study()
    find("Switch fictional study owner")
    find("No cards yet. Add an exam or ongoing project when you’re ready.")
    tap("New card")
    study_tap("Exam")
    study_input("Card name", "Native QA exam")
    study_tap("Save card")
    study_find("Native QA exam")
    study_card_section("Plan")
    study_tap("Open syllabus")
    study_tap("Add chapter")
    study_input("Chapter subject", "Testing")
    study_input("Chapter title", "Regression")
    study_tap("Study approach (optional)")
    study_tap("Needs practice")
    study_tap("Active recall")
    capture("native-chapter-study-approach")
    study_tap("Save chapter")
    study_find("Chapter saved.")
    study_find("Confidence: Needs practice")
    study_find("Study method: Active recall")
    study_find("Regression")
    study_tap("Plan study: Regression")
    study_find("Method in this block: Active recall")
    # The native fixture uses the real Asia/Karachi date. This full phase
    # can cross midnight between save and process restart: a today's plan
    # then correctly becomes missed rather than planned. Author a future
    # date explicitly so the planned-total persistence assertion is stable.
    epoch = int(adb("shell", "date", "+%s").decode().strip())
    future_day = (datetime.fromtimestamp(epoch, timezone(timedelta(hours=5))) + timedelta(days=2)).date().isoformat()
    study_replace_input("Chapter study day", future_day, 10)
    study_tap("Save chapter study block")
    study_find("Study block added to Agenda.")
    study_find("0 studied · 30 planned · 0 min unplanned")
    capture("native-study-chapter-linked")
    study_tap("Hide syllabus")
    study_card_section("Practice")
    study_tap("Open revision practice")
    study_tap("Add question")
    study_input("Revision question", "Regression QA question")
    study_tap("Multiple choice type")
    for letter, option in [("A", "WrongQA"), ("B", "CorrectQA"), ("C", "OtherQA"), ("D", "LastQA")]:
        study_input("Option " + letter, option)
    study_tap("Correct option B")
    study_input("Revision explanation", "CorrectQA follows the recorded rule.")
    study_tap("Link question to Regression")
    study_tap("Save question")
    study_find("1 due · 1 total")
    study_tap("Review due cards")
    study_tap("WrongQA", exact=False)
    study_tap("Check answer")
    study_find("Not quite.")
    study_find("Answer: CorrectQA")
    study_find("CorrectQA follows the recorded rule.")
    capture("native-study-quiz-graded")
    study_tap("Next question")
    study_find("0 of 1 correct")
    study_tap("Log revision result")
    study_find("Revision result saved")
    study_tap("Back to questions")
    study_find("0 due · 1 total")
    study_find("Next review:", exact=False)
    capture("native-study-quiz-saved")

    # Kill and relaunch the activity: the actual chapter, date-only study and
    # saved graded history must survive, without needing a test seed.
    open_native_study()
    study_tap("Open card: Native QA exam")
    study_find("Native QA exam")
    study_card_section("Plan")
    study_tap("Open syllabus")
    study_find("Regression")
    study_find("0 studied · 30 planned · 0 min unplanned")
    study_find("Confidence: Needs practice")
    study_find("Study method: Active recall")
    study_tap("Hide syllabus")
    study_card_section("Practice")
    study_tap("Open revision practice")
    study_find("0 due · 1 total")
    study_tap("Close revision practice")
    study_card_section("Records")
    study_find("Revision practice: 0 of 1 correct.")
    study_card_section("Records")
    study_tap("View recall details")
    study_find("Chose: WrongQA · Correct: CorrectQA")
    study_find("Explanation: CorrectQA follows the recorded rule.")
    capture("native-study-reload-history")
    tap("Switch fictional study owner")
    study_find("No cards yet. Add an exam or ongoing project when you’re ready.")
    assert matching_node(ui_tree(), "Native QA exam", exact=True, checkable=False) is None
    tap("Switch fictional study owner")
    study_tap("Open card: Native QA exam")
    study_find("Native QA exam")
    print("PASS: native actual exam/chapter, date-only study, authored graded quiz, exact persisted result/reload and local account isolation")

    # Author a future quiet clock in the actual ProjectCardsScreen. Its
    # normal useStudyReminders hook is bound to the OS scheduler in this QA
    # build; the evidence label compares actual Expo scheduled IDs, not a
    # mocked count or the planner's desired list alone.
    find("Native study alarms: 0 verified")
    study_card_section("Plan")
    study_tap("Weekly study plan")
    epoch = int(adb("shell", "date", "+%s").decode().strip())
    tomorrow = (datetime.fromtimestamp(epoch, timezone(timedelta(hours=5))) + timedelta(days=1)).date().isoformat()
    study_tap("Study tomorrow")
    assert study_find("Study day").get("text") == tomorrow, "Study tomorrow did not choose the exact profile day"
    # The actual tomorrow shortcut was verified above. Use a separate day
    # at least two dates ahead so a genuine profile-midnight crossing cannot
    # silently remove the deadline conflict under test.
    quiet_day = (datetime.fromisoformat(tomorrow)+timedelta(days=1)).date().isoformat()
    study_replace_input("Study day", quiet_day, 10)
    study_input("Study topic", "Quiet QA")
    study_tap("Choose a study start time")
    study_input("Study start time", "20:00")
    assert study_find("Study start time").get("text") == "20:00", "Actual study start input did not contain the requested time"
    assert study_find("Study day").get("text") == quiet_day, "Actual study day input did not contain the chosen future date"
    assert study_find("Study topic").get("text") == "Quiet QA", "Actual study topic input did not contain the requested topic"
    capture("native-quiet-study-before-save")
    study_tap("Add study session")
    study_find("Add another session")
    study_find("Edit study session Quiet QA")
    study_find("Study time: 20:00 · No alert")
    find("Native study alarms: 0 verified")
    capture("native-quiet-study-clock")
    study_tap("Edit study session Quiet QA")
    study_tap("Set a reminder")
    study_tap("Save study changes")
    study_find("Reminder time: 20:00")
    find("Native study alarms: 1 verified")
    capture("native-study-alert-enabled")
    find("Native study sender: LifeQuest verified")
    tap("Suspend fictional study calendar")
    find("Native study alarms: 0 verified")
    study_find("Study phone alerts paused until your saved plan and calendar are verified.")
    capture("native-study-calendar-suspended")
    tap("Restore fictional study calendar")
    find("Native study alarms: 1 verified")
    tap("Suspend fictional saved study source")
    find("Native study alarms: 0 verified")
    tap("Restore fictional saved study source")
    find("Native study alarms: 1 verified")
    study_find("Reminder time: 20:00")
    tap("Use Mochi study sender QA")
    find("Native study sender: Mochi · LifeQuest verified")
    find("Native study alarms: 1 verified")
    capture("native-study-companion-alert")
    tap("Use default study sender QA")
    find("Native study sender: LifeQuest verified")
    find("Native study alarms: 1 verified")
    tap("Switch fictional study owner")
    find("Native study alarms: 0 verified")
    tap("Switch fictional study owner")
    find("Native study alarms: 1 verified")
    study_tap("Open card: Native QA exam")
    study_card_section("Plan")
    study_tap("Weekly study plan")
    study_tap("Edit study session Quiet QA")
    study_tap("Set a reminder")
    study_tap("Save study changes")
    study_find("Study time: 20:00 · No alert")
    find("Native study alarms: 0 verified")
    open_native_study()
    study_tap("Open card: Native QA exam")
    study_card_section("Plan")
    study_tap("Weekly study plan")
    study_find("Study time: 20:00 · No alert")
    find("Native study alarms: 0 verified")
    capture("native-quiet-study-restored")
    print("PASS: actual quiet study clock, optional OS alarm registration, exact owner switch cleanup and reload without a quiet alarm")
    # Native focus pause survives process death. A paused or discarded local
    # timer never creates a completed study record or scheduled OS alert.
    study_tap("Hide study plan")
    study_card_section("Practice")
    study_tap("Focus for 15 min")
    study_find("Focus session running")
    study_find("Focus time remaining about",exact=False)
    study_tap("Pause focus")
    study_find("Focus session paused")
    capture("native-focus-paused")
    open_native_study()
    study_tap("Open card: Native QA exam")
    study_find("Resume focus")
    study_card_section("Practice")
    study_tap("Resume focus")
    study_find("Focus session running")
    study_tap("Discard session")
    study_tap("Keep session")
    study_find("Focus session running")
    study_tap("Discard session")
    study_tap("Confirm discard")
    study_find("Focus for 15 min")
    find("Native study alarms: 0 verified")
    capture("native-focus-discarded")
    print("PASS: actual native project focus pause/reload/resume and reviewed discard")

    # Deadline and displaced study session must save together. Cancel
    # preserves the actual registered alarm; confirm removes it and the clock.
    study_card_section("Plan")
    study_tap("Weekly study plan")
    study_tap("Edit study session Quiet QA")
    study_tap("Set a reminder")
    study_tap("Save study changes")
    study_find("Reminder time: 20:00")
    find("Native study alarms: 1 verified")
    study_tap("Hide study plan")
    today = datetime.fromtimestamp(int(adb("shell", "date", "+%s").decode().strip()), timezone(timedelta(hours=5))).date().isoformat()
    assert future_day > today and quiet_day > today, "Both explicitly authored dates must still be after the reviewed deadline"
    def deadline_review():
        study_card_section("Overview")
        study_tap("Edit Native QA exam")
        study_input("Deadline", today)
        # Both actual future study entries must be explicitly moved.
        # The two-day fixture margin preserves the conflicts over midnight.
        study_tap("Use exam date for Testing: Regression")
        study_tap("Use exam date for Quiet QA")
        study_tap("Review exam and study moves")
        study_find("Review exam and study changes")
        study_find("Old reminder and time removed.")
        study_find("Testing: Regression · 30 min")
        study_find("No time or reminder added.")
    deadline_review()
    capture("native-deadline-moves-review")
    study_tap("Cancel")
    study_find("No deadline set")
    find("Native study alarms: 1 verified")
    deadline_review()
    study_tap("Confirm exam and study moves")
    deadline_text = "Deadline: " + datetime.fromisoformat(today).strftime("%-d %b %Y")
    def verify_deadline_chip():
        current = datetime.fromtimestamp(int(adb("shell", "date", "+%s").decode().strip()), timezone(timedelta(hours=5))).date()
        elapsed = (current - datetime.fromisoformat(today).date()).days
        assert elapsed >= 0
        study_find("Due today" if elapsed == 0 else str(elapsed) + (" day" if elapsed == 1 else " days") + " past deadline")
    study_find(deadline_text)
    verify_deadline_chip()
    find("Native study alarms: 0 verified")
    open_native_study()
    study_tap("Open card: Native QA exam")
    study_find(deadline_text)
    verify_deadline_chip()
    study_card_section("Plan")
    study_tap("Weekly study plan")
    study_tap("Edit study session Quiet QA")
    assert study_edit_field("study-edit-day","Study day").get("text") == today
    assert study_edit_field("study-edit-clock","Choose a study start time",True).get("checked") == "false"
    assert study_edit_field("study-edit-reminder","Set a reminder",True).get("checked") == "false"
    study_tap("Cancel edit")
    if future_day > today:
        study_tap("Edit study session Testing: Regression")
        assert study_edit_field("study-edit-day","Study day").get("text") == today
        assert study_edit_field("study-edit-clock","Choose a study start time",True).get("checked") == "false"
        assert study_edit_field("study-edit-reminder","Set a reminder",True).get("checked") == "false"
        study_tap("Cancel edit")
    find("Native study alarms: 0 verified")
    capture("native-deadline-moves-restored")
    print("PASS: native reviewed deadline move, cancelled original alarm, atomic confirm and cold restore without old alarm")





def protected_alert_native_smoke():
    """Real protected-window controls, owner-scoped native alarms and exact
    tray response. No task XP, no automatic water log, no simulated alert."""
    launch_clean_qa()
    if wait_either(["Agenda", "Android reminder QA"]) == "Agenda":
        tap("Home", exact=False)
    scroll_tap("Open protected alerts QA")
    find("Protected time")
    find("Native protected alarms: 0 verified")
    tap("Add window")
    study_tap("Water break")
    study_input("Window name", "Fictional water QA")
    study_input("Window minutes", "5")
    # Use the emulator's UTC clock, not the runner clock or a pre-fixed day.
    epoch=int(adb("shell","date","+%s").decode().strip())
    at=datetime.fromtimestamp(((epoch+135+59)//60)*60,timezone.utc)
    current=datetime.fromtimestamp(epoch,timezone.utc)
    if at.date()!=current.date():
        study_replace_input("Window date",at.strftime("%Y-%m-%d"),10)
    study_input("Window start",at.strftime("%H:%M"))
    checkbox=study_find("Remind me when this window starts")
    assert checkbox.get("checked")=="false","Meal/water alerts must be opt-in"
    touch(checkbox)
    assert study_find("Remind me when this window starts").get("checked")=="true"
    study_tap("Save window")
    find("Native protected alarms: 1 verified")
    study_find("Fictional water QA")
    capture("protected-water-alarm-native")
    tap("Switch fictional protected owner A")
    find("Switch fictional protected owner B")
    find("Native protected alarms: 0 verified")
    study_find("No protected windows yet")
    tap("Switch fictional protected owner B")
    find("Switch fictional protected owner A")
    find("Native protected alarms: 1 verified")
    study_find("Fictional water QA")
    capture("protected-owner-isolation-native")
    adb("shell","input","keyevent","KEYCODE_HOME")
    adb("shell","input","keyevent","KEYCODE_SLEEP")
    label="A protected meal or water window is starting."
    try:
        deadline=time.monotonic()+230
        while time.monotonic()<deadline:
            records=active_notification_records()
            if label in records:
                power=adb("shell","dumpsys","power").decode("utf-8",errors="replace")
                assert re.search(r"mWakefulness=(Asleep|Dozing)",power),"Protected alert did not post with device asleep"
                # Private title must not appear in the system tray.
                assert "Fictional water QA" not in records
                (OUTPUT/"protected-alert-posted-native.txt").write_text(power+"\n"+records,encoding="utf-8")
                break
            time.sleep(.5)
        else:
            raise AssertionError("Protected water alert did not post")
    finally:
        adb("shell","input","keyevent","KEYCODE_WAKEUP")
        adb("shell","wm","dismiss-keyguard")
    adb("shell","cmd","statusbar","expand-notifications")
    tap_clickable_ancestor(label,capture_prefix="protected")
    deadline=time.monotonic()+10
    while label in active_notification_records() and time.monotonic()<deadline:time.sleep(.3)
    assert label not in active_notification_records(),"Protected notification child was not opened"
    find("Protected time")
    study_find("Edit window")
    name=study_find("Window name")
    assert name.get("text")=="Fictional water QA","Tray tap did not open the exact saved water window"
    clock=study_find("Window start")
    assert clock.get("text")==at.strftime("%H:%M"),"Tray tap lost its exact wall clock"
    capture("protected-alert-opened-native")
    # Move to a future clock, then turn off the alert while leaving the window.
    epoch=int(adb("shell","date","+%s").decode().strip())
    replacement=datetime.fromtimestamp(((epoch+300+59)//60)*60,timezone.utc)
    if replacement.date()!=at.date():study_replace_input("Window date",replacement.strftime("%Y-%m-%d"),10)
    study_replace_input("Window start",replacement.strftime("%H:%M"),5)
    study_tap("Save window")
    find("Native protected alarms: 1 verified")
    study_tap("Edit Fictional water QA")
    checkbox=study_find("Remind me when this window starts")
    assert checkbox.get("checked")=="true"
    touch(checkbox)
    study_tap("Save window")
    find("Native protected alarms: 0 verified")
    study_find("Fictional water QA")
    study_tap("Remove Fictional water QA")
    study_tap("Confirm remove window")
    study_find("No protected windows yet")
    capture("protected-alert-disabled-native")
    print("PASS: native protected water window default-off, exact armed alarm, account switch cancel/restore, asleep private tray delivery, exact editor navigation, disable and removal")
    tap("Agenda",exact=True)


def offline_guest_native_smoke():
    """Actual device-local guest UI, editing, dated routine history and reopen."""
    def open_guest():
        launch_clean_qa()
        if wait_either(["Agenda", "Android reminder QA"]) == "Agenda":
            tap("Home", exact=False)
        scroll_tap("Open offline guest QA")
        find("Offline plan")
    open_guest()
    study_tap("New task")
    study_find("Add to your plan")
    study_input("Offline task title", "Guest notes QA")
    study_tap("Close form")
    study_tap("Keep editing")
    assert study_find("Offline task title").get("text") == "Guest notes QA"
    study_tap("Timing and effort details")
    study_input("Offline task duration", "15")
    study_tap("Effort 3")
    study_tap("Priority")
    study_tap("Add offline task")
    study_find("Complete Guest notes QA")
    study_tap("Task options: Guest notes QA")
    study_tap("Edit Guest notes QA")
    study_replace_input("Offline task duration", "25", 2)
    study_find("Offline task duration")
    assert study_find("Offline task duration").get("text") == "25"
    study_tap("Save local changes")
    study_tap("Task options: Guest notes QA")
    study_tap("Edit Guest notes QA")
    assert study_find("Offline task duration").get("text") == "25", "Edited guest duration did not persist"
    study_tap("Cancel local edit")
    study_tap("Complete Guest notes QA")
    assert study_find("Complete Guest notes QA").get("checked") == "true"
    study_find("Checked locally · 1")
    capture("native-guest-checked")
    study_tap("New task")
    study_input("Offline task title", "Guest daily QA")
    study_tap("Daily routine")
    study_tap("Every day")
    study_tap("Add offline task")
    study_find("Complete Guest daily QA")
    study_tap("Complete Guest daily QA")
    assert study_find("Complete Guest daily QA").get("checked") == "true"
    study_find("Checked locally · 2")
    study_tap("History: Guest daily QA")
    study_find("Local completion history · 1 dated check-ins")
    capture("native-guest-routine-history")
    study_tap("History")
    study_tap("Review a private copy")
    find("Private copy")
    study_find("2 local · 0 imported")
    study_find("2 dated local checks · 0 awaiting import confirmation")
    capture("native-guest-private-copy")
    study_tap("Save private text file")
    until=time.monotonic()+20
    while time.monotonic()<until:
        if any("documentsui" in node.get("package","").lower() for node in ui_tree().iter("node")):break
        time.sleep(.2)
    else:raise AssertionError("Guest plan copy must open the real Android folder chooser")
    adb("shell","input","keyevent","KEYCODE_BACK")
    study_find("No file saved. Your local plan is unchanged.")
    study_tap("Back to offline plan")
    study_find("Local completion history · 2")
    capture("native-guest-copy-cancel")
    open_guest()
    study_find("Checked locally · 2")
    assert study_find("Complete Guest notes QA").get("checked") == "true"
    assert study_find("Complete Guest daily QA").get("checked") == "true"
    study_tap("History: Guest daily QA")
    study_find("Local completion history · 1 dated check-ins")
    study_tap("Task options: Guest daily QA")
    study_tap("Delete Guest daily QA")
    study_tap("Keep local task")
    assert study_find("Complete Guest daily QA").get("checked") == "true"
    study_tap("Delete Guest daily QA")
    study_tap("Confirm local removal")
    study_find("Checked locally · 1")
    assert matching_node(ui_tree(),"Complete Guest daily QA",exact=True,checkable=False) is None
    capture("native-guest-reloaded")
    # A local overlap is explicitly reviewed instead of silently saved.
    for title, clock in [("Guest planned QA", "15:00"), ("Guest overlapping QA", "15:15")]:
        study_tap("New task")
        study_input("Offline task title", title)
        study_tap("Timing and effort details")
        study_input("Offline task time", clock)
        study_input("Offline task duration", "30")
        study_tap("Add offline task")
    study_find("These times overlap")
    study_find("Guest planned QA")
    capture("native-guest-timing-review")
    study_tap("Adjust timing")
    assert study_find("Offline task title").get("text") == "Guest overlapping QA"
    study_tap("Add offline task")
    study_find("These times overlap")
    study_tap("Keep overlapping times")
    study_find("Complete Guest overlapping QA")
    # Dense local plan, not a separate QA-only UI. Keep the same offline plan.
    for idx in range(1, 8):
        study_tap("New task")
        study_input("Offline task title", f"Guest dense task {idx:02d}")
        study_tap("Add offline task")
        study_find("Task added to your offline plan.")
    study_find("Showing 1–8 of 10")
    study_tap("Next offline task page")
    study_find("Showing 9–10 of 10")
    study_tap("Find offline tasks")
    study_input("Find offline task by title or date", "Guest dense task 07")
    study_find("Showing 1–1 of 1")
    study_find("Complete Guest dense task 07")
    capture("native-guest-dense-find")
    study_tap("Clear offline task search")
    study_find("Showing 1–8 of 10")
    print("PASS: actual native guest one-off/effort/priority/duration edit, dated routine history, process restart, reviewed removal and dense task finder")


def learning_path_native_smoke():
    """Actual local course steps with a real prerequisite and dated completion."""
    open_native_study()
    tap("New card")
    study_tap("Project")
    study_input("Card name", "Kotlin QA course")
    study_tap("Save card")
    study_find("Kotlin QA course")
    study_card_section("Plan")
    study_tap("Build learning path")
    study_tap("Add learning step")
    study_tap("Skill")
    study_input("Learning step name", "Basics QA")
    study_tap("Save learning step")
    study_find("Ready now (1)")
    study_tap("Add learning step")
    study_tap("Practice")
    study_input("Learning step name", "Practice QA")
    study_input("Learning step minutes", "25")
    study_tap("Requires Basics QA")
    study_tap("Save learning step")
    study_find("Waiting (1)")
    assert study_find("Complete learning: Practice QA").get("enabled") == "false"
    capture("native-learning-waiting")
    study_tap("Complete learning: Basics QA")
    study_tap("Confirm learning completion")
    study_find("Checked (1)")
    assert study_find("Complete learning: Practice QA").get("enabled") == "true"
    open_native_study()
    study_tap("Open card: Kotlin QA course")
    study_card_section("Plan")
    study_tap("Open learning path")
    study_find("Checked (1)")
    study_find("Ready now (1)")
    capture("native-learning-restored")
    print("PASS: actual native learning prerequisite, reviewed completion and process restart")


def profile_timezone_native_smoke():
    launch_clean_qa()
    if wait_either(["Agenda", "Android reminder QA"]) == "Agenda":
        tap("Home", exact=False)
    scroll_tap("Test profile timezone replacement")
    result=scroll_find("Profile timezone replaced · 1 queued ·",exact=False)
    raw=result.get("text","")+" "+result.get("content-desc","")
    times=re.findall(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z",raw)
    assert len(times)>=2, "Native old and new alarm instants were not both visible"
    from datetime import datetime
    old_time,new_time=[datetime.fromisoformat(v.replace("Z","+00:00")) for v in times[:2]]
    assert (old_time-new_time).total_seconds()==3600
    (OUTPUT/"profile-timezone-replacement.txt").write_text(raw,encoding="utf-8")
    capture("profile-timezone-replaced-native")
    adb("shell","input","keyevent","KEYCODE_HOME")
    adb("shell","input","keyevent","KEYCODE_SLEEP")
    try:
        deadline=time.monotonic()+150
        while time.monotonic()<deadline:
            records=active_notification_records()
            if "QA profile timezone task" in records:
                power=adb("shell","dumpsys","power").decode("utf-8",errors="replace")
                assert re.search(r"mWakefulness=(Asleep|Dozing)",power),"Timezone replacement did not post with device asleep"
                (OUTPUT/"profile-timezone-posted-native.txt").write_text(power+"\n"+records,encoding="utf-8")
                print("PASS: same task and unchanged wall clock under two profile zones; exact native alarm replaced and delivered while asleep")
                return
            time.sleep(.5)
        raise AssertionError("The rescheduled profile-timezone alarm did not post")
    finally:
        adb("shell","input","keyevent","KEYCODE_WAKEUP")
        adb("shell","wm","dismiss-keyguard")

def record_failure(stage):
    # Preserve the real failing screen/diagnostics for each independent stage.
    # Capture failure shouldn't suppress later independent feature checks.
    try:
        capture("failure-"+stage)
        capture("failure")
    except Exception:
        traceback.print_exc()
    try:
        log=adb("logcat","-d","-t","5000")
        (OUTPUT/("logcat-"+stage+".txt")).write_bytes(log)
        (OUTPUT/"logcat.txt").write_bytes(log)
        # Dedicated crash/exit diagnostics survive the noisy UIAutomator
        # main log buffer. Never turn an unavailable diagnostic into a pass.
        for name,args in ((f"crash-{stage}.txt",("logcat","-b","crash","-d")),(f"exit-info-{stage}.txt",("shell","dumpsys","activity","exit-info",PACKAGE)),(f"foreground-{stage}.txt",("shell","dumpsys","window"))):
            try:(OUTPUT/name).write_bytes(adb(*args))
            except (subprocess.CalledProcessError,subprocess.TimeoutExpired):pass
        xml=ET.tostring(ui_tree(),encoding="utf-8")
        (OUTPUT/("failure-"+stage+"-ui.xml")).write_bytes(xml)
        (OUTPUT/"failure-ui.xml").write_bytes(xml)
    except Exception:
        traceback.print_exc()


def recover_after_failure(stage):
    for args in [
        ("shell","input","keyevent","KEYCODE_WAKEUP"),
        ("shell","wm","dismiss-keyguard"),
        ("shell","cmd","statusbar","collapse"),
        ("shell","input","keyevent","KEYCODE_HOME"),
        ("shell","am","force-stop",PACKAGE),
    ]:
        try:adb(*args)
        except Exception:traceback.print_exc()
    if stage=="selected-usage":
        try:adb("shell","cmd","appops","set",PACKAGE,"GET_USAGE_STATS","ignore")
        except Exception:traceback.print_exc()


# Canonical sequence is unchanged for an explicit full run. The CI shards
# use the same APK but a fresh emulator, so one long room/learning journey
# cannot prevent another independent stage from being attempted. Keep selected
# usage and all alarm tests together: the real grant/denial/replacement sequence
# and the later protected/timezone checks share the allowed notification state.
AGENDA_QA_STAGES=("agenda","selected-usage","reminder-tray","x-room","study-cards",
                  "protected-alert","profile-timezone","offline-guest","learning-path")
AGENDA_QA_PHASES={
    "planner":("agenda","offline-guest"),
    "alerts":("selected-usage","reminder-tray","protected-alert","profile-timezone"),
    "room":("x-room",),
    "learning":("study-cards","learning-path"),
}


def agenda_phase_stages(phase):
    if phase=="all":
        return AGENDA_QA_STAGES
    if phase not in AGENDA_QA_PHASES:
        raise ValueError(f"Unknown Agenda Android QA phase: {phase}")
    return AGENDA_QA_PHASES[phase]


def run_agenda_qa(apk,phase="all"):
    stage_names=agenda_phase_stages(phase)  # reject typo before touching device
    OUTPUT.mkdir(parents=True, exist_ok=True)
    results=OUTPUT/"native-stage-results.tsv"
    results.write_text("stage\tstatus\n",encoding="utf-8")
    (OUTPUT/"native-phase.txt").write_text(phase+"\n"+"\n".join(stage_names)+"\n",encoding="utf-8")
    checks={
        "agenda":smoke,
        "selected-usage":selected_usage_smoke,
        "reminder-tray":reminder_smoke,
        "x-room":room_smoke,
        "study-cards":study_card_smoke,
        "protected-alert":protected_alert_native_smoke,
        "profile-timezone":profile_timezone_native_smoke,
        "offline-guest":offline_guest_native_smoke,
        "learning-path":learning_path_native_smoke,
    }
    # The exact QA artifact is installed once per phase, including phases
    # where Agenda is not first. Missing installation cannot count as PASS.
    try:
        adb("install","-r",apk)
        assert adb("shell","pm","path",PACKAGE).strip(), "QA APK did not install"
        if phase=="learning":
            # The original combined order had already restored the real
            # notification permission in reminder-tray. Preserve that
            # precondition on the fresh isolated study emulator. These
            # studies still verify actual OS registration/cancellation;
            # denied/grant/delivery is independently required in alerts.
            permission="android.permission.POST_NOTIFICATIONS"
            adb("shell","pm","grant",PACKAGE,permission)
            package_dump=adb("shell","dumpsys","package",PACKAGE).decode(errors="replace")
            assert re.search(r"android\.permission\.POST_NOTIFICATIONS: granted=true",package_dump), "Study QA requires real granted phone notification permission"
    except Exception:
        record_failure("install")
        raise
    failed=[]
    passed=[]
    for stage in stage_names:
        print("RUN:",stage,flush=True)
        try:
            checks[stage]()
            if stage=="agenda":
                print("PASS: native Android Agenda progress, undo, rest, tabs, move entry, timeline task and study completion/undo and routes, and Add task",flush=True)
            status="PASS"
            passed.append(stage)
        except Exception:
            status="FAIL"
            failed.append(stage)
            traceback.print_exc()
            record_failure(stage)
            recover_after_failure(stage)
        finally:
            with results.open("a",encoding="utf-8") as file:
                file.write(stage+"\t"+status+"\n")
            print(status+": "+stage,flush=True)
    if failed:
        raise AssertionError("Native QA stages failed: "+", ".join(failed))
    assert tuple(passed)==stage_names, "Every required native stage must pass"
    print("PASS: Agenda Android QA phase "+phase+": "+", ".join(passed),flush=True)


if __name__ == "__main__":
    run_agenda_qa(sys.argv[1],os.environ.get("LIFEQUEST_AGENDA_QA_PHASE","all"))
