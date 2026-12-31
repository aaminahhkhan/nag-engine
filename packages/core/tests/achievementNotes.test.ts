import {describe,it,expect} from 'vitest';
import {applyAchievementNoteReview,decodeAchievementNotes,validateAchievementNoteDraft,readAchievementCard,accountKeysForDeletion,accountOwnerForStorageKey,archiveDeviceKeys,type AchievementNotes,type AchievementNoteReview} from '../src';
const owner='00000000-0000-4000-8000-000000000071',other='00000000-0000-4000-8000-000000000072',day='2026-12-23T11:00:00.000Z',later='2026-12-24T12:00:00.000Z';
const blank:AchievementNotes={owner,version:1,notes:[]};
const create:AchievementNoteReview={owner,original:blank,id:'note-one',mode:'create',draft:{title:' Finished demo ',note:' A little victory. '}};
describe('Private written achievement memories',()=>{
 it('writes authored text without creating photo proof or inferred achievement',()=>{
  const result=applyAchievementNoteReview(create,blank,owner,day);if('error'in result)throw Error(result.error);
  expect(result.book.notes).toEqual([{id:'note-one',title:'Finished demo',note:'A little victory.',createdAt:day,updatedAt:day}]);
  expect(decodeAchievementNotes(JSON.stringify(result.book),owner)).toEqual(result.book);
  expect(readAchievementCard(result.book.notes[0])).toBeNull();
  expect(blank.notes).toEqual([]);
 });
 it('rejects invalid empty/oversize text, duplicate or stale identities, foreign owners and corrupt documents',()=>{
  expect(validateAchievementNoteDraft({title:'',note:'a'})).toMatch(/title/);
  expect(validateAchievementNoteDraft({title:'bad\nline',note:'a'})).toMatch(/line/);
  expect(validateAchievementNoteDraft({title:'a',note:'x'.repeat(501)})).toMatch(/500/);
  const made=applyAchievementNoteReview(create,blank,owner,day);if('error'in made)throw Error(made.error);
  const book=made.book;
  expect(applyAchievementNoteReview(create,book,owner,day)).toHaveProperty('error');
  expect(applyAchievementNoteReview({...create,original:book},book,owner,day)).toHaveProperty('error');
  expect(applyAchievementNoteReview(create,blank,other,day)).toHaveProperty('error');
  for(const malformed of ['{',JSON.stringify({...book,owner:other}),JSON.stringify({...book,notes:[book.notes[0],book.notes[0]]}),JSON.stringify({...book,extra:'unrecognized'}),JSON.stringify({...book,notes:[{...book.notes[0],photo:{base64:'unrecognized'}}]})])expect(decodeAchievementNotes(malformed,owner)).toBeNull();
  expect(decodeAchievementNotes(null,owner)).toEqual(blank);
 });
 it('edits/removes only the exact reviewed note, preserving another note and original dates',()=>{
  const first=applyAchievementNoteReview(create,blank,owner,day);if('error'in first)throw Error(first.error);
  const second=applyAchievementNoteReview({...create,original:first.book,id:'note-two',draft:{title:'Other',note:'Other moment'}},first.book,owner,day);if('error'in second)throw Error(second.error);
  const edit={...create,original:second.book,mode:'edit' as const,draft:{title:'Updated',note:'More details'}};
  const updated=applyAchievementNoteReview(edit,second.book,owner,later);if('error'in updated)throw Error(updated.error);
  expect(updated.book.notes[0]).toBe(second.book.notes[0]);expect(updated.book.notes[1]).toMatchObject({id:'note-one',title:'Updated',createdAt:day,updatedAt:later});
  expect(applyAchievementNoteReview(edit,updated.book,owner,later)).toHaveProperty('error');
  expect(applyAchievementNoteReview({...edit,original:updated.book},updated.book,owner,day)).toHaveProperty('error');
  const removed=applyAchievementNoteReview({...edit,original:updated.book,mode:'remove'},updated.book,owner,later);if('error'in removed)throw Error(removed.error);
  expect(removed.book.notes).toEqual([second.book.notes[0]]);
 });
 it('is included only in current-owner plans export and exact confirmed account cleanup',()=>{
  const k='@lifequest/achievement-notes/v1/'+owner,p='@lifequest/achievement-notes/v1/'+other,photo='@lifequest/achievement-proof/v1/'+owner+'/proof';
  expect(accountOwnerForStorageKey(k)).toBe(owner);expect(accountOwnerForStorageKey(k+'/extra')).toBeNull();
  expect(accountKeysForDeletion(owner,[k,p,photo,k+'/foreign'])).toEqual([k,photo].sort());
  expect(archiveDeviceKeys(owner,'device-plans',[k,p,photo,k+'/extra'])).toEqual([k]);
  expect(archiveDeviceKeys(owner,'device-photos',[k,p,photo])).toEqual([photo]);
 });
});
