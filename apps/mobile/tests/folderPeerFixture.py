"""Fictional loopback-only paired-folder contract. The real PostgreSQL
migration, not this fixture, is the authorization implementation."""
from datetime import timedelta
import base64, hashlib, re, uuid

def folder_peer_reply(owner, account, body, now):
    def reply(status, **fields):return {"owner_id":owner,"status":status,**fields},200
    def invalid(reason="Invalid peer request",code=400):return {"message":reason},code
    if set(body)!={"expected_owner","operation","request"} or body["expected_owner"]!=owner:return invalid("Exact owner required",403)
    op,req=body["operation"],body["request"]
    keys={"list":set(),"invite":{"generation","pair_id","scope_id","device_id","proof","invite_hash"},"join":{"pair_id","device_id","proof","join_proof"},"status":{"pair_id","device_id","proof"},"approve":{"pair_id","device_id","proof","receiver_id"},"revoke":{"pair_id"},"publish":{"pair_id","scope_id","device_id","proof","sequence","message_id","sealed"},"receive":{"pair_id","device_id","proof","sequence","message_id"},"discard":{"pair_id","device_id","proof","sequence","message_id"}}
    if not isinstance(op,str) or op not in keys or not isinstance(req,dict) or set(req)!=keys[op]:return invalid()
    for k in ("pair_id","scope_id","device_id","message_id","receiver_id"):
        if k in req:
            try:
                if not isinstance(req[k],str) or str(uuid.UUID(req[k]))!=req[k]:return invalid()
            except (ValueError,TypeError):return invalid()
    for k in ("proof","invite_hash","join_proof"):
        if k in req and (not isinstance(req[k],str) or not re.fullmatch(r"[0-9a-f]{64}",req[k])):return invalid()
    for k in ("sequence","generation"):
        if k in req and (type(req[k]) is not int or req[k]<(1 if k=="sequence" else 0) or req[k]>(1000000000 if k=="sequence" else 10**15)):return invalid()
    if "sealed" in req:
        try:
            if not isinstance(req["sealed"],str) or len(req["sealed"])>21884 or not re.fullmatch(r"[A-Za-z0-9+/]+={0,2}",req["sealed"]) or not 29<=len(base64.b64decode(req["sealed"],validate=True))<=16412:return invalid()
        except (ValueError,TypeError):return invalid()
    digest=lambda value:hashlib.sha256(value.encode()).hexdigest()
    e=account.setdefault("folder_peer",{"generation":0,"phase":"none","pair_id":None,"expires_at":None})
    def clear():
        generation=e["generation"]+1;e.clear();e.update(generation=generation,phase="none",pair_id=None,expires_at=None)
    if e["phase"]!="none" and e["expires_at"]<=now:clear()
    if e.get("message_outcome")=="pending" and e["pending_expires_at"]<=now:
        e.update(sealed=None,pending_expires_at=None,message_outcome="expired")
    stamp=lambda v:v.isoformat() if v else None
    if op=="list":return reply(e["phase"],generation=e["generation"],pair_id=e["pair_id"],expires_at=stamp(e["expires_at"]))
    if op=="invite":
        if e["phase"]!="none" or e["generation"]!=req["generation"]:return reply("changed")
        e.update(generation=e["generation"]+1,phase="invited",pair_id=req["pair_id"],scope_id=req["scope_id"],
                 sender_device=req["device_id"],sender_hash=digest(req["proof"]),receiver_device=None,receiver_hash=None,
                 invite_hash=req["invite_hash"],expires_at=now+timedelta(minutes=10),sequence=0,message_id=None,message_outcome=None,pending_expires_at=None,sealed=None,last_digest=None)
        role="sender"
    elif e["phase"]=="none" or e["pair_id"]!=req["pair_id"]:return reply("unavailable")
    elif op=="revoke":clear();return reply("revoked",pair_id=req["pair_id"])
    elif op=="join" and e["phase"]=="invited":
        if req["device_id"]==e["sender_device"] or digest(req["join_proof"])!=e["invite_hash"]:return reply("unavailable")
        e.update(phase="requested",receiver_device=req["device_id"],receiver_hash=digest(req["proof"]),invite_hash=None)
        role="receiver"
    else:
        role=next((v for v in ("sender","receiver") if e[v+"_device"]==req["device_id"] and e[v+"_hash"]==digest(req["proof"])),None)
        if not role:return reply("unavailable")
        if op=="join" and role!="receiver":return reply("unavailable")
        if op=="approve":
            if role!="sender" or e["phase"] not in ("requested","active") or req["receiver_id"]!=e["receiver_device"]:return reply("unavailable")
            if e["phase"]=="requested":e.update(phase="active",expires_at=now+timedelta(days=90))
        if op=="publish":
            if role!="sender" or e["phase"]!="active" or e["scope_id"]!=req["scope_id"]:return reply("unavailable")
            if req["sequence"]==e["sequence"] and req["message_id"]==e["message_id"] and digest(req["sealed"])==e["last_digest"]:status="known_message"
            elif e["message_outcome"]=="pending" or req["sequence"]!=e["sequence"]+1 or req["message_id"]==e["message_id"]:return reply("changed")
            else:
                e.update(sequence=req["sequence"],message_id=req["message_id"],sealed=req["sealed"],last_digest=digest(req["sealed"]),
                         message_outcome="pending",pending_expires_at=min(now+timedelta(minutes=10),e["expires_at"]))
                status="published"
        if op in ("receive","discard"):
            if e["phase"]!="active" or role!=("receiver" if op=="receive" else "sender") or e["message_outcome"]!="pending" or req["sequence"]!=e["sequence"] or req["message_id"]!=e["message_id"]:return reply("unavailable")
            sealed=e["sealed"];e.update(sealed=None,pending_expires_at=None,message_outcome="received" if op=="receive" else "discarded")
            if op=="receive":return reply("received",pair_id=e["pair_id"],scope_id=e["scope_id"],sequence=e["sequence"],message_id=e["message_id"],sealed=sealed)
            status="discarded"
    return reply(locals().get("status",e["phase"]),phase=e["phase"],role=role,pair_id=e["pair_id"],scope_id=e["scope_id"],receiver_id=e["receiver_device"],generation=e["generation"],expires_at=stamp(e["expires_at"]),sequence=e["sequence"],message_id=e["message_id"],message_outcome=e["message_outcome"],pending_expires_at=stamp(e["pending_expires_at"]))
