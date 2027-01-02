import {readAlarmTiming,type AlarmTiming} from '../../modules/reminder-access';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  computeAllNotificationSchedules,inspectMedicationPhoneQueue,validMedicationAlertOwner,medicationAlertIdentifier,type MedicationPhoneQueueSnapshot,parsePrayerReminderTarget,prayerReminderIdentifier,type PrayerReminderItem,deviceAlertCategories,type DeviceAlertCategory,type DeviceAlertPreferences,inspectAndroidPhoneQueue,type AndroidPhoneQueueSnapshot,
  parseTaskReminderTarget,parsePlannerReminderTarget,plannerReminderResponse,plannerReminderFresh,type PlannerReminderTarget,
  computeMedicationNotificationSchedules,
  diffMedicationNotificationSchedules,
  diffStudyReminders, studyCompanionCopy, type StudyReminderItem, diffProtectedReminders, type ProtectedReminderItem, parseProtectedReminderTarget, type ProtectedReminderTarget,
  diffNotificationSchedules,
  resolveMedicationTargetAt,latestMedicationOutcome,
  type MedicationSlotTarget,
  type MedicationNotificationItem,
  type MedicationStore,
  ScheduledNotificationItem,
  TaskContext,
  UserState
} from '@foundation/core';
import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';

const CHANNEL_ID = 'task-reminders';
const MEDICATION_CHANNEL_ID = 'medication-reminders';

let isForeground = true;

export function setAppForeground(foreground: boolean) {
  isForeground = foreground;
}

export function isAppForeground(): boolean {
  return isForeground;
}

/**
 * Configure foreground presentation handling and Android notification channels.
 * When the app is in the foreground, alert banners are suppressed so that X's
 * message bubble speaks instead (G11).
 */
export async function initNotifications() {
  if (Platform.OS === 'web') return;

  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const kind=notification.request.content.data?.kind;
      const visible = !isForeground || kind === 'study-reminder' || kind === 'medication-reminder' || kind === 'medication-snooze' || kind === 'protected-reminder' || kind === 'prayer-reminder';
      return {shouldShowAlert: visible, shouldPlaySound: visible, shouldSetBadge: false,
        shouldShowBanner: visible, shouldShowList: visible};
    },
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Task Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
      enableVibrate: true,
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync(MEDICATION_CHANNEL_ID, {
      name: 'Medication reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#D69A61',
      enableVibrate: true,
      sound: 'default',
    });
  }
}

/**
 * Requests notification permissions from the user.
 * Supports Android 13+ (POST_NOTIFICATIONS) runtime permission prompt.
 */
export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  await initNotifications();
  const existing = await Notifications.getPermissionsAsync();
  if (hasNotificationPermission(existing)) return true;
  if (!existing.canAskAgain||(Platform.OS==='android'&&existing.granted&&existing.status==='denied')) return false;

  const result = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });

  return hasNotificationPermission(result);
}

let notificationStartup: Promise<boolean> | undefined;
export function prepareTaskNotificationAccess() {
  return notificationStartup ??= requestNotificationPermissions().catch(() => false);
}

