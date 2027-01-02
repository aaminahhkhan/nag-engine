import {describe,it,expect} from 'vitest';
import {parseChatTaskList,parseDatedChatTaskList,parseDatedChatTask,validateChatTaskBatch,validTaskBatchCalendar,taskBatchCalendarCurrent} from '../src';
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
  it('keeps separately authored dates, named dates and estimates across calendar boundaries',()=>{
    const today='2026-12-31';
    expect(parseDatedChatTaskList('Add tasks: Draft report tomorrow for 25 minutes; Review for an hour on January 4, 2027; Buy pencils',today)).toEqual({
      hasExplicitDates:true,rows:[
        {title:'Draft report',day:'2027-01-01',durationMinutes:25,effort:2,important:false},
        {title:'Review',day:'2027-01-04',durationMinutes:60,effort:2,important:false},
        {title:'Buy pencils',day:today,durationMinutes:null,effort:2,important:false}
      ]});
    expect(parseDatedChatTaskList('Please add these tasks:\n1. Check notes today\n2. Mark tests on Friday',today)?.rows.map(row=>row.day)).toEqual([today,'2027-01-01']);
    expect(parseDatedChatTaskList('Add tasks: Read; Sketch',today)?.hasExplicitDates).toBe(false);
    expect(parseDatedChatTaskList('Add tasks: Cedar tomorrow notes tomorrow; Cedar later review on 2026-12-29','2026-12-27')).toBeNull();
    expect(parseDatedChatTaskList('Add tasks: Cedar biology notes tomorrow; Cedar later review on 2026-12-29','2026-12-27')?.rows.map(row=>[row.title,row.day])).toEqual([['Cedar biology notes','2026-12-28'],['Cedar later review','2026-12-29']]);
  });
  it.each(['Read tomorrow at 3 pm','Read next Friday','Read on Thursday','Read on 2026-12-30','Read on 2028-01-01',
    'Read on February 30, 2027','Read daily','Read by tomorrow','Read tomorrow for 0 minutes','Read tomorrow and study today','Read tonight','Read for about 20 minutes',''])('rejects the whole dated list with %s',(bad)=>{
    expect(parseDatedChatTaskList('Add tasks: Prepare notes tomorrow; '+bad,'2026-12-31')).toBeNull();
  });
  it('preserves separately authored importance and effort without changing the task title or clock',()=>{
    const today='2026-12-31';
    expect(parseDatedChatTaskList('Add tasks: Mark papers tomorrow for 25 minutes | important | effort: 4; Review on January 4, 2027, effort: 3, normal; Buy pencils',today)).toEqual({
      hasExplicitDates:true,rows:[
        {title:'Mark papers',day:'2027-01-01',durationMinutes:25,effort:4,important:true},
        {title:'Review',day:'2027-01-04',durationMinutes:null,effort:3,important:false},
        {title:'Buy pencils',day:today,durationMinutes:null,effort:2,important:false}
      ]});
    expect(parseDatedChatTask("I need to Check tests for an hour, it's important, effort: 5/5",today)).toEqual({kind:'draft',row:{title:'Check tests',durationMinutes:60,effort:5,important:true,day:today}});
    expect(parseDatedChatTask('Add task: Important notes tomorrow',today)).toMatchObject({kind:'draft',row:{title:'Important notes',important:false,effort:2}});
    expect(parseDatedChatTaskList('Add tasks: Read | effort: 3; Sketch | priority: urgent',today)).toMatchObject({hasExplicitDates:false,rows:[{title:'Read',effort:3,important:false},{title:'Sketch',effort:2,important:true}]});
  });
  it.each(['effort: 0','effort: 6','effort: 4.5','effort: 2 | effort: 2','important | normal','priority: high','priority:','reward: 100',''])('refuses all rows for malformed or repeated metadata: %s',bad=>{
    const today='2026-12-31';
    expect(parseDatedChatTaskList('Add tasks: Read tomorrow; Check papers | '+bad,today)).toBeNull();
    expect(parseDatedChatTask('Add task: Read tomorrow | '+bad,today)).toEqual({kind:'clarify'});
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

it('pins every authored review to exact owner, day and zone, rejecting stale or malformed calendar scope',()=>{
 const owner='00000000-0000-4000-8000-000000000001',day='2026-12-23',zone='Asia/Karachi',cal={owner,day,zone};
 const batch={id:'00000000-0000-4000-8000-000000000002',calendar:cal,rows:[{title:'Future task',day:'2026-12-25',durationMinutes:25,effort:2,important:false}]};
 expect(validateChatTaskBatch(batch)).toBe(true);
 expect(taskBatchCalendarCurrent(cal,owner,day,zone,new Date('2026-12-23T18:55:00Z'))).toBe(true);
 expect(taskBatchCalendarCurrent(cal,owner,day,zone,new Date('2026-12-23T19:01:00Z'))).toBe(false);
 expect(taskBatchCalendarCurrent(cal,owner,day,'UTC',new Date('2026-12-23T18:55:00Z'))).toBe(false);
 expect(taskBatchCalendarCurrent(cal,batch.id,day,zone,new Date('2026-12-23T18:55:00Z'))).toBe(false);
 expect(taskBatchCalendarCurrent(undefined,owner,day,zone,new Date('2026-12-23T18:55:00Z'))).toBe(false);
 for(const bad of [{...cal,owner:'wrong'},{...cal,day:'2026-02-30'},{...cal,zone:'Not/AZone'},{...cal,zone:5},{...cal,extra:true},null]){
  expect(validTaskBatchCalendar(bad)).toBe(false);
  expect(validateChatTaskBatch({...batch,calendar:bad})).toBe(false);
 }
 // Legacy unscoped bytes remain readable for receipt-only recovery.
 expect(validateChatTaskBatch({id:batch.id,rows:batch.rows})).toBe(true);
});
