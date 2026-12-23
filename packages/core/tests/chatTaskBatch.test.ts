import {describe,it,expect} from 'vitest';
import {parseChatTaskList,validateChatTaskBatch} from '../src';
describe('explicit multi-task X review',()=>{
  it('preserves compound titles and separates explicit rows and estimates',()=>{
    expect(parseChatTaskList('Add tasks: Read notes for 20 minutes; Check tests and marks; Sketch UI')).toEqual([
      {title:'Read notes',durationMinutes:20},{title:'Check tests and marks',durationMinutes:null},{title:'Sketch UI',durationMinutes:null}
    ]);
    expect(parseChatTaskList('Add these tasks:\n1. Read notes\n2. Check homework')).toEqual([{title:'Read notes',durationMinutes:null},{title:'Check homework',durationMinutes:null}]);
  });
  it('rejects oversized, ambiguous, incomplete, recurring and timed input as a whole',()=>{
    for(const text of ['Add tasks: One;','Add tasks: Tomorrow study; Read',
      'Add tasks: Read at 5; Study','Add tasks: Read for 0 minutes; Study',
      'Add tasks: Read for 1 hour; Study','Add tasks: Study daily; Read','I need to read; study',
      'Add tasks: '+Array.from({length:9},(_,i)=>'Task '+i).join(';')])expect(parseChatTaskList(text),text).toBeNull();
  });
  it('validates the exact durable payload and rejects corrupt storage',()=>{
    const row={title:'Read',durationMinutes:30,effort:2,important:false,day:'2026-12-23'};
    const valid={id:'00000000-0000-4000-8000-000000000001',rows:[row]};
    expect(validateChatTaskBatch(valid)).toBe(true);
    for(const patch of [{day:'2026-02-30'},{durationMinutes:0},{title:' '},{effort:2.5},{important:'true'},{day:''}])
      expect(validateChatTaskBatch({...valid,rows:[{...row,...patch}]})).toBe(false);
    expect(validateChatTaskBatch({...valid,id:'wrong'})).toBe(false);
    expect(validateChatTaskBatch({...valid,rows:[]})).toBe(false);
  });
});
