import {describe,it,expect} from 'vitest';
import { importReviewedMemory,parseMemorySyncView,sameMemoryNote,importManagedMemory,retainManagedMemory,reconcileManagedMemory } from '../src/planner/memorySyncPolicy';
import type {MemoryEntry} from '../src/planner/memory';
const today='2026-12-23';
const local:MemoryEntry={id:'same-note',text:'Keep evenings free',kind:'preference',scope:'rest',
  expiresOn:null,updatedAt:'2026-12-22T00:00:00.000Z',useInChat:false,plannerRestMinutes:20};
const remote:MemoryEntry={...local,text:'Keep mornings free',updatedAt:'2026-12-23T00:00:00.000Z'};
const another:MemoryEntry={...local,id:'another',text:'Unrelated local note'};
describe('reviewed cloud memory',()=>{
  it('strictly decodes server revisions without losing records silently',()=>{
    expect(parseMemorySyncView({revision:0,enabled:false,notes:[]},today)).toEqual({revision:0,enabled:false,notes:[]});
    expect(parseMemorySyncView({revision:2,enabled:true,notes:[remote]},today)?.notes).toEqual([remote]);
    expect(parseMemorySyncView({revision:2,enabled:false,notes:[remote]},today)).toBeNull();
    expect(parseMemorySyncView({revision:2,enabled:true,notes:[remote,remote]},today)).toBeNull();
    expect(parseMemorySyncView({revision:2,enabled:true,notes:[{...remote,text:3}]},today)).toBeNull();
    expect(parseMemorySyncView({revision:2,enabled:true,notes:[{...remote,kind:'temporary',expiresOn:'2026-12-20'}]},today)).toBeNull();
    expect(parseMemorySyncView({revision:-1,enabled:true,notes:[]},today)).toBeNull();
  });
  it('imports only explicit choices and preserves unrelated notes',()=>{
    expect(sameMemoryNote(local,remote)).toBe(false);
    expect(importReviewedMemory([local,another],[],today)).toEqual({entries:[local,another]});
    expect(importReviewedMemory([local,another],[remote],today)).toEqual({entries:[remote,another]});
    expect(importReviewedMemory([another],[remote],today)).toEqual({entries:[another,remote]});
    expect(importReviewedMemory([local,another],[remote,remote],today)).toEqual({error:'invalid_selection'});
    expect(importReviewedMemory([local,another],[{...remote,plannerRestMinutes:0}],today)).toEqual({error:'invalid_selection'});
  });
});

it('preserves independent notes through cloud revocation and detaches locally edited copies',()=>{
  const independent={...another};
  const result=importManagedMemory([local,independent],[],[remote,independent],today);
  expect(result).toEqual({entries:[remote,independent],managedIds:['same-note']});
  if('error' in result)throw new Error(result.error);
  const revoked=reconcileManagedMemory(result.entries,result.managedIds,{revision:4,enabled:false,notes:[]});
  expect(revoked).toEqual({entries:[independent],managedIds:[],removed:1});
  const edited={...remote,text:'My own updated device note'};
  expect(retainManagedMemory(result.entries,[edited,independent],result.managedIds)).toEqual([]);
  expect(reconcileManagedMemory([edited,independent],[],{revision:4,enabled:false,notes:[]}).entries).toEqual([edited,independent]);
  expect(reconcileManagedMemory(result.entries,result.managedIds,{revision:5,enabled:true,notes:[local]}).entries).toEqual([independent]);
});
