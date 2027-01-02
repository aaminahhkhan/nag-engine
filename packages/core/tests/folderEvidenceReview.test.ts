import {describe,expect,it} from 'vitest';
import {applyProjectFolderReview,folderFileMetadata,reviewProjectFolder,FILE_SCAN_LIMIT,FOLDER_REVIEW_CARD_LIMIT,type FileClue,type ProjectCard,type ProjectFileEvidence} from '../src';
const context={owner:'a',day:'2026-12-23',zone:'Asia/Karachi'},now=Date.parse('2026-12-23T12:00Z');
const clue=(name:string,modifiedAt=100):FileClue=>({name,modifiedAt});
const evidence=(name:string):ProjectFileEvidence=>({...clue(name,10),checkedAt:now-100,source:'manual'});
const card=(id:string,title:string,fileEvidence?:ProjectFileEvidence,completed=false):ProjectCard=>({id,title,kind:'project',nextStep:'Finish',dueDate:'',progress:[],fileEvidence,completed});
const cards=[card('exact','Grade 10 test',evidence('GRADE 10 TEST.pdf')),card('new','Physics notes'),card('ambiguous','Class notes',evidence('old.txt')),card('missing','English notes',evidence('missing.docx')),card('none','Maths Homework'),card('done','Already done',evidence('finished.pdf'),true)];
const files=[clue('Grade 10 Test.pdf',300),clue('Physics Notes draft.pdf',250),clue('Physics Notes final.pdf',350),clue('old.txt'),clue('OLD.TXT'),clue('Physics Notes duplicate.docx'),clue('physics notes DUPLICATE.docx'),clue('Physics Notes.exe'),clue('finished.pdf')];
function plan(input=cards,source=files){const result=reviewProjectFolder(input,source,context,now);if('error'in result)throw Error(result.error);return result.review;}
describe('reviewed one-folder evidence',()=>{
 it('matches existing clues exactly and only offers uniquely named title-based suggestions; excludes completed cards',()=>{
  const review=plan();
  expect(review.rows.map(row=>[row.cardId,row.kind])).toEqual([['exact','exact'],['new','suggested'],['ambiguous','ambiguous'],['missing','missing'],['none','no_suggestion']]);
  expect(review.rows[0].candidates).toEqual([files[0]]);
  expect(plan([cards[0]],[clue(' Grade 10 Test.pdf ')]).rows[0].kind).toBe('missing');
  expect(review.rows[1].candidates).toEqual([files[2],files[1]]);
  expect(cards[0].fileEvidence?.name).toBe('GRADE 10 TEST.pdf');
 });
 it('updates only explicitly selected clues in a single new card array without touching work progress or other card objects',()=>{
  const review=plan(),out=applyProjectFolderReview(cards,review,[{cardId:'exact',file:files[0]},{cardId:'new',file:files[1]}],context,now+100);
  if('error'in out)throw Error(out.error);
  expect(out.count).toBe(2);
  expect(out.cards[0]).toEqual({...cards[0],fileEvidence:{...files[0],checkedAt:now,source:'folder'}});
  expect(out.cards[1]).toEqual({...cards[1],fileEvidence:{...files[1],checkedAt:now,source:'folder'}});
  for(let i=2;i<cards.length;i++)expect(out.cards[i]).toBe(cards[i]);
  expect(cards[1].fileEvidence).toBeUndefined();expect(out.cards[1].completed).toBe(false);
 });
 it('refuses changed selected title/clue, closed card, unreviewed file, duplicates, and changed owner/day atomically',()=>{
  const review=plan(),selected=[{cardId:'exact',file:files[0]},{cardId:'new',file:files[2]}];
  for(const changed of [
   [{...cards[0],title:'Changed'},...cards.slice(1)],
   [{...cards[0],fileEvidence:evidence('different.pdf')},...cards.slice(1)],
   [{...cards[0],fileEvidence:{...evidence('GRADE 10 TEST.pdf'),checkedAt:now+1}},...cards.slice(1)],
   [{...cards[0],completed:true},...cards.slice(1)],
   cards.slice(1),
  ])expect(applyProjectFolderReview(changed,review,selected,context,now+20)).toHaveProperty('error');
  expect(applyProjectFolderReview(cards,review,[{cardId:'new',file:clue('unknown.pdf')}],context,now+1)).toHaveProperty('error');
  expect(applyProjectFolderReview(cards,review,[selected[0],selected[0]],context,now+1)).toHaveProperty('error');
  expect(applyProjectFolderReview(cards,review,selected,{...context,owner:'b'},now+1)).toHaveProperty('error');
  expect(applyProjectFolderReview(cards,review,selected,{...context,day:'2026-12-24'},now+86400000)).toHaveProperty('error');
  expect(applyProjectFolderReview(cards,review,selected,{...context,zone:'UTC'},now+1)).toHaveProperty('error');
  expect(reviewProjectFolder(cards,files,{...context,zone:'Invalid/Zone'},now)).toHaveProperty('error');
  expect(applyProjectFolderReview(cards,review,selected,context,now-1)).toHaveProperty('error');
 });
 it('prohibits partial folders before touching entries, and bounds card/candidate reviews',()=>{
  const oversized={length:FILE_SCAN_LIMIT+1,get 0():FileClue{throw Error('must not inspect partial folder')}};
  expect(reviewProjectFolder(cards,oversized,context,now)).toHaveProperty('error');
  expect(reviewProjectFolder(Array.from({length:FOLDER_REVIEW_CARD_LIMIT+1},(_,i)=>card(String(i),'X')),files,context,now)).toHaveProperty('error');
  const suggestions=plan([card('new','Physics Notes')],Array.from({length:12},(_,i)=>clue('Physics Notes '+i+'.pdf',i+1)));
  expect(suggestions.rows[0].more).toBe(true);expect(suggestions.rows[0].candidates).toHaveLength(5);
 });
 it('projects only filename and last-modified metadata, never paths, data, or object references',()=>{
  const f={name:'test.pdf',lastModified:123,get webkitRelativePath(){throw Error('path accessed')},get size(){throw Error('size accessed')},arrayBuffer(){throw Error('bytes accessed')}};
  expect(folderFileMetadata([f])).toEqual({length:1,0:{name:'test.pdf',modifiedAt:123}});
  expect(folderFileMetadata({length:FILE_SCAN_LIMIT+1,get 0():never{throw Error('No names from an oversized folder');}})).toEqual({length:FILE_SCAN_LIMIT+1});
 });
});
