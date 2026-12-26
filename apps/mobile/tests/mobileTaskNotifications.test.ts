import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {computeProtectedReminderPlan,type ProjectCard,type UserState} from '@foundation/core';
import { clearDeletedAccountAlerts, cancelMedicationSnooze, cancelTaskReminders, clearMedicationReminders, clearTaskReminders,
  initNotifications,requestNotificationPermissions,readPhoneAlertAvailability,medicationNotificationResponseData, medicationNotificationTarget, scheduleMedicationSnooze, syncAllTaskReminders, syncMedicationReminders, syncStudyReminders, syncProtectedReminders, protectedNotificationResponseData } from '../src/lib/notifications';

import {reconcileCheckedStudyAlerts,browserStudyAlertStatus} from '../src/lib/studyReminderReconciliation';

const phone = vi.hoisted(() => ({
  records: new Map<string, {identifier:string; content:{title:string;body:string;data:Record<string, unknown>}}>(),
  schedule: vi.fn(), cancel: vi.fn(), read: vi.fn(), permissions: vi.fn(),request:vi.fn(),handler:vi.fn(),channel:vi.fn(),readChannel:vi.fn(),dismiss:vi.fn(),platform:{OS:'android'},
}));
// Use the core source from this checkout, including under linked local dependencies.
vi.mock('@foundation/core', () => import('../../../packages/core/src/index'));
vi.mock('react-native', () => ({ Platform: phone.platform }));
vi.mock('@react-native-async-storage/async-storage',()=>({default:{
  getItem:vi.fn().mockResolvedValue(null),removeItem:vi.fn().mockResolvedValue(undefined),
}}));
vi.mock('expo-notifications', () => ({
  getAllScheduledNotificationsAsync: phone.read, cancelScheduledNotificationAsync: phone.cancel,
  scheduleNotificationAsync: phone.schedule, getPermissionsAsync: phone.permissions,
  dismissAllNotificationsAsync:phone.dismiss,setNotificationHandler:phone.handler,setNotificationChannelAsync:phone.channel,requestPermissionsAsync:phone.request,getNotificationChannelAsync:phone.readChannel,AndroidImportance:{HIGH:6,MIN:3,NONE:2},
  SchedulableTriggerInputTypes: {DATE:'date'}, IosAuthorizationStatus: {PROVISIONAL:3},
}));
const task = {id:'fictional', title:'Review algebra', status:'pending' as const, scheduled_at:'2026-12-08T12:30:00Z'};
const state: UserState = {trust:20, level:1, intensity:2, gender:'unset', nags_enabled:true};
const now = new Date('2026-12-08T12:00:00Z');
const id = 'task_fictional_beat1';

beforeEach(() => {
  vi.setSystemTime(now);
  phone.records.clear();phone.platform.OS='android';phone.readChannel.mockReset().mockResolvedValue({importance:6});
  phone.dismiss.mockReset().mockResolvedValue(undefined);
  phone.read.mockReset().mockImplementation(async () => [...phone.records.values()]);
  phone.permissions.mockReset().mockResolvedValue({granted:true});
  phone.request.mockReset().mockResolvedValue({granted:true});phone.handler.mockClear();phone.channel.mockReset().mockResolvedValue(undefined);
  phone.cancel.mockReset().mockImplementation(async identifier => {phone.records.delete(identifier);});
  phone.schedule.mockReset().mockImplementation(async request => {
    if (phone.records.has(request.identifier)) throw new Error('Existing reminder must be cancelled first');
    phone.records.set(request.identifier, request); return request.identifier;
  });
});
afterEach(() => vi.useRealTimers());

