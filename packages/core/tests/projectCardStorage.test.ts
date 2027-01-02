import {describe,it,expect} from 'vitest';
import {inspectProjectCardDocument} from '../src/planner/projectCardStorage';
const owner='00000000-0000-4000-8000-000000000071';
const card=(id:string,title='Verified exam')=>({id,title,kind:'exam',dueDate:'2027-01-04',nextStep:'Read chapter',important:true,progress:[{id:'note',date:'2026-12-23',note:'Reviewed chapter one',recordedOn:'2026-12-24'}],studyPlan:{targetMinutes:30,sessions:[{id:'s1',day:'2026-12-24',topic:'Chapter one',minutes:30,complete:false,plannedTime:'09:00',reminderTime:'09:00',onAgenda:true}]},completed:false});
describe('exact local project document inspection',()=>{
 it('loads complete documents, retaining valid history and authored settings',()=>{
  const a=card('a'),b={...card('b','Archived exam'),archived:{day:'2026-12-23',zone:'UTC'}};
  const result=inspectProjectCardDocument(JSON.stringify([a,b]),owner);
  expect(result.kind).toBe('valid');if(result.kind==='valid')expect(JSON.parse(JSON.stringify(result.cards))).toEqual([a,b]);
  expect(inspectProjectCardDocument(null,owner)).toEqual({kind:'valid',cards:[]});
 });
 it('retains exact source bytes and only independently readable rows',()=>{
  const a=card('a'),invalid={...card('bad'),progress:'damaged'},b=card('b','Second exam'),raw=JSON.stringify([a,invalid,b],null,2);
  const result=inspectProjectCardDocument(raw,owner);
  expect(result.kind).toBe('recoverable');
  if(result.kind==='recoverable'){expect(result.review.raw).toBe(raw);expect(result.review.rejected).toEqual([{position:2,reason:'invalid'}]);expect(JSON.parse(JSON.stringify(result.review.cards))).toEqual([a,b]);expect(result.review.total).toBe(3);}
 });
 it('quarantines every duplicate identity including a damaged duplicate, never chooses one',()=>{
  const a=card('same'),bad={id:'same',progress:null},b=card('other');const result=inspectProjectCardDocument(JSON.stringify([a,bad,b]),owner);
  expect(result.kind).toBe('recoverable');if(result.kind==='recoverable'){expect(result.review.cards.map(c=>c.id)).toEqual(['other']);expect(result.review.rejected).toEqual([{position:1,reason:'duplicate'},{position:2,reason:'duplicate'}]);}
 });
 it('does not reconstruct malformed JSON or replace an entirely unreadable library',()=>{
  expect(inspectProjectCardDocument('[{"id":"x"',owner)).toEqual({kind:'unreadable',reason:'invalid_document'});
  expect(inspectProjectCardDocument('{}',owner)).toEqual({kind:'unreadable',reason:'invalid_document'});
  expect(inspectProjectCardDocument(JSON.stringify([null,{...card('x'),studyPlan:{targetMinutes:30,sessions:[null]}},{...card('y'),kind:'broken'}]),owner)).toEqual({kind:'unreadable',reason:'no_readable_cards'});
 });
 it('rejects bad nested data and foreign paused revisions; never silently drops damaged state',()=>{
  const list=[card('good'),{...card('invalid-focus'),focusSession:{foo:'bar'}},{...card('invalid-evidence'),fileEvidence:{name:'../../private'}},{...card('invalid-clock'),studyPlan:{targetMinutes:30,sessions:[{id:'s1',day:'2026-12-24',topic:'Chapter one',minutes:30,complete:false,plannedTime:'09:00',reminderTime:'10:00'}]}},{...card('invalid-review'),revisionQuestions:[{id:'q',prompt:'Q',answer:'A',schedule:{stage:99,dueOn:'2026-12-24'}}]}];
  const result=inspectProjectCardDocument(JSON.stringify(list),owner);expect(result.kind).toBe('recoverable');
  if(result.kind==='recoverable'){expect(result.review.cards.map(c=>c.id)).toEqual(['good']);expect(result.review.rejected).toHaveLength(4);}
 });
 it('preserves optional follow-up dates, refuses malformed dates without silently changing the card',()=>{
  const first={...card('future'),checkInOn:'2027-01-07'},cleared={...card('cleared'),checkInOn:''},legacy=card('legacy'),bad={...card('damaged'),checkInOn:'2026-02-30'};
  const raw=JSON.stringify([first,cleared,legacy,bad]);const result=inspectProjectCardDocument(raw,owner);
  expect(result.kind).toBe('recoverable');if(result.kind==='recoverable'){
    expect(result.review.cards.map(x=>[x.id,x.checkInOn])).toEqual([['future','2027-01-07'],['cleared',''],['legacy',undefined]]);
    expect(result.review.rejected).toEqual([{position:4,reason:'invalid'}]);expect(result.review.raw).toBe(raw);
  }
 });
 it('supports legacy missing optional next step without inventing dates or progress',()=>{
  const legacy={...card('legacy'),nextStep:undefined};const result=inspectProjectCardDocument(JSON.stringify([legacy]),owner);
  expect(result.kind).toBe('valid');if(result.kind==='valid'){expect(result.cards[0].nextStep).toBe('');expect(result.cards[0].dueDate).toBe(legacy.dueDate);}
 });
});