function hasNotificationPermission(status: Notifications.NotificationPermissionsStatus) {
  // Runtime permission can remain granted while the Android notification
  // manager reports DENIED (app-level notifications disabled).
  if(Platform.OS==='android'&&status.status==='denied')return false;
  return status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

export type PhoneAlertChannel='available'|'blocked'|'unknown';
export type PhoneAlertAvailability=
  | {kind:'browser'|'unknown'}
  | {kind:'permission-needed'|'permission-blocked'}
  | {kind:'limited-ios'}
  | {kind:'allowed';task:PhoneAlertChannel|null;medication:PhoneAlertChannel|null;timing:AlarmTiming|null};

/** Read the OS, not the saved X switch. Never initialize channels, prompt,
 * inspect private queued payloads, schedule, cancel, or write account data.
 * A channel enabled at this instant does not prove delivery or a future alarm. */
export async function readPhoneAlertAvailability():Promise<PhoneAlertAvailability>{
  if(Platform.OS==='web')return {kind:'browser'};
  try{
    const permission=await Notifications.getPermissionsAsync();
    // Android reports a denied manager status if system notifications are
    // disabled even when the runtime permission itself is still granted.
    if(Platform.OS==='android'&&permission.granted&&permission.status==='denied')return {kind:'permission-blocked'};
    if(!hasNotificationPermission(permission)){
      return {kind:permission.canAskAgain?'permission-needed':'permission-blocked'};
    }
    if(Platform.OS==='ios'&&(permission.ios?.status===Notifications.IosAuthorizationStatus.PROVISIONAL||permission.ios?.allowsAlert===false)){
      return {kind:'limited-ios'};
    }
    if(Platform.OS!=='android')return {kind:'allowed',task:null,medication:null,timing:null};
    const readChannel=async(id:string):Promise<PhoneAlertChannel>=>{
      try{
        const channel=await Notifications.getNotificationChannelAsync(id);
        if(!channel)return 'unknown';
        if(channel.importance===Notifications.AndroidImportance.NONE)return 'blocked';
        return channel.importance>=Notifications.AndroidImportance.MIN?'available':'unknown';
      }catch{return 'unknown';}
    };
    const [task,medication,timing]=await Promise.all([readChannel(CHANNEL_ID),readChannel(MEDICATION_CHANNEL_ID),readAlarmTiming()]);
    return {kind:'allowed',task,medication,timing};
  }catch{return {kind:'unknown'};}
}

/** Inspect only current-account pending Android Expo DateTrigger requests.
 * Never request permission, read the tray, cancel, schedule, or expose names.
 * Browser/iOS cannot verify the same native trigger shape. */
export async function readAndroidPhoneQueue(owner:string,isCurrent:()=>boolean=()=>true):Promise<AndroidPhoneQueueSnapshot|null>{
  if(Platform.OS!=='android'||!isCurrent())return null;
  try{
    const requests=await Notifications.getAllScheduledNotificationsAsync();
    if(!isCurrent())return null;
    return inspectAndroidPhoneQueue(requests,owner,new Date());
  }catch{return null;}
}

/** Explicit private queue read, separate from general planner alerts. */
export async function readMedicationPhoneQueue(owner:string,store:MedicationStore,zone:string,isCurrent:()=>boolean):Promise<MedicationPhoneQueueSnapshot|null>{
  if(Platform.OS!=='android'||!isCurrent())return null;
  try{const requests=await Notifications.getAllScheduledNotificationsAsync();return isCurrent()?inspectMedicationPhoneQueue(requests,owner,store,zone,new Date()):null;}catch{return null;}
}

let studySync = Promise.resolve();
export function syncStudyReminders(
  items: StudyReminderItem[], isCurrent: () => boolean = () => true,
): Promise<'ok' | 'permission' | 'error'> {
  if (Platform.OS === 'web') return Promise.resolve('ok');
  const run = studySync.then(async () => {
    if (!isCurrent()) return 'ok' as const;
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    if (items.length) await notificationStartup;
    const permitted = !items.length || hasNotificationPermission(await Notifications.getPermissionsAsync());
    if (!isCurrent()) return 'ok' as const;
    const {cancel, schedule} = diffStudyReminders(
      existing.map(request => request.identifier), permitted ? items : [],
    );
    for (const id of cancel) {
      if (!isCurrent()) return 'ok' as const;
      await Notifications.cancelScheduledNotificationAsync(id);
    }
    for (const item of schedule) {
      if (!isCurrent()) return 'ok' as const;
      if (item.at <= new Date()) continue;
      await scheduleLocalDateNotification(item.id, item.at, {
        ...studyCompanionCopy(item.companion), data: {kind: 'study-reminder'},
      });
      // An OS callback may finish after the user moved the study session or
      // left this account. Don't keep a reminder written by an obsolete plan.
      if (!isCurrent()) {
        await Notifications.cancelScheduledNotificationAsync(item.id);
        return 'ok' as const;
      }
    }
    return permitted ? 'ok' as const : 'permission' as const;
  }).catch(() => 'error' as const);
  studySync = run.then(() => {});
  return run;
}

function scheduleLocalDateNotification(id: string, date: Date, content: Notifications.NotificationContentInput,
  channelId=CHANNEL_ID) {
  return Notifications.scheduleNotificationAsync({
    identifier: id, content, trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId,
    },
  });
}

const taskReminderId = /^task_.+_beat[123]$/;
let taskSync: Promise<void> = Promise.resolve();

function queueTaskSync<T>(work: () => Promise<T>) {
  const result = taskSync.then(work);
  // Let later edits retry after a platform failure rather than poisoning the queue.
  taskSync = result.then(() => {}, () => {});
  return result;
}

export function cancelTaskReminders(taskId: string, occurrenceId?: string) {
  if (Platform.OS === 'web') return Promise.resolve();
  return queueTaskSync(async () => {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    // Remove legacy task-wide IDs during migration as well.
    const legacy = new Set([1, 2, 3].map(beat => `task_${taskId}_beat${beat}`));
    const selected = new Set(occurrenceId
      ? [1, 2, 3].map(beat => `task_occurrence:${occurrenceId}_beat${beat}`)
      : []);
    for (const {identifier, content} of scheduled) {
      if (legacy.has(identifier) || selected.has(identifier) ||
          (!occurrenceId && taskReminderId.test(identifier) && content.data?.taskId === taskId)) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      }
    }
  });
}

export function clearTaskReminders(isCurrent:()=>boolean=()=>true) {
  return reconcileTaskReminders([], isCurrent);
}

/** Apply one exact device category without ever modifying the account's X
 * preference, other categories, or a pending medication snooze. */
