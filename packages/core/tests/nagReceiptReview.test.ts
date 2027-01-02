import {describe,it,expect} from 'vitest';
import {chatNagReceiptIntent,makeNagReceiptScope,nagReceiptLowerBound,buildNagReceiptReview,NAG_RECEIPT_QUERY_LIMIT,type NagReceiptRow} from '../src';
const owner='owner',day='2026-12-23',zone='Asia/Karachi',now=new Date('2026-12-23T11:00:00Z'),scope=makeNagReceiptScope(owner,day,zone,now)!;
const uuid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function row(n:number,rule='B1_task_due_at_time',at='2026-12-23T10:00:00Z',seq=uuid(n+100),index='0'):NagReceiptRow{return{id:uuid(n),user_id:owner,client_event_id:uuid(n+1000),type:'nag_shown',screen:'home',occurred_at:at,rule_id:rule,sequence_id:seq,sequence_started_at:at,beat_index:index,deferred:null};}
describe('saved in-app receipt explanation',()=>{
 it('keeps ordinary chat and phone reminder questions separate',()=>{
  for(const v of ['Why did you nag me?','Explain my recent X nudges','Show latest in-app messages','Why did X show that nudge?'])expect(chatNagReceiptIntent(v)).toBe('review');
  expect(chatNagReceiptIntent('Why did X say that?')).toBe('clarify');expect(chatNagReceiptIntent('Why did you nag me about my medicine?')).toBe('clarify');
  for(const v of ['Why did you say that?','Why didn’t you remind me about my medication?','Check study reminder for Arrays','Remind me to study'])expect(chatNagReceiptIntent(v)).toBeNull();
 });
 it('groups actual saved beats and explains only the recorded rule',()=>{
  const first=row(1,'B1_task_due_unmarked','2026-12-23T10:00:00Z',uuid(22));
  const later={...row(2,'B1_task_due_unmarked','2026-12-23T10:00:03Z',uuid(22),'1'),sequence_started_at:first.sequence_started_at};
  const poke=row(3,'A1_poke_flat','2026-12-23T10:01:00Z');
  const result=buildNagReceiptReview([poke,later,first],scope)!;
  expect(result.items.map(i=>[i.label,i.beats,i.time])).toEqual([['Poke response',1,'15:01:00'],['After-task check-in',2,'15:00:03']]);
  expect(result.items[1].reason).toContain('not whether you were actually working');
  expect(JSON.stringify(result)).not.toContain(uuid(22));expect(JSON.stringify(result)).not.toContain('B1_task_due_unmarked');
 });
 it('keeps private and unknown rules neutral without exposing raw values',()=>{
  const p=row(1,'E1_prayer_early_mark'),unknown=row(2,'__proto__'),legacy={...row(3),sequence_id:null,sequence_started_at:null,beat_index:null};
  const r=buildNagReceiptReview([legacy,unknown,p],scope)!;
  expect(r.items.map(i=>i.label)).toEqual(['Older saved X message','Saved X message','Private check-in']);
  expect(JSON.stringify(r)).not.toContain('prayer');expect(r.items[1].reason).toContain('won’t guess');
 });
 it('refuses corrupted, foreign, future, duplicate and unordered receipts rather than guessing',()=>{
  const a=row(1),b=row(2,'A1_poke_flat','2026-12-23T10:01:00Z');
  for(const rows of [[{...a,user_id:'other'}],[{...a,type:'notification'}],[a,a],[a,b],[{...a,occurred_at:'2026-12-23T11:01:00Z'}],[{...a,id:'bad'}],[{...a,beat_index:'-1'}],[{...a,sequence_id:'bad'}],[{...a,sequence_started_at:'2026-12-23T10:01:00Z'}],[{...b,sequence_id:a.sequence_id,sequence_started_at:a.sequence_started_at},a]])expect(buildNagReceiptReview(rows,scope)).toBeNull();
  expect(buildNagReceiptReview([a],{...scope,day:'bad'})).toBeNull();
  expect(makeNagReceiptScope(owner,day,'not-a-zone',now)).toBeNull();
 });
 it('keeps profile day precise, empty honest and bounded rows limited',()=>{
  const local=makeNagReceiptScope(owner,day,'Asia/Karachi',new Date('2026-12-22T19:30Z'))!;
  expect(nagReceiptLowerBound(local)).toBe('2026-12-22T00:00:00.000Z');
  expect(buildNagReceiptReview([row(1,'A1_poke_flat','2026-12-22T18:59:00Z')],local)?.items).toEqual([]);
  expect(buildNagReceiptReview([row(2,'A1_poke_flat','2026-12-22T19:10:00Z')],local)?.items[0].time).toBe('00:10:00');
  expect(buildNagReceiptReview([],scope)?.items).toEqual([]);
  const rows=Array.from({length:NAG_RECEIPT_QUERY_LIMIT},(_,i)=>row(i+1));const r=buildNagReceiptReview(rows,scope)!;
  expect(r.items).toHaveLength(6);expect(r.limited).toBe(true);
 });
});
