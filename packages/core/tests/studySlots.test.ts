import {describe,it,expect} from 'vitest';
import {delayedStudyChoices,proposeDelayedStudySlot,applyDelayedStudySlot,proposeStudySlots,applyStudySlots,parseStudySlotSnapshot,parseStudySlotBatchSnapshot,proposeStudySlotBatch,applyStudySlotBatch,studySlotDay,studySlotExamChoices,resolveChatNamedStudyWindow,computeStudyReminderPlan,interpretPlannerMessage,nextStudyForChat,chatActionReply,type ProjectCard,type StudySlotSnapshot,type StudySession} from '../src';
const day='2026-12-23',zone='Asia/Karachi',now=new Date(day+'T10:00Z');
const snapshot:StudySlotSnapshot={day,zone,at:now.toISOString(),tasks:[{id:'tuition',day,clock:'16:00',at:day+'T11:00Z',minutes:30}]};
const window={start:'15:30',end:'18:10'};
const item=(id:string,minutes:number,more:Partial<StudySession>={}):StudySession=>({id,day,minutes,topic:id,complete:false,onAgenda:true,...more});
const card=(id:string,deadline:string,sessions:StudySession[]):ProjectCard=>({id,title:id,kind:'exam',dueDate:deadline,nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions}});
const cards=[card('later','2027-01-12',[item('later',35)]),card('urgent','2026-12-30',[item('first',25),item('second',25),item('fixed',20,{plannedTime:'17:20',onAgenda:false}),item('not-linked',15,{onAgenda:false})])];
const breaks=[{id:'rest',title:'Rest',starts_at:day+'T11:45Z',ends_at:day+'T12:00Z'}];
describe('reviewed quiet study slots',()=>{
 it('works around current tasks, even hidden timed study and rest, retaining unscheduled work',()=>{
  const p=proposeStudySlots(cards,snapshot,window,breaks,now);
  expect(p).toMatchObject({slots:[{sessionId:'first',time:'15:30'},{sessionId:'second',time:'17:40'}],left:1});
  // The plan does not implicitly fill untimed unrelated tasks or create alarms.
  if('error'in p)throw Error(p.error);
  const next=applyStudySlots(cards,snapshot,window,breaks,now,[p.slots[0]])!;
  expect(next[1].studyPlan?.sessions[0]).toMatchObject({plannedTime:'15:30',reminderTime:null});
  expect(next[1].studyPlan?.sessions[1]).toBe(cards[1].studyPlan?.sessions[1]);
  expect(computeStudyReminderPlan(next,'owner',now,{enabled:true,timeZone:zone}).items).toEqual([]);
 });
 it('lets an exact chosen later exam take the only fitting slot without changing the deadline or other blocks',()=>{
  const available={...snapshot,tasks:[]},fit={start:'15:30',end:'16:10'};
  const eligible=studySlotExamChoices(cards,[day]);
  expect(eligible).toEqual([{cardId:'urgent',title:'urgent',deadline:'2026-12-30',sessions:2,minutes:50},{cardId:'later',title:'later',deadline:'2027-01-12',sessions:1,minutes:35}]);
  expect(proposeStudySlots(cards,available,fit,[],now)).toMatchObject({slots:[{cardId:'urgent',sessionId:'first',time:'15:30'}],left:2});
  const chosen={...fit,preferredExamId:'later'},p=proposeStudySlots(cards,available,chosen,[],now);
  if('error'in p)throw Error(p.error);
  expect(p).toMatchObject({slots:[{cardId:'later',sessionId:'later',time:'15:30'}],left:2});
  expect(applyStudySlots(cards,available,fit,[],now,p.slots)).toBeNull();
  const result=applyStudySlots(cards,available,chosen,[],now,p.slots)!;
  expect(result[0].dueDate).toBe(cards[0].dueDate);expect(result[0].studyPlan?.sessions[0]).toMatchObject({plannedTime:'15:30',reminderTime:null,complete:false});expect(result[1]).toBe(cards[1]);
  const archived=cards.map(c=>c.id==='later'?{...c,completed:true}:c);
  expect(proposeStudySlots(archived,available,chosen,[],now)).toHaveProperty('error');
  expect(applyStudySlots(archived,available,chosen,[],now,p.slots)).toBeNull();
  expect(proposeStudySlots([...cards,cards[0]],available,chosen,[],now)).toHaveProperty('error');
  expect(proposeStudySlots(cards,available,{...fit,preferredExamId:'unknown'},[],now)).toHaveProperty('error');
  const focused=cards.map(c=>c.id==='later'?{...c,focusSession:{id:'running',minutes:35,remainingMs:1000,endAtMs:null,studyTarget:c.studyPlan!.sessions[0],zone}}:c);
  expect(studySlotExamChoices(focused,[day]).map(c=>c.cardId)).toEqual(['urgent']);
  expect(proposeStudySlots(focused,available,chosen,[],now)).toHaveProperty('error');
 });
 it('refuses missing durations and unresolved clocks, stale day, DST and past times',()=>{
  expect(proposeStudySlots(cards,{...snapshot,tasks:[{...snapshot.tasks[0],minutes:null}]},window,[],now)).toHaveProperty('error');
  expect(proposeStudySlots(cards,{...snapshot,tasks:[{...snapshot.tasks[0],at:null}]},window,[],now)).toHaveProperty('error');
  expect(proposeStudySlots(cards,snapshot,{start:'14:00',end:'15:30'},[],now)).toHaveProperty('error');
  expect(proposeStudySlots(cards,snapshot,window,[],new Date('2026-12-24T00:00Z'))).toHaveProperty('error');
  const dst={day:'2026-03-08',zone:'America/Los_Angeles',at:'2026-03-08T08:00Z',tasks:[]};
  expect(proposeStudySlots([],dst,{start:'01:30',end:'03:30'},[],new Date(dst.at))).toHaveProperty('error');
 });
 it('rejects stale commitment or topic, duplicate review and past selected slot',()=>{
  const p=proposeStudySlots(cards,snapshot,window,breaks,now);if('error'in p)throw Error(p.error);
  const changes={...snapshot,tasks:[...snapshot.tasks,{id:'new',day,clock:'15:30',at:day+'T10:30Z',minutes:25}]};
  expect(applyStudySlots(cards,changes,window,breaks,now,p.slots)).toBeNull();
  const changed=structuredClone(cards);changed[1].studyPlan!.sessions[0].topic='new topic';
  expect(applyStudySlots(changed,snapshot,window,breaks,now,p.slots)).toBeNull();
  expect(applyStudySlots(cards,snapshot,window,breaks,now,[p.slots[0],p.slots[0]])).toBeNull();
  expect(applyStudySlots(cards,snapshot,window,breaks,new Date(day+'T10:31Z'),p.slots)).toBeNull();
 });
 it('checks owner, day, zone and malformed rows',()=>{
  const raw={owner_id:'a',...snapshot};
  expect(parseStudySlotSnapshot(raw,'a',day,zone)).toEqual(snapshot);
  expect(parseStudySlotSnapshot(raw,'b',day,zone)).toBeNull();
  expect(parseStudySlotSnapshot({...raw,tasks:[snapshot.tasks[0],snapshot.tasks[0]]},'a',day,zone)).toBeNull();
 });
});


