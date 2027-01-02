import {describe,it,expect} from 'vitest';
import {parseProofBackupList,parseProofBackupRead,parseProofBackupReceipt,sameAchievementCard,safeAchievementBackupPhoto,validateProofArchive,type AchievementProofCard} from '../src';
const owner='owner-a',id='photo-1',token='00000000-0000-4000-8000-000000000521',date='2026-12-23T13:00:00.000Z';
const card:AchievementProofCard={id,title:'First demo',note:'Fictional proof only',createdAt:date,photo:{mime:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX9sAAAAASUVORK5CYII='}};
const row={id,token,title:card.title,created_at:date,backed_up_at:date,photo_chars:card.photo.base64.length};
const list={owner_id:owner,revision:1,used_bytes:300,rows:[row]};
describe('private proof backup responses',()=>{
 it('accepts metadata only for the exact current owner and rejects duplicate/oversized/malformed results',()=>{
  const parsed=parseProofBackupList(list,owner);expect(parsed?.rows[0].title).toBe(card.title);
  expect(parseProofBackupList(list,'other')).toBeNull();
  for(const bad of [{...list,rows:[row,row]},{...list,used_bytes:1},{...list,revision:-1},{...list,rows:[{...row,token:'wrong'}]},{...list,used_bytes:6000001}])expect(parseProofBackupList(bad,owner)).toBeNull();
 });
 it('binds read and mutation receipts to the exact reviewed owner/card/token',()=>{
  const meta=parseProofBackupList(list,owner)!.rows[0],raw={owner_id:owner,outcome:'found',id,token,card};
  expect(parseProofBackupRead(raw,owner,meta)).toEqual(card);
  expect(parseProofBackupRead({...raw,token:'other'},owner,meta)).toBeNull();
  expect(parseProofBackupRead({...raw,card:{...card,title:'Changed'}},owner,meta)).toBeNull();
  const receipt={owner_id:owner,id,token,revision:1,outcome:'saved'};
  expect(parseProofBackupReceipt(receipt,owner,id,'save')).toMatchObject({outcome:'saved',token});
  expect(parseProofBackupReceipt(receipt,'other',id,'save')).toBeNull();
  expect(parseProofBackupReceipt(receipt,owner,id,'remove')).toBeNull();
  expect(sameAchievementCard(card,{...card,note:'Different'})).toBe(false);
  expect(safeAchievementBackupPhoto(card.photo)).toBe(true);
  const jpeg='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAkGBwgHBgkIBwgKCgkLDRYPDQwMDRsUFRAWIB0iIiAdHx8kKDQsJCYxJx8fLT0tMTU3Ojo6Iys/RD84QzQ5Ojf/2wBDAQoKCg0MDRoPDxo3JR8lNzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzf/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCKiiiveOo//9k=';
  expect(safeAchievementBackupPhoto({mime:'image/jpeg',base64:jpeg})).toBe(true);
  const huge=Uint8Array.from(atob(card.photo.base64),c=>c.charCodeAt(0));huge[18]=8;huge[19]=0;
  expect(safeAchievementBackupPhoto({mime:'image/png',base64:btoa(String.fromCharCode(...huge))})).toBe(false);
 });
 it('exports only verified selected current-owner proof rows, with no token or revision',()=>{
  const raw={owner_id:owner,rows:[{user_id:owner,card,backed_up_at:date,token}]};
  expect(validateProofArchive(raw,owner)).toEqual([{user_id:owner,card,backed_up_at:date}]);
  expect(()=>validateProofArchive(raw,'other')).toThrow();
  expect(()=>validateProofArchive({...raw,rows:[raw.rows[0],raw.rows[0]]},owner)).toThrow();
 });
});
