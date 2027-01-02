import { describe, expect, it } from 'vitest';
import { interpretPlannerMessage } from '../src';

describe('X chat input', () => {
  it('opens exact pending one-off edit, rename and archive reviews without converting them to new tasks',()=>{
    expect(interpretPlannerMessage('Edit task: Read notes')).toEqual({kind:'move_task',request:{title:'Read notes',reviewKind:'edit'}});
    expect(interpretPlannerMessage('Please rename task "Read notes" to "Revise notes"')).toEqual({kind:'move_task',request:{title:'Read notes',editTitle:'Revise notes',reviewKind:'edit'}});
    expect(interpretPlannerMessage('Rename task Read notes to Revise notes')).toEqual({kind:'move_task',request:{title:'Read notes',editTitle:'Revise notes',reviewKind:'edit'}});
    expect(interpretPlannerMessage('Archive task "Report tomorrow"')).toEqual({kind:'move_task',request:{title:'Report tomorrow',reviewKind:'archive'}});
    expect(interpretPlannerMessage('Remove task Read notes')).toEqual({kind:'move_task',request:{title:'Read notes',reviewKind:'archive'}});
    for(const text of ['Edit task','Delete task all','Archive task it','Rename task Read notes','Rename task Read notes to','Rename task Read notes to Revise and delete Homework','Edit task Read notes; delete task Homework','Archive task Read notes if I finish','Rename task Read notes to Revise to Present','Rename task Read notes to Read notes'])expect(interpretPlannerMessage(text),text).toEqual({kind:'clarify',reason:'task_edit'});
    expect(interpretPlannerMessage('I want to delete a task').kind).toBe('clarify');
  });
  it('suggests a reviewable task with optional duration without inventing a time', () => {
    expect(interpretPlannerMessage('I need to prepare the Grade 10 test for 20 minutes.'))
      .toEqual({kind:'draft', title:'prepare the Grade 10 test', durationMinutes:20});
    expect(interpretPlannerMessage('Please add task: Read notes for an hour')).toEqual({kind:'draft',title:'Read notes',durationMinutes:60});
    expect(interpretPlannerMessage('Add: Draft tests for 1 hour 30 minutes')).toEqual({kind:'draft',title:'Draft tests',durationMinutes:90});
    expect(interpretPlannerMessage('Add: Read NCST notes'))
      .toEqual({kind:'draft', title:'Read NCST notes', durationMinutes:null});
  });
  it('reads a bounded free-time window or rest without creating anything', () => {
    expect(interpretPlannerMessage('I have 25 minutes free.')).toEqual({kind:'free_time',minutes:25,preference:'ask'});
    expect(interpretPlannerMessage("I'm free for 45 minutes")).toEqual({kind:'free_time',minutes:45,preference:'ask'});
    expect(interpretPlannerMessage('I need to rest.')).toEqual({kind:'rest'});
    expect(interpretPlannerMessage('I am free for 999 minutes')).toEqual({kind:'clarify',reason:'free_window'});
  });
  it('separates sharing availability from choosing a task or a break', () => {
    expect(interpretPlannerMessage('I have 25 minutes free but I am exhausted'))
      .toEqual({kind:'free_time',minutes:25,preference:'ask'});
    expect(interpretPlannerMessage('I have 25 minutes free, but I need to rest.'))
      .toEqual({kind:'free_time',minutes:25,preference:'rest'});
    expect(interpretPlannerMessage('What can I do in 25 minutes?'))
      .toEqual({kind:'free_time',minutes:25,preference:'work'});
    expect(interpretPlannerMessage('I have 25 minutes free. Suggest a task.'))
      .toEqual({kind:'free_time',minutes:25,preference:'work'});
  });

  it('understands exact natural hour-and-minute availability without guessing future windows', () => {
    expect(interpretPlannerMessage('I’ve got half an hour free, but I’m tired.'))
      .toEqual({kind:'free_time',minutes:30,preference:'ask'});
    expect(interpretPlannerMessage('I am free for 1 hour and 15 minutes right now'))
      .toEqual({kind:'free_time',minutes:75,preference:'ask'});
    expect(interpretPlannerMessage('What can I do in an hour?'))
      .toEqual({kind:'free_time',minutes:60,preference:'work'});
    expect(interpretPlannerMessage('I have half an hour free, but I need to rest.'))
      .toEqual({kind:'free_time',minutes:30,preference:'rest'});
    for(const message of [
      'I have 25 minutes free tomorrow','I have 25 minutes free after tuition',
      'I have half an hour free later','I have 25 minutes free but my class starts in 5 minutes',
      'I have 25 minutes free if class is cancelled','I have 5 hours free',
      'I am free for 1 hour 60 minutes','I am free for about an hour',
      'I am free for 0 minutes','What can I do in an hour tomorrow',
    ]) expect(interpretPlannerMessage(message),message).toEqual({kind:'clarify',reason:'free_window'});
  });

  it('does not turn an explicit need for sleep or a break into a task draft', () => {
    for(const text of ['I need to sleep','I need to take a break','I’m going to bed now','I have to sleep rn','I want a nap','Let me lie down','I just want to rest.'])expect(interpretPlannerMessage(text),text).toEqual({kind:'rest'});
    expect(interpretPlannerMessage('I have half an hour free, but I need to take a nap')).toEqual({kind:'free_time',minutes:30,preference:'rest'});
    for(const text of ['I need to sleep tomorrow','I need to rest after tuition','I want to take a break at 3 pm','I need to sleep but I have homework'])expect(interpretPlannerMessage(text).kind,text).not.toBe('rest');
    expect(interpretPlannerMessage('Add: Sleep research').kind).toBe('draft');
  });

  it('does not turn unsupported commitments into tasks', () => {
    for (const message of ['My exam is on 29 January 2027', 'I need to study tomorrow',
      'I have to study every week', 'I need to study and I need to draft a test',
      'I need to study for 0 minutes','Add: Read by noon','Add: Read at 4 pm','Add: Read at half past three','Add: Read after class','Add: Read on Friday','Add: Read for 1.5 hours','Add: Read for about an hour','Add: Read for 2h','Add: Read; write notes']) {
      expect(interpretPlannerMessage(message)).toEqual({kind:'clarify'});
    }
  });
});
