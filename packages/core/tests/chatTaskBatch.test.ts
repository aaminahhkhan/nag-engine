import {describe,it,expect} from 'vitest';
import {parseChatTaskList,parseDatedChatTask,validateChatTaskBatch} from '../src';
describe('explicit multi-task X review',()=>{
  it('preserves compound titles and separates explicit rows and estimates',()=>{
    expect(parseChatTaskList('Add tasks: Read notes for 20 minutes; Check tests and marks; Sketch UI')).toEqual([
      {title:'Read notes',durationMinutes:20},{title:'Check tests and marks',durationMinutes:null},{title:'Sketch UI',durationMinutes:null}
    ]);
    expect(parseChatTaskList('Add tasks: Read for an hour; Check tests for half an hour; Sketch UI for 1 hour 30 minutes')).toEqual([{title:'Read',durationMinutes:60},{title:'Check tests',durationMinutes:30},{title:'Sketch UI',durationMinutes:90}]);
    expect(parseChatTaskList('Add these tasks:\n1. Read notes\n2. Check homework')).toEqual([{title:'Read notes',durationMinutes:null},{title:'Check homework',durationMinutes:null}]);
  });
  it('rejects oversized, ambiguous, incomplete, recurring and timed input as a whole',()=>{
    for(const text of ['Add tasks: One;','Add tasks: Tomorrow study; Read',
      'Add tasks: Read at 5; Study','Add tasks: Read for 0 minutes; Study',
      'Add tasks: Read for about 1 hour; Study','Add tasks: Read for 1 hour 70 minutes; Study','Add tasks: Study daily; Read','Add tasks: Read at noon; Study','Add tasks: Read on Friday; Study','I need to read; study',
      'Add tasks: '+Array.from({length:9},(_,i)=>'Task '+i).join(';')])expect(parseChatTaskList(text),text).toBeNull();
  });
  it('drafts an exact future profile day without silently converting times or recurrence',()=>{
    const today='2026-12-31';
    const row={title:'Prepare notes',durationMinutes:25,effort:2,important:false,day:'2027-01-01'};
    expect(parseDatedChatTask('Add task: Prepare notes tomorrow for 25 minutes',today)).toEqual({kind:'draft',row});
    expect(parseDatedChatTask('I need to Prepare notes for 25 minutes tomorrow',today)).toEqual({kind:'draft',row});
    expect(parseDatedChatTask('Add task: Prepare notes on 2027-01-01 for 25 minutes',today)).toEqual({kind:'draft',row});
    expect(parseDatedChatTask('Add task: Prepare notes on Friday for an hour',today)).toEqual({kind:'draft',row:{...row,durationMinutes:60}});
    expect(parseDatedChatTask('I need to Prepare notes for 1 hour 30 minutes on Friday',today)).toEqual({kind:'draft',row:{...row,durationMinutes:90}});
    for(const text of ['Add task: Read tomorrow at 15:00','Add task: Read on Friday at noon','Add task: Read on Thursday','Add task: Read this Friday','Add task: Read on Friday for 25 hours','Add task: Read on Friday for about 20 minutes','Add task: Read tomorrow and study today','I need to read tonight','Add task: Read on 2026-12-30','Add task: Read on 2027-02-30','Add task: Read every day tomorrow','Add task: Read next Monday','Add task: Read by tomorrow','Add task: Read Friday','Add task: Read tomorrow for 0 minutes'])expect(parseDatedChatTask(text,today),text).toEqual({kind:'clarify'});
    expect(parseDatedChatTask('What do I have tomorrow?',today)).toBeNull();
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
