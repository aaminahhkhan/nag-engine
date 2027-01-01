import {describe,it,expect} from 'vitest';
import {inspectNowPlan,nowPlanIntent,parseAgendaPlanSnapshot,type AgendaPlanSnapshot,type AgendaPlanSource,type ProjectCard,type NamedStudyBlock} from '../src';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),today='2026-12-23',owner=id(1),now=new Date(today+'T11:00:00Z');
const row=(n:number,clock:string|null,minutes:number|null,extra:Partial<AgendaPlanSource>={}):AgendaPlanSource=>({id:id(100+n),task_id:id(200+n),title:'Task '+n,day:today,clock,at:clock?today+'T'+clock+':00Z':null,minutes,kind:'one_off',important:false,locked:false,virtual:false,...extra});
const snapshot=(rows:AgendaPlanSource[]):AgendaPlanSnapshot=>({owner_id:owner,today,day:today,zone:'UTC',at:now.toISOString(),rows});
const block=(id:string,title:string,start:string,end:string,domain:NamedStudyBlock['domain']='personal'):NamedStudyBlock=>({id,title,starts_at:today+'T'+start+':00Z',ends_at:today+'T'+end+':00Z',domain});
const exam:ProjectCard={id:'exam',kind:'exam',title:'Networks',dueDate:'2026-12-24',nextStep:'',progress:[],studyPlan:{targetMinutes:50,sessions:[{id:'s1',day:today,topic:'Sockets',minutes:20,plannedTime:'11:15',complete:false,onAgenda:false},{id:'s2',day:today,topic:'TCP',minutes:30,complete:false,onAgenda:true}]}};
describe('read-only now and next',()=>{
 it('recognizes explicit everyday questions, never free-duration, tomorrow or mutation',()=>{
  for(const text of ['What should I do now?','What can I do right now?','What’s on my schedule now?','What’s next today?','Show my now & next','Check my current commitments'])expect(nowPlanIntent(text)).toBe(true);
  for(const text of ['I have 25 minutes free','What should I do in 20 minutes?','What should I do tomorrow?','Move my task to now','What is due today?','I want to rest now','Can we talk now?'])expect(nowPlanIntent(text)).toBe(false);
 });
 it('keeps concurrent saved current and same-start next, old pending and untimed separate',()=>{
  const plan=inspectNowPlan(snapshot([row(1,'10:55',25),row(2,'11:15',15),row(3,'09:00',20),row(4,null,25),row(5,'12:30',10)]),[exam],[block('rest','Rest','10:50','11:20','rest')],now)!;
  expect(plan.current.map(x=>x.title)).toEqual(['Rest','Task 1']);
  expect(plan.next.map(x=>x.title)).toEqual(['Task 2','Sockets']);
  expect(plan.next.find(x=>x.title==='Sockets')?.detail).toContain('Card only');
  expect([plan.pastOpenTasks,plan.untimedTasks,plan.untimedStudy]).toEqual([1,1,1]);
  expect(plan.needsReview).toBe(0);expect(plan.nextOverlapsCurrent).toBe(true);
  expect(plan.validUntil).toBe(+now+120000);
 });
 it('never invents missing endpoints or exposes private reminder timing or identity',()=>{
  const secret='DO NOT SHOW MEDICINE';
  const plan=inspectNowPlan(snapshot([row(1,'10:55',null),row(2,'12:00',null),row(3,'11:15',20,{at:null}),row(4,'12:00',20,{at:today+'T13:00:00Z'})]),[],[block('SECRET ID',secret,'10:59','11:01','medication')],now)!;
  expect(plan.current).toEqual([{key:'private:0',title:'Private time',type:'private',detail:'Details stay in Private reminders.',start:null,end:null}]);
  expect(plan.next[0]).toMatchObject({title:'Task 2',end:null});
  expect(plan.needsReview).toBe(4);
  expect(JSON.stringify(plan)).not.toMatch(/DO NOT SHOW|SECRET ID|10:59/);
  expect(plan.validUntil).toBe(+new Date(today+'T11:01:00Z'));
 });
 it('does not count projected repeats as a saved checkmark, handles overnight, focus and boundary',()=>{
  const previous='2026-12-22';
  const carry=row(1,'23:30',720,{day:previous,at:previous+'T23:30:00Z'});
  const virtual=row(2,'11:01',20,{kind:'routine',task_id:id(222),id:'routine:'+id(222)+':'+today,virtual:true});
  const focus={...exam,focusSession:{id:'focus',minutes:15,remainingMs:120_000,endAtMs:+now+120_000}};
  const plan=inspectNowPlan(snapshot([carry,virtual]),[focus],[],now)!;
  expect(plan.current[0].title).toBe('Task 1');
  expect(plan.next[0].detail).toContain('not a saved checkmark');
  expect(plan.runningFocus).toBe(1);
  expect(plan.validUntil).toBe(+now+60_000);
  expect(inspectNowPlan({...snapshot([]),at:today+'T10:50:00Z'},[],[],now)).toBeNull();
  expect(inspectNowPlan(snapshot([]),[],[],new Date('2026-12-24T00:00:00Z'))).toBeNull();
  expect(parseAgendaPlanSnapshot({...snapshot([]),owner_id:id(9)},owner,today,today,'UTC')).toBeNull();
 });
 it('bounds long current groups without fabricating totals, no private clock in next',()=>{
  const plan=inspectNowPlan(snapshot(Array.from({length:10},(_,i)=>row(i,'10:55',25))),[],[block('private','Secret','11:10','11:11','medication')],now)!;
  expect(plan.currentCount).toBe(10);expect(plan.current.length).toBe(3);expect(plan.next[0]).toMatchObject({type:'private',start:null,end:null,title:'Private time'});
 });
});