describe('X routes explicit quiet study requests without scheduling',()=>{
 it('pre-fills explicit today and tomorrow 24-hour windows and leaves negation or mixed-date requests alone',()=>{
  expect(interpretPlannerMessage('Plan quiet study time')).toEqual({kind:'study_slots'});
  expect(interpretPlannerMessage('Please plan my study today from 16:30 to 19:40.')).toEqual({kind:'study_slots',window:{start:'16:30',end:'19:40'}});
  expect(interpretPlannerMessage('Plan study tomorrow from 16:30 to 19:40')).toEqual({kind:'study_slots',window:{start:'16:30',end:'19:40',dayOffset:1}});
  expect(interpretPlannerMessage('Plan my study today from 4:30 pm to 7:40PM')).toEqual({kind:'study_slots',window:{start:'16:30',end:'19:40'}});
  expect(interpretPlannerMessage('Plan study tomorrow from noon to 2 pm')).toEqual({kind:'study_slots',window:{start:'12:00',end:'14:00',dayOffset:1}});
  for(const input of ['Plan study from 7pm to 4pm','Plan study from 4 to 7pm','Plan study from 13pm to 7pm','Do not plan study','Plan study tomorrow from 16:30 to 19:40 today','Plan study from 25:00 to 19:40','Plan study from 4 to 7'])expect(interpretPlannerMessage(input).kind).not.toBe('study_slots');
  const first=chatActionReply({kind:'study_slots_review'},[]);
  expect(chatActionReply({kind:'study_slots_review'},[first])).not.toBe(first);
 });
 it('orders timed study before untimed sessions on the same day',()=>{
  const c=[card('exam','2027-01-01',[item('Z',30,{plannedTime:'17:00'}),item('A',30),item('B',25,{plannedTime:'15:00'})])];
  expect(nextStudyForChat(c,day).next?.session.id).toBe('B');
 });
});