describe('offline test of the mobile OS scheduling adapter', () => {
  it('initializes channels without a permission prompt; only explicit permission requests can prompt',async()=>{
    phone.permissions.mockResolvedValue({granted:false,canAskAgain:true});
    await initNotifications();
    expect(phone.channel).toHaveBeenCalledTimes(2);
    expect(phone.request).not.toHaveBeenCalled();
    expect(await requestNotificationPermissions()).toBe(true);
    expect(phone.request).toHaveBeenCalledTimes(1);
    phone.permissions.mockResolvedValue({granted:false,canAskAgain:false});
    expect(await requestNotificationPermissions()).toBe(false);
    expect(phone.request).toHaveBeenCalledTimes(1);
  });
  it('reads real app permission and separate channel status without scheduling or asking',async()=>{
    phone.permissions.mockResolvedValue({granted:true});
    phone.readChannel.mockImplementation(async id=>({importance:id==='task-reminders'?2:6}));
    expect(await readPhoneAlertAvailability()).toEqual({kind:'allowed',task:'blocked',medication:'available'});
    expect(phone.readChannel.mock.calls).toEqual([['task-reminders'],['medication-reminders']]);
    expect(phone.request).not.toHaveBeenCalled();expect(phone.channel).not.toHaveBeenCalled();
    expect(phone.schedule).not.toHaveBeenCalled();expect(phone.cancel).not.toHaveBeenCalled();expect(phone.read).not.toHaveBeenCalled();
    phone.readChannel.mockReset().mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('OS error'));
    expect(await readPhoneAlertAvailability()).toEqual({kind:'allowed',task:'unknown',medication:'unknown'});
    phone.readChannel.mockClear();phone.permissions.mockResolvedValue({granted:false,canAskAgain:true});
    expect(await readPhoneAlertAvailability()).toEqual({kind:'permission-needed'});
    phone.permissions.mockResolvedValue({granted:false,canAskAgain:false});
    expect(await readPhoneAlertAvailability()).toEqual({kind:'permission-blocked'});
    phone.permissions.mockResolvedValue({granted:true,status:'denied',canAskAgain:true});
    expect(await readPhoneAlertAvailability()).toEqual({kind:'permission-blocked'});
    expect(phone.request).not.toHaveBeenCalled();expect(phone.readChannel).not.toHaveBeenCalled();
    expect(await requestNotificationPermissions()).toBe(false);expect(phone.request).not.toHaveBeenCalled();
    phone.permissions.mockRejectedValue(new Error('OS unavailable'));
    expect(await readPhoneAlertAvailability()).toEqual({kind:'unknown'});
    phone.permissions.mockClear();phone.platform.OS='web';
    expect(await readPhoneAlertAvailability()).toEqual({kind:'browser'});expect(phone.permissions).not.toHaveBeenCalled();
    phone.platform.OS='ios';phone.permissions.mockResolvedValue({granted:false,ios:{status:3}});
    expect(await readPhoneAlertAvailability()).toEqual({kind:'limited-ios'});
    phone.permissions.mockResolvedValue({granted:true,ios:{status:2,allowsAlert:false}});
    expect(await readPhoneAlertAvailability()).toEqual({kind:'limited-ios'});
    phone.permissions.mockResolvedValue({granted:true,ios:{status:2,allowsAlert:true}});
    expect(await readPhoneAlertAvailability()).toEqual({kind:'allowed',task:null,medication:null});
  });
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

  it('moves only the selected routine occurrence and completing it leaves tomorrow scheduled', async () => {
    const today = {...task, occurrence_id:'today', duration_min:25};
    const tomorrow = {...today, occurrence_id:'tomorrow', scheduled_at:'2026-12-09T12:30:00Z'};
    await syncAllTaskReminders([task], state); // Old app version's reminder.
    await syncAllTaskReminders([today,tomorrow], state);
    const todayId = 'task_occurrence:today_beat1';
    const tomorrowIds = ['task_occurrence:tomorrow_beat1', 'task_occurrence:tomorrow_beat2'];
    expect(phone.records.has(id)).toBe(false);
    expect([...phone.records.keys()]).toEqual([
      todayId,'task_occurrence:today_beat2',...tomorrowIds,
    ]);
    await syncAllTaskReminders([{...today, scheduled_at:'2026-12-08T14:00:00Z'}, tomorrow], state);
    expect(phone.schedule.mock.calls.at(-2)?.[0]).toMatchObject({identifier:todayId,
      trigger:{date:new Date('2026-12-08T14:00:00Z'),channelId:'task-reminders'}});
    expect(phone.schedule.mock.calls.filter(([request]) => tomorrowIds.includes(request.identifier))).toHaveLength(2);

    await cancelTaskReminders(today.id,today.occurrence_id);
    expect([...phone.records.keys()]).toEqual(tomorrowIds);
    await syncAllTaskReminders([{...today,status:'done'},tomorrow], state);
    expect([...phone.records.keys()]).toEqual(tomorrowIds);
    await cancelTaskReminders(task.id);
    expect(phone.records.size).toBe(0);
  });

  it('clears scheduled task alerts when reminders are switched off', async () => {
    await syncAllTaskReminders([{...task,occurrence_id:'today'}],state);
    await syncAllTaskReminders([{...task,occurrence_id:'today'}],{...state,nags_enabled:false});
    expect(phone.records.size).toBe(0);
  });

  it('does not retain task or study alerts when Android manager is denied despite a runtime grant',async()=>{
    await syncAllTaskReminders([task],state);
    const study={id:'lq-study:fictional',at:new Date(now.getTime()+60000)};
    await syncStudyReminders([study]);
    expect(phone.records.size).toBe(2);
    phone.permissions.mockResolvedValue({granted:true,status:'denied',canAskAgain:true});
    expect(await syncAllTaskReminders([task],state)).toBe('permission');
    expect(await syncStudyReminders([study])).toBe('permission');
    expect(phone.records.size).toBe(0);expect(phone.request).not.toHaveBeenCalled();
    phone.permissions.mockResolvedValue({granted:true,status:'granted'});
    expect(await syncAllTaskReminders([task],state)).toBe('ok');
    expect(await syncStudyReminders([study])).toBe('ok');
    expect(phone.records.size).toBe(2);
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

  it('switches the already scheduled study voice without an additional alarm or exposing topics', async () => {
    const at=new Date('2026-12-08T13:30:00Z');
    const original='lq-study:original', mochi='lq-study:mochi',moss='lq-study:moss';
    await syncStudyReminders([{id:original,at}]);
    await syncStudyReminders([{id:mochi,at,companion:'mochi'}]);
    expect([...phone.records.keys()]).toEqual([mochi]);
    expect(phone.records.get(mochi)?.content).toEqual({title:'Mochi · LifeQuest',body:'A small step is enough. Your study time is ready.',data:{kind:'study-reminder'}});
    await syncStudyReminders([{id:moss,at,companion:'moss'}]);
    expect([...phone.records.keys()]).toEqual([moss]);
    expect(phone.records.get(moss)?.content.title).toBe('Moss · LifeQuest');
    await syncStudyReminders([{id:original,at}]);
    expect([...phone.records.keys()]).toEqual([original]);
    await syncStudyReminders([]);expect(phone.records.size).toBe(0);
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


describe('verified study alert source reconciliation',()=>{
 const card:ProjectCard={id:'exam',title:'Private exam',kind:'exam',dueDate:'2026-12-10',nextStep:'',progress:[],studyPlan:{targetMinutes:25,sessions:[{id:'session',day:'2026-12-09',minutes:25,topic:'private topic',complete:false,plannedTime:'20:00',reminderTime:'20:00'}]}};
 const cards=[card],snapshot={owner:'owner',cards,sourceReady:true,calendarReady:true,enabled:true,timeZone:'Asia/Karachi',verify:vi.fn(async()=>true)};
 const active=()=>true,refresh=(patch:Partial<typeof snapshot>={})=>reconcileCheckedStudyAlerts({...snapshot,...patch},now,active);
 it('removes only study alerts when the calendar or saved source is unavailable, then restores exactly once without a permission prompt',async()=>{
  phone.records.set('unrelated-medication',{identifier:'unrelated-medication',content:{title:'Private',body:'',data:{}}});
  await refresh();const original=[...phone.records.keys()].find(k=>k.startsWith('lq-study:'))!;
  expect(original).toBeTruthy();
  expect(await refresh({calendarReady:false})).toMatchObject({tone:'warning',text:expect.stringContaining('paused')});
  expect([...phone.records.keys()]).toEqual(['unrelated-medication']);
  await refresh();await refresh();expect(phone.records.has(original)).toBe(true);expect(phone.schedule).toHaveBeenCalledTimes(2);
  await refresh({sourceReady:false});expect([...phone.records.keys()]).toEqual(['unrelated-medication']);
  await refresh();await refresh({verify:vi.fn(async()=>false)});expect([...phone.records.keys()]).toEqual(['unrelated-medication']);
  await refresh();await refresh({verify:vi.fn(async()=>{throw Error('read failed')})});expect([...phone.records.keys()]).toEqual(['unrelated-medication']);
  expect(phone.request).not.toHaveBeenCalled();
 });
 it('late obsolete verification cannot cancel a newly verified alarm or register an old one',async()=>{
  let finish!:(verified:boolean)=>void;let current=true;
  const deferred=vi.fn(()=>new Promise<boolean>(resolve=>{finish=resolve}));
  const old=reconcileCheckedStudyAlerts({...snapshot,verify:deferred},now,()=>current);expect(deferred).toHaveBeenCalled();
  current=false;await refresh();const kept=[...phone.records.keys()];
  finish(false);await expect(old).resolves.toBeNull();
  expect([...phone.records.keys()]).toEqual(kept);expect(phone.cancel).not.toHaveBeenCalled();expect(phone.schedule).toHaveBeenCalledTimes(1);
 });
 it('does not report successful pause when OS cancellation fails and retries from verified preferences',async()=>{
  await refresh();phone.cancel.mockRejectedValueOnce(Error('OS busy'));
  expect(await refresh({calendarReady:false})).toMatchObject({tone:'warning',text:expect.stringContaining('Could not pause')});expect(phone.records.size).toBe(1);
  await refresh({calendarReady:false});expect(phone.records.size).toBe(0);
  expect(await refresh({enabled:false})).toMatchObject({tone:'info',text:expect.stringContaining('off in Settings')});expect(phone.records.size).toBe(0);
  expect(browserStudyAlertStatus(cards,true,now,'Asia/Karachi')).toMatchObject({tone:'info',text:expect.stringContaining('installed app')});
  expect(browserStudyAlertStatus(cards,false,now,'Asia/Karachi')).toBeNull();
 });
});

describe('native medication reminder adapter with a mocked OS',()=>{
  const medication={version:1 as const,reminders:[{id:'iron',name:'Iron syrup',dose:'5',unit:'mL',
    instructions:'Use saved label instructions.',times:['21:00'],startDate:'2026-12-08',endDate:null,
    source:'Prescription label',active:true,createdAt:'2026-12-08T08:00:00Z'}],records:[]};

  it('queues private time-zone slots, preserves unchanged alerts, and cancels every slot when paused',async()=>{
    await expect(syncMedicationReminders(medication,'Asia/Karachi',now)).resolves.toBe('ok');
    expect(phone.records.size).toBe(14);
    const first=[...phone.records.values()][0];
    expect(first.content).toMatchObject({title:'LifeQuest medication reminder',
      body:'Check your saved medication instructions.',data:{kind:'medication-reminder',reminderId:'iron',
        scheduledDate:'2026-12-08',scheduledTime:'21:00'}});
    expect(first.content.title).not.toContain('Iron syrup');
    expect(first.content.body).not.toContain('Iron syrup');
    expect(first.content.data).not.toHaveProperty('name');
    expect(first.content.data).not.toHaveProperty('dose');
    expect(first.content.data).not.toHaveProperty('instructions');
    await syncMedicationReminders(medication,'Asia/Karachi',now);
    expect(phone.schedule).toHaveBeenCalledTimes(14);
    await syncMedicationReminders({...medication,reminders:[{...medication.reminders[0],active:false}]},'Asia/Karachi',now);
    expect(phone.records.size).toBe(0);
  });

  it('keeps independent slot snoozes, replaces one safely, and clears only the acknowledged slot',async()=>{
    const am={reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'09:00'};
    const pm={...am,scheduledTime:'21:00'};
    await expect(scheduleMedicationSnooze(am,now)).resolves.toBe('ok');
    await expect(scheduleMedicationSnooze(pm,now)).resolves.toBe('ok');
    const id='lq-med-snooze:iron:2026-12-08:2100',other='lq-med-snooze:iron:2026-12-08:0900';
    expect(phone.records.size).toBe(2);
    expect(medicationNotificationTarget(phone.records.get(id)?.content.data)).toEqual(pm);
    expect(phone.schedule.mock.calls.at(-1)?.[0].trigger).toMatchObject({date:new Date('2026-12-08T12:10:00Z'),
      channelId:'medication-reminders'});
    await scheduleMedicationSnooze(pm,new Date('2026-12-08T12:05:00Z'));
    expect(phone.records.size).toBe(2);
    expect(phone.records.get(id)?.content.data.lifeQuestAtMs).toBe(Date.parse('2026-12-08T12:15:00Z'));
    await cancelMedicationSnooze(pm);
    expect([...phone.records.keys()]).toEqual([other]);
    phone.permissions.mockResolvedValue({granted:false});
    await expect(scheduleMedicationSnooze(pm,now)).resolves.toBe('permission');
    expect([...phone.records.keys()]).toEqual([other]);
    await expect(scheduleMedicationSnooze({...pm,scheduledTime:'25:00'},now)).resolves.toBe('error');
  });

  it('reconciles snoozes on pause, date rollover, missing record, and final acknowledgement',async()=>{
    const afterBoth=new Date('2026-12-08T16:05:00Z');
    vi.setSystemTime(afterBoth);
    const am={reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'09:00'};
    const pm={...am,scheduledTime:'21:00'};
    const store={...medication,reminders:[{...medication.reminders[0],times:['09:00','21:00']}],
      records:[{id:'am',...am,outcome:'snoozed' as const,recordedAt:afterBoth.toISOString(),correctionOf:null},
        {id:'pm',...pm,outcome:'snoozed' as const,recordedAt:afterBoth.toISOString(),correctionOf:null}]};
    await scheduleMedicationSnooze(am,afterBoth);await scheduleMedicationSnooze(pm,afterBoth);
    await syncMedicationReminders(store,'Asia/Karachi',afterBoth);
    expect([...phone.records.keys()].filter(id=>id.startsWith('lq-med-snooze:'))).toHaveLength(2);
    const final={...store,records:[...store.records,{id:'final',...am,outcome:'not_sure' as const,recordedAt:afterBoth.toISOString(),correctionOf:'am'}]};
    await syncMedicationReminders(final,'Asia/Karachi',afterBoth);
    expect([...phone.records.keys()].filter(id=>id.startsWith('lq-med-snooze:'))).toEqual(['lq-med-snooze:iron:2026-12-08:2100']);
    await syncMedicationReminders({...final,reminders:[{...store.reminders[0],active:false}]},'Asia/Karachi',afterBoth);
    expect(phone.records.size).toBe(0);
    await scheduleMedicationSnooze(pm,afterBoth);
    await syncMedicationReminders(store,'Asia/Karachi',new Date('2026-12-08T19:01:00Z'));
    expect([...phone.records.keys()].filter(id=>id.startsWith('lq-med-snooze:'))).toEqual([]);
  });

  it('does not move existing pinned alerts after a profile timezone change',async()=>{
    const pinned={...medication,reminders:[{...medication.reminders[0],timeZone:'Asia/Karachi'}]};
    await syncMedicationReminders(pinned,'Asia/Karachi',now);
    await syncMedicationReminders(pinned,'America/Los_Angeles',now);
    expect(phone.schedule).toHaveBeenCalledTimes(14);
    expect(phone.cancel).not.toHaveBeenCalled();
    const future={reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'};
    await scheduleMedicationSnooze(future,now);
    const impossible={...pinned,records:[{id:'future',...future,outcome:'snoozed' as const,recordedAt:now.toISOString(),correctionOf:null}]};
    await syncMedicationReminders(impossible,'America/Los_Angeles',now);
    expect([...phone.records.keys()].filter(id=>id.startsWith('lq-med-snooze:'))).toEqual([]);
  });

  it('rejects unrelated or malformed notification routing data',()=>{
    expect(medicationNotificationTarget({kind:'task-reminder',reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'})).toBeNull();
    expect(medicationNotificationTarget({kind:'medication-reminder',reminderId:'iron',scheduledDate:'2026-02-31',scheduledTime:'21:00'})).toBeNull();
    expect(medicationNotificationTarget({kind:'medication-reminder',reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'25:00'})).toBeNull();
    const response={actionIdentifier:'expo.modules.notifications.actions.DEFAULT',notification:{date:1765213200000,
      request:{identifier:'lq-med:iron:2026-12-08:2100',content:{data:{kind:'medication-reminder',
        reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'}}}}};
    expect(medicationNotificationResponseData(response)).toEqual({target:{
      reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'},
      key:'lq-med:iron:2026-12-08:2100:1765213200000:expo.modules.notifications.actions.DEFAULT'});
    expect(medicationNotificationResponseData({...response,actionIdentifier:undefined})).toBeNull();
    const background={...response,notification:{...response.notification,request:{
      ...response.notification.request,content:{dataString:JSON.stringify(response.notification.request.content.data)}}}};
    expect(medicationNotificationResponseData(background)?.target).toEqual({
      reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'});
    const emptyMapped={...background,notification:{...background.notification,request:{
      ...background.notification.request,content:{...background.notification.request.content,data:{}}}}};
    expect(medicationNotificationResponseData(emptyMapped)?.target).toEqual({
      reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'});
    expect(medicationNotificationResponseData({...background,notification:{...background.notification,
      request:{...background.notification.request,content:{dataString:'not-json'}}}})).toBeNull();
  });

  it('clears medication schedules and snoozes without touching task or study alerts',async()=>{
    await syncMedicationReminders(medication,'Asia/Karachi',now);
    await scheduleMedicationSnooze({reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'},now);
    phone.records.set('study_keep',{identifier:'study_keep',content:{title:'',body:'',data:{kind:'study-reminder'}}});
    await clearMedicationReminders();
    expect([...phone.records.keys()]).toEqual(['study_keep']);
  });
});

it('cleans future and visible notifications on deletion only while no newer account owns the queues',async()=>{
  await syncAllTaskReminders([task],state,now);
  await syncStudyReminders([{id:'lq-study:old',at:new Date(now.getTime()+600000)}]);
  await scheduleMedicationSnooze({reminderId:'fictional',scheduledDate:'2026-12-08',scheduledTime:'21:00'},now);
  expect(phone.records.size).toBeGreaterThan(0);
  await expect(clearDeletedAccountAlerts(()=>false)).resolves.toBe(true);
  expect(phone.records.size).toBeGreaterThan(0);expect(phone.dismiss).not.toHaveBeenCalled();
  await expect(clearDeletedAccountAlerts(()=>true)).resolves.toBe(true);
  expect(phone.records.size).toBe(0);expect(phone.dismiss).toHaveBeenCalledTimes(1);
});

it('schedules only explicit protected meal/water alerts, replaces owner queue and preserves other kinds',async()=>{
 const row={id:'water',kind:'hydration' as const,title:'Private hydration note',day:'2026-12-08',time:'17:15',minutes:5,reminderEnabled:true};
 const plan=computeProtectedReminderPlan([row],'owner-a',now,{enabled:true,timeZone:'Asia/Karachi'});
 phone.records.set('lq-study:keep',{identifier:'lq-study:keep',content:{title:'',body:'',data:{}}});
 assertProtected(plan.items.length===1);
 await syncProtectedReminders(plan.items);await syncProtectedReminders(plan.items);
 expect(phone.schedule).toHaveBeenCalledTimes(1);
 const record=phone.records.get(plan.items[0].id)!;
 expect(record.content.body).not.toContain(row.title);
 expect(protectedNotificationResponseData({actionIdentifier:'default',notification:{request:record,date:now.getTime()}})?.target).toEqual(plan.items[0].target);
 phone.permissions.mockResolvedValue({granted:false});
 expect(await syncProtectedReminders(plan.items)).toBe('permission');
 expect([...phone.records.keys()]).toEqual(['lq-study:keep']);
});
function assertProtected(value:boolean){expect(value).toBe(true);}
