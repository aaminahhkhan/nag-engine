"""Exercise the isolated Agenda fixture through the Android accessibility tree."""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "com.aaminahhkhan.lifequest.agendaqa"
OUTPUT = Path("/tmp/lifequest-agenda-android")


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=45)


def find(label, *, exact=True, checkable=False, timeout=30):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            adb("shell", "uiautomator", "dump", "/sdcard/lifequest-agenda.xml")
            tree = ET.fromstring(adb("shell", "cat", "/sdcard/lifequest-agenda.xml"))
        except (subprocess.CalledProcessError, ET.ParseError):
            continue
        for node in tree.iter("node"):
            values = [node.get("text", ""), node.get("content-desc", "")]
            matches = label in values if exact else any(label in value for value in values)
            if matches and (not checkable or node.get("checkable") == "true"):
                return node
    raise AssertionError(f"Android Agenda did not show {label!r}")


def tap(label, *, exact=True, checkable=False):
    node = find(label, exact=exact, checkable=checkable)
    left, top, right, bottom = map(int, re.findall(r"\d+", node.attrib["bounds"]))
    assert right > left and bottom > top, (label, node.attrib["bounds"])
    adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))


def capture(name):
    (OUTPUT / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p"))


def active_notification_records():
    dump = adb("shell", "dumpsys", "notification", "--noredact", "--package", PACKAGE).decode(
        "utf-8", errors="replace"
    )
    return dump.partition("\n Notification List:\n")[2].split("\n \n", 1)[0]


def reminder_smoke():
    permission = "android.permission.POST_NOTIFICATIONS"
    adb("shell", "pm", "revoke", PACKAGE, permission)
    adb("shell", "pm", "set-permission-flags", PACKAGE, permission, "user-set", "user-fixed")
    adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")
    find("Agenda")
    tap("Home", exact=False)
    find("Android reminder QA")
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
    find("Replacement scheduled · 2 queued")
    capture("notifications-replacement")

    adb("shell", "input", "keyevent", "KEYCODE_HOME")
    adb("shell", "input", "keyevent", "KEYCODE_SLEEP")
    deadline = time.monotonic() + 85
    try:
        while time.monotonic() < deadline:
            records = active_notification_records()
            assert "QA original reminder" not in records, "The replaced reminder posted"
            if "QA moved reminder" in records and "Time for your study session." in records:
                power = adb("shell", "dumpsys", "power").decode("utf-8", errors="replace")
                asleep = re.search(r"mWakefulness=(Asleep|Dozing)", power)
                assert asleep, "Notifications posted without verification of screen sleep"
                (OUTPUT / "reminders-posted.txt").write_text(
                    asleep.group(0) + "\n" + records, encoding="utf-8"
                )
                print("PASS: Android API 36 blocked permission, restored it, replaced a task reminder, "
                      "and posted task and study reminders with the screen asleep")
                return
            time.sleep(2)
        raise AssertionError("The replacement and study reminders did not both post")
    finally:
        adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")


def smoke():
    adb("install", "-r", sys.argv[1])
    adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")
    find("Agenda")
    find("0 of 5 done")
    capture("today")
    tap("Draft the Grade 10 test", exact=False, checkable=True)
    find("1 of 5 done")
    tap("Draft the Grade 10 test", exact=False, checkable=True)
    find("0 of 5 done")

    tap("Plan or rest", exact=False)
    tap("Rest")
    find("rest", exact=False)
    capture("rest")
    tap("Coming up", exact=False)
    find("Review tomorrow’s lesson")
    tap("Move upcoming Review tomorrow’s lesson")
    find("Move task")
    adb("shell", "input", "keyevent", "4")
    tap("Study", exact=False)
    find("Study sessions")
    capture("study")
    tap("Add task")
    find("New task")
    capture("add-task")


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    try:
        smoke()
        print("PASS: native Android Agenda progress, undo, rest, tabs, move entry and Add task")
        adb("shell", "input", "keyevent", "KEYCODE_BACK")
        reminder_smoke()
    except Exception:
        capture("failure")
        (OUTPUT / "logcat.txt").write_bytes(adb("logcat", "-d", "-t", "500"))
        try:
            adb("shell", "uiautomator", "dump", "/sdcard/lifequest-agenda.xml")
            (OUTPUT / "failure-ui.xml").write_bytes(adb("shell", "cat", "/sdcard/lifequest-agenda.xml"))
        except subprocess.SubprocessError:
            pass
        raise
