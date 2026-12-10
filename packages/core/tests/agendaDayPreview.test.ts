import { describe, expect, it } from 'vitest';
import { chooseFreeTimeTask, previewAgendaDay, type HomeTaskItem } from '../src';

const start = new Date('2026-12-09T16:00:00+05:00');
const at = (localTime: string) => new Date('2026-12-09T' + localTime + ':00+05:00').toISOString();
const task = (id: string, duration: number | null, when?: string, patch: Partial<HomeTaskItem> = {}): HomeTaskItem => ({
  id, title: id, task_id: id, duration_min: duration, scheduled_at: when ? at(when) : null,
  status: 'pending', important: false, effort: 1, occurrence_date: '2026-12-09',
  xp_awarded: 0, coins_awarded: 0, ...patch,
});
const pk = 'Asia/Karachi';
describe('read-only Agenda day preview', () => {
  it('honors the first rest break, a timed study session and the task duration', () => {
    const tasks = [task('Grade 10 exam', 45, undefined, { important: true }), task('Notes', 25)];
    const plan = previewAgendaDay(tasks, start, pk, 30, [
      { id: 'study:ncst', title: 'NCST', starts_at: at('16:45'), ends_at: at('17:30') },
    ]);
    expect(plan.restMinutes).toBe(30);
    expect(plan.slots.map(slot => [slot.title, slot.startAt, slot.fixed])).toEqual([
      ['NCST', at('16:45'), true],
      ['Grade 10 exam', at('17:40'), false],
      ['Notes', at('18:35'), false],
    ]);
    expect(tasks.every(t => !t.scheduled_at)).toBe(true);
  });
  it('shows user-facing titles for conflicts and does not move overlapping timed items', () => {
    const plan = previewAgendaDay([task('Tuition', 180, '15:30'), task('Call', 10, '17:00'), task('Pickup', 10, '17:30')], start, pk);
    expect(plan.overlaps.map(item => item.titles)).toEqual([['Tuition','Call'],['Tuition','Pickup']]);
    expect(plan.slots[0].startAt).toBe(at('15:30'));
  });
  it('does not guess how long a timed commitment lasts or consume the rest after it', () => {
    const plan = previewAgendaDay([task('Class', null, '16:30'), task('Quiz', 20), task('Notes', 35), task('Draft', null)], start, pk);
    expect(plan.slots.map(x => x.title)).toEqual(['Quiz']);
    expect(plan.unscheduled.map(x => x.title)).toEqual(['Notes']);
    expect(plan.needsDetails).toEqual([{id:'Class', title:'Class', scheduled:true},{id:'Draft', title:'Draft', scheduled:false}]);
  });
  it('knows when midnight is in the profile time zone, and ignores completed work', () => {
    const plan = previewAgendaDay([task('No room', 65), task('Done', 5, undefined, {status:'done'})], new Date(at('23:00')), pk);
    expect(plan.slots).toEqual([]);
    expect(plan.unscheduled.map(x => x.title)).toEqual(['No room']);
  });
  it('does not schedule work on an unknown past commitment or a pending time without a timestamp', () => {
    const commitment = task('Class', null, '15:00');
    for (const input of [commitment, {...commitment, scheduled_at:null, schedule_time:'17:00'}]) {
      const plan = previewAgendaDay([input, task('Exam prep', 25)], start, pk);
      expect(plan.slots).toEqual([]);
      expect(plan.unscheduled.map(x => x.title)).toEqual(['Exam prep']);
    }
  });
  it('does not move overdue, skipped or finished tasks into later gaps', () => {
    const plan = previewAgendaDay([task('Old call', 15, '14:30'), task('Skipped', 25, undefined, {status:'skipped'})], start, pk);
    expect(plan.slots).toEqual([]);
    expect(plan.unscheduled).toEqual([]);
  });
});

it('does not suggest quick work during or across a timed study commitment', () => {
  const tasks = [task('Draft test', 20)];
  const commitments = [{starts_at:at('16:10'),ends_at:at('16:50')}];
  expect(chooseFreeTimeTask(tasks,start,new Date(at('17:00')),{commitments}).kind).toBe('next_commitment');
  expect(chooseFreeTimeTask(tasks,new Date(at('16:15')),new Date(at('16:45')),{commitments}).kind).toBe('next_commitment');
  expect(chooseFreeTimeTask(tasks,new Date(at('16:50')),new Date(at('17:20')),{commitments}).kind).toBe('task');
});
