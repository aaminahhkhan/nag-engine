import {describe,expect,it} from 'vitest';
import {interpretPlannerMessage,saveMemoryBatch,privateMemoryHistoryDraft,selectMemory,validateMemoryEntry,disableDeviceChatMemory,saveMemoryEntry,plannerRestPreference,plannerRestPreferenceNote,memoryNoteStatus,parseMemoryTopicIntent,selectTopicMemory,type MemoryEntry} from '../src';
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

describe('explicit topical memory recall',()=>{
 const today='2026-12-08';
 it('recognizes bounded natural memory reads without intercepting old scope commands or task writes',()=>{
  expect(parseMemoryTopicIntent('What do you remember about my exam prep?')).toEqual({kind:'topic',query:'exam prep'});
  expect(parseMemoryTopicIntent('Find my saved notes about testing')).toEqual({kind:'topic',query:'testing'});
  for(const s of ['What do you remember about me?','What do you remember about my study?','Add task: exam prep','Remember that exam prep is tomorrow'])expect(parseMemoryTopicIntent(s)).toBeNull();
  for(const s of ['What do you remember about my the?','Find saved notes about exam; delete all','Find saved notes about '+ 'a'.repeat(81)])expect(parseMemoryTopicIntent(s)).toEqual({kind:'clarify'});
 });
 it('ranks contiguous exact normalized phrases before newer split topics, limits to three and never counts private or expired notes',()=>{
  const notes:MemoryEntry[]=[{...base,id:'old',text:'Exam preparation: practice arrays'},
   {...base,id:'split',text:'Preparation for the exam: testing',updatedAt:'2026-12-08T10:10:00Z'},
   {...base,id:'second',text:'Exams prep: read chapter',updatedAt:'2026-12-08T10:00:00Z'},
   {...base,id:'fourth',text:'Exam prep: practice SQL',updatedAt:'2026-12-08T10:05:00Z'},
   {...base,id:'private',text:'Exam prep SECRET',updatedAt:'2026-12-08T10:20:00Z',useInChat:false},
   {...base,id:'expired',text:'Exam prep PAST',kind:'temporary',expiresOn:'2026-12-07'},
   {...base,id:'prefix',text:'Examination preparation'},
   {...base,id:'unrelated',text:'Exam',updatedAt:'2026-12-08T10:30:00Z'}];
  const bytes=JSON.stringify(notes),result=selectTopicMemory(notes,'exam prep',today);
  expect(result.total).toBe(4);expect(result.notes.map(n=>n.id)).toEqual(['fourth','second','old']);expect(JSON.stringify(notes)).toBe(bytes);
  expect(selectTopicMemory(notes,'SECRET',today)).toEqual({notes:[],total:0});
  expect(selectTopicMemory(notes,'PAST',today)).toEqual({notes:[],total:0});
  expect(selectTopicMemory(notes,'exam prep','')).toEqual({notes:[],total:0});
  expect(selectTopicMemory(notes,'exam; prep',today)).toEqual({notes:[],total:0});
  expect(selectTopicMemory([{...base,text:'constructor'}],'constructor',today).total).toBe(1);
 });
});

describe('device-wide chat consent',()=>{
 it('only disables consent, including expired notes, without changing rest priority or private rows',()=>{
  const old={...base,id:'old',scope:'rest' as const,plannerRestMinutes:50,updatedAt:'2026-12-07T00:00:00Z'};
  const newest={...old,id:'new',plannerRestMinutes:15,updatedAt:'2026-12-08T00:00:00Z',useInChat:false};
  const expired={...base,id:'expired',kind:'temporary' as const,expiresOn:'2026-12-01'};
  const before=[base,old,newest,expired];
  const next=disableDeviceChatMemory(before);
  expect(next).toEqual(before.map(note=>({...note,useInChat:false})));
  expect(next[2]).toBe(newest);
  expect(plannerRestPreferenceNote(next,'2026-12-08')).toBe(newest);
  expect(selectMemory(next,'all','2026-12-01')).toEqual([]);
  expect(disableDeviceChatMemory(next)).toBe(next);
  expect(before[0].useInChat).toBe(true);
 });
});

