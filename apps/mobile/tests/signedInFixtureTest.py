"""Check the fictional loopback contract itself rejects unintended operations."""
from zoneinfo import ZoneInfo
import json
import base64
import os
from unittest.mock import patch
from http.server import ThreadingHTTPServer
import threading
import unittest
import uuid
from urllib.request import Request, urlopen
from urllib.error import HTTPError

import signedInFixture as fixture


class FixtureContract(unittest.TestCase):
    def setUp(self):
        fixture.ACCOUNTS.clear()
        fixture.ACCOUNTS[fixture.EXISTING] = fixture.account(fixture.EXISTING, "Returning River")
        fixture.TOKENS.clear()
        fixture.REVOKED.clear()
        fixture.LOCAL_CONVERSATION_POSTS=0
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), fixture.Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def call(self, path, token=None, data=None, method=None, key=fixture.KEY, control=None):
        headers = {"apikey": key, "Content-Type": "application/json"}
        if control is not None:
            headers["X-LifeQuest-QA-Control"] = control
        if token:
            headers["Authorization"] = "Bearer " + token
        body = json.dumps(data).encode() if data is not None else None
        request = Request(f"http://127.0.0.1:{self.server.server_port}{path}", body, headers, method=method)
        try:
            with urlopen(request, timeout=4) as result:
                return result.status, json.load(result)
        except HTTPError as err:
            return err.code, json.load(err)

    def login(self, email):
        status, result = self.call("/auth/v1/token?grant_type=password",
                                   data={"email": email, "password": fixture.PASSWORD})
        self.assertEqual(status, 200)
        return result["access_token"], result["user"]["id"]

    def test_reminder_record_fixture_keeps_real_duplicate_and_routine_occurrences(self):
        with patch.dict(os.environ,{"LIFEQUEST_QA_REMINDER_RECORDS":"1"}):
            a=fixture.agenda_account()
            fixture.ACCOUNTS[fixture.AGENDA_USER]=a
            token,owner=self.login(fixture.AGENDA_USER)
            duplicate=[t for t in a["tasks"].values() if t["title"]=="Birch reminder duplicate"]
            self.assertEqual(len(duplicate),2)
            self.assertNotEqual(duplicate[0]["id"],duplicate[1]["id"])
            self.assertEqual(sorted(t["duration_min"] for t in duplicate),[15,40])
            r=next(t for t in a["tasks"].values() if t["title"]=="Birch routine reminder")
            self.assertEqual(r["kind"],"routine")
            records=[o for o in a["occurrences"].values() if o["task_id"] in [t["id"] for t in duplicate]+[r["id"]]]
            self.assertEqual(len(records),3)
            self.assertEqual(sorted(o["planned_clock"] for o in records),["11:00","12:30","14:00"])
            self.assertEqual(len({o["id"] for o in records}),3)
            sample=records[0]
            status,rows=self.call("/rest/v1/task_occurrences?select=id,user_id,task_id,occurrence_date,status,scheduled_at,planned_clock,clock_override&user_id=eq."+owner+"&id=in.("+sample["id"]+")",token)
            self.assertEqual(status,200)
            self.assertEqual(len(rows),1)
            self.assertEqual(rows[0]["id"],sample["id"])
            self.assertEqual(rows[0]["user_id"],owner)
        with patch.dict(os.environ,{"LIFEQUEST_QA_REMINDER_RECORDS":"0"}):
            self.assertFalse(any(t["title"]=="Birch reminder duplicate" for t in fixture.agenda_account()["tasks"].values()))

    def test_counted_account_archive_uses_exact_remaining_rows_and_owner(self):
        with patch.dict(os.environ,{"LIFEQUEST_QA_ACCOUNT_ARCHIVE":"1"}):
            token,owner=self.login(fixture.EXISTING)
            fixture.ACCOUNTS[fixture.PRAYER_USER]=fixture.prayer_account()
            other,other_owner=self.login(fixture.PRAYER_USER)
            def read(token,owner,table="events",cursor=None):
                path="/rest/v1/"+table+"?select=*&user_id=eq."+owner+"&order=id.asc&limit=200"
                if cursor:path+="&id=gt."+cursor
                request=Request(f"http://127.0.0.1:{self.server.server_port}"+path,headers={"apikey":fixture.KEY,"Authorization":"Bearer "+token,"Prefer":"count=exact"})
                with urlopen(request,timeout=4) as response:
                    return response.headers["Content-Range"],json.load(response)
            first,rows=read(token,owner)
            self.assertEqual((first,len(rows)),("0-199/205",200))
            last,tail=read(token,owner,cursor=rows[-1]["id"])
            self.assertEqual((last,len(tail)),("0-4/5",5))
            self.assertEqual(len({r["id"] for r in rows+tail}),205)
            self.assertTrue(all(r["user_id"]==owner for r in rows+tail))
            self.assertEqual(read(token,owner,"nag_log"),("*/0",[]))
            header,other_rows=read(other,other_owner)
            self.assertEqual((header,len(other_rows)),("0-0/1",1))
            self.assertEqual(other_rows[0]["user_id"],other_owner)
            with self.assertRaises(HTTPError) as denied:read(token,other_owner)
            self.assertEqual(denied.exception.code,403)

    def test_native_wardrobe_view_counts_real_claim_not_cancelled_peer(self):
        with patch.dict(os.environ,{"LIFEQUEST_NATIVE_QA_PHASE":"domain-outcomes"}):
            token,owner=self.login(fixture.EXISTING)
            path="/rest/v1/rpc/reviewed_focus_reward_action"
            def focus(act,sid=None,minutes=None):
                status,result=self.call(path,token,{"expected_owner":owner,"p_action":act,"p_session_id":sid,"p_minutes":minutes})
                self.assertEqual(status,200);return result
            def advance(seconds):
                self.assertEqual(self.call("/qa/advance-focus",data={"email":fixture.EXISTING,"seconds":seconds},control="local-fixture-clock")[0],200)
            first=str(uuid.uuid4())
            self.assertEqual(focus("start",first,15)["outcome"],"active")
            advance(480);self.assertEqual(focus("confirm",first)["outcome"],"confirmed")
            advance(430);self.assertEqual(focus("claim",first)["outcome"],"claimed")
            peer=str(uuid.uuid4());self.assertEqual(focus("start",peer,25)["outcome"],"active")
            self.assertEqual(focus("cancel",peer)["outcome"],"cancelled")
            rewards="/rest/v1/rpc/x_rewards_action"
            a=fixture.ACCOUNTS[fixture.EXISTING];before=dict(a["state"])
            self.assertNotIn("wardrobe_fixture",a)
            self.assertEqual(self.call(rewards,token,{"expected_owner":"foreign","p_action":"view","p_item":None})[0],403)
            self.assertNotIn("wardrobe_fixture",a)
            code,result=self.call(rewards,token,{"expected_owner":owner,"p_action":"view","p_item":None})
            self.assertEqual(code,200)
            self.assertEqual((result["earning_model"],result["focus_sessions"],result["first_steps_ready"],result["outfit_owned"],result["coins"]),("focus",1,False,["starter_coat"],1))
            self.assertEqual(a["state"],before)
            code,denied=self.call(rewards,token,{"expected_owner":owner,"p_action":"equip","p_item":"blue_hour_cardigan"})
            self.assertEqual((code,denied["outcome"],denied["equipped_outfit"]),(200,"not_owned","starter_coat"))
            self.assertEqual(a["state"],before)

    def test_exact_routine_correction_newest_read_is_owner_and_occurrence_scoped(self):
        with patch.dict(os.environ,{"LIFEQUEST_QA_ROUTINE_HISTORY":"1","LIFEQUEST_QA_ROUTINE_RECORD":"1"}):
            token,owner=self.login(fixture.AGENDA_USER)
            other,other_owner=self.login(fixture.EXISTING)
            a=fixture.ACCOUNTS[fixture.AGENDA_USER]
            receipts=a["routine_record_corrections"]
            self.assertEqual(len(receipts),2)
            expected=receipts[-1];oid=expected["occurrence_id"]
            before=json.dumps({"state":a["state"],"occurrences":a["occurrences"],"receipts":receipts},sort_keys=True)
            path="/rest/v1/task_history_corrections?select=user_id,occurrence_id,task_id,source_day,original_status,reported_status,revision&user_id=eq."+owner+"&occurrence_id=eq."+oid+"&order=revision.desc&limit=1"
            self.assertEqual(self.call(path,token),(200,[expected]))
            self.assertEqual(self.call(path,other)[0],403)
            self.assertEqual(self.call(path.replace(owner,other_owner),other),(200,[]))
            self.assertEqual(self.call(path.replace("revision.desc","revision.asc"),token)[0],400)
            self.assertEqual(self.call(path.replace(oid,"missing"),token)[0],400)
            self.assertEqual(self.call(path.replace(oid,str(uuid.uuid4())),token),(200,[]))
            self.assertEqual(json.dumps({"state":a["state"],"occurrences":a["occurrences"],"receipts":receipts},sort_keys=True),before)

    def test_stopped_routine_history_reads_only_owned_and_bounded_rows(self):
        with patch.dict(os.environ,{"LIFEQUEST_QA_ROUTINE_HISTORY":"1","LIFEQUEST_QA_ROUTINE_RECORD":"1","LIFEQUEST_QA_STOPPED_ROUTINE_HISTORY":"1"}):
            token,owner=self.login(fixture.AGENDA_USER)
            foreign,other=self.login(fixture.EXISTING)
            a=fixture.ACCOUNTS[fixture.AGENDA_USER]
            before=json.dumps(a["state"],sort_keys=True)
            list_path="/rest/v1/tasks?select=id,user_id,title,kind,effort,important,schedule_time,duration_min,recurrence,routine_start_date,offline_revision,archived_at&user_id=eq."+owner+"&kind=eq.routine&archived_at=not.is.null&limit=501"
            status,rows=self.call(list_path,token)
            self.assertEqual(status,200);self.assertEqual(len(rows),5)
            self.assertTrue(all(r["archived_at"] and r["user_id"]==owner for r in rows))
            self.assertEqual(self.call(list_path,foreign)[0],403)
            self.assertEqual(self.call(list_path.replace(owner,other),foreign),(200,[]))
            selected=next(r for r in rows if r["duration_min"]==55)
            today=fixture.now().date().isoformat()
            start=(fixture.now().date()-fixture.timedelta(days=6)).isoformat()
            path="/rest/v1/task_history_corrections?select=user_id,occurrence_id,task_id,source_day,original_status,reported_status,revision&user_id=eq."+owner+"&task_id=eq."+selected["id"]+"&source_day=gte."+start+"&source_day=lte."+today+"&order=revision.desc&limit=501"
            status,corrections=self.call(path,token)
            self.assertEqual(status,200);self.assertEqual([r["revision"] for r in corrections],[2,1])
            self.assertEqual(self.call(path,foreign)[0],403)
            self.assertEqual(self.call(path.replace("limit=501","limit=1"),token)[0],400)
            self.assertEqual(json.dumps(a["state"],sort_keys=True),before)

    def test_dense_proof_library_keeps_exact_reference_and_no_rewards(self):
        with patch.dict(os.environ,{"LIFEQUEST_QA_PROOF_LIBRARY":"1"}):
            token,owner=self.login(fixture.AGENDA_USER)
            foreign,other=self.login(fixture.EXISTING)
            a=fixture.ACCOUNTS[fixture.AGENDA_USER]
            before=dict(a["state"])
            rpc="/rest/v1/rpc/"
            self.assertEqual(self.call(rpc+"lifequest_achievement_backups",foreign,{"expected_owner":owner})[0],403)
            status,listing=self.call(rpc+"lifequest_achievement_backups",token,{"expected_owner":owner})
            self.assertEqual(status,200);self.assertEqual(len(listing["rows"]),18)
            last=listing["rows"][-1];self.assertEqual(last["id"],"account-proof-18")
            self.assertNotIn("note",last);self.assertNotIn("photo",last)
            read={"expected_owner":owner,"selected_id":last["id"],"selected_token":last["token"]}
            self.assertEqual(self.call(rpc+"lifequest_read_achievement_backup",foreign,read)[0],403)
            self.assertEqual(self.call(rpc+"lifequest_read_achievement_backup",token,{**read,"selected_token":str(uuid.uuid4())})[0],409)
            self.assertEqual(self.call(rpc+"lifequest_read_achievement_backup",token,read)[1]["card"]["note"],"Exact account note 18")
            promise=next(p for p in a["promises"].values() if p["text"]=="Dense account proof")
            body={"expected_owner":owner,"expected_zone":"UTC","expected_day":fixture.now().date().isoformat(),"expected_promise":promise["id"],"request_id":str(uuid.uuid4()),"p_source":"backup","p_card_id":last["id"],"p_card_created_at":last["created_at"],"p_backup_token":last["token"]}
            self.assertEqual(self.call(rpc+"complete_proof_promise",foreign,body)[0],403)
            self.assertEqual(self.call(rpc+"complete_proof_promise",token,{**body,"p_backup_token":str(uuid.uuid4())})[0],409)
            self.assertEqual(len(a["proof_links"]),0)
            status,receipt=self.call(rpc+"complete_proof_promise",token,body);self.assertEqual(status,200)
            self.assertEqual(receipt["card_id"],last["id"]);self.assertFalse(receipt["replayed"])
            self.assertTrue(self.call(rpc+"complete_proof_promise",token,body)[1]["replayed"])
            self.assertEqual(self.call(rpc+"complete_proof_promise",token,{**body,"p_card_id":"account-proof-17"})[0],409)
            self.assertEqual(len(a["proof_links"]),1);self.assertEqual(a["state"],before)
            self.assertEqual(a["progress_results"][0]["trust_delta"],0)

    def test_wallet_history_keyset_is_exact_owner_ordered_and_bounded(self):
        from urllib.parse import urlencode
        with patch.dict(os.environ,{"LIFEQUEST_QA_WALLET_HISTORY":"1"}):
            fixture.ACCOUNTS[fixture.AGENDA_USER]=fixture.agenda_account()
            token,owner=self.login(fixture.AGENDA_USER)
            peer,other=self.login(fixture.EXISTING)
            base={"user_id":"eq."+owner,"select":"id,user_id,delta,reason,created_at","order":"created_at.desc,id.desc","limit":"11"}
            path=lambda params:"/rest/v1/coin_ledger?"+urlencode(params)
            rows=[];query=dict(base)
            for start in range(0,47,10):
                status,page=self.call(path(query),token,method="GET")
                self.assertEqual(status,200)
                self.assertEqual(len(page),min(11,47-start))
                self.assertTrue(all(r["user_id"]==owner for r in page))
                rows.extend(page[:10])
                last=page[min(9,len(page)-1)];ts=last["created_at"]
                query={**base,"or":f"(created_at.lt.{ts},and(created_at.eq.{ts},id.lt.{last['id']}))"}
            self.assertEqual(rows,fixture.ACCOUNTS[fixture.AGENDA_USER]["player_ledger"])
            self.assertEqual(len({r["id"] for r in rows}),47)
            ts=rows[0]["created_at"]
            anchored={**base,"or":f"(created_at.lt.{ts},and(created_at.eq.{ts},id.lte.{rows[0]['id']}))"}
            self.assertEqual(self.call(path(anchored),token,method="GET"),(200,rows[:11]))
            self.assertEqual(self.call(path(base),peer,method="GET")[0],403)
            self.assertEqual(self.call(path({**base,"offset":"10"}),token,method="GET")[0],400)
            self.assertEqual(self.call(path({**base,"or":"(id.lt.evil)"}),token,method="GET")[0],400)
            self.assertEqual(self.call(path({**base,"user_id":"eq."+other}),peer,method="GET")[1][0]["delta"],7)
        with patch.dict(os.environ,{"LIFEQUEST_QA_WALLET_HISTORY":"0","LIFEQUEST_QA_PLAYER_PROGRESS":"0","LIFEQUEST_QA_NATIVE_WALLET_HISTORY":"1"}):
            native=fixture.agenda_account()
            self.assertEqual(native["state"]["coins"],0)
            self.assertEqual(len(native["player_ledger"]),47)

    def test_progression_transport_fault_is_scoped_and_does_not_mutate_values(self):
        fixture.ACCOUNTS[fixture.AGENDA_USER]=fixture.account(fixture.AGENDA_USER,"Agenda Birch")
        token,owner=self.login(fixture.EXISTING)
        other,other_owner=self.login(fixture.AGENDA_USER)
        endpoint="/qa/progression-read-fault"
        path="/rest/v1/user_state?user_id=eq."+owner
        state=self.call(path,token,method="GET")[1]
        args={"email":fixture.EXISTING,"enabled":True}
        self.assertEqual(self.call(endpoint,data=args)[0],403)
        self.assertEqual(self.call(endpoint,data={"email":fixture.AGENDA_USER,"enabled":True},control="local-fixture-clock")[0],403)
        self.assertEqual(self.call(endpoint,data=args,control="local-fixture-clock"),(200,{"enabled":True}))
        self.assertEqual(self.call(path,token,method="GET")[0],503)
        self.assertEqual(self.call("/rest/v1/user_state?user_id=eq."+other_owner,other,method="GET")[0],200)
        self.assertEqual(fixture.ACCOUNTS[fixture.EXISTING]["state"],state)
        self.assertEqual(self.call(endpoint,data={**args,"enabled":False},control="local-fixture-clock"),(200,{"enabled":False}))
        self.assertEqual(self.call(path,token,method="GET"),(200,state))

    def test_disposable_account_deletion_exact_receipt_and_session_isolation(self):
        status,registered=self.call("/auth/v1/signup",data={"email":fixture.FRESH,"password":fixture.PASSWORD})
        self.assertEqual(status,200)
        token,owner=registered["access_token"],registered["user"]["id"]
        other,other_owner=self.login(fixture.EXISTING)
        second,_=self.login(fixture.FRESH)
        endpoint="/functions/v1/delete-account"
        args={"expected_owner":owner,"confirmation":"DELETE","password":fixture.PASSWORD}
        fixture.ACCOUNTS[fixture.FRESH]["folder_peer"]={"fictional_pending":"ciphertext"}
        self.assertEqual(self.call(endpoint,other,args)[0],403)
        self.assertEqual(self.call(endpoint,token,{**args,"confirmation":"delete"})[0],403)
        self.assertEqual(self.call(endpoint,token,{**args,"password":"incorrect"})[0],403)
        self.assertEqual(self.call(endpoint,other,{**args,"expected_owner":other_owner})[0],403)
        self.assertEqual(fixture.ACCOUNTS[fixture.FRESH]["folder_peer"],{"fictional_pending":"ciphertext"})
        self.assertEqual(self.call(endpoint,token,args),(200,{"deleted":True,"deleted_owner":owner}))
        self.assertNotIn(fixture.FRESH,fixture.ACCOUNTS)
        self.assertEqual(self.call("/auth/v1/user",second)[0],401)
        self.assertEqual(self.call("/auth/v1/user",token)[0],401)
        self.assertEqual(self.call(endpoint,token,args)[0],401)
        self.assertEqual(self.call("/auth/v1/token?grant_type=password",data={"email":fixture.FRESH,"password":fixture.PASSWORD})[0],400)
        self.assertEqual(self.call("/auth/v1/user",other)[1]["id"],other_owner)
        # New signup identity is never allowed to revive an old token.
        status,new=self.call("/auth/v1/signup",data={"email":fixture.FRESH,"password":fixture.PASSWORD})
        self.assertEqual(status,200)
        self.assertNotEqual(new["user"]["id"],owner)
        self.assertEqual(self.call("/auth/v1/user",token)[0],401)

    def test_encrypted_folder_handoff_owner_expiry_and_one_time_claim(self):
        fixture.ACCOUNTS[fixture.AGENDA_USER]=fixture.account(fixture.AGENDA_USER,"Agenda Birch")
        first,owner=self.login(fixture.EXISTING)
        other,other_owner=self.login(fixture.AGENDA_USER)
        rpc="/rest/v1/rpc/lifequest_folder_handoff"
        h="a"*64;sealed=base64.b64encode(b"x"*50).decode()
        def call(token,who,op,h=None,blob=None,offer_id=None):
            return self.call(rpc,token,{"expected_owner":who,"operation":op,"token_hash":h,"sealed":blob,"offer_id":offer_id})
        self.assertEqual(call(first,other_owner,"status")[0],403)
        self.assertEqual(call(first,owner,"create",h,"not opaque")[0],400)
        code,created=call(first,owner,"create",h,sealed)
        self.assertEqual((code,created["status"]),(200,"created"))
        self.assertNotIn("sealed",created)
        self.assertEqual(call(first,owner,"create","b"*64,sealed)[1]["offer_id"],created["offer_id"])
        self.assertNotIn("token_hash",call(first,owner,"status")[1])
        self.assertFalse(call(first,owner,"status")[1]["matches_code"])
        self.assertTrue(call(first,owner,"status",h)[1]["matches_code"])
        self.assertEqual(call(other,other_owner,"claim",h)[1]["status"],"unavailable")
        self.assertEqual(call(first,owner,"claim","b"*64)[1]["status"],"unavailable")
        self.assertEqual(call(first,owner,"claim",h)[1]["sealed"],sealed)
        self.assertEqual(call(first,owner,"claim",h)[1]["status"],"unavailable")
        self.assertEqual(call(first,owner,"create",h,sealed)[1]["status"],"created")
        fixture.ACCOUNTS[fixture.EXISTING]["folder_handoff"]["expires_at"]=(fixture.now()-fixture.timedelta(seconds=1)).isoformat()
        self.assertEqual(call(first,owner,"claim",h)[1]["status"],"unavailable")
        new=call(first,owner,"create",h,sealed)[1]
        self.assertEqual(new["status"],"created")
        self.assertEqual(call(first,owner,"revoke",offer_id=new["offer_id"])[1]["status"],"revoked")
        self.assertEqual(call(first,owner,"status")[1]["status"],"unavailable")

    def test_local_conversation_fixture_requires_exact_fictional_message_and_no_credentials(self):
        def raw(path,data=None,headers=None):
            req=Request(f"http://127.0.0.1:{self.server.server_port}{path}",json.dumps(data).encode() if data is not None else None,{**(headers or {}),"Content-Type":"application/json"})
            try:
                with urlopen(req,timeout=4) as result:return result.status,json.load(result)
            except HTTPError as err:return err.code,json.load(err)
        self.assertEqual(raw("/api/tags")[1]["models"][0]["name"],fixture.LOCAL_CONVERSATION_MODEL)
        body={"model":fixture.LOCAL_CONVERSATION_MODEL,"stream":False,"format":{"additionalProperties":False,"required":["kind","reply"]},"messages":[{"role":"system","content":"Fictional guidance"},{"role":"user","content":fixture.LOCAL_CONVERSATION_MESSAGE}],"options":{}}
        self.assertEqual(raw("/api/chat",body,{"Authorization":"Bearer forbidden"})[0],403)
        self.assertEqual(raw("/api/chat",body,{"apikey":fixture.KEY})[0],403)
        self.assertEqual(raw("/api/chat",{**body,"messages":[*body["messages"],{"role":"user","content":"Extra context"}]})[0],400)
        self.assertEqual(raw("/api/chat",{**body,"messages":[body["messages"][0],{"role":"user","content":"Unexpected data"}]})[0],400)
        self.assertEqual(raw("/api/chat",body)[0],200)
        self.assertEqual(self.call("/qa/local-conversation-count",data={},control="local-fixture-clock")[1],{"posts":1})
        self.assertEqual(self.call("/qa/local-conversation-count",data={})[0],403)

    def test_named_promise_progress_is_owner_scoped_and_exact(self):
        token,owner=self.login(fixture.PROMISE_PROGRESS_USER)
        other,_=self.login(fixture.EXISTING)
        path="/rest/v1/promises?user_id=eq."+owner+"&text=eq.Read%2020%20minutes&limit=9"
        status,rows=self.call(path,token);self.assertEqual(status,200)
        self.assertEqual(sorted(r["status"] for r in rows),["active","ended"])
        self.assertEqual(self.call(path,other)[0],403)
        active=next(r for r in rows if r["status"]=="active")
        result_path="/rest/v1/promise_results?user_id=eq."+owner+"&promise_id=eq."+active["id"]+"&limit=11"
        status,results=self.call(result_path,token);self.assertEqual(status,200)
        self.assertEqual(len(results),7);self.assertTrue(all(r["result"]=="kept" and r["promise_id"]==active["id"] for r in results))
        self.assertEqual(self.call(result_path,other)[0],403)
        _,capacity=self.call("/rest/v1/rpc/get_lifequest_promise_capacity",token,{"expected_owner":owner})
        self.assertEqual(capacity["active_count"],4)

    def test_day_closure_range_excludes_old_archive(self):
        token,owner=self.login(fixture.AGENDA_USER)
        other,_=self.login(fixture.EXISTING)
        today=fixture.now().date();days=[(today-fixture.timedelta(days=i)).isoformat() for i in range(7,0,-1)]
        archive=(today-fixture.timedelta(days=12)).isoformat()
        path="/rest/v1/day_closures?select=date&user_id=eq."+owner+"&date=in.("+",".join(days)+")"
        self.assertEqual(self.call(path,token),(200,[]))
        self.assertEqual(self.call(path,other)[0],403)
        self.assertEqual(self.call("/rest/v1/day_closures?date=eq."+archive,token),(200,[{"date":archive}]))
        for day in days:
            self.assertEqual(self.call("/rest/v1/rpc/close_day",token,{"expected_owner":owner,"expected_zone":"UTC","expected_today":today.isoformat(),"p_date":day})[0],200)
        self.assertEqual(self.call(path,token),(200,[{"date":day} for day in days]))
        self.assertEqual(self.call("/rest/v1/rpc/evaluate_promises",token,{"expected_owner":owner,"expected_zone":"UTC","expected_today":today.isoformat(),"p_date":today.isoformat()})[0],200)

    def test_exact_pending_one_off_lookup_rejects_foreign_calendar_and_closed_rows(self):
        token,owner=self.login(fixture.AGENDA_USER)
        other,_=self.login(fixture.EXISTING)
        today=fixture.now().date().isoformat()
        path="/rest/v1/rpc/review_chat_move_sources"
        base={"expected_owner":owner,"expected_today":today,"expected_zone":"UTC","p_title":"  BIRCH   read chapter  "}
        status,result=self.call(path,token,base)
        self.assertEqual(status,200)
        self.assertEqual(len(result["sources"]),1)
        saved=result["sources"][0]
        self.assertEqual(saved["title"],"Birch read chapter")
        self.assertEqual(self.call(path,other,base)[0],403)
        self.assertNotEqual(self.call(path,token,{**base,"expected_zone":"Asia/Karachi"})[0],200)
        self.assertNotEqual(self.call(path,token,{**base,"expected_today":"2020-01-01"})[0],200)
        for name in ["Birch archived history","Birch future routine","Birch read"]:
            self.assertEqual(self.call(path,token,{**base,"p_title":name})[1]["sources"],[])
        self.assertEqual(self.call("/rest/v1/rpc/review_one_off_edit",token,{"expected_owner":owner,"expected_today":today,"expected_zone":"UTC","occurrence_id":saved["id"]})[1]["source"],saved)
        self.assertEqual(self.call(path,token,base)[1],result)

    def test_saved_task_lookup_owner_calendar_and_no_write(self):
        token,owner=self.login(fixture.AGENDA_USER)
        other,_=self.login(fixture.EXISTING)
        today=fixture.now().date();old=(today-fixture.timedelta(days=12)).isoformat()
        args={"expected_owner":owner,"expected_today":today.isoformat(),"expected_zone":"UTC","p_title":"Birch archived history","start_day":old,"end_day":old}
        path="/rest/v1/rpc/chat_saved_task_lookup"
        before=self.call("/rest/v1/task_occurrences",token)[1]
        status,result=self.call(path,token,args)
        self.assertEqual(status,200)
        self.assertEqual([(r["title"],r["status"],r["archived"]) for r in result["rows"]],[("Birch archived history","done",True)])
        self.assertEqual(self.call(path,other,args)[0],403)
        self.assertEqual(self.call(path,token,{**args,"start_day":(today-fixture.timedelta(days=31)).isoformat()})[0],400)
        self.assertEqual(self.call(path,token,{**args,"p_title":"Birch"} )[1]["rows"],[])
        self.assertEqual(self.call(path,token,{**args,"p_title":"Birch future routine","end_day":(today+fixture.timedelta(days=365)).isoformat()})[1]["rows"],[])
        self.assertEqual(before,self.call("/rest/v1/task_occurrences",token)[1])

    def test_progress_period_is_exact_scoped_and_read_only(self):
        token,owner=self.login(fixture.AGENDA_USER)
        other,other_owner=self.login(fixture.EXISTING)
        today=fixture.now().date()
        args={"expected_owner":owner,"expected_today":today.isoformat(),"expected_zone":"UTC","window_days":14}
        path="/rest/v1/rpc/progress_history_snapshot"
        before=self.call("/rest/v1/task_occurrences",token)[1]
        status,result=self.call(path,token,args)
        self.assertEqual(status,200)
        self.assertEqual(len(result["days"]),14)
        self.assertEqual(result["days"][0]["day"],(today-fixture.timedelta(days=13)).isoformat())
        self.assertEqual(result["days"][1]["done"],1)
        self.assertTrue(result["days"][1]["closed"])
        self.assertEqual(result["days"][-1]["day"],today.isoformat())
        self.assertEqual(self.call(path,other,args)[0],403)
        self.assertEqual(self.call(path,token,{**args,"expected_zone":"Asia/Karachi"})[0],409)
        self.assertEqual(self.call(path,token,{**args,"window_days":8})[0],400)
        self.assertEqual(self.call(path,other,{**args,"expected_owner":other_owner})[1]["days"][1]["done"],0)
        self.assertEqual(before,self.call("/rest/v1/task_occurrences",token)[1])

    def test_later_routine_read_is_exact_and_nonmutating(self):
        token,owner=self.login(fixture.AGENDA_USER)
        other,_=self.login(fixture.EXISTING)
        today=fixture.now().date()
        date=(today+fixture.timedelta(days=30)).isoformat()
        args={"expected_owner":owner,"expected_today":today.isoformat(),"expected_zone":"UTC","selected_day":date,"after_id":None,"expected_fingerprint":None}
        path="/rest/v1/rpc/later_routine_day"
        before=self.call("/rest/v1/task_occurrences",token)[1]
        status,result=self.call(path,token,args)
        self.assertEqual(status,200)
        self.assertEqual([(r["title"],r["kind"],r["clock"],r["status"]) for r in result["rows"]],[("Birch future routine","plan","17:00",None)])
        self.assertEqual(self.call(path,other,args)[0],403)
        self.assertEqual(self.call(path,token,{**args,"selected_day":today.isoformat()})[0],400)
        self.assertEqual(self.call(path,token,{**args,"after_id":result["rows"][0]["task_id"],"expected_fingerprint":"bad"})[0],409)
        self.assertEqual(before,self.call("/rest/v1/task_occurrences",token)[1])

    def test_selected_routine_schedule_snapshot_is_exact_and_read_only(self):
        with patch.dict(os.environ,{"LIFEQUEST_QA_ROUTINE_SCHEDULE":"1"}):
            fixture.ACCOUNTS[fixture.AGENDA_USER]=fixture.agenda_account()
        token,owner=self.login(fixture.AGENDA_USER);other,_=self.login(fixture.EXISTING)
        a=fixture.ACCOUNTS[fixture.AGENDA_USER];today=fixture.now().astimezone(ZoneInfo("UTC")).date()
        task=next(t for t in a["tasks"].values() if t["title"]=="Birch schedule habit" and t["duration_min"]==25)
        path="/rest/v1/rpc/routine_schedule_snapshot"
        args={"expected_owner":owner,"expected_zone":"UTC","expected_today":today.isoformat(),"routine_id":task["id"],"expected_revision":task["offline_revision"],"window_days":30}
        before=json.dumps(a,sort_keys=True,default=list)
        status,result=self.call(path,token,args);self.assertEqual(status,200)
        self.assertEqual(result["task_id"],task["id"]);self.assertEqual(len(result["days"]),30)
        self.assertEqual(result["days"][1]["planned_clock"],"13:45:00");self.assertTrue(result["days"][1]["clock_override"])
        self.assertTrue(result["days"][7]["closed"]);self.assertIsNone(result["days"][7]["occurrence_id"])
        self.assertEqual(result["days"][9]["status"],"skipped")
        self.assertEqual(self.call(path,token,{**args,"window_days":31})[0],409)
        self.assertEqual(self.call(path,token,{**args,"expected_revision":"00000000-0000-4000-8000-000000000000"})[0],409)
        self.assertEqual(self.call(path,other,args)[0],403)
        self.assertEqual(json.dumps(a,sort_keys=True,default=list),before)

    def test_earlier_routine_windows_are_exact_and_read_only(self):
        token,owner=self.login(fixture.OVERNIGHT_USER)
        other,_=self.login(fixture.EXISTING)
        today=fixture.now().date();day=today+fixture.timedelta(days=31)
        args={"expected_owner":owner,"expected_today":today.isoformat(),"expected_zone":"UTC","selected_day":day.isoformat(),"after_day":None,"after_id":None,"expected_fingerprint":None}
        path="/rest/v1/rpc/later_routine_continuations"
        before=self.call("/rest/v1/task_occurrences",token)[1]
        code,result=self.call(path,token,args);self.assertEqual(code,200)
        self.assertEqual([(r["title"],r["day"],r["clock"],r["end_at"]) for r in result["rows"]],[("Rowan late review",(day-fixture.timedelta(days=1)).isoformat(),"23:30",day.isoformat()+"T01:00:00+00:00")])
        self.assertEqual(self.call(path,token,{**args,"selected_day":(day-fixture.timedelta(days=1)).isoformat()})[1]["rows"],[])
        self.assertEqual(self.call(path,other,args)[0],403)
        self.assertEqual(self.call(path,token,{**args,"after_day":day.isoformat(),"after_id":result["rows"][0]["task_id"],"expected_fingerprint":result["fingerprint"]})[0],400)
        self.assertEqual(before,self.call("/rest/v1/task_occurrences",token)[1])

    def test_earlier_one_off_windows_are_actual_and_read_only(self):
        token,owner=self.login(fixture.OVERNIGHT_USER)
        other,_=self.login(fixture.EXISTING)
        today=fixture.now().date();day=today+fixture.timedelta(days=31)
        args={"expected_owner":owner,"expected_today":today.isoformat(),"expected_zone":"UTC","selected_day":day.isoformat(),"after_day":None,"after_id":None,"expected_fingerprint":None}
        path="/rest/v1/rpc/later_one_off_continuations"
        before=self.call("/rest/v1/task_occurrences",token)[1]
        code,result=self.call(path,token,args);self.assertEqual(code,200)
        self.assertEqual([(r["title"],r["kind"],r["status"],r["end_at"]) for r in result["rows"]],[("Rowan one-off late assignment","saved","pending",day.isoformat()+"T01:00:00+00:00")])
        self.assertEqual(result["unresolved"],1)
        self.assertEqual(self.call(path,token,{**args,"selected_day":(day-fixture.timedelta(days=1)).isoformat()})[1]["rows"],[])
        self.assertEqual(self.call(path,other,args)[0],403)
        self.assertEqual(self.call(path,token,{**args,"after_day":result["rows"][0]["day"],"after_id":result["rows"][0]["task_id"],"expected_fingerprint":"bad"})[0],409)
        self.assertEqual(before,self.call("/rest/v1/task_occurrences",token)[1])

    def test_fictional_gift_claim_once_and_owner_only(self):
        token,owner=self.login(fixture.GIFT_USER)
        other,foreign=self.login(fixture.EXISTING)
        path="/rest/v1/rpc/x_rewards_action"
        view={"expected_owner":owner,"p_action":"view","p_item":None}
        claim={**view,"p_action":"gift"}
        status,initial=self.call(path,token,view)
        self.assertEqual((status,initial["coins"],initial["gift_day"],initial["gift_photo_pieces"],initial["claimed_today"]),(200,40,5,1,False))
        self.assertEqual(self.call(path,other,claim)[0],403)
        self.assertEqual(self.call(path,token,{**view,"p_action":"buy"})[0],404)
        self.assertEqual(self.call(path,token,{**claim,"p_item":"other"})[0],403)
        status,first=self.call(path,token,claim)
        self.assertEqual((status,first["outcome"],first["coins"],first["gift_photo_pieces"]),(200,"gift_claimed",55,2))
        status,retry=self.call(path,token,claim)
        self.assertEqual((status,retry["outcome"],retry["coins"],retry["gift_photo_pieces"]),(200,"already_claimed",55,2))
        retry_token,_=self.login(fixture.GIFT_USER)
        self.assertTrue(self.call(path,retry_token,view)[1]["claimed_today"])
        status,separate=self.call(path,other,{**view,"expected_owner":foreign})
        self.assertEqual((status,separate["coins"],separate["gift_photo_pieces"],separate["claimed_today"]),(200,0,0,False))
        self.assertEqual(self.call(path,other,{**claim,"expected_owner":foreign})[0],404)

    def test_exact_past_history_owner_calendar_and_bounds(self):
        from datetime import timedelta
        fixture.ACCOUNTS[fixture.AGENDA_USER]=fixture.agenda_account()
        token,owner=self.login(fixture.AGENDA_USER)
        other,_=self.login(fixture.EXISTING)
        today=fixture.now().date()
        day=(today-timedelta(days=12)).isoformat()
        payload={"expected_owner":owner,"expected_zone":"UTC","requested_day":day}
        path="/rest/v1/rpc/recovery_day_snapshot"
        status,value=self.call(path,token,payload)
        self.assertEqual(status,200)
        self.assertEqual(value["day"],day);self.assertTrue(value["closed"])
        self.assertEqual([r["title"] for r in value["rows"]],["Birch archived history"])
        self.assertFalse(value["rows"][0]["can_correct"]);self.assertFalse(value["rows"][0]["can_carry"])
        self.assertEqual(self.call(path,other,payload)[0],403)
        self.assertEqual(self.call(path,token,{**payload,"expected_zone":"Asia/Karachi"})[0],409)
        for days in (0,31,-1):
            self.assertEqual(self.call(path,token,{**payload,"requested_day":(today-timedelta(days=days)).isoformat()})[0],409)
        self.assertEqual(self.call(path,token,{**payload,"requested_day":(today-timedelta(days=30)).isoformat()})[0],200)

    def test_calendar_recovery_uses_profile_day_not_utc(self):
        from datetime import datetime, timezone, timedelta
        from unittest.mock import patch
        token, owner = self.login(fixture.EXISTING)
        fixture.ACCOUNTS[fixture.EXISTING]["profile"]["timezone"] = "Asia/Karachi"
        frozen = datetime(2026, 12, 24, 21, 30, tzinfo=timezone.utc)
        today = "2026-12-25"
        expected = {"expected_owner": owner, "expected_today": today, "expected_zone": "Asia/Karachi"}
        days = [(frozen.date()+timedelta(days=1-i)).isoformat() for i in range(7, 0, -1)]
        with patch.object(fixture, "now", return_value=frozen):
            close = "/rest/v1/rpc/close_day"
            evaluate = "/rest/v1/rpc/evaluate_promises"
            self.assertEqual(self.call(close, token, {**expected, "expected_zone":"UTC", "p_date":days[0]})[0], 403)
            self.assertEqual(self.call(close, token, {**expected, "expected_today":"2026-12-24", "p_date":days[0]})[0], 403)
            self.assertEqual(self.call(evaluate, token, {**expected, "p_date":today})[0], 409)
            for day in days:
                self.assertEqual(self.call(close, token, {**expected, "p_date":day})[0], 200)
            self.assertEqual(self.call(evaluate, token, {**expected, "p_date":today})[0], 200)
            self.assertEqual(sorted(fixture.ACCOUNTS[fixture.EXISTING]["closures"]), days)

    def test_study_slots_use_exact_profile_calendar(self):
        from datetime import datetime, timezone
        from unittest.mock import patch
        token,owner=self.login(fixture.EXISTING)
        fixture.ACCOUNTS[fixture.EXISTING]["profile"]["timezone"]="Asia/Karachi"
        frozen=datetime(2026,12,24,21,30,tzinfo=timezone.utc)
        path="/rest/v1/rpc/study_slot_snapshot"
        payload={"expected_owner":owner,"expected_zone":"Asia/Karachi","expected_day":"2026-12-25"}
        with patch.object(fixture,"now",return_value=frozen):
            self.assertEqual(self.call(path,token,{**payload,"expected_zone":"UTC"})[0],403)
            self.assertEqual(self.call(path,token,{**payload,"expected_day":"2026-12-24"})[0],403)
            status,result=self.call(path,token,payload)
            self.assertEqual(status,200);self.assertEqual((result["owner_id"],result["today"],result["day"],result["zone"]),(owner,"2026-12-25","2026-12-25","Asia/Karachi"))
            status,batch=self.call("/rest/v1/rpc/multi_day_study_slot_snapshot",token,{**payload,"target_days":["2026-12-25","2026-12-26"]})
            self.assertEqual(status,200);self.assertEqual([r["zone"] for r in batch["snapshots"]],["Asia/Karachi","Asia/Karachi"])

    def test_chat_routine_read_filters_exact_owner_and_active_series(self):
        fixture.ACCOUNTS[fixture.AGENDA_USER]=fixture.agenda_account()
        token,owner=self.login(fixture.AGENDA_USER)
        _,foreign=self.login(fixture.EXISTING)
        query="/rest/v1/tasks?kind=eq.routine&archived_at=is.null&user_id=eq."
        status,rows=self.call(query+owner,token)
        self.assertEqual(status,200)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]["title"],"Birch future routine")
        self.assertEqual(rows[0]["user_id"],owner)
        self.assertIsNone(rows[0]["archived_at"])
        self.assertEqual(self.call(query+foreign,token)[0],403)
        fixture.ACCOUNTS[fixture.AGENDA_USER]["tasks"][rows[0]["id"]]["archived_at"]="2026-12-24T00:00:00Z"
        self.assertEqual(self.call(query+owner,token)[1],[])

    def test_reviewed_routine_stop_exact_owner_and_receipt(self):
        fixture.ACCOUNTS[fixture.AGENDA_USER]=fixture.agenda_account()
        a=fixture.ACCOUNTS[fixture.AGENDA_USER]
        token,owner=self.login(fixture.AGENDA_USER)
        other,foreign=self.login(fixture.EXISTING)
        task=next(t for t in a["tasks"].values() if t["kind"]=="routine")
        source=fixture.routine_source(task)
        day=fixture.now().astimezone(ZoneInfo(a["profile"]["timezone"])).date().isoformat()
        payload={"expected_owner":owner,"expected_zone":a["profile"]["timezone"],"expected_today":day,"p_request_id":str(uuid.uuid4()),"p_source":source}
        path="/rest/v1/rpc/stop_reviewed_routine"
        self.assertEqual(self.call(path,other,payload)[0],403)
        self.assertEqual(self.call(path,token,{**payload,"expected_owner":foreign})[0],403)
        stale={**payload,"p_source":{**source,"title":"old title"}}
        self.assertEqual(self.call(path,token,stale)[1]["outcome"],"series_changed")
        self.assertFalse(task.get("archived_at"))
        self.assertNotEqual(self.call(path,token,payload)[0],200)
        payload["p_request_id"]=str(uuid.uuid4())
        status,receipt=self.call(path,token,payload)
        self.assertEqual(status,200);self.assertEqual(receipt["outcome"],"stopped")
        self.assertTrue(task.get("archived_at"))
        self.assertEqual(self.call(path,token,payload)[1],receipt)
        self.assertEqual(len(a["routine_stop_receipts"]),2)

    def test_chat_stop_opt_in_requires_genuine_authored_routine_and_preserves_today_result(self):
        fixture.ACCOUNTS[fixture.AGENDA_USER]=fixture.agenda_account()
        a=fixture.ACCOUNTS[fixture.AGENDA_USER];token,owner=self.login(fixture.AGENDA_USER)
        day=fixture.now().astimezone(ZoneInfo(a["profile"]["timezone"])).date().isoformat()
        scope={"expected_owner":owner,"expected_zone":a["profile"]["timezone"],"expected_today":day}
        payload={**scope,"p_request_id":str(uuid.uuid4()),"p_review":{"title":"Cedar weekend review","kind":"routine","effort":2,"important":False,"duration":15,"clock":None,"days":[1,2,3,4,5,6,7]}}
        status,receipt=self.call("/rest/v1/rpc/save_reviewed_task_creation",token,payload)
        self.assertEqual(status,200);self.assertEqual(receipt["outcome"],"saved")
        tid=receipt["task_id"];task=a["tasks"][tid]
        self.assertEqual(self.call("/rest/v1/rpc/prepare_routine_week",token,{**scope,"p_date":day})[0],200)
        today_row=next(row for row in a["occurrences"].values() if row["task_id"]==tid and row["occurrence_date"]==day)
        self.assertEqual(self.call("/rest/v1/rpc/complete_occurrence",token,{"p_occurrence_id":today_row["id"],"p_client_event_id":str(uuid.uuid4())})[0],200)
        before=dict(today_row);wallet=dict(a["state"])
        pending=[oid for oid,row in a["occurrences"].items() if row["task_id"]==tid and row["status"]=="pending"]
        self.assertGreater(len(pending),0)
        source=fixture.routine_source(task);path="/rest/v1/rpc/stop_reviewed_routine"
        stop={**scope,"p_request_id":str(uuid.uuid4()),"p_source":source}
        with patch.dict(os.environ,{"LIFEQUEST_QA_CHAT_ROUTINE_STOP":"0"}):
            self.assertEqual(self.call(path,token,stop)[1]["outcome"],"series_changed")
            self.assertFalse(task.get("archived_at"))
        with patch.dict(os.environ,{"LIFEQUEST_QA_CHAT_ROUTINE_STOP":"1"}):
            other=next(t for t in a["tasks"].values() if t["kind"]=="routine" and t["id"]!=tid)
            # An existing seeded routine's ordinary name is permitted by
            # the original fixture contract, but changing its title doesn't
            # manufacture a reviewed creation receipt.
            original=other["title"];other["title"]="Unreviewed routine"
            bad={**scope,"p_request_id":str(uuid.uuid4()),"p_source":fixture.routine_source(other)}
            self.assertEqual(self.call(path,token,bad)[1]["outcome"],"series_changed")
            other["title"]=original
            stop["p_request_id"]=str(uuid.uuid4())
            status,result=self.call(path,token,stop)
            self.assertEqual(status,200);self.assertEqual(result["outcome"],"stopped")
            self.assertEqual(result["pending_removed"],len(pending))
            self.assertTrue(task.get("archived_at"));self.assertEqual(a["occurrences"][before["id"]],before)
            self.assertTrue(all(oid not in a["occurrences"] for oid in pending))
            self.assertEqual(a["state"],wallet)
            self.assertEqual(self.call(path,token,stop)[1],result)
            self.assertFalse(other.get("archived_at"))

    def test_exam_cue_fixture_reminder_opt_in_is_narrow_and_compare_checked(self):
        returning,other=self.login(fixture.EXISTING)
        status,result=self.call("/auth/v1/signup",data={"email":fixture.FRESH,"password":fixture.PASSWORD})
        self.assertEqual(status,200)
        token,owner=result["access_token"],result["user"]["id"]
        setup="/rest/v1/profiles?user_id=eq."+owner+"&onboarded_at=is.null&select=user_id,onboarded_at,nags_enabled"
        self.assertEqual(self.call(setup,token,{"display_name":"Exam Nora","timezone":"UTC","nags_enabled":False,"onboarded_at":"2026-12-23T12:00:00Z"},"PATCH")[0],200)
        base="/rest/v1/profiles?user_id=eq."+owner+"&timezone=eq.UTC&select=user_id"
        with patch.dict(os.environ,{"LIFEQUEST_QA_EXAM_CUE":"0"}):
            self.assertEqual(self.call(base+"&nags_enabled=eq.false",token,{"nags_enabled":True},"PATCH")[0],400)
        with patch.dict(os.environ,{"LIFEQUEST_QA_EXAM_CUE":"1"}):
            self.assertEqual(self.call(base+"&nags_enabled=eq.false",returning,{"nags_enabled":True},"PATCH")[0],403)
            self.assertEqual(self.call(base,token,{"nags_enabled":True},"PATCH")[0],406)
            self.assertEqual(self.call(base+"&nags_enabled=eq.false",token,{"nags_enabled":True},"PATCH")[0],200)
            self.assertEqual(self.call(base+"&nags_enabled=eq.false",token,{"nags_enabled":False},"PATCH")[0],406)
            self.assertEqual(self.call(base+"&nags_enabled=eq.true",token,{"nags_enabled":False},"PATCH")[0],200)
            self.assertFalse(self.call("/rest/v1/profiles",token)[1]["nags_enabled"])

    def test_planner_alert_fixture_reminder_opt_in_is_narrow_and_compare_checked(self):
        token,owner=self.login(fixture.EXISTING)
        foreign,_=self.login(fixture.AGENDA_USER)
        base="/rest/v1/profiles?user_id=eq."+owner+"&timezone=eq.UTC&select=user_id"
        path=base+"&nags_enabled=eq.false"
        with patch.dict(os.environ,{"LIFEQUEST_QA_PLANNER_ALERTS":"0"}):
            self.assertEqual(self.call(path,token,{"nags_enabled":True},"PATCH")[0],400)
        with patch.dict(os.environ,{"LIFEQUEST_QA_PLANNER_ALERTS":"1"}):
            self.assertEqual(self.call(path,foreign,{"nags_enabled":True},"PATCH")[0],403)
            self.assertEqual(self.call(base,token,{"nags_enabled":True},"PATCH")[0],406)
            self.assertEqual(self.call(path,token,{"nags_enabled":True},"PATCH")[0],200)
            self.assertTrue(self.call("/rest/v1/profiles",token)[1]["nags_enabled"])
            self.assertEqual(self.call(path,token,{"nags_enabled":False},"PATCH")[0],406)
            self.assertEqual(self.call(base+"&nags_enabled=eq.true",token,{"nags_enabled":False},"PATCH")[0],200)
            self.assertFalse(self.call("/rest/v1/profiles",token)[1]["nags_enabled"])

    def test_task_spotlight_fixture_is_opt_in_and_today_only(self):
        with patch.dict(os.environ,{"LIFEQUEST_QA_TASK_SPOTLIGHT":"0"}):
            plain=fixture.agenda_account()
        with patch.dict(os.environ,{"LIFEQUEST_QA_TASK_SPOTLIGHT":"1"}):
            scoped=fixture.agenda_account()
        self.assertFalse(any(t["title"].startswith("Spotlight") for t in plain["tasks"].values()))
        day=fixture.now().date().isoformat()
        rows=[(scoped["tasks"][o["task_id"]],o) for o in scoped["occurrences"].values() if o["occurrence_date"]==day]
        self.assertEqual(len(rows),8)
        self.assertEqual(sum(o["status"]=="pending" for _,o in rows),6)
        self.assertEqual(sum(o["status"]=="pending" and t["important"] for t,o in rows),3)
        self.assertEqual(sum(o["status"]=="done" for _,o in rows),1)
        self.assertEqual(sum(o["status"]=="skipped" for _,o in rows),1)
        self.assertEqual(sum(t["title"]=="Spotlight review notes" for t,_ in rows),2)
        self.assertEqual(sum(t["title"].startswith("Spotlight") for t,_ in rows),7)

    def test_prayer_phone_opt_in_fixture_is_exact_and_isolated(self):
        fixture.ACCOUNTS[fixture.PRAYER_USER]=fixture.prayer_account()
        token,owner=self.login(fixture.PRAYER_USER)
        foreign,_=self.login(fixture.AGENDA_USER)
        base="/rest/v1/profiles?user_id=eq."+owner+"&timezone=eq.UTC&select=user_id"
        path=base+"&nags_enabled=eq.false&quiet_hours_start=is.null&quiet_hours_end=is.null"
        body={"nags_enabled":True,"quiet_hours_start":"15:00:00","quiet_hours_end":"19:00:00"}
        with patch.dict(os.environ,{"LIFEQUEST_QA_PRAYER_PHONE_ALERTS":"0"}):
            self.assertEqual(self.call(path,token,body,"PATCH")[0],400)
        with patch.dict(os.environ,{"LIFEQUEST_QA_PRAYER_PHONE_ALERTS":"1"}):
            self.assertNotEqual(self.call(path,foreign,body,"PATCH")[0],200)
            self.assertEqual(self.call(base,token,body,"PATCH")[0],406)
            self.assertEqual(self.call(path,token,{**body,"intensity":3},"PATCH")[0],400)
            self.assertEqual(self.call(path,token,body,"PATCH")[0],200)
            self.assertEqual(self.call(path,token,body,"PATCH")[0],406)
            self.assertEqual(self.call(base+"&nags_enabled=eq.true",token,{"nags_enabled":False},"PATCH")[0],200)
            saved=self.call("/rest/v1/profiles",token)[1]
            self.assertEqual((saved["nags_enabled"],saved["quiet_hours_start"],saved["quiet_hours_end"]),(False,"15:00:00","19:00:00"))

    def test_task_reminder_review_fixture_exact_profile_edit(self):
        token,owner=self.login(fixture.AGENDA_USER)
        foreign,_=self.login(fixture.EXISTING)
        base="/rest/v1/profiles?user_id=eq."+owner+"&timezone=eq.UTC&select=user_id"
        path=base+"&nags_enabled=eq.false&quiet_hours_start=is.null&quiet_hours_end=is.null"
        patch_body={"nags_enabled":True,"quiet_hours_start":"17:00:00","quiet_hours_end":"07:00:00"}
        with patch.dict(os.environ,{"LIFEQUEST_QA_TASK_REMINDER_REVIEW":"0"}):
            self.assertEqual(self.call(path,token,patch_body,"PATCH")[0],400)
        with patch.dict(os.environ,{"LIFEQUEST_QA_TASK_REMINDER_REVIEW":"1"}):
            self.assertNotEqual(self.call(path,foreign,patch_body,"PATCH")[0],200)
            self.assertEqual(self.call(base,token,patch_body,"PATCH")[0],406)
            self.assertEqual(self.call(path,token,{**patch_body,"intensity":3},"PATCH")[0],400)
            self.assertEqual(self.call(path,token,patch_body,"PATCH")[0],200)
            self.assertEqual(self.call(path,token,patch_body,"PATCH")[0],406)
            saved=self.call("/rest/v1/profiles",token)[1]
            self.assertEqual((saved["nags_enabled"],saved["quiet_hours_start"],saved["quiet_hours_end"]),(True,"17:00:00","07:00:00"))

    def test_settings_peer_compare(self):
        token,owner=self.login(fixture.EXISTING)
        other,_=self.login(fixture.EXISTING)
        foreign,_=self.login(fixture.PASSIVE_USER)
        base="/rest/v1/profiles?user_id=eq."+owner+"&timezone=eq.UTC&select=user_id"
        path=base+"&quiet_hours_start=is.null&quiet_hours_end=is.null"
        pair={"quiet_hours_start":"22:00:00","quiet_hours_end":"07:00:00"}
        self.assertEqual(self.call(path,other,pair,"PATCH")[0],200)
        self.assertEqual(self.call(base+"&intensity=eq.1",token,{"intensity":3},"PATCH")[0],200)
        saved=self.call("/rest/v1/profiles",token)[1]
        self.assertEqual((saved["quiet_hours_start"],saved["quiet_hours_end"],saved["intensity"],saved["nags_enabled"]),("22:00:00","07:00:00",3,False))
        self.assertEqual(self.call(base+"&intensity=eq.1",other,{"intensity":2},"PATCH")[0],406)
        self.assertEqual(self.call(path,token,{"quiet_hours_start":None,"quiet_hours_end":None},"PATCH")[0],406)
        self.assertEqual(self.call(base,foreign,{"intensity":1},"PATCH")[0],403)
        self.assertEqual(self.call(base,token,{"nags_enabled":True},"PATCH")[0],400)
        self.assertEqual(self.call(base,token,{"quiet_hours_start":None},"PATCH")[0],400)
        self.assertEqual(self.call("/rest/v1/profiles",token)[1],saved)

    def test_frozen_calendar_clock_advance_requires_exact_control(self):
        from datetime import datetime,timezone
        start=datetime(2026,12,23,23,58,tzinfo=timezone.utc)
        action="/qa/advance-calendar"
        body={"expected_now":start.isoformat(),"seconds":300}
        control="local-fixture-clock"
        with patch.object(fixture,"_FROZEN_CLOCK",None):
            self.assertEqual(self.call(action,data=body,control=control)[0],403)
        with patch.object(fixture,"_FROZEN_CLOCK",start):
            self.assertEqual(self.call(action,data=body)[0],403)
            self.assertEqual(self.call(action,token="private-token",data=body,control=control)[0],403)
            self.assertEqual(self.call(action,data={**body,"seconds":0},control=control)[0],400)
            self.assertEqual(self.call(action,data={**body,"seconds":26*3600+1},control=control)[0],400)
            self.assertEqual(fixture.now(),start)
            result=self.call(action,data=body,control=control)
            self.assertEqual(result,(200,{"now":"2026-12-24T00:03:00+00:00"}))
            self.assertEqual(self.call(action,data=body,control=control)[0],409)
            self.assertEqual(fixture.now().isoformat(),"2026-12-24T00:03:00+00:00")

    def test_focus_receipts(self):
        from uuid import uuid4
        token,owner=self.login(fixture.EXISTING)
        sid=str(uuid4());action=lambda a,minutes=None:self.call("/rest/v1/rpc/reviewed_focus_reward_action",token,{"expected_owner":owner,"p_action":a,"p_session_id":sid,"p_minutes":minutes})
        self.assertEqual(action("start",15)[1]["outcome"],"active")
        self.assertEqual(action("confirm")[1]["outcome"],"too_early")
        self.assertEqual(action("claim")[1]["outcome"],"needs_confirmation")
        self.assertEqual(self.call("/qa/advance-focus",data={"email":fixture.EXISTING,"seconds":480})[0],403)
        with fixture.LOCK:fixture.ACCOUNTS[fixture.EXISTING]["focus_offset"]+=480
        self.assertEqual(action("confirm")[1]["outcome"],"confirmed")
        self.assertEqual(action("claim")[1]["outcome"],"too_early")
        with fixture.LOCK:fixture.ACCOUNTS[fixture.EXISTING]["focus_offset"]+=430
        self.assertEqual(action("claim")[1]["outcome"],"claimed")
        self.assertEqual(action("claim")[1]["coins_awarded"],1)
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],1)
        history="/rest/v1/rpc/reviewed_focus_reward_history"
        other_token,other=self.login(fixture.GIFT_USER)
        self.assertEqual(self.call(history,other_token,{"expected_owner":owner,"p_limit":20})[0],403)
        self.assertEqual(self.call(history,token,{"expected_owner":owner,"p_limit":21})[0],400)
        status,receipt=self.call(history,token,{"expected_owner":owner,"p_limit":20})
        self.assertEqual(status,200);self.assertEqual(receipt["owner_id"],owner)
        self.assertEqual([(r["id"],r["status"],r["coins_awarded"]) for r in receipt["rows"]],[(sid,"claimed",1)])
        self.assertIsNotNone(receipt["rows"][0]["closed_at"])
        self.assertEqual(self.call(history,other_token,{"expected_owner":other,"p_limit":20})[1]["rows"],[])
        archive="/rest/v1/rpc/reviewed_focus_reward_archive"
        self.assertEqual(self.call(archive,token,{"expected_owner":owner}), (200,{"owner_id":owner,"rows":receipt["rows"]}))
        self.assertEqual(self.call(archive,other_token,{"expected_owner":owner})[0],403)
        self.assertEqual(self.call(archive,token,{"expected_owner":owner,"p_limit":20})[0],403)
        self.assertEqual(self.call(archive,other_token,{"expected_owner":other}),(200,{"owner_id":other,"rows":[]}))
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],1)

    def test_focus_peer_review_preserves_terminal_and_current_sessions(self):
        from uuid import uuid4
        token,owner=self.login(fixture.EXISTING)
        peer,peer_owner=self.login(fixture.EXISTING)
        self.assertEqual(peer_owner,owner)
        foreign,foreign_owner=self.login(fixture.GIFT_USER)
        first,second=str(uuid4()),str(uuid4())
        path="/rest/v1/rpc/reviewed_focus_reward_action"
        recovery="/rest/v1/rpc/reviewed_focus_reward_recovery"
        def action(auth,kind,sid,minutes=None):
            return self.call(path,auth,{"expected_owner":owner,"p_action":kind,"p_session_id":sid,"p_minutes":minutes})
        self.assertEqual(action(token,"start",first,15)[1]["outcome"],"active")
        self.assertEqual(action(token,"cancel",first)[1]["outcome"],"cancelled")
        with fixture.LOCK:fixture.ACCOUNTS[fixture.EXISTING]["focus_offset"]+=1
        self.assertEqual(action(peer,"start",second,25)[1]["outcome"],"active")
        self.assertEqual(action(token,"view",first)[1]["outcome"],"cancelled")
        snapshot=self.call(recovery,token,{"expected_owner":owner})
        self.assertEqual(snapshot[0],200)
        self.assertEqual(snapshot[1]["active"]["id"],second)
        self.assertEqual(snapshot[1]["active"]["coins_awarded"],0)
        self.assertEqual(self.call(recovery,token,{"expected_owner":owner}),snapshot)
        self.assertEqual(self.call(recovery,foreign,{"expected_owner":owner})[0],403)
        self.assertEqual(self.call(recovery,foreign,{"expected_owner":foreign_owner})[1]["active"],None)
        self.assertEqual(action(token,"view",second)[1]["outcome"],"active")
        self.assertEqual(len(fixture.ACCOUNTS[fixture.EXISTING]["focus_sessions"]),2)
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],0)
        self.assertEqual(action(peer,"cancel",second)[1]["outcome"],"cancelled")
        self.assertIsNone(self.call(recovery,token,{"expected_owner":owner})[1]["active"])

    def test_late_completion_real_action_claim_contract(self):
        token,owner=self.login(fixture.LATE_USER)
        foreign,_=self.login(fixture.EXISTING)
        a=fixture.ACCOUNTS[fixture.LATE_USER];zone=a["profile"]["timezone"]
        day=fixture.now().astimezone(fixture.ZoneInfo(zone)).date().isoformat()
        read={"expected_owner":owner,"expected_zone":zone,"expected_today":day}
        snap="/rest/v1/rpc/late_completion_snapshot";claim="/rest/v1/rpc/claim_late_completion_nag"
        mark="/rest/v1/rpc/complete_occurrence";undo="/rest/v1/rpc/uncomplete_occurrence"
        oid=next(iter(a["occurrences"]));event=str(uuid.uuid4())
        self.assertIsNone(self.call(snap,token,read)[1]["target"])
        self.assertEqual(self.call(snap,foreign,read)[0],403)
        self.assertEqual(self.call(mark,foreign,{"p_occurrence_id":oid,"p_client_event_id":event})[0],403)
        self.assertEqual(self.call(mark,token,{"p_occurrence_id":oid,"p_client_event_id":"fake"})[0],400)
        self.assertEqual(self.call(mark,token,{"p_occurrence_id":oid,"p_client_event_id":event})[0],200)
        t=self.call(snap,token,read)[1]["target"]
        self.assertEqual(t["event_id"],event);self.assertTrue(t["pattern"])
        r={"owner_id":owner,"claim_id":str(uuid.uuid4()),"zone":zone,"day":day,"rule_id":"D6_late_pattern","reminder_key":"late-completion/"+day,"target":t}
        self.assertEqual(self.call(claim,foreign,{"p_request":r})[0],403)
        self.assertEqual(self.call(claim,token,{"p_request":{**r,"target":{**t,"at_ms":t["at_ms"]+1}}})[1]["outcome"],"ineligible")
        self.assertEqual(self.call(undo,token,{"p_occurrence_id":oid,"p_client_event_id":str(uuid.uuid4())})[0],200)
        self.assertIsNone(self.call(snap,token,read)[1]["target"])
        self.assertEqual(self.call(claim,token,{"p_request":r})[1]["outcome"],"ineligible")
        event2=str(uuid.uuid4())
        self.assertEqual(self.call(mark,token,{"p_occurrence_id":oid,"p_client_event_id":event2})[0],200)
        newest=self.call(snap,token,read)[1]["target"];self.assertEqual(newest["event_id"],event2)
        r={**r,"target":newest}
        original_state=dict(a["state"])
        self.assertEqual(self.call(claim,token,{"p_request":r})[1]["outcome"],"claimed")
        current=self.call(snap,token,read)[1]["target"];self.assertFalse(current["pattern"])
        duplicate={**r,"claim_id":str(uuid.uuid4()),"rule_id":"D6_late_completion","target":current}
        self.assertEqual(self.call(claim,token,{"p_request":duplicate})[1]["outcome"],"already_claimed")
        log="/rest/v1/rpc/log_owned_event"
        payload={"rule_id":r["rule_id"],"reminder_key":r["reminder_key"],"passive_claim_id":r["claim_id"],"sequence_id":r["claim_id"],"beat_index":0}
        e={"p_client_event_id":str(uuid.uuid4()),"p_type":"nag_shown","p_payload":payload}
        self.assertEqual(self.call(log,token,{**e,"p_payload":{**payload,"rule_id":"D6_late_completion"}})[1]["outcome"],"invalid_passive_claim")
        self.assertTrue(self.call(log,token,e)[1]["logged"])
        self.assertEqual(self.call(log,token,{**e,"p_client_event_id":str(uuid.uuid4())})[1]["outcome"],"passive_claim_already_logged")
        diag="/qa/passive-result";d={"email":fixture.LATE_USER}
        self.assertEqual(self.call(diag,data=d)[0],403)
        self.assertEqual(self.call(diag,data={**d,"extra":True},control="local-fixture-clock")[0],403)
        self.assertEqual(self.call(diag,data=d,control="local-fixture-clock")[1]["claims"],1)
        self.assertEqual(len(a["passive_shown"]),1);self.assertEqual(a["state"],original_state)

    def test_timed_completion_real_action_claim_contract(self):
        foreign,_=self.login(fixture.EXISTING)
        for email,mode,rule in [(fixture.EARLY_USER,"early","B4_task_marked_early"),(fixture.ON_TIME_USER,"on_time","B6_task_marked_on_time")]:
            with self.subTest(mode=mode):
                token,owner=self.login(email)
                a=fixture.ACCOUNTS[email];zone=a["profile"]["timezone"]
                day=fixture.now().astimezone(fixture.ZoneInfo(zone)).date().isoformat()
                read={"expected_owner":owner,"expected_zone":zone,"expected_today":day}
                snap="/rest/v1/rpc/timed_completion_snapshot";claim="/rest/v1/rpc/claim_timed_completion_nag"
                mark="/rest/v1/rpc/complete_occurrence";undo="/rest/v1/rpc/uncomplete_occurrence"
                oid=next(o["id"] for o in a["occurrences"].values() if o["scheduled_at"])
                event=str(uuid.uuid4());action={"p_occurrence_id":oid,"p_client_event_id":event}
                self.assertIsNone(self.call(snap,token,read)[1]["target"])
                self.assertEqual(self.call(snap,foreign,read)[0],403)
                self.assertEqual(self.call(snap,token,{**read,"expected_today":"2020-01-01"})[0],409)
                self.assertEqual(self.call(mark,foreign,action)[0],403)
                self.assertEqual(self.call(mark,token,{**action,"p_client_event_id":"fake"})[0],400)
                self.assertEqual(self.call(mark,token,action)[0],200)
                t=self.call(snap,token,read)[1]["target"]
                self.assertEqual((t["event_id"],t["occurrence_id"],t["mode"]),(event,oid,mode))
                self.assertEqual(self.call(mark,token,action)[0],200)
                self.assertEqual(self.call(snap,token,read)[1]["target"],t)
                self.assertEqual(self.call(undo,token,action)[0],409)
                r={"owner_id":owner,"claim_id":str(uuid.uuid4()),"zone":zone,"day":day,"rule_id":rule,"reminder_key":"timed-completion/"+day,"target":t}
                self.assertEqual(self.call(claim,foreign,{"p_request":r})[0],403)
                self.assertEqual(self.call(claim,token,{"p_request":{**r,"target":{**t,"start_ms":t["start_ms"]+1}}})[1]["outcome"],"ineligible")
                with fixture.LOCK:
                    row=a["occurrences"][oid];original=row["offline_revision"];row["offline_revision"]=str(uuid.uuid4())
                self.assertIsNone(self.call(snap,token,read)[1]["target"])
                self.assertEqual(self.call(claim,token,{"p_request":r})[1]["outcome"],"ineligible")
                with fixture.LOCK:row["offline_revision"]=original
                if mode=="on_time":
                    with fixture.LOCK:a["state"]["trust"]=74
                    self.assertIsNone(self.call(snap,token,read)[1]["target"])
                    with fixture.LOCK:a["state"]["trust"]=75
                self.assertEqual(self.call(undo,token,{**action,"p_client_event_id":str(uuid.uuid4())})[0],200)
                self.assertIsNone(self.call(snap,token,read)[1]["target"])
                self.assertEqual(self.call(claim,token,{"p_request":r})[1]["outcome"],"ineligible")
                event2=str(uuid.uuid4())
                self.assertEqual(self.call(mark,token,{**action,"p_client_event_id":event2})[0],200)
                current=self.call(snap,token,read)[1]["target"];self.assertEqual(current["event_id"],event2)
                r={**r,"target":current};state=dict(a["state"])
                self.assertEqual(self.call(claim,token,{"p_request":r})[1]["outcome"],"claimed")
                new_token,_=self.login(email)
                self.assertEqual(self.call(claim,new_token,{"p_request":{**r,"claim_id":str(uuid.uuid4())}})[1]["outcome"],"already_claimed")
                payload={"rule_id":rule,"reminder_key":r["reminder_key"],"passive_claim_id":r["claim_id"],"sequence_id":r["claim_id"],"beat_index":0}
                log="/rest/v1/rpc/log_owned_event";e={"p_client_event_id":str(uuid.uuid4()),"p_type":"nag_shown","p_payload":payload}
                self.assertEqual(self.call(log,token,{**e,"p_payload":{**payload,"passive_claim_id":str(uuid.uuid4())}})[1]["outcome"],"invalid_passive_claim")
                self.assertTrue(self.call(log,token,e)[1]["logged"])
                self.assertEqual(self.call(log,token,{**e,"p_client_event_id":str(uuid.uuid4())})[1]["outcome"],"passive_claim_already_logged")
                self.assertEqual(self.call("/qa/passive-result",data={"email":email},control="local-fixture-clock")[1]["claims"],1)
                self.assertEqual(a["state"],state)

    def test_quick_mark_distinct_creation_and_exact_claim(self):
        import time
        token,owner=self.login(fixture.QUICK_USER)
        a=fixture.ACCOUNTS[fixture.QUICK_USER];zone=a["profile"]["timezone"]
        day=fixture.now().astimezone(fixture.ZoneInfo(zone)).date().isoformat()
        read={"expected_owner":owner,"expected_zone":zone,"expected_today":day}
        snap="/rest/v1/rpc/timed_completion_snapshot";claim="/rest/v1/rpc/claim_timed_completion_nag";mark="/rest/v1/rpc/complete_occurrence";undo="/rest/v1/rpc/uncomplete_occurrence"
        def add(title):
            status,r=self.call("/rest/v1/rpc/save_reviewed_task_creation",token,{**read,"p_request_id":str(uuid.uuid4()),"p_review":{"title":title,"kind":"one_off","effort":2,"important":False,"duration":None,"clock":None,"days":None,"conflict_policy":"check"}})
            self.assertEqual(status,200);self.assertEqual(r["outcome"],"saved")
            self.assertEqual(self.call(mark,token,{"p_occurrence_id":r["occurrence_id"],"p_client_event_id":str(uuid.uuid4())})[0],200)
            return r
        first=add("First exact note");self.assertIsNone(self.call(snap,token,read)[1]["target"])
        time.sleep(1.1);second=add("Second exact note")
        t=self.call(snap,token,read)[1]["target"];self.assertEqual((t["mode"],t["occurrence_id"],t["prior_occurrence_id"]),("instant",second["occurrence_id"],first["occurrence_id"]))
        req={"owner_id":owner,"claim_id":str(uuid.uuid4()),"day":day,"zone":zone,"rule_id":"D5_quick_checkmarks","reminder_key":"timed-completion/"+day,"target":t}
        self.assertEqual(self.call(claim,token,{"p_request":{**req,"target":{**t,"created_ms":t["created_ms"]-1}}})[1]["outcome"],"ineligible")
        self.assertEqual(self.call(claim,token,{"p_request":req})[1]["outcome"],"claimed")
        self.assertEqual(self.call(claim,token,{"p_request":{**req,"claim_id":str(uuid.uuid4())}})[1]["outcome"],"already_claimed")
        payload={"rule_id":req["rule_id"],"reminder_key":req["reminder_key"],"passive_claim_id":req["claim_id"],"sequence_id":req["claim_id"],"beat_index":0}
        log="/rest/v1/rpc/log_owned_event";e={"p_client_event_id":str(uuid.uuid4()),"p_type":"nag_shown","p_payload":payload}
        self.assertTrue(self.call(log,token,e)[1]["logged"])
        self.assertEqual(self.call(log,token,{**e,"p_client_event_id":str(uuid.uuid4())})[1]["outcome"],"passive_claim_already_logged")
        self.assertEqual(self.call("/qa/passive-result",data={"email":fixture.QUICK_USER},control="local-fixture-clock")[1]["shown"],[payload])
        self.assertEqual(self.call(undo,token,{"p_occurrence_id":first["occurrence_id"],"p_client_event_id":str(uuid.uuid4())})[0],200)
        self.assertIsNone(self.call(snap,token,read)[1]["target"])

    def test_return_break_diagnostics_are_read_only_exact_home_poke_receipts(self):
        token,owner=self.login(fixture.RETURN_USER)
        other,other_owner=self.login(fixture.EXISTING)
        endpoint="/qa/return-break-result"
        self.assertEqual(self.call(endpoint,data={"email":fixture.RETURN_USER})[0],403)
        self.assertEqual(self.call(endpoint,data={"email":fixture.EXISTING},control="local-fixture-clock")[0],403)
        self.assertEqual(self.call(endpoint,data={"email":fixture.RETURN_USER,"advance":30},control="local-fixture-clock")[0],403)
        def read():return self.call(endpoint,data={"email":fixture.RETURN_USER},control="local-fixture-clock")[1]
        self.assertEqual(read(),{"pokes":0,"span_ms":0,"started":0,"duration_seconds":None})
        log="/rest/v1/rpc/log_owned_event";now=fixture.now()
        payload={"p_expected_owner":owner,"p_client_event_id":str(uuid.uuid4()),"p_type":"x_poked","p_payload":{"count":1},"p_screen":"home","p_occurred_at":now.isoformat()}
        for patch in ({"p_expected_owner":other_owner},{"p_payload":{"count":16}},{"p_screen":"room"}):
            self.assertEqual(self.call(log,token,{**payload,**patch})[0],403)
        self.assertEqual(self.call(log,token,payload)[0],200);self.assertEqual(self.call(log,token,payload)[0],200)
        self.assertEqual(read(),{"pokes":1,"span_ms":0,"started":0,"duration_seconds":None})
        from datetime import timedelta
        self.assertEqual(self.call(log,token,{**payload,"p_client_event_id":str(uuid.uuid4()),"p_occurred_at":(now+timedelta(seconds=2)).isoformat()})[0],200)
        before=dict(fixture.ACCOUNTS[fixture.RETURN_USER]["state"])
        self.assertEqual(read(),{"pokes":2,"span_ms":2000,"started":0,"duration_seconds":None})
        self.assertEqual(fixture.ACCOUNTS[fixture.RETURN_USER]["state"],before)

    def test_calm_return_requires_actual_separated_marks_and_one_claim(self):
        from unittest.mock import patch
        from datetime import datetime,timezone,timedelta
        current=datetime(2026,12,26,10,0,tzinfo=timezone.utc)
        with patch.object(fixture,"now",side_effect=lambda:current):
            token,owner=self.login(fixture.RETURN_USER);other,_=self.login(fixture.EXISTING)
            a=fixture.ACCOUNTS[fixture.RETURN_USER];day=current.date().isoformat();zone=a["profile"]["timezone"]
            args={"expected_owner":owner,"expected_zone":zone,"expected_today":day};snap="/rest/v1/rpc/timed_completion_snapshot"
            b={"p_expected_owner":owner,"p_request_id":str(uuid.uuid4()),"p_reason":"poke_spam","p_requested_at":current.isoformat()}
            path="/rest/v1/rpc/apply_owned_shutdown_cooldown";status,receipt=self.call(path,token,b);self.assertEqual(status,200);self.assertEqual(receipt["duration_seconds"],30)
            self.assertEqual(self.call(path,token,b)[1],receipt)
            self.assertIsNone(self.call(snap,token,args)[1]["return_target"])
            current+=timedelta(seconds=60);self.assertIsNone(self.call(snap,token,args)[1]["return_target"])
            marks=list(a["occurrences"]);mark="/rest/v1/rpc/complete_occurrence"
            self.assertEqual(self.call(mark,token,{"p_occurrence_id":marks[0],"p_client_event_id":str(uuid.uuid4())})[0],200)
            self.assertIsNone(self.call(snap,token,args)[1]["return_target"])
            current+=timedelta(seconds=125)
            self.assertEqual(self.call(mark,token,{"p_occurrence_id":marks[1],"p_client_event_id":str(uuid.uuid4())})[0],200)
            target=self.call(snap,token,args)[1]["return_target"];self.assertEqual(target["shutdown_id"],receipt["request_id"])
            claim="/rest/v1/rpc/claim_calm_return_nag";req={"owner_id":owner,"claim_id":str(uuid.uuid4()),"day":day,"zone":zone,"rule_id":"F4_back_and_calm","reminder_key":"calm-return/"+target["shutdown_id"],"target":target}
            self.assertEqual(self.call(claim,other,{"p_request":req})[0],403)
            self.assertEqual(self.call(claim,token,{"p_request":{**req,"target":{**target,"prior_at_ms":0}}})[1]["outcome"],"ineligible")
            before=dict(a["state"]);self.assertEqual(self.call(claim,token,{"p_request":req})[1]["outcome"],"claimed")
            self.assertEqual(self.call(claim,token,{"p_request":{**req,"claim_id":str(uuid.uuid4())}})[1]["outcome"],"already_claimed");self.assertEqual(a["state"],before)
            log="/rest/v1/rpc/log_owned_event";payload={"rule_id":req["rule_id"],"reminder_key":req["reminder_key"],"passive_claim_id":req["claim_id"],"sequence_id":req["claim_id"],"beat_index":0}
            self.assertTrue(self.call(log,token,{"p_client_event_id":str(uuid.uuid4()),"p_type":"nag_shown","p_payload":payload})[1]["logged"])
            self.assertEqual(self.call("/qa/passive-result",data={"email":fixture.RETURN_USER},control="local-fixture-clock")[1]["shown"],[payload])
            self.call("/rest/v1/rpc/uncomplete_occurrence",token,{"p_occurrence_id":marks[0],"p_client_event_id":str(uuid.uuid4())})
            self.assertIsNone(self.call(snap,token,args)[1]["return_target"])

    def test_plan_claim_owner_clock_and_once(self):
        # The hosted 0d43424 build crossed from 21:59:59 to 22:00
        # during this real HTTP test, changing the eligible one-hour window.
        # Freeze only this unit contract; the installed fixture uses real time.
        at=fixture.datetime(2026,12,26,10,30,tzinfo=fixture.timezone.utc)
        with patch.object(fixture,"now",side_effect=lambda:at):
            token,owner=self.login(fixture.PLAN_USER)
            other,_=self.login(fixture.EXISTING)
            a=fixture.ACCOUNTS[fixture.PLAN_USER];zone=a["profile"]["timezone"]
            day=fixture.now().astimezone(fixture.ZoneInfo(zone)).date().isoformat()
            request={"expected_owner":owner,"expected_zone":zone,"expected_today":day}
            route="/rest/v1/rpc/rhythm_checkin_snapshot"
            status,result=self.call(route,token,request)
            self.assertEqual(status,200);self.assertEqual(result["plan_target"],a["plan_target"]);self.assertIsNone(result["target"])
            self.assertEqual(self.call(route,other,request)[0],403)
            claim={"owner_id":owner,"claim_id":str(uuid.uuid4()),"day":day,"zone":zone,"rule_id":"C5_plan_checkin","reminder_key":"plan-checkin/"+day,"target":result["plan_target"]}
            path="/rest/v1/rpc/claim_passive_nag"
            self.assertEqual(self.call(path,token,{"p_request":{**claim,"target":{**claim["target"],"clock":"15:00"}}})[1]["outcome"],"ineligible")
            self.assertEqual(self.call(path,token,{"p_request":claim})[1]["outcome"],"claimed")
            self.assertEqual(self.call(path,token,{"p_request":{**claim,"claim_id":str(uuid.uuid4())}})[1]["outcome"],"already_claimed")
            self.assertEqual(self.call(path,other,{"p_request":claim})[0],403)
            self.assertEqual(a["state"]["coins"],0)
            self.assertEqual(len(a["occurrences"]),0)
            # Native smoke uses the dedicated read-only test control, never a
            # production endpoint or the ordinary app token.
            diag="/qa/passive-result"
            payload={"email":fixture.PLAN_USER}
            self.assertEqual(self.call(diag,data=payload)[0],403)
            self.assertEqual(self.call(diag,data=payload,control="wrong")[0],403)
            status,read=self.call(diag,data=payload,control="local-fixture-clock")
            self.assertEqual((status,read["claims"],read["shown"]),(200,1,[]))
            self.assertEqual(self.call(diag,data={"email":fixture.EXISTING},control="local-fixture-clock")[0],403)
            self.assertEqual(self.call(diag,data={**payload,"other":True},control="local-fixture-clock")[0],403)
            self.assertEqual(len(a["passive_claims"]),1)

            # Explicitly exercise both exclusive end and the preceding instant.
            # Never broaden the actual production-like claim eligibility.
            at=fixture.datetime.fromtimestamp((claim["target"]["at_ms"]+3599999)/1000,fixture.timezone.utc)
            self.assertEqual(self.call(route,token,request)[1]["plan_target"],claim["target"])
            at=fixture.datetime.fromtimestamp((claim["target"]["at_ms"]+3600000)/1000,fixture.timezone.utc)
            self.assertIsNone(self.call(route,token,request)[1]["plan_target"])
            self.assertEqual(self.call(path,token,{"p_request":{**claim,"claim_id":str(uuid.uuid4())}})[1]["outcome"],"ineligible")

    def test_rhythm_claim_and_snapshot_exact_owner(self):
        token,owner=self.login(fixture.RHYTHM_USER)
        other,_=self.login(fixture.EXISTING)
        a=fixture.ACCOUNTS[fixture.RHYTHM_USER];zone=a["profile"]["timezone"]
        day=fixture.now().astimezone(fixture.ZoneInfo(zone)).date().isoformat()
        payload={"expected_owner":owner,"expected_zone":zone,"expected_today":day}
        path="/rest/v1/rpc/rhythm_checkin_snapshot"
        status,value=self.call(path,token,payload)
        self.assertEqual(status,200);self.assertEqual(value["target"],a["rhythm_target"])
        self.assertEqual(self.call(path,other,payload)[0],403)
        r={"owner_id":owner,"claim_id":str(uuid.uuid4()),"day":day,"zone":zone,"rule_id":"H1_rhythm_checkin","reminder_key":"rhythm-checkin/"+day,"target":value["target"]}
        claim="/rest/v1/rpc/claim_passive_nag"
        self.assertEqual(self.call(claim,token,{"p_request":{**r,"zone":"bad/zone"}})[1]["outcome"],"ineligible")
        self.assertEqual(self.call(claim,token,{"p_request":r})[1]["outcome"],"claimed")
        self.assertEqual(self.call(claim,token,{"p_request":{**r,"claim_id":str(uuid.uuid4())}})[1]["outcome"],"already_claimed")
        self.assertEqual(self.call(claim,other,{"p_request":r})[0],403)
        self.assertEqual(a["state"]["coins"],0)

    def test_untimed_practice_routine_retains_start_days_and_receipt(self):
        at=fixture.datetime(2026,12,23,11,0,tzinfo=fixture.timezone.utc)
        with patch.object(fixture,"now",return_value=at):
            token,owner=self.login(fixture.EXISTING)
            other,_=self.login(fixture.AGENDA_USER)
            path="/rest/v1/rpc/save_reviewed_task_creation"
            request={"expected_owner":owner,"expected_zone":"UTC","expected_today":"2026-12-23","p_request_id":str(uuid.uuid4()),
                "p_review":{"title":"Practice Kotlin","kind":"routine","effort":2,"important":False,"duration":20,"clock":None,"days":[1,5],"target_day":"2026-12-24"}}
            for invalid in ([1,1],[],[0],[True],["5"]):
                rejected={**request,"p_request_id":str(uuid.uuid4()),"p_review":{**request["p_review"],"days":invalid}}
                self.assertEqual(self.call(path,token,rejected)[0],400)
            self.assertEqual(self.call(path,other,request)[0],403)
            first=self.call(path,token,request);self.assertEqual(first[0],200);self.assertEqual(first[1]["outcome"],"saved")
            self.assertIsNone(first[1]["occurrence_id"]);self.assertEqual(first,self.call(path,token,request))
            self.assertEqual(self.call(path,token,{**request,"p_review":{**request["p_review"],"duration":30}})[0],400)
            a=fixture.ACCOUNTS[fixture.EXISTING];tid=first[1]["task_id"]
            self.assertEqual(a["tasks"][tid]["routine_start_date"],"2026-12-24")
            self.assertEqual(a["tasks"][tid]["recurrence"],{"days":[1,5]})
            self.assertEqual(a["tasks"][tid]["duration_min"],20)
            self.assertIsNone(a["tasks"][tid]["schedule_time"])
            self.assertEqual(len([t for t in a["tasks"].values() if t["title"]=="Practice Kotlin"]),1)
            self.assertFalse(any(o["task_id"]==tid for o in a["occurrences"].values()))
            base={"expected_owner":owner,"expected_zone":"UTC","expected_today":"2026-12-23"}
            self.call("/rest/v1/rpc/prepare_routine_week",token,{**base,"p_date":"2026-12-23"})
            rows=[o for o in a["occurrences"].values() if o["task_id"]==tid]
            self.assertEqual(sorted(o["occurrence_date"] for o in rows),["2026-12-25","2026-12-28"])
            self.assertTrue(all(o["status"]=="pending" and o["scheduled_at"] is None and o["xp_awarded"]==o["coins_awarded"]==0 for o in rows))

    def test_learning_task_day_and_exact_duplicate_receipt(self):
        at=fixture.datetime(2026,12,23,11,0,tzinfo=fixture.timezone.utc)
        with patch.object(fixture,"now",return_value=at):
            token,owner=self.login(fixture.LEARNING_SCHEDULE_USER)
            other,_=self.login(fixture.EXISTING)
            query={"expected_owner":owner,"expected_zone":"UTC","expected_today":"2026-12-23","target_day":"2027-01-13","p_title":"Arrays"}
            self.assertEqual(self.call("/rest/v1/rpc/check_learning_task_day",token,query)[1]["planned"],1)
            self.assertEqual(self.call("/rest/v1/rpc/check_learning_task_day",other,query)[0],403)
            req={"expected_owner":owner,"expected_zone":"UTC","expected_today":"2026-12-23","p_request_id":str(uuid.uuid4()),
                 "p_review":{"title":"Arrays","kind":"one_off","effort":2,"important":False,"duration":25,"clock":None,"days":None,"target_day":"2027-01-12","distinct_title":True}}
            path="/rest/v1/rpc/save_reviewed_learning_task_creation"
            self.assertEqual(self.call("/rest/v1/rpc/save_reviewed_task_creation",token,req)[0],400)
            result=self.call(path,token,req);self.assertEqual(result[1]["outcome"],"saved")
            self.assertEqual(self.call(path,token,req),result)
            self.assertEqual(self.call("/rest/v1/rpc/reviewed_task_creation_status",token,{"expected_owner":owner,"p_request_id":req["p_request_id"]}),result)
            other_req={**req,"p_request_id":str(uuid.uuid4())}
            duplicate=self.call(path,token,other_req);self.assertEqual(duplicate[1]["outcome"],"duplicate")
            self.assertEqual(self.call(path,token,other_req),duplicate)
            self.assertEqual(self.call(path,other,req)[0],403)

    def test_overdue_claim_exact_revisions_owner_and_no_duplicate(self):
        at=fixture.datetime(2026,12,23,11,0,tzinfo=fixture.timezone.utc)
        with patch.object(fixture,"now",return_value=at):
            token,owner=self.login(fixture.OVERDUE_USER)
            other,other_owner=self.login(fixture.OVERDUE_OTHER)
            a=fixture.ACCOUNTS[fixture.OVERDUE_USER]
            target=fixture.overdue_fixture_target(a,at)
            self.assertEqual(target["count"],2)
            req={"owner_id":owner,"claim_id":str(uuid.uuid4()),"day":"2026-12-23","zone":"UTC",
                 "rule_id":"B2_tasks_piling_up","reminder_key":"overdue/2026-12-23/"+str(target["bucket"]),"target":target}
            path="/rest/v1/rpc/claim_overdue_nag"
            self.assertEqual(self.call(path,other,{"p_request":req})[0],403)
            self.assertEqual(self.call(path,token,{"p_request":{**req,"target":{**target,"count":3}}})[1]["outcome"],"ineligible")
            a["tasks"][target["task_id"]]["offline_revision"]=str(uuid.uuid4())
            self.assertEqual(self.call(path,token,{"p_request":req})[1]["outcome"],"ineligible")
            fresh={**req,"target":fixture.overdue_fixture_target(a,at)}
            self.assertEqual(self.call(path,token,{"p_request":fresh})[1]["outcome"],"claimed")
            self.assertEqual(self.call(path,token,{"p_request":{**fresh,"claim_id":str(uuid.uuid4())}})[1]["outcome"],"already_claimed")
            self.assertEqual(a["passive_shown"],[])
            self.assertEqual(a["state"]["coins"],0)
            self.assertEqual(fixture.ACCOUNTS[fixture.OVERDUE_OTHER]["passive_claims"],{})

    def test_passive_claim_is_one_shot_and_owner_bound(self):
        token,owner=self.login(fixture.PASSIVE_USER)
        foreign,_=self.login(fixture.EXISTING)
        row=self.call("/rest/v1/task_occurrences",token)[1][0]
        exact="/rest/v1/task_occurrences?user_id=eq."+owner+"&id=eq."+row["id"]+"&task_id=eq."+row["task_id"]+"&occurrence_date=eq."+row["occurrence_date"]+"&limit=2"
        self.assertEqual(self.call(exact,token)[1],[row]);self.assertEqual(self.call(exact,foreign)[0],403);self.assertEqual(row["user_id"],owner)
        start=fixture.datetime.fromisoformat(row["scheduled_at"])
        key=json.dumps([row["task_id"],row["id"],int(start.timestamp()*1000)],separators=(",",":"))
        request={"owner_id":owner,"claim_id":str(uuid.uuid4()),"day":row["occurrence_date"],"zone":"UTC",
                 "rule_id":"B1_task_due_at_time","reminder_key":key,
                 "target":{"kind":"task","task_id":row["task_id"],"occurrence_id":row["id"],"start_ms":int(start.timestamp()*1000),"deferred":False}}
        path="/rest/v1/rpc/claim_passive_nag"
        self.assertEqual(self.call(path,foreign,{"p_request":request})[0],403)
        self.assertEqual(self.call(path,token,{"p_request":request})[1]["outcome"],"claimed")
        self.assertEqual(self.call(path,token,{"p_request":request})[1]["outcome"],"already_claimed")
        self.assertEqual(self.call(path,token,{"p_request":{**request,"claim_id":str(uuid.uuid4())}})[1]["outcome"],"already_claimed")
        forged={"p_client_event_id":str(uuid.uuid4()),"p_type":"nag_shown","p_payload":{"rule_id":request["rule_id"],"reminder_key":key}}
        self.assertEqual(self.call("/rest/v1/rpc/log_owned_event",token,forged)[1]["outcome"],"invalid_passive_claim")
        valid={**forged,"p_payload":{**forged["p_payload"],"passive_claim_id":request["claim_id"],"sequence_id":request["claim_id"],"beat_index":0}}
        self.assertEqual(self.call("/rest/v1/rpc/log_owned_event",token,valid)[0],200)
        self.assertEqual(self.call("/rest/v1/rpc/log_owned_event",token,valid)[0],200)
        self.assertEqual(len(fixture.ACCOUNTS[fixture.PASSIVE_USER]["passive_shown"]),1)
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],0)

    def test_explicit_credentials_and_revocation(self):
        self.assertEqual(self.call("/rest/v1/profiles")[0], 401)
        self.assertEqual(self.call("/auth/v1/token?grant_type=password", data={"email": fixture.EXISTING, "password":"wrong"})[0], 400)
        self.assertEqual(self.call("/auth/v1/token?grant_type=password", key="other", data={"email": fixture.EXISTING, "password":fixture.PASSWORD})[0], 401)
        token, owner = self.login(fixture.EXISTING)
        self.assertEqual(self.call("/auth/v1/user", token)[1]["id"], owner)
        self.assertEqual(self.call("/auth/v1/logout", token, {})[0], 200)
        self.assertEqual(self.call("/rest/v1/profiles", token)[0], 401)

    def test_offline_status_review_is_exact_owner_bound(self):
        token,owner=self.login(fixture.EXISTING)
        foreign,_=self.login(fixture.PASSIVE_USER)
        with fixture.LOCK:fixture.add_task(fixture.ACCOUNTS[fixture.EXISTING],"Offline check",fixture.now().date().isoformat())
        today=fixture.now().date().isoformat()
        source=self.call("/rest/v1/rpc/offline_status_snapshot",token,{"expected_owner":owner,"expected_today":today,"expected_zone":"UTC"})[1]["rows"][0]
        req={"owner_id":owner,"request_id":str(uuid.uuid4()),"day":today,"zone":"UTC","desired":"done","source":source}
        path="/rest/v1/rpc/review_offline_task_status"
        self.assertEqual(self.call(path,foreign,{"p_mode":"check","p_request":req})[0],403)
        self.assertEqual(self.call(path,token,{"p_mode":"check","p_request":req})[1]["outcome"],"ready")
        self.assertEqual(self.call("/rest/v1/task_occurrences",token)[1][0]["status"],"pending")
        result=self.call(path,token,{"p_mode":"apply","p_request":req})
        self.assertEqual(result[1]["outcome"],"saved")
        self.assertEqual(self.call(path,token,{"p_mode":"check","p_request":req}),result)
        self.assertEqual(self.call(path,token,{"p_mode":"cancel","p_request":req}),result)
        self.assertEqual(self.call("/rest/v1/task_occurrences",token)[1][0]["status"],"done")
        self.assertEqual(self.call(path,token,{"p_mode":"apply","p_request":{**req,"request_id":str(uuid.uuid4())}})[1]["outcome"],"changed")
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],0)

    def test_offline_review_batch_is_exact_owner_bound_and_idempotent(self):
        token, owner = self.login(fixture.EXISTING)
        payload = {"p_expected_owner": owner, "p_request_id": "00000000-0000-4000-8000-000000000121",
                   "p_rows": [{"title":"Offline task", "day":fixture.now().date().isoformat(),
                               "effort":2,"important":False,"durationMinutes":25}]}
        path = "/rest/v1/rpc/create_chat_task_batch"
        self.assertEqual(self.call(path, token, {**payload, "p_expected_owner":"wrong"})[0], 403)
        result = self.call(path, token, payload)
        self.assertEqual(result[0], 200)
        self.assertEqual(self.call(path, token, payload),result)
        self.assertEqual(self.call(path, token, {**payload,"p_rows":[{**payload["p_rows"][0],"title":"Changed"}]})[0],409)
        self.assertEqual(self.call(path, token, {**payload,"p_request_id":"00000000-0000-4000-8000-000000000122","p_rows":[{**payload["p_rows"][0],"private_extra":"bad"}]})[0],400)
        self.assertEqual(len(self.call("/rest/v1/tasks",token)[1]),1)
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],0)
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["xp_total"],0)

    def test_scoped_chat_batches_refuse_stale_calendar_and_reconcile_legacy_receipt(self):
        token,owner=self.login(fixture.EXISTING)
        day=fixture.now().date().isoformat()
        path="/rest/v1/rpc/create_chat_task_batch"
        payload={"p_expected_owner":owner,"p_request_id":str(uuid.uuid4()),
                 "p_rows":[{"title":"Future authored task","day":(fixture.now().date()+fixture.timedelta(days=2)).isoformat(),"effort":2,"important":False,"durationMinutes":20}],
                 "p_expected_day":day,"p_expected_zone":"UTC"}
        for bad in [{"p_expected_zone":"Asia/Karachi"},{"p_expected_day":"2000-01-01"},{"p_expected_day":None,"p_expected_zone":None}]:
            status,res=self.call(path,token,{**payload,**bad})
            self.assertEqual((status,res["code"]),(400,"40001"))
        self.assertEqual(self.call("/rest/v1/tasks",token)[1],[])
        status,result=self.call(path,token,payload)
        self.assertEqual(status,200)
        self.assertEqual(self.call(path,token,{**payload,"p_expected_zone":"Asia/Karachi","p_expected_day":"2000-01-01"}),(status,result))
        self.assertEqual(self.call(path,token,{**payload,"p_expected_day":None,"p_expected_zone":None}),(status,result))
        self.assertEqual(self.call(path,token,{**payload,"p_rows":[{**payload["p_rows"][0],"title":"Changed"}]})[0],409)
        self.assertEqual(len(self.call("/rest/v1/tasks",token)[1]),1)
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],0)

    def test_starter_batch_accepts_routines_with_exact_days_and_no_partial_write(self):
        token,owner=self.login(fixture.EXISTING)
        today=fixture.now().date()
        next_day=(today.isoweekday()%7)+1
        one={"title":"Optional first task","kind":"one_off","day":today.isoformat(),"effort":2,"important":False,"durationMinutes":None}
        routine={"title":"Optional first routine","kind":"routine","day":today.isoformat(),"effort":2,"important":False,"durationMinutes":10,"routineDays":[next_day]}
        path="/rest/v1/rpc/create_chat_task_batch"
        payload={"p_expected_owner":owner,"p_request_id":"00000000-0000-4000-8000-000000000123","p_rows":[one,routine]}
        for bad in [{**routine,"routineDays":[next_day,next_day]},{**routine,"routineDays":[0]},{**routine,"kind":"one_off"},{**routine,"day":(today+fixture.timedelta(days=1)).isoformat()}]:
            self.assertEqual(self.call(path,token,{**payload,"p_rows":[one,bad]})[0],400)
            self.assertEqual(self.call("/rest/v1/tasks",token)[1],[])
        status,result=self.call(path,token,payload)
        self.assertEqual(status,200)
        self.assertEqual(len(result["task_ids"]),2)
        self.assertEqual(self.call(path,token,payload),(status,result))
        self.assertEqual(self.call(path,token,{**payload,"p_rows":[one,{**routine,"routineDays":[today.isoweekday()]}]})[0],409)
        tasks=self.call("/rest/v1/tasks",token)[1]
        saved=next(t for t in tasks if t["kind"]=="routine")
        self.assertEqual(saved["recurrence"],{"days":[next_day]})
        self.assertEqual(saved["routine_start_date"],today.isoformat())
        self.assertIsNone(saved["schedule_time"])
        self.assertEqual(len(self.call("/rest/v1/task_occurrences",token)[1]),1)
        guard={"expected_owner":owner,"expected_zone":"UTC","expected_today":today.isoformat(),"p_date":today.isoformat()}
        self.assertEqual(self.call("/rest/v1/rpc/ensure_occurrences",token,guard),(200,0))
        self.assertEqual(self.call("/rest/v1/rpc/prepare_routine_week",token,guard),(200,1))
        self.assertEqual(self.call("/rest/v1/rpc/prepare_routine_week",token,guard),(200,0))
        occurrence=next(o for o in self.call("/rest/v1/task_occurrences",token)[1] if o["task_id"]==saved["id"])
        self.assertEqual(occurrence["occurrence_date"],(today+fixture.timedelta(days=1)).isoformat())
        self.assertIsNone(occurrence["scheduled_at"])
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],0)

    def test_tomorrow_prayer_provider_fixture_requires_own_explicit_one_day_preview(self):
        fixture.ACCOUNTS[fixture.PRAYER_USER]=fixture.prayer_account()
        token,owner=self.login(fixture.PRAYER_USER)
        other,_=self.login(fixture.EXISTING)
        loc=fixture.ACCOUNTS[fixture.PRAYER_USER]["profile"]["prayer_location"]
        today=fixture.now().date()
        day=(today+fixture.timedelta(days=1)).isoformat()
        body={"date":day,"expected_owner":owner,"expected_zone":"UTC","expected_today":today.isoformat(),"future_preview":True,"phone_preview":True,"expected_location":loc}
        with patch.dict(os.environ,{"LIFEQUEST_QA_TOMORROW_PRAYER":"0"}):
            self.assertEqual(self.call("/functions/v1/prayer-times",token,body,"POST")[0],409)
        with patch.dict(os.environ,{"LIFEQUEST_QA_TOMORROW_PRAYER":"1"}):
            for bad in [{**body,"date":(today+fixture.timedelta(days=2)).isoformat()},{**body,"phone_preview":False}]:
                self.assertEqual(self.call("/functions/v1/prayer-times",token,bad,"POST")[0],409)
            self.assertEqual(self.call("/functions/v1/prayer-times",token,{**body,"expected_owner":"other"},"POST")[0],403)
            self.assertEqual(self.call("/functions/v1/prayer-times",other,body,"POST")[0],403)
            status,reply=self.call("/functions/v1/prayer-times",token,body,"POST")
            self.assertEqual(status,200);self.assertEqual(reply["date"],day)
            self.assertEqual(self.call("/rest/v1/prayer_occurrences?user_id=eq."+owner+"&occurrence_date=eq."+day,token)[1],[])
            self.assertEqual(fixture.ACCOUNTS[fixture.PRAYER_USER]["state"]["coins"],0)

    def test_future_prayer_preview_requires_exact_owner_location_and_never_creates_rows(self):
        fixture.ACCOUNTS[fixture.PRAYER_USER]=fixture.prayer_account()
        token,owner=self.login(fixture.PRAYER_USER)
        other,_=self.login(fixture.EXISTING)
        today=fixture.now().date();target=(today+fixture.timedelta(days=10)).isoformat()
        loc=fixture.ACCOUNTS[fixture.PRAYER_USER]["profile"]["prayer_location"]
        args={"date":target,"expected_owner":owner,"expected_zone":"UTC","expected_today":today.isoformat(),"future_preview":True,"expected_location":loc}
        path="/functions/v1/prayer-times";rows="/rest/v1/prayer_occurrences?user_id=eq."+owner+"&occurrence_date=eq."+target
        self.assertEqual(self.call(rows,token)[1],[])
        self.assertEqual(self.call(path,other,args)[0],403)
        self.assertEqual(self.call(path,token,{**args,"expected_location":{**loc,"school":0}})[0],409)
        self.assertEqual(self.call(path,token,{**args,"date":today.isoformat()})[0],409)
        code,result=self.call(path,token,args);self.assertEqual(code,200)
        self.assertEqual((result["date"],result["times"]["Fajr"],result["times"]["NextFajr"]),(target,"05:00","05:00"))
        self.assertEqual(self.call(rows,token)[1],[])
        self.assertEqual(fixture.ACCOUNTS[fixture.PRAYER_USER]["state"]["coins"],0)

    def test_prayer_window_and_task_snapshot_are_exact_owner_reads(self):
        fixture.ACCOUNTS[fixture.PRAYER_USER]=fixture.prayer_account()
        token,owner=self.login(fixture.PRAYER_USER)
        other,other_owner=self.login(fixture.EXISTING)
        day=fixture.now().date().isoformat()
        path="/rest/v1/prayer_occurrences?user_id=eq."+owner+"&occurrence_date=eq."+day
        status,rows=self.call(path,token)
        self.assertEqual(status,200)
        self.assertEqual(len(rows),5)
        self.assertEqual(len({row["prayer"] for row in rows}),5)
        self.assertTrue(all(r["user_id"]==owner and r["status"]=="pending" for r in rows))
        self.assertEqual(self.call(path,other)[0],403)
        chosen=rows[2]
        self.assertEqual(self.call("/rest/v1/prayer_occurrences?user_id=eq."+owner+"&id=eq."+chosen["id"],token)[1],[chosen])
        request={"expected_owner":owner,"expected_zone":"UTC","expected_day":day}
        response=self.call("/rest/v1/rpc/study_slot_snapshot",token,request)[1]
        self.assertEqual(response["owner_id"],owner)
        self.assertEqual(response["day"],day)
        self.assertEqual(response["tasks"],[])
        self.assertEqual(self.call("/rest/v1/rpc/study_slot_snapshot",other,request)[0],403)
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],0)

    def test_reviewed_agenda_schedule_receipt_is_atomic_and_owner_bound(self):
        from datetime import timedelta
        from uuid import uuid4
        token,owner=self.login(fixture.AGENDA_USER)
        foreign,_=self.login(fixture.EXISTING)
        today=fixture.now().date();target=today+timedelta(days=1)
        review={"expected_owner":owner,"expected_zone":"UTC","expected_today":today.isoformat(),"target_day":target.isoformat()}
        path="/rest/v1/rpc/reviewed_agenda_plan_snapshot"
        self.assertEqual(self.call(path,foreign,review)[0],403)
        state,source=self.call(path,token,review);self.assertEqual(state,200);self.assertEqual(len(source["rows"]),3)
        selected={r["title"]:r for r in source["rows"] if r["clock"] is None}
        def row(title,clock):
            r=selected[title];at=fixture.utc_clock(target,clock);end=at+timedelta(minutes=r["minutes"])
            return {"id":r["id"],"task_id":r["task_id"],"title":r["title"],"minutes":r["minutes"],"time":clock,"at":at.isoformat(),"end_at":end.isoformat()}
        a,b=row("Birch read chapter","09:15"),row("Birch write notes","10:55")
        req={"expected_owner":owner,"expected_zone":"UTC","expected_today":today.isoformat(),"p_request_id":str(uuid4()),"p_plan":{"day":target.isoformat(),"start":"09:00","end":"13:00","rest":15,"rows":[a,b]}}
        save="/rest/v1/rpc/save_reviewed_agenda_schedule"
        invalid={**req,"p_request_id":str(uuid4()),"p_plan":{**req["p_plan"],"rows":[a,row("Birch write notes","10:20")]}}
        self.assertEqual(self.call(save,token,invalid)[1]["outcome"],"changed")
        self.assertEqual(sum(r["clock"] is None for r in self.call(path,token,review)[1]["rows"]),2)
        actual=self.call(save,token,req);self.assertEqual(actual[1]["outcome"],"saved");self.assertEqual(self.call(save,token,req),actual)
        self.assertEqual(self.call(save,foreign,req)[0],403)
        status=self.call("/rest/v1/rpc/reviewed_agenda_schedule_status",token,{"expected_owner":owner,"p_request_id":req["p_request_id"]})
        self.assertEqual(status,actual)
        self.assertEqual(self.call(save,token,{**req,"p_plan":{**req["p_plan"],"rest":16}})[0],409)
        saved=self.call(path,token,review)[1]["rows"]
        self.assertEqual({r["title"]:r["clock"] for r in saved},{"Birch read chapter":"09:15","Birch fixed class":"10:00","Birch write notes":"10:55"})
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],0)
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["xp_total"],0)

    def test_multi_agenda_schedule_parent_receipt_is_atomic(self):
        from datetime import timedelta
        from uuid import uuid4
        token,owner=self.login(fixture.AGENDA_USER);foreign,_=self.login(fixture.EXISTING)
        today=fixture.now().date();dates=[today+timedelta(days=2),today+timedelta(days=4)]
        args={"expected_owner":owner,"expected_zone":"UTC","expected_today":today.isoformat()}
        snap="/rest/v1/rpc/reviewed_multi_agenda_plan_snapshot";save="/rest/v1/rpc/save_reviewed_multi_agenda_schedule"
        query={**args,"target_days":[d.isoformat() for d in dates]}
        self.assertEqual(self.call(snap,foreign,query)[0],403)
        before=self.call(snap,token,query)[1];self.assertEqual(len(before["snapshots"]),2);self.assertTrue(all(x["at"]==before["at"] for x in before["snapshots"]))
        plans=[]
        for day,group,time in zip(dates,before["snapshots"],["09:00","14:00"]):
            r=next(x for x in group["rows"] if x["day"]==day.isoformat() and x["at"] is None);at=fixture.utc_clock(day,time);until=at+timedelta(minutes=r["minutes"])
            plan={"day":day.isoformat(),"start":"08:00","end":"17:00","rest":0,"rows":[{"id":r["id"],"task_id":r["task_id"],"title":r["title"],"minutes":r["minutes"],"time":time,"at":at.isoformat(),"end_at":until.isoformat()}]}
            plans.append({"request_id":str(uuid4()),"plan":plan})
        req={**args,"p_request_id":str(uuid4()),"p_plans":plans}
        import copy
        bad=copy.deepcopy(req);bad["p_plans"][1]["plan"]["rows"][0]["title"]="stale title"
        self.assertEqual(self.call(save,token,bad)[1]["outcome"],"changed")
        for group in self.call(snap,token,query)[1]["snapshots"]:self.assertTrue(all(r["at"] is None for r in group["rows"] if r["id"] in {p["plan"]["rows"][0]["id"] for p in plans}))
        self.assertEqual(self.call(save,foreign,req)[0],403)
        actual=self.call(save,token,req);self.assertEqual(actual[1]["outcome"],"saved");self.assertEqual(actual,self.call(save,token,req))
        self.assertEqual(self.call("/rest/v1/rpc/reviewed_agenda_schedule_status",token,{"expected_owner":owner,"p_request_id":req["p_request_id"]}),actual)
        self.assertEqual(self.call(save,token,{**req,"p_request_id":str(uuid4())})[0],400)
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],0)
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["xp_total"],0)

    def test_series_projection_and_exact_conflict_receipt(self):
        from uuid import uuid4
        token,owner=self.login(fixture.AGENDA_USER)
        foreign,_=self.login(fixture.EXISTING)
        routine=self.call("/rest/v1/tasks?kind=eq.routine",token)[1][0]
        source=fixture.routine_source(routine)
        today=fixture.now().date().isoformat()
        draft={"series":source,"title":source["title"],"kind":"routine","effort":2,"important":False,"duration":20,"clock":"18:25","days":source["days"]}
        args={"expected_owner":owner,"expected_zone":"UTC","expected_today":today,"p_review":draft}
        path="/rest/v1/rpc/review_routine_edit_projection"
        self.assertEqual(self.call(path,foreign,args)[0],403)
        state,projection=self.call(path,token,args)
        self.assertEqual(state,200);self.assertEqual(projection["rows"][0]["day"],source["start"]);self.assertEqual(len(projection["rows"]),365)
        save="/rest/v1/rpc/save_reviewed_task_creation"
        request={**args,"p_request_id":str(uuid4()),"p_review":{**draft,"projection_token":projection["token"],"conflict_policy":"check"}}
        result=self.call(save,token,request);self.assertEqual(result[1]["outcome"],"conflict");self.assertEqual(self.call(save,token,request),result)
        apply={**request,"p_request_id":str(uuid4()),"p_review":{**request["p_review"],"conflict_policy":"allow"}}
        saved=self.call(save,token,apply);self.assertEqual(saved[1]["outcome"],"saved");self.assertEqual(self.call(save,token,apply),saved)
        self.assertEqual(self.call(path,token,args)[1]["outcome"],"series_changed")
        self.assertEqual(self.call("/rest/v1/tasks?kind=eq.routine",token)[1][0]["schedule_time"],"18:25:00")
        self.assertEqual(self.call("/rest/v1/user_state",token)[1]["coins"],0)

    def test_repeating_promise_exact_older_receipt(self):
        from uuid import uuid4
        token,owner=self.login(fixture.REPEAT_USER)
        foreign,_=self.login(fixture.EXISTING)
        promise=next(p for p in self.call("/rest/v1/promises",token)[1] if p["check_type"]=="task_linked")
        args={"expected_owner":owner,"expected_zone":"UTC","expected_day":fixture.now().date().isoformat(),"expected_promise":promise["id"]}
        path="/rest/v1/rpc/list_missed_repeating_promise_dates"
        self.assertEqual(self.call(path,foreign,args)[0],403)
        dates=self.call(path,token,args)[1]["dates"];self.assertEqual(len(dates),1)
        review=self.call("/rest/v1/rpc/review_missed_repeating_promise",token,{**args,"p_source_day":dates[0]["source_day"]})[1]["candidate"]
        self.assertEqual(review["completed"],2)
        request={**args,"p_request_id":str(uuid4()),"p_evidence":review}
        confirm="/rest/v1/rpc/confirm_missed_repeating_promise"
        self.assertEqual(self.call(confirm,token,{**request,"p_evidence":{**review,"target":3}})[1]["outcome"],"changed")
        result=self.call(confirm,token,request);self.assertEqual(result[1]["outcome"],"saved");self.assertEqual(self.call(confirm,token,request),result)
        self.assertEqual(self.call(path,token,args)[1]["dates"],[])
        self.assertEqual(self.call("/rest/v1/promises",token)[1][0]["status"],"active")
        self.assertEqual(self.call("/rest/v1/promise_results",token)[1][0]["trust_delta"],0)
        review_args={**args,"expected_result_id":request["p_request_id"],"expected_result":"kept","expected_delta":0}
        path="/rest/v1/rpc/review_saved_task_promise_records"
        status,compared=self.call(path,token,review_args);self.assertEqual(status,200)
        self.assertEqual(compared["original_delta"],0)
        report=next(row for row in compared["rows"] if row["personal_report"])
        self.assertEqual(report["canonical_status"],"done")
        self.assertEqual(report["personal_report"]["reported_status"],"pending")
        self.assertEqual(self.call(path,foreign,review_args)[0],403)
        self.assertNotEqual(self.call(path,token,{**review_args,"expected_delta":2})[0],200)


    def test_prayer_promise_exact_older_receipt(self):
        from uuid import uuid4
        token,owner=self.login(fixture.REPEAT_USER)
        foreign,_=self.login(fixture.EXISTING)
        promise=next(p for p in self.call("/rest/v1/promises",token)[1] if p["check_type"]=="prayer_linked")
        args={"expected_owner":owner,"expected_zone":"UTC","expected_day":fixture.now().date().isoformat(),"expected_promise":promise["id"]}
        path="/rest/v1/rpc/list_missed_prayer_promise_dates"
        self.assertEqual(self.call(path,foreign,args)[0],403)
        dates=self.call(path,token,args)[1]["dates"];self.assertEqual(len(dates),1)
        review=self.call("/rest/v1/rpc/review_missed_prayer_promise",token,{**args,"p_source_day":dates[0]["source_day"]})[1]["candidate"]
        self.assertEqual(review["completed"],1)
        self.assertFalse(review["marks"][0]["within_window"])
        request={**args,"p_request_id":str(uuid4()),"p_evidence":review}
        confirm="/rest/v1/rpc/confirm_missed_prayer_promise"
        self.assertEqual(self.call(confirm,token,{**request,"p_evidence":{**review,"target":3}})[1]["outcome"],"changed")
        result=self.call(confirm,token,request);self.assertEqual(result[1]["outcome"],"saved");self.assertEqual(self.call(confirm,token,request),result)
        self.assertEqual(self.call(path,token,args)[1]["dates"],[])
        self.assertEqual(self.call("/rest/v1/promises",token)[1][0]["status"],"active")
        self.assertEqual(self.call("/rest/v1/promise_results",token)[1][0]["trust_delta"],0)

    def test_older_vow_personal_correction(self):
        from uuid import uuid4
        token,owner=self.login(fixture.REPEAT_USER);foreign,_=self.login(fixture.EXISTING)
        promise=next(p for p in self.call("/rest/v1/promises",token)[1] if p["check_type"]=="vow")
        row=self.call("/rest/v1/promise_results?promise_id=eq."+promise["id"],token)[1][0]
        state=self.call("/rest/v1/user_state",token)[1]
        args={"expected_owner":owner,"expected_zone":"UTC","expected_day":fixture.now().date().isoformat(),"expected_promise":promise["id"],"expected_result_id":row["id"],"expected_source_day":row["result_date"],"expected_result":row["result"],"expected_delta":row["trust_delta"],"request_id":str(uuid4())}
        path="/rest/v1/rpc/correct_older_vow_result"
        self.assertEqual(self.call(path,foreign,args)[0],403)
        self.assertNotEqual(self.call(path,token,{**args,"expected_delta":0})[0],200)
        receipt=self.call(path,token,args);self.assertEqual(receipt[0],200);self.assertEqual(receipt[1]["trust_delta"],0)
        self.assertEqual(self.call(path,token,args),receipt)
        self.assertNotEqual(self.call(path,token,{**args,"request_id":str(uuid4())})[0],200)
        self.assertEqual(self.call("/rest/v1/promise_results?promise_id=eq."+promise["id"],token)[1],[row])
        self.assertEqual(self.call("/rest/v1/vow_result_corrections?promise_id=eq."+promise["id"],token)[1],[receipt[1]])
        self.assertEqual(self.call("/rest/v1/user_state",token)[1],state)

    def test_multi_day_study_snapshot(self):
        from datetime import timedelta
        token,owner=self.login(fixture.EXISTING)
        foreign,_=self.login(fixture.REPEAT_USER)
        current=fixture.now().date()
        dates=[(current+timedelta(days=i)).isoformat() for i in (1,3)]
        args={"expected_owner":owner,"expected_zone":"UTC","expected_day":current.isoformat(),"target_days":dates[::-1]}
        path="/rest/v1/rpc/multi_day_study_slot_snapshot"
        status,data=self.call(path,token,args);self.assertEqual(status,200)
        self.assertEqual([x["day"] for x in data["snapshots"]],dates)
        self.assertEqual(data["snapshots"][0]["at"],data["snapshots"][1]["at"])
        self.assertEqual(self.call(path,foreign,args)[0],403)
        self.assertNotEqual(self.call(path,token,{**args,"target_days":[dates[0],dates[0]]})[0],200)

    def test_account_separation_and_unsupported_mutation(self):
        returning, owner = self.login(fixture.EXISTING)
        status, result = self.call("/auth/v1/signup", data={"email": fixture.FRESH, "password": fixture.PASSWORD})
        self.assertEqual(status, 200)
        fresh, fresh_owner = result["access_token"], result["user"]["id"]
        self.assertNotEqual(owner, fresh_owner)
        self.assertEqual(self.call("/rest/v1/profiles?user_id=eq."+owner, fresh)[0], 403)
        self.assertEqual(self.call("/rest/v1/rpc/unknown_mutation", fresh, {})[0], 404)
        self.assertEqual(self.call("/rest/v1/rpc/log_owned_event", fresh, {"expected_owner":owner,"p_client_event_id":"x"})[0],403)
        self.assertEqual(self.call("/rest/v1/profiles", fresh, {"nags_enabled":True,"onboarded_at":"now"}, "PATCH")[0], 400)
        setup_path="/rest/v1/profiles?user_id=eq."+fresh_owner+"&onboarded_at=is.null&select=user_id,onboarded_at,nags_enabled"
        setup={"display_name":"Cedar","timezone":"UTC","nags_enabled":False,"onboarded_at":"2026-12-23T12:00:00.000Z"}
        self.assertEqual(self.call("/rest/v1/profiles",fresh,setup,"PATCH")[0],403)
        self.assertEqual(self.call(setup_path,fresh,setup,"PATCH")[1],{"user_id":fresh_owner,"onboarded_at":setup["onboarded_at"],"nags_enabled":False})
        self.assertEqual(self.call(setup_path,fresh,{**setup,"display_name":"Stale","timezone":"Asia/Karachi"},"PATCH"),(200,None))
        self.assertEqual(self.call("/rest/v1/profiles",fresh)[1]["display_name"],"Cedar")
        date = fixture.now().date().isoformat()
        payload = {"expected_owner":fresh_owner,"expected_zone":"UTC","expected_today":date,"p_request_id":str(uuid.uuid4()),
                   "p_review":{"title":"Private","kind":"one_off","effort":1,"important":False,"clock":None,"duration":15,"days":None}}
        path="/rest/v1/rpc/save_reviewed_task_creation"
        first=self.call(path,fresh,payload)
        self.assertEqual(first[0],200)
        self.assertEqual(first,self.call(path,fresh,payload))
        self.assertEqual(self.call(path,returning,payload)[0],403)
        self.assertEqual(self.call(path,fresh,{**payload,"p_review":{**payload["p_review"],"title":"Changed"}})[0],400)
        rows = self.call("/rest/v1/task_occurrences?occurrence_date=eq."+date, fresh)[1]
        self.assertEqual(len(rows),1)
        tomorrow=(fixture.now().date()+fixture.timedelta(days=1)).isoformat()
        timed={**payload,"p_request_id":str(uuid.uuid4()),"p_review":{**payload["p_review"],"title":"Future clock","clock":"09:30","target_day":tomorrow}}
        saved=self.call(path,fresh,timed)
        self.assertEqual(saved[0],200)
        self.assertEqual(saved,self.call(path,fresh,timed))
        future_rows=self.call("/rest/v1/task_occurrences?occurrence_date=eq."+tomorrow,fresh)[1]
        self.assertEqual(len(future_rows),1)
        self.assertEqual(future_rows[0]["planned_clock"],"09:30")
        self.assertEqual(future_rows[0]["scheduled_at"],tomorrow+"T09:30:00+00:00")
        review_overlap={**timed,"p_request_id":str(uuid.uuid4()),"p_review":{**timed["p_review"],"title":"Overlap fixture","clock":"09:35","conflict_policy":"check"}}
        rejected=self.call(path,fresh,review_overlap)
        self.assertEqual(rejected[1]["outcome"],"conflict")
        self.assertEqual(rejected,self.call(path,fresh,review_overlap))
        status_path="/rest/v1/rpc/reviewed_task_creation_status"
        self.assertEqual(rejected,self.call(status_path,fresh,{"expected_owner":fresh_owner,"p_request_id":review_overlap["p_request_id"]}))
        allowed=self.call(path,fresh,{**review_overlap,"p_request_id":str(uuid.uuid4()),"p_review":{**review_overlap["p_review"],"conflict_policy":"allow"}})
        self.assertEqual(allowed[1]["outcome"],"saved")

        later=(fixture.now().date()+fixture.timedelta(days=8)).isoformat()
        saved_later=self.call(path,fresh,{**timed,"p_request_id":str(uuid.uuid4()),"p_review":{**timed["p_review"],"target_day":later,"title":"Later clock"}})
        self.assertEqual(saved_later[0],200)
        page_path="/rest/v1/rpc/later_agenda_snapshot"
        args={"expected_owner":fresh_owner,"expected_today":date,"expected_zone":"UTC","start_day":later,"end_day":later,"after_day":None,"after_id":None}
        page=self.call(page_path,fresh,args)
        self.assertEqual(page[0],200)
        self.assertEqual([row["title"] for row in page[1]["rows"]],["Later clock"])
        self.assertEqual(self.call(page_path,returning,args)[0],403)
        later_id=page[1]["rows"][0]["id"]
        review_path="/rest/v1/rpc/review_one_off_edit"
        review=self.call(review_path,fresh,{"expected_owner":fresh_owner,"expected_today":date,"expected_zone":"UTC","occurrence_id":later_id})
        self.assertEqual(review[0],200)
        edit={**{"expected_owner":fresh_owner,"expected_today":date,"expected_zone":"UTC","p_request_id":str(uuid.uuid4())},
              "p_source":review[1]["source"],"p_change":{"action":"edit","title":"Later revised","effort":3,"important":True,"minutes":25,"day":later,"clock":"11:45"}}
        save_path="/rest/v1/rpc/save_reviewed_one_off_edit"
        result=self.call(save_path,fresh,edit)
        self.assertEqual(result[0],200);self.assertEqual(result[1]["outcome"],"saved")
        self.assertEqual(result,self.call(save_path,fresh,edit))
        self.assertEqual(self.call(save_path,returning,edit)[0],403)
        self.assertEqual(self.call(page_path,fresh,args)[1]["rows"][0]["title"],"Later revised")


        receipt = {"p_occurrence_id":rows[0]["id"],"p_client_event_id":"r1"}
        self.assertEqual(self.call("/rest/v1/rpc/complete_occurrence",returning,receipt)[0],403)
        self.assertEqual(self.call("/rest/v1/task_occurrences",returning)[1],[])
        for _ in range(2):
            self.assertEqual(self.call("/rest/v1/rpc/complete_occurrence",fresh,receipt)[0],200)
        self.assertEqual(self.call("/rest/v1/user_state",fresh)[1]["coins"],0)
        self.assertEqual(self.call("/rest/v1/user_state",returning)[1]["coins"],0)
        self.assertEqual(self.call("/rest/v1/rpc/uncomplete_occurrence",fresh,{**receipt,"p_client_event_id":"r2"})[0],200)
        self.assertEqual(self.call("/rest/v1/user_state",fresh)[1]["coins"],0)


if __name__ == "__main__":
    unittest.main()
