import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserState } from '@foundation/core';
import { clearTaskReminders, syncAllTaskReminders, syncStudyReminders } from '../src/lib/notifications';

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
    await expect(syncAllTaskReminders([task], state)).resolves.toBe('permission');
    expect(phone.cancel).toHaveBeenCalledExactlyOnceWith(id);
    expect(phone.records.size).toBe(0);
    phone.permissions.mockResolvedValue({granted:true});
    await expect(syncAllTaskReminders([task],state)).resolves.toBe('ok');
    expect(phone.records.has(id)).toBe(true);
  });
});


describe('native study reminder recovery with a mocked OS', () => {
  it('cleans a late alert after the user changes the plan during an OS write', async () => {
    const at = new Date('2026-12-08T12:30:00Z');
    const old = 'lq-study:fictional-old';
    const current = 'lq-study:fictional-current';
    let finish!: () => void;
    let entered!: () => void;
    const writing = new Promise<void>(r => {entered = r;});
    phone.schedule.mockImplementationOnce(request => new Promise<string>(resolve => {
      entered();
      finish = () => {
        phone.records.set(request.identifier, request);
        resolve(request.identifier);
      };
    }));
    let stillCurrent = true;
    const obsolete = syncStudyReminders([{id:old,at}], () => stillCurrent);
    await writing;
    stillCurrent = false;
    const replacement = syncStudyReminders([{id:current,at:new Date('2026-12-08T13:30:00Z')}]);
    finish();
    await expect(obsolete).resolves.toBe('ok');
    await expect(replacement).resolves.toBe('ok');
    expect(phone.cancel).toHaveBeenCalledExactlyOnceWith(old);
    expect([...phone.records.keys()]).toEqual([current]);
  });

  it('stops canceling old entries once a newer study plan supersedes the running sync', async () => {
    const ids = ['lq-study:first', 'lq-study:retain'];
    for (const identifier of ids) {
      phone.records.set(identifier,{identifier,content:{title:'LifeQuest',body:'Study',data:{}}});
    }
    let active = true;
    phone.cancel.mockImplementationOnce(async id => {
      phone.records.delete(id);
      active = false;
    });
    await syncStudyReminders([], () => active);
    expect(phone.cancel).toHaveBeenCalledExactlyOnceWith(ids[0]);
    expect(phone.records.has(ids[1])).toBe(true);
  });
});
