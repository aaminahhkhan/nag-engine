import {describe,it,expect} from 'vitest';
import {inspectAgendaConflicts,relatedAgendaConflicts,parseAgendaPlanSnapshot,type AgendaPlanSource,type NamedStudyBlock} from '../src';
const owner='00000000-0000-4000-8000-000000000801',today='2026-12-24',day='2026-12-25',zone='Asia/Karachi',now=new Date(today+'T10:00:00+05:00');
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const at=(d:string,t:string)=>new Date(d+'T'+t+':00+05:00').toISOString();
const row=(n:number,patch:Partial<AgendaPlanSource>={}):AgendaPlanSource=>({id:id(n),task_id:id(n+100),title:'Task '+n,day,clock:null,at:null,minutes:30,kind:'one_off',important:false,locked:false,virtual:false,...patch});
const snap=(rows:AgendaPlanSource[],target=day)=>parseAgendaPlanSnapshot({owner_id:owner,today,day:target,zone,at:now.toISOString(),rows},owner,today,target,zone)!;
const block=(i:string,clock:string,end:string,domain:NamedStudyBlock['domain']='study'):NamedStudyBlock=>({id:i,title:i,starts_at:at(day,clock),ends_at:at(day,end),domain});
describe('saved calendar overlap review',()=>{
 it('counts all pair intersections, no adjacent buffer conflict, no untimed tasks, redacts private names',()=>{
  const snapshot=snap([row(1,{title:'Class',clock:'10:00',at:at(day,'10:00'),minutes:45}),row(2,{title:'Task',clock:'10:30',at:at(day,'10:30'),minutes:15}),row(3,{clock:'10:45',at:at(day,'10:45'),minutes:15}),row(4)]);
  const blocks=[{...block('study','10:20','10:35'),domain:undefined},block('SECRET private label','10:42','10:43','medication'),block('rest','12:00','12:30','rest')];
  const before=JSON.stringify([snapshot,blocks]),result=inspectAgendaConflicts(snapshot,now,blocks);
  if('error'in result)throw Error(result.error);
  expect(result.timedCount).toBe(6);expect(result.pairCount).toBe(5);
  expect(result.conflicts.map(p=>[p.first.title,p.second.title,p.startAt,p.endAt])).toEqual([
   ['Class','study',at(day,'10:20'),at(day,'10:35')],['Class','Task',at(day,'10:30'),at(day,'10:45')],['study','Task',at(day,'10:30'),at(day,'10:35')],['Class','Private reminder',at(day,'10:42'),at(day,'10:43')],['Task','Private reminder',at(day,'10:42'),at(day,'10:43')]
  ]);
  expect(result.conflicts.find(p=>p.second.source==='private')?.second.title).toBe('Private reminder');expect(result.conflicts[0].second.source).toBe('study');expect(JSON.stringify(result)).not.toContain('SECRET private label');expect(result.needsDetails).toEqual([]);expect(JSON.stringify([snapshot,blocks])).toBe(before);
 });
 it('clips yesterday carry-in, completed/elapsed time and next-date overlap to selected remaining hours',()=>{
  const snapshot=snap([row(1,{day:today,clock:'23:30',at:at(today,'23:30'),minutes:90}),row(2,{clock:'00:30',at:at(day,'00:30'),minutes:60})]);
  const result=inspectAgendaConflicts(snapshot,now,[]);
  if('error'in result)throw Error(result.error);
  expect(result.conflicts[0]).toMatchObject({startAt:at(day,'00:30'),endAt:at(day,'01:00')});
  const todayResult=inspectAgendaConflicts(snap([row(1,{day:today,clock:'09:00',at:at(today,'09:00'),minutes:30}),row(2,{day:today,clock:'09:30',at:at(today,'09:30'),minutes:60}),row(3,{day:today,clock:'10:00',at:at(today,'10:00'),minutes:15})],today),now,[]);
  expect(todayResult).toMatchObject({timedCount:2,pairCount:1,conflicts:[{startAt:at(today,'10:00'),endAt:at(today,'10:15')}]});
 });
 it('shows incomplete details rather than concluding no overlaps; rejects duplicate IDs, invalid times and DST day',()=>{
  const result=inspectAgendaConflicts(snap([row(1,{clock:'10:00',at:at(day,'10:00'),minutes:null}),row(2,{clock:'10:15',at:null})]),now,[]);
  expect(result).toMatchObject({pairCount:0,needsDetails:[{id:id(1),title:'Task 1'},{id:id(2),title:'Task 2'}]});
  expect(inspectAgendaConflicts(snap([]),now,[block('dup','10:00','11:00'),block('dup','10:30','11:30')])).toHaveProperty('error');
  expect(inspectAgendaConflicts(snap([]),now,[block('reversed','11:00','10:00')])).toHaveProperty('error');
  const dst={...snap([]),today:'2026-03-07',day:'2026-03-08',zone:'America/New_York',at:'2026-03-07T16:00:00.000Z'};
  expect(inspectAgendaConflicts(dst,new Date(dst.at),[])).toHaveProperty('error');
 });
 it('bounds rendered intersection list but retains exact total for overlapping saved rows',()=>{
  const snapshot=snap(Array.from({length:50},(_,i)=>row(i,{clock:'10:00',at:at(day,'10:00'),minutes:30})));
  const result=inspectAgendaConflicts(snapshot,now,[]);
  if('error'in result)throw Error(result.error);
  expect(result.pairCount).toBe(1225);expect(result.conflicts).toHaveLength(20);expect(result.timedCount).toBe(50);
  expect(result.participants).toHaveLength(50);expect(result.participants.every(p=>p.overlapCount===49)).toBe(true);
  expect(relatedAgendaConflicts(result,id(49))).toHaveLength(49);expect(relatedAgendaConflicts(result,'unknown')).toEqual([]);
 });
 it('indexes all exact participants including disjoint late pairs, clipped private intervals and missing details',()=>{
  const snapshot=snap([...Array.from({length:30},(_,i)=>row(i,{clock:'10:00',at:at(day,'10:00'),minutes:30})),
   row(50,{clock:'15:00',at:at(day,'15:00'),minutes:60}),row(51,{clock:'15:30',at:at(day,'15:30'),minutes:30}),
   row(52,{clock:'16:00',at:at(day,'16:00'),minutes:30}),
   ...Array.from({length:13},(_,i)=>row(60+i,{clock:'17:00',at:at(day,'17:00'),minutes:null}))]);
  const result=inspectAgendaConflicts(snapshot,now,[block('Secret medicine','10:15','10:16','medication')]);
  if('error'in result)throw Error(result.error);
  expect(result.pairCount).toBe(466);expect(result.participants.length).toBe(33);expect(result.needsDetails.length).toBe(13);
  expect(relatedAgendaConflicts(result,id(51))).toMatchObject([{first:{id:id(51)},second:{id:id(50)},startAt:at(day,'15:30'),endAt:at(day,'16:00')}]);
  expect(result.conflicts.some(p=>p.first.id===id(51)||p.second.id===id(51))).toBe(false);
  expect(relatedAgendaConflicts(result,id(0))).toHaveLength(30);
  expect(JSON.stringify(result)).not.toContain('Secret medicine');
  expect(result.participants.some(p=>p.id===id(52))).toBe(false);
 });
 it('matches brute force interval counts on irregular clocks and bounds 2000 simultaneous rows',()=>{
  const rows=Array.from({length:150},(_,i)=>{const m=(i*37)%500,clock=String(8+Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');return row(i,{clock,at:at(day,clock),minutes:1+(i*19)%90});});
  const r=inspectAgendaConflicts(snap(rows),now,[]);if('error'in r)throw Error(r.error);
  const counts=rows.map(a=>rows.filter(b=>a.id!==b.id&&Date.parse(a.at!)<Date.parse(b.at!)+b.minutes!*60000&&Date.parse(b.at!)<Date.parse(a.at!)+a.minutes!*60000).length);
  expect(r.pairCount).toBe(counts.reduce((a,b)=>a+b,0)/2);
  for(const [i,count] of counts.entries()){expect(r.participants.find(p=>p.id===id(i))?.overlapCount??0).toBe(count);expect(relatedAgendaConflicts(r,id(i))).toHaveLength(count);}
  const large=inspectAgendaConflicts(snap(Array.from({length:2000},(_,i)=>row(i,{clock:'10:00',at:at(day,'10:00'),minutes:30}))),now,[]);
  if('error'in large)throw Error(large.error);
  expect(large.pairCount).toBe(1999000);expect(large.conflicts).toHaveLength(20);expect(large.participants).toHaveLength(2000);expect(relatedAgendaConflicts(large,id(1999))).toHaveLength(1999);
 });
});