describe('future quiet study review',()=>{
 const future='2026-12-25',prev='2026-12-24';
 const futureCards=[card('exam','2027-01-01',[item('current',30),item('first',25,{day:future}),item('second',25,{day:future}),item('prior',60,{day:prev,plannedTime:'23:45',onAgenda:false})])];
 const tomorrow:StudySlotSnapshot={day:future,today:day,zone,at:now.toISOString(),tasks:[{id:'routine',day:future,clock:'08:00',at:future+'T03:00Z',minutes:30}]};
 const win={start:'07:45',end:'10:00'};
 const rest=[{id:'protected',title:'Breakfast',starts_at:future+'T04:00Z',ends_at:future+'T04:20Z'}];
 it('looks ahead seven days, keeps today unchanged, respects future routine and rest, and sets no alarms',()=>{
  expect(studySlotDay(day,6)).toBe('2026-12-29');expect(studySlotDay(day,7)).toBeNull();
  const p=proposeStudySlots(futureCards,tomorrow,win,rest,now);
  expect(p).toMatchObject({slots:[{sessionId:'first',time:'08:30'},{sessionId:'second',time:'09:20'}],left:0});
  if('error'in p)throw Error(p.error);
  const next=applyStudySlots(futureCards,tomorrow,win,rest,now,p.slots)!;
  expect(next[0].studyPlan!.sessions[0]).toBe(futureCards[0].studyPlan!.sessions[0]);
  expect(next[0].studyPlan!.sessions[1]).toMatchObject({day:future,plannedTime:'08:30',reminderTime:null});
  expect(computeStudyReminderPlan(next,'owner',now,{enabled:true,timeZone:zone}).items).toEqual([]);
  expect(applyStudySlots(futureCards,tomorrow,win,[...rest,{id:'new',title:'New commitment',starts_at:future+'T03:30Z',ends_at:future+'T04:00Z'}],now,p.slots)).toBeNull();
  expect(proposeStudySlots(futureCards,tomorrow,win,rest,new Date('2026-12-24T06:00Z'))).toHaveProperty('error');
 });
 it('checks origin and target dates and rejects a projected unresolved clock',()=>{
  const raw={owner_id:'a',...tomorrow};
  expect(parseStudySlotSnapshot(raw,'a',future,zone,day)).toEqual(tomorrow);
  expect(parseStudySlotSnapshot({...raw,today:prev},'a',future,zone,day)).toBeNull();
  expect(parseStudySlotSnapshot({...raw,day:'2026-12-30'},'a','2026-12-30',zone,day)).toBeNull();
  expect(proposeStudySlots(futureCards,{...tomorrow,tasks:[{...tomorrow.tasks[0],at:null}]},win,[],now)).toHaveProperty('error');
 });
});


