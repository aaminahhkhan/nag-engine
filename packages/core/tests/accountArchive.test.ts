import {describe,it,expect} from 'vitest';
import {archiveDeviceKeys,archiveCloudTables,validateArchivePage,validateCountedArchivePage,archiveRecordBreakdown,validateArchiveMemory,validateArchiveFocus,makeAccountArchive,checkArchiveSize} from '../src/planner/accountArchive';

describe('account privacy archive',()=>{
 const a='owner-a',b='owner-ab',key=(kind:string,owner:string)=>`@lifequest/${kind}/v1/${owner}`;
 it('includes a preserved damaged library only in its exact owner plans export',()=>{
  const retained=key('project-card-recovery',a),available=[retained,key('project-card-recovery',b),retained+'/extra',key('project-cards',a)];
  expect(archiveDeviceKeys(a,'device-plans',available)).toEqual([retained,key('project-cards',a)].sort());
  expect(archiveDeviceKeys(b,'device-plans',available)).toEqual([key('project-card-recovery',b)]);
  expect(archiveDeviceKeys(a,'device-health',available)).toEqual([]);
 });
 it('includes the current-owner preserved check-in original only in explicit plans export',()=>{
  const own=key('day-review-recovery',a),other=key('day-review-recovery',b),source=key('day-reviews',a);
  expect(archiveDeviceKeys(a,'device-plans',[own,other,source,own+'/extra'])).toEqual([own,source].sort());
  expect(archiveDeviceKeys(a,'device-health',[own,other,source])).toEqual([]);
 });
 it('includes exact preserved unfinished setup copies only in selected owner plans',()=>{
  const base=key('onboarding-recovery',a),hash='a'.repeat(64),next='b'.repeat(64),own=base+'/'+hash,second=base+'/'+next,other=key('onboarding-recovery',b)+'/'+hash;
  const list=[own,second,other,own+'/nested',base,base+'/invalid',key('onboarding-draft',a)];
  expect(archiveDeviceKeys(a,'device-plans',list)).toEqual([own,second,key('onboarding-draft',a)].sort());
  expect(archiveDeviceKeys(b,'device-plans',list)).toEqual([other]);
  expect(archiveDeviceKeys(a,'device-health',list)).toEqual([]);
 });
 it('allows only selected exact current-account keys, never auth or similarly named owners',()=>{
  const available=[key('project-cards',a),key('project-cards',b),key('planner-memory',a),
   key('medications',a),key('daily-care',a),key('daily-care',b),key('project-cards',a)+'/extra',
   'sb-credentials-auth-token','@lifequest/event_queue',key('account-event-queue',a),key('unknown',a)];
  expect(archiveDeviceKeys(a,'device-plans',available)).toEqual([key('planner-memory',a),key('project-cards',a)]);
  expect(archiveDeviceKeys(a,'device-health',available)).toEqual([key('daily-care',a),key('medications',a)]);
  expect(archiveDeviceKeys(a,'device-room',available)).toEqual([]);
  expect(()=>archiveDeviceKeys('','device-health',available)).toThrow();
 });
 it('uses exact photo prefix and valid record IDs, not owner lookalikes',()=>{
  const base=key('achievement-proof',a);
  expect(archiveDeviceKeys(a,'device-photos',[base+'/photo-1',base+'/photo-1',base+'/nested/a',base+'b/photo-2',base]))
   .toEqual([base+'/photo-1']);
 });
 it('rejects mixed-owner, out-of-order, duplicate and malformed pages instead of leaking records',()=>{
  const rows=[{user_id:a,id:'1',title:'one'},{user_id:a,id:'2',title:'two'}];
  expect(validateArchivePage(rows,a,'id',null)).toEqual(rows);
  for(const invalid of [null,[{user_id:b,id:'1'}],[{user_id:a,id:1}],[rows[1],rows[0]],[rows[0],rows[0]]])
   expect(()=>validateArchivePage(invalid,a,'id',null)).toThrow();
  expect(()=>validateArchivePage([rows[1]],a,'id','2')).toThrow();
 });
 it('verifies exact remaining counts, short pages, empty and boundary pages',()=>{
  const rows=[{user_id:a,id:'1'},{user_id:a,id:'2'}];
  expect(validateCountedArchivePage(rows,a,'id',null,3,null,2,10)).toEqual({rows,remaining:1});
  const last=[{user_id:a,id:'3'}];
  expect(validateCountedArchivePage(last,a,'id','2',1,1,2,10)).toEqual({rows:last,remaining:0});
  expect(validateCountedArchivePage([],a,'id',null,0,null,2,10)).toEqual({rows:[],remaining:0});
  expect(validateCountedArchivePage(rows,a,'id',null,2,null,2,10).remaining).toBe(0);
  for(const value of [null,undefined,'2',NaN,-1,1.5,Infinity,11])expect(()=>validateCountedArchivePage(rows,a,'id',null,value,null,2,10)).toThrow('No partial file');
  expect(()=>validateCountedArchivePage(rows.slice(0,1),a,'id',null,3,null,2,10)).toThrow('No partial file');
  expect(()=>validateCountedArchivePage([],a,'id','2',1,1,2,10)).toThrow('No partial file');
  expect(()=>validateCountedArchivePage(last,a,'id','2',1,2,2,10)).toThrow('No partial file');
  expect(()=>validateCountedArchivePage([{...last[0],user_id:b}],a,'id','2',1,1,2,10)).toThrow('Nothing was prepared');
 });
 it('describes selected counts without exposing a row value or its identity',()=>{
  expect(archiveRecordBreakdown({id:'cloud-activity',cloud:{events:[{id:'secret',payload:'private'}],nag_log:[]}})).toEqual([{key:'events',label:'X activity events',count:1},{key:'nag_log',label:'Nag history',count:0}]);
  expect(archiveRecordBreakdown({id:'device-chat',device:[]})).toEqual([]);
 });
 it('only exports owner-checked, unexpired, explicitly shared note fields',()=>{
  const n={id:'rest-1',text:'A private rest preference',scope:'rest',kind:'temporary',updatedAt:'2026-12-23T00:00:00Z',expiresOn:'2026-12-24',useInChat:false,plannerRestMinutes:15};
  const response={owner_id:a,profile_day:'2026-12-23',enabled:true,revision:9,notes:[{...n,transcript:'no export'}]};
  expect(validateArchiveMemory(response,a)).toEqual([{user_id:a,...n}]);
  expect(validateArchiveMemory({...response,enabled:false,notes:[]},a)).toEqual([]);
  for(const bad of [{...response,owner_id:b},{...response,profile_day:'invalid'},{...response,notes:[n,n]},{...response,notes:[{...n,expiresOn:'2026-12-22'}]},{...response,enabled:false}])expect(()=>validateArchiveMemory(bad,a)).toThrow();
  expect(archiveCloudTables['cloud-memory']).toEqual([]);
 });
 it('exports every validated earning session, including beyond the visible history limit, without extra receipt fields',()=>{
  const uid='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
  const rows=Array.from({length:21},(_,i)=>({id:'00000000-0000-4000-8000-'+String(i+10).padStart(12,'0'),duration_minutes:15,starts_at:new Date(Date.parse('2026-12-24T10:00:00Z')-i*86400000).toISOString(),confirmed_at:null,closed_at:null,status:'active',xp_awarded:0,coins_awarded:0,private_receipt:'excluded'}));
  const exported=validateArchiveFocus({owner_id:uid,rows},uid);expect(exported).toHaveLength(21);expect(exported[20]).toMatchObject({user_id:uid,id:rows[20].id,status:'active'});expect(exported[0]).not.toHaveProperty('private_receipt');
  for(const bad of [{owner_id:other,rows},{owner_id:uid,rows:[...rows.slice(0,20),rows[0]]},{owner_id:uid,rows:[{...rows[0],user_id:other}]},{owner_id:uid,rows:[{...rows[0],xp_awarded:15}]},{owner_id:uid,rows:Array(5001).fill(rows[0])}])expect(()=>validateArchiveFocus(bad,uid)).toThrow();
  expect(archiveCloudTables['cloud-focus']).toEqual([]);
 });
 it('retains damaged records verbatim and never calls a partial archive a full backup',()=>{
  const raw='{damaged but owned';
  const {archive,serialized}=makeAccountArchive([{id:'device-plans',device:[{key:key('planner-memory',a),encoding:'raw-utf8',value:raw}]}],new Date('2026-12-23T00:00Z'));
  expect(JSON.parse(serialized).sections[0].device[0].value).toBe(raw);
  expect(archive.limitations.join(' ')).toContain('not a restorable');
  expect(()=>makeAccountArchive([],new Date())).toThrow();
  expect(()=>checkArchiveSize('x'.repeat(9*1024*1024))).toThrow('too large');
  expect(Object.values(archiveCloudTables).flat().every(spec=>String(spec.table)!=='config')).toBe(true);
  expect(archiveCloudTables['cloud-progress']).toContainEqual({table:'x_rewards',key:'user_id'});
  expect(archiveCloudTables['cloud-progress']).toContainEqual({table:'streak_grace_tokens',key:'id'});
  expect(archiveCloudTables['cloud-plans']).toContainEqual({table:'prayer_promise_corrections',key:'id'});
  expect(archiveCloudTables['cloud-plans']).toContainEqual({table:'proof_promise_links',key:'id'});
  expect(archiveCloudTables['cloud-plans'].some(spec=>String(spec.table)==='x_rewards')).toBe(false);
 });
});
