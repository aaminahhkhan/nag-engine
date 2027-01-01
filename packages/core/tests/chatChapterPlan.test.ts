import {describe,it,expect} from 'vitest';
import {parseChatChapterPlan,chatChapterPlanChoices,makeChatChapterPlanSeed,verifyChatChapterPlanSeed,type ProjectCard,type ExamChapter} from '../src';
const day='2026-12-23',zone='Asia/Karachi';
const chapter=(id:string,title:string,subject='Algorithms'):ExamChapter=>({id,title,subject,estimatedMinutes:20,difficulty:'medium',status:'not-started'});
const card:ProjectCard={id:'exam',title:'Midterm',kind:'exam',dueDate:'2027-01-04',nextStep:'',progress:[],chapters:[chapter('five','Chapter 5: Trees'),chapter('two','Chapter 2'),chapter('three','Chapter 3'),chapter('four','Chapter 4'),chapter('other','Chapter 4','Networks'),chapter('graphs','Graphs')]};
const intent=(text:string)=>{const i=parseChatChapterPlan(text);if(i?.kind!=='review')throw Error('not a review');return i.request;};
const make=(c:ProjectCard[]= [card],text='Study chapters 3–5 in Algorithms for exam Midterm')=>makeChatChapterPlanSeed(c,intent(text),'alice',day,zone);
describe('named Chat chapter plan',()=>{
 it('recognizes bare and clarifies invalid, reversed, excessive and unquoted ambiguous names',()=>{
  for(const s of ['Study chapters 3–5','study chapters 5-3 in Algorithms for exam Midterm','study chapters 1-99 in Algorithms for exam Midterm','study chapters Graphs for exam Midterm | Algorithms','study chapters 3-5 in Algorithms for exam Midterm tomorrow','study chapters 3-5 for exam Midterm | Algorithms | extra']){
   const i=parseChatChapterPlan(s);
   expect(i).not.toBeNull();if(i?.kind==='review')expect(makeChatChapterPlanSeed([card],i.request,'alice',day,zone)).toBeNull();
  }
  expect(parseChatChapterPlan('I studied Networks yesterday')).toBeNull();
  expect(parseChatChapterPlan('study chapters 3–5')).toEqual({kind:'choose',chapters:{numbers:[3,4,5]}});
  expect(parseChatChapterPlan('Study topics "Graphs"')).toEqual({kind:'choose',chapters:{titles:['Graphs']}});
 });
 it('uses authored numbers regardless of order, excludes other subjects, and accepts exact quoted titles',()=>{
  const seed=make()!;
  expect(seed.syllabusChapters.map(c=>c.id).sort()).toEqual(['five','four','three']);
  expect(make([card],'Study chapters "Chapter 2", "Graphs" for exam Midterm | Algorithms')?.syllabusChapters.map(c=>c.id).sort()).toEqual(['graphs','two']);
  expect(verifyChatChapterPlanSeed(seed,'alice',day,zone,[card])).toBe(true);
  expect(verifyChatChapterPlanSeed(seed,'bob',day,zone,[card])).toBe(false);
  expect(verifyChatChapterPlanSeed(seed,'alice','2026-12-24',zone,[card])).toBe(false);
  expect(verifyChatChapterPlanSeed(seed,'alice',day,'UTC',[card])).toBe(false);
 });
 it('declines missing, duplicate number, reviewed, booked, ambiguous card, wrong subject and elapsed exam',()=>{
  const missing={...card,chapters:card.chapters!.filter(c=>c.id!=='four')};
  const duplicate={...card,chapters:[...card.chapters!,chapter('new','Chapter 4: Dynamic programming')]};
  const reviewed={...card,chapters:card.chapters!.map(c=>c.id==='four'?{...c,status:'reviewed' as const}:c)};
  const booked={...card,studyPlan:{targetMinutes:20,sessions:[{id:'booking',chapterId:'four',day,topic:'Algorithms: Chapter 4',minutes:20,complete:false,onAgenda:true}]}};
  for(const item of [missing,duplicate,reviewed,booked,{...card,dueDate:day},{...card,completed:true}])expect(make([item])).toBeNull();
  expect(make([card,{...card,id:'duplicate'}])).toBeNull();
  expect(make([card,{...card,title:'Different exam'}])).toBeNull();
  expect(make([card],'study chapters 3–5 in Networks for exam Midterm')).toBeNull();
  const seed=make()!;
  expect(verifyChatChapterPlanSeed(seed,'alice',day,zone,[{...card,chapters:card.chapters!.map(c=>c.id==='four'?{...c,estimatedMinutes:25}:c)}])).toBe(false);
 });
});

describe('explicit chapter choice lookup',()=>{
 it('lists distinct real card and subject matches, including same title and deadline, without guessing order',()=>{
  const second={...card,id:'second',chapters:[chapter('b3','Chapter 3','Networks'),chapter('b4','Chapter 4','Networks'),chapter('b5','Chapter 5','Networks')]};
  const multi={...card,chapters:[...card.chapters!,chapter('n3','Chapter 3','Networks'),chapter('n5','Chapter 5','Networks')]};
  const choices=chatChapterPlanChoices([multi,second],{numbers:[3,4,5]},'alice',day,zone);
  expect(choices.map(s=>[s.original.id,s.syllabusChapters.map(c=>c.id)])).toEqual([['exam',['three','four','five']],['exam',['n3','other','n5']],['second',['b3','b4','b5']]]);
  expect(choices.every(s=>verifyChatChapterPlanSeed(s,'alice',day,zone,[multi,second]))).toBe(true);
  expect(chatChapterPlanChoices([multi,multi],{numbers:[3,4,5]},'alice',day,zone)).toEqual([]);
  expect(chatChapterPlanChoices([multi,second],{numbers:[1]},'alice',day,zone)).toEqual([]);
  expect(chatChapterPlanChoices([multi,second],{titles:['Graphs']},'alice',day,zone).map(s=>s.original.id)).toEqual(['exam']);
 });
 it('refuses all-or-none when a requested row is ambiguous, reviewed, booked, missing, late or archived',()=>{
  const reviewed={...card,chapters:card.chapters!.map(c=>c.id==='four'?{...c,status:'reviewed' as const}:c)};
  const booked={...card,studyPlan:{targetMinutes:20,sessions:[{id:'booking',chapterId:'four',day,topic:'Algorithms: Chapter 4',minutes:20,complete:false,onAgenda:true}]}};
  for(const row of [reviewed,booked,{...card,archived:{day,zone}},{...card,dueDate:day},{...card,chapters:[...card.chapters!,chapter('extra','Chapter 4: Other')]}]){
   expect(chatChapterPlanChoices([row],{numbers:[3,4,5]},'alice',day,zone)).toEqual([]);
  }
 });
});