export function syncTaskPhoneAlertCategory(
 tasks:Array<TaskContext&{archived_at?:string|null}>,state:UserState,selection:boolean|null,
 now:Date=new Date(),isCurrent:()=>boolean=()=>true,
){
 if(selection===null)return Promise.resolve('ok' as const);
 return selection?syncAllTaskReminders(tasks,state,now,isCurrent):clearTaskReminders(isCurrent);
}

export function syncAllTaskReminders(
  tasks: Array<TaskContext & { archived_at?: string | null }>,
  userState: UserState,
  now: Date = new Date(),
  isCurrent: () => boolean = () => true,
) {
  return reconcileTaskReminders(computeAllNotificationSchedules(tasks, userState, now), isCurrent);
}

function reconcileTaskReminders(items: ScheduledNotificationItem[], isCurrent: () => boolean): Promise<'ok' | 'permission'> {
  if (Platform.OS === 'web') return Promise.resolve('ok');
  return queueTaskSync(async () => {
    if (!isCurrent()) return 'ok';
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    if (items.length) await notificationStartup;
    const enabled = !items.length || hasNotificationPermission(await Notifications.getPermissionsAsync());
    if (!isCurrent()) return 'ok';
    const now = Date.now();
    const wanted=new Map(items.map(item=>[item.id,item]));
    const diff = diffNotificationSchedules(
      scheduled.filter(({identifier}) => taskReminderId.test(identifier)).map(({identifier, content}) => ({
        id: identifier,
        // Migrate legacy pending alarms to an exact owner-bound tap route.
        triggerMs: typeof content.data?.lifeQuestAtMs === 'number' && JSON.stringify(parseTaskReminderTarget(content.data))===JSON.stringify(parseTaskReminderTarget(wanted.get(identifier)?.data)) ? content.data.lifeQuestAtMs : null,
        title: content.title,
        body: content.body,
      })),
      enabled ? items.filter(item => item.triggerTime.getTime() > now) : [],
    );
    for (const id of diff.toCancel) {
      if (!isCurrent()) return 'ok';
      await Notifications.cancelScheduledNotificationAsync(id);
    }
    for (const item of diff.toSchedule) {
      if (!isCurrent()) return 'ok';
      if (item.triggerTime.getTime() <= Date.now()) continue;
      await scheduleLocalDateNotification(item.id, item.triggerTime, {
        title: item.title, body: item.body,
        data: {...item.data, lifeQuestAtMs: item.triggerTime.getTime()},
      });
      if (!isCurrent()) {
        await Notifications.cancelScheduledNotificationAsync(item.id);
        return 'ok';
      }
    }
    return enabled ? 'ok' : 'permission';
  });
}


const isMedicationSchedule=(request:{identifier:string;content:{data?:Record<string,unknown>}})=>
  request.identifier.startsWith('lq-med:')&&request.content.data?.kind==='medication-reminder';
let medicationSync:Promise<void>=Promise.resolve();

function queueMedicationSync<T>(work:()=>Promise<T>){
  const result=medicationSync.then(work);
  medicationSync=result.then(()=>{},()=>{});
  return result;
}

export function syncMedicationReminders(owner:string,store:MedicationStore,timeZone:string,now:Date=new Date(),
  isCurrent:()=>boolean=()=>true):Promise<'ok'|'permission'|'error'>{
  if(!validMedicationAlertOwner(owner))return Promise.resolve('error');
  if(Platform.OS==='web')return Promise.resolve('ok');
  return queueMedicationSync(async()=>{
    if(!isCurrent())return 'ok' as const;
    const desired=computeMedicationNotificationSchedules(store,timeZone,now);
    const scheduled=await Notifications.getAllScheduledNotificationsAsync();
    if(desired.length)await notificationStartup;
    const permitted=!desired.length||hasNotificationPermission(await Notifications.getPermissionsAsync());
    if(!isCurrent())return 'ok' as const;
    // Reconcile snoozes as well as regular alerts. A paused, removed,
    // expired, acknowledged or malformed slot must not keep alerting.
    for(const request of scheduled){
      if(!isMedicationSnooze(request))continue;
      const target=medicationNotificationTarget(request.content.data);
      const slot=target?resolveMedicationTargetAt(store,target,now,timeZone):null;
      const latest=target?latestMedicationOutcome(store,target.reminderId,target.scheduledDate,target.scheduledTime):null;
      if(!slot?.canSnooze||latest?.outcome!=='snoozed'||target?.owner!==undefined&&target.owner!==owner){
        if(!isCurrent())return 'ok' as const;
        await Notifications.cancelScheduledNotificationAsync(request.identifier);
      }
    }
    const current=scheduled.filter(isMedicationSchedule).map(request=>({
      id:request.identifier,
      // Keep a legacy ownerless request at its unchanged instant rather
      // than dropping a valid alarm merely to add a new metadata field. It
      // becomes verifiable only on a normal newly scheduled request.
      triggerMs:(request.content.data?.owner===undefined||request.content.data.owner===owner)&&typeof request.content.data?.lifeQuestAtMs==='number'?request.content.data.lifeQuestAtMs:null,
    }));
    const diff=diffMedicationNotificationSchedules(current,permitted?desired:[]);
    for(const id of diff.toCancel){
      if(!isCurrent())return 'ok' as const;
      await Notifications.cancelScheduledNotificationAsync(id);
    }
    for(const item of diff.toSchedule){
      if(!isCurrent())return 'ok' as const;
      await scheduleMedicationSlot(owner,item);
      if(!isCurrent()){
        await Notifications.cancelScheduledNotificationAsync(item.id);
        return 'ok' as const;
      }
    }
    return permitted?'ok' as const:'permission' as const;
  }).catch(()=>'error' as const);
}

