import {describe,it,expect} from 'vitest';
import {dailyCarryoverTasks,sameDailyCarryoverTask,matchesDailyCarryoverSource,dailyReviewIntent,dailyReviewSnapshot,dailyExamCue,dailyReviewProtectedSummary,readDailyReviews,inspectDailyReviewDocument,saveDailyReview,dailyReviewHistory,type HomeTaskItem,type ProjectCard,type DailyReviewEntry,type ProtectedTime} from '../src';
const day='2026-12-23';
const task=(id:string,status:HomeTaskItem['status'],date=day):HomeTaskItem=>({id,task_id:id,title:id,occurrence_date:date,status,effort:2,important:false,xp_awarded:0,coins_awarded:0,duration_min:20});
const card:ProjectCard={id:'exam',title:'Exam',kind:'exam',dueDate:'2026-12-24',nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[
 {id:'older',day:'2026-12-22',completedOn:day,complete:true,topic:'Arrays',minutes:20},
 {id:'today',day,complete:false,topic:'Graphs',minutes:30},
 {id:'tomorrow',day:'2026-12-24',complete:false,topic:'Revision',minutes:10},
]}};
describe('evening one-off carry-over',()=>{
 const id='00000000-0000-4000-8000-000000000101',tid='00000000-0000-4000-8000-000000000102';
 const item:HomeTaskItem={...task(id,'pending'),task_id:tid,kind:'one_off',schedule_time:'23:55',scheduled_at:day+'T18:55:00Z',clock_override:false};
 const source={id,task_id:tid,day,title:id,effort:2,important:false,minutes:20,status:'pending' as const,clock:'23:55:00',task_clock:'23:55:00',at:day+'T18:55:00+00:00',override:false};
 it('only exposes distinct, currently pending real one-offs and preserves the input',()=>{
  const other='00000000-0000-4000-8000-000000000103',rows=[item,{...item,id:other,kind:'routine' as const},{...item,id:'duplicate'},{...item,id:other,occurrence_date:'2026-12-22'},{...item,id:other,status:'done' as const}];
  const bytes=JSON.stringify(rows);expect(dailyCarryoverTasks(rows,day,new Date())).toEqual([item]);expect(JSON.stringify(rows)).toBe(bytes);
  expect(dailyCarryoverTasks([item,item],day,new Date())).toEqual([]);
  expect(dailyCarryoverTasks([item],'2026-12-24',new Date())).toEqual([]);
 });
 it('rechecks visible fields, stable identities, actual instant and exact source before opening',()=>{
  expect(matchesDailyCarryoverSource(item,source,day)).toBe(true);
  for(const changed of [{...source,title:'Peer changed'},{...source,day:'2026-12-24'},{...source,clock:'23:56'},{...source,at:day+'T18:56:00Z'},{...source,override:true},{...source,minutes:25},{...source,task_id:'00000000-0000-4000-8000-000000000999'}])expect(matchesDailyCarryoverSource(item,changed,day)).toBe(false);
  expect(sameDailyCarryoverTask(item,{...item,effort:3})).toBe(false);expect(sameDailyCarryoverTask(item,{...item,schedule_time:'23:55:00'})).toBe(true);
  expect(matchesDailyCarryoverSource({...item,status:'done'},source,day)).toBe(false);
 });
});
describe('nearby saved exam cue',()=>{
 it('uses profile calendar days and counts only distinct upcoming unchecked blocks strictly before the exam',()=>{
  const exam={...card,dueDate:'2026-12-26',studyPlan:{...card.studyPlan!,sessions:[...card.studyPlan!.sessions,{id:'exam-day',day:'2026-12-26',complete:false,topic:'Exam day',minutes:15}]}};
  const rows=[{...card,id:'project',kind:'project' as const},exam,{...card,id:'later',dueDate:'2026-12-27'}];
  const before=JSON.stringify(rows);
  expect(dailyExamCue(rows,day)).toEqual({id:'exam',title:'Exam',day:'2026-12-26',days:3,beforeExam:2});
  expect(dailyExamCue(rows,'2026-12-25')?.days).toBe(1);
  expect(JSON.stringify(rows)).toBe(before);
 });
 it('rejects duplicate identities, invalid/undated/completed/elapsed/today exams and distant dates',()=>{
  for(const row of [{...card,completed:true},{...card,dueDate:day},{...card,dueDate:'2026-12-22'},{...card,dueDate:'2026-02-30'},{...card,dueDate:''},{...card,dueDate:'2026-12-27'}])expect(dailyExamCue([row],day)).toBeNull();
  expect(dailyExamCue([card,card],day)).toBeNull();
  expect(dailyExamCue([card],'invalid')).toBeNull();
  const duplicate={...card,studyPlan:{...card.studyPlan!,sessions:[...card.studyPlan!.sessions,card.studyPlan!.sessions[1]]}};
  expect(dailyExamCue([duplicate],day)?.beforeExam).toBe(0);
 });
});
describe('daily X review',()=>{
 it('uses actual dated task and credited study activity without changing records',()=>{
   const tasks=[task('Read','done'),task('Tests','pending'),task('Rest','skipped'),task('Tomorrow','pending','2026-12-24')];
   const before=JSON.stringify([tasks,card]);const result=dailyReviewSnapshot(tasks,[card],day,new Date(day+'T10:00:00Z'));
   expect(result.counts).toEqual({done:1,pending:1,skipped:1,studyDoneMinutes:20,studyPendingMinutes:30});
   expect(result.focus.map(x=>x.title)).toEqual(['Tests','Exam · Graphs']);
   expect(result.deadline).toEqual({title:'Exam',day:'2026-12-24'});expect(JSON.stringify([tasks,card])).toBe(before);
 });
 it('counts intersecting protected windows, not completed tasks or future dates',()=>{
   const rows:ProtectedTime[]=[
     {id:'carry',kind:'sleep',title:'Private bedtime',day:'2026-12-22',time:'23:30',minutes:90},
     {id:'work',kind:'work',title:'Private work',day:'2026-12-20',time:'17:00',minutes:60,days:[3]},
     {id:'rest',kind:'rest',title:'Rest',day,time:'16:00',minutes:15},
     {id:'midnight',kind:'rest',title:'Ends exactly midnight',day:'2026-12-22',time:'23:30',minutes:30},
     {id:'later',kind:'meal',title:'Tomorrow',day:'2026-12-24',time:'12:00',minutes:30}
   ];
   const before=JSON.stringify(rows);
   expect(dailyReviewProtectedSummary(rows,day,'Asia/Karachi')).toEqual({total:3,counts:{sleep:1,work:1,rest:1}});
   expect(dailyReviewProtectedSummary(rows,'2026-12-24','Asia/Karachi')).toEqual({total:1,counts:{meal:1}});
   expect(JSON.stringify(rows)).toBe(before);
   const pinned:ProtectedTime={id:'isha',kind:'prayer',title:'Isha prayer break',day:'2026-12-23',time:'23:50',minutes:20,prayerWindow:{id:'prayer-isha',prayer:'isha',date:'2026-12-23',zone:'Asia/Karachi',startsAt:'2026-12-23T13:45:00Z',endsAt:'2026-12-24T00:10:00Z'}};
   expect(dailyReviewProtectedSummary([pinned],day,'Asia/Karachi')).toEqual({total:1,counts:{prayer:1}});
   expect(dailyReviewProtectedSummary([pinned],'2026-12-24','Asia/Karachi')).toEqual({total:1,counts:{prayer:1}});
   expect(dailyReviewProtectedSummary([pinned],'2026-12-24','UTC')).toEqual({total:0,counts:{}});
 });
 it('opens explicitly requested stages but does not confuse a greeting with a review',()=>{
   expect(dailyReviewIntent('Morning check-in!')).toBe('morning');expect(dailyReviewIntent('Wrap up my day')).toBe('evening');
   expect(dailyReviewIntent('Daily review history')).toBe('history');expect(dailyReviewIntent('Good morning')).toBeNull();
 });
 it('updates the same day and stage, preserves other history and rejects malformed storage',()=>{
   const entry:DailyReviewEntry={day,stage:'morning',energy:'low',note:'Rest',focusTitle:null,
    counts:{done:0,pending:1,skipped:0,studyDoneMinutes:0,studyPendingMinutes:20},updatedAt:day+'T10:00:00Z'};
   const first=saveDailyReview([],entry);
   const next=saveDailyReview(saveDailyReview(first,{...entry,stage:'evening'}),{...entry,note:'New note'});
   expect(next).toHaveLength(2);expect(next.find(x=>x.stage==='morning')?.note).toBe('New note');
   expect(readDailyReviews(JSON.stringify(next))).toEqual(next);
   expect(()=>readDailyReviews('[{}]')).toThrow();expect(()=>readDailyReviews(JSON.stringify([entry,entry]))).toThrow();
 });
 it('preserves unknown legacy zones and explicitly protects replacement on a different saved calendar',()=>{
  const legacy:DailyReviewEntry={day,stage:'morning',energy:'low',note:'Original private note',focusTitle:null,counts:{done:1,pending:1,skipped:1,studyDoneMinutes:20,studyPendingMinutes:30},updatedAt:day+'T10:00:00Z'};
  const pinned={...legacy,timeZone:'Asia/Karachi'},other={...legacy,timeZone:'UTC',note:'New snapshot'};
  expect(readDailyReviews(JSON.stringify([legacy]))).toEqual([legacy]);
  expect(()=>saveDailyReview([legacy],pinned)).toThrow(/Review replacement/);
  expect(saveDailyReview([legacy],pinned,true)).toEqual([pinned]);
  expect(()=>saveDailyReview([pinned],other)).toThrow(/Review replacement/);
  expect(saveDailyReview([pinned],other,true)).toEqual([other]);
  expect(()=>saveDailyReview([pinned],legacy,true)).toThrow(/Review replacement/);
  expect(()=>readDailyReviews(JSON.stringify([{...legacy,timeZone:'Not/A-Zone'}]))).toThrow();
  expect(pinned.note).toBe('Original private note');
 });
 it('filters exact dates and stage without changing stored record order or inventing dates',()=>{
  const a:DailyReviewEntry={day,stage:'morning',energy:'low',note:'Morning',focusTitle:null,counts:{done:1,pending:1,skipped:1,studyDoneMinutes:20,studyPendingMinutes:30},updatedAt:day+'T10:00:00Z',timeZone:'Asia/Karachi'};
  const b:DailyReviewEntry={...a,stage:'evening'},c:DailyReviewEntry={...a,day:'2026-12-22',timeZone:undefined};
  const rows=[c,a,b],before=JSON.stringify(rows);
  expect(dailyReviewHistory(rows,'all','')).toEqual([b,a,c]);
  expect(dailyReviewHistory(rows,'morning',day)).toEqual([a]);
  expect(dailyReviewHistory(rows,'evening','2026-12-22')).toEqual([]);
  expect(dailyReviewHistory(rows,'all','2026-02-30')).toEqual([]);
  expect(JSON.stringify(rows)).toBe(before);

 });
});

