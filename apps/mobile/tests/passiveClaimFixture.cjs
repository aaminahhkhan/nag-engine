const assert=require('node:assert/strict');
const allowed=new Set(['B1_task_due_at_time','B1_task_due_unmarked','B3_evening_review','B6_morning_review']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function passiveClaimFixture(owner){
 const claims=new Map(),ids=new Set(),requests=[];
 return {claims,requests,claim(args){
  assert.deepEqual(Object.keys(args),['p_request']);
  const r=args.p_request;
  assert.deepEqual(Object.keys(r).sort(),['owner_id','claim_id','day','zone','rule_id','reminder_key','target'].sort());
  assert.equal(r.owner_id,owner);assert.match(r.claim_id,uuid);assert(allowed.has(r.rule_id));
  assert.match(r.day,/^\d{4}-\d\d-\d\d$/);assert.equal(typeof r.zone,'string');
  const t=r.target;
  if(r.rule_id.startsWith('B1_')){
   assert.deepEqual(Object.keys(t).sort(),['kind','task_id','occurrence_id','start_ms','deferred'].sort());
   assert.equal(t.kind,'task');assert.match(t.task_id,uuid);assert.match(t.occurrence_id,uuid);
   assert(Number.isSafeInteger(t.start_ms));assert.equal(typeof t.deferred,'boolean');
   assert.equal(r.reminder_key,JSON.stringify([t.task_id,t.occurrence_id,t.start_ms]));
  }else{
   const morning=r.rule_id==='B6_morning_review';
   assert.deepEqual(Object.keys(t).sort(),(morning?['kind','clock','at_ms']:['kind','clock','at_ms','total','pending']).sort());
   assert.equal(t.kind,morning?'morning':'evening');assert.match(t.clock,/^\d\d:\d\d$/);assert(Number.isSafeInteger(t.at_ms));
   assert.equal(r.reminder_key,(morning?'morning-review/':'evening-review/')+r.day);
   if(!morning){assert(Number.isSafeInteger(t.total));assert(Number.isSafeInteger(t.pending));}
  }
  requests.push(r);
  const key=JSON.stringify([r.rule_id,r.reminder_key]);
  if(ids.has(r.claim_id)||claims.has(key))return {...r,outcome:'already_claimed'};
  const used=[...claims.values()].filter(c=>c.day===r.day&&c.rule_id===r.rule_id).length;
  if(used>=(r.rule_id.startsWith('B1_')?4:1))return {...r,outcome:'daily_cap'};
  ids.add(r.claim_id);claims.set(key,r);return {...r,outcome:'claimed'};
 }};
}
module.exports={passiveClaimFixture};
