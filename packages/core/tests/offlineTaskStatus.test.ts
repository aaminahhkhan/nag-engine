import {describe,it,expect} from 'vitest';
import {attachOfflineStatusSources,makeAgendaReadback,readAgendaReadback,parseOfflineStatusSnapshot,parseOfflineStatusReceipt,validOfflineStatusRequest,validOfflineStatusQueue,decodeOfflineStatusQueue,accountKeysForDeletion,archiveDeviceKeys,type OfflineStatusSource,type HomeTaskItem,type OfflineStatusRequest,type OfflineStatusQueue} from '../src';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(1),other=id(2),day='2026-12-24',zone='Asia/Karachi',at=day+'T13:00:00Z';
const source:OfflineStatusSource={id:id(3),task_id:id(4),title:'Review notes',day,status:'pending',clock:'18:00:00',at,minutes:20,task_revision:id(5),occurrence_revision:id(6)};
const task:HomeTaskItem={id:source.id,task_id:source.task_id,title:source.title,kind:'one_off',important:true,effort:2,duration_min:20,scheduled_at:at,schedule_time:'18:00',occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0};
const request:OfflineStatusRequest={owner_id:owner,request_id:id(7),day,zone,desired:'done',source};
const q:OfflineStatusQueue={version:1,owner,items:[{version:1,stage:'local',request}]};
describe('offline check source and exact intention',()=>{
 it('adds source only to matching authoritative current-day readback, not a legacy/changed/foreign copy',()=>{
  const base=makeAgendaReadback(owner,zone,day,at,[task])!;
  expect(base.rows[0].offlineSource).toBeUndefined();
  const parsed=parseOfflineStatusSnapshot({owner_id:owner,zone,day,outcome:'snapshot',rows:[source]},owner,day,zone)!;
  const enriched=attachOfflineStatusSources(base,parsed);
  expect(enriched.rows[0].offlineSource).toEqual(source);
  expect(readAgendaReadback(JSON.stringify(enriched),owner)).toEqual(enriched);
  expect(readAgendaReadback(JSON.stringify(enriched),other)).toBeNull();
  expect(attachOfflineStatusSources(base,[{...source,title:'changed'}]).rows[0].offlineSource).toBeUndefined();
  expect(attachOfflineStatusSources(base,[{...source,status:'done'}]).rows[0].offlineSource).toBeUndefined();
  expect(attachOfflineStatusSources(base,[{...source,at:day+'T14:00:00Z'}]).rows[0].offlineSource).toBeUndefined();
  expect(parseOfflineStatusSnapshot({owner_id:other,zone,day,outcome:'snapshot',rows:[source]},owner,day,zone)).toBeNull();
  expect(parseOfflineStatusSnapshot({owner_id:owner,zone,day,outcome:'snapshot',rows:[source,source]},owner,day,zone)).toBeNull();
  expect(parseOfflineStatusSnapshot({owner_id:owner,zone,day,outcome:'unavailable',rows:[]},owner,day,zone)).toBeNull();
 });
 it('requires exact opposite status, revision and identity; receipt never guesses by task ID',()=>{
  expect(validOfflineStatusRequest(request,owner)).toBe(true);
  expect(validOfflineStatusRequest({...request,desired:'pending'},owner)).toBe(false);
  expect(validOfflineStatusRequest({...request,source:{...source,task_revision:'old'}},owner)).toBe(false);
  expect(validOfflineStatusRequest(request,other)).toBe(false);
  expect(parseOfflineStatusReceipt({request,outcome:'saved'},request)).toBe('saved');
  expect(parseOfflineStatusReceipt({request:{...request,source:{...source,occurrence_revision:id(8)}},outcome:'saved'},request)).toBeNull();
  expect(parseOfflineStatusReceipt({request,outcome:'unknown'},request)).toBeNull();
 });
 it('bounds scoped queue and preserves technical recovery only in owner-local data',()=>{
  expect(decodeOfflineStatusQueue(JSON.stringify(q),owner)).toEqual(q);
  expect(decodeOfflineStatusQueue(JSON.stringify(q),other)).toBeNull();
  expect(decodeOfflineStatusQueue('{bad',owner)).toBeNull();
  expect(validOfflineStatusQueue({...q,items:[q.items[0],{...q.items[0],request:{...request,request_id:id(8)}}]},owner)).toBe(false);
  expect(validOfflineStatusQueue({version:1,owner,items:Array(31).fill(q.items[0])},owner)).toBe(false);
  const key='@lifequest/offline-status-intent/v1/'+owner;
  expect(accountKeysForDeletion(owner,[key,'@lifequest/offline-status-intent/v1/'+other])).toEqual([key]);
  expect(archiveDeviceKeys(owner,'device-plans',[key])).toEqual([]);
 });
});
