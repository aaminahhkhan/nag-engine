import {describe,it,expect} from 'vitest';
import {archiveDeviceKeys,archiveCloudTables,validateArchivePage,makeAccountArchive,checkArchiveSize} from '../src/planner/accountArchive';

describe('account privacy archive',()=>{
 const a='owner-a',b='owner-ab',key=(kind:string,owner:string)=>`@lifequest/${kind}/v1/${owner}`;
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
 it('retains damaged records verbatim and never calls a partial archive a full backup',()=>{
  const raw='{damaged but owned';
  const {archive,serialized}=makeAccountArchive([{id:'device-plans',device:[{key:key('planner-memory',a),encoding:'raw-utf8',value:raw}]}],new Date('2026-12-23T00:00Z'));
  expect(JSON.parse(serialized).sections[0].device[0].value).toBe(raw);
  expect(archive.limitations.join(' ')).toContain('not a restorable');
  expect(()=>makeAccountArchive([],new Date())).toThrow();
  expect(()=>checkArchiveSize('x'.repeat(9*1024*1024))).toThrow('too large');
  expect(Object.values(archiveCloudTables).flat().every(spec=>String(spec.table)!=='config')).toBe(true);
  expect(archiveCloudTables['cloud-progress']).toContainEqual({table:'x_rewards',key:'user_id'});
  expect(archiveCloudTables['cloud-plans'].some(spec=>String(spec.table)==='x_rewards')).toBe(false);
 });
});
