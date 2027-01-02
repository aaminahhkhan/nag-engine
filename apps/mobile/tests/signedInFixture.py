"""Loopback-only fictional Supabase HTTP contract for real app sign-in QA.

Not a database/security implementation. Canonical database behavior is tested
separately by the actual PostgreSQL workflow. Refuse unknown writes and
wrong-owner requests rather than returning a blanket success.
"""
from datetime import date as calendar_date, datetime, timezone, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
from zoneinfo import ZoneInfo
import json
import os
import copy
import hashlib
import base64
import re
import threading
import uuid
from folderPeerFixture import folder_peer_reply
from nativeQaClock import native_now, native_clock_offset

PORT = 18765
KEY = "local-signed-in-fixture-only"
PASSWORD = "fixturepass123"
EXISTING = "returning@example.invalid"
FRESH = "fresh@example.invalid"
PRAYER_USER = "prayer@example.invalid"
AGENDA_USER = "agenda@example.invalid"
OVERNIGHT_USER = "overnight@example.invalid"
PASSIVE_USER = "passive@example.invalid"
RHYTHM_USER = "rhythm@example.invalid"
PLAN_USER = "plan@example.invalid"
ADVICE_USER = "advice@example.invalid"
ADVICE_OTHER = "advice-other@example.invalid"
OVERDUE_USER = "overdue@example.invalid"
OVERDUE_OTHER = "overdue-other@example.invalid"
OVERDUE_REST = "overdue-rest@example.invalid"
LEARNING_SCHEDULE_USER = "learning-schedule@example.invalid"
OVERDUE_USERS = (OVERDUE_USER,OVERDUE_OTHER,OVERDUE_REST)
LATE_USER = "late@example.invalid"
EARLY_USER = "early@example.invalid"
ON_TIME_USER = "on-time@example.invalid"
TIMED_USERS = (EARLY_USER, ON_TIME_USER)
QUICK_USER = "quick-check@example.invalid"
RETURN_USER = "calm-return@example.invalid"
COMPLETION_USERS = (*TIMED_USERS, QUICK_USER, RETURN_USER)
GIFT_USER = "gift@example.invalid"
REPEAT_USER = "repeat-promise@example.invalid"
PROMISE_PROGRESS_USER = "promise-progress@example.invalid"
PROMISE_ARCHIVE_USER = "promise-archive@example.invalid"
RECOVERY_USER = "recovery@example.invalid"
RECOVERY_ENABLED = os.environ.get("LIFEQUEST_QA_PASSWORD_RECOVERY") == "1"
RECOVERY_PASSWORD = PASSWORD
RECOVERY_LINK = None
RECOVERY_TOKENS = set()
RECOVERY_REQUESTS = 0
RECOVERY_CHANGES = 0
LOCK = threading.RLock()
# Disposable native-only model-shaped endpoint; no real inference, no
# account data, and only this exact fictional message can be accepted.
LOCAL_CONVERSATION_MODEL="fixture-native-chat:1b"
LOCAL_CONVERSATION_MESSAGE="Talk with local AI: Tell me a tiny joke about debugging."
LOCAL_CONVERSATION_REPLY="I tried to debug a duck, but it kept asking for more breadcrumbs."
LOCAL_CONVERSATION_POSTS=0


# Optional frozen time for the whole-day browser fixture only. Native QA
# uses the device-aligned, normally ticking calendar; never freeze that run.
_FROZEN_CLOCK = os.environ.get("LIFEQUEST_QA_FIXED_NOW")
if _FROZEN_CLOCK:
    _FROZEN_CLOCK = datetime.fromisoformat(_FROZEN_CLOCK.replace("Z", "+00:00"))
    if _FROZEN_CLOCK.utcoffset() is None:
        raise ValueError("Synthetic QA clock requires an explicit timezone")
    _FROZEN_CLOCK = _FROZEN_CLOCK.astimezone(timezone.utc)
    if native_clock_offset():
        raise ValueError("A fixed browser clock cannot be combined with native device alignment")


def now():
    return _FROZEN_CLOCK or native_now()


def account(email, name=None):
    owner = str(uuid.uuid4())
    return {
        "user": {"id": owner, "aud": "authenticated", "role": "authenticated",
                 "email": email, "app_metadata": {}, "user_metadata": {},
                 "created_at": now().isoformat()},
        "profile": {"user_id": owner, "display_name": name, "gender": "unset",
                    "timezone": "UTC", "onboarded_at": now().isoformat() if name else None,
                    "prayer_location": None, "intensity": 1, "nags_enabled": False,
                    "quiet_hours_start": None, "quiet_hours_end": None},
        "state": {"user_id": owner, "level": 1, "xp_total": 0, "coins": 0,
                  "trust": 0, "streak_current": 0, "streak_best": 0, "shutdowns_today": 0,
                  "title_level_reached": 1, "equipped_title": None, "equipped_character": None,
                  "equipped_companion": None, "player_look_owned": []},
        "tasks": {}, "occurrences": {}, "events": set(), "complete": set(), "closures": set(), "batch_receipts": {}, "creation_receipts": {}, "one_off_edit_receipts": {}, "routine_stop_receipts": {}, "schedule_receipts": {}, "focus_sessions": {}, "focus_offset": 0,
        "passive_claims": {}, "passive_attempts": 0, "passive_shown": [], "offline_status_receipts": {}, "promises":{}, "repeat_receipts":{},
    }


def gift_account():
    a=account(GIFT_USER,"Gift Rowan")
    a["state"].update(level=5,coins=40,title_level_reached=10,equipped_companion="mochi")
    # A known seeded fifth-step fictional snapshot. Do not model production
    # ledger behavior or permit a fixture to exercise unrelated purchases.
    a["gift_fixture"]={"day":5,"photo_pieces":1,"note_pages":1,"receipt_day":None}
    if os.environ.get("LIFEQUEST_QA_WARDROBE_PROGRESS")=="1":
        seed_wardrobe_fixture(a,"focus",1,0,True)
    if os.environ.get("LIFEQUEST_QA_GIFT_HISTORY")=="1":
        a["profile"]["timezone"]="Asia/Karachi"
        owner=a["user"]["id"]
        a["player_ledger"]=[
            {"id":"00000000-0000-4000-8000-"+str(4000-i).zfill(12),"user_id":owner,
             "delta":(10,15,40)[i%3],"reason":"x_daily_gift",
             "created_at":(now()-timedelta(days=2+2*(9 if i==10 else i))).isoformat()}
            for i in range(23)]
        a["player_ledger"].extend([
            {"id":str(uuid.uuid4()),"user_id":owner,"delta":-20,"reason":"x_room_purchase","created_at":(now()-timedelta(hours=1)).isoformat()},
            {"id":str(uuid.uuid4()),"user_id":owner,"delta":4,"reason":"focus_session_claimed","created_at":(now()-timedelta(days=7)).isoformat()}])
    return a


def prayer_account():
    a = account(PRAYER_USER, "Prayer Willow")
    # Synthetic already-verified windows only; never call a real time provider.
    a["profile"]["prayer_location"] = {"enabled":True,"lat":0.0,"lng":0.0,"method":1,"school":1}
    return a


def prayer_day_rows(owner, day):
    start = datetime.combine(day, datetime.min.time(), tzinfo=timezone.utc)
    windows = [("fajr", 5*60, 6*60+30),("dhuhr",12*60,15*60),("asr",15*60,18*60),
               ("maghrib",18*60,19*60+30),("isha",19*60+30,24*60+5*60)]
    return [{"id":str(uuid.uuid5(uuid.NAMESPACE_URL,owner+day.isoformat()+name)),
             "user_id":owner,"prayer":name,"occurrence_date":day.isoformat(),
             "window_start":(start+timedelta(minutes=begin)).isoformat(),
             "window_end":(start+timedelta(minutes=end)).isoformat(),
             "status":"pending","marked_at":None,"within_window":None,"xp_awarded":0,"coins_awarded":0}
             for name,begin,end in windows]


