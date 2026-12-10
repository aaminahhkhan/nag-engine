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


def find(label, *, exact=True, timeout=30):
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
            if matches:
                return node
    raise AssertionError(f"Android Agenda did not show {label!r}")


def tap(label, *, exact=True):
    node = find(label, exact=exact)
    left, top, right, bottom = map(int, re.findall(r"\d+", node.attrib["bounds"]))
    assert right > left and bottom > top, (label, node.attrib["bounds"])
    adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))


def capture(name):
    (OUTPUT / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p"))


def smoke():
    adb("install", "-r", sys.argv[1])
    adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")
    find("Agenda")
    find("1 of 2 complete")
    capture("today")
    tap("Review lecture notes and outline the remaining practice questions", exact=False)
    find("2 of 2 complete")
    tap("Review lecture notes and outline the remaining practice questions", exact=False)
    find("1 of 2 complete")

    tap("Find a task or take a break", exact=False)
    tap("Rest")
    find("Take a break. Your tasks will still be here.")
    capture("rest")
    tap("Coming up", exact=False)
    find("Return library books")
    tap("Move upcoming Return library books")
    find("Move selected for Return library books.")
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
    except Exception:
        capture("failure")
        (OUTPUT / "logcat.txt").write_bytes(adb("logcat", "-d", "-t", "500"))
        raise
