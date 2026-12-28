import {describe,it,expect} from 'vitest';
import {parseChatProgressBatch,makeProgressBatchReview,applyProgressBatchReview,parseCardNotesRecap,recapCardNotes} from '../src/planner/chatProgressBatch';
import {parseChatCardProgress} from '../src/planner/chatExamDeadline';
import type {ProjectCard} from '../src/planner/projects';
const day='2026-12-23',owner='ada',zone='Asia/Karachi';
const a:ProjectCard={id:'a',kind:'exam',title:'Networks',dueDate:'2027-01-04',nextStep:'Chapter 3',progress:[{id:'old',date:'2026-12-20',note:'Old record'}]};
const b:ProjectCard={id:'b',kind:'project',title:'Portfolio',dueDate:'',nextStep:'Outline',progress:[]};
const c:ProjectCard={id:'c',kind:'project',title:'Other',dueDate:'',nextStep:'',progress:[]};
const cards=[a,b,c];
function draft(list=cards,command='Log progress: exam Networks: Revised chapter 2; project Portfolio: Finished draft'){
 const parsed=parseChatProgressBatch(command);if(parsed?.kind!=='draft')throw Error('expected parser draft');
 let i=0;return makeProgressBatchReview(parsed.requests,owner,day,zone,list,()=>String(++i));
}
describe('explicit progress across several saved cards',()=>{
 it('keeps existing single free-form note unchanged and refuses incomplete lists',()=>{
  expect(parseChatProgressBatch('Log progress for project Portfolio: Did one; did two')).toBeNull();
  expect(parseChatCardProgress('Log progress for project Portfolio: Did one; did two')).toMatchObject({kind:'review',request:{progressNote:'Did one; did two'}});
  expect(parseChatProgressBatch('Log progress: exam Networks: done; project')).toEqual({kind:'clarify'});
  expect(parseChatProgressBatch('Log progress: exam Networks: done')).toEqual({kind:'clarify'});
 });
 it('refuses ambiguous, missing or repeated saved card names',()=>{
  expect(draft([...cards,{...a,id:'d'}])).toHaveProperty('error');
  expect(draft([a,c])).toHaveProperty('error');
  expect(draft(cards,'Log progress: exam Networks: one; exam Networks: two')).toHaveProperty('error');
  expect(draft([{...a,completed:true},b])).toHaveProperty('error');
 });
 it('applies selected authored edits atomically and preserves all other fields',()=>{
  const result=draft();if(!('review'in result))throw Error(result.error);
  result.review.rows[0].note='Reviewed Chapter 3';result.review.rows[1].selected=false;
  const saved=applyProgressBatchReview(result.review,owner,day,zone,cards);
  if(!('cards'in saved))throw Error(saved.error);
  expect(saved.count).toBe(1);expect(saved.cards[0]).toEqual({...a,progress:[{id:'1',date:day,note:'Reviewed Chapter 3'},...a.progress]});
  expect(saved.cards[1]).toBe(b);expect(saved.cards[2]).toBe(c);expect(cards[0]).toBe(a);
 });
 it('recaps only dated manual notes, not focus or recall records',()=>{
  expect(parseCardNotesRecap('Show my card progress today')).toBe('today');
  expect(parseCardNotesRecap('What did I record on my cards yesterday?')).toBe('yesterday');
  expect(parseCardNotesRecap('Show my card notes in the last 7 days')).toBe('week');
  expect(parseCardNotesRecap('What did I do today?')).toBeNull();
  const list=[{...a,progress:[{id:'p',date:day,note:'Revised a chapter'},{id:'f',date:day,note:'Focus',focusLog:{minutes:10,finishedAtMs:0,finishedZone:zone}},...a.progress]},b];
  expect(recapCardNotes(list,day,'today')).toMatchObject({count:1,notes:[{title:'Networks',note:'Revised a chapter'}]});
  expect(recapCardNotes(list,day,'yesterday')).toMatchObject({count:0});
  expect(recapCardNotes(list,day,'week')).toMatchObject({count:2});
  expect(parseCardNotesRecap('Show my card notes this week')).toBe('week_to_date');
  expect(recapCardNotes(list,day,'week_to_date')).toMatchObject({count:1,start:'2026-12-21'});
 });
 it('distinguishes a note dated yesterday from the actual day it was entered',()=>{
  const notes=[{...a,progress:[{id:'manual',date:'2026-12-22',recordedOn:day,note:'My recollection'},{id:'ordinary',date:day,note:'Today'}]}];
  expect(parseCardNotesRecap('Show my card notes for yesterday')).toBe('yesterday');
  expect(recapCardNotes(notes,day,'yesterday')).toMatchObject({count:1,backfilled:1,notes:[{day:'2026-12-22',recordedOn:day}]});
  expect(recapCardNotes(notes,day,'yesterday','recorded')).toMatchObject({count:0,backfilled:0});
  expect(recapCardNotes(notes,day,'today','recorded')).toMatchObject({count:2,backfilled:1});
  expect(recapCardNotes(notes,day,'today')).toMatchObject({count:1,backfilled:0});
 });
 it('rejects stale second card, duplicate note, wrong owner/day/zone with no partial writes',()=>{
  const result=draft();if(!('review'in result))throw Error(result.error);
  const original=JSON.stringify(cards);
  expect(applyProgressBatchReview(result.review,owner,day,zone,[a,{...b,nextStep:'Changed'},c])).toHaveProperty('error');
  for(const [o,d,z] of [['other',day,zone],[owner,'2026-12-24',zone],[owner,day,'UTC']])expect(applyProgressBatchReview(result.review,o,d,z,cards)).toHaveProperty('error');
  const duplicate=[a,{...b,progress:[{id:'oldnote',date:day,note:'Finished draft'}]},c];const q=draft(duplicate);if(!('review'in q))throw Error(q.error);
  expect(applyProgressBatchReview(q.review,owner,day,zone,duplicate)).toHaveProperty('error');
  expect(JSON.stringify(cards)).toBe(original);
 });
});
