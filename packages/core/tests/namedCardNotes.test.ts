import {describe,it,expect} from 'vitest';
import {parseNamedCardNotes,namedNotesCandidates,namedCardNotes,namedNotesRange} from '../src/planner/namedCardNotes';
import type {ProjectCard} from '../src/planner/projects';
const today='2026-12-23';
const exam:ProjectCard={id:'e',kind:'exam',title:'Networks',dueDate:'2027-01-04',nextStep:'Review',progress:[
 {id:'1',date:today,note:'Current note'},
 {id:'2',date:'2026-12-22',recordedOn:today,note:'Earlier recollection'},
 {id:'3',date:'2026-12-20',note:'Sunday note'},
 {id:'4',date:'2026-11-30',note:'Older note'},
 {id:'5',date:today,note:'Focus record',focusLog:{minutes:10,finishedAtMs:0,finishedZone:'Asia/Karachi'}}
]};
describe('named card note review',()=>{
 it('recognizes explicit read vs entered-date queries, no guessed card or mutation',()=>{
  expect(parseNamedCardNotes('Show my progress notes for exam "Networks" this week?')).toEqual({kind:'exam',title:'Networks',window:'week_to_date',basis:'dated'});
  expect(parseNamedCardNotes('What progress did I record for project Portfolio in the last 30 days?')).toEqual({kind:'project',title:'Portfolio',window:'month',basis:'recorded'});
  expect(parseNamedCardNotes('Please review notes on my exam Networks yesterday')).toMatchObject({window:'yesterday'});
  for(const text of ['Log progress for exam Networks: Today','What did I do today?','Show progress for Networks today','Show my card notes today','Show progress for exam Networks'])expect(parseNamedCardNotes(text)).toBeNull();
 });
 it('preserves exact named identities including archived and completed matches',()=>{
  const query=parseNamedCardNotes('Show progress for exam networks today')!;
  const peer={...exam,id:'b',completed:true},archived={...exam,id:'c',archived:{day:today,zone:'Asia/Karachi'}};
  expect(namedNotesCandidates([exam,peer,archived,{...exam,id:'p',kind:'project'}],query)?.map(x=>x.id)).toEqual(['e','b','c']);
  expect(namedNotesCandidates([exam,exam],query)).toBeNull();
 });
 it('distinguishes entered and note dates, never includes evidence as notes and never truncates',()=>{
  const query=parseNamedCardNotes('Show progress for exam Networks today')!;
  expect(namedCardNotes(exam,today,query,'dated')?.notes.map(x=>x.id)).toEqual(['1']);
  expect(namedCardNotes(exam,today,query,'recorded')?.notes.map(x=>x.id)).toEqual(['1','2']);
  const week={...query,window:'week_to_date' as const};
  expect(namedCardNotes(exam,today,week,'dated')?.notes.map(x=>x.id)).toEqual(['1','2']);
  expect(namedCardNotes(exam,today,{...query,window:'month'},'dated')?.notes.map(x=>x.id)).toEqual(['1','2','3','4']);
  expect(parseNamedCardNotes('Show progress notes for exam Networks in the last 14 days')?.window).toBe('fortnight');
  expect(namedCardNotes(exam,today,{...query,window:'fortnight'},'dated')?.notes.map(x=>x.id)).toEqual(['1','2','3']);
  const many={...exam,progress:Array.from({length:17},(_,i)=>({id:String(i),date:today,note:'Full '+i+' '.repeat(2)+'x'.repeat(360)}))};
  expect(namedCardNotes(many,today,query,'dated')?.notes).toEqual(many.progress);
  expect(namedCardNotes({...exam,progress:[exam.progress[0],exam.progress[0]]},today,query,'dated')).toBeNull();
  expect(namedCardNotes(exam,today,{...query,title:'Other'},'dated')).toBeNull();
  expect(namedNotesRange(today,'week_to_date')).toEqual({start:'2026-12-21',end:today});
 });
});
