import {describe,it,expect} from 'vitest';
import {makeAgendaReadback,makeScopedAgendaReadback,readAgendaReadback,validAgendaReadback,decodeOfflineAgendaDraft,validOfflineAgendaDraft,appendOfflineAgendaDraft,accountOwnerForStorageKey,archiveDeviceKeys,type HomeTaskItem,type OfflineAgendaDraft} from '../src';
const owner='00000000-0000-4000-8000-000000000111',other='00000000-0000-4000-8000-000000000222',day='2026-12-23',zone='Asia/Karachi',at=day+'T11:00:00Z';
const task:HomeTaskItem={id:'occ',task_id:'task',title:'Review lecture',kind:'one_off',important:true,effort:2,duration_min:20,scheduled_at:at,schedule_time:'16:00',occurrence_date:day,status:'done',xp_awarded:20,coins_awarded:4};
describe('last confirmed Agenda: private read model only',()=>{
 it('captures canonical local clock, status and duration, but no wallet or task mutation data',()=>{
  const result=makeAgendaReadback(owner,zone,day,at,[task])!;
  expect(result.rows).toEqual([{id:'occ',title:'Review lecture',day,time:'16:00',minutes:20,status:'done',clockNeedsReview:false,kind:'one_off'}]);
  expect(JSON.stringify(result)).not.toMatch(/xp_awarded|coins_awarded|effort|important|task_id/);
  expect(readAgendaReadback(JSON.stringify(result),owner)).toEqual(result);
  expect(readAgendaReadback(JSON.stringify(result),other)).toBeNull();
 });
 it('refuses bad/partial/duplicate/out-of-range snapshots and never guesses unresolved time',()=>{
  const result=makeAgendaReadback(owner,zone,day,at,[task])!;
  expect(validAgendaReadback({...result,zone:'unknown'},owner)).toBe(false);
  expect(makeAgendaReadback(owner,zone,day,at,[task,task])).toBeNull();
  expect(makeAgendaReadback(owner,zone,day,at,[{...task,occurrence_date:'2026-12-30'}])).toBeNull();
  expect(readAgendaReadback('{bad',owner)).toBeNull();
  const unresolved=makeAgendaReadback(owner,zone,day,at,[{...task,scheduled_at:null,status:'pending'}])!;
  expect(unresolved.rows[0]).toMatchObject({clockNeedsReview:true,time:null});
 });
 it('keeps a complete current day with a distinct scope, not a partial week',()=>{
  const future=Array.from({length:501},(_,i)=>({...task,id:'future-'+i,occurrence_date:'2026-12-24'}));
  const result=makeScopedAgendaReadback(owner,zone,day,at,[...future,task])!;
  expect(result).toMatchObject({version:2,scope:'day-only',rows:[{id:task.id,day}]});
  expect(readAgendaReadback(JSON.stringify(result),owner)).toEqual(result);
  expect(readAgendaReadback(JSON.stringify(result),other)).toBeNull();
  expect(validAgendaReadback({...result,rows:[{...result.rows[0],day:'2026-12-24'}]},owner)).toBe(false);
  expect(validAgendaReadback({...result,scope:'week'},owner)).toBe(false);
  expect(makeScopedAgendaReadback(owner,zone,day,at,future)).toMatchObject({version:2,scope:'day-only',rows:[]});
  expect(makeScopedAgendaReadback(owner,zone,day,at,[task])).toEqual(makeAgendaReadback(owner,zone,day,at,[task]));
 });
 it('does not store a prefix when today itself exceeds capacity or the read has duplicate identities',()=>{
  const dense=Array.from({length:501},(_,i)=>({...task,id:'today-'+i}));
  expect(makeScopedAgendaReadback(owner,zone,day,at,dense)).toBeNull();
  expect(makeScopedAgendaReadback(owner,zone,day,at,[...dense,task,task])).toBeNull();
  expect(makeScopedAgendaReadback(owner,zone,day,at,[...dense,{...task,occurrence_date:'2026-12-30'}])).toBeNull();
 });
 it('bounds cache and registers exact owner deletion, not a new source of truth in archive',()=>{
  expect(makeAgendaReadback(owner,zone,day,at,Array.from({length:501},(_,i)=>({...task,id:String(i)})))).toBeNull();
  const key='@lifequest/agenda-readback/v1/'+owner;
  expect(accountOwnerForStorageKey(key)).toBe(owner);
  expect(archiveDeviceKeys(owner,'device-plans',[key])).toEqual([]);
 });
});
describe('reviewed offline task queue',()=>{
 const draft:OfflineAgendaDraft={version:1,owner,stage:'draft',savedDay:day,savedZone:zone,batch:{id:'00000000-0000-4000-8000-000000000999',rows:[{title:'New lecture',day,effort:2,durationMinutes:25,important:false}]}};
 it('round trips exact dates and pending certainty, rejects other account and invalid payload',()=>{
  expect(decodeOfflineAgendaDraft(JSON.stringify(draft),owner)).toEqual(draft);
  expect(()=>decodeOfflineAgendaDraft(JSON.stringify(draft),other)).toThrow();
  expect(validOfflineAgendaDraft({...draft,stage:'uncertain'},owner)).toBe(true);
  const scoped={...draft,stage:'uncertain' as const,batch:{...draft.batch,calendar:{owner,day,zone}}};
  expect(validOfflineAgendaDraft(scoped,owner)).toBe(true);
  expect(validOfflineAgendaDraft({...scoped,stage:'draft'},owner)).toBe(false);
  expect(validOfflineAgendaDraft({...scoped,savedZone:'UTC'},owner)).toBe(false);
  expect(validOfflineAgendaDraft({...scoped,savedDay:'2026-12-24'},owner)).toBe(false);
  expect(validOfflineAgendaDraft({...scoped,batch:{...scoped.batch,calendar:{owner:other,day,zone}}},owner)).toBe(false);
  expect(validOfflineAgendaDraft({...draft,savedDay:null,savedZone:null},owner)).toBe(true);
  expect(validOfflineAgendaDraft({...draft,batch:{...draft.batch,rows:[{...draft.batch.rows[0],kind:'routine',routineDays:[1]}]}},owner)).toBe(false);
  expect(validOfflineAgendaDraft({...draft,batch:{...draft.batch,rows:[{...draft.batch.rows[0],day:'bad'}]}},owner)).toBe(false);
  expect(validOfflineAgendaDraft({...draft,batch:{...draft.batch,rows:[{...draft.batch.rows[0],privateExtra:'not allowed'}]}},owner)).toBe(false);
 });
 it('parks additional reviewed date-only tasks without replacing earlier or uncertain copies',()=>{
  const batch={id:'00000000-0000-4000-8000-000000000998',rows:[{...draft.batch.rows[0],title:'New private idea'}]};
  const appended=appendOfflineAgendaDraft(draft,owner,day,zone,batch)!;
  expect(appended.batch.rows.map(r=>r.title)).toEqual(['New lecture','New private idea']);
  expect(draft.batch.rows).toHaveLength(1);
  expect(appendOfflineAgendaDraft(null,owner,day,zone,batch)?.batch).toEqual(batch);
  expect(appendOfflineAgendaDraft(null,owner,day,zone,{...batch,calendar:{owner,day,zone}})?.batch).toEqual(batch);
  expect(appendOfflineAgendaDraft(null,owner,day,zone,{...batch,calendar:{owner:other,day,zone}})).toBeNull();
  expect(appendOfflineAgendaDraft({...draft,stage:'uncertain'},owner,day,zone,batch)).toBeNull();
  expect(appendOfflineAgendaDraft(draft,other,day,zone,batch)).toBeNull();
  expect(appendOfflineAgendaDraft(draft,owner,'2026-12-24',zone,batch)).toBeNull();
  expect(appendOfflineAgendaDraft(draft,owner,day,'UTC',batch)).toBeNull();
  expect(appendOfflineAgendaDraft(draft,owner,day,zone,{...batch,rows:Array(8).fill(batch.rows[0])})).toBeNull();
  expect(appendOfflineAgendaDraft(null,owner,day,zone,{...batch,rows:[{...batch.rows[0],kind:'routine' as const,routineDays:[1]}]})).toBeNull();
 });
 it('belongs to this account only and is included as selected personal plan data',()=>{
  const key='@lifequest/offline-agenda-draft/v1/'+owner,foreign='@lifequest/offline-agenda-draft/v1/'+other;
  expect(accountOwnerForStorageKey(key)).toBe(owner);
  expect(archiveDeviceKeys(owner,'device-plans',[key,foreign])).toEqual([key]);
 });
});
