import {describe,it,expect} from 'vitest';
import {makeOfflineMoveIntent,offlineMoveReviewSeed,readOfflineMoveQueue,validOfflineMoveQueue} from '../src/planner/offlineMoveIntent';
import {accountOwnerForStorageKey,archiveDeviceKeys} from '../src';
import type {AgendaReadback} from '../src/planner/agendaReadback';
import type {OfflineStatusSource} from '../src/planner/offlineTaskStatus';
import type {OneOffEditSource} from '../src/planner/reviewedOneOffEdit';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(1),other=id(2),day='2026-12-24',zone='Asia/Karachi',next='2026-12-25';
const source:OfflineStatusSource={id:id(3),task_id:id(4),title:'Prepare notes',day,status:'pending',clock:'14:00:00',at:'2026-12-24T09:00:00Z',minutes:20,task_revision:id(5),occurrence_revision:id(6)};
const snapshot:AgendaReadback={version:1,owner,zone,day,confirmedAt:'2026-12-24T06:00:00Z',rows:[{id:source.id,title:source.title,day,time:'14:00',minutes:20,status:'pending',clockNeedsReview:false,kind:'one_off',offlineSource:source}]};
const live:OneOffEditSource={id:source.id,task_id:source.task_id,day,title:source.title,effort:2,important:false,minutes:20,status:'pending',clock:source.clock,task_clock:source.clock,at:source.at,override:false};
describe('offline reschedule note',()=>{
 it('only captures a verified pending current-day one-off and never mutates its readback',()=>{
  const before=JSON.stringify(snapshot),note=makeOfflineMoveIntent(snapshot,owner,day,zone,id(7),source.id,{day:next,clock:null});
  expect(note?.destination).toEqual({day:next,clock:null});expect(JSON.stringify(snapshot)).toBe(before);
  for(const kind of ['routine',undefined] as const)expect(makeOfflineMoveIntent({...snapshot,rows:[{...snapshot.rows[0],kind}]},owner,day,zone,id(7),source.id,{day:next,clock:null})).toBeNull();
  expect(makeOfflineMoveIntent(snapshot,other,day,zone,id(7),source.id,{day:next,clock:null})).toBeNull();
  expect(makeOfflineMoveIntent(snapshot,owner,day,'UTC',id(7),source.id,{day:next,clock:null})).toBeNull();
  expect(makeOfflineMoveIntent(snapshot,owner,day,zone,id(7),source.id,{day:'2026-12-23',clock:null})).toBeNull();
  expect(makeOfflineMoveIntent(snapshot,owner,day,zone,id(7),source.id,{day,clock:'14:00'})).toBeNull();
 });
 it('uses existing canonical editor only after exact cached revisions and independent review match',()=>{
  const note=makeOfflineMoveIntent(snapshot,owner,day,zone,id(7),source.id,{day:next,clock:'15:30'})!;
  expect(offlineMoveReviewSeed(note,owner,day,zone,[source],live)?.destination).toEqual({day:next,time:'15:30'});
  expect(offlineMoveReviewSeed(note,owner,day,zone,[{...source,task_revision:id(8)}],live)).toBeNull();
  expect(offlineMoveReviewSeed(note,owner,day,zone,[source],{...live,title:'Edited'})).toBeNull();
  expect(offlineMoveReviewSeed(note,owner,day,zone,[source,source],live)).toBeNull();
  expect(offlineMoveReviewSeed(note,other,day,zone,[source],live)).toBeNull();
  expect(offlineMoveReviewSeed(note,owner,next,zone,[source],live)).toBeNull();
 });
 it('bounds owner-local queue and refuses duplicate or malformed intents',()=>{
  const note=makeOfflineMoveIntent(snapshot,owner,day,zone,id(7),source.id,{day:next,clock:null})!;
  expect(validOfflineMoveQueue({version:1,owner,items:[note]},owner)).toBe(true);
  expect(validOfflineMoveQueue({version:1,owner,items:[note,{...note,id:id(8)}]},owner)).toBe(false);
  expect(readOfflineMoveQueue(JSON.stringify({version:1,owner,items:[note]}),other)).toBeNull();
  expect(readOfflineMoveQueue('{',owner)).toBeNull();
  const key='@lifequest/offline-move-intent/v1/'+owner;expect(accountOwnerForStorageKey(key)).toBe(owner);expect(archiveDeviceKeys(owner,'device-plans',[key,'@lifequest/offline-move-intent/v1/'+other])).toEqual([key]);
 });
});
