import {describe,it,expect} from 'vitest';
import {dailyReviewIntent,dailyReviewSnapshot,readDailyReviews,saveDailyReview,type HomeTaskItem,type ProjectCard,type DailyReviewEntry} from '../src';
const day='2026-12-23';
const task=(id:string,status:HomeTaskItem['status'],date=day):HomeTaskItem=>({id,task_id:id,title:id,occurrence_date:date,status,effort:2,important:false,xp_awarded:0,coins_awarded:0,duration_min:20});
const card:ProjectCard={id:'exam',title:'Exam',kind:'exam',dueDate:'2026-12-24',nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[
 {id:'older',day:'2026-12-22',completedOn:day,complete:true,topic:'Arrays',minutes:20},
 {id:'today',day,complete:false,topic:'Graphs',minutes:30},
 {id:'tomorrow',day:'2026-12-24',complete:false,topic:'Revision',minutes:10},
]}};
describe('daily X review',()=>{
 it('uses actual dated task and credited study activity without changing records',()=>{
   const tasks=[task('Read','done'),task('Tests','pending'),task('Rest','skipped'),task('Tomorrow','pending','2026-12-24')];
   const before=JSON.stringify([tasks,card]);const result=dailyReviewSnapshot(tasks,[card],day,new Date(day+'T10:00:00Z'));
   expect(result.counts).toEqual({done:1,pending:1,skipped:1,studyDoneMinutes:20,studyPendingMinutes:30});
   expect(result.focus.map(x=>x.title)).toEqual(['Tests','Exam · Graphs']);
   expect(result.deadline).toEqual({title:'Exam',day:'2026-12-24'});expect(JSON.stringify([tasks,card])).toBe(before);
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
});
