import {describe,it,expect} from 'vitest';
import {parseOpenTimeChat,parseWholeDayPlanningChat,inspectAgendaOpenTime,selectVerifiedOpenTime} from '../src/planner/agendaOpenTime';
import {parseAgendaPlanSnapshot,type AgendaPlanSource} from '../src/planner/agendaBatchSchedule';
import type {ProjectCard} from '../src/planner/projects';
const owner='00000000-0000-4000-8000-000000000801',today='2026-12-24',day='2026-12-25',zone='Asia/Karachi',now=new Date(today+'T10:00:00+05:00');
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const at=(d:string,t:string)=>new Date(d+'T'+t+':00+05:00').toISOString();
const row=(n:number,patch:Partial<AgendaPlanSource>={}):AgendaPlanSource=>({id:id(n),task_id:id(n+100),title:'Task '+n,day,clock:null,at:null,minutes:30,kind:'one_off',important:false,locked:false,virtual:false,...patch});
const snap=(rows:AgendaPlanSource[])=>parseAgendaPlanSnapshot({owner_id:owner,today,day,zone,at:now.toISOString(),rows},owner,today,day,zone)!;
describe('read-only saved-calendar openings',()=>{
 it('understands explicit availability questions without treating vague clocks as actual free time',()=>{
  expect(parseOpenTimeChat('When am I free tomorrow?')).toEqual({offset:1});
  expect(parseOpenTimeChat('Do I have overlapping commitments tomorrow?')).toEqual({offset:1,purpose:'conflicts'});
  expect(parseOpenTimeChat('Check time overlaps today')).toEqual({offset:0,purpose:'conflicts'});
  expect(parseOpenTimeChat('Move my overlapping commitments tomorrow')).toBeNull();
  expect(parseOpenTimeChat('Check my free time tomorrow from 8 am to 5 pm')).toEqual({offset:1,window:{start:'08:00',end:'17:00'}});
  expect(parseOpenTimeChat('Show my open time between 08:00 and 17:00')).toEqual({offset:0,window:{start:'08:00',end:'17:00'}});
  expect(parseOpenTimeChat('When am I free tomorrow from 8 to 5')).toBe('clarify');
  expect(parseOpenTimeChat('When am I free next week')).toBe('clarify');
  expect(parseOpenTimeChat('I have 25 minutes free')).toBeNull();
  expect(parseOpenTimeChat('Plan my day tomorrow')).toBeNull();
 });
 it('resolves exact or named dates across midnight without changing the requested day',()=>{
  const command='Check my free time on 2026-12-25 from 06:00 to 08:30';
  expect(parseOpenTimeChat(command,'2026-12-24')).toEqual({offset:1,window:{start:'06:00',end:'08:30'}});
  expect(parseOpenTimeChat(command,'2026-12-25')).toEqual({offset:0,window:{start:'06:00',end:'08:30'}});
  expect(parseOpenTimeChat('When am I free on December 30, 2026?','2026-12-24')).toEqual({offset:6});
  expect(parseOpenTimeChat('Check time overlaps on Friday','2026-12-24')).toEqual({offset:1,purpose:'conflicts'});
  for(const text of ['When am I free on 2026-12-23?','When am I free on 2026-12-31?','When am I free on 2027-02-30?','When am I free on Thursday?','When am I free on 2026-12-25 from 8 to 5?'])expect(parseOpenTimeChat(text,'2026-12-24'),text).toBe('clarify');
  expect(parseOpenTimeChat(command)).toBe('clarify');
  expect(parseWholeDayPlanningChat('Plan my day on 2026-12-25','2026-12-24')).toEqual({offset:1});
  expect(parseWholeDayPlanningChat('Plan my day on 2026-12-25','2026-12-25')).toEqual({offset:0});
  expect(parseWholeDayPlanningChat('Plan tasks + study on 30 Dec 2026','2026-12-24')).toEqual({offset:6});
  expect(parseWholeDayPlanningChat('Plan my day on 2026-12-31','2026-12-24')).toBe('clarify');
  expect(parseWholeDayPlanningChat('Plan my day from 6pm to 7pm','2026-12-24')).toBeNull();
 });
 it('subtracts union of fixed commitments, explicit rest and spacing without assigning untimed work',()=>{
  const s=snap([row(1),row(2,{minutes:null}),row(3,{title:'Class',kind:'routine',clock:'10:00',at:at(day,'10:00'),minutes:45}),row(4,{title:'Meeting',clock:'10:30',at:at(day,'10:30'),minutes:45})]);
  const before=JSON.stringify(s);
  const result=inspectAgendaOpenTime(s,now,{start:'09:00',end:'13:00',rest:15},[{id:'private',title:'Private reminder',starts_at:at(day,'12:00'),ends_at:at(day,'12:01'),domain:'medication'}]);
  if('error'in result)throw Error(result.error);
  expect(result.untimed).toBe(2);expect(result.untimedStudy).toBe(0);
  expect(result.gaps).toEqual([{startAt:at(day,'09:15'),endAt:at(day,'09:50'),minutes:35},{startAt:at(day,'11:25'),endAt:at(day,'11:50'),minutes:25},{startAt:at(day,'12:11'),endAt:at(day,'13:00'),minutes:49}]);
  expect(result.totalMinutes).toBe(109);expect(JSON.stringify(s)).toBe(before);
 });
 it('treats overnight carry and unknown times or durations conservatively; avoids invented openings',()=>{
  const overnight=row(5,{day:today,clock:'23:45',at:at(today,'23:45'),minutes:120});
  const result=inspectAgendaOpenTime(snap([overnight]),now,{start:'00:15',end:'03:00',rest:0},[]);
  if('error'in result)throw Error(result.error);
  expect(result.gaps).toEqual([{startAt:at(day,'01:55'),endAt:at(day,'03:00'),minutes:65}]);
  for(const invalid of [{...overnight,minutes:null},{...overnight,at:null}]){
   const uncertain=inspectAgendaOpenTime(snap([invalid]),now,{start:'00:15',end:'03:00',rest:0},[]);
   if('error'in uncertain)throw Error(uncertain.error);
   expect(uncertain.needsDetails).toEqual([invalid.title]);expect(uncertain.gaps).toEqual([]);
  }
  expect(inspectAgendaOpenTime(snap([overnight]),now,{start:'00:15',end:'03:00',rest:10},[])).toEqual({error:'Your rest overlaps a saved commitment. Choose another start or rest length.'});
 });
 it('does not confuse a paused focus timer and unplanned study with busy clock reservations',()=>{
  const s={...snap([]),day:today},card:ProjectCard={id:id(20),title:'Exam',kind:'exam',dueDate:day,nextStep:'',progress:[],studyPlan:{sessions:[{id:'s',day:today,topic:'Review',minutes:15,onAgenda:true,complete:false}],targetMinutes:15},focusSession:{id:'f',minutes:15,remainingMs:900000,endAtMs:null}};
  const result=inspectAgendaOpenTime(s,now,{start:'10:15',end:'11:00',rest:5},[],[card]);
  if('error'in result)throw Error(result.error);
  expect(result.untimedStudy).toBe(1);expect(result.totalMinutes).toBe(40);
  expect(inspectAgendaOpenTime(s,now,{start:'10:15',end:'11:00',rest:5},[],[{...card,focusSession:{...card.focusSession!,endAtMs:now.getTime()+900000}}])).toHaveProperty('error');
 });
 it('converts only the same freshly confirmed opening to editable profile-wall hours, with no duplicated rest',()=>{
  const window={start:'08:00',end:'12:00',rest:10};
  const s=snap([row(1,{clock:'10:00',at:at(day,'10:00'),minutes:45})]);
  const initial=inspectAgendaOpenTime(s,now,window,[]);
  if('error'in initial)throw Error(initial.error);
  const chosen=initial.gaps[0];
  const next=inspectAgendaOpenTime({...s,at:new Date(+now+60000).toISOString()},new Date(+now+60000),window,[]);
  if('error'in next)throw Error(next.error);
  expect(selectVerifiedOpenTime(initial,chosen,next,new Date(+now+60000))).toEqual({start:'08:10',end:'09:50',rest:0});
  expect(selectVerifiedOpenTime(initial,{...chosen,minutes:99},next,now)).toBeNull();
  expect(selectVerifiedOpenTime(initial,chosen,{...next,gaps:[]},now)).toBeNull();
  expect(selectVerifiedOpenTime(initial,chosen,{...next,needsDetails:['Unknown task']},now)).toBeNull();
  expect(selectVerifiedOpenTime(initial,chosen,{...next,day:today},now)).toBeNull();
  expect(selectVerifiedOpenTime(initial,chosen,next,new Date(+now+301000))).toBeNull();
  expect(selectVerifiedOpenTime(initial,chosen,{...next,window:{...window,rest:0}},now)).toBeNull();
 });
 it('does not report elapsed, invalid or DST-shifted windows',()=>{
  expect(inspectAgendaOpenTime(snap([]),new Date('2026-12-25T12:00:00+05:00'),{start:'09:00',end:'13:00',rest:0},[])).toHaveProperty('error');
  expect(inspectAgendaOpenTime(snap([]),now,{start:'09:00',end:'09:00',rest:0},[])).toHaveProperty('error');
  const dst={...snap([]),today:'2026-03-07',day:'2026-03-08',zone:'America/New_York',at:'2026-03-07T16:00:00.000Z'};
  expect(inspectAgendaOpenTime(dst,new Date(dst.at),{start:'01:00',end:'04:00',rest:0},[])).toHaveProperty('error');
 });
});