ACCOUNTS = {EXISTING: account(EXISTING, "Returning River"), PRAYER_USER: prayer_account()}
# A deliberately opt-in, fictional history spanning more than the original
# 20-row UI limit. Records use the same valid session shapes as the action
# contract, and the one active row is not artificially expired on view.
if os.environ.get("LIFEQUEST_QA_FOCUS_DENSE")=="1":
    account_history=ACCOUNTS[EXISTING]
    for i in range(27):
        minutes=(15,25,45)[i%3]
        start=now()-timedelta(minutes=2) if i==0 else now()-timedelta(days=i if i<26 else 25,minutes=10)
        half=start+timedelta(minutes=minutes/2)
        end=start+timedelta(minutes=minutes)
        status="active" if i==0 else ("claimed","cancelled","expired")[i%3]
        sid=str(uuid.uuid5(uuid.NAMESPACE_URL,account_history["user"]["id"]+"-focus-"+str(i)))
        row={"id":sid,"minutes":minutes,"starts":start,"half":half,"ends":end,
             "confirmed":half if status=="claimed" else None,
             "closed":None if status=="active" else start+timedelta(minutes=3) if status=="cancelled" else end,
             "status":status,"xp":minutes if status=="claimed" else 0,"coins":minutes//15 if status=="claimed" else 0}
        account_history["focus_sessions"][sid]=row
    account_history["state"]["xp_total"]=sum(row["xp"] for row in account_history["focus_sessions"].values())
    account_history["state"]["coins"]=sum(row["coins"] for row in account_history["focus_sessions"].values())
    account_history["state"]["level"]=int((account_history["state"]["xp_total"]/50)**0.5)+1
    account_history["state"]["title_level_reached"]=account_history["state"]["level"]
if os.environ.get("LIFEQUEST_QA_PRAYER_HISTORY")=="1":
    ACCOUNTS[EXISTING]["profile"]["prayer_location"]={"enabled":False,"method":1,"school":1}
if os.environ.get("LIFEQUEST_QA_TONE_PREVIEW")=="1":
    ACCOUNTS[EXISTING]["state"]["trust"]=60
if RECOVERY_ENABLED:
    ACCOUNTS[RECOVERY_USER] = account(RECOVERY_USER, "Recovery Willow")
TOKENS = {}
REVOKED = set()
READ_TABLES = {"config", "prayer_occurrences", "prayer_daily_locks", "task_locks", "events",
               "promises", "promise_results", "vow_result_corrections", "prayer_promise_corrections", "proof_promise_links", "streak_grace_tokens", "day_closures"}


def session(email):
    token = "fixture-" + str(uuid.uuid4())
    TOKENS[token] = email
    return {"access_token": token, "refresh_token": "unused-fixture-" + token,
            "expires_at": int(now().timestamp()) + 7200, "expires_in": 7200,
            "token_type": "bearer", "user": ACCOUNTS[email]["user"]}


def add_task(a, title, date, effort=1, important=False, duration=None):
    tid, oid = str(uuid.uuid4()), str(uuid.uuid4())
    a["tasks"][tid] = {"id": tid, "title": title, "kind": "one_off", "effort": effort,
                       "important": important, "schedule_time": None, "duration_min": duration,
                       "recurrence": None, "offline_revision": str(uuid.uuid4())}
    a["occurrences"][oid] = {"id": oid, "task_id": tid, "occurrence_date": date,
                             "status": "pending", "xp_awarded": 0, "coins_awarded": 0,
                             "scheduled_at": None, "planned_clock": None, "clock_override": False, "offline_revision": str(uuid.uuid4())}
    return tid


def learning_schedule_account():
    a=account(LEARNING_SCHEDULE_USER,"Learning Rowan")
    today=now().date()
    far=today+timedelta(days=21)
    tid=add_task(a,"Arrays",far.isoformat(),duration=25)
    a["tasks"][tid].update(kind="routine",recurrence={"days":[far.isoweekday()]},routine_start_date=far.isoformat())
    a["occurrences"]={oid:o for oid,o in a["occurrences"].items() if o["task_id"]!=tid}
    a["closures"].update((today-timedelta(days=i)).isoformat() for i in range(1,8))
    return a

def learning_day_counts(a,target,title):
    def key(v):return " ".join(v.split()).lower()
    tasks=[t for t in a["tasks"].values() if not t.get("archived_at") and key(t["title"])==key(title)]
    saved=[o for o in a["occurrences"].values() if o["occurrence_date"]==target.isoformat() and any(t["id"]==o["task_id"] for t in tasks)]
    planned=[t for t in tasks if t["kind"]=="routine" and (not t.get("routine_start_date") or t["routine_start_date"]<=target.isoformat())
             and target.isoweekday() in (t.get("recurrence") or {}).get("days",[]) and not any(o["task_id"]==t["id"] for o in saved)]
    return {"outcome":"duplicate" if saved or planned else "clear","saved":len(saved),"planned":len(planned)}


def overdue_account(email):
    a=account(email,"Overdue Rowan" if email==OVERDUE_USER else "Overdue Willow" if email==OVERDUE_OTHER else "Rest Rowan")
    a["profile"]["nags_enabled"]=email!=OVERDUE_REST
    at=now();zone="Etc/GMT-6" if at.hour<4 else "Etc/GMT+6" if at.hour>=23 else "UTC"
    a["profile"]["timezone"]=zone;local=at.astimezone(ZoneInfo(zone));today=local.date().isoformat()
    for title,delta,duration,important in [("Morning lecture",180,30,False),("Write notes",100,25,True),("Unestimated reading",210,None,False)]:
        start=at.replace(second=0,microsecond=0)-timedelta(minutes=delta)
        if start.astimezone(ZoneInfo(zone)).date()!=local.date():raise ValueError("Overdue fixture requires a daytime clock")
        tid=add_task(a,title,today,duration=duration,important=important)
        clock=start.astimezone(ZoneInfo(zone)).strftime("%H:%M")
        a["tasks"][tid]["schedule_time"]=clock
        next(o for o in a["occurrences"].values() if o["task_id"]==tid).update(scheduled_at=start.isoformat(),planned_clock=clock)
    a["closures"].update((at.date()-timedelta(days=i)).isoformat() for i in range(1,8))
    a["overdue_times"]={}
    return a


def overdue_fixture_target(a,at):
    rows=[];zone=a["profile"]["timezone"];local=at.astimezone(ZoneInfo(zone));day=local.date().isoformat()
    if not a["profile"]["nags_enabled"] or local.hour<4 or local.hour>=23 or day in a["closures"]:return None
    q1,q2=a["profile"].get("quiet_hours_start"),a["profile"].get("quiet_hours_end")
    q=local.strftime("%H:%M")
    if q1 and q2 and (q1[:5]<=q<q2[:5] if q1<=q2 else q>=q1[:5] or q<q2[:5]):return None
    for o in a["occurrences"].values():
        t=a["tasks"].get(o["task_id"])
        if not t or t.get("archived_at") or o["status"]!="pending" or o["occurrence_date"]!=day:continue
        if o.get("planned_clock") and not o.get("scheduled_at"):return None
        if not o.get("scheduled_at"):continue
        start=datetime.fromisoformat(o["scheduled_at"].replace("Z","+00:00"))
        if start.astimezone(ZoneInfo(zone)).date().isoformat()!=day:return None
        duration=t.get("duration_min")
        if type(duration) is not int or not 1<=duration<=1440:continue
        seconds=(at-start).total_seconds()-duration*60
        if start<=at and seconds<0:return None
        if seconds>=1800:rows.append((not t.get("important",False),-seconds,t["id"],o["id"],start,duration))
    if not rows:return None
    rows.sort();not_important,late,tid,oid,start,duration=rows[0]
    if len(rows)==1 and -late<(5400 if not_important else 3600):return None
    return {"kind":"overdue","task_id":tid,"occurrence_id":oid,"start_ms":int(start.timestamp()*1000),"duration":duration,
            "important":not not_important,"count":len(rows),"bucket":int(at.timestamp()//2700),
            "task_revision":a["tasks"][tid]["offline_revision"],"occurrence_revision":a["occurrences"][oid]["offline_revision"]}


def advice_account(email=ADVICE_USER):
    a=account(email,"Advice Rowan" if email==ADVICE_USER else "Advice Willow")
    today=now().date()
    for distance in range(1,8):
        date=(today-timedelta(days=distance)).isoformat()
        tid=add_task(a,"Read a small section",date,duration=20)
        next(o for o in a["occurrences"].values() if o["task_id"]==tid).update(status="done",completed_at=date+"T09:00:00Z")
        a["closures"].add(date)
    for name,dist,minutes,corrected,carried in [
        ("Write report" if email==ADVICE_USER else "Other report",1,90,None,None),
        ("Write report" if email==ADVICE_USER else "Other report",3,90,None,None),
        ("Carry exercise",2,30,None,today.isoformat()),
        ("Correction exercise",2,30,"done",None)
    ]:
        date=(today-timedelta(days=dist)).isoformat()
        tid=add_task(a,name,date,duration=minutes)
        next(o for o in a["occurrences"].values() if o["task_id"]==tid).update(status="skipped",qa_corrected_status=corrected,qa_carried_on=carried)
    add_task(a,"Advice pending",today.isoformat(),duration=30)
    if email==ADVICE_USER and os.environ.get("LIFEQUEST_QA_DATED_STATUS")=="1":
        add_task(a,"Write report",today.isoformat(),duration=15)
        historical=(today-timedelta(days=4)).isoformat()
        for minutes in (20,40):
            tid=add_task(a,"Duplicate historical report",historical,duration=minutes)
            next(o for o in a["occurrences"].values() if o["task_id"]==tid).update(status="skipped")
        older=(today-timedelta(days=15)).isoformat()
        tid=add_task(a,"Older completed report",older,duration=10)
        next(o for o in a["occurrences"].values() if o["task_id"]==tid).update(status="done")
        a["closures"].add(older)
    if email==ADVICE_USER:
        # Only the actual later-date advice account sees these saved rows.
        # A dense date exceeds a single verified page; advice must not
        # silently total only the first twenty entries.
        add_task(a,"Advice later preparation",(today+timedelta(days=15)).isoformat(),duration=120)
        for i in range(21):
            add_task(a,"Advice dense later task "+str(i+1),(today+timedelta(days=20)).isoformat(),duration=15)
    return a


def offline_status_source(a, oid):
    row=a["occurrences"].get(oid)
    task=a["tasks"].get(row["task_id"]) if row else None
    if not row or not task or task.get("archived_at") or row["status"] not in ("pending","done"):
        return None
    return {"id":row["id"],"task_id":task["id"],"title":task["title"],"day":row["occurrence_date"],
            "status":row["status"],"clock":row.get("planned_clock"),"at":row.get("scheduled_at"),"minutes":task.get("duration_min"),
            "task_revision":task["offline_revision"],"occurrence_revision":row["offline_revision"]}


add_task(ACCOUNTS[EXISTING], "River private task", now().date().isoformat())

def seed_wardrobe_fixture(a,mode,claims,tasks,legacy=False):
    # Isolated fictional saved history; view grants earned ownership by the
    # existing production rule, never by a claimed count written by the client.
    a["state"].update(level=5,coins=40,xp_total=100,title_level_reached=5)
    a["wardrobe_fixture"]={"mode":mode,"legacy":legacy,"outfit_owned":["starter_coat"]+(["blue_hour_cardigan"] if legacy else []),"equipped_outfit":"starter_coat"}
    for i in range(claims):
        start=now()-timedelta(days=i+1)
        sid=str(uuid.uuid5(uuid.NAMESPACE_URL,a["user"]["id"]+"-wardrobe-focus-"+str(i)))
        a["focus_sessions"][sid]={"id":sid,"minutes":15,"starts":start,"half":start+timedelta(minutes=7,seconds=30),"ends":start+timedelta(minutes=15),"confirmed":start+timedelta(minutes=7,seconds=30),"closed":start+timedelta(minutes=15),"status":"claimed","xp":15,"coins":1}
    for i in range(tasks):
        day=(now()-timedelta(days=i+1)).date().isoformat()
        tid=add_task(a,"Saved completed task "+str(i+1),day)
        occ=next(o for o in a["occurrences"].values() if o["task_id"]==tid)
        occ.update(status="done",completed_at=(now()-timedelta(days=i+1)).isoformat())
if os.environ.get("LIFEQUEST_QA_WARDROBE_PROGRESS")=="1":
    seed_wardrobe_fixture(ACCOUNTS[EXISTING],"focus",2,9)

def agenda_account():
    a=account(AGENDA_USER,"Agenda Birch")
    if os.environ.get("LIFEQUEST_QA_WARDROBE_PROGRESS")=="1":
        seed_wardrobe_fixture(a,"legacy_capped",0,1)
    if os.environ.get("LIFEQUEST_QA_PROOF_LIBRARY")=="1":
        # Exact fictional proof library: identical titles, dates and distinct IDs.
        owner=a["user"]["id"];start=now()-timedelta(days=2)
        a["proof_library"]={};a["proof_links"]={};a["progress_results"]=[]
        for name in ("Dense device proof","Dense account proof"):
            pid=str(uuid.uuid4())
            a["promises"][pid]={"id":pid,"user_id":owner,"text":name,"check_type":"proof","params":{"proof_goal":"photo_note"},"weight":1,"status":"active","starts_at":start.isoformat(),"created_at":start.isoformat(),"ends_at":None}
        pixel="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=="
        for i in range(1,19):
            stamp=(now()-timedelta(hours=1 if i<17 else 25)).isoformat(timespec="milliseconds").replace("+00:00","Z")
            card={"id":f"account-proof-{i:02}","title":"Same account memory","note":f"Exact account note {i:02}","createdAt":stamp,"photo":{"mime":"image/png","base64":pixel}}
            a["proof_library"][card["id"]]={"card":card,"token":str(uuid.uuid4())}
    if os.environ.get("LIFEQUEST_QA_PLAYER_PROGRESS")=="1":
        a["state"].update(level=2,xp_total=125,coins=20,trust=19,streak_current=2,streak_best=3,title_level_reached=5,equipped_title="steady_steps",equipped_character="violet_traveler")
        a["player_ledger"]=[{"id":str(uuid.uuid4()),"user_id":a["user"]["id"],"delta":20,"reason":"x_daily_gift","created_at":(now()-timedelta(days=1)).isoformat()}]
    if os.environ.get("LIFEQUEST_QA_WALLET_HISTORY")=="1" or os.environ.get("LIFEQUEST_QA_NATIVE_WALLET_HISTORY")=="1":
        # Exact fictional receipts, intentionally straddling page boundaries
        # within the same timestamp and then within the same millisecond.
        if os.environ.get("LIFEQUEST_QA_WALLET_HISTORY")=="1":a["state"]["coins"]=321
        stamp=now().replace(microsecond=123459)-timedelta(days=1)
        a["player_ledger"]=[{"id":"00000000-0000-4000-8000-"+str(1000-i).zfill(12),
            "user_id":a["user"]["id"],"delta":(i+1)*(-1 if i%3==0 else 1) if i!=20 else 0,
            "reason":"streak_grace_purchase" if i==30 else ("x_room_purchase" if i%3==0 else "x_daily_gift"),
            "created_at":(stamp-timedelta(microseconds=i//15)).isoformat()} for i in range(47)]
    day=(now().date()+timedelta(days=1)).isoformat()
    add_task(a,"Birch read chapter",day,important=True,duration=30)
    add_task(a,"Birch write notes",day,duration=30)
    fixed=add_task(a,"Birch fixed class",day,duration=45)
    a["tasks"][fixed]["schedule_time"]="10:00"
    item=next(o for o in a["occurrences"].values() if o["task_id"]==fixed)
    item["planned_clock"]="10:00"
    item["scheduled_at"]=day+"T10:00:00+00:00"
    add_task(a,"Birch chat check",now().date().isoformat(),duration=5)
    if os.environ.get("LIFEQUEST_QA_REMINDER_RECORDS")=="1":
        # Exact same-name reminders, extra pages and a real routine occurrence.
        # All are opt-in fictional records, not production or projected repeats.
        for title,clock,minutes,kind in [
            ("Birch reminder duplicate","11:00",15,"one_off"),
            ("Birch reminder duplicate","12:30",40,"one_off"),
            ("Birch clock review","13:15",None,"one_off"),
            ("Birch routine reminder","14:00",20,"routine"),
            ("Birch late reminder","15:00",25,"one_off"),
        ]:
            tid=add_task(a,title,day,duration=minutes)
            a["tasks"][tid].update(schedule_time=clock,kind=kind)
            if kind=="routine":
                a["tasks"][tid].update(recurrence={"days":[calendar_date.fromisoformat(day).isoweekday()]},routine_start_date=day)
            row=next(o for o in a["occurrences"].values() if o["task_id"]==tid)
            row.update(planned_clock=clock,scheduled_at=None if title=="Birch clock review" else day+"T"+clock+":00+00:00")
    if os.environ.get("LIFEQUEST_QA_CHAT_TASK_REMINDERS")=="1":
        # Distinct opt-in fictional rows for X's read-only reminder diagnosis.
        for title,when,clock,minutes,verified in [
            ("Earlier practice",now().date().isoformat(),"09:00",15,True),
            ("Unverified planned task",now().date().isoformat(),"14:00",None,False),
            ("Quiet evening check",day,"18:00",None,True),
        ]:
            tid=add_task(a,title,when,duration=minutes)
            a["tasks"][tid]["schedule_time"]=clock
            row=next(o for o in a["occurrences"].values() if o["task_id"]==tid)
            row.update(planned_clock=clock,scheduled_at=when+"T"+clock+":00+00:00" if verified else None)
    if os.environ.get("LIFEQUEST_QA_WEEKLY_OVERLAPS")=="1":
        # Independent fictional read-only weekly clash case: exact overnight
        # carry-in on day three, and another day with missing duration.
        for title,offset,clock,minutes in [
            ("Birch night study",2,"23:30",90),
            ("Birch early reading",3,"00:30",30),
            ("Birch unknown length",4,"10:30",None),
        ]:
            dated=(now().date()+timedelta(days=offset)).isoformat()
            tid=add_task(a,title,dated,duration=minutes)
            a["tasks"][tid]["schedule_time"]=clock
            row=next(o for o in a["occurrences"].values() if o["task_id"]==tid)
            row.update(planned_clock=clock,scheduled_at=dated+"T"+clock+":00+00:00")
    if os.environ.get("LIFEQUEST_QA_DENSE_CLASHES")=="1":
        for title,clock,minutes in (
            [(f"Workshop commitment {i:02d}","11:00",30) for i in range(1,31)]
            + [("Late studio session","15:00",60),("Late courier visit","15:30",30)]
            + [(f"Unestimated item {i:02d}","17:00",None) for i in range(1,14)]
        ):
            tid=add_task(a,title,day,duration=minutes)
            a["tasks"][tid]["schedule_time"]=clock
            row=next(o for o in a["occurrences"].values() if o["task_id"]==tid)
            row.update(planned_clock=clock,scheduled_at=day+"T"+clock+":00+00:00")
    if os.environ.get("LIFEQUEST_QA_TASK_SPOTLIGHT")=="1":
        current=now().date().isoformat()
        # Opt-in independent fixture: exact today status/priority/estimate
        # distinctions and enough matches for bounded spotlight preview.
        for name,effort,important,minutes,status in [
            ("Spotlight prepare Grade 10",4,True,25,"pending"),
            ("Spotlight review notes",2,True,40,"pending"),
            ("Spotlight review notes",3,True,None,"pending"),
            ("Spotlight submit report",3,False,50,"pending"),
            ("Spotlight print worksheets",1,False,15,"pending"),
            ("Spotlight finished test",4,True,25,"done"),
            ("Spotlight skipped practice",1,True,None,"skipped"),
        ]:
            tid=add_task(a,name,current,effort=effort,important=important,duration=minutes)
            if status!="pending":
                row=next(o for o in a["occurrences"].values() if o["task_id"]==tid)
                row.update(status=status,completed_at=now().isoformat() if status=="done" else None)
    if os.environ.get("LIFEQUEST_QA_PROJECT_TASK_LINKS")=="1":
        add_task(a,"Birch chat check",(now().date()+timedelta(days=1)).isoformat(),duration=15)
    if os.environ.get("LIFEQUEST_QA_LINKED_RECORD_DUPLICATES")=="1":
        add_task(a,"Birch parallel note",now().date().isoformat(),duration=10)
        add_task(a,"Birch parallel note",now().date().isoformat(),duration=40)
    if os.environ.get("LIFEQUEST_QA_DENSE_AGENDA")=="today":
        for i in range(105):
            add_task(a,"Dense current task "+str(i+1),now().date().isoformat(),duration=5)
    if os.environ.get("LIFEQUEST_QA_DENSE_AGENDA")=="1":
        # The production PostgREST default response cap is 1000. Put more
        # real saved rows than that inside a single ordinary Agenda week.
        for i in range(1005):
            add_task(a,"Dense saved task "+str(i+1),day,duration=5)
    if os.environ.get("LIFEQUEST_QA_AGENDA_FINDER")=="1":
        for offset in range(20,45):
            add_task(a,"Overflow fictional task",(now().date()+timedelta(days=offset)).isoformat(),duration=10)
    # Exact older closed record for read-only X→history native QA. Never a
    # current/future commitment or a reward-producing action.
    old_day=(now().date()-timedelta(days=12)).isoformat()
    old_task=add_task(a,"Birch archived history",old_day,duration=25)
    a["tasks"][old_task]["archived_at"]=now().isoformat()
    old_row=next(row for row in a["occurrences"].values() if row["task_id"]==old_task)
    old_row.update(status="done",completed_at=old_day+"T09:00:00+00:00")
    a["closures"].add(old_day)

    if os.environ.get("LIFEQUEST_QA_CALENDAR_WEEK")=="1":
        # Independent actual credential fixture: current Monday and Tuesday,
        # plus a distinct prior Sunday inside the seven-day source.
        base=now().date()
        monday=base-timedelta(days=base.weekday())
        for title,date,status,xp,coins in [
            ("Birch previous Sunday",monday-timedelta(days=1),"done",23,9),
            ("Birch Monday completed",monday,"done",11,3),
            ("Birch Tuesday skipped",monday+timedelta(days=1),"skipped",0,0),
        ]:
            assert date<base
            day=date.isoformat()
            tid=add_task(a,title,day,duration=20)
            row=next(o for o in a["occurrences"].values() if o["task_id"]==tid)
            row.update(status=status,xp_awarded=xp,coins_awarded=coins,completed_at=day+"T09:00:00+00:00" if status=="done" else None)
            a["closures"].add(day)

    add_task(a,"Birch prepare lesson",(now().date()+timedelta(days=2)).isoformat(),important=True,duration=30)
    add_task(a,"Birch review homework",(now().date()+timedelta(days=4)).isoformat(),duration=25)
    if os.environ.get("LIFEQUEST_QA_ROUTINE_HISTORY")=="1":
        base=now().date()
        a["routine_history_corrections"]={}
        for title,duration,records in [("Birch reading habit",25,[(-25,"done"),(-12,"done"),(-6,"done"),(-4,"skipped"),(-2,"pending"),(0,"pending")]),
                                       ("Birch reading habit",45,[(-1,"done")])]:
            tid=str(uuid.uuid4())
            a["tasks"][tid]={"id":tid,"title":title,"kind":"routine","effort":2,"important":False,"schedule_time":None,"duration_min":duration,
                              "recurrence":{"days":[base.isoweekday()]},"routine_start_date":(base-timedelta(days=35)).isoformat(),"offline_revision":str(uuid.uuid4())}
            for offset,status in records:
                oid=str(uuid.uuid4());date=(base+timedelta(days=offset)).isoformat()
                a["occurrences"][oid]={"id":oid,"task_id":tid,"occurrence_date":date,"status":status,"xp_awarded":0,"coins_awarded":0,"scheduled_at":None,"planned_clock":None,"clock_override":False,"offline_revision":str(uuid.uuid4())}
                if duration==25 and offset==-4:a["routine_history_corrections"][oid]="done"
                if offset<0:a["closures"].add(date)
    if os.environ.get("LIFEQUEST_QA_ROUTINE_SCHEDULE")=="1":
        base=now().date()
        for minutes,start,days,clock in [(25,-7,[3,5,7],"08:00:00"),(45,3,[1,4],None)]:
            tid=str(uuid.uuid4())
            a["tasks"][tid]={"id":tid,"title":"Birch schedule habit","kind":"routine","effort":2,"important":False,
                             "schedule_time":clock,"duration_min":minutes,"recurrence":{"days":days},
                             "routine_start_date":(base+timedelta(days=start)).isoformat(),"offline_revision":str(uuid.uuid4())}
            if minutes==25:
                # A saved individual exception on a non-repeat day outranks the pattern.
                for offset,status,override,clock_at in [(1,"pending",True,"13:45:00"),(9,"skipped",False,"08:00:00")]:
                    date=(base+timedelta(days=offset)).isoformat();oid=str(uuid.uuid4())
                    a["occurrences"][oid]={"id":oid,"task_id":tid,"occurrence_date":date,"status":status,"xp_awarded":0,"coins_awarded":0,
                       "scheduled_at":date+"T"+clock_at+"+00:00" if status=="pending" else None,"planned_clock":clock_at,"clock_override":override,"offline_revision":str(uuid.uuid4())}
                a["closures"].add((base+timedelta(days=7)).isoformat())
    if os.environ.get("LIFEQUEST_QA_ROUTINE_RECORD")=="1":
        base=now().date()
        # Existing two active same-name series and actual today records are
        # shared with the history fixture. Seed a real latest correction
        # separately from the original immutable occurrence status.
        a["routine_record_corrections"]=[]
        for oid,reported in a.get("routine_history_corrections",{}).items():
            occurrence=a["occurrences"][oid];occurrence["qa_corrected_status"]=reported
            for rev,value in [(1,"pending"),(2,reported)]:
                a["routine_record_corrections"].append({"user_id":a["user"]["id"],"occurrence_id":oid,"task_id":occurrence["task_id"],
                    "source_day":occurrence["occurrence_date"],"original_status":occurrence["status"],"reported_status":value,"revision":rev})
        tid=str(uuid.uuid4());oid=str(uuid.uuid4());old=(base-timedelta(days=12)).isoformat()
        a["tasks"][tid]={"id":tid,"title":"Birch retired practice","kind":"routine","effort":3,"important":True,
            "schedule_time":"19:00:00","duration_min":35,"recurrence":{"days":[1,3,5]},"routine_start_date":(base-timedelta(days=35)).isoformat(),
            "offline_revision":str(uuid.uuid4()),"archived_at":(base-timedelta(days=1)).isoformat()+"T12:00:00+00:00"}
        a["occurrences"][oid]={"id":oid,"task_id":tid,"occurrence_date":old,"status":"done","xp_awarded":0,"coins_awarded":0,
            "scheduled_at":None,"planned_clock":"08:00:00","clock_override":False,"offline_revision":str(uuid.uuid4())}
        a["closures"].add(old)
    if os.environ.get("LIFEQUEST_QA_STOPPED_ROUTINE_HISTORY")=="1":
        base=now().date()
        # Existing retired practice plus four other separately saved archives.
        a.setdefault("routine_record_corrections",[])
        for title,minutes,records in [("Birch retired practice",55,[(-6,"done"),(-4,"skipped")]),("Birch old spelling",20,[(-20,"done")]),("Birch former reading",25,[(-3,"pending")]),("Birch old exercise",40,[(-45,"done")])]:
            tid=str(uuid.uuid4())
            a["tasks"][tid]={"id":tid,"title":title,"kind":"routine","effort":2,"important":False,"schedule_time":None,"duration_min":minutes,
                "recurrence":{"days":[1,3,5]},"routine_start_date":(base-timedelta(days=60)).isoformat(),"offline_revision":str(uuid.uuid4()),
                "archived_at":(base-timedelta(days=1)).isoformat()+"T12:00:00+00:00"}
            for offset,status in records:
                oid=str(uuid.uuid4());date=(base+timedelta(days=offset)).isoformat()
                a["occurrences"][oid]={"id":oid,"task_id":tid,"occurrence_date":date,"status":status,"xp_awarded":0,"coins_awarded":0,
                    "scheduled_at":None,"planned_clock":None,"clock_override":False,"offline_revision":str(uuid.uuid4())}
                a["closures"].add(date)
                if minutes==55 and offset==-4:
                    for rev,reported in [(1,"pending"),(2,"done")]:
                        a["routine_record_corrections"].append({"user_id":a["user"]["id"],"occurrence_id":oid,"task_id":tid,"source_day":date,"original_status":status,"reported_status":reported,"revision":rev})
    # Future-start routine and a later fixed appointment for native series review.
    start=(now().date()+timedelta(days=30)).isoformat()
    tid=str(uuid.uuid4())
    a["tasks"][tid]={"id":tid,"title":"Birch future routine","kind":"routine","effort":2,"important":False,
                     "schedule_time":"17:00:00","duration_min":20,"recurrence":{"days":[1,2,3,4,5,6,7]},
                     "routine_start_date":start,"offline_revision":str(uuid.uuid4())}
    fixed_day=(calendar_date.fromisoformat(start)+timedelta(days=28)).isoformat()
    collision=add_task(a,"Birch later appointment",fixed_day,duration=30)
    a["tasks"][collision]["schedule_time"]="18:25"
    row=next(r for r in a["occurrences"].values() if r["task_id"]==collision)
    row.update(planned_clock="18:25",scheduled_at=fixed_day+"T18:25:00+00:00")
    if os.environ.get("LIFEQUEST_QA_PROMISE_LATER")=="1":
        # Deliberate test-only duplicates in the ordinary loaded day, including
        # otherwise indistinguishable titles, and a different far saved identity.
        for _ in range(13):
            add_task(a,"Birch repeated submission",now().date().isoformat(),duration=15)
        next_day=(calendar_date.fromisoformat(fixed_day)+timedelta(days=1)).isoformat()
        add_task(a,"Birch later appointment",next_day,duration=45)
        for offset in range(20,45):
            add_task(a,"Birch crowded future",(now().date()+timedelta(days=offset)).isoformat(),duration=10)
        finished=add_task(a,"Birch later appointment",now().date().isoformat(),duration=20)
        next(o for o in a["occurrences"].values() if o["task_id"]==finished).update(status="done",completed_at=now().isoformat())
    return a


def overnight_account():
    a=account(OVERNIGHT_USER,"Night Rowan")
    first=(now().date()+timedelta(days=30)).isoformat()
    for title,clock,minutes,weekdays in [("Rowan late review","23:30:00",90,[1,2,3,4,5,6,7]),("Rowan ends at midnight","23:00:00",60,[1,2,3,4,5,6,7])]:
        tid=str(uuid.uuid4())
        a["tasks"][tid]={"id":tid,"title":title,"kind":"routine","effort":2,"important":False,
                         "schedule_time":clock,"duration_min":minutes,"recurrence":{"days":weekdays},
                         "routine_start_date":first,"offline_revision":str(uuid.uuid4())}
    for title,clock,minutes in [("Rowan one-off late assignment","23:30",90),("Rowan one-off midnight","23:00",60),("Rowan one-off missing time",None,60)]:
        tid=add_task(a,title,first,duration=minutes)
        o=next(o for o in a["occurrences"].values() if o["task_id"]==tid)
        o.update(planned_clock=clock,scheduled_at=first+"T"+clock+":00+00:00" if clock else None)
    return a


def repeating_promise_account():
    a=account(REPEAT_USER,"Promise Willow")
    day=(now().date()-timedelta(days=4)).isoformat()
    for title in ("Past reading","Past notes"):
        tid=add_task(a,title,day)
        row=next(r for r in a["occurrences"].values() if r["task_id"]==tid)
        row.update(status="done",completed_at=day+"T09:00:00+00:00")
    a["closures"].add(day)
    pid=str(uuid.uuid4());start=(now().date()-timedelta(days=20)).isoformat()+"T00:00:00+00:00"
    a["promises"][pid]={"id":pid,"user_id":a["user"]["id"],"text":"Willow daily work","check_type":"task_linked","params":{"task_goal":"count","min_tasks":2},"weight":2,"status":"active","starts_at":start,"ends_at":None,"created_at":start}
    prayer_id=str(uuid.uuid4())
    a["promises"][prayer_id]={"id":prayer_id,"user_id":a["user"]["id"],"text":"Willow Isha mark","check_type":"prayer_linked","params":{"prayer_goal":"selected","prayer":"isha","timing":"marked"},"weight":2,"status":"active","starts_at":start,"ends_at":None,"created_at":start}
    next_day=(calendar_date.fromisoformat(day)+timedelta(days=1)).isoformat()
    a["older_prayer_mark"]={"occurrence_id":str(uuid.uuid4()),"prayer":"isha","window_start":day+"T20:00:00+00:00","window_end":next_day+"T04:00:00+00:00","marked_at":next_day+"T06:00:00+00:00","within_window":False}
    vow_id=str(uuid.uuid4());vow_result=str(uuid.uuid4())
    older_day=(calendar_date.fromisoformat(day)-timedelta(days=1)).isoformat()
    a["promises"][vow_id]={"id":vow_id,"user_id":a["user"]["id"],"text":"Willow quiet promise","check_type":"vow","params":{},"weight":1,"status":"ended","starts_at":start,"ends_at":day+"T00:00:00+00:00","created_at":start}
    a["older_vow_result"]={"id":vow_result,"user_id":a["user"]["id"],"promise_id":vow_id,"result_date":older_day,"result":"kept","trust_delta":1}
    a["vow_personal_corrections"]={}
    a["repeat_source"]=day
    return a


def promise_progress_account(archive=False):
    a=account(PROMISE_ARCHIVE_USER if archive else PROMISE_PROGRESS_USER,"Promise Juniper")
    owner=a["user"]["id"];today=now().date()
    start=(today-timedelta(days=30)).isoformat()+"T00:00:00+00:00"
    def promise(text,kind="vow",status="active",params=None,end=None):
        pid=str(uuid.uuid4())
        a["promises"][pid]={"id":pid,"user_id":owner,"text":text,"check_type":kind,"params":params or {},"weight":1,"status":status,"starts_at":start,"ends_at":end,"created_at":start}
        return pid
    def result(pid,days_ago,outcome="kept",delta=1):
        rid=str(uuid.uuid4())
        row={"id":rid,"user_id":owner,"promise_id":pid,"result_date":(today-timedelta(days=days_ago)).isoformat(),"result":outcome,"trust_delta":delta}
        a["progress_results"].append(row);return row
    a["progress_results"]=[];a["vow_personal_corrections"]={}
    active=promise("Read 20 minutes")
    for n in range(1,8):result(active,n)
    seven=promise("Seven daily pages")
    for n in range(1,8):result(seven,n)
    ended=promise("Read 20 minutes",status="ended",end=(today-timedelta(days=12)).isoformat()+"T00:00:00+00:00")
    result(ended,13,"broken",0);result(ended,14)
    quiet=promise("Keep my quiet plan")
    original=result(quiet,0)
    result(quiet,1,"broken",0);result(quiet,3)
    cid=str(uuid.uuid4())
    a["vow_personal_corrections"][cid]={"id":cid,"user_id":owner,"promise_id":quiet,"result_id":original["id"],"result_date":original["result_date"],"original_result":"kept","original_trust_delta":1,"result":"broken","trust_delta":-1}
    weekly=promise("Practice weekly",kind="task_linked",params={"task_goal":"weekly","task_id":str(uuid.uuid4()),"task_title":"Weekly practice","task_kind":"routine","week_days":[1,3,5],"min_tasks":1,"start_day":(today-timedelta(days=28+today.weekday())).isoformat(),"week_zone":"UTC"})
    result(weekly,3,"kept",2)
    if os.environ.get("LIFEQUEST_QA_TRUST_HISTORY")=="1" and not archive:
        # Isolate the Trust QA account from the unrelated existing promise
        # history fixture. Twelve prior fictional applied records, one saved
        # historical correction, and an initial record outside the read window.
        a["progress_results"]=[];a["vow_personal_corrections"]={};a["trust_history"]=[]
        a["promises"]={pid:a["promises"][pid] for pid in (active,ended)}
        a["profile"]["timezone"]="Asia/Karachi"
        ledger=a["trust_history"]
        ledger.append({"id":str(uuid.uuid4()),"user_id":owner,"delta":10,"reason":"initial_trust","created_at":(now()-timedelta(days=31)).isoformat(),"ref_id":None})
        for n in range(1,13):
            original=result(active,n)
            stamp=(now()-timedelta(days=n)).replace(microsecond=123456)
            ledger.append({"id":str(uuid.uuid4()),"user_id":owner,"delta":1,"reason":"vow_checkin" if n!=11 else "private-legacy-reason-fixture","created_at":stamp.isoformat(),"ref_id":active})
            if n==10:
                cid=str(uuid.uuid4())
                a["vow_personal_corrections"][cid]={"id":cid,"user_id":owner,"promise_id":active,"result_id":original["id"],"result_date":original["result_date"],"original_result":"kept","original_trust_delta":1,"result":"broken","trust_delta":-1}
                ledger.append({"id":str(uuid.uuid4()),"user_id":owner,"delta":-1,"reason":"vow_correction","created_at":stamp.replace(microsecond=123457).isoformat(),"ref_id":active})
        a["state"]["trust"]=sum(row["delta"] for row in ledger)
    if os.environ.get("LIFEQUEST_QA_PROMISE_RECAP_DENSE")=="1" and not archive:
        # Legacy rows deliberately share wording but have distinct identities,
        # start dates and saved outcomes. No automatic new promise creation.
        for n in range(8):
            pid=promise("Legacy shared promise" if n in (0,7) else f"Other saved promise {n:02d}")
            stamp=(today-timedelta(days=12+n)).isoformat()+"T00:00:00+00:00"
            a["promises"][pid].update(starts_at=stamp,created_at=stamp)
            result(pid,1,"broken" if n==7 else "kept",0)
    if archive:
        # Long-time account: every active promise is older than the recent
        # archive. Tie timestamps exercise the stable UUID keyset.
        for i in range(76):
            pid=promise(f"Archived promise {i:02d}",status="ended",end=(today-timedelta(days=1)).isoformat()+"T00:00:00+00:00")
            a["promises"][pid]["created_at"]=(today-timedelta(days=2+i//4)).isoformat()+"T12:00:00+00:00"
    return a


def repeating_candidate(a,pid,day):
    p=a["promises"].get(pid)
    if not p or p["status"]!="active" or day!=a.get("repeat_source") or day not in a["closures"] or any(r["result"]["result_date"]==day and a["promises"][r["promise_id"]]["check_type"]==p["check_type"] for r in a["repeat_receipts"].values()):return None
    if p["check_type"]=="prayer_linked":
        return {"kind":"prayer_period","owner_id":a["user"]["id"],"promise_id":pid,"review_day":now().date().isoformat(),"zone":"UTC","source_start":day,"source_day":day,"rule":"marked","target":1,"completed":1,"contract_start":p["starts_at"],"contract_end":p["ends_at"],"marks":[a["older_prayer_mark"]]}
    rows=[{"occurrence_id":o["id"],"task_id":o["task_id"],"task_title":a["tasks"][o["task_id"]]["title"],"day":day,"completed_at":o["completed_at"]}
          for o in a["occurrences"].values() if o["occurrence_date"]==day and o["status"]=="done" and o.get("completed_at")]
    if len(rows)!=2:return None
    closed=(calendar_date.fromisoformat(day)+timedelta(days=1)).isoformat()+"T12:00:00+00:00"
    return {"kind":"repeating_task","owner_id":a["user"]["id"],"promise_id":pid,"review_day":now().date().isoformat(),"zone":"UTC","source_start":day,"source_day":day,"rule":"count","target":2,"completed":2,"contract_start":p["starts_at"],"contract_end":p["ends_at"],"rule_details":None,"closures":[{"day":day,"total":2,"done":2,"closed_at":closed}],"completions":rows}


def passive_account():
    a=account(PASSIVE_USER,"Reminder Birch")
    a["profile"]["nags_enabled"]=True
    start=now().replace(second=0,microsecond=0)
    tid=add_task(a,"Birch timed stretch",start.date().isoformat(),duration=15)
    a["tasks"][tid]["schedule_time"]=start.strftime("%H:%M")
    o=next(row for row in a["occurrences"].values() if row["task_id"]==tid)
    o["planned_clock"]=start.strftime("%H:%M")
    o["scheduled_at"]=start.isoformat()
    return a



def rhythm_account():
    a=account(RHYTHM_USER,"Rhythm Willow")
    at=now();offset=12-at.hour
    zone="UTC" if offset==0 else "Etc/GMT"+("-" if offset>0 else "+")+str(abs(offset))
    local=at.astimezone(ZoneInfo(zone));day=local.date().isoformat()
    a["profile"].update(timezone=zone,nags_enabled=True)
    a["state"].update(streak_current=5,streak_best=5)
    a["closures"].update((local.date()-timedelta(days=i)).isoformat() for i in range(1,8))
    add_task(a,"Willow flexible task",day,duration=20)
    start=local.replace(second=0,microsecond=0)
    a["rhythm_target"]={"kind":"rhythm","clock":start.strftime("%H:%M"),"at_ms":int(start.timestamp()*1000)}
    return a

def plan_account():
    a=account(PLAN_USER,"Planning Maple")
    at=now()
    # Any UTC hour maps to local 16 using a legal fixed-offset IANA zone.
    offset=(16-at.hour+12)%24-12
    zone="UTC" if offset==0 else "Etc/GMT"+("-" if offset>0 else "+")+str(abs(offset))
    local=at.astimezone(ZoneInfo(zone))
    a["profile"].update(timezone=zone,nags_enabled=True)
    a["state"].update(streak_current=3,streak_best=3)
    a["closures"].update((local.date()-timedelta(days=i)).isoformat() for i in range(1,8))
    start=local.replace(hour=16,minute=0,second=0,microsecond=0)
    # A known fictional aggregate; authoritative prior receipt eligibility
    # is separately verified against real migrations, never fabricated by app.
    a["plan_target"]={"kind":"plan","clock":"16:00","at_ms":int(start.timestamp()*1000)}
    return a


def late_account():
    a=account(LATE_USER,"Night Cedar")
    at=now()
    # Map the real emulator/fixture clock to 01:xx in a legal fixed-offset
    # IANA zone; login, mark and restart remain well inside the late window.
    offset=(1-at.hour+12)%24-12
    zone="UTC" if offset==0 else "Etc/GMT"+("-" if offset>0 else "+")+str(abs(offset))
    local=at.astimezone(ZoneInfo(zone));day=local.date().isoformat()
    a["profile"].update(timezone=zone,nags_enabled=True)
    # Fictional known historical pattern; canonical source requirements are
    # independently exercised by the actual full migration D6 SQL test.
    a["state"].update(streak_current=2,streak_best=2)
    a["closures"].update((local.date()-timedelta(days=i)).isoformat() for i in range(1,8))
    add_task(a,"Night notes",day,duration=20)
    add_task(a,"Night review later",day,duration=20)
    a["late_receipts"]={}
    return a

def late_fixture_target(a):
    if a["user"]["email"]!=LATE_USER or not a["profile"]["nags_enabled"]:return None
    z=ZoneInfo(a["profile"]["timezone"]);at=now();local=at.astimezone(z);day=local.date().isoformat()
    if 4<=local.hour<23 or day in a["closures"]:return None
    start=a["profile"].get("quiet_hours_start");end=a["profile"].get("quiet_hours_end")
    if start and end:
        clock=local.strftime("%H:%M")
        if (start[:5]<=clock<end[:5] if start[:5]<=end[:5] else clock>=start[:5] or clock<end[:5]):return None
    candidates=[]
    for oid,receipt in a["late_receipts"].items():
        o=a["occurrences"].get(oid)
        if not o or o["status"]!="done" or o["occurrence_date"]!=day or o.get("completed_at")!=receipt["at"]:continue
        marked=datetime.fromisoformat(receipt["at"]);wall=marked.astimezone(z)
        if not marked<=at<marked+timedelta(seconds=120) or wall.date()!=local.date() or 4<=wall.hour<23:continue
        candidates.append((marked,o,receipt))
    if not candidates:return None
    marked,o,receipt=max(candidates,key=lambda x:(x[0],x[1]["id"]))
    pattern=a["state"]["streak_current"]>=2 and not any(c["rule_id"]=="D6_late_pattern" for c in a["passive_claims"].values())
    return {"kind":"late_completion","task_id":o["task_id"],"occurrence_id":o["id"],"event_id":receipt["event_id"],
            "at_ms":int(marked.timestamp()*1000),"clock":marked.astimezone(z).strftime("%H:%M"),"pattern":pattern}



def timed_account(email):
    assert email in TIMED_USERS
    early=email==EARLY_USER
    a=account(email,"Early Alder" if early else "On-time Ash")
    at=now()
    # Real UTC/device clock remains unchanged. Fixed IANA offset places the
    # fictional profile at 10:xx, safely away from midnight and D6.
    offset=(10-at.hour+12)%24-12
    zone="UTC" if offset==0 else "Etc/GMT"+("-" if offset>0 else "+")+str(abs(offset))
    local=at.astimezone(ZoneInfo(zone));day=local.date().isoformat()
    a["profile"].update(timezone=zone,nags_enabled=True)
    a["state"]["trust"]=0 if early else 75
    start=(local+timedelta(hours=2) if early else local-timedelta(minutes=30)).replace(second=0,microsecond=0)
    duration=25 if early else 180
    tid=add_task(a,"Early notes" if early else "Scheduled notes",day,duration=duration)
    oid=next(o["id"] for o in a["occurrences"].values() if o["task_id"]==tid)
    item=a["occurrences"].pop(oid)
    # Make the on-time fixture's stable occurrence ID satisfy the real rare
    # gate. It is a fictional seeded row, not an injected app decision.
    if not early:oid="0"+oid[1:]
    item.update(id=oid,planned_clock=start.strftime("%H:%M"),scheduled_at=start.astimezone(timezone.utc).isoformat())
    a["occurrences"][oid]=item
    a["tasks"][tid]["schedule_time"]=start.strftime("%H:%M")
    add_task(a,"Another open task",day,duration=10)
    a["timed_receipts"]={};a["timed_requests"]={};a["timed_attempts"]=0
    return a


def timed_receipt_snapshot(a,o):
    t=a["tasks"].get(o["task_id"])
    return {"start":o.get("scheduled_at"),"clock":o.get("planned_clock"),"duration":t.get("duration_min"),
            "zone":a["profile"]["timezone"],"task_revision":t.get("offline_revision"),
            "occurrence_revision":o.get("offline_revision")} if t else None


def quick_account():
    a=account(QUICK_USER,"Quick Rowan")
    at=now();offset=(10-at.hour+12)%24-12
    zone="UTC" if offset==0 else "Etc/GMT"+("-" if offset>0 else "+")+str(abs(offset))
    a["profile"].update(timezone=zone,nags_enabled=True)
    a.update(timed_receipts={},timed_requests={},timed_attempts=0,quick_seen=set())
    return a


def calm_return_account():
    a=account(RETURN_USER,"Returning Hazel")
    at=now();offset=(10-at.hour+12)%24-12
    zone="UTC" if offset==0 else "Etc/GMT"+("-" if offset>0 else "+")+str(abs(offset))
    a["profile"].update(timezone=zone,nags_enabled=True)
    day=at.astimezone(ZoneInfo(zone)).date().isoformat()
    add_task(a,"Review lecture notes",day,duration=None);add_task(a,"Put away books",day,duration=None)
    a.update(timed_receipts={},timed_requests={},timed_attempts=0,quick_seen=set(),return_breaks={},return_pokes={})
    return a


def calm_fixture_target(a):
    if a["user"]["email"]!=RETURN_USER or not a["profile"]["nags_enabled"]:return None
    zone=a["profile"]["timezone"];z=ZoneInfo(zone);at=now();local=at.astimezone(z);day=local.date().isoformat()
    until=a["state"].get("cooldown_until")
    if not until or not 4<=local.hour<23 or day in a["closures"]:return None
    ended=datetime.fromisoformat(until)
    if ended.astimezone(z).date()!=local.date() or not ended+timedelta(minutes=2)<=at<ended+timedelta(minutes=12):return None
    start=a["profile"].get("quiet_hours_start");end=a["profile"].get("quiet_hours_end")
    if start and end:
        wall=local.strftime("%H:%M")
        if (start[:5]<=wall<end[:5] if start[:5]<=end[:5] else wall>=start[:5] or wall<end[:5]):return None
    receipt=next((r for r in a["return_breaks"].values() if r["outcome"]=="started" and r["cooldown_until"]==until),None)
    if not receipt:return None
    candidates=[]
    for oid,r in a["timed_receipts"].items():
        o=a["occurrences"].get(oid)
        if not o or o["status"]!="done" or o["occurrence_date"]!=day or o.get("completed_at")!=r["at"] or r.get("recheck"):continue
        m=datetime.fromisoformat(r["at"])
        if ended<=m<ended+timedelta(minutes=10) and m<=at:candidates.append((m,o,r))
    if not candidates:return None
    m,o,r=max(candidates,key=lambda c:(c[0],c[1]["id"]))
    if not at-timedelta(seconds=120)<m<=at:return None
    prior=[c for c in candidates if c[1]["task_id"]!=o["task_id"] and c[0]<=m-timedelta(minutes=2)]
    if not prior:return None
    pm,po,pr=max(prior,key=lambda c:(c[0],c[1]["id"]))
    ms=lambda n:int(n.timestamp()*1000)
    return {"kind":"calm_return","shutdown_id":receipt["request_id"],"ended_ms":ms(ended),"task_id":o["task_id"],"occurrence_id":o["id"],"event_id":r["event_id"],"at_ms":ms(m),"prior_task_id":po["task_id"],"prior_occurrence_id":po["id"],"prior_event_id":pr["event_id"],"prior_at_ms":ms(pm)}


def quick_fixture_target(a):
    zone=a["profile"]["timezone"];z=ZoneInfo(zone);at=now();local=at.astimezone(z);day=local.date().isoformat()
    if not a["profile"]["nags_enabled"] or not 4<=local.hour<23 or day in a["closures"]:return None
    start=a["profile"].get("quiet_hours_start");end=a["profile"].get("quiet_hours_end")
    if start and end:
        clock=local.strftime("%H:%M")
        if (start[:5]<=clock<end[:5] if start[:5]<=end[:5] else clock>=start[:5] or clock<end[:5]):return None
    cooldown=a["state"].get("cooldown_until")
    if cooldown and datetime.fromisoformat(cooldown)>at:return None
    candidates=[]
    for oid,receipt in a["timed_receipts"].items():
        o=a["occurrences"].get(oid);t=a["tasks"].get(o["task_id"]) if o else None
        if not o or not t or o["status"]!="done" or o["occurrence_date"]!=day or o.get("completed_at")!=receipt["at"] or receipt.get("timing")!=timed_receipt_snapshot(a,o):continue
        if o.get("planned_clock") or o.get("scheduled_at") or t.get("schedule_time") or not t.get("quick_mark_created_at") or receipt.get("recheck"):continue
        marked=datetime.fromisoformat(receipt["at"]);created=datetime.fromisoformat(t["quick_mark_created_at"])
        if not created<=marked<=created+timedelta(seconds=10) or not at-timedelta(seconds=420)<marked<=at:continue
        if marked.astimezone(z).date()!=local.date() or created.astimezone(z).date()!=local.date() or not 4<=created.astimezone(z).hour<23:continue
        candidates.append((marked,created,o,receipt))
    if not candidates:return None
    m,created,o,r=max(candidates,key=lambda c:(c[0],c[2]["id"]))
    if not at-timedelta(seconds=120)<m<=at:return None
    prior=[c for c in candidates if c[2]["task_id"]!=o["task_id"] and m-timedelta(minutes=5)<=c[0]<=m and abs((created-c[1]).total_seconds())>=1]
    if not prior:return None
    pm,pc,po,pr=max(prior,key=lambda c:(c[0],c[2]["id"]))
    ms=lambda n:int(n.timestamp()*1000)
    return {"kind":"instant_completion","task_id":o["task_id"],"occurrence_id":o["id"],"event_id":r["event_id"],"at_ms":ms(m),"created_ms":ms(created),"mode":"instant","prior_task_id":po["task_id"],"prior_occurrence_id":po["id"],"prior_event_id":pr["event_id"],"prior_at_ms":ms(pm),"prior_created_ms":ms(pc)}


def timed_fixture_target(a):
    if a["user"]["email"]==QUICK_USER:return quick_fixture_target(a)
    if a["user"]["email"] not in TIMED_USERS or not a["profile"]["nags_enabled"]:return None
    zone=a["profile"]["timezone"];z=ZoneInfo(zone);at=now();local=at.astimezone(z);day=local.date().isoformat()
    if not 4<=local.hour<23 or day in a["closures"]:return None
    cooldown=a["state"].get("cooldown_until")
    if cooldown and datetime.fromisoformat(cooldown)>at:return None
    start=a["profile"].get("quiet_hours_start");end=a["profile"].get("quiet_hours_end")
    if start and end:
        clock=local.strftime("%H:%M")
        if (start[:5]<=clock<end[:5] if start[:5]<=end[:5] else clock>=start[:5] or clock<end[:5]):return None
    candidates=[]
    for oid,receipt in a["timed_receipts"].items():
        o=a["occurrences"].get(oid)
        if not o or o["status"]!="done" or o["occurrence_date"]!=day or o.get("completed_at")!=receipt["at"]:continue
        snap=timed_receipt_snapshot(a,o)
        if not snap or snap!=receipt["timing"] or not snap["start"] or not snap["clock"] or type(snap["duration"]) is not int or not 1<=snap["duration"]<=1440:continue
        marked=datetime.fromisoformat(receipt["at"]);wall=marked.astimezone(z)
        scheduled=datetime.fromisoformat(snap["start"]);planned=scheduled.astimezone(z)
        if not marked<=at<marked+timedelta(seconds=120) or wall.date()!=local.date() or not 4<=wall.hour<23:continue
        if planned.date()!=local.date() or planned.strftime("%H:%M")!=snap["clock"][:5]:continue
        candidates.append((marked,o,receipt,scheduled,snap["duration"]))
    if not candidates:return None
    marked,o,receipt,scheduled,duration=max(candidates,key=lambda x:(x[0],x[1]["id"]))
    if marked<=scheduled-timedelta(minutes=30):mode="early"
    elif a["state"]["trust"]>=75 and o["id"][0] in "01" and scheduled<=marked<scheduled+timedelta(minutes=duration):mode="on_time"
    else:return None
    for pending in a["occurrences"].values():
        if pending["status"]!="pending" or pending["occurrence_date"]!=day:continue
        if pending.get("planned_clock") and not pending.get("scheduled_at"):return None
        if pending.get("scheduled_at"):
            starts=datetime.fromisoformat(pending["scheduled_at"]);mins=a["tasks"][pending["task_id"]].get("duration_min")
            if starts<=at and (type(mins) is not int or mins<1 or at<starts+timedelta(minutes=mins)):return None
    return {"kind":"timed_completion","task_id":o["task_id"],"occurrence_id":o["id"],"event_id":receipt["event_id"],
            "at_ms":int(marked.timestamp()*1000),"start_ms":int(scheduled.timestamp()*1000),"duration":duration,"mode":mode}


def plan_fixture_target(a):
    target=a.get("plan_target");zone=a["profile"]["timezone"];at=now();local=at.astimezone(ZoneInfo(zone));day=local.date().isoformat()
    if not target or not a["profile"]["nags_enabled"] or a["profile"].get("morning_review_time") or a["state"]["streak_current"]<3:return None
    if any(row["occurrence_date"]==day and row["status"]=="done" for row in a["occurrences"].values()):return None
    if not target["at_ms"]<=at.timestamp()*1000<target["at_ms"]+3600000:return None
    return target


def rhythm_fixture_target(a):
    target=a.get("rhythm_target");zone=a["profile"]["timezone"];at=now();local=at.astimezone(ZoneInfo(zone));day=local.date().isoformat()
    if not target or not a["profile"]["nags_enabled"] or a["profile"].get("morning_review_time") or a["state"]["streak_current"]<5:return None
    if not any(row["occurrence_date"]==day and row["status"]=="pending" for row in a["occurrences"].values()) or any(row["occurrence_date"]==day and row["status"]=="done" for row in a["occurrences"].values()):return None
    if at.timestamp()*1000>=target["at_ms"]+3600000:return None
    return target


def routine_source(task):
    if not task or task["kind"]!="routine":return None
    return {"id":task["id"],"revision":task["offline_revision"],"start":task["routine_start_date"],"title":task["title"],
            "effort":task["effort"],"important":task["important"],"duration":task["duration_min"],"clock":task["schedule_time"],"days":task["recurrence"]["days"]}


def routine_projection(a,review,today):
    if not isinstance(review,dict) or set(review)-{"projection_token","conflict_policy"}!={"series","title","kind","effort","important","duration","clock","days"}:raise ValueError("Invalid routine review")
    source=review["series"]
    if not isinstance(source,dict) or source!=routine_source(a["tasks"].get(source.get("id"))):return None
    if review["kind"]!="routine" or not isinstance(review["title"],str) or not 1<=len(review["title"].strip())<=120 or not isinstance(review["days"],list) or not review["days"] or sorted(set(review["days"]))!=review["days"] or any(type(x) is not int or not 1<=x<=7 for x in review["days"]) or type(review["effort"]) is not int or not 1<=review["effort"]<=5 or type(review["important"]) is not bool or review["duration"] is not None and (type(review["duration"]) is not int or not 1<=review["duration"]<=1440):raise ValueError("Invalid series details")
    start=calendar_date.fromisoformat(source["start"])
    if start<=today:raise ValueError("Only future-start native fixture supported")
    if review["clock"] is not None:utc_clock(start,review["clock"])
    rows=[]
    for i in range(365):
        day=start+timedelta(days=i)
        if day.isoweekday() not in review["days"] or review["clock"] is None:continue
        if review["clock"]==source["clock"][:5] and review["duration"]==source["duration"] and day.isoweekday() in source["days"]:continue
        rows.append({"day":day.isoformat(),"clock":review["clock"]+":00","at":utc_clock(day,review["clock"]).isoformat()})
    token=hashlib.md5(json.dumps(rows,sort_keys=True).encode()).hexdigest()
    return rows,token

def agenda_plan_rows(a,target):
    day=target.isoformat();prior=(target-timedelta(days=1)).isoformat();rows=[]
    for item in a["occurrences"].values():
        if item["status"]!="pending" or item["occurrence_date"] not in (day,prior) or item["occurrence_date"] in a["closures"]:continue
        if item["occurrence_date"]==prior and not (item["scheduled_at"] or item["planned_clock"]):continue
        task=a["tasks"][item["task_id"]]
        rows.append({"id":item["id"],"task_id":task["id"],"title":task["title"],"day":item["occurrence_date"],
                     "clock":item["planned_clock"],"at":item["scheduled_at"],"minutes":task["duration_min"],"kind":task["kind"],
                     "important":task["important"],"locked":False,"virtual":False})
    return sorted(rows,key=lambda r:(r["day"],r["id"]))


def utc_clock(day,value):
    if not isinstance(value,str) or len(value)!=5 or value[2]!=":":raise ValueError("Invalid clock")
    result=datetime.fromisoformat(day.isoformat()+"T"+value+":00+00:00")
    if result.strftime("%H:%M")!=value:raise ValueError("Invalid clock")
    return result



def apply_agenda_plan(a,plan,current):
    if not isinstance(plan,dict) or set(plan)!={"day","start","end","rest","rows"} or not isinstance(plan["rows"],list) or not 1<=len(plan["rows"])<=8 or type(plan["rest"]) is not int or not 0<=plan["rest"]<=120:
        raise ValueError("Invalid exact reviewed plan")
    try:
        target=calendar_date.fromisoformat(plan["day"])
        start=utc_clock(target,plan["start"]);end=utc_clock(target,plan["end"])
    except (ValueError,TypeError):raise ValueError("Invalid reviewed time window")
    if target.isoformat()!=plan["day"] or target.isoformat() in a["closures"] or not current<=target<=current+timedelta(days=6) or start<=now() or start+timedelta(minutes=plan["rest"])>=end:return None
    fixed=[];seen=set();accepted=[]
    for row in agenda_plan_rows(a,target):
        if row["at"] is not None:
            at=datetime.fromisoformat(row["at"])
            fixed.append((at,at+timedelta(minutes=row["minutes"] or 1440)))
        elif row["clock"] is not None:return None
    for r in plan["rows"]:
        if not isinstance(r,dict) or set(r)!={"id","task_id","title","minutes","time","at","end_at"}:raise ValueError("Invalid reviewed row")
        item=a["occurrences"].get(r["id"]);task=a["tasks"].get(r["task_id"])
        if not item or not task or item["task_id"]!=r["task_id"] or item["occurrence_date"]!=plan["day"] or item["status"]!="pending" or item["scheduled_at"] is not None or item["planned_clock"] is not None or task.get("kind")!="one_off" or task.get("archived_at") or task.get("schedule_time") is not None or task["title"]!=r["title"] or task["duration_min"]!=r["minutes"] or type(r["minutes"]) is not int or not 1<=r["minutes"]<=1440 or r["id"] in seen:return None
        try:
            at=utc_clock(target,r["time"]);until=at+timedelta(minutes=r["minutes"])
            if at!=datetime.fromisoformat(r["at"]) or until!=datetime.fromisoformat(r["end_at"]):return None
        except (ValueError,TypeError):raise ValueError("Invalid reviewed clock")
        if at<start+timedelta(minutes=plan["rest"]) or until>end or any(at<hi+timedelta(minutes=10) and lo<until+timedelta(minutes=10) for lo,hi in fixed):return None
        fixed.append((at,until));seen.add(r["id"]);accepted.append((item,r,at,until))
    # Validate every row before any mutation, like the canonical atomic request.
    result=[]
    for item,r,at,until in accepted:
        item["scheduled_at"]=at.isoformat();item["planned_clock"]=r["time"];item["offline_revision"]=str(uuid.uuid4())
        result.append({"id":r["id"],"task_id":r["task_id"],"at":at.isoformat(),"end_at":until.isoformat()})
    return result


def get_filtered(rows, q):
    for key, values in q.items():
        if key not in {"id", "task_id", "occurrence_date", "status", "kind", "prayer", "date"}:
            continue
        for value in values:
            op, _, rhs = value.partition(".")
            if op == "eq":
                rows = [r for r in rows if str(r.get(key)) == rhs]
            elif op == "gt":
                rows = [r for r in rows if str(r.get(key)) > rhs]
            elif op == "gte":
                rows = [r for r in rows if str(r.get(key)) >= rhs]
            elif op == "lte":
                rows = [r for r in rows if str(r.get(key)) <= rhs]
            elif op == "in":
                rows = [r for r in rows if str(r.get(key)) in rhs.strip("()").split(",")]
    return rows

def agenda_read_page(rows, q):
    # Implement the real explicit keyset query and response cap. Other
    # fixtures retain their previous order for legacy small reads.
    if q.get("order")==["id.asc"]:
        rows=sorted(rows,key=lambda row:row["id"])
    if os.environ.get("LIFEQUEST_QA_DENSE_AGENDA")=="1" or "limit" in q:
        rows=rows[:min(1000,int(q.get("limit",["1000"])[0]))]
    return rows



class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        # Never log authorization headers or request bodies.
        pass

    def respond(self, data, status=200, count=None):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        if count is not None:
            self.send_header("Content-Range", (f"0-{len(data)-1}/{count}" if data else f"*/{count}"))
            self.send_header("Access-Control-Expose-Headers", "Content-Range")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def reject(self, message, status=400):
        self.respond({"message": message, "msg": message, "error_description": message,
                      "code": "fixture_rejected"}, status)

    def do_OPTIONS(self):
        self.respond({})

    def do_GET(self):
        self.handle_request()

    def do_POST(self):
        self.handle_request()

    def do_PATCH(self):
        self.handle_request()

    def do_PUT(self):
        self.handle_request()

    def handle_request(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if u.path == "/health" and self.command == "GET":
            return self.respond({"fixture": True})
        if u.path in ("/api/tags","/api/chat"):
            global LOCAL_CONVERSATION_POSTS
            if u.query or self.headers.get("apikey") is not None or self.headers.get("Authorization") is not None:
                return self.reject("No account credentials or query accepted by the fictional model",403)
            if self.command=="GET" and u.path=="/api/tags":
                return self.respond({"models":[{"name":LOCAL_CONVERSATION_MODEL,"size":400000000}]})
            if self.command!="POST" or u.path!="/api/chat":
                return self.reject("Unsupported fictional model operation",405)
            try:
                length=int(self.headers.get("Content-Length","0"))
                if not 1<=length<=16000:return self.reject("Invalid fictional model request",400)
                data=json.loads(self.rfile.read(length))
                messages=data.get("messages")
                schema=data.get("format")
                valid=isinstance(data,dict) and set(data)=={"model","stream","format","messages","options"} and data["model"]==LOCAL_CONVERSATION_MODEL and data["stream"] is False and isinstance(messages,list) and len(messages)==2 and isinstance(messages[0],dict) and set(messages[0])=={"role","content"} and messages[0]["role"]=="system" and isinstance(messages[0]["content"],str) and messages[1]=={"role":"user","content":LOCAL_CONVERSATION_MESSAGE} and isinstance(schema,dict) and schema.get("additionalProperties") is False and schema.get("required")==["kind","reply"]
                if not valid:return self.reject("Only the exact unauthenticated fictional conversation is accepted",400)
            except (ValueError,TypeError,AttributeError,KeyError):
                return self.reject("Invalid fictional model request",400)
            with LOCK:
                LOCAL_CONVERSATION_POSTS+=1
            return self.respond({"message":{"content":json.dumps({"kind":"reply","reply":LOCAL_CONVERSATION_REPLY})}})
        if self.headers.get("apikey") != KEY:
            return self.reject("Fixture key required", 401)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length > 65536:
                return self.reject("Fixture request too large", 413)
            b = json.loads(self.rfile.read(length)) if length else {}
            if not isinstance(b, dict):
                return self.reject("Expected an object")
        except (ValueError, TypeError):
            return self.reject("Invalid request")
        global RECOVERY_LINK,RECOVERY_REQUESTS,RECOVERY_PASSWORD,RECOVERY_CHANGES
        with LOCK:
            if self.command=="POST" and u.path=="/qa/local-conversation-count":
                if self.headers.get("X-LifeQuest-QA-Control")!="local-fixture-clock" or b!={}:
                    return self.reject("QA control required",403)
                return self.respond({"posts":LOCAL_CONVERSATION_POSTS})
            # Deterministic browser-only civil day rollover. A real-clock
            # native fixture is ineligible, and the exact expected clock
            # prevents accidental repeated steps. No account records change.
            if self.command=="POST" and u.path=="/qa/advance-calendar":
                global _FROZEN_CLOCK
                if self.headers.get("X-LifeQuest-QA-Control")!="local-fixture-clock" or self.headers.get("Authorization") is not None or _FROZEN_CLOCK is None:
                    return self.reject("Frozen QA clock control required",403)
                seconds=b.get("seconds")
                if set(b)!={"expected_now","seconds"} or type(seconds) is not int or not 1<=seconds<=26*3600:
                    return self.reject("Invalid calendar clock step")
                if b["expected_now"]!=_FROZEN_CLOCK.isoformat():
                    return self.reject("Synthetic calendar clock changed",409)
                _FROZEN_CLOCK+=timedelta(seconds=seconds)
                return self.respond({"now":_FROZEN_CLOCK.isoformat()})
            # Test harness only: advance the synthetic focus clock, not the
            # app's device clock, other records, or a real service.
            if self.command == "POST" and u.path == "/qa/advance-focus":
                if self.headers.get("X-LifeQuest-QA-Control") != "local-fixture-clock":
                    return self.reject("QA control required",403)
                email, seconds = b.get("email"), b.get("seconds")
                if email not in ACCOUNTS or type(seconds) is not int or not 1<=seconds<=3600:
                    return self.reject("Invalid fixture clock step")
                ACCOUNTS[email]["focus_offset"] += seconds
                return self.respond({"advanced":seconds})
            # Read-only diagnostics for the real native/credential poke journey.
            # No clock, shutdown or account state changes via this endpoint.
            if self.command=="POST" and u.path=="/qa/return-break-result":
                if self.headers.get("X-LifeQuest-QA-Control")!="local-fixture-clock" or b!={"email":RETURN_USER}:
                    return self.reject("QA control required",403)
                a=ACCOUNTS.get(RETURN_USER)
                if not a:return self.reject("Fixture account unavailable",404)
                times=sorted(a["return_pokes"].values())
                started=[r for r in a["return_breaks"].values() if r["outcome"]=="started"]
                return self.respond({"pokes":len(times),"span_ms":round((times[-1]-times[0]).total_seconds()*1000) if times else 0,
                    "started":len(started),"duration_seconds":started[0]["duration_seconds"] if started else None})
            # Isolated test transport only: fail one fictional account's
            # progression GETs, without changing the saved state or another
            # owner. This is not exposed by the app or a production endpoint.
            if self.command=="POST" and u.path=="/qa/progression-read-fault":
                if self.headers.get("X-LifeQuest-QA-Control")!="local-fixture-clock" or set(b)!={"email","enabled"} or b["email"]!=EXISTING or type(b["enabled"]) is not bool:
                    return self.reject("QA control required",403)
                a=ACCOUNTS.get(EXISTING)
                if not a:return self.reject("Fixture account unavailable",404)
                a["progression_read_fault"]=b["enabled"]
                return self.respond({"enabled":b["enabled"]})
            if self.command=="POST" and u.path=="/qa/passive-result":
                if self.headers.get("X-LifeQuest-QA-Control")!="local-fixture-clock" or set(b)!={"email"} or b["email"] not in (PASSIVE_USER,RHYTHM_USER,PLAN_USER,LATE_USER,*OVERDUE_USERS,*COMPLETION_USERS):
                    return self.reject("QA control required",403)
                a=ACCOUNTS.get(b["email"])
                if not a:return self.reject("Fixture account unavailable",404)
                return self.respond({"attempts":a.get("timed_attempts",a["passive_attempts"]),"claims":len(a["passive_claims"]),"shown":a["passive_shown"]})
            if self.command == "POST" and u.path == "/auth/v1/recover":
                if not RECOVERY_ENABLED or q.get("redirect_to")!=["http://127.0.0.1:8766/?recover=1"] or b.get("email") not in (RECOVERY_USER,"unknown-recovery@example.invalid"):
                    return self.reject("Fictional recovery only",403)
                RECOVERY_REQUESTS+=1
                if b["email"]==RECOVERY_USER:
                    def enc(value):
                        return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")
                    access=enc({"alg":"HS256","typ":"JWT"})+"."+enc({"sub":ACCOUNTS[RECOVERY_USER]["user"]["id"],"exp":int(now().timestamp())+1800,"jti":str(uuid.uuid4())})+"."+enc("fictional")
                    refresh="unused-fixture-recovery-"+str(uuid.uuid4())
                    TOKENS[access]=RECOVERY_USER;RECOVERY_TOKENS.add(access)
                    RECOVERY_LINK={"access_token":access,"refresh_token":refresh}
                return self.respond({})
            if self.command == "POST" and u.path == "/qa/recovery-link":
                if not RECOVERY_ENABLED or self.headers.get("X-LifeQuest-QA-Control")!="local-fixture-clock" or self.headers.get("Authorization") is not None or b!={}:
                    return self.reject("Fictional recovery control required",403)
                return self.respond({"link":RECOVERY_LINK,"requests":RECOVERY_REQUESTS,"changes":RECOVERY_CHANGES})
            if self.command == "POST" and u.path in ("/auth/v1/token", "/auth/v1/signup"):
                email = b.get("email")
                known_email=email in (EXISTING,FRESH,PRAYER_USER,AGENDA_USER,OVERNIGHT_USER,PASSIVE_USER,REPEAT_USER,PROMISE_PROGRESS_USER,PROMISE_ARCHIVE_USER,RHYTHM_USER,GIFT_USER,PLAN_USER,ADVICE_USER,ADVICE_OTHER,LATE_USER,LEARNING_SCHEDULE_USER,*OVERDUE_USERS,*COMPLETION_USERS)
                if RECOVERY_ENABLED and email==RECOVERY_USER and u.path.endswith("/token"):known_email=True
                supplied=b.get("password")
                expected=RECOVERY_PASSWORD if RECOVERY_ENABLED and email==RECOVERY_USER else PASSWORD
                if not known_email or supplied != expected:
                    # This service only accepts fictional test identities.
                    # Diagnostics never echo the submitted email or password.
                    print("Synthetic auth mismatch: action="+("signup" if u.path.endswith("/signup") else "password")+
                          " known_email="+str(known_email)+" password_length="+str(len(supplied) if isinstance(supplied,str) else -1)+
                          " expected_password_match="+str(supplied==PASSWORD)+
                          " mismatch_count="+str(sum(a!=b for a,b in zip(supplied,PASSWORD)) if isinstance(supplied,str) and len(supplied)==len(PASSWORD) else -1),flush=True)
                    return self.reject("Invalid login credentials", 400)
                if u.path.endswith("/signup"):
                    if email != FRESH or email in ACCOUNTS:
                        return self.reject("Synthetic account already registered")
                    ACCOUNTS[email] = account(email)
                if email==AGENDA_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=agenda_account()
                if email==OVERNIGHT_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=overnight_account()
                if email==PROMISE_PROGRESS_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=promise_progress_account()
                if email==PROMISE_ARCHIVE_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=promise_progress_account(archive=True)
                if email==REPEAT_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=repeating_promise_account()
                if email==PASSIVE_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=passive_account()
                if email==GIFT_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=gift_account()
                if email==PLAN_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=plan_account()
                if email in (ADVICE_USER,ADVICE_OTHER) and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=advice_account(email)
                if email in OVERDUE_USERS and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=overdue_account(email)
                if email==LEARNING_SCHEDULE_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=learning_schedule_account()
                if email==LATE_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=late_account()
                if email in TIMED_USERS and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=timed_account(email)
                if email==QUICK_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=quick_account()
                if email==RETURN_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=calm_return_account()
                if email==RHYTHM_USER and u.path.endswith("/token") and q.get("grant_type")==["password"] and email not in ACCOUNTS:
                    ACCOUNTS[email]=rhythm_account()
                if email not in ACCOUNTS or (u.path.endswith("/token") and q.get("grant_type") != ["password"]):
                    return self.reject("Invalid login credentials")
                return self.respond(session(email))
            token = self.headers.get("Authorization", "").removeprefix("Bearer ")
            email = TOKENS.get(token)
            if not email or token in REVOKED:
                return self.reject("Fixture session is not authenticated", 401)
            a = ACCOUNTS[email]
            owner = a["user"]["id"]
            if any(v != "eq." + owner for v in q.get("user_id", [])):
                return self.reject("Different fixture owner", 403)
            for field in ("expected_owner", "p_expected_owner", "p_user_id"):
                if field in b and b[field] != owner:
                    return self.reject("Different fixture owner", 403)
            if self.command == "GET" and u.path == "/auth/v1/user":
                return self.respond(a["user"])
            if self.command == "PUT" and u.path == "/auth/v1/user":
                if not RECOVERY_ENABLED or email!=RECOVERY_USER or token not in RECOVERY_TOKENS or set(b)!={"password","code_challenge","code_challenge_method"} or b["code_challenge"] is not None or b["code_challenge_method"] is not None or not isinstance(b["password"],str) or not 8<=len(b["password"])<=128:
                    return self.reject("Exact fictional recovery authorization required",403)
                RECOVERY_PASSWORD=b["password"];RECOVERY_CHANGES+=1
                RECOVERY_TOKENS.remove(token)
                return self.respond(a["user"])
            if self.command == "POST" and u.path == "/auth/v1/logout":
                REVOKED.add(token)
                return self.respond({})
            if self.command=="POST" and u.path=="/functions/v1/delete-account":
                # Only the disposable signup identity may be deleted. This
                # exercises the installed client contract, NOT production
                # Auth/edge execution. The real database cascade is tested
                # independently in the PostgreSQL workflow.
                if email!=FRESH or set(b)!={"expected_owner","confirmation","password"} or b["confirmation"]!="DELETE" or b["password"]!=PASSWORD:
                    return self.reject("Exact fictional password and owner confirmation required",403)
                del ACCOUNTS[email]
                REVOKED.update(t for t,e in TOKENS.items() if e==email)
                return self.respond({"deleted":True,"deleted_owner":owner})
            if self.command=="POST" and u.path=="/functions/v1/prayer-times":
                # Local fictional provider only. No external API calls.
                loc=a["profile"].get("prayer_location");zone=a["profile"]["timezone"]
                try: selected=calendar_date.fromisoformat(b.get("date"))
                except (ValueError,TypeError):return self.reject("Invalid date",400)
                current=now().astimezone(ZoneInfo(zone)).date()
                phone="phone_preview" in b
                expected={"date","expected_owner","expected_zone","expected_today","future_preview","expected_location"}|({"phone_preview"} if phone else set())
                bounded=(phone and os.environ.get("LIFEQUEST_QA_TOMORROW_PRAYER")=="1" and b.get("phone_preview") is True and selected==current+timedelta(days=1)) or (not phone and current+timedelta(days=7)<=selected<=current+timedelta(days=365))
                if email!=PRAYER_USER or set(b)!=expected or b["future_preview"] is not True or b["expected_owner"]!=owner or b["expected_zone"]!=zone or b["expected_today"]!=current.isoformat() or b["expected_location"]!=loc or not loc or loc.get("enabled") is False or loc.get("timezone_review_required") or not bounded:
                    return self.reject("Exact future prayer preview required",409)
                return self.respond({"date":selected.isoformat(),"lat_rounded":loc["lat"],"lng_rounded":loc["lng"],"method":loc["method"],"school":loc["school"],"times":{"TimeZone":zone,"Fajr":"05:00","Sunrise":"06:30","Dhuhr":"12:00","Asr":"15:00","Maghrib":"18:00","Isha":"19:30","NextFajr":"05:00"},"cached":True})
            if not u.path.startswith("/rest/v1/"):
                return self.reject("Unimplemented fixture endpoint", 404)
            endpoint = u.path.removeprefix("/rest/v1/")
            if endpoint.startswith("rpc/") and self.command == "POST":
                return self.rpc(endpoint[4:], a, b)
            if self.command == "GET":
                # Explicit isolated export contract. Normal startup and other
                # fixture journeys retain their own narrower read handlers.
                if os.environ.get("LIFEQUEST_QA_ACCOUNT_ARCHIVE")=="1" and endpoint in ("events","nag_log") and q.get("select")==["*"]:
                    if q.get("user_id")!=["eq."+owner] or q.get("order")!=["id.asc"] or q.get("limit")!=["200"] or "offset" in q:
                        return self.reject("Exact owner archive read required",403)
                    count=205 if email==EXISTING and endpoint=="events" else 1 if email==PRAYER_USER and endpoint=="events" else 0
                    rows=[{"id":"00000000-0000-4000-8000-"+str(i+1).zfill(12),"user_id":owner,"event_type":"fictional_archive_event","payload":{"label":("River" if email==EXISTING else "Willow")+" archive "+str(i+1)}} for i in range(count)]
                    filtered=get_filtered(rows,q)
                    return self.respond(filtered[:200],count=len(filtered) if "count=exact" in self.headers.get("Prefer","") else None)
                if endpoint == "profiles":
                    return self.respond(a["profile"])
                if endpoint == "user_state":
                    if a.get("progression_read_fault"):return self.reject("Fictional progression read unavailable",503)
                    return self.respond(a["state"])
                if endpoint == "config" and os.environ.get("LIFEQUEST_QA_PLAYER_PROGRESS")=="1":
                    return self.respond(get_filtered([{"key":"level_xp_base","value":50},{"key":"task_earning_model","value":"focus"},{"key":"focus_rewards_enabled","value":True}],q))
                if endpoint == "trust_ledger" and os.environ.get("LIFEQUEST_QA_TRUST_HISTORY")=="1":
                    if q.get("user_id")!=["eq."+owner]:return self.reject("Different Trust owner",403)
                    bounds=q.get("created_at",[])
                    if q.get("select")!=["id,user_id,delta,reason,created_at"] or q.get("order")!=["created_at.desc,id.desc"] or q.get("limit")!=["11"] or "offset" in q or len(bounds)!=2 or not bounds[0].startswith("gte.") or not bounds[1].startswith("lte."):
                        return self.reject("Exact bounded Trust receipt query required",400)
                    try:
                        start=datetime.fromisoformat(bounds[0][4:].replace("Z","+00:00"));end=datetime.fromisoformat(bounds[1][4:].replace("Z","+00:00"))
                        if start.tzinfo is None or end.tzinfo is None or end-start!=timedelta(days=30):raise ValueError("Invalid range")
                    except (TypeError,ValueError):return self.reject("Invalid Trust receipt window",400)
                    rows=[r for r in a.get("trust_history",[]) if start<=datetime.fromisoformat(r["created_at"])<=end]
                    if "or" in q:
                        import re
                        match=re.fullmatch(r"\(created_at\.lt\.([^,]+),and\(created_at\.eq\.([^,]+),id\.(lt|lte)\.([0-9a-f-]+)\)\)",q["or"][0])
                        if not match or match[1]!=match[2]:return self.reject("Bad Trust cursor",400)
                        bound=(datetime.fromisoformat(match[1]),match[4]);rows=[r for r in rows if (datetime.fromisoformat(r["created_at"]),r["id"])<bound or match[3]=="lte" and (datetime.fromisoformat(r["created_at"]),r["id"])==bound]
                    rows=sorted(rows,key=lambda r:(datetime.fromisoformat(r["created_at"]),r["id"]),reverse=True)[:11]
                    return self.respond([{k:r[k] for k in ("id","user_id","delta","reason","created_at")} for r in rows])
                if endpoint == "coin_ledger" and (q.get("reason")==["eq.x_daily_gift"] or any(os.environ.get(flag)=="1" for flag in ("LIFEQUEST_QA_PLAYER_PROGRESS","LIFEQUEST_QA_WALLET_HISTORY","LIFEQUEST_QA_NATIVE_WALLET_HISTORY","LIFEQUEST_QA_GIFT_HISTORY"))):
                    if q.get("user_id")!=["eq."+owner]:return self.reject("Different wallet owner",403)
                    if q.get("select")!=["id,user_id,delta,reason,created_at"] or q.get("order")!=["created_at.desc,id.desc"] or "offset" in q:
                        return self.reject("Exact wallet receipt query required",400)
                    rows=list(a.get("player_ledger",[]))
                    if "reason" in q:
                        if q["reason"]!=["eq.x_daily_gift"] or q.get("limit")!=["11"]:
                            return self.reject("Exact fictional gift receipt filter required",400)
                        rows=[r for r in rows if r["reason"]=="x_daily_gift"]
                    if os.environ.get("LIFEQUEST_QA_WALLET_HISTORY")=="1" and email==EXISTING:
                        rows=[{"id":"00000000-0000-4000-8000-000000002000","user_id":owner,"delta":7,"reason":"x_daily_gift","created_at":(now()-timedelta(days=2)).isoformat()}]
                    if "or" in q:
                        import re
                        match=re.fullmatch(r"\(created_at\.lt\.([^,]+),and\(created_at\.eq\.([^,]+),id\.(lt|lte)\.([0-9a-f-]+)\)\)",q["or"][0])
                        if not match or match[1]!=match[2]:return self.reject("Bad wallet cursor",400)
                        bound=(datetime.fromisoformat(match[1]),match[4])
                        rows=[r for r in rows if (datetime.fromisoformat(r["created_at"]),r["id"])<bound or (match[3]=="lte" and (datetime.fromisoformat(r["created_at"]),r["id"])==bound)]
                    rows=sorted(rows,key=lambda r:(datetime.fromisoformat(r["created_at"]),r["id"]),reverse=True)
                    return self.respond(rows[:int(q.get("limit",[len(rows)])[0])])

                if endpoint == "tasks":
                    if "user_id" in q and q["user_id"] != ["eq."+owner]:
                        return self.reject("Different fixture task owner",403)
                    rows=[{**row,"user_id":owner,"archived_at":row.get("archived_at")} for row in a["tasks"].values()]
                    if q.get("archived_at")==["is.null"]:rows=[r for r in rows if r["archived_at"] is None]
                    if q.get("archived_at")==["not.is.null"]:rows=[r for r in rows if r["archived_at"] is not None]
                    filtered=get_filtered(rows,q)
                    return self.respond(agenda_read_page(filtered,q),count=len(filtered) if "count=exact" in self.headers.get("Prefer","") else None)
                if endpoint == "task_occurrences":
                    if "user_id" in q and q["user_id"]!=["eq."+owner]:
                        return self.reject("Different fixture occurrence owner",403)
                    filtered=get_filtered([{**row,"user_id":owner} for row in a["occurrences"].values()], q)
                    return self.respond(agenda_read_page(filtered,q),count=len(filtered) if "count=exact" in self.headers.get("Prefer","") else None)
                if endpoint == "task_history_corrections" and q.get("select")==["user_id,occurrence_id,task_id,source_day,original_status,reported_status,revision"]:
                    if q.get("user_id")!=["eq."+owner]:return self.reject("Different history correction owner",403)
                    if (os.environ.get("LIFEQUEST_QA_STOPPED_ROUTINE_HISTORY")=="1" or os.environ.get("LIFEQUEST_QA_CHAT_ROUTINE_STOP")=="1") and "task_id" in q:
                        task=q.get("task_id",[""])[0];bounds=q.get("source_day",[])
                        if not task.startswith("eq.") or q.get("order")!=["revision.desc"] or q.get("limit")!=["501"] or len(bounds)!=2 or not bounds[0].startswith("gte.") or not bounds[1].startswith("lte."):
                            return self.reject("Exact bounded stopped-routine correction query required",400)
                        tid=task[3:];start,end=bounds[0][4:],bounds[1][4:]
                        if tid not in a["tasks"] or not a["tasks"][tid].get("archived_at"):return self.reject("Not a stopped routine",400)
                        rows=[r for r in a.get("routine_record_corrections",[]) if r["task_id"]==tid and start<=r["source_day"]<=end]
                        return self.respond(sorted(rows,key=lambda row:row["revision"],reverse=True)[:501])
                    occurrence=q.get("occurrence_id",[""])[0]
                    if not occurrence.startswith("eq.") or q.get("order")!=["revision.desc"] or q.get("limit")!=["1"]:
                        return self.reject("Choose one exact occurrence and newest revision",400)
                    try:
                        if str(uuid.UUID(occurrence[3:]))!=occurrence[3:]:return self.reject("Invalid occurrence identity",400)
                    except (ValueError,TypeError):return self.reject("Invalid occurrence identity",400)
                    rows=[r for r in a.get("routine_record_corrections",[]) if r["occurrence_id"]==occurrence[3:]]
                    return self.respond(sorted(rows,key=lambda row:row["revision"],reverse=True)[:1])
                if endpoint == "promises":
                    if "user_id" in q and q["user_id"]!=["eq."+owner]:
                        return self.reject("Different promise owner",403)
                    rows=get_filtered(list(a["promises"].values()),q)
                    if "text" in q:rows=[r for r in rows if "eq."+r["text"] in q["text"]]
                    if "or" in q:
                        import re
                        match=re.fullmatch(r"\(created_at\.lt\.([^,]+),and\(created_at\.eq\.([^,]+),id\.lt\.([0-9a-f-]+)\)\)",q["or"][0])
                        if not match or match[1]!=match[2] or q.get("status")!=["in.(kept,broken,ended)"]:
                            return self.reject("Bad promise archive cursor",400)
                        before=(match[1],match[3])
                        rows=[r for r in rows if (r["created_at"],r["id"])<before]
                    if q.get("order")==["created_at.desc,id.desc"]:
                        rows=sorted(rows,key=lambda r:(r["created_at"],r["id"]),reverse=True)
                    return self.respond(rows[:int(q.get("limit",[len(rows)])[0])],count=len(rows) if "count=exact" in self.headers.get("Prefer","") else None)
                if endpoint == "promise_results":
                    rows=[r["result"] for r in a["repeat_receipts"].values()]+list(a.get("progress_results",[]))
                    if a.get("older_vow_result"):rows.append(a["older_vow_result"])
                    for field in ("promise_id","result_date"):
                        for value in q.get(field,[]):
                            op,_,rhs=value.partition(".")
                            if op=="eq":rows=[r for r in rows if r[field]==rhs]
                            elif op=="lt":rows=[r for r in rows if r[field]<rhs]
                    return self.respond(sorted(rows,key=lambda r:r["result_date"],reverse=True)[:int(q.get("limit",[len(rows)])[0])])
                if endpoint == "proof_promise_links" and os.environ.get("LIFEQUEST_QA_PROOF_LIBRARY")=="1":
                    if q.get("user_id")!=["eq."+owner]:return self.reject("Different proof owner",403)
                    return self.respond([r for r in a.get("proof_links",{}).values() if q.get("promise_id")==["eq."+r["promise_id"]]])
                if endpoint == "vow_result_corrections":
                    rows=list(a.get("vow_personal_corrections",{}).values())
                    for field in ("promise_id","result_date"):
                        if field in q:rows=[r for r in rows if "eq."+r[field] in q[field]]
                    if "result_id" in q:
                        values=q["result_id"][0]
                        if values.startswith("in.("):rows=[r for r in rows if r["result_id"] in values[4:-1].split(",")]
                    return self.respond(rows)
                if endpoint == "prayer_occurrences" and email == PRAYER_USER:
                    if "user_id" in q and q["user_id"]!=["eq."+owner]:
                        return self.reject("Different prayer owner",403)
                    current=now().date()
                    dates = [current-timedelta(days=1),current,current+timedelta(days=22),current+timedelta(days=24)]
                    rows=[row for day in dates for row in prayer_day_rows(owner,day)]
                    if os.environ.get("LIFEQUEST_QA_PRAYER_HISTORY")=="1":
                        yesterday=(current-timedelta(days=1)).isoformat()
                        for row in rows:
                            if row["occurrence_date"]!=yesterday:continue
                            if row["prayer"]=="fajr":
                                row.update(status="done",marked_at=(current-timedelta(days=1)).isoformat()+"T05:30:00Z",within_window=True)
                            elif row["prayer"]=="dhuhr":
                                row.update(status="done",marked_at=yesterday+"T15:05:00Z",within_window=False)
                            elif row["prayer"]=="isha":
                                row.update(status="done",marked_at=current.isoformat()+"T01:00:00Z",within_window=True)
                            elif row["prayer"]=="maghrib":row.update(status="skipped")
                        partial=prayer_day_rows(owner,current-timedelta(days=3))[0]
                        partial.update(status="done",marked_at=None,within_window=None)
                        rows.append(partial)
                        rows.extend(prayer_day_rows(owner,current-timedelta(days=8)))
                        rows.extend(prayer_day_rows(owner,current-timedelta(days=20)))
                        older=prayer_day_rows(owner,current-timedelta(days=31))
                        if os.environ.get("LIFEQUEST_QA_PRAYER_ARCHIVE")=="1":
                            original=(current-timedelta(days=31)).isoformat()
                            next_day=(current-timedelta(days=30)).isoformat()
                            older[0].update(status="done",marked_at=original+"T05:20:00Z",within_window=True)
                            older[4].update(status="done",marked_at=next_day+"T05:10:00Z",within_window=False)
                        rows.extend(older)
                    filtered=get_filtered(rows,q)
                    if q.get("order")==["occurrence_date.desc"]:
                        filtered.sort(key=lambda row:row["occurrence_date"],reverse=True)
                    return self.respond(filtered[:int(q.get("limit",[len(filtered)])[0])],count=len(filtered) if "count=exact" in self.headers.get("Prefer","") else None)
                if endpoint == "prayer_occurrences":
                    if "user_id" in q and q["user_id"]!=["eq."+owner]:return self.reject("Different prayer owner",403)
                    return self.respond([],count=0 if "count=exact" in self.headers.get("Prefer","") else None)
                if endpoint == "prayer_daily_locks" and email == PRAYER_USER:
                    return self.respond({"early_attempts":0,"locked":False,"locked_until":None})
                if endpoint == "day_closures":
                    if "user_id" in q and q["user_id"] != ["eq."+owner]:
                        return self.reject("Different fixture closure owner",403)
                    return self.respond(get_filtered([{"date": d} for d in sorted(a["closures"])],q))
                if endpoint == "events" and os.environ.get("LIFEQUEST_QA_NAG_RECEIPT_REVIEW")=="1" and q.get("type")==["eq.nag_shown"]:
                    if q.get("user_id")!=["eq."+owner]:return self.reject("Different nag receipt owner",403)
                    select="id,user_id,client_event_id,type,screen,occurred_at,rule_id:payload->>rule_id,sequence_id:payload->>sequence_id,sequence_started_at:payload->>sequence_started_at,beat_index:payload->>beat_index,deferred:payload->>deferred_from_protected_moment"
                    bounds=q.get("occurred_at",[])
                    if q.get("select")!=[select] or q.get("order")!=["occurred_at.desc,id.desc"] or q.get("limit")!=["61"] or "offset" in q or len(bounds)!=2 or not bounds[0].startswith("gte.") or not bounds[1].startswith("lte."):
                        return self.reject("Exact bounded projected nag receipts required",400)
                    try:
                        earliest=datetime.fromisoformat(bounds[0][4:].replace("Z","+00:00"))
                        latest=datetime.fromisoformat(bounds[1][4:].replace("Z","+00:00"))
                        if earliest.tzinfo is None or latest.tzinfo is None or not earliest<=latest<=earliest+timedelta(days=3):raise ValueError("Invalid bounded receipt range")
                    except (ValueError,TypeError):return self.reject("Invalid receipt range",400)
                    rows=[r for r in a.get("nag_receipts",{}).values() if earliest<=datetime.fromisoformat(r["occurred_at"].replace("Z","+00:00"))<=latest]
                    return self.respond(sorted(rows,key=lambda r:(datetime.fromisoformat(r["occurred_at"].replace("Z","+00:00")),r["id"]),reverse=True)[:61])
                if endpoint in READ_TABLES:
                    return self.respond([])
            if self.command == "PATCH" and endpoint == "profiles":
                allowed = {"display_name", "gender", "timezone", "nags_enabled", "quiet_hours_start",
                           "quiet_hours_end", "prayer_location", "onboarded_at"}
                if b.get("onboarded_at") and set(b) <= allowed and b.get("nags_enabled") is False:
                    if q.get("user_id")!=["eq."+owner] or q.get("onboarded_at")!=["is.null"]:
                        return self.reject("Exact first setup owner and null checkpoint required",403)
                    if a["profile"].get("onboarded_at"):return self.respond(None)
                    if os.environ.get("LIFEQUEST_QA_TIMEZONE_SEARCH")=="1":
                        # Model the release SQL guard's exact IANA name check;
                        # case-insensitive browser Intl names are not accepted.
                        try:ZoneInfo(b["timezone"])
                        except (KeyError,ValueError,TypeError):return self.reject("Choose a valid timezone",400)
                    a["profile"].update(b)
                    return self.respond({"user_id":owner,"onboarded_at":a["profile"]["onboarded_at"],"nags_enabled":a["profile"]["nags_enabled"]})
                # Explicitly enabled only for isolated card-cue browser/installed
                # planning review or installed planner-alert phase, with distinct test owners.
                # This is not an alert permission or a production path.
                reminder_fixture=(os.environ.get("LIFEQUEST_QA_EXAM_CUE")=="1" and email==FRESH) or (os.environ.get("LIFEQUEST_QA_PLANNER_ALERTS")=="1" and email==EXISTING) or (os.environ.get("LIFEQUEST_QA_TONE_PREVIEW")=="1" and email==EXISTING) or email==OVERDUE_REST
                if reminder_fixture and set(b)=={"nags_enabled"}:
                    if type(b["nags_enabled"]) is not bool or not a["profile"].get("onboarded_at"):
                        return self.reject("Exact authored fictional reminder preference required")
                    if q.get("user_id")!=["eq."+owner] or q.get("timezone")!=["eq."+a["profile"]["timezone"]]:
                        return self.reject("Exact Settings owner and zone required",403)
                    if q.get("nags_enabled")!=["eq."+str(a["profile"]["nags_enabled"]).lower()]:
                        return self.respond({"code":"PGRST116","message":"Settings changed"},406)
                    a["profile"]["nags_enabled"]=b["nags_enabled"]
                    return self.respond({"user_id":owner})
                # Exact opt-in prayer QA only: browser quiet-hour pair or
                # installed global on/off, no other settings/provider writes.
                if os.environ.get("LIFEQUEST_QA_PRAYER_PHONE_ALERTS")=="1" and email==PRAYER_USER and (
                    (set(b)=={"nags_enabled"} and type(b["nags_enabled"]) is bool) or
                    b=={"nags_enabled":True,"quiet_hours_start":"15:00:00","quiet_hours_end":"19:00:00"}):
                    if q.get("user_id")!=["eq."+owner] or q.get("timezone")!=["eq."+a["profile"]["timezone"]]:
                        return self.reject("Exact prayer Settings owner and zone required",403)
                    for key in b:
                        prior=a["profile"].get(key)
                        expected="is.null" if prior is None else "eq."+str(prior).lower() if type(prior) is bool else "eq."+str(prior)
                        if q.get(key)!=[expected]:
                            return self.respond({"code":"PGRST116","message":"Settings changed"},406)
                    a["profile"].update(b)
                    return self.respond({"user_id":owner})
                # Dedicated browser-only reminder overview: the actual user
                # explicitly saves this precise synthetic profile change.
                # No other owner or arbitrary field is accepted.
                if os.environ.get("LIFEQUEST_QA_TASK_REMINDER_REVIEW")=="1" and email==AGENDA_USER and b=={"nags_enabled":True,"quiet_hours_start":"17:00:00","quiet_hours_end":"07:00:00"}:
                    if q.get("user_id")!=["eq."+owner] or q.get("timezone")!=["eq."+a["profile"]["timezone"]]:
                        return self.reject("Exact reminder review owner and zone required",403)
                    for key in b:
                        prior=a["profile"].get(key)
                        expected="is.null" if prior is None else "eq."+str(prior).lower() if type(prior) is bool else "eq."+str(prior)
                        if q.get(key)!=[expected]:
                            return self.respond({"code":"PGRST116","message":"Settings changed"},406)
                    a["profile"].update(b)
                    return self.respond({"user_id":owner})
                if os.environ.get("LIFEQUEST_QA_CHECKIN_SETTINGS")=="1" and email==AGENDA_USER:
                    allowed={"morning_review_time","evening_review_time"}
                    if not b or not set(b)<=allowed or any(value not in (None,"08:00:00","21:00:00") for value in b.values()):return self.reject("Exact fictional check-in clocks required")
                    if q.get("user_id")!=["eq."+owner] or q.get("timezone")!=["eq."+a["profile"]["timezone"]]:return self.reject("Exact Settings owner and zone required",403)
                    for key in b:
                        prior=a["profile"].get(key)
                        expected="is.null" if prior is None else "eq."+str(prior)
                        if q.get(key)!=[expected]:return self.respond({"code":"PGRST116","message":"Settings changed"},406)
                    a["profile"].update(b)
                    return self.respond({"user_id":owner})
                # Only the dedicated returning-account Settings test may edit
                # harmless intensity and quiet hours; never enable OS alerts.
                settings=set(b)
                quiet={"quiet_hours_start","quiet_hours_end"}
                if email not in (EXISTING,OVERDUE_REST) or not settings or not settings <= (quiet|{"intensity"}) or (settings&quiet and settings&quiet!=quiet):
                    return self.reject("Only exact synthetic onboarding or safe Settings edit is allowed")
                if q.get("user_id")!=["eq."+owner] or q.get("timezone")!=["eq."+a["profile"]["timezone"]]:
                    return self.reject("Exact Settings owner and zone required",403)
                if "intensity" in b and (type(b["intensity"]) is not int or b["intensity"] not in (1,2,3)):
                    return self.reject("Invalid fixture intensity")
                if settings&quiet:
                    clocks=(b["quiet_hours_start"],b["quiet_hours_end"])
                    if clocks not in ((None,None),("22:00:00","07:00:00")) and not (email==OVERDUE_REST and clocks==("10:00:00","12:00:00")):
                        return self.reject("Invalid synthetic quiet-hour pair")
                for key in settings:
                    prior=a["profile"].get(key)
                    expected="is.null" if prior is None else "eq."+str(prior)
                    if q.get(key)!=[expected]:
                        return self.respond({"code":"PGRST116","message":"Settings changed"},406)
                a["profile"].update(b)
                return self.respond({"user_id": owner})
            return self.reject("Unimplemented fixture operation: " + endpoint, 404)

    def rpc(self, action, a, b):
        if action=="review_profile_timezone" and os.environ.get("LIFEQUEST_QA_TIMEZONE_SEARCH")=="1":
            # This narrow signed-in fixture reviews the actual empty fresh
            # account, not a fabricated schedule or a simulated mutation.
            if set(b)!={"p_target_zone"} or not a["profile"].get("onboarded_at") or a["tasks"] or a["occurrences"]:return self.reject("Exact fresh calendar review required",409)
            try:target=ZoneInfo(b["p_target_zone"]);old_zone=ZoneInfo(a["profile"]["timezone"])
            except (KeyError,ValueError,TypeError):return self.reject("Choose a valid timezone",400)
            owner=a["user"]["id"];checked=now();old_day=checked.astimezone(old_zone).date().isoformat();new_day=checked.astimezone(target).date().isoformat()
            blockers=[] if old_day==new_day else ["day-boundary"]
            return self.respond({"owner":owner,"profileZone":a["profile"]["timezone"],"targetZone":b["p_target_zone"],"checkedAt":checked.isoformat(),"oldDay":old_day,"targetDay":new_day,"reviewRevision":uuid.uuid5(uuid.NAMESPACE_URL,owner+str(old_zone)+str(target)+old_day).hex,"complete":True,"pendingCount":0,"routineCount":0,"settledCount":0,"savedPrayerCount":0,"prayersEnabled":False,"prayerLocationConfigured":False,"quietStart":None,"quietEnd":None,"pending":[],"routines":[],"applyAllowed":not blockers,"applyBlockers":blockers})
        if os.environ.get("LIFEQUEST_QA_PROOF_LIBRARY")=="1" and action in ("lifequest_achievement_backups","lifequest_read_achievement_backup","complete_proof_promise"):
            owner=a["user"]["id"];zone=a["profile"]["timezone"];day=now().astimezone(ZoneInfo(zone)).date().isoformat()
            if b.get("expected_owner")!=owner:return self.reject("account_changed",403)
            library=a.get("proof_library",{})
            if action=="lifequest_achievement_backups":
                if set(b)!={"expected_owner"}:return self.reject("Exact list scope required")
                rows=[{"id":c["card"]["id"],"token":c["token"],"title":c["card"]["title"],"created_at":c["card"]["createdAt"],"backed_up_at":c["card"]["createdAt"],"photo_chars":len(c["card"]["photo"]["base64"])} for c in library.values()]
                return self.respond({"owner_id":owner,"revision":1,"used_bytes":sum(r["photo_chars"] for r in rows),"rows":rows})
            if action=="lifequest_read_achievement_backup":
                if set(b)!={"expected_owner","selected_id","selected_token"}:return self.reject("Exact selected copy required")
                c=library.get(b["selected_id"])
                if not c or c["token"]!=b["selected_token"]:return self.reject("proof_backup_changed",409)
                return self.respond({"owner_id":owner,"outcome":"found","id":b["selected_id"],**c})
            required={"expected_owner","expected_zone","expected_day","expected_promise","request_id","p_source","p_card_id","p_card_created_at","p_backup_token"}
            if set(b)!=required or "proof_links" not in a:return self.reject("Exact proof reference required")
            p=a["promises"].get(b["expected_promise"]);source=b["p_source"];cardid=b["p_card_id"];request=b["request_id"]
            if b["expected_zone"]!=zone or b["expected_day"]!=day:return self.reject("calendar_changed",409)
            try:stamp=datetime.fromisoformat(b["p_card_created_at"].replace("Z","+00:00"));assert str(uuid.UUID(request))==request
            except (ValueError,AttributeError,TypeError,AssertionError):return self.reject("invalid_proof_review",400)
            receipt={"id":request,"user_id":owner,"promise_id":b["expected_promise"],"source":source,"card_id":cardid,"card_created_at":b["p_card_created_at"],"review_day":day,"review_zone":zone,"backup_token":b["p_backup_token"]}
            prior=a["proof_links"].get(request)
            if prior:
                if any(prior[k]!=v for k,v in receipt.items()):return self.reject("review_request_reused",409)
                return self.respond({**prior,"replayed":True})
            if not p or p["status"]!="active" or p["check_type"]!="proof":return self.reject("active_proof_promise_required",409)
            if not datetime.fromisoformat(p["starts_at"])<=stamp<=now()+timedelta(minutes=2):return self.reject("proof_memory_date_changed",409)
            if cardid in [r["card_id"] for r in a["proof_links"].values()]:return self.reject("proof_already_linked",409)
            if source=="backup":
                c=library.get(cardid)
                if not c or c["token"]!=b["p_backup_token"] or c["card"]["createdAt"]!=b["p_card_created_at"]:return self.reject("proof_backup_changed",409)
            elif source!="device" or b["p_backup_token"] is not None:return self.reject("invalid_proof_review",400)
            result_id=str(uuid.uuid4());receipt["result_id"]=result_id
            a["progress_results"].append({"id":result_id,"user_id":owner,"promise_id":p["id"],"result_date":day,"result":"kept","trust_delta":0})
            a["proof_links"][request]=receipt;p["status"]="kept"
            return self.respond({**receipt,"replayed":False})
        if action=="lifequest_folder_peer":
            with LOCK:
                result,status=folder_peer_reply(a["user"]["id"],a,b,now())
                return self.respond(result,status)

        if action=="lifequest_folder_handoff":
            owner=a["user"]["id"]
            if set(b)!={"expected_owner","operation","token_hash","sealed","offer_id"} or b["expected_owner"]!=owner:
                return self.reject("Exact folder handoff owner required",403)
            op,h,sealed,offer_id=b["operation"],b["token_hash"],b["sealed"],b["offer_id"]
            if op not in ("status","create","claim","revoke") or (op=="revoke" and (h is not None or not isinstance(offer_id,str))) or (op!="revoke" and offer_id is not None) or (op in ("create","claim") and (not isinstance(h,str) or not re.fullmatch(r"[0-9a-f]{64}",h))) or (op=="status" and h is not None and (not isinstance(h,str) or not re.fullmatch(r"[0-9a-f]{64}",h))):
                return self.reject("Invalid handoff operation",400)
            if op=="create":
                try:
                    if not isinstance(sealed,str) or len(sealed)>21884 or not re.fullmatch(r"[A-Za-z0-9+/]+={0,2}",sealed) or not 29<=len(base64.b64decode(sealed,validate=True))<=16412:
                        return self.reject("Invalid ciphertext",400)
                except (ValueError,TypeError):
                    return self.reject("Invalid ciphertext",400)
            elif sealed is not None:return self.reject("Invalid handoff operation",400)
            with LOCK:
                entry=a.get("folder_handoff")
                if entry and datetime.fromisoformat(entry["expires_at"])<=now():
                    a.pop("folder_handoff",None);entry=None
                if op=="create" and not entry:
                    entry={"offer_id":str(uuid.uuid4()),"token_hash":h,"sealed":sealed,"expires_at":(now()+timedelta(minutes=10)).isoformat()}
                    a["folder_handoff"]=entry
                    return self.respond({"owner_id":owner,"status":"created","offer_id":entry["offer_id"],"matches_code":True,"expires_at":entry["expires_at"]})
                if op in ("create","status") and entry:
                    return self.respond({"owner_id":owner,"status":"pending","offer_id":entry["offer_id"],"matches_code":h==entry["token_hash"],"expires_at":entry["expires_at"]})
                if entry and ((op=="claim" and h==entry["token_hash"]) or (op=="revoke" and offer_id==entry["offer_id"])):
                    a.pop("folder_handoff",None)
                    return self.respond({"owner_id":owner,"status":"claimed" if op=="claim" else "revoked",**({"token_hash":h,"sealed":entry["sealed"]} if op=="claim" else {"offer_id":offer_id})})
                return self.respond({"owner_id":owner,"status":"unavailable"})

        if action=="x_rewards_action":
            owner=a["user"]["id"]
            wardrobe=a.get("wardrobe_fixture")
            # The installed native focus phase already created one actual
            # claimed session and one cancelled peer session. Read that exact
            # saved history for its ordinary Shop preview, without reseeding
            # wallet, tasks, or focus sessions. Other browser fixtures remain
            # unchanged unless they explicitly opt into wardrobe progress.
            native_progress=(_FROZEN_CLOCK is None or os.environ.get("LIFEQUEST_NATIVE_QA_PHASE") in ("domain-outcomes","all") or os.environ.get("LIFEQUEST_QA_NATIVE_CLOCK_ANCHOR")=="1")
            if wardrobe is None and native_progress and a["user"]["email"]==EXISTING and a["focus_sessions"]:
                if set(b)!={"expected_owner","p_action","p_item"} or b.get("expected_owner")!=owner:
                    return self.reject("Exact fictional wardrobe owner required",403)
                wardrobe={"mode":"focus","legacy":False,"outfit_owned":["starter_coat"],"equipped_outfit":"starter_coat"}
                a["wardrobe_fixture"]=wardrobe
            if wardrobe is not None:
                if set(b)!={"expected_owner","p_action","p_item"} or b.get("expected_owner")!=owner:
                    return self.reject("Exact fictional wardrobe owner required",403)
                act=b["p_action"];item=b["p_item"]
                if not (act=="view" and item is None or act=="equip" and item in ("starter_coat","blue_hour_cardigan")):
                    return self.reject("Only fictional wardrobe view or explicit equip",400)
                saved=[row for row in a["focus_sessions"].values() if row["status"]=="claimed"]
                count=len(saved);days=len({row["starts"].date() for row in saved})
                tasks=sum(o["status"]=="done" for o in a["occurrences"].values())
                ready=(wardrobe["legacy"] or count>=3) if wardrobe["mode"]=="focus" else tasks>=3
                outcome="view"
                if ready and "blue_hour_cardigan" not in wardrobe["outfit_owned"]:
                    wardrobe["outfit_owned"].append("blue_hour_cardigan")
                    outcome="outfit_earned"
                if act=="equip":
                    if item in wardrobe["outfit_owned"]:
                        wardrobe["equipped_outfit"]=item;outcome="equipped"
                    else:outcome="not_owned"
                return self.respond({"owner_id":owner,"coins":a["state"]["coins"],"level":a["state"]["level"],"tasks":tasks,"best_streak":a["state"]["streak_best"],"gift_day":1,"claimed_today":False,"room_open":True,"owned":[],"claimed":[],"equipped":None,
                    "outcome":outcome,"outfit_owned":list(wardrobe["outfit_owned"]),"equipped_outfit":wardrobe["equipped_outfit"],"earning_model":wardrobe["mode"],
                    "focus_sessions":count,"focus_days":days,"first_steps_ready":ready,"showed_up_ready":days>=5})
            if set(b)!={"expected_owner","p_action","p_item"} or b.get("expected_owner")!=owner or b.get("p_item") is not None:
                return self.reject("Exact fictional gift owner and action required",403)
            action_kind=b["p_action"]
            reward=a.get("gift_fixture")
            if action_kind not in ("view","gift") or (action_kind=="gift" and reward is None):
                return self.reject("Unsupported fictional reward mutation",404)
            today=now().astimezone(ZoneInfo(a["profile"]["timezone"])).date().isoformat()
            claimed=bool(reward and reward["receipt_day"]==today)
            outcome="view"
            if action_kind=="gift":
                if claimed:outcome="already_claimed"
                elif reward["receipt_day"] is not None:
                    return self.reject("Fictional gift scenario covers one exact day",409)
                else:
                    a["state"]["coins"]+=15
                    reward["photo_pieces"]+=1
                    reward["receipt_day"]=today
                    a.setdefault("player_ledger",[]).append({"id":"00000000-0000-4000-8000-000000004100","user_id":owner,"delta":15,"reason":"x_daily_gift","created_at":now().isoformat()})
                    claimed=True
                    outcome="gift_claimed"
            return self.respond({"owner_id":owner,"coins":a["state"]["coins"],"level":a["state"]["level"],"tasks":3 if reward else 0,
                "best_streak":a["state"]["streak_best"],"gift_day":reward["day"] if reward else 1,
                "claimed_today":claimed,"room_open":bool(reward),"owned":[],
                "claimed":["first_steps"] if reward else [],"equipped":None,
                "outcome":outcome,"gift_photo_pieces":reward["photo_pieces"] if reward else 0,
                "gift_note_pages":reward["note_pages"] if reward else 0})

        if action=="apply_owned_shutdown_cooldown" and a["user"]["email"]==RETURN_USER:
            if set(b)!={"p_expected_owner","p_request_id","p_reason","p_requested_at"} or b["p_expected_owner"]!=a["user"]["id"]:return self.reject("Exact fictional break owner required",403)
            try:uuid.UUID(b["p_request_id"]);requested=datetime.fromisoformat(b["p_requested_at"].replace("Z","+00:00"))
            except (ValueError,TypeError,AttributeError):return self.reject("Invalid fictional break")
            if b["p_reason"]!="poke_spam":return self.reject("Only actual poke break fixture")
            cached=a["return_breaks"].get(b["p_request_id"])
            if cached:return self.respond(cached)
            t=now();old=a["state"].get("cooldown_until");active=old and datetime.fromisoformat(old)>t
            if not t-timedelta(seconds=90)<=requested<=t+timedelta(seconds=60):return self.reject("Fictional break receipt stale",409)
            count=a["state"]["shutdowns_today"]
            if active:until=old;outcome="active";duration=int((datetime.fromisoformat(old)-t).total_seconds())
            else:
                count+=1;duration=(30,120,600,1800)[min(count-1,3)];until=(t+timedelta(seconds=duration)).isoformat();outcome="started"
                a["state"].update(cooldown_until=until,shutdowns_today=count)
            receipt={"outcome":outcome,"request_id":b["p_request_id"],"server_now":t.isoformat(),"cooldown_until":until,"shutdowns_today":count,"duration_seconds":duration}
            a["return_breaks"][b["p_request_id"]]=receipt
            return self.respond(receipt)
        if action=="claim_calm_return_nag":
            if set(b)!={"p_request"} or not isinstance(b["p_request"],dict):return self.reject("Exact return claim required")
            r=b["p_request"];owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date().isoformat()
            if r.get("owner_id")!=owner:return self.reject("Different fixture owner",403)
            if set(r)!={"owner_id","claim_id","day","zone","rule_id","reminder_key","target"} or r["rule_id"]!="F4_back_and_calm":return self.reject("Exact return claim required")
            try:uuid.UUID(r["claim_id"]);uuid.UUID(r["target"]["shutdown_id"])
            except (ValueError,TypeError,AttributeError,KeyError):return self.reject("Invalid return claim")
            a["passive_attempts"]+=1
            if a["user"]["email"]!=RETURN_USER:return self.respond({**r,"outcome":"ineligible"})
            a["timed_attempts"]+=1;key="calm-return/"+r["target"]["shutdown_id"]
            if r["day"]!=today or r["zone"]!=zone or r["reminder_key"]!=key:return self.respond({**r,"outcome":"ineligible"})
            if any(c["claim_id"]==r["claim_id"] or (c["rule_id"]=="F4_back_and_calm" and c["day"]==today) for c in a["passive_claims"].values()):return self.respond({**r,"outcome":"already_claimed"})
            if r["target"]!=calm_fixture_target(a):return self.respond({**r,"outcome":"ineligible"})
            a["passive_claims"][key]=r
            return self.respond({**r,"outcome":"claimed"})
        if action=="timed_completion_snapshot":
            owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date().isoformat()
            if b.get("expected_owner")!=owner:return self.reject("Exact timed owner required",403)
            if b!={"expected_owner":owner,"expected_zone":zone,"expected_today":today}:return self.reject("Exact timed calendar required",409)
            target=timed_fixture_target(a)
            if a["user"]["email"] in COMPLETION_USERS:print(f"Timed fictional snapshot: target_ready={target is not None}",flush=True)
            return self.respond({"owner_id":owner,"profile_day":today,"profile_timezone":zone,"target":target,"return_target":calm_fixture_target(a)})
        if action=="claim_timed_completion_nag":
            if set(b)!={"p_request"} or not isinstance(b["p_request"],dict):return self.reject("Exact timed claim required")
            r=b["p_request"];owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date().isoformat()
            if r.get("owner_id")!=owner:return self.reject("Different fixture owner",403)
            if set(r)!={"owner_id","claim_id","day","zone","rule_id","reminder_key","target"}:return self.reject("Exact timed claim required")
            try:uuid.UUID(r["claim_id"])
            except (ValueError,TypeError,AttributeError):return self.reject("Invalid timed claim")
            t=r.get("target");key="timed-completion/"+today
            rules={"early":"B4_task_marked_early","on_time":"B6_task_marked_on_time","instant":"D5_quick_checkmarks"}
            if not isinstance(t,dict) or t.get("mode") not in rules or r["rule_id"]!=rules[t["mode"]]:return self.reject("Invalid timed claim rule")
            a["passive_attempts"]+=1
            if a["user"]["email"] in COMPLETION_USERS:a["timed_attempts"]+=1
            if a["user"]["email"] not in COMPLETION_USERS or r["day"]!=today or r["zone"]!=zone or r["reminder_key"]!=key:return self.respond({**r,"outcome":"ineligible"})
            if key in a["passive_claims"] or any(c["claim_id"]==r["claim_id"] for c in a["passive_claims"].values()):return self.respond({**r,"outcome":"already_claimed"})
            actual=timed_fixture_target(a)
            if actual is None or t!=actual:return self.respond({**r,"outcome":"ineligible"})
            a["passive_claims"][key]=r
            return self.respond({**r,"outcome":"claimed"})
        if action=="late_completion_snapshot":
            owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date().isoformat()
            if b.get("expected_owner")!=owner:return self.reject("Exact late owner required",403)
            if b!={"expected_owner":owner,"expected_zone":zone,"expected_today":today}:
                if a["user"]["email"]==LATE_USER:print("D6 fictional snapshot: calendar rejected",flush=True)
                return self.reject("Exact late calendar required",409)
            target=late_fixture_target(a)
            if a["user"]["email"]==LATE_USER:print(f"D6 fictional snapshot: target_ready={target is not None}, mark_count={len(a['late_receipts'])}",flush=True)
            return self.respond({"owner_id":owner,"profile_day":today,"profile_timezone":zone,"target":target})
        if action=="claim_late_completion_nag":
            if set(b)!={"p_request"} or not isinstance(b["p_request"],dict):return self.reject("Exact late claim required")
            r=b["p_request"];owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date().isoformat()
            if r.get("owner_id")!=owner:return self.reject("Different fixture owner",403)
            if set(r)!={"owner_id","claim_id","day","zone","rule_id","reminder_key","target"}:return self.reject("Exact late claim required")
            try:uuid.UUID(r["claim_id"])
            except (ValueError,TypeError,KeyError):return self.reject("Invalid late claim")
            t=r.get("target");key="late-completion/"+today
            if not isinstance(t,dict) or type(t.get("pattern")) is not bool or r["rule_id"]!=("D6_late_pattern" if t["pattern"] else "D6_late_completion"):
                return self.reject("Invalid late claim rule")
            a["passive_attempts"]+=1
            if a["user"]["email"]!=LATE_USER or r["day"]!=today or r["zone"]!=zone or r["reminder_key"]!=key:return self.respond({**r,"outcome":"ineligible"})
            if key in a["passive_claims"] or any(c["claim_id"]==r["claim_id"] for c in a["passive_claims"].values()):return self.respond({**r,"outcome":"already_claimed"})
            actual=late_fixture_target(a)
            if actual is None or t!=actual:
                if a["user"]["email"]==LATE_USER:print(f"D6 fictional claim: exact target rejected; target_ready={actual is not None}",flush=True)
                return self.respond({**r,"outcome":"ineligible"})
            a["passive_claims"][key]=r
            if a["user"]["email"]==LATE_USER:print("D6 fictional claim: accepted",flush=True)
            return self.respond({**r,"outcome":"claimed"})
        if action=="rhythm_checkin_snapshot":
            zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date().isoformat()
            owner=a["user"]["id"]
            if b.get("expected_owner")!=owner:return self.reject("Exact rhythm owner required",403)
            if b!={"expected_owner":owner,"expected_zone":zone,"expected_today":today}:return self.reject("Exact rhythm calendar required",409)
            return self.respond({"owner_id":owner,"profile_day":today,"profile_timezone":zone,"target":rhythm_fixture_target(a),"plan_target":plan_fixture_target(a)})
        if action=="routine_schedule_snapshot":
            owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date()
            if set(b)!={"expected_owner","expected_zone","expected_today","routine_id","expected_revision","window_days"} or b.get("expected_owner")!=owner:
                return self.reject("Exact routine schedule owner required",403)
            if b["expected_zone"]!=zone or b["expected_today"]!=today.isoformat() or b["window_days"] not in (7,14,30):
                return self.reject("Routine calendar changed",409)
            task=a["tasks"].get(b["routine_id"])
            if not task or task["kind"]!="routine" or task.get("archived_at") or task["offline_revision"]!=b["expected_revision"]:
                return self.reject("Routine changed",409)
            rows=[]
            for offset in range(b["window_days"]):
                date=(today+timedelta(days=offset)).isoformat()
                row=next((o for o in a["occurrences"].values() if o["task_id"]==task["id"] and o["occurrence_date"]==date),None)
                rows.append({"day":date,"closed":date in a["closures"],"occurrence_id":row["id"] if row else None,"status":row["status"] if row else None,
                     "planned_clock":row.get("planned_clock") if row else None,"scheduled_at":row.get("scheduled_at") if row else None,
                     "clock_override":row.get("clock_override",False) if row else None})
            return self.respond({"owner_id":owner,"today":today.isoformat(),"zone":zone,"task_id":task["id"],"revision":task["offline_revision"],
                    "title":task["title"],"window_days":b["window_days"],"start_day":task.get("routine_start_date"),"repeat_days":task.get("recurrence",{}).get("days"),
                    "base_clock":task.get("schedule_time"),"minutes":task.get("duration_min"),"days":rows})
        if action=="routine_history_snapshot":
            owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date()
            if set(b)!={"expected_owner","expected_zone","expected_today","routine_id","expected_revision","window_days"} or b.get("expected_owner")!=owner:
                return self.reject("Exact routine history owner required",403)
            if b["expected_zone"]!=zone or b["expected_today"]!=today.isoformat() or b["window_days"] not in (7,14,30):
                return self.reject("Routine calendar changed",409)
            task=a["tasks"].get(b["routine_id"])
            if not task or task["kind"]!="routine" or task.get("archived_at") or task["offline_revision"]!=b["expected_revision"]:
                return self.reject("Routine changed",409)
            days=[]
            for offset in range(1-b["window_days"],1):
                date=(today+timedelta(days=offset)).isoformat()
                row=next((o for o in a["occurrences"].values() if o["task_id"]==task["id"] and o["occurrence_date"]==date),None)
                days.append({"day":date,"occurrence_id":row["id"] if row else None,"status":row["status"] if row else None,
                             "corrected_status":a.get("routine_history_corrections",{}).get(row["id"]) if row and offset<0 else None})
            return self.respond({"owner_id":owner,"today":today.isoformat(),"zone":zone,"task_id":task["id"],"revision":task["offline_revision"],
                                 "title":task["title"],"window_days":b["window_days"],"days":days})
        if action=="progress_history_snapshot":
            owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date()
            if b.get("expected_owner")!=owner:return self.reject("Exact progress owner required",403)
            if set(b)!={"expected_owner","expected_zone","expected_today","window_days"} or b.get("expected_zone")!=zone or b.get("expected_today")!=today.isoformat():return self.reject("Exact progress calendar required",409)
            window=b["window_days"]
            if type(window) is not int or window not in (7,14,30):return self.reject("Invalid progress window")
            days=[]
            for distance in range(window-1,-1,-1):
                day=(today-timedelta(days=distance)).isoformat()
                rows=[r for r in a["occurrences"].values() if r["occurrence_date"]==day]
                done=[r for r in rows if r["status"]=="done"]
                days.append({"day":day,"closed":day in a["closures"],"done":len(done),"pending":sum(r["status"]=="pending" for r in rows),"skipped":sum(r["status"]=="skipped" for r in rows),"task_xp":sum(r["xp_awarded"] for r in done),"task_coins":sum(r["coins_awarded"] for r in done)})
            return self.respond({"owner_id":owner,"profile_day":today.isoformat(),"profile_timezone":zone,"window_days":window,"days":days})
        if action=="recovery_day_snapshot":
            owner=a["user"]["id"];zone=a["profile"]["timezone"]
            if b.get("expected_owner")!=owner:return self.reject("Exact history owner required",403)
            if set(b)!={"expected_owner","expected_zone","requested_day"} or b.get("expected_zone")!=zone:return self.reject("Exact history calendar required",409)
            today=now().astimezone(ZoneInfo(zone)).date()
            try:day=calendar_date.fromisoformat(b["requested_day"])
            except (ValueError,TypeError):return self.reject("Exact history date required",409)
            if day.isoformat()!=b["requested_day"] or not 1<=(today-day).days<=30:return self.reject("History date outside window",409)
            rows=[]
            for row in a["occurrences"].values():
                if row["occurrence_date"]!=day.isoformat():continue
                task=a["tasks"].get(row["task_id"])
                rows.append({"id":row["id"],"task_id":row["task_id"],"status":row["status"],"title":task["title"] if task else None,
                    "kind":task["kind"] if task else None,"unavailable":not task or bool(task.get("archived_at")),
                    "can_correct":False,"can_carry":False})
                if os.environ.get("LIFEQUEST_QA_DATED_STATUS")=="1":
                    # Read-only, explicitly opt-in record shape matching recovery_day_snapshot.
                    # The real correction RPC remains covered by isolated SQL and synthetic UI tests.
                    closed=day.isoformat() in a["closures"]
                    corrected=row.get("qa_corrected_status") if closed else None
                    carried=row.get("qa_carried_on")
                    rows[-1].update(carried_on=carried,can_correct=bool(closed and task and (today-day).days<=7 and not carried),
                        correction_revision=1 if corrected else None,corrected_status=corrected,corrected_on=today.isoformat() if corrected else None)
            return self.respond({"owner_id":owner,"profile_day":today.isoformat(),"profile_timezone":zone,"day":day.isoformat(),"closed":day.isoformat() in a["closures"],"rows":rows})
        if action=="create_reviewed_promise" and os.environ.get("LIFEQUEST_QA_PROMISE_LATER")=="1":
            # Narrow real-HTTP fixture for an exact one-off contract. The
            # complete real SQL behavior is tested separately in PGlite.
            owner=a["user"]["id"];zone=a["profile"]["timezone"];day=now().astimezone(ZoneInfo(zone)).date().isoformat()
            required={"expected_owner","expected_zone","expected_today","p_request_id","p_text","p_check_type","p_params"}
            if set(b)!=required or b["expected_owner"]!=owner:return self.reject("Exact promise owner required",403)
            try:request_id=str(uuid.UUID(b["p_request_id"]))
            except (ValueError,TypeError,AttributeError):return self.reject("Exact promise receipt required",400)
            if request_id!=b["p_request_id"]:return self.reject("Exact promise receipt required",400)
            receipts=a.setdefault("selected_promise_receipts",{})
            if request_id in receipts:
                prior=receipts[request_id]
                if prior["request"]!=b:return self.reject("Different promise receipt",409)
                return self.respond({**prior["result"],"replayed":True})
            common={"owner_id":owner,"request_id":request_id}
            def rejected(reason):return self.respond({**common,"ok":False,"reason":reason})
            if b["expected_today"]!=day or b["expected_zone"]!=zone:return rejected("calendar_changed")
            p=b["p_params"];goal=p.get("task_goal") if isinstance(p,dict) else None
            keys={"task_goal","task_id","task_title","task_kind"}|({"deadline_clock","deadline_zone"} if goal=="deadline" else set())
            if b["p_check_type"]!="task_linked" or goal not in ("selected","deadline") or set(p)!=keys or p["task_kind"]!="one_off" or not isinstance(b["p_text"],str) or not b["p_text"].strip():return self.reject("Exact selected one-off promise required",400)
            target=a["tasks"].get(p["task_id"]);pending=[o for o in a["occurrences"].values() if o["task_id"]==p["task_id"] and o["status"]=="pending" and o["occurrence_date"]>=day]
            if not target or target.get("archived_at") or target["title"]!=p["task_title"] or target["kind"]!="one_off" or not pending:return rejected("target_changed")
            if goal=="deadline":
                if p["deadline_zone"]!=zone:return rejected("deadline_unavailable")
                try:deadline=datetime.fromisoformat(min(o["occurrence_date"] for o in pending)+"T"+p["deadline_clock"]).replace(tzinfo=ZoneInfo(zone))
                except (TypeError,ValueError):return rejected("deadline_unavailable")
                if deadline<=now():return rejected("deadline_unavailable")
            if any(row["status"]=="active" and row["check_type"]=="task_linked" for row in a["promises"].values()):return rejected("duplicate_check")
            promise_id=str(uuid.uuid4())
            a["promises"][promise_id]={"id":promise_id,"user_id":owner,"text":b["p_text"],"check_type":"task_linked","weight":1,"status":"active","starts_at":now().isoformat(),"ends_at":None,"created_at":now().isoformat(),"params":p}
            result={**common,"ok":True,"promise_id":promise_id,"text":b["p_text"],"check_type":"task_linked","params":p,"replayed":False,"recent_created_count":1,"after_trust_drop":False}
            receipts[request_id]={"request":b,"result":result}
            return self.respond(result)
        if action=="get_lifequest_promise_capacity":
            if b!={"expected_owner":a["user"]["id"]}:return self.reject("Exact promise owner required",403)
            return self.respond({"owner_id":a["user"]["id"],"max_active":5,"active_count":sum(p["status"]=="active" for p in a["promises"].values()),"next_level":5})
        if action=="reviewed_vow_checkin":
            owner=a["user"]["id"];zone=a["profile"]["timezone"];day=now().astimezone(ZoneInfo(zone)).date().isoformat()
            keys={"expected_owner","expected_zone","expected_day","p_promise_id","p_kept","p_client_event_id"}
            if b.get("expected_owner")!=owner:return self.reject("Exact vow owner required",403)
            if set(b)!=keys or b["expected_zone"]!=zone or b["expected_day"]!=day or type(b["p_kept"]) is not bool or not b["p_client_event_id"]:return self.reject("Exact vow check-in required",409)
            p=a["promises"].get(b["p_promise_id"])
            if "progress_results" not in a or not p or p["check_type"]!="vow" or p["status"]!="active":return self.reject("Active fixture vow required",409)
            rows=a["progress_results"];prior=next((r for r in rows if r["promise_id"]==p["id"] and r["result_date"]==day),None)
            if prior:return self.respond({"ok":True,"already_checked_in":True,"promise_id":p["id"],"result_date":day,"result":prior["result"],"trust_delta":0,"trust":a["state"]["trust"]})
            already_earned=any(r["result_date"]==day and r["trust_delta"]>0 and a["promises"][r["promise_id"]]["check_type"]=="vow" for r in rows)
            delta=int(b["p_kept"] and not already_earned)
            a["state"]["trust"]+=delta
            outcome="kept" if b["p_kept"] else "broken"
            rows.append({"id":str(uuid.uuid4()),"user_id":owner,"promise_id":p["id"],"result_date":day,"result":outcome,"trust_delta":delta})
            if delta and os.environ.get("LIFEQUEST_QA_TRUST_HISTORY")=="1":
                a.setdefault("trust_history",[]).append({"id":str(uuid.uuid4()),"user_id":owner,"delta":delta,"reason":"vow_checkin","created_at":now().isoformat(),"ref_id":p["id"]})
            return self.respond({"ok":True,"already_checked_in":False,"promise_id":p["id"],"result_date":day,"result":outcome,"trust_delta":delta,"trust":a["state"]["trust"]})
        if action=="correct_older_vow_result":
            owner=a["user"]["id"];today=now().date().isoformat();r=a.get("older_vow_result")
            keys={"expected_owner","expected_zone","expected_day","expected_promise","expected_result_id","expected_source_day","expected_result","expected_delta","request_id"}
            if b.get("expected_owner")!=owner or not r:return self.reject("Exact vow owner required",403)
            if set(b)!=keys or b["expected_zone"]!="UTC" or b["expected_day"]!=today or not b["request_id"]:return self.reject("Exact review calendar required",409)
            if any(b[k]!=r[v] for k,v in {"expected_promise":"promise_id","expected_result_id":"id","expected_source_day":"result_date","expected_result":"result","expected_delta":"trust_delta"}.items()):return self.reject("Exact original result required",409)
            saved=a["vow_personal_corrections"].get(r["id"])
            if saved:return self.respond(saved) if saved["id"]==b["request_id"] else self.reject("Already corrected",409)
            saved={"id":b["request_id"],"user_id":owner,"promise_id":r["promise_id"],"result_id":r["id"],"result_date":r["result_date"],"original_result":r["result"],"original_trust_delta":r["trust_delta"],"result":"broken","trust_delta":0,"personal_review_day":today,"review_zone":"UTC"}
            a["vow_personal_corrections"][r["id"]]=saved
            return self.respond(saved)
        if action=="review_saved_task_promise_records":
            owner=a["user"]["id"];today=now().date().isoformat()
            keys={"expected_owner","expected_zone","expected_day","expected_promise","expected_result_id","expected_result","expected_delta"}
            if set(b)!=keys or b["expected_owner"]!=owner or b["expected_day"]!=today or b["expected_zone"]!="UTC":return self.reject("Exact review owner/calendar required",403)
            p=a["promises"].get(b["expected_promise"]);receipt=a["repeat_receipts"].get(b["expected_result_id"])
            if not p or p["check_type"]!="task_linked" or not receipt or receipt["promise_id"]!=p["id"]:return self.reject("Exact saved result required",403)
            r=receipt["result"];day=r["result_date"]
            if b["expected_result"]!=r["result"] or b["expected_delta"]!=r["trust_delta"]:return self.reject("Changed result",409)
            rows=[]
            for o in a["occurrences"].values():
                if o["occurrence_date"]!=day:continue
                t=a["tasks"][o["task_id"]]
                report={"revision":1,"recorded_at":now().isoformat(),"reviewed_title":t["title"],"original_status":"done","reported_status":"pending"} if t["title"]=="Past reading" else None
                rows.append({"occurrence_id":o["id"],"task_id":t["id"],"day":day,"title":t["title"],"title_source":"current","canonical_status":o["status"],"completed_at":o["completed_at"],"evidence":"saved_completion" if o["status"]=="done" and o["completed_at"] else "not_completed","personal_report":report})
            return self.respond({"owner_id":owner,"promise_id":p["id"],"result_id":r["id"],"result_date":day,"original_result":r["result"],"original_delta":r["trust_delta"],"review_day":today,"zone":"UTC","rule":"count","start_day":day,"end_day":day,"scope_status":"available" if rows else "no_records","target":2,"cutoff":None,"source_task_id":None,"contract_start":p["starts_at"],"rows":sorted(rows,key=lambda x:x["occurrence_id"])})
        if action in {"list_missed_repeating_promise_dates","review_missed_repeating_promise","confirm_missed_repeating_promise","list_missed_prayer_promise_dates","review_missed_prayer_promise","confirm_missed_prayer_promise"}:
            owner=a["user"]["id"];today=now().date().isoformat();pid=b.get("expected_promise")
            common={"expected_owner","expected_zone","expected_day","expected_promise"}
            if b.get("expected_owner")!=owner or pid not in a["promises"]:return self.reject("Exact promise owner required",403)
            prayer= "_prayer_" in action
            if a["promises"][pid]["check_type"]!=("prayer_linked" if prayer else "task_linked"):return self.reject("Wrong promise type",403)
            action=action.replace("_prayer_","_repeating_")
            expected=common|({"p_source_day"} if action=="review_missed_repeating_promise" else {"p_request_id","p_evidence"} if action=="confirm_missed_repeating_promise" else set())
            if set(b)!=expected:return self.reject("Invalid review")
            if action=="confirm_missed_repeating_promise":
                rid=b["p_request_id"]
                try:
                    if str(uuid.UUID(rid))!=rid:return self.reject("Invalid receipt")
                except (ValueError,TypeError,AttributeError):return self.reject("Invalid receipt")
                old=a["repeat_receipts"].get(rid)
                if old:
                    if old["payload"]!=b:return self.reject("Changed request identity")
                    return self.respond({k:v for k,v in old.items() if k!="payload"})
            if b["expected_day"]!=today or b["expected_zone"]!="UTC":return self.reject("Changed calendar",409)
            day=a.get("repeat_source")
            candidate=repeating_candidate(a,pid,day)
            base={"owner_id":owner,"promise_id":pid,"today":today,"zone":"UTC"}
            if action=="list_missed_repeating_promise_dates":
                return self.respond({**base,"dates":[{k:candidate[k] for k in ("source_start","source_day","rule","target","completed")}] if candidate else []})
            if action=="review_missed_repeating_promise":
                return self.respond({**base,"source_day":b["p_source_day"],"candidate":candidate if b["p_source_day"]==day else None})
            if candidate is None or candidate!=b["p_evidence"]:return self.respond({"owner_id":owner,"promise_id":pid,"request_id":rid,"outcome":"changed"})
            result={"id":rid,"user_id":owner,"promise_id":pid,"result_date":day,"result":"kept","trust_delta":0,"recovery_evidence":candidate}
            receipt={"owner_id":owner,"promise_id":pid,"request_id":rid,"outcome":"saved","result":result}
            a["repeat_receipts"][rid]={**receipt,"payload":b}
            return self.respond(receipt)
        if action in {"ensure_occurrences", "prepare_routine_week"}:
            zone=ZoneInfo(a["profile"]["timezone"]);current=now().astimezone(zone).date()
            if b.get("expected_owner")!=a["user"]["id"] or b.get("expected_zone")!=a["profile"]["timezone"] or b.get("expected_today")!=current.isoformat():
                return self.reject("Fixture calendar changed",403)
            try: day=calendar_date.fromisoformat(b["p_date"])
            except (ValueError,TypeError,KeyError):return self.reject("Invalid routine date")
            inserted=0
            for offset in range(7 if action=="prepare_routine_week" else 1):
                date=day+timedelta(days=offset);date_key=date.isoformat()
                if date<current:continue
                for tid,task in a["tasks"].items():
                    if task["kind"]!="routine" or task.get("archived_at") or date_key<task.get("routine_start_date",current.isoformat()) or date.isoweekday() not in task.get("recurrence",{}).get("days",[]):continue
                    if any(row["task_id"]==tid and row["occurrence_date"]==date_key for row in a["occurrences"].values()):continue
                    clock=task.get("schedule_time")
                    oid=str(uuid.uuid4())
                    a["occurrences"][oid]={"id":oid,"task_id":tid,"occurrence_date":date_key,"status":"pending","xp_awarded":0,"coins_awarded":0,
                        "scheduled_at":datetime.fromisoformat(date_key+"T"+clock[:5]+":00").replace(tzinfo=zone).astimezone(timezone.utc).isoformat() if clock else None,"planned_clock":clock,"clock_override":False,"offline_revision":str(uuid.uuid4())}
                    inserted+=1
            return self.respond(inserted)
        if action in {"close_day", "evaluate_promises"}:
            zone_name = a["profile"]["timezone"]
            local_day = now().astimezone(ZoneInfo(zone_name)).date()
            today = local_day.isoformat()
            dates = [(local_day-timedelta(days=i)).isoformat() for i in range(7, 0, -1)]
            if (b.get("expected_owner") != a["user"]["id"] or b.get("expected_today") != today
                    or b.get("expected_zone") != zone_name):
                return self.reject("Fixture calendar changed", 403)
            if action == "evaluate_promises":
                if b.get("p_date") != today or not set(dates).issubset(a["closures"]):
                    return self.reject("Close previous days before evaluating promises", 409)
                return self.respond({})
            date = b.get("p_date")
            if date not in dates:
                return self.reject("Fixture closure date outside window")
            existed = date in a["closures"]
            pending = [d for d in dates if d not in a["closures"]]
            if not existed and date != pending[0]:
                return self.reject("Previous days must close in order", 409)
            a["closures"].add(date)
            return self.respond({"date": date, "already_closed": existed, "tasks_total": 0,
                                 "good_day": False, "streak_before": 0, "streak_current": 0})
        if action=="offline_status_snapshot":
            owner=a["user"]["id"];today=now().date().isoformat()
            if set(b)!={"expected_owner","expected_today","expected_zone"} or b.get("expected_owner")!=owner:
                return self.reject("Exact snapshot owner required",403)
            if b["expected_today"]!=today or b["expected_zone"]!=a["profile"]["timezone"]:
                return self.reject("Fixture calendar changed",409)
            rows=[source for oid,o in a["occurrences"].items() if o["occurrence_date"]==today
                  and (source:=offline_status_source(a,oid)) is not None]
            return self.respond({"owner_id":owner,"day":today,"zone":b["expected_zone"],"outcome":"snapshot","rows":rows})
        if action=="review_offline_task_status":
            owner=a["user"]["id"];today=now().date().isoformat()
            if set(b)!={"p_mode","p_request"} or b.get("p_mode") not in ("check","apply","cancel") or not isinstance(b.get("p_request"),dict):
                return self.reject("Exact offline status request required")
            mode,r=b["p_mode"],b["p_request"]
            if r.get("owner_id")!=owner:return self.reject("Different fixture owner",403)
            if set(r)!={"owner_id","request_id","day","zone","desired","source"} or not isinstance(r["source"],dict):
                return self.reject("Invalid exact offline request")
            source=r["source"]
            if set(source)!={"id","task_id","title","day","status","clock","at","minutes","task_revision","occurrence_revision"} or source["day"]!=r["day"] or (source["status"],r["desired"]) not in (("pending","done"),("done","pending")):
                return self.reject("Invalid offline source")
            try:uuid.UUID(r["request_id"]);uuid.UUID(source["id"]);uuid.UUID(source["task_revision"]);uuid.UUID(source["occurrence_revision"])
            except (ValueError,TypeError,AttributeError):return self.reject("Invalid offline identity")
            previous=a["offline_status_receipts"].get(r["request_id"])
            if previous:
                if previous["request"]!=r:return self.reject("Request identity changed",409)
                return self.respond(previous)
            if r["request_id"] in a["complete"]:return self.reject("Request identity changed",409)
            if mode=="cancel":outcome="cancelled"
            elif r["day"]!=today or r["zone"]!=a["profile"]["timezone"]:outcome="calendar_changed"
            elif r["day"] in a["closures"]:outcome="day_closed"
            elif offline_status_source(a,source["id"])!=source:outcome="changed"
            elif mode=="check":outcome="ready"
            else:
                a["occurrences"][source["id"]].update(status=r["desired"],xp_awarded=0,coins_awarded=0,offline_revision=str(uuid.uuid4()))
                a["complete"].add(r["request_id"]);outcome="saved"
            result={"request":r,"outcome":outcome}
            if mode!="check":a["offline_status_receipts"][r["request_id"]]=result
            return self.respond(result)
        if action=="claim_overdue_nag":
            if set(b)!={"p_request"} or not isinstance(b["p_request"],dict):return self.reject("Exact overdue claim required")
            r=b["p_request"];owner=a["user"]["id"];zone=a["profile"]["timezone"];at=now();today=at.astimezone(ZoneInfo(zone)).date().isoformat()
            if r.get("owner_id")!=owner:return self.reject("Wrong overdue owner",403)
            if set(r)!={"owner_id","claim_id","day","zone","rule_id","reminder_key","target"} or r["rule_id"]!="B2_tasks_piling_up":return self.reject("Exact overdue shape required")
            try:uuid.UUID(r["claim_id"])
            except (TypeError,ValueError):return self.reject("Invalid claim")
            t=overdue_fixture_target(a,at);key="overdue/"+today+"/"+str(int(at.timestamp()//2700))
            a["passive_attempts"]+=1
            if r["day"]!=today or r["zone"]!=zone or r["reminder_key"]!=key:return self.respond({**r,"outcome":"ineligible"})
            if key in a["passive_claims"] or any(c["claim_id"]==r["claim_id"] for c in a["passive_claims"].values()):return self.respond({**r,"outcome":"already_claimed"})
            if not t or r["target"]!=t:return self.respond({**r,"outcome":"ineligible"})
            times=a.setdefault("overdue_times",{})
            used=[stamp for day,stamp in times.values() if day==today]
            if len(used)>=4:return self.respond({**r,"outcome":"daily_cap"})
            if any((at-stamp).total_seconds()<2700 for stamp in used):return self.respond({**r,"outcome":"ineligible"})
            times[key]=(today,at);a["passive_claims"][key]=r
            return self.respond({**r,"outcome":"claimed"})
        if action=="claim_passive_nag":
            if set(b)!={"p_request"} or not isinstance(b["p_request"],dict):
                return self.reject("Exact claim required")
            r=b["p_request"];owner=a["user"]["id"]
            if r.get("owner_id")!=owner:return self.reject("Different fixture owner",403)
            if set(r)!={"owner_id","claim_id","day","zone","rule_id","reminder_key","target"}:
                return self.reject("Exact claim required")
            t=r.get("target")
            if r["rule_id"]=="C5_plan_checkin":
                a["passive_attempts"]+=1;zone=a["profile"]["timezone"];at=now()
                today=at.astimezone(ZoneInfo(zone)).date().isoformat()
                try:uuid.UUID(r["claim_id"])
                except (ValueError,TypeError,KeyError):return self.reject("Invalid plan claim")
                key="plan-checkin/"+today
                if r["day"]!=today or r["zone"]!=zone or r["reminder_key"]!=key or not t or t!=plan_fixture_target(a):
                    return self.respond({**r,"outcome":"ineligible"})
                if key in a["passive_claims"] or any(c["claim_id"]==r["claim_id"] for c in a["passive_claims"].values()):return self.respond({**r,"outcome":"already_claimed"})
                a["passive_claims"][key]=r
                return self.respond({**r,"outcome":"claimed"})
            if r["rule_id"]=="H1_rhythm_checkin":
                at=now();zone=a["profile"]["timezone"];today=at.astimezone(ZoneInfo(zone)).date().isoformat()
                try:uuid.UUID(r["claim_id"])
                except (ValueError,TypeError,KeyError):return self.reject("Invalid rhythm claim")
                key="rhythm-checkin/"+today
                a["passive_attempts"]+=1
                if r["day"]!=today or r["zone"]!=zone or r["reminder_key"]!=key or not t or t!=rhythm_fixture_target(a) or at.timestamp()*1000<t["at_ms"]:
                    return self.respond({**r,"outcome":"ineligible"})
                if key in a["passive_claims"] or any(c["claim_id"]==r["claim_id"] for c in a["passive_claims"].values()):return self.respond({**r,"outcome":"already_claimed"})
                a["passive_claims"][key]=r
                return self.respond({**r,"outcome":"claimed"})
            if not isinstance(t,dict) or set(t)!={"kind","task_id","occurrence_id","start_ms","deferred"} or t.get("kind")!="task":
                return self.reject("Fixture supports only the actual task phase")
            try:
                uuid.UUID(r["claim_id"]);uuid.UUID(t["task_id"]);uuid.UUID(t["occurrence_id"])
                start=datetime.fromtimestamp(t["start_ms"]/1000,tz=timezone.utc)
            except (ValueError,TypeError,OverflowError,KeyError):
                return self.reject("Invalid target")
            if type(t["start_ms"]) is not int or type(t["deferred"]) is not bool or t["deferred"]:
                return self.reject("Only exact ordinary phase fixture")
            key=json.dumps([t["task_id"],t["occurrence_id"],t["start_ms"]],separators=(",",":"))
            if r["reminder_key"]!=key or r["rule_id"]!="B1_task_due_at_time":
                return self.reject("Exact fixture key required")
            a["passive_attempts"]+=1
            o=a["occurrences"].get(t["occurrence_id"])
            at=now()
            if (not a["profile"]["nags_enabled"] or r["zone"]!="UTC" or r["day"]!=at.date().isoformat()
                or not o or o["task_id"]!=t["task_id"] or o["status"]!="pending" or o["occurrence_date"]!=r["day"]
                or o["scheduled_at"]!=start.isoformat() or not start<=at<start+timedelta(minutes=5)):
                return self.respond({**r,"outcome":"ineligible"})
            if key in a["passive_claims"] or any(c["claim_id"]==r["claim_id"] for c in a["passive_claims"].values()):
                return self.respond({**r,"outcome":"already_claimed"})
            a["passive_claims"][key]=r
            return self.respond({**r,"outcome":"claimed"})
        if action == "log_owned_event":
            if not b.get("p_client_event_id"):
                return self.reject("Missing event receipt")
            if a["user"]["email"]==RETURN_USER and b.get("p_type")=="x_poked":
                if b.get("p_expected_owner")!=a["user"]["id"] or b.get("p_screen")!="home" or b.get("p_payload")!={"count":1}:
                    return self.reject("Exact fictional home poke required",403)
                try:
                    identity=str(uuid.UUID(b["p_client_event_id"]));stamp=datetime.fromisoformat(b["p_occurred_at"].replace("Z","+00:00"))
                    if stamp.tzinfo is None:raise ValueError("Missing offset")
                except (TypeError,ValueError,AttributeError,KeyError):
                    return self.reject("Invalid fictional poke")
                a["return_pokes"].setdefault(identity,stamp)
            if b.get("p_type")=="nag_shown" and (b.get("p_payload") or {}).get("rule_id") in ("B1_task_due_at_time","H1_rhythm_checkin","C5_plan_checkin","D6_late_completion","D6_late_pattern","B4_task_marked_early","B6_task_marked_on_time","D5_quick_checkmarks","F4_back_and_calm","B2_tasks_piling_up"):
                payload=b.get("p_payload") or {};claimed=a["passive_claims"].get(payload.get("reminder_key"))
                if not claimed or payload.get("rule_id")!=claimed["rule_id"] or payload.get("passive_claim_id")!=claimed["claim_id"] or payload.get("sequence_id")!=claimed["claim_id"] or payload.get("beat_index")!=0:
                    return self.respond({"client_event_id":b["p_client_event_id"],"logged":False,"outcome":"invalid_passive_claim"})
                if any(row["passive_claim_id"]==payload["passive_claim_id"] for row in a["passive_shown"]):
                    return self.respond({"client_event_id":b["p_client_event_id"],"logged":False,"outcome":"passive_claim_already_logged"})
                a["passive_shown"].append(payload)
            if os.environ.get("LIFEQUEST_QA_NAG_RECEIPT_REVIEW")=="1" and b.get("p_type")=="nag_shown":
                # Retain the real client-posted fictional receipt, never a
                # fabricated sample message. The review projection omits text.
                p=b.get("p_payload") or {}
                try:
                    if b.get("p_expected_owner")!=a["user"]["id"]:raise ValueError("Different owner")
                    identity=str(uuid.UUID(b["p_client_event_id"]));seq=str(uuid.UUID(p["sequence_id"]))
                    stamp=datetime.fromisoformat(b["p_occurred_at"].replace("Z","+00:00"))
                    started=datetime.fromisoformat(p["sequence_started_at"].replace("Z","+00:00"))
                    if stamp.tzinfo is None or started.tzinfo is None or started>stamp or type(p["beat_index"]) is not int or p["beat_index"]<0 or not isinstance(p["rule_id"],str):raise ValueError("Invalid shown receipt")
                except (ValueError,KeyError,TypeError,AttributeError):return self.reject("Invalid actual fictional nag receipt",400)
                a.setdefault("nag_receipts",{}).setdefault(identity,{"id":str(uuid.uuid4()),"user_id":a["user"]["id"],"client_event_id":identity,"type":"nag_shown","screen":b.get("p_screen"),"occurred_at":stamp.isoformat(),"rule_id":p["rule_id"],"sequence_id":seq,"sequence_started_at":started.isoformat(),"beat_index":str(p["beat_index"]),"deferred":"true" if p.get("deferred_from_protected_moment") is True else None})
            a["events"].add(b["p_client_event_id"])
            return self.respond({"client_event_id": b["p_client_event_id"], "logged": True})
        if action in {"study_slot_snapshot","future_study_slot_snapshot","multi_day_study_slot_snapshot"}:
            zone_name = a["profile"]["timezone"]
            current = now().astimezone(ZoneInfo(zone_name)).date()
            owner = a["user"]["id"]
            fields={"expected_owner","expected_zone","expected_day"}
            if action=="future_study_slot_snapshot": fields.add("target_day")
            if action=="multi_day_study_slot_snapshot": fields.add("target_days")
            if (set(b)!=fields or b.get("expected_owner")!=owner or b.get("expected_zone")!=zone_name
                    or b.get("expected_day")!=current.isoformat()):
                return self.reject("Fixture calendar changed",403)
            multiple=action=="multi_day_study_slot_snapshot"
            try:
                raw=b["target_days"] if multiple else [b.get("target_day",current.isoformat())]
                if not isinstance(raw,list) or multiple and not 2<=len(raw)<=7:return self.reject("Bad fixture days")
                targets=sorted(calendar_date.fromisoformat(d) for d in raw)
            except (ValueError,TypeError):
                return self.reject("Bad fixture day")
            if len(set(targets))!=len(targets) or any(not current<=target<=current+timedelta(days=6) or target.isoformat() in a["closures"] for target in targets):
                return self.reject("Fixture day outside review range")
            snapshots=[];checked_at=now().isoformat()
            for target in targets:
                tasks=[]
                for item in a["occurrences"].values():
                    if item["status"]!="pending" or item["occurrence_date"] not in (target.isoformat(),(target-timedelta(days=1)).isoformat()):
                        continue
                    task=a["tasks"][item["task_id"]]
                    tasks.append({"id":item["id"],"day":item["occurrence_date"],"clock":item["planned_clock"],"at":item["scheduled_at"],"minutes":task["duration_min"]})
                snapshots.append({"owner_id":owner,"today":current.isoformat(),"day":target.isoformat(),"zone":zone_name,"at":checked_at,"tasks":tasks})
            return self.respond({"owner_id":owner,"today":current.isoformat(),"zone":zone_name,"snapshots":snapshots} if multiple else snapshots[0])
        if action in {"reviewed_agenda_plan_snapshot","reviewed_multi_agenda_plan_snapshot"}:
            owner=a["user"]["id"];current=now().date();multiple=action=="reviewed_multi_agenda_plan_snapshot"
            fields={"expected_owner","expected_zone","expected_today","target_days" if multiple else "target_day"}
            if set(b)!=fields or b.get("expected_owner")!=owner or b.get("expected_zone")!="UTC" or b.get("expected_today")!=current.isoformat():
                return self.reject("Fixture calendar changed",403)
            try:
                raw=b["target_days"] if multiple else [b["target_day"]]
                if not isinstance(raw,list) or multiple and not 2<=len(raw)<=7:return self.reject("Invalid target days")
                targets=sorted(calendar_date.fromisoformat(d) for d in raw)
            except (TypeError,ValueError):return self.reject("Invalid target day")
            if len(set(targets))!=len(targets) or any(not current<=target<=current+timedelta(days=6) or target.isoformat() in a["closures"] for target in targets):return self.reject("Invalid review range")
            stamp=now().isoformat()
            snapshots=[{"owner_id":owner,"today":current.isoformat(),"day":target.isoformat(),"zone":"UTC","at":stamp,"rows":agenda_plan_rows(a,target)} for target in targets]
            return self.respond({"owner_id":owner,"today":current.isoformat(),"zone":"UTC","at":stamp,"snapshots":snapshots} if multiple else snapshots[0])
        if action=="save_reviewed_multi_agenda_schedule":
            owner=a["user"]["id"];current=now().date();rid=b.get("p_request_id")
            if set(b)!={"expected_owner","expected_zone","expected_today","p_request_id","p_plans"} or b.get("expected_owner")!=owner:return self.reject("Exact fixture owner and request needed",403)
            try:
                if str(uuid.UUID(rid))!=rid:return self.reject("Invalid request identity")
            except (TypeError,ValueError,AttributeError):return self.reject("Invalid request identity")
            envelope={"owner_id":owner,"request_id":rid};review={"zone":b["expected_zone"],"today":b["expected_today"],"plans":b["p_plans"]}
            previous=a["schedule_receipts"].get(rid)
            if previous is not None:
                if previous["review"]!=review:return self.reject("Request identity changed",409)
                return self.respond(previous)
            if b["expected_zone"]!="UTC" or b["expected_today"]!=current.isoformat():return self.reject("Fixture calendar changed",403)
            plans=b["p_plans"]
            if not isinstance(plans,list) or not 2<=len(plans)<=7:return self.reject("Invalid multi-date review")
            seen={rid};days=[];results=[];draft=copy.deepcopy(a)
            try:
                for child in plans:
                    if not isinstance(child,dict) or set(child)!={"request_id","plan"}:return self.reject("Invalid child request")
                    cid=child["request_id"];plan=child["plan"]
                    if str(uuid.UUID(cid))!=cid or cid in seen or cid in a["schedule_receipts"]:return self.reject("Duplicate or used child request")
                    if days and days[-1]>=plan["day"]:return self.reject("Invalid reviewed date order")
                    days.append(plan["day"]);seen.add(cid)
                    rows=apply_agenda_plan(draft,plan,current)
                    if rows is None:return self.respond({**envelope,"outcome":"changed"})
                    receipt={"owner_id":owner,"request_id":cid,"outcome":"saved","review":{"zone":b["expected_zone"],"today":b["expected_today"],"plan":plan},"rows":rows}
                    results.append(receipt);draft["schedule_receipts"][cid]=receipt
            except (ValueError,TypeError,KeyError,AttributeError) as exc:return self.reject(str(exc))
            saved={**envelope,"outcome":"saved","review":review,"results":results}
            draft["schedule_receipts"][rid]=saved
            a["occurrences"]=draft["occurrences"];a["schedule_receipts"]=draft["schedule_receipts"]
            return self.respond(saved)
        if action in {"reviewed_agenda_schedule_status","save_reviewed_agenda_schedule"}:
            owner=a["user"]["id"];current=now().date();rid=b.get("p_request_id")
            fields={"expected_owner","p_request_id"} if action.endswith("_status") else {"expected_owner","expected_zone","expected_today","p_request_id","p_plan"}
            if set(b)!=fields or b.get("expected_owner")!=owner:return self.reject("Exact fixture owner and request needed",403)
            try:
                if str(uuid.UUID(rid))!=rid:return self.reject("Invalid request identity")
            except (TypeError,ValueError,AttributeError):return self.reject("Invalid request identity")
            previous=a["schedule_receipts"].get(rid)
            envelope={"owner_id":owner,"request_id":rid}
            if action.endswith("_status"):return self.respond(previous or {**envelope,"outcome":"none"})
            review={"zone":b["expected_zone"],"today":b["expected_today"],"plan":b["p_plan"]}
            if previous is not None:
                if previous["review"]!=review:return self.reject("Request identity changed",409)
                return self.respond(previous)
            if b["expected_zone"]!="UTC" or b["expected_today"]!=current.isoformat():return self.reject("Fixture calendar changed",403)
            try:result=apply_agenda_plan(a,b["p_plan"],current)
            except (ValueError,TypeError,KeyError) as exc:return self.reject(str(exc))
            if result is None:return self.respond({**envelope,"outcome":"changed"})
            saved={**envelope,"outcome":"saved","review":review,"rows":result};a["schedule_receipts"][rid]=saved
            return self.respond(saved)
        if action == "create_chat_task_batch":
            legacy_fields = {"p_expected_owner", "p_request_id", "p_rows"}
            scoped = set(b) == legacy_fields | {"p_expected_zone", "p_expected_day"}
            if (set(b) != legacy_fields and not scoped) or b.get("p_expected_owner") != a["user"]["id"]:
                return self.reject("Exact owner and reviewed batch required", 403)
            request_id, rows = b["p_request_id"], b["p_rows"]
            try:
                if not isinstance(request_id, str) or str(uuid.UUID(request_id)) != request_id:
                    return self.reject("Invalid batch identity")
            except (ValueError, TypeError):
                return self.reject("Invalid batch identity")
            previous = a["batch_receipts"].get(request_id)
            if previous is not None:
                if previous["rows"] != rows:
                    return self.reject("Batch identity belongs to different reviewed tasks", 409)
                return self.respond({"task_ids": previous["ids"]})
            if not isinstance(rows, list) or not 1 <= len(rows) <= 8:
                return self.reject("Invalid bounded task review")
            current = now().astimezone(ZoneInfo(a["profile"]["timezone"])).date()
            if scoped and (b["p_expected_zone"] is None or b["p_expected_day"] is None):
                return self.respond({"message":"The saved task batch has no verified calendar. Review the tasks again.","code":"40001"},400)
            if scoped and (b["p_expected_zone"] != a["profile"]["timezone"] or b["p_expected_day"] != current.isoformat()):
                return self.respond({"message":"The saved calendar changed. Refresh and review the task again.","code":"40001"},400)
            validated = []
            base_fields={"title","day","effort","important","durationMinutes"}
            # The current canonical RPC also accepts explicit kind and
            # selected weekday arrays for reviewed first-plan routines.
            # Reject every bad row before mutating any fixture record.
            for row in rows:
                if not isinstance(row,dict) or not base_fields.issubset(row) or not set(row).issubset(base_fields|{"kind","routineDays"}):
                    return self.reject("Only exact reviewed task rows accepted")
                kind=row.get("kind","one_off")
                if kind not in ("one_off","routine") or (kind=="one_off" and "routineDays" in row):
                    return self.reject("Invalid reviewed task kind or recurrence")
                days=row.get("routineDays")
                if kind=="routine" and (not isinstance(days,list) or not 1<=len(days)<=7 or
                    any(type(n) is not int or not 1<=n<=7 for n in days) or len(set(days))!=len(days)):
                    return self.reject("Choose distinct ISO routine weekdays")
                title, effort, minutes = row["title"], row["effort"], row["durationMinutes"]
                try:
                    day = calendar_date.fromisoformat(row["day"])
                except (ValueError, TypeError):
                    return self.reject("Invalid task date")
                if (not isinstance(title, str) or not 1 <= len(title) <= 120 or title != title.strip()
                        or day.isoformat() != row["day"]
                        or type(effort) is not int or not 1 <= effort <= 5
                        or type(row["important"]) is not bool
                        or minutes is not None and (type(minutes) is not int or not 1 <= minutes <= 1440)):
                    return self.reject("Invalid reviewed task fields")
                if not current <= day <= current+timedelta(days=365):
                    return self.respond({"message":"Choose a date from today through the next year","code":"22023"},400)
                if kind=="routine" and day!=current:
                    return self.respond({"message":"A starter routine begins on the current profile date with selected weekdays","code":"22023"},400)
                validated.append((row,kind,days))
            ids=[]
            for row,kind,days in validated:
                if kind=="one_off":
                    ids.append(add_task(a,row["title"],row["day"],row["effort"],row["important"],row["durationMinutes"]))
                else:
                    tid=str(uuid.uuid4())
                    a["tasks"][tid]={"id":tid,"title":row["title"],"kind":"routine","effort":row["effort"],"important":row["important"],
                        "schedule_time":None,"duration_min":row["durationMinutes"],"recurrence":{"days":days},
                        "routine_start_date":row["day"],"offline_revision":str(uuid.uuid4())}
                    ids.append(tid)
            a["batch_receipts"][request_id] = {"rows": rows, "ids": ids}
            return self.respond({"task_ids": ids})
        if action in ("chat_saved_task_lookup","agenda_saved_task_search"):
            owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date()
            fields={"expected_owner","expected_today","expected_zone","p_title","start_day","end_day"}
            if action=="agenda_saved_task_search":fields.add("p_match")
            match=b.get("p_match","exact")
            if set(b)!=fields or b["expected_owner"]!=owner:
                return self.reject("Exact task lookup owner required",403)
            title=b["p_title"]
            if not isinstance(title,str) or not title.strip() or len(title)>120 or match not in ("contains","exact") or match=="contains" and len(" ".join(title.split()))<2:return self.reject("Invalid task name",400)
            try:start=calendar_date.fromisoformat(b["start_day"]);end=calendar_date.fromisoformat(b["end_day"])
            except (TypeError,ValueError):return self.reject("Invalid task date",400)
            if b["expected_today"]!=today.isoformat() or b["expected_zone"]!=zone or not today-timedelta(days=30)<=start<=end<=today+timedelta(days=365):
                return self.reject("Calendar changed",400)
            rows=[]
            for o in a["occurrences"].values():
                t=a["tasks"].get(o["task_id"]);day=o["occurrence_date"]
                if not t or not start.isoformat()<=day<=end.isoformat() or t.get("archived_at") and day>=today.isoformat():continue
                actual=" ".join(t["title"].lower().split());needle=" ".join(title.lower().split())
                if (match=="exact" and actual!=needle) or (match=="contains" and needle not in actual):continue
                clock=o.get("planned_clock")
                rows.append({"id":o["id"],"task_id":t["id"],"day":day,"title":t["title"],"kind":t["kind"],"status":o["status"],"archived":bool(t.get("archived_at")),
                    "important":t["important"],"minutes":t.get("duration_min"),"clock":clock[:5] if clock else None,"at":o.get("scheduled_at"),"corrected_status":o.get("qa_corrected_status"),"carried_on":o.get("qa_carried_on")})
            rows.sort(key=lambda r:(r["day"],r["id"]))
            result={"owner_id":owner,"today":today.isoformat(),"zone":zone,"title":title,"start":start.isoformat(),"end":end.isoformat(),
                "outcome":"too_many" if len(rows)>24 else "found","rows":rows if len(rows)<=24 else []}
            if action=="agenda_saved_task_search":result["match"]=match
            return self.respond(result)
        if action=="month_routine_summary":
            owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date()
            if set(b)!={"expected_owner","expected_zone","expected_today"} or b["expected_owner"]!=owner:
                return self.reject("Exact month routine owner required",403)
            if b["expected_zone"]!=zone or b["expected_today"]!=today.isoformat():
                return self.reject("Month routine calendar changed",409)
            counts=[]
            for offset in range(7,30):
                selected=today+timedelta(days=offset);day=selected.isoformat()
                count={"day":day,"planned":0,"saved":0,"exceptions":0,"unresolved":0}
                for tid,task in a["tasks"].items():
                    if task.get("kind")!="routine" or task.get("archived_at"):continue
                    row=next((o for o in a["occurrences"].values() if o["task_id"]==tid and o["occurrence_date"]==day),None)
                    if row:
                        count["saved"]+=1
                        if row.get("clock_override"):count["exceptions"]+=1
                        continue
                    days=(task.get("recurrence") or {}).get("days");start=task.get("routine_start_date")
                    valid=isinstance(days,list) and 1<=len(days)<=7 and all(type(n) is int and 1<=n<=7 for n in days)
                    if not start or not valid:count["unresolved"]+=1
                    elif start<=day and selected.isoweekday() in days and day not in a["closures"]:count["planned"]+=1
                counts.append(count)
            return self.respond({"owner_id":owner,"zone":zone,"today":today.isoformat(),"start_day":counts[0]["day"],"end_day":counts[-1]["day"],"days":counts})
        if action in ("later_routine_day","later_routine_continuations","later_one_off_continuations"):
            owner=a["user"]["id"];zone=a["profile"]["timezone"];carry=action!="later_routine_day";one_off=action=="later_one_off_continuations"
            fields={"expected_owner","expected_today","expected_zone","selected_day","after_id","expected_fingerprint"}
            if carry:fields.add("after_day")
            if set(b)!=fields or b["expected_owner"]!=owner:
                return self.reject("Exact routine plan owner required",403)
            current=now().astimezone(ZoneInfo(zone)).date()
            try: selected=calendar_date.fromisoformat(b["selected_day"])
            except (TypeError,ValueError):return self.reject("Invalid routine date",400)
            if b["expected_today"]!=current.isoformat() or b["expected_zone"]!=zone or not current+timedelta(days=7)<=selected<=current+timedelta(days=365):
                return self.reject("Calendar changed",400)
            if (b["after_id"] is None)!=(b["expected_fingerprint"] is None):return self.reject("Invalid cursor",400)
            if carry and (b["after_id"] is None)!=(b["after_day"] is None):return self.reject("Invalid cursor",400)
            rows=[];unresolved=0;legacy=set();day=selected.isoformat()
            source_days=[selected-timedelta(days=2),selected-timedelta(days=1)] if carry else [selected]
            if carry and b["after_day"] is not None and b["after_day"] not in [d.isoformat() for d in source_days]:
                return self.reject("Invalid cursor",400)
            def wall_instant(date,clock):
                if not clock:return None
                try:
                    wall=datetime.fromisoformat(date+"T"+clock)
                    instants={wall.replace(tzinfo=ZoneInfo(zone),fold=f).astimezone(timezone.utc) for f in (0,1)}
                    valid=[at for at in instants if at.astimezone(ZoneInfo(zone)).replace(tzinfo=None)==wall]
                    return valid[0] if len(valid)==1 else None
                except ValueError:return None
            boundary=wall_instant(day,"00:00") if carry else None
            for source in source_days:
                source_day=source.isoformat()
                for tid,t in a["tasks"].items():
                    if t.get("kind")!=("one_off" if one_off else "routine") or t.get("archived_at"):continue
                    o=next((o for o in a["occurrences"].values() if o["task_id"]==tid and o["occurrence_date"]==source_day),None)
                    if one_off and not o:continue
                    days=(t.get("recurrence") or {}).get("days");start=t.get("routine_start_date")
                    valid_days=isinstance(days,list) and 1<=len(days)<=7 and all(type(n) is int and 1<=n<=7 for n in days)
                    if not o and (not start or not valid_days):
                        if not carry or source_day not in a["closures"]:legacy.add(tid)
                        continue
                    if not o and (source_day<start or source.isoweekday() not in days or source_day in a["closures"]):continue
                    if carry and o and o["status"]=="skipped":continue
                    clock=(o.get("planned_clock") if o else t.get("schedule_time"))
                    instant=wall_instant(source_day,clock) if not o else None
                    at=o.get("scheduled_at") if o else instant.isoformat() if instant else None
                    row={"task_id":tid,"day":source_day,"title":t["title"],"effort":t["effort"],"important":t["important"],"minutes":t.get("duration_min"),
                         "kind":"exception" if o and o.get("clock_override") else "saved" if o else "plan","occurrence_id":o["id"] if o else None,
                         "status":o["status"] if o else None,"clock":clock[:5] if clock else None,"at":at}
                    if carry:
                        try:
                            at_dt=datetime.fromisoformat(at.replace("Z","+00:00")) if at else None
                            local=at_dt.astimezone(ZoneInfo(zone)) if at_dt else None
                            expected=datetime.fromisoformat(source_day+"T"+clock) if clock else None
                            if not boundary or not local or not expected or local.replace(tzinfo=None)!=expected or type(row["minutes"]) is not int or not 1<=row["minutes"]<=1440:
                                raise ValueError("Unverified interval")
                            end=at_dt+timedelta(minutes=row["minutes"])
                            if not at_dt<boundary<end:continue
                            row["end_at"]=end.isoformat()
                        except (TypeError,ValueError,OverflowError):
                            unresolved+=1;continue
                    rows.append(row)
            unresolved+=len(legacy)
            key=(lambda r:(r["day"],r["task_id"])) if carry else (lambda r:r["task_id"])
            rows.sort(key=key)
            fingerprint=hashlib.md5(json.dumps([action,owner,zone,current.isoformat(),day,rows,unresolved],sort_keys=True).encode()).hexdigest()
            if b["after_id"] is not None:
                cursor=(b["after_day"],b["after_id"]) if carry else b["after_id"]
                if b["expected_fingerprint"]!=fingerprint or not any(key(r)==cursor for r in rows):return self.reject("Page changed",409)
                rows=[r for r in rows if key(r)>cursor]
            payload={"owner_id":owner,"zone":zone,"today":current.isoformat(),"day":day,"after_id":b["after_id"],"fingerprint":fingerprint,
                     "unresolved":unresolved,"has_more":len(rows)>20,"rows":rows[:20]}
            if carry:payload["after_day"]=b["after_day"]
            return self.respond(payload)
        if action == "later_agenda_snapshot":
            owner=a["user"]["id"]
            if set(b)!={"expected_owner","expected_today","expected_zone","start_day","end_day","after_day","after_id"} or b["expected_owner"]!=owner:
                return self.reject("Exact later Agenda owner required",403)
            current=now().date()
            if b["expected_today"]!=current.isoformat() or b["expected_zone"]!=a["profile"]["timezone"]:
                return self.reject("Calendar changed",400)
            try:
                start=calendar_date.fromisoformat(b["start_day"]);end=calendar_date.fromisoformat(b["end_day"])
            except (ValueError,TypeError):return self.reject("Invalid date range")
            if not current+timedelta(days=7)<=start<=end<=min(start+timedelta(days=29),current+timedelta(days=365)):
                return self.reject("Invalid range")
            cursor=(b["after_day"],b["after_id"])
            if (cursor[0] is None)!=(cursor[1] is None):return self.reject("Invalid cursor")
            rows=[]
            for o in a["occurrences"].values():
                t=a["tasks"].get(o["task_id"])
                if not t or t["kind"]!="one_off" or not start.isoformat()<=o["occurrence_date"]<=end.isoformat():continue
                rows.append({"id":o["id"],"task_id":t["id"],"day":o["occurrence_date"],"title":t["title"],"effort":t["effort"],"important":t["important"],
                    "minutes":t["duration_min"],"status":o["status"],"clock":o.get("planned_clock"),"at":o.get("scheduled_at")})
            rows.sort(key=lambda row:(row["day"],row["id"]))
            if cursor[1] is not None:
                if not any((r["day"],r["id"])==cursor for r in rows):return self.reject("Page changed",409)
                rows=[r for r in rows if (r["day"],r["id"])>cursor]
            return self.respond({"owner_id":owner,"today":current.isoformat(),"zone":a["profile"]["timezone"],"start":start.isoformat(),"end":end.isoformat(),
                "after_day":cursor[0],"after_id":cursor[1],"rows":rows[:20],"has_more":len(rows)>20})
        if action in {"review_chat_move_sources","review_one_off_edit","reviewed_one_off_edit_status","save_reviewed_one_off_edit","cancel_reviewed_one_off_edit"}:
            owner=a["user"]["id"]
            if b.get("expected_owner")!=owner:return self.reject("Exact edit owner required",403)
            current=now().date();zone=a["profile"]["timezone"]
            def source(oid):
                o=a["occurrences"].get(oid)
                t=a["tasks"].get(o["task_id"]) if o else None
                if not t or t["kind"]!="one_off" or t.get("archived_at") or o["status"]!="pending" or not current.isoformat()<=o["occurrence_date"]<=(current+timedelta(days=365)).isoformat():return None
                return {"id":o["id"],"task_id":t["id"],"day":o["occurrence_date"],"title":t["title"],"effort":t["effort"],"important":t["important"],"minutes":t["duration_min"],"status":o["status"],"clock":o.get("planned_clock"),"task_clock":t.get("schedule_time"),"at":o.get("scheduled_at"),"override":bool(o.get("clock_override",False))}
            if action=="review_chat_move_sources":
                if set(b)!={"expected_owner","expected_today","expected_zone","p_title"} or b["expected_today"]!=current.isoformat() or b["expected_zone"]!=zone:return self.reject("Stale task lookup calendar")
                title=b["p_title"]
                if not isinstance(title,str) or not 1<=len(title.strip())<=120:return self.reject("Invalid exact task name")
                normalize=lambda value:" ".join(value.strip().lower().split())
                rows=[r for oid in a["occurrences"] if (r:=source(oid)) and normalize(r["title"])==normalize(title)]
                rows.sort(key=lambda item:(item["day"],item["id"]))
                return self.respond({"owner_id":owner,"today":current.isoformat(),"zone":zone,"title":title,"outcome":"too_many" if len(rows)>12 else "review","sources":rows if len(rows)<=12 else []})
            if action=="review_one_off_edit":
                if set(b)!={"expected_owner","expected_today","expected_zone","occurrence_id"} or b["expected_today"]!=current.isoformat() or b["expected_zone"]!=zone:return self.reject("Stale edit calendar")
                saved=source(b["occurrence_id"])
                out={"owner_id":owner,"today":current.isoformat(),"zone":zone,"occurrence_id":b["occurrence_id"],"outcome":"review" if saved else "unavailable"}
                return self.respond({**out,**({"source":saved} if saved else {})})
            req_id=b.get("p_request_id")
            try:
                if str(uuid.UUID(req_id))!=req_id:return self.reject("Invalid edit identity")
            except (ValueError,TypeError,AttributeError):return self.reject("Invalid edit identity")
            base={"owner_id":owner,"request_id":req_id}
            previous=a["one_off_edit_receipts"].get(req_id)
            if action=="reviewed_one_off_edit_status":
                if set(b)!={"expected_owner","p_request_id"}:return self.reject("Invalid status request")
                return self.respond(previous["result"] if previous else {**base,"outcome":"none"})
            if set(b)!={"expected_owner","expected_today","expected_zone","p_request_id","p_source","p_change"}:return self.reject("Invalid exact edit")
            if previous:
                if previous["payload"]!=b:return self.reject("Changed edit identity")
                return self.respond(previous["result"])
            identity={"zone":b["expected_zone"],"today":b["expected_today"],"source":b["p_source"],"change":b["p_change"]}
            if action=="cancel_reviewed_one_off_edit":
                result={**base,"outcome":"cancelled","review":identity}
            else:
                if b["expected_today"]!=current.isoformat() or b["expected_zone"]!=zone:return self.respond({**base,"outcome":"calendar_changed"})
                old=b["p_source"];change=b["p_change"]
                if not isinstance(old,dict) or source(old.get("id"))!=old:return self.respond({**base,"outcome":"changed"})
                tid,oid=old["task_id"],old["id"];task=a["tasks"][tid];occ=a["occurrences"][oid]
                result={**base,"task_id":tid,"occurrence_id":oid,"review":identity}
                if change=={"action":"archive"}:
                    del a["tasks"][tid];del a["occurrences"][oid];result["outcome"]="archived"
                else:
                    if not isinstance(change,dict) or set(change)!={"action","title","effort","important","minutes","day","clock"} or change["action"]!="edit" or not 1<=len(change["title"].strip())<=120 or type(change["effort"]) is not int or not 1<=change["effort"]<=5 or type(change["important"]) is not bool:return self.reject("Invalid edit fields")
                    if change["minutes"] is not None and (type(change["minutes"]) is not int or not 1<=change["minutes"]<=1440):return self.reject("Invalid length")
                    try:target=calendar_date.fromisoformat(change["day"])
                    except (ValueError,TypeError):return self.reject("Invalid edit date")
                    if not current<=target<=current+timedelta(days=365):return self.respond({**base,"outcome":"date_unavailable"})
                    clock=change["clock"];at=None
                    if clock is not None:
                        if zone!="UTC":return self.reject("Only UTC fixture supported")
                        try:parsed=datetime.strptime(clock,"%H:%M").time()
                        except (ValueError,TypeError):return self.reject("Invalid edit clock")
                        dt=datetime.combine(target,parsed,tzinfo=timezone.utc)
                        if dt<=now():return self.respond({**base,"outcome":"clock_unavailable"})
                        at=dt.isoformat()
                    task.update({"title":change["title"],"effort":change["effort"],"important":change["important"],"duration_min":change["minutes"],"schedule_time":clock,"offline_revision":str(uuid.uuid4())})
                    occ.update({"occurrence_date":target.isoformat(),"planned_clock":clock,"scheduled_at":at,"offline_revision":str(uuid.uuid4())})
                    result.update({"outcome":"saved","day":target.isoformat(),"clock":clock,"at":at})
            a["one_off_edit_receipts"][req_id]={"payload":b,"result":result}
            return self.respond(result)
        if action in {"reviewed_task_creation_status","cancel_reviewed_task_creation"}:
            owner=a["user"]["id"]
            if b.get("expected_owner")!=owner:return self.reject("Exact creation owner required",403)
            rid=b.get("p_request_id")
            try:
                if str(uuid.UUID(rid))!=rid:return self.reject("Invalid request identity")
            except (ValueError,TypeError,AttributeError):return self.reject("Invalid request identity")
            old=a["creation_receipts"].get(rid)
            if action=="reviewed_task_creation_status":
                return self.respond(old["result"] if old else {"owner_id":owner,"request_id":rid,"outcome":"none"})
            if set(b)!={"expected_owner","expected_zone","expected_today","p_request_id","p_review"}:return self.reject("Invalid cancellation")
            if old:
                if old["payload"]!=b:return self.reject("Changed request identity")
                return self.respond(old["result"])
            result={"owner_id":owner,"request_id":rid,"outcome":"cancelled","review":{"zone":b["expected_zone"],"today":b["expected_today"],"task":b["p_review"]}}
            a["creation_receipts"][rid]={"payload":b,"result":result}
            return self.respond(result)
        if action=="stop_reviewed_routine":
            owner=a["user"]["id"]
            if a["user"]["email"]!=AGENDA_USER or set(b)!={"expected_owner","expected_zone","expected_today","p_request_id","p_source"} or b["expected_owner"]!=owner:
                return self.reject("Exact fictional routine owner and stop scope required",403)
            source=b["p_source"]
            if not isinstance(source,dict) or set(source)!={"id","revision","start","title","effort","important","duration","clock","days"}:
                return self.reject("Invalid exact routine source")
            try:
                if any(str(uuid.UUID(v))!=v for v in (b["p_request_id"],source["id"],source["revision"])):raise ValueError()
            except (ValueError,TypeError,AttributeError):return self.reject("Invalid stop identity")
            request=b["p_request_id"]
            prior=a["routine_stop_receipts"].get(request)
            if prior:
                if prior["payload"]!=b:return self.reject("Changed stop identity")
                return self.respond(prior["result"])
            result={"owner_id":owner,"request_id":request,"task_id":source["id"],"revision":source["revision"],"zone":b["expected_zone"],"day":b["expected_today"]}
            current=now().astimezone(ZoneInfo(a["profile"]["timezone"])).date().isoformat()
            task=a["tasks"].get(source["id"])
            # The original fixed seeded series remains the default contract.
            # The dedicated X-stop journey can also use a routine actually
            # authored through the reviewed creation receipt in this same
            # fictional account. Never accept a row supplied by the test
            # client solely because its title happens to match.
            authored=os.environ.get("LIFEQUEST_QA_CHAT_ROUTINE_STOP")=="1" and any(
                entry.get("result",{}).get("outcome")=="saved" and entry["result"].get("task_id")==source["id"]
                and entry.get("payload",{}).get("p_review",{}).get("kind")=="routine"
                and "series" not in entry["payload"]["p_review"] for entry in a["creation_receipts"].values())
            if b["expected_zone"]!=a["profile"]["timezone"] or b["expected_today"]!=current:result["outcome"]="calendar_changed"
            elif not task or task.get("archived_at") or (task.get("title")!="Birch future routine" and not authored) or source!=routine_source(task):result["outcome"]="series_changed"
            else:
                task["archived_at"]=now().isoformat()
                pending=[oid for oid,row in a["occurrences"].items() if row["task_id"]==source["id"] and row["status"]=="pending" and row["occurrence_date"] not in a["closures"]]
                for oid in pending:del a["occurrences"][oid]
                result.update(outcome="stopped",pending_removed=len(pending))
            a["routine_stop_receipts"][request]={"payload":copy.deepcopy(b),"result":result}
            return self.respond(result)
        if action=="review_routine_edit_projection":
            owner=a["user"]["id"];today=now().date();review=b.get("p_review")
            if set(b)!={"expected_owner","expected_zone","expected_today","p_review"} or b.get("expected_owner")!=owner:return self.reject("Exact series owner required",403)
            if b["expected_zone"]!="UTC" or b["expected_today"]!=today.isoformat():return self.respond({"outcome":"calendar_changed"})
            try:projection=routine_projection(a,review,today)
            except (TypeError,ValueError,KeyError):return self.reject("Invalid routine review")
            if projection is None:return self.respond({"outcome":"series_changed"})
            rows,token=projection
            return self.respond({"outcome":"review","owner_id":owner,"day":today.isoformat(),"zone":"UTC","task_id":review["series"]["id"],"revision":review["series"]["revision"],"proposal":{k:v for k,v in review.items() if k not in ("projection_token","conflict_policy")},"rows":rows,"token":token})
        if action=="check_learning_task_day":
            owner=a["user"]["id"];zone=a["profile"]["timezone"];today=now().astimezone(ZoneInfo(zone)).date()
            if set(b)!={"expected_owner","expected_zone","expected_today","target_day","p_title"} or b.get("expected_owner")!=owner:return self.reject("Exact learning owner required",403)
            if b["expected_zone"]!=zone or b["expected_today"]!=today.isoformat() or not isinstance(b["p_title"],str) or not 1<=len(b["p_title"].strip())<=120:return self.reject("Exact learning scope required")
            try:target=calendar_date.fromisoformat(b["target_day"])
            except (ValueError,TypeError):return self.reject("Invalid learning day")
            if not today<=target<=today+timedelta(days=365) or target.isoformat() in a["closures"]:return self.reject("Learning calendar changed")
            return self.respond({"owner_id":owner,"today":today.isoformat(),"zone":zone,"day":target.isoformat(),"title":b["p_title"],**learning_day_counts(a,target,b["p_title"])})
        if action in ("save_reviewed_task_creation","save_reviewed_learning_task_creation"):
            learning=action=="save_reviewed_learning_task_creation"
            if set(b)!={"expected_owner","expected_zone","expected_today","p_request_id","p_review"} or b["expected_owner"]!=a["user"]["id"]:
                return self.reject("Exact creation owner and request required",403)
            request_id=b["p_request_id"]
            try:
                if str(uuid.UUID(request_id))!=request_id:return self.reject("Invalid request identity")
            except (ValueError,TypeError,AttributeError):return self.reject("Invalid request identity")
            previous=a["creation_receipts"].get(request_id)
            if previous:
                if previous["payload"]!=b:return self.reject("Changed request identity")
                return self.respond(previous["result"])
            date=now().astimezone(ZoneInfo(a["profile"]["timezone"])).date().isoformat()
            outcome=lambda label: {"owner_id":a["user"]["id"],"request_id":request_id,"outcome":label}
            if b["expected_today"]!=date or b["expected_zone"]!=a["profile"]["timezone"]:
                return self.respond(outcome("calendar_changed"))
            row=b["p_review"]
            if not isinstance(row,dict) or learning and (row.get("distinct_title") is not True or row.get("kind")!="one_off") or not learning and "distinct_title" in row:return self.reject("Exact learning lane required")
            if isinstance(row,dict) and "series" in row:
                try:projection=routine_projection(a,row,calendar_date.fromisoformat(date))
                except (TypeError,ValueError,KeyError):return self.reject("Invalid routine review")
                if row.get("conflict_policy") not in ("check","allow") or not isinstance(row.get("projection_token"),str):return self.reject("Missing exact projection")
                result={**outcome("series_changed"),"review":{"zone":b["expected_zone"],"today":date,"task":row}}
                if projection is not None and row["projection_token"]==projection[1]:
                    rows,_=projection;conflict=None
                    if row["conflict_policy"]=="check":
                        for candidate in rows:
                            starts=datetime.fromisoformat(candidate["at"]);ends=starts+timedelta(minutes=row["duration"] or 1)
                            for o in a["occurrences"].values():
                                if o["status"]!="pending" or not o["scheduled_at"] or o["task_id"]==row["series"]["id"]:continue
                                old=datetime.fromisoformat(o["scheduled_at"]);minutes=a["tasks"][o["task_id"]]["duration_min"]
                                if old<ends and old+timedelta(minutes=minutes or 1)>starts:conflict=candidate["day"];break
                            if conflict:break
                    if conflict:result.update(outcome="conflict",conflict_day=conflict)
                    else:
                        tid=row["series"]["id"]
                        a["tasks"][tid].update(title=row["title"],effort=row["effort"],important=row["important"],duration_min=row["duration"],recurrence={"days":row["days"]},schedule_time=row["clock"]+":00" if row["clock"] else None,offline_revision=str(uuid.uuid4()))
                        result.update(outcome="saved",task_id=tid,occurrence_id=None)
                a["creation_receipts"][request_id]={"payload":b,"result":result}
                return self.respond(result)
            if (not isinstance(row,dict) or set(row)-{"target_day","conflict_policy","distinct_title"}!={"title","kind","effort","important","duration","clock","days"}
                or row["kind"] not in ("one_off","routine") or row["kind"]=="one_off" and row["days"] is not None
                or not isinstance(row["title"],str) or not 1<=len(row["title"].strip())<=120
                or type(row["effort"]) is not int or not 1<=row["effort"]<=5 or type(row["important"]) is not bool
                or row["duration"] is not None and (type(row["duration"]) is not int or not 1<=row["duration"]<=1440)):
                return self.reject("Invalid fixture task")
            try:
                target=calendar_date.fromisoformat(row.get("target_day",date))
                if target.isoformat()!=row.get("target_day",date):return self.reject("Invalid date spelling")
            except (ValueError,TypeError):return self.reject("Invalid date")
            current=calendar_date.fromisoformat(date)
            if not current<=target<=current+timedelta(days=365):return self.respond(outcome("date_unavailable"))
            if row["kind"]=="routine":
                days=row["days"]
                if (not isinstance(days,list) or not 1<=len(days)<=7 or any(type(d) is not int or not 1<=d<=7 for d in days) or len(set(days))!=len(days)):
                    return self.reject("Invalid fixture routine weekdays")
                # This credential fixture models untimed creation and its
                # real start date; timed series retain the canonical SQL
                # and synthetic browser tests, not an invented overlap result.
                if row["clock"] is not None:return self.reject("Timed new routine not modeled by this fixture")
                tid=str(uuid.uuid4())
                a["tasks"][tid]={"id":tid,"title":row["title"].strip(),"kind":"routine","effort":row["effort"],"important":row["important"],
                    "duration_min":row["duration"],"schedule_time":None,"recurrence":{"days":days},"routine_start_date":target.isoformat(),"offline_revision":str(uuid.uuid4())}
                result={**outcome("saved"),"task_id":tid,"occurrence_id":None,"review":{"zone":b["expected_zone"],"today":date,"task":row}}
                a["creation_receipts"][request_id]={"payload":copy.deepcopy(b),"result":result}
                return self.respond(result)
            if learning and target.isoformat() in a["closures"]:return self.respond(outcome("day_closed"))
            if learning and learning_day_counts(a,target,row["title"])["outcome"]=="duplicate":
                result={**outcome("duplicate"),"review":{"zone":b["expected_zone"],"today":date,"task":row}}
                a["creation_receipts"][request_id]={"payload":copy.deepcopy(b),"result":result}
                return self.respond(result)
            scheduled=None
            if row["clock"] is not None:
                if a["profile"]["timezone"]!="UTC":return self.reject("Only UTC clock fixture supported")
                try:
                    parsed=datetime.strptime(row["clock"],"%H:%M").time()
                    if parsed.strftime("%H:%M")!=row["clock"]:return self.reject("Invalid clock")
                    scheduled=datetime.combine(target,parsed,tzinfo=timezone.utc)
                except (ValueError,TypeError):return self.reject("Invalid clock")
                if scheduled<=now():return self.respond(outcome("clock_unavailable"))
                if row.get("conflict_policy")=="check":
                    end=scheduled+timedelta(minutes=row["duration"] or 1)
                    for other in a["occurrences"].values():
                        old_at=other.get("scheduled_at")
                        if other["status"]!="pending" or not old_at:continue
                        old_task=a["tasks"].get(other["task_id"])
                        old_start=datetime.fromisoformat(old_at)
                        if old_start<end and (old_task["duration_min"] is None or old_start+timedelta(minutes=old_task["duration_min"])>scheduled):
                            result={**outcome("conflict"),"review":{"zone":b["expected_zone"],"today":b["expected_today"],"task":row}}
                            a["creation_receipts"][request_id]={"payload":b,"result":result}
                            return self.respond(result)
            tid=add_task(a,row["title"],target.isoformat(),row["effort"],row["important"],row["duration"])
            oid=next(o["id"] for o in a["occurrences"].values() if o["task_id"]==tid)
            if a["user"]["email"]==QUICK_USER and not scheduled:a["tasks"][tid]["quick_mark_created_at"]=now().isoformat()
            if scheduled:
                a["tasks"][tid]["schedule_time"]=row["clock"]
                a["occurrences"][oid].update({"scheduled_at":scheduled.isoformat(),"planned_clock":row["clock"],"offline_revision":str(uuid.uuid4())})
            result={**outcome("saved"),"task_id":tid,"occurrence_id":oid,"review":{"zone":b["expected_zone"],"today":b["expected_today"],"task":row}}
            a["creation_receipts"][request_id]={"payload":b,"result":result}
            return self.respond(result)
        if action == "create_reviewed_task":
            date = now().date().isoformat()
            if (b.get("p_expected_day") != date or b.get("p_expected_timezone") != "UTC" or
                b.get("p_kind") != "one_off" or b.get("p_occurrence_date") != date or
                b.get("p_schedule_time") is not None or not b.get("p_title")):
                return self.reject("Task differs from UTC unscheduled fixture review")
            return self.respond({"task_id": add_task(a, b["p_title"], date, b["p_effort"],
                                                       b["p_important"], b["p_duration_min"])})
        if action == "reviewed_focus_reward_recovery":
            if set(b)!={"expected_owner"} or b["expected_owner"]!=a["user"]["id"]:
                return self.reject("Exact focus recovery owner required",403)
            sessions=sorted(a["focus_sessions"].values(),key=lambda row:(row["starts"],row["id"]),reverse=True)
            def read_row(r):
                return {"id":r["id"],"duration_minutes":r["minutes"],"starts_at":r["starts"].isoformat(),
                        "confirmed_at":r["confirmed"].isoformat() if r["confirmed"] else None,
                        "closed_at":r["closed"].isoformat() if r.get("closed") else None,
                        "status":r["status"],"xp_awarded":r["xp"],"coins_awarded":r["coins"]} if r else None
            return self.respond({"owner_id":a["user"]["id"],"active":read_row(next((r for r in sessions if r["status"]=="active"),None)),
                                 "latest":read_row(sessions[0] if sessions else None)})
        if action == "reviewed_focus_reward_history":
            if set(b)!={"expected_owner","p_limit"} or b["expected_owner"]!=a["user"]["id"]:
                return self.reject("Exact focus history owner required",403)
            if type(b["p_limit"]) is not int or not 1<=b["p_limit"]<=20:
                return self.reject("Invalid focus history limit")
            sessions=sorted(a["focus_sessions"].values(),key=lambda row:(row["starts"],row["id"]),reverse=True)
            rows=[{"id":r["id"],"duration_minutes":r["minutes"],"starts_at":r["starts"].isoformat(),
                   "confirmed_at":r["confirmed"].isoformat() if r["confirmed"] else None,"closed_at":r["closed"].isoformat() if r.get("closed") else None,
                   "status":r["status"],"xp_awarded":r["xp"],"coins_awarded":r["coins"]} for r in sessions[:b["p_limit"]]]
            return self.respond({"owner_id":a["user"]["id"],"has_more":len(sessions)>b["p_limit"],"rows":rows})
        if action == "reviewed_focus_reward_archive":
            if set(b)!={"expected_owner"} or b["expected_owner"]!=a["user"]["id"]:
                return self.reject("Exact focus archive owner required",403)
            sessions=sorted(a["focus_sessions"].values(),key=lambda row:(row["starts"],row["id"]),reverse=True)
            if len(sessions)>5000: return self.reject("focus_archive_too_large",400)
            rows=[{"id":r["id"],"duration_minutes":r["minutes"],"starts_at":r["starts"].isoformat(),
                   "confirmed_at":r["confirmed"].isoformat() if r["confirmed"] else None,
                   "closed_at":r["closed"].isoformat() if r.get("closed") else None,
                   "status":r["status"],"xp_awarded":r["xp"],"coins_awarded":r["coins"]} for r in sessions]
            return self.respond({"owner_id":a["user"]["id"],"rows":rows})
        if action == "reviewed_focus_reward_action":
            if set(b)!={"expected_owner","p_action","p_session_id","p_minutes"} or b.get("expected_owner")!=a["user"]["id"]:
                return self.reject("Exact focus owner and request required",403)
            act,sid,minutes=b["p_action"],b["p_session_id"],b["p_minutes"]
            if act not in {"view","start","confirm","claim","cancel"} or (act!="view" and sid is None):
                return self.reject("Invalid focus action")
            try:
                if sid is not None and str(uuid.UUID(sid))!=sid: return self.reject("Invalid focus identity")
            except (ValueError,TypeError,AttributeError): return self.reject("Invalid focus identity")
            if act=="start" and minutes not in (15,25,45): return self.reject("Invalid focus duration")
            if act!="start" and minutes is not None: return self.reject("Unexpected duration")
            n=now()+timedelta(seconds=a["focus_offset"])
            sessions=a["focus_sessions"]
            for row in sessions.values():
                if row["status"]=="active" and (n>=row["ends"]+timedelta(minutes=30) or (row["confirmed"] is None and n>=row["ends"])):
                    row["status"]="expired";row["closed"]=n
            active=next((row for row in sessions.values() if row["status"]=="active"),None)
            row=sessions.get(sid) if sid else active
            outcome=row["status"] if row else "none"
            if act=="start":
                if row and row["minutes"]!=minutes:return self.reject("Focus identity has another duration",409)
                if not row and active: row=active;outcome="active_exists"
                if not row:
                    row={"id":sid,"minutes":minutes,"status":"active","starts":n,"closed":None,"half":n+timedelta(minutes=minutes/2),"ends":n+timedelta(minutes=minutes),"confirmed":None,"xp":0,"coins":0}
                    sessions[sid]=row;outcome="active"
            elif row and row["status"]=="active":
                if act=="confirm":
                    if n<row["half"]:outcome="too_early"
                    else:row["confirmed"]=row["confirmed"] or n;outcome="confirmed"
                elif act=="claim":
                    if row["confirmed"] is None:outcome="needs_confirmation"
                    elif n<row["ends"]:outcome="too_early"
                    else:
                        row["status"]="claimed";row["closed"]=n;outcome="claimed";row["xp"]=row["minutes"];row["coins"]=row["minutes"]//15
                        a["state"]["xp_total"]+=row["xp"];a["state"]["coins"]+=row["coins"]
                elif act=="cancel":row["status"]="cancelled";row["closed"]=n;outcome="cancelled"
            result={"owner_id":a["user"]["id"],"outcome":outcome,"id":row["id"] if row else None}
            if row:result.update(duration_minutes=row["minutes"],server_now=n.isoformat(),confirm_at=row["half"].isoformat(),ends_at=row["ends"].isoformat(),
               confirmed_at=row["confirmed"].isoformat() if row["confirmed"] else None,xp_awarded=row["xp"],coins_awarded=row["coins"])
            return self.respond(result)
        if action in {"complete_occurrence", "uncomplete_occurrence"}:
            item = a["occurrences"].get(b.get("p_occurrence_id"))
            event = b.get("p_client_event_id")
            if not item or not event:
                return self.reject("Unknown owner occurrence or receipt", 403)
            if a["user"]["email"]==LATE_USER:
                if set(b)!={"p_occurrence_id","p_client_event_id"}:return self.reject("Exact late occurrence action required")
                try:uuid.UUID(event)
                except (ValueError,TypeError,AttributeError):return self.reject("Invalid late action receipt")
                if item["occurrence_date"]!=now().astimezone(ZoneInfo(a["profile"]["timezone"])).date().isoformat():
                    return self.reject("Late fixture calendar changed",409)
            if a["user"]["email"] in COMPLETION_USERS:
                if set(b)!={"p_occurrence_id","p_client_event_id"}:return self.reject("Exact timed occurrence action required")
                try:uuid.UUID(event)
                except (ValueError,TypeError,AttributeError):return self.reject("Invalid timed action receipt")
                if item["occurrence_date"]!=now().astimezone(ZoneInfo(a["profile"]["timezone"])).date().isoformat():return self.reject("Timed fixture calendar changed",409)
                action_key=(action,item["id"])
                if event in a["timed_requests"] and a["timed_requests"][event]!=action_key:return self.reject("Timed action receipt reused",409)
                a["timed_requests"][event]=action_key
            if event not in a["complete"]:
                a["complete"].add(event)
                new = "done" if action == "complete_occurrence" else "pending"
                if new != item["status"]:
                    item.update(status=new, xp_awarded=0, coins_awarded=0, offline_revision=str(uuid.uuid4()))
                    if a["user"]["email"] in COMPLETION_USERS:
                        if new=="done":
                            marked=now().isoformat();item["completed_at"]=marked
                            a["timed_receipts"][item["id"]]={"event_id":event,"at":marked,"timing":timed_receipt_snapshot(a,item)}
                            if a["user"]["email"] in (QUICK_USER,RETURN_USER):
                                a["timed_receipts"][item["id"]]["recheck"]=item["id"] in a["quick_seen"]
                                a["quick_seen"].add(item["id"])
                            print("Timed fictional occurrence: completed with exact receipt",flush=True)
                        else:
                            item["completed_at"]=None
                            a["timed_receipts"].pop(item["id"],None)
                    if a["user"]["email"]==LATE_USER:
                        if new=="done":
                            marked=now().isoformat();item["completed_at"]=marked
                            a["late_receipts"][item["id"]]={"event_id":event,"at":marked}
                            print("D6 fictional occurrence: completed with exact receipt",flush=True)
                        else:
                            item["completed_at"]=None
                            a["late_receipts"].pop(item["id"],None)

            return self.respond({})
        return self.reject("Unimplemented fixture RPC: " + action, 404)


if __name__ == "__main__":
    print(f"Fictional signed-in fixture ready on loopback:{PORT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