describe('multi-day quiet study plan',()=>{
 const d1='2026-12-24',d2='2026-12-26',win={start:'08:00',end:'10:00'};
 const snapshots:StudySlotSnapshot[]=[{day:d1,today:day,zone,at:now.toISOString(),tasks:[{id:'class',day:d1,clock:'08:00',at:d1+'T03:00Z',minutes:30}]},{day:d2,today:day,zone,at:now.toISOString(),tasks:[]}];
 const futureCards=[card('exam','2027-01-01',[item('one',30,{day:d1}),item('two',40,{day:d2}),item('three',25,{day:d2}),item('untouched',30)])];
 const rest=[{id:'break',title:'Breakfast',starts_at:d2+'T03:00Z',ends_at:d2+'T03:15Z'}];
 it('verifies exact whole read in order and rejects missing, repeated, wrong-owner and different-snapshot dates',()=>{
  const response={owner_id:'a',today:day,zone,snapshots:snapshots.map(s=>({...s,owner_id:'a'}))};
  expect(parseStudySlotBatchSnapshot(response,'a',day,zone,[d2,d1])).toEqual(snapshots);
  expect(parseStudySlotBatchSnapshot({...response,snapshots:response.snapshots.slice(1)},'a',day,zone,[d1,d2])).toBeNull();
  expect(parseStudySlotBatchSnapshot(response,'b',day,zone,[d1,d2])).toBeNull();
  expect(parseStudySlotBatchSnapshot(response,'a',day,zone,[d1,d1])).toBeNull();
  expect(parseStudySlotBatchSnapshot({...response,snapshots:[response.snapshots[0],{...response.snapshots[1],at:day+'T10:01Z'}]},'a',day,zone,[d1,d2])).toBeNull();
 });
 it('keeps selected quiet clocks only, no reminders and no other-day edits',()=>{
  const result=proposeStudySlotBatch(futureCards,snapshots,win,rest,now);
  if('error'in result)throw Error(result.error);
  expect(result.days.map(x=>x.day)).toEqual([d1,d2]);expect(result.slots.map(s=>s.time)).toEqual(['08:30','08:15','08:45']);
  const picked=result.slots.filter(s=>s.sessionId!=='three');
  const next=applyStudySlotBatch(futureCards,snapshots,win,rest,now,picked)!;
  expect(Object.fromEntries(next[0].studyPlan!.sessions.map(s=>[s.id,s.plannedTime??null]))).toEqual({one:'08:30',two:'08:45',three:null,untouched:null});
  expect(computeStudyReminderPlan(next,'owner',now,{enabled:true,timeZone:zone}).items).toEqual([]);
 });
 it('refuses all selected rows if a later day changes, preserving original cards',()=>{
  const result=proposeStudySlotBatch(futureCards,snapshots,win,rest,now);if('error'in result)throw Error(result.error);
  const changed=[snapshots[0],{...snapshots[1],tasks:[{id:'new',day:d2,clock:'08:15',at:d2+'T03:15Z',minutes:30}]}];
  expect(applyStudySlotBatch(futureCards,changed,win,rest,now,result.slots)).toBeNull();
  expect(applyStudySlotBatch(futureCards,snapshots,win,rest,now,[result.slots[0],result.slots[0]])).toBeNull();
  expect(futureCards[0].studyPlan!.sessions.every(s=>!s.plannedTime)).toBe(true);
 });
 it('prefers one exam across selected dates without discarding other-day study or reviewed task spacing',()=>{
  const two=[...futureCards,card('later-pref','2027-01-15',[item('preferred',35,{day:d2})])];
  const choice={...win,taskBufferMinutes:5 as const,preferredExamId:'later-pref'};
  const result=proposeStudySlotBatch(two,snapshots,choice,rest,now);
  if('error'in result)throw Error(result.error);
  expect(result.days[0].slots).toMatchObject([{cardId:'exam',sessionId:'one',time:'08:35'}]);
  expect(result.days[1].slots[0]).toMatchObject({cardId:'later-pref',sessionId:'preferred',time:'08:15'});
  expect(result.days.every(plan=>plan.window.preferredExamId==='later-pref'&&plan.window.taskBufferMinutes===5)).toBe(true);
  const updated=applyStudySlotBatch(two,snapshots,choice,rest,now,result.slots)!;
  expect(updated.find(c=>c.id==='later-pref')?.studyPlan?.sessions[0]).toMatchObject({plannedTime:'08:15',reminderTime:null});
  expect(applyStudySlotBatch(futureCards,snapshots,choice,rest,now,result.slots)).toBeNull();
  const separate=snapshots.map(s=>({day:s.day,window:{...choice}}));
  expect(proposeStudySlotBatch(two,snapshots,separate,rest,now)).toEqual(result);
  expect(computeStudyReminderPlan(updated,'owner',now,{enabled:true,timeZone:zone}).items).toEqual([]);
 });
 it('supports independent exact free windows without silently substituting a date or clock',()=>{
  const windows=[{day:d1,window:{start:'08:00',end:'09:00'}},{day:d2,window:{start:'09:30',end:'11:00'}}];
  const result=proposeStudySlotBatch(futureCards,snapshots,windows,rest,now);if('error'in result)throw Error(result.error);
  expect(result.days.map(d=>({day:d.day,window:d.window}))).toEqual(windows);
  expect(result.slots.map(s=>s.time)).toEqual(['08:30','09:30','10:00']);
  const selected=result.slots.filter(s=>s.sessionId!=='three');
  const next=applyStudySlotBatch(futureCards,snapshots,windows,rest,now,selected)!;
  expect(Object.fromEntries(next[0].studyPlan!.sessions.map(s=>[s.id,s.plannedTime??null]))).toEqual({one:'08:30',two:'10:00',three:null,untouched:null});
  expect(applyStudySlotBatch(futureCards,snapshots,[windows[0],{day:d2,window:{start:'10:00',end:'11:00'}}],rest,now,selected)).toBeNull();
  for(const invalid of [[windows[0]],[windows[0],windows[0]],[windows[1],windows[0]]])expect(proposeStudySlotBatch(futureCards,snapshots,invalid,rest,now)).toHaveProperty('error');
  expect(proposeStudySlotBatch(futureCards,snapshots,[windows[0],{day:d2,window:{start:'',end:'11:00'}}],rest,now)).toMatchObject({day:d2,error:expect.any(String)});
 });

});

