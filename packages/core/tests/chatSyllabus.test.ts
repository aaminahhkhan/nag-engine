import {describe,it,expect} from 'vitest';
import {captureSyllabus,prepareChapterImport,validChapterImport,applyChapterImport,syllabusTargets,syllabusStatusQuery,accountKeysForDeletion,archiveDeviceKeys,type ProjectCard,type ChapterReviewRow} from '../src';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const card:ProjectCard={id:id(1),kind:'exam',title:'January exam',dueDate:'2027-01-29',nextStep:'',progress:[]};
const rows:ChapterReviewRow[]=[
 {id:id(2),subject:'Testing',title:'Regression',minutes:'30',difficulty:'hard',selected:true},
 {id:id(3),subject:'Maths',title:'Arrays',minutes:'45',difficulty:'easy',selected:true},
];
function prepare(target=card,items=rows) {
 const result=prepareChapterImport(id(4),target,items);
 if('error'in result)throw Error(result.error);
 return result.value;
}
describe('chat syllabus capture',()=>{
 it('captures explicit list and natural subject/chapter pairs without guessing estimates',()=>{
  expect(captureSyllabus('Add chapters to January exam: Testing / Regression / 30 min; Maths / Arrays')).toEqual({kind:'capture',capture:{examName:'January exam',rows:[
    {subject:'Testing',title:'Regression',minutes:'30'},{subject:'Maths',title:'Arrays',minutes:''}]}});
  expect(captureSyllabus('For January exam, I need to study Testing: Regression (30 min); Maths: Arrays for 45 minutes')).toEqual({kind:'capture',capture:{examName:'January exam',rows:[
    {subject:'Testing',title:'Regression',minutes:'30'},{subject:'Maths',title:'Arrays',minutes:'45'}]}});
  expect(captureSyllabus('Add chapters: Testing: Client/server architecture')).toEqual({kind:'capture',capture:{examName:null,rows:[{subject:'Testing',title:'Client/server architecture',minutes:''}]}});
  for(const text of ['Add chapters to January exam','Add chapters: Testing / Regression / next Friday','Add chapters: Testing: Regression; no subject','Add chapters: '+Array(13).fill('Maths: Topic').join(';'),'Add chapters: ' + 'x'.repeat(1500)])expect(captureSyllabus(text)).toEqual({kind:'invalid'});
  expect(captureSyllabus('I have to study tomorrow')).toBeNull();
 });
 it('matches only active exact exams, disambiguates duplicates, no auto-creation',()=>{
  const duplicate={...card,id:id(5)},project={...card,id:id(6),kind:'project' as const},completed={...card,id:id(7),completed:true};
  expect(syllabusTargets([card,duplicate,project,completed],'  January   EXAM ').map(c=>c.id)).toEqual([card.id,duplicate.id]);
  expect(syllabusTargets([card],'January')).toEqual([]);
  expect(syllabusStatusQuery('What chapters are left for January exam?')).toBe('January exam');
  expect(syllabusStatusQuery('Show my syllabus for January exam')).toBe('January exam');
  expect(syllabusStatusQuery('Show me my study progress')).toBeNull();
 });
 it('requires explicit valid duration and selected rows, rejects semantic duplicates before write',()=>{
  expect(prepareChapterImport(id(4),card,[{...rows[0],minutes:''}])).toHaveProperty('error');
  expect(prepareChapterImport(id(4),card,[{...rows[0],minutes:'1441'}])).toHaveProperty('error');
  expect(prepareChapterImport(id(4),card,[{...rows[0],selected:false}])).toHaveProperty('error');
  expect(prepareChapterImport(id(4),card,[rows[0],{...rows[1],subject:'testing',title:' regression '}])).toHaveProperty('error','Two selected chapters have the same subject and name. Keep only one.');
  const selected=prepare(card,[rows[0],{...rows[1],selected:false}]);
  expect(selected.rows).toHaveLength(1);
  expect(selected.rows[0]).toMatchObject({status:'not-started',estimatedMinutes:30});
 });
 it('appends atomically, stores exact immutable receipt, retries even after owner edits or removes chapters',()=>{
  const batch=prepare(),before=[card];
  const saved=applyChapterImport(before,batch);
  expect(saved.outcome).toBe('saved');expect(saved.cards[0].chapters).toEqual(batch.rows);
  expect(saved.cards[0].syllabusImports).toEqual([batch]);expect(card.chapters).toBeUndefined();
  expect(applyChapterImport(saved.cards,batch)).toEqual({cards:saved.cards,outcome:'already-saved'});
  const edited=[{...saved.cards[0],title:'Renamed',completed:true,chapters:[{...batch.rows[0],status:'reviewed' as const}]}];
  expect(applyChapterImport(edited,batch)).toEqual({cards:edited,outcome:'already-saved'});
  const changed={...batch,rows:[{...batch.rows[0],estimatedMinutes:100},batch.rows[1]]};
  expect(applyChapterImport(edited,changed)).toEqual({cards:edited,outcome:'invalid'});
 });
 it('rejects stale exam, duplicate and reused ID without partial changes or editing other cards',()=>{
  const batch=prepare(),other={...card,id:id(8),title:'February exam'};
  const duplicate=[{...card,chapters:[{...batch.rows[0],id:id(9),subject:'testing',title:'REGRESSION'}]},other];
  expect(applyChapterImport(duplicate,batch)).toEqual({cards:duplicate,outcome:'duplicate'});
  const stale=[{...card,title:'Changed'},other];
  expect(applyChapterImport(stale,batch)).toEqual({cards:stale,outcome:'changed'});
  expect(applyChapterImport([other],batch).outcome).toBe('changed');
  expect(validChapterImport({...batch,rows:[{...batch.rows[0],status:'reviewed'}]})).toBe(false);
  expect(applyChapterImport([card,other],batch).cards[1]).toBe(other);
 });
 it('includes the exact owner recovery draft in account cleanup and personal archive only',()=>{
  const ours='@lifequest/chat-syllabus-review/v1/'+id(1),theirs='@lifequest/chat-syllabus-review/v1/'+id(9);
  expect(accountKeysForDeletion(id(1),[ours,theirs])).toEqual([ours]);
  expect(archiveDeviceKeys(id(1),'device-plans',[ours,theirs])).toEqual([ours]);
 });
});