describe('exact private daily-review recovery inspection',()=>{
 const first:DailyReviewEntry={day,stage:'morning',energy:'low',note:'Fictional morning',focusTitle:'Saved reading',counts:{done:1,pending:2,skipped:0,studyDoneMinutes:10,studyPendingMinutes:20},updatedAt:day+'T08:00:00Z',timeZone:'UTC'};
 const second:DailyReviewEntry={...first,stage:'evening',note:'Fictional evening',energy:'steady',timeZone:undefined};
 it('keeps valid legacy/current snapshots and every field unchanged, preserves exact original',()=>{
  const broken={...first,day:'2026-12-22',counts:{...first.counts,done:'wrong'}},raw=JSON.stringify([first,broken,second],null,2);
  const result=inspectDailyReviewDocument(raw);
  expect(result).toEqual({kind:'recoverable',review:{raw,entries:[first,JSON.parse(JSON.stringify(second))],total:3,rejected:[{index:1,reason:'invalid'}]}});
  expect(inspectDailyReviewDocument(null)).toEqual({kind:'valid',entries:[]});
  expect(inspectDailyReviewDocument(JSON.stringify([first]))).toEqual({kind:'valid',entries:[first]});
 });
 it('rejects every candidate sharing even a malformed duplicate identity',()=>{
  const duplicate={...first,note:5},raw=JSON.stringify([first,second,duplicate,{}]);
  const result=inspectDailyReviewDocument(raw);
  expect(result).toMatchObject({kind:'recoverable',review:{entries:[JSON.parse(JSON.stringify(second))],rejected:[{index:0,reason:'duplicate'},{index:2,reason:'duplicate'},{index:3,reason:'invalid'}]}});
  expect(inspectDailyReviewDocument(JSON.stringify([first,first]))).toEqual({kind:'unreadable'});
 });
 it('never makes an empty replacement for malformed, all-invalid or oversized bytes',()=>{
  for(const raw of ['[{"note":"broken','{}','[{}]',JSON.stringify(Array(731).fill(first))])expect(inspectDailyReviewDocument(raw)).toEqual({kind:'unreadable'});
 });
});