describe('explicit delayed study review',()=>{
 it('resolves a single explicit dated study window against the current seven-day profile calendar',()=>{
  const command=interpretPlannerMessage('Plan my study on 2026-12-24 from 14:00 to 14:40');
  expect(command).toEqual({kind:'study_slots',dateText:'on 2026-12-24',window:{start:'14:00',end:'14:40'}});
  if(command.kind!=='study_slots'||!command.window||!command.dateText)throw Error('Expected dated study intent');
  expect(resolveChatNamedStudyWindow({dateText:command.dateText,window:command.window},day)).toEqual({start:'14:00',end:'14:40',dayOffset:1});
  expect(resolveChatNamedStudyWindow({dateText:'on 2026-12-30',window:command.window},day)).toBeNull();
  expect(resolveChatNamedStudyWindow({dateText:'on 2026-12-22',window:command.window},day)).toBeNull();
  expect(resolveChatNamedStudyWindow({dateText:'on 2026-02-31',window:command.window},day)).toBeNull();
  expect(interpretPlannerMessage('Plan my study on 2026-12-24 from 2 to 4')).toEqual({kind:'clarify',reason:'window_clock'});
 });
 it('recognizes the reported delay without inventing availability, including an ambiguous end clock',()=>{
  expect(interpretPlannerMessage("I'm late leaving class")).toEqual({kind:'study_delay'});
  expect(interpretPlannerMessage("Class is running late. I'll leave at 5 pm")).toEqual({kind:'study_delay'});
  expect(interpretPlannerMessage("Class is running late. I'm free from 5:30 pm to 7 pm")).toEqual({kind:'study_delay',window:{start:'17:30',end:'19:00'}});
  expect(interpretPlannerMessage("Class is running late. I'm free from 5 to 7")).toEqual({kind:'study_delay'});
  for(const input of ["I'm not late leaving class","I'm still in class","I'm leaving class now","Class is running late tomorrow","Do not move my delayed study"])expect(interpretPlannerMessage(input).kind).not.toBe('study_delay');
 });
 it('prefills only explicit tomorrow availability, without inventing time or moving a future class',()=>{
  expect(interpretPlannerMessage('Move my delayed study session to tomorrow from 7 am to 10 am')).toEqual({kind:'study_delay',window:{start:'07:00',end:'10:00',dayOffset:1}});
  expect(interpretPlannerMessage('Move my delayed study session tomorrow')).toEqual({kind:'study_delay',window:{start:'',end:'',dayOffset:1}});
  expect(interpretPlannerMessage("Class is running late. I'm free tomorrow from 5:30 pm to 7 pm")).toEqual({kind:'study_delay',window:{start:'17:30',end:'19:00',dayOffset:1}});
  expect(interpretPlannerMessage('Class is running late tomorrow').kind).not.toBe('study_delay');
 });
 it('moves only today’s selected block to an explicitly reviewed later profile date',()=>{
  const tomorrow='2026-12-24';
  const daily=[card('exam','2026-12-30',[item('affected',25,{plannedTime:'15:10',reminderTime:'15:10',chapterId:'c',studyMethod:'recall'}),item('future-reservation',15,{day:tomorrow,plannedTime:'08:30'}),item('other-untimed',25,{day:tomorrow})])];
  const source=delayedStudyChoices(daily,day,zone)[0],win={start:'08:00',end:'10:00'};
  const future:StudySlotSnapshot={day:tomorrow,today:day,zone,at:now.toISOString(),tasks:[{id:'class',day:tomorrow,clock:'08:00',at:tomorrow+'T03:00Z',minutes:30}]};
  const blocks=[{id:'meal',title:'Meal',starts_at:tomorrow+'T03:45Z',ends_at:tomorrow+'T04:00Z'}];
  const proposal=proposeDelayedStudySlot(daily,future,win,blocks,now,source);
  expect(proposal).toMatchObject({slots:[{sessionId:'affected',day:tomorrow,time:'09:00'}],left:0});
  if('error'in proposal)throw Error(proposal.error);
  const changed=applyDelayedStudySlot(daily,future,win,blocks,now,source,proposal.slots)!;
  expect(changed[0].studyPlan!.sessions[0]).toEqual({...daily[0].studyPlan!.sessions[0],day:tomorrow,plannedTime:'09:00',reminderTime:null});
  expect(changed[0].studyPlan!.sessions.slice(1)).toEqual(daily[0].studyPlan!.sessions.slice(1));
  expect(computeStudyReminderPlan(changed,'owner',now,{enabled:true,timeZone:zone}).items).toEqual([]);
  expect(applyDelayedStudySlot(daily,{...future,tasks:[...future.tasks,{id:'late',day:tomorrow,clock:'09:00',at:tomorrow+'T04:00Z',minutes:30}]},win,blocks,now,source,proposal.slots)).toBeNull();
  expect(applyDelayedStudySlot(daily,{...future,today:undefined},win,blocks,now,source,proposal.slots)).toBeNull();
  const altered=structuredClone(daily);altered[0].dueDate=tomorrow;
  const newSource=delayedStudyChoices(altered,day,zone)[0];
  expect(proposeDelayedStudySlot(altered,future,win,blocks,now,newSource)).toHaveProperty('error');
  expect(applyDelayedStudySlot(daily,future,win,blocks,now,source,[{...proposal.slots[0],day:'2026-12-25'}])).toBeNull();
 });
 it('moves only the selected exact pending timed study, around tasks, other study and private reminders',()=>{
  const daily=[card('exam','2027-01-01',[item('affected',25,{plannedTime:'15:10',reminderTime:'15:10',chapterId:'c',studyMethod:'recall'}),item('untimed',15),item('other',15,{plannedTime:'16:40'}),item('done',15,{plannedTime:'15:05',complete:true}),item('not-linked',20,{plannedTime:'16:30',onAgenda:false})])];
  const choices=delayedStudyChoices(daily,day,zone);expect(choices.map(s=>s.sessionId)).toEqual(['affected','other']);
  const source=choices[0],win={start:'15:45',end:'19:00'},protectedRows=[{id:'med',title:'Private reminder',starts_at:day+'T11:55Z',ends_at:day+'T12:05Z'}];
  const proposal=proposeDelayedStudySlot(daily,snapshot,win,protectedRows,now,source);expect(proposal).toMatchObject({slots:[{sessionId:'affected',time:'17:05',previous:{time:'15:10',reminderTime:'15:10'}}]});
  if('error'in proposal)throw Error(proposal.error);
  const saved=applyDelayedStudySlot(daily,snapshot,win,protectedRows,now,source,proposal.slots)!;
  expect(saved[0].studyPlan!.sessions[0]).toEqual({...daily[0].studyPlan!.sessions[0],plannedTime:'17:05',reminderTime:null});
  expect(saved[0].studyPlan!.sessions.slice(1)).toEqual(daily[0].studyPlan!.sessions.slice(1));
  expect(applyDelayedStudySlot(daily,snapshot,win,[...protectedRows,{id:'new',title:'Protected',starts_at:day+'T12:05Z',ends_at:day+'T12:30Z'}],now,source,proposal.slots)).toBeNull();
  const edited=structuredClone(daily);edited[0].studyPlan!.sessions[0].minutes=30;
  expect(applyDelayedStudySlot(edited,snapshot,win,protectedRows,now,source,proposal.slots)).toBeNull();
  expect(proposeDelayedStudySlot(daily,snapshot,{start:'15:00',end:'19:00'},protectedRows,now,source)).toHaveProperty('error');
  expect(proposeDelayedStudySlot(daily,snapshot,{start:'16:00',end:'16:10'},protectedRows,now,source)).toMatchObject({slots:[],left:1});
  expect(applyDelayedStudySlot(daily,snapshot,win,protectedRows,now,source,[])).toBeNull();
  expect(applyDelayedStudySlot(daily,snapshot,win,protectedRows,new Date(day+'T12:10Z'),source,proposal.slots)).toBeNull();
  expect(delayedStudyChoices([daily[0],daily[0]],day,zone)).toEqual([]);
 });
});
