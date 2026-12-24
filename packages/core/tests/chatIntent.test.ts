import { describe, expect, it } from 'vitest';
import { interpretPlannerMessage } from '../src';

describe('X chat input', () => {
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
    expect(interpretPlannerMessage('I am free for 999 minutes')).toEqual({kind:'clarify'});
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

  it('does not turn unsupported commitments into tasks', () => {
    for (const message of ['My exam is on 29 January 2027', 'I need to study tomorrow',
      'I have to study every week', 'I need to study and I need to draft a test',
      'I need to study for 0 minutes','Add: Read by noon','Add: Read at 4 pm','Add: Read at half past three','Add: Read after class','Add: Read on Friday','Add: Read for 1.5 hours','Add: Read for about an hour','Add: Read for 2h','Add: Read; write notes']) {
      expect(interpretPlannerMessage(message)).toEqual({kind:'clarify'});
    }
  });
});
