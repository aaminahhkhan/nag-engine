import { describe, expect, it } from 'vitest';
import {
  computeAllNotificationSchedules,
  computeTaskNotificationSchedule,
  reviewTaskReminderCandidates,
  diffNotificationSchedules,
  uniqueWallTimeDate,
  UserState
} from '../src/index';

describe('Notification Scheduler', () => {
  const baseState: UserState = {
    trust: 20,
    level: 1,
    gender: 'female',
    intensity: 2,
    nags_enabled: true
  };

  const now = new Date('2026-11-23T10:00:00Z');

  it('explains only future exact task beats with the same scheduler, quiet and off reasons',()=>{
    const item={id:'study',occurrence_id:'occ1',occurrence_date:'2026-11-23',title:'Study',scheduled_time:'21:45',scheduled_at:'2026-11-23T16:45:00Z',duration_min:30,status:'pending' as const};
    const state={...baseState,timezone:'Asia/Karachi',quiet_hours:{start:'22:00',end:'07:00'}};
    const tasks=[item,{...item,occurrence_id:'occ2',scheduled_at:null},{...item,occurrence_id:'complete',status:'done' as const},{...item,occurrence_id:'free',scheduled_time:null,scheduled_at:null}];
    const rows=reviewTaskReminderCandidates(tasks,state,now);
    expect(rows.map(row=>row.occurrenceId)).toEqual(['occ1','occ2']);
    expect(rows[0].beats.map(b=>[b.beat,b.at.toISOString(),b.status])).toEqual([[1,'2026-11-23T16:45:00.000Z','planned'],[2,'2026-11-23T17:20:00.000Z','quiet']]);
    expect(rows[0].beats.filter(b=>b.status==='planned').map(b=>b.at)).toEqual(computeTaskNotificationSchedule(item,state,now).map(b=>b.triggerTime));
    expect(rows[1]).toMatchObject({needsClock:true,beats:[]});
    expect(reviewTaskReminderCandidates([item],{...state,nags_enabled:false},now)[0].beats.map(b=>b.status)).toEqual(['off','off']);
    expect(reviewTaskReminderCandidates([item],state,new Date('2026-11-23T16:46:00Z'))[0].beats.map(b=>b.beat)).toEqual([2]);
    expect(reviewTaskReminderCandidates([item],state,new Date('2026-11-23T17:21:00Z'))).toEqual([]);
    expect(reviewTaskReminderCandidates([{...item,duration_min:null}],state,now)[0].beats.map(b=>b.beat)).toEqual([1]);
  });

  it('sends a start reminder and one check-in after the planned end', () => {
    const task = {
      id: 'task-workout',
      title: 'Workout',
      scheduled_at: '2026-11-23T11:00:00Z',
      duration_min: 30,
      status: 'pending' as const,
    };

    const schedule = computeTaskNotificationSchedule(task, baseState, now);
    expect(schedule.map((item) => [item.id, item.triggerTime.toISOString(), item.body])).toEqual([
      ['task_task-workout_beat1', '2026-11-23T11:00:00.000Z', 'Hey, Workout was for now. Where are we starting?'],
      ['task_task-workout_beat2', '2026-11-23T11:35:00.000Z', 'So… Workout. Done, halfway, or did life happen?'],
    ]);
    expect(computeTaskNotificationSchedule(task, baseState, new Date('2026-11-23T11:06:00Z')))
      .toEqual([schedule[1]]);
    const variants = [1,3].map(intensity => computeTaskNotificationSchedule(task,{...baseState,intensity},now));
    expect(new Set([schedule,...variants].map(items=>items[0].body)).size).toBe(3);
    for (const items of variants) {
      expect(items.map(({id,triggerTime})=>[id,triggerTime])).toEqual(schedule.map(({id,triggerTime})=>[id,triggerTime]));
    }
  });

  it('changes tone across all three intensities without moving or adding reminders', () => {
    const task = { id: 'tone', title: 'Pack a bag', scheduled_at: '2026-11-23T11:00:00Z', duration_min: 20 };
    const [gentle, regular, direct] = [1, 2, 3].map(intensity =>
      computeTaskNotificationSchedule(task, { ...baseState, intensity }, now));
    const times = (items: typeof gentle) => items.map(item => [item.id, item.triggerTime]);
    expect(times(gentle)).toEqual(times(regular));
    expect(times(direct)).toEqual(times(regular));
    expect(new Set([gentle[0].body, regular[0].body, direct[0].body]).size).toBe(3);
    expect(new Set([gentle[1].body, regular[1].body, direct[1].body]).size).toBe(3);
    expect([...gentle, ...regular, ...direct].every(item => item.body.includes('Pack a bag'))).toBe(true);
  });

  it('uses the saved timezone for overnight quiet hours', () => {
    const task = { id: 'quiet', title: 'Read', scheduled_at: '2026-11-23T16:45:00Z', duration_min: 30 };
    const quiet = { start: '22:00', end: '07:00' };
    const schedule = computeTaskNotificationSchedule(task, {
      ...baseState, timezone: 'Asia/Karachi', quiet_hours: quiet,
    }, now);
    expect(schedule.map(item => item.beatNumber)).toEqual([1]);
    expect(computeTaskNotificationSchedule({ ...task, scheduled_at: '2026-11-24T02:00:00Z' }, {
      ...baseState, timezone: 'Asia/Karachi', quiet_hours: quiet,
    }, now).map(item => item.beatNumber)).toEqual([1, 2]);
  });

  it('gives a start reminder only if there is no work duration', () => {
    const task = { id: 'task', title: 'Read', scheduled_at: '2026-11-23T11:00:00Z' };
    for (const duration_min of [undefined, null, -1, NaN]) {
      expect(computeTaskNotificationSchedule({ ...task, duration_min }, baseState, now)
        .map((item) => item.beatNumber)).toEqual([1]);
    }
  });

  it('does not send an extra check-in that falls in quiet hours', () => {
    const task = {
      id: 'task-evening', title: 'Read', scheduled_at: '2026-11-23T21:45:00Z',
      duration_min: 30,
    };
    const quietState = { ...baseState, quiet_hours: { start: '22:00', end: '07:00' } };
    expect(computeTaskNotificationSchedule(task, quietState, now).map((i) => i.beatNumber))
      .toEqual([1]);
  });

  it('does not schedule notifications for completed or skipped tasks', () => {
    const doneTask = {
      id: 'task-done',
      title: 'Done Task',
      scheduled_at: '2026-11-23T11:00:00Z',
      status: 'done' as const
    };

    const skippedTask = {
      id: 'task-skipped',
      title: 'Skipped Task',
      scheduled_at: '2026-11-23T11:00:00Z',
      status: 'skipped' as const
    };

    expect(computeTaskNotificationSchedule(doneTask, baseState, now)).toEqual([]);
    expect(computeTaskNotificationSchedule(skippedTask, baseState, now)).toEqual([]);
  });

  it('does not schedule notifications for archived tasks', () => {
    const archivedTask = {
      id: 'task-archived',
      title: 'Old Task',
      scheduled_at: '2026-11-23T11:00:00Z',
      status: 'pending' as const,
      archived_at: '2026-11-23T09:00:00Z'
    };

    expect(computeTaskNotificationSchedule(archivedTask, baseState, now)).toEqual([]);
  });

  it('suppresses notifications when nags_enabled is false', () => {
    const task = {
      id: 'task-workout',
      title: 'Workout',
      scheduled_at: '2026-11-23T11:00:00Z',
      status: 'pending' as const
    };

    const stateOff = { ...baseState, nags_enabled: false };
    expect(computeTaskNotificationSchedule(task, stateOff, now)).toEqual([]);
  });

  it('suppresses beats falling inside quiet hours', () => {
    const task = {
      id: 'task-night',
      title: 'Night reading',
      scheduled_at: '2026-11-23T22:30:00Z',
      status: 'pending' as const
    };

    const stateWithQuiet = {
      ...baseState,
      quiet_hours: { start: '22:00', end: '07:00' }
    };

    const schedule = computeTaskNotificationSchedule(task, stateWithQuiet, now);
    expect(schedule).toEqual([]); // Suppressed
  });

  it('does not recreate past alerts', () => {
    const task = {
      id: 'task-late', title: 'Check email', scheduled_at: '2026-11-23T08:00:00Z',
      duration_min: 30, status: 'pending' as const,
    };
    expect(computeTaskNotificationSchedule(task, baseState, now)).toEqual([]);
  });

  it('computes schedule diff to cancel and reschedule tasks cleanly without duplicates', () => {
    const task1 = {
      id: 't-1',
      title: 'Task 1',
      scheduled_at: '2026-11-23T11:00:00Z',
      status: 'pending' as const
    };

    const desired = computeAllNotificationSchedules([task1], baseState, now);
    expect(desired.length).toBe(1);

    // Initial state: old task 't-old' is currently scheduled in system
    const existingIds = ['task_t-old_beat1', 'task_t-old_beat2', 'task_t-1_beat3'];

    const diff = diffNotificationSchedules(existingIds.map(id => ({id, triggerMs: null, title: null, body: null})), desired);
    expect(diff.toCancel).toEqual(['task_t-old_beat1', 'task_t-old_beat2', 'task_t-1_beat3']);
    expect(diff.toSchedule.map((s) => s.id)).toEqual([
      'task_t-1_beat1',
    ]);
  });

  it('replaces the identical task alarm when the reviewed profile timezone changes its instant',()=>{
    const day='2026-11-23',clock='11:00',oldZone='Etc/GMT+1',newZone='UTC';
    const oldAt=uniqueWallTimeDate(day,clock,oldZone)!,newAt=uniqueWallTimeDate(day,clock,newZone)!;
    expect(oldAt.getTime()-newAt.getTime()).toBe(3600000);
    const task={id:'qa-zone',occurrence_id:'qa-occurrence',title:'QA profile timezone task',duration_min:null};
    const [old]=computeAllNotificationSchedules([{...task,scheduled_at:oldAt}],{...baseState,timezone:oldZone},now);
    const [next]=computeAllNotificationSchedules([{...task,scheduled_at:newAt}],{...baseState,timezone:newZone},now);
    expect([old.id,old.body,old.title]).toEqual([next.id,next.body,next.title]);
    const stored={id:old.id,triggerMs:old.triggerTime.getTime(),title:old.title,body:old.body};
    expect(diffNotificationSchedules([stored],[next])).toEqual({toCancel:[old.id],toSchedule:[next]});
    expect(diffNotificationSchedules([{...stored,triggerMs:next.triggerTime.getTime()}],[next])).toEqual({toCancel:[],toSchedule:[]});
  });
  it('keeps an unchanged OS reminder without replacing it', () => {
    const [item] = computeAllNotificationSchedules([
      {id: 'math', title: 'Practice math', scheduled_at: '2026-11-23T11:00:00Z', status: 'pending'},
    ], baseState, now);
    const old = {id: item.id, triggerMs: item.triggerTime.getTime(), title: item.title, body: item.body};
    expect(diffNotificationSchedules([old], [item])).toEqual({toSchedule: [], toCancel: []});
  });

  it('cancels the old alert before replacing edited time or wording', () => {
    const [item] = computeAllNotificationSchedules([
      {id: 'math', title: 'Practice math', scheduled_at: '2026-11-23T11:00:00Z', status: 'pending'},
    ], baseState, now);
    const stored = {id: item.id, triggerMs: item.triggerTime.getTime(), title: item.title, body: item.body};
    for (const stale of [{...stored, triggerMs: stored.triggerMs - 300000}, {...stored, body: 'Old wording'},
      {...stored, triggerMs: null}]) {
      expect(diffNotificationSchedules([stale], [item])).toEqual({toCancel: [item.id], toSchedule: [item]});
    }
    expect(diffNotificationSchedules([stored, stored], [item])).toEqual({toCancel: [item.id], toSchedule: [item]});
    expect(diffNotificationSchedules([stored], [])).toEqual({toCancel: [item.id], toSchedule: []});
  });

});
