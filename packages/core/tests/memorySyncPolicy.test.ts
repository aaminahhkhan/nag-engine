import { describe, expect, it } from 'vitest';
import { applyMemorySync, readMemorySync, type MemorySyncState } from '../src/planner/memorySyncPolicy';
import type { MemoryEntry } from '../src';
const today = '2026-12-09';
const alice = 'synthetic-owner-a', bob = 'synthetic-owner-b';
const blank: MemorySyncState = { ownerId: alice, revision: 0, enabled: false, notes: [] };
const note: MemoryEntry = { id:'draft-1', text:'Practice arrays', scope:'study', kind:'commitment',
  updatedAt:'2026-12-09T00:00:00Z', expiresOn:null, useInChat:false };
const enabled = () => {
  const result = applyMemorySync(blank, alice, today, { kind:'enable', reviewedRevision:0 });
  if ('error' in result) throw Error(result.error);
  return result.state;
};
const withNote = () => {
  const result = applyMemorySync(enabled(),alice,today,{ kind:'replace', reviewedRevision:1, selectedNotes:[note] });
  if ('error' in result) throw Error(result.error);
  return result.state;
};

describe('explicit cross-device memory sync policy', () => {
  it('requires separate account opt-in; enabling alone never copies a note', () => {
    expect(applyMemorySync(blank,alice,today,{kind:'replace',reviewedRevision:0,selectedNotes:[{...note,useInChat:true}]}))
      .toEqual({error:'not_enabled'});
    expect(readMemorySync(enabled(),alice,today)).toEqual({enabled:true,revision:1,notes:[]});
  });
  it('isolates two accounts for reads and every mutation', () => {
    const state = withNote();
    expect(readMemorySync(state,bob,today)).toBeNull();
    expect(readMemorySync(state,null,today)).toBeNull();
    expect(applyMemorySync(state,bob,today,{kind:'disable'})).toEqual({error:'forbidden'});
    expect(applyMemorySync(state,bob,today,{kind:'enable',reviewedRevision:2})).toEqual({error:'forbidden'});
    expect(applyMemorySync(state,bob,today,{kind:'replace',reviewedRevision:2,selectedNotes:[]})).toEqual({error:'forbidden'});
  });
  it('wipes notes on revocation; old devices cannot restore them after re-enabling', () => {
    const state = withNote();
    const stop = applyMemorySync(state,alice,today,{kind:'disable'});
    if ('error' in stop) throw Error(stop.error);
    expect(readMemorySync(stop.state,alice,today)).toEqual({enabled:false,revision:3,notes:[]});
    const start = applyMemorySync(stop.state,alice,today,{kind:'enable',reviewedRevision:3});
    if ('error' in start) throw Error(start.error);
    expect(readMemorySync(start.state,alice,today)).toEqual({enabled:true,revision:4,notes:[]});
    expect(applyMemorySync(start.state,alice,today,{kind:'replace',reviewedRevision:2,selectedNotes:[note]}))
      .toEqual({error:'stale_review'});
  });
  it('prevents a stale device from reversing a deletion or changing chat consent', () => {
    const state = withNote();
    const erased = applyMemorySync(state,alice,today,{kind:'replace',reviewedRevision:2,selectedNotes:[]});
    if ('error' in erased) throw Error(erased.error);
    expect(applyMemorySync(erased.state,alice,today,{kind:'replace',reviewedRevision:2,selectedNotes:[{...note,useInChat:true}]}))
      .toEqual({error:'stale_review'});
    expect(erased.state.notes).toEqual([]);
  });
  it('only keeps selected, current fields; temporary notes stop appearing when expired', () => {
    const temporary = {...note,kind:'temporary' as const,expiresOn:today,hiddenPath:'synthetic-do-not-copy'};
    const saved = applyMemorySync(enabled(),alice,today,{kind:'replace',reviewedRevision:1,selectedNotes:[temporary]});
    if ('error' in saved) throw Error(saved.error);
    expect(saved.state.notes[0]).not.toHaveProperty('hiddenPath');
    expect(readMemorySync(saved.state,alice,today)?.notes[0]?.useInChat).toBe(false);
    expect(readMemorySync(saved.state,alice,'2026-12-10')?.notes).toEqual([]);
    expect(applyMemorySync(enabled(),alice,'2026-12-10',{kind:'replace',reviewedRevision:1,selectedNotes:[temporary]}))
      .toEqual({error:'invalid_selection'});
  });
});


it('shares selected personal context only within the same opt-in and validation boundary',()=>{
 const personal:MemoryEntry={...note,scope:'personal',text:'I enjoy a quiet desk',kind:'preference'};
 const result=applyMemorySync(enabled(),alice,today,{kind:'replace',reviewedRevision:1,selectedNotes:[personal]});
 if('error' in result) throw Error(result.error);
 expect(readMemorySync(result.state,alice,today)?.notes).toEqual([personal]);
 expect(readMemorySync(result.state,bob,today)).toBeNull();
 expect(applyMemorySync(enabled(),alice,today,{kind:'replace',reviewedRevision:1,selectedNotes:[{...personal,plannerRestMinutes:20}]})).toEqual({error:'invalid_selection'});
});
