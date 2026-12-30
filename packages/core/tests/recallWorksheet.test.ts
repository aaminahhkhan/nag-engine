import {describe,it,expect} from 'vitest';
import {recallWorksheetCandidates,makeRecallWorksheet,verifyRecallWorksheetSeed,MAX_WORKSHEET_QUESTIONS,type ProjectCard,type RecallWorksheetSelection} from '../src';
const owner='private-owner',day='2026-12-23',zone='Asia/Karachi';
const card:ProjectCard={id:'private-card',title:'Networks exam',kind:'exam',dueDate:'2027-01-10',nextStep:'private plan note',progress:[{id:'private-progress',date:day,note:'private progress'}],chapters:[{id:'chapter1',subject:'Networking',title:'Addressing',estimatedMinutes:30,difficulty:'easy',status:'learning'}],revisionQuestions:[
 {id:'private-q1',prompt:'What is a subnet?',answer:'Private authored answer',chapterId:'chapter1',explanation:'Private authored explanation'},
 {id:'private-q2',prompt:'Which is a routing protocol?',choices:['TCP','OSPF','HTTP'],correctChoice:1,answer:'OSPF',explanation:'It exchanges routing information.',schedule:{stage:1,lastReviewedOn:'2026-12-22',dueOn:'2026-12-26'}},
]};
const seed=(view:RecallWorksheetSelection['view']={chapterId:null,query:'',filter:'all'}):RecallWorksheetSelection=>({owner,day,zone,original:card,view,eligibleIds:recallWorksheetCandidates(card,view,day)!.map(q=>q.id)});
describe('private authored recall worksheet',()=>{
 it('uses exact authored set in source order, hides answers/explanations unless expressly selected',()=>{
  const s=seed(),keys=['private-q2','private-q1'],before=JSON.stringify(card);
  const plain=makeRecallWorksheet(s,keys,false)!;
  expect(plain.filename).toBe('lifequest-recall-2026-12-23.txt');expect(plain.questionCount).toBe(2);
  expect(plain.text).toContain('1. What is a subnet?');expect(plain.text).toContain('Topic: Networking · Addressing');expect(plain.text).toContain('2. Which is a routing protocol?');expect(plain.text).toContain('B. OSPF');
  for(const secret of ['ANSWER KEY','Private authored answer','Private authored explanation','It exchanges routing information.','private-q1','private-card','private-owner','private progress','private plan note','2027-01-10'])expect(plain.text).not.toContain(secret);
  const keyed=makeRecallWorksheet(s,keys,true)!;expect(keyed.text).toContain('ANSWER KEY — original authored answers');expect(keyed.text).toContain('1. Private authored answer');expect(keyed.text).toContain('2. B. OSPF');expect(keyed.text).toContain('Private authored explanation');expect(keyed.text).toContain('It exchanges routing information.');expect(JSON.stringify(card)).toBe(before);
 });
 it('reuses true scope and does not broaden due/chapter/search or accept other IDs',()=>{
  for(const v of [{chapterId:'chapter1',query:'',filter:'all'},{chapterId:null,query:'subnet',filter:'all'},{chapterId:null,query:'',filter:'due'}] as const){
   const s=seed(v);expect(s.eligibleIds).toEqual(['private-q1']);expect(makeRecallWorksheet(s,['private-q2'],true)).toBeNull();expect(makeRecallWorksheet(s,['private-q1'],true)?.questionCount).toBe(1);
  }
  expect(makeRecallWorksheet({...seed(),eligibleIds:['private-q2']},['private-q2'],true)).toBeNull();
  expect(makeRecallWorksheet(seed(),['private-q1','private-q1'],false)).toBeNull();expect(makeRecallWorksheet(seed(),[],false)).toBeNull();
 });
 it('refuses changed source, owner/calendar, bad chapter/duplicate and oversized selection',()=>{
  const s=seed();expect(verifyRecallWorksheetSeed(s,card,owner,day,zone)).toBe(true);
  expect(verifyRecallWorksheetSeed(s,{...card,title:'Different'},owner,day,zone)).toBe(false);
  expect(verifyRecallWorksheetSeed(s,card,'other',day,zone)).toBe(false);expect(verifyRecallWorksheetSeed(s,card,owner,'2026-12-24',zone)).toBe(false);expect(verifyRecallWorksheetSeed(s,card,owner,day,'UTC')).toBe(false);
  expect(recallWorksheetCandidates({...card,revisionQuestions:[card.revisionQuestions![0],card.revisionQuestions![0]]},s.view,day)).toBeNull();
  expect(recallWorksheetCandidates(card,{...s.view,chapterId:'removed'},day)).toBeNull();
  const big={...card,revisionQuestions:Array.from({length:MAX_WORKSHEET_QUESTIONS+1},(_,i)=>({...card.revisionQuestions![0],id:'q'+i}))};
  const large={...s,original:big,eligibleIds:big.revisionQuestions.map(q=>q.id)};
  expect(makeRecallWorksheet(large,large.eligibleIds,false)).toBeNull();
  expect(makeRecallWorksheet(large,large.eligibleIds.slice(0,40),false)?.questionCount).toBe(40);
 });
});