function scheduleMedicationSlot(owner:string,item:MedicationNotificationItem){
  return scheduleLocalDateNotification(item.id,item.triggerTime,{
    title:'LifeQuest medication reminder',
    body:'Check your saved medication instructions.',
    data:{kind:'medication-reminder',owner,reminderId:item.reminderId,scheduledDate:item.scheduledDate,
      scheduledTime:item.scheduledTime,lifeQuestAtMs:item.triggerTime.getTime()},
  },MEDICATION_CHANNEL_ID);
}

export function clearMedicationReminders(isCurrent:()=>boolean=()=>true){
  if(Platform.OS==='web')return Promise.resolve();
  return queueMedicationSync(async()=>{
    if(!isCurrent())return;
    const scheduled=await Notifications.getAllScheduledNotificationsAsync();
    for(const request of scheduled){
      if(!isCurrent())return;
      if(isMedicationSchedule(request)||isMedicationSnooze(request))
        await Notifications.cancelScheduledNotificationAsync(request.identifier);
    }
  });
}

export type MedicationNotificationTarget={reminderId:string;scheduledDate:string;scheduledTime:string;owner?:string};

const isNotificationDate=(value:string)=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const [year,month,day]=value.split('-').map(Number),date=new Date(Date.UTC(year,month-1,day));
  return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;
};

export function medicationNotificationTarget(data:unknown):MedicationNotificationTarget|null{
  if(!data||typeof data!=='object')return null;
  const value=data as Record<string,unknown>;
  if(value.kind!=='medication-reminder'&&value.kind!=='medication-snooze')return null;
  if(value.owner!==undefined&&!validMedicationAlertOwner(value.owner))return null;
  if(typeof value.reminderId!=='string'||!value.reminderId||
    typeof value.scheduledDate!=='string'||!isNotificationDate(value.scheduledDate)||
    typeof value.scheduledTime!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value.scheduledTime))return null;
  return {reminderId:value.reminderId,scheduledDate:value.scheduledDate,scheduledTime:value.scheduledTime,...(value.owner!==undefined?{owner:value.owner as string}:{})};
}

export const MEDICATION_NOTIFICATION_OPEN_KEY='@lifequest/medication-notification-open/v1';

export function medicationNotificationResponseData(data:unknown):
  {target:MedicationNotificationTarget;key:string}|null{
  if(!data||typeof data!=='object')return null;
  const response=data as Record<string,unknown>;
  if(typeof response.actionIdentifier!=='string'||!response.notification||
    typeof response.notification!=='object')return null;
  const notification=response.notification as Record<string,unknown>;
  if(!notification.request||typeof notification.request!=='object')return null;
  const request=notification.request as Record<string,unknown>;
  if(!request.content||typeof request.content!=='object')return null;
  const content=request.content as Record<string,unknown>;
  // Android can expose an empty data object alongside the native serialized
  // local payload. Prefer validated foreground data, not a merely present object.
  const invalidOwner=(raw:unknown)=>!!raw&&typeof raw==='object'&&'owner'in raw&&(raw as Record<string,unknown>).owner!==undefined&&!validMedicationAlertOwner((raw as Record<string,unknown>).owner);
  if(invalidOwner(content.data))return null;
  let target=medicationNotificationTarget(content.data);
  if(typeof content.dataString==='string'){
    try{const parsed=JSON.parse(content.dataString);if(invalidOwner(parsed))return null;const other=medicationNotificationTarget(parsed);
      if(target&&other&&(JSON.stringify(target)!==JSON.stringify(other)))return null;
      target=target??other;
    }catch{if(!target)return null;}
  }
  if(!target||typeof request.identifier!=='string'||request.identifier!==medicationAlertIdentifier(target)&&request.identifier!==medicationAlertIdentifier(target,true))return null;
  const date=typeof notification.date==='number'||typeof notification.date==='string'?notification.date:'unknown';
  return {target,key:`${request.identifier}:${date}:${response.actionIdentifier}`};
}

