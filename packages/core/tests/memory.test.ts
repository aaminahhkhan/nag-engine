import {describe,expect,it} from 'vitest';
import {interpretPlannerMessage,selectMemory,validateMemoryEntry,saveMemoryEntry,plannerRestPreference,plannerRestPreferenceNote,memoryNoteStatus,type MemoryEntry} from '../src';
const base:MemoryEntry={id:'a',text:'Prefer 20 minutes of practice',scope:'study',kind:'preference',
  updatedAt:'2026-12-08T09:30:00Z',expiresOn:null,useInChat:true};
describe('editable memory',()=>{
  it('only recalls relevant approved current facts, with a bounded result',()=>{
    const notes=selectMemory([base,
      {...base,id:'private',useInChat:false},
      {...base,id:'other',scope:'routine'},
      {...base,id:'expired',kind:'temporary',expiresOn:'2026-12-07'},
      ...Array.from({length:5},(_,i)=>({...base,id:String(i),updatedAt:`2026-12-08T10:0${i}:00Z`})),
    ],'study','2026-12-08');
    expect(notes.map(entry=>entry.id)).toEqual(['4','3','2']);
  });
  it('classifies actual chat consent and expiry without an unverifiable calendar',()=>{
    const expires={...base,kind:'temporary' as const,expiresOn:'2026-12-08'};
    expect(memoryNoteStatus(expires,'2026-12-08')).toBe('chat');
    expect(memoryNoteStatus({...expires,useInChat:false},'2026-12-08')).toBe('private');
    expect(memoryNoteStatus(expires,'2026-12-09')).toBe('expired');
    expect(memoryNoteStatus(expires,'')).toBe('unavailable');
    expect(selectMemory([base,expires],'all','')).toEqual([]);
  });
  it('requires temporary facts to expire and recognizes scoped recall',()=>{
    expect(validateMemoryEntry({...base,kind:'temporary'},'2026-12-08')).toMatch(/expiry/);
    expect(validateMemoryEntry({...base,kind:'temporary',expiresOn:'2026-12-08'},'2026-12-08')).toBeNull();
    expect(interpretPlannerMessage('What do you remember about study?')).toEqual({kind:'recall_memory',scope:'study'});
  });
});

describe('reviewed memory capture',()=>{
  const today='2026-12-08';
  it('recognizes explicit memory notes without making actions or reminders',()=>{
    expect(interpretPlannerMessage('Remember for rest: I need a quiet hour after class.')).toEqual({
      kind:'draft_memory',draft:{text:'I need a quiet hour after class.',scope:'rest'},
    });
    expect(interpretPlannerMessage('Remember that I teach at 3 PM.')).toEqual({
      kind:'draft_memory',draft:{text:'I teach at 3 PM.',scope:'routine'},
    });
    expect(interpretPlannerMessage('Remember to do my homework')).toEqual({kind:'clarify'});
    expect(interpretPlannerMessage('What do you remember about me?')).toEqual({kind:'recall_memory',scope:'all'});
  });
  it('keeps private and expired notes out of even an all-memory question',()=>{
    expect(selectMemory([base,{...base,id:'private',useInChat:false},{...base,id:'past',kind:'temporary',expiresOn:'2026-12-07'},
      {...base,id:'routine',scope:'routine'}],'all',today).map(item=>item.id)).toEqual(['a','routine']);
  });
  it('keeps the same ID when editing and does not duplicate a repeated capture',()=>{
    const before=[base];
    expect(saveMemoryEntry(before,{...base,id:'new'},today)).toEqual({entries:before,outcome:'duplicate'});
    expect(saveMemoryEntry(before,{...base,text:'  Updated preference  ',useInChat:false},today)).toEqual({
      entries:[{...base,text:'Updated preference',useInChat:false}],outcome:'saved',
    });
    expect(saveMemoryEntry(before,{...base,kind:'temporary',expiresOn:'2026-12-07'},today)).toHaveProperty('error');
  });
});

describe('explicit rest rules',()=>{
  it('never turns freeform or expired notes into planner rules, and keeps permissions separate',()=>{
    const older:MemoryEntry={...base,id:'rest',scope:'rest',text:'Private preference',plannerRestMinutes:12,useInChat:false};
    const notes:MemoryEntry[]=[older,
      {...older,id:'plain',text:'I want 90 minutes',plannerRestMinutes:undefined,useInChat:true},
      {...older,id:'expired',kind:'temporary',expiresOn:'2026-12-07',plannerRestMinutes:100,updatedAt:'2026-12-08T13:00:00Z'},
      {...older,id:'wrong-scope',scope:'routine',plannerRestMinutes:120},
    ];
    expect(plannerRestPreference(notes,'2026-12-08')).toBe(12);
    expect(plannerRestPreferenceNote(notes,'2026-12-08')?.id).toBe('rest');
    expect(plannerRestPreferenceNote(notes,'')).toBeUndefined();
    expect(selectMemory(notes,'all','2026-12-08').map(note=>note.id)).not.toContain('rest');
    expect(plannerRestPreference([...notes,{...older,id:'new',plannerRestMinutes:20,updatedAt:'2026-12-08T14:00:00Z'}],'2026-12-08')).toBe(20);
  });
  it('rejects invalid rules and does not deduplicate different buffers',()=>{
    const rest:MemoryEntry={...base,scope:'rest',plannerRestMinutes:10};
    expect(validateMemoryEntry({...rest,plannerRestMinutes:121},'2026-12-08')).toMatch(/1 to 120/);
    expect(saveMemoryEntry([rest],{...rest,id:'b',plannerRestMinutes:20},'2026-12-08')).toHaveProperty('outcome','saved');
  });
});
