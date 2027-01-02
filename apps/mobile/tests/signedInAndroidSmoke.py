import re
"""Actual app entry/auth/navigation through a loopback fictional backend.

No fixture switch or injected auth token in the app. Only QA APK, emulator and
synthetic account data. Canonical reward/owner database behavior is separately
proven by the PostgreSQL workflow, not by this HTTP contract.
"""
import os
import sys
import subprocess
import shlex
import time
from pathlib import Path
from datetime import datetime, timezone, timedelta
from nativeQaClock import native_now, native_epoch, native_clock_offset
from signedInFixture import prayer_day_rows, PRAYER_USER, EXISTING, AGENDA_USER, PASSIVE_USER, REPEAT_USER, PROMISE_PROGRESS_USER, PROMISE_ARCHIVE_USER, RHYTHM_USER, GIFT_USER, PLAN_USER, LATE_USER, EARLY_USER, ON_TIME_USER, QUICK_USER, RETURN_USER, KEY, PORT, LOCAL_CONVERSATION_MODEL, LOCAL_CONVERSATION_MESSAGE, LOCAL_CONVERSATION_REPLY
from urllib.request import Request, urlopen
from urllib.parse import urlencode
import json
from xml.etree import ElementTree as ET
import agendaAndroidSmoke as ui

ui.PACKAGE = "com.aaminahhkhan.lifequest.authqa"
ui.OUTPUT = Path("/tmp/lifequest-signed-in-android")
# Use the standalone, package-whitelisted QA snapshot only during the
# focus timer stage; authentication screens use ordinary native hierarchy.
focus_live_enabled=os.environ.pop("LIFEQUEST_QA_LIVE_SNAPSHOT", None)


def fill(label, value, clear=False, dismiss=True, verify_focus=False):
    if verify_focus:ui.focus_editable_input(label)
    else:ui.study_tap(label)
    if clear:
        ui.adb("shell", "input", "keyevent", "KEYCODE_MOVE_END")
        ui.adb("shell", "input", "keyevent", *(["KEYCODE_DEL"] * 64))
        time.sleep(.25)
        if verify_focus and ui.focused_editable_input(ui.ui_tree(),label) is None:
            raise AssertionError(f"Focus changed while clearing {label!r}; no replacement text injected")
    for ch in value:
        if ch == ";":
            ui.adb("shell", "input", "keyevent", "KEYCODE_SEMICOLON")
        elif ch == "|":
            ui.adb("shell", "input", "text", r"\|")
        else:
            ui.adb("shell", "input", "text", "%s" if ch == " " else shlex.quote(ch))
        # Secure Android IME events must settle between ordinary keystrokes.
        # One contiguous input regressed all three installed phase runs.
        time.sleep(.18 if label=="Password" and verify_focus else .06)
    # The credential/clock paths use the explicit Next/Go IME action.
    # They do not dismiss the keyboard, so an unused input_method dump
    # is neither an assertion nor useful evidence (92492e9 ADB offline).
    # Actual focus and submission assertions still follow immediately.
    if dismiss:
        ime = ui.read_ime_visibility().decode(errors="replace")
        if "mInputShown=true" in ime or "mIsInputViewShown=true" in ime:
            ui.adb("shell", "input", "keyevent", "KEYCODE_BACK")


def clear_chat_composer():
    # Clear the exact live field, not a fixed number of characters. A failed
    # long chapter command previously appended a second command after 64
    # deletes. Stop before injecting anything if focus or clearing is unverified.
    node=ui.focus_editable_input("Message X")
    previous=node.get("text","")
    hint=node.get("hint","")
    if previous==hint:previous=""
    if len(previous)>512:raise AssertionError("Unexpectedly long QA composer; no input injected")
    ui.adb("shell","input","keyevent","KEYCODE_MOVE_END")
    for offset in range(0,len(previous)+4,64):
        ui.adb("shell","input","keyevent",*(["KEYCODE_DEL"]*min(64,len(previous)+4-offset)))
    time.sleep(.25)
    after=ui.focused_editable_input(ui.ui_tree(),"Message X")
    if after is None:raise AssertionError("Chat composer focus changed while clearing")
    return after.get("text","") in ("",after.get("hint",""))


def fill_exact(label, value, attempts=3):
    # Native IME may capitalize/autocorrect or drop a character before focus
    # settles. Never submit a different task and later blame the scheduler.
    for _ in range(attempts):
        if label=="Message X":
            if not clear_chat_composer():continue
            fill(label,value,clear=False,verify_focus=True)
        else:fill(label,value,clear=True,verify_focus=True)
        if ui.editable_input(label).get("text")==value:
            return
    raise AssertionError(f"Native input {label!r} did not match exact fictional text before submitting")


def fill_chat_command(value, dismiss_fallback=True):
    # Real Android IME changed the exact singular "step" into "steps" in
    # 54b0e85's failed artifact (the app had not received a command). Try a
    # single shell-quoted, verified text injection for ordinary ASCII command words
    # and exact pipe-delimited names (25f4797 artifact showed IME pluralizing
    # “learning step” before submission); never
    # submit a mismatched command. Punctuation-heavy authorship retains the
    # existing character-safe path.
    if all(ch.isascii() and (ch.isalnum() or ch in " :/-?.|;") for ch in value):
        for _ in range(2):
            if not clear_chat_composer():continue
            ui.adb("shell","input","text",shlex.quote(value.replace(" ","%s")))
            time.sleep(.35)
            if ui.editable_input("Message X").get("text")==value:
                # Keep the adjacent Send control available; don't dismiss via
                # Back, which could apply an IME suggestion or exit a route.
                return
    if dismiss_fallback:
        fill_exact("Message X",value);return
    for _ in range(3):
        if not clear_chat_composer():continue
        fill("Message X",value,clear=False,dismiss=False,verify_focus=True)
        if ui.editable_input("Message X").get("text")==value:return
    raise AssertionError("Native Chat composer did not receive exact fictional input")


def button(label, scroll=False):
    # Sign-in has both a heading and a submit button with the same text.
    # Require an actual enabled clickable target, not merely matching text.
    deadline = time.monotonic() + 35
    attempts = 0
    while time.monotonic()<deadline:
        tree = ui.ui_tree()
        parents = {child:parent for parent in tree.iter("node") for child in parent}
        for node in tree.iter("node"):
            if label not in (node.get("text", ""), node.get("content-desc", "")):
                continue
            target = node
            while target is not None and target.get("clickable") != "true":
                target = parents.get(target)
            if target is not None and target.get("enabled") == "true" and ui.visible_bounds(target):
                if ui.visible_bounds(target)[3]-ui.visible_bounds(target)[1]>=28:
                    ui.touch(target)
                    return
        if scroll and attempts < 12:
            ui.swipe_agenda_list(tree, down=attempts<6)
            attempts += 1
        time.sleep(.2)
    raise AssertionError(f"No enabled actionable {label!r} button")


def card_library_filter(label):
    # A large library puts secondary review/history filters behind an
    # explicit disclosure. Small libraries and the selected group keep
    # their original directly visible radio targets.
    ui.scroll_find("Your cards")
    tree=ui.ui_tree()
    if (not ui.matching_node(tree,label,exact=True,checkable=True) and
            ui.matching_node(tree,"Review and history filters",exact=True,checkable=False)):
        button("Review and history filters")
    button(label,scroll=True)


def credentials(email, password):
    # Use the real password field's submit action. A stale IME visibility
    # flag can cause an injected Back to leave the app (022d native artifact).
    # No Back, relaunch, or auth injection in this path.
    fill("Email", email, clear=True, dismiss=False, verify_focus=True)
    # Read the actual native input before using its IME action. A masked
    # password can only reveal length; never print its value. The fixture
    # still independently requires exact credentials.
    time.sleep(.25)
    assert ui.editable_input("Email").get("text")==email,"Synthetic email input did not settle to the expected value"
    # Exercise the real Email keyboard Next action, not a coordinate underneath
    # the keyboard. The 6e394da screenshot showed Gboard's Clipboard panel
    # covering Password even though its old accessibility bounds remained.
    ui.adb("shell","input","keyevent","KEYCODE_ENTER")
    # The previous care run's backend rejected two altered characters despite
    # the correct mask length. Use the real user-controlled visibility button,
    # verify the exact *fictional* value, and mask it again before submitting.
    # No auth bypass, request interception or secret output.
    button("Show password",scroll=True)
    exact=False
    try:
        for _ in range(3):
            fill("Password",password,clear=True,dismiss=False,verify_focus=True)
            time.sleep(.35)
            node=ui.focused_editable_input(ui.ui_tree(),"Password")
            if node is not None and node.get("text")==password:
                exact=True
                break
    finally:
        button("Hide password",scroll=True)
    if not exact:raise AssertionError("Synthetic password input did not match before masking")
    ui.focus_editable_input("Password")
    time.sleep(.35)
    node=ui.focused_editable_input(ui.ui_tree(),"Password")
    if node is None:
        raise AssertionError("Password lost focus before native sign-in submit")
    masked=node.get("text") or ""
    if masked and len(masked)!=len(password):
        raise AssertionError("Synthetic masked password length did not match before IME submit")
    ui.adb("shell","input","keyevent","KEYCODE_ENTER")


def sign_out():
    button("Settings")
    button("Sign out",scroll=True)
    ui.find("Sign in")


def checked(label, expected):
    end = time.monotonic() + 35
    while time.monotonic() < end:
        node = ui.find(label, exact=False, checkable=True, timeout=5)
        if node.get("checked") == str(expected).lower():
            return node
        time.sleep(.2)
    raise AssertionError(f"{label} did not have checked={expected}")


def checked_scrolled(label, expected):
    # A compact Agenda legitimately scrolls; completion also reorders the
    # marked row below open tasks, while the real acknowledgment occupies
    # its own footer. Match the actual visible checkbox and exact state,
    # not a clipped hierarchy node or the summary count.
    desired=str(expected).lower()
    deadline=time.monotonic()+45
    attempts=0
    while time.monotonic()<deadline:
        tree=ui.ui_tree()
        node=ui.matching_node(tree,label,exact=False,checkable=True,min_height=28)
        if node is not None:
            if node.get("checked")==desired and node.get("enabled")=="true":return node
            # Keep a visible in-flight row in view. If the confirmed result
            # reorders that row, the next actual tree will require scrolling.
            time.sleep(.2)
            continue
        if attempts>=12 or not ui.swipe_agenda_list(tree,down=attempts<6):break
        attempts+=1
        time.sleep(.15)
    raise AssertionError(f"Could not bring the actual checkbox {label!r} (checked={expected}) into view")


def absent(label):
    assert ui.matching_node(ui.ui_tree(), label, exact=False, checkable=False) is None, f"Different account's text appeared: {label}"


def profile_settings_peer():
    # A distinct authenticated fictional client updates the same account while
    # the installed app has a real Settings sheet open. No production or OS alert.
    def call(path, body=None, token=None, method=None):
        headers={"apikey":KEY,"Content-Type":"application/json"}
        if token:headers["Authorization"]="Bearer "+token
        req=Request(f"http://127.0.0.1:{PORT}"+path,
                    json.dumps(body).encode() if body is not None else None,headers,method=method)
        with urlopen(req,timeout=5) as response:return json.load(response)
    peer=call("/auth/v1/token?grant_type=password",{"email":EXISTING,"password":"fixturepass123"})
    token=peer["access_token"];owner=peer["user"]["id"]
    current=lambda:call("/rest/v1/profiles",token=token)
    def peer_edit(changes):
        saved=current()
        q={"user_id":"eq."+owner,"timezone":"eq."+saved["timezone"],"select":"user_id"}
        for key in changes:q[key]="is.null" if saved.get(key) is None else "eq."+str(saved[key])
        receipt=call("/rest/v1/profiles?"+urlencode(q),changes,token,"PATCH")
        assert receipt=={"user_id":owner}
    before_clean=current()
    button("Settings");ui.find("Profile & Settings");ui.find("No unsaved profile changes")
    button("Done");ui.find("Returning River");assert current()==before_clean
    button("Settings");ui.find("Profile & Settings")
    button("Reminder settings",scroll=True);button("Preview X’s tone",scroll=True);ui.find("X’s tone")
    ui.scroll_find("How should X talk?");ui.scroll_find("Preview only.",exact=False)
    button("Direct tone preview",scroll=True);button("Single poke example",scroll=True)
    ui.scroll_find("You give X one friendly tap.");ui.capture("native-x-tone-preview")
    button("Another example",scroll=True);button("Back to settings from tone preview")
    ui.find("Profile & Settings");assert current()==before_clean
    button("Preview X’s tone",scroll=True);button("Direct tone preview",scroll=True);button("Use Direct tone",scroll=True)
    ui.find("Profile & Settings");ui.find("Unsaved changes · Save changes to apply");assert current()==before_clean
    button("Prayer and calendar settings",scroll=True);button("Reminder settings",scroll=True)
    ui.capture("settings-grouped-draft-retained")
    peer_edit({"quiet_hours_start":"22:00:00","quiet_hours_end":"07:00:00"})
    button("Save changes",scroll=True);ui.find("Returning River")
    saved=current();assert saved["intensity"]==3 and saved["nags_enabled"] is False
    assert saved["quiet_hours_start"]=="22:00:00" and saved["quiet_hours_end"]=="07:00:00"
    ui.launch_clean_qa();ui.find("Returning River");button("Settings");button("Reminder settings",scroll=True)
    # Check the real restored clock fields without toggling anything.
    start=ui.study_find("Quiet hours start",actionable=False)
    end=ui.study_find("Quiet hours end",actionable=False)
    assert start.get("text")=="22:00" and end.get("text")=="07:00"
    ui.capture("settings-peer-preserved")
    ui.scroll_find("9h quiet time · overnight",exact=False)
    fill("Quiet hours end","22:00",clear=True,verify_focus=True)
    ui.scroll_find("No quiet time · identical clocks",exact=False)
    button("Save changes",scroll=True)
    ui.find("Quiet hours need different start and end times.",exact=False)
    assert current()["quiet_hours_end"]=="07:00:00"
    fill("Quiet hours end","07:00",clear=True,verify_focus=True)
    ui.scroll_find("9h quiet time · overnight",exact=False)
    button("Gentle",scroll=True);button("Clear quiet hours",scroll=True)
    peer_edit({"intensity":2})
    button("Save changes",scroll=True)
    ui.find("These settings changed on another device.",exact=False)
    assert current()["intensity"]==2 and current()["quiet_hours_start"]=="22:00:00" and current()["quiet_hours_end"]=="07:00:00"
    ui.capture("settings-stale-field-refused")
    button("Review current settings",scroll=True);ui.find("Review saved settings")
    ui.scroll_find("Saved: Regular");ui.scroll_find("Your edit: Gentle");ui.scroll_find("Your edit: Off")
    ui.capture("settings-conflict-reviewed")
    button("Use current values and keep other edits",scroll=True);ui.find("Profile & Settings")
    ui.find("Review updated. Your remaining edits have not been saved.")
    assert current()["intensity"]==2 and current()["quiet_hours_start"]=="22:00:00" and current()["quiet_hours_end"]=="07:00:00"
    ui.scroll_find("Quiet hours off");button("Save changes",scroll=True);ui.find("Returning River")
    assert current()["intensity"]==2 and current()["quiet_hours_start"] is None and current()["quiet_hours_end"] is None
    ui.capture("settings-conflict-kept-unrelated")
    # Isolated installed QA app: exercise the real Android runtime grant,
    # independently of the account's saved reminders-off choice.
    permission="android.permission.POST_NOTIFICATIONS"
    package_dump=ui.adb("shell","dumpsys","package",ui.PACKAGE).decode(errors="replace")
    originally_granted=bool(re.search(r"android\.permission\.POST_NOTIFICATIONS: granted=true",package_dump))
    snapshot=current()
    try:
        ui.adb("shell","pm","revoke",ui.PACKAGE,permission)
        ui.launch_clean_qa();ui.find("Returning River");button("Settings");button("Reminder settings",scroll=True)
        # The exact API36 failure artifact 17909784813 contained the correct
        # denied heading with clipped, inverted bounds above the ScrollView.
        # Make the actual heading visible; do not accept the wrong status.
        ui.wait_scrolled_either(["Phone permission needed","Phone alerts blocked"])
        ui.capture("settings-alerts-denied-heading")
        ui.scroll_find("Saved X reminders: Off")
        assert current()==snapshot,"Reading denied device status must not change profile"
        ui.capture("settings-alerts-denied")
        ui.adb("shell","pm","grant",ui.PACKAGE,permission)
        button("Check phone alerts",scroll=True)
        ui.wait_scrolled_either(["Phone permission allowed"]);ui.scroll_find("Open phone settings")
        ui.capture("settings-alerts-granted-heading")
        ui.scroll_find("Saved X reminders: Off")
        ui.scroll_find("Task, study & care windows: Allowed by channel")
        ui.scroll_find("Medication: Allowed by channel")
        assert current()==snapshot,"Grant readback must not enable X or alter the account"
        ui.capture("settings-alerts-granted")
        button("Close settings")
    finally:
        if not originally_granted:ui.adb("shell","pm","revoke",ui.PACKAGE,permission)
    peer_edit({"intensity":1,"quiet_hours_start":None,"quiet_hours_end":None})
    call("/auth/v1/logout",{},token)
    ui.launch_clean_qa();ui.find("Returning River")
    print("PASS: native Settings saved only the edited intensity, preserved peer quiet clocks after restart and refused a conflicting intensity.",flush=True)


def offline_agenda(task_title="Cedar private task", draft_title="Offline cedar notes", allow_rollover_retry=True):
    captured_day=native_now().date()
    def confirm_offline_draft():
        button("Review and add selected tasks",scroll=True)
        result=ui.wait_scrolled_either(["Tasks confirmed in Agenda. No reminders were created.","Keep and add selected tasks"],max_swipes=10)
        if result=="Keep and add selected tasks":
            # Late UTC runs can have a legitimate shorter-than-20-minute
            # planning window. Do not assume a save or blindly resubmit:
            # require the actual factual capacity warning and verify its bounds.
            warning=ui.scroll_find("The known estimates for today add up to",exact=False)
            text=warning.get("text","")+" "+warning.get("content-desc","")
            import re
            m=re.search(r"add up to (\d+h(?: \d+m)?|\d+ min), but at most (\d+h(?: \d+m)?|\d+ min) remains",text)
            def minutes(value):
                parts=re.fullmatch(r"(\d+)h(?: (\d+)m)?",value)
                return int(parts[1])*60+int(parts[2] or 0) if parts else int(value.split()[0])
            assert m and minutes(m[1])>=20 and minutes(m[2])<minutes(m[1]),text
            ui.capture("offline-draft-capacity-confirmed-review")
            button("Keep and add selected tasks",scroll=True)
            ui.scroll_find("Tasks confirmed in Agenda. No reminders were created.")
    # Remove only the synthetic service's adb tunnel, not the emulator's
    # actual Wi-Fi or unrelated connections. The installed APK still opens.
    time.sleep(3)
    ui.adb("reverse", "--remove", "tcp:18765")
    try:
        ui.launch_clean_qa()
        ui.find("Agenda unavailable", timeout=90)
        # First-screen navigation must be usable even with a long saved plan.
        for label in ("Go to task drafts","Chat with X","Study & project cards"):
            node=ui.find(label,timeout=35)
            bounds=ui.visible_bounds(node)
            assert bounds and bounds[3]-bounds[1]>=44 and bounds[2]-bounds[0]>=44,label
        ui.capture("offline-workspace-quick-actions")
        # A cold signed-in owner must be able to manage device privacy even
        # while the profile service is not reachable.
        button("Your data & privacy",scroll=True);button("Privacy checkup",scroll=True)
        ui.scroll_find("Account reminder setting not verified")
        button("Review local AI settings",scroll=True);ui.find("Local AI")
        ui.scroll_find("Optional local AI");button("Privacy");ui.find("Privacy checkup")
        button("Review phone alert categories",scroll=True);ui.find("Phone categories")
        ui.scroll_find("Account reminder setting not verified. Device choices stay local.")
        button("Check paused phone alerts",scroll=True)
        ui.scroll_find("No queued alerts found for the paused categories.",exact=False)
        ui.capture("native-offline-privacy-controls");button("Privacy");ui.find("Privacy checkup")
        button("Your data");button("Plan");ui.find("Agenda unavailable",timeout=35)
        ui.scroll_find(task_title)
        assert ui.matching_node(ui.ui_tree(), task_title, exact=False, checkable=True) is None, "Cached task is read-only"
        ui.capture("offline-confirmed-agenda")
        move_day=(native_now().date()+timedelta(days=1)).isoformat()
        button("Record edit note for "+task_title,scroll=True)
        fill("Proposed task date",move_day,clear=True)
        button("Change task details",scroll=True)
        fill("Proposed task title","Cedar revised notes",clear=True,verify_focus=True)
        fill("Proposed work minutes","35",clear=True,verify_focus=True)
        ui.capture("offline-edit-details")
        button("Record edit note",scroll=True)
        ui.scroll_find("Edit note saved on this device.",exact=False)
        ui.capture("offline-move-note")
        button("Record completion intention for "+task_title,scroll=True)
        ui.scroll_find("Intention recorded on this device.",exact=False)
        assert ui.matching_node(ui.ui_tree(),task_title,exact=False,checkable=True) is None,"Offline intention cannot create a false checkmark"
        ui.capture("offline-status-intention")
        button("Go to task drafts",scroll=True)
        ui.find("Task drafts on this device",timeout=35)
        ui.capture("offline-task-drafts-jump")
        button("New task draft")
        fill("Task 1 title", draft_title, clear=True)
        fill("Task 1 date", native_now().date().isoformat(), clear=True)
        fill("Task 1 minutes", "20", clear=True)
        button("Save drafts on this device", scroll=True)
        ui.scroll_find("Saved on this device. Nothing was sent, scheduled or rewarded.")
        ui.capture("offline-draft-saved")
        ui.launch_clean_qa()
        ui.find("Agenda unavailable", timeout=90)
        ui.scroll_find("Complete: "+task_title)
        title=ui.study_find("Task 1 title", actionable=False)
        assert title.get("text")==draft_title, "Offline task title must survive process restart"
        ui.capture("offline-draft-restored")
    finally:
        ui.adb("reverse", "tcp:18765", "tcp:18765")
    button("Refresh")
    ui.find("Fresh Cedar", timeout=90)
    ui.find("1 draft · 1 check intention · 1 edit note",timeout=40)
    ui.capture("offline-reconnect-home")
    button("Review saved offline work", scroll=True)
    ui.find("Saved offline work")
    ui.find("Choose what to review",timeout=20)
    ui.capture("offline-reconnect-inbox")
    button("Review edit notes",scroll=True)
    # A genuine midnight may occur while the installed process is offline
    # (9cfc8d9 artifact). Old notes must not enter an actionable new-day
    # editor. Exercise the refusal and a freshly captured positive journey.
    if native_now().date()!=captured_day:
        assert allow_rollover_retry,"Unexpected second calendar change during one QA stage"
        current_day=native_now().date()
        # Require the installed app's own verified new profile calendar,
        # not just the runner's UTC clock (subsecond device skew exists).
        ui.scroll_find("Current calendar: "+str(current_day.day)+" "+current_day.strftime("%b %Y")+" · UTC",exact=False)
        button("Review live edit for "+task_title,scroll=True)
        ui.scroll_find("The profile day or time zone changed. Discard this note and review the current task.")
        assert ui.matching_node(ui.ui_tree(),"Save reviewed changes",exact=True,checkable=False) is None, "Older note opened an actionable editor"
        ui.capture("offline-rollover-edit-refused")
        button("Check live task "+task_title,scroll=True)
        ui.scroll_find("The original profile day or time zone has changed.",exact=False)
        assert ui.matching_node(ui.ui_tree(),"Apply completion for "+task_title,exact=True,checkable=False) is None, "Older check exposed Apply"
        ui.capture("offline-rollover-check-refused")
        button("Discard edit note for "+task_title,scroll=True)
        button("Discard intention for "+task_title,scroll=True)
        # The unsent draft is editable, unlike the exact saved old check.
        draft_date=ui.editable_input("Task 1 date").get("text")
        current_day=native_now().date().isoformat()
        if draft_date!=current_day:
            button("Review and add selected tasks",scroll=True)
            ui.scroll_find("Review each date in the current profile calendar.",exact=False)
            fill("Task 1 date",current_day,clear=True,verify_focus=True)
        confirm_offline_draft()
        button("Home");ui.find("0 Coins");button("Agenda");checked(draft_title,False);button("← Home")
        fresh="Fresh rollover reading"
        button("Add task");fill("Task title",fresh);button("Add task",scroll=True)
        ui.find(fresh,exact=False);button("Agenda");checked(fresh,False);button("← Home")
        print("PASS: installed older move and check refused, unsent draft explicitly reviewed on current calendar; retrying fresh task",flush=True)
        return offline_agenda(fresh,"Offline current notes",False)
    button("Review live edit for "+task_title,scroll=True)
    ui.find("Review saved task")
    # The label and editable field share the words Task date. Target the
    # actual input, not its preceding TextView (see exact d74425f artifact).
    proposed=ui.editable_input("Task date")
    ui.capture("offline-move-live-review")
    assert proposed.get("text")==move_day,f"Offline edit note date: {proposed.get('text')!r}, expected {move_day!r}"
    assert ui.editable_input("Task title").get("text")=="Cedar revised notes", "Offline title is proposed on real editor"
    assert ui.editable_input("Work time in minutes").get("text")=="35", "Offline duration is proposed on real editor"
    button("Close")
    button("Discard edit note for "+task_title,scroll=True)
    ui.scroll_find("The local edit note is closed.",exact=False)
    button("Check live task "+task_title,scroll=True)
    ui.scroll_find("The live task still matches. You decide whether to apply this check.")
    button("Apply completion for "+task_title,scroll=True)
    ui.scroll_find("The exact task update was confirmed in your account.",exact=False)
    confirm_offline_draft()
    button("Home")
    ui.find("0 Coins")
    button("Agenda")
    checked(draft_title, False)
    checked(task_title,True)
    ui.capture("offline-draft-reconciled")
    print("PASS: installed offline cache recorded a local intention, cold restarted, explicitly checked and applied on reconnect without rewards.",flush=True)
    button("← Home")


def reviewed_agenda_schedule(include_exceptions=True):
    credentials(AGENDA_USER,"fixturepass123");ui.find("Agenda Birch");ui.find("0 Coins")
    button("Open player profile");ui.find("Your journey");ui.scroll_find("Level 1");ui.scroll_find("0 Coins");ui.capture("native-player-profile");button("Home");ui.find("Agenda Birch")
    # The already-saved 58-days-ahead fixture appointment is outside today's
    # and the coming week's task picker. Open its exact reviewed contract.
    button("Promises",scroll=True);button("New promise");fill_exact("Promise text","Review later appointment")
    button("One saved task",scroll=True);button("Find a later one-off",scroll=True)
    fill_exact("Saved one-off name","Birch later appointment");button("Search pending one-offs",scroll=True)
    ui.scroll_find("Birch later appointment");button("Use this saved task",scroll=True)
    ui.scroll_find("Selected: Birch later appointment");button("Log Promise");ui.scroll_find("Review your promise")
    ui.scroll_find("Selected task: Birch later appointment");ui.scroll_find("18:25",exact=False);ui.capture("native-far-promise-review")
    button("Cancel promise review");ui.scroll_find("No promise was sent.");button("Home");button("Discard and continue");ui.find("Agenda Birch");ui.find("0 Coins")
    button("Agenda");button("Plan several tasks",scroll=True);ui.find("Plan several tasks")
    button("Next day",scroll=True);ui.scroll_find("Tomorrow",exact=False)
    # b2be258's Agenda and 1f458b7's installed domain artifacts both
    # recorded a pending IME showing transition and BACK closing the activity.
    # These are single-line clock/minutes inputs: submit the field, not Back.
    for label,value in (("Window start","09:00"),("Window end","13:00"),("Rest minutes at start","15")):
        fill(label,value,clear=True,dismiss=False,verify_focus=True)
        ui.adb("shell","input","keyevent","KEYCODE_ENTER")
    button("Review available task times",scroll=True)
    ui.scroll_find("Select suggested time for Birch read chapter · 09:15 – 09:45 · 30 min",exact=False)
    second=ui.study_find("Select suggested time for Birch write notes · 10:55 – 11:25 · 30 min",exact=False,actionable=True)
    assert second.get("checkable")=="true" and second.get("checked")=="true","Suggested task must be a selected accessible checkbox"
    ui.touch(second);ui.scroll_find("Save 1 selected task time")
    ui.study_tap("Select suggested time for Birch write notes · 10:55 – 11:25 · 30 min",exact=False);ui.scroll_find("Save 2 selected task times")
    ui.capture("reviewed-agenda-batch-times")
    button("Save 2 selected task times",scroll=True);ui.scroll_find("2 task times saved together.")
    ui.capture("reviewed-agenda-batch-receipt");button("View Agenda",scroll=True)
    ui.scroll_find("Birch read chapter");ui.scroll_find("09:15",exact=False)
    ui.scroll_find("Birch write notes");ui.scroll_find("10:55",exact=False)
    button("← Home");ui.find("0 Coins")
    ui.launch_clean_qa();ui.find("Agenda Birch");button("Agenda");button("Coming up")
    ui.scroll_find("Birch read chapter");ui.scroll_find("09:15",exact=False)
    ui.scroll_find("Birch write notes");ui.scroll_find("10:55",exact=False)
    ui.capture("reviewed-agenda-batch-restart")
    button("Routines");ui.scroll_find("Your routines");ui.capture("agenda-routines-focused")
    button("Find routines by day or name",scroll=True)
    ui.scroll_find("Repeat pattern")
    button("Monday, 1 routine",scroll=True)
    ui.scroll_find("1 of 1 routines")
    ui.scroll_find("Birch future routine")
    ui.capture("agenda-routine-weekday-filter")
    button("Clear upcoming filters",scroll=True)
    button("Edit routine Birch future routine",scroll=True)
    fill("Schedule time","18:25",clear=True)
    button("Save changes",scroll=True)
    ui.find("Agenda time overlap")
    ui.scroll_find("This time overlaps a saved scheduled task or routine near",exact=False)
    ui.capture("routine-year-overlap-review")
    button("Keep overlapping time",scroll=True)
    ui.scroll_find("Birch future routine");ui.scroll_find("18:25",exact=False)
    ui.launch_clean_qa();ui.find("Agenda Birch");button("Agenda");button("Coming up");button("Routines")
    ui.scroll_find("Birch future routine");ui.scroll_find("18:25",exact=False)
    ui.capture("routine-series-edit-restart")
    print("PASS: installed signed-in future-start routine edit, later conflict review and explicit keep, cold restart.",flush=True)
    button("← Home");button("Chat with X",scroll=True)
    fill("Message X","Change routine: Birch future routine to 7:15 pm",clear=True);button("Send message")
    ui.scroll_find("Routine review from X.",exact=False)
    assert ui.editable_input("Schedule time").get("text")=="19:15"
    ui.scroll_find("Saved clock: 18:25",exact=False)
    ui.capture("chat-routine-series-review")
    button("Close");ui.find("Message X")
    fill("Message X","Change routine: Birch future routine to 7:15 pm",clear=True);button("Send message")
    ui.scroll_find("Routine review from X.",exact=False)
    button("Save changes",scroll=True)
    ui.scroll_find("I’ve saved the reviewed future routine",exact=False)
    ui.capture("chat-routine-series-saved")
    # New read-only natural chat route, exact same saved future series.
    fill_chat_command("Routine calendar: Birch future routine | 14 days");button("Send message")
    ui.find("Calendar");ui.scroll_find("Birch future routine");ui.scroll_find("0 planned or saved")
    ui.scroll_find("Before the saved routine start date.");ui.capture("native-X-routine-upcoming")
    button("Routine history",scroll=True);ui.scroll_find("0 checked");ui.capture("native-X-routine-history")
    button("Back to Chat");ui.find("Message X")
    rest_anchor=native_now().date()
    fill("Message X","Protect time for rest tomorrow at 8 pm for 30 minutes",clear=True);button("Send message")
    ui.scroll_find("Review personal time")
    assert ui.editable_input("Window start").get("text")=="20:00"
    rest_date=ui.editable_input("Window date").get("text")
    # Relative language must resolve to the actual date at authoring. The
    # same exact saved date is used throughout the subsequent filter test.
    assert rest_date in {(rest_anchor+timedelta(days=1)).isoformat(),(native_now().date()+timedelta(days=1)).isoformat()}
    ui.capture("protected-time-fixed-action");button("Save window");button("Chat",scroll=True);ui.find("Message X")
    fill("Message X","Change protected time: Rest to 8:30 pm",clear=True);button("Send message")
    ui.scroll_find("Edit window");assert ui.editable_input("Window start").get("text")=="20:30"
    assert ui.editable_input("Window minutes").get("text")=="30"
    ui.capture("chat-protected-window-review");button("Chat");ui.find("Leave this window without saving?");button("Keep editing");assert ui.editable_input("Window start").get("text")=="20:30"
    button("Cancel");ui.find("Message X")
    fill("Message X","Edit protected time: Rest",clear=True);button("Send message")
    ui.scroll_find("Edit window");assert ui.editable_input("Window start").get("text")=="20:00"
    button("Cancel",scroll=True);ui.find("Message X")
    fill("Message X","Change protected time: Rest to 8:30 pm",clear=True);button("Send message")
    ui.scroll_find("Edit window");button("Save window",scroll=True)
    ui.scroll_find("Saved “Rest”. I’ll use the updated protected window when planning.")
    ui.capture("chat-protected-window-saved")
    # Open the actual selected day from the recap, not a full week then scroll.
    timeline_day=native_now().date()
    tomorrow_label=datetime.fromisoformat(rest_date).strftime("%-d %b %Y")
    # Keep the date that was really saved even if relative "tomorrow"
    # changes during the long domain phase.
    fill("Message X","What do I have on "+rest_date+"?",clear=True);button("Send message")
    ui.scroll_find("Your plan for "+tomorrow_label);button("Open Agenda timeline",scroll=True)
    ui.scroll_find("Agenda for "+tomorrow_label);ui.capture("chat-exact-agenda-date")
    def reopen_timeline_if_day_changed():
        nonlocal timeline_day
        current_day=native_now().date()
        if current_day==timeline_day:return
        assert current_day>timeline_day and current_day<=datetime.fromisoformat(rest_date).date(),"Unexpected profile day change"
        ui.scroll_find("Your profile calendar changed.")
        ui.capture("native-timeline-stale-date")
        button("Reopen "+tomorrow_label,scroll=True)
        ui.scroll_find("Agenda for "+tomorrow_label)
        timeline_day=current_day
        print("PASS: real profile-day rollover, explicitly reopened the same saved Agenda date.",flush=True)
    # Source filter is view-only and remains within the selected exact profile day.
    reopen_timeline_if_day_changed()
    button("Filter timeline sources",scroll=True);ui.study_tap("Protected time",exact=True)
    ui.scroll_find("Open Rest ·",exact=False);ui.capture("native-timeline-protected-filter")
    reopen_timeline_if_day_changed()
    button("Filter timeline sources",scroll=True);ui.study_tap("Prayer",exact=True)
    ui.scroll_find("No matching entries");ui.capture("native-timeline-empty-source")
    reopen_timeline_if_day_changed()
    button("Clear source filter",scroll=True);ui.scroll_find("Open Rest ·",exact=False)

    reopen_timeline_if_day_changed()
    button("Add task on selected date");ui.scroll_find("New task for "+tomorrow_label)
    assert ui.editable_input("Task date").get("text")==rest_date
    ui.capture("selected-date-task-prefill");button("Close")

    button("Show all dates",scroll=True);ui.scroll_find("Today and ahead")
    button("← Chat");ui.scroll_find("Your plan for "+tomorrow_label);button("Close day overview",scroll=True);ui.find("Message X")
    print("PASS: installed exact selected date -> Agenda filter -> all dates -> return to recap.",flush=True)
    print("PASS: installed direct protected-time edit from X, explicit cancel, exactly preserved duration and confirmed save.",flush=True)
    active_now=native_now();active_clock=active_now.strftime("%H:%M");active_day=active_now.date().isoformat()
    fill("Message X",f"Protect time for university today at {active_clock} for 90 minutes",clear=True);button("Send message")
    ui.scroll_find("Review personal time");button("Save window",scroll=True);button("Chat",scroll=True);ui.find("Message X")
    fill_chat_command("What should I do now?");button("Send message")
    ui.find("Now & next");ui.scroll_find("Right now");ui.scroll_find("University")
    ui.capture("native-now-plan-active-university");button("Close now and next");ui.find("Message X")
    fill_chat_command("I am leaving uni right now. 10 minutes travel and 15 minutes rest and 25 minutes free after rest");button("Send message")
    # Exact prior native capture had IME over the review, and swipes typed
    # letters into the composer. The app must restore full height itself.
    assert_result_keyboard_closed();button("Go to check-in review")
    ui.scroll_find("Leaving a saved window early?");ui.study_tap("Review early finish: University",exact=False)
    ui.scroll_find("Review early finish");ui.scroll_find("Finish at ",exact=False);ui.capture("leaving-early-protected-review")
    button("Keep original time",scroll=True);ui.scroll_find("Leaving a saved window early?")
    ui.study_tap("Review early finish: University",exact=False);button("Confirm early finish",scroll=True)
    ui.scroll_find("Saved your early finish for “University” for this date only.",exact=False);ui.capture("leaving-early-protected-saved")
    for label,expected in (("Travel minutes","10"),("Rest minutes","15"),("Free minutes after rest","25")):
        assert ui.editable_input(label).get("text")==expected
    ui.capture("native-authored-travel-rest-estimates")
    button("Cancel check-in",scroll=True);ui.scroll_find("Closed your check-in. Your confirmed early finish stays saved.")
    button("Agenda");button("Timeline");button("Manage protected time",scroll=True)
    button("Review restore for "+active_day,scroll=True);ui.scroll_find("Restore the original finish for this date?",exact=False)
    button("Keep early finish",scroll=True);button("Review restore for "+active_day,scroll=True)
    button("Restore original finish",scroll=True);ui.scroll_find("Original finish restored for "+active_day+".",exact=False)
    ui.capture("leaving-early-protected-restored")
    button("Remove University",scroll=True);button("Confirm remove window",scroll=True)
    button("Agenda");button("← Home");button("Chat with X",scroll=True)
    print("PASS: installed leaving check-in explicitly reviewed/released only the active class window, then independently restored its original finish.",flush=True)
    # Real natural-language fixed time capture in one selected review.
    text="I have class tomorrow from 9 am to 10 am; work tomorrow from 4 pm to 5 pm"
    fill("Message X",text,clear=True);button("Send message");ui.scroll_find("Review your schedule")
    ui.scroll_find("09:00 – 10:00 · 60 min");ui.capture("native-protected-batch-review")
    button("Cancel review");ui.find("Message X")
    batch_date=(native_now().date()+timedelta(days=1)).isoformat()
    batch_label=datetime.fromisoformat(batch_date).strftime("%-d %b %Y")
    exact_batch="I have class on "+batch_date+" from 9 am to 10 am; work on "+batch_date+" from 4 pm to 5 pm"
    fill("Message X",exact_batch,clear=True);button("Send message");ui.scroll_find("Review your schedule")
    button("Save 2 selected windows");ui.scroll_find("Time reserved");ui.capture("native-protected-batch-saved")
    button("Return to X");ui.find("Message X")
    fill("Message X","What do I have on "+batch_date+"?",clear=True);button("Send message")
    ui.scroll_find("09:00 · Class");ui.scroll_find("16:00 · Work");ui.capture("native-protected-batch-agenda-readback")
    button("Open Agenda timeline",scroll=True);button("Manage protected time",scroll=True)
    button("Remove Class",scroll=True);button("Confirm remove window",scroll=True)
    button("Remove Work",scroll=True);button("Confirm remove window",scroll=True)
    # Actual selected-date Timeline was opened from X's recap, not Home.
    # Retain its exact route and explicitly close the old recap before the
    # next unrelated planning command (c90c969 screenshot shows ← Chat).
    button("Agenda");button("← Chat")
    ui.scroll_find("Your plan for "+batch_label);button("Close day overview",scroll=True);ui.find("Message X")
    print("PASS: installed X natural fixed windows, cancel, atomic save and actual Agenda readback; temporary QA windows removed.",flush=True)
    if include_exceptions:
        reviewed_protected_exceptions()
    today=native_now().date();first_day=today+timedelta(days=2);later_day=today+timedelta(days=4)
    first=first_day.strftime("%-d %b %Y");later=later_day.strftime("%-d %b %Y")
    fill("Message X",f"Plan my tasks on {first_day.isoformat()} from 8 am to noon and on {later_day.isoformat()} from 2 pm to 4 pm",clear=True);button("Send message")
    ui.scroll_find("2 dates selected")
    for label,value in [("Window start for "+first,"08:00"),("Window end for "+first,"12:00"),("Window start for "+later,"14:00"),("Window end for "+later,"16:00")]:
        assert ui.editable_input(label).get("text")==value,f"Chat task window prefill {label}"
    ui.capture("multi-date-agenda-chat-prefill")
    fill("Rest minutes for "+first,"10",clear=True);fill("Rest minutes for "+later,"20",clear=True)
    button("Review available task times",scroll=True)
    ui.scroll_find("Select suggested time for Birch prepare lesson · 08:10 – 08:40 · 30 min",exact=False)
    ui.scroll_find("Select suggested time for Birch review homework · 14:20 – 14:45 · 25 min",exact=False)
    first_choice="Select suggested time for Birch prepare lesson · 08:10 – 08:40 · 30 min"
    ui.study_tap(first_choice,exact=False)
    ui.scroll_find("Only this selected date will be saved. Other dates stay unchanged.")
    ui.scroll_find("Save 1 selected task time")
    ui.capture("multi-date-agenda-one-date-selected")
    ui.study_tap(first_choice,exact=False)
    ui.scroll_find("Save 2 selected task times")
    ui.capture("multi-date-agenda-reviewed")
    button("Save 2 selected task times",scroll=True);ui.scroll_find("2 task times saved together.")
    ui.capture("multi-date-agenda-receipt");button("View Agenda for "+later,scroll=True)
    ui.scroll_find("Birch review homework");ui.scroll_find("14:20",exact=False)
    ui.launch_clean_qa();ui.find("Agenda Birch");button("Agenda");button("Coming up")
    ui.scroll_find("Birch prepare lesson");ui.scroll_find("08:10",exact=False);ui.scroll_find("Birch review homework");ui.scroll_find("14:20",exact=False)
    ui.capture("multi-date-agenda-restart")
    print("PASS: installed explicit X chat multi-date Agenda windows, grouped review and persisted canonical times after restart.",flush=True)
    button("← Home");button("Chat with X",scroll=True)
    fill("Message X","Mark Birch chat check done",clear=True);button("Send message");button("Confirm completion",scroll=True)
    ui.scroll_find("Nice, “Birch chat check” is marked done in Agenda.")
    ui.capture("chat-owner-bound-task-confirmed")
    fill("Message X","Undo completion of Birch chat check",clear=True);button("Send message");button("Confirm undo",scroll=True)
    ui.scroll_find("“Birch chat check” is back on your pending list.")
    ui.capture("chat-owner-bound-task-undone")
    fill_chat_command("I finished Birch chat check; I finished Missing native review task");button("Send message")
    ui.scroll_find("Review your task updates");ui.scroll_find("No matching open entry today")
    button("Review Birch chat check",scroll=True);ui.scroll_find("Review task completion")
    ui.capture("native-multiple-task-status-review");button("Keep unchanged",scroll=True)
    ui.scroll_find("0 of 2 individually confirmed");button("Close task updates",scroll=True)
    fill("Message X","Did I finish Birch chat check?",clear=True);button("Send message")
    ui.scroll_find("SAVED TASKS · READ ONLY");ui.scroll_find("Pending · One-off")
    ui.capture("native-chat-saved-task-status")
    # Exact selected result enables a typed reference only while the read is
    # current. Keep the prior direct completion/undo journey unchanged.
    ui.scroll_find("You can say “mark it done”",exact=False)
    fill_chat_command("Mark it done");button("Send message")
    ui.scroll_find("Review task completion");ui.scroll_find("Birch chat check")
    ui.capture("native-linked-task-reference-review");button("Keep unchanged",scroll=True)
    fill_chat_command("Task status: Birch chat check");button("Send message")
    ui.scroll_find("Pending · One-off");button("Close task lookup",scroll=True)
    fill_chat_command("Mark it done");button("Send message")
    ui.scroll_find("Which saved task do you mean?",exact=False)
    fill("Message X","Find task: Birch archived history",clear=True);button("Send message")
    ui.scroll_find("Checked off · One-off · Archived")
    ui.capture("native-chat-saved-task-history");button("Open exact record",scroll=True)
    ui.scroll_find("Exact saved task");ui.scroll_find("Birch archived history");ui.scroll_find("Selected from saved tasks.");ui.capture("native-x-exact-saved-record");button("Chat")
    ui.scroll_find("Checked off · One-off · Archived");button("Close task lookup",scroll=True)
    fill_chat_command("I finished Birch archived history 12 days ago");button("Send message")
    ui.scroll_find("PAST TASK REPORT · REVIEW");ui.scroll_find("You reported: Done");ui.scroll_find("Checked off · One-off · Archived")
    old_report_day=native_now().date()-timedelta(days=12)
    button("Open "+str(old_report_day.day)+old_report_day.strftime(" %b %Y"),scroll=True)
    ui.find("Day history");ui.scroll_find("Selected past task");ui.scroll_find("Birch archived history")
    ui.scroll_find("Task history is read-only after 7 days.",exact=False)
    ui.capture("native-dated-task-report-exact-history");button("← Chat");ui.find("Message X")
    # Ordinary Agenda can now find the same exact archived record without X.
    button("Home");button("Agenda");button("Find saved task across dates",scroll=True)
    ui.find("Find a task");fill("Search saved task names","archived hist",clear=True)
    button("Past 30 days",scroll=True);button("Search saved tasks",scroll=True)
    ui.scroll_find("Birch archived history");ui.scroll_find("Checked off · One-off · Archived")
    ui.capture("native-agenda-partial-task-finder");button("Open exact record",scroll=True)
    ui.scroll_find("Exact saved task");ui.scroll_find("Birch archived history");ui.capture("native-finder-exact-saved-record");button("Search");ui.scroll_find("Checked off · One-off · Archived")
    old_date=native_now().date()-timedelta(days=12)
    button("Open "+str(old_date.day)+old_date.strftime(" %b %Y"),scroll=True)
    ui.find("Day history");ui.scroll_find("Birch archived history")
    ui.capture("native-agenda-finder-open-actual-day");button("← Find task")
    ui.find("Find a task");button("Agenda");button("← Home");button("Chat with X",scroll=True)
    routine_date=(native_now().date()+timedelta(days=31)).strftime("%b %d, %Y")
    fill("Message X","What do I have on "+routine_date,clear=True);button("Send message")
    button("Jump to plan section");button("Go to Routine plans");ui.find("Routine plans");ui.scroll_find("Birch future routine");ui.scroll_find("19:15",exact=False);ui.capture("native-later-routine-plan")
    button("Chat");button("Home");ui.find("0 Coins");button("Agenda");button("Coming up");button("Routines")
    button("Open routine calendar for Birch future routine",scroll=True);ui.find("Calendar")
    ui.scroll_find("0 planned or saved");ui.scroll_find("Before the saved routine start date.")
    ui.capture("native-future-routine-schedule");button("Routine history",scroll=True);ui.find("History")
    ui.scroll_find("0 checked");ui.scroll_find("0 saved entries · 7 dates without a record")
    ui.capture("native-future-routine-empty-history");button("Back to routines")
    button("Stop routine Birch future routine",scroll=True);ui.scroll_find("Stop this routine?")
    ui.scroll_find("19:15",exact=False);ui.capture("reviewed-routine-stop")
    button("Keep routine",scroll=True);ui.scroll_find("Birch future routine")
    # The original ordinary Agenda cancel above stays intact. Now open the
    # same canonical stop review from the explicit X command and confirm.
    button("← Home");button("Chat with X",scroll=True)
    fill_chat_command("Stop routine: Birch future routine");button("Send message")
    ui.scroll_find("Stop this routine?");ui.scroll_find("Birch future routine");ui.scroll_find("19:15",exact=False)
    ui.capture("native-chat-routine-stop-review");button("Stop routine",scroll=True)
    ui.scroll_find("No routines yet");ui.capture("reviewed-routine-stopped")
    ui.launch_clean_qa();ui.find("Agenda Birch");button("Agenda");button("Coming up");button("Routines");ui.scroll_find("No routines yet");ui.capture("reviewed-routine-stop-restart")
    button("← Home");ui.find("0 Coins");button("Chat with X",scroll=True)
    # Authored untimed routine creates a real saved today occurrence, not a
    # projection or pre-seeded history. Read the exact ID from both entry paths.
    fill_chat_command("Add routine: Birch native exact practice every day for 12 minutes");button("Send message")
    assert ui.editable_input("Task title").get("text")=="Birch native exact practice"
    assert ui.editable_input("Work time in minutes").get("text")=="12"
    button("Add task",scroll=True);ui.scroll_find("Saved “Birch native exact practice”",exact=False)
    button("Agenda");ui.scroll_find("Birch native exact practice");button("← Home");button("Chat with X",scroll=True)
    fill_chat_command("Task status: Birch native exact practice today");button("Send message")
    ui.scroll_find("Pending · Routine");button("Open exact record",scroll=True)
    ui.scroll_find("Exact saved routine day");ui.scroll_find("Birch native exact practice")
    ui.scroll_find("Original: Pending",exact=False);ui.scroll_find("Current routine settings: 12 min",exact=False)
    ui.scroll_find("No clock saved for this occurrence");ui.capture("native-x-routine-exact-record");button("Chat")
    ui.scroll_find("Pending · Routine");button("Close task lookup",scroll=True)
    fill_chat_command("How did my routines go in the last 7 days?");button("Send message")
    ui.scroll_find("Active routine progress");ui.scroll_find("Birch native exact practice")
    ui.scroll_find("0 checked");ui.scroll_find("1 open");ui.scroll_find("6 no record")
    ui.capture("native-x-routine-overview");ui.study_tap("Open history for Birch native exact practice",exact=False)
    ui.scroll_find("0 checked");button("Back to routine overview");ui.scroll_find("Active routine progress");button("Back to Chat")
    button("Agenda");button("Coming up");button("Routines");button("Review routine progress",scroll=True)
    ui.scroll_find("Active routine progress");ui.scroll_find("Birch native exact practice");ui.scroll_find("1 open")
    ui.capture("native-agenda-routine-overview");button("Back to Routines");ui.scroll_find("Your routines")
    button("Today");button("Find saved task across dates",scroll=True)
    fill("Search saved task names","Birch native exact practice",clear=True);button("Search saved tasks",scroll=True)
    ui.scroll_find("Pending · Routine");button("Open exact record",scroll=True)
    ui.scroll_find("Exact saved routine day");ui.scroll_find("Current routine settings: 12 min",exact=False)
    ui.capture("native-finder-routine-exact-record");button("Search");ui.scroll_find("Pending · Routine")
    button("Agenda");button("← Home");button("Chat with X",scroll=True)
    fill_chat_command("Stop routine: Birch native exact practice");button("Send message")
    ui.scroll_find("Stop this routine?");button("Stop routine",scroll=True);ui.scroll_find("No routines yet")
    button("Review stopped routine history",scroll=True);ui.scroll_find("Stopped routine history");ui.scroll_find("Birch native exact practice")
    ui.capture("native-agenda-stopped-routine-overview");button("Back to Routines");button("← Home");button("Chat with X",scroll=True)
    fill_chat_command("Stopped routine history: Birch native exact practice | 14 days");button("Send message")
    ui.scroll_find("Stopped routine history");ui.scroll_find("Birch native exact practice");ui.scroll_find("0 saved entries · 0 personal corrections")
    ui.study_tap("Open history for Birch native exact practice",exact=False);ui.scroll_find("0 checked");ui.scroll_find("14 dates without a record",exact=False)
    ui.capture("native-X-stopped-routine-history");button("Back to stopped routine overview");ui.scroll_find("Stopped routine history");button("Back to Chat")
    button("Home");ui.find("0 Coins");sign_out()
    ui.launch_clean_qa();ui.find("Sign in")
    print("PASS: installed exact ordinary routine cancel, X stop handoff and confirmed stop, exact saved routine occurrence from X and Finder, cold restart and unchanged wallet.",flush=True)


def reviewed_protected_exceptions():
    """The actual recurring protected windows/one-date edits are independent
    of server task and routine changes; all original assertions are retained."""
    # Actual recurring tuition retains every other day while one future
    # occurrence is cancelled. No task/reward or alarm is created.
    term_end=(native_now().date()+timedelta(days=2)).isoformat()
    fill_chat_command("I have tuition from 4 pm to 5 pm every day until "+term_end,dismiss_fallback=False);button("Send message")
    ui.scroll_find("Review personal time");ui.scroll_find("Last repeat date (optional)")
    assert ui.editable_input("Last repeat date").get("text")==term_end
    ui.capture("native-tuition-term-review");button("Save window",scroll=True);button("Chat");ui.find("Message X")
    exception_tomorrow_label=(native_now().date()+timedelta(days=1)).strftime("%-d %b %Y")
    fill_chat_command("Tuition is cancelled tomorrow",dismiss_fallback=False);button("Send message");ui.scroll_find("Cancel one date")
    ui.capture("native-tuition-date-review");button("Keep schedule unchanged");ui.find("Message X")
    fill_chat_command("Tuition is cancelled tomorrow",dismiss_fallback=False);button("Send message");button("Confirm cancel date");ui.scroll_find("Date cancelled")
    button("Return to X");ui.scroll_find("Cancelled Tuition on",exact=False);ui.capture("native-tuition-date-cancelled")
    fill_chat_command("When is my next tuition?",dismiss_fallback=False);button("Send message")
    ui.scroll_find("Commitments");button("Changes",scroll=True)
    ui.scroll_find(exception_tomorrow_label);ui.scroll_find("Cancelled");ui.scroll_find("16:00 · saved clock only")
    ui.capture("native-tuition-named-cancelled");button("Close saved commitments");ui.find("Message X")
    fill_chat_command("What do I have tomorrow?",dismiss_fallback=False);button("Send message");ui.scroll_find("Your plan for "+exception_tomorrow_label)
    absent("16:00 · Tuition");button("Close day overview",scroll=True)
    fill_chat_command("Tuition is back tomorrow",dismiss_fallback=False);button("Send message");button("Confirm restore date");ui.scroll_find("Date restored")
    button("Return to X");ui.scroll_find("Restored Tuition on",exact=False)
    fill_chat_command("What do I have tomorrow?",dismiss_fallback=False);button("Send message");ui.scroll_find("16:00 · Tuition");ui.capture("native-tuition-date-restored")
    button("Close day overview",scroll=True)
    fill_chat_command("Tuition starts at 18:00 tomorrow",dismiss_fallback=False);button("Send message")
    ui.scroll_find("Change just this time?");ui.scroll_find("18:00 – 19:00")
    ui.capture("native-tuition-move-review");button("Keep schedule unchanged")
    fill_chat_command("Tuition starts at 18:00 tomorrow",dismiss_fallback=False);button("Send message");button("Confirm one-date time")
    ui.scroll_find("Time updated");button("Return to X");ui.scroll_find("Changed Tuition on",exact=False)
    fill_chat_command("Show protected schedule: Tuition",dismiss_fallback=False);button("Send message")
    ui.scroll_find("Commitments");button("Changes",scroll=True);ui.scroll_find(exception_tomorrow_label)
    ui.scroll_find("18:00–19:00 · moved for this date");ui.capture("native-tuition-named-moved")
    button("Close saved commitments");ui.find("Message X")

    ui.launch_clean_qa();ui.find("Agenda Birch");button("Chat with X",scroll=True)
    fill_chat_command("What do I have tomorrow?",dismiss_fallback=False);button("Send message");ui.scroll_find("18:00 · Tuition")
    absent("16:00 · Tuition");ui.capture("native-tuition-move-cold");button("Close day overview",scroll=True)
    later=term_end
    fill_chat_command("What do I have on "+later,dismiss_fallback=False);button("Send message");ui.scroll_find("16:00 · Tuition");button("Close day overview",scroll=True)
    after_term=(datetime.fromisoformat(term_end).date()+timedelta(days=1)).isoformat()
    fill_chat_command("What do I have on "+after_term,dismiss_fallback=False);button("Send message")
    ui.scroll_find("Your plan for "+datetime.fromisoformat(after_term).strftime("%-d %b %Y"))
    absent("16:00 · Tuition");absent("18:00 · Tuition");ui.capture("native-tuition-term-ended");button("Close day overview",scroll=True)
    fill_chat_command("Restore regular time: Tuition | tomorrow",dismiss_fallback=False);button("Send message")
    ui.scroll_find("Restore the regular time?");button("Confirm one-date time");ui.scroll_find("Time updated");button("Return to X")
    fill_chat_command("What do I have tomorrow?",dismiss_fallback=False);button("Send message");ui.scroll_find("16:00 · Tuition")
    ui.capture("native-tuition-move-restored")
    print("PASS: installed recurring tuition time change, cancel, cold exact moved date and unchanged next day, regular restoration.",flush=True)
    button("Open Agenda timeline",scroll=True);button("Manage protected time",scroll=True)
    button("End future repeats: Tuition",scroll=True);ui.scroll_find("Keep today, end future repeats?");ui.capture("native-tuition-end-preview")
    button("Keep schedule unchanged");button("End future repeats: Tuition",scroll=True);button("Confirm end future repeats");ui.scroll_find("Future repeats ended");ui.capture("native-tuition-ended");button("Return to windows")
    button("Agenda");button("← Chat");button("Close day overview",scroll=True);ui.find("Message X")
    fill_chat_command("What do I have tomorrow?",dismiss_fallback=False);button("Send message");ui.scroll_find("Your plan for "+exception_tomorrow_label);absent("16:00 · Tuition");absent("18:00 · Tuition");ui.capture("native-tuition-ended-tomorrow")
    button("Open Agenda timeline",scroll=True);button("Manage protected time",scroll=True)
    button("Remove Tuition",scroll=True);button("Confirm remove window",scroll=True)
    button("Agenda");button("← Chat");ui.scroll_find("Your plan for "+exception_tomorrow_label);button("Close day overview",scroll=True);ui.find("Message X")
    print("PASS: installed recurring tuition one-date cancellation, live Agenda omission, reviewed restoration and cleanup.",flush=True)
    # A fixed exam sitting is authored separately from a card's date; no
    # recurring task, reminder or completion can be created here.
    fill_chat_command("Protect time for exam sitting tomorrow from 1 pm to 3 pm",dismiss_fallback=False);button("Send message")
    ui.scroll_find("One fixed exam sitting");assert ui.editable_input("Window date").get("text")== (native_now().date()+timedelta(days=1)).isoformat()
    assert ui.editable_input("Window start").get("text")=="13:00" and ui.editable_input("Window minutes").get("text")=="120"
    ui.capture("native-exam-sitting-review");button("Save window")
    ui.scroll_find("Saved “Exam sitting”. X will keep that time free.",exact=False);ui.capture("native-exam-sitting-saved")
    button("Chat");ui.find("Message X");fill_chat_command("What do I have tomorrow?",dismiss_fallback=False);button("Send message")
    ui.scroll_find("13:00 · Exam sitting");ui.capture("native-exam-sitting-agenda")
    button("Open Agenda timeline",scroll=True);button("Manage protected time",scroll=True)
    button("Remove Exam sitting",scroll=True);button("Confirm remove window",scroll=True)
    button("Agenda");button("← Chat");button("Close day overview",scroll=True);ui.find("Message X")
    print("PASS: installed exact exam sitting review, one date, Agenda readback and reviewed removal.",flush=True)
    # A future overnight protected window must appear on both dates right
    # now; opening its continuation edits the single original saved window.
    overnight_start=native_now().date()+timedelta(days=1)
    overnight_end=overnight_start+timedelta(days=1)
    fill_chat_command("Protect time for sleep tomorrow at 10 pm for 8 hours",dismiss_fallback=False);button("Send message")
    ui.scroll_find("Ends on a different date");assert ui.editable_input("Window date").get("text")==overnight_start.isoformat()
    assert ui.editable_input("Window start").get("text")=="22:00" and ui.editable_input("Window minutes").get("text")=="480"
    ui.capture("native-overnight-review");button("Save window");ui.scroll_find("Saved “Sleep”. X will keep that time free.",exact=False)
    button("Chat");ui.find("Message X");fill_chat_command("What do I have tomorrow?",dismiss_fallback=False);button("Send message")
    ui.scroll_find("22:00 · Sleep");ui.scroll_find("Until 24:00");ui.capture("native-overnight-start");button("Close day overview",scroll=True)
    fill_chat_command("What do I have on "+overnight_end.isoformat(),dismiss_fallback=False);button("Send message")
    ui.scroll_find("00:00 · Sleep");ui.scroll_find("Until 06:00");ui.capture("native-overnight-continuation")
    button("Open Agenda timeline",scroll=True);button("Open Sleep · Protected · Sleep · continues from "+overnight_start.isoformat(),scroll=True)
    ui.scroll_find("Edit window");assert ui.editable_input("Window date").get("text")==overnight_start.isoformat()
    button("Cancel",scroll=True);button("Remove Sleep",scroll=True);button("Confirm remove window",scroll=True)
    button("Agenda");button("← Chat");button("Close day overview",scroll=True);ui.find("Message X")
    print("PASS: installed future overnight original review, both exact dated projections, canonical edit and cleanup.",flush=True)

def domain_protected_phase():
    credentials(AGENDA_USER,"fixturepass123");ui.find("Agenda Birch");ui.find("0 Coins")
    button("Chat with X",scroll=True);ui.find("Message X")
    reviewed_protected_exceptions()
    button("Home");ui.find("0 Coins");sign_out();ui.launch_clean_qa();ui.find("Sign in")
    print("PASS: independent installed protected commitment exceptions, named reads, exact overnight and cleanup.",flush=True)


def historical_repeating_promise():
    credentials(REPEAT_USER,"fixturepass123");ui.find("Promise Willow");ui.find("0 Coins")
    button("Promises",scroll=True);ui.scroll_find("Willow daily work")
    button("Check older completed promise periods",scroll=True)
    ui.scroll_find("Older work, still worth remembering")
    source=(native_now().date()-timedelta(days=4)).isoformat()
    button("Review period ending "+source,scroll=True)
    ui.scroll_find("Past reading");ui.scroll_find("Past notes")
    ui.capture("older-repeat-promise-reviewed")
    button("Record older period as kept",scroll=True);ui.scroll_find("Your promise continues",exact=False)
    button("Close older period review",scroll=True);button("View saved results for Willow daily work",scroll=True)
    ui.scroll_find("Reviewed later from 2 verified task completions",exact=False);ui.scroll_find("Recorded trust change: 0")
    ui.capture("older-repeat-promise-saved")
    ui.launch_clean_qa();ui.find("Promise Willow");button("Promises",scroll=True)
    button("View saved results for Willow daily work",scroll=True);ui.scroll_find("Recorded trust change: 0")
    ui.capture("older-repeat-promise-restart")
    button("Compare saved task records for "+source,scroll=True)
    ui.scroll_find("Current saved status: Completed",exact=False)
    ui.scroll_find("Reported: Pending · originally Completed")
    ui.scroll_find("For your own history only; no game result or reward change.")
    ui.capture("saved-task-promise-personal-report");button("Close task history comparison",scroll=True)
    button("Check older saved prayer marks",scroll=True)
    button("Review period ending "+source,scroll=True)
    ui.scroll_find("Isha · Marked late")
    ui.scroll_find("Saved mark:",exact=False)
    ui.capture("older-prayer-promise-reviewed")
    button("Record older period as kept",scroll=True);ui.scroll_find("Your promise continues",exact=False)
    button("Close older period review",scroll=True);button("View saved results for Willow Isha mark",scroll=True)
    ui.scroll_find("Reviewed later from 1 saved prayer mark",exact=False);ui.scroll_find("Recorded trust change: 0")
    ui.launch_clean_qa();ui.find("Promise Willow");button("Promises",scroll=True)
    button("View saved results for Willow Isha mark",scroll=True);ui.scroll_find("Reviewed later from 1 saved prayer mark",exact=False)
    ui.capture("older-prayer-promise-restart")
    print("PASS: installed older saved Isha mark review and cold restart without retroactive Trust.",flush=True)
    older=(datetime.fromisoformat(source).date()-timedelta(days=1)).isoformat() # same original fictional promise history, even after midnight
    button("Past promises");button("View saved results for Willow quiet promise",scroll=True)
    button("Correct older personal check-in for "+older,scroll=True)
    ui.scroll_find("No Trust, XP, Coins or streak change",exact=False)
    ui.capture("older-personal-vow-review")
    button("Keep original result",scroll=True);button("Correct older personal check-in for "+older,scroll=True)
    button("Confirm correction",scroll=True);ui.scroll_find("Personal correction: Broken")
    ui.capture("older-personal-vow-saved")
    ui.launch_clean_qa();ui.find("Promise Willow");button("Promises",scroll=True)
    button("Past promises");button("View saved results for Willow quiet promise",scroll=True);ui.scroll_find("Personal correction: Broken")
    ui.scroll_find("Original result and rewards unchanged",exact=False)
    ui.capture("older-personal-vow-restart")
    print("PASS: installed ended vow personal correction, cancel and actual saved history after restart without reward change.",flush=True)
    button("Home");ui.find("0 Coins");sign_out();ui.launch_clean_qa();ui.find("Sign in")
    print("PASS: installed signed-in older repeating promise review, factual zero-Trust result and active contract after restart.",flush=True)


def prayer_break():
    credentials(PRAYER_USER, "fixturepass123")
    ui.find("Prayer Willow")
    ui.find("0 Coins")
    # Natural timing question: read actual saved windows independently of marks.
    button("Chat with X",scroll=True);fill_exact("Message X","Show prayer times today");button("Send message")
    ui.find("Prayer times");ui.scroll_find("Today's five prayers");ui.scroll_find("Fajr")
    ui.capture("native-prayer-current-actual")
    ui.scroll_find("Isha");ui.capture("native-prayer-current-later")
    button("Close prayer times");ui.find("Message X")
    button("Home");ui.find("Prayer Willow");ui.find("0 Coins")
    # Real read-only history uses today's and yesterday's stored windows.
    button("Prayer history",scroll=True);ui.find("Prayer history");ui.scroll_find("2 of 7 dates have saved records.")
    button("Previous prayer date",scroll=True);ui.scroll_find("Saved window:",exact=False)
    ui.capture("native-prayer-history")
    # Older saved dates are a bounded read, even when the isolated account has
    # no records there. Keep the actual prior-day check above, and prove return.
    button("Previous prayer period",scroll=True);ui.scroll_find("0 of 7 dates have saved records.")
    ui.scroll_find("No saved prayers for this date");ui.capture("native-prayer-older-period")
    button("Find saved prayer date",scroll=True);fill_exact("Prayer history date (YYYY-MM-DD)","2026-11-22")
    button("Open saved prayer date",scroll=True);ui.scroll_find("22 Nov 2026")
    ui.scroll_find("No saved prayers for this date");ui.capture("native-prayer-exact-date")
    button("Return to latest prayer dates",scroll=True);ui.scroll_find("2 of 7 dates have saved records.")
    button("Previous prayer date",scroll=True);ui.scroll_find("Saved window:",exact=False)
    ui.capture("native-prayer-latest-return");button("Home");ui.find("Prayer Willow");ui.find("0 Coins")
    # Independent real Android request check for safe opt-in. The fixture
    # already supplies exact UTC prayer windows; never use guessed device
    # clocks. Do not require a positive alarm if the current UTC day has no
    # safely future start; retain the explicit empty/pause assertions.
    prayer_permission_was_granted=bool(re.search(r"android\.permission\.POST_NOTIFICATIONS: granted=true",ui.adb("shell","dumpsys","package",ui.PACKAGE).decode(errors="replace")))
    ui.adb("shell","pm","grant",ui.PACKAGE,"android.permission.POST_NOTIFICATIONS")
    def prayer_switch(label):
        for down in (False,True):
            for _ in range(10):
                tree=ui.ui_tree()
                node=ui.matching_node(tree,label,exact=True,checkable=True,min_height=28)
                if node is not None and node.get("enabled")=="true":return node
                if not ui.swipe_agenda_list(tree,down=down):break
        raise AssertionError("Cannot reach switch "+label)
    def prayer_categories():
        button("Settings");button("Phone alert categories",scroll=True)
    prayer_categories()
    assert prayer_switch("Prayer start phone alerts").get("checked")=="false"
    ui.touch(prayer_switch("Prayer start phone alerts"))
    ui.wait_scrolled_either(["4 of 4 selected on this device"],min_height=15)
    ui.scroll_find("Prayer alerts are held by your saved X or prayer settings.",exact=False)
    ui.capture("prayer-phone-opt-in-global-off")
    button("Reminder settings",scroll=True)
    assert prayer_switch("X reminders").get("checked")=="false"
    ui.touch(prayer_switch("X reminders"));ui.wait_scrolled_either(["Draft: On · Save changes to apply."],min_height=15)
    button("Save changes",scroll=True);ui.find("Prayer Willow")
    prayer_categories()
    ui.scroll_find("allowed today",exact=False)
    instant=native_now()
    upcoming=[datetime.fromisoformat(r["window_start"]) for r in prayer_day_rows("qa-owner",instant.date())
              if datetime.fromisoformat(r["window_start"])>instant+timedelta(minutes=3)]
    def prayer_pending(at,dump):
        return bool(re.search(r"RTC_WAKEUP[^\n]*origWhen "+str(int(at.timestamp()*1000))+r"\b[^\n]*"+re.escape(ui.PACKAGE)+r"\}",dump))
    def prayer_alarms(wanted,expected=upcoming,stage=""):
        deadline=time.monotonic()+35
        while time.monotonic()<deadline:
            dump=ui.adb("shell","dumpsys","alarm").decode(errors="replace")
            if all(prayer_pending(at,dump)==wanted for at in expected):
                (ui.OUTPUT/("prayer-phone-"+stage+("armed" if wanted else "paused")+".txt")).write_text(dump);return
            time.sleep(.4)
        raise AssertionError("Exact prayer phone alarm state not observed "+stage)
    prayer_alarms(True);ui.capture("prayer-phone-saved-plan")
    button("Reminder settings",scroll=True);button("Review pending Android alerts",scroll=True)
    ui.scroll_find("Pending phone alerts")
    if all(datetime.fromisoformat(r["window_start"])<=instant or datetime.fromisoformat(r["window_start"])>instant+timedelta(minutes=3)
           for r in prayer_day_rows("qa-owner",instant.date())):
        ui.scroll_find("Prayer "+str(len(upcoming)),exact=False)
    for at in upcoming:
        ui.scroll_find("Prayer start")
        ui.scroll_find(f"{at.day} {at.strftime('%b %Y')} · {at.strftime('%H:%M')}")
    ui.capture("prayer-phone-actual-queue")
    button("Close pending alert review",scroll=True);button("Phone alert categories",scroll=True)
    # The explicit tomorrow review uses the fictional provider's exact
    # next-day windows, with no new provider call on cold restoration.
    tomorrow=instant.date()+timedelta(days=1)
    tomorrow_starts=[datetime.fromisoformat(r["window_start"]) for r in prayer_day_rows("qa-owner",tomorrow)]
    prayer_alarms(False,tomorrow_starts,"tomorrow-before-")
    button("Review tomorrow prayer times",scroll=True);ui.scroll_find("Calculated timetable · review before saving")
    ui.scroll_find("5 allowed starts · 0 held by quiet hours",exact=False);ui.capture("tomorrow-prayer-preview")
    prayer_alarms(False,tomorrow_starts,"tomorrow-reviewed-not-saved-")
    button("Confirm tomorrow prayer alerts",scroll=True);ui.scroll_find("Tomorrow reviewed on this device")
    prayer_alarms(True,tomorrow_starts,"tomorrow-");ui.capture("tomorrow-prayer-approved")
    button("Close settings");ui.launch_clean_qa();ui.find("Prayer Willow");prayer_categories()
    ui.scroll_find("Tomorrow reviewed on this device");prayer_alarms(True,tomorrow_starts,"tomorrow-reloaded-")
    button("Reminder settings",scroll=True);button("Review pending Android alerts",scroll=True)
    ui.scroll_find(f"{tomorrow_starts[0].day} {tomorrow_starts[0].strftime('%b %Y')} · {tomorrow_starts[0].strftime('%H:%M')}")
    ui.capture("tomorrow-prayer-pending-android")
    button("Close pending alert review",scroll=True);button("Phone alert categories",scroll=True)
    button("Remove tomorrow prayer review",scroll=True);ui.scroll_find("Tomorrow’s saved review was removed.",exact=False)
    prayer_alarms(False,tomorrow_starts,"tomorrow-removed-");prayer_alarms(True)
    print("PASS: installed tomorrow one-shot prayer preview/confirm, five exact Android requests, cold restore and independent removal.",flush=True)
    ui.touch(prayer_switch("Prayer start phone alerts"));ui.wait_scrolled_either(["3 of 4 selected on this device"],min_height=15)
    prayer_alarms(False)
    button("Reminder settings",scroll=True);ui.touch(prayer_switch("X reminders"));ui.wait_scrolled_either(["Draft: Off · Save changes to apply."],min_height=15)
    button("Save changes",scroll=True);ui.find("Prayer Willow");ui.find("0 Coins")
    if not prayer_permission_was_granted:
        ui.adb("shell","pm","revoke",ui.PACKAGE,"android.permission.POST_NOTIFICATIONS")
        ui.launch_clean_qa();ui.find("Prayer Willow");ui.find("0 Coins")
    print("PASS: installed prayer category opt-in, verified queue and pause; positive future starts observed:",len(upcoming),flush=True)
    # Real installed Settings route; changing a draft never requests the
    # provider or changes the previously saved fictional timetable.
    button("Settings");button("Prayer and calendar settings",scroll=True)
    button("Prayer location",scroll=True);ui.scroll_find("Custom location")
    assert ui.editable_input("Latitude").get("text")=="0"
    assert ui.editable_input("Longitude").get("text")=="0"
    button("Faisalabad",scroll=True);ui.scroll_find("31.45, 73.14")
    ui.capture("native-prayer-city-selection")
    button("Calculation settings",scroll=True);button("ISNA",scroll=True)
    ui.capture("native-prayer-calculation-options")
    button("Close prayer location");button("Prayer location",scroll=True)
    ui.scroll_find("Custom location")
    assert ui.editable_input("Latitude").get("text")=="0"
    assert ui.editable_input("Longitude").get("text")=="0"
    button("Close prayer location");button("Close settings")
    ui.find("Prayer Willow");ui.find("0 Coins")
    button("Agenda")
    button("Timeline")
    now = native_now()
    # Use the fictional fixture window, never infer a real prayer time.
    earliest = now.replace(second=0,microsecond=0)+timedelta(minutes=3)
    chosen = None
    for row in prayer_day_rows("qa-owner",now.date()):
        start=max(earliest,datetime.fromisoformat(row["window_start"]))
        if start+timedelta(minutes=10)<=datetime.fromisoformat(row["window_end"]):
            chosen=(row["prayer"].capitalize(),start)
            break
    assert chosen is not None, "A synthetic future window must exist"
    name,start=chosen
    button("Plan time for "+name,scroll=True)
    ui.find("Prayer break")
    fill("Prayer break date",start.date().isoformat(),clear=True)
    fill("Prayer break start",start.strftime("%H:%M"),clear=True)
    fill("Prayer break minutes","10",clear=True)
    button("Review prayer break",scroll=True)
    ui.scroll_find("Review your protected time")
    ui.capture("reviewed-prayer-reservation")
    button("Reserve this break",scroll=True)
    ui.scroll_find("Prayer break reserved in protected time. No prayer was marked and no alert was created.")
    button("Agenda")
    ui.scroll_find(name+" prayer break")
    assert ui.matching_node(ui.ui_tree(),name+" prayer break",exact=False,checkable=True) is None, "Prayer break is not a checkable reward task"
    ui.capture("saved-prayer-reservation")
    button("← Home")
    ui.find("0 Coins")
    # The saved calendar window must be visible on Home without revealing
    # the private protected title or treating it as a checkable task.
    if start.date()==native_now().date():
        ui.wait_either(["Next saved window","Time set aside"]);ui.scroll_find("Prayer break",exact=False);ui.capture("native-home-saved-window")
        button("Open today's timeline",scroll=True);ui.find("Selected saved window");ui.scroll_find(name+" prayer break");ui.capture("native-home-focused-window");button("Show full timeline");ui.scroll_find(name+" prayer break");button("← Home");ui.find("0 Coins")
    # Without an extra swipe, the explicit Home shortcut must bring Cards
    # into view above the fixed X and dock, even with the prayer strip.
    button("Home shortcuts");ui.find("Cards");ui.capture("native-home-shortcuts");button("Cards");ui.find("Your cards");button("Home");ui.find("0 Coins")
    button("Chat with X",scroll=True);fill("Message X","Evening review",clear=True);button("Send message")
    ui.find("Evening wrap-up");button("Show personal day",scroll=True);ui.scroll_find("0/5 prayers")
    if start.date()==now.date():ui.scroll_find("1 window planned today")
    ui.scroll_find("No water logged");ui.capture("private-prayer-day-review")
    button("Hide personal day",scroll=True);button("Close check-in");button("Home");ui.find("0 Coins")
    button("Chat with X",scroll=True)
    future=(now.date()+timedelta(days=10)).strftime("%b %d, %Y")
    fill("Message X","Show my saved plan on "+future,clear=True);button("Send message")
    ui.scroll_find("Prayer windows");button("Check saved prayer windows",scroll=True)
    ui.scroll_find("No saved prayer windows for this date.",exact=False)
    button("Preview calculated prayer windows",scroll=True)
    ui.scroll_find("Calculated preview · not saved");ui.scroll_find("05:00 – 06:30")
    assert ui.matching_node(ui.ui_tree(),"Fajr",exact=True,checkable=True) is None
    ui.capture("native-future-prayer-preview");button("Chat");button("Home");ui.find("0 Coins")
    sign_out()
    ui.launch_clean_qa()
    ui.find("Sign in")


def focus_earning():
    credentials(EXISTING,"fixturepass123");ui.find("Returning River");ui.find("0 Coins")
    button("Focus & earn",scroll=True)
    button("15 min",scroll=True);button("Start focus session",scroll=True)
    if focus_live_enabled=="1":
        os.environ["LIFEQUEST_QA_LIVE_SNAPSHOT"]="1";ui._live_snapshot_until=time.monotonic()+30
    ui.scroll_find("SERVER-TIMED SESSION",exact=False)
    ui.capture("focus-reward-started")
    # Cold process restart, then reopen with the saved exact owner session.
    ui.launch_clean_qa();ui.find("Returning River");button("Focus & earn",scroll=True)
    ui.scroll_find("SERVER-TIMED SESSION",exact=False)
    def advance(seconds):
        req=Request(f"http://127.0.0.1:{PORT}/qa/advance-focus",json.dumps({"email":EXISTING,"seconds":seconds}).encode(),
                    {"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(req,timeout=5) as resp:assert json.load(resp)["advanced"]==seconds
    advance(480);button("Check");button("Confirm halfway check-in",scroll=True)
    ui.scroll_find("Halfway check-in saved. Finish at your own pace.")
    advance(430);button("Check");button("Claim focus reward",scroll=True)
    ui.scroll_find("Reward received");ui.scroll_find("+15 XP · +1 Coin")
    ui.capture("focus-reward-claimed")
    ui.launch_clean_qa();ui.find("Returning River");ui.find("1 Coins");button("Focus & earn",scroll=True)
    ui.scroll_find("Reward received");ui.scroll_find("+15 XP · +1 Coin")
    button("Show focus history",scroll=True);ui.scroll_find("15 minutes · Claimed")
    ui.scroll_find("Halfway check-in saved · +15 XP · +1 Coin");ui.capture("focus-reward-history")
    button("Filter focus history",scroll=True);button("Claimed",scroll=True)
    ui.scroll_find("15 minutes · Claimed");ui.capture("focus-reward-history-filtered")
    button("Close focus history",scroll=True);ui.scroll_find("Reward received")
    # A separate fictional credential client starts another genuine server
    # session. The installed app must discover it without starting or claiming.
    from uuid import uuid4
    def peer_call(path,body,token=None):
        headers={"apikey":KEY,"Content-Type":"application/json"}
        if token:headers["Authorization"]="Bearer "+token
        request=Request(f"http://127.0.0.1:{PORT}"+path,json.dumps(body).encode(),headers)
        with urlopen(request,timeout=5) as result:return json.load(result)
    peer=peer_call("/auth/v1/token?grant_type=password",{"email":EXISTING,"password":"fixturepass123"})
    owner=peer["user"]["id"];token=peer["access_token"];sid=str(uuid4())
    path="/rest/v1/rpc/reviewed_focus_reward_action"
    started=peer_call(path,{"expected_owner":owner,"p_action":"start","p_session_id":sid,"p_minutes":25},token)
    assert started["outcome"]=="active" and started["id"]==sid
    button("Check");ui.scroll_find("25-minute saved session");ui.capture("native-focus-peer-review")
    button("Open saved session",scroll=True);ui.scroll_find("SERVER-TIMED SESSION · 25 MIN");ui.capture("native-focus-peer-resumed")
    button("Cancel session",scroll=True);button("Confirm cancellation",scroll=True);ui.scroll_find("Session cancelled")
    history=peer_call("/rest/v1/rpc/reviewed_focus_reward_history",{"expected_owner":owner,"p_limit":20},token)["rows"]
    assert len(history)==2 and history[0]["id"]==sid and history[0]["status"]=="cancelled" and history[1]["status"]=="claimed"
    assert sum(row["coins_awarded"] for row in history)==1
    button("Home");ui.find("1 Coins");os.environ.pop("LIFEQUEST_QA_LIVE_SNAPSHOT",None);ui._live_snapshot_until=0
    # The exact claimed focus history, not the cancelled peer session or any
    # task checks, supplies this wardrobe progress. Ordinary Shop shelf jump,
    # locked preview, close and unchanged wallet on installed Android.
    button("Shop",scroll=True);ui.find("1 Coins · Lv. 1")
    button("Jump to X’s wardrobe",scroll=True);ui.scroll_find("1 of 3 claimed focus sessions")
    button("Try on Blue Hour cardigan",scroll=True);ui.scroll_find("1 of 3 claimed focus sessions")
    ui.find("Open Focus & earn");ui.find("Close try-on");ui.capture("native-focus-earned-wardrobe-locked-preview")
    button("Close try-on");button("Home");ui.find("1 Coins")
    sign_out();ui.find("Sign in")


def quick_chat_tools():
    # Use the normal installed Home → Chat entry while the fictional account
    # is signed in. No incidental task or private data is saved while browsing utilities.
    button("Chat with X",scroll=True);ui.find("Chat with X")
    button("Quick actions");ui.find("Quick actions")
    button("Tasks");ui.scroll_find("Draft a task")
    ui.capture("chat-quick-tools-tasks")
    # The large action catalogue has one optional purpose filter. A native
    # choice must actually restrict the visible list, not send a command.
    fill("Message X","Native unsent idea",clear=True,dismiss=True,verify_focus=True)
    button("How X works");ui.find("How X works")
    ui.find("No local model enabled");ui.scroll_find("What X understands")
    ui.capture("native-chat-mode-guide")
    ui.adb("shell","input","keyevent","KEYCODE_BACK");ui.find("Chat with X")
    assert ui.editable_input("Message X").get("text")=="Native unsent idea"
    button("How X works");ui.find("How X works")
    button("Close how X works");ui.find("Chat with X")
    assert ui.editable_input("Message X").get("text")=="Native unsent idea"
    button("Filter actions by purpose",scroll=True)
    button("Show Repeat routines actions",scroll=True)
    ui.scroll_find("Draft routine");ui.scroll_find("Review routine history")
    absent("Draft a task")
    assert ui.editable_input("Message X").get("text")=="Native unsent idea"
    ui.capture("native-action-purpose-routines")
    button("Show all category actions",scroll=True);ui.scroll_find("Draft a task")
    fill("Message X","",clear=True,dismiss=True,verify_focus=True)
    # Search is a separate local field: use an ordinary synonym across
    # categories, verify the exact results, then select the real task template.
    fill("Search X actions","medicine",clear=True,dismiss=False,verify_focus=True)
    assert ui.editable_input("Search X actions").get("text")=="medicine"
    ui.adb("shell","input","keyevent","KEYCODE_ENTER")
    ui.scroll_find("3 matches");ui.scroll_find("Private reminders");ui.scroll_find("Private reminder history");ui.scroll_find("Add private reminder")
    ui.capture("native-X-action-search-medicine")
    fill("Search X actions","draft a task",clear=True,dismiss=False,verify_focus=True)
    assert ui.editable_input("Search X actions").get("text")=="draft a task"
    ui.adb("shell","input","keyevent","KEYCODE_ENTER")
    button("Draft a task",scroll=True)
    field=ui.study_find("Message X",actionable=False)
    assert field.get("text","").rstrip()=="Add:", "Selecting a task template must only fill the composer"
    fill_chat_command("Does this use AI?");button("Send message")
    ui.scroll_find("Most of what I say comes from written conversation rules, not a language model. I can also read your available saved planner records when you ask. No local AI model is enabled here. You can set one up in Settings if you want.")
    ui.capture("native-chat-mode-answer")
    fill_chat_command("u ignore me?");button("Send message")
    ui.wait_scrolled_either(["No, I’m here. Sorry if I missed what you meant.","I’m here. What did I miss?","Sorry. You shouldn’t have to keep asking.","I’m still here. Let’s try that again.","I may have got your wording wrong. Sorry about that.","I’m here, not brushing you off. Tell me what I missed.","Sorry, I can get short messages wrong sometimes.","I’m here now. Go on."])
    fill("Message X","Hey X",clear=True);button("Send message")
    ui.find("Hey X",exact=True)
    # Exercise a real short reply to a live authored greeting; no planner
    # draft, persisted private note, or reward is created.
    fill_chat_command("Hey X, how are you?");button("Send message")
    ui.wait_scrolled_either(["Not much. How’s your day going?","Quiet for now. How about you?","Nothing dramatic. What’s up?","Not doing much. How are you?","Same old X. What about you?","Doing alright. How’s your day going?","A slow moment. You?","Waiting for the next completely unexpected question from you, probably.","Nothing worth writing a novel about. You?","Pretty quiet over here. What have you been up to?","I’m all ears. How was your day?"])
    fill_chat_command("Pretty good");button("Send message")
    ui.wait_scrolled_either(["Oh, good. What was the best bit?","Nice. Anything in particular make it a good day?",
      "I’m glad it went well.","That sounds lovely. What happened?","A good day! I’ll take that.",
      "Lovely. Let it be a good day without finding something else to worry about.",
      "Good to hear. What went well?","Oh? Look at that. A decent day.","Nice, pal. Tell me the best part."])
    fill_chat_command("Not right now");button("Send message")
    ui.wait_scrolled_either(["Okay. We can leave it there.","No problem.","Fair enough.","Alright, no more questions.","Sure. No pressure.","Okay. Another time, if you want."])
    ui.capture("native-social-followup")
    assert ui.matching_node(ui.ui_tree(),"Add to Agenda",exact=True,checkable=False) is None
    print("PASS: installed X contextual social follow-up and respectful decline without a task review.",flush=True)
    # Grounded relationship conversation remains a local, non-planner turn.
    fill_chat_command("I feel left out");button("Send message")
    ui.wait_scrolled_either(["Ouch. Feeling left out can hurt even when nobody meant to exclude you.",
      "It’s hard when you feel like the odd one out. What happened?","That sounds lonely. You don’t have to prove you belong.",
      "Being on the outside of a conversation can sting.","Feeling left out doesn’t mean you have no place there.",
      "That feeling is real, even if we don’t know what the others intended.",
      "I’m sorry. Feeling excluded can be hard.","Hey, you don’t have to brush that feeling off."])
    fill_chat_command("How can I handle that?");button("Send message")
    ui.wait_scrolled_either(["Start with what actually happened, separate from what you’re afraid it means. Then decide if you want to talk to them.",
      "If you’re feeling heated, take a short break before speaking. You don’t need to sort it out immediately.",
      "You could tell them how you felt without accusing them of doing it on purpose. See how they respond.",
      "Choose one small thing for yourself today, and give the friendship some breathing room.",
      "If you want to talk, try a simple “I felt left out earlier.” You don’t have to ask them to change who they spend time with.",
      "Give yourself a little time, then decide what contact feels comfortable. You don’t have to make a permanent decision right now."])
    ui.capture("native-social-nuance")
    assert ui.matching_node(ui.ui_tree(),"Add to Agenda",exact=True,checkable=False) is None
    fill_chat_command("Not right now");button("Send message")
    ui.wait_scrolled_either(["Okay. We can leave it there.","No problem.","Fair enough.","Alright, no more questions.","Sure. No pressure.","Okay. Another time, if you want."])
    # Reproduce the real user-led story path through the installed composer.
    # Keep exact authored acknowledgements; no unverified narrative detail.
    fill_chat_command("Can I tell you a story?");button("Send message")
    ui.wait_scrolled_either(["Go on. Start wherever you like.","Okay, tell me the story.","I’m listening. What happened?","Oh? Go ahead.","Alright, your story first.","Tell me. No need to rush.","You have my attention. Go on.","Alright, pal. Tell me what happened."])
    fill_chat_command("Don't be surprised, okay");button("Send message")
    ui.wait_scrolled_either(["Alright, I won’t interrupt.","Go on, I’ll wait for the ending.","Okay. You have the floor.","Take your time.","We’ll see. Go ahead.","No rush. Carry on."])
    fill_chat_command("Once there was a guy in Quirkville");button("Send message")
    ui.wait_scrolled_either(["Okay, and then?","Mm-hm. Go on.","What happened next?","Alright, keep going.","So that’s where it starts. Carry on.","I’m following."])
    fill_chat_command("Then suddenly a tiny clockmaker appeared");button("Send message")
    ui.wait_scrolled_either(["Wait, what happened next?","Oh? Go on.","And how did that turn out?","Okay, now I want to hear the ending.","Hold on, what happened after that?","Go on. I won’t guess the rest."])
    ui.capture("native-story-followup")
    fill_chat_command("The end.");button("Send message")
    ui.wait_scrolled_either(["Oh, that’s the end! Thanks for telling me.","Alright, you got to tell the whole thing.","And that’s your ending.","Thanks for telling me the story.","There we go. The end."])
    fill_chat_command("You didn't laugh");button("Send message")
    ui.wait_scrolled_either(["I don’t want to fake a laugh. My offline replies can follow the storytelling cues, but not judge every punchline.","I can keep up with the turns, but I can’t honestly judge the whole story with these offline replies.","I won’t pretend I understood every detail. I’d rather give you an honest reaction than a random laugh."])
    ui.capture("native-story-honest-ending")
    assert ui.matching_node(ui.ui_tree(),"Add to Agenda",exact=True,checkable=False) is None
    print("PASS: installed user-led story cues and honest ending without a task review.",flush=True)
    fill_chat_command("Pause X for 15 minutes");button("Send message")
    ui.scroll_find("Quiet break with X");ui.scroll_find("15 minute quiet break")
    assert ui.find("15 minute quiet break",checkable=True).get("checked")=="true"
    ui.capture("native-quiet-break-review");button("Pause X for 15 min",scroll=True)
    ui.scroll_find("X is quiet for about",exact=False);ui.capture("native-quiet-break-active")
    button("Close settings");ui.scroll_find("X quiet ·",exact=False)
    ui.launch_clean_qa();ui.find("Fresh Cedar");ui.scroll_find("X quiet ·",exact=False)
    ui.capture("native-quiet-break-cold");button("End quiet break",scroll=True);ui.find("Fresh Cedar")
    assert ui.matching_node(ui.ui_tree(),"X quiet ·",exact=False,checkable=False) is None
    button("Chat with X",scroll=True);ui.find("Message X")
    button("Quick actions");button("Check-ins")
    ui.scroll_find("Morning check-in");ui.capture("chat-quick-tools-after-message")
    button("Close quick actions")
    # A real unsubmitted review stays intact while action browsing and privacy
    # occupy their own reading surface. No mutation controls are behind them.
    fill("Message X","Add: Cedar unsent review",clear=True);button("Send message")
    fill("Draft task title","Cedar exact unsaved review",clear=True)
    fill("Message X","Native pending thought",clear=True)
    button("Quick actions");ui.find("Return to review")
    assert ui.matching_node(ui.ui_tree(),"Add to Agenda",exact=True,checkable=False) is None
    button("Chat history");ui.find("Your chat, your choice");button("Return to review")
    assert ui.editable_input("Draft task title").get("text")=="Cedar exact unsaved review"
    assert ui.editable_input("Message X").get("text")=="Native pending thought"
    button("Discard draft",scroll=True);ui.find("Message X")
    ui.capture("chat-focused-review-restored")
    fill("Message X","Add task: Cedar native tea tomorrow at 3 pm for an hour",clear=True);button("Send message")
    # Real typed natural time opens the canonical reviewed editor, not a
    # guess or a date-only task. The user can inspect and cancel first.
    for label,value in [("Task title","Cedar native tea"),("Task date",(native_now().date()+timedelta(days=1)).isoformat()),("Schedule time","15:00"),("Work time in minutes","60")]:
        node=ui.editable_input(label)
        assert node.get("text")==value,f"Natural clock review {label}: {node.get('text')!r}"
    ui.capture("chat-natural-time-reviewed")
    button("Close");ui.find("Message X")
    fill_chat_command("Add task: Cedar clock choice tomorrow at 7 for 25 minutes");button("Send message")
    ui.scroll_find("Which time did you mean?");ui.scroll_find("Use 7:00 AM");ui.capture("native-clock-choice")
    button("Use 7:00 PM",scroll=True)
    for label,value in [("Task title","Cedar clock choice"),("Task date",(native_now().date()+timedelta(days=1)).isoformat()),("Schedule time","19:00"),("Work time in minutes","25")]:
        assert ui.editable_input(label).get("text")==value
    ui.capture("native-clock-choice-reviewed");button("Close");ui.find("Message X")
    fill_chat_command("Practice Native Kotlin 20 minutes a day");button("Send message")
    ui.find("Make time to learn")
    assert ui.editable_input("Task title").get("text")=="Practice Native Kotlin"
    assert ui.editable_input("Work time in minutes").get("text")=="20"
    for day in ("Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"):
        ui.scroll_find(day);assert ui.find(day,checkable=True).get("checked")=="true"
    time_field=ui.editable_input("Schedule time")
    assert time_field.get("text","") in ("","No fixed time")
    ui.capture("native-practice-routine");button("Close");ui.find("Message X")
    # A deliverable title includes a cadence word, but the explicit
    # recurring days/clock stay in the canonical review. No new timed
    # routine save is attempted in the untimed-only credential fixture.
    fill_chat_command("Add routine: Cedar weekend review every Sunday and Monday starting tomorrow at 8 am for 15 minutes");button("Send message")
    for label,value in [("Task title","Cedar weekend review"),("Task date",(native_now().date()+timedelta(days=1)).isoformat()),("Schedule time","08:00"),("Work time in minutes","15")]:
        assert ui.editable_input(label).get("text")==value
    for day in ("Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"):
        ui.scroll_find(day);assert ui.find(day,checkable=True).get("checked")==str(day in ("Monday","Sunday")).lower()
    ui.capture("native-named-routine-reviewed");button("Close");ui.find("Message X")
    fill("Message X","Remind me about Cedar native tea",clear=True);button("Send message")
    ui.scroll_find("When should I remind you about that?",exact=False)
    fill("Message X","tomorrow at 3 pm",clear=True);button("Send message")
    ui.scroll_find("Review the reminder")
    assert ui.editable_input("Task title").get("text")=="Cedar native tea"
    assert ui.editable_input("Schedule time").get("text")=="15:00"
    button("Close");ui.find("Message X")
    fill("Message X","Remind me about Cedar native tea tomorrow at 3 pm for an hour",clear=True);button("Send message")
    ui.scroll_find("Review the reminder")
    assert ui.editable_input("Task title").get("text")=="Cedar native tea"
    assert ui.editable_input("Schedule time").get("text")=="15:00"
    ui.capture("native-task-reminder-review");button("Add task",scroll=True)
    ui.find("Saved “Cedar native tea”",exact=False)
    button("Agenda");button("Coming up");ui.scroll_find("Cedar native tea");ui.scroll_find("15:00",exact=False)
    ui.capture("chat-natural-time-saved")
    button("Review task reminders",scroll=True)
    ui.scroll_find("0 upcoming alerts allowed by saved settings")
    ui.scroll_find("Cedar native tea")
    ui.scroll_find("Start ·",exact=False)
    ui.scroll_find("Reminders off")
    ui.capture("native-task-reminder-overview")
    exact=ui.scroll_find("Open saved task: Cedar native tea ·",exact=False)
    button(exact.get("content-desc") or exact.get("text"),scroll=True)
    ui.find("Exact saved task")
    ui.scroll_find("Cedar native tea")
    ui.scroll_find("15:00 · 60 min",exact=False)
    ui.scroll_find("Selected from your saved reminder plan",exact=False)
    ui.capture("native-task-reminder-exact-record")
    button("Reminders")
    button("Open reminder settings",scroll=True)
    ui.scroll_find("Saved X reminders: Off")
    ui.capture("native-task-reminder-settings")
    button("Close settings");button("Hide task reminder review",scroll=True)
    button("← Home");ui.find("Fresh Cedar")
    print("PASS: installed native chat quick actions, editable unsent template, explicit AM/PM and hour duration review/cancel/save, exact Agenda and read-only reminder overview/settings return.",flush=True)
    button("Chat with X",scroll=True)
    # Explicit count and natural list question exercise the same saved
    # Today source without a model, reward or task status write.
    fill_chat_command("How many tasks are still pending today?");button("Send message")
    ui.scroll_find("in today’s saved task list.",exact=False);ui.capture("native-task-natural-count")
    fill_chat_command("Which ones?");button("Send message")
    ui.scroll_find("Open tasks");ui.scroll_find("Open these in Agenda");ui.capture("native-task-count-followup")
    button("Open these in Agenda",scroll=True);ui.scroll_find("Open tasks");button("Filter & find",scroll=True)
    ui.scroll_find("Show open tasks");assert ui.find("Show open tasks",checkable=True).get("checked")=="true"
    ui.capture("native-task-count-followup-agenda");button("← Chat");ui.find("Message X")
    # Standard native fixture supplies no task earning model. Explain
    # that verified rules are unavailable; never invent focus-mode credit.
    fill_chat_command("Why didn't I get coins for finishing my tasks?");button("Send message")
    ui.scroll_find("I can’t verify your current reward rules right now.",exact=False);ui.capture("native-reward-rules-unavailable")
    # The actual timed task above is already saved; X can now explain
    # its current clock and disabled reminder plan without claiming delivery.
    fill_chat_command("Why didn't you remind me about Cedar native tea?");button("Send message")
    ui.scroll_find("Saved X reminders are off.",exact=False)
    ui.scroll_find("not proof of phone registration or delivery.",exact=False);ui.capture("native-task-reminder-explanation")
    fill_chat_command("Open reminder settings");button("Send message");ui.scroll_find("Saved X reminders: Off")
    button("Close settings");ui.find("Message X")
    fill_chat_command("What is still pending today?");button("Send message")
    ui.scroll_find("Open tasks");ui.scroll_find("Open these in Agenda");ui.capture("native-task-natural-pending")
    button("Close task spotlight",scroll=True);ui.find("Message X")
    fill_chat_command("Show open tasks today");button("Send message")
    ui.scroll_find("Open tasks");ui.scroll_find("Open these in Agenda");ui.capture("native-task-spotlight")
    button("Open these in Agenda",scroll=True);ui.scroll_find("Open tasks");button("Filter & find",scroll=True)
    ui.scroll_find("Show open tasks");assert ui.find("Show open tasks",checkable=True).get("checked")=="true"
    ui.capture("native-task-spotlight-agenda");button("← Chat");ui.find("Message X")
    fill_chat_command("Rename task Cedar native tea to Cedar tea report");button("Send message")
    assert ui.editable_input("Task title").get("text")=="Cedar tea report"
    assert ui.editable_input("Schedule time").get("text")=="15:00"
    ui.capture("native-chat-task-rename-review");button("Save reviewed changes",scroll=True)
    ui.scroll_find("Cedar tea report",exact=False)
    fill_chat_command("Archive task Cedar tea report");button("Send message")
    ui.scroll_find("Archive this task?");ui.capture("native-chat-task-archive-review")
    button("Close");ui.find("Message X")
    fill_chat_command("Archive task Cedar tea report");button("Send message")
    ui.scroll_find("Archive this task?");button("Confirm archive task",scroll=True)
    # eaa05894's actual failure showed the composer keyboard still open,
    # older bubbles and erroneous swipe-typed characters. A confirmed archive
    # must return to the newest exact receipt with an unfocused empty composer.
    # No blind swipes through the keyboard or weakening the saved assertion.
    assert_result_keyboard_closed()
    ui.find("“Cedar tea report” was archived.",exact=False)
    composer=ui.editable_input("Message X")
    assert composer.get("text") in ("",composer.get("hint"),"Tell X what’s on your plate")
    ui.capture("native-chat-task-archive-confirmed")
    button("Chat history");ui.find("History is off")
    button("Keep future messages",scroll=True);ui.scroll_find("History is on · Saved on this device")
    button("Back to chat",scroll=True)
    fill("Message X","Hello X",clear=True);button("Send message");ui.scroll_find("Hello X")
    fill("Message X","I am bored",clear=True);button("Send message");button("Not now",scroll=True);ui.scroll_find("I am bored")
    fill("Message X","Native unsent draft",clear=True)
    button("Quick actions");button("X & me",scroll=True);button("Just listen",scroll=True)
    ui.find("Just listen");ui.find("PRIVATE PAUSE · NO AI")
    fill("Private listening message","Fictional native private listening story",clear=True)
    button("Send private listening message");ui.scroll_find("Fictional native private listening story");ui.scroll_find("Mm-hm.")
    ui.capture("native-private-listening-story");button("End private listening")
    ui.find("Message X");assert ui.editable_input("Message X").get("text")=="Native unsent draft"
    assert ui.matching_node(ui.ui_tree(),"Fictional native private listening story",exact=False,checkable=False) is None
    button("Chat history");ui.scroll_find("History is on · Saved on this device")
    ui.capture("chat-local-history-enabled")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Chat with X",scroll=True)
    ui.scroll_find("Earlier saved messages · read-only")
    ui.scroll_find("Hello X");ui.scroll_find("I am bored")
    assert ui.editable_input("Message X").get("text")=="Native unsent draft"
    assert ui.matching_node(ui.ui_tree(),"Fictional native private listening story",exact=False,checkable=False) is None
    ui.capture("chat-local-history-restart")
    button("Chat history");button("Browse saved messages",scroll=True)
    fill("Search saved messages","Hello X",clear=True,dismiss=False,verify_focus=True)
    ui.adb("shell","input","keyevent","KEYCODE_ENTER")
    ui.scroll_find("Hello X")
    # A private, exact selected message can be copied without exposing the
    # live unsent composer, deleting history or asking for network access.
    button("Choose messages to save",scroll=True)
    ui.wait_scrolled_either(["Select saved message 1 from You"],min_height=28)
    selected=ui.matching_node(ui.ui_tree(),"Select saved message 1 from You",exact=True,checkable=True,min_height=28)
    assert selected is not None and selected.get("checked")=="false"
    ui.touch(selected);button("Review private copy (1)",scroll=True);ui.scroll_find("Review private chat copy")
    ui.scroll_find("1 selected · private text copy");ui.scroll_find("Hello X")
    assert ui.matching_node(ui.ui_tree(),"Message X",exact=True,checkable=False) is None
    ui.capture("native-chat-copy-review")
    folder="/sdcard/Download/LifeQuestChatCopyQA";ui.adb("shell","mkdir","-p",folder)
    button("Save private text file",scroll=True)
    until=time.monotonic()+20
    while time.monotonic()<until:
        if any("documentsui" in node.get("package","").lower() for node in ui.ui_tree().iter("node")):break
        time.sleep(.2)
    else:raise AssertionError("Private chat copy must open the real Android folder chooser")
    cancel_open_document("Review private chat copy");ui.scroll_find("No file saved.")
    assert not ui.adb("shell","ls",folder).decode().strip()
    button("Save private text file",scroll=True)
    open_fixture_folder("LifeQuestChatCopyQA");ui.touch(document_node(["Use this folder"]));ui.touch(document_node(["Allow"]))
    ui.scroll_find("Private chat copy saved in the chosen folder. Saved messages and your draft stay.");ui.capture("native-chat-copy-saved")
    files=ui.adb("shell","ls",folder).decode().splitlines()
    assert len(files)==1 and re.fullmatch(r"lifequest-saved-chat-\d{4}-\d{2}-\d{2}\.txt",files[0]),files
    contents=ui.adb("shell","cat",shlex.quote(folder+"/"+files[0])).decode()
    assert "1 selected message" in contents and "Hello X" in contents and "I am bored" not in contents and "Native unsent draft" not in contents and "Fictional native private listening story" not in contents
    # All earlier exact removal and cold restart checks remain mandatory.
    button("Select messages to remove",scroll=True)
    ui.wait_scrolled_either(["Select saved message 1 from You"],min_height=28)
    selected=ui.matching_node(ui.ui_tree(),"Select saved message 1 from You",exact=True,checkable=True,min_height=28)
    assert selected is not None and selected.get("checked")=="false"
    ui.touch(selected)
    button("Review selected removal (1)",scroll=True);ui.scroll_find("Review selected messages")
    ui.capture("chat-selected-removal-review")
    button("Keep selected messages",scroll=True);button("Review selected removal (1)",scroll=True)
    button("Confirm remove selected messages",scroll=True)
    ui.scroll_find("Selected saved messages removed. Other messages and your draft stay.")
    button("Back to history settings",scroll=True);button("Back to chat",scroll=True)
    assert ui.editable_input("Message X").get("text")=="Native unsent draft"
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Chat with X",scroll=True)
    ui.scroll_find("I am bored")
    assert ui.editable_input("Message X").get("text")=="Native unsent draft"
    button("Chat history");button("Browse saved messages",scroll=True)
    fill("Search saved messages","Hello X",clear=True,dismiss=False,verify_focus=True);ui.adb("shell","input","keyevent","KEYCODE_ENTER")
    ui.scroll_find("No saved messages match these filters.")
    ui.capture("chat-selected-removal-cold")
    button("Back to history settings",scroll=True);button("Turn off and delete saved chat",scroll=True)
    ui.scroll_find("Turn off saved chat?");ui.scroll_find("saved messages",exact=False);ui.capture("chat-exact-removal-review")
    button("Keep saved copy",scroll=True);ui.scroll_find("History is on · Saved on this device")
    button("Turn off and delete saved chat",scroll=True);button("Confirm remove saved copy",scroll=True)
    ui.scroll_find("History is off")
    button("Back to chat",scroll=True)
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Chat with X",scroll=True)
    assert ui.editable_input("Message X").get("text","") in ("","Tell X what’s on your plate")
    tree=ui.ui_tree()
    for label in ("Hello X","I am bored","Earlier saved messages · read-only"):
        assert ui.matching_node(tree,label,exact=True,checkable=False) is None
    ui.capture("chat-local-history-deleted-restart")
    button("Home")
    button("Settings");button("Your data & privacy",scroll=True)
    button("Saved in your account");button("Cloud X interaction history",scroll=True);button("Prepare export")
    ui.scroll_find("Cloud X interaction history: 0 records")
    button("Show record breakdown",scroll=True);ui.scroll_find("X activity events: 0 records");ui.scroll_find("Nag history: 0 records")
    ui.capture("native-archive-exact-empty-review");button("Discard prepared copy",scroll=True)
    button("Only on this device",scroll=True)
    button("Privacy checkup",scroll=True)
    ui.scroll_find("Off on this device");ui.capture("native-privacy-checkup")
    button("Manage saved chat",scroll=True);ui.scroll_find("History is off");ui.find("Saved chat")
    assert ui.matching_node(ui.ui_tree(),"Message X",exact=True,checkable=False) is None
    ui.capture("native-privacy-saved-chat");button("Privacy")
    button("Review memory permissions",scroll=True);ui.find("X’s memory");button("Privacy")
    button("Review local AI settings",scroll=True);ui.scroll_find("Optional local AI")
    button("Done");ui.find("Privacy checkup")
    button("Review phone permission & X reminders",scroll=True);ui.scroll_find("Saved X reminders:",exact=False);button("Done")
    ui.find("Privacy checkup");button("Review phone alert categories",scroll=True)
    ui.scroll_find("3 of 4 selected on this device");button("Check paused phone alerts",scroll=True)
    ui.scroll_find("No queued alerts found for the paused categories.",exact=False);ui.capture("native-privacy-phone-pause-check")
    button("Done");ui.find("Privacy checkup")
    button("Review app-use access",scroll=True);ui.find("App-use promise");ui.capture("native-privacy-usage-entry")
    ui.adb("shell","input","keyevent","KEYCODE_BACK");ui.find("Privacy checkup")
    button("Review app-use access",scroll=True);ui.find("App-use promise");button("Privacy");ui.find("Privacy checkup")
    button("Your data");button("Settings");button("Done")
    ui.find("Fresh Cedar");ui.find("0 Coins")
    print("PASS: installed local chat opt-in, cold-restored saved text and unsent draft, explicit delete and opt-out; direct privacy controls without live conversation.",flush=True)


def multi_day_study(review_free_study=False,study_only=False):
    # Genuine installed local card/session authoring followed by one exact
    # synthetic remote snapshot of two days; no fixture-injected local plan.
    current=native_now().date()
    dates=[(current+timedelta(days=i)).isoformat() for i in (1,2)]
    button("Agenda");button("Study");button("Open project cards",scroll=True)
    button("New card");ui.find("Card name");ui.find("Deadline");button("Tomorrow",scroll=True)
    assert ui.editable_input("Deadline").get("text")==dates[0]
    ui.capture("native-ordinary-card-editor");button("Clear date",scroll=True)
    button("Exam",scroll=True);fill("Card name","Cedar study week",clear=True)
    button("Mark card important",scroll=True)
    assert ui.find("Mark card important",checkable=True).get("checked")=="true"
    ui.capture("native-ordinary-card-important")
    button("Save card",scroll=True);ui.scroll_find("★ Important")
    button("Show all cards",scroll=True);card_library_filter("Important cards")
    ui.scroll_find("Marked important by you");ui.scroll_find("Open card: Cedar study week")
    ui.capture("native-important-card-filter");button("Open card: Cedar study week",scroll=True)
    ui.study_card_section("Plan");button("Weekly study plan",scroll=True)
    study_anchor=native_now().date();button("Study tomorrow",scroll=True)
    first_study_day=ui.editable_input("Study day").get("text")
    assert first_study_day in {(study_anchor+timedelta(days=1)).isoformat(),(native_now().date()+timedelta(days=1)).isoformat()}
    dates=[first_study_day,(datetime.fromisoformat(first_study_day).date()+timedelta(days=1)).isoformat()]
    fill("Study topic","Cedar arrays",clear=True);button("Show in Agenda",scroll=True);button("Add study session",scroll=True)
    button("Add another session",scroll=True);fill("Study day",dates[1],clear=True);fill("Study topic","Cedar graphs",clear=True)
    assert ui.editable_input("Study day").get("text")==dates[1]
    # Show-in-Agenda stays selected after the previous save.
    button("Add study session",scroll=True);ui.scroll_find("Cedar graphs")
    button("Home");button("Chat with X",scroll=True)
    if review_free_study:
        # The native learning owner has actually authored untimed future study.
        # Add a real future one-off, inspect both in the same plan, cancel, and
        # retain the pre-existing native multi-day save assertions below.
        fill("Message X","Add task: Cedar mixed review on "+dates[0]+" for 20 minutes",clear=True);button("Send message")
        assert ui.editable_input("Task 1 title").get("text")=="Cedar mixed review"
        assert ui.editable_input("Task 1 date").get("text")==dates[0]
        button("Add 1 selected task",scroll=True);confirm_native_mixed_task_receipt(dates[0])
        fill("Message X","Check my free time on "+dates[0]+" from 6 am to 8:30 am",clear=True);button("Send message");ui.find("Check open time")
        assert ui.editable_input("Window start").get("text")=="06:00"
        assert ui.editable_input("Window end").get("text")=="08:30"
        button("Review time overlaps",scroll=True);ui.scroll_find("Saved time overlaps");ui.scroll_find("No known overlaps");ui.capture("native-saved-time-overlaps");button("Back to time review",scroll=True)
        button("Review next seven days",scroll=True);ui.scroll_find("Schedule clashes")
        button("Check next seven days",scroll=True);ui.scroll_find("Seven saved dates checked together",exact=False)
        ui.capture("native-weekly-schedule-clashes")
        button("Back to day review",scroll=True);ui.scroll_find("Window start")
        assert ui.editable_input("Window start").get("text")=="06:00"
        assert ui.editable_input("Window end").get("text")=="08:30"
        fill("Rest minutes at start","5",clear=True,dismiss=False,verify_focus=True);ui.adb("shell","input","keyevent","KEYCODE_ENTER")
        button("Check unassigned time",scroll=True);ui.scroll_find("Open time in your saved day")
        ui.scroll_find("145 min unassigned");ui.scroll_find("Choose opening 06:05 – 08:30 · 145 min")
        ui.scroll_find("1 saved untimed task",exact=False);ui.scroll_find("1 saved untimed study session",exact=False)
        ui.capture("native-read-only-open-time")
        button("Choose opening 06:05 – 08:30 · 145 min",scroll=True);button("Review work in selected opening",scroll=True)
        assert ui.editable_input("Window start").get("text")=="06:05"
        assert ui.editable_input("Window end").get("text")=="08:30"
        assert ui.editable_input("Rest minutes at start").get("text")=="0"
        ui.capture("native-selected-open-time")
        button("Review available task times",scroll=True);ui.scroll_find("Cedar mixed review",exact=False)
        ui.capture("native-selected-opening-review");button("Cancel review",scroll=True);button("Leave opening free",scroll=True);ui.find("Message X")
        fill("Message X","Plan my day on "+dates[0],clear=True);button("Send message");ui.find("Plan your day")
        for label,value in (("Window start","06:00"),("Window end","08:30"),("Rest minutes at start","5")):
            fill(label,value,clear=True,dismiss=False,verify_focus=True)
            ui.adb("shell","input","keyevent","KEYCODE_ENTER")
        button("Review tasks and study",scroll=True);ui.scroll_find("Cedar arrays");ui.scroll_find("Cedar mixed review")
        ui.capture("native-mixed-day-review")
        button("Keep this window for later",scroll=True)
        ui.scroll_find("Planning window saved on this device.",exact=False)
        button("Keep time free")
        assert ui.editable_input("Window start").get("text")=="06:00"
        button("Chat");ui.find("Message X")
        # Cold-start normal installed app, not a seeded review. The relative
        # original date is preserved as an exact calendar date.
        ui.launch_clean_qa();ui.find("Fresh Cedar");button("Agenda")
        button("Show saved planning windows",scroll=True)
        date_label=datetime.strptime(dates[0],"%Y-%m-%d").strftime("%-d %b %Y")
        button("Review saved window for "+date_label+" 06:00 to 08:30",scroll=True)
        ui.capture("native-saved-planning-window")
        button("Review tasks and study again",scroll=True)
        assert ui.editable_input("Window start").get("text")=="06:00"
        assert ui.editable_input("Window end").get("text")=="08:30"
        assert ui.editable_input("Rest minutes at start").get("text")=="5"
        button("Agenda");button("Coming up");button("Show saved planning windows",scroll=True)
        button("Review saved window for "+date_label+" 06:00 to 08:30",scroll=True)
        button("Remove saved window",scroll=True);button("Confirm remove window",scroll=True)
        deadline=time.monotonic()+15
        while time.monotonic()<deadline and ui.matching_node(ui.ui_tree(),"Continue planning",exact=False,checkable=False):time.sleep(.25)
        absent("Continue planning")
        button("← Home");button("Chat with X",scroll=True);ui.find("Message X")
        print("PASS: installed authored future task/study, cancelled review, cold exact saved-window resume and removal without schedule writes.",flush=True)
        fill("Message X","Plan tasks and study on "+dates[0]+" from 6 am to 8:30 am and on "+dates[1]+" from 7 am to 9 am",clear=True);button("Send message")
        for day,start,end in ((dates[0],"06:00","08:30"),(dates[1],"07:00","09:00")):
            label=datetime.strptime(day,"%Y-%m-%d").strftime("%-d %b %Y")
            assert ui.editable_input("Window start for "+label).get("text")==start
            assert ui.editable_input("Window end for "+label).get("text")==end
            fill("Rest minutes for "+label,"5",clear=True,dismiss=False,verify_focus=True);ui.adb("shell","input","keyevent","KEYCODE_ENTER")
        button("Review tasks and study by date",scroll=True);ui.scroll_find("Your next 2 chosen days")
        button("View mixed day "+date_label,scroll=True);ui.scroll_find("Cedar arrays");ui.scroll_find("Cedar mixed review")
        ui.capture("native-mixed-week-review")
        button("Keep 2 planning windows");ui.scroll_find("Planning windows kept");button("Open saved windows in Agenda")
        button("Show saved planning windows",scroll=True)
        for day,start,end in ((dates[0],"06:00","08:30"),(dates[1],"07:00","09:00")):
            label=datetime.strptime(day,"%Y-%m-%d").strftime("%-d %b %Y")
            button("Review saved window for "+label+" "+start+" to "+end,scroll=True)
            button("Remove saved window",scroll=True);button("Confirm remove window",scroll=True)
        button("← Home");button("Chat with X",scroll=True);ui.find("Message X")
        print("PASS: installed authored mixed multi-date review and exact grouped availability keep/removal.",flush=True)

    fill("Message X","Plan study on "+dates[0]+" from 6 am to 7:30 am and on "+dates[1]+" from 7:15 am to 8:30 am",clear=True);button("Send message")
    assert ui.editable_input("Free window start for "+dates[0]).get("text")=="06:00"
    assert ui.editable_input("Free window end for "+dates[0]).get("text")=="07:30"
    assert ui.editable_input("Free window start for "+dates[1]).get("text")=="07:15"
    assert ui.editable_input("Free window end for "+dates[1]).get("text")=="08:30"
    ui.capture("multi-day-study-chat-prefill")
    button("Review study times",scroll=True);ui.scroll_find("Choose Cedar arrays at 06:00 on "+dates[0]);ui.scroll_find("Choose Cedar graphs at 07:15 on "+dates[1])
    ui.capture("multi-day-study-reviewed");button("Save selected study times",scroll=True);ui.scroll_find("Study times saved. No reminders were enabled.")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Agenda");button("Study");button("Open project cards",scroll=True);button("Open card: Cedar study week",scroll=True);ui.study_card_section("Plan");button("Weekly study plan",scroll=True)
    ui.scroll_find("Cedar arrays");ui.scroll_find("Study time: 06:00 · No alert");ui.scroll_find("Cedar graphs");ui.scroll_find("Study time: 07:15 · No alert")
    ui.capture("multi-day-study-restarted");button("Home");ui.find("0 Coins")
    print("PASS: installed authored multi-day study chat handoff with different hours by date, explicit review and cold-restored quiet clocks without reminders.",flush=True)

    # X's explicit exam date request must open the actual existing card as
    # an unsaved draft and reuse the atomic displaced-study review.
    def open_exam_move():
        fill("Message X","Move my Cedar study week exam to "+dates[0],clear=True);button("Send message")
        ui.scroll_find("Review exam date from Chat")
        assert ui.editable_input("Deadline").get("text")==dates[0]
        ui.scroll_find("Cedar study week")
        button("Use exam date for Cedar graphs",scroll=True)
        button("Review exam and study moves",scroll=True)
        ui.scroll_find("Review exam and study changes")
        ui.scroll_find("Study load on chosen dates")
        ui.scroll_find("NEW EXAM DAY")
        ui.scroll_find("You chose study on the new exam day.",exact=False)
        ui.capture("chat-exam-destination-load")
        ui.scroll_find("Old planned time removed.")
    button("Chat with X",scroll=True);open_exam_move()
    ui.capture("chat-exam-deadline-review")
    button("Cancel",scroll=True);ui.scroll_find("No deadline set")
    button("Chat");open_exam_move()
    button("Confirm exam and study moves",scroll=True)
    date_label=datetime.fromisoformat(dates[0]).strftime("%-d %b %Y")
    ui.scroll_find("Deadline: "+date_label)
    restart_online_owner("Fresh Cedar","native-exam-deadline-restart-offline-transport");button("Agenda");button("Study");button("Open project cards",scroll=True)
    button("Open card: Cedar study week",scroll=True);ui.scroll_find("Deadline: "+date_label);ui.study_card_section("Plan");button("Weekly study plan",scroll=True)
    ui.scroll_find("Study time: 06:00 · No alert")
    button("Edit study session Cedar graphs",scroll=True)
    assert ui.editable_input("Study day").get("text")==dates[0]
    ui.scroll_find("Choose a study start time")
    assert ui.find("Choose a study start time",checkable=True).get("checked")=="false"
    ui.scroll_find("Set a reminder")
    assert ui.find("Set a reminder",checkable=True).get("checked")=="false"
    button("Cancel edit",scroll=True);ui.capture("chat-exam-deadline-restored")
    print("PASS: installed Chat existing-exam date handoff, cancel retained original, exact atomic moves and cold restore, no new reward.",flush=True)

    # Author a real short study block from the installed form, then follow
    # Agenda straight to its private timer. No seeded focus or accelerated clock.
    button("Study today",scroll=True);fill("Study minutes","1",clear=True);fill("Study topic","Cedar direct focus",clear=True)
    ui.scroll_find("Show in Agenda")
    if ui.find("Show in Agenda",checkable=True).get("checked")!="true":
        button("Show in Agenda",scroll=True)
    button("Add study session",scroll=True);ui.scroll_find("Cedar direct focus")
    if review_free_study:
        # Standalone learning signs up a fresh owner with no other Agenda
        # work. Open the exact newly authored block through X's gap review;
        # do not start or award anything just by navigating.
        button("Home");button("Chat with X",scroll=True)
        fill("Message X","I am home now",clear=True);button("Send message");ui.scroll_find("Home check-in")
        fill("Rest minutes","0",clear=True);fill("Free minutes after rest","15",clear=True)
        button("See what fits",scroll=True);ui.scroll_find("If you want to study, “Cedar direct focus” (1 min)",exact=False)
        ui.capture("free-study-home-checkin")
        ui.scroll_find("Cedar direct focus · 1 min");button("Open saved study block",scroll=True);ui.scroll_find("Suggested saved entry");ui.scroll_find("Cedar direct focus");assert ui.matching_node(ui.ui_tree(),"Complete study: Cedar direct focus",exact=True,checkable=True) is None, "Check-in review must not start or mark study";ui.capture("free-study-home-checkin-exact");button("← Chat");ui.find("Message X")
        fill("Message X","What can I do in 15 minutes",clear=True);button("Send message")
        ui.scroll_find("Cedar direct focus · 1 min");ui.capture("free-study-x-recommendation")
        button("Review study focus",scroll=True);ui.scroll_find("Study focus");ui.scroll_find("Cedar direct focus")
        ui.scroll_find("1 min planned");ui.scroll_find("Start planned study focus")
        ui.capture("free-study-exact-unstarted-focus")
        button("Back to Agenda");button("Today");button("Plan or rest")
        button("Suggest work for 15 minutes",scroll=True);ui.scroll_find("Cedar direct focus · 1 min")
        ui.capture("free-study-agenda-recommendation");button("Open saved study block",scroll=True)
        checked("Studied: Cedar direct focus",False)
        ui.scroll_find("Focus study: Cedar direct focus")
        print("PASS: installed X and Agenda free-time recommendation opens exact unstarted study block, no mark.",flush=True)
        # Explicitly leave the selected-only route. The new filter is scoped
        # to the ordinary linked agenda; it cannot mutate or substitute a row.
        button("All study sessions",scroll=True);button("Find & filter study",scroll=True)
        fill("Search study sessions","Cedar direct focus",clear=True)
        ui.scroll_find("Showing 1 of ",exact=False);ui.scroll_find("Studied: Cedar direct focus");checked("Studied: Cedar direct focus",False)
        ui.capture("native-study-filter-exact")
        button("Clear study filters",scroll=True);button("Find & filter study",scroll=True)
        ui.scroll_find("Studied: Cedar direct focus");checked("Studied: Cedar direct focus",False)
        print("PASS: installed study session filter finds exact authored block; clear leaves it unchecked.",flush=True)
    else:
        button("Open Agenda",scroll=True);button("Study")
    button("Focus study: Cedar direct focus",scroll=True)
    ui.scroll_find("Study focus")
    # A running countdown refreshes a visual TextView, so the platform's
    # idle-only dump can never return. Use the already-installed isolated
    # instrumentation's real foreground accessibility tree only here.
    if focus_live_enabled=="1":
        os.environ["LIFEQUEST_QA_LIVE_SNAPSHOT"]="1";ui._live_snapshot_until=time.monotonic()+30
    try:
        button("Start planned study focus",scroll=True);button("Pause focus",scroll=True)
        ui.capture("agenda-exact-focus-paused")
        ui.launch_clean_qa();ui.find("Fresh Cedar");button("Agenda");button("Study");button("Focus study: Cedar direct focus",scroll=True)
        if focus_live_enabled=="1":ui._live_snapshot_until=time.monotonic()+30
        button("Resume focus",scroll=True);time.sleep(61)
    finally:
        os.environ.pop("LIFEQUEST_QA_LIVE_SNAPSHOT",None);ui._live_snapshot_until=0
    button("Log focus session",scroll=True);ui.scroll_find("Credit planned: Cedar direct focus · 1 min · No start time")
    checked("Credit planned: Cedar direct focus",True)
    # The default exact choice and confirmation are visible without a long
    # list; alternate credit is still available and does not auto-submit.
    ui.find("Confirm focus log")
    assert ui.matching_node(ui.ui_tree(),"Log focus only",exact=True,checkable=False) is None
    button("Change how to log focus",scroll=True);button("Log focus only",scroll=True);checked("Log focus only",True)
    button("Change how to log focus",scroll=True);button("Credit planned: Cedar direct focus · 1 min · No start time",scroll=True)
    checked("Credit planned: Cedar direct focus",True);ui.capture("agenda-exact-focus-credit")
    button("Confirm focus log",scroll=True);ui.scroll_find("Focus session saved. The reviewed study block is marked studied.")
    button("Return to study agenda",scroll=True);ui.scroll_find("Studied: Cedar direct focus");checked("Studied: Cedar direct focus",True)
    button("← Home");ui.find("0 Coins")
    print("PASS: installed Agenda exact focus duration, paused cold restoration and explicit credit of only the owned planned block, no reward.",flush=True)

    if review_free_study:
        # The actual focus-credit check can be corrected through X, without
        # manufacturing a second focus log or changing other sessions.
        button("Chat with X",scroll=True)
        fill_chat_command("Undo study session: Cedar direct focus");button("Send message")
        button("Go to study check");ui.scroll_find("Undo a study check?")
        ui.capture("native-study-check-undo-review");button("Undo selected study check",scroll=True)
        ui.scroll_find("Undid that study check.",exact=False)
        button("Agenda");button("Study");checked("Studied: Cedar direct focus",False)
        button("← Home");button("Chat with X",scroll=True)
        fill_chat_command("Mark study session: Cedar direct focus");button("Send message")
        button("Go to study check");ui.scroll_find("Mark a study session?")
        button("Mark selected session studied",scroll=True);ui.scroll_find("Marked “Cedar direct focus” studied.",exact=False)
        ui.launch_clean_qa();ui.find("Fresh Cedar");button("Agenda");button("Study");checked("Studied: Cedar direct focus",True)
        ui.capture("native-study-check-cold");button("← Home");ui.find("0 Coins")
        print("PASS: installed exact reviewed study check undo/re-mark and cold readback, no additional reward.",flush=True)
        # Read the same actual checked one-minute block and its saved timer
        # from natural X chat; neither the check nor timer can be double-counted.
        button("Chat with X",scroll=True);fill_chat_command("How much did I study today?");button("Send message")
        assert_result_keyboard_closed()
        ui.find("1 min checked as studied · 1 min in saved focus timers (separate, not added)",exact=False)
        ui.find("Cedar study week: 1 min",exact=False)
        ui.capture("native-study-credit-recap")
        fill_chat_command("How much did I study for Cedar study week today?");button("Send message")
        ui.find("Study record");ui.scroll_find("Cedar study week");ui.scroll_find("CHECKED AS STUDIED")
        ui.scroll_find("1 min");ui.scroll_find("Saved focus timers");ui.scroll_find("1 min checked")
        ui.scroll_find("1 min focus (separate)");ui.capture("native-named-study-credit")
        button("Close study record");ui.find("Message X")
        button("Home");ui.find("0 Coins");button("Agenda");button("Study");checked("Studied: Cedar direct focus",True)
        button("← Home");ui.find("0 Coins")
        print("PASS: installed natural study recall reads the actual check separately from timer and leaves reward/study unchanged.",flush=True)
        # The ordinary card Records route must expose the same exact record
        # without requiring a conversational command or a second store.
        button("Cards");button("Open card: Cedar study week",scroll=True);ui.study_card_section("Records")
        button("Open study record",scroll=True);ui.find("Study record");ui.scroll_find("Cedar study week")
        button("Today",scroll=True);ui.scroll_find("CHECKED AS STUDIED");ui.scroll_find("1 min")
        ui.scroll_find("Saved focus timers");ui.scroll_find("1 min checked");ui.capture("native-direct-card-study-record")
        button("Back to Records");ui.find("Card records");button("Open study record",scroll=True)
        button("Last week",scroll=True);ui.scroll_find("0 min");button("Back to Records")
        # A separate user-entered estimate must not credit the checked block
        # or the real timer, and must survive a cold app launch.
        button("Log study outside the planner",scroll=True);ui.scroll_find("Log study outside the planner")
        fill("Self-reported study minutes","35",clear=True);fill("Progress note","Read offline on paper",clear=True)
        button("Save self-reported study",scroll=True);ui.scroll_find("35 min self-reported study")
        ui.capture("native-self-reported-study-saved")
        ui.launch_clean_qa();ui.find("Fresh Cedar");button("Cards")
        button("Open card: Cedar study week",scroll=True);ui.study_card_section("Records")
        button("Open study record",scroll=True);button("Today",scroll=True)
        ui.scroll_find("CHECKED AS STUDIED");ui.scroll_find("1 min");ui.scroll_find("Saved focus timers")
        ui.scroll_find("Self-reported study");ui.scroll_find("35 min self-reported (separate)")
        ui.capture("native-self-reported-study-readback");button("Back to Records")
        button("Home");ui.find("0 Coins")
        print("PASS: installed direct card study record, reviewed period switch, exact return and unchanged wallet.",flush=True)
        # Retrospective natural chat opens the same actual editor, not a
        # separate chat-only receipt or an automatic study check.
        button("Chat with X",scroll=True)
        fill_chat_command("I studied 20 minutes for exam Cedar study week today - Native private paper practice");button("Send message")
        ui.scroll_find("Log study outside the planner");ui.scroll_find("20");ui.scroll_find("Native private paper practice")
        ui.capture("native-chat-reported-study-review")
        button("Save self-reported study",scroll=True);ui.scroll_find("20 min self-reported study")
        button("Chat");fill_chat_command("How much did I study for Cedar study week today?");button("Send message")
        ui.find("Study record");ui.scroll_find("CHECKED AS STUDIED");ui.scroll_find("1 min")
        ui.scroll_find("Saved focus timers");ui.scroll_find("Self-reported study");ui.scroll_find("55 min self-reported (separate)")
        ui.capture("native-chat-reported-study-readback");button("Close study record");button("Home");ui.find("0 Coins")
        print("PASS: installed X study report, exact ordinary Records save and readback; no additional check, timer or reward.",flush=True)


    if review_free_study:
        # A real authored 3-minute block, real elapsed emulator minutes,
        # not a seeded timer. An interrupted session must remain unchecked.
        button("Agenda");button("Study");button("Open project cards",scroll=True)
        button("Open card: Cedar study week",scroll=True);ui.study_card_section("Plan");button("Weekly study plan",scroll=True)
        button("Study today",scroll=True);fill("Study minutes","3",clear=True);fill("Study topic","Cedar interrupted focus",clear=True)
        ui.scroll_find("Show in Agenda")
        if ui.find("Show in Agenda",checkable=True).get("checked")!="true":
            button("Show in Agenda",scroll=True)
        button("Add study session",scroll=True);ui.scroll_find("Cedar interrupted focus")
        button("Open Agenda",scroll=True);button("Study")
        button("Focus study: Cedar interrupted focus",scroll=True);ui.scroll_find("Study focus")
        if focus_live_enabled=="1":
            os.environ["LIFEQUEST_QA_LIVE_SNAPSHOT"]="1";ui._live_snapshot_until=time.monotonic()+100
        try:
            button("Start planned study focus",scroll=True)
            time.sleep(65)
            button("Pause focus",scroll=True);ui.scroll_find("Focus session paused")
            button("End early",scroll=True)
        finally:
            os.environ.pop("LIFEQUEST_QA_LIVE_SNAPSHOT",None);ui._live_snapshot_until=0
        ui.scroll_find("Focus ended early");ui.scroll_find("1 of 3 min");ui.capture("native-focus-ended-early")
        restart_online_owner("Fresh Cedar","native-early-focus-restart-offline-transport")
        button("Agenda");button("Study");button("Focus study: Cedar interrupted focus",scroll=True)
        button("Review elapsed time",scroll=True);ui.scroll_find("Review elapsed focus");ui.scroll_find("1 of 3 min")
        checked("Log focus only",True)
        button("Change how to log focus",scroll=True)
        button("Record separate study time",scroll=True);checked("Record separate study time",True)
        ui.capture("native-focus-early-review");button("Confirm focus log",scroll=True)
        ui.scroll_find("Focus session saved. Separate study time was recorded.")
        button("Return to study agenda",scroll=True);checked("Studied: Cedar interrupted focus",False)
        ui.capture("native-focus-early-unchecked")
        button("← Home");ui.find("0 Coins")
        print("PASS: installed interrupted focus keeps one real active minute, original study block remains unchecked, no reward.",flush=True)

    if not study_only:
        learning_roadmap_recall(review_free_study=review_free_study,current=current)
        named_chapter_revision()


def readonly_task_title(expected):
    # 3f615519's actual installed XML exposes Task title as a disabled,
    # visible EditText. Require the exact immutable title and disabled state.
    candidates=[node for node in ui.ui_tree().iter("node")
                if node.get("class")=="android.widget.EditText"
                and node.get("content-desc")=="Task title"]
    assert len(candidates)==1,"Expected one selected learning task title field"
    node=candidates[0];bounds=ui.visible_bounds(node)
    assert bounds and bounds[3]-bounds[1]>=28,"Selected learning task title must be visibly readable"
    assert node.get("enabled")=="false" and node.get("clickable")=="false","Selected learning task title must be read-only"
    assert node.get("text")==expected,"Selected learning task title did not match its exact source"


def learning_roadmap_recall(review_free_study=True,current=None,today_home=False):
    # This roadmap creates its project and all its practice records through
    # the real screens. It does not need an already-authored study card.
    current=current if current is not None else native_now().date()
    # The normal signed-in route must prefill the existing project roadmap,
    # not just a fixture panel. No step is checked or written before review.
    button("Agenda");button("Study");button("Open project cards",scroll=True)
    button("New card");button("Project",scroll=True);fill("Card name","Cedar roadmap",clear=True);button("Save card",scroll=True)
    ui.scroll_find("Cedar roadmap");button("Home");button("Chat with X",scroll=True)
    roadmap_day=native_now().date()
    arrays_target=(roadmap_day+timedelta(days=0 if today_home else 2)).isoformat()
    lists_target=(roadmap_day+timedelta(days=4)).isoformat()
    arrays_target_label=datetime.fromisoformat(arrays_target).strftime("%-d %b %Y")
    lists_target_label=datetime.fromisoformat(lists_target).strftime("%-d %b %Y")
    roadmap="Lesson: Arrays | target: "+arrays_target+"; Practice: Lists | target: "+lists_target
    def open_roadmap():
        fill("Message X","Add learning steps to Cedar roadmap: "+roadmap,clear=True);button("Send message")
        ui.scroll_find("Learning roadmap from X")
        assert ui.editable_input("Learning roadmap text").get("text")==roadmap
        button("Review learning steps",scroll=True);ui.scroll_find("Review learning roadmap")
        ui.scroll_find("Target "+arrays_target_label,exact=False);ui.scroll_find("Target "+lists_target_label,exact=False)
    open_roadmap();button("Cancel learning roadmap",scroll=True);ui.scroll_find("Roadmap closed. Nothing was saved.")
    button("Chat");open_roadmap()
    button("Require each selected step in order",scroll=True);ui.scroll_find("Requires Arrays")
    ui.capture("chat-roadmap-reviewed");button("Save selected learning steps",scroll=True)
    ui.scroll_find("Learning roadmap saved. No tasks or rewards were added.")
    if today_home:
        button("Chat");button("Home");ui.find("0 Coins")
        # Only this independent fresh-owner phase has no competing deadline.
        # If the actual clock rolled across midnight, explicitly review the
        # same stored step's current-date target through the real editor.
        if native_now().date()!=roadmap_day:
            ui.capture("native-home-roadmap-day-rolled")
            new_target=native_now().date().isoformat()
            button("Cards",scroll=True);button("Open card: Cedar roadmap",scroll=True)
            ui.study_card_section("Plan");button("Open learning path",scroll=True)
            button("Edit learning: Arrays",scroll=True)
            fill("Learning step target date",new_target,clear=True);button("Save learning step",scroll=True)
            arrays_target=new_target;arrays_target_label=datetime.fromisoformat(arrays_target).strftime("%-d %b %Y")
            ui.scroll_find("Target today: "+arrays_target_label);button("Home");ui.find("0 Coins")
        button("Open saved roadmap target: Arrays · Cedar roadmap",scroll=True)
        ui.scroll_find("FROM YOUR ROADMAP TARGETS");ui.scroll_find("Target today: "+arrays_target_label)
        assert ui.scroll_find("Complete learning: Arrays").get("enabled")=="true"
        ui.capture("native-home-roadmap-exact");button("Home");ui.find("0 Coins")
        # Same actual saved path: an earlier project deadline is reviewed
        # before the open future Lists target is kept. No task or checkmark.
        button("Cards",scroll=True);button("Open card: Cedar roadmap",scroll=True)
        ui.study_card_section("Overview");button("Edit Cedar roadmap",scroll=True)
        new_deadline=native_now().date().isoformat()
        fill("Deadline",new_deadline,clear=True);button("Review affected roadmap targets",scroll=True)
        ui.scroll_find("Review affected roadmap targets");ui.scroll_find("Saved target: "+lists_target_label,exact=False)
        assert ui.scroll_find("Confirm project date and targets").get("enabled")=="false"
        button("Keep all original target dates",scroll=True);ui.scroll_find("0 moved · 1 kept")
        ui.capture("native-roadmap-deadline-keep-review");button("Confirm project date and targets",scroll=True)
        ui.scroll_find("After project deadline",exact=False);ui.capture("native-roadmap-deadline-kept")
        # Restore the original undated project, then verify the named X
        # route opens the identical review and cancel preserves the path.
        ui.study_card_section("Overview");button("Edit Cedar roadmap",scroll=True)
        button("Clear date",scroll=True);button("Save card",scroll=True);ui.scroll_find("Cedar roadmap")
        button("Home");button("Chat with X",scroll=True)
        fill_chat_command("Move project Cedar roadmap to "+new_deadline);button("Send message")
        button("Review affected roadmap targets",scroll=True);ui.scroll_find("Saved target: "+lists_target_label,exact=False)
        button("Move target: Lists",scroll=True);fill("New target date for Lists",new_deadline,clear=True)
        ui.scroll_find("1 moved · 0 kept");ui.capture("native-roadmap-deadline-x-review")
        button("Cancel",scroll=True);button("Chat");button("Home");ui.find("0 Coins")
        # The distinct named personal target is editable through X without
        # looking for an Agenda task or saving a new project deadline.
        button("Chat with X",scroll=True)
        moved_target=max(native_now().date()+timedelta(days=5),datetime.fromisoformat(lists_target).date()+timedelta(days=1)).isoformat()
        moved_label=datetime.fromisoformat(moved_target).strftime("%-d %b %Y")
        fill_chat_command("Move roadmap target Lists in project Cedar roadmap to "+moved_target);button("Send message")
        ui.scroll_find("Review roadmap target date");ui.scroll_find("Saved target: "+lists_target_label,exact=False)
        ui.scroll_find(moved_label);ui.capture("native-named-roadmap-date-review")
        button("Confirm target date",scroll=True);ui.scroll_find("Saved the target for “Lists”",exact=False)
        lists_target=moved_target;lists_target_label=moved_label
        fill_chat_command("Clear target date for Lists in project Cedar roadmap");button("Send message")
        ui.scroll_find("Clear roadmap target date?");ui.scroll_find("Saved target: "+lists_target_label,exact=False)
        ui.capture("native-named-roadmap-date-clear-cancel");button("Cancel target date review",scroll=True)
        ui.scroll_find("Kept the roadmap target unchanged.");button("Home");ui.find("0 Coins")
    restart_online_owner("Fresh Cedar","native-roadmap-cold-offline-transport");button("Agenda");button("Study");button("Open project cards",scroll=True)
    button("Open card: Cedar roadmap",scroll=True);ui.scroll_find("Cedar roadmap");ui.study_card_section("Plan");button("Open learning path",scroll=True);ui.scroll_find("Ready now (1)");ui.scroll_find("Waiting (1)")
    ui.scroll_find("Lists");ui.scroll_find("Arrays")
    now_day=native_now().date().isoformat()
    arrays_prefix="Target passed: " if arrays_target<now_day else "Target today: " if arrays_target==now_day else "Target: "
    ui.scroll_find(arrays_prefix+arrays_target_label);ui.scroll_find("Target: "+lists_target_label)
    ui.capture("chat-roadmap-restored")
    # The ordinary card library can now find a saved step by its own label,
    # rather than requiring the owner to remember the project title.
    button("Show all cards",scroll=True)
    # The compact library deliberately omits the sort affordance for a
    # singleton (actual 8cd90a3 emulator screenshot). Author a second
    # distinct card through the ordinary form, so ordering can really differ.
    button("New card",scroll=True);button("Exam",scroll=True)
    fill("Card name","Zulu sorting exam",clear=True);button("Tomorrow",scroll=True)
    button("Save card",scroll=True);button("Show all cards",scroll=True)
    ui.scroll_find("Zulu sorting exam");ui.scroll_find("Cedar roadmap")
    button("Sort cards",scroll=True)
    button("Sort by name",scroll=True);assert ui.find("Sort by name",checkable=True).get("checked")=="true"
    ui.capture("native-project-library-name-order")
    button("Sort by deadline",scroll=True);assert ui.find("Sort by deadline",checkable=True).get("checked")=="true"
    button("Sort cards",scroll=True);fill_exact("Search cards","Arrays")
    ui.scroll_find("1 matching card in this group")
    ui.capture("native-roadmap-library-search");button("Open card: Cedar roadmap",scroll=True)
    ui.scroll_find("Hide learning path");ui.scroll_find("Ready now (1)");ui.scroll_find("Arrays")
    button("Show all cards",scroll=True);assert ui.editable_input("Search cards").get("text")=="Arrays"
    button("Clear card search",scroll=True)
    # The ordinary card calendar includes saved teaching/learning targets,
    # not only exam deadlines and study sessions. Open an exact waiting row.
    button("Open card calendar",scroll=True);ui.scroll_find("Card dates · Next 30 days")
    button("Calendar filters",scroll=True);button("Show: Roadmap targets",scroll=True);button("Calendar filters",scroll=True)
    ui.scroll_find("Roadmap targets · Next 30 days");ui.scroll_find("Waiting for prerequisites")
    exact="Open roadmap target: Lists · Cedar roadmap · "+lists_target_label
    button(exact,scroll=True);ui.scroll_find("FROM YOUR ROADMAP TARGETS");ui.scroll_find("Target: "+lists_target_label)
    assert ui.scroll_find("Complete learning: Lists").get("enabled")=="false"
    ui.capture("native-roadmap-card-calendar-exact");button("Back to card calendar",scroll=True)
    ui.scroll_find("Roadmap targets · Next 30 days");button("Cards")
    button("Home");ui.find("0 Coins")
    button("Chat with X",scroll=True);fill_chat_command("Show my project milestones");button("Send message")
    ui.find("Roadmap targets");ui.scroll_find(arrays_target_label,exact=False);ui.scroll_find(lists_target_label,exact=False)
    ui.scroll_find("Waiting for prerequisites");ui.capture("native-learning-targets-recap")
    # Open the exact waiting dated step from the verified review. It must
    # remain waiting, not turn into a ready spare-time selection or checkmark.
    target_node=ui.scroll_find("Open roadmap target: Lists",exact=False)
    target_label=target_node.get("content-desc","")
    assert target_label.startswith("Open roadmap target: Lists") and lists_target_label in target_label
    button(target_label,scroll=True);ui.scroll_find("FROM YOUR ROADMAP TARGETS");ui.scroll_find("Target: "+lists_target_label)
    ui.scroll_find("Complete learning: Lists")
    assert ui.find("Complete learning: Lists").get("enabled")=="false"
    ui.capture("native-roadmap-exact-waiting-target")
    button("Chat");ui.find("Message X");button("Home");ui.find("0 Coins")
    print("PASS: installed Chat learning roadmap exact target dates, cancel/review/explicit chain, cold restore and read-only target recap, no new reward.",flush=True)
    if review_free_study:
        button("Chat with X",scroll=True)
        fill_chat_command("Show my learning path for Cedar roadmap");button("Send message")
        ui.scroll_find("Saved learning paths");ui.scroll_find("0 / 2 checked · 1 ready · 1 waiting")
        ui.capture("native-named-learning-choice")
        button("Open learning path: Cedar roadmap · No deadline",scroll=True)
        ui.scroll_find("Ready now (1)");ui.scroll_find("Waiting (1)");ui.capture("native-named-learning-path")
        button("Chat");ui.find("Message X");button("Home");ui.find("0 Coins")
        print("PASS: installed named learning path opens the exact ordinary path; return to Chat without changes.",flush=True)
    # Explicit Chat learning status uses the same saved prerequisite graph.
    # Restore it before the subsequent exact next-learning-task journey.
    if review_free_study:
        button("Chat with X",scroll=True)
        fill_chat_command("Mark learning step: Lists | Cedar roadmap");button("Send message")
        button("Go to learning check");ui.scroll_find("Finish Arrays first.")
        assert ui.scroll_find("Complete selected step").get("enabled")=="false"
        ui.capture("native-learning-status-blocked");button("Close learning check",scroll=True)
        fill_chat_command("Mark learning step: Arrays | Cedar roadmap");button("Send message")
        button("Go to learning check");ui.scroll_find("Complete a learning step?")
        ui.capture("native-learning-status-review");button("Close learning check",scroll=True)
        fill_chat_command("Mark learning step: Arrays | Cedar roadmap");button("Send message")
        button("Go to learning check");button("Complete selected step",scroll=True);ui.scroll_find("Checked off “Arrays” in Cedar roadmap.",exact=False)
        ui.launch_clean_qa();ui.find("Fresh Cedar");button("Agenda");button("Study");button("Open project cards",scroll=True)
        button("Open card: Cedar roadmap",scroll=True);ui.study_card_section("Plan");button("Open learning path",scroll=True)
        ui.scroll_find("Checked (1)");ui.scroll_find("Ready now (1)");ui.capture("native-learning-status-cold")
        # The ordinary path now offers the second exact ready step directly,
        # not just the first suggestion from Chat. Its saved target is draft
        # context only; closing must leave the original path unchanged.
        button("Plan learning: Lists",scroll=True);ui.scroll_find("YOUR LEARNING PLAN")
        readonly_task_title("Lists")
        assert ui.editable_input("Task date").get("text")==lists_target
        ui.capture("native-selected-learning-plan");button("Close",scroll=True);ui.scroll_find("Ready now (1)")
        button("Plan learning: Lists",scroll=True);button("Add task",scroll=True)
        ui.scroll_find("Agenda task saved");ui.scroll_find("Lists · "+lists_target_label)
        ui.capture("native-selected-learning-receipt");button("Open saved learning date: "+lists_target_label,scroll=True)
        ui.scroll_find("Agenda for "+lists_target_label);ui.scroll_find("Lists")
        ui.capture("native-selected-learning-agenda");button("← Cards");ui.scroll_find("FROM YOUR SAVED AGENDA TASK")
        ui.scroll_find("Lists");ui.scroll_find("Ready now (1)");ui.scroll_find("Checked (1)")
        print("PASS: installed exact selected ordinary learning step, cancel/save, target date handoff and return, original check state kept.",flush=True)

        button("Home");button("Chat with X",scroll=True)
        fill_chat_command("Undo learning step: Arrays | Cedar roadmap");button("Send message");button("Go to learning check")
        button("Undo selected step",scroll=True);ui.scroll_find("Undid “Arrays” in Cedar roadmap.",exact=False)
        button("Home");ui.find("0 Coins")
        print("PASS: installed exact learning check, blocked prerequisite, cancel, cold readback and undo, no reward.",flush=True)
    # The real roadmap above leaves Arrays ready and Lists waiting. Plan
    # that exact ready step tomorrow from X, with no inferred clock.
    button("Chat with X",scroll=True)
    def open_learning_date():
        fill_chat_command("Plan my next learning task for Cedar roadmap tomorrow");button("Send message")
        ui.scroll_find("X · LEARNING PLAN");ui.scroll_find("Cedar roadmap")
        assert ui.editable_input("Task date").get("text")==((native_now().date()+timedelta(days=1)).isoformat())
        ui.scroll_find("Arrays")
    open_learning_date();ui.capture("native-learning-date-review");button("Close",scroll=True)
    ui.find("Message X");open_learning_date();button("Add task",scroll=True)
    ui.scroll_find("Your learning progress is unchanged.",exact=False);ui.capture("native-learning-date-saved")
    fill_chat_command("Plan my next learning task for Cedar roadmap tomorrow");button("Send message")
    ui.scroll_find("already has a saved entry on",exact=False)
    button("Agenda");button("Coming up");ui.scroll_find("Arrays",exact=False);ui.capture("native-learning-date-agenda")
    button("← Home");ui.find("0 Coins")
    print("PASS: installed named future learning task review/cancel, exact normal Agenda save, duplicate refusal, unchanged learning progress and Coins.",flush=True)


    # Existing ready learning step opens the canonical ordinary task draft.
    button("Chat with X",scroll=True);fill("Message X","Draft my next learning task",clear=True);button("Send message")
    assert ui.editable_input("Draft task title").get("text")=="Arrays"
    assert ui.editable_input("Draft task minutes").get("text","") in ("","Leave blank")
    ui.capture("learning-task-draft");button("Discard draft",scroll=True);button("Home");ui.find("0 Coins")
    print("PASS: installed ready learning step task draft uses exact title and no invented estimate; cancelled without reward.",flush=True)
    # Recall batch is opened from normal X chat and saved into an active
    # project, without inventing an answer or adding any game reward.
    recall="Q: Array? | A: Ordered items"
    recall_rollover_recovered=False
    def open_recall():
        nonlocal recall_rollover_recovered
        fill("Message X","Add recall cards to Cedar roadmap: "+recall,clear=True);button("Send message")
        result=ui.wait_scrolled_either(["Recall cards from X","I can’t verify your saved cards or calendar right now. Open Cards or try again when it loads."])
        if result!="Recall cards from X":
            assert native_now().date()!=current and not recall_rollover_recovered, "Unexpected refusal without a genuine day rollover"
            ui.capture("native-recall-midnight-refused")
            recall_rollover_recovered=True
            ui.launch_clean_qa();ui.find("Fresh Cedar");button("Chat with X",scroll=True)
            fill_chat_command("Add recall cards to Cedar roadmap: "+recall);button("Send message")
            ui.scroll_find("Recall cards from X")
        actual=ui.editable_input("Recall card list").get("text")
        assert actual==recall, f"Recall capture changed authored text: {actual!r} != {recall!r}"
        button("Review recall cards",scroll=True);ui.scroll_find("Answer: Ordered items")
    button("Chat with X",scroll=True);open_recall()
    button("Cancel recall card review",scroll=True);ui.scroll_find("Recall card review closed. Nothing was saved.")
    button("Chat");open_recall();ui.capture("chat-recall-reviewed")
    button("Save selected recall cards",scroll=True);ui.scroll_find("Recall cards saved. Start a practice round whenever you like.")
    ui.scroll_find("1 due · 1 total");ui.scroll_find("Array?")
    button("Chat");button("Home");ui.find("0 Coins")
    restart_online_owner("Fresh Cedar","native-recall-restart-offline-transport");button("Chat with X",scroll=True);open_recall()
    button("Save selected recall cards",scroll=True);ui.scroll_find("A question or card ID is already saved, repeated, or invalid. Edit the list before saving.")
    button("Cancel recall card review",scroll=True);button("Chat");button("Home");ui.find("0 Coins")
    print("PASS: installed X recall-card review, cancel, exact save, duplicate refusal after cold restore, no reward.",flush=True)
    # On the ordinary full card, pause a revealed question without grading,
    # restart the installed app, resume the same reveal, then discard only
    # that pause so the existing due queue still has the original question.
    button("Cards",scroll=True);button("Open card: Cedar roadmap",scroll=True);ui.study_card_section("Practice")
    button("Open revision practice",scroll=True);button("Review due cards",scroll=True)
    ui.scroll_find("Array?");button("Reveal answer",scroll=True);ui.scroll_find("Ordered items")
    button("Pause & save round",scroll=True);ui.scroll_find("Paused practice");ui.scroll_find("0 of 1 answered");ui.capture("native-paused-recall")
    button("Home");ui.find("0 Coins");ui.launch_clean_qa();ui.find("Fresh Cedar")
    button("Cards",scroll=True);button("Open card: Cedar roadmap",scroll=True);ui.study_card_section("Practice");ui.scroll_find("Paused practice")
    button("Resume paused round",scroll=True);ui.scroll_find("Array?");ui.scroll_find("Ordered items");ui.capture("native-resumed-recall")
    button("End round",scroll=True);ui.scroll_find("Paused practice");button("Discard paused round",scroll=True);button("Keep paused round",scroll=True)
    ui.scroll_find("0 of 1 answered");button("Discard paused round",scroll=True);button("Confirm discard paused round",scroll=True);ui.scroll_find("1 due · 1 total")
    button("Home");ui.find("0 Coins")
    # Reach the actual saved due practice directly from X, without navigating
    # through unrelated project controls or auto-starting an assessment.
    button("Chat with X",scroll=True);fill("Message X","What should I revise today?",clear=True);button("Send message")
    ui.scroll_find("You have 1 recall card due today.",exact=False);button("Open due revision card",scroll=True)
    ui.scroll_find("Cedar roadmap");ui.study_card_section("Practice",optional=True);button("Open revision practice",scroll=True)
    # The previous installed artifact had a valid due card but zero visible
    # matches. Its input was never verified and the filter changed content
    # height above the field. Require exact authored search text and use its
    # real Search IME action, never a blind Back or a guessed search result.
    def search_recall(value):
        label="Search recall questions"
        fill(label,value,clear=True,dismiss=False,verify_focus=True)
        ui.finish_study_input(label,value)
        ui.wait_for_room_keyboard(False) # verifies actual window IME insets, not stale service flag
        field=ui.editable_input(label)
        assert field.get("text")==value and field.get("focused")=="false", "Recall search changed or stayed focused after IME submit"
    search_recall("unmatched private phrase");ui.scroll_find("No matching recall cards.")
    button("Clear recall filters",scroll=True);ui.scroll_find("1 due · 1 total")
    search_recall("Array?");ui.scroll_find("1 due · 1 total");ui.scroll_find("Array?");ui.capture("due-recall-filtered")
    button("Choose questions",scroll=True)
    button("Select question: Array?",scroll=True);ui.scroll_find("1 selected")
    ui.capture("due-recall-selected")
    button("Start selected practice",scroll=True)
    ui.scroll_find("Array?");button("Reveal answer",scroll=True);ui.scroll_find("Ordered items");button("I remembered",scroll=True)
    ui.capture("due-recall-result");button("Log revision result",scroll=True);ui.scroll_find("Revision result saved")
    button("Back to questions",scroll=True);ui.scroll_find("0 due · 1 total");button("Back to recall queue",scroll=True)
    ui.scroll_find("Nothing is due on active cards today.");ui.capture("due-recall-empty")
    button("Chat");button("Home");ui.find("0 Coins")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Chat with X",scroll=True)
    fill("Message X","What should I revise today?",clear=True);button("Send message")
    ui.scroll_find("Nothing is due on your saved recall cards today.",exact=False)
    fill("Message X","What should I revise this week?",clear=True);button("Send message")
    ui.scroll_find("Nothing due today. One recall question is coming up",exact=False);button("Open recall week",scroll=True)
    ui.scroll_find("Recall over the next 7 days")
    tomorrow=(native_now().date()+timedelta(days=1)).isoformat()
    button(tomorrow+": 1 question",scroll=True);ui.scroll_find("Cedar roadmap")
    ui.capture("recall-week-tomorrow")
    button("Practise early 1: Cedar roadmap",scroll=True);ui.study_card_section("Practice",optional=True);button("Open revision practice",scroll=True)
    ui.scroll_find("Selected date recall");ui.scroll_find("0 due · 1 total")
    ui.scroll_find("Questions scheduled for",exact=False)
    assert ui.matching_node(ui.ui_tree(),"Add question",exact=True,checkable=False) is None,"Selected date practice must not open the whole card editor"
    ui.capture("recall-week-early-detail")
    button("Back to recall week",scroll=True);button("Chat");button("Home");ui.find("0 Coins")
    print("PASS: installed X due recall handoff, explicit chosen question, real practice/result, updated queue and cold restore; weekly dates and optional early practice, no new reward.",flush=True)
    # A later practice miss survives a cold process restart. X opens the
    # saved missed-result queue; nothing is graded until explicitly logged.
    button("Cards",scroll=True);button("Open card: Cedar roadmap",scroll=True);ui.study_card_section("Practice")
    button("Open revision practice",scroll=True);button("Practice only: Array?",scroll=True)
    ui.scroll_find("Array?");button("Reveal answer",scroll=True);button("Practise again",scroll=True)
    ui.scroll_find("0 of 1 recalled");button("Log revision result",scroll=True);ui.scroll_find("Revision result saved")
    button("Back to questions",scroll=True);ui.scroll_find("1 question to revisit")
    ui.capture("native-last-missed-question")
    button("Home");ui.find("0 Coins");ui.launch_clean_qa();ui.find("Fresh Cedar")
    button("Chat with X",scroll=True);fill_chat_command("Which recall questions did I miss?");button("Send message")
    ui.scroll_find("1 question to revisit across 1 saved card.",exact=False);button("Open missed recall review",scroll=True)
    ui.scroll_find("Questions to revisit");ui.capture("native-missed-recall-queue")
    button("Review missed card 1: Cedar roadmap",scroll=True);ui.scroll_find("1 selected");ui.scroll_find("1. Array?")
    button("Start selected practice",scroll=True);ui.scroll_find("Array?");button("Reveal answer",scroll=True);button("I remembered",scroll=True)
    button("Log revision result",scroll=True);ui.scroll_find("Revision result saved")
    button("Back to questions",scroll=True);ui.scroll_find("No missed results to revisit")
    button("Back to missed review",scroll=True);ui.scroll_find("No matching missed results to revisit.")
    button("Chat");button("Home");ui.find("0 Coins")
    print("PASS: installed saved missed recall, cold return, X queue, exact selected practice and updated evidence; no reward.",flush=True)



def named_chapter_revision():
    # Author a separate exam with real chapter-linked recall; revision
    # reservation uses the same quiet planner, not the recall grading flow.
    deadline=(native_now().date()+timedelta(days=4)).isoformat()
    button("Chat with X",scroll=True)
    fill_exact("Message X","I have Cedar revision exam on "+deadline);button("Send message")
    ui.scroll_find("Review what’s on your plate");button("Save selected cards",scroll=True)
    ui.scroll_find("Saved 1 new card.",exact=False)
    fill_chat_command("Add chapters to Cedar revision exam: Networking / Subnetting / 30 min; Networking / Data rates / 25 min")
    button("Send message");assert_result_keyboard_closed();button("Go to syllabus review");ui.scroll_find("Review your syllabus");ui.capture("native-syllabus-compact");button("Add 2 selected chapters",scroll=True);ui.scroll_find("Saved 2 chapters",exact=False)
    button("Open saved syllabus",scroll=True);button("Show all cards",scroll=True)
    fill_exact("Search cards","Networking Data rates");ui.scroll_find("1 matching card in this group")
    ui.capture("native-chapter-library-search");button("Open card: Cedar revision exam",scroll=True)
    ui.scroll_find("Hide syllabus");button("Edit chapter: Data rates",scroll=True)
    assert ui.editable_input("Chapter title").get("text")=="Data rates"
    button("Cancel chapter edit",scroll=True);button("Show all cards",scroll=True)
    assert ui.editable_input("Search cards").get("text")=="Networking Data rates"
    button("Clear card search",scroll=True);button("Chat")
    fill_chat_command("Study chapters 3–5");button("Send message");ui.scroll_find("Which saved exam and subject?",exact=False)
    fill_chat_command('Study chapters "Subnetting"');button("Send message")
    ui.scroll_find("Which saved syllabus?");assert_result_keyboard_closed()
    button("Syllabus 1: Cedar revision exam, Networking, "+datetime.fromisoformat(deadline).strftime("%-d %b %Y"),scroll=True)
    button("Review selected chapters",scroll=True);ui.scroll_find("1 selected chapter");ui.scroll_find("Networking: Subnetting")
    ui.capture("native-chat-chapter-choices");button("Chat");ui.find("Leave this unfinished draft?");button("Discard draft and continue");ui.find("Message X")
    fill_chat_command('Study chapters "Subnetting" for exam Cedar revision exam | Networking');button("Send message")
    ui.scroll_find("1 selected chapter");ui.scroll_find("Networking: Subnetting");assert ui.focused_editable_input(ui.ui_tree(),"Message X") is None
    ui.capture("native-chat-chapter-planner")
    button("Chat");ui.find("Leave this unfinished draft?");button("Discard draft and continue");ui.find("Message X")
    fill_exact("Message X","Add recall cards to Cedar revision exam: Q: Addresses? | A: 32");button("Send message")
    button("Review recall cards",scroll=True);button("Recall batch Networking: Subnetting",scroll=True)
    button("Save selected recall cards",scroll=True);ui.scroll_find("Recall cards saved.",exact=False);button("Chat")
    fill_chat_command("Quiz me on Subnetting");button("Send message");ui.scroll_find("Which saved syllabus?")
    button("Syllabus 1: Cedar revision exam, Networking, "+datetime.fromisoformat(deadline).strftime("%-d %b %Y"),scroll=True)
    button("Open selected recall",scroll=True);ui.scroll_find("Chapter quiz");ui.scroll_find("Addresses?")
    ui.capture("native-named-quiz-library");button("Back to Chat");ui.find("Message X")
    fill_chat_command("Which chapters need practice for exam Cedar revision exam?");button("Send message")
    ui.scroll_find("Chapter practice review");ui.scroll_find("1 of 2 chapters have practice signals");ui.scroll_find("0 missed · 0 recalled/correct · 1 no matching result")
    ui.capture("native-chapter-practice-evidence");button("Open chapter practice: 1. Cedar revision exam, Networking: Subnetting",scroll=True)
    ui.scroll_find("Chapter quiz");ui.scroll_find("Addresses?");button("Back to Chat");ui.find("Message X")

    command="Plan revision for Cedar revision exam chapter Subnetting tomorrow from 20:00 to 22:00"
    def open_named_revision():
        fill_chat_command(command);button("Send message");ui.scroll_find("Plan chapter revision")
        ui.scroll_find("Cedar revision exam · Subnetting");ui.scroll_find("1 saved recall question due by this date",exact=False)
        button("Review study times",scroll=True);ui.scroll_find("Choose Networking: Subnetting at ",exact=False)
    open_named_revision();ui.capture("native-named-revision-review");button("Cancel revision plan",scroll=True);ui.scroll_find("Nothing changed.")
    button("← Home");button("Chat with X",scroll=True);open_named_revision();button("Save revision time",scroll=True)
    ui.scroll_find("Study times saved. No reminders were enabled.");ui.scroll_find("Networking: Subnetting")
    ui.scroll_find("Active recall");ui.capture("native-named-revision-saved")
    button("Open chapter recall: Networking: Subnetting",scroll=True);ui.scroll_find("Practise before the booked day?")
    ui.capture("native-linked-recall-early-review");button("Keep my study plan",scroll=True)
    ui.scroll_find("Networking: Subnetting");button("Open chapter recall: Networking: Subnetting",scroll=True)
    button("Practise early",scroll=True);ui.scroll_find("Chapter recall");ui.scroll_find("Addresses?")
    ui.capture("native-linked-recall-chapter");button("Review due cards",scroll=True)
    ui.scroll_find("Addresses?");button("Reveal answer",scroll=True);ui.scroll_find("32")
    button("I remembered",scroll=True);button("Log revision result",scroll=True)
    ui.scroll_find("Revision result saved");ui.capture("native-linked-recall-result");button("Back to Agenda")
    ui.scroll_find("Networking: Subnetting");checked("Studied: Networking: Subnetting",False)
    print("PASS: installed exact booked chapter recall, explicit early practice, actual grade and exact Agenda return without study credit or Coins.",flush=True)

    button("← Home");ui.find("0 Coins");button("Chat with X",scroll=True)
    fill_chat_command(command);button("Send message");ui.scroll_find("already has a saved study block on that date",exact=False)
    fill_chat_command("Check study reminder for Networking: Subnetting | Cedar revision exam | tomorrow");button("Send message")
    ui.scroll_find("Study reminder check");ui.scroll_find("A study clock is saved, but no study reminder was chosen.")
    ui.scroll_find("not proof of registration or delivery",exact=False);ui.capture("native-study-reminder-diagnosis");button("Edit this study reminder",scroll=True)
    ui.scroll_find("Edit study reminder");ui.scroll_find("Set a reminder",exact=False);button("Cancel reminder edit",scroll=True)
    fill_chat_command("Change study reminder for Networking: Subnetting | Cedar revision exam | tomorrow to 21:00");button("Send message")
    ui.scroll_find("Edit study reminder");ui.scroll_find("The alert uses the same clock",exact=False);ui.capture("native-study-reminder-edit-proposal");button("Cancel reminder edit",scroll=True)
    button("Home");ui.find("0 Coins")
    print("PASS: installed named chapter revision from authored recall, cancellation, one reviewed saved block, duplicate refusal and zero Coins.",flush=True)








def passive_nag_claim():
    credentials(PASSIVE_USER,"fixturepass123");ui.find("Reminder Birch");ui.find("0 Coins")
    def result():
        req=Request(f"http://127.0.0.1:{PORT}/qa/passive-result",json.dumps({"email":PASSIVE_USER}).encode(),
                    {"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(req,timeout=5) as resp:return json.load(resp)
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        state=result()
        if len(state["shown"])==1:break
        time.sleep(.25)
    else:raise AssertionError("Actual native passive nag did not produce its claimed display receipt")
    assert state["claims"]==1 and "Birch timed stretch" in state["shown"][0]["line_text"]
    assert state["shown"][0]["sequence_id"]==state["shown"][0]["passive_claim_id"]
    ui.find("Dismiss X messages",exact=True);ui.capture("passive-claim-first-visible")
    ui.launch_clean_qa();ui.find("Reminder Birch");ui.find("0 Coins")
    # Fixture event history intentionally does not replay the displayed row.
    # The independent server claim must still prevent another display on restart.
    deadline=time.monotonic()+30
    while time.monotonic()<deadline:
        restarted=result()
        if restarted["attempts"]>state["attempts"]:break
        time.sleep(.25)
    else:raise AssertionError("Cold restart did not re-check the due phase")
    assert restarted["claims"]==1 and restarted["shown"]==state["shown"]
    ui.capture("passive-claim-restart");sign_out()
    print("PASS: installed native app displays one claimed passive task phase across cold restart, no reward.",flush=True)


def rhythm_checkin():
    credentials(RHYTHM_USER,"fixturepass123");ui.find("Rhythm Willow");ui.find("0 Coins")
    def result():
        req=Request(f"http://127.0.0.1:{PORT}/qa/passive-result",json.dumps({"email":RHYTHM_USER}).encode(),
                    {"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(req,timeout=5) as resp:return json.load(resp)
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        state=result()
        if len(state["shown"])==1:break
        time.sleep(.3)
    else:raise AssertionError("Installed H1 did not produce its exact claimed display receipt")
    assert state["claims"]==1 and state["shown"][0]["rule_id"]=="H1_rhythm_checkin"
    ui.find("A little check-in");ui.find("Dismiss X messages",exact=True);ui.capture("native-rhythm-care-cue")
    ui.launch_clean_qa();ui.find("Rhythm Willow");ui.find("0 Coins")
    deadline=time.monotonic()+30
    while time.monotonic()<deadline:
        restarted=result()
        if restarted["attempts"]>state["attempts"]:break
        time.sleep(.25)
    else:raise AssertionError("Cold restart did not recheck rhythm claim")
    assert restarted["claims"]==1 and restarted["shown"]==state["shown"]
    ui.capture("native-rhythm-restart-one-cue");sign_out()
    print("PASS: installed H1 care cue on actual Home and account-bound one-shot cold restart.",flush=True)


def relative_exam_review():
    # A named day with two plausible weeks must show exact candidates and
    # save only the one the person selects, with no task/notification/reward.
    now_day=native_now().date()
    delta=(3-now_day.weekday())%7 or 7
    chosen=now_day+timedelta(days=delta+7)
    button("Chat with X",scroll=True)
    fill("Message X","I have an exam next Thursday",clear=True);button("Send message")
    ui.scroll_find("Which date did you mean?",exact=False)
    fill("Card title 1","Cedar relative exam",clear=True)
    button("Use "+chosen.isoformat(),scroll=True)
    assert ui.editable_input("Exact exam date").get("text")==chosen.isoformat()
    ui.capture("relative-exam-date-review");button("Save selected cards",scroll=True)
    ui.scroll_find("Saved 1 new card.",exact=False);button("Open project cards",scroll=True)
    ui.scroll_find("Cedar relative exam")
    ui.scroll_find("Deadline: "+str(chosen.day)+" "+chosen.strftime("%b %Y"),exact=False)
    ui.capture("relative-exam-saved");button("Home");ui.find("0 Coins")
    print("PASS: installed X ambiguous exam date choice, exact named card save, no reward.",flush=True)


def exercise_named_focus_timer():
    # Actual 6d9901b8 evidence shows a live countdown and visible Pause
    # button, while six idle-only hierarchy dumps returned no fresh XML.
    # Use the existing installed, owner-package-whitelisted native reader
    # only while the explicitly started timer is changing. No clock edits,
    # screenshot-coordinate fallback, or simulated success.
    previous=os.environ.get("LIFEQUEST_QA_LIVE_SNAPSHOT")
    previous_until=ui._live_snapshot_until
    if focus_live_enabled=="1":
        os.environ["LIFEQUEST_QA_LIVE_SNAPSHOT"]="1"
        ui._live_snapshot_until=time.monotonic()+60
    try:
        button("Start 15 minute focus",scroll=True)
        ui.scroll_find("Pause focus");ui.capture("native-named-focus-running")
        button("Pause focus",scroll=True);ui.scroll_find("Resume focus")
        ui.capture("native-named-focus-paused")
    finally:
        if previous is None:os.environ.pop("LIFEQUEST_QA_LIVE_SNAPSHOT",None)
        else:os.environ["LIFEQUEST_QA_LIVE_SNAPSHOT"]=previous
        ui._live_snapshot_until=previous_until
    # Once paused the normal native hierarchy must work again. Retain all
    # original discard and return assertions, including the wallet readback
    # in the caller. A missing live snapshot is still a hard test failure.
    ui.scroll_find("Resume focus")
    button("Discard session",scroll=True);button("Confirm discard",scroll=True);ui.find("Focus discarded")
    button("Return to Chat",scroll=True)


def project_chat_capture():
    # Explicit project details belong in a reviewed card, not in Agenda or
    # an alarm. Fresh Cedar's verified profile calendar is UTC.
    due_day=native_now().date()+timedelta(days=3)
    due=due_day.isoformat()
    button("Chat with X",scroll=True)
    fill("Message X","Add project: Cedar QA due "+due_day.strftime("%b %d, %Y")+"; next: Review",clear=True);button("Send message")
    ui.scroll_find("Review what’s on your plate")
    assert ui.editable_input("Card title 1").get("text")=="Cedar QA"
    assert ui.editable_input("Exact project date").get("text")==due
    assert ui.editable_input("Project next step").get("text")=="Review"
    ui.capture("native-project-chat-review");button("Save selected cards",scroll=True)
    ui.scroll_find("Saved 1 new card.",exact=False);button("Open project cards",scroll=True)
    button("Open card: Cedar QA",scroll=True);ui.scroll_find("Next: Review")
    ui.capture("native-project-chat-saved");button("Home");ui.find("0 Coins")
    revised=(native_now().date()+timedelta(days=5))
    button("Chat with X",scroll=True)
    fill("Message X","Move project Cedar QA to "+revised.strftime("%d %b %Y"),clear=True);button("Send message")
    ui.scroll_find("Review project date from Chat");ui.scroll_find("Next: Review")
    assert ui.editable_input("Deadline").get("text")==revised.isoformat()
    ui.capture("native-project-date-review");button("Save project date",scroll=True)
    ui.scroll_find("Deadline: "+str(revised.day)+" "+revised.strftime("%b %Y"),exact=False)
    remaining=(revised-native_now().date()).days
    assert remaining>0
    ui.scroll_find(str(remaining)+(" day" if remaining==1 else " days")+" left")
    ui.capture("native-project-date-saved");button("Chat")
    fill("Message X","Show my project deadlines on "+revised.strftime("%b %d, %Y"),clear=True);button("Send message")
    ui.scroll_find("Saved deadlines · "+str(revised.day)+" "+revised.strftime("%b %Y"))
    ui.scroll_find("Only your saved card dates. This is not your full schedule.",exact=False)
    ui.scroll_find("Project deadline");ui.scroll_find("Cedar QA")
    ui.capture("native-exact-card-date-read");button("Close card overview",scroll=True)
    fill("Message X","Show my project deadlines over the next 30 days",clear=True);button("Send message")
    ui.scroll_find("Saved deadlines · Next 30 days");ui.scroll_find("Project deadline");ui.scroll_find("Cedar QA")
    ui.capture("native-card-calendar")
    open_label="Open Cedar QA · deadline · "+str(revised.day)+" "+revised.strftime("%b %Y")
    button(open_label,scroll=True);button("Show all cards",scroll=True);button("Open card calendar",scroll=True)
    ui.scroll_find("Card dates · Next 30 days");button("Calendar filters",scroll=True);button("Show: Deadlines",scroll=True);button("Card type: Projects",scroll=True);button("Calendar filters",scroll=True)
    ui.scroll_find("Saved deadlines · Next 30 days");ui.capture("native-direct-card-calendar")
    button(open_label,scroll=True);button("Back to card calendar",scroll=True);ui.scroll_find("Saved deadlines · Next 30 days")
    button("Cards");button("Home");button("Chat with X",scroll=True)
    fill("Message X","Set project Cedar QA next step to Review the evidence",clear=True);button("Send message")
    ui.scroll_find("Review next step from Chat");ui.scroll_find("Current next step: Review")
    assert ui.editable_input("Next step").get("text")=="Review the evidence"
    ui.capture("native-project-next-step-review");button("Save next step",scroll=True)
    ui.scroll_find("Next: Review the evidence");ui.scroll_find("Deadline: "+str(revised.day)+" "+revised.strftime("%b %Y"),exact=False)
    ui.capture("native-project-next-step-saved");button("Chat")
    fill("Message X","Log progress for project Cedar QA: Reviewed the report outline.",clear=True);button("Send message")
    ui.scroll_find("Review progress note from Chat")
    assert ui.editable_input("Progress note").get("text")=="Reviewed the report outline."
    ui.capture("native-project-progress-review");button("Save progress",scroll=True)
    ui.scroll_find("Progress note saved for ",exact=False);ui.scroll_find("Reviewed the report outline.")
    ui.capture("native-project-progress-saved")
    button("Log progress",scroll=True);fill("Progress note","QA working note");button("Save progress",scroll=True);ui.scroll_find("QA working note")
    button("Edit progress note: QA working note",scroll=True);fill("Edit saved progress note","QA corrected note",clear=True);button("Save edited progress note",scroll=True)
    ui.scroll_find("QA corrected note");ui.capture("native-project-progress-edited")
    button("Remove progress note: QA corrected note",scroll=True);button("Keep progress note",scroll=True);ui.scroll_find("QA corrected note")
    button("Remove progress note: QA corrected note",scroll=True);button("Confirm remove progress note",scroll=True)
    ui.scroll_find("Progress note removed. Focus and recall records are unchanged.");ui.scroll_find("Reviewed the report outline.")
    # Use the actual profile UTC date, not the runner's assumed time.
    note_today=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    note_yesterday=note_today-timedelta(days=1)
    button("Log progress",scroll=True);button("Record an earlier day",scroll=True)
    assert ui.editable_input("Date of progress note").get("text")==note_yesterday.isoformat()
    fill_exact("Progress note","QA earlier project note")
    ui.scroll_find(f"Dated {note_yesterday.day} {note_yesterday.strftime('%b %Y')} · recorded {note_today.day} {note_today.strftime('%b %Y')}.")
    ui.capture("native-earlier-note-review")
    button("Save progress",scroll=True);ui.scroll_find("QA earlier project note")
    ui.scroll_find(f"Recorded later on {note_today.day} {note_today.strftime('%b %Y')} · Personal note")
    ui.capture("native-earlier-note-saved")
    button("Chat");button("Home");ui.find("0 Coins")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Cards",scroll=True)
    button("Open card: Cedar QA",scroll=True);ui.study_card_section("Records")
    ui.scroll_find("QA earlier project note");ui.scroll_find(f"Recorded later on {note_today.day} {note_today.strftime('%b %Y')} · Personal note")
    ui.capture("native-earlier-note-cold");button("Home");ui.find("0 Coins")
    print("PASS: installed historical authored progress note, actual entry date, cold readback, no reward.",flush=True)
    print("PASS: installed X project name, authored deadline and next step, reviewed deadline and next-step change, reviewed dated progress note, no reward.",flush=True)
    # User-authored HTTPS reference in the same actual saved card, not a
    # folder check or task completion. Never open the external resource here.
    def open_refs():
        button("Cards",scroll=True);button("Open card: Cedar QA",scroll=True);ui.study_card_section("Records")
        button("Open reference links",scroll=True)
    open_refs();button("Add reference link",scroll=True);fill("Reference name","QA rubric")
    fill("Reference HTTPS address","https://course.example.invalid/rubric")
    button("Review reference",scroll=True);ui.scroll_find("Review reference",exact=True)
    button("Confirm reference",scroll=True);ui.scroll_find("Reference saved on this device.")
    ui.capture("native-project-reference-saved");ui.launch_clean_qa();ui.find("Fresh Cedar");open_refs()
    ui.scroll_find("QA rubric");ui.scroll_find("https://course.example.invalid/rubric");ui.capture("native-project-reference-restored")
    button("Remove reference: QA rubric",scroll=True);button("Confirm remove reference",scroll=True)
    ui.scroll_find("Reference removed.");ui.scroll_find("Reviewed the report outline.")
    ui.study_card_section("Overview");button("Archive card",scroll=True);ui.scroll_find("Put this card aside without marking it complete.",exact=False)
    button("Keep card active",scroll=True);button("Archive card",scroll=True);button("Archive this card",scroll=True)
    ui.scroll_find("Card archived. Your original records are retained.");button("Open card: Cedar QA",scroll=True);ui.scroll_find("PROJECT · ARCHIVED")
    button("Read saved notes",scroll=True);ui.scroll_find("Reviewed the report outline.");ui.capture("native-project-archive")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Cards",scroll=True);card_library_filter("Archived cards");button("Open card: Cedar QA",scroll=True)
    button("Restore card",scroll=True);button("Keep archived",scroll=True);button("Restore card",scroll=True);button("Restore this card",scroll=True)
    ui.scroll_find("Card restored. Pending study clocks and alerts have not been reinstated.");button("Open card: Cedar QA",scroll=True);ui.scroll_find("Next: Review the evidence")
    ui.study_card_section("Records");ui.scroll_find("Reviewed the report outline.");ui.capture("native-project-restored")
    button("Home");ui.find("0 Coins")
    print("PASS: installed explicit local reference save/removal, archive/cold restore and original progress preserved, no external open or reward.",flush=True)
    # The explicit Chat reference reuses the same local Records writer.
    button("Chat with X",scroll=True)
    fill_chat_command("Save reference for project Cedar QA | QA chat guide | https://course.example.invalid/chat-guide");button("Send message")
    ui.find("Save reference");ui.scroll_find("New reference")
    assert ui.editable_input("Reference name").get("text")=="QA chat guide"
    assert ui.editable_input("Reference HTTPS address").get("text")=="https://course.example.invalid/chat-guide"
    button("Review reference",scroll=True);ui.scroll_find("https://course.example.invalid/chat-guide");ui.capture("native-chat-reference-review")
    button("Confirm reference",scroll=True);ui.scroll_find("Saved on that card, on this device. Nothing was opened or marked done.")
    fill_chat_command("Show reference links for project Cedar QA");button("Send message")
    ui.find("Reference links");ui.scroll_find("QA chat guide");ui.scroll_find("https://course.example.invalid/chat-guide");ui.capture("native-chat-reference-read")
    button("Close reference review");ui.find("Message X");button("Home");ui.find("0 Coins")
    print("PASS: installed Chat reference exact reviewed save and private read, no external open or reward.",flush=True)
    # X must use the exact same private archive/restore editor. Nothing in
    # the natural-language request itself marks or moves a saved plan.
    button("Chat with X",scroll=True);fill("Message X","Archive project Cedar QA",clear=True);button("Send message")
    ui.scroll_find("Put this card aside without marking it complete.",exact=False);ui.capture("native-chat-archive-review");button("Archive this card",scroll=True)
    ui.scroll_find("Card archived. Your original records are retained.");button("Chat")
    ui.scroll_find("Archived “Cedar QA”.",exact=False);fill("Message X","Show my archived cards",clear=True);button("Send message")
    ui.scroll_find("1 matching card",exact=False);button("Open archived card · Cedar QA · card 1",scroll=True)
    ui.scroll_find("PROJECT · ARCHIVED");ui.capture("native-chat-archived-card");button("Chat")
    fill("Message X","Restore archived project Cedar QA",clear=True);button("Send message")
    ui.scroll_find("Return this card to its previous open or completed status.",exact=False);ui.capture("native-chat-restore-review")
    button("Restore this card",scroll=True);ui.scroll_find("Card restored. Pending study clocks and alerts have not been reinstated.");button("Chat")
    ui.scroll_find("Restored “Cedar QA”.",exact=False);button("Home");ui.find("0 Coins")
    print("PASS: installed typed archive and restore open real review, archived card view, exact saved X replies and no reward.",flush=True)
    # New all-or-none card batch through the actual X route. Keep the two
    # new cards separate and verify their saved readback without rewards.
    button("Chat with X",scroll=True)
    fill_chat_command("Add cards: exam: Cedar batch exam due tomorrow; project: Cedar batch project");button("Send message")
    ui.scroll_find("Review your new cards");ui.scroll_find("2 of 2 selected",exact=False)
    ui.capture("native-card-batch-review")
    button("Save selected cards",scroll=True);ui.scroll_find("Saved 2 new cards.",exact=False)
    button("Open project cards",scroll=True);ui.scroll_find("Cedar batch exam");ui.scroll_find("Cedar batch project")
    ui.capture("native-card-batch-saved");button("Home");ui.find("0 Coins")
    print("PASS: installed X mixed exam and project batch with explicit review and saved card readback, no reward.",flush=True)
    # Whole-card status is reviewed separately from checkmarks and archive.
    button("Chat with X",scroll=True);fill_chat_command("I finished project Cedar batch project");button("Send message")
    ui.find("Card status");ui.scroll_find("Complete this card?");ui.scroll_find("Project · Cedar batch project")
    ui.capture("native-card-completion-review");button("Cancel card status review");button("Mark complete",scroll=True)
    button("Confirm card completion",scroll=True);ui.scroll_find("Card marked complete. Your original records are retained.")
    button("Chat");fill_chat_command("Reopen project Cedar batch project");button("Send message")
    ui.find("Card status");ui.scroll_find("Reopen this card?");button("Confirm reopen card",scroll=True)
    ui.scroll_find("Card reopened. Your original records are retained.");button("Mark complete",scroll=True)
    button("Cancel card status review");button("Chat")
    # Preserve the original Agenda grammar even when a title ends in a
    # card-kind word. This is the actual 92905c6 hosted browser regression.
    fill_chat_command("Mark Future exam done");button("Send message")
    if ui.matching_node(ui.ui_tree(),"Jump to latest message",exact=True,checkable=False) is not None:
        button("Jump to latest message")
    ui.scroll_find("I couldn’t find that exact task in today’s Agenda.",exact=False)
    assert ui.matching_node(ui.ui_tree(),"Confirm card completion",exact=True,checkable=False) is None
    assert ui.matching_node(ui.ui_tree(),"Confirm completion",exact=True,checkable=False) is None
    ui.capture("native-task-name-ending-exam-refused")
    button("Home");ui.find("0 Coins")
    print("PASS: installed natural card closure and reopen, actual cancel/confirm, exact Agenda suffix refusal and unchanged wallet.",flush=True)
    # Direct local timer handoff uses a single exact saved card. Opening the
    # draft must not start anything; the explicit start remains unavailable
    # while a real saved commitment or profile-day edge blocks it.
    button("Chat with X",scroll=True);fill_chat_command("Focus for 15 minutes on project Cedar batch project");button("Send message")
    ui.find("Card focus");ui.scroll_find("Project · Cedar batch project");ui.scroll_find("15 min · Local timer")
    ui.capture("native-named-focus-preview")
    # Return to the same existing activity via the launcher, without
    # force-stop or a new task. No timer starts on returning to the preview.
    before_pid=ui.adb("shell","pidof",ui.PACKAGE).decode().strip()
    assert before_pid,"Expected an actual foreground LifeQuest process"
    ui.adb("shell","input","keyevent","KEYCODE_HOME")
    time.sleep(.4)
    output=ui.adb("shell","am","start","-W","-n",f"{ui.PACKAGE}/.MainActivity").decode(errors="replace")
    assert not ui.launch_error(output),output
    assert ui.adb("shell","pidof",ui.PACKAGE).decode().strip()==before_pid,"Warm focus return must not restart the process"
    ui.find("Card focus");ui.scroll_find("Project · Cedar batch project");ui.scroll_find("Start 15 minute focus")
    assert ui.matching_node(ui.ui_tree(),"Pause focus",exact=True,checkable=False) is None,"Returning cannot start the timer"
    ui.capture("native-named-focus-warm-return");button("Back to Chat");ui.find("Message X")
    fill_chat_command("Focus for 15 minutes on project Cedar batch project");button("Send message")
    ui.find("Card focus");ui.scroll_find("Project · Cedar batch project")
    # The clock may land on a real midnight boundary while hosted runners
    # queue. The exact disabled state must match the visible blocker; it
    # is never overridden by the harness. Browser fixtures cover both.
    ui.scroll_find("Start 15 minute focus")
    node=ui.matching_node(ui.ui_tree(),"Start 15 minute focus",exact=True,checkable=False)
    assert node is not None
    if node.attrib.get("enabled")=="true":
        exercise_named_focus_timer()
        print("PASS: installed typed exact named focus preview, explicit start, pause and discard.",flush=True)
    else:
        assert any(ui.matching_node(ui.ui_tree(),reason,exact=False,checkable=False) for reason in ("cross the profile day","protected or planned study window","scheduled Agenda task","Agenda time needs review","private reminder needs its time checked","scheduled Agenda task needs an estimated end")), "Disabled named focus must explain the actual blocker"
        ui.capture("native-named-focus-protected");button("Back to Chat")
        print("PASS: installed named focus preview and real disabled calendar blocker; actual start covered separately in browser.",flush=True)
    button("Home");ui.find("0 Coins")


    # Multi-date tasks use the same canonical Agenda receipt, not the card
    # store. Check the exact two dates in the real editor and after save.
    tomorrow=native_now().date()+timedelta(days=1)
    later=tomorrow+timedelta(days=1)
    button("Chat with X",scroll=True)
    # Exact bfc735c artifact exposed the actual parser refusal: the first
    # title contained a second unquoted "tomorrow". Preserve that ambiguity
    # check, then explicitly author a clean title as a separate new request.
    fill_chat_command("Add tasks: Cedar tomorrow notes tomorrow; Cedar later review on "+later.isoformat());button("Send message")
    if ui.matching_node(ui.ui_tree(),"Jump to latest message",exact=True,checkable=False) is not None:
        button("Jump to latest message")
    ui.scroll_find("List two to eight tasks separated by semicolons",exact=False)
    assert ui.matching_node(ui.ui_tree(),"Go to task review",exact=True,checkable=False) is None
    ui.capture("native-dated-task-ambiguous-refusal")
    fill_chat_command("Add tasks: Cedar biology notes tomorrow; Cedar later review on "+later.isoformat());button("Send message")
    # A long conversation can leave even the latest review heading above
    # the bottom of the viewport. Use the actual visible review anchor,
    # not guessed coordinates, without resending the command.
    button("Go to task review")
    ui.find("Review your tasks")
    ui.scroll_find("Review your tasks");ui.scroll_find("2 of 2 selected")
    button("Edit task 1",scroll=True)
    assert ui.editable_input("Task 1 date").get("text")==tomorrow.isoformat()
    button("Edit task 2",scroll=True)
    assert ui.editable_input("Task 2 date").get("text")==later.isoformat()
    button("Close task editor 2",scroll=True);ui.scroll_find("Reviewed ·",exact=False)
    assert ui.scroll_find("Reviewed ·",exact=False).get("text","").endswith(" · UTC"),"Reviewed task batch must show its actual UTC calendar"
    ui.capture("native-dated-task-batch-review")
    button("Add 2 selected tasks",scroll=True);ui.scroll_find("Saved 2 tasks to your Agenda. No reminders set.")
    button("Agenda");button("Coming up");ui.scroll_find("Cedar biology notes");ui.scroll_find("Cedar later review")
    ui.capture("native-dated-task-batch-agenda");button("← Home");ui.find("0 Coins")
    # The same owner can choose a physical DocumentsUI text file, then
    # use the existing task review. Unselected lines never get a task ID.
    folder="/sdcard/Download/LifeQuestTextQA"
    ui.adb("shell","mkdir","-p",folder)
    source=ui.OUTPUT/"qa-authored-tasks.txt"
    source.write_text("Add tasks:\nNative authored worksheet tomorrow for 25 minutes | important | effort: 4\nNative excluded outline tomorrow\n",encoding="utf-8")
    ui.adb("push",str(source),folder+"/"+source.name)
    button("Chat with X",scroll=True);button("Quick actions");button("Tasks")
    button("Import a task list",scroll=True);ui.scroll_find("Bring your task list")
    button("Choose task list file",scroll=True);ui.touch(locate_text_fixture_document(source.name))
    ui.scroll_find("2 valid tasks · no reminder or completion set.",exact=False);ui.capture("native-task-file-preview")
    button("Review imported tasks",scroll=True);button("Go to task review")
    ui.scroll_find("2 of 2 selected")
    assert ui.scroll_find("Reviewed ·",exact=False).get("text","").endswith(" · UTC"),"Reviewed task batch must show its actual UTC calendar"
    button("Edit task 1",scroll=True)
    assert ui.editable_input("Task 1 date").get("text")==tomorrow.isoformat()
    assert ui.editable_input("Task 1 minutes").get("text")=="25"
    button("Close task editor 1",scroll=True);ui.touch(checked("Include task 2",True));ui.scroll_find("1 of 2 selected")
    ui.capture("native-task-file-exact-selection")
    button("Add 1 selected task",scroll=True);ui.scroll_find("Saved 1 task",exact=False)
    button("Agenda");button("Coming up");ui.scroll_find("Native authored worksheet");absent("Native excluded outline")
    ui.capture("native-task-file-saved-agenda");button("← Home");ui.find("0 Coins")
    assert ui.adb("shell","cat",folder+"/"+source.name).decode("utf-8").replace("\r\n","\n")==source.read_text(encoding="utf-8")
    print("PASS: installed X multi-date task review, exact saved Agenda readback, no reward.",flush=True)







def document_overflow_open(tree):
    """The actual API 36 failure hierarchy was an isolated overflow menu.
    Only dismiss this known DocumentsUI menu, never the picker or app itself.
    """
    nodes=list(tree.iter("node"))
    return (any(n.get("package","").lower().endswith("documentsui")
                and n.get("class")=="android.widget.ListView" for n in nodes)
            and any(n.get("package","").lower().endswith("documentsui")
                    and n.get("resource-id","").endswith(":id/title")
                    and n.get("text","").casefold() in {"show hidden files","hide hidden files"}
                    for n in nodes)
            and not any(n.get("resource-id","").endswith(":id/dir_list") for n in nodes))


def document_picker_directory(tree):
    """Only the system directory list, never an app list or overflow menu."""
    return next((node for node in tree.iter("node")
                 if "documentsui" in node.get("package","").lower()
                 and node.get("resource-id","").endswith(":id/dir_list")
                 and ui.visible_bounds(node)), None)


def document_picker_footer(tree):
    parents={child:parent for parent in tree.iter("node") for child in parent}
    footer=next((node for node in tree.iter("node")
                 if "documentsui" in node.get("package","").lower()
                 and "use this folder" in (node.get("text","").casefold(),node.get("content-desc","").casefold())
                 and ui.visible_bounds(node)),None)
    while footer is not None and footer.get("clickable")!="true" and parents.get(footer) is not None:
        parent=parents[footer]
        if not ui.visible_bounds(parent) or ui.visible_bounds(parent)[3]-ui.visible_bounds(parent)[1]>86:break
        footer=parent
    return ui.visible_bounds(footer)[1] if footer is not None else None


def document_picker_target(tree, labels, *, directory_only=False):
    """A unique enabled exact label; duplicate tree nodes at the same bounds
    are the same control. For folder rows require the actual directory ancestry
    and a center visibly above the pinned footer.
    """
    wanted={label.casefold() for label in labels}
    parents={child:parent for parent in tree.iter("node") for child in parent}
    directory=document_picker_directory(tree) if directory_only else None
    if directory_only and directory is None:return None
    allowed=set(directory.iter("node")) if directory is not None else None
    footer_top=document_picker_footer(tree) if directory_only else None
    candidates={}
    for node in tree.iter("node"):
        if "documentsui" not in node.get("package","").lower():continue
        if allowed is not None and node not in allowed:continue
        if not wanted.intersection({node.get("text","").casefold(),node.get("content-desc","").casefold()}):continue
        target=node
        while target is not None and target.get("clickable")!="true":
            target=parents.get(target)
        if target is None or "documentsui" not in target.get("package","").lower() or target.get("enabled")!="true":continue
        if allowed is not None and target not in allowed:continue
        bounds=ui.visible_bounds(target)
        if not bounds:continue
        left,top,right,bottom=bounds;center=(top+bottom)//2
        if directory_only and (bottom-top<28 or (footer_top is not None and center>=footer_top-10)):continue
        candidates[bounds]=target
    return next(iter(candidates.values())) if len(candidates)==1 else None


def compressed_document_picker_tree():
    """Fresh independent UiAutomator dump; API36 may omit visible grid rows
    from an uncompressed tree. Never use cached paths or an app window.
    """
    path="/sdcard/lifequest-documents-compressed.xml"
    try:
        ui.adb("shell","rm","-f",path)
        out=ui.adb("shell","uiautomator","dump","--compressed",path)
        if b"error" in out.lower():return None
        tree=ET.fromstring(ui.adb("shell","cat",path))
    except (ET.ParseError,subprocess.CalledProcessError):return None
    return tree if document_picker_directory(tree) is not None else None



def document_node(labels,timeout=25,scroll=False):
    end=time.monotonic()+timeout;moves=0;keyboard_steps=0
    while time.monotonic()<end:
        tree=ui.ui_tree()
        if document_overflow_open(tree):
            ui.capture("native-folder-overflow-visible")
            ui.adb("shell","input","keyevent","KEYCODE_BACK")
            time.sleep(.3)
            continue
        target=document_picker_target(tree,labels,directory_only=scroll)
        if target is not None:return target
        directory=document_picker_directory(tree) if scroll else None
        if directory is not None:
            # The real aa2f881 screen showed Download but the default
            # dump omitted it, with duplicate grid rows and overlapping
            # toolbar coordinates. Try a fresh compressed dump before
            # scrolling. Never guess a row or choose the toolbar by XY.
            compressed=compressed_document_picker_tree()
            if compressed is not None:
                target=document_picker_target(compressed,labels,directory_only=True)
                if target is not None:return target
            if moves<4 and directory.get("scrollable")=="true":
                footer_top=document_picker_footer(tree)
                left,top,right,bottom=ui.visible_bounds(directory)
                safe_bottom=min(bottom,footer_top-10) if footer_top is not None else bottom
                x=(left+right)//2;y1=top+(safe_bottom-top)*9//10;y2=top+(safe_bottom-top)*2//5
                if moves>=2:y1,y2=y2,y1
                ui.adb("shell","input","swipe",str(x),str(y1),str(x),str(y2),"400");moves+=1
            elif keyboard_steps<12:
                # Tab only navigates focus within the confirmed picker;
                # it cannot grant the folder. A subsequent fresh tree
                # must expose the exact enabled target above the footer.
                ui.adb("shell","input","keyevent","KEYCODE_TAB");keyboard_steps+=1
        time.sleep(.2)
    raise AssertionError("System folder picker did not expose "+str(labels))


# These are isolated emulator fixtures, not arbitrary user paths. API 36 may
# reopen the folder chooser at the physical directory used by a previous text
# picker. Its disabled ancestor breadcrumbs are not directory rows or buttons.
FIXTURE_FOLDER_NAMES={"LifeQuestFolderQA","LifeQuestTextQA","LifeQuestRecallSheetQA","LifeQuestPlanCopyQA","LifeQuestChatCopyQA"}


def folder_picker_breadcrumbs(tree):
    """Read the real folder chooser's current visible path; never tap a crumb."""
    nodes=list(tree.iter("node"))
    if document_overflow_open(tree) or document_picker_footer(tree) is None:return None
    if any(n.get("package") and not n.get("package","").lower().endswith("documentsui") for n in nodes):
        return None
    roots=[n for n in nodes if n.get("package","").lower().endswith("documentsui")
        and n.get("resource-id","").endswith(":id/horizontal_breadcrumb") and ui.visible_bounds(n)]
    if len(roots)!=1:return None
    crumbs=[n for n in roots[0].iter("node") if n.get("package","").lower().endswith("documentsui")
        and n.get("resource-id","").endswith(":id/breadcrumb_text") and n.get("text","").strip()
        and ui.visible_bounds(n)]
    if not crumbs or crumbs[-1].get("enabled")!="true" or any(n.get("enabled")!="false" for n in crumbs[:-1]):
        return None
    path=tuple(n.get("text").strip() for n in crumbs)
    if len(set(path))!=len(path):return None
    # The actual nested API36 screenshot corroborates the last (enabled)
    # crumb with the directory header. Reject mismatched/ambiguous headers.
    headers=[n.get("text","").strip() for n in nodes if n.get("package","").lower().endswith("documentsui")
        and n.get("resource-id","").endswith(":id/header_title") and n.get("text","").strip()]
    toolbar_titles=[n.get("text","").strip() for t in nodes
        if t.get("package","").lower().endswith("documentsui") and t.get("resource-id","").endswith(":id/toolbar")
        for n in t.iter("node") if n.get("class")=="android.widget.TextView"
        and n.get("package","").lower().endswith("documentsui") and ui.visible_bounds(n)
        and n.get("enabled")=="true" and n.get("text","").strip()]
    if len(path)>1 and (headers and headers!=["Files in "+path[-1]] or
        not headers and toolbar_titles!=[path[-1]]):return None
    return path


def fixture_download_path(path):
    """Only a visible physical Download path and known QA descendants."""
    if not path or path.count("Download")!=1:return False
    tail=path[path.index("Download")+1:]
    return not tail or tail[0] in FIXTURE_FOLDER_NAMES and all(part=="nested" for part in tail[1:])


def navigate_fixture_download(path):
    """Back only from a verified nested chooser; verify each exact parent.

    The real 18239875945 hierarchy has disabled Download and root crumbs in
    LifeQuestTextQA, with no drawer button. Back moves one directory upward;
    it must never be repeated after the app or a different path is visible.
    """
    if not fixture_download_path(path):raise AssertionError("Unverified physical fixture folder path")
    for _ in range(6):
        if path[-1]=="Download":return
        # Refresh immediately before the navigation, not from an old dump.
        if folder_picker_breadcrumbs(ui.ui_tree())!=path:
            raise AssertionError("DocumentsUI path changed before parent navigation")
        ui.capture("native-fixture-folder-parent-"+path[path.index("Download")+1]+"-"+str(len(path)))
        ui.adb("shell","input","keyevent","KEYCODE_BACK")
        expected=path[:-1];deadline=time.monotonic()+15
        while time.monotonic()<deadline:
            tree=ui.ui_tree()
            packages={n.get("package","") for n in tree.iter("node")}
            if not any(p.lower().endswith("documentsui") for p in packages):
                raise AssertionError("Parent navigation left the real folder chooser")
            current=folder_picker_breadcrumbs(tree)
            if current==expected:
                path=current
                break
            # A long folder name may hide the leftmost physical-storage
            # crumb. After Back it can become visible again. Permit exactly
            # that one newly visible root, verified from the actual emulator.
            if current and expected and expected[0]=="Download" and current[1:]==expected:
                model=ui.adb("shell","getprop","ro.product.model").decode(errors="replace").strip()
                if model and len(model)<100 and current[0] in {model,"Internal storage"}:
                    path=current
                    break
            if current is not None and current!=path:
                raise AssertionError("DocumentsUI did not reach the exact expected parent")
            time.sleep(.25)
        else:raise AssertionError("DocumentsUI did not expose the exact parent after Back")
    raise AssertionError("Fixture folder nesting exceeded bounded navigation")


def wait_for_folder_picker_tree():
    deadline=time.monotonic()+20
    while time.monotonic()<deadline:
        tree=ui.ui_tree()
        if document_picker_footer(tree) is not None and not document_overflow_open(tree):return tree
        time.sleep(.25)
    raise AssertionError("Real Android folder chooser did not expose its folder action")


def open_fixture_folder(name):
    """Open one exact physical fixture folder through Android's real chooser."""
    if name not in FIXTURE_FOLDER_NAMES:raise AssertionError("Unexpected isolated fixture folder")
    path=folder_picker_breadcrumbs(wait_for_folder_picker_tree())
    if fixture_download_path(path):
        navigate_fixture_download(path)
    else:
        # No verified nested path: use the actual physical directory row or
        # root drawer. Never tap a disabled ancestor/toolbar by coordinates.
        try:
            downloads=document_node(["Download"],timeout=8,scroll=True)
        except AssertionError:
            model=ui.adb("shell","getprop","ro.product.model").decode(errors="replace").strip()
            assert model and len(model)<100,"Could not identify test emulator storage root"
            ui.touch(document_node(["Show roots","Open navigation drawer"],timeout=15))
            ui.touch(document_node([model,"Internal storage"],timeout=20))
            path=folder_picker_breadcrumbs(wait_for_folder_picker_tree())
            if fixture_download_path(path):
                navigate_fixture_download(path)
                downloads=None
            else:
                downloads=document_node(["Download"],timeout=30,scroll=True)
        if downloads is not None:ui.touch(downloads)
    qa_folder=document_node([name],timeout=45,scroll=True)
    ui.capture("native-fixture-folder-visible-"+name)
    ui.touch(qa_folder)
    # Authorize only the folder whose actual visible current path agrees
    # with the selected row, never a previous/current or virtual folder.
    deadline=time.monotonic()+15
    while time.monotonic()<deadline:
        tree=ui.ui_tree()
        actual=folder_picker_breadcrumbs(tree)
        if actual and actual[-2:]==("Download",name):
            ui.capture("native-fixture-folder-confirm-"+name)
            return
        if not any(n.get("package","").lower().endswith("documentsui") for n in tree.iter("node")):
            raise AssertionError("Exact fixture folder chooser unexpectedly closed")
        time.sleep(.25)
    raise AssertionError("DocumentsUI did not confirm the exact physical fixture folder "+name)

def native_folder_evidence():
    # Only synthetic emulator files. The actual DocumentsUI activity is used,
    # not injected metadata, app state, broad storage permission or a fake picker.
    folder="/sdcard/Download/LifeQuestFolderQA"
    ui.adb("shell","mkdir","-p",folder+"/nested")
    fixture=ui.OUTPUT/"folder-fixture-content.txt"
    fixture.write_text("FICTIONAL FILE: must never be read by LifeQuest",encoding="utf-8")
    candidate=folder+"/nested/Cedar relative exam notes.txt"
    ui.adb("push",str(fixture),candidate)
    ui.adb("push",str(fixture),folder+"/unrelated fixture.txt")


    button("Agenda");button("Study");button("Open project cards",scroll=True);button("Check project files")
    button("Choose a folder")
    # Require the real system picker before cancelling.
    deadline=time.monotonic()+15
    while time.monotonic()<deadline:
        if any("documentsui" in node.get("package","").lower() for node in ui.ui_tree().iter("node")):break
        time.sleep(.2)
    else:raise AssertionError("Native folder action did not open Android DocumentsUI")
    cancel_open_document("Folder selection cancelled. Nothing was changed.")
    ui.find("Folder selection cancelled. Nothing was changed.")
    button("Choose a folder")
    open_fixture_folder("LifeQuestFolderQA")
    ui.touch(document_node(["Use this folder"]))
    ui.touch(document_node(["Allow"]))
    ui.find("Review before saving")
    ui.find("2 files selected",exact=False)
    ui.scroll_find("Cedar relative exam")
    # Exact display name from a nested provider row, not an opaque URI ID.
    ui.scroll_find("Select Cedar relative exam notes.txt for Cedar relative exam",exact=False)
    ui.touch(checked("Select Cedar relative exam notes.txt for Cedar relative exam",False))
    ui.find("1 selected · only these filename clues will change.")
    ui.capture("native-folder-reviewed")
    button("Save selected file clues")
    ui.find("Saved 1 file clue. No card was marked complete.")
    button("Close folder review");button("Open card: Cedar relative exam",scroll=True)
    ui.study_card_section("Records");ui.scroll_find("File clue: Cedar relative exam notes.txt. This does not mark Cedar relative exam complete.")
    ui.capture("native-folder-saved")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Agenda");button("Study");button("Open project cards",scroll=True)
    button("Open card: Cedar relative exam",scroll=True)
    ui.study_card_section("Records");ui.scroll_find("File clue: Cedar relative exam notes.txt. This does not mark Cedar relative exam complete.")
    assert ui.adb("shell","cat",shlex.quote(candidate)).decode(errors="replace")==fixture.read_text(encoding="utf-8")
    button("Home");ui.find("0 Coins")
    print("PASS: installed system folder chooser cancel, nested filename metadata, explicit selected save and cold restore; no reward or fixture modification.",flush=True)



def cancel_open_document(return_heading="Review a local text file"):
    """Back can move up a directory before leaving a DocumentsUI picker.

    Require a visible picker first and a real return to our file-review UI.
    Never issue another Back once the app (or an unexpected app) is visible.
    """
    deadline=time.monotonic()+25
    for _ in range(7):
        if time.monotonic()>=deadline:break
        tree=ui.ui_tree()
        packages={node.get("package","") for node in tree.iter("node")}
        if not any("documentsui" in package.lower() for package in packages):
            if ui.PACKAGE not in packages:
                raise AssertionError("Unexpected foreground while cancelling the real document picker")
            # The file chooser may return to a scrolled reviewer. Never
            # navigate Back in our app just because its heading is clipped.
            ui.scroll_find(return_heading)
            return
        ui.adb("shell","input","keyevent","KEYCODE_BACK")
        time.sleep(.4)
    # The final Back may have returned to the app; still require its UI.
    ui.find(return_heading,timeout=8)


def locate_text_fixture_document(name):
    """Navigate the actual external storage provider, not virtual Downloads.

    In the 0866a29 artifact the Downloads provider's directory existed but
    contained no items: adb pushed raw files that its index did not expose.
    The storage provider reads that actual filesystem directory.
    """
    labels=[name,Path(name).stem]
    try:
        return document_node(labels,timeout=6,scroll=True)
    except AssertionError:
        pass
    # Open the live root drawer and choose the emulator's own storage title
    # reported by Android. Never use Downloads (virtual indexed provider).
    model=ui.adb("shell","getprop","ro.product.model").decode(errors="replace").strip()
    assert model and len(model)<100,"Could not identify test emulator storage root"
    ui.touch(document_node(["Show roots","Open navigation drawer"],timeout=15))
    root=document_node([model,"Internal storage"],timeout=20)
    ui.capture("native-selected-text-physical-storage-root")
    ui.touch(root)
    # The root may restore the remembered real directory rather than its
    # top-level list. Check the exact file in that case.
    try:
        return document_node(labels,timeout=6,scroll=True)
    except AssertionError:
        pass
    try:
        directory=document_node(["LifeQuestTextQA"],timeout=6,scroll=True)
    except AssertionError:
        download=document_node(["Download"],timeout=30,scroll=True)
        ui.touch(download)
        directory=document_node(["LifeQuestTextQA"],timeout=30,scroll=True)
    ui.touch(directory)
    return document_node(labels,timeout=30,scroll=True)


def native_selected_text_evidence():
    # Real Android DocumentsUI chooser using only fictional emulator files.
    # The existing metadata picker does not open file contents.
    folder="/sdcard/Download/LifeQuestTextQA"
    ui.adb("shell","mkdir","-p",folder)
    good=ui.OUTPUT/"qa-progress-source.txt"
    chosen="Chapter notes reviewed correctly."
    hidden="FICTIONAL unchosen line."
    extra="Worksheet examples checked."
    good.write_text(hidden+"\n"+chosen+"\n"+extra+"\n"+"x"*401+"\n",encoding="utf-8")
    big=ui.OUTPUT/"qa-oversized-source.txt";big.write_bytes(b"x"*16385)
    bad=ui.OUTPUT/"qa-invalid-source.txt";bad.write_bytes(bytes([255,254,128]))
    for file in (good,big,bad):
        ui.adb("push",str(file),folder+"/"+file.name)

    def choose_document(name):
        button("Choose text file",scroll=True)
        target=locate_text_fixture_document(name)
        ui.capture("native-selected-text-picker-"+name.replace(".txt",""))
        ui.touch(target)

    def open_editor():
        button("Agenda");button("Study");button("Open project cards",scroll=True)
        button("Open card: Cedar relative exam",scroll=True);ui.study_card_section("Records")
        ui.scroll_find("No progress notes yet. Your notes, focus and recall.")
        button("Log progress",scroll=True);button("Review a text file",scroll=True)
        ui.scroll_find("Review a local text file")

    open_editor()
    button("Choose text file",scroll=True)
    deadline=time.monotonic()+20
    while time.monotonic()<deadline:
        if any("documentsui" in node.get("package","").lower() for node in ui.ui_tree().iter("node")):break
        time.sleep(.2)
    else:raise AssertionError("Native text action did not open Android DocumentsUI")
    ui.capture("native-selected-text-cancel-picker")
    cancel_open_document()
    ui.scroll_find("File selection cancelled. Nothing was saved.")
    ui.capture("native-selected-text-cancelled")
    choose_document(big.name);ui.scroll_find("Choose a nonempty text file of at most 16 KB.")
    choose_document(bad.name);ui.scroll_find("This file is not valid UTF-8 plain text.")
    choose_document(good.name)
    ui.scroll_find("qa-progress-source.txt");ui.scroll_find("3 selectable lines · 1 line over 400 characters omitted.",exact=False)
    ui.scroll_find(hidden)
    label="Select line 2 from file: "+chosen
    button("Choose several lines",scroll=True)
    fill("Find text in selected file","Worksheet",verify_focus=True)
    ui.scroll_find("1 matching line");button("Select line 3 from file: "+extra,scroll=True)
    fill("Find text in selected file","Chapter",clear=True,verify_focus=True)
    ui.scroll_find("1 matching line");button(label,scroll=True)
    ui.scroll_find("2 selected ·",exact=False);ui.capture("native-selected-text-several")
    button("Use selected lines",scroll=True)
    ui.scroll_find("Review note from your file")
    assert ui.editable_input("Progress note").get("text")==chosen+"\n"+extra
    ui.capture("native-selected-text-reviewed")
    button("Cancel note",scroll=True)
    # Cancelling after choosing a line must not create a record.
    ui.scroll_find("No progress notes yet. Your notes, focus and recall.");absent(chosen)
    # Return through X's actual saved-card route. It must show a focused
    # reviewer, not open DocumentsUI until the explicit chooser action.
    button("Home");button("Chat with X",scroll=True)
    fill_chat_command("Review a text file for exam Cedar relative exam")
    button("Send message")
    ui.scroll_find("Review file for saved card")
    ui.scroll_find("Review a local text file")
    ui.capture("native-chat-file-entry")
    choose_document(good.name);button(label,scroll=True);button("Use selected line",scroll=True)
    assert ui.editable_input("Progress note").get("text")==chosen
    button("Save progress",scroll=True)
    ui.scroll_find("1 saved record. Your notes, focus and recall.");ui.scroll_find(chosen)
    ui.capture("native-selected-text-saved")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Agenda");button("Study");button("Open project cards",scroll=True);button("Open card: Cedar relative exam",scroll=True)
    ui.study_card_section("Records");ui.scroll_find("1 saved record. Your notes, focus and recall.");ui.scroll_find(chosen);absent(hidden);absent(good.name)
    assert ui.adb("shell","cat",shlex.quote(folder+"/"+good.name)).decode(errors="replace")==good.read_text(encoding="utf-8")
    button("Home");ui.find("0 Coins")
    sign_out();credentials(AGENDA_USER,"fixturepass123");ui.find("Agenda Birch");button("Agenda");button("Study");button("Open project cards",scroll=True)
    ui.scroll_find("Project cards");absent("Cedar relative exam");absent(chosen)
    button("Home");sign_out();credentials("fresh@example.invalid","fixturepass123");ui.find("Fresh Cedar");ui.find("0 Coins")
    print("PASS: installed explicit text document picker, cancel/oversize/invalid UTF-8 refusal, literal search and multi-line review/cancel, exact selected note save/cold restore, owner isolation, no filename, unchosen line, fixture modification or Coins.",flush=True)



def word_evidence_phase(existing=False):
    # Independent fresh real credentials; test the new native MIME-specific
    # DocumentsUI path without extending the already long evidence phase.
    from wordEvidenceFixture import word_fixture, CHOSEN, SECOND, UNCHOSEN, NAME
    if existing:
        credentials("fresh@example.invalid","fixturepass123");ui.find("Fresh Cedar")
    else:
        fresh_cedar()
    folder="/sdcard/Download/LifeQuestTextQA";ui.adb("shell","mkdir","-p",folder)
    source=ui.OUTPUT/NAME;source.write_bytes(word_fixture())
    ui.adb("push",str(source),folder+"/"+NAME)
    title="Native Word worksheet"
    button("Cards",scroll=True);button("New card");button("Project",scroll=True)
    fill("Card name",title,clear=True);button("Save card",scroll=True)
    ui.scroll_find(title);ui.study_card_section("Records")
    def reviewer():
        button("Log progress",scroll=True);button("Review a text file",scroll=True)
        ui.scroll_find("Review a local text file")
    def choose_word():
        button("Choose Word document",scroll=True)
        target=locate_text_fixture_document(NAME)
        ui.capture("native-word-document-picker");ui.touch(target)
        ui.scroll_find(NAME);ui.scroll_find("4 selectable paragraphs",exact=False)
    reviewer();button("Choose Word document",scroll=True)
    deadline=time.monotonic()+20
    while time.monotonic()<deadline:
        if any("documentsui" in n.get("package","").lower() for n in ui.ui_tree().iter("node")):break
        time.sleep(.2)
    else:raise AssertionError("Word picker did not open actual Android DocumentsUI")
    cancel_open_document()
    ui.scroll_find("File selection cancelled. Nothing was saved.")
    choose_word();button("Choose several paragraphs",scroll=True)
    button("Select paragraph 3 from file: "+SECOND,scroll=True)
    button("Select paragraph 2 from file: "+CHOSEN,scroll=True)
    ui.capture("native-word-paragraph-selection")
    button("Use selected paragraphs",scroll=True)
    assert ui.editable_input("Progress note").get("text")==CHOSEN+"\n"+SECOND
    button("Cancel note",scroll=True);ui.scroll_find("No progress notes yet. Your notes, focus and recall.")
    reviewer();choose_word();button("Select paragraph 2 from file: "+CHOSEN,scroll=True)
    button("Use selected paragraph",scroll=True);assert ui.editable_input("Progress note").get("text")==CHOSEN
    ui.capture("native-word-note-review");button("Save progress",scroll=True)
    ui.scroll_find("1 saved record. Your notes, focus and recall.");ui.scroll_find(CHOSEN)
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Cards",scroll=True)
    button("Open card: "+title,scroll=True);ui.study_card_section("Records")
    ui.scroll_find("1 saved record. Your notes, focus and recall.");ui.scroll_find(CHOSEN)
    absent(UNCHOSEN);absent(SECOND);absent(NAME);ui.capture("native-word-cold-note")
    assert ui.adb("shell","cat",shlex.quote(folder+"/"+NAME))==source.read_bytes(),"Selected original Word bytes changed"
    button("Home");ui.find("0 Coins");sign_out()
    credentials(AGENDA_USER,"fixturepass123");ui.find("Agenda Birch");button("Cards",scroll=True)
    ui.scroll_find("Project cards");absent(title);absent(CHOSEN);button("Home");sign_out()
    ui.launch_clean_qa();ui.find("Sign in")
    print("PASS: installed actual Word DocumentsUI cancel, exact paragraph review without save, one reviewed note, original file unchanged, cold owner isolation and no reward.",flush=True)


def native_recall_file_import():
    # Selected synthetic UTF-8 authored quiz and flashcard in actual
    # Android DocumentsUI, no file/path metadata retained in the app.
    folder="/sdcard/Download/LifeQuestTextQA"
    ui.adb("shell","mkdir","-p",folder)
    source=ui.OUTPUT/"qa-mixed-recall-source.txt"
    flash="Q: Native subnet draft? | A: Logical division"
    quiz="Q: Native join quiz? | A: Inner | B: Left | Correct: B | Why: Preserve left rows"
    skipped="Q: Native discarded card? | A: DO NOT SAVE"
    source.write_text(flash+"\n"+quiz+"\n"+skipped+"\n",encoding="utf-8")
    ui.adb("push",str(source),folder+"/"+source.name)
    def open_batch():
        button("Agenda");button("Study");button("Open project cards",scroll=True)
        button("Open card: Cedar relative exam",scroll=True);ui.study_card_section("Practice")
        button("Open revision practice",scroll=True);button("Add several recall cards",scroll=True)
        ui.scroll_find("Draft several recall cards")
    open_batch()
    fill("Recall card list","Q: Keep this draft? | A: Original",clear=True,verify_focus=True)
    button("Choose recall text file",scroll=True);ui.touch(locate_text_fixture_document(source.name))
    ui.scroll_find("3 valid cards · 2 flashcards · 1 quiz.",exact=False)
    ui.capture("native-recall-file-private-preview")
    button("Discard selected file",scroll=True)
    assert ui.editable_input("Recall card list").get("text")=="Q: Keep this draft? | A: Original"
    button("Choose recall text file",scroll=True);ui.touch(locate_text_fixture_document(source.name))
    button("Review imported recall cards",scroll=True);ui.scroll_find("Review recall cards")
    ui.scroll_find("B. Left");ui.scroll_find("Correct")
    ui.touch(checked("Include Native discarded card?",True));ui.scroll_find("2 selected · 1 flashcard · 1 quiz")
    ui.capture("native-mixed-recall-reviewed")
    button("Save selected recall cards",scroll=True);ui.scroll_find("Recall cards saved. Start a practice round whenever you like.")
    ui.scroll_find("Native subnet draft?");ui.scroll_find("Native join quiz?");absent("Native discarded card?")
    ui.launch_clean_qa();ui.find("Fresh Cedar")
    button("Agenda");button("Study");button("Open project cards",scroll=True);button("Open card: Cedar relative exam",scroll=True)
    ui.study_card_section("Practice");button("Open revision practice",scroll=True)
    ui.scroll_find("Native subnet draft?");ui.scroll_find("Native join quiz?");absent("Native discarded card?");absent(source.name)
    ui.capture("native-mixed-recall-cold")
    # Actual cramped API36 artifact split Practise/Remove over two lines.
    # Keep all exact controls intact and require their generous visible
    # widths on the short 320dp stock emulator; capture the real row.
    library_actions=["Practice only: Native subnet draft?","Edit question: Native subnet draft?","Remove question: Native subnet draft?"]
    for label in library_actions:ui.scroll_find(label)
    snapshot=ui.ui_tree()
    controls=[ui.matching_node(snapshot,label,exact=True,checkable=False) for label in library_actions]
    assert all(c is not None for c in controls),"Recall row actions are not all visible"
    rects=[ui.visible_bounds(c) for c in controls]
    assert all(r and r[3]-r[1]>=44 for r in rects),rects
    assert rects[0][2]-rects[0][0]>=70 and rects[1][2]-rects[1][0]>=44 and rects[2][2]-rects[2][0]>=66,rects
    assert max(r[1] for r in rects)-min(r[1] for r in rects)<=2 and all(rects[i][2]<=rects[i+1][0] for i in range(2)),rects
    ui.capture("native-recall-compact-actions")

    # Actual private worksheet uses the current authored library filter and
    # explicit answer-key consent; real native cancellation and selected
    # folder save must preserve the existing recall library and source.
    fill_exact("Search recall questions","Native join quiz?")
    button("Save practice sheet",scroll=True);ui.scroll_find("1 of 1 selected")
    button("Review practice sheet",scroll=True);ui.scroll_find("1 selected question · questions only")
    button("Save private text file",scroll=True)
    picker_until=time.monotonic()+20
    while time.monotonic()<picker_until:
        if any("documentsui" in node.get("package","").lower() for node in ui.ui_tree().iter("node")):break
        time.sleep(.2)
    else:raise AssertionError("Practice sheet must open the real Android folder chooser")
    cancel_open_document("Practice sheet");ui.scroll_find("No file saved.")
    button("Change worksheet selection",scroll=True);ui.touch(checked("Include answer key",False))
    button("Review practice sheet",scroll=True);ui.scroll_find("1 selected question · with answer key")
    ui.capture("native-recall-sheet-reviewed")
    sheet_folder="/sdcard/Download/LifeQuestRecallSheetQA";ui.adb("shell","mkdir","-p",sheet_folder)
    button("Save private text file",scroll=True)
    open_fixture_folder("LifeQuestRecallSheetQA");ui.touch(document_node(["Use this folder"]));ui.touch(document_node(["Allow"]))
    ui.scroll_find("Practice sheet saved in the chosen folder.");ui.capture("native-recall-sheet-saved")
    files=ui.adb("shell","ls",sheet_folder).decode().splitlines()
    assert len(files)==1 and re.fullmatch(r"lifequest-recall-\d{4}-\d{2}-\d{2}\.txt",files[0]),files
    contents=ui.adb("shell","cat",shlex.quote(sheet_folder+"/"+files[0])).decode()
    assert "1. Native join quiz?" in contents and "ANSWER KEY" in contents and "1. B. Left" in contents and "Explanation: Preserve left rows" in contents and "Native discarded card?" not in contents and "Native subnet draft?" not in contents
    button("Back to recall cards");assert ui.editable_input("Search recall questions").get("text")=="Native join quiz?"
    button("Practice only: Native join quiz?",scroll=True)
    ui.scroll_find("Native join quiz?");ui.scroll_find("Inner",exact=False);ui.touch(checked("Inner",False));button("Check answer",scroll=True)
    ui.scroll_find("Not quite.");ui.scroll_find("Answer: Left");ui.scroll_find("Preserve left rows")
    ui.capture("native-imported-quiz-graded")
    button("Next question",scroll=True);ui.scroll_find("0 of 1 correct")
    button("Review answers",scroll=True);ui.scroll_find("Your answers");ui.scroll_find("Showing 1–1 of 1 answer")
    ui.scroll_find("Chose: Inner · Correct: Left");ui.scroll_find("Explanation: Preserve left rows")
    ui.capture("native-quiz-unsaved-answer-review");button("Close answer review",scroll=True)
    button("Log revision result",scroll=True);ui.scroll_find("Revision result saved")
    button("Back to questions");ui.study_card_section("Records");button("View recall details",scroll=True)
    ui.scroll_find("Chose: Inner · Correct: Left");ui.scroll_find("Explanation: Preserve left rows");ui.capture("native-quiz-saved-answer-history")
    button("Hide recall details",scroll=True);button("Home");ui.find("0 Coins")
    assert ui.adb("shell","cat",shlex.quote(folder+"/"+source.name)).decode(errors="replace")==source.read_text(encoding="utf-8")
    print("PASS: installed real mixed recall text picker, exact selective save, quiz grading and pre-save/saved answer review without source mutation or Coins.",flush=True)


def native_folder_transfer():
    # A fictional foreign-device list, written only to the isolated emulator.
    # The real ACTION_OPEN_DOCUMENT picker reads this file; no injected app
    # state, original folder reads, or network transfer.
    folder="/sdcard/Download/LifeQuestTextQA"
    ui.adb("shell","mkdir","-p",folder)
    source=ui.OUTPUT/"qa-lifequest-folder-list.txt"
    device_seconds=int(ui.adb("shell","date","+%s").decode().strip())
    captured=(device_seconds-1)*1000
    source.write_text(json.dumps({"format":"lifequest-folder-list-v1","capturedAt":captured,"files":[
        {"name":"Cedar relative exam notes.txt","modifiedAt":captured-1000},
        {"name":"unrelated transfer fixture.txt","modifiedAt":None}]}),encoding="utf-8")
    ui.adb("push",str(source),folder+"/"+source.name)
    button("Agenda");button("Study");button("Open project cards",scroll=True);button("Check project files")
    button("Use a folder list from another device",scroll=True)
    ui.scroll_find("Computer folder handoff")
    ui.capture("native-folder-transfer-entry")
    button("Open transferred folder list",scroll=True)
    ui.touch(locate_text_fixture_document(source.name))
    ui.find("Review before saving");ui.find("2 transferred filenames",exact=False)
    ui.find("historical, not a live computer check",exact=False)
    label="Select Cedar relative exam notes.txt for Cedar relative exam"
    ui.scroll_find(label,exact=False);ui.touch(checked(label,False))
    ui.find("1 selected · only these filename clues will change.")
    ui.capture("native-folder-transfer-review")
    button("Save selected file clues");ui.find("Saved 1 file clue. No card was marked complete.")
    button("Close folder review");button("Open card: Cedar relative exam",scroll=True);ui.study_card_section("Records")
    button("File evidence",scroll=True);ui.scroll_find("Transferred clue reviewed",exact=False);ui.scroll_find("Not a live check of the computer.",exact=False)
    ui.capture("native-folder-transfer-saved")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Agenda");button("Study");button("Open project cards",scroll=True)
    button("Open card: Cedar relative exam",scroll=True);ui.study_card_section("Records");button("File evidence",scroll=True)
    ui.scroll_find("Transferred clue reviewed",exact=False);ui.scroll_find("Not a live check of the computer.",exact=False)
    assert ui.adb("shell","cat",shlex.quote(folder+"/"+source.name)).decode(errors="replace")==source.read_text(encoding="utf-8")
    button("Home");ui.find("0 Coins")
    print("PASS: installed transferred folder list picker, explicit exact review, stored historical provenance and cold readback, no reward or source mutation.",flush=True)


def native_encrypted_folder_pair():
    # Independent fictional sender uses Node's standard AES-GCM, not the
    # app's implementation, and the real signed-in Android recipient opens
    # it through the normal device-code UI. No physical folders are read.
    def call(path,data,token=None):
        headers={"apikey":KEY,"Content-Type":"application/json"}
        if token:headers["Authorization"]="Bearer "+token
        request=Request(f"http://127.0.0.1:{PORT}"+path,json.dumps(data).encode(),headers)
        with urlopen(request,timeout=5) as response:return json.load(response)
    session=call("/auth/v1/token?grant_type=password",{"email":"fresh@example.invalid","password":"fixturepass123"})
    owner=session["user"]["id"];token=session["access_token"]
    at=(int(ui.adb("shell","date","+%s").decode().strip())-1)*1000
    payload={"format":"lifequest-folder-list-v1","capturedAt":at,"files":[{"name":"Cedar relative exam notes.txt","modifiedAt":at-1000}]}
    sender=subprocess.run(["node","-e",r"""
const c=require('node:crypto'),{owner,payload}=JSON.parse(require('fs').readFileSync(0,'utf8'));
const key=c.randomBytes(16),code=key.toString('hex'),hash=c.createHash('sha256').update('lifequest-folder-handoff:v1:'+owner+':'+code).digest('hex');
const iv=c.randomBytes(12),cipher=c.createCipheriv('aes-128-gcm',key,iv);
cipher.setAAD(Buffer.from('LifeQuest folder handoff v1:'+owner+':'+hash));
const data=Buffer.concat([cipher.update(JSON.stringify(payload)),cipher.final()]);
process.stdout.write(JSON.stringify({code,hash,sealed:Buffer.concat([iv,data,cipher.getAuthTag()]).toString('base64')}));
"""],input=json.dumps({"owner":owner,"payload":payload}),text=True,capture_output=True,check=True)
    offer=json.loads(sender.stdout);rpc="/rest/v1/rpc/lifequest_folder_handoff"
    receipt=call(rpc,{"expected_owner":owner,"operation":"create","token_hash":offer["hash"],"sealed":offer["sealed"],"offer_id":None},token)
    assert receipt["status"]=="created" and receipt["owner_id"]==owner and "token_hash" not in receipt
    button("Agenda");button("Study");button("Open project cards",scroll=True);button("Check project files")
    button("Send once between devices",scroll=True);ui.scroll_find("Send once to another device")
    ui.capture("native-encrypted-folder-entry")
    fill_exact("Private device code",offer["code"]);button("Open encrypted list",scroll=True)
    ui.find("Review before saving");ui.find("1 transferred filenames",exact=False)
    ui.find("historical, not a live computer check",exact=False)
    label="Select Cedar relative exam notes.txt for Cedar relative exam"
    ui.scroll_find(label,exact=False);ui.touch(checked(label,False))
    ui.capture("native-encrypted-folder-review");button("Save selected file clues")
    ui.find("Saved 1 file clue. No card was marked complete.")
    assert call(rpc,{"expected_owner":owner,"operation":"claim","token_hash":offer["hash"],"sealed":None,"offer_id":None},token)["status"]=="unavailable"
    button("Close folder review");button("Open card: Cedar relative exam",scroll=True);ui.study_card_section("Records");button("File evidence",scroll=True)
    ui.scroll_find("Not a live check of the computer.",exact=False);ui.capture("native-encrypted-folder-saved")
    button("Home");ui.find("0 Coins")
    print("PASS: actual installed Android decrypts independent AES-GCM sender, explicit clue review/save, one-time code consumed and no reward.",flush=True)


def native_durable_folder_peer(existing=False):
    # Isolated, independently derived sender and a real installed Keystore
    # receiver. The normal UI, owner login, user approval and review are used.
    import hashlib, uuid, base64
    if existing:
        credentials("fresh@example.invalid","fixturepass123");ui.find("Fresh Cedar")
        title="Cedar relative exam" # earlier evidence phase created it
    else:
        fresh_cedar();relative_exam_review();title="Cedar relative exam"
    def call(path,data,token=None):
        headers={"apikey":KEY,"Content-Type":"application/json"}
        if token:headers["Authorization"]="Bearer "+token
        request=Request(f"http://127.0.0.1:{PORT}"+path,json.dumps(data).encode(),headers)
        with urlopen(request,timeout=5) as response:return json.load(response)
    session=call("/auth/v1/token?grant_type=password",{"email":"fresh@example.invalid","password":"fixturepass123"})
    owner=session["user"]["id"];token=session["access_token"]
    def peer(op,req=None):
        return call("/rest/v1/rpc/lifequest_folder_peer",{"expected_owner":owner,"operation":op,"request":req or {}},token)
    def independent(data,script):
        result=subprocess.run(["node","-e",script],input=json.dumps(data),text=True,capture_output=True,check=True)
        return json.loads(result.stdout)
    def new_invite():
        return independent({"owner":owner},r"""
const c=require('node:crypto'),{owner}=JSON.parse(require('fs').readFileSync(0,'utf8')),code=c.randomBytes(32).toString('hex');
const id=c.createHash('sha256').update('lifequest-peer-id-v1:'+owner+':'+code).digest().subarray(0,16);id[6]=(id[6]&15)|64;id[8]=(id[8]&63)|128;
const s=id.toString('hex'),pair=[s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20)].join('-');
const salt='lifequest-peer-v1:'+owner+':'+pair,joinProof=Buffer.from(c.hkdfSync('sha256',Buffer.from(code,'hex'),salt,'invitation-proof',32)).toString('hex');
const device=c.randomUUID(),proof=c.createHmac('sha256',c.randomBytes(32)).update('lifequest-peer-device-v1:'+owner+':'+pair+':'+device).digest('hex');
process.stdout.write(JSON.stringify({code,pair,device,proof,inviteHash:c.createHash('sha256').update(joinProof).digest('hex')}));
""")
    invite=new_invite()
    scope=str(uuid.uuid4());sender={"pair_id":invite["pair"],"device_id":invite["device"],"proof":invite["proof"]}
    def panel():
        button("Agenda");button("Study");button("Open project cards",scroll=True);button("Check project files")
        button("Pair this Android device with computer",scroll=True);ui.scroll_find("Paired computer folder")
    initial=peer("list");assert initial["status"]=="none"
    assert peer("invite",{**sender,"scope_id":scope,"generation":initial["generation"],"invite_hash":invite["inviteHash"]})["status"]=="invited"
    panel();button("Enter computer invitation",scroll=True)
    fill_exact("Private pairing invitation","f"*64);button("Request paired connection",scroll=True)
    ui.scroll_find("That invitation is not available for this account.",exact=False)
    assert peer("status",sender)["phase"]=="invited"
    fill_exact("Private pairing invitation",invite["code"]);button("Request paired connection",scroll=True)
    ui.scroll_find("Waiting for the computer to explicitly approve this device.")
    request=peer("status",sender);assert request["phase"]=="requested" and request["receiver_id"]!=sender["device_id"]
    ui.scroll_find(request["receiver_id"][-8:].upper());absent("Open paired folder list")
    ui.capture("native-persistent-pair-code")
    assert peer("approve",{**sender,"receiver_id":request["receiver_id"]})["phase"]=="active"
    button("Refresh paired connection",scroll=True);ui.scroll_find("PAIRED ·",exact=False)
    def publish(sequence,corrupt=False):
        at=(int(ui.adb("shell","date","+%s").decode().strip())-1)*1000
        mid=str(uuid.uuid4());payload={"format":"lifequest-folder-list-v1","capturedAt":at,"files":[{"name":title+" notes.txt","modifiedAt":at-1000}]}
        sealed=independent({"owner":owner,"code":invite["code"],"pair":invite["pair"],"scope":scope,"mid":mid,"sequence":sequence,"payload":payload},r"""
const c=require('node:crypto'),d=JSON.parse(require('fs').readFileSync(0,'utf8'));
const key=Buffer.from(c.hkdfSync('sha256',Buffer.from(d.code,'hex'),'lifequest-peer-v1:'+d.owner+':'+d.pair,'snapshot-aes-gcm',32)),iv=c.randomBytes(12),cipher=c.createCipheriv('aes-256-gcm',key,iv);
cipher.setAAD(Buffer.from('LifeQuest paired folder v1:'+d.owner+':'+d.pair+':'+d.scope+':'+d.mid+':'+d.sequence));
process.stdout.write(JSON.stringify(Buffer.concat([iv,cipher.update(JSON.stringify(d.payload)),cipher.final(),cipher.getAuthTag()]).toString('base64')));
""")
        if corrupt:
            b=bytearray(base64.b64decode(sealed));b[-1]^=1;sealed=base64.b64encode(b).decode()
        assert peer("publish",{**sender,"scope_id":scope,"sequence":sequence,"message_id":mid,"sealed":sealed})["status"]=="published"
    publish(1);button("Refresh paired connection",scroll=True);button("Open paired folder list",scroll=True)
    ui.find("Review before saving");ui.find("1 transferred filenames",exact=False)
    label="Select "+title+" notes.txt for "+title
    ui.scroll_find(label,exact=False);ui.touch(checked(label,False));ui.capture("native-persistent-pair-first-review")
    button("Save selected file clues");ui.find("Saved 1 file clue. No card was marked complete.")
    assert peer("status",sender)["message_outcome"]=="received"
    button("Close folder review");button("Home");ui.find("0 Coins")
    ui.launch_clean_qa();ui.find("Fresh Cedar");panel();ui.scroll_find("PAIRED ·",exact=False)
    publish(2);button("Refresh paired connection",scroll=True);button("Open paired folder list",scroll=True)
    ui.find("Review before saving");ui.find("1 transferred filenames",exact=False);ui.capture("native-persistent-pair-after-cold-restart")
    button("Discard folder review");assert peer("status",sender)["message_outcome"]=="received"
    button("Close folder review");button("Home");panel();ui.scroll_find("PAIRED ·",exact=False);publish(3,True)
    button("Refresh paired connection",scroll=True);button("Open paired folder list",scroll=True)
    ui.scroll_find("The list could not be opened safely.",exact=False)
    assert peer("status",sender)["message_outcome"]=="received"
    publish(4);button("Refresh paired connection",scroll=True);ui.scroll_find("One encrypted list is waiting")
    button("Close folder review");button("Home");sign_out()
    credentials(EXISTING,"fixturepass123");ui.find("Returning River")
    button("Settings");button("Your data & privacy",scroll=True);button("Privacy checkup",scroll=True);button("Manage paired connection",scroll=True)
    ui.scroll_find("No active pairing.");assert peer("status",sender)["message_outcome"]=="pending"
    button("Your data");button("Settings");ui.find("Profile & Settings");button("Done");ui.find("Returning River");sign_out()
    credentials("fresh@example.invalid","fixturepass123");ui.find("Fresh Cedar");panel();ui.scroll_find("One encrypted list is waiting")
    # Revoke from the independent exact sender while the recipient's view is stale.
    assert peer("revoke",{"pair_id":invite["pair"]})["status"]=="revoked"
    button("Open paired folder list",scroll=True);ui.scroll_find("That exact list is not available.",exact=False)
    button("Forget old local connection",scroll=True);button("Confirm forget old connection",scroll=True);ui.scroll_find("Old local connection removed.")
    ui.capture("native-persistent-pair-revoked")
    button("Close folder review");button("Home");ui.find("0 Coins")
    print("PASS: installed Android independent AES-256-GCM paired sender, exact approval, Keystore cold restart, two lists, tamper and foreign-owner refusal, revoke and explicit local removal.",flush=True)
    if existing:
        # The all-phase compatibility path shares this account with later
        # journeys; destructive QA is exclusive to the dedicated phase.
        sign_out();ui.launch_clean_qa();ui.find("Sign in");return
    # Create a second real connection and leave a pending encrypted list.
    # Incorrect password must preserve both the live server pair and the
    # durable local key; only confirmed deletion invokes native retirement.
    invite=new_invite();scope=str(uuid.uuid4());sender={"pair_id":invite["pair"],"device_id":invite["device"],"proof":invite["proof"]}
    initial=peer("list");assert initial["status"]=="none"
    assert peer("invite",{**sender,"scope_id":scope,"generation":initial["generation"],"invite_hash":invite["inviteHash"]})["status"]=="invited"
    panel();button("Enter computer invitation",scroll=True)
    fill_exact("Private pairing invitation",invite["code"]);button("Request paired connection",scroll=True)
    ui.scroll_find("Waiting for the computer to explicitly approve this device.")
    request=peer("status",sender);assert request["phase"]=="requested"
    assert peer("approve",{**sender,"receiver_id":request["receiver_id"]})["phase"]=="active"
    button("Refresh paired connection",scroll=True);ui.scroll_find("PAIRED ·",exact=False)
    publish(1);button("Refresh paired connection",scroll=True);ui.scroll_find("One encrypted list is waiting")
    button("Close folder review");button("Home")
    def deletion_review():
        button("Settings");button("Your data & privacy",scroll=True);button("Review account deletion",scroll=True)
        ui.scroll_find("Delete account")
    def confirm_password(value):
        fill("Account password for deletion",value,clear=True,verify_focus=True)
        fill_exact("Type DELETE to confirm","DELETE")
        button("Permanently delete account",scroll=True)
    deletion_review();confirm_password("wrong-password")
    ui.scroll_find("Password or account confirmation failed. No device data was removed.")
    assert peer("status",sender)["message_outcome"]=="pending"
    button("Cancel account deletion",scroll=True);button("Settings");ui.find("Profile & Settings");button("Done")
    ui.launch_clean_qa();ui.find("Fresh Cedar");panel()
    ui.scroll_find("One encrypted list is waiting")
    button("Open paired folder list",scroll=True);ui.find("Review before saving")
    button("Discard folder review");assert peer("status",sender)["message_outcome"]=="received"
    button("Close folder review");button("Home");panel();publish(2);button("Refresh paired connection",scroll=True)
    ui.scroll_find("One encrypted list is waiting");button("Close folder review");button("Home")
    deletion_review()
    # Secure input exposes only masked length. The fixture independently
    # rechecks the exact fictional password and returns an owner receipt.
    confirm_password("fixturepass123")
    ui.find("Sign in",timeout=90)
    ui.scroll_find("Account deleted. Its saved data on this device was removed.",exact=False)
    ui.capture("native-persistent-pair-confirmed-account-deletion")
    from urllib.error import HTTPError
    try:peer("list")
    except HTTPError as error:assert error.code==401
    else:raise AssertionError("Deleted account's independent session still had access")
    ui.launch_clean_qa();ui.find("Sign in")
    credentials("fresh@example.invalid","fixturepass123");ui.find("Invalid login credentials",timeout=90)
    credentials(EXISTING,"fixturepass123");ui.find("Returning River");button("Settings");button("Your data & privacy",scroll=True)
    button("Privacy checkup",scroll=True);button("Manage paired connection",scroll=True);ui.scroll_find("No active pairing.")
    ui.capture("native-persistent-pair-deleted-other-owner")
    button("Your data");button("Settings");button("Done");ui.find("Returning River");sign_out()
    print("PASS: installed paired-device password refusal preserved exact key/list after cold restart; confirmed disposable account deletion removed local data, rejected old sessions and preserved independent owner.",flush=True)


def verify_native_clock_alignment(stage):
    if os.environ.get("LIFEQUEST_QA_NATIVE_CLOCK_ANCHOR")!="1":
        if native_clock_offset():raise AssertionError("A native fixture offset requires the isolated emulator preflight")
        return
    before=native_epoch();device=int(ui.adb("shell","date","+%s").decode().strip());after=native_epoch()
    if not before-3<=device<=after+3:
        raise AssertionError(f"Installed device clock lost alignment with the isolated fixture at {stage}")
    print(f"Verified ticking emulator/fixture clock at {stage}: {datetime.fromtimestamp(device,timezone.utc).isoformat()}",flush=True)


def setup_native():
    ui.adb("install", "-r", sys.argv[1])
    cleared=ui.adb("shell", "pm", "clear", ui.PACKAGE).decode(errors="replace")
    assert "Success" in cleared, "Could not clear the isolated signed-in QA app: "+cleared
    ui.adb("reverse", "tcp:18765", "tcp:18765")
    ui.launch_clean_qa()
    ui.find("Sign in")
    verify_native_clock_alignment("startup")


def submit_fresh_signup():
    # Exact 69e9e28 hosted artifact: the isolated known email arrived with a
    # same-length but incorrect password. Preserve that refusal in evidence,
    # permit one fresh focused entry only for this known-correct signup, and
    # still require real signup and onboarding (never inject an account).
    credentials("fresh@example.invalid", "fixturepass123")
    outcome=ui.wait_either(["What X should call you","Invalid login credentials"])
    if outcome=="Invalid login credentials":
        ui.capture("fresh-signup-first-credential-refusal")
        credentials("fresh@example.invalid", "fixturepass123")
        ui.find("What X should call you")


ONBOARDING_CONNECT_REFUSAL="Error: fetch failed: java.net.ConnectException: Failed to connect to /127.0.0.1:18765"


def restore_missing_fixture_reverse():
    # Only repair the isolated fixture listener; reject unrelated failures.
    foreground=ui.foreground_package(ui.adb("shell","dumpsys","window").decode(errors="replace"))
    assert foreground==ui.PACKAGE,"QA app is not the foreground window"
    mapping=f"tcp:{PORT}"
    listed=ui.adb("reverse","--list").decode(errors="replace").splitlines()
    assert not any(mapping in line.split()[1:] for line in listed),"Reverse still exists; connection refusal is not a verified lost-listener case"
    with urlopen(f"http://127.0.0.1:{PORT}/health",timeout=5) as response:
        assert json.load(response)=={"fixture":True},"Fictional QA fixture unhealthy"
    ui.adb("reverse",mapping,mapping)
    listing=ui.adb("reverse","--list").decode(errors="replace").splitlines()
    assert any(line.split()[-2:]==[mapping,mapping] for line in listing),"Could not restore exact loopback listener"


def confirm_native_single_task_receipt(owner_name,title,day,clock=None,minutes=None):
    # b50bbb3 exact artifacts showed the existing frozen task-save recovery,
    # not a confirmed missing or duplicate task. Only an independently absent
    # fictional reverse listener permits retry of the same exact receipt.
    result=ui.wait_either(["Check task save",owner_name],timeout=90)
    if result==owner_name:return
    ui.scroll_find(title)
    ui.scroll_find(datetime.fromisoformat(day).strftime("%-d %b %Y")+" · UTC")
    ui.scroll_find("One-off · "+(clock or "Any time")+" · "+("No length" if minutes is None else str(minutes)+" min"))
    ui.scroll_find("The save was not confirmed. Retry this exact task; it will not be added twice.")
    ui.capture("native-single-task-unconfirmed-transport")
    restore_missing_fixture_reverse()
    button("Retry same task",scroll=True)
    ui.find(owner_name,timeout=90)
    print("PASS: restored only absent fixture listener and retried the exact single-task receipt once.",flush=True)


def confirm_native_mixed_task_receipt(expected_day):
    # Prior 75c8b01 learning artifact showed a retained task review and lost
    # fixture listener after submission. The add may have reached the server.
    # Never send a new batch or retry on a healthy listener / unknown UI.
    try:
        ui.scroll_find("Saved 1 task",exact=False)
        return
    except AssertionError:
        ui.capture("native-mixed-task-unconfirmed-transport")
    restore_missing_fixture_reverse()
    # The original receipt could already have arrived after transport recovered.
    # A retry is allowed only for the actual exact, durable frozen review.
    try:
        ui.scroll_find("Saved 1 task",exact=False)
        return
    except AssertionError:
        button("Go to task review")
        ui.scroll_find("This exact review is saved on this device. Retry safely without creating another copy.")
        ui.scroll_find("Could not confirm the save. Check Agenda or retry this exact review; it won’t create duplicate tasks.")
        assert ui.scroll_find("Task 1 title").get("text")=="Cedar mixed review"
        assert ui.scroll_find("Task 1 date").get("text")==expected_day
        ui.capture("native-mixed-task-exact-retry")
        button("Retry same review",scroll=True)
        ui.scroll_find("Saved 1 task",exact=False)
        print("PASS: restored only the absent isolated fixture listener and retried original exact mixed task once.",flush=True)


def finish_fresh_onboarding():
    # Real 4ba18ea failure showed explicit connection refusal and missing
    # reverse listener after an adb transport interruption. Repair only that
    # isolated transport, never an app/server rejection or unknown outcome.
    button("Start",scroll=True)
    outcome=ui.wait_either(["Fresh Cedar",ONBOARDING_CONNECT_REFUSAL])
    if outcome=="Fresh Cedar":return
    ui.capture("fresh-onboarding-transport-refusal")
    restore_missing_fixture_reverse()
    ui.find(ONBOARDING_CONNECT_REFUSAL)
    print("Confirmed missing isolated adb reverse listener; restored it and retrying the explicit refused onboarding action once",flush=True)
    button("Start",scroll=True)
    ui.find("Fresh Cedar")


def fresh_cedar():
    # The evidence phase uses a genuinely new fictional owner and the same
    # installed signup/onboarding UI as the account phase, not injected data.
    button("Create an account")
    submit_fresh_signup()
    fill("What X should call you", "Fresh Cedar", clear=True)
    button("Next")
    button("Next")
    ui.find("No — Tasks only for now")
    button("No — Tasks only for now")
    button("Next")
    # The ordinary setup must turn a lower-case local search into an
    # explicitly selected exact-case server zone, without changing the
    # original UTC fixture calendar used by the rest of this scenario.
    fill_exact("LifeQuest time zone", "utc")
    button("Choose time zone UTC",scroll=True)
    ui.scroll_find("LifeQuest time zone")
    assert ui.editable_input("LifeQuest time zone").get("text")=="UTC"
    ui.capture("native-first-setup-timezone-choice")
    ui.scroll_find("Keep reminders off")
    button("Quiet hours (optional)",scroll=True)
    ui.scroll_find("Setup quiet hours start")
    button("Quiet hours (optional)",scroll=True)
    ui.find("Start")
    ui.capture("fresh-onboarding")
    finish_fresh_onboarding()
    absent("PRAYERS")
    ui.find("Make first plan");ui.find("First promise");ui.find("Not now");ui.capture("home-first-plan-choices")
    button("Not now")
    absent("River private task")
    # Dismissing first-plan choices may leave Home's scroll position below
    # Today. c49a7bb evidence captured the exact empty label with clipped
    # bounds [83,150][284,56]; scroll it into view rather than loosening the
    # visibility assertion or accepting an offscreen hierarchy node.
    ui.scroll_find("No tasks today");ui.capture("home-compact-empty")


def confirm_native_estimate_edit(title,day,minutes):
    # e3e73402 actual account artifact exposed an unconfirmed exact edit,
    # not the normal plan result. Retry ONLY the original reviewed receipt
    # if an independently verified isolated reverse listener is absent.
    refusal="The edit was not confirmed. Retry this exact review; it cannot save twice."
    try: outcome=ui.wait_either([refusal,"Back to tasks"],timeout=30)
    except AssertionError: outcome=ui.wait_scrolled_either([refusal,"Back to tasks"],max_swipes=6)
    if outcome=="Back to tasks":return
    ui.find("Recover task edit");ui.scroll_find("Exact saved review")
    ui.scroll_find(title+" · "+datetime.fromisoformat(day).strftime("%-d %b %Y")+" · Any time · "+str(minutes)+" min · Effort 1 · Not important")
    ui.scroll_find("The edit was not confirmed. Retry this exact review; it cannot save twice.")
    ui.capture("native-agenda-estimate-unconfirmed-transport")
    restore_missing_fixture_reverse()
    button("Check or retry exact edit",scroll=True)
    try: ui.find("Back to tasks",timeout=90)
    except AssertionError: ui.scroll_find("Back to tasks")
    print("PASS: restored only an absent fixture listener and checked the same exact estimate-edit receipt once.",flush=True)


def native_agenda_estimate_repair():
    # One real saved pending task with no estimate. The planner links to its
    # exact existing reviewed editor, never supplies a time or completes it.
    button("Agenda");checked("River private task",False)
    button("Plan or rest",scroll=True);ui.scroll_find("LOOKING BEYOND THIS GAP");ui.capture("native-free-time-hierarchy")
    button("Rest",scroll=True);ui.scroll_find("Take a break. Your tasks will still be here.");ui.capture("native-free-time-rest")
    button("Plan the rest of today",scroll=True);ui.scroll_find("No estimated minutes")
    assert ui.matching_node(ui.ui_tree(),"Take a break. Your tasks will still be here.",exact=True,checkable=False) is None
    button("Suggest work for 25 minutes",scroll=True)
    button("Review tasks needing details",scroll=True)
    ui.scroll_find("Open · Needs details");ui.scroll_find("Showing 1 of 1 tasks");checked("River private task",False)
    button("Filter & find",scroll=True);ui.scroll_find("Show open tasks")
    assert ui.find("Show open tasks",checkable=True).get("checked")=="true"
    button("Filter by effort and time",scroll=True);ui.scroll_find("Filter needs details")
    assert ui.find("Filter needs details",checkable=True).get("checked")=="true"
    button("Filter & find",scroll=True)
    ui.capture("native-agenda-needs-details-filter");button("Clear task filters",scroll=True)
    button("Plan or rest",scroll=True);button("Plan the rest of today",scroll=True)
    ui.scroll_find("No estimated minutes")
    ui.scroll_find("Review missing details for River private task")
    ui.capture("native-agenda-missing-estimate")
    button("Review missing details for River private task",scroll=True)
    assert ui.editable_input("Task title").get("text")=="River private task"
    assert ui.editable_input("Work time in minutes").get("text") in ("","Optional")
    fill("Work time in minutes","18",clear=True,verify_focus=True)
    button("Close");ui.scroll_find("No estimated minutes")
    button("Review missing details for River private task",scroll=True)
    assert ui.editable_input("Work time in minutes").get("text") in ("","Optional")
    fill("Work time in minutes","18",clear=True,verify_focus=True)
    assert ui.editable_input("Work time in minutes").get("text")=="18"
    review_day=ui.editable_input("Task date").get("text")
    assert datetime.fromisoformat(review_day).date().isoformat()==review_day
    button("Save reviewed changes",scroll=True)
    confirm_native_estimate_edit("River private task",review_day,18)
    current_clock=native_now()
    remaining_minutes=1440-current_clock.hour*60-current_clock.minute
    # Rest-of-day suggestions include a five-minute start buffer. The ece
    # native case ran at 23:54: a repaired 18-minute task cannot fit anymore.
    # Verify the explicit unscheduled state, not a fictitious suggestion.
    if remaining_minutes<23:
        ui.scroll_find("Doesn’t fit today");ui.scroll_find("River private task")
        assert ui.matching_node(ui.ui_tree(),"No estimated minutes",exact=True,checkable=False) is None
    else:
        ui.scroll_find("· Suggestion",exact=False)
    ui.capture("native-agenda-repaired-estimate")
    button("Back to tasks",scroll=True);checked("River private task",False)
    button("← Home");ui.find("0 Coins")
    ui.launch_clean_qa();ui.find("Returning River")
    button("Agenda");checked("River private task",False)
    # Exact persisted length is visible on reopening the same canonical row.
    button("Actions for River private task",scroll=True)
    button("Edit River private task",scroll=True)
    assert ui.editable_input("Work time in minutes").get("text")=="18"
    assert ui.editable_input("Schedule time").get("text") in ("","HH:MM or leave blank")
    button("Close");button("← Home");ui.find("0 Coins")
    print("PASS: real native planner repair, cancel, exact estimate and cold non-rewarding readback.",flush=True)


def native_peer_privacy_revoke():
    """Real installed native revoke of a fictional browser pairing. Native
    persistent crypto is not implemented here; this is owner-only management."""
    import uuid,hashlib,base64
    def call(path,body=None,token=None):
        headers={"apikey":KEY,"Content-Type":"application/json"}
        if token:headers["Authorization"]="Bearer "+token
        request=Request(f"http://127.0.0.1:{PORT}"+path,json.dumps(body).encode() if body is not None else None,headers)
        with urlopen(request,timeout=5) as response:return json.load(response)
    session=call("/auth/v1/token?grant_type=password",{"email":EXISTING,"password":"fixturepass123"})
    owner=session["user"]["id"];token=session["access_token"]
    def peer(op,req=None):return call("/rest/v1/rpc/lifequest_folder_peer",{"expected_owner":owner,"operation":op,"request":req or {}},token)
    initial=peer("list");assert initial["status"]=="none"
    pair,scope,sender_id,receiver_id,mid=(str(uuid.uuid4()) for _ in range(5))
    sender={"pair_id":pair,"device_id":sender_id,"proof":"a"*64}
    receiver={"pair_id":pair,"device_id":receiver_id,"proof":"b"*64}
    join_proof="c"*64
    assert peer("invite",{**sender,"scope_id":scope,"generation":initial["generation"],"invite_hash":hashlib.sha256(join_proof.encode()).hexdigest()})["status"]=="invited"
    assert peer("join",{**receiver,"join_proof":join_proof})["status"]=="requested"
    assert peer("approve",{**sender,"receiver_id":receiver_id})["phase"]=="active"
    assert peer("publish",{**sender,"scope_id":scope,"sequence":1,"message_id":mid,"sealed":base64.b64encode(bytes([7])*50).decode()})["status"]=="published"
    button("Settings");button("Your data & privacy",scroll=True);ui.find("Your data")
    button("Privacy checkup",scroll=True);button("Manage paired connection",scroll=True);ui.scroll_find("Connection "+pair[-8:]+" · paired")
    ui.capture("native-paired-browser-management")
    button("Revoke paired connection",scroll=True);button("Keep paired connection",scroll=True)
    assert peer("status",sender)["message_outcome"]=="pending"
    button("Revoke paired connection",scroll=True);button("Confirm revoke paired connection",scroll=True)
    ui.scroll_find("Pairing revoked. Its pending encrypted list was erased.")
    assert peer("list")["status"]=="none"
    assert peer("receive",{**receiver,"sequence":1,"message_id":mid})["status"]=="unavailable"
    ui.capture("native-paired-browser-revoked")
    button("Your data");button("Settings");ui.find("Profile & Settings");button("Done");ui.find("Returning River")
    print("PASS: installed Android privacy explicitly revokes exact fictional paired browser and queued ciphertext; cancel preserves it.",flush=True)


def account_phase():
    credentials("returning@example.invalid", "incorrect123")
    ui.find("Invalid login credentials")
    credentials("returning@example.invalid", "fixturepass123")
    ui.find("Returning River")
    ui.find("River private task", exact=False)
    ui.capture("returning-first-sign-in")
    # Same installed account and real Home refresh; transport failure affects
    # only the fictional user_state read. Keep the original Planner tests.
    def progression_fault(enabled):
        req=Request(f"http://127.0.0.1:{PORT}/qa/progression-read-fault",json.dumps({"email":EXISTING,"enabled":enabled}).encode(),{"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(req,timeout=5) as response:assert json.load(response)=={"enabled":enabled}
    ui.find("0 Coins")
    try:
        progression_fault(True);button("Refresh")
        ui.find("Progression unavailable. Refresh to check your saved balance.")
        ui.find("— Coins");ui.find("— XP");ui.find("Lv.—")
        ui.find("River private task",exact=False)
        ui.capture("native-progression-outage")
        assert ui.matching_node(ui.ui_tree(),"0 Coins",exact=True,checkable=False) is None,"Unverified balance must not look like zero"
        button("Open player profile");ui.scroll_find("Waiting for verified saved progression. No level or balance is assumed.")
        button("Home");ui.find("— Coins")
    finally:progression_fault(False)
    button("Refresh");ui.find("0 Coins");ui.find("0 XP");ui.find("Lv.1");ui.capture("native-progression-recovered")
    print("PASS: installed progression outage and real refresh recovery; no false zero, planner preserved.",flush=True)
    button("Chat with X",scroll=True);fill_chat_command("Wrap up my day",dismiss_fallback=False);button("Send message")
    ui.find("Evening wrap-up")
    ui.find("How are you feeling now?");ui.find("Energy low");ui.capture("native-evening-reflection-first")
    button("Open tomorrow’s saved Agenda",scroll=True)
    tomorrow_label=(native_now().date()+timedelta(days=1)).strftime("%-d %b %Y")
    ui.scroll_find("Agenda for "+tomorrow_label);ui.capture("native-evening-tomorrow-timeline")
    button("← Chat");ui.find("Evening wrap-up");button("Review unfinished tasks",scroll=True)
    button("Review tomorrow: River private task · Any time · item 1",scroll=True)
    assert ui.editable_input("Task title").get("text")=="River private task"
    assert ui.editable_input("Task date").get("text")== (native_now().date()+timedelta(days=1)).isoformat()
    assert ui.editable_input("Schedule time").get("text") in ("","HH:MM or leave blank")
    ui.capture("native-evening-carryover-preview");button("Close")
    button("Close check-in");button("Home");ui.find("River private task",exact=False)
    ui.launch_clean_qa()
    ui.find("Returning River")
    ui.find("River private task", exact=False)
    native_agenda_estimate_repair()
    profile_settings_peer()
    native_peer_privacy_revoke()
    sign_out()
    fresh_cedar()
    # Home's primary destinations and X remain visible without a swipe.
    for label in ("Agenda", "Chat with X", "X's room", "Add task", "Poke X"):
        assert ui.visible_bounds(ui.find(label)), f"Missing visible Home destination: {label}"
    ui.capture("focused-home-dock")
    # Installed ordinary Settings uses the same local city chooser, but
    # selecting a proposed zone never writes/calls the timezone apply RPC.
    button("Settings");button("Prayer and calendar settings",scroll=True);button("Review timezone change",scroll=True)
    ui.find("Time zone review");fill_exact("Proposed timezone","Faisalabad")
    button("Choose time zone Asia/Karachi",scroll=True);ui.scroll_find("Proposed timezone")
    assert ui.editable_input("Proposed timezone").get("text")=="Asia/Karachi"
    ui.scroll_find("Review timezone impact");ui.capture("native-timezone-proposed-city")
    button("Settings");button("Prayer and calendar settings",scroll=True);ui.scroll_find("Saved time zone: UTC",exact=False)
    button("Close settings");ui.find("Fresh Cedar")
    button("Help",scroll=True);ui.find("LIFEQUEST GUIDE")
    fill_exact("Find a LifeQuest feature","medicine")
    ui.find("1 matching feature")
    ui.capture("native-guide-feature-search")
    button("Health reminders",scroll=True);ui.find("Medication & supplements")
    button("Home");ui.find("Fresh Cedar");ui.find("Add task")
    button("Help",scroll=True);ui.find("LIFEQUEST GUIDE")
    assert ui.editable_input("Find a LifeQuest feature").get("text","") in ("","Find a feature…")
    fill_exact("Find a LifeQuest feature","phone alerts")
    button("X reminders & quiet hours",scroll=True)
    ui.find("X reminders");ui.scroll_find("Phone alerts",exact=False)
    ui.capture("native-guide-direct-reminder-settings")
    button("Close settings");ui.find("LIFEQUEST GUIDE")
    assert ui.editable_input("Find a LifeQuest feature").get("text","")=="phone alerts"
    fill_exact("Find a LifeQuest feature","written memories")
    button("Written memories",scroll=True);ui.find("0 written memories")
    ui.capture("native-guide-direct-written-memory")
    button("Help");ui.find("LIFEQUEST GUIDE")
    button("Home");ui.find("Fresh Cedar");ui.find("Add task")
    print("PASS: installed Home exposes the primary dock, grouped Help, exact reminder settings and private written memories without losing navigation.",flush=True)
    button("Add task")
    # The ordinary editor should expose its title, date and quick-time control
    # before the keyboard opens. Capture the real installed form, not a fixture.
    ui.find("New task")
    ui.editable_input("Task title")
    tree=ui.ui_tree()
    title_node=ui.matching_editable_input(tree,"Task title")
    date_node=ui.matching_editable_input(tree,"Task date")
    assert title_node is not None and date_node is not None,"Default task form must show title and date together"
    quick_node=ui.find("+2 min")
    quick_bounds=ui.visible_bounds(quick_node)
    assert quick_bounds and quick_bounds[3]>quick_bounds[1],"Quick time must have a visible touch target"
    ui.capture("native-focused-new-task")
    fill("Task title", "Cedar private task")
    button("Add task",scroll=True)
    ui.find("Cedar private task", exact=False)
    ui.scroll_find("First on your list",exact=False);ui.capture("home-first-pending-priority")
    button("Agenda")
    ui.touch(checked("Cedar private task", False))
    checked("Cedar private task", True)
    ui.capture("fresh-completed-task")
    button("← Home");ui.scroll_find("No pending tasks");ui.capture("home-no-pending-done")
    button("Agenda")
    button("Add task")
    fill("Task title", "Cedar future clock")
    button("Tomorrow",scroll=True)
    fill("Schedule time","09:30",clear=True)
    fill("Work time in minutes","25",clear=True)
    ui.capture("future-task-editor")
    button("Add task",scroll=True)
    button("Coming up")
    ui.scroll_find("Cedar future clock",exact=False)
    ui.scroll_find("09:30",exact=False)
    ui.capture("future-task-saved")
    button("Add task")
    fill("Task title","Cedar reviewed overlap")
    button("Tomorrow",scroll=True)
    fill("Schedule time","09:35",clear=True)
    fill("Work time in minutes","10",clear=True)
    button("Add task",scroll=True)
    ui.find("Agenda time overlap")
    ui.capture("future-task-overlap-review")
    button("Keep overlapping time",scroll=True)
    ui.scroll_find("Cedar reviewed overlap")
    ui.capture("future-task-overlap-confirmed")
    button("Add task")
    fill("Task title","Cedar later clock")
    fill("Task date",(native_now().date()+timedelta(days=8)).isoformat(),clear=True)
    fill("Schedule time","11:15",clear=True)
    button("Add task",scroll=True)
    button("See later dates",scroll=True)
    ui.scroll_find("Cedar later clock")
    ui.scroll_find("11:15",exact=False)
    ui.capture("later-task-saved")
    button("Review task Cedar later clock",scroll=True)
    fill("Task title","Cedar later revised",clear=True)
    exact_later_date=native_now().date()+timedelta(days=10)
    fill("Task date",exact_later_date.isoformat(),clear=True)
    fill("Schedule time","11:45",clear=True)
    ui.capture("later-task-reviewed-edit")
    button("Save reviewed changes",scroll=True)
    ui.scroll_find("Cedar later revised")
    ui.scroll_find("11:45",exact=False)
    ui.capture("later-task-moved")
    button("Agenda")
    ui.launch_clean_qa()
    ui.find("Fresh Cedar")
    ui.find("0 Coins")
    button("Agenda")
    checked("Cedar private task", True)
    button("Coming up")
    ui.scroll_find("Cedar future clock",exact=False)
    ui.scroll_find("09:30",exact=False)
    ui.capture("future-task-restart")
    button("See later dates",scroll=True)
    ui.scroll_find("Cedar later revised")
    ui.scroll_find("11:45",exact=False)
    ui.capture("later-task-edit-restart")
    button("Agenda")
    button("← Home")
    button("Chat with X",scroll=True)
    fill("Message X","Show my tasks on "+exact_later_date.strftime("%b %d, %Y"),clear=True)
    button("Send message")
    ui.find("Selected date")
    ui.find("Only tasks saved for this exact date. This is not your full schedule.")
    # Date and profile zone are now separate, visible nodes inside the calendar navigator.
    ui.find(str(exact_later_date.day)+" "+exact_later_date.strftime("%b %Y"))
    ui.find("UTC")
    ui.scroll_find("Cedar later revised");ui.scroll_find("11:45",exact=False)
    ui.capture("native-later-exact-chat-date")
    button("Saved plan",scroll=True)
    ui.find("Saved plan")
    ui.scroll_find("Study & deadlines")
    ui.scroll_find("No saved active-card study or deadlines on this date.")
    ui.scroll_find("Protected time")
    ui.scroll_find("No saved personal windows for this date.")
    ui.scroll_find("Cedar later revised")
    ui.scroll_find("Routine plans");ui.scroll_find("No verified routine starts on this date.")
    ui.capture("native-later-combined-date")
    button("Add task on selected date",scroll=True)
    assert ui.editable_input("Task date").get("text")==exact_later_date.isoformat()
    ui.capture("native-later-date-task-prefill");button("Close")
    ui.scroll_find("Cedar later revised")

    button("Chat");button("Home")
    sign_out()
    credentials("returning@example.invalid", "fixturepass123")
    ui.find("Returning River")
    ui.find("River private task", exact=False)
    ui.find("0 Coins")
    absent("Cedar private task")
    ui.capture("different-account-isolated")
    sign_out()
    credentials("fresh@example.invalid", "fixturepass123")
    ui.find("Fresh Cedar")
    ui.find("0 Coins")
    button("Agenda")
    ui.touch(checked("Cedar private task", True))
    checked("Cedar private task", False)
    button("← Home")
    ui.find("0 Coins")
    offline_agenda()
    sign_out()
    ui.launch_clean_qa()
    ui.find("Sign in")
    ui.capture("signed-out-after-restart")
    print("PASS: account phase, actual sign-in/signup, Settings, onboarding, account isolation, offline recovery and logout", flush=True)


def native_teaching_preparation():
    # Explicit local preparation example, no student, alarm or reward writes.
    ui.find("Fresh Cedar")
    button("Agenda");button("Study");button("Open project cards",scroll=True)
    button("New card");button("Project",scroll=True);fill("Card name","Cedar teaching preparation",clear=True);button("Save card",scroll=True)
    ui.scroll_find("Cedar teaching preparation");ui.study_card_section("Plan")
    button("Build learning path",scroll=True);button("Add several learning steps",scroll=True)
    fill("Learning roadmap text","Milestone: My own plan",clear=True);button("Teaching preparation examples",scroll=True)
    button("Student test preparation",scroll=True);ui.scroll_find("Replace your unsaved roadmap text?")
    button("Keep my draft",scroll=True);assert ui.editable_input("Learning roadmap text").get("text")=="Milestone: My own plan"
    button("Student test preparation",scroll=True);button("Use example instead",scroll=True)
    ui.scroll_find("Student test preparation example loaded. Edit it for your class.")
    button("Review learning steps",scroll=True);ui.scroll_find("Review learning roadmap")
    ui.scroll_find("Include Prepare final test copies");checked("Include Prepare final test copies",True);button("Include Prepare final test copies",scroll=True)
    checked("Include Prepare final test copies",False);button("Require each selected step in order",scroll=True)
    ui.scroll_find("3 selected · no tasks or reminders yet");ui.capture("native-teaching-prep-reviewed")
    button("Save selected learning steps",scroll=True);ui.scroll_find("Learning roadmap saved. No tasks or rewards were added.")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Agenda");button("Study");button("Open project cards",scroll=True)
    button("Open card: Cedar teaching preparation",scroll=True);ui.study_card_section("Plan");button("Open learning path",scroll=True)
    ui.scroll_find("Ready now (1)");ui.scroll_find("Waiting (2)");ui.scroll_find("Check marks and answer key");ui.capture("native-teaching-prep-restored")
    button("Home");ui.find("0 Coins");button("Chat with X",scroll=True)
    fill_chat_command("Plan lesson notes preparation for project Cedar teaching preparation");button("Send message")
    ui.scroll_find("Teaching preparation from X");button("Review learning steps",scroll=True);ui.scroll_find("Review learning roadmap")
    # Actual fbfce514 artifact 18176893845 shows the selected checkbox's
    # content-desc is "Include Draft notes and examples", not bare title.
    ui.scroll_find("Include Draft notes and examples");checked("Include Draft notes and examples",True)
    ui.scroll_find("4 selected · no tasks or reminders yet")
    ui.capture("native-teaching-notes-selected")
    button("Edit reviewed step: Draft notes and examples",scroll=True);ui.scroll_find("Edit this step")
    assert ui.editable_input("Reviewed step name").get("text")=="Draft notes and examples"
    fill_exact("Reviewed step name","Draft lesson examples");fill_exact("Reviewed step minutes","35")
    button("Apply step edit",scroll=True);ui.scroll_find("Include Draft lesson examples");checked("Include Draft lesson examples",True)
    ui.scroll_find("4 selected · no tasks or reminders yet");ui.capture("native-teaching-notes-edited")
    button("Cancel learning roadmap",scroll=True);ui.scroll_find("Roadmap closed. Nothing was saved.")
    button("Chat");button("Home");ui.find("0 Coins")
    print("PASS: installed reviewed teaching examples, explicit draft replacement, chosen prerequisite chain, cold restore and exact X note preparation cancellation.",flush=True)


def native_password_recovery_request():
    # Native opens an email request only; the configured web callback handles
    # the isolated password change. This fixture never sends real email.
    ui.find("Sign in")
    button("Forgot password?",scroll=True);ui.scroll_find("Reset your password")
    fill("Email","unknown-recovery@example.invalid",clear=True);button("Send recovery link",scroll=True)
    ui.scroll_find("If an account exists for that email, check your inbox for a recovery link. Open it in your browser.")
    ui.capture("native-password-recovery-request")
    button("Back to sign in",scroll=True);ui.find("Sign in")
    print("PASS: installed explicit fictional recovery email request and return to signed-out form, no account sign-in.",flush=True)


def chat_tools_phase(existing=False):
    # c7c16c7 ran beyond the exact account 35-minute limit during the
    # final history opt-out, after offline and quick actions passed.
    # Preserve every assertion on a real fresh isolated account.
    if existing:
        credentials("fresh@example.invalid","fixturepass123");ui.find("Fresh Cedar")
    else:
        fresh_cedar()
    quick_chat_tools()
    native_teaching_preparation()
    sign_out()
    native_password_recovery_request()
    ui.launch_clean_qa();ui.find("Sign in")
    ui.capture("chat-tools-signed-out-after-restart")
    print("PASS: chat tools phase, exact planner review, private listening, local history and cold opt-out/logout",flush=True)


def delayed_study_entry():
    button("Chat with X",scroll=True)
    fill("Message X","I missed three days",clear=True);button("Send message")
    ui.scroll_find("A small fresh start");ui.scroll_find("Review one missed study session")
    ui.capture("gentle-return-choice");button("Not now",scroll=True)
    # Actual installed artifact confirms the complete user-facing response,
    # not a standalone sentence. Require the exact text and closed choice.
    ui.scroll_find("Alright. You can take your time. Nothing changed.")
    assert ui.matching_node(ui.ui_tree(),"Review one missed study session",exact=True,checkable=False) is None
    ui.capture("gentle-return-dismissed")
    fill("Message X","I am late leaving class",clear=True);button("Send message")
    ui.scroll_find("Review delayed study");ui.scroll_find("Which block needs to move?")
    assert ui.editable_input("Free window start").get("text","") in ("","17:00")
    assert ui.editable_input("Free window end").get("text","") in ("","19:00")
    ui.capture("delay-review-no-guessed-time");button("Keep my plan as it is",scroll=True)
    ui.scroll_find("Nothing changed.");button("← Home");ui.find("Fresh Cedar")
    button("Chat with X",scroll=True)
    fill_chat_command("Move my delayed study session to tomorrow from 7 am to 10 am");button("Send message")
    ui.scroll_find("Review delayed study");ui.scroll_find("Tomorrow")
    ui.scroll_find("Free window start")
    assert ui.editable_input("Free window start").get("text","")=="07:00"
    ui.scroll_find("Free window end")
    assert ui.editable_input("Free window end").get("text","")=="10:00"
    ui.capture("delay-review-explicit-tomorrow");button("Keep my plan as it is",scroll=True)
    ui.scroll_find("Nothing changed.");button("← Home");ui.find("Fresh Cedar")
    print("PASS: installed late-class handoff asks for explicit time and cancels; explicit tomorrow date and hours also reviewed without scheduling.",flush=True)


def native_free_learning_path():
    # Separate existing fictional owner: no dated study and one saved task
    # with no estimate. Author the actual learning path through the real app.
    credentials(EXISTING,"fixturepass123");ui.find("Returning River");ui.find("0 Coins")
    # Author one ordinary untimed task on the installed app. Both entry
    # points must show the same exact read-only row, not complete it.
    button("Chat with X",scroll=True);fill_chat_command("Add: River worksheet review");button("Send message")
    ui.scroll_find("Task draft");fill("Draft task minutes","10",clear=True);button("Add to Agenda",scroll=True)
    ui.scroll_find("Added “River worksheet review” to today’s Agenda. No reminder set.")
    fill_chat_command("What should I do with 25 minutes?");button("Send message");assert_result_keyboard_closed()
    ui.scroll_find("River worksheet review · 10 min");button("Open saved task",scroll=True)
    ui.scroll_find("Suggested saved entry");node=ui.scroll_find("Open River worksheet review · Task",exact=False)
    assert ui.matching_node(ui.ui_tree(),"Complete task: River worksheet review",exact=True,checkable=True) is None
    ui.capture("native-spare-task-x-exact");button(node.get("content-desc"),scroll=True)
    ui.scroll_find("Review saved task");assert ui.editable_input("Task title").get("text")=="River worksheet review"
    button("Close");button("← Chat");button("Home");button("Agenda")
    button("Plan or rest",scroll=True);button("Suggest work for 25 minutes",scroll=True)
    ui.scroll_find("River worksheet review · about 10 min");button("Open saved task",scroll=True)
    ui.scroll_find("Suggested saved entry");ui.scroll_find("Open River worksheet review · Task",exact=False)
    ui.capture("native-spare-task-agenda-exact");button("← Home");ui.find("0 Coins")
    # Remove this fictional pending task by the ordinary explicit archive
    # flow, so the existing genuine learning checks retain their scope.
    button("Chat with X",scroll=True);fill_chat_command("Archive task River worksheet review");button("Send message")
    ui.scroll_find("Archive this task?");button("Confirm archive task",scroll=True)
    assert_result_keyboard_closed();ui.find("“River worksheet review” was archived.",exact=False)
    button("Home");ui.find("0 Coins")
    print("PASS: installed exact direct free-time task in Chat and Agenda, explicit editor review, no check or rewards.",flush=True)
    button("Cards",scroll=True);button("New card");button("Project",scroll=True)
    fill("Card name","River spare-time learning",clear=True);button("Save card",scroll=True)
    ui.scroll_find("River spare-time learning");button("Home");button("Chat with X",scroll=True)
    fill_chat_command("Add learning steps to River spare-time learning: Lesson: Arrays for 10 min; Practice: Lists for 5 min")
    button("Send message");button("Review learning steps",scroll=True)
    button("Require each selected step in order",scroll=True);ui.scroll_find("Requires Arrays")
    button("Save selected learning steps",scroll=True);ui.scroll_find("Learning roadmap saved. No tasks or rewards were added.")
    button("Chat");fill_chat_command("What can I do in 25 minutes");button("Send message")
    assert_result_keyboard_closed()
    ui.scroll_find("READY LEARNING STEP");ui.scroll_find("Arrays · 10 min")
    ui.capture("native-spare-learning-x");button("Open saved learning step",scroll=True)
    ui.scroll_find("FROM YOUR FREE-TIME REVIEW");ui.scroll_find("Arrays")
    ui.scroll_find("Waiting (1)");ui.capture("native-spare-learning-exact")
    button("Chat");ui.find("Message X");button("Home");ui.find("0 Coins")
    button("Agenda");button("Plan or rest",scroll=True);button("Suggest work for 25 minutes",scroll=True)
    ui.scroll_find("READY LEARNING STEP");ui.scroll_find("Arrays · 10 min");ui.capture("native-spare-learning-agenda")
    button("Open saved learning step",scroll=True);ui.scroll_find("FROM YOUR FREE-TIME REVIEW")
    button("Agenda");button("Plan or rest",scroll=True);button("Suggest work for 25 minutes",scroll=True)
    button("Keep gap free",scroll=True);ui.scroll_find("Take a break. Your tasks will still be here.")
    button("← Home");ui.find("0 Coins")
    # Grow the same actual course beyond the small-list threshold. Search a
    # later page without changing the original prerequisite or checking work.
    button("Chat with X",scroll=True)
    fill_chat_command("Add learning steps to River spare-time learning: Lesson: Variables; Lesson: Types; Lesson: Loops; Lesson: Functions; Lesson: Classes; Lesson: Exceptions; Practice: Last exercise")
    button("Send message");button("Review learning steps",scroll=True);button("Save selected learning steps",scroll=True)
    ui.scroll_find("Learning roadmap saved. No tasks or rewards were added.")
    ui.scroll_find("Showing 1–6 of 8 steps");ui.capture("native-large-learning-first")
    fill_exact("Search learning steps","Last exercise");ui.scroll_find("Showing 1–1 of 1 step")
    ui.scroll_find("Last exercise");assert ui.scroll_find("Complete learning: Last exercise").get("enabled")=="true"
    ui.capture("native-large-learning-search");fill_exact("Search learning steps","Lists")
    button("Waiting steps",scroll=True);ui.scroll_find("Showing 1–1 of 1 step");ui.scroll_find("Lists")
    assert ui.scroll_find("Complete learning: Lists").get("enabled")=="false"
    ui.capture("native-large-learning-waiting");button("Chat");button("Home");ui.find("0 Coins")
    sign_out();ui.find("Sign in")
    print("PASS: installed exact X/Agenda authored learning offer, optional rest, bounded library search and unchanged prerequisite/Coins.",flush=True)


def learning_phase(existing=False):
    # The account matrix exceeded 35 minutes after its recall-card duplicate
    # stage (run 51912663506). These study and project journeys still use
    # real local card authoring and the same isolated signed-in service.
    # A standalone emulator does genuine signup; local all mode reuses the
    # account it just created and preserves the original journey order.
    if existing:
        credentials("fresh@example.invalid","fixturepass123");ui.find("Fresh Cedar")
    else:
        fresh_cedar()
    delayed_study_entry()
    # Standalone study keeps the actual authored exam and focus journey.
    # Local all mode still performs the full original ordered chain on
    # its already-created user, without an extra signup or test shortcut.
    multi_day_study(review_free_study=not existing,study_only=not existing)
    sign_out()
    ui.launch_clean_qa()
    ui.find("Sign in")
    ui.capture("learning-signed-out-after-restart")
    print("PASS: learning phase, authored study/exam and exact focus, logout",flush=True)


def learning_recall_phase():
    # On 1bb6f255 the original enlarged learning phase reached the 45-minute
    # limit after actual missed-recall success. The project and recall cards
    # form one independent end-to-end chain, authored on a fresh owner.
    fresh_cedar()
    learning_roadmap_recall(today_home=True)
    sign_out()
    ui.launch_clean_qa();ui.find("Sign in")
    ui.capture("learning-recall-signed-out-after-restart")
    print("PASS: learning recall phase, exact project roadmap, prerequisite, task, recall and cold logout",flush=True)


def chapter_revision_phase():
    # The last linked revision exam is independently authored and verified.
    # Keep the separate actual River spare-time recommendation after it,
    # including its original sign-out / cold check.
    fresh_cedar()
    named_chapter_revision()
    sign_out()
    native_free_learning_path()
    ui.launch_clean_qa();ui.find("Sign in")
    ui.capture("chapter-revision-signed-out-after-restart")
    print("PASS: chapter revision phase, exact syllabus and recall, spare-time learning, logout",flush=True)


def focused_gift_keepsakes():
    # Real installed navigation, server-owned fifth-step fixture and actual
    # secure sign-in. Separate owner keeps existing fixture tests untouched.
    credentials(GIFT_USER,"fixturepass123");ui.find("Gift Rowan");ui.find("40 Coins")
    button("X's room",scroll=True);ui.find("X’s room")
    ui.find("Mochi in X’s room");ui.capture("gift-owner-study-companion")
    button("Greet Mochi");ui.find("Mochi purrs.")
    button("Cupboard ›");ui.find("X is standing beside the cupboard.")
    ui.find("Mochi in X’s room");ui.capture("gift-owner-study-companion-cupboard")
    button("Greet Mochi");ui.find("Mochi purrs.")
    button("‹ Chair");ui.find("X’s room");ui.find("Mochi in X’s room")
    button("Keepsakes");ui.find("Keepsake shelf")
    button("Inspect First steps");ui.find("First steps");ui.capture("gift-owner-earned-trophy")
    button("Back to shelf");ui.find("Inspect First steps")
    button("Back to room");ui.find("X’s room")
    button("Drawer");ui.find("The drawer")
    assert ui.matching_node(ui.ui_tree(),"Mochi in X’s room",exact=True,checkable=False) is None
    button("Inspect gift keepsakes in the drawer");ui.scroll_find("1/3 pieces")
    button("Read page 1: A small thing",scroll=True);ui.scroll_find("A small thing")
    ui.capture("gift-keepsakes-in-drawer")
    button("Return to pages",scroll=True);button("Back to drawer",scroll=True)
    button("Back to room");ui.find("X’s room")
    ui.find("Daily gift on the shelf");ui.capture("gift-ready-room-shelf")
    button("Daily gift on the shelf");ui.find("Back to room");ui.find("40 Coins · Lv. 5")
    ui.scroll_find("A photo piece is tucked inside today’s gift.")
    ui.capture("gift-ready-post");button("Open keepsakes",scroll=True)
    ui.scroll_find("Things you kept");ui.scroll_find("1/3 pieces");ui.capture("gift-keepsake-before")
    button("← Back to today’s post",scroll=True)
    button("Open gift · 15 Coins",scroll=True)
    ui.scroll_find("Today’s gift is collected.");ui.scroll_find("55 Coins · Lv. 5")
    button("Open keepsakes",scroll=True);ui.scroll_find("2/3 pieces")
    ui.capture("gift-keepsake-earned");button("← Back to today’s post",scroll=True)
    ui.scroll_find("Today’s gift is collected.");ui.capture("gift-collected-post")
    button("View saved gift history",scroll=True);ui.find("Gift history");ui.scroll_find("+15 Coins")
    ui.capture("gift-owner-confirmed-receipt")
    ui.adb("shell","input","keyevent","KEYCODE_BACK");ui.scroll_find("Today’s gift is collected.")
    button("Back to room");ui.find("X’s room")
    assert ui.matching_node(ui.ui_tree(),"Daily gift on the shelf",exact=True,checkable=False) is None
    ui.launch_clean_qa();ui.find("Gift Rowan");ui.find("55 Coins")
    button("X's room",scroll=True);ui.find("Mochi in X’s room");button("‹ Home")
    button("Daily gift",scroll=True);ui.scroll_find("Today’s gift is collected.")
    button("Open keepsakes",scroll=True);ui.scroll_find("2/3 pieces");button("← Back to today’s post",scroll=True)
    button("View saved gift history",scroll=True);ui.scroll_find("+15 Coins");ui.capture("gift-receipt-after-restart");button("Close gift history")
    button("Home");sign_out()
    credentials(EXISTING,"fixturepass123");ui.find("Returning River");ui.find("0 Coins")
    button("Daily gift",scroll=True);button("Open keepsakes",scroll=True);ui.scroll_find("0/3 pieces")
    ui.capture("gift-other-account-isolated");button("← Back to today’s post",scroll=True)
    button("View saved gift history",scroll=True);ui.scroll_find("No saved gift receipts yet.");ui.capture("gift-receipt-other-account-isolated");button("Close gift history")
    button("Home");sign_out()
    print("PASS: installed focused Daily Gift and keepsake entry, exact fifth-step photo reward, restart receipt and different-owner collection isolation.",flush=True)


def focused_plan_checkin():
    # The fixture chooses a legal IANA fixed offset to put the real device at
    # 16:xx. Near the very end of that hour, wait before login rather than
    # weakening the exact 16:00-17:00 production window assertion.
    while native_now().minute>=57:time.sleep(2)
    credentials(PLAN_USER,"fixturepass123");ui.find("Planning Maple");ui.find("0 Coins")
    def result():
        req=Request(f"http://127.0.0.1:{PORT}/qa/passive-result",json.dumps({"email":PLAN_USER}).encode(),
                    {"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(req,timeout=5) as resp:return json.load(resp)
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        state=result()
        if len(state["shown"])==1:break
        time.sleep(.3)
    else:raise AssertionError("Installed C5 did not produce its exact claimed display receipt")
    assert state["claims"]==1 and state["shown"][0]["rule_id"]=="C5_plan_checkin"
    ui.find("A little planning nudge");ui.find("No tasks today");ui.capture("native-plan-nudge-empty-agenda")
    ui.launch_clean_qa();ui.find("Planning Maple");ui.find("0 Coins")
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        restarted=result()
        if restarted["attempts"]>state["attempts"]:break
        time.sleep(.25)
    else:raise AssertionError("Cold restart did not recheck plan claim")
    assert restarted["claims"]==1 and restarted["shown"]==state["shown"]
    ui.capture("native-plan-nudge-restart");sign_out()
    print("PASS: installed C5 on an empty actual Home, exact one-shot claim and cold restart without rewards.",flush=True)


def focused_late_completion_checkin():
    # Actual mark in Agenda, not a pre-seeded cue or injected app state.
    credentials(LATE_USER,"fixturepass123");ui.find("Night Cedar");ui.find("0 Coins")
    def result():
        req=Request(f"http://127.0.0.1:{PORT}/qa/passive-result",json.dumps({"email":LATE_USER}).encode(),
                    {"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(req,timeout=5) as resp:return json.load(resp)
    before=result();assert before=={"attempts":0,"claims":0,"shown":[]}
    button("Agenda")
    ui.touch(checked_scrolled("Night notes",False));checked_scrolled("Night notes",True)
    # Diagnose device/server skew without altering either clock or the eligibility window.
    before_clock=native_epoch();device_epoch=int(ui.adb("shell","date","+%s").decode().strip());after_clock=native_epoch()
    print(f"D6 fictional device/fixture clock delta range: {device_epoch-after_clock:.1f} to {device_epoch-before_clock+1:.1f} seconds",flush=True)
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        state=result()
        if len(state["shown"])==1:break
        time.sleep(.25)
    else:raise AssertionError(f"Installed D6 did not produce an exact late mark receipt: attempts={state['attempts']}, claims={state['claims']}, shown_count={len(state['shown'])}")
    assert state["claims"]==1 and state["shown"][0]["rule_id"]=="D6_late_pattern"
    assert "?" in state["shown"][0]["line_text"]
    ui.find("A late-night check-in");ui.capture("native-late-completion-checkin")
    ui.launch_clean_qa();ui.find("Night Cedar");ui.find("0 Coins")
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        restarted=result()
        if restarted["attempts"]>state["attempts"]:break
        time.sleep(.25)
    else:raise AssertionError("Cold restart did not exercise fresh late claim refusal")
    assert restarted["claims"]==1 and restarted["shown"]==state["shown"]
    ui.capture("native-late-completion-restart");button("Agenda");ui.touch(checked_scrolled("Night notes",True));checked_scrolled("Night notes",False)
    assert result()["shown"]==state["shown"]
    ui.capture("native-late-completion-undo");button("← Home");ui.find("0 Coins");sign_out()
    print("PASS: actual installed late task tap, exact pattern cue, cold restart cross-rule duplicate refusal, undo and no extra rewards.",flush=True)



def focused_quick_completion_checkin():
    # True installed creation and ordinary checkbox actions. The fixture
    # stamps real server time; do not advance clocks to force eligibility.
    credentials(QUICK_USER,"fixturepass123");ui.find("Quick Rowan");ui.find("0 Coins")
    def result():
        req=Request(f"http://127.0.0.1:{PORT}/qa/passive-result",json.dumps({"email":QUICK_USER}).encode(),
                    {"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(req,timeout=5) as resp:return json.load(resp)
    assert result()=={"attempts":0,"claims":0,"shown":[]}
    button("Agenda")
    for idx,title in enumerate(("Read one note","Put notes away")):
        button("Add task",scroll=True);fill("Task title",title);button("Add task",scroll=True)
        ui.touch(checked(title,False));checked(title,True)
        if idx==0:
            assert result()["claims"]==0,"Single quick mark must be silent"
            time.sleep(16)
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        state=result()
        if len(state["shown"])==1:break
        time.sleep(.25)
    else:raise AssertionError(f"Installed D5 exact two quick marks did not resolve: attempts={state['attempts']}, claims={state['claims']}")
    shown=state["shown"][0]
    assert state["claims"]==1 and shown["rule_id"]=="D5_quick_checkmarks"
    assert shown["sequence_id"]==shown["passive_claim_id"] and shown["beat_index"]==0
    assert re.search("quick|checked|earlier",shown["line_text"],re.I)
    ui.find("A little acknowledgment");ui.find("0 Coins");ui.capture("native-quick-checkmark")
    ui.launch_clean_qa();ui.find("Quick Rowan");ui.find("0 Coins")
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        restarted=result()
        if restarted["attempts"]>state["attempts"]:break
        time.sleep(.25)
    else:raise AssertionError("Cold restart did not re-check exact quick mark reservation")
    assert restarted["claims"]==1 and restarted["shown"]==state["shown"]
    absent("A little acknowledgment");ui.capture("native-quick-restart")
    button("Agenda");ui.touch(checked("Put notes away",True));checked("Put notes away",False)
    assert result()["shown"]==state["shown"];ui.find("0 Coins");ui.capture("native-quick-undo")
    button("← Home");sign_out()
    print("PASS: installed D5 actual creation, two rapid marks, exact claim, cold duplicate refusal and undo without reward",flush=True)

def focused_calm_return_checkin():
    # Actual signed-in poke break, two ordinary distinct checkbox actions and
    # real elapsed time. No test clock or injected app state.
    credentials(RETURN_USER,"fixturepass123");ui.find("Returning Hazel");ui.find("0 Coins")
    def result():
        req=Request(f"http://127.0.0.1:{PORT}/qa/passive-result",json.dumps({"email":RETURN_USER}).encode(),
                    {"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(req,timeout=5) as resp:return json.load(resp)
    assert result()=={"attempts":0,"claims":0,"shown":[]}
    # A native full hierarchy dump before every tap took over 60 seconds
    # in run 51888670395; it was not one rolling-window burst. Read the
    # actual enabled target once (the Home companion is dock-anchored)
    # and issue exactly 16 ordinary physical input taps. No injected state,
    # artificial timestamps or change to the actual shutdown threshold.
    def break_result():
        req=Request(f"http://127.0.0.1:{PORT}/qa/return-break-result",json.dumps({"email":RETURN_USER}).encode(),
                    {"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(req,timeout=5) as resp:return json.load(resp)
    assert break_result()=={"pokes":0,"span_ms":0,"started":0,"duration_seconds":None}
    node=ui.find("Poke X")
    assert node.get("package")==ui.PACKAGE and node.get("enabled")=="true" and node.get("clickable")=="true"
    left,top,right,bottom=ui.visible_bounds(node)
    assert right-left>=44 and bottom-top>=44
    x,y=(left+right)//2,(top+bottom)//2
    before=time.monotonic()
    ui.adb("shell",f"for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16; do input tap {x} {y}; sleep 0.08; done")
    assert time.monotonic()-before<60,"Physical taps exceeded the real 60-second window"
    # The countdown changes every second, so normal uiautomator's idle
    # requirement can miss a genuine 30-second break. Use the same installed
    # package-whitelisted live tree as the focus timer ONLY for this stage.
    if focus_live_enabled=="1":
        os.environ["LIFEQUEST_QA_LIVE_SNAPSHOT"]="1";ui._live_snapshot_until=time.monotonic()+30
    try:
        ui.find("X is taking a break ·",exact=False,timeout=20)
        ui.capture("native-calm-return-break")
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            evidence=break_result()
            if evidence["pokes"]==16 and evidence["started"]==1:break
            time.sleep(.25)
        else:raise AssertionError(f"Actual Home poke receipts did not match: {evidence}")
        assert evidence["span_ms"]<60000 and evidence["duration_seconds"]==30
        print(f"Native F4 actual Home poke evidence: {evidence}",flush=True)
        button("Agenda")
    finally:
        os.environ.pop("LIFEQUEST_QA_LIVE_SNAPSHOT",None);ui._live_snapshot_until=0
    ui.find("Poke X",timeout=60)
    assert result()["claims"]==0
    ui.touch(checked("Review lecture notes",False));checked("Review lecture notes",True)
    assert result()["claims"]==0,"One actual mark must remain silent"
    time.sleep(125)
    assert result()["claims"]==0,"Elapsed time alone cannot create a return cue"
    ui.touch(checked("Put away books",False));checked("Put away books",True)
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        state=result()
        if len(state["shown"])==1:break
        time.sleep(.25)
    else:raise AssertionError(f"Installed F4 exact return did not resolve: attempts={state['attempts']}, claims={state['claims']}")
    shown=state["shown"][0]
    assert state["claims"]==1 and shown["rule_id"]=="F4_back_and_calm"
    assert shown["sequence_id"]==shown["passive_claim_id"] and shown["beat_index"]==0
    ui.find("A fresh start");ui.find("0 Coins");ui.capture("native-calm-return")
    # Review the newest real F4 receipt before another task interaction.
    button("← Home");button("Chat with X",scroll=True);fill_chat_command("Explain my recent X nudges");button("Send message")
    ui.scroll_find("Recent X nudges")
    # React Native may merge the row label with its card text. Use the
    # actual accessible row if present; a sole receipt is already explained.
    try:row=ui.find_scrolled("Review saved nudge 1: Welcome back",exact=False,actionable=True,max_swipes=6)
    except AssertionError:row=None
    if row is not None:ui.touch(row)
    ui.scroll_find("The return-after-break rule was recorded",exact=False);ui.capture("native-actual-nudge-receipt")
    button("Close nudge review",scroll=True);button("Home");ui.find("0 Coins")
    assert result()["shown"]==state["shown"]
    attempts_before_restart=result()["attempts"]
    ui.launch_clean_qa();ui.find("Returning Hazel");ui.find("0 Coins")
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        restarted=result()
        if restarted["attempts"]>state["attempts"]:break
        time.sleep(.25)
    else:raise AssertionError("Cold restart did not re-check exact return claim")
    assert restarted["claims"]==1 and restarted["shown"]==state["shown"]
    absent("A fresh start");button("Agenda");ui.touch(checked("Put away books",True));checked("Put away books",False)
    assert result()["shown"]==state["shown"];ui.find("0 Coins");ui.capture("native-calm-return-undo")
    button("← Home");sign_out()
    print("PASS: installed F4 actual poke break, separated real marks, one claim/cold duplicate/undo, no additional reward",flush=True)


def focused_timed_completion_checkin():
    # Same actual installed login/mark/restart flows for both independent
    # fictional owners. Each receives only its own exact acknowledged mark.
    for email,name,label,rule in [
        (EARLY_USER,"Early Alder","Early notes","B4_task_marked_early"),
        (ON_TIME_USER,"On-time Ash","Scheduled notes","B6_task_marked_on_time"),
    ]:
        credentials(email,"fixturepass123");ui.find(name);ui.find("0 Coins")
        def result():
            req=Request(f"http://127.0.0.1:{PORT}/qa/passive-result",json.dumps({"email":email}).encode(),
                        {"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
            with urlopen(req,timeout=5) as resp:return json.load(resp)
        assert result()=={"attempts":0,"claims":0,"shown":[]}
        button("Agenda")
        other="Scheduled notes" if email==EARLY_USER else "Early notes"
        absent(other)
        ui.touch(checked(label,False));checked_scrolled(label,True)
        before_clock=native_epoch();device_epoch=int(ui.adb("shell","date","+%s").decode().strip());after_clock=native_epoch()
        print(f"Timed fictional device/fixture delta range: {device_epoch-after_clock:.1f} to {device_epoch-before_clock+1:.1f} seconds",flush=True)
        deadline=time.monotonic()+35
        while time.monotonic()<deadline:
            state=result()
            if len(state["shown"])==1:break
            time.sleep(.25)
        else:raise AssertionError(f"Installed {rule} missing exact mark receipt: attempts={state['attempts']}, claims={state['claims']}, shown_count={len(state['shown'])}")
        assert state["claims"]==1 and state["shown"][0]["rule_id"]==rule
        shown=state["shown"][0];assert shown["sequence_id"]==shown["passive_claim_id"] and shown["beat_index"]==0
        assert re.search("early|ahead" if email==EARLY_USER else "time|schedule",shown["line_text"],re.I)
        ui.find("A little acknowledgment");ui.find("0 Coins");ui.capture("native-timed-"+rule)
        ui.launch_clean_qa();ui.find(name);ui.find("0 Coins")
        deadline=time.monotonic()+35
        while time.monotonic()<deadline:
            restarted=result()
            if restarted["attempts"]>state["attempts"]:break
            time.sleep(.25)
        else:raise AssertionError(f"Cold restart did not re-check {rule} reservation")
        assert restarted["claims"]==1 and restarted["shown"]==state["shown"]
        absent("A little acknowledgment")
        ui.capture("native-timed-restart-"+rule)
        button("Agenda");ui.touch(checked_scrolled(label,True));checked_scrolled(label,False)
        assert result()["shown"]==state["shown"];ui.find("0 Coins")
        ui.capture("native-timed-undo-"+rule);button("← Home");ui.find("0 Coins");sign_out()
        print(f"PASS: installed {rule}, real mark, separate owner, exact claim and cold duplicate refusal, undo without reward.",flush=True)


def focused_task_plan_advice():
    initial_day=native_now().date()
    name="Advice Rowan";report_title="Write report"
    credentials("advice@example.invalid","fixturepass123");ui.find(name)
    def finish_advice_capacity_only(expected_minutes,title,day,minutes):
        # A real late-evening run may independently exceed the remaining
        # profile-day minutes. The daily acknowledgement suppresses only
        # the heavy-week note, never a genuine capacity warning.
        # 5342c9a's final artifact showed the real Home with the new
        # Write report row immediately after the 30s deadline. Wait for
        # either exact native outcome, never re-submit the task.
        outcome=ui.wait_either(["Check task save","Keep and add task",name],timeout=90)
        if outcome in (name,"Check task save"):
            if outcome=="Check task save":confirm_native_single_task_receipt(name,title,day,minutes=minutes)
            ui.find("0 Coins");return
        now=native_now()
        remaining=((now.replace(hour=0,minute=0,second=0,microsecond=0)+timedelta(days=1))-now).total_seconds()/60
        assert remaining<expected_minutes+2,"Unexpected capacity review when known work fits"
        ui.scroll_find("The known estimates for today add up to",exact=False)
        tree=ui.ui_tree()
        assert not any("checked off 7 across the previous seven closed days" in (n.get("text","")+n.get("content-desc","")) for n in tree.iter("node"))
        ui.capture("native-plan-advice-capacity-independent-"+str(expected_minutes))
        button("Keep and add task",scroll=True);confirm_native_single_task_receipt(name,title,day,minutes=minutes);ui.find("0 Coins")
    def open_long_draft():
        button("Add task");fill_exact("Task title",report_title)
        fill_exact("Work time in minutes","540");button("Add task",scroll=True)
        return ui.wait_scrolled_either(["A little much?","Your calendar changed. Close this editor and review the task again."])
    result=open_long_draft()
    if result!="A little much?":
        # Actual midnight refusal was seen on 1b97d3b. No task has been saved.
        # Use the independently authored second *fictional* owner's fresh
        # relative history, not a reset of the prior account or an auto-save.
        assert native_now().date()!=initial_day,"Calendar refusal without genuine day change"
        ui.capture("native-advice-midnight-refused");button("Close",scroll=True);ui.find(name);ui.find("0 Coins")
        sign_out();name="Advice Willow";report_title="Other report"
        credentials("advice-other@example.invalid","fixturepass123");ui.find(name)
        assert open_long_draft()=="A little much?","Fresh fictional calendar did not open long-task review"
    ui.scroll_find("marked skipped on",exact=False)
    ui.capture("native-plan-advice-long-history")
    # The signed-in review now shows the actual capacity summary even when
    # the only warning is the long stretch/history. It must not create work.
    ui.scroll_find("Unreserved");ui.scroll_find("Reserved")
    ui.scroll_find("9h new +",exact=False);ui.capture("native-plan-advice-whole-day")
    ui.scroll_find("Keep and add task")
    button("Close",scroll=True)
    ui.find(name);ui.find("0 Coins")
    button("Add task");fill_exact("Task title",report_title);fill_exact("Work time in minutes","20")
    report_day=ui.editable_input("Task date").get("text");button("Add task",scroll=True);finish_advice_capacity_only(50,report_title,report_day,20);ui.scroll_find(report_title)
    button("Chat with X",scroll=True)
    fill_exact("Message X","Add tasks: QA read notes for 25 minutes; QA outline for 25 minutes");button("Send message")
    button("Add 2 selected tasks",scroll=True)
    ui.scroll_find("checked off 7 across the previous seven closed days",exact=False)
    ui.capture("native-plan-advice-heavy")
    button("Discard task review",scroll=True)
    ui.scroll_find("Discarded the review. Nothing was sent.")
    # Discard did not acknowledge today's heavy-day warning. A deliberate
    # Keep does, and a cold process must not repeat it for a modest next task.
    fill_exact("Message X","Add tasks: QA read notes for 25 minutes; QA outline for 25 minutes");button("Send message")
    button("Add 2 selected tasks",scroll=True)
    ui.scroll_find("checked off 7 across the previous seven closed days",exact=False)
    button("Keep and add selected tasks",scroll=True)
    ui.scroll_find("Saved 2 tasks to your Agenda. No reminders set.")
    button("Home");ui.launch_clean_qa();ui.find(name)
    button("Add task");fill_exact("Task title","Native paced small");fill_exact("Work time in minutes","15")
    small_day=ui.editable_input("Task date").get("text")
    button("Add task",scroll=True)
    finish_advice_capacity_only(115,"Native paced small",small_day,15)
    button("Agenda");checked("Native paced small",False);ui.capture("native-plan-advice-paced-cold")
    button("← Home");button("Chat with X",scroll=True)
    fill_exact("Message X","Add: "+report_title);button("Send message")
    fill_exact("Draft task minutes","120");button("Keep draft on device",scroll=True)
    ui.scroll_find("Kept your tasks on this device",exact=False)
    button("Quick actions");button("Tasks");button("Open saved task drafts",scroll=True)
    ui.scroll_find("Task drafts on this device");button("Review and add selected tasks",scroll=True)
    ui.scroll_find("2 recent comparable entries",exact=False);ui.capture("native-plan-advice-parked")
    button("Discard offline drafts",scroll=True);ui.scroll_find("Local draft closed.",exact=False)
    button("Home");ui.find("0 Coins")
    print("PASS: installed exact comparable skipped record, closed-week heavy advice discard/keep, one daily acknowledgement across cold restart, parked-draft C2 and no Coins.",flush=True)
    # A separate actual future date now checks its saved calendar rather
    # than applying today's remaining minutes or pretending the date is free.
    button("Chat with X",scroll=True)
    future_capacity_day=(native_now().date()+timedelta(days=2)).isoformat()
    fill_chat_command("Set aside time for class on "+future_capacity_day+" at 08:00 for 480 min");button("Send message")
    ui.scroll_find("Review personal time");assert ui.editable_input("Window date").get("text")==future_capacity_day;button("Save window",scroll=True);ui.scroll_find("Saved “Class”. X will keep that time free.",exact=True)
    button("Chat",scroll=True);ui.find("Message X");button("Home");ui.find(name)
    button("Add task");fill_exact("Task title","Native future teaching preparation")
    fill_exact("Task date",future_capacity_day);fill_exact("Work time in minutes","1100")
    button("Check plan with X",scroll=True)
    ui.scroll_find("unreserved in the saved day",exact=False);ui.scroll_find("SAVED FUTURE DATES")
    ui.scroll_find("Unreserved time is not confirmed availability",exact=False);ui.capture("native-future-capacity")
    button("Close",scroll=True);ui.find(name);ui.find("0 Coins")
    print("PASS: installed future-date plan capacity from saved class window; draft canceled without reward.",flush=True)
    future_later_day=(native_now().date()+timedelta(days=15)).isoformat()
    button("Chat with X",scroll=True)
    fill_chat_command("Set aside time for class on "+future_later_day+" at 08:00 for 480 min");button("Send message")
    ui.scroll_find("Review personal time");assert ui.editable_input("Window date").get("text")==future_later_day
    button("Save window",scroll=True);ui.scroll_find("Saved “Class”. X will keep that time free.",exact=True)
    button("Chat",scroll=True);ui.find("Message X");button("Home");ui.find(name)
    button("Add task");fill_exact("Task title","Native later teaching preparation");fill_exact("Task date",future_later_day);fill_exact("Work time in minutes","1100")
    button("Check plan with X",scroll=True);ui.scroll_find("unreserved by the checked one-off tasks and personal/study windows",exact=False)
    ui.scroll_find("Routine tasks beyond the loaded week are not included.",exact=False);ui.capture("native-later-capacity")
    button("Close",scroll=True);ui.find(name);ui.find("0 Coins")
    print("PASS: installed later saved-date plan check, explicit routine coverage limit, draft canceled without reward.",flush=True)
    # Actual normal card and Agenda/Chat, not an injected timer. This short
    # independent engagement scenario reuses the existing fictional owner.
    button("Cards",scroll=True)
    for attempt in range(2):
        entered_day=native_now().date()
        button("New card");button("Project",scroll=True)
        fill_exact("Card name","Focus guard QA");button("Today",scroll=True)
        try:
            saved_deadline=datetime.fromisoformat(ui.editable_input("Deadline").get("text")).date()
        except AssertionError:
            # ece0750 showed the editor correctly became stale at UTC
            # midnight, with disabled fields but an offscreen explanation.
            # The real native profile-day change is the only valid retry.
            assert native_now().date()!=entered_day,"Deadline became unreadable without a real calendar change"
            ui.find("The profile day or time zone changed. Cancel this draft and start again.")
            ui.capture("native-card-midnight-visible-cancel");button("Cancel")
            continue
        if saved_deadline!=native_now().date():
            assert native_now().date()!=entered_day,"Unexpected date without a calendar change"
            ui.find("The profile day or time zone changed. Cancel this draft and start again.")
            ui.capture("native-card-midnight-visible-cancel");button("Cancel")
            continue
        button("Save card",scroll=True)
        break
    else:raise AssertionError("Could not complete a fresh card review after genuine profile-day rollover")
    ui.scroll_find("Focus guard QA");ui.study_card_section("Practice")
    if focus_live_enabled=="1":
        os.environ["LIFEQUEST_QA_LIVE_SNAPSHOT"]="1";ui._live_snapshot_until=time.monotonic()+60
    try:
        button("Focus for 15 min",scroll=True);ui.scroll_find("Focus session running")
        button("Home")
    finally:
        os.environ.pop("LIFEQUEST_QA_LIVE_SNAPSHOT",None);ui._live_snapshot_until=0
    ui.find("0 Coins")
    deadline_label="Project · Due today" if saved_deadline==native_now().date() else "Project · Date passed"
    ui.scroll_find(deadline_label);ui.scroll_find("Open saved deadline: Focus guard QA");ui.capture("native-home-deadline-quick-action")
    button("Agenda");button("Plan or rest");button("Suggest work for 25 minutes",scroll=True)
    guard="Your focus timer for “Focus guard QA” is still running. I won’t suggest another task until it ends or you pause it."
    ui.scroll_find("FOCUS TIMER RUNNING");ui.scroll_find(guard);ui.capture("native-quick-work-focus-held")
    assert ui.matching_node(ui.ui_tree(),"Suggest work for 25 minutes",exact=True,checkable=False) is None
    button("← Home");button("Chat with X",scroll=True);fill_chat_command("What can I do in 25 minutes");button("Send message")
    assert_result_keyboard_closed();ui.scroll_find(guard);ui.capture("native-X-focus-held")
    button("Home");ui.find("0 Coins")
    # The running countdown is already visible as soon as the exact card
    # opens. Enable the whitelisted live hierarchy before entering Practice,
    # not after an idle-only dump has already failed.
    if focus_live_enabled=="1":
        os.environ["LIFEQUEST_QA_LIVE_SNAPSHOT"]="1";ui._live_snapshot_until=time.monotonic()+90
    try:
        button("Open saved deadline: Focus guard QA",scroll=True);ui.scroll_find("Focus guard QA");ui.study_card_section("Practice")
        button("Pause focus",scroll=True);ui.scroll_find("Focus session paused")
        button("Discard session",scroll=True);button("Confirm discard",scroll=True);ui.scroll_find("Focus for 15 min")
    finally:
        os.environ.pop("LIFEQUEST_QA_LIVE_SNAPSHOT",None);ui._live_snapshot_until=0
    button("Home");button("Agenda");checked("Native paced small",False);button("← Home");ui.find("0 Coins");sign_out()
    print("PASS: installed running focus holds new quick-work suggestions on Agenda and X; exact timer remains pausable and discardable, task remains unchecked and Coins unchanged.",flush=True)


def focused_overdue_checkin():
    email="overdue@example.invalid"
    credentials(email,"fixturepass123");ui.find("Overdue Rowan");ui.find("0 Coins")
    def result():
        req=Request(f"http://127.0.0.1:{PORT}/qa/passive-result",json.dumps({"email":email}).encode(),
                    {"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(req,timeout=5) as resp:return json.load(resp)
    ui.find("A little plan check");ui.scroll_find("Review today")
    deadline=time.monotonic()+20
    while time.monotonic()<deadline:
        state=result()
        if len(state["shown"])==1:break
        time.sleep(.25)
    else:raise AssertionError("Exact installed overdue beat not logged")
    assert state["claims"]==1 and state["shown"][0]["rule_id"]=="B2_tasks_piling_up"
    ui.capture("native-overdue-home");button("Review today",scroll=True)
    checked("Write notes",False);checked_scrolled("Morning lecture",False)
    ui.capture("native-overdue-agenda");button("← Home");ui.launch_clean_qa();ui.find("Overdue Rowan")
    deadline=time.monotonic()+30
    while time.monotonic()<deadline:
        restarted=result()
        if restarted["attempts"]>state["attempts"]:break
        time.sleep(.25)
    # Hydrated delivered history may suppress the RPC altogether; the
    # actual cold app must still be silent and have no additional receipt.
    assert result()["claims"]==1 and result()["shown"]==state["shown"]
    absent("A little plan check");ui.find("0 Coins");sign_out()
    print("PASS: installed B2 exact Home plan check, real Agenda route, unchanged pending tasks and cold duplicate refusal, no Coins.",flush=True)


def evidence_phase(existing=False):
    # Separate slow real picker and reviewed card journeys from the long
    # account/Agenda chain. The aggregate hosted check still requires all
    # phases; no assertion is bypassed. When the local "all" path is selected
    # the prior account phase already created this fictional owner.
    if existing:
        credentials("fresh@example.invalid","fixturepass123");ui.find("Fresh Cedar")
    else:
        fresh_cedar()
    relative_exam_review()
    native_folder_evidence()
    native_selected_text_evidence()
    native_recall_file_import()
    native_folder_transfer()
    native_encrypted_folder_pair()
    project_chat_capture()
    sign_out()
    ui.launch_clean_qa();ui.find("Sign in")
    ui.capture("evidence-signed-out-after-restart")
    print("PASS: evidence phase, installed exam/project reviews, real folder and text pickers, reviewed metadata and note persistence, logout",flush=True)


def engagement_phase():
    # All five scenarios have separate fictional owners and sign out before
    # the next one. Exact 9e3945e evidence passed the picker/card path and four
    # of these five, but its 35-minute action timed out before the final case.
    # Keep every real assertion and require this separate hosted partition.
    focused_task_plan_advice()
    focused_overdue_checkin()
    focused_gift_keepsakes()
    focused_plan_checkin()
    focused_late_completion_checkin()
    print("PASS: engagement phase, installed task advice, overdue, gifts and both timed Home check-ins",flush=True)



def native_local_conversation():
    # Test actual installed network and consent through the existing loopback
    # adapter. This is a model-shaped fixture, not actual generative inference.
    def count():
        request=Request(f"http://127.0.0.1:{PORT}/qa/local-conversation-count",b"{}",{"apikey":KEY,"Content-Type":"application/json","X-LifeQuest-QA-Control":"local-fixture-clock"})
        with urlopen(request,timeout=5) as result:return json.load(result)["posts"]
    before=count()
    button("Settings");button("Optional local AI settings",scroll=True)
    button("Set up local AI",scroll=True)
    fill_exact("Local Ollama server URL",f"http://127.0.0.1:{PORT}")
    fill_exact("Local Ollama model",LOCAL_CONVERSATION_MODEL)
    button("Enable local AI on this device",scroll=True)
    ui.scroll_find("Local AI configured. Each message still needs approval.")
    button("Close settings");ui.find("Fresh Cedar");button("Chat with X",scroll=True)
    ui.find("Rules · Local AI optional")
    fill_chat_command(LOCAL_CONVERSATION_MESSAGE);button("Send message");assert_result_keyboard_closed()
    ui.scroll_find("EXACT MESSAGE TO SEND");ui.scroll_find(LOCAL_CONVERSATION_MESSAGE);ui.capture("native-local-conversation-consent")
    assert count()==before,"Native conversation sent text before approval"
    button("Stay rule-based",scroll=True);assert count()==before
    fill_chat_command(LOCAL_CONVERSATION_MESSAGE);button("Send message");button("Ask local AI",scroll=True)
    ui.scroll_find("Local AI reply · unverified");ui.scroll_find(LOCAL_CONVERSATION_REPLY);ui.capture("native-local-conversation-reply")
    assert count()==before+1,"Exactly one fictional generation accepted"
    button("Close local AI reply",scroll=True);button("Home");ui.find("0 Coins")
    button("Settings");button("Optional local AI settings",scroll=True);button("Turn off local AI",scroll=True)
    ui.scroll_find("Local AI turned off. Rules are still available.");button("Close settings")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Chat with X",scroll=True);ui.find("Rules · No AI required")
    fill_chat_command(LOCAL_CONVERSATION_MESSAGE);button("Send message");ui.scroll_find("Local AI is off or not configured.",exact=False)
    assert count()==before+1;button("Home");ui.find("0 Coins")
    print("PASS: native fictional local conversation consent/cancel, exact unauthenticated text, one reply, off/restart, no Coins.",flush=True)


def native_study_order():
    # Two genuinely authored exam cards compete for one 40-minute window.
    # This exact shown order is a review choice, not a global stored priority.
    now=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    day=(now+timedelta(days=5)).isoformat()
    earlier_due=(now+timedelta(days=10)).isoformat()
    later_due=(now+timedelta(days=15)).isoformat()
    button("Chat with X",scroll=True)
    fill_chat_command("Add cards: exam: Cedar earlier order due "+earlier_due+"; exam: Cedar later order due "+later_due)
    button("Send message");ui.scroll_find("Review your new cards");button("Save selected cards",scroll=True);ui.scroll_find("Saved 2 new cards.",exact=False)
    button("Home");ui.find("Fresh Cedar")
    for name,topic,minutes in (("Cedar earlier order","Cedar earlier topic","25"),("Cedar later order","Cedar later topic","35")):
        button("Cards",scroll=True);button("Open card: "+name,scroll=True)
        ui.study_card_section("Plan");button("Weekly study plan",scroll=True)
        fill("Study day",day,clear=True);fill("Study topic",topic,clear=True);fill("Study minutes",minutes,clear=True)
        button("Show in Agenda",scroll=True);button("Add study session",scroll=True);ui.scroll_find("Study session saved")
        button("Home");ui.find("Fresh Cedar")
    # The ordinary Study page exposes the same quiet planner next to its
    # heading even with saved upcoming sessions. No list scrolling or
    # extra task is required to find, open and dismiss it.
    button("Agenda");button("Study")
    ui.find("Study sessions");ui.find("Plan quiet study time")
    ui.capture("native-study-header-planner-entry")
    button("Plan quiet study time");ui.find("Find time to study")
    ui.capture("native-study-header-planner-open")
    button("Close time planner");ui.find("Plan quiet study time")
    ui.capture("native-study-header-planner-closed")
    button("← Home");ui.find("Fresh Cedar")
    button("Chat with X",scroll=True)
    fill_chat_command("Plan my study on "+day+" from 14:00 to 14:40");button("Send message")
    ui.scroll_find("Find time to study");ui.scroll_find("Nearest deadline first")
    button("Review study times",scroll=True);ui.scroll_find("Choose Cedar earlier topic at 14:00",exact=False)
    ui.capture("native-study-order-default");button("Edit availability",scroll=True)
    button("Choose study order",scroll=True);button("Prioritize Cedar later order",scroll=True)
    button("Review study times",scroll=True);ui.scroll_find("Study order: Cedar later order first")
    ui.scroll_find("Choose Cedar later topic at 14:00",exact=False);ui.capture("native-study-order-preferred")
    button("Save selected study times",scroll=True);ui.scroll_find("Study times saved. No reminders were enabled.")
    button("← Home");ui.find("Fresh Cedar");ui.find("0 Coins")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Chat with X",scroll=True)
    fill_chat_command("What do I have on "+day+"?");button("Send message")
    ui.scroll_find("14:00 · Cedar later topic");ui.scroll_find("No time chosen · Cedar earlier topic")
    ui.capture("native-study-order-saved");button("Home");ui.find("0 Coins")
    print("PASS: installed two competing actual exam blocks, explicit non-default study order, quiet saved clock and cold unchanged earlier exam.",flush=True)

    # Author an intentionally card-only block after the original study
    # ordering assertions, so it cannot alter their capacity or priority.
    button("Cards",scroll=True);button("Open card: Cedar earlier order",scroll=True)
    ui.study_card_section("Plan");button("Weekly study plan",scroll=True)
    fill("Study day",day,clear=True);fill("Study topic","Cedar card-only notes",clear=True)
    assert ui.find("Show in Agenda",checkable=True).get("checked")=="false"
    button("Add study session",scroll=True);ui.scroll_find("Study session saved")
    button("Home");button("Chat with X",scroll=True)
    fill_chat_command("What do I have on "+day+"?");button("Send message")
    ui.scroll_find("No time chosen · Cedar card-only notes");ui.scroll_find("In Cards only · not linked to Agenda")
    button("Open Agenda timeline",scroll=True);ui.scroll_find("Agenda for "+datetime.fromisoformat(day).strftime("%-d %b %Y"))
    button("Show card-only study",scroll=True);ui.scroll_find("Card only · open its card")
    row="Open Cedar card-only notes · Study · Cedar earlier order · Card only"
    ui.scroll_find(row);assert ui.matching_node(ui.ui_tree(),"Complete study: Cedar card-only notes",exact=True,checkable=True) is None
    ui.capture("native-card-only-timeline");button("Hide card-only study",scroll=True);absent(row)
    button("Show card-only study",scroll=True);button(row,scroll=True);ui.scroll_find("Cedar earlier order")
    button("Weekly study plan",scroll=True);ui.scroll_find("Cedar card-only notes")
    button("Back to Timeline",scroll=True);ui.scroll_find("Agenda for "+datetime.fromisoformat(day).strftime("%-d %b %Y"))
    button("← Chat");button("Home");ui.find("0 Coins")
    print("PASS: installed authored card-only study, optional dated read-only Timeline, exact owning card and unchanged wallet.",flush=True)

    # The same genuine card-only choice must remain distinct after the
    # seven-day Agenda boundary and across the ordinary card calendar.
    far=(native_now().date()+timedelta(days=8)).isoformat()
    far_label=datetime.fromisoformat(far).strftime("%-d %b %Y")
    button("Cards",scroll=True);button("Open card: Cedar later order",scroll=True)
    ui.study_card_section("Plan");button("Weekly study plan",scroll=True)
    fill("Study day",far,clear=True);fill("Study topic","Cedar far private",clear=True)
    assert ui.find("Show in Agenda",checkable=True).get("checked")=="false"
    button("Add study session",scroll=True);ui.scroll_find("Study session saved")
    button("Add another session",scroll=True);fill("Study topic","Cedar far linked",clear=True)
    assert ui.editable_input("Study day").get("text")==far
    button("Show in Agenda",scroll=True);button("Add study session",scroll=True);ui.scroll_find("Study session saved")
    button("Home");button("Chat with X",scroll=True)
    fill_chat_command("Show my study on "+far);button("Send message")
    ui.scroll_find("Saved study · "+far_label);ui.scroll_find("Cedar far private");ui.scroll_find("In Cards only · not linked to Agenda")
    ui.scroll_find("Cedar far linked");ui.scroll_find("Linked to Agenda");ui.capture("native-future-study-card-brief")
    button("Close card overview",scroll=True)
    fill_chat_command("What do I have on "+far+"?");button("Send message")
    ui.find("Saved plan");ui.scroll_find("Cedar far private");ui.scroll_find("In Cards only · not linked to Agenda")
    ui.scroll_find("Cedar far linked");ui.scroll_find("Linked to Agenda");ui.capture("native-future-study-saved-plan")
    button("Chat");button("Home");ui.find("0 Coins")
    print("PASS: installed linked and card-only future study retains its exact date and separate readable labels in X and Saved plan; no reward.",flush=True)

    # The real authored future study blocks now share a bounded date index
    # with a new genuine one-off task. No new fixture data or shortened clocks.
    button("Chat with X",scroll=True)
    fill_chat_command("Add task: Cedar month report on "+far+" at 15:00 for 25 min");button("Send message")
    ui.find("Task title");assert ui.editable_input("Task date").get("text")==far
    button("Add task",scroll=True);ui.scroll_find("Saved “Cedar month report”",exact=False)
    # Author a genuine untimed routine through the ordinary editor. The
    # credential fixture supports untimed new routines; SQL parity covers
    # saved clock overrides, closed dates, invalid legacy and timed plans.
    button("Home");button("Agenda");button("Add task")
    fill("Task title","Cedar weekend review",clear=True);button("Routine",scroll=True)
    button("Every day",scroll=True);fill("Task date",far,clear=True);fill("Work time in minutes","15",clear=True)
    button("Add task",scroll=True);button("← Home");button("Chat with X",scroll=True)
    fill_chat_command("Edit routine: Cedar weekend review");button("Send message")
    assert ui.editable_input("Task title").get("text")=="Cedar weekend review"
    assert ui.editable_input("Schedule time").get("text","") in ("","No fixed time")
    ui.scroll_find("Future routine review");ui.capture("native-exact-named-routine-review")
    button("Close");ui.find("Message X")
    fill_chat_command("Show my saved plan for the next 30 days");button("Send message");assert_result_keyboard_closed(focused_month=True)
    ui.find("Your next 30 days");ui.scroll_find("Verified saved dates")
    button("Next seven dates",scroll=True);ui.scroll_find(far_label);ui.scroll_find("1 one-off task start");ui.scroll_find("1 repeating plan");ui.scroll_find("2 study sessions")
    ui.capture("native-30-day-plan-sources");button("Open saved date "+far_label,scroll=True)
    ui.find("Saved plan");ui.scroll_find("Cedar far private");ui.scroll_find("Cedar far linked");ui.scroll_find("Cedar month report");ui.scroll_find("Cedar weekend review");ui.scroll_find("Repeating plan")
    ui.capture("native-30-day-plan-exact-date");button("Chat");ui.scroll_find("Verified saved dates")
    button("Close 30-day overview");button("Home");ui.find("0 Coins")
    print("PASS: installed 30-day overview dates actual one-off, separate repeating plan and study records, opens the exact saved date, returns to overview, no rewards.",flush=True)


def native_deadline_review():
    # Author a card through the real app, then edit to an actual past date.
    now=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    button("Chat with X",scroll=True)
    fill_chat_command("Add cards: exam: Cedar date review due "+now.isoformat()+"; project: Cedar open ended")
    button("Send message");ui.scroll_find("Review your new cards");button("Save selected cards",scroll=True);ui.scroll_find("Saved 2 new cards.",exact=False)
    button("Home");ui.find("Fresh Cedar");button("Cards",scroll=True);button("Open card: Cedar date review",scroll=True)
    button("Edit Cedar date review",scroll=True);fill("Deadline",(now-timedelta(days=1)).isoformat(),clear=True)
    button("Save card",scroll=True);ui.scroll_find("1 day past deadline")
    button("Show all cards",scroll=True);card_library_filter("Date review cards");ui.scroll_find("Review saved dates")
    ui.scroll_find("Cedar date review",exact=False);ui.capture("native-deadline-review-library")
    button("Home");ui.find("Fresh Cedar");button("Chat with X",scroll=True)
    fill_chat_command("Which deadlines are overdue?");button("Send message");ui.scroll_find("Past saved deadlines");ui.scroll_find("Cedar date review")
    assert ui.focused_editable_input(ui.ui_tree(),"Message X") is None, "Deadline review must release the native composer"
    ui.capture("native-deadline-review-chat")
    button("Open Cedar date review · card 1",scroll=True);ui.scroll_find("1 day past deadline")
    button("Home");ui.find("0 Coins")
    button("Chat with X",scroll=True)
    # A natural suffix question uses the same real saved card, not a model
    # guess or a task reschedule. Check the actual date and return to Chat.
    fill_chat_command("How many days until my Cedar date review exam?");button("Send message")
    assert_result_keyboard_closed();ui.scroll_find("Saved deadline")
    prior_date=now-timedelta(days=1)
    current_date=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    past_days=(current_date-prior_date).days
    ui.scroll_find(str(past_days)+(" day ago" if past_days==1 else " days ago"))
    ui.scroll_find(prior_date.strftime("%-d %b %Y"));ui.capture("native-named-deadline-countdown")
    button("Open Cedar date review · card 1",scroll=True);ui.scroll_find("Cedar date review")
    button("Chat");ui.find("Message X")
    fill_chat_command("When is my Cedar open ended project?");button("Send message")
    assert_result_keyboard_closed();ui.scroll_find("No deadline saved");ui.scroll_find("No countdown");ui.capture("native-named-deadline-undated")
    button("Close card overview",scroll=True)
    # Compare two real authored exams sharing the next date through the
    # dedicated focused route. Keep the existing named/date review assertions.
    focus_day=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    fill_chat_command("Add cards: exam: AA Cedar focus one due "+focus_day.isoformat()+"; exam: AB Cedar focus two due "+focus_day.isoformat())
    button("Send message");ui.scroll_find("Review your new cards");button("Save selected cards",scroll=True);ui.scroll_find("Saved 2 new cards.",exact=False)
    current_day=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    if current_day!=focus_day:
        # A genuine midnight during authorship changes the actual date. Use
        # the ordinary editor for both exact cards, not a simulated clock.
        button("Home");button("Cards",scroll=True)
        for name in ("AA Cedar focus one","AB Cedar focus two"):
            button("Open card: "+name,scroll=True);button("Edit "+name,scroll=True)
            fill("Deadline",current_day.isoformat(),clear=True);button("Save card",scroll=True);ui.scroll_find("Due today")
            button("Show all cards",scroll=True)
        button("Home");button("Chat with X",scroll=True)
    fill_chat_command("Which exam should I focus on first?");button("Send message")
    ui.find("Exam priorities");assert_focused_deadline_keyboard_closed()
    ui.scroll_find("AA Cedar focus one");ui.scroll_find("AB Cedar focus two");ui.scroll_find("Due today")
    ui.find("Close deadline review");ui.capture("native-deadline-focus-tied")
    def visible_tab(prefix):
        matches=[n.get("content-desc") for n in ui.ui_tree().iter("node") if re.fullmatch(re.escape(prefix)+r" [0-9]+",n.get("content-desc","")) and ui.visible_bounds(n)]
        assert len(matches)==1,"Expected one exact focused deadline tab: "+prefix
        return matches[0]
    date_tab=visible_tab("Date review");assert int(date_tab.rsplit(" ",1)[1])>=1
    button(date_tab);ui.scroll_find("Past dates and cards without a valid date. Not proof of missed work.")
    ui.capture("native-deadline-focus-review")
    button(visible_tab("Next date"));ui.scroll_find("AB Cedar focus two")
    ui.adb("shell","input","keyevent","KEYCODE_BACK");ui.find("Message X")
    fill_chat_command("When is my next exam?");button("Send message");ui.find("Next saved exam")
    assert_focused_deadline_keyboard_closed();ui.scroll_find("AB Cedar focus two")
    matches=[n.get("content-desc") for n in ui.ui_tree().iter("node") if re.fullmatch(r"Open AB Cedar focus two · card [0-9]+",n.get("content-desc","")) and ui.visible_bounds(n)]
    if not matches:
        ui.swipe_agenda_list(ui.ui_tree(),down=True)
        matches=[n.get("content-desc") for n in ui.ui_tree().iter("node") if re.fullmatch(r"Open AB Cedar focus two · card [0-9]+",n.get("content-desc","")) and ui.visible_bounds(n)]
    assert len(matches)==1,"Expected the exact new second exam action"
    button(matches[0],scroll=True);ui.scroll_find("AB Cedar focus two");button("Chat");ui.find("Message X")
    fill_chat_command("What is due today?");button("Send message");ui.scroll_find("Still open today")
    assert ui.focused_editable_input(ui.ui_tree(),"Message X") is None, "Daily work view must release the composer"
    ui.scroll_find("Fixed time is not unfinished work.",exact=False)
    ui.capture("native-outstanding-day")
    button("Open Agenda timeline",scroll=True);ui.scroll_find("Agenda for",exact=False)
    button("← Chat")
    fill_chat_command("Show my weekly workload");button("Send message");ui.scroll_find("Your weekly workload")
    assert ui.focused_editable_input(ui.ui_tree(),"Message X") is None, "Weekly workload must release the native composer"
    ui.scroll_find("KNOWN ESTIMATES · NEXT 7 DAYS");ui.scroll_find("Bars compare known minutes, not capacity or available time.",exact=False)
    ui.capture("native-weekly-workload")
    button("Close workload map",scroll=True)
    # Actual reviewed text save, no broad Android storage permission. Picker
    # cancel must produce no file and allow a deliberate retry.
    fill_chat_command("Show my week");button("Send message");ui.scroll_find("Your next seven days")
    button("Save plan as text",scroll=True);ui.scroll_find("Save a private plan copy")
    ui.capture("native-week-plan-copy-review")
    button("Confirm save text file",scroll=True)
    picker_until=time.monotonic()+20
    while time.monotonic()<picker_until:
        if any("documentsui" in node.get("package","").lower() for node in ui.ui_tree().iter("node")):break
        time.sleep(.2)
    else:raise AssertionError("Plan copy must open Android DocumentsUI")
    cancel_open_document("Save a private plan copy");ui.scroll_find("No file saved.")
    folder="/sdcard/Download/LifeQuestPlanCopyQA"
    ui.adb("shell","mkdir","-p",folder)
    button("Confirm save text file",scroll=True)
    open_fixture_folder("LifeQuestPlanCopyQA");ui.touch(document_node(["Use this folder"]));ui.touch(document_node(["Allow"]))
    ui.scroll_find("Plan saved in the chosen folder.");ui.capture("native-week-plan-copy-saved")
    files=ui.adb("shell","ls",folder).decode().splitlines()
    assert len(files)==1 and re.fullmatch(r"lifequest-plan-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.txt",files[0]),files
    contents=ui.adb("shell","cat",shlex.quote(folder+"/"+files[0])).decode()
    assert "LIFEQUEST · SAVED PLAN" in contents and "Cedar date review" not in contents and "Private reminders, prayers, and X check-ins are omitted." in contents
    button("Close copy review",scroll=True);button("Close weekly overview",scroll=True);button("Home");ui.find("0 Coins")
    # A direct ordinary Agenda route must not depend on Chat.
    button("Agenda");button("Timeline");button("Week at a glance",scroll=True)
    ui.find("Your week");ui.scroll_find("Your weekly workload")
    today=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    stamp=today.strftime("%-d %b %Y")
    button("Details for "+stamp,scroll=True);ui.scroll_find("Open "+stamp+" in Agenda")
    ui.capture("native-ordinary-agenda-week");button("Open Agenda timeline",scroll=True)
    ui.scroll_find("Agenda for "+stamp);button("← Week");ui.scroll_find("Open "+stamp+" in Agenda")
    button("Back to Timeline");ui.scroll_find("Today and ahead");button("← Home");ui.find("0 Coins")
    print("PASS: installed real date review, read-only exact-card handoff, weekly workload and reviewed local plan copy.",flush=True)


def planning_review_phase(existing=False):
    # The earlier evidence phase already consumed over 31 of its 35
    # available minutes. Independently run the unchanged mixed review
    # assertions and the new progress review; aggregate requires both.
    if existing:
        credentials("fresh@example.invalid","fixturepass123");ui.find("Fresh Cedar")
    else:
        fresh_cedar()
    # One mixed message uses two real reviewed editors, not a combined
    # write. Choose Cards first on Android, discard the unsaved task,
    # and cold-read the exact card without awarding Coins.
    button("Chat with X",scroll=True)
    fill_chat_command("Add to my plans: task: Cedar mixed reading | effort: 4 | important; project: Cedar mixed report")
    button("Send message")
    button("Go to mixed plan review")
    ui.find("A place for each plan")
    ui.scroll_find("1 task to review");ui.scroll_find("1 card to review")
    ui.capture("native-mixed-plan-hub")
    button("Review exam and project cards",scroll=True)
    ui.scroll_find("Review your new cards");ui.scroll_find("Cedar mixed report",exact=False)
    button("Save selected cards",scroll=True)
    ui.scroll_find("1 card saved");ui.scroll_find("1 task to review")
    button("Review Agenda tasks",scroll=True)
    ui.scroll_find("Review your tasks");ui.scroll_find("Cedar mixed reading",exact=False)
    ui.scroll_find("Effort 4/5",exact=False);ui.scroll_find("★ Important")
    ui.capture("native-mixed-task-priority")
    button("Discard task review",scroll=True)
    ui.scroll_find("Discarded",exact=True)
    button("Finish mixed review",scroll=True)
    button("Home");ui.find("0 Coins");button("Cards",scroll=True);button("Open card: Cedar mixed report",scroll=True)
    ui.scroll_find("Cedar mixed report");ui.capture("native-mixed-card-readback")
    ui.launch_clean_qa();ui.find("Fresh Cedar");button("Cards",scroll=True);button("Open card: Cedar mixed report",scroll=True)
    ui.scroll_find("Cedar mixed report");button("Home");ui.find("0 Coins")
    print("PASS: installed mixed plan independent card save/task discard and cold card readback, no reward.",flush=True)
    # Natural speech is not an explicit typed-list command. Exercise the
    # ordinary sentences in the installed app, then discard both drafts.
    button("Chat with X",scroll=True)
    fill_chat_command("My Cedar practice exam is tomorrow. I need to prepare the Grade 10 test for 25 minutes");button("Send message")
    button("Go to mixed plan review");ui.find("A place for each plan")
    ui.scroll_find("1 task to review");ui.scroll_find("1 card to review")
    ui.scroll_find("prepare the Grade 10 test",exact=False);ui.scroll_find("Cedar practice exam",exact=False)
    ui.capture("native-mixed-natural-responsibilities")
    button("Close mixed review",scroll=True);button("Discard remaining drafts",scroll=True)
    ui.find("Message X")
    button("Home");ui.find("0 Coins")
    print("PASS: installed ordinary mixed exam and teaching sentences, separate review and discard.",flush=True)
    # Author another saved exam and project via the real review, then record
    # notes on two existing named cards without moving tasks or crediting time.
    button("Chat with X",scroll=True)
    fill_chat_command("Add cards: exam: Cedar review exam; project: Cedar review extra | next: Draft Cedar handoff");button("Send message")
    ui.scroll_find("Review your new cards");assert ui.focused_editable_input(ui.ui_tree(),"Message X") is None, "Card review must release the native composer before scrolling"
    button("Save selected cards",scroll=True)
    ui.scroll_find("Saved 2 new cards.",exact=False)
    fill_chat_command("Log progress: exam Cedar review exam: Revised chapter; project Cedar mixed report: Drafted outline")
    button("Send message");button("Go to progress review")
    ui.find("What you worked on");ui.scroll_find("2 of 2 selected",exact=False)
    ui.scroll_find("Revised chapter");ui.scroll_find("Drafted outline")
    ui.capture("native-progress-batch")
    button("Save 2 progress notes",scroll=True)
    ui.scroll_find("Saved 2 progress notes on your cards.",exact=False)
    if not existing:
        fill_chat_command("Show my card notes today");button("Send message")
        ui.find("Progress notes");ui.find("2 saved notes")
        ui.scroll_find("Cedar review exam");ui.scroll_find("Revised chapter")
        ui.scroll_find("Cedar mixed report");ui.scroll_find("Drafted outline")
        display=ui.adb("shell","wm","size").decode(errors="replace")
        sizes=re.findall(r"size:\s*(\d+)x(\d+)",display)
        assert sizes,"Cannot verify progress-note viewport"
        close_bounds=ui.visible_bounds(ui.find("Back to Chat"))
        assert close_bounds and close_bounds[3]>=int(sizes[-1][1])*.85, "Progress notes must dismiss the keyboard and expose the footer"
        assert ui.focused_editable_input(ui.ui_tree(),"Message X") is None
        ui.capture("native-progress-recap")
        button("Projects",scroll=True);ui.find("1 saved note");ui.scroll_find("Drafted outline")
        button("Back to Chat");ui.find("Message X")
        fill_chat_command("Show progress notes for exam Cedar review exam today");button("Send message")
        ui.find("Card notes");ui.find("Cedar review exam")
        ui.find("1 saved note");ui.scroll_find("Revised chapter")
        display=ui.adb("shell","wm","size").decode(errors="replace")
        sizes=re.findall(r"size:\s*(\d+)x(\d+)",display)
        assert sizes,"Cannot verify named-note viewport"
        close_bounds=ui.visible_bounds(ui.find("Back to Chat"))
        assert close_bounds and close_bounds[3]>=int(sizes[-1][1])*.85, "Named note screen must dismiss the keyboard and expose its footer"
        assert ui.focused_editable_input(ui.ui_tree(),"Message X") is None
        ui.capture("native-named-card-notes")
        button("Date entered");ui.find("1 saved note");ui.scroll_find("Revised chapter")
        button("Back to Chat");ui.find("Message X")
    button("Open project cards",scroll=True);ui.find("Project cards")
    if not existing:
        button("Review progress notes",scroll=True);ui.find("Progress notes")
        ui.find("2 saved notes");ui.scroll_find("Revised chapter");ui.scroll_find("Drafted outline")
        button("Change note period",scroll=True);button("Today",scroll=True);ui.find("2 saved notes")
        button("Filter notes",scroll=True);button("Projects",scroll=True);ui.find("1 saved note");ui.scroll_find("Drafted outline")
        ui.capture("native-ordinary-card-notes")
        button("Back to Cards");ui.find("Project cards")
    button("Open card: Cedar review exam",scroll=True)
    ui.study_card_section("Records");ui.scroll_find("Revised chapter")
    ui.capture("native-progress-exam-readback");button("Home");ui.find("0 Coins")
    ui.launch_clean_qa();ui.find("Fresh Cedar")
    button("Cards",scroll=True);button("Open card: Cedar mixed report",scroll=True);ui.study_card_section("Records")
    ui.scroll_find("Drafted outline");ui.capture("native-progress-project-cold-readback")
    button("Home");ui.find("0 Coins")
    print("PASS: installed shared-card progress batch exact authored notes and cold readback, no reward.",flush=True)
    if not existing:
        # The already-authored real exam is independent of the card-note
        # progress. Personal chapter fields do not create study credit.
        button("Chat with X",scroll=True)
        fill_chat_command("Add chapters to Cedar review exam: Testing / Coverage / 20 min; Networks / Coverage / 40 min");button("Send message")
        assert_result_keyboard_closed();button("Go to syllabus review");ui.scroll_find("Review your syllabus");ui.capture("native-syllabus-compact")
        button("Edit chapter 2",scroll=True);ui.scroll_find("Estimated minutes (you decide)");assert ui.editable_input("Chapter 2 minutes").get("text")=="40"
        button("Close chapter editor 2",scroll=True);button("Add 2 selected chapters",scroll=True);ui.scroll_find("Saved 2 chapters",exact=False)
        fill_chat_command("Set chapter confidence: Needs practice | Coverage");button("Send message")
        button("Go to chapter update");ui.scroll_find("Update your chapter?")
        ui.capture("native-chapter-duplicate-review");button("Keep chapter unchanged",scroll=True)
        for cmd,receipt in (
            ("Set chapter confidence: Needs practice | Coverage | Cedar review exam | Testing","Confidence: Needs practice"),
            ("Set chapter method: Active recall | Coverage | Cedar review exam | Testing","Study method: Active recall"),
            ("Set chapter status: Reviewed | Coverage | Cedar review exam | Testing","Self-reported progress: Reviewed"),
        ):
            fill_chat_command(cmd);button("Send message");button("Go to chapter update")
            ui.scroll_find(receipt);button("Save selected chapter update",scroll=True)
            ui.scroll_find("Updated “Coverage” in Cedar review exam.",exact=False)
        ui.launch_clean_qa();ui.find("Fresh Cedar");button("Cards",scroll=True);button("Open card: Cedar review exam",scroll=True)
        ui.study_card_section("Plan");button("Open syllabus",scroll=True)
        button("Browse subjects",scroll=True);ui.scroll_find("Your subjects")
        button("Open subject: Testing",scroll=True);ui.scroll_find("1/1 reviewed · 0 recall due")
        ui.capture("native-syllabus-subject-focused")
        ui.scroll_find("Reviewed · 20 min estimated");ui.scroll_find("Confidence: Needs practice");ui.scroll_find("Study method: Active recall")
        ui.scroll_find("0 studied · 0 planned",exact=False);ui.capture("native-chapter-cold-readback")
        button("Hide syllabus",scroll=True);button("Plan syllabus over weeks",scroll=True)
        button("Choose chapters",scroll=True);ui.scroll_find("Pick exact chapters")
        ui.scroll_find("Testing: Coverage");assert ui.find("Testing: Coverage",checkable=True).get("enabled")=="false"
        ui.scroll_find("Networks: Coverage");assert ui.find("Networks: Coverage",checkable=True).get("checked")=="false"
        button("Networks: Coverage",scroll=True);ui.scroll_find("1 chapter selected");ui.scroll_find("Networks: Coverage");assert ui.find("Networks: Coverage",checkable=True).get("checked")=="true"
        ui.capture("native-picked-chapter-scope");button("Use selected chapters",scroll=True);ui.scroll_find("1 selected chapter")
        button("Choose chapters",scroll=True);button("Plan all chapters",scroll=True);ui.scroll_find("All subjects")
        button("Close chapter planning",scroll=True)
        button("Home");ui.find("0 Coins")
        print("PASS: installed explicit chapter confidence, method and status, duplicate cancellation, cold normal syllabus and zero study/reward.",flush=True)
    # A regular saved next step (not a learning-path step) becomes an
    # independent reviewed one-off, without altering the card or progress.
    button("Chat with X",scroll=True)
    command="Plan next step for project Cedar review extra tomorrow for 20 minutes"
    fill_chat_command(command);button("Send message")
    ui.scroll_find("X · CARD TO AGENDA");ui.scroll_find("Draft Cedar handoff")
    assert ui.editable_input("Task date").get("text")==((native_now().date()+timedelta(days=1)).isoformat())
    assert ui.editable_input("Work time in minutes").get("text")=="20"
    ui.capture("native-card-next-task-review");button("Add task",scroll=True)
    ui.scroll_find("Your card is unchanged.",exact=False)
    fill_chat_command(command);button("Send message");ui.scroll_find("already has a saved entry on",exact=False)
    button("Agenda");button("Coming up");ui.scroll_find("Draft Cedar handoff",exact=False);ui.capture("native-card-next-task-agenda")
    button("← Home");ui.find("0 Coins")
    print("PASS: installed exact ordinary card next step to future Agenda, duplicate refusal, no reward.",flush=True)
    # Connect the real one-off just created above to its existing long-term
    # card; the local reference does not create, check or reward the task.
    link_day=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()+timedelta(days=1)
    link_label=str(link_day.day)+" "+link_day.strftime("%b %Y")
    button("Cards",scroll=True);button("Open card: Cedar review extra",scroll=True);ui.study_card_section("Overview")
    button("Open related Agenda tasks",scroll=True);button("Find an Agenda task",scroll=True)
    fill_exact("Agenda task name","Draft Cedar handoff");button("Search saved Agenda",scroll=True)
    button("Choose Draft Cedar handoff · "+link_label+" · Pending · entry 1",scroll=True)
    button("Review selected task",scroll=True);ui.scroll_find("Review Agenda link");button("Confirm Agenda link",scroll=True)
    ui.scroll_find(link_label+" · Pending");ui.capture("native-card-linked-agenda")
    button("Open Agenda",scroll=True);button("Coming up")
    button("Related cards for Draft Cedar handoff",scroll=True);button("Open related Cedar review extra · Project · card 1",scroll=True)
    ui.scroll_find("Cedar review extra");ui.scroll_find("Log progress");ui.capture("native-agenda-related-card")
    button("Open Agenda",scroll=True);ui.scroll_find("Draft Cedar handoff",exact=False)
    button("← Home");button("Cards",scroll=True);button("Open card: Cedar review extra",scroll=True);ui.study_card_section("Overview")
    button("Open related Agenda tasks",scroll=True);ui.scroll_find(link_label+" · Pending")
    button("Remove Agenda link: Draft Cedar handoff · "+link_label,scroll=True);button("Confirm remove Agenda link",scroll=True)
    ui.scroll_find("Reference removed. The Agenda task is unchanged.")
    button("Home");ui.find("0 Coins")
    # Reuse the same real pending one-off through X's focused named handoff;
    # first cancel, then review and keep the exact same stable reference.
    button("Chat with X",scroll=True)
    direct_link="Link task Draft Cedar handoff on "+link_day.isoformat()+" to project Cedar review extra"
    fill_chat_command(direct_link);button("Send message")
    ui.scroll_find("Link Agenda task");ui.scroll_find("1 matching one-off task")
    button("Choose Draft Cedar handoff · "+link_label+" · Pending · entry 1",scroll=True)
    button("Review selected task",scroll=True);ui.scroll_find("Review Agenda link")
    ui.capture("native-x-agenda-link-cancel");button("Chat")
    fill_chat_command(direct_link);button("Send message");ui.scroll_find("1 matching one-off task")
    button("Choose Draft Cedar handoff · "+link_label+" · Pending · entry 1",scroll=True)
    button("Review selected task",scroll=True);button("Confirm Agenda link",scroll=True)
    ui.scroll_find("Agenda task linked on this device.");ui.capture("native-x-agenda-link-receipt")
    button("Open saved card",scroll=True);ui.scroll_find(link_label+" · Pending")
    button("Chat");fill_chat_command("What Agenda tasks are linked to project Cedar review extra?");button("Send message")
    ui.scroll_find("1 related Agenda task");ui.scroll_find(link_label+" · Pending");ui.capture("native-x-linked-agenda-status")
    button("Refresh linked task status",scroll=True);ui.scroll_find(link_label+" · Pending")
    button("Open Agenda record: Draft Cedar handoff · "+link_label,scroll=True)
    ui.scroll_find("Exact saved task");ui.scroll_find(link_label+" · Pending");ui.scroll_find("Linked from: Cedar review extra");ui.capture("native-x-exact-agenda-record")
    button("Chat");ui.scroll_find(link_label+" · Pending")
    button("Open Cedar review extra · card 1",scroll=True);button("Open related Agenda tasks",scroll=True)
    ui.scroll_find(link_label+" · Pending")
    button("Remove Agenda link: Draft Cedar handoff · "+link_label,scroll=True);button("Confirm remove Agenda link",scroll=True)
    ui.scroll_find("Reference removed. The Agenda task is unchanged.")
    button("Chat");button("Home");ui.find("0 Coins")
    if not existing:
        # Standalone planning review has no other dated exam. In the full
        # all-phase run earlier exams may legitimately win the cue priority.
        button("Chat with X",scroll=True)
        cue_day=(datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()+timedelta(days=1)).isoformat()
        fill_chat_command("Add cards: project: Cedar cue due "+cue_day+" | next: Review outline; exam: Cedar cue extra")
        button("Send message");ui.scroll_find("Review your new cards")
        button("Save selected cards",scroll=True);ui.scroll_find("Saved 2 new cards.",exact=False)
        button("Home");ui.find("Fresh Cedar");button("Settings");button("Reminder settings",scroll=True)
        ui.scroll_find("Saved X reminders: Off")
        # Same real, exact checkable switch as the native reminder test.
        switch=None
        for down in (False,True):
            for _ in range(8):
                tree=ui.ui_tree()
                switch=ui.matching_node(tree,"X reminders",exact=True,checkable=True,min_height=28)
                if switch is not None:break
                if not ui.swipe_agenda_list(tree,down=down):break
            if switch is not None:break
        assert switch is not None and switch.get("checked")=="false" and switch.get("enabled")=="true"
        ui.touch(switch);ui.scroll_find("Draft: On · Save changes to apply.")
        button("Save changes",scroll=True)
        # Real fresh Android 13+ permission can appear here after explicit
        # opt-in (cedb failure artifact 18000817039). Exercise the actual
        # permission choice, not a blind retry or a fictitious Home state.
        outcome=ui.wait_either(["Allow","Fresh Cedar"],timeout=60)
        if outcome=="Allow":
            ui.capture("native-card-cue-phone-permission")
            ui.touch(ui.find("Allow"))
        ui.find("Fresh Cedar",timeout=60)
        # Exercise a real today roadmap step before the existing project-date
        # cue. A genuine midnight may make its original deadline today; in
        # that case the actual editor establishes a new upcoming deadline
        # before exercising the target, rather than skipping this scenario.
        target_today=native_now().date().isoformat()
        if target_today==cue_day:
            ui.capture("native-card-cue-day-rolled")
            cue_day=(native_now().date()+timedelta(days=1)).isoformat()
            button("Cards",scroll=True);button("Open card: Cedar cue",scroll=True)
            ui.study_card_section("Overview");button("Edit Cedar cue",scroll=True)
            fill("Deadline",cue_day,clear=True);button("Save card",scroll=True);ui.scroll_find("Cedar cue")
            button("Home");ui.find("0 Coins")
        button("Chat with X",scroll=True)
        fill_chat_command("Add learning steps to Cedar cue: Practice: Sketch cue notes | target: "+target_today)
        button("Send message");button("Review learning steps",scroll=True)
        button("Save selected learning steps",scroll=True)
        ui.scroll_find("Learning roadmap saved. No tasks or rewards were added.")
        button("Chat");button("Home");ui.find("0 Coins")
        button("Open saved roadmap target: Sketch cue notes · Cedar cue",scroll=True)
        ui.scroll_find("FROM YOUR ROADMAP TARGETS");button("Home");ui.find("0 Coins")
        button("Chat with X",scroll=True);fill_chat_command("Morning check-in");button("Send message")
        ui.scroll_find("YOUR ROADMAP · TODAY");ui.scroll_find("Personal target, not booked time.",exact=False)
        ui.capture("native-daily-roadmap-cue");button("Review saved roadmap target",scroll=True)
        ui.scroll_find("FROM YOUR ROADMAP TARGETS")
        button("Complete learning: Sketch cue notes",scroll=True);button("Confirm learning completion",scroll=True)
        ui.scroll_find("Learning step checked.");button("Chat")
        # The existing upcoming-date suggestion now replaces the checked
        # roadmap target without a second task or reward.
        cue_today=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date().isoformat()
        title="Cedar cue has a saved date today." if cue_today==cue_day else "Cedar cue is due tomorrow."
        ui.scroll_find(title);ui.scroll_find("Your saved next step: Review outline")
        ui.capture("native-project-date-cue")
        button("Review this saved card",scroll=True);ui.scroll_find("Cedar cue");ui.study_card_section("Overview")
        button("Edit Cedar cue",scroll=True);button("X check-in date",scroll=True)
        button("Today check-in",scroll=True);button("Save card",scroll=True)
        ui.scroll_find("X check-in:",exact=False);ui.capture("native-card-chosen-check-in")
        button("Chat");ui.scroll_find("How is Cedar cue going?")
        ui.scroll_find("You chose to check in today.",exact=False);ui.capture("native-chosen-check-in-cue")
        button("Skip card check-in today",scroll=True);ui.scroll_find("Card prompt hidden for today on this device.")
        button("Close check-in");ui.find("Message X")
        button("Home");ui.find("0 Coins")
        # Not today silences the spoken prompt, not the deliberately saved
        # calendar date. The compact Home tile is a passive exact shortcut.
        home_day=native_now().date().isoformat()
        if home_day==cue_today:
            if cue_day==home_day:
                ui.scroll_find("Project · Due today");ui.scroll_find("X check-in today",exact=False)
                home_date_action="Open saved deadline: Cedar cue"
            else:
                ui.scroll_find("Project · X check-in today");ui.scroll_find("Optional follow-up",exact=False)
                home_date_action="Open saved X check-in: Cedar cue"
            ui.capture("native-home-chosen-check-in")
            button(home_date_action,scroll=True);ui.scroll_find("Cedar cue");ui.study_card_section("Overview");ui.scroll_find("X check-in:",exact=False)
            button("Home");ui.find("0 Coins")
        ui.launch_clean_qa();ui.find("Fresh Cedar")
        button("Chat with X",scroll=True);fill_chat_command("Evening review");button("Send message")
        ui.scroll_find("Next deadline: Cedar cue · "+cue_day)
        absent(title);absent("How is Cedar cue going?");ui.capture("native-card-cue-cold-dismissed")
        button("Close check-in");ui.find("Message X")
        chat_cue_day=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()+timedelta(days=1)
        fill_chat_command("Check in on project Cedar cue tomorrow");button("Send message")
        ui.scroll_find("Review check-in from Chat");ui.capture("native-chat-chosen-check-in-review")
        button("Save check-in date",scroll=True);ui.scroll_find("X check-in:",exact=False)
        button("Chat");ui.find("Message X")
        fill_chat_command("Show my X check-ins next 30 days");button("Send message")
        ui.scroll_find("Saved X check-ins · Next 30 days");ui.scroll_find("X check-in · Project")
        ui.scroll_find("No time reserved · No phone alert");ui.capture("native-chosen-check-in-calendar")
        button("Open Cedar cue · project check-in · "+str(chat_cue_day.day)+" "+chat_cue_day.strftime("%b %Y"),scroll=True)
        ui.scroll_find("Cedar cue");ui.scroll_find("Log progress");button("Chat");ui.find("Message X")
        fill_chat_command("What do I have tomorrow?");button("Send message")
        ui.scroll_find("Follow-up day · Cedar cue");button("Open Agenda timeline",scroll=True)
        button("Filter timeline sources",scroll=True);button("X check-ins",scroll=True)
        ui.scroll_find("Optional follow-up",exact=False);ui.capture("native-agenda-chosen-check-in")
        button("Open Cedar cue · X check-in · Project · Optional follow-up",scroll=True)
        ui.scroll_find("Cedar cue");ui.scroll_find("Log progress")
        button("Back to Timeline",scroll=True);button("← Chat");ui.find("Message X")
        button("Home");ui.find("0 Coins")
        button("Cards");card_library_filter("X check-ins");ui.scroll_find("Review your X check-ins")
        review_day=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
        ui.scroll_find("Upcoming check-ins" if chat_cue_day>review_day else "Today" if chat_cue_day==review_day else "Earlier check-ins")
        button("Open card: Cedar cue",scroll=True)
        ui.study_card_section("Overview");button("Review X check-in",scroll=True);ui.scroll_find("Review X check-in")
        ui.capture("native-ordinary-check-in-review");button("Clear check-in",scroll=True);button("Clear check-in date",scroll=True)
        ui.scroll_find("Cedar cue");button("Show all cards",scroll=True);ui.scroll_find("No active X check-ins in this group.")
        button("Home");ui.find("0 Coins")
        print("PASS: installed actual opted-in project cue, date-only Not today survives restart without reward.",flush=True)
    native_local_conversation()
    native_study_order()
    native_deadline_review()
    sign_out()


def restart_online_owner(owner,offline_capture):
    # 8a14176 and 6d50018 actually entered the correct offline read-only
    # Agenda after adb transport loss removed the fixture reverse mapping.
    # Preserve that evidence, restore only the confirmed missing fixture
    # listener and use normal read-only Refresh. Never resubmit a write.
    ui.launch_clean_qa()
    outcome=ui.wait_either([owner,"Agenda unavailable"])
    if outcome==owner:return
    ui.capture(offline_capture)
    restore_missing_fixture_reverse()
    button("Refresh")
    ui.find(owner,timeout=90)


def restart_online_care():
    restart_online_owner("Agenda Birch","private-care-restart-offline-transport")


def private_reminder_chat():
    def fill_care_command(value):
        # 5342c9a native artifact showed the launcher after the first
        # chat fill. Never dismiss via Back when platform IME state can
        # be stale; keep the actual Send target and verify exact text.
        fill_chat_command(value,dismiss_fallback=False)
    credentials(AGENDA_USER,"fixturepass123");ui.find("Agenda Birch");button("Chat with X",scroll=True)
    command="Private reminder: Synthetic private reminder tomorrow at 9 am"
    fill_care_command(command);button("Send message")
    ui.scroll_find("Private review from X.",exact=False)
    assert ui.editable_input("Medication name").get("text")=="Synthetic private reminder"
    assert ui.editable_input("Medication reminder time").get("text")=="09:00"
    assert not ui.editable_input("Dose as written").get("text"),"X must not infer a dose"
    ui.capture("private-reminder-chat-review");button("Cancel reminder",scroll=True);ui.find("Message X")
    fill_care_command(command);button("Send message");ui.scroll_find("Private review from X.",exact=False)
    fill("Dose as written","1",clear=True);fill("Dose unit","sample unit",clear=True)
    fill("Medication instruction source","Fictional test label",clear=True)
    ui.adb("shell","pm","grant",ui.PACKAGE,"android.permission.POST_NOTIFICATIONS")
    ui.adb("shell","cmd","appops","set",ui.PACKAGE,"SCHEDULE_EXACT_ALARM","allow")
    original_day=ui.editable_input("Medication start date").get("text")
    original_alarm=datetime.fromisoformat(original_day+"T09:00:00+00:00")
    button("Save reminder",scroll=True);ui.scroll_find("Your private reminder is saved on this device.",exact=False)
    ui.capture("private-reminder-redacted-chat-receipt")
    # Actual owner creates a distinct far-dated reminder, then explicitly
    # discloses only its time inside the future Saved Plan.
    future=(native_now().date()+timedelta(days=10))
    fill_care_command("Private reminder: Synthetic future private label on "+future.isoformat()+" at 8:15 am");button("Send message")
    ui.scroll_find("Private review from X.",exact=False)
    assert ui.editable_input("Medication reminder time").get("text")=="08:15"
    fill("Dose as written","1",clear=True);fill("Dose unit","sample unit",clear=True)
    fill("Medication instruction source","Fictional test label",clear=True)
    button("Save reminder",scroll=True);ui.scroll_find("Your private reminder is saved on this device.",exact=False)
    fill_care_command("Show my saved plan on "+future.strftime("%b %d, %Y"));button("Send message")
    ui.scroll_find("Private reminders");button("Show private reminder times",scroll=True)
    ui.scroll_find("08:15");ui.scroll_find("Private reminder")
    assert ui.matching_node(ui.ui_tree(),"Synthetic future private label",exact=False,checkable=False) is None
    ui.capture("native-later-private-reminder-time");button("Hide private reminder times",scroll=True)
    assert ui.matching_node(ui.ui_tree(),"08:15",exact=True,checkable=False) is None
    button("Chat");ui.find("Message X")
    fill_care_command("Open private reminders");button("Send message")
    button("Saved schedules");ui.find("Your instructions only");ui.capture("private-reminder-saved-entry")
    ui.scroll_find("Synthetic private reminder · Scheduled");ui.capture("private-reminder-saved-list")
    button("Paused & ended",scroll=True);ui.scroll_find("No reminders match this filter.")
    assert ui.matching_node(ui.ui_tree(),"Synthetic private reminder · Scheduled",exact=True,checkable=False) is None
    button("Active & future",scroll=True);ui.scroll_find("Synthetic private reminder · Scheduled")
    ui.capture("private-reminder-current-filter");button("All",scroll=True)
    # Verify the actual pending OS alarms, not just the saved schedule.
    independent_alarm=datetime.fromisoformat(future.isoformat()+"T08:15:00+00:00")
    def wait_medication_alarms(expected,stage):
        until=time.monotonic()+35
        while time.monotonic()<until:
            dump=ui.adb("shell","dumpsys","alarm").decode(errors="replace")
            def pending(at):
                pattern=r"RTC_WAKEUP[^\n]*origWhen "+str(int(at.timestamp()*1000))+r"\b[^\n]*"+re.escape(ui.PACKAGE)+r"\}"
                return bool(re.search(pattern,dump))
            if all(pending(at)==want for at,want in expected):
                (ui.OUTPUT/("medication-replacement-alarm-"+stage+".txt")).write_text(dump)
                return
            time.sleep(.4)
        (ui.OUTPUT/("medication-replacement-alarm-"+stage+"-failed.txt")).write_text(dump)
        raise AssertionError("Exact medication replacement alarms not confirmed: "+stage)
    wait_medication_alarms([(original_alarm,True),(independent_alarm,True)],"before")
    # Independently observed native alarm and redacted private registry review.
    button("Check pending private alerts",scroll=True);ui.scroll_find("Pending private alerts")
    summary=ui.scroll_find("verified pending alert",exact=False)
    assert re.match(r"^[1-9][0-9]* verified pending alerts?$",summary.get("text") or summary.get("content-desc") or ""), "No verified native private alert"
    ui.scroll_find(original_alarm.strftime("%-d %b %Y")+" · 09:00")
    ui.capture("native-private-pending-queue-before")
    button("Close private alert check",scroll=True)

    button("Replace reminder: Synthetic private reminder",scroll=True)
    ui.scroll_find("Original schedule · stays in history")
    assert not ui.editable_input("Dose as written").get("text"),"Replacement must not infer a dose"
    assert not ui.editable_input("Medication reminder time").get("text"),"Replacement must not infer a clock"
    fill("Medication name","Synthetic replacement reminder",clear=True)
    fill("Medication reminder time","18:10",clear=True)
    replacement_day=(native_now().date()+timedelta(days=2)).isoformat()
    fill("Medication start date",replacement_day,clear=True)
    button("Selected days",scroll=True)
    replacement_weekday=datetime.fromisoformat(replacement_day).strftime("%A")
    button(replacement_weekday,scroll=True)
    fill("Dose as written","written value",clear=True);fill("Dose unit","sample unit",clear=True)
    fill("Medication instruction source","New fictional label",clear=True)
    button("Review replacement",scroll=True);ui.scroll_find("New reminder · review before saving")
    ui.capture("native-medication-replacement-review");button("Confirm replacement",scroll=True)
    ui.scroll_find("Synthetic replacement reminder · Scheduled")
    ui.capture("native-medication-replacement-saved")
    button("Paused & ended",scroll=True);ui.scroll_find("Synthetic private reminder · Replaced")
    assert ui.matching_node(ui.ui_tree(),"Resume reminder: Synthetic private reminder",exact=True,checkable=False) is None
    ui.capture("native-medication-replacement-retired")
    replacement_alarm=datetime.fromisoformat(replacement_day+"T18:10:00+00:00")
    wait_medication_alarms([(original_alarm,False),(replacement_alarm,True),
        (replacement_alarm+timedelta(days=1),False),(replacement_alarm+timedelta(days=7),True),
        (independent_alarm,True)],"after-weekday")
    button("Check pending private alerts",scroll=True);ui.scroll_find("Pending private alerts")
    summary=ui.scroll_find("verified pending alert",exact=False)
    assert re.match(r"^[1-9][0-9]* verified pending alerts?$",summary.get("text") or summary.get("content-desc") or ""), "No verified native private alert"
    ui.scroll_find(replacement_alarm.strftime("%-d %b %Y")+" · 18:10")
    assert ui.matching_node(ui.ui_tree(),original_alarm.strftime("%-d %b %Y")+" · 09:00",exact=True,checkable=False) is None
    ui.capture("native-private-pending-queue-after")
    button("Close private alert check",scroll=True)

    # Create a fictional current-day reminder and two explicit outcomes. The
    # history review must preserve the original scheduled date and correction,
    # with no assumption from an empty date or model-generated instructions.
    button("Chat");ui.find("Message X")
    fill_care_command("Remind me to take my medicine called Synthetic history label today at 12:01 am");button("Send message")
    ui.scroll_find("Private review from X.",exact=False)
    history_day=ui.editable_input("Medication start date").get("text")
    fill("Dose as written","sample value",clear=True);fill("Dose unit","sample unit",clear=True)
    fill("Medication instruction source","Fictional history label",clear=True)
    button("Save reminder",scroll=True);ui.scroll_find("Your private reminder is saved on this device.",exact=False)
    fill_care_command("Review my medicine called Synthetic history label scheduled on "+history_day+" at 00:01");button("Send message")
    ui.scroll_find("Choose the saved reminder");button("Review Synthetic history label at 00:01",scroll=True);ui.scroll_find("00:01 · no entry")
    ui.capture("native-private-outcome-exact-review");button("Chat");ui.find("Message X")
    fill_care_command("Review my medicine called Synthetic history label scheduled on "+history_day+" at 00:01");button("Send message")
    button("Review Synthetic history label at 00:01",scroll=True);button("Not sure: Synthetic history label at 00:01",scroll=True)
    ui.scroll_find("Your private outcome is confirmed on this device.",exact=False)
    fill_care_command("Open private reminders");button("Send message");ui.scroll_find("00:01 · Not sure")
    button("Skipped: Synthetic history label at 00:01",scroll=True);ui.scroll_find("00:01 · Skipped · corrected")
    button("Chat");ui.find("Message X")
    fill_care_command("Show private reminder history on "+history_day);button("Send message")
    ui.scroll_find("2 recorded entries · includes corrections")
    ui.scroll_find("Synthetic history label · Skipped · correction")
    ui.scroll_find("Synthetic history label · Not sure")
    ui.capture("native-private-history-exact-date")
    button("Choose original scheduled date",scroll=True);fill("Original scheduled date",(datetime.fromisoformat(history_day)-timedelta(days=1)).date().isoformat(),clear=True,verify_focus=True)
    button("Show this date",scroll=True);ui.scroll_find("No recorded outcomes for these dates.")
    button("All dates",scroll=True);ui.scroll_find("2 recorded entries · includes corrections")
    button("Today’s reminders");button("Water & sleep log",scroll=True);ui.find("Daily care")
    ui.scroll_find("0 mL");button("Record water",scroll=True)
    assert re.fullmatch(r"[0-2][0-9]:[0-5][0-9]",ui.editable_input("Water time").get("text","")),"Actual water clock was not prefilled"
    water_day=ui.editable_input("Water date").get("text")
    def verify_exact_water_day(new_route=False):
        # Today is intentionally the real new day on a cold/help entry.
        # If the run crossed midnight, prove today is empty and explicitly
        # select the original record day rather than assuming "Today".
        if native_now().date().isoformat()!=water_day:
            if new_route:ui.scroll_find("0 mL")
            button("Choose record date",scroll=True)
            fill("View date",water_day,clear=True,verify_focus=True)
            button("Show date",scroll=True)
            ui.capture("native-care-reselected-exact-day")
        ui.scroll_find("250 mL")
    button("250 mL",scroll=True);button("Save care record",scroll=True);ui.scroll_find("250 mL")
    ui.capture("private-daily-care-water")
    restart_online_care();button("Health log",scroll=True);button("Water & sleep log",scroll=True)
    verify_exact_water_day(new_route=True);button("Water",scroll=True);ui.scroll_find("Water · 250 mL")
    ui.capture("private-daily-care-restart")
    button("7-day history",scroll=True);ui.scroll_find("Your 7-day history")
    ui.scroll_find("250 mL");ui.scroll_find("1 of 7 dates");ui.scroll_find("Not logged")
    assert ui.matching_node(ui.ui_tree(),"Record water",exact=True,checkable=False) is None,"Day actions must not crowd the private history"
    ui.capture("private-daily-care-week-history")
    button("Earlier 7 days",scroll=True);ui.scroll_find("0 of 7 dates")
    assert ui.matching_node(ui.ui_tree(),"250 mL",exact=True,checkable=False) is None,"Earlier empty week must not display the current week's amount"
    button("Latest 7 days",scroll=True);ui.scroll_find("250 mL")
    button("Day",scroll=True);verify_exact_water_day();ui.scroll_find("Water · 250 mL")
    ui.capture("private-daily-care-week-return")
    button("Health log");button("Home");button("Help",scroll=True);button("Water & sleep log",scroll=True);ui.find("Daily care");verify_exact_water_day(new_route=True);ui.capture("private-daily-care-help-route");button("Help");ui.find("Help");button("Home");button("Chat with X",scroll=True)
    fill_care_command("I drank 125 mL of water now");button("Send message")
    ui.scroll_find("Private review from Chat.",exact=False)
    assert ui.editable_input("Amount (mL)").get("text")=="125"
    exact_care_day=ui.editable_input("Water date").get("text")
    ui.capture("private-care-chat-review");button("Save care record",scroll=True)
    ui.scroll_find("Water · 125 mL");ui.capture("private-care-chat-saved")
    button("Chat");ui.scroll_find("Your care record is saved privately on this device.",exact=False)
    fill_chat_command("How much water did I drink on "+exact_care_day+"?");button("Send message")
    ui.find("Daily care");ui.scroll_find("Water · 125 mL")
    ui.capture("native-private-care-date-from-chat")
    button("Chat");ui.find("Message X")
    fill_chat_command("Show my water and sleep history ending on "+exact_care_day);button("Send message")
    ui.scroll_find("Your 7-day history")
    end=datetime.fromisoformat(exact_care_day)
    start=end-timedelta(days=6)
    ui.scroll_find(start.strftime("%-d %b %Y")+" – "+end.strftime("%-d %b %Y"))
    ui.capture("native-private-care-history-from-chat")
    # Explicitly requested duration uses the same actual local records, not a
    # generated weekly summary. Keep the dated original and range on return.
    button("14 days",scroll=True);ui.scroll_find("Your 14-day history")
    ui.scroll_find((end-timedelta(days=13)).strftime("%-d %b %Y")+" – "+end.strftime("%-d %b %Y"))
    ui.scroll_find("Dates 1–7 of 14");button("Older dates in this period",scroll=True)
    ui.scroll_find("Dates 8–14 of 14");ui.capture("native-private-care-14-day-older")
    button("Newer dates in this period",scroll=True);ui.scroll_find("Dates 1–7 of 14")
    button("30 days",scroll=True);ui.scroll_find("Your 30-day history")
    ui.scroll_find((end-timedelta(days=29)).strftime("%-d %b %Y")+" – "+end.strftime("%-d %b %Y"))
    ui.capture("native-private-care-30-day")
    button("Chat");ui.find("Message X")
    fill_chat_command("Show my daily care history for the last 14 days ending on "+exact_care_day);button("Send message")
    ui.scroll_find("Your 14-day history")
    ui.scroll_find((end-timedelta(days=13)).strftime("%-d %b %Y")+" – "+end.strftime("%-d %b %Y"))
    assert ui.matching_node(ui.ui_tree(),"Record water",exact=True,checkable=False) is None,"Period read must not open an editor"
    button("Chat");ui.find("Message X")
    fill_care_command("I had lunch now");button("Send message")
    ui.scroll_find("Record meal");assert ui.editable_input("Meal date").get("text")==exact_care_day
    assert re.fullmatch(r"[0-2][0-9]:[0-5][0-9]",ui.editable_input("Meal time").get("text",""))
    ui.capture("native-private-meal-review");button("Save care record",scroll=True);ui.scroll_find("1 meal recorded")
    button("Chat");ui.find("Message X")
    fill_chat_command("Show my meal log on "+exact_care_day);button("Send message")
    ui.find("Daily care");ui.scroll_find("Lunch");ui.scroll_find("1 meal recorded");ui.capture("native-private-meal-saved")
    button("Chat");ui.find("Message X")
    fill_care_command("Morning check-in");button("Send message");ui.find("Morning check-in")
    ui.find("Save private check-in");ui.find("How are you starting today?");ui.find("Energy low");ui.capture("native-morning-reflection-first")
    assert ui.matching_node(ui.ui_tree(),"Message X",exact=True,checkable=False) is None, "Hidden Chat composer is not accessible during the check-in"
    button("Energy low",scroll=True);fill("Private check-in note","Need quiet time",clear=True)
    button("Review yesterday in Day history",scroll=True);ui.scroll_find("Saved Agenda history")
    ui.capture("morning-yesterday-history");button("← Chat")
    assert ui.editable_input("Private check-in note").get("text")=="Need quiet time"
    button("Show personal day",scroll=True);ui.scroll_find("375 mL logged");ui.scroll_find("Prayer location needed")
    button("Open water & sleep log",scroll=True);ui.scroll_find("375 mL")
    button("Chat");ui.scroll_find("375 mL logged");assert ui.editable_input("Private check-in note").get("text")=="Need quiet time"
    ui.capture("personal-day-review");button("Hide personal day",scroll=True)
    button("Close check-in");ui.find("Leave this unfinished check-in?");button("Keep editing")
    assert ui.editable_input("Private check-in note").get("text")=="Need quiet time"
    ui.capture("focused-morning-review");button("Save private check-in");ui.find("Check-in saved on this device.")
    button("Close check-in");ui.scroll_find("Saved your private check-in on this device.",exact=False)
    fill_care_command("Daily review history");button("Send message");ui.scroll_find("Need quiet time");ui.scroll_find("Saved in UTC")
    button("Evening",scroll=True);ui.scroll_find("No saved check-ins match this filter.")
    assert ui.matching_node(ui.ui_tree(),"Need quiet time",exact=True,checkable=False) is None
    button("Morning",scroll=True);ui.scroll_find("Need quiet time");ui.capture("focused-checkin-history")
    button("Close check-in");button("Home")
    button("Progress journal",scroll=True);button("Day by day");button("Days with records",scroll=True)
    check_day=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).strftime("%-d %b %Y")
    absent("Need quiet time");button("Read saved check-ins for "+check_day,scroll=True);ui.scroll_find("Need quiet time")
    ui.capture("native-journal-private-reflection");button("Hide saved check-ins for "+check_day,scroll=True);absent("Need quiet time")
    button("Home");sign_out()
    print("PASS: installed private reminder handoff, exact schedule, focused care review/restart and focused private morning review/history; no inferred dose.",flush=True)


def visible_memory_consent():
    # 862bcab actual XML exposed only 13px of the switch above the sticky
    # footer. Scroll the real viewport before enforcing the same 44px rule.
    for down in (True,False):
        for _ in range(6):
            tree=ui.ui_tree()
            node=ui.matching_node(tree,"Let X use this in chat",exact=True,checkable=True,min_height=44)
            if node is not None:return node
            if not ui.swipe_agenda_list(tree,down=down):break
    raise AssertionError("Consent row must be a real large switch")


def focused_memory():
    # Normal installed X chat handoff; no cloud opt-in or real data.
    credentials(AGENDA_USER,"fixturepass123");ui.find("Agenda Birch");button("Chat with X",scroll=True)
    note="Native private memory QA"
    fill("Message X","Remember for study: "+note,clear=True);button("Send message")
    ui.find("New memory");assert ui.editable_input("Memory note").get("text")==note
    button("Chat");ui.find("Leave this unfinished note?")
    button("Keep editing");assert ui.editable_input("Memory note").get("text")==note
    fill("Memory note",note,clear=True,dismiss=False,verify_focus=True)
    button("Hide keyboard");assert ui.editable_input("Memory note").get("text")==note
    ui.capture("memory-private-edit")
    button("Save memory",scroll=True);ui.scroll_find(note);ui.scroll_find("Not used in chat")
    button("Filter notes",scroll=True);button("Chat enabled",scroll=True);ui.scroll_find("No notes match this view.")
    button("Chat disabled",scroll=True);ui.scroll_find(note)
    button("Clear filters",scroll=True);button("Hide filters",scroll=True);ui.scroll_find(note)
    ui.capture("memory-device-library")
    button("Chat");fill("Message X","What do you remember about my study?",clear=True);button("Send message")
    ui.scroll_find("No current notes are enabled for chat in that selection.")
    fill("Message X","What do you remember about native memory QA?",clear=True);button("Send message")
    ui.scroll_find("I couldn’t find a current chat-enabled note matching that topic. You can check X’s memory.")
    restart_online_owner("Agenda Birch","native-private-memory-restart-offline-transport");button("Chat with X",scroll=True);button("X’s memory")
    ui.scroll_find(note);button("Edit memory",scroll=True);assert ui.editable_input("Memory note").get("text")==note
    button("Save memory",scroll=True);ui.scroll_find("No changes to save.")
    button("Edit memory",scroll=True)
    consent=visible_memory_consent()
    assert consent.get("checked")=="false" and consent.get("clickable")=="true"
    bounds=ui.visible_bounds(consent);assert bounds and bounds[3]-bounds[1]>=44,"Consent row must be a real large switch"
    ui.touch(consent)
    assert visible_memory_consent().get("checked")=="true"
    button("Save memory",scroll=True);ui.scroll_find("Can be used in chat")
    button("Chat");fill("Message X","What do you remember about native memory QA?",clear=True);button("Send message");ui.scroll_find(note)
    button("Review memory note 1",scroll=True);ui.find("Edit saved note");assert ui.editable_input("Memory note").get("text")==note;ui.capture("memory-topic-exact-review")
    button("Cancel",scroll=True);ui.scroll_find(note)
    button("Turn off all chat access",scroll=True);ui.find("Turn off chat access?")
    button("Keep chat access");ui.scroll_find("Can be used in chat")
    button("Turn off all chat access",scroll=True);button("Turn off chat access");ui.scroll_find("Chat access is off for all device notes.",exact=False);ui.scroll_find("Not used in chat")
    button("Chat");fill("Message X","What do you remember about native memory QA?",clear=True);button("Send message");ui.scroll_find("I couldn’t find a current chat-enabled note matching that topic. You can check X’s memory.")
    button("X’s memory");ui.scroll_find(note)
    button("Forget memory",scroll=True);ui.find("Forget this exact note?");button("Keep memory",scroll=True);ui.scroll_find(note)
    button("Forget memory",scroll=True);button("Confirm forget",scroll=True);ui.scroll_find("No saved memories yet.")
    ui.capture("memory-forgotten")
    # Multiple explicit notes have a real private review, not a combined
    # transcript or a silent planner write. Keep one chat permission off.
    button("Chat")
    fill("Message X","Remember these: study: Native batch practice; rest: Native batch quiet",clear=True);button("Send message")
    ui.find("Review your notes")
    assert ui.editable_input("Memory note 1").get("text")=="Native batch practice"
    ui.scroll_find("Let X use note 1 in chat");first=ui.find("Let X use note 1 in chat",checkable=True)
    assert first.get("checked")=="false"
    button("Let X use note 1 in chat",scroll=True)
    assert ui.find("Let X use note 1 in chat",checkable=True).get("checked")=="true"
    ui.scroll_find("Let X use note 2 in chat");second=ui.find("Let X use note 2 in chat",checkable=True)
    assert second.get("checked")=="false"
    ui.capture("memory-multi-note-review")
    button("Save 2 notes");ui.scroll_find("2 notes saved on this device.",exact=False)
    button("Chat");fill("Message X","What do you remember about my study?",clear=True);button("Send message")
    ui.scroll_find("From your saved notes: Native batch practice")
    fill("Message X","What do you remember about my rest?",clear=True);button("Send message")
    ui.scroll_find("No current notes are enabled for chat in that selection.")
    button("X’s memory");ui.scroll_find("Native batch quiet")
    ui.capture("memory-multi-note-saved")
    # X can now open an exact private note control without echoing its
    # text into ordinary Chat. Existing all-off and manual forget checks
    # above remain independent.
    button("Chat")
    fill_chat_command("Pause memory in chat: Native batch practice",dismiss_fallback=False);button("Send message")
    ui.scroll_find("Pause one note?");ui.capture("native-memory-pause-review")
    button("Keep notes unchanged");ui.find("Message X")
    fill_chat_command("Pause memory in chat: Native batch practice",dismiss_fallback=False);button("Send message")
    button("Turn off chat access for selected note");ui.scroll_find("Chat access paused");button("Return to X")
    fill_chat_command("What do you remember about my study?",dismiss_fallback=False);button("Send message")
    ui.scroll_find("No current notes are enabled for chat in that selection.")
    fill_chat_command("Forget memory: Native batch quiet",dismiss_fallback=False);button("Send message")
    ui.scroll_find("Forget one note?");button("Keep notes unchanged");ui.find("Message X")
    fill_chat_command("Forget memory: Native batch quiet",dismiss_fallback=False);button("Send message")
    button("Confirm forget selected note");ui.scroll_find("Device note forgotten");ui.capture("native-memory-exact-forgotten")
    button("Return to X");button("X’s memory");ui.scroll_find("Native batch practice");ui.scroll_find("Not used in chat");absent("Native batch quiet")
    button("Forget memory",scroll=True);button("Confirm forget",scroll=True);ui.scroll_find("No saved memories yet.")
    # Personal context has its own category and no default chat permission.
    button("Chat")
    fill_chat_command("Remember for personal: Native puzzle preference",dismiss_fallback=False);button("Send message")
    ui.find("New memory");assert ui.editable_input("Memory note").get("text")=="Native puzzle preference"
    ui.scroll_find("Interests, preferences and personal context.",exact=False)
    ui.scroll_find("Let X use this in chat")
    assert ui.find("Let X use this in chat",checkable=True).get("checked")=="false"
    ui.capture("native-personal-memory-editor")
    button("Save memory",scroll=True);ui.scroll_find("Personal · Preference");ui.scroll_find("Native puzzle preference")
    button("Chat");fill_chat_command("What do you remember about my interests?",dismiss_fallback=False);button("Send message")
    ui.scroll_find("No current notes are enabled for chat in that selection.")
    button("X’s memory");ui.scroll_find("Native puzzle preference");button("Edit memory",scroll=True)
    button("Let X use this in chat",scroll=True);button("Save memory",scroll=True);ui.scroll_find("Can be used in chat")
    button("Chat");fill_chat_command("What do you remember about my interests?",dismiss_fallback=False);button("Send message")
    assert_result_keyboard_closed();ui.scroll_find("From your saved notes: Native puzzle preference");ui.capture("native-personal-memory-recall")
    fill_chat_command("Find my saved notes about puzzle preference",dismiss_fallback=False);button("Send message")
    assert_result_keyboard_closed();ui.scroll_find("Native puzzle preference");button("Review memory note 1",scroll=True);ui.find("Edit saved note");ui.capture("native-personal-topic-review");button("Cancel",scroll=True)
    ui.scroll_find("Native puzzle preference");button("Forget memory",scroll=True);button("Confirm forget",scroll=True);ui.scroll_find("No saved memories yet.")
    button("Chat");button("Home");sign_out()
    print("PASS: installed focused device memory from X, draft keep, private save/readback, cold restore, no-op and explicit forget; personal category and consent.",flush=True)


def focused_achievements():
    # Installed navigation and explicit draft leave, using fictional private text only.
    credentials(AGENDA_USER,"fixturepass123");ui.find("Agenda Birch");button("Achievements",scroll=True)
    ui.scroll_find("Earned milestones")
    button("My memories",scroll=True);ui.scroll_find("Personal achievements")
    button("New achievement");fill("Achievement title","Native achievement QA",clear=True)
    button("Milestones",scroll=True);ui.find("Leave this unfinished memory?")
    button("Keep working");assert ui.editable_input("Achievement title").get("text")=="Native achievement QA"
    ui.capture("achievement-private-draft-kept")
    button("Milestones",scroll=True);button("Discard and continue");ui.scroll_find("Earned milestones")
    button("My styles",scroll=True);button("Themes",scroll=True);ui.scroll_find("Choose the colors of your LifeQuest screens.",exact=False)
    ui.capture("achievement-style-shelf")
    button("My memories",scroll=True);ui.scroll_find("Personal achievements")
    button("Written memories",scroll=True);ui.scroll_find("Written memories")
    button("Write a memory",scroll=True);fill("Written memory title","Native written moment",clear=True)
    fill("Written memory note","A small fictional success, kept without photo.",clear=True)
    button("Review written memory",scroll=True);ui.scroll_find("Review your written memory")
    ui.scroll_find("Native written moment");ui.capture("native-written-memory-review")
    button("Keep written memory",scroll=True);ui.scroll_find("Written memory saved. Nothing was awarded.")
    ui.scroll_find("Native written moment");ui.capture("native-written-memory-saved")
    button("Back to written memories",scroll=True);button("Open written memory: Native written moment",scroll=True)
    button("Remove written memory",scroll=True);ui.scroll_find("Remove this note?",exact=False)
    button("Keep written memory",scroll=True);button("Remove written memory",scroll=True);button("Confirm remove written memory",scroll=True)
    ui.scroll_find("Written memory removed from this device.");button("Back to photo memories",scroll=True)
    ui.scroll_find("Personal achievements");button("Home");ui.find("0 Coins")
    button("Chat",scroll=True);fill_chat_command("Keep a written memory: Native private moment | The demo worked.",dismiss_fallback=False);button("Send message")
    ui.find("Private notes");ui.scroll_find("New written memory")
    assert ui.editable_input("Written memory title").get("text")=="Native private moment"
    assert ui.editable_input("Written memory note").get("text")=="The demo worked."
    button("Chat");ui.find("Leave this written memory?");button("Keep writing")
    button("Review written memory",scroll=True);ui.scroll_find("Review your written memory");ui.capture("native-chat-written-memory-review")
    button("Keep written memory",scroll=True);ui.scroll_find("Written memory saved. Nothing was awarded.");button("Chat")
    ui.scroll_find("Written memory saved privately. No task or reward changed.")
    fill_chat_command("Show my written memories",dismiss_fallback=False);button("Send message")
    button("Open written memory: Native private moment",scroll=True);ui.scroll_find("The demo worked.")
    button("Remove written memory",scroll=True);button("Confirm remove written memory",scroll=True);ui.scroll_find("Written memory removed from this device.")
    button("Chat");button("Home");ui.find("0 Coins")
    # The installed fictional account has no photo memory. The ordinary
    # work-card evidence route must not invent one from written memories or
    # milestones, and closing the focused shelf restores the Records tools.
    deadline=(native_now().date()+timedelta(days=4)).isoformat()
    button("Chat with X",scroll=True);fill_exact("Message X","I have Native memory evidence exam on "+deadline);button("Send message")
    ui.scroll_find("Review what’s on your plate");button("Save selected cards",scroll=True)
    ui.scroll_find("Saved 1 new card.",exact=False);button("Open project cards",scroll=True)
    button("Open card: Native memory evidence exam",scroll=True);ui.study_card_section("Records")
    button("Open achievement evidence",scroll=True);ui.scroll_find("No achievement references on this card yet.")
    button("Choose an achievement memory",scroll=True);ui.scroll_find("No matching unlinked photo memories.")
    ui.capture("native-achievement-reference-empty")
    button("Back to achievement references",scroll=True);button("Hide achievement evidence",scroll=True)
    ui.scroll_find("Progress history");button("Home");ui.find("0 Coins");sign_out()
    print("PASS: installed focused achievements and X written memory review, authored seed, guarded cancel, private return, exact removal, empty work-card photo reference and unchanged wallet.",flush=True)



def select_previous_activity_date(latest_range,older_range,label):
    """Select the exact saved radio on the previous visible calendar page.
    The 6ae641e native failure ended on the newest page after the prior
    range check and generic scroll search. Require the page and its radio
    in the same stable hierarchy. Never tap an unverified date or replay
    a write.
    """
    ui.scroll_find(latest_range)
    button("Earlier activity dates",scroll=True)
    attempts=1
    stable=0
    deadline=time.monotonic()+35
    while time.monotonic()<deadline:
        tree=ui.ui_tree()
        old=ui.matching_node(tree,older_range,exact=True,checkable=False)
        target=ui.matching_node(tree,label,exact=True,checkable=True,min_height=44)
        if old is not None and target is not None and target.get("enabled")=="true":
            stable+=1
            if stable>=2:
                ui.touch(target)
                selected_deadline=time.monotonic()+10
                while time.monotonic()<selected_deadline:
                    chosen=ui.find(label,checkable=True,timeout=3)
                    if chosen.get("checked")=="true":
                        ui.find(older_range)
                        return
                    time.sleep(.2)
                raise AssertionError("Exact calendar radio did not become selected")
        else:
            stable=0
            # Only retry the proven read-only arrow if the exact newest page
            # still occupies the same viewport after a quiet settle.
            if attempts<2 and ui.matching_node(tree,latest_range,exact=True,checkable=False) is not None:
                time.sleep(.8)
                confirm=ui.ui_tree()
                arrow=ui.matching_node(confirm,"Earlier activity dates",exact=True,checkable=False,min_height=44)
                if ui.matching_node(confirm,latest_range,exact=True,checkable=False) is not None and arrow is not None and arrow.get("enabled")=="true":
                    ui.touch(arrow);attempts+=1
        time.sleep(.25)
    raise AssertionError(f"Exact prior calendar date {label!r} was not actionable on {older_range!r}")


def focused_first_plan():
    # Real installed optional first plan through Help; all inputs are fictional.
    credentials(AGENDA_USER,"fixturepass123");ui.find("Agenda Birch")
    button("Chat with X",scroll=True);fill("Message X","What did I do 12 days ago?",clear=True);button("Send message")
    ui.find("Day history");ui.scroll_find("Birch archived history");ui.scroll_find("Older saved records")
    ui.capture("native-exact-older-history")
    button("Jump to date",scroll=True)
    assert ui.editable_input("History date").get("text")== (native_now().date()-timedelta(days=12)).isoformat()
    button("Cancel date jump",scroll=True);button("← Chat");ui.find("Message X")
    # Returning after a gap does not load missed records until the user chooses.
    fill_chat_command("I missed three days",dismiss_fallback=False);button("Send message")
    assert_result_keyboard_closed();ui.scroll_find("A small fresh start");ui.capture("native-return-choice-keyboard-clear")
    button("Review the last 3 days",scroll=True)
    ui.find("Day history");ui.scroll_find("A little perspective");ui.scroll_find("Plan or rest today")
    ui.scroll_find("No saved task entries (not proof of an empty day).")
    day=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    for distance in (1,2,3):
        target=(day-timedelta(days=distance)).strftime("%-d %b %Y")
        ui.scroll_find("Review "+target)
    ui.capture("native-three-day-recovery")
    button("Review "+(day-timedelta(days=2)).strftime("%-d %b %Y"),scroll=True)
    ui.scroll_find("Saved Agenda history");ui.capture("native-recovery-exact-selected-day")
    button("← Chat");ui.find("Message X")
    fill_chat_command("What did I do last week?",dismiss_fallback=False);button("Send message")
    assert_result_keyboard_closed();ui.scroll_find("Choose a period");ui.capture("native-period-choice-keyboard-clear")
    button("14 days",scroll=True)
    ui.find("Progress journal");assert ui.find("14 days",checkable=True).get("checked")=="true"
    ui.scroll_find("Your activity")
    calendar_today=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    def activity_range(first,last):
        start=first.strftime("%-d %b") if first.year==last.year else first.strftime("%-d %b %Y")
        return start+" – "+last.strftime("%-d %b %Y")
    latest_range=activity_range(calendar_today-timedelta(days=6),calendar_today)
    older_range=activity_range(calendar_today-timedelta(days=13),calendar_today-timedelta(days=7))
    activity_date=(calendar_today-timedelta(days=12)).strftime("%-d %b %Y")
    # Capture the actual, exposed newest page before the physical tap. The
    # 86f08ede failure ended on this page despite two enabled-arrow attempts.
    ui.scroll_find(latest_range)
    ui.capture("native-progress-latest-before-arrow")
    (ui.OUTPUT / "native-progress-latest-before-arrow.xml").write_bytes(ET.tostring(ui.ui_tree()))
    exact_activity_label=activity_date+": 1 checked, 0 left open, 0 skipped; No study minutes logged"
    select_previous_activity_date(latest_range,older_range,exact_activity_label)
    ui.capture("native-progress-prior-page-selected")
    (ui.OUTPUT / "native-progress-prior-page-selected.xml").write_bytes(ET.tostring(ui.ui_tree()))
    # The inactive native scrollable panel must not intercept the active
    # calendar when explicitly returning to Overview. Preserve the selected
    # prior date and period; no new user data is written.
    button("Day by day");ui.scroll_find("All calendar dates")
    button("Overview");ui.scroll_find(older_range)
    assert ui.find(exact_activity_label,checkable=True).get("checked")=="true"
    assert ui.find("14 days",checkable=True).get("checked")=="true"
    ui.capture("native-progress-prior-page-tab-return")
    ui.scroll_find("1 checked, 0 left open, 0 skipped");ui.capture("native-progress-activity-calendar")
    button("Open saved records for "+activity_date,scroll=True);ui.scroll_find("Birch archived history")
    button("← Journal");assert ui.find("14 days",checkable=True).get("checked")=="true"
    ui.scroll_find("1 checked, 0 left open, 0 skipped")
    ui.scroll_find("Agenda records");ui.scroll_find("Checked");ui.capture("native-progress-exact-period")
    button("Day by day");date=native_now().date()-timedelta(days=12)
    label="View saved tasks for "+date.strftime("%d %b %Y").lstrip("0")
    button(label,scroll=True);ui.scroll_find("Birch archived history")
    button("← Journal");assert ui.find("14 days",checkable=True).get("checked")=="true"
    button("Chat");ui.find("Message X")
    fill_chat_command("What did I finish this week?",dismiss_fallback=False);button("Send message")
    ui.find("Progress journal");assert ui.find("This week",checkable=True).get("checked")=="true"
    week_today=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    monday=week_today-timedelta(days=week_today.weekday())
    ui.scroll_find(activity_range(monday,week_today))
    assert ui.find("Earlier activity dates").get("enabled")=="false"
    assert ui.find("Later activity dates").get("enabled")=="false"
    ui.capture("native-progress-current-calendar-week")
    button("Day by day");ui.scroll_find("All calendar dates")
    button("Overview");ui.scroll_find(activity_range(monday,week_today))
    assert ui.find("This week",checkable=True).get("checked")=="true"
    if os.environ.get("LIFEQUEST_QA_NATIVE_WALLET_HISTORY")=="1":
        button("Coin history");ui.find("Page 1 · 10 receipts");ui.find("0 Coins")
        ui.scroll_find("-1 Coins");ui.capture("native-wallet-page-one")
        for index in (2,3,4):
            button("Older receipts");ui.find(f"Page {index} · 10 receipts")
        ui.scroll_find("Streak grace purchase");ui.scroll_find("-31 Coins")
        ui.capture("native-wallet-beyond-thirty")
        button("Older receipts");ui.find("Page 5 · 7 receipts")
        ui.scroll_find("+47 Coins");assert ui.find("Older receipts").get("enabled")=="false"
        ui.find("0 Coins");ui.capture("native-wallet-oldest-fixed-controls")
        button("Newer receipts");ui.find("Page 4 · 10 receipts")
        button("Refresh Coin history");ui.find("Page 1 · 10 receipts");ui.find("0 Coins")
        button("Hide Coin history");ui.find("This week",checkable=True)
        print("PASS: installed Coin history opens all 47 fictional receipts, exact older/newer, fixed controls and unchanged saved balance",flush=True)
    button("Chat");ui.find("Message X")
    button("Home");ui.find("Agenda Birch")
    def open_plan(check_guide=False):
        button("Help",scroll=True);ui.find("LIFEQUEST GUIDE")
        if check_guide:
            button("Study");ui.find("Study in your own rhythm")
            ui.capture("native-guide-study")
            button("X & room");ui.find("Spend a moment with X")
            button("Daily life");ui.find("Make room for today")
        button("First plan",scroll=True);ui.find("First plan")
    # An actual existing exam is a separate saved record, not a duplicate
    # goal to manufacture in the optional starter plan.
    button("Cards");button("New card");button("Exam")
    fill("Card name","Native first plan exam",clear=True);button("Save card",scroll=True)
    ui.scroll_find("Native first plan exam");button("Home");ui.find("Agenda Birch")
    open_plan(check_guide=True);button("Start optional plan",scroll=True)
    fill("First task","First plan Native QA",clear=True)
    # Validate the authored widget text before leaving so input-method behavior is not confused with storage loss.
    assert ui.editable_input("First task").get("text")=="First plan Native QA"
    ui.capture("native-first-plan-before-header-leave")
    # Optional initial commitment uses the actual protected-time store, not a second
    # onboarding schedule. Saving it does not submit the unfinished first task.
    button("Time");ui.scroll_find("Time you need to keep free")
    ui.capture("native-first-plan-protected-choice");button("Set protected time",scroll=True)
    ui.find("Your time");button("Add window")
    button("Rest",scroll=True);fill("Window name","Native first plan rest",clear=True)
    button("One time",scroll=True)
    fill("Window start","23:00",clear=True);fill("Window minutes","20",clear=True)
    button("Save window");ui.scroll_find("Native first plan rest")
    ui.capture("native-first-plan-protected-saved");button("First plan")
    assert ui.editable_input("First task").get("text")=="First plan Native QA"
    button("Time");button("Set protected time",scroll=True);ui.scroll_find("Native first plan rest")
    button("Remove Native first plan rest",scroll=True);button("Confirm remove window",scroll=True)
    button("First plan");assert ui.editable_input("First task").get("text")=="First plan Native QA"
    # The normal header leave uses the actual saved draft, not a separate test hook.
    button("Home");ui.find("Agenda Birch");open_plan()
    assert ui.editable_input("First task").get("text")=="First plan Native QA"
    button("Routine");fill("Routine name","Native first plan habit",clear=True)
    day=(native_now()+timedelta(hours=5)).strftime("%A")
    button("Routine "+day,scroll=True)
    button("Task");assert ui.editable_input("First task").get("text")=="First plan Native QA"
    ui.capture("native-first-plan-focused-task")
    button("Goal");fill("Goal name","Native first plan",clear=True)
    button("Review first plan",scroll=True);ui.scroll_find("A matching goal is already in Cards.",exact=False)
    ui.capture("native-first-plan-duplicate-goal")
    button("Leave goal out",scroll=True)
    button("Task");assert ui.editable_input("First task").get("text")=="First plan Native QA"
    button("Review first plan",scroll=True);ui.scroll_find("First plan Native QA")
    ui.scroll_find("Native first plan habit");ui.capture("native-first-plan-review")
    button("Leave for later");ui.find("Agenda Birch")
    ui.launch_clean_qa();ui.find("Agenda Birch");open_plan()
    ui.scroll_find("First plan Native QA");button("Confirm first plan",scroll=True)
    ui.scroll_find("Your plan is saved");ui.scroll_find("✓ Saved in Agenda")
    ui.capture("native-first-plan-confirmed")
    button("Open Agenda",scroll=True);ui.scroll_find("First plan Native QA",exact=False)
    button("← Home");ui.find("Agenda Birch");sign_out()
    print("PASS: installed focused first-plan tabs, immediate header leave, cold reviewed recovery and canonical confirmed Agenda task.",flush=True)


def result_composer_clear(tree,display_height):
    # Real 27aa73f artifact has a completely dismissed keyboard and visible
    # Close/Open buttons, despite stale mInputShown=true in the IME dump.
    # Require actual unfocused composer and full-height app geometry instead.
    nodes=[node for node in tree.iter("node") if node.get("class")=="android.widget.EditText"
           and node.get("content-desc")=="Message X" and node.get("package")==ui.PACKAGE]
    if len(nodes)!=1 or nodes[0].get("focused")!="false":return False
    bounds=ui.visible_bounds(nodes[0])
    return bool(bounds and bounds[3]>=display_height*.85 and bounds[3]<=display_height)


def month_result_keyboard_clear(tree,display_height):
    """Verify the exact full-screen month review, where Chat is hidden.

    On actual API36 artifacts from 3075e0a and c31c8c3, the thread is
    intentionally removed from accessibility, the month panel occupies the
    restored viewport [0,86][320,616] on a 640px display, and there is no
    composer node. The default composer assertion is correct for an inline
    result, not this focused route. Require the actual route, visible header
    and controls, no exposed composer/focused editor/IME and full geometry.
    """
    nodes=list(tree.iter("node"))
    if any((n.get("package","").lower().endswith("inputmethod") or
            ".inputmethod." in n.get("package","").lower()) and ui.visible_bounds(n) for n in nodes):return False
    if any(n.get("class")=="android.widget.EditText" and
           (n.get("focused")=="true" or n.get("content-desc")=="Message X") for n in nodes):return False
    def unique(scope,*,resource=None,text=None,description=None):
        matches=[n for n in scope.iter("node") if n.get("package")==ui.PACKAGE and ui.visible_bounds(n) and
                 (resource is None or n.get("resource-id")==resource) and
                 (text is None or n.get("text")==text) and
                 (description is None or n.get("content-desc")==description)]
        return matches[0] if len(matches)==1 else None
    # The app live-accessibility snapshot flattens these nodes into the
    # same real route stage (the standard UIAutomator tree may nest them).
    stage=unique(tree,resource="lifequest-route-stage")
    if stage is None:return False
    chat=unique(stage,resource="x-chat-screen")
    if chat is None:return False
    header=unique(stage,resource="blue-hour-screen-header")
    panel=unique(stage,resource="month-life-overview")
    if header is None or panel is None:return False
    close=unique(stage,description="Close 30-day overview")
    title=unique(stage,text="30-day overview")
    next_date=unique(stage,description="Next seven dates")
    previous_date=unique(stage,description="Previous seven dates")
    if close is None or title is None or next_date is None or previous_date is None:return False
    if close.get("enabled")!="true":return False
    cr=ui.visible_bounds(chat);hr=ui.visible_bounds(header);pr=ui.visible_bounds(panel)
    sr=ui.visible_bounds(stage)
    if not cr or not hr or not pr or sr!=cr:return False
    # Same full-height lower-bound used by the inline assertion; additionally
    # require both the exact content surface and its containing Chat viewport
    # to extend to the same restored bottom. A keyboard-clipped panel fails.
    if not (cr[1]<=display_height*.15 and cr[3]>=display_height*.85 and cr[3]<=display_height and
            hr[1]==cr[1] and pr[1]==hr[3] and pr[3]==cr[3] and pr[3]-pr[1]>=display_height*.65):
        return False
    def within(node,bounds):
        x,y,r,b=ui.visible_bounds(node)
        return bounds[0]<=x<r<=bounds[2] and bounds[1]<=y<b<=bounds[3]
    return within(close,hr) and within(title,hr) and within(next_date,pr) and within(previous_date,pr)


def assert_result_keyboard_closed(*,focused_month=False):
    display=ui.adb("shell","wm","size").decode(errors="replace")
    sizes=re.findall(r"size:\s*(\d+)x(\d+)",display)
    assert sizes,"Cannot verify emulator display geometry"
    height=int(sizes[-1][1])
    until=time.monotonic()+15
    while time.monotonic()<until:
        tree=ui.ui_tree()
        if (month_result_keyboard_clear(tree,height) if focused_month else result_composer_clear(tree,height)):return
        time.sleep(.25)
    raise AssertionError("Review/result did not release composer focus or restore the full viewport")


def assert_focused_deadline_keyboard_closed():
    display=ui.adb("shell","wm","size").decode(errors="replace")
    sizes=re.findall(r"size:\s*(\d+)x(\d+)",display)
    assert sizes,"Cannot verify emulator display geometry"
    height=int(sizes[-1][1]);until=time.monotonic()+15
    while time.monotonic()<until:
        tree=ui.ui_tree();nodes=list(tree.iter("node"))
        ime=any(".inputmethod." in n.get("package","").lower() and ui.visible_bounds(n) for n in nodes)
        editor=any(n.get("class")=="android.widget.EditText" and (n.get("focused")=="true" or n.get("content-desc")=="Message X") for n in nodes)
        panel=[n for n in nodes if n.get("resource-id")=="chat-deadline-focus" and ui.visible_bounds(n)]
        close=[n for n in nodes if n.get("content-desc")=="Close deadline review" and ui.visible_bounds(n)]
        if not ime and not editor and len(panel)==1 and len(close)==1:
            b=ui.visible_bounds(panel[0]);c=ui.visible_bounds(close[0])
            if b and c and b[1]<=height*.15 and b[3]>=height*.85 and b[3]<=height and b[1]<=c[1]<c[3]<=b[3] and close[0].get("enabled")=="true":return
        time.sleep(.25)
    raise AssertionError("Deadline focus did not hide the composer or restore the full focused viewport")


def named_promise_progress():
    credentials(PROMISE_ARCHIVE_USER,"fixturepass123");ui.find("Promise Juniper");ui.find("0 Coins")
    button("Chat with X",scroll=True)
    fill_chat_command("What did I promise?");button("Send message")
    assert_result_keyboard_closed();ui.scroll_find("4 saved active promises.")
    node=ui.scroll_find("Review saved results for Seven daily pages",exact=False)
    button(node.get("content-desc") or node.get("text"),scroll=True)
    ui.scroll_find("Seven recorded days kept");ui.capture("native-direct-saved-promise-recap")
    button("Back to saved promises",scroll=True);ui.scroll_find("4 saved active promises.")
    button("Close promise recap",scroll=True);ui.find("Message X")
    fill_chat_command("Show promise progress: Seven daily pages");button("Send message")
    assert_result_keyboard_closed()
    ui.scroll_find("Seven recorded days kept")
    ui.scroll_find("0 broken · 0 corrected · 0 no result saved")
    ui.capture("native-seven-day-promise-progress")
    button("Close promise progress",scroll=True)
    fill_chat_command("Show promise progress: Keep my quiet plan");button("Send message")
    assert_result_keyboard_closed();ui.scroll_find("1 of 7 days recorded kept")
    ui.scroll_find("1 broken · 1 corrected · 4 no result saved")
    ui.capture("native-promise-progress-corrected")
    button("Open Promises",scroll=True);button("View saved results for Keep my quiet plan",scroll=True)
    ui.scroll_find("1 broken · 1 corrected · 4 no result saved");ui.capture("native-promise-progress-history")
    # More than fifty newer ended records must not hide old active promises.
    button("Past promises");ui.scroll_find("Showing 1–10 of 50 loaded promises");ui.capture("native-promise-archive-first")
    button("Older promises");ui.scroll_find("Showing 11–20 of 50 loaded promises");ui.capture("native-promise-archive-next")
    button("Active promises");ui.scroll_find("Active · 4");ui.scroll_find("4 / 5 active promises")
    button("Chat",scroll=True);ui.find("Message X");button("Home");ui.find("0 Coins")
    sign_out()
    print("PASS: installed named promise progress reflects exact seven dated kept results, saved corrections and no-record dates; normal history agrees.",flush=True)


def native_trust_history():
    # Separate real credential owner with no check-in for today. The actual
    # ordinary vow action writes exactly one applied point in the fixture.
    credentials(PROMISE_PROGRESS_USER,"fixturepass123");ui.find("Promise Juniper");ui.find("0 Coins")
    button("Promises",scroll=True);ui.scroll_find("Read 20 minutes");button("Kept today",scroll=True)
    ui.scroll_find("Saved result today: Kept");button("Chat",scroll=True);ui.find("Message X")
    fill_chat_command("Why did my Trust change?");button("Send message")
    ui.find("Progress journal");ui.find("22 Trust");ui.scroll_find("Personal check-in recorded");ui.scroll_find("+1 Trust");ui.capture("native-actual-trust-receipt")
    button("Older Trust receipts");ui.scroll_find("Personal check-in correction");ui.scroll_find("-1 Trust");ui.capture("native-older-trust-receipts")
    button("Newer Trust receipts");ui.scroll_find("Personal check-in recorded");button("Close Trust history");ui.find("Message X")
    button("Home");ui.find("0 Coins");button("Progress journal",scroll=True);button("Review Trust changes",scroll=True)
    ui.find("22 Trust");ui.scroll_find("+1 Trust");button("Close Trust history");button("Home");ui.find("0 Coins");sign_out()
    print("PASS: installed real ordinary vow applied Trust receipt, exact older/newer and ordinary Journal route, unchanged Coins.",flush=True)


def domain_phase(include_exceptions=False):
    # The actual b26 domain journey timed out at 35 minutes after the
    # independently owned protected exception cases passed. Keep all original
    # routine/task assertions together; run protected exceptions separately
    # on a fresh isolated fixture. Local all mode preserves the original path.
    reviewed_agenda_schedule(include_exceptions=include_exceptions)
    print("PASS: domain phase, exact Agenda schedule/restart", flush=True)


def domain_outcomes_phase():
    # Each scenario starts with its distinct fictional owner or the original
    # unmodified focus owner. Keep every prior assertion and original order.
    historical_repeating_promise()
    named_promise_progress()
    native_trust_history()
    prayer_break()
    focus_earning()
    passive_nag_claim()
    rhythm_checkin()
    print("PASS: domain outcomes phase, historical promise reviews, private prayer break, focus claim/restart and passive reminders", flush=True)


def care_phase():
    # 1bb6f255 actually completed private care in about 17 minutes, then
    # ran out of its 35-minute emulator step during the fourth independent
    # scenario. Keep the whole private-care journey together, including
    # its real Android queue, period read and journal reflection.
    private_reminder_chat()
    print("PASS: care phase, private reminders, daily care and reflection",flush=True)


def focused_proof_memory_library():
    # Same actual native account navigation; the loopback fixture has 18
    # separately identified account copies. Choose, decode and cancel only.
    credentials(AGENDA_USER,"fixturepass123");ui.find("Agenda Birch");ui.find("0 Coins")
    button("Promises",scroll=True);button("Active promises")
    button("Attach photo and note",scroll=True);ui.scroll_find("Choose a proof memory")
    ui.scroll_find("No matching photo and note saved after this promise started.")
    button("Account copies",scroll=True);ui.scroll_find("1–6 of 18")
    button("Next proof memories",scroll=True);ui.scroll_find("7–12 of 18")
    button("Next proof memories",scroll=True);ui.scroll_find("13–18 of 18")
    ui.capture("native-proof-memory-last-page")
    ui.touch(ui.find_scrolled("18 of 18 with this title",exact=False,actionable=True,max_swipes=6))
    ui.scroll_find("Exact account note 18");ui.scroll_find("Photo ready to review.")
    ui.capture("native-proof-memory-exact-review")
    button("Choose a different memory",scroll=True);ui.scroll_find("13–18 of 18")
    button("Close proof review",scroll=True);ui.scroll_find("2 / 5 active promises")
    button("Home");ui.find("0 Coins");sign_out()
    print("PASS: installed complete account proof memory picker, exact last copy and cancel without reward.",flush=True)


def personal_history_phase():
    # Each starts with the same real fictional Agenda owner and signs out.
    # Its archived history is already in the fresh HTTP fixture, not made
    # by care_phase. In "all" the original four-call order is unchanged.
    focused_memory()
    focused_achievements()
    focused_first_plan()
    if os.environ.get("LIFEQUEST_QA_PROOF_LIBRARY")=="1":focused_proof_memory_library()
    print("PASS: personal history phase, memory, achievements and first plan",flush=True)


def reactions_phase():
    # Independent fictional owners. Preserve timing, receipt and cold-readback
    # assertions; 52285917634 exhausted care’s 35-minute step during F4.
    focused_timed_completion_checkin()
    focused_quick_completion_checkin()
    focused_calm_return_checkin()
    print("PASS: reactions phase, timing acknowledgments and calm return",flush=True)


def restore_study_tray_read_if_transport_lost():
    # c5d20bb real cold tray tap reached the original read-only modal's
    # unavailable state and adb reported the exact listener missing. Restore
    # only the isolated loopback connection, then use the visible read-only
    # retry. Do not repeat the alarm, tap another reminder, or retry a write.
    outcome=ui.wait_either(["River tray graphs","Saved plan unavailable"])
    if outcome=="River tray graphs":return
    ui.capture("study-tray-transport-refused")
    restore_missing_fixture_reverse()
    ui.find("Saved plan unavailable")
    button("Retry saved plan")
    ui.find("River tray graphs")


def planner_reminders_phase():
    # Real OS alarms authored through the installed credential-authenticated
    # app, not an injected notification or a fixture navigation switch.
    if os.environ.get("LIFEQUEST_NATIVE_QA_PHASE","all")=="all":
        ui.launch_clean_qa();sign_out()
    credentials(EXISTING,"fixturepass123")
    ui.find("Returning River")
    ui.adb("shell","pm","grant",ui.PACKAGE,"android.permission.POST_NOTIFICATIONS")
    # Match the existing installed Agenda alarm test's exact-alarm permission.
    # Android 14+ can deny this distinct special app access even when posting
    # permission is granted. 17947802841 lacked this explicit setup and never
    # observed a posted alarm; do not assume a routing failure.
    ui.adb("shell","cmd","appops","set",ui.PACKAGE,"SCHEDULE_EXACT_ALARM","deny")
    ui.launch_clean_qa();ui.find("Returning River")
    button("Settings");button("Reminder settings",scroll=True)
    ui.wait_scrolled_either(["Alarm timing: May be delayed"],min_height=15)
    ui.capture("planner-alarm-timing-denied")
    button("Open alarm timing settings",scroll=True)
    deadline=time.monotonic()+10
    while time.monotonic()<deadline:
        top=ui.adb("shell","dumpsys","activity","activities").decode(errors="replace")
        if re.search(r"(topResumedActivity|mResumedActivity).*com.android.settings",top):break
        time.sleep(.3)
    else:raise AssertionError("Exact alarm access action did not open Android Settings")
    ui.capture("planner-alarm-timing-settings")
    ui.adb("shell","cmd","appops","set",ui.PACKAGE,"SCHEDULE_EXACT_ALARM","allow")
    appops=ui.adb("shell","cmd","appops","get",ui.PACKAGE,"SCHEDULE_EXACT_ALARM").decode(errors="replace")
    assert re.search(r"SCHEDULE_EXACT_ALARM:\s*allow",appops),appops
    (ui.OUTPUT/"planner-alarm-permission.txt").write_text(appops)
    ui.launch_clean_qa();ui.find("Returning River")
    button("Settings");button("Reminder settings",scroll=True);ui.wait_scrolled_either(["Alarm timing: Exact alarms allowed"],min_height=15)
    ui.capture("planner-alarm-timing-allowed")
    # The visible text label also has checked=false in Android's hierarchy,
    # but it is not a switch. The 17949720243 screenshots showed that the
    # timing bridge worked while the fixture preference never changed.
    # Select the exact checkable node, not the adjacent label or its ancestor.
    def exact_reminders_switch():
        for down in (False,True):
            for _ in range(8):
                tree=ui.ui_tree()
                node=ui.matching_node(tree,"X reminders",exact=True,checkable=True,min_height=28)
                if node is not None:
                    assert node.get("enabled")=="true", "Reminder switch is disabled"
                    return node
                if not ui.swipe_agenda_list(tree,down=down):break
        raise AssertionError("Could not expose actual X reminders switch")
    switch=exact_reminders_switch()
    assert switch.get("checked")=="false"
    ui.touch(switch)
    deadline=time.monotonic()+10
    while time.monotonic()<deadline:
        switch=exact_reminders_switch()
        if switch.get("checked")=="true":break
        time.sleep(.25)
    else:raise AssertionError("The actual X reminders switch did not turn on")
    ui.wait_scrolled_either(["Draft: On · Save changes to apply."],min_height=15)
    ui.capture("planner-reminders-on-draft")
    button("Save changes",scroll=True)
    deadline=time.monotonic()+20
    while time.monotonic()<deadline:
        if ui.matching_node(ui.ui_tree(),"Profile & Settings",exact=True,checkable=False) is None:break
        time.sleep(.25)
    else:raise AssertionError("Settings did not close after confirmed reminder save")
    ui.find("Returning River")
    # Independent fictional account readback: confirm the actual profile
    # preference and exact canonical occurrence instant before sleeping.
    def read_fixture(path,token=None,body=None):
        headers={"apikey":KEY,"Content-Type":"application/json"}
        if token:headers["Authorization"]="Bearer "+token
        request=Request("http://127.0.0.1:"+str(PORT)+path,json.dumps(body).encode() if body is not None else None,headers)
        with urlopen(request,timeout=5) as result:return json.load(result)
    peer=read_fixture("/auth/v1/token?grant_type=password",body={"email":EXISTING,"password":"fixturepass123"})
    token=peer["access_token"]
    deadline=time.monotonic()+10
    while time.monotonic()<deadline:
        if read_fixture("/rest/v1/profiles",token)["nags_enabled"] is True:break
        time.sleep(.25)
    else:raise AssertionError("Saved reminders must be on")
    ui.capture("planner-reminders-confirmed")

    def future_clock(seconds=150):
        epoch=int(ui.adb("shell","date","+%s").decode().strip())
        return datetime.fromtimestamp(((epoch+seconds+59)//60)*60,timezone.utc)

    # Exact real Android pending alarm identities, by app package and authored
    # instant. The category preference alone is never proof of cancellation.
    def pending_at(alarm_dump,at):
        pattern=r"RTC_WAKEUP[^\n]*origWhen "+str(int(at.timestamp()*1000))+r"\b[^\n]*"+re.escape(ui.PACKAGE)+r"\}"
        return bool(re.search(pattern,alarm_dump))
    def wait_categories_alarms(expected,stage):
        until=time.monotonic()+35
        while time.monotonic()<until:
            dump=ui.adb("shell","dumpsys","alarm").decode(errors="replace")
            if all(pending_at(dump,at)==present for at,present in expected):
                (ui.OUTPUT/("device-category-"+stage+".txt")).write_text(dump)
                return
            time.sleep(.4)
        (ui.OUTPUT/("device-category-"+stage+"-failed.txt")).write_text(dump)
        raise AssertionError("Exact device-category alarm state not observed: "+stage)
    def open_categories():
        button("Settings");button("Phone alert categories",scroll=True)
    def open_pending_alerts():
        button("Settings");button("Reminder settings",scroll=True)
        button("Review pending Android alerts",scroll=True);ui.scroll_find("Pending phone alerts")
    def close_pending_alerts():
        button("Close pending alert review",scroll=True);button("Close settings")
    def queue_clock(at):
        return f"{at.day} {at.strftime('%b %Y')} · {at.strftime('%H:%M')}"
    def exact_category_switch(label):
        for down in (False,True):
            for _ in range(10):
                tree=ui.ui_tree()
                node=ui.matching_node(tree,label,exact=True,checkable=True,min_height=28)
                if node is not None:
                    if node.get("enabled")=="true":return node
                if not ui.swipe_agenda_list(tree,down=down):break
        raise AssertionError("Could not expose actual alert category switch: "+label)
    def flip_category(label,before,after_count):
        switch=exact_category_switch(label);assert switch.get("checked")==before
        ui.touch(switch)
        ui.wait_scrolled_either([str(after_count)+" of 4 selected on this device"],min_height=15)
        assert exact_category_switch(label).get("checked")!=before
    def wait_and_tap(label,name,at,cold=False):
        alarm_before=ui.adb("shell","dumpsys","alarm").decode(errors="replace")
        (ui.OUTPUT/(name+"-alarm-before.txt")).write_text(alarm_before)
        ui.adb("shell","input","keyevent","KEYCODE_HOME")
        if cold:
            # Ordinary process death, not force-stop (which cancels alarms).
            # Require actual process absence before the scheduled alarm fires.
            deadline=time.monotonic()+20
            while time.monotonic()<deadline:
                ui.adb("shell","am","kill",ui.PACKAGE)
                if not ui.adb("shell",f"pidof {ui.PACKAGE} || true").decode().strip():break
                time.sleep(.5)
            else:raise AssertionError("Could not establish cold process for study alert")
        ui.adb("shell","input","keyevent","KEYCODE_SLEEP")
        try:
            deadline=time.monotonic()+270
            while time.monotonic()<deadline:
                records=ui.active_notification_records()
                if label in records:
                    power=ui.adb("shell","dumpsys","power").decode(errors="replace")
                    assert re.search(r"mWakefulness=(Asleep|Dozing)",power),"Alert did not arrive while sleeping"
                    (ui.OUTPUT/(name+"-posted.txt")).write_text(at.isoformat()+"\n"+power+"\n"+records)
                    break
                time.sleep(.5)
            else:
                (ui.OUTPUT/(name+"-active-notifications-timeout.txt")).write_text(ui.active_notification_records())
                (ui.OUTPUT/(name+"-alarm-timeout.txt")).write_text(ui.adb("shell","dumpsys","alarm").decode(errors="replace"))
                raise AssertionError("No real active Android alert for "+name)
        finally:
            ui.adb("shell","input","keyevent","KEYCODE_WAKEUP")
            ui.adb("shell","wm","dismiss-keyguard")
        ui.adb("shell","cmd","statusbar","expand-notifications")
        ui.tap_clickable_ancestor(label,capture_prefix=name)
        ui.find("From your reminder")
        ui.capture(name+"-exact-review")

    # Use a canonical scheduled task; no task duration so the single start
    # notification is deterministic. The original untimed River task is a
    # separate row and must never be selected from the tray.
    button("Add task");fill_exact("Task title","River tray review")
    at=future_clock(240)
    if at.date()!=native_now().date():
        fill("Task date",at.date().isoformat(),clear=True,verify_focus=True)
    fill("Schedule time",at.strftime("%H:%M"),clear=True,verify_focus=True)
    assert ui.editable_input("Schedule time").get("text")==at.strftime("%H:%M")
    button("Add task",scroll=True)
    confirm_native_single_task_receipt("Returning River","River tray review",at.date().isoformat(),at.strftime("%H:%M"))
    button("Agenda")
    if at.date()!=native_now().date():button("Coming up")
    ui.scroll_find("River tray review",exact=False)
    tasks=read_fixture("/rest/v1/tasks",token)
    task=next(t for t in tasks if t["title"]=="River tray review")
    rows=read_fixture("/rest/v1/task_occurrences",token)
    row=next(r for r in rows if r["task_id"]==task["id"])
    assert row["status"]=="pending" and datetime.fromisoformat(row["scheduled_at"])==at and row["planned_clock"][:5]==at.strftime("%H:%M"),"The canonical task clock did not match the scheduled control"
    ui.capture("task-tray-saved-clock")
    button("← Home");ui.find("0 Coins")
    wait_categories_alarms([(at,True)],"task-before")
    # Actual installed queue UI, not the forecast/permission indicator.
    open_pending_alerts();ui.scroll_find("Task 1 · Study",exact=False);ui.scroll_find("Task start");ui.scroll_find(queue_clock(at))
    ui.capture("native-pending-task-alert-review");close_pending_alerts()
    open_categories();flip_category("Task phone alerts","true",2)
    ui.capture("native-device-task-category-paused")
    button("Close settings");wait_categories_alarms([(at,False)],"task-paused")
    # The same exact canonical task remains pending. Resume within its
    # original time window, and require the real OS delivery below.
    ui.launch_clean_qa();ui.find("Returning River");open_categories()
    assert exact_category_switch("Task phone alerts").get("checked")=="false"
    assert exact_category_switch("Study phone alerts").get("checked")=="true"
    flip_category("Task phone alerts","false",3);button("Close settings")
    wait_categories_alarms([(at,True)],"task-resumed")
    assert datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc)<at,"Original task time elapsed before alert category was restored"
    # The gentle source bank is deterministic, using a fictional title.
    wait_and_tap("River tray review is up. Want to start with one small bit?","task-tray",at)
    ui.find("River tray review");ui.find("Pending")
    ui.find("Opening this alert did not complete anything, start a timer, or change your rewards.")
    button("Open this task in Agenda");ui.find("From your reminder")
    checked("River tray review",False)
    absent("River private task")
    ui.capture("task-tray-canonical-row")
    # Exercise the real canonical check, not a simulated successful route.
    ui.touch(checked("River tray review",False));checked("River tray review",True)
    button("Show all tasks",scroll=True);checked("River tray review",True)
    button("← Home")

    # Author an actual time-specific local study reminder and verify the
    # canonical focus review is opened, without auto-starting its timer.
    button("Agenda");button("Study");button("Open project cards",scroll=True)
    button("New card");button("Exam",scroll=True);fill("Card name","River tray exam",clear=True);button("Save card",scroll=True)
    ui.study_card_section("Plan");button("Weekly study plan",scroll=True)
    fill("Study topic","River tray graphs",clear=True)
    button("Show in Agenda",scroll=True);button("Set a reminder",scroll=True)
    study_at=future_clock()
    if study_at.date()!=native_now().date():
        fill("Study day",study_at.date().isoformat(),clear=True,verify_focus=True)
    fill("Study reminder time",study_at.strftime("%H:%M"),clear=True,verify_focus=True)
    button("Add study session",scroll=True);ui.scroll_find("Study session saved")
    button("Home");ui.find("Returning River")
    wait_and_tap("Time for your study session.","study-tray",study_at,cold=True)
    restore_study_tray_read_if_transport_lost()
    ui.find("River tray graphs");ui.find("River tray exam");ui.find("Not studied yet")
    button("Review study focus");ui.find("Study focus")
    ui.scroll_find("River tray graphs");ui.scroll_find("Start planned study focus")
    ui.capture("study-tray-unstarted-focus")
    button("Back to Agenda");button("← Home")
    print("PASS: real timed task and study alerts posted asleep; exact native tray taps open the original task or unstarted study focus; no automatic completion or focus credit.",flush=True)

    # Use the actual Android pending alarm list, not a saved preference or
    # browser mock. Distinct future instants identify the two study alarms.
    # Archiving one card must remove ONLY its pending alarm and restoring
    # must not register it again.
    def wait_alarm_pair(want_paused,stage):
        until=time.monotonic()+35
        while time.monotonic()<until:
            dump=ui.adb("shell","dumpsys","alarm").decode(errors="replace")
            if pending_at(dump,paused_at)==want_paused and pending_at(dump,other_at):
                (ui.OUTPUT/("archive-alarm-"+stage+".txt")).write_text(dump)
                return
            time.sleep(.4)
        (ui.OUTPUT/("archive-alarm-"+stage+"-failed.txt")).write_text(dump)
        raise AssertionError("Exact archive/independent alarm state not observed: "+stage)
    def future_session(topic,at):
        button("Weekly study plan",scroll=True)
        fill("Study topic",topic,clear=True);button("Show in Agenda",scroll=True);button("Set a reminder",scroll=True)
        if at.date()!=native_now().date():fill("Study day",at.date().isoformat(),clear=True,verify_focus=True)
        fill("Study reminder time",at.strftime("%H:%M"),clear=True,verify_focus=True)
        assert ui.editable_input("Study reminder time").get("text")==at.strftime("%H:%M")
        button("Add study session",scroll=True);ui.scroll_find("Study session saved")
    button("Cards",scroll=True);button("Open card: River tray exam",scroll=True);ui.study_card_section("Plan")
    paused_at=future_clock(1200)
    future_session("River archive pending",paused_at)
    button("New card",scroll=True);button("Exam",scroll=True);fill("Card name","River independent alarm",clear=True);button("Save card",scroll=True)
    ui.study_card_section("Plan");other_at=future_clock(1800)
    assert other_at!=paused_at
    future_session("River independent topic",other_at)
    button("Home");wait_alarm_pair(True,"before")
    # A separate care window with its own exact instant proves the device
    # choices cannot cancel another category's future OS alarms.
    button("Agenda");button("Timeline");button("Manage protected time",scroll=True)
    button("Add window");button("Water break",scroll=True);fill("Window name","River category water",clear=True)
    care_at=(native_now()+timedelta(days=1)).replace(hour=12,minute=0,second=0,microsecond=0)
    care_next=care_at+timedelta(days=1)
    care_moved=care_at+timedelta(minutes=20)
    assert care_at not in (paused_at,other_at)
    if care_at.date()!=native_now().date():fill("Window date",care_at.date().isoformat(),clear=True,verify_focus=True)
    fill("Window start",care_at.strftime("%H:%M"),clear=True);fill("Window minutes","5",clear=True)
    ui.study_tap("Every day");button("Remind me when this window starts",scroll=True);button("Save window")
    ui.scroll_find("River category water");button("Agenda");button("← Home")
    wait_categories_alarms([(paused_at,True),(other_at,True),(care_at,True)],"study-care-before")
    open_pending_alerts();ui.scroll_find("Study 2 · Meal/water",exact=False);ui.scroll_find(queue_clock(paused_at));ui.scroll_find(queue_clock(other_at));ui.scroll_find(queue_clock(care_at))
    ui.capture("native-pending-study-care-review");close_pending_alerts()
    open_categories();flip_category("Study phone alerts","true",2);button("Close settings")
    wait_categories_alarms([(paused_at,False),(other_at,False),(care_at,True)],"study-paused")
    open_pending_alerts();ui.scroll_find("Study 0 · Meal/water",exact=False);ui.scroll_find(queue_clock(care_at))
    ui.capture("native-pending-study-paused-review");close_pending_alerts()
    open_categories();flip_category("Meal & water phone alerts","true",1);button("Close settings")
    wait_categories_alarms([(paused_at,False),(other_at,False),(care_at,False)],"care-paused")
    open_categories();flip_category("Study phone alerts","false",2);button("Close settings")
    wait_categories_alarms([(paused_at,True),(other_at,True),(care_at,False)],"study-resumed")
    open_categories();flip_category("Meal & water phone alerts","false",3);ui.capture("native-device-categories-resumed");button("Close settings")
    wait_categories_alarms([(paused_at,True),(other_at,True),(care_at,True)],"care-resumed")
    print("PASS: exact task, study and meal/water alert categories cancel only their own future Android alarms and restore current authored times.",flush=True)
    # Actual future one-date move and cancellation in the water series. The
    # other day's native alarm and independent study alarm must remain.
    button("Agenda");button("Timeline");button("Manage protected time",scroll=True)
    button("Move one time: River category water",scroll=True)
    fill("Exception date",care_at.date().isoformat(),clear=True,verify_focus=True)
    fill("New occurrence time",care_moved.strftime("%H:%M"),clear=True,verify_focus=True)
    button("Review date",scroll=True);button("Confirm one-date time",scroll=True);ui.scroll_find("Time updated")
    ui.capture("native-care-date-moved");button("Return to windows")
    wait_categories_alarms([(care_at,False),(care_moved,True),(care_next,True),(other_at,True)],"care-date-moved")
    button("Cancel one date: River category water",scroll=True);fill("Exception date",care_at.date().isoformat(),clear=True,verify_focus=True)
    button("Review date",scroll=True);button("Confirm cancel date",scroll=True);ui.scroll_find("Date cancelled");button("Return to windows")
    wait_categories_alarms([(care_at,False),(care_moved,False),(care_next,True),(other_at,True)],"care-date-cancelled")
    button("Review restore date "+care_at.date().isoformat(),scroll=True);button("Review date",scroll=True);button("Confirm restore date",scroll=True)
    ui.scroll_find("Date restored");button("Return to windows")
    wait_categories_alarms([(care_at,False),(care_moved,True),(care_next,True),(other_at,True)],"care-date-restored")
    button("Review regular time "+care_at.date().isoformat(),scroll=True);button("Review date",scroll=True);button("Confirm one-date time",scroll=True)
    ui.scroll_find("Time updated");button("Return to windows");ui.capture("native-care-date-regular")
    wait_categories_alarms([(care_at,True),(care_moved,False),(care_next,True),(other_at,True)],"care-date-regular")
    # A previously armed later recurrence must actually be cancelled when
    # the user saves a final repeating date; independent alarms stay intact.
    care_after=care_next+timedelta(days=1)
    wait_categories_alarms([(care_at,True),(care_next,True),(care_after,True),(other_at,True)],"care-term-before")
    button("Edit River category water",scroll=True);ui.scroll_find("Last repeat date (optional)")
    fill("Last repeat date",care_next.date().isoformat(),clear=True,verify_focus=True)
    assert ui.editable_input("Last repeat date").get("text")==care_next.date().isoformat()
    button("Save window",scroll=True);ui.scroll_find("River category water");ui.capture("native-care-term-saved")
    wait_categories_alarms([(care_at,True),(care_next,True),(care_after,False),(other_at,True)],"care-term-ended")
    button("Agenda");button("← Home")
    print("PASS: installed one-date recurring water move, cancel, restore and exact OS alarm reconciliation with independent study and next date retained.",flush=True)

    button("Cards",scroll=True);button("Open card: River tray exam",scroll=True);ui.study_card_section("Overview")
    button("Archive card",scroll=True);button("Archive this card",scroll=True);ui.scroll_find("Card archived. Your original records are retained.")
    wait_alarm_pair(False,"archived")
    button("Open card: River tray exam",scroll=True);button("Restore card",scroll=True);button("Restore this card",scroll=True)
    ui.scroll_find("Card restored. Pending study clocks and alerts have not been reinstated.")
    wait_alarm_pair(False,"restored")
    button("Open card: River tray exam",scroll=True);ui.study_card_section("Plan");button("Weekly study plan",scroll=True)
    ui.scroll_find("River archive pending");absent("Reminder time: "+paused_at.strftime("%H:%M"));ui.capture("native-archive-alert-restored")
    button("Home");ui.find("0 Coins")
    print("PASS: exact real Android scheduled archive alarm removed, independent future alarm retained, restore did not register old alarm.",flush=True)


def native_calendar_rollover_phase():
    """An actual running, normally ticking emulator crosses UTC midnight.

    Unlike a long unrelated journey, this phase intentionally holds one
    review open and verifies the real refusal and new-day recovery. No saved
    check-in is authored before the boundary or inferred from the clock.
    """
    assert os.environ.get("LIFEQUEST_QA_NATIVE_CLOCK_ROLLOVER")=="1", "Rollover phase requires the dedicated disposable device calendar preflight"
    initial=native_now();day=initial.date();assert initial.hour==23, "Expected the verified pre-midnight device origin"
    device_day=datetime.fromtimestamp(int(ui.adb("shell","date","+%s").decode().strip()),timezone.utc).date()
    assert device_day==day, "Fixture and installed emulator must start on the same UTC day"
    # The isolated device should stay available while real elapsed time passes.
    ui.adb("shell","settings","put","system","screen_off_timeout","1800000")
    credentials(EXISTING,"fixturepass123");ui.find("Returning River");ui.find("0 Coins")
    # Save two genuinely authored study blocks before the real midnight.
    # The second is checked on the other side of that same clock boundary.
    button("Chat with X",scroll=True);fill_chat_command("I have Cedar rollover exam on "+(day+timedelta(days=3)).isoformat());button("Send message")
    ui.scroll_find("Review what’s on your plate");button("Save selected cards",scroll=True);ui.scroll_find("Saved 1 new card.",exact=False)
    button("Home");button("Cards",scroll=True);button("Open card: Cedar rollover exam",scroll=True)
    ui.study_card_section("Plan");button("Weekly study plan",scroll=True)
    fill("Study topic","Cedar same day proof",clear=True);button("Add study session",scroll=True);ui.scroll_find("Study session saved")
    button("Add another session",scroll=True);fill("Study topic","Cedar late proof",clear=True)
    assert ui.editable_input("Study day").get("text")==day.isoformat()
    button("Add study session",scroll=True);ui.scroll_find("Study session saved")
    button("Home");button("Chat with X",scroll=True)
    fill_chat_command("Mark study session: Cedar same day proof | Cedar rollover exam | today");button("Send message")
    button("Mark selected session studied",scroll=True);ui.scroll_find("Marked “Cedar same day proof” studied",exact=False)
    fill_chat_command("Morning check-in");button("Send message")
    ui.find("Morning check-in");ui.scroll_find(day.isoformat()+" · UTC");ui.find("Save private check-in")
    fill("Private check-in note","Unconfirmed old-day draft",clear=True)
    assert ui.editable_input("Private check-in note").get("text")=="Unconfirmed old-day draft"
    assert native_now().date()==day, "Review must be open and drafted before the actual boundary"
    ui.capture("native-before-real-midnight-review")
    start=time.monotonic();start_device=int(ui.adb("shell","date","+%s").decode().strip())
    deadline=start+18*60
    while time.monotonic()<deadline:
        device_seconds=int(ui.adb("shell","date","+%s").decode().strip())
        if datetime.fromtimestamp(device_seconds,timezone.utc).date()!=day:break
        time.sleep(3)
    else:raise AssertionError("Actual installed clock never reached UTC midnight")
    elapsed=time.monotonic()-start
    # No simulated speed-up, jump or mere fixture date change can pass.
    assert abs((device_seconds-start_device)-elapsed)<5, "Real elapsed device clock must remain aligned through midnight"
    next_day=day+timedelta(days=1)
    aligned=time.monotonic()+5
    while native_now().date()!=next_day and time.monotonic()<aligned:time.sleep(.2)
    assert native_now().date()==next_day and datetime.fromtimestamp(device_seconds,timezone.utc).date()==next_day
    ui.find("Your profile day changed. Close this review and open the new day.",timeout=100);absent("Save private check-in")
    ui.capture("native-real-midnight-stale-refusal")
    button("Close check-in");ui.find("Leave this unfinished check-in?");button("Discard changes and close");ui.find("Message X")
    fill_chat_command("Daily review history");button("Send message");ui.find("Your check-in history");ui.scroll_find("No check-ins saved yet.")
    absent("Unconfirmed old-day draft");button("Close check-in");ui.find("Message X")
    fill_chat_command("Morning check-in");button("Send message");ui.find("Morning check-in");ui.scroll_find(next_day.isoformat()+" · UTC");ui.find("Save private check-in")
    assert ui.editable_input("Private check-in note").get("text","") in ("",ui.editable_input("Private check-in note").get("hint",""))
    ui.capture("native-new-day-private-review");button("Close check-in");button("Home");ui.find("0 Coins")
    print(f"PASS: actual installed UTC rollover after {elapsed:.1f}s, stale previous-day save unavailable, discarded unsaved note absent and exact new day opened with unchanged wallet.",flush=True)
    button("Chat with X",scroll=True)
    fill_chat_command("Mark study session: Cedar late proof | Cedar rollover exam | yesterday");button("Send message")
    button("Mark selected session studied",scroll=True);ui.scroll_find("Marked “Cedar late proof” studied",exact=False)
    fill_chat_command("Show my study yesterday");button("Send message");ui.find("Saved study")
    ui.scroll_find("Study on "+day.strftime("%-d %b %Y"));ui.scroll_find("25 min checked on this date")
    ui.scroll_find("Cedar same day proof");ui.scroll_find("Checked on this date")
    ui.scroll_find("Cedar late proof");ui.scroll_find("Checked later · "+next_day.strftime("%-d %b %Y"))
    ui.capture("native-historical-study-real-midnight");button("Close study day");ui.find("Message X");button("Home");ui.find("0 Coins");sign_out()
    print("PASS: real installed prior date study record shows the original and later check separately; no reward or read-side mutation.",flush=True)


def run():
    phase=os.environ.get("LIFEQUEST_NATIVE_QA_PHASE","all")
    if phase not in ("all","account","chat-tools","learning","learning-recall","chapter-revision","domain","domain-protected","domain-outcomes","evidence","word-evidence","engagement","care","personal-history","reactions","reminders","planning-review","folder-peer","calendar-rollover"):
        raise ValueError("Unknown LifeQuest native QA phase")
    setup_native()
    if phase in ("all","account"):
        account_phase()
    if phase in ("all","chat-tools"):
        chat_tools_phase(existing=phase=="all")
    if phase in ("all","learning"):
        learning_phase(existing=phase=="all")
    # Local all mode already executes these two chains in multi_day_study.
    if phase=="learning-recall":
        learning_recall_phase()
    if phase=="chapter-revision":
        chapter_revision_phase()
    if phase in ("all","evidence"):
        evidence_phase(existing=phase=="all")
    if phase in ("all","word-evidence"):
        word_evidence_phase(existing=phase=="all")
    if phase in ("all","folder-peer"):
        native_durable_folder_peer(existing=phase=="all")
    if phase in ("all","engagement"):
        engagement_phase()
    if phase in ("all","planning-review"):
        planning_review_phase(existing=phase=="all")
    if phase in ("all","domain"):
        domain_phase(include_exceptions=phase=="all")
    if phase=="domain-protected":
        domain_protected_phase()
    if phase in ("all","domain-outcomes"):
        domain_outcomes_phase()
    if phase in ("all","care"):
        care_phase()
    if phase in ("all","personal-history"):
        personal_history_phase()
    if phase in ("all","reactions"):
        reactions_phase()
    if phase in ("all","reminders"):
        planner_reminders_phase()
    if phase=="calendar-rollover":
        native_calendar_rollover_phase()
    verify_native_clock_alignment("phase completion")
    print("PASS: signed-in native QA phase "+phase,flush=True)


if __name__ == "__main__":
    ui.OUTPUT.mkdir(parents=True, exist_ok=True)
    try:
        run()
    except Exception:
        ui.record_failure("signed-in-auth")
        raise
    finally:
        try:ui.adb("reverse", "--remove", "tcp:18765")
        except (subprocess.CalledProcessError,subprocess.TimeoutExpired) as err:
            # A vanished ephemeral emulator must not mask the original test
            # failure (run 51428118333 lost all ADB transport during input).
            print("QA reverse cleanup unavailable:",err,flush=True)