async function consumeBackgroundMedicationOpen(){
  const raw=await AsyncStorage.getItem(MEDICATION_NOTIFICATION_OPEN_KEY);
  if(!raw)return null;
  await AsyncStorage.removeItem(MEDICATION_NOTIFICATION_OPEN_KEY);
  try{
    const value=JSON.parse(raw) as Record<string,unknown>;
    if(typeof value.key!=='string'||typeof value.openedAt!=='number'||
      value.openedAt>Date.now()+60_000||Date.now()-value.openedAt>10*60_000)return null;
    const target=value.target&&typeof value.target==='object'
      ?medicationNotificationTarget({...value.target as Record<string,unknown>,kind:'medication-reminder'}):null;
    return target?{target,key:value.key}:null;
  }catch{return null;}
}

const handledMedicationResponses=new Set<string>();
export function listenForMedicationNotificationOpens(onOpen:(target:MedicationNotificationTarget)=>void,onDiagnostic?:(event:string)=>void){
  if(Platform.OS==='web')return ()=>{};
  let active=true;
  const retryTimers=new Set<ReturnType<typeof setTimeout>>();
  const emit=(target:MedicationNotificationTarget,key:string)=>{
    if(!active||handledMedicationResponses.has(key))return;
    handledMedicationResponses.add(key);onOpen(target);
  };
  const deliver=(response:Notifications.NotificationResponse|null|undefined)=>{
    if(!active||!response)return;
    const parsed=medicationNotificationResponseData(response);
    if(!parsed){
      // Diagnostic callbacks are supplied only by the isolated fictional QA
      // harness. Record keys, never medication names, times or payload values.
      if(onDiagnostic){
        const content=response.notification?.request?.content;
        onDiagnostic('response not recognised; content keys: '+(content?Object.keys(content).sort().join(','):'none'));
      }
      return;
    }
    onDiagnostic?.('medication response recognised');
    emit(parsed.target,parsed.key);
    void Notifications.clearLastNotificationResponseAsync().catch(()=>{});
  };
  const readLast=()=>{void Notifications.getLastNotificationResponseAsync().then(deliver).catch(()=>{});};
  const readBackground=()=>{void consumeBackgroundMedicationOpen().then(parsed=>{
    if(parsed){onDiagnostic?.('medication background response recognised');emit(parsed.target,parsed.key);}
  }).catch(()=>{});};
  const retryRead=(delay:number)=>{
    const timer=setTimeout(()=>{retryTimers.delete(timer);readLast();readBackground();},delay);
    retryTimers.add(timer);
  };
  const subscription=Notifications.addNotificationResponseReceivedListener(deliver);
  // On Android the supported background action task preserves a tap even when
  // the release activity resumes before Expo's foreground response is ready.
  const appState=AppState.addEventListener('change',state=>{
    if(state==='active'){
      readLast();readBackground();
      retryRead(250);retryRead(1000);retryRead(3000);retryRead(5000);retryRead(10000);
    }
  });
  readLast();readBackground();
  return()=>{
    active=false;
    for(const timer of retryTimers)clearTimeout(timer);
    retryTimers.clear();subscription.remove();appState.remove();
  };
}

const isMedicationSnooze=(request:{identifier:string;content:{data?:Record<string,unknown>}})=>
  request.identifier.startsWith('lq-med-snooze:')&&request.content.data?.kind==='medication-snooze';
const medicationSnoozeId=(target:MedicationSlotTarget)=>
  'lq-med-snooze:'+encodeURIComponent(target.reminderId)+':'+target.scheduledDate+':'+target.scheduledTime.replace(':','');
const matchesMedicationSlot=(request:{identifier:string;content:{data?:Record<string,unknown>}},owner:string,target:MedicationSlotTarget)=>{
  if(!isMedicationSnooze(request))return false;
  const saved=medicationNotificationTarget(request.content.data);
  return !!saved&&(saved.owner===undefined||saved.owner===owner)&&saved.reminderId===target.reminderId&&saved.scheduledDate===target.scheduledDate&&saved.scheduledTime===target.scheduledTime;
};
async function cancelSlotSnoozes(owner:string,target:MedicationSlotTarget,isCurrent:()=>boolean){
  const scheduled=await Notifications.getAllScheduledNotificationsAsync();
  for(const request of scheduled){if(!isCurrent())return;if(matchesMedicationSlot(request,owner,target))
    await Notifications.cancelScheduledNotificationAsync(request.identifier);}
}
export function cancelMedicationSnooze(owner:string,target:MedicationSlotTarget,isCurrent:()=>boolean=()=>true){
  if(Platform.OS==='web')return Promise.resolve();
  return queueMedicationSync(()=>validMedicationAlertOwner(owner)&&isCurrent()?cancelSlotSnoozes(owner,target,isCurrent):Promise.resolve());
}

