import { describe, expect, it } from 'vitest';
import { chooseFreeTimeTask } from '../src/planner/freeTime';

const now = new Date('2026-12-08T12:00:00Z');
const later = (min: number) => new Date(now.getTime() + min * 60_000);
const make = (id: string, duration_min: number | null, extra = {}) => ({
  id, title: id, duration_min, important: false, status: 'pending' as const, ...extra,
});

describe('free-time planner', () => {
  it('prioritizes important work that actually fits', () => {
    const result = chooseFreeTimeTask([
      make('short', 8), make('important', 20, { important: true }), make('too-long', 24, { important: true }),
    ], now, later(25));
    expect(result).toMatchObject({ kind: 'task', task: { id: 'important' } });
  });
  it('keeps a buffer and protects the next scheduled task', () => {
    const result = chooseFreeTimeTask([
      make('long', 20), make('fit', 12),
      make('upcoming', 5, { scheduled_at: later(15).toISOString() }),
    ], now, later(40));
    expect(result).toMatchObject({ kind: 'task', task: { id: 'fit' }, minutesAvailable: 15 });
  });
  it('does not guess a duration, select a completed task, or ignore rest', () => {
    const tasks = [make('unknown', null), { ...make('done', 5), status: 'done' as const }];
    expect(chooseFreeTimeTask(tasks, now, later(15))).toMatchObject({ kind: 'missing_duration' });
    expect(chooseFreeTimeTask(tasks, now, later(15), { rest: true })).toMatchObject({ kind: 'rest' });
    expect(chooseFreeTimeTask(tasks, now, later(0))).toEqual({ kind: 'no_fit', minutesAvailable: 0 });
  });
  it('does not offer excluded tasks', () => {
    expect(chooseFreeTimeTask([make('excluded', 5)], now, later(15), {
      excludedIds: new Set(['excluded']),
    })).toMatchObject({ kind: 'no_fit' });
  });
});

describe('rest-aware suggestions',()=>{
  it('reserves explicitly requested rest and only offers shorter eligible tasks in the remaining time',()=>{
    const tasks=[make('draft',20,{important:true}),make('short',8)];
    expect(chooseFreeTimeTask(tasks,now,later(25),{reserveFirstMinutes:15})).toMatchObject({
      kind:'task',task:{id:'short'},minutesAvailable:10,reservedRestMinutes:15,
    });
    expect(chooseFreeTimeTask(tasks,now,later(25),{reserveFirstMinutes:25})).toEqual({
      kind:'rest_buffer',minutesAvailable:0,reservedRestMinutes:25,
    });
    expect(chooseFreeTimeTask(tasks,now,later(25))).toMatchObject({kind:'task',task:{id:'draft'}});
  });
  it('does not offer work over an in-progress scheduled task or consume the rest buffer before a future commitment',()=>{
    const busy=[make('scheduled',20,{scheduled_at:later(-5).toISOString()}),make('other',5)];
    expect(chooseFreeTimeTask(busy,now,later(45),{reserveFirstMinutes:5})).toEqual({kind:'next_commitment',minutesAvailable:0});
    const next=[make('later',15,{scheduled_at:later(8).toISOString()}),make('other',5)];
    expect(chooseFreeTimeTask(next,now,later(45),{reserveFirstMinutes:15})).toEqual({
      kind:'rest_buffer',reservedRestMinutes:8,minutesAvailable:0,
    });
  });
});