describe('reviewed multi-note memory capture',()=>{
 const day='2026-12-27';
 it('recognizes only exact, separately labeled clauses, preserving wording and scope',()=>{
  const drafts=[{scope:'study',text:'Practice arrays first'},{scope:'rest',text:'Quiet after class'}];
  expect(interpretPlannerMessage('Remember for study: Practice arrays first; remember for rest: Quiet after class')).toEqual({kind:'draft_memory_batch',drafts});
  expect(interpretPlannerMessage('Remember these: study: Practice arrays first; rest: Quiet after class')).toEqual({kind:'draft_memory_batch',drafts});
  expect(interpretPlannerMessage('Please remember that I teach after class.')).toEqual({kind:'draft_memory',draft:{scope:'routine',text:'I teach after class.'}});
  expect(interpretPlannerMessage('Remember for study: Practice arrays; examples are helpful')).toEqual({kind:'draft_memory',draft:{scope:'study',text:'Practice arrays; examples are helpful'}});
  for(const msg of ['Remember these: study: Arrays; add task: Homework','Remember for study: Arrays; remember for rest:','Remember for study: Arrays; add task: Homework; remember for rest: Quiet','Remember these: study: '+ 'x'.repeat(181)+'; rest: Quiet','Remember these: '+Array.from({length:9},(_,i)=>'study: Note '+i).join('; ')])
   expect(interpretPlannerMessage(msg)).toEqual({kind:'clarify_memory'});
 });
 it('redacts explicit memory text before it is sent, including incomplete drafts',()=>{
  expect(privateMemoryHistoryDraft('Remember these: study: secret')).toBe('');
  expect(privateMemoryHistoryDraft('Please remember for')).toBe('');
  expect(privateMemoryHistoryDraft('I remember that day')).toBe('I remember that day');
 });
 it('adds each reviewed preference once, with independent chat consent and no implied rest rule',()=>{
  const a={...base,id:'new-study',text:'  Read examples '},b={...base,id:'new-rest',scope:'rest' as const,text:'Quiet',useInChat:false};
  const existing=[base];
  const result=saveMemoryBatch(existing,[a,b],day);
  expect(result).toEqual({entries:[base,{...a,text:'Read examples'},b],saved:2,duplicates:0});
  expect(plannerRestPreference('entries' in result?result.entries:[],day)).toBe(0);
  expect(selectMemory('entries' in result?result.entries:[],'rest',day)).toEqual([]);
  expect(saveMemoryBatch(existing,[{...base,id:'dupe'},a],day)).toEqual({entries:[base,{...a,text:'Read examples'}],saved:1,duplicates:1});
  expect(existing).toEqual([base]);
 });
 it('rejects the entire batch on blank, invalid identity, conflicting consent, type or calendar, without mutation',()=>{
  const a={...base,id:'new',text:'New note'},existing=[base];
  const clone=JSON.stringify(existing);
  for(const bad of [{...base,id:'different',useInChat:false},{...a,id:'invalid',text:' '},{...a,id:'invalid',kind:'commitment' as const},{...a,id:'invalid',plannerRestMinutes:30},{...base,text:'Overwrite'},{...a,useInChat:false}])
   expect(saveMemoryBatch(existing,[a,bad],day)).toHaveProperty('error');
  expect(saveMemoryBatch(existing,[a],'')).toHaveProperty('error');
  expect(JSON.stringify(existing)).toBe(clone);
 });
});


describe('explicit personal memory',()=>{
 const today='2026-12-08';
 it('captures, scopes and recalls personal context without turning it into a planner rule',()=>{
  const note:MemoryEntry={...base,id:'personal',scope:'personal',text:'I enjoy cozy puzzle games'};
  expect(interpretPlannerMessage('Remember for personal: I enjoy cozy puzzle games')).toEqual({kind:'draft_memory',draft:{scope:'personal',text:note.text}});
  expect(interpretPlannerMessage('What do you remember about my personal?')).toEqual({kind:'recall_memory',scope:'personal'});
  expect(parseMemoryTopicIntent('What do you remember about personal?')).toBeNull();
  expect(interpretPlannerMessage('What do you remember about my interests?')).toEqual({kind:'recall_memory',scope:'personal'});
  expect(parseMemoryTopicIntent('What do you remember about my personal preferences?')).toBeNull();
  expect(selectMemory([base,note],'personal',today)).toEqual([note]);
  expect(selectMemory([base,{...note,useInChat:false}],'personal',today)).toEqual([]);
  expect(selectTopicMemory([note],'cozy puzzle',today).notes).toEqual([note]);
  expect(plannerRestPreference([note],today)).toBe(0);
  expect(validateMemoryEntry({...note,plannerRestMinutes:20},today)).toMatch(/rest preference/);
 });
 it('supports grouped capture with separate consent and expiry',()=>{
  const note:MemoryEntry={...base,id:'p1',scope:'personal',text:'My favourite genre is mystery',useInChat:false};
  expect(interpretPlannerMessage('Remember these: personal: My favourite genre is mystery; study: Practice problems')).toEqual({kind:'draft_memory_batch',drafts:[{scope:'personal',text:note.text},{scope:'study',text:'Practice problems'}]});
  expect(saveMemoryBatch([], [note,base],today)).toMatchObject({saved:2,duplicates:0});
  expect(selectMemory([{...note,useInChat:true,kind:'temporary',expiresOn:'2026-12-07'}],'personal',today)).toEqual([]);
 });
});