export function scheduleMedicationSnooze(owner:string,target:MedicationSlotTarget,now:Date=new Date(),minutes=10,isCurrent:()=>boolean=()=>true):
  Promise<'ok'|'permission'|'error'>{
  if(!validMedicationAlertOwner(owner)||!medicationNotificationTarget({kind:'medication-snooze',...target,owner})||
    !Number.isFinite(now.getTime())||!Number.isFinite(minutes)||minutes<=0)return Promise.resolve('error');
  if(Platform.OS==='web')return Promise.resolve('ok');
  return queueMedicationSync(async()=>{
    if(!isCurrent())return 'error' as const;
    await notificationStartup;
    if(!isCurrent())return 'error' as const;
    if(!hasNotificationPermission(await Notifications.getPermissionsAsync()))return 'permission' as const;
    if(!isCurrent())return 'error' as const;
    const id=medicationSnoozeId(target);
    await cancelSlotSnoozes(owner,target,isCurrent);
    if(!isCurrent())return 'error' as const;
    const date=new Date(now.getTime()+minutes*60_000);
    await scheduleLocalDateNotification(id,date,{
      title:'LifeQuest medication reminder',
      body:'Check your saved medication instructions.',
      data:{kind:'medication-snooze',...target,owner,lifeQuestAtMs:date.getTime()},
    },MEDICATION_CHANNEL_ID);
    if(!isCurrent()){await Notifications.cancelScheduledNotificationAsync(id);return 'error' as const;}
    return 'ok' as const;
  }).catch(()=>'error' as const);
}

/** Explicit mute waits for its own existing OS reconciliation queue. A failure
 * does not undo the saved preference or masquerade as successful delivery
 * control. No medication, visible tray content, or account records are touched. */
export async function confirmPausedPhoneCategories(categories:readonly DeviceAlertCategory[],isCurrent:()=>boolean){
 if(!isCurrent())return false;
 if(Platform.OS==='web'||!categories.length)return true;
 const exact=[...new Set(categories)];
 const outcomes=await Promise.allSettled(exact.map(category=>category==='task'?clearTaskReminders(isCurrent):category==='study'?syncStudyReminders([],isCurrent):category==='prayer'?syncPrayerReminders([],isCurrent):syncProtectedReminders([],isCurrent)));
 if(!isCurrent()||!outcomes.every(r=>r.status==='fulfilled'&&r.value==='ok'))return false;
 // A resolved OS cancellation request is not proof that its alarm is gone.
 // Read back the same known identifiers before offering a verified result.
 try{
  const ids=(await Notifications.getAllScheduledNotificationsAsync()).map(row=>row.identifier);
  if(!isCurrent())return false;
  return !exact.some(category=>category==='task'?ids.some(id=>taskReminderId.test(id)):category==='study'?diffStudyReminders(ids,[]).cancel.length>0:category==='prayer'?ids.some(id=>id.startsWith('lq-prayer:')):diffProtectedReminders(ids,[]).cancel.length>0);
 }catch{return false;}
}
export function verifySavedPausedPhoneCategories(preferences:DeviceAlertPreferences,isCurrent:()=>boolean){
 return confirmPausedPhoneCategories(deviceAlertCategories.filter(category=>!preferences[category]),isCurrent);
}

/** Clear queued and visible app notifications only when no new signed-in
 * account owns the device's current reminder queues. */
export async function clearDeletedAccountAlerts(isCurrent:()=>boolean){
 const results=await Promise.allSettled([clearTaskReminders(isCurrent),syncStudyReminders([],isCurrent),clearMedicationReminders(isCurrent),syncProtectedReminders([],isCurrent),syncPrayerReminders([],isCurrent)]);
 let ok=results.every(result=>result.status==='fulfilled'&&result.value!=='error'&&result.value!=='permission');
 if(Platform.OS!=='web'&&isCurrent()){
   try{await Notifications.dismissAllNotificationsAsync();if(isCurrent()){await AsyncStorage.removeItem(MEDICATION_NOTIFICATION_OPEN_KEY);await AsyncStorage.removeItem(PROTECTED_NOTIFICATION_OPEN_KEY);await AsyncStorage.removeItem(PLANNER_NOTIFICATION_OPEN_KEY);}}
   catch{ok=false;}
 }
 return ok;
}


/** Only Android is supported by this explicit prayer category. Permission
 * is read, never prompted. Reconcile only owned app prayer requests and use
 * the exact registry trigger, rather than trusting a matching identifier. */
