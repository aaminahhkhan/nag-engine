import { describe, expect, it } from 'vitest';
import {
  computeAllNotificationSchedules,
  computeTaskNotificationSchedule,
  diffNotificationSchedules,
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

  it('schedules beats 1, 2, and 3 for a future task', () => {
    const task = {
      id: 'task-workout',
      title: 'Workout',
      scheduled_at: '2026-11-23T11:00:00Z', // 1 hour in future
      status: 'pending' as const
    };

    const schedule = computeTaskNotificationSchedule(task, baseState, now);
    expect(schedule.length).toBe(3);

    // Beat 1
    expect(schedule[0].id).toBe('task_task-workout_beat1');
    expect(schedule[0].triggerTime).toEqual(new Date('2026-11-23T11:00:00Z'));
    expect(schedule[0].body).toBe('have you done Workout now?');

    // Beat 2 (+5 min)
    expect(schedule[1].id).toBe('task_task-workout_beat2');
    expect(schedule[1].triggerTime).toEqual(new Date('2026-11-23T11:05:00Z'));
    expect(schedule[1].body).toBe('i guess you’re slacking off.');

    // Beat 3 (+5 min 4s)
    expect(schedule[2].id).toBe('task_task-workout_beat3');
    expect(schedule[2].triggerTime).toEqual(new Date('2026-11-23T11:05:04Z'));
    expect(schedule[2].body).toBe('if you’re done with Workout, mark it.');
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

  it('skips beats whose trigger time has already passed', () => {
    // Scheduled 2 minutes ago relative to now
    const task = {
      id: 'task-late',
      title: 'Check email',
      scheduled_at: new Date(now.getTime() - 120_000).toISOString(),
      status: 'pending' as const
    };

    const schedule = computeTaskNotificationSchedule(task, baseState, now);
    // Beat 1 already passed (-2 min) -> skipped
    // Beat 2 is in future (+3 min) -> included
    // Beat 3 is in future (+3 min 4s) -> included
    expect(schedule.length).toBe(2);
    expect(schedule[0].beatNumber).toBe(2);
    expect(schedule[1].beatNumber).toBe(3);
  });

  it('computes schedule diff to cancel and reschedule tasks cleanly without duplicates', () => {
    const task1 = {
      id: 't-1',
      title: 'Task 1',
      scheduled_at: '2026-11-23T11:00:00Z',
      status: 'pending' as const
    };

    const desired = computeAllNotificationSchedules([task1], baseState, now);
    expect(desired.length).toBe(3);

    // Initial state: old task 't-old' is currently scheduled in system
    const existingIds = ['task_t-old_beat1', 'task_t-old_beat2'];

    const diff = diffNotificationSchedules(existingIds, desired);
    expect(diff.toCancel).toEqual(['task_t-old_beat1', 'task_t-old_beat2']);
    expect(diff.toSchedule.map((s) => s.id)).toEqual([
      'task_t-1_beat1',
      'task_t-1_beat2',
      'task_t-1_beat3'
    ]);
  });
});
