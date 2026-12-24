import {describe,it,expect} from 'vitest';
import {parseFocusRewardReceipt,focusRewardPhase} from '../src/game/focusRewardSession';
const id='00000000-0000-4000-8000-000000000001';
const base={outcome:'active',id,duration_minutes:15,server_now:'2026-12-24T01:00:00Z',confirm_at:'2026-12-24T01:07:30Z',ends_at:'2026-12-24T01:15:00Z',confirmed_at:null,xp_awarded:0,coins_awarded:0};
describe('separate server focus earning receipt',()=>{
 it('only allows explicit halfway confirmation and an explicit after-end claim phase',()=>{
  const active=parseFocusRewardReceipt(base)!;
  if(!('id'in active))throw Error('not active');
  expect(focusRewardPhase(active,0)).toBe('working');
  expect(focusRewardPhase(active,450000)).toBe('confirm');
  expect(focusRewardPhase(active,900000)).toBe('refresh');
  const confirmed=parseFocusRewardReceipt({...base,outcome:'confirmed',server_now:'2026-12-24T01:08:00Z',confirmed_at:'2026-12-24T01:08:00Z'})!;
  if(!('id'in confirmed))throw Error('not confirmed');
  expect(focusRewardPhase(confirmed,420000)).toBe('claim');
  expect(focusRewardPhase(confirmed,2220000)).toBe('refresh');
 });
 it('rejects malformed or impossible reward receipts without using phone clock',()=>{
  for(const patch of [{id:'bad'},{duration_minutes:5},{confirm_at:'2026-12-24T01:02:00Z'},{confirmed_at:'2026-12-24T01:02:00Z'},{coins_awarded:10},{outcome:'claimed',xp_awarded:15,coins_awarded:1}]){
    expect(parseFocusRewardReceipt({...base,...patch})).toBeNull();
  }
  const claimed=parseFocusRewardReceipt({...base,outcome:'claimed',server_now:'2026-12-24T01:15:00Z',confirmed_at:'2026-12-24T01:08:00Z',xp_awarded:15,coins_awarded:1});
  expect(claimed).toMatchObject({outcome:'claimed',xp:15,coins:1});
 });
});

import {decodeFocusRewardJournal,ownedFocusRewardReceipt} from '../src/game/focusRewardSession';
import {accountKeysForDeletion} from '../src/planner/accountLocalStorage';
import {archiveDeviceKeys} from '../src/planner/accountArchive';
it('requires exact account ownership and treats recovery bytes as deletable technical state, never a portable backup',()=>{
 const other='00000000-0000-4000-8000-000000000002';
 const saved={version:1,owner:id,id:other,minutes:25,stage:'start_pending'};
 expect(decodeFocusRewardJournal(JSON.stringify(saved),id)).toEqual(saved);
 expect(()=>decodeFocusRewardJournal(JSON.stringify(saved),other)).toThrow();
 expect(()=>decodeFocusRewardJournal(JSON.stringify({...saved,minutes:5}),id)).toThrow();
 expect(ownedFocusRewardReceipt({...base,owner_id:id},id)).toMatchObject({id,minutes:15});
 expect(ownedFocusRewardReceipt({...base,owner_id:other},id)).toBeNull();
 const keys=[`@lifequest/focus-reward-retry/v1/${id}`,`@lifequest/focus-reward-retry/v1/${other}`];
 expect(accountKeysForDeletion(id,keys)).toEqual([keys[0]]);
 expect(archiveDeviceKeys(id,'device-plans',keys)).toEqual([]);
});
import {parseFocusRewardHistory} from '../src/game/focusRewardSession';
it('shows only owner-bound ordered actual session history without deriving outcomes',()=>{
 const actual={id,duration_minutes:15,starts_at:'2026-12-24T01:00:00Z',confirmed_at:'2026-12-24T01:08:00Z',closed_at:'2026-12-24T01:15:00Z',status:'claimed',xp_awarded:15,coins_awarded:1};
 const payload={owner_id:id,rows:[actual],has_more:false};
 expect(parseFocusRewardHistory(payload,id)?.rows[0]).toMatchObject({status:'claimed',xp:15,coins:1});
 expect(parseFocusRewardHistory({...payload,owner_id:'wrong'},id)).toBeNull();
 expect(parseFocusRewardHistory({...payload,rows:[actual,actual]},id)).toBeNull();
 expect(parseFocusRewardHistory({...payload,rows:[{...actual,coins_awarded:9}]},id)).toBeNull();
 expect(parseFocusRewardHistory({...payload,rows:[{...actual,status:'active',closed_at:null,confirmed_at:null,xp_awarded:0,coins_awarded:0}]},id)?.rows[0].status).toBe('active');
});
import {parseFocusRecoverySnapshot} from '../src/game/focusRewardSession';
it('recovers only consistent owner-bound saved active and latest records; no inferred claim',()=>{
 const other='00000000-0000-4000-8000-000000000002';
 const active={id:other,duration_minutes:15,starts_at:base.server_now,confirmed_at:null,closed_at:null,status:'active',xp_awarded:0,coins_awarded:0};
 const payload={owner_id:id,active,latest:active};
 expect(parseFocusRecoverySnapshot(payload,id)?.active).toMatchObject({id:other,status:'active',xp:0,coins:0});
 expect(parseFocusRecoverySnapshot({owner_id:id,active:null,latest:null},id)).toEqual({active:null,latest:null});
 for(const invalid of [{...payload,owner_id:other},{...payload,active:null},{...payload,latest:null},{...payload,latest:{...active,duration_minutes:25}},{...payload,active:{...active,xp_awarded:15}}])expect(parseFocusRecoverySnapshot(invalid,id)).toBeNull();
});