let prayerSync:Promise<void>=Promise.resolve();
export function syncPrayerReminders(items:readonly PrayerReminderItem[],isCurrent:()=>boolean=()=>true):Promise<'ok'|'permission'|'error'>{
 if(Platform.OS!=='android')return Promise.resolve('ok');
 const run=prayerSync.then(async()=>{
  if(!isCurrent())return 'ok' as const;
  const existing=await Notifications.getAllScheduledNotificationsAsync();
  const permitted=!items.length||hasNotificationPermission(await Notifications.getPermissionsAsync());
  if(!isCurrent())return 'ok' as const;
  const desired=new Map((permitted?items:[]).filter(i=>i.at>new Date()).map(i=>[i.id,i]));
  const retained=new Set<string>(),counts=new Map<string,number>(),cancelled=new Set<string>();
  for(const entry of existing)if(entry.identifier.startsWith('lq-prayer:'))counts.set(entry.identifier,(counts.get(entry.identifier)??0)+1);
  for(const entry of existing){
   if(!entry.identifier.startsWith('lq-prayer:')||cancelled.has(entry.identifier))continue;
   if(!isCurrent())return 'ok' as const;
   const item=desired.get(entry.identifier);
   const trigger=entry.trigger as unknown as Record<string,unknown>|null;
   const content=entry.content as unknown as Record<string,unknown>;
   const direct=parsePrayerReminderTarget(content.data);
   let serialized:ReturnType<typeof parsePrayerReminderTarget>=null;
   if(typeof content.dataString==='string'&&content.dataString.length<=8192){
    try{serialized=parsePrayerReminderTarget(JSON.parse(content.dataString));}catch{/* not a verified payload */}
   }
   const data=direct??serialized,agrees=!direct||!serialized||prayerReminderIdentifier(direct)===prayerReminderIdentifier(serialized);
   if(item&&counts.get(entry.identifier)===1&&data&&agrees&&prayerReminderIdentifier(data)===item.id&&trigger?.type==='date'&&trigger.repeats===false&&
    trigger.channelId===CHANNEL_ID&&trigger.value===+item.at&&!retained.has(item.id)){retained.add(item.id);continue;}
   await Notifications.cancelScheduledNotificationAsync(entry.identifier);
   cancelled.add(entry.identifier);retained.delete(entry.identifier);
  }
  for(const item of desired.values()){
   if(!isCurrent())return 'ok' as const;
   if(retained.has(item.id)||item.at<=new Date())continue;
   await scheduleLocalDateNotification(item.id,item.at,{title:'LifeQuest',body:'A verified prayer window is starting.',data:{kind:'prayer-reminder',...item.target}});
   if(!isCurrent()){await Notifications.cancelScheduledNotificationAsync(item.id);return 'ok' as const;}
  }
  return permitted?'ok' as const:'permission' as const;
 }).catch(()=>'error' as const);
 prayerSync=run.then(()=>{});return run;
}

let protectedSync:Promise<void>=Promise.resolve();
export function syncProtectedReminders(items:readonly ProtectedReminderItem[],isCurrent:()=>boolean=()=>true):Promise<'ok'|'permission'|'error'|'queue-full'>{
 if(Platform.OS==='web')return Promise.resolve('ok');
 const run=protectedSync.then(async()=>{
  if(!isCurrent())return 'ok' as const;
  const existing=await Notifications.getAllScheduledNotificationsAsync();
  if(items.length)await notificationStartup;
  const permitted=!items.length||hasNotificationPermission(await Notifications.getPermissionsAsync());
  if(!isCurrent())return 'ok' as const;
  // On iOS keep space for existing task, study and medication requests.
  const remaining=Platform.OS==='ios'?Math.max(0,64-existing.filter(n=>!n.identifier.startsWith('lq-protected:')).length):items.length;
  const desired=permitted?items.slice(0,remaining):[];
  const diff=diffProtectedReminders(existing.map(n=>n.identifier),desired);
  for(const id of diff.cancel){if(!isCurrent())return 'ok' as const;await Notifications.cancelScheduledNotificationAsync(id);}
  for(const item of diff.schedule){
   if(!isCurrent())return 'ok' as const;
   if(item.at<=new Date())continue;
   await scheduleLocalDateNotification(item.id,item.at,{title:'LifeQuest',body:'A protected meal or water window is starting.',data:{kind:'protected-reminder',...item.target}});
   if(!isCurrent()){await Notifications.cancelScheduledNotificationAsync(item.id);return 'ok' as const;}
  }
  return !permitted?'permission' as const:remaining<items.length?'queue-full' as const:'ok' as const;
 }).catch(()=>'error' as const);
 protectedSync=run.then(()=>{});return run;
}
export const PROTECTED_NOTIFICATION_OPEN_KEY='@lifequest/protected-notification-open/v1';
export function protectedNotificationResponseData(raw:unknown):{target:ProtectedReminderTarget;key:string}|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as Record<string,unknown>,n=r.notification as Record<string,unknown>|undefined,request=n?.request as Record<string,unknown>|undefined,content=request?.content as Record<string,unknown>|undefined;
 if(typeof r.actionIdentifier!=='string'||typeof request?.identifier!=='string'||!content)return null;
 let target=parseProtectedReminderTarget(content.data);
 if(!target&&typeof content.dataString==='string'){try{target=parseProtectedReminderTarget(JSON.parse(content.dataString));}catch{return null;}}
 if(!target)return null;
 return {target,key:request.identifier+':'+String(n?.date??'unknown')+':'+r.actionIdentifier};
}
const handledProtectedResponses=new Set<string>();
export function listenForProtectedReminderOpens(owner:string,onOpen:(target:ProtectedReminderTarget)=>void){
 if(Platform.OS==='web')return ()=>{};
 let active=true;const timers=new Set<ReturnType<typeof setTimeout>>();
 const deliver=(parsed:{target:ProtectedReminderTarget;key:string}|null)=>{
  if(!active||!parsed||parsed.target.owner!==owner||handledProtectedResponses.has(parsed.key))return;
  handledProtectedResponses.add(parsed.key);onOpen(parsed.target);
 };
 const readResponse=(response:Notifications.NotificationResponse|null|undefined)=>{
  const parsed=protectedNotificationResponseData(response);
  if(!active||!parsed)return;
  if(parsed.target.owner!==owner){void Notifications.clearLastNotificationResponseAsync().catch(()=>{});return;}
  deliver(parsed);void Notifications.clearLastNotificationResponseAsync().catch(()=>{});
 };
 const read=()=>{
  void Notifications.getLastNotificationResponseAsync().then(readResponse).catch(()=>{});
  void AsyncStorage.getItem(PROTECTED_NOTIFICATION_OPEN_KEY).then(async raw=>{
   if(!active||!raw)return;
   const value=JSON.parse(raw);
   const target=parseProtectedReminderTarget({...value.target,kind:'protected-reminder'});
   if(!target||target.owner!==owner||typeof value.key!=='string'||typeof value.openedAt!=='number'||value.openedAt>Date.now()+60000||Date.now()-value.openedAt>10*60000){await AsyncStorage.removeItem(PROTECTED_NOTIFICATION_OPEN_KEY);return;}
   await AsyncStorage.removeItem(PROTECTED_NOTIFICATION_OPEN_KEY);deliver({target,key:value.key});
  }).catch(()=>{});
 };
 const sub=Notifications.addNotificationResponseReceivedListener(readResponse);
 const app=AppState.addEventListener('change',state=>{if(state==='active'){read();for(const delay of [250,1000,3000,5000]){const timer=setTimeout(()=>{timers.delete(timer);read();},delay);timers.add(timer);}}});
 read();return()=>{active=false;sub.remove();app.remove();for(const t of timers)clearTimeout(t);};
}


