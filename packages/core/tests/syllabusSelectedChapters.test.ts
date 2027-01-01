import {describe,it,expect} from 'vitest';
import {syllabusChapterScope,syllabusSubjectScope,proposeSyllabusPlan,applySyllabusReview,type ExamChapter,type SyllabusAvailability} from '../src/planner/revisionPlan';
import type {ProjectCard} from '../src/planner/projects';
const day='2026-12-23',zone='Asia/Karachi';
const a:ExamChapter={id:'a',subject:'Testing',title:'Coverage',estimatedMinutes:40,difficulty:'medium',status:'not-started'};
const b:ExamChapter={...a,id:'b',subject:'Networks'};
const c:ExamChapter={...b,id:'c',title:'Routing',estimatedMinutes:20,studyMethod:'practice'};
const d:ExamChapter={...a,id:'d',title:'Reviewed',status:'reviewed'};
const e:ExamChapter={...a,id:'e',title:'Already booked',estimatedMinutes:10};
const card:ProjectCard={id:'exam',kind:'exam',title:'Exam',dueDate:'2027-01-04',nextStep:'',progress:[],chapters:[a,b,c,d,e],studyPlan:{targetMinutes:0,sessions:[{id:'booked',chapterId:e.id,topic:'Testing: Already booked',day,minutes:10,complete:false,onAgenda:true}]}};
const other:ProjectCard={id:'other',kind:'exam',title:'Other',dueDate:'2027-01-07',nextStep:'',progress:[],studyPlan:{targetMinutes:0,sessions:[{id:'other',topic:'Other',day,minutes:15,complete:false,onAgenda:true}]}};
const avail:SyllabusAvailability={weekdays:[3,4],minutes:60,horizon:7,excludedDays:[],selectedChapters:syllabusChapterScope(card,day,[c,a])!};
function review(cards:ProjectCard[],availability=avail){const draft=proposeSyllabusPlan(cards,card.id,day,availability);return {day,zone,deadline:card.dueDate,availability,draft,ids:draft.rows.map((_,i)=>'new'+i)};}
describe('handpicked syllabus chapters',()=>{
 it('keeps only exact cross-subject IDs, reserved time, unchecked blocks and idempotent reconfirmation',()=>{
  expect(avail.selectedChapters?.chapters.map(x=>x.id)).toEqual(['a','c']);
  const r=review([card,other]);expect(r.draft.rows[0]).toMatchObject({chapterId:'c',day,minutes:20});
  expect(new Set(r.draft.rows.map(x=>x.chapterId))).toEqual(new Set(['a','c']));
  expect(r.draft.rows.reduce((n,x)=>n+x.minutes,0)).toBe(60);
  expect(r.draft.unplannedMinutes).toBe(0);
  const result=applySyllabusReview([card,other],card.id,r,day,zone);
  if(!('cards'in result))throw Error(result.error);
  const added=result.cards[0].studyPlan!.sessions.slice(1);
  expect(added.map(x=>x.chapterId)).toEqual(r.draft.rows.map(x=>x.chapterId));
  expect(added.every(x=>x.onAgenda&&!x.complete&&x.reminderTime===null)).toBe(true);
  expect(result.cards[0].chapters).toEqual(card.chapters);expect(result.cards[1]).toBe(other);
  expect(applySyllabusReview(result.cards,card.id,r,day,zone)).toEqual(result);
  expect(proposeSyllabusPlan([card,other],card.id,day,{...avail,excludedDays:[day]}).rows.every(x=>x.day!==day)).toBe(true);
 });
 it('refuses missing, duplicate, foreign, reviewed, fully booked and invalid mixed scopes',()=>{
  for(const selection of [[],[a,a],[{...a,id:'foreign'}],[d],[e],[{...a,estimatedMinutes:45}]])expect(syllabusChapterScope(card,day,selection)).toBeNull();
  for(const selectedChapters of [{chapters:[]},{chapters:[a,a]},{chapters:[d]},{chapters:[e]},{chapters:[{...a,id:'foreign'}]}])expect(proposeSyllabusPlan([card,other],card.id,day,{...avail,selectedChapters}).rows).toEqual([]);
  expect(proposeSyllabusPlan([card,other],card.id,day,{...avail,subject:syllabusSubjectScope(card,day,'testing')!}).rows).toEqual([]);
 });
 it('rejects stale exact chapter changes even if the proposal would look the same, calendar changes, and new competing reservations',()=>{
  const r=review([card,other]);
  const altered={...card,chapters:card.chapters!.map(x=>x.id==='a'?{...x,confidence:'medium' as const}:x)};
  for(const candidate of [altered,{...card,chapters:card.chapters!.filter(x=>x.id!=='a')},{...card,chapters:card.chapters!.map(x=>x.id==='c'?{...x,status:'reviewed' as const}:x)}]){
   expect(applySyllabusReview([candidate,other],card.id,r,day,zone)).toHaveProperty('error');
  }
  expect(applySyllabusReview([card,other],card.id,r,'2026-12-24',zone)).toHaveProperty('error');
  expect(applySyllabusReview([card,other],card.id,r,day,'UTC')).toHaveProperty('error');
  const changedOther={...other,studyPlan:{...other.studyPlan!,sessions:other.studyPlan!.sessions.map(x=>({...x,minutes:25}))}};
  expect(applySyllabusReview([card,changedOther],card.id,r,day,zone)).toHaveProperty('error');
 });
});
