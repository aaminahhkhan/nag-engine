import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserState } from '@foundation/core';
import { clearTaskReminders, syncAllTaskReminders } from '../src/lib/notifications';

const phone = vi.hoisted(() => ({
  records: new Map<string, {identifier:string; content:{title:string;body:string;data:Record<string, unknown>}}>(),
  schedule: vi.fn(), cancel: vi.fn(), read: vi.fn(), permissions: vi.fn(),
}));
vi.mock('react-native', () => ({ Platform: {OS: 'android'} }));
vi.mock('expo-notifications', () => ({
  getAllScheduledNotificationsAsync: phone.read, cancelScheduledNotificationAsync: phone.cancel,
  scheduleNotificationAsync: phone.schedule, getPermissionsAsync: phone.permissions,
  SchedulableTriggerInputTypes: {DATE:'date'}, IosAuthorizationStatus: {PROVISIONAL:3},
}));
const task = {id:'fictional', title:'Review algebra', status:'pending' as const, scheduled_at:'2026-12-08T12:30:00Z'};
const state: UserState = {trust:20, level:1, intensity:2, gender:'unset', nags_enabled:true};
const now = new Date('2026-12-08T12:00:00Z');
const id = 'task_fictional_beat1';

beforeEach(() => {
  vi.setSystemTime(now);
  phone.records.clear();
  phone.read.mockReset().mockImplementation(async () => [...phone.records.values()]);
  phone.permissions.mockReset().mockResolvedValue({granted:true});
  phone.cancel.mockReset().mockImplementation(async identifier => {phone.records.delete(identifier);});
  phone.schedule.mockReset().mockImplementation(async request => {
    if (phone.records.has(request.identifier)) throw new Error('Existing reminder must be cancelled first');
    phone.records.set(request.identifier, request); return request.identifier;
  });
});
afterEach(() => vi.useRealTimers());

describe('offline test of the mobile OS scheduling adapter', () => {
  it('leaves an unchanged reminder in place; changes time and wording without keeping the old alert', async () => {
    await syncAllTaskReminders([task], state);
    await syncAllTaskReminders([task], state);
    expect(phone.schedule).toHaveBeenCalledTimes(1);
    expect(phone.cancel).not.toHaveBeenCalled();
    await syncAllTaskReminders([{...task, title:'Review chemistry', scheduled_at:'2026-12-08T13:00:00Z'}], state);
    expect(phone.cancel).toHaveBeenCalledExactlyOnceWith(id);
    expect(phone.schedule.mock.calls[1][0].trigger).toMatchObject({type:'date',date:new Date('2026-12-08T13:00:00Z'),channelId:'task-reminders'});
    expect(phone.records.get(id)?.content.body).toContain('Review chemistry');
    await syncAllTaskReminders([{...task,status:'done'}], state);
    expect(phone.records.has(id)).toBe(false);
  });

  it('skips stale snapshots and clears account task reminders without touching study or other alerts', async () => {
    phone.records.set('study_keep', {identifier:'study_keep', content:{title:'',body:'',data:{}}});
    await Promise.all([
      syncAllTaskReminders([task], state, now, () => false),
      syncAllTaskReminders([task], state),
      clearTaskReminders(),
    ]);
    expect([...phone.records.keys()]).toEqual(['study_keep']);
    expect(phone.schedule).toHaveBeenCalledTimes(1);
  });

  it('does not schedule after OS permission is revoked, and a failed write does not break future sync', async () => {
    phone.schedule.mockRejectedValueOnce(new Error('Simulated OS failure'));
    await expect(syncAllTaskReminders([task], state)).rejects.toThrow('Simulated OS failure');
    await syncAllTaskReminders([task], state);
    phone.permissions.mockResolvedValue({granted:false});
    await syncAllTaskReminders([task], state);
    expect(phone.cancel).toHaveBeenCalledExactlyOnceWith(id);
    expect(phone.records.size).toBe(0);
  });
});
