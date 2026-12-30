import {describe,it,expect} from 'vitest';
import {syllabusSubjectSummaries,syllabusSubjectScope,proposeSyllabusPlan,applySyllabusReview,type ExamChapter,type SyllabusAvailability} from '../src/planner/revisionPlan';
import type {ProjectCard} from '../src/planner/projects';
const day='2026-12-23',zone='Asia/Karachi';
const ch=(id:string,subject:string,estimatedMinutes:number,status:ExamChapter['status']='not-started'):ExamChapter=>({id,subject,title:'Topic '+id,estimatedMinutes,status,difficulty:'medium'});
const card:ProjectCard={id:'exam',kind:'exam',title:'Exam',dueDate:'2027-01-04',nextStep:'',progress:[],chapters:[ch('a','Data Structures',60),ch('b',' data   structures ',30,'reviewed'),ch('c','Networks',60,'learning')],studyPlan:{targetMinutes:0,sessions:[
 {id:'a1',chapterId:'a',day:'2026-12-22',minutes:20,complete:true,topic:'Done',onAgenda:true},
 {id:'a2',chapterId:'a',day,minutes:15,complete:false,topic:'Plan',onAgenda:true},
 {id:'a3',chapterId:'a',day:'2026-12-22',minutes:10,complete:false,topic:'Missed',onAgenda:true},
 {id:'other',day,minutes:5,complete:true,topic:'Unlinked',onAgenda:true}
]},revisionQuestions:[{id:'q',prompt:'Question',answer:'Answer',chapterId:'a'}]};
const other:ProjectCard={id:'other',title:'Other',kind:'exam',dueDate:'2027-01-07',nextStep:'',progress:[],studyPlan:{targetMinutes:0,sessions:[{id:'otherSession',day,minutes:20,complete:false,topic:'Other',onAgenda:true}]}};
describe('subject-focused syllabus and scoped plans',()=>{
 it('groups equivalent authored labels without merging unrelated chapters or credit',()=>{
  const groups=syllabusSubjectSummaries(card,day)!;
  expect(groups).toHaveLength(2);
  expect(groups[0]).toMatchObject({key:'data structures',label:'Data Structures',reviewed:1,learning:0,notStarted:1,estimated:90,studied:20,planned:15,missed:10,unplanned:25,due:1});
  expect(groups[0].chapters.map(c=>c.id)).toEqual(['a','b']);
  expect(groups[1]).toMatchObject({key:'networks',learning:1,studied:0,planned:0,unplanned:60});
  expect(syllabusSubjectSummaries({...card,chapters:[card.chapters![0],card.chapters![0]]},day)).toBeNull();
 });
 it('plans only the chosen subject but subtracts other study and respects reviewed chapters, deadline and exact retry',()=>{
  const subject=syllabusSubjectScope(card,day,'data structures')!;
  const availability:SyllabusAvailability={weekdays:[1,2,3,4,5,6,7],minutes:60,horizon:7,excludedDays:[],subject};
  const draft=proposeSyllabusPlan([card,other],card.id,day,availability);
  expect(draft.rows.every(r=>r.chapterId==='a')).toBe(true);
  // Today has 15 + 20 pending minutes and 2 five-minute buffers; one
  // new block can use at most 10 minutes, remaining moves to tomorrow.
  expect(draft.rows).toMatchObject([{day,minutes:10},{day:'2026-12-24',minutes:15}]);
  expect(draft.unplannedMinutes).toBe(0);
  const review={day,zone,deadline:card.dueDate,availability,draft,ids:['new1','new2']};
  const saved=applySyllabusReview([card,other],card.id,review,day,zone);
  expect('cards'in saved).toBe(true);
  if(!('cards'in saved))throw Error(saved.error);
  expect(saved.cards[1]).toBe(other);
  expect(saved.cards[0].studyPlan?.sessions.slice(-2).map(s=>s.chapterId)).toEqual(['a','a']);
  expect(applySyllabusReview(saved.cards,card.id,review,day,zone)).toEqual(saved);
  const moved={...card,chapters:card.chapters!.map(c=>c.id==='a'?{...c,subject:'Networks'}:c)};
  expect(applySyllabusReview([moved,other],card.id,review,day,zone)).toHaveProperty('error');
  const added={...card,chapters:[...card.chapters!,ch('d','Data Structures',40)]};
  expect(applySyllabusReview([added,other],card.id,review,day,zone)).toHaveProperty('error');
  expect(proposeSyllabusPlan([card,other],card.id,day,{...availability,subject:{key:'data structures',chapterIds:['a','c']}}).rows).toEqual([]);
 });
});
