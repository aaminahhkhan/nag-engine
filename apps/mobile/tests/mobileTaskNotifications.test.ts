import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {computeProtectedReminderPlan,prayerReminderIdentifier,deviceAlertEnabled,applyProjectArchiveChange,type ProjectCard,type UserState} from '@foundation/core';
import { confirmPausedPhoneCategories, verifySavedPausedPhoneCategories, clearDeletedAccountAlerts, cancelMedicationSnooze, cancelTaskReminders, clearMedicationReminders, clearTaskReminders,
  initNotifications,requestNotificationPermissions,readPhoneAlertAvailability,readAndroidPhoneQueue,readMedicationPhoneQueue,medicationNotificationResponseData, medicationNotificationTarget, scheduleMedicationSnooze, syncAllTaskReminders, syncTaskPhoneAlertCategory, syncMedicationReminders, syncStudyReminders, syncProtectedReminders, syncPrayerReminders, protectedNotificationResponseData,listenForPlannerReminderOpens,PLANNER_NOTIFICATION_OPEN_KEY } from '../src/lib/notifications';

import {reconcileCheckedStudyAlerts,browserStudyAlertStatus} from '../src/lib/studyReminderReconciliation';

const phone = vi.hoisted(() => ({
  records: new Map<string, {identifier:string; content:{title:string;body:string;data:Record<string, unknown>}}>(),
  readTiming:vi.fn(),openTiming:vi.fn(),listen:vi.fn(),lastResponse:vi.fn(),clearResponse:vi.fn(),removeListener:vi.fn(),appListen:vi.fn(),removeAppListener:vi.fn(),storageGet:vi.fn(),storageRemove:vi.fn(),
  schedule: vi.fn(), cancel: vi.fn(), read: vi.fn(), permissions: vi.fn(),request:vi.fn(),handler:vi.fn(),channel:vi.fn(),readChannel:vi.fn(),dismiss:vi.fn(),platform:{OS:'android'},
}));
// Use the core source from this checkout, including under linked local dependencies.
vi.mock('@foundation/core', () => import('../../../packages/core/src/index'));
vi.mock('../modules/reminder-access',()=>({readAlarmTiming:phone.readTiming,openAlarmTimingSettings:phone.openTiming}));
vi.mock('react-native', () => ({ Platform: phone.platform,AppState:{addEventListener:phone.appListen} }));
vi.mock('@react-native-async-storage/async-storage',()=>({default:{
  getItem:phone.storageGet,removeItem:phone.storageRemove,
}}));
vi.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener:phone.listen,getLastNotificationResponseAsync:phone.lastResponse,clearLastNotificationResponseAsync:phone.clearResponse,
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
  phone.readTiming.mockReset().mockResolvedValue('exact');phone.openTiming.mockClear();
  phone.listen.mockReset().mockReturnValue({remove:phone.removeListener});phone.appListen.mockReset().mockReturnValue({remove:phone.removeAppListener});
  phone.lastResponse.mockReset().mockResolvedValue(null);phone.clearResponse.mockReset().mockResolvedValue(undefined);phone.storageGet.mockReset().mockResolvedValue(null);phone.storageRemove.mockReset().mockResolvedValue(undefined);phone.removeListener.mockClear();phone.removeAppListener.mockClear();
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
    expect(await readPhoneAlertAvailability()).toEqual({kind:'allowed',task:'blocked',medication:'available',timing:'exact'});
    expect(phone.readChannel.mock.calls).toEqual([['task-reminders'],['medication-reminders']]);
    expect(phone.request).not.toHaveBeenCalled();expect(phone.channel).not.toHaveBeenCalled();
    expect(phone.schedule).not.toHaveBeenCalled();expect(phone.cancel).not.toHaveBeenCalled();expect(phone.read).not.toHaveBeenCalled();
    phone.readChannel.mockReset().mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('OS error'));
    expect(await readPhoneAlertAvailability()).toEqual({kind:'allowed',task:'unknown',medication:'unknown',timing:'exact'});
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
    expect(await readPhoneAlertAvailability()).toEqual({kind:'allowed',task:null,medication:null,timing:null});
  });
  it('reads the exact Android pending queue without requesting permission, scheduling or disclosing private records',async()=>{
    const at=Date.parse('2026-12-08T13:00:00Z');
    const target={kind:'task-reminder',owner:'owner-a',taskId:'private-task',occurrenceId:'one',day:'2026-12-08',zone:'UTC',startsAt:at,atMs:at,beat:1,lifeQuestAtMs:at};
    const request={identifier:'task_occurrence:one_beat1',content:{data:target,title:'PRIVATE TITLE',body:'PRIVATE BODY'},trigger:{type:'date',repeats:false,value:at,channelId:'task-reminders'}};
    phone.read.mockResolvedValue([request]);
    expect(await readAndroidPhoneQueue('owner-a')).toEqual({checkedAtMs:Date.now(),items:[{category:'task',kind:'task-start',atMs:at}],unverified:false});
    expect(await readAndroidPhoneQueue('other-owner')).toMatchObject({items:[],unverified:false});
    expect(phone.request).not.toHaveBeenCalled();expect(phone.permissions).not.toHaveBeenCalled();expect(phone.channel).not.toHaveBeenCalled();expect(phone.schedule).not.toHaveBeenCalled();expect(phone.cancel).not.toHaveBeenCalled();expect(phone.dismiss).not.toHaveBeenCalled();
    phone.read.mockClear();phone.platform.OS='web';expect(await readAndroidPhoneQueue('owner-a')).toBeNull();phone.platform.OS='ios';expect(await readAndroidPhoneQueue('owner-a')).toBeNull();expect(phone.read).not.toHaveBeenCalled();
    phone.platform.OS='android';expect(await readAndroidPhoneQueue('owner-a',()=>false)).toBeNull();expect(phone.read).not.toHaveBeenCalled();
    let current=true;phone.read.mockImplementation(async()=>{current=false;return [request];});
    expect(await readAndroidPhoneQueue('owner-a',()=>current)).toBeNull();
    phone.read.mockRejectedValue(new Error('OS failure'));expect(await readAndroidPhoneQueue('owner-a')).toBeNull();
  });
  it('separates posting permission from exact alarm access without prompting or changing either',async()=>{
    phone.permissions.mockResolvedValue({granted:true});phone.readTiming.mockResolvedValueOnce('approximate').mockResolvedValueOnce('unknown').mockResolvedValueOnce('exact');
    expect(await readPhoneAlertAvailability()).toEqual({kind:'allowed',task:'available',medication:'available',timing:'approximate'});
    expect(await readPhoneAlertAvailability()).toMatchObject({kind:'allowed',timing:'unknown'});
    expect(await readPhoneAlertAvailability()).toMatchObject({kind:'allowed',timing:'exact'});
    phone.permissions.mockResolvedValue({granted:false,canAskAgain:true});expect(await readPhoneAlertAvailability()).toEqual({kind:'permission-needed'});
    expect(phone.readTiming).toHaveBeenCalledTimes(3);expect(phone.openTiming).not.toHaveBeenCalled();expect(phone.request).not.toHaveBeenCalled();expect(phone.schedule).not.toHaveBeenCalled();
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
 it('archives only the chosen study alarm and never silently reenables it on restore',async()=>{
  const other={...card,id:'other-exam',studyPlan:{...card.studyPlan!,sessions:[{...card.studyPlan!.sessions[0],id:'other-session'}]}};
  const scope={day:'2026-12-08',zone:'Asia/Karachi'};
  await refresh({cards:[card,other]});
  const original=[...phone.records.keys()].find(k=>k.includes('"exam"'))!,retained=[...phone.records.keys()].find(k=>k.includes('"other-exam"'))!;
  expect(original).toBeTruthy();expect(retained).toBeTruthy();
  const archived=applyProjectArchiveChange([card,other],card,'archive',scope);
  if('error'in archived)throw Error(archived.error);
  await refresh({cards:archived.cards});expect([...phone.records.keys()]).toEqual([retained]);
  expect(phone.cancel).toHaveBeenCalledExactlyOnceWith(original);
  const restored=applyProjectArchiveChange(archived.cards,archived.cards[0],'restore',scope);
  if('error'in restored)throw Error(restored.error);
  await refresh({cards:restored.cards});expect([...phone.records.keys()]).toEqual([retained]);expect(phone.schedule).toHaveBeenCalledTimes(2);
  expect(phone.request).not.toHaveBeenCalled();expect(browserStudyAlertStatus([restored.cards[0]],true,now,'Asia/Karachi')).toBeNull();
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
    await expect(syncMedicationReminders('owner-a',medication,'Asia/Karachi',now)).resolves.toBe('ok');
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
    await syncMedicationReminders('owner-a',medication,'Asia/Karachi',now);
    expect(phone.schedule).toHaveBeenCalledTimes(14);
    await syncMedicationReminders('owner-a',{...medication,reminders:[{...medication.reminders[0],active:false}]},'Asia/Karachi',now);
    expect(phone.records.size).toBe(0);
  });

  it('does not drop unchanged ownerless legacy alarms to add metadata, and replaces explicitly foreign ones',async()=>{
    await syncMedicationReminders('owner-a',medication,'Asia/Karachi',now);
    const first=[...phone.records.values()][0];delete first.content.data.owner;
    phone.schedule.mockClear();phone.cancel.mockClear();
    await syncMedicationReminders('owner-a',medication,'Asia/Karachi',now);
    expect(phone.schedule).not.toHaveBeenCalled();expect(phone.cancel).not.toHaveBeenCalled();
    expect([...phone.records.values()].filter(r=>r.content.data.owner===undefined)).toHaveLength(1);
    await syncMedicationReminders('owner-b',medication,'Asia/Karachi',now);
    expect([...phone.records.values()].filter(r=>r.content.data.owner==='owner-b')).toHaveLength(13);
    expect([...phone.records.values()].filter(r=>r.content.data.owner===undefined)).toHaveLength(1);
  });
  it('reads only the private current-owner queue without permission or scheduling writes',async()=>{
    await syncMedicationReminders('owner-a',medication,'Asia/Karachi',now);
    const actual=[...phone.records.values()].map(r=>({...r,trigger:{type:'date',repeats:false,channelId:'medication-reminders',value:r.content.data.lifeQuestAtMs}}));
    phone.read.mockResolvedValue(actual);phone.schedule.mockClear();phone.cancel.mockClear();phone.permissions.mockClear();phone.request.mockClear();
    expect(await readMedicationPhoneQueue('owner-a',medication,'Asia/Karachi',()=>true)).toMatchObject({expectedRegular:14,items:expect.arrayContaining([{kind:'scheduled',atMs:actual[0].trigger.value}]),unverified:false});
    expect(await readMedicationPhoneQueue('owner-b',medication,'Asia/Karachi',()=>true)).toMatchObject({items:[],unverified:false});
    expect(phone.schedule).not.toHaveBeenCalled();expect(phone.cancel).not.toHaveBeenCalled();expect(phone.permissions).not.toHaveBeenCalled();expect(phone.request).not.toHaveBeenCalled();
    let active=true;phone.read.mockImplementation(async()=>{active=false;return actual;});expect(await readMedicationPhoneQueue('owner-a',medication,'Asia/Karachi',()=>active)).toBeNull();
    phone.platform.OS='web';phone.read.mockClear();expect(await readMedicationPhoneQueue('owner-a',medication,'Asia/Karachi',()=>true)).toBeNull();expect(phone.read).not.toHaveBeenCalled();
  });
  it('does not cancel another owner snooze from a direct acknowledgement; refuses stale scheduling',async()=>{
    const slot={reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'};
    await scheduleMedicationSnooze('owner-a',slot,now);
    const id='lq-med-snooze:iron:2026-12-08:2100';await cancelMedicationSnooze('owner-b',slot);
    expect(phone.records.get(id)?.content.data.owner).toBe('owner-a');expect(phone.cancel).not.toHaveBeenCalled();
    expect(await scheduleMedicationSnooze('owner-b',slot,now,10,()=>false)).toBe('error');expect(phone.records.get(id)?.content.data.owner).toBe('owner-a');
  });
  it('keeps independent slot snoozes, replaces one safely, and clears only the acknowledged slot',async()=>{
    const am={reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'09:00'};
    const pm={...am,scheduledTime:'21:00'};
    await expect(scheduleMedicationSnooze('owner-a',am,now)).resolves.toBe('ok');
    await expect(scheduleMedicationSnooze('owner-a',pm,now)).resolves.toBe('ok');
    const id='lq-med-snooze:iron:2026-12-08:2100',other='lq-med-snooze:iron:2026-12-08:0900';
    expect(phone.records.size).toBe(2);
    expect(medicationNotificationTarget(phone.records.get(id)?.content.data)).toEqual({...pm,owner:'owner-a'});
    expect(phone.schedule.mock.calls.at(-1)?.[0].trigger).toMatchObject({date:new Date('2026-12-08T12:10:00Z'),
      channelId:'medication-reminders'});
    await scheduleMedicationSnooze('owner-a',pm,new Date('2026-12-08T12:05:00Z'));
    expect(phone.records.size).toBe(2);
    expect(phone.records.get(id)?.content.data.lifeQuestAtMs).toBe(Date.parse('2026-12-08T12:15:00Z'));
    await cancelMedicationSnooze('owner-a',pm);
    expect([...phone.records.keys()]).toEqual([other]);
    phone.permissions.mockResolvedValue({granted:false});
    await expect(scheduleMedicationSnooze('owner-a',pm,now)).resolves.toBe('permission');
    expect([...phone.records.keys()]).toEqual([other]);
    await expect(scheduleMedicationSnooze('owner-a',{...pm,scheduledTime:'25:00'},now)).resolves.toBe('error');
  });

  it('reconciles snoozes on pause, date rollover, missing record, and final acknowledgement',async()=>{
    const afterBoth=new Date('2026-12-08T16:05:00Z');
    vi.setSystemTime(afterBoth);
    const am={reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'09:00'};
    const pm={...am,scheduledTime:'21:00'};
    const store={...medication,reminders:[{...medication.reminders[0],times:['09:00','21:00']}],
      records:[{id:'am',...am,outcome:'snoozed' as const,recordedAt:afterBoth.toISOString(),correctionOf:null},
        {id:'pm',...pm,outcome:'snoozed' as const,recordedAt:afterBoth.toISOString(),correctionOf:null}]};
    await scheduleMedicationSnooze('owner-a',am,afterBoth);await scheduleMedicationSnooze('owner-a',pm,afterBoth);
    // An unchanged legacy snooze with the matching saved outcome remains scheduled, but cannot be verified as owner-bound.
    delete phone.records.get('lq-med-snooze:iron:2026-12-08:0900')!.content.data.owner;
    await syncMedicationReminders('owner-a',store,'Asia/Karachi',afterBoth);
    expect([...phone.records.keys()].filter(id=>id.startsWith('lq-med-snooze:'))).toHaveLength(2);
    const final={...store,records:[...store.records,{id:'final',...am,outcome:'not_sure' as const,recordedAt:afterBoth.toISOString(),correctionOf:'am'}]};
    await syncMedicationReminders('owner-a',final,'Asia/Karachi',afterBoth);
    expect([...phone.records.keys()].filter(id=>id.startsWith('lq-med-snooze:'))).toEqual(['lq-med-snooze:iron:2026-12-08:2100']);
    await syncMedicationReminders('owner-a',{...final,reminders:[{...store.reminders[0],active:false}]},'Asia/Karachi',afterBoth);
    expect(phone.records.size).toBe(0);
    await scheduleMedicationSnooze('owner-a',pm,afterBoth);
    await syncMedicationReminders('owner-a',store,'Asia/Karachi',new Date('2026-12-08T19:01:00Z'));
    expect([...phone.records.keys()].filter(id=>id.startsWith('lq-med-snooze:'))).toEqual([]);
  });

  it('does not move existing pinned alerts after a profile timezone change',async()=>{
    const pinned={...medication,reminders:[{...medication.reminders[0],timeZone:'Asia/Karachi'}]};
    await syncMedicationReminders('owner-a',pinned,'Asia/Karachi',now);
    await syncMedicationReminders('owner-a',pinned,'America/Los_Angeles',now);
    expect(phone.schedule).toHaveBeenCalledTimes(14);
    expect(phone.cancel).not.toHaveBeenCalled();
    const future={reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'};
    await scheduleMedicationSnooze('owner-a',future,now);
    const impossible={...pinned,records:[{id:'future',...future,outcome:'snoozed' as const,recordedAt:now.toISOString(),correctionOf:null}]};
    await syncMedicationReminders('owner-a',impossible,'America/Los_Angeles',now);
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

  it('keeps an exact owned tray target, rejects contradictory or misidentified payloads',()=>{
    const data={kind:'medication-reminder',owner:'owner-a',reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'};
    const response=(identifier:string,content:object)=>({actionIdentifier:'qa',notification:{date:1,request:{identifier,content}}});
    const id='lq-med:iron:2026-12-08:2100';
    expect(medicationNotificationResponseData(response(id,{data:{},dataString:JSON.stringify(data)}))?.target).toEqual({owner:'owner-a',reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'});
    expect(medicationNotificationResponseData(response(id,{data,dataString:JSON.stringify({...data,owner:'owner-b'})}))).toBeNull();
    expect(medicationNotificationResponseData(response('lq-med:other:2026-12-08:2100',{data}))).toBeNull();
    expect(medicationNotificationResponseData(response(id,{data:{...data,owner:'bad owner'},dataString:JSON.stringify(data)}))).toBeNull();
  });
  it('clears medication schedules and snoozes without touching task or study alerts',async()=>{
    await syncMedicationReminders('owner-a',medication,'Asia/Karachi',now);
    await scheduleMedicationSnooze('owner-a',{reminderId:'iron',scheduledDate:'2026-12-08',scheduledTime:'21:00'},now);
    phone.records.set('study_keep',{identifier:'study_keep',content:{title:'',body:'',data:{kind:'study-reminder'}}});
    await clearMedicationReminders();
    expect([...phone.records.keys()]).toEqual(['study_keep']);
  });
});

it('cleans future and visible notifications on deletion only while no newer account owns the queues',async()=>{
  await syncAllTaskReminders([task],state,now);
  await syncStudyReminders([{id:'lq-study:old',at:new Date(now.getTime()+600000)}]);
  await scheduleMedicationSnooze('owner-a',{reminderId:'fictional',scheduledDate:'2026-12-08',scheduledTime:'21:00'},now);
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

it('pauses and resumes each device category without touching the other alarms or medication snooze',async()=>{
 const card:ProjectCard={id:'exam',title:'Private exam',kind:'exam',dueDate:'2026-12-10',nextStep:'',progress:[],studyPlan:{targetMinutes:25,sessions:[{id:'session',day:'2026-12-09',minutes:25,topic:'private topic',complete:false,plannedTime:'20:00',reminderTime:'20:00'}]}};
 const row={id:'water',kind:'hydration' as const,title:'Private hydration note',day:'2026-12-08',time:'17:15',minutes:5,reminderEnabled:true};
 const owners='owner-a',snapshot={owner:owners,cards:[card],sourceReady:true,calendarReady:true,enabled:true,timeZone:'Asia/Karachi',verify:vi.fn(async()=>true)};
 const care=(chosen:boolean)=>syncProtectedReminders(computeProtectedReminderPlan([row],owners,now,{enabled:deviceAlertEnabled({task:true,study:true,care:chosen,prayer:false},'care',true),timeZone:'Asia/Karachi'}).items);
 await scheduleMedicationSnooze('owner-a',{reminderId:'fictional',scheduledDate:'2026-12-08',scheduledTime:'21:00'},now);
 await syncTaskPhoneAlertCategory([task],state,true,now);await reconcileCheckedStudyAlerts(snapshot,now,()=>true);await care(true);
 const before=[...phone.records.keys()].sort();
 const study=before.find(k=>k.startsWith('lq-study:'))!,protectedId=before.find(k=>k.startsWith('lq-protected:'))!;
 expect(before).toHaveLength(4);expect(study).toBeTruthy();expect(protectedId).toBeTruthy();
 await syncTaskPhoneAlertCategory([task],state,null,now);expect([...phone.records.keys()].sort()).toEqual(before);
 await syncTaskPhoneAlertCategory([task],state,false,now);expect([...phone.records.keys()].sort()).toEqual(before.filter(k=>k!==id));
 // Resume relies on global X still being on and current canonical time.
 await syncTaskPhoneAlertCategory([task],{...state,nags_enabled:false},true,now);expect(phone.records.has(id)).toBe(false);
 await syncTaskPhoneAlertCategory([task],state,true,now);expect([...phone.records.keys()].sort()).toEqual(before);
 const paused=await reconcileCheckedStudyAlerts({...snapshot,categoryEnabled:false},now,()=>true);
 expect(paused?.text).toContain('paused on this device');expect([...phone.records.keys()].sort()).toEqual(before.filter(k=>k!==study));
 await reconcileCheckedStudyAlerts({...snapshot,categoryEnabled:true},now,()=>true);expect([...phone.records.keys()].sort()).toEqual(before);
 await care(false);expect([...phone.records.keys()].sort()).toEqual(before.filter(k=>k!==protectedId));
 await care(true);expect([...phone.records.keys()].sort()).toEqual(before);
 // Explicit settings pause awaits physical queue reconciliation. A failed
 // cancellation keeps the other alarms and reports that reconciliation failed.
 phone.cancel.mockRejectedValueOnce(Error('Fictional OS refused cancellation'));
 expect(await confirmPausedPhoneCategories(['task'],()=>true)).toBe(false);
 expect([...phone.records.keys()].sort()).toEqual(before);
 expect(await confirmPausedPhoneCategories(['task'],()=>true)).toBe(true);
 expect([...phone.records.keys()].sort()).toEqual(before.filter(k=>k!==id));
 expect(await confirmPausedPhoneCategories(['study','care'],()=>true)).toBe(true);
 expect([...phone.records.keys()]).toEqual(before.filter(k=>k.startsWith('lq-med-snooze:')));
 expect(phone.request).not.toHaveBeenCalled();expect(phone.dismiss).not.toHaveBeenCalled();
});


it('rechecks saved paused categories against the actual OS queue and refuses a false cancellation receipt',async()=>{
 const preferences={task:false,study:true,care:false,prayer:false};
 const unchanged=['lq-study:keep','lq-med:keep','lq-med-snooze:keep','external:keep'];
 for(const identifier of [id,'lq-protected:stale','lq-prayer:stale',...unchanged])phone.records.set(identifier,{identifier,content:{title:'QA',body:'Fictional',data:{}}});
 // The task cancellation resolves, but the OS still returns that identifier.
 phone.cancel.mockImplementation(async identifier=>{if(identifier!==id)phone.records.delete(identifier);});
 expect(await verifySavedPausedPhoneCategories(preferences,()=>true)).toBe(false);
 expect(phone.records.has(id)).toBe(true);
 expect([...phone.records.keys()].sort()).toEqual([id,...unchanged].sort());
 phone.cancel.mockImplementation(async identifier=>{phone.records.delete(identifier);});
 expect(await verifySavedPausedPhoneCategories(preferences,()=>true)).toBe(true);
 expect([...phone.records.keys()].sort()).toEqual(unchanged.sort());
 expect(phone.request).not.toHaveBeenCalled();expect(phone.dismiss).not.toHaveBeenCalled();expect(phone.schedule).not.toHaveBeenCalled();
 const before=phone.cancel.mock.calls.length;
 expect(await verifySavedPausedPhoneCategories(preferences,()=>false)).toBe(false);
 expect(phone.cancel.mock.calls.length).toBe(before);
 // A readback failure cannot be mistaken for successful removal.
 let reads=0;phone.read.mockImplementation(async()=>{if(++reads>3)throw Error('OS readback unavailable');return [...phone.records.values()];});
 expect(await verifySavedPausedPhoneCategories(preferences,()=>true)).toBe(false);
 expect([...phone.records.keys()].sort()).toEqual(unchanged.sort());
 phone.platform.OS='web';phone.read.mockClear();
 expect(await verifySavedPausedPhoneCategories(preferences,()=>true)).toBe(true);
 expect(phone.read).not.toHaveBeenCalled();
});

describe('owner-bound task and study tray navigation adapter',()=>{
 const owner='tray-fixture-owner';
 const at=new Date(now.getTime()+60000),day='2026-12-08';
 const dated={...task,occurrence_id:'tray-occurrence',occurrence_date:day,scheduled_at:at};
 const owned={...state,user_id:owner,timezone:'UTC'};
 const occurrenceId='task_occurrence:tray-occurrence_beat1';
 const response=(identifier:string,data:unknown)=>({actionIdentifier:'expo.modules.notifications.actions.DEFAULT',notification:{date:at.getTime(),request:{identifier,content:{data}}}});
 it('replaces a legacy alarm even with identical body and time, then retains exact target without duplicates',async()=>{
  await syncAllTaskReminders([dated],{...owned,user_id:undefined});
  expect(phone.records.get(occurrenceId)?.content.data).not.toHaveProperty('owner');
  await syncAllTaskReminders([dated],owned);
  expect(phone.cancel).toHaveBeenCalledExactlyOnceWith(occurrenceId);
  expect(phone.records.get(occurrenceId)?.content.data).toMatchObject({kind:'task-reminder',owner,occurrenceId:'tray-occurrence',day,zone:'UTC',startsAt:at.getTime(),atMs:at.getTime(),beat:1});
  await syncAllTaskReminders([dated],owned);
  expect(phone.schedule).toHaveBeenCalledTimes(2);
 });
 it('deduplicates a foreground or cold task tap, refuses foreign owner and never schedules or completes from the tap',async()=>{
  await syncAllTaskReminders([dated],owned);
  const req=phone.records.get(occurrenceId)!;
  vi.setSystemTime(at);
  const raw=response(occurrenceId,req.content.data),open=vi.fn();
  phone.lastResponse.mockResolvedValue(raw);
  const stop=listenForPlannerReminderOpens(owner,open);
  await vi.waitFor(()=>expect(open).toHaveBeenCalledTimes(1));
  const receive=phone.listen.mock.calls.at(-1)?.[0];
  receive(raw);receive(response(occurrenceId,{...req.content.data,owner:'other'}));
  expect(open).toHaveBeenCalledTimes(1);
  expect(open.mock.calls[0][0]).toMatchObject({kind:'task-reminder',owner,occurrenceId:'tray-occurrence'});
  stop();receive(raw);
  expect(phone.removeListener).toHaveBeenCalledTimes(1);expect(phone.removeAppListener).toHaveBeenCalledTimes(1);
  expect(phone.schedule).toHaveBeenCalledTimes(1);expect(phone.cancel).not.toHaveBeenCalled();
 });
 it('restores only fresh owner-matching background study response, never a generic legacy control',async()=>{
  const identifier='lq-study:'+JSON.stringify([owner,'exam','session',at.getTime()]);
  const open=vi.fn(),target={kind:'study-reminder',owner,cardId:'exam',sessionId:'session',atMs:at.getTime()};
  vi.setSystemTime(at);
  const raw=JSON.stringify({target,key:JSON.stringify([identifier,owner,at.getTime()]),openedAt:at.getTime()});
  phone.storageGet.mockImplementation(async key=>key===PLANNER_NOTIFICATION_OPEN_KEY?raw:null);
  const stop=listenForPlannerReminderOpens(owner,open);
  await vi.waitFor(()=>expect(open).toHaveBeenCalledExactlyOnceWith(target));
  expect(phone.storageRemove).toHaveBeenCalledWith(PLANNER_NOTIFICATION_OPEN_KEY);
  const receive=phone.listen.mock.calls.at(-1)?.[0];
  receive(response(identifier,{kind:'study-reminder'}));receive(response('lq-study:legacy',{kind:'study-reminder'}));
  expect(open).toHaveBeenCalledTimes(1);
  expect(phone.schedule).not.toHaveBeenCalled();stop();
 });
});

it('independently reconciles exact prayer starts without permission prompts or touching other categories',async()=>{
 const at=new Date('2026-12-08T13:00:00Z'),target={owner:'owner-a',occurrenceId:'prayer-one',day:'2026-12-08',zone:'UTC',prayer:'asr' as const,atMs:+at};
 const item={target,at,id:prayerReminderIdentifier(target)};
 await initNotifications();
 expect(await phone.handler.mock.calls[0][0].handleNotification({request:{content:{data:{kind:'prayer-reminder'}}}})).toMatchObject({shouldShowAlert:true,shouldPlaySound:true});
 await syncAllTaskReminders([task],state);phone.cancel.mockClear();phone.schedule.mockClear();
 await syncPrayerReminders([item]);expect(phone.schedule).toHaveBeenCalledTimes(1);
 const req=phone.schedule.mock.calls[0][0];expect(req.content).toMatchObject({title:'LifeQuest',body:'A verified prayer window is starting.',data:{kind:'prayer-reminder',...target}});
 expect(req.trigger).toMatchObject({date:at,channelId:'task-reminders'});
 // Expo returns the native DateTrigger shape rather than the scheduling input.
 phone.records.set(item.id,{...req,trigger:{type:'date',repeats:false,value:+at,channelId:'task-reminders'}});
 await syncPrayerReminders([item]);expect(phone.schedule).toHaveBeenCalledTimes(1);
 expect((await readAndroidPhoneQueue('owner-a'))?.items).toContainEqual({category:'prayer',kind:'prayer',atMs:+at});
 const nativeRecord=phone.records.get(item.id)!;phone.read.mockResolvedValueOnce([nativeRecord,nativeRecord,nativeRecord]);
 await syncPrayerReminders([item]);expect(phone.cancel).toHaveBeenCalledTimes(1);expect(phone.schedule).toHaveBeenCalledTimes(2);
 phone.records.set(item.id,{...req,trigger:{type:'date',repeats:false,value:+at+60000,channelId:'task-reminders'}});
 await syncPrayerReminders([item]);expect(phone.cancel).toHaveBeenCalledWith(item.id);expect(phone.schedule).toHaveBeenCalledTimes(3);
 expect(await confirmPausedPhoneCategories(['prayer'],()=>true)).toBe(true);expect(phone.records.has(item.id)).toBe(false);expect(phone.records.has(id)).toBe(true);
 expect(phone.request).not.toHaveBeenCalled();
 phone.permissions.mockResolvedValue({granted:false});expect(await syncPrayerReminders([item])).toBe('permission');expect(phone.records.has(item.id)).toBe(false);
 phone.permissions.mockResolvedValue({granted:true});let current=true;phone.schedule.mockImplementationOnce(async req=>{phone.records.set(req.identifier,req);current=false;return req.identifier;});
 await syncPrayerReminders([item],()=>current);expect(phone.records.has(item.id)).toBe(false);
 phone.platform.OS='web';phone.read.mockClear();await syncPrayerReminders([item]);expect(phone.read).not.toHaveBeenCalled();
});

it('combines current and reviewed tomorrow prayer requests and removes only advance alarms',async()=>{
 const at=new Date('2026-12-08T13:00:00Z'),next=new Date('2026-12-09T05:00:00Z');
 const target={owner:'owner-a',occurrenceId:'canonical-one',day:'2026-12-08',zone:'UTC',prayer:'asr' as const,atMs:+at};
 const future={owner:'owner-a',occurrenceId:'reviewed-fajr',day:'2026-12-09',zone:'UTC',prayer:'fajr' as const,atMs:+next};
 const todayItem={target,at,id:prayerReminderIdentifier(target)},advanceItem={target:future,at:next,id:prayerReminderIdentifier(future)};
 await syncPrayerReminders([todayItem,advanceItem]);expect(phone.schedule).toHaveBeenCalledTimes(2);
 for(const item of [todayItem,advanceItem]){
  const req=phone.records.get(item.id)!;
  const nativeRecord={...req,trigger:{type:'date',repeats:false,value:+item.at,channelId:'task-reminders'}};phone.records.set(item.id,nativeRecord);
 }
 const read=await readAndroidPhoneQueue('owner-a');expect(read?.items).toEqual([{category:'prayer',kind:'prayer',atMs:+at},{category:'prayer',kind:'prayer',atMs:+next}]);
 await syncPrayerReminders([todayItem]);expect(phone.cancel).toHaveBeenCalledExactlyOnceWith(advanceItem.id);expect(phone.records.has(todayItem.id)).toBe(true);expect(phone.records.has(advanceItem.id)).toBe(false);expect(phone.schedule).toHaveBeenCalledTimes(2);
 await confirmPausedPhoneCategories(['prayer'],()=>true);expect(phone.records.has(todayItem.id)).toBe(false);
 expect(phone.request).not.toHaveBeenCalled();
});