export const PLANNER_NOTIFICATION_OPEN_KEY='@lifequest/planner-notification-open/v1';
const handledPlannerResponses=new Set<string>();

/** Foreground, resumed, and cold Android actions share one exact owner and
 * occurrence identity. No task completion or timer starts from a tray tap. */
export function listenForPlannerReminderOpens(owner:string,onOpen:(target:PlannerReminderTarget)=>void){
 if(Platform.OS==='web')return ()=>{};
 let active=true;
 const timers=new Set<ReturnType<typeof setTimeout>>();
 const deliver=(parsed:{target:PlannerReminderTarget;key:string}|null)=>{
  if(!active||!parsed||!plannerReminderFresh(parsed.target,owner,new Date())||handledPlannerResponses.has(parsed.key))return;
  if(handledPlannerResponses.size>=128)handledPlannerResponses.delete(handledPlannerResponses.values().next().value!);
  handledPlannerResponses.add(parsed.key);onOpen(parsed.target);
 };
 const readResponse=(response:Notifications.NotificationResponse|null|undefined)=>{
  const parsed=plannerReminderResponse(response);
  if(!active||!parsed)return;
  deliver(parsed);
  void Notifications.clearLastNotificationResponseAsync().catch(()=>{});
 };
 const consume=async()=>{
  const raw=await AsyncStorage.getItem(PLANNER_NOTIFICATION_OPEN_KEY);
  if(!active||!raw)return;
  // Avoid deleting a newer action written while this callback was waiting.
  if(await AsyncStorage.getItem(PLANNER_NOTIFICATION_OPEN_KEY)!==raw||!active)return;
  await AsyncStorage.removeItem(PLANNER_NOTIFICATION_OPEN_KEY);
  const value=JSON.parse(raw) as {target?:unknown;key?:unknown;openedAt?:unknown};
  const target=parsePlannerReminderTarget(value.target);
  if(target&&typeof value.key==='string'&&typeof value.openedAt==='number'&&value.openedAt<=Date.now()+60000&&Date.now()-value.openedAt<=10*60000)deliver({target,key:value.key});
 };
 const read=()=>{void Notifications.getLastNotificationResponseAsync().then(readResponse).catch(()=>{});void consume().catch(()=>{});};
 const sub=Notifications.addNotificationResponseReceivedListener(readResponse);
 const app=AppState.addEventListener('change',state=>{if(state==='active'){read();for(const delay of [250,1000,3000,5000]){const timer=setTimeout(()=>{timers.delete(timer);read();},delay);timers.add(timer);}}});
 read();
 return()=>{active=false;sub.remove();app.remove();for(const timer of timers)clearTimeout(timer);};
}
