import {parseProgressionRules,validPlayerProgressState,type ProgressionRules} from '@foundation/core';
import {parseRoutineStopReceipt,type ReviewedRoutineStop,type RoutineStopOutcome} from '@foundation/core';
import {parseReviewedPromiseReceipt,type ReviewedPromiseRequest,type ReviewedPromiseReceipt} from '@foundation/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus, Platform } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';
import {
  buildBeatSchedule,
  validReviewedTaskCreation,parseReviewedTaskCreationReceipt,parseRoutineEditProjection,type RoutineEditProjection,type ReviewedTaskCreation,type ReviewedTaskCreationOutcome,
  canShowInAppNag,quietPauseAllowsRule,
  CALM_RETURN_RULE,CALM_RETURN_WINDOW_MS,parseCalmReturnSnapshot,calmReturnMatchesCooldown,type CalmReturnTarget,
  nagTargetStillRelevant,OVERDUE_RULE,
  requiresPassiveNagClaim,makePassiveNagClaim,parsePassiveNagClaimReceipt,profileDayKey,
  planCompletionCueRead,type CompletionCueReadKind,
  completionRuleForMode,ON_TIME_MARK_RULE,isTimedCompletionRule,daytimeMark,TIMED_COMPLETION_WINDOW_MS,parseTimedCompletionSnapshot,type TimedCompletionTarget,
  RHYTHM_RULE,RHYTHM_WINDOW_MS,parseRhythmCheckInSnapshot,rhythmProtectionAllows,PLAN_CHECKIN_RULE,isCareCheckInRule,parsePlanCheckInSnapshot,LATE_COMPLETION_RULE,LATE_PATTERN_RULE,LATE_COMPLETION_WINDOW_MS,isLateCompletionRule,lateCompletionClock,parseLateCompletionSnapshot,type LateCompletionTarget,type ReviewSlotTarget,type ProtectedTime,
  type PassiveNagClaim,type PassiveClaimOutcome,
  PRAYER_ORDER,prayerVisibleOnDay,
  checkedPrayerTimings,
  type PrayerLocationChoice,
  type PrayerLocationReview,
  catchUpDays,readAgendaPages,readAgendaTaskMetadata,
  DevClock,
  formatDevClockBanner,
  PokeBurst,
  type HomeTaskItem,
  type CloudTimezoneReview,
  taskClockNeedsReview,
  type HistoryCursor,
  type GuestImportReview,guestImportPayload,verifiedGuestImportReceipt,
  type ChatTaskBatch,
  validateChatTaskBatch,makeScopedAgendaReadback,parseOfflineStatusSnapshot,attachOfflineStatusSources,
  type EditableTask,
  validateOnboardingPreferences,reviewQuietHours,
  ISO_WEEKDAYS,
  normalizeRoutineDays,
  readRoutineDays,
  type StudyBlock,
  type Nag,
  type PrayerOccurrenceItem,
  type PromiseCheckType,
  type PromiseItem, parseVowCorrection, PROMISE_RECENT_LIMIT, parseRecentPromiseOverflow, parseOlderActivePromises, type PromiseArchiveCursor,
  shouldPreemptInFlightNag,getRulePriority,
  sortPrayersByOrder,
  type TaskContext, eveningReviewSlot,morningReviewSlot,readDailyReviews,
  type DeferredTaskReminder,reconcileDeferredReminders,
  type TaskDueDebugStatus,
  type UserState as EngineUserState,
  type VowCheckinRpcResult,
  XSessionController,
} from '@foundation/core';
import { supabase } from './supabase';
import {useAgendaReadback} from './useAgendaReadback';
import AsyncStorage from './accountStorage';
import { logEvent } from './events';
import {fetchAccountEventHistory} from './eventHistory';
import {confirmToggleLock,recoverToggleLocks,type ToggleLockResult} from './toggleLockRecovery';
import {confirmShutdown,recoverShutdown} from './shutdownRecovery';
import {accountStateForTaskPhoneAlerts} from '@foundation/core';
import { cancelTaskReminders, clearTaskReminders, isAppForeground, syncTaskPhoneAlertCategory, requestNotificationPermissions } from './notifications';

export type GenderOption = 'male' | 'female' | 'unset';

export type PrayerLocationConfig = {
  enabled?: boolean;
  method?: number;
  school?: number;
  lat?: number;
  lng?: number;
  effective_date?: string;
  timezone_review_required?:boolean;
} | null;

export type ProfileData = {
  display_name: string | null;
  gender: GenderOption;
  timezone: string;
  legacy_medication_zone?:string|null;
  onboarded_at: string | null;
  prayer_location: PrayerLocationConfig;
  intensity: number;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  evening_review_time?:string|null;
  morning_review_time?:string|null;
  nags_enabled: boolean;
};

export type ProfileSettingsBaseline=Pick<ProfileData,
  'display_name'|'gender'|'prayer_location'|'intensity'|'nags_enabled'|'quiet_hours_start'|'quiet_hours_end'|'morning_review_time'|'evening_review_time'
>&{prayersEnabled:boolean};

export type UserStateData = {
  user_id?: string;
  xp_total: number;
  level: number;
  coins: number;
  trust: number;
  streak_current: number;
  streak_best: number;
  last_active_date?: string | null;
  cooldown_until?: string | null;
  shutdowns_today?: number;
  title_level_reached?:number;
  equipped_title?:string|null;
  equipped_character?:string|null;
  player_look_owned?:string[];
  equipped_companion?:string|null;
  equipped_theme?:string|null;
  player_style_owned?:string[];
  equipped_icon_skin?:string|null;
};

export type BubbleMessage = {
  id: string;
  text: string;
  ruleId: string;
};

export type CreateTaskInput = {
  title: string;
  kind: 'routine' | 'one_off';
  effort: number;
  important: boolean;
  scheduleTime: string;
  durationMinutes?: number | null;
  routineDays?: number[];
  routineReview?:{day:string;timeZone:string};
  calendarReview?:{day:string;timeZone:string};
};

type OccurrenceRow = {
  id: string;
  user_id?:string;
  offline_revision?:string;
  task_id: string;
  occurrence_date: string;
  scheduled_at?: string | null;
  completed_at?: string | null;
  planned_clock?: string | null;
  clock_override?: boolean;
  status: 'pending' | 'done' | 'skipped';
  xp_awarded: number;
  coins_awarded: number;
};

type TaskRow = {
  id: string;
  user_id?:string;
  archived_at?:string|null;
  title: string;
  kind: 'routine' | 'one_off';
  effort: number;
  important: boolean;
  schedule_time?: string | null;
  duration_min?: number | null;
  recurrence?: unknown;
  routine_start_date?:string|null;
  offline_revision?:string;
  quick_mark_created_at?:string|null;
};

export function localDateForTimezone(timezone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  if (!year || !month || !day) {
    throw new Error('Could not determine the local date.');
  }
  return `${year}-${month}-${day}`;
}

export function formatError(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof Error && error.message) return error.message;
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }
  if (typeof error === 'string' && error.trim()) return error;
  return fallback;
}

function toEngineState(profile: ProfileData | null, userState: UserStateData | null): EngineUserState {
  const quietHours =
    profile?.quiet_hours_start && profile?.quiet_hours_end
      ? {
          start: profile.quiet_hours_start.slice(0, 5),
          end: profile.quiet_hours_end.slice(0, 5),
        }
      : null;

  return {
    trust: userState?.trust ?? 20,
    level: userState?.level ?? 1,
    coins: userState?.coins ?? 0,
    streak_current: userState?.streak_current ?? 0,
    streak_best: userState?.streak_best ?? 0,
    last_active_date: userState?.last_active_date ?? null,
    cooldown_until:userState?.cooldown_until??null,
    gender: profile?.gender ?? 'unset',
    intensity: profile?.intensity ?? 2,
    timezone: profile?.timezone,
    evening_review_time:profile?.evening_review_time??null,
    morning_review_time:profile?.morning_review_time??null,
    quiet_hours: quietHours,
    nags_enabled: !!profile?.onboarded_at && profile.nags_enabled !== false,
  };
}

function toTaskContexts(items: HomeTaskItem[]): TaskContext[] {
  return items.map((item) => ({
    id: item.task_id,
    occurrence_id: item.id,
    task_revision:item.taskRevision,occurrence_revision:item.occurrenceRevision,
    title: item.title,
    scheduled_time: item.schedule_time,
    duration_min: item.duration_min,
    scheduled_at: item.scheduled_at,
    completed_at: item.completed_at,
    quick_mark_created_at:item.quick_mark_created_at,
    occurrence_date: item.occurrence_date,
    status: item.status,
    important: item.important,
  }));
}

const isProtectedCareRule=(rule:string)=>rule===OVERDUE_RULE||isCareCheckInRule(rule)||isLateCompletionRule(rule)||isTimedCompletionRule(rule)||rule===CALM_RETURN_RULE;
type RhythmProtection={rows:ProtectedTime[];ready:boolean;verifyCurrent:(rows:ProtectedTime[])=>Promise<boolean>};
export function useLifeQuestData(session: Session, currentScreen: string, nagsSuspended=false,rhythmProtection?:RhythmProtection,taskPhoneAlert:boolean|null=true,inAppPaused=false) {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [userState, setUserState] = useState<UserStateData | null>(null);
  const [progressionRules,setProgressionRules]=useState<ProgressionRules|null>(null);
  const [occurrences, setOccurrences] = useState<HomeTaskItem[]>([]);
  const [routines,setRoutines] = useState<EditableTask[]>([]);
  const [upcomingOccurrences, setUpcomingOccurrences] = useState<HomeTaskItem[]>([]);
  const [prayerOccurrences, setPrayerOccurrences] = useState<PrayerOccurrenceItem[]>([]);
  const [prayerDayLocked, setPrayerDayLocked] = useState(false);
  const [prayerLockedUntil, setPrayerLockedUntil] = useState<string | null>(null);
  const [prayerEarlyAttempts, setPrayerEarlyAttempts] = useState(0);
  const [promises, setPromises] = useState<PromiseItem[]>([]);
  const [promiseArchiveBefore,setPromiseArchiveBefore]=useState<PromiseArchiveCursor|null>(null);
  const [promiseListReady,setPromiseListReady]=useState(false);
  const [lastTrustDelta, setLastTrustDelta] = useState<{ delta: number; nonce: number } | null>(null);
  const [timezone, setTimezone] = useState('UTC');
  const agendaReadback=useAgendaReadback(session.user.id);
  const [agendaUnavailable,setAgendaUnavailable]=useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [calendarChanging,setCalendarChanging]=useState(false);
  const calendarChangeRef=useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [nagHistoryStatus,setNagHistoryStatus]=useState<'loading'|'ready'|'partial'|'error'>('loading');
  const rhythmSnapshot=useRef<ReviewSlotTarget|null>(null);
  const planSnapshot=useRef<ReviewSlotTarget|null>(null);
  const lateCompletionSnapshot=useRef<LateCompletionTarget|null>(null);
  const timedCompletionSnapshot=useRef<TimedCompletionTarget|null>(null);
  const calmReturnSnapshot=useRef<CalmReturnTarget|null>(null);
  const completionCueReadTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const rhythmProtectionRef=useRef(rhythmProtection);rhythmProtectionRef.current=rhythmProtection;
  const rhythmLocallyAllowed=useCallback((state:EngineUserState,at:Date,rule:string=RHYTHM_RULE)=>{
    const protection=rhythmProtectionRef.current;
    if(rule===OVERDUE_RULE)return !!protection&&daytimeMark(at,state.timezone??'UTC')&&rhythmProtectionAllows(protection.rows,protection.ready,at,state.timezone??'UTC');
    if(isTimedCompletionRule(rule)||rule===CALM_RETURN_RULE)return !!protection&&daytimeMark(at,state.timezone??'UTC')&&(rule!==ON_TIME_MARK_RULE||state.trust>=75)&&rhythmProtectionAllows(protection.rows,protection.ready,at,state.timezone??'UTC');
    if(isLateCompletionRule(rule))return !!protection&&!!lateCompletionClock(at,state.timezone??'UTC')&&rhythmProtectionAllows(protection.rows,protection.ready,at,state.timezone??'UTC');
    return (state.streak_current??0)>=(rule===PLAN_CHECKIN_RULE?3:5)&&!state.morning_review_time&&
      (rule!==PLAN_CHECKIN_RULE||!state.evening_review_time||state.evening_review_time<'15:40'||state.evening_review_time>='17:00')&&!!protection&&rhythmProtectionAllows(protection.rows,protection.ready,at,state.timezone??'UTC');
  },[]);
  const historyReadyRef=useRef(false);
  const taskSnapshotReadyRef=useRef(false);
  // No tier-, streak- or cooldown-based in-app cues from an unverified row.
  const progressionReadReadyRef=useRef(false);
  const heldTaskReminders=useRef<DeferredTaskReminder[]>([]);
  const heldRequireRefresh=useRef(false);
  const shutdownInFlightRef=useRef(false);
  const applyShutdownRef=useRef<((reason:string)=>Promise<void>)|null>(null);
  const prayerDataReadyRef=useRef(false);
  const [prayerPhoneReadVersion,setPrayerPhoneReadVersion]=useState<number|null>(null);
  const historyScanRef=useRef<{watermark:string|null;nextBefore:HistoryCursor|null;scanNewest:string|null;logicalMs:number}>({watermark:null,nextBefore:null,scanNewest:null,logicalMs:0});
  const [bubbles, setBubbles] = useState<BubbleMessage[]>([]);
  const [activeRuleId, setActiveRuleId] = useState<string | null>(null);
  const devClockRef = useRef<DevClock>(new DevClock(0));
  const [devClockOffsetMinutes, setDevClockOffsetMinutes] = useState(0);
  const [nowTick, setNowTick] = useState(() => devClockRef.current.now());

  const getNow = useCallback(() => devClockRef.current.now(), []);

  const controllerRef = useRef<XSessionController>(new XSessionController());
  const beatTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const pendingBeatsCountRef = useRef(0);
  const activeRuleIdRef = useRef<string | null>(null);
  const activeNagRef=useRef<{nag:Nag;screen:string}|null>(null);
  const refreshDataRef = useRef<((options?: { silent?: boolean }) => Promise<void>) | null>(null);
  const latestTaskPhoneAlert=useRef(taskPhoneAlert);latestTaskPhoneAlert.current=taskPhoneAlert;
  const initialOpenLoggedRef = useRef(false);
  const refreshVersion = useRef(0);
  const refreshOwnerMounted = useRef(false);
  // A reservation is not delivery history. Scope exclusions to the current
  // signed-in calendar and do not let a pending request preempt user actions.
  const passiveClaims=useRef<{scope:string;pending:string|null;excluded:Map<string,{rule_id:string;reminder_key?:string;until:number}>}>({
    scope:'',pending:null,excluded:new Map(),
  });
  const claimSurfaceEpoch=useRef(0);
  const lastClaimSurface=useRef({screen:currentScreen,nagsSuspended,inAppPaused,busy});
  if(lastClaimSurface.current.screen!==currentScreen||
    (!lastClaimSurface.current.nagsSuspended&&nagsSuspended)||(!lastClaimSurface.current.inAppPaused&&inAppPaused)||(!lastClaimSurface.current.busy&&busy)){
    claimSurfaceEpoch.current++;
  }
  lastClaimSurface.current={screen:currentScreen,nagsSuspended,inAppPaused,busy};
  useEffect(() => {
    refreshOwnerMounted.current = true;
    return () => { refreshOwnerMounted.current = false;if(completionCueReadTimer.current!==null){clearTimeout(completionCueReadTimer.current);completionCueReadTimer.current=null;} };
  }, []);
  const closedDaysCheckedDateRef = useRef<string | null>(null);
  const loadedAgendaDateRef = useRef<string | null>(null);
  const latestRef = useRef({
    profile: null as ProfileData | null,
    userState: null as UserStateData | null,
    occurrences: [] as HomeTaskItem[], upcomingOccurrences:[] as HomeTaskItem[],
    prayerOccurrences: [] as PrayerOccurrenceItem[],
    screen: currentScreen,nagsSuspended,inAppPaused,loading,busy,
  });

  latestRef.current = {
    profile,
    userState,
    occurrences,upcomingOccurrences,
    prayerOccurrences,
    screen: currentScreen,nagsSuspended,inAppPaused,loading,busy,
  };

  const clearBeatTimers = useCallback(() => {
    for (const timer of beatTimersRef.current) {
      clearTimeout(timer);
    }
    beatTimersRef.current = [];
    pendingBeatsCountRef.current = 0;
  }, []);

  useEffect(() => {
    return () => clearBeatTimers();
  }, [clearBeatTimers]);

  // Cross-tab dev sync (web): when Dev Tools in another Chrome tab runs a setup/action,
  // auto-refresh this App tab silently so side-by-side testing stays live without manual clicks.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === 'lifequest_dev_sync_ts') {
        void refreshDataRef.current?.({ silent: true });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const clearActiveNag=useCallback(()=>{
    clearBeatTimers();activeNagRef.current=null;activeRuleIdRef.current=null;setActiveRuleId(null);setBubbles([]);
  },[clearBeatTimers]);

  const presentNag = useCallback((nag:Nag|null,screen:string,overrideState?:EngineUserState,claim?:PassiveNagClaim)=>{
    if(!nag)return false;
    if(!progressionReadReadyRef.current){controllerRef.current.discardUndeliveredNag(nag);return false;}
    const now=getNow(),latest=latestRef.current,state=overrideState??toEngineState(latest.profile,latest.userState);
    const visible=latest.screen===screen&&canShowInAppNag({state,screen,now,foreground:isAppForeground()&&(Platform.OS!=='web'||typeof document==='undefined'||document.visibilityState!=='hidden'),suspended:latest.nagsSuspended,inAppPaused:latest.inAppPaused,cooldown:!!controllerRef.current.getCooldownUntil(now),nag});
    if(requiresPassiveNagClaim(nag.rule_id)&&(!claim||claim.owner_id!==session.user.id||claim.rule_id!==nag.rule_id||
      claim.reminder_key!==nag.reminder_key||claim.zone!==state.timezone||
      claim.day!==localDateForTimezone(claim.zone,now))){
      controllerRef.current.discardUndeliveredNag(nag);return false;
    }
    if(!visible||(nag.rule_id===CALM_RETURN_RULE&&(!nag.calm_return_target||!calmReturnMatchesCooldown(nag.calm_return_target,state)))||(isProtectedCareRule(nag.rule_id)&&!rhythmLocallyAllowed(state,now,nag.rule_id))||(!historyReadyRef.current&&!nag.rule_id.startsWith('A1_poke_')&&!nag.rule_id.startsWith('D1_toggle_loop'))||!nag.beats.length||!shouldPreemptInFlightNag(activeRuleIdRef.current,nag.rule_id,pendingBeatsCountRef.current>0)){
      controllerRef.current.discardUndeliveredNag(nag);
      return false;
    }
    clearActiveNag();activeNagRef.current={nag,screen};activeRuleIdRef.current=nag.rule_id;setActiveRuleId(nag.rule_id);
    const nonce=claim?.claim_id??Crypto.randomUUID();
    const deliveredAt=controllerRef.current.confirmNagDelivered(nag,nonce,claim?now:undefined)??now;
    // Persist each actually shown beat under the same sequence receipt. A
    // delayed beat canceled by navigation/off never consumes a dialogue line.
    const persistBeat=(index:number,at:Date)=>{
      const beat=nag.beats[index];
      void logEvent(session.user.id,'nag_shown',{
        rule_id:nag.rule_id,line_id:beat.line_id??nag.line_id??null,line_text:beat.text,
        sequence_id:nonce,sequence_started_at:deliveredAt.toISOString(),beat_index:index,
        ...(nag.reminder_key?{reminder_key:nag.reminder_key}:{}),
        ...(claim?{passive_claim_id:claim.claim_id}:{}),
        ...(nag.deferred_task_reminder?{deferred_from_protected_moment:true,phase_due_at:new Date(nag.deferred_task_reminder.dueAt).toISOString()}:{}),
        ...(nag.task_id?{task_id:nag.task_id}:{}),
        ...(nag.prayer?{prayer:nag.prayer,prayer_date:nag.prayer_date}:{}),
      },screen,{clientEventId:Crypto.randomUUID(),occurredAt:at.toISOString()}).catch(()=>{});
    };
    const schedule=buildBeatSchedule(nag);
    for(const beat of schedule){
      const show=()=>{
        controllerRef.current.confirmNagBeatDelivered(nag,beat.index);
        setBubbles(prev=>[...prev,{id:nonce+'-'+beat.index,text:beat.text,ruleId:nag.rule_id}]);
        persistBeat(beat.index,beat.index===0?deliveredAt:getNow());
      };
      if(beat.showAtOffsetMs===0)show();
      else{
        pendingBeatsCountRef.current++;
        const timer=setTimeout(()=>{
          if(activeNagRef.current?.nag!==nag)return;
          const data=latestRef.current,at=getNow(),currentState=toEngineState(data.profile,data.userState);
          if(!progressionReadReadyRef.current||data.screen!==screen||!canShowInAppNag({state:currentState,screen,now:at,foreground:isAppForeground(),suspended:data.nagsSuspended,inAppPaused:data.inAppPaused,cooldown:!!controllerRef.current.getCooldownUntil(at),nag})||
            !nagTargetStillRelevant(nag,toTaskContexts([...data.occurrences,...data.upcomingOccurrences]),data.prayerOccurrences,at,currentState.timezone,currentState.evening_review_time,currentState.morning_review_time)){
            clearActiveNag();return;
          }
          pendingBeatsCountRef.current=Math.max(0,pendingBeatsCountRef.current-1);show();
        },beat.showAtOffsetMs);
        beatTimersRef.current.push(timer);
      }
    }
    return true;
  },[clearActiveNag,getNow,session.user.id,rhythmLocallyAllowed]);

  // Navigation, profile/quiet changes, and canonical task/prayer changes can
  // invalidate a bubble even if it has no delayed beats remaining.
  useEffect(()=>{
    const active=activeNagRef.current;
    if(!active)return;
    const now=getNow(),state=toEngineState(profile,userState);
    if(active.screen!==currentScreen||(active.nag.rule_id===CALM_RETURN_RULE&&(!active.nag.calm_return_target||!calmReturnMatchesCooldown(active.nag.calm_return_target,state)))||(isProtectedCareRule(active.nag.rule_id)&&!rhythmLocallyAllowed(state,now,active.nag.rule_id))||!canShowInAppNag({state,screen:currentScreen,now,foreground:isAppForeground(),suspended:nagsSuspended,inAppPaused,cooldown:!!controllerRef.current.getCooldownUntil(now),nag:active.nag})||
      !nagTargetStillRelevant(active.nag,toTaskContexts([...occurrences,...upcomingOccurrences]),prayerOccurrences,now,state.timezone,state.evening_review_time,state.morning_review_time))clearActiveNag();
  },[currentScreen,nagsSuspended,inAppPaused,profile,userState,occurrences,upcomingOccurrences,prayerOccurrences,nowTick,getNow,clearActiveNag,rhythmLocallyAllowed,rhythmProtection?.ready,rhythmProtection?.rows]);

  const moveSnapshotReadyRef=useRef(false);
  const eveningFreshRef=useRef<string|null>(null);
  const eveningAttemptRef=useRef<{key:string;at:number}|null>(null);
  const morningFreshRef=useRef<{key:string;allowed:boolean}|null>(null);
  const morningAttemptRef=useRef<{key:string;at:number}|null>(null);
  useEffect(()=>{morningFreshRef.current=null;morningAttemptRef.current=null;},[currentScreen]);

  const runDueTaskCheck = useCallback(
    (overrideOccurrences?:HomeTaskItem[],overrideProfile?:ProfileData|null,overrideState?:UserStateData|null,overridePrayers?:PrayerOccurrenceItem[],overrideMoveTasks?:HomeTaskItem[],eveningVerified=true,morningVerified=false)=>{
      const now=getNow();setNowTick(now);
      const latest=latestRef.current;
      const activeOccurrences=overrideOccurrences??latest.occurrences;
      const activeProfile=overrideProfile!==undefined?overrideProfile:latest.profile;
      const activeState=overrideState!==undefined?overrideState:latest.userState;
      const state={...toEngineState(activeProfile,activeState),user_id:session.user.id},screen=latest.screen;
      const foreground=isAppForeground()&&(Platform.OS!=='web'||typeof document==='undefined'||document.visibilityState!=='hidden');
      const cooldown=!!controllerRef.current.getCooldownUntil(now);
      // G11: an in-app task reminder is temporarily held only while this
      // same signed-in foreground session is otherwise allowed to remind.
      // Off, quiet time, cooldown and background discard held phases.
      if(!activeState||!progressionReadReadyRef.current||!activeProfile?.onboarded_at||!canShowInAppNag({state,screen:'home',now,foreground,suspended:false,inAppPaused:latest.inAppPaused,cooldown})){
        heldTaskReminders.current=[];heldRequireRefresh.current=false;return;
      }
      if(!taskSnapshotReadyRef.current||(!overrideOccurrences&&(latest.loading||latest.busy))||!historyReadyRef.current)return;
      const tasks=toTaskContexts(activeOccurrences),zone=state.timezone??'UTC';
      const scope=JSON.stringify([session.user.id,profileDayKey(now,zone),zone]);
      if(passiveClaims.current.scope!==scope)passiveClaims.current={scope,pending:null,excluded:new Map()};
      const claimState=passiveClaims.current;
      for(const [key,value] of claimState.excluded)if(value.until<=now.getTime())claimState.excluded.delete(key);
      const suppressClaim=(rule_id:string,reminder_key:string|undefined,until:number)=>{
        const key=JSON.stringify([rule_id,reminder_key??null]);
        if(claimState.excluded.size>=256&&!claimState.excluded.has(key)){
          // Never evict a confirmed reservation to make room for transient
          // failures. Fall back to the account-wide server guard.
          const temporary=[...claimState.excluded].find(([,v])=>Number.isFinite(v.until));
          if(temporary)claimState.excluded.delete(temporary[0]);else return;
        }
        claimState.excluded.set(key,{rule_id,reminder_key,until});
      };
      const excluded=(rule:string,key:string|null)=>[...claimState.excluded.values()].some(e=>e.rule_id===rule&&(e.reminder_key===undefined||e.reminder_key===key));
      if(claimState.pending!==null)return;
      // Expire the prior presentation synchronously before selecting the next
      // phase. Otherwise the nowTick render can clear the old bubble while
      // the new reservation is in flight and invalidate a legitimate check-in.
      const active=activeNagRef.current;
      if(active&&(active.screen!==screen||!nagTargetStillRelevant(active.nag,
        toTaskContexts(overrideMoveTasks??[...activeOccurrences,...latest.upcomingOccurrences]),
        overridePrayers??latest.prayerOccurrences,now,zone,state.evening_review_time,state.morning_review_time)))clearActiveNag();
      const protectedMoment=!canShowInAppNag({state,screen,now,foreground,suspended:latest.nagsSuspended,inAppPaused:latest.inAppPaused,cooldown})||pendingBeatsCountRef.current>0;
      const history=controllerRef.current.getRuleHistory();
      heldTaskReminders.current=reconcileDeferredReminders(heldTaskReminders.current,tasks,now,zone,protectedMoment,history);
      if(protectedMoment){if(heldTaskReminders.current.length)heldRequireRefresh.current=true;return;}
      // A completion or move from another device may have happened while
      // the modal was open. Read a fresh canonical snapshot before showing
      // anything held by that modal, not just the old local row.
      if(heldTaskReminders.current.length&&heldRequireRefresh.current&&!overrideOccurrences){
        void refreshDataRef.current?.({silent:true});return;
      }
      heldRequireRefresh.current=false;
      if(latest.busy)return;
      // B3 is a factual count, so get a new canonical Agenda snapshot on
      // entering the chosen window (including return from a protected modal).
      // Never backfill yesterday or consume a receipt on a failed read.
      const slot=eveningReviewSlot(now,zone,state.evening_review_time);
      const receipt=slot?'evening-review/'+slot.day:null;
      const slotKey=slot?JSON.stringify(slot):null;
      if(slotKey&&!excluded('B3_evening_review',receipt)&&!history.some(h=>h.rule_id==='B3_evening_review'&&h.reminder_key===receipt)){
        if(overrideOccurrences&&eveningVerified)eveningFreshRef.current=slotKey;
        if(eveningFreshRef.current!==slotKey){
          if(!overrideOccurrences&&(!eveningAttemptRef.current||eveningAttemptRef.current.key!==slotKey||now.getTime()-eveningAttemptRef.current.at>=15000)){
            eveningAttemptRef.current={key:slotKey,at:now.getTime()};void refreshDataRef.current?.({silent:true});return;
          }
          // Other exact timed rules still run, but not B3 from stale data.
          state.evening_review_time=null;
        }
      }
      if(!eveningVerified){eveningFreshRef.current=null;state.evening_review_time=null;}
      // Morning is explicitly selected, never inferred from wake, activity
      // or gap in a calendar. Verify fresh owner profile and private local
      // morning review before presenting it; malformed/unknown history is silent.
      const morningSlot=['home','agenda'].includes(screen)?morningReviewSlot(now,zone,state.morning_review_time):null;
      const morningKey=morningSlot?JSON.stringify(morningSlot):null;
      if(morningKey&&!excluded('B6_morning_review','morning-review/'+morningSlot!.day)&&!history.some(h=>h.rule_id==='B6_morning_review'&&h.reminder_key==='morning-review/'+morningSlot!.day)){
        if(overrideOccurrences)morningFreshRef.current={key:morningKey,allowed:morningVerified};
        if(morningFreshRef.current?.key!==morningKey){
          if(!overrideOccurrences&&(!morningAttemptRef.current||morningAttemptRef.current.key!==morningKey||now.getTime()-morningAttemptRef.current.at>=15000)){
            morningAttemptRef.current={key:morningKey,at:now.getTime()};void refreshDataRef.current?.({silent:true});return;
          }
          state.morning_review_time=null;
        }else if(!morningFreshRef.current.allowed)state.morning_review_time=null;
      }else state.morning_review_time=null;
      // A gentle care cue cannot displace a higher-priority visible task or
      // prayer. It may replace a lower-priority idle line after rest ends.
      const priorRule=activeNagRef.current?.nag.rule_id,storedRhythm=rhythmSnapshot.current,storedPlan=planSnapshot.current,storedLate=lateCompletionSnapshot.current,storedTimed=timedCompletionSnapshot.current,storedReturn=calmReturnSnapshot.current;
      const careState=toEngineState(activeProfile,activeState);
      // Avoid scanning the private protected calendar on every ordinary tick
      // unless an exact verified care window is actually due.
      const rhythmTarget=storedRhythm&&now.getTime()>=storedRhythm.at&&now.getTime()<storedRhythm.at+RHYTHM_WINDOW_MS&&
        (!priorRule||getRulePriority(priorRule)<getRulePriority(RHYTHM_RULE))&&rhythmLocallyAllowed(careState,now)?storedRhythm:undefined;
      const planTarget=storedPlan&&now.getTime()>=storedPlan.at&&now.getTime()<storedPlan.at+RHYTHM_WINDOW_MS&&
        (!priorRule||getRulePriority(priorRule)<getRulePriority(PLAN_CHECKIN_RULE))&&rhythmLocallyAllowed(careState,now,PLAN_CHECKIN_RULE)?storedPlan:undefined;
      const lateRule=storedLate?.pattern?LATE_PATTERN_RULE:LATE_COMPLETION_RULE;
      const lateCompletionTarget=storedLate&&now.getTime()>=storedLate.at&&now.getTime()<storedLate.at+LATE_COMPLETION_WINDOW_MS&&
        (!priorRule||getRulePriority(priorRule)<getRulePriority(lateRule))&&rhythmLocallyAllowed(careState,now,lateRule)?storedLate:undefined;
      const timedRule=completionRuleForMode(storedTimed?.mode??'early');
      const timedCompletionTarget=storedTimed&&now.getTime()>=storedTimed.at&&now.getTime()<storedTimed.at+TIMED_COMPLETION_WINDOW_MS&&
        (!priorRule||getRulePriority(priorRule)<getRulePriority(timedRule))&&rhythmLocallyAllowed(careState,now,timedRule)?storedTimed:undefined;
      const calmReturnTarget=storedReturn&&now.getTime()>=storedReturn.at&&now.getTime()<storedReturn.at+CALM_RETURN_WINDOW_MS&&calmReturnMatchesCooldown(storedReturn,careState)&&
        (!priorRule||getRulePriority(priorRule)<getRulePriority(CALM_RETURN_RULE))&&rhythmLocallyAllowed(careState,now,CALM_RETURN_RULE)?storedReturn:undefined;
      const nag=controllerRef.current.evaluateDueTasks({now,screen,state,tasks,authoritativeTasks:true,
        overdueProtectedReady:['home','agenda'].includes(screen)&&rhythmLocallyAllowed(careState,now,OVERDUE_RULE),
        rhythmTarget,planTarget,lateCompletionTarget,timedCompletionTarget,calmReturnTarget,rhythmProtectedReady:!!rhythmTarget||!!planTarget||!!lateCompletionTarget||!!timedCompletionTarget||!!calmReturnTarget,
        moveTasks:moveSnapshotReadyRef.current?toTaskContexts(overrideMoveTasks??[...activeOccurrences,...latest.upcomingOccurrences]):[],
        deferredTaskReminders:heldTaskReminders.current,prayers:prayerDataReadyRef.current?(overridePrayers??latest.prayerOccurrences):[],
        excludedPassiveClaims:[...claimState.excluded.values()]});
      if(nag&&requiresPassiveNagClaim(nag.rule_id)){
        // No fallback display when the service or identity cannot be verified.
        // Each claim ID is used once, even when connectivity is lost.
        const request=makePassiveNagClaim(nag,session.user.id,Crypto.randomUUID(),now,zone);
        if(!request||!supabase){
          controllerRef.current.discardUndeliveredNag(nag);
          suppressClaim(nag.rule_id,nag.reminder_key,now.getTime()+90_000);return;
        }
        const client=supabase,epoch=claimSurfaceEpoch.current,version=refreshVersion.current,priorNag=activeNagRef.current;
        claimState.pending=request.claim_id;
        const relevant=()=>{
          const data=latestRef.current,at=getNow(),current=toEngineState(data.profile,data.userState);
          return refreshOwnerMounted.current&&passiveClaims.current===claimState&&claimState.pending===request.claim_id&&
            claimSurfaceEpoch.current===epoch&&refreshVersion.current===version&&progressionReadReadyRef.current&&taskSnapshotReadyRef.current&&historyReadyRef.current&&
            !calendarChangeRef.current&&!data.busy&&activeNagRef.current===priorNag&&data.screen===screen&&
            current.timezone===request.zone&&localDateForTimezone(request.zone,at)===request.day&&
            (nag.rule_id!==CALM_RETURN_RULE||!!nag.calm_return_target&&calmReturnMatchesCooldown(nag.calm_return_target,current))&&
            (!isProtectedCareRule(nag.rule_id)||rhythmLocallyAllowed(current,at,nag.rule_id))&&
            canShowInAppNag({state:current,screen,now:at,foreground:isAppForeground()&&(Platform.OS!=='web'||typeof document==='undefined'||document.visibilityState!=='hidden'),suspended:data.nagsSuspended,inAppPaused:data.inAppPaused,cooldown:!!controllerRef.current.getCooldownUntil(at),nag})&&
            nagTargetStillRelevant(nag,toTaskContexts([...data.occurrences,...data.upcomingOccurrences]),data.prayerOccurrences,at,request.zone,current.evening_review_time,current.morning_review_time);
        };
        void (async()=>{
          let displayed=false,outcome:PassiveClaimOutcome|null=null;
          const abort=new AbortController(),timeout=setTimeout(()=>{
            abort.abort();
            // Release only the local in-flight guard. A server reservation
            // may still exist, so a late reply must never display this beat.
            controllerRef.current.discardUndeliveredNag(nag);
            if(passiveClaims.current===claimState&&claimState.pending===request.claim_id){
              claimState.pending=null;
              suppressClaim(request.rule_id,request.reminder_key,getNow().getTime()+90_000);
            }
          },8000);
          try{
            const checkRhythmPrivate=async()=>{
              if(!isProtectedCareRule(nag.rule_id))return true;
              const protection=rhythmProtectionRef.current;
              if(!protection?.ready||!await protection.verifyCurrent(protection.rows)||rhythmProtectionRef.current?.rows!==protection.rows||!relevant())return false;
              if(nag.rule_id===OVERDUE_RULE||isLateCompletionRule(nag.rule_id)||isTimedCompletionRule(nag.rule_id)||nag.rule_id===CALM_RETURN_RULE)return relevant();
              const raw=await AsyncStorage.getItem('@lifequest/day-reviews/v1/'+session.user.id);
              return !readDailyReviews(raw).some(r=>r.day===request.day)&&relevant();
            };
            if(isProtectedCareRule(nag.rule_id)&&(!await checkRhythmPrivate()||abort.signal.aborted))return;
            const {data,error}=await client.rpc(nag.rule_id===OVERDUE_RULE?'claim_overdue_nag':nag.rule_id===CALM_RETURN_RULE?'claim_calm_return_nag':isLateCompletionRule(nag.rule_id)?'claim_late_completion_nag':isTimedCompletionRule(nag.rule_id)?'claim_timed_completion_nag':'claim_passive_nag',{p_request:request}).abortSignal(abort.signal);
            if(!error&&!abort.signal.aborted)outcome=parsePassiveNagClaimReceipt(data,request);
            if(outcome!=='claimed'||!relevant()||(isProtectedCareRule(nag.rule_id)&&!await checkRhythmPrivate()))return;
            // The private morning check-in may have been saved while the
            // network response was pending. Never upload its local contents.
            if(nag.rule_id==='B6_morning_review'){
              const raw=await AsyncStorage.getItem('@lifequest/day-reviews/v1/'+session.user.id);
              if(readDailyReviews(raw).some(r=>r.day===request.day&&r.stage==='morning'))return;
            }
            const auth=await client.auth.getSession();
            if(auth.error||auth.data.session?.user.id!==request.owner_id||abort.signal.aborted||!relevant())return;
            displayed=presentNag(nag,screen,undefined,request);
            if(displayed){
              const current=latestRef.current;
              heldTaskReminders.current=reconcileDeferredReminders(heldTaskReminders.current,toTaskContexts(current.occurrences),getNow(),zone,false,controllerRef.current.getRuleHistory());
            }
          }catch{/* Optional passive bubbles fail quiet; OS task alarms are unchanged. */}
          finally{
            clearTimeout(timeout);
            if(!displayed)controllerRef.current.discardUndeliveredNag(nag);
            if(passiveClaims.current===claimState&&claimState.pending===request.claim_id){
              claimState.pending=null;
              if(outcome==='daily_cap')suppressClaim(request.rule_id,undefined,Infinity);
              else suppressClaim(request.rule_id,request.reminder_key,
                outcome==='claimed'||outcome==='already_claimed'?Infinity:getNow().getTime()+90_000);
            }
          }
        })();
        return;
      }
      if(nag&&presentNag(nag,screen,state)){
        heldTaskReminders.current=reconcileDeferredReminders(heldTaskReminders.current,tasks,now,zone,false,controllerRef.current.getRuleHistory());
        if(nag.rule_id==='A3_idle_teasing_close')void applyShutdownRef.current?.('idle_teasing');
      }
    },[presentNag,getNow,session.user.id,clearActiveNag,rhythmLocallyAllowed]
  );

  const applyConfirmedLockResult=useCallback((result:ToggleLockResult)=>{
    if(result.outcome==='locked'&&result.locked_until)controllerRef.current.setConfirmedTaskLock(result.task_id,new Date(result.locked_until));
    else controllerRef.current.clearTaskLock(result.task_id);
  },[]);

  const refreshData = useCallback(
    async (options?: { silent?: boolean }) => {
      if(calendarChangeRef.current)return;
      const version = ++refreshVersion.current;
      setPrayerPhoneReadVersion(null);
      if(completionCueReadTimer.current!==null){clearTimeout(completionCueReadTimer.current);completionCueReadTimer.current=null;}
      taskSnapshotReadyRef.current=false;moveSnapshotReadyRef.current=false;rhythmSnapshot.current=null;planSnapshot.current=null;lateCompletionSnapshot.current=null;timedCompletionSnapshot.current=null;calmReturnSnapshot.current=null;
      // Resume, manual refresh and task mutations can fetch at the same time.
      const isCurrent = () => refreshOwnerMounted.current && version === refreshVersion.current;
      if (!supabase) {
        setError('Supabase client is not configured.');
        setAgendaUnavailable(true);
        setLoading(false);
        return;
      }

      if (!options?.silent) {
        setLoading(true);
      }
      setError(null);
      let completeAgenda=false,progressionVerified=false;

      try {
        try{await recoverShutdown(session.user.id);}
        catch{if(isCurrent())setError('A previous X cooldown could not be confirmed. The planner is still available.');}
        try{
          const recovery=await recoverToggleLocks(session.user.id);
          if(isCurrent())for(const result of recovery)applyConfirmedLockResult(result);
        }catch{if(isCurrent())setError('X could not confirm a previous task lock. The recovery request is kept for retry.');}
        const { data: profileRow, error: profileError } = await supabase
          .from('profiles')
          .select('display_name, gender, timezone, legacy_medication_zone, onboarded_at, prayer_location, intensity, quiet_hours_start, quiet_hours_end, evening_review_time, morning_review_time, nags_enabled')
          .eq('user_id', session.user.id)
          .single();

        if (!isCurrent()) return;
        if (profileError) {
          setError(profileError.message);
          return;
        }

        // A saved UTC profile is intentional. Only onboarding selects the device default.
        const activeTimezone = profileRow.timezone || 'UTC';
        setTimezone(activeTimezone);

        const nextProfile: ProfileData = {
          display_name: profileRow.display_name ?? null,
          gender: (profileRow.gender as GenderOption) || 'unset',
          timezone: activeTimezone,
          legacy_medication_zone:profileRow.legacy_medication_zone??null,
          onboarded_at: profileRow.onboarded_at ?? null,
          prayer_location: (profileRow.prayer_location as PrayerLocationConfig) ?? null,
          intensity: profileRow.intensity ?? 2,
          quiet_hours_start: profileRow.quiet_hours_start ?? null,
          quiet_hours_end: profileRow.quiet_hours_end ?? null,
          evening_review_time:profileRow.evening_review_time??null,
          morning_review_time:profileRow.morning_review_time??null,
          nags_enabled: profileRow.nags_enabled ?? true,
        };
        setProfile(nextProfile);

        // Sync DevClock offset from public.config (applied ONLY when dev_tools_enabled is true)
        const { data: clockCfg,error:clockCfgError } = await supabase
          .from('config')
          .select('key, value')
          .in('key', ['dev_tools_enabled', 'dev_clock_offset_minutes','level_xp_base','task_earning_model','focus_rewards_enabled']);
        let devToolsEnabled = false;
        let rawOffset = 0;
        for (const row of clockCfg ?? []) {
          if (row.key === 'dev_tools_enabled') {
            devToolsEnabled = row.value === true || row.value === 'true';
          } else if (row.key === 'dev_clock_offset_minutes') {
            rawOffset = Number(row.value) || 0;
          }
        }
        if (!isCurrent()) return;
        const effectiveOffset = devToolsEnabled ? rawOffset : 0;
        devClockRef.current.setOffsetMinutes(effectiveOffset);
        setDevClockOffsetMinutes(effectiveOffset);
        const effectiveNow = devClockRef.current.now();
        setNowTick(effectiveNow);

        const occurrenceDate = localDateForTimezone(activeTimezone, effectiveNow);
        const calendarGuard={expected_owner:session.user.id,expected_zone:activeTimezone,expected_today:occurrenceDate};
        const { error: ensureError } = await supabase.rpc('ensure_occurrences', {
          p_date: occurrenceDate,...calendarGuard,
        });
        if (!isCurrent()) return;
        if (ensureError) {
          setError(ensureError.message);
          return;
        }

        const occurrenceSelect = 'id, user_id, task_id, occurrence_date, status, xp_awarded, coins_awarded, scheduled_at, completed_at, planned_clock, clock_override, offline_revision';
        const agendaDays = catchUpDays(occurrenceDate);
        const horizon = agendaDays.at(-1) ?? occurrenceDate;
        // Seed the full bounded week with one call, including days the app is closed.
        const client=supabase,owner=session.user.id;
        const routinePreparation = client.rpc('prepare_routine_week',{p_date:occurrenceDate,...calendarGuard})
          .then(({error}) => Boolean(error), () => true);
        const taskSelect = 'id, user_id, archived_at, title, kind, effort, important, schedule_time, duration_min, recurrence, routine_start_date, offline_revision, quick_mark_created_at';
        const readOccurrences=(future:boolean)=>readAgendaPages<OccurrenceRow>(owner,isCurrent,(after,limit)=>{
          const query=client.from('task_occurrences').select(occurrenceSelect,after===null?{count:'exact'}:undefined).eq('user_id',owner);
          const scoped=future?query.gt('occurrence_date',occurrenceDate).lte('occurrence_date',horizon).eq('status','pending'):query.eq('occurrence_date',occurrenceDate);
          return (after===null?scoped:scoped.gt('id',after)).order('id',{ascending:true}).limit(limit);
        });
        const [todayRows, futureRows, failedRoutinePrep, routineRows] = await Promise.all([
          readOccurrences(false),
          routinePreparation.then(failed=>failed?{data:null,error:{message:'Routine week could not be prepared.'}}:readOccurrences(true)),
          routinePreparation,
          readAgendaPages<TaskRow>(owner,isCurrent,(after,limit)=>{
            const query=client.from('tasks').select(taskSelect,after===null?{count:'exact'}:undefined).eq('user_id',owner).eq('kind','routine').is('archived_at',null);
            return (after===null?query:query.gt('id',after)).order('id',{ascending:true}).limit(limit);
          }),
        ]);
        if(!isCurrent())return;
        if(todayRows.error||futureRows.error||failedRoutinePrep||routineRows.error){
          setError('Couldn’t verify the complete saved Agenda. Refresh to try again.');return;
        }
        // Keep the old planned-time presentation, independent of the ID
        // cursor order. A failed page cannot publish counts or arm alerts.
        const occurrenceRows=[...todayRows.data,...futureRows.data].sort((a,b)=>
          a.occurrence_date.localeCompare(b.occurrence_date)||
          (a.scheduled_at==null?(b.scheduled_at==null?0:1):b.scheduled_at==null?-1:Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at))||
          a.id.localeCompare(b.id));
        const taskIds=[...new Set(occurrenceRows.map(row=>row.task_id))];
        const metadata=await readAgendaTaskMetadata<TaskRow>(taskIds,owner,isCurrent,ids=>client
          .from('tasks').select(taskSelect).eq('user_id',owner).in('id',ids));
        if(!isCurrent())return;
        if(metadata.error){setError(metadata.error.message);return;}
        // Archived definitions are still read to establish completeness;
        // their ordinary visibility remains unchanged.
        const taskRows=metadata.data.filter(row=>row.archived_at==null);
        setRoutines(routineRows.data.filter(t=>t.kind==='routine'&&t.archived_at==null).sort((a,b)=>a.title.localeCompare(b.title)||a.id.localeCompare(b.id)).map(t=>({
          task_id:t.id,title:t.title,kind:t.kind,effort:t.effort,important:t.important,schedule_time:t.schedule_time,
          duration_min:t.duration_min,routineDays:readRoutineDays(t.recurrence),routineScheduleTime:t.schedule_time??null,routineStartDate:t.routine_start_date??null,routineRevision:t.offline_revision,
        })));

        const tasksById = new Map(taskRows.map((task) => [task.id, task]));
        const mergedRows: HomeTaskItem[] = occurrenceRows.flatMap((occurrence) => {
          const task = tasksById.get(occurrence.task_id);
          return task
            ? [
                {
                  id: occurrence.id,
                  taskRevision:task.offline_revision,occurrenceRevision:occurrence.offline_revision,
                  task_id: occurrence.task_id,
                  title: task.title,
                  kind: task.kind,
                  effort: task.effort,
                  important: task.important,
                  schedule_time: occurrence.planned_clock===undefined?task.schedule_time:occurrence.planned_clock,
                  routineScheduleTime:task.kind==='routine'?task.schedule_time??null:undefined,
                  routineStartDate:task.routine_start_date??null,routineRevision:task.offline_revision,
                  clock_override:occurrence.clock_override,
                  duration_min: task.duration_min,
                  routineDays: task.kind==='routine'?readRoutineDays(task.recurrence):undefined,
                  scheduled_at: occurrence.scheduled_at,
                  completed_at: occurrence.completed_at,
                  quick_mark_created_at:task.quick_mark_created_at,
                  occurrence_date: occurrence.occurrence_date,
                  status: occurrence.status,
                  xp_awarded: occurrence.xp_awarded,
                  coins_awarded: occurrence.coins_awarded,
                },
              ]
            : [];
        });
        const mergedOccurrences = mergedRows.filter(item=>item.occurrence_date===occurrenceDate);
        const upcoming = mergedRows.filter(item=>item.occurrence_date>occurrenceDate);
        loadedAgendaDateRef.current = occurrenceDate;
        setOccurrences(mergedOccurrences);
        setUpcomingOccurrences(upcoming);

        let currentPrayerRows:PrayerOccurrenceItem[]=[];
        prayerDataReadyRef.current=false;
        const loc=nextProfile.prayer_location;
        const hasCoords=loc!==null&&typeof loc.lat==='number'&&typeof loc.lng==='number'&&Number.isFinite(loc.lat)&&Number.isFinite(loc.lng)&&Math.abs(loc.lat)<=90&&Math.abs(loc.lng)<=180;
        // Existing complete days are canonical even after a location change or
        // provider outage. Never reinterpret completed or earlier windows.
        const readPrayerRows=()=>supabase!.from('prayer_occurrences')
          .select('id, prayer, occurrence_date, window_start, window_end, status, marked_at, within_window, xp_awarded, coins_awarded')
          .eq('user_id',session.user.id).eq('occurrence_date',occurrenceDate);
        const completeDay=(rows:PrayerOccurrenceItem[])=>rows.length===5&&PRAYER_ORDER.every(prayer=>rows.some(row=>row.prayer===prayer&&row.occurrence_date===occurrenceDate&&Date.parse(row.window_start)<Date.parse(row.window_end)));
        let carry:PrayerOccurrenceItem|undefined;
        let todayReady=false;
        if(loc?.enabled!==false&&hasCoords){
          const previous=new Date(Date.parse(occurrenceDate+'T00:00:00Z')-86400000).toISOString().slice(0,10);
          const [initial,prior]=await Promise.all([readPrayerRows(),supabase.from('prayer_occurrences')
            .select('id, prayer, occurrence_date, window_start, window_end, status, marked_at, within_window, xp_awarded, coins_awarded')
            .eq('user_id',session.user.id).eq('occurrence_date',previous).eq('prayer','isha')]);
          if(!isCurrent())return;
          if(!prior.error&&Array.isArray(prior.data))carry=(prior.data as PrayerOccurrenceItem[]).find(row=>row.prayer==='isha'&&row.occurrence_date===previous&&prayerVisibleOnDay(row,occurrenceDate,activeTimezone));
          // The previous, already stored Isha can be used even while today's
          // provider request is stalled. Do not expose stale current-day rows.
          if(initial.error||!Array.isArray(initial.data)||!completeDay(initial.data as PrayerOccurrenceItem[])){
            prayerDataReadyRef.current=!!carry;setPrayerOccurrences(carry?[carry]:[]);
          }
          let result=initial;
          if(!isCurrent())return;
          if(!result.error&&Array.isArray(result.data)&&result.data.length===0&&(!loc.effective_date||loc.effective_date<=occurrenceDate)){
            const {error:fnErr}=await supabase.functions.invoke('prayer-times',{body:{date:occurrenceDate,expected_owner:session.user.id,expected_zone:activeTimezone}});
            if(!isCurrent())return;
            if(fnErr)setError('Verified prayer times are unavailable. Check your location and profile timezone or try again.');
            else{
              const {error:ensureErr}=await supabase.rpc('ensure_prayer_occurrences',{p_date:occurrenceDate,...calendarGuard});
              if(!isCurrent())return;
              if(ensureErr)setError('Prayer schedule could not be confirmed. '+ensureErr.message);
              else result=await readPrayerRows();
            }
          }
          if(!isCurrent())return;
          if(result.error)setError(result.error.message);
          else if(Array.isArray(result.data)&&completeDay(result.data as PrayerOccurrenceItem[])){
            currentPrayerRows=sortPrayersByOrder(result.data as PrayerOccurrenceItem[]);
            const lock=await supabase.from('prayer_daily_locks').select('early_attempts, locked, locked_until')
              .eq('user_id',session.user.id).eq('occurrence_date',occurrenceDate).maybeSingle();
            if(!isCurrent())return;
            if(lock.error){setError(lock.error.message);}
            else{
              const until=(lock.data?.locked_until as string|null)??null;
              const stillLocked=Boolean(lock.data?.locked??false)&&(!until||new Date(until).getTime()>getNow().getTime());
              setPrayerEarlyAttempts(stillLocked?Number(lock.data?.early_attempts??0):0);
              setPrayerDayLocked(stillLocked);setPrayerLockedUntil(stillLocked?until:null);
              todayReady=true;
            }
          }else if(Array.isArray(result.data)&&result.data.length>0)setError('Today’s prayer records are incomplete. No times were replaced.');
        }else todayReady=true;
        if(!isCurrent())return;
        if(!todayReady)currentPrayerRows=[];
        if(!currentPrayerRows.length){
          setPrayerEarlyAttempts(0);setPrayerDayLocked(false);setPrayerLockedUntil(null);
        }
        if(carry)currentPrayerRows=[carry,...currentPrayerRows];
        prayerDataReadyRef.current=todayReady||!!carry;
        setPrayerOccurrences(currentPrayerRows);
        setPrayerPhoneReadVersion(todayReady&&hasCoords&&loc?.enabled!==false?version:null);

        // M8a: Close each unclosed past local day (up to 7 days back) in chronological order on app open
        let latestDayCloseEvent: {
          date: string;
          good_day: boolean;
          streak_before: number;
          streak_current: number;
        } | null = null;

        const closureCalendar=session.user.id+'/'+activeTimezone+'/'+occurrenceDate;
        if (closedDaysCheckedDateRef.current !== closureCalendar) {
          const [y, m, d] = occurrenceDate.split('-').map(Number);
          const todayUtcMs = Date.UTC(y, m - 1, d);
          const pastDates: string[] = [];
          for (let i = 7; i >= 1; i--) {
            pastDates.push(new Date(todayUtcMs - i * 86_400_000).toISOString().slice(0, 10));
          }

          const { data: existingClosures,error:closureReadError } = await supabase
            .from('day_closures')
            .select('date')
            .eq('user_id',session.user.id).in('date', pastDates);
          if(!isCurrent())return;

          let closureComplete=!closureReadError&&Array.isArray(existingClosures)&&existingClosures.every(row=>typeof row?.date==='string'&&pastDates.includes(row.date));
          const closedSet = new Set(closureComplete?(existingClosures??[]).map((row) => String(row.date)):[]);
          for (const pastDate of closureComplete?pastDates:[]) {
            if(!isCurrent())return;
            if (!closedSet.has(pastDate)) {
              const { data: closeRes,error:closeError } = await supabase.rpc('close_day', {
                p_date: pastDate,...calendarGuard,
              });
              if(!isCurrent())return;
              if(closeError||closeRes?.date!==pastDate||typeof closeRes?.already_closed!=='boolean'){closureComplete=false;break;}
              if (closeRes && closeRes.already_closed === false && closeRes.historical_only !== true && Number(closeRes.tasks_total ?? 0) > 0) {
                latestDayCloseEvent = {
                  date: pastDate,
                  good_day: Boolean(closeRes.good_day),
                  streak_before: Number(closeRes.streak_before ?? 0),
                  streak_current: Number(closeRes.streak_current ?? 0),
                };
              }
            }
          }
          if(closureComplete)closedDaysCheckedDateRef.current=closureCalendar;
        }

        // Settle the actual previous days before evaluating streak promises.
        // A failed closure read must not stop other screens from loading.
        const { data: evalData } = await supabase.rpc('evaluate_promises', {
          p_date: occurrenceDate,...calendarGuard,
        });
        if (!isCurrent()) return;
        // The evaluator's receipt reports new saved outcomes (not app usage).
        // Wait until canonical state, history and calendar are verified before
        // attempting an in-app line. Otherwise a cold start drops the cue.
        const promiseDelta=evalData?.ok===true&&Number.isSafeInteger(evalData.trust_delta)?evalData.trust_delta:0;
        const newlyBroken=evalData?.ok===true&&Number.isSafeInteger(evalData.broken_count)&&evalData.broken_count>0;
        if(promiseDelta!==0)setLastTrustDelta({delta:promiseDelta,nonce:Date.now()});

        const { data: stateRow, error: stateError } = await supabase
          .from('user_state')
          .select('user_id, xp_total, level, coins, trust, streak_current, streak_best, last_active_date, cooldown_until, shutdowns_today, title_level_reached, equipped_title, equipped_character, equipped_companion, player_look_owned, equipped_theme, player_style_owned, equipped_icon_skin')
          .eq('user_id', session.user.id)
          .single();

        if (!isCurrent()) return;
        let nextState: UserStateData | null = null;
        // The requested owner is also echoed by real PostgREST rows. Old
        // local fixture adapters may omit the optional owner field; a present
        // mismatched identity or invalid numerical state is never rendered.
        if (stateError||!validPlayerProgressState(stateRow)||(stateRow?.user_id!==undefined&&stateRow.user_id!==session.user.id)) {
          progressionReadReadyRef.current=false;
          setUserState(null);setProgressionRules(null);clearActiveNag();
          setError(stateError?.message??'Could not verify saved progression. Nothing was changed.');
        } else {
          nextState = stateRow as UserStateData;
          progressionVerified=true;progressionReadReadyRef.current=true;
          // The authoritative cooldown must not wait on unrelated history,
          // promises or task-lock reads. Hydrate it with the state response.
          const stateNow=getNow();
          controllerRef.current.hydrateFromServer({now:stateNow,cooldownUntil:nextState.cooldown_until??null});
          setNowTick(stateNow);
          setUserState(nextState);
          setProgressionRules(clockCfgError?null:parseProgressionRules(clockCfg));
        }

        // Hydrate M8a rule_history directly from nag_shown events in public.events (single source of truth)
        const now = getNow();
        const previousHistory=historyScanRef.current;
        const resetHistory=previousHistory.logicalMs!==0&&Math.abs(now.getTime()-previousHistory.logicalMs)>60*60*1000;
        const historyScan=resetHistory?{watermark:null,nextBefore:null,scanNewest:null,logicalMs:now.getTime()}:previousHistory;
        if(resetHistory){historyReadyRef.current=false;setNagHistoryStatus('loading');}
        const [locksRes, historyResult, promisesRes, promiseResultsRes, vowCorrectionsRes] = await Promise.all([
          supabase.from('task_locks').select('task_id, locked_until').gt('locked_until',now.toISOString()),
          fetchAccountEventHistory(supabase,session.user.id,now,historyScan.watermark,historyScan.nextBefore).then(result=>({result})).catch(()=>({result:null})),
          supabase
            .from('promises')
            .select('id, user_id, text, check_type, weight, status, starts_at, ends_at, created_at, params')
            .eq('user_id',session.user.id)
            .order('created_at', { ascending: false }).order('id',{ascending:false})
            .limit(PROMISE_RECENT_LIMIT+1),
          supabase
            .from('promise_results')
            .select('promise_id, result')
            .eq('result_date', occurrenceDate),
          supabase.from('vow_result_corrections').select('id,user_id,promise_id,result_id,result_date,original_result,original_trust_delta,result,trust_delta,personal_review_day').eq('user_id',session.user.id).eq('result_date',occurrenceDate),
        ]);

        if (!isCurrent()) return;
        const resultsByPromise = new Map<string, 'kept' | 'broken'>();
        for (const r of (promiseResultsRes.data ?? []) as Array<{ promise_id: string; result: 'kept' | 'broken' }>) {
          resultsByPromise.set(r.promise_id, r.result);
        }
        const corrected = new Set<string>();let correctionReadFailed=!!vowCorrectionsRes.error;
        if(!correctionReadFailed)for(const row of vowCorrectionsRes.data??[]){
          const c=parseVowCorrection(row,session.user.id,row.promise_id);
          if(c&&c.personalReviewDay){continue;}
          if(c&&c.day===occurrenceDate&&!corrected.has(row.promise_id)&&resultsByPromise.get(row.promise_id)===c.originalResult){resultsByPromise.set(row.promise_id,c.result);corrected.add(row.promise_id);}
          else correctionReadFailed=true;
        }
        let promiseRows=(Array.isArray(promisesRes.data)?promisesRes.data:[]) as PromiseItem[];
        let archiveBefore:PromiseArchiveCursor|null=null;
        let promiseListFailed=!!promisesRes.error||!Array.isArray(promisesRes.data)||
          promiseRows.some(row=>!row||typeof row!=='object'||('user_id'in row&&row.user_id!==session.user.id));
        // A busy archive must never hide a long-running active promise behind
        // fifty newer ended ones. Only the overflow case needs a second read.
        if(!promiseListFailed&&promiseRows.length>PROMISE_RECENT_LIMIT){
          const recent=parseRecentPromiseOverflow(promiseRows,session.user.id);
          archiveBefore=recent?.before??null;
          const activeRes=await supabase.from('promises').select('id, user_id, text, check_type, weight, status, starts_at, ends_at, created_at, params')
            .eq('user_id',session.user.id).eq('status','active').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(101);
          if(!isCurrent())return;
          const active=activeRes.error?null:parseOlderActivePromises(activeRes.data,session.user.id);
          if(!active||!recent)promiseListFailed=true;
          else promiseRows=[...active,...recent.rows.filter(p=>p.status!=='active'&&!active.some(a=>a.id===p.id))];
        }
        if(promiseListFailed){setPromiseListReady(false);setPromises([]);setPromiseArchiveBefore(null);setError('Could not load saved promises. Refresh before making changes.');}
        else {setPromiseListReady(true);setPromiseArchiveBefore(archiveBefore);setPromises(
          promiseRows.map((p) => ({
            ...p,
            today_result: promiseResultsRes.error||(p.check_type==='vow'&&correctionReadFailed)?undefined:resultsByPromise.get(p.id) ?? null,
            today_corrected:corrected.has(p.id),
          }))
        );}

        const history=historyResult.result;
        if(history){
          const newest=historyScan.scanNewest??history.newestReceivedAt;
          historyScanRef.current=history.complete?{
            watermark:newest??historyScan.watermark,nextBefore:null,scanNewest:null,logicalMs:now.getTime(),
          }:{...historyScan,nextBefore:history.nextBefore,scanNewest:newest,logicalMs:now.getTime()};
          historyReadyRef.current=history.complete;setNagHistoryStatus(history.complete?'ready':'partial');
        }else{
          historyReadyRef.current=false;setNagHistoryStatus('error');
        }
        controllerRef.current.hydrateFromServer({
          now,
          taskLocks:(locksRes.data??[]) as Array<{task_id:string;locked_until:string}>,
          events:history?.rows,
        });
        setNowTick(now);

        // Fire H3/H4 if a past day closure just broke a streak or reached a milestone
        if (latestDayCloseEvent&&nextState&&historyReadyRef.current) {
          const closeNag = controllerRef.current.recordDayClosed({
            date: latestDayCloseEvent.date,
            goodDay: latestDayCloseEvent.good_day,
            streakBefore: latestDayCloseEvent.streak_before,
            streakCurrent: latestDayCloseEvent.streak_current,
            now,
            screen: latestRef.current.screen,
            state: toEngineState(nextProfile, nextState),
            tasks: toTaskContexts(mergedOccurrences),
          });
          if (closeNag) {
            presentNag(closeNag, latestRef.current.screen,toEngineState(nextProfile,nextState));
          }
        }

        // Fire H2 on initial session open if user was away 3+ days
        if (!initialOpenLoggedRef.current&&nextState&&historyReadyRef.current) {
          initialOpenLoggedRef.current = true;
          const openNag = controllerRef.current.recordAppOpened({
            now,
            screen: latestRef.current.screen,
            state: toEngineState(nextProfile, nextState),
            tasks: toTaskContexts(mergedOccurrences),
          });
          if (openNag) {
            presentNag(openNag, latestRef.current.screen,toEngineState(nextProfile,nextState));
          }
        }

        // A different device may have changed the profile during this read.
        // Never schedule from a mixed old/new clock snapshot.
        const {data:verifiedProfile,error:verifyClockError}=await supabase.from('profiles').select('timezone, evening_review_time, morning_review_time').eq('user_id',session.user.id).single();
        if(!isCurrent())return;
        if(verifyClockError||verifiedProfile?.timezone!==activeTimezone){
          setError('Calendar clock changed or could not be verified. Refresh before updating alarms.');
          if(!verifyClockError&&verifiedProfile?.timezone&&verifiedProfile.timezone!==activeTimezone)
            setTimeout(()=>{if(isCurrent())void refreshDataRef.current?.({silent:true});},0);
          return;
        }
        completeAgenda=!futureRows.error&&!failedRoutinePrep&&!routineRows.error&&localDateForTimezone(activeTimezone,getNow())===occurrenceDate;
        if(completeAgenda){
          setAgendaUnavailable(false);
          if(nextProfile.onboarded_at){
            const snapshot=makeScopedAgendaReadback(session.user.id,activeTimezone,occurrenceDate,new Date().toISOString(),mergedRows);
            if(snapshot){
              // Preserve the ordinary readback even if the optional status
              // snapshot is unavailable. A legacy/partial cache never gains
              // an actionable identity by guessing.
              const client=supabase;
              void (async()=>{
                await agendaReadback.persist(snapshot,isCurrent);
                if(!isCurrent()||!client)return;
                const timeout=new AbortController(),timer=setTimeout(()=>timeout.abort(),5000);
                try{
                  const response=await client.rpc('offline_status_snapshot',calendarGuard).abortSignal(timeout.signal);
                  if(!isCurrent()||timeout.signal.aborted||response.error)return;
                  const rows=parseOfflineStatusSnapshot(response.data,session.user.id,occurrenceDate,activeTimezone);
                  if(rows)await agendaReadback.persist(attachOfflineStatusSources(snapshot,rows),isCurrent);
                }catch{/* Readback stays passive. */}finally{clearTimeout(timer);}
              })();
            }
          }
        }
        // A missed promise is a recorded outcome, not a live app-time warning.
        // Never displace an already-presented return/streak/interaction cue.
        // This is deliberately a one-shot observation of this evaluation;
        // a protected screen or unavailable history does not queue it for later.
        if(completeAgenda&&newlyBroken&&nextState&&historyReadyRef.current&&!activeRuleIdRef.current){
          const cueState=toEngineState(nextProfile,nextState),cueScreen=latestRef.current.screen;
          const nag=controllerRef.current.recordPromiseEvent({type:'promise_broken',text:'your promise',now:getNow(),screen:cueScreen,
            state:cueState,tasks:toTaskContexts(mergedOccurrences)});
          presentNag(nag,cueScreen,cueState);
        }
        // Sync native reminders (no-op on web)
        try {
          const category=latestTaskPhoneAlert.current;
          if (completeAgenda&&category!==null) {
            const categoryCurrent=()=>isCurrent()&&latestTaskPhoneAlert.current===category;
            const reminderResult = await syncTaskPhoneAlertCategory(
              toTaskContexts(mergedRows),
              {...toEngineState(nextProfile, nextState),user_id:session.user.id},
              category,new Date(),categoryCurrent,
            );
            if (reminderResult === 'permission' && isCurrent()) {
              setError('Tasks are saved. To get phone reminders, allow LifeQuest notifications in your phone settings.');
            }
          }
        } catch (reminderError) {
          if (isCurrent()) {
            setError('Tasks are saved, but phone reminders could not be updated. Refresh to try again.');
          }
        }

        // Existing local daily-review storage is the source of truth for
        // whether today's optional private morning check-in already happened.
        let morningVerified=false;
        const selectedMorning=nextProfile?.morning_review_time??null;
        if(selectedMorning&&(verifiedProfile?.morning_review_time??null)===selectedMorning){
          const morningSlot=morningReviewSlot(getNow(),activeTimezone,selectedMorning);
          if(morningSlot){
            try{
              const raw=await AsyncStorage.getItem('@lifequest/day-reviews/v1/'+session.user.id);
              morningVerified=!readDailyReviews(raw).some(r=>r.day===morningSlot.day&&r.stage==='morning');
            }catch{morningVerified=false;}
          }
        }
        // H1/C5 read a small aggregate after an ordinary foreground refresh,
        // from a confirmed opted-in profile with >=3 real streak days.
        // It never sends private/local records or observes device activity.
        if(isCurrent()&&completeAgenda&&nextProfile?.onboarded_at&&nextProfile.nags_enabled&&!nextProfile.morning_review_time&&
           (nextState?.streak_current??0)>=3&&isAppForeground()&&(Platform.OS!=='web'||typeof document==='undefined'||document.visibilityState!=='hidden')){
          const client=supabase;
          // Optional aggregate never blocks initial Agenda rendering or more
          // important reminder checks. A newer refresh/owner discards it.
          void (async()=>{
            const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),5000);
            try{
              const {data,error}=await client.rpc('rhythm_checkin_snapshot',{expected_owner:session.user.id,expected_zone:activeTimezone,expected_today:occurrenceDate}).abortSignal(abort.signal);
              if(isCurrent()&&!error&&!abort.signal.aborted){
                rhythmSnapshot.current=parseRhythmCheckInSnapshot(data,session.user.id,occurrenceDate,activeTimezone);
                planSnapshot.current=parsePlanCheckInSnapshot(data,session.user.id,occurrenceDate,activeTimezone);
                if(rhythmSnapshot.current||planSnapshot.current)runDueTaskCheck();
              }
            }catch{/* Optional care cue fails quiet; Agenda is not affected. */}finally{clearTimeout(timer);}
          })();
        }
        // Optional acknowledgments use an exact recent saved row. A native
        // device can be a few seconds behind the server: wait until its own
        // clock reaches that mark, then recheck the same owner/day/row before
        // a single read. Never widen claim or display eligibility.
        const cueForeground=()=>isAppForeground()&&(Platform.OS!=='web'||typeof document==='undefined'||document.visibilityState!=='hidden');
        if(isCurrent()&&completeAgenda&&nextState&&nextProfile?.onboarded_at&&nextProfile.nags_enabled&&cueForeground()){
          const client=supabase;
          const cueKind:CompletionCueReadKind=lateCompletionClock(getNow(),activeTimezone)?'late':'timed';
          const plan=planCompletionCueRead(mergedOccurrences,getNow(),occurrenceDate,activeTimezone,cueKind,nextState?.cooldown_until);
          if(plan){
            const readCue=async(deferred:boolean)=>{
              if(!isCurrent()||calendarChangeRef.current||!cueForeground())return;
              if(deferred){
                const data=latestRef.current;
                if(data.loading||data.busy||!taskSnapshotReadyRef.current||!data.profile?.nags_enabled||data.profile.timezone!==activeTimezone)return;
                const confirmed=planCompletionCueRead(data.occurrences,getNow(),occurrenceDate,activeTimezone,cueKind,data.userState?.cooldown_until);
                if(!confirmed||confirmed.delayMs!==0||confirmed.markAt!==plan.markAt||confirmed.occurrenceId!==plan.occurrenceId)return;
              }
              const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),5000);
              try{
                const rpc=cueKind==='late'?'late_completion_snapshot':'timed_completion_snapshot';
                const {data,error}=await client.rpc(rpc,{expected_owner:session.user.id,expected_zone:activeTimezone,expected_today:occurrenceDate}).abortSignal(abort.signal);
                if(isCurrent()&&!error&&!abort.signal.aborted){
                  if(cueKind==='late')lateCompletionSnapshot.current=parseLateCompletionSnapshot(data,session.user.id,occurrenceDate,activeTimezone);
                  else {
                    timedCompletionSnapshot.current=parseTimedCompletionSnapshot(data,session.user.id,occurrenceDate,activeTimezone);
                    calmReturnSnapshot.current=parseCalmReturnSnapshot(data,session.user.id,occurrenceDate,activeTimezone);
                  }
                  if(lateCompletionSnapshot.current||timedCompletionSnapshot.current||calmReturnSnapshot.current)runDueTaskCheck();
                }
              }catch{/* Optional cue fails quiet; Agenda and its reward are unaffected. */}finally{clearTimeout(timer);}
            };
            if(plan.delayMs>0){
              completionCueReadTimer.current=setTimeout(()=>{
                completionCueReadTimer.current=null;void readCue(true);
              },plan.delayMs);
            }else void readCue(false);
          }
        }
        // Run task_due check after load/task change
        if (isCurrent()&&completeAgenda){taskSnapshotReadyRef.current=true;moveSnapshotReadyRef.current=true;runDueTaskCheck(mergedOccurrences,nextProfile,nextState,currentPrayerRows,mergedRows,(nextProfile?.evening_review_time??null)===(verifiedProfile?.evening_review_time??null),morningVerified);}
      } catch (err) {
        if (isCurrent()) setError(formatError(err, 'Failed to load your tasks.'));
      } finally {
        if (isCurrent()){
          // A refresh may stop before reaching the progression read (for
          // example, a disconnected profile request). Do not show old
          // balances as current or play a cue based on default numbers.
          if(!progressionVerified){progressionReadReadyRef.current=false;setUserState(null);setProgressionRules(null);clearActiveNag();}
          setLoading(false);setAgendaUnavailable(!completeAgenda);
        }
      }
    },
    [session.user.id, runDueTaskCheck,applyConfirmedLockResult,agendaReadback.persist,clearActiveNag]
  );

  refreshDataRef.current = refreshData;

  // Initial load
  useEffect(() => {
    void refreshData();
  }, [refreshData]);
  const previousTaskPhoneAlert=useRef(taskPhoneAlert);
  useEffect(()=>{
    const previous=previousTaskPhoneAlert.current;previousTaskPhoneAlert.current=taskPhoneAlert;
    if(Platform.OS==='web'||taskPhoneAlert===null||previous===taskPhoneAlert)return;
    const current=()=>refreshOwnerMounted.current&&latestTaskPhoneAlert.current===taskPhoneAlert;
    if(!taskPhoneAlert){
      // Pausing is effective even if the network or Agenda is unavailable.
      void clearTaskReminders(current).catch(()=>{if(current())setError('Could not pause old task alerts. Refresh to retry.');});
    }else void refreshDataRef.current?.({silent:true});
  },[taskPhoneAlert]);

  useEffect(()=>{
    if(nagHistoryStatus!=='partial'&&nagHistoryStatus!=='error')return;
    let inFlight=false;
    const timer=setInterval(()=>{
      if(isAppForeground()&&!inFlight){
        inFlight=true;void Promise.resolve(refreshDataRef.current?.({silent:true})).finally(()=>{inFlight=false;});
      }
    },nagHistoryStatus==='partial'?5000:60000);
    return()=>clearInterval(timer);
  },[nagHistoryStatus]);

  const recordScreenSeen=useCallback((screen:string)=>{
    const at=getNow(),id=Crypto.randomUUID();
    controllerRef.current.recordScreenViewed(screen,at,id);
    void logEvent(session.user.id,'screen_viewed',{screen},screen,{clientEventId:id,occurredAt:at.toISOString()}).catch(()=>{});
  },[getNow,session.user.id]);
  useEffect(()=>{recordScreenSeen(currentScreen);},[currentScreen,recordScreenSeen]);

  // 30s tick + app/window focus check for task_due nags while app is open
  useEffect(() => {
    const refreshOnDateChange=()=>{
      const loadedDay=loadedAgendaDateRef.current;
      const zone=latestRef.current.profile?.timezone;
      if(loadedDay && zone && localDateForTimezone(zone,getNow())!==loadedDay){
        // Never evaluate yesterday's occurrences as today's work. The regular
        // refresh closes old days and prepares the new rolling week.
        void refreshDataRef.current?.();
        return true;
      }
      return false;
    };
    const interval = setInterval(() => {
      if(!refreshOnDateChange())runDueTaskCheck();
    }, 30_000);

    const appSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        recordScreenSeen(latestRef.current.screen);
        if(refreshOnDateChange())return;
        // Native re-entry needs a fresh canonical read first, not a claim
        // immediately invalidated by its own refresh generation.
        if (Platform.OS !== 'web') void refreshDataRef.current?.({silent: true});
        else runDueTaskCheck();
      }else {claimSurfaceEpoch.current++;heldTaskReminders.current=[];heldRequireRefresh.current=false;clearActiveNag();}
    });

    const handleWebFocus = () => {
      if(!refreshOnDateChange())runDueTaskCheck();
    };
    const handleWebVisibility=()=>{
      if(document.visibilityState==='hidden'){claimSurfaceEpoch.current++;heldTaskReminders.current=[];heldRequireRefresh.current=false;clearActiveNag();}
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('focus', handleWebFocus);
      document.addEventListener('visibilitychange',handleWebVisibility);
    }

    return () => {
      clearInterval(interval);
      appSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('focus', handleWebFocus);
        document.removeEventListener('visibilitychange',handleWebVisibility);
      }
    };
  }, [runDueTaskCheck,getNow,clearActiveNag,recordScreenSeen]);

  useEffect(()=>{runDueTaskCheck();},[currentScreen,nagsSuspended,inAppPaused,busy,runDueTaskCheck,rhythmProtection?.ready,rhythmProtection?.rows]);

  // 1-second ticker whenever any task lock or shutdown cooldown is active so
  // countdowns tick live and auto-unlock the instant the timer expires.
  const hasActiveLockOrCooldown =
    controllerRef.current.getCooldownUntil(nowTick) !== null ||
    occurrences.some((o) => controllerRef.current.isTaskLocked(o.task_id, nowTick));

  useEffect(() => {
    if (!hasActiveLockOrCooldown) return;
    const timer = setInterval(() => {
      setNowTick(getNow());
    }, 1000);
    return () => clearInterval(timer);
  }, [hasActiveLockOrCooldown]);

  const applyServerShutdown=useCallback(async(reason:string)=>{
    if(!supabase||shutdownInFlightRef.current||controllerRef.current.getCooldownUntil(getNow())||
      (reason!=='dev_test'&&!toEngineState(latestRef.current.profile,latestRef.current.userState).nags_enabled))return;
    shutdownInFlightRef.current=true;
    try{
      const receipt=await confirmShutdown(session.user.id,{id:Crypto.randomUUID(),reason,requestedAt:getNow().toISOString()});
      if(!refreshOwnerMounted.current)return;
      if((receipt.outcome==='started'||receipt.outcome==='active')&&receipt.cooldown_until){
        const until=new Date(receipt.cooldown_until);
        if(until>getNow()){
          controllerRef.current.setCooldownUntil(until);
          if(receipt.outcome==='started')controllerRef.current.recordShutdownReceipt(receipt.request_id,receipt.server_now,receipt.cooldown_until);
          setUserState(prev=>prev?{...prev,cooldown_until:receipt.cooldown_until,shutdowns_today:receipt.shutdowns_today}:prev);
          clearActiveNag();setNowTick(getNow());
        }
      }
      // A recovered receipt can precede another device's later state. Fetch
      // the current authoritative countdown rather than extending an old one.
      await refreshData({silent:true});
    }catch(err){if(refreshOwnerMounted.current)setError(formatError(err,'Could not confirm X’s cooldown. The planner is still available.'));}
    finally{shutdownInFlightRef.current=false;}
  },[getNow,clearActiveNag,refreshData,session.user.id]);
  applyShutdownRef.current=applyServerShutdown;

  type CapturedPoke={at:Date;id:string;screen:string};
  const pokeBurstRef = useRef<PokeBurst<CapturedPoke> | null>(null);
  useEffect(() => {
    const silent=(taps:CapturedPoke[])=>{if(!taps.length)return;const latest=latestRef.current;controllerRef.current.recordPokeBurst({taps:taps.map(tap=>tap.at),tapIds:taps.map(tap=>tap.id),reply:false,now:getNow(),screen:taps[0].screen,state:toEngineState(latest.profile,latest.userState),tasks:toTaskContexts(latest.occurrences)});};
    const burst = new PokeBurst<CapturedPoke>((taps) => {
      const latest = latestRef.current;
      if (latest.screen !== currentScreen || !isAppForeground()) {silent(taps);return;}
      const now = getNow();
      const controller = controllerRef.current;
      const nag = controller.recordPokeBurst({
        taps:taps.map(tap=>tap.at),tapIds:taps.map(tap=>tap.id),
        now,
        screen: currentScreen,
        directOnly:latest.inAppPaused,
        state: toEngineState(latest.profile, latest.userState),
        tasks: toTaskContexts(latest.occurrences),
      });
      presentNag(nag, currentScreen);
      if (currentScreen !== 'room' && toEngineState(latest.profile,latest.userState).nags_enabled===true && controller.shouldTriggerShutdown(now)) {
        void applyServerShutdown('poke_spam').catch((err) => {
          setError(formatError(err, 'Could not update X’s cooldown.'));
        });
      }
    });
    pokeBurstRef.current = burst;
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') silent(burst.takePending());
    });
    return () => {
      appState.remove();
      silent(burst.takePending());
      pokeBurstRef.current = null;
    };
  }, [applyServerShutdown, currentScreen, getNow, presentNag]);

  const pokeX = useCallback(async () => {
    if(controllerRef.current.getCooldownUntil(getNow()))return;
    const { screen } = latestRef.current;
    const tap={at:getNow(),id:Crypto.randomUUID(),screen};
    pokeBurstRef.current?.add(tap);
    try {
      await logEvent(session.user.id,'x_poked', { count: 1 }, screen,{clientEventId:tap.id,occurredAt:tap.at.toISOString()});
    } catch (err) {
      setError(formatError(err, 'Failed to record the poke.'));
    }
  }, [getNow,session.user.id]);

  const toggleOccurrence = useCallback(
    async (occurrence: HomeTaskItem) => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return;
      }

      const now = getNow();
      if (controllerRef.current.isTaskLocked(occurrence.task_id, now)) {
        setError(`Marking "${occurrence.title}" is temporarily locked.`);
        return;
      }

      // A physical tap that happened moments before marking work is still a tap,
      // but its delayed line must not show up in response to a task completion.
      const taps = pokeBurstRef.current?.takePending() ?? [];
      if (taps.length) {
        const {screen, profile, userState, occurrences:active} = latestRef.current;
        controllerRef.current.recordPokeBurst({
          taps:taps.map(tap=>tap.at),tapIds:taps.map(tap=>tap.id), now, screen:taps[0].screen, reply:false, state:toEngineState(profile,userState),tasks:toTaskContexts(active),
        });
      }
      if (activeRuleIdRef.current?.startsWith('A1_poke_')) {
        clearActiveNag();
      }

      setBusy(true);
      setError(null);
      try {
        const nextStatus: 'done' | 'pending' = occurrence.status === 'done' ? 'pending' : 'done';
        const clientEventId = Crypto.randomUUID(),revertEventId=Crypto.randomUUID();

        // Server RPC transactionally logs task_completed / task_uncompleted once.
        const { error: rpcError } =
          occurrence.status === 'done'
            ? await supabase.rpc('uncomplete_occurrence', {
                p_occurrence_id: occurrence.id,
                p_client_event_id: clientEventId,
              })
            : await supabase.rpc('complete_occurrence', {
                p_occurrence_id: occurrence.id,
                p_client_event_id: clientEventId,
              });

        if (rpcError) {
          setError(rpcError.message);
          return;
        }

        if (nextStatus === 'done') {
          if(activeNagRef.current?.nag.task_id===occurrence.task_id)clearActiveNag();
          try {
            await cancelTaskReminders(occurrence.task_id, occurrence.id);
          } catch (reminderError) {
            setError(`Task updated, but reminder cancel failed: ${formatError(reminderError)}`);
          }
        }

        // Feed the toggle into the in-memory rules engine (without double-logging to DB)
        const updatedTasks = latestRef.current.occurrences.map((item) =>
          item.id === occurrence.id ? { ...item, status: nextStatus } : item
        );
        const { nag, lockedUntil } = controllerRef.current.recordTaskToggle({
          taskId: occurrence.task_id,
          occurrenceId: occurrence.id,
          taskTitle: occurrence.title,
          nextStatus,clientEventId,revertEventId,
          now: getNow(),
          screen: latestRef.current.screen,
          state: toEngineState(latestRef.current.profile, latestRef.current.userState),
          tasks: toTaskContexts(updatedTasks),
        });

        if(lockedUntil){
          try{
            const confirmed=await confirmToggleLock(session.user.id,{
              triggerEventId:clientEventId,occurrenceId:occurrence.id,revertEventId,taskId:occurrence.task_id,
            });
            applyConfirmedLockResult(confirmed);
            if(confirmed.outcome!=='locked')setError('The task changed before its lock could be confirmed. Agenda will refresh.');
          }catch(err){
            const message=formatError(err,'Could not confirm the task lock. Check Agenda; a saved recovery request will retry.');
            if(message.includes('Nothing was sent.'))controllerRef.current.clearTaskLock(occurrence.task_id);
            setError(message);
          }
          setNowTick(getNow());
          if(toEngineState(latestRef.current.profile,latestRef.current.userState).nags_enabled===true&&controllerRef.current.shouldTriggerShutdown(getNow())){
            await applyServerShutdown('repeat_flip_lock');
          }
        }

        if (nag) {
          presentNag(nag, latestRef.current.screen);
        }

        await refreshData({ silent: true });
      } catch (err) {
        setError(formatError(err, 'Failed to update task.'));
      } finally {
        setBusy(false);
      }
    },
    [applyServerShutdown, clearActiveNag, getNow, presentNag, refreshData,applyConfirmedLockResult,session.user.id]
  );

  const createTask = useCallback(
    async (input: CreateTaskInput): Promise<boolean> => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return false;
      }

      const trimmedTitle = input.title.trim();
      if (!trimmedTitle || !Number.isInteger(input.effort) || input.effort < 1 || input.effort > 5) {
        setError('Enter a title and effort from 1 to 5.');
        return false;
      }

      const days = input.kind==='routine' ? normalizeRoutineDays(input.routineDays ?? [...ISO_WEEKDAYS]) : null;
      if (input.kind==='routine' && !days) {setError('Choose at least one valid repeat day.');return false;}
      setBusy(true);
      setError(null);
      try {
        const today = localDateForTimezone(timezone,getNow());
        const expected=input.calendarReview??{day:today,timeZone:timezone};
        if(expected.day!==today||expected.timeZone!==timezone){setError('Your calendar changed. Close this form and review the task again.');return false;}
        const { error: rpcError } = await supabase.rpc('create_reviewed_task', {
          p_expected_timezone:expected.timeZone,p_expected_day:expected.day,
          p_title: trimmedTitle,
          p_kind: input.kind,
          p_effort: input.effort,
          p_important: input.important,
          p_schedule_time: input.scheduleTime.trim() || null,
          p_duration_min: input.durationMinutes ?? null,
          p_recurrence: days ? { days } : null,
          p_occurrence_date: input.kind === 'one_off' ? today : null,
        });

        if (rpcError) {
          setError(rpcError.message);
          return false;
        }

        void logEvent(
          session.user.id,'task_created',
          { title: trimmedTitle, kind: input.kind, effort: input.effort, important: input.important },
          latestRef.current.screen
        ).catch(()=>{});
        await refreshData({ silent: true });
        return true;
      } catch (err) {
        setError(formatError(err, 'Failed to create task.'));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refreshData, timezone,getNow,session.user.id]
  );

  const reviewRoutineProjection=useCallback(async(request:ReviewedTaskCreation):Promise<RoutineEditProjection|null>=>{
    if(!supabase||!request.task.series||!validReviewedTaskCreation(request,session.user.id))return null;
    try{
      const {data,error}=await supabase.rpc('review_routine_edit_projection',{expected_owner:request.owner,expected_zone:request.zone,expected_today:request.day,p_review:request.task});
      const active=await supabase.auth.getSession();
      return error||active.error||active.data.session?.user.id!==request.owner?null:parseRoutineEditProjection(data,request);
    }catch{return null;}
  },[session.user.id]);

  const reviewedTaskConflict=useRef<{id:string;owner:string;day:string}|null>(null);
  const rememberReviewedTaskConflict=(data:unknown,request:ReviewedTaskCreation,outcome:ReviewedTaskCreationOutcome|null)=>{
    const day=(data as {conflict_day?:unknown}|null)?.conflict_day;
    reviewedTaskConflict.current=outcome==='conflict'&&typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)?{id:request.id,owner:request.owner,day}:null;
  };
  const reviewedTaskConflictMessage=(request:ReviewedTaskCreation)=>{
    const match=reviewedTaskConflict.current;
    return match?.id===request.id&&match.owner===request.owner?'This time overlaps a saved scheduled task or routine near '+match.day+'.':undefined;
  };
  const submitReviewedTaskCreation=useCallback(async(request:ReviewedTaskCreation):Promise<ReviewedTaskCreationOutcome|null>=>{
    if(!supabase||!validReviewedTaskCreation(request,session.user.id))return null;
    try{
      const {data,error}=await supabase.rpc(request.task.distinct_title?'save_reviewed_learning_task_creation':'save_reviewed_task_creation',{
        expected_owner:request.owner,expected_zone:request.zone,expected_today:request.day,
        p_request_id:request.id,p_review:request.task,
      });
      if(error)return null;
      const outcome=parseReviewedTaskCreationReceipt(data,request);rememberReviewedTaskConflict(data,request,outcome);
      if(outcome==='saved')await refreshData({silent:true});
      return outcome;
    }catch{return null;}
  },[session.user.id,refreshData]);

  const checkReviewedTaskCreation=useCallback(async(request:ReviewedTaskCreation):Promise<ReviewedTaskCreationOutcome|null>=>{
    if(!supabase||!validReviewedTaskCreation(request,session.user.id))return null;
    try{const {data,error}=await supabase.rpc('reviewed_task_creation_status',{expected_owner:request.owner,p_request_id:request.id});
      const outcome=error?null:parseReviewedTaskCreationReceipt(data,request);rememberReviewedTaskConflict(data,request,outcome);if(outcome==='saved')await refreshData({silent:true});return outcome;
    }catch{return null;}
  },[session.user.id,refreshData]);
  const cancelReviewedTaskCreation=useCallback(async(request:ReviewedTaskCreation):Promise<ReviewedTaskCreationOutcome|null>=>{
    if(!supabase||!validReviewedTaskCreation(request,session.user.id))return null;
    try{const {data,error}=await supabase.rpc('cancel_reviewed_task_creation',{expected_owner:request.owner,expected_zone:request.zone,expected_today:request.day,p_request_id:request.id,p_review:request.task});
      const outcome=error?null:parseReviewedTaskCreationReceipt(data,request);if(outcome==='saved')await refreshData({silent:true});return outcome;
    }catch{return null;}
  },[session.user.id,refreshData]);

  const submitReviewedTaskBatch=useCallback(async(batch:ChatTaskBatch):Promise<'saved'|'stale'|'unconfirmed'>=>{
    if(!supabase || !validateChatTaskBatch(batch) || batch.calendar&&batch.calendar.owner!==session.user.id) {setError('The task review is invalid.');return 'unconfirmed';}
    setBusy(true);setError(null);
    try {
      const {data,error:rpcError}=await supabase.rpc('create_chat_task_batch',{
        p_expected_owner:session.user.id,p_request_id:batch.id,p_rows:batch.rows,
        p_expected_zone:batch.calendar?.zone??null,p_expected_day:batch.calendar?.day??null,
      });
      if(rpcError){
        // The canonical RPC checks an existing receipt before rejecting
        // outdated dates. This exact rejection therefore proves no batch
        // was committed, even after a lost response and midnight rollover.
        if(rpcError.code==='40001'&&/saved calendar changed|saved task batch has no verified calendar/i.test(rpcError.message)||rpcError.code==='22023'&&(/Choose a date from today|starter routine begins on the current profile date/i.test(rpcError.message))){
          setError(rpcError.message);return 'stale';
        }
        throw rpcError;
      }
      if(!Array.isArray(data?.task_ids) || data.task_ids.length!==batch.rows.length ||
        new Set(data.task_ids).size!==batch.rows.length || data.task_ids.some((id:unknown)=>typeof id!=='string'))
        throw new Error('The server did not confirm every task.');
      await refreshData({silent:true});
      return 'saved';
    } catch(err) {
      setError(formatError(err,'Could not confirm the reviewed tasks. Retry the same review.'));
      return 'unconfirmed';
    } finally {setBusy(false);}
  },[refreshData,session.user.id]);
  const createChatTaskBatch=useCallback(async(batch:ChatTaskBatch)=>
    (await submitReviewedTaskBatch(batch))==='saved',[submitReviewedTaskBatch]);

  const importGuestTask=useCallback(async(review:GuestImportReview):Promise<boolean>=>{
    if(!supabase||review.accountId!==session.user.id){setError('Open the reviewed account before importing.');return false;}
    setBusy(true);setError(null);
    try{
      const t=review.task,payload=guestImportPayload(review);
      const {data:receipt,error:rpcError}=await supabase.rpc('import_guest_plan_v2',{
        p_expected_owner:review.accountId,p_expected_timezone:review.zone,p_expected_day:review.reviewedDay,p_import_id:t.id,
        p_title:payload.title,p_kind:payload.kind,p_effort:payload.effort,p_important:payload.important,
        p_schedule_time:payload.schedule_time,p_duration_min:payload.duration_min,p_recurrence:payload.recurrence,p_occurrence_date:payload.occurrence_date
      });
      if(rpcError)throw rpcError;
      if(!verifiedGuestImportReceipt(receipt,review))throw Error('The server did not confirm the exact local task.');
      const auth=await supabase.auth.getSession();
      if(auth.error||auth.data.session?.user.id!==review.accountId)throw Error('The account changed. Recover this exact import after signing in again.');
      await refreshData({silent:true});return true;
    }catch(err){setError(formatError(err,'Failed to confirm the offline task. The local copy was kept.'));return false;}
    finally{setBusy(false);}
  },[refreshData,session.user.id]);
  const checkGuestImport=useCallback(async(review:GuestImportReview):Promise<'confirmed'|'not_found'|'blocked'>=>{
    if(!supabase||review.accountId!==session.user.id)return 'blocked';
    setBusy(true);setError(null);
    try{
      const {data:receipt,error}=await supabase.rpc('check_guest_plan_import_v2',{p_expected_owner:review.accountId,p_import_id:review.task.id,p_request:guestImportPayload(review)});
      const auth=await supabase.auth.getSession();
      if(error||auth.error||auth.data.session?.user.id!==review.accountId||receipt?.owner_id!==review.accountId||receipt?.import_id!==review.task.id)throw Error('The server review could not be confirmed.');
      if(receipt.status==='confirmed'&&verifiedGuestImportReceipt(receipt,review)){await refreshData({silent:true});return 'confirmed';}
      if(receipt.status==='not_found')return 'not_found';
      setError('An older or changed import receipt exists. Keep this local task and review your account Agenda; do not create a duplicate.');
      return 'blocked';
    }catch(err){setError(formatError(err,'Could not verify the pending import. The local copy remains.'));return 'blocked';}
    finally{setBusy(false);}
  },[refreshData,session.user.id]);


  const moveTask = useCallback(async (task: HomeTaskItem, day: string, time: string, studyBlocks: StudyBlock[]) => {
    if (!supabase) return 'Couldn’t connect. Nothing was moved.';
    setBusy(true);
    setError(null);
    try {
      const repair=task.kind==='routine'&&taskClockNeedsReview(task);
      if(task.kind==='routine'&&(!repair||day!==task.occurrence_date))return 'Only a pending routine entry with a clock needing review can be repaired. Its date stays the same.';
      const {data,error} = repair?await supabase.rpc('repair_routine_occurrence_clock',{
        p_occurrence_id:task.id,p_expected_clock:task.schedule_time,
        p_expected_duration:task.duration_min??null,p_expected_day:task.occurrence_date,p_expected_timezone:timezone,
        p_time:time,p_study_blocks:studyBlocks.map(({starts_at,ends_at})=>({starts_at,ends_at})),
      }):await supabase.rpc('move_reviewed_one_off_task', {
        p_expected_timezone:timezone,p_review_day:localDateForTimezone(timezone,getNow()),
        p_occurrence_id: task.id, p_expected_at: task.scheduled_at ?? null,
        p_expected_duration: task.duration_min ?? null, p_expected_day: task.occurrence_date,
        p_target_day: day, p_time: time, p_study_blocks: studyBlocks.map(({starts_at,ends_at})=>({starts_at,ends_at})),
      });
      if (error) return 'Couldn’t confirm the move. Refresh Agenda to check the saved time before trying again.';
      const outcome = data?.outcome as string;
      if ((outcome === 'moved' || outcome === 'unchanged') && typeof data?.scheduled_at === 'string' && data?.occurrence_date === day) {
        const scheduledAt = data.scheduled_at as string;
        const updated = {...task,scheduled_at:scheduledAt,schedule_time:time,occurrence_date:day,clock_override:repair||task.clock_override};
        const isToday = day === localDateForTimezone(timezone,getNow());
        const without = (items: HomeTaskItem[]) => items.filter(item=>item.id!==task.id);
        setOccurrences(current => isToday ? [...without(current),updated] : without(current));
        setUpcomingOccurrences(current => isToday ? without(current) : [...without(current),updated]);
        if (outcome === 'moved') {
          void logEvent(session.user.id,'task_rescheduled',{task_id:task.task_id,from:task.scheduled_at ?? null,to:scheduledAt,from_day:task.occurrence_date,to_day:day},latestRef.current.screen).catch(()=>{});
        }
        await refreshData({silent:true});
        return null;
      }
      if (outcome === 'conflict') return 'That time overlaps another Agenda task. Pick another time.';
      if (outcome === 'study_conflict') return 'That time overlaps a timed study session. Pick another time.';
      if (outcome === 'time') return 'Pick a future time that leaves enough time to finish that day.';
      if (outcome === 'day') return 'Choose a day in the next seven days, including today.';
      if (outcome === 'duration') return 'Add an estimated duration in Edit first.';
      if (outcome === 'closed') return 'That day is closed. Your old plan was kept.';
      if (outcome === 'stale') return 'This task changed. Close this form, refresh Agenda, then try again.';
      if (outcome === 'locked') return 'This task is temporarily locked. Try again when it unlocks.';
      return 'This task can no longer be moved. Refresh Agenda.';
    } catch {
      return 'Couldn’t confirm the move. Refresh Agenda to check the saved time before trying again.';
    } finally { setBusy(false); }
  },[getNow,refreshData,timezone,session.user.id]);

  const editTask = useCallback(
    async (task: EditableTask, input: CreateTaskInput): Promise<boolean> => {
      const taskId=task.task_id;
      if (!supabase) return false;
      if(task.kind!=='routine'){setError('Open a fresh reviewed edit for a pending one-off task. Completed records stay unchanged.');return false;}
      const title = input.title.trim();
      if (!title || !Number.isInteger(input.effort) || input.effort < 1 || input.effort > 5) {
        setError('Enter a title and effort from 1 to 5.');
        return false;
      }
      setBusy(true);
      setError(null);
      try {
        const changes = {
          title, effort: input.effort, important: input.important,
          duration_min: input.durationMinutes ?? null,
        };
        if(task.kind==='routine'){
          const days=normalizeRoutineDays(input.routineDays);
          if(!days) throw new Error('Choose at least one valid repeat day.');
          if(!input.routineReview)throw new Error('Close the routine editor and reopen the schedule review.');
          const savedClock=task.routineScheduleTime!==undefined?task.routineScheduleTime:task.schedule_time??null;
          // Leave legacy seconds untouched if the displayed HH:MM did not change.
          const newClock=input.scheduleTime===savedClock?.slice(0,5)?savedClock:input.scheduleTime||null;
          const {data,error:editError}=await supabase.rpc('edit_reviewed_routine_clock',{
            p_task_id:taskId,p_expected:{title:task.title,effort:task.effort,important:task.important,
              duration_min:task.duration_min??null,days:task.routineDays??null,clock:savedClock},
            p_expected_timezone:input.routineReview.timeZone,p_expected_day:input.routineReview.day,
            p_title:title,p_effort:input.effort,p_important:input.important,p_duration_min:input.durationMinutes??null,p_days:days,p_clock:newClock,
          });
          if(editError) throw editError;
          if(data!=='saved') throw new Error('This routine changed. Close the form, refresh Agenda, and try again.');
        }
        setOccurrences((existing) => existing.map((item) => item.task_id === taskId
          ? { ...item, ...changes } : item));
        void logEvent(session.user.id,'task_edited', { task_id: taskId }, latestRef.current.screen).catch(() => {});
        await refreshData({ silent: true });
        return true;
      } catch (err) {
        setError(formatError(err, 'Failed to save task changes.'));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refreshData,session.user.id]
  );

  const stopReviewedRoutine=useCallback(async(review:ReviewedRoutineStop):Promise<RoutineStopOutcome>=>{
    if(!supabase||review.owner!==session.user.id||!refreshOwnerMounted.current)return 'changed';
    const client=supabase;
    setBusy(true);setError(null);
    try{
      const before=await client.auth.getSession();
      if(before.error||before.data.session?.user.id!==review.owner||!refreshOwnerMounted.current)return 'changed';
      const response=await client.rpc('stop_reviewed_routine',{expected_owner:review.owner,expected_zone:review.zone,expected_today:review.day,p_request_id:review.requestId,p_source:review.source});
      const after=await client.auth.getSession();
      if(after.error||after.data.session?.user.id!==review.owner||!refreshOwnerMounted.current)return 'uncertain';
      if(response.error)return 'uncertain';
      const outcome=parseRoutineStopReceipt(response.data,review);
      if(outcome==='uncertain')return outcome;
      let warning='';
      if(outcome==='stopped'){
        try{await cancelTaskReminders(review.source.id);}catch{warning='Routine stopped, but phone reminders could not be cleared. Refresh to retry.';}
      }
      await refreshData({silent:true}).catch(()=>{});
      if(warning&&refreshOwnerMounted.current)setError(warning);
      return outcome;
    }catch{return 'uncertain';}
    finally{if(refreshOwnerMounted.current)setBusy(false);}
  },[refreshData,session.user.id]);

  const deleteTask = useCallback(
    async (taskId: string) => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return;
      }

      setBusy(true);
      setError(null);
      try {
        // delete_task RPC logs task_deleted once server-side.
        const { error: rpcError } = await supabase.rpc('delete_task', {
          p_task_id: taskId,
          p_client_event_id: Crypto.randomUUID(),
        });

        if (rpcError) {
          setError(rpcError.message);
          return;
        }

        try {
          await cancelTaskReminders(taskId);
        } catch (reminderError) {
          setError(`Task deleted, but reminder cancel failed: ${formatError(reminderError)}`);
        }

        await refreshData({ silent: true });
      } catch (err) {
        setError(formatError(err, 'Failed to delete task.'));
      } finally {
        setBusy(false);
      }
    },
    [refreshData]
  );

  const completeOnboarding = useCallback(
    async (input: { displayName: string; gender: GenderOption; prayersEnabled: boolean; timezone:string; nagsEnabled:boolean; quietHoursStart:string;quietHoursEnd:string }): Promise<boolean> => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return false;
      }

      const validation=validateOnboardingPreferences(input);
      if(validation){setError(validation);return false;}
      setBusy(true);
      setError(null);
      try {
        const client=supabase,owner=session.user.id;
        const before=await client.auth.getSession();
        if(before.error||before.data.session?.user.id!==owner){setError('Your account changed. Open setup again.');return false;}
        const completedAt=new Date().toISOString();
        const { data:updated,error: updateErr } = await client
          .from('profiles')
          .update({
            display_name: input.displayName || null,
            gender: input.gender,
            timezone: input.timezone.trim(),
            nags_enabled:input.nagsEnabled,
            quiet_hours_start:input.quietHoursStart?input.quietHoursStart+':00':null,
            quiet_hours_end:input.quietHoursEnd?input.quietHoursEnd+':00':null,
            prayer_location: { method: 1, school: 1, ...latestRef.current.profile?.prayer_location, enabled: input.prayersEnabled },
            onboarded_at: completedAt,
          })
          .eq('user_id',owner).is('onboarded_at',null).select('user_id,onboarded_at,nags_enabled').maybeSingle();
        const after=await client.auth.getSession();
        if(after.error||after.data.session?.user.id!==owner){setError('Your account changed. Setup was not confirmed on this device.');return false;}

        if (updateErr) {
          setError(updateErr.message);
          return false;
        }

        if(!updated){
          // A stale setup or an earlier lost response must never overwrite a
          // completed profile or request a new permission. Read the account's
          // current choices, then let Settings be the explicit edit surface.
          await refreshData({silent:true});
          setError('Setup may already be completed. Your saved account choices were not replaced.');
          return false;
        }
        if(updated.user_id!==owner||Date.parse(updated.onboarded_at??'')!==Date.parse(completedAt)||updated.nags_enabled!==input.nagsEnabled){
          setError('Setup could not be confirmed. Try again.');return false;
        }
        if(input.nagsEnabled && Platform.OS!=='web')await requestNotificationPermissions().catch(()=>false);
        await refreshData({ silent: true });
        return true;
      } catch (err) {
        setError(formatError(err, 'Failed to save onboarding.'));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refreshData, session.user.id]
  );

  const applyProfileTimezone=useCallback(async(snapshot:CloudTimezoneReview,requestId:string):Promise<'applied'|'stale'|'blocked'|'unconfirmed'>=>{
    if(!supabase||calendarChangeRef.current||snapshot.owner!==session.user.id)return 'unconfirmed';
    calendarChangeRef.current=true;setCalendarChanging(true);setBusy(true);
    // Invalidate earlier refreshes so no old calendar generation can enqueue
    // reminders after the reviewed transaction commits.
    refreshVersion.current++;taskSnapshotReadyRef.current=false;prayerDataReadyRef.current=false;
    let outcome:'applied'|'stale'|'blocked'|'unconfirmed'='unconfirmed';
    try{
      const {data:receipt,error}=await supabase.rpc('apply_reviewed_profile_timezone',{
        p_expected_owner:session.user.id,p_request_id:requestId,p_expected_revision:snapshot.reviewRevision,p_target_zone:snapshot.targetZone,
      });
      if(!error&&receipt?.outcome==='applied'&&receipt.owner===session.user.id&&receipt.requestId===requestId&&
        receipt.reviewRevision===snapshot.reviewRevision&&receipt.oldZone===snapshot.profileZone&&receipt.newZone===snapshot.targetZone){
        outcome='applied';
        // Disable stale scheduled task alarms after a confirmed save, then
        // rebuild exact new schedules from canonical refresh. Medication
        // alarms stay pinned; study alerts reconcile on the profile change.
        setProfile(old=>old?{...old,timezone:snapshot.targetZone,legacy_medication_zone:old.legacy_medication_zone??old.timezone,
          prayer_location:{...(old.prayer_location??{}),enabled:false,timezone_review_required:true}}:old);
        setTimezone(snapshot.targetZone);
        setOccurrences([]);setUpcomingOccurrences([]);setPrayerOccurrences([]);
        try{await clearTaskReminders(()=>refreshOwnerMounted.current);}catch{}
      }else if(!error&&(receipt?.outcome==='stale'||receipt?.outcome==='blocked'))outcome=receipt.outcome;
    }catch{/* Unknown network outcome: reload canonical profile and keep the exact retry key. */}
    finally{
      calendarChangeRef.current=false;
      await refreshData({silent:true});
      if(refreshOwnerMounted.current){setCalendarChanging(false);setBusy(false);}
    }
    return outcome;
  },[refreshData,session.user.id]);

  // A conflict review reads only the current authenticated profile. It
  // neither changes the editor nor writes account/reminder state.
  const readCurrentProfileSettings=useCallback(async(owner:string,expectedZone:string):Promise<import('./profileSettingsConflict').SettingsConflictSnapshot|null>=>{
    if(!supabase||owner!==session.user.id||!refreshOwnerMounted.current)return null;
    try{
      const first=await supabase.auth.getSession();
      if(first.error||first.data.session?.user.id!==owner||!refreshOwnerMounted.current)return null;
      const {data:row,error}=await supabase.from('profiles').select('user_id,display_name,gender,timezone,prayer_location,intensity,nags_enabled,quiet_hours_start,quiet_hours_end,morning_review_time,evening_review_time').eq('user_id',owner).single();
      const after=await supabase.auth.getSession();
      if(error||after.error||after.data.session?.user.id!==owner||!refreshOwnerMounted.current||row?.user_id!==owner||row.timezone!==expectedZone)return null;
      if((row.display_name!==null&&typeof row.display_name!=='string')||!['female','male','unset'].includes(row.gender)||![1,2,3].includes(row.intensity)||typeof row.nags_enabled!=='boolean'||
        (row.prayer_location!==null&&(typeof row.prayer_location!=='object'||Array.isArray(row.prayer_location)))||
        [row.quiet_hours_start,row.quiet_hours_end,row.morning_review_time,row.evening_review_time].some(v=>v!=null&&typeof v!=='string'))return null;
      const baseline:ProfileSettingsBaseline={display_name:row.display_name,gender:row.gender as GenderOption,prayer_location:row.prayer_location as PrayerLocationConfig,
        prayersEnabled:row.prayer_location?.enabled!==false,intensity:row.intensity,nags_enabled:row.nags_enabled,
        quiet_hours_start:row.quiet_hours_start??null,quiet_hours_end:row.quiet_hours_end??null,morning_review_time:row.morning_review_time??null,evening_review_time:row.evening_review_time??null};
      return {owner,zone:expectedZone,baseline};
    }catch{return null;}
  },[session.user.id]);

  // Explicitly use a freshly verified, current account snapshot in the local
  // canonical profile. This is not a server save or a permission request.
  const adoptCurrentProfileSettings=useCallback((snapshot:import('./profileSettingsConflict').SettingsConflictSnapshot)=>{
    if(!refreshOwnerMounted.current||snapshot.owner!==session.user.id||snapshot.zone!==latestRef.current.profile?.timezone)return false;
    const {prayersEnabled:_,...fields}=snapshot.baseline;
    const prayerChanged=JSON.stringify(latestRef.current.profile?.prayer_location??null)!==JSON.stringify(fields.prayer_location??null);
    if(prayerChanged){
      prayerDataReadyRef.current=false;setPrayerPhoneReadVersion(null);setPrayerOccurrences([]);
    }
    setProfile(old=>old&&old.timezone===snapshot.zone?{...old,...fields}:old);
    if(prayerChanged)void refreshData({silent:true});
    return true;
  },[session.user.id,refreshData]);

  const updateProfileSettings = useCallback(
    async (input: {
      displayName: string;
      gender: GenderOption;
      prayersEnabled: boolean;
      intensity: number;
      nagsEnabled: boolean;
      quietHoursStart: string;
      quietHoursEnd: string;
      eveningReviewTime?:string;

      morningReviewTime?:string;

      expectedTimezone?:string;
      baseline:ProfileSettingsBaseline;
    }): Promise<boolean> => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return false;
      }

      if(input.eveningReviewTime!==undefined&&input.eveningReviewTime!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.eveningReviewTime)){
        setError('Choose a valid evening review time, or leave it blank.');return false;
      }
      if(input.morningReviewTime!==undefined&&input.morningReviewTime!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.morningReviewTime)){
        setError('Choose a valid morning check-in time, or leave it blank.');return false;
      }
      if(input.expectedTimezone&&latestRef.current.profile?.timezone!==input.expectedTimezone){
        setError('Your calendar time zone changed. Reopen Settings before saving.');return false;
      }
      const opened=input.baseline;
      const changes:Record<string,unknown>={};
      const conditions:Record<string,unknown>={};
      const setChanged=(key:string,newValue:unknown,oldValue:unknown)=>{
        if(newValue===oldValue)return;
        changes[key]=newValue;
        conditions[key]=oldValue;
      };
      const clock=(value:string)=>value?value+':00':null;
      const clockPart=(value:string|null|undefined)=>value?.slice(0,5)??'';
      // Save only controls deliberately edited by the user, and compare the
      // original server value of each affected field in the same update.
      setChanged('display_name',input.displayName||null,opened.display_name);
      setChanged('gender',input.gender,opened.gender);
      setChanged('intensity',input.intensity,opened.intensity);
      setChanged('nags_enabled',input.nagsEnabled,opened.nags_enabled);
      if(input.prayersEnabled!==opened.prayersEnabled){
        const location=opened.prayer_location??{};
        changes.prayer_location={...location,enabled:input.prayersEnabled,
          method:typeof location.method==='number'?location.method:1,
          school:typeof location.school==='number'?location.school:1};
        conditions.prayer_location=opened.prayer_location??null;
      }
      if(input.quietHoursStart!==clockPart(opened.quiet_hours_start)||input.quietHoursEnd!==clockPart(opened.quiet_hours_end)){
        const quiet=reviewQuietHours(input.quietHoursStart,input.quietHoursEnd);
        if(quiet.error){setError(quiet.error);return false;}
        changes.quiet_hours_start=clock(input.quietHoursStart);
        changes.quiet_hours_end=clock(input.quietHoursEnd);
        conditions.quiet_hours_start=opened.quiet_hours_start;
        conditions.quiet_hours_end=opened.quiet_hours_end;
      }
      if(input.eveningReviewTime!==undefined&&input.eveningReviewTime!==clockPart(opened.evening_review_time)){
        changes.evening_review_time=clock(input.eveningReviewTime);
        conditions.evening_review_time=opened.evening_review_time??null;
      }
      if(input.morningReviewTime!==undefined&&input.morningReviewTime!==clockPart(opened.morning_review_time)){
        changes.morning_review_time=clock(input.morningReviewTime);
        conditions.morning_review_time=opened.morning_review_time??null;
      }
      if(!Object.keys(changes).length){await refreshData({silent:true});return true;}
      setBusy(true);
      setError(null);
      try {
        let checkedUpdate=supabase.from('profiles').update(changes).eq('user_id',session.user.id);
        if(input.expectedTimezone)checkedUpdate=checkedUpdate.eq('timezone',input.expectedTimezone);
        for(const [key,value] of Object.entries(conditions)){
          checkedUpdate=value==null?checkedUpdate.is(key,null):checkedUpdate.eq(key,typeof value==='object'?JSON.stringify(value):value);
        }
        const {data:updated,error:updateErr}=await checkedUpdate.select('user_id').single();

        if (updateErr) {
          setError(updateErr.code==='PGRST116'?'These settings changed on another device. Nothing was saved. Review current settings to keep your unrelated edits, or close and reopen Settings.':updateErr.message);
          return false;
        }

        if (updated?.user_id !== session.user.id) {
          setError('Settings couldn’t be saved. Try again.');
          return false;
        }

        if(changes.nags_enabled===true&&Platform.OS!=='web')await requestNotificationPermissions().catch(()=>false);
        await refreshData({ silent: true });
        return true;
      } catch (err) {
        setError(formatError(err, 'Failed to update settings.'));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refreshData, session.user.id]
  );

  const previewPrayerLocation=useCallback(async(choice:PrayerLocationChoice):Promise<PrayerLocationReview>=>{
    if(!supabase)throw Error('Connect to LifeQuest to review prayer times.');
    const {data:review,error}=await supabase.rpc('review_prayer_location');
    if(error)throw Error(error.message);
    if(review?.user_id!==session.user.id||typeof review.timezone!=='string'||typeof review.day!=='string'||typeof review.today!=='string'||
      review.day<review.today||review.timezone!==latestRef.current.profile?.timezone||
      (review.location!==null&&(typeof review.location!=='object'||Array.isArray(review.location)))){
      throw Error('Your profile or prayer schedule changed. Refresh it and review again.');
    }
    const result=await supabase.functions.invoke('prayer-times',{body:{date:review.day,...choice,expected_owner:session.user.id,expected_zone:review.timezone}});
    if(result.error)throw Error('Could not verify prayer times. Check that the location is in your profile timezone, and try again.');
    const data=result.data;
    const times=checkedPrayerTimings(data?.times,review.day,review.timezone);
    if(!times||data?.date!==review.day||data.lat_rounded!==choice.lat||data.lng_rounded!==choice.lng||data.method!==choice.method||data.school!==choice.school)
      throw Error('The timetable does not match your location and date. Nothing was saved.');
    return {choice,day:review.day,today:review.today,timezone:review.timezone,expectedLocation:review.location,times};
  },[session.user.id]);
  const savePrayerLocation=useCallback(async(review:PrayerLocationReview):Promise<void>=>{
    if(!supabase)throw Error('Connect to LifeQuest to save prayer location.');
    const {choice}=review;
    const {data:receipt,error}=await supabase.rpc('save_reviewed_prayer_location',{
      p_expected_timezone:review.timezone,p_expected_location:review.expectedLocation,p_day:review.day,
      p_lat:choice.lat,p_lng:choice.lng,p_method:choice.method,p_school:choice.school,p_times:review.times,
    });
    if(error){await refreshData({silent:true});throw Error('Location save could not be confirmed. Review the current settings before trying again.');}
    const loc=receipt?.location;
    if(receipt?.user_id!==session.user.id||receipt.day!==review.day||loc?.lat!==choice.lat||loc?.lng!==choice.lng||
       loc?.method!==choice.method||loc?.school!==choice.school||loc?.effective_date!==review.day||
       loc?.enabled!==(review.expectedLocation?.enabled!==false))
      {await refreshData({silent:true});throw Error('The save receipt could not be confirmed. Review your current settings.');}
    await refreshData({silent:true});
  },[refreshData,session.user.id]);

  const togglePrayer = useCallback(
    async (item: PrayerOccurrenceItem) => {
      const currentProfile=latestRef.current.profile,zone=currentProfile?.timezone??'UTC',today=localDateForTimezone(zone,getNow());
      const current=latestRef.current.prayerOccurrences.find(row=>row.id===item.id&&row.occurrence_date===item.occurrence_date&&row.prayer===item.prayer&&row.status===item.status);
      if(!prayerDataReadyRef.current||currentProfile?.prayer_location?.enabled===false||!current||!prayerVisibleOnDay(current,today,zone)){
        setError('Prayer day changed or its schedule is unavailable. Refresh before marking.');return;
      }
      if (!supabase) {
        setError('Supabase client is not configured.');
        return;
      }

      setBusy(true);
      setError(null);
      try {
        const rpcName = item.status === 'done' ? 'unmark_prayer' : 'mark_prayer';
        const { data: rpcData, error: rpcError } = await supabase.rpc(rpcName, {
          p_prayer: item.prayer,
          p_date: item.occurrence_date,
          p_client_event_id: Crypto.randomUUID(),
        });

        if (rpcError) {
          setError(rpcError.message);
          return;
        }

        // Too-early refusal -> E1 / E2 / Day-Lock bubble
        if (rpcName === 'mark_prayer' && rpcData && rpcData.ok === false && rpcData.error === 'too_early') {
          if(item.occurrence_date!==today){await refreshData({silent:true});return;}
          const attempt = Number(rpcData.attempt ?? 1);
          const locked = Boolean(rpcData.locked);
          setPrayerEarlyAttempts(attempt);
          setPrayerDayLocked(locked);
          setPrayerLockedUntil((rpcData.locked_until as string | null) ?? null);

          const nag = controllerRef.current.recordEarlyPrayerMark({
            prayer: item.prayer,
            attempt,
            locked,
            now: getNow(),
            screen: latestRef.current.screen,
            state: toEngineState(latestRef.current.profile, latestRef.current.userState),
            tasks: toTaskContexts(latestRef.current.occurrences),
          });
          presentNag(nag, latestRef.current.screen);
          return;
        }

        // Valid mark -> feed into rules engine for E5 (5 late marks within 1 min)
        if (rpcName === 'mark_prayer' && rpcData && rpcData.ok === true) {
          const nag = controllerRef.current.recordPrayerMarked({
            prayer: item.prayer,prayerDate:item.occurrence_date,
            withinWindow: Boolean(rpcData.within_window),
            now: getNow(),
            screen: latestRef.current.screen,
            state: toEngineState(latestRef.current.profile, latestRef.current.userState),
            tasks: toTaskContexts(latestRef.current.occurrences),
            prayers: latestRef.current.prayerOccurrences,
          });
          presentNag(nag, latestRef.current.screen);
        }

        await refreshData({ silent: true });
      } catch (err) {
        setError(formatError(err, 'Failed to update prayer.'));
      } finally {
        setBusy(false);
      }
    },
    [presentNag, refreshData]
  );

  const simulateEarlyPrayer = useCallback(() => {
    const nag = controllerRef.current.recordEarlyPrayerMark({
      prayer: 'fajr',
      now: getNow(),
      screen: 'home',
      state: toEngineState(latestRef.current.profile, latestRef.current.userState),
      tasks: toTaskContexts(latestRef.current.occurrences),
    });
    presentNag(nag, 'home');
  }, [presentNag]);

  const devUnlockPrayers = useCallback(async () => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    try {
      const today = localDateForTimezone(timezone);
      const { error: rpcErr } = await supabase.rpc('dev_unlock_prayers', { p_date: today });
      if (rpcErr) {
        setError(rpcErr.message);
        return;
      }
      setPrayerDayLocked(false);
      setPrayerLockedUntil(null);
      setPrayerEarlyAttempts(0);
      await refreshData({ silent: true });
    } finally {
      setBusy(false);
    }
  }, [refreshData, timezone]);

  const dismissBubbles = useCallback(() => {
    clearBeatTimers();
    if (activeRuleId) {
      void logEvent(session.user.id,'nag_dismissed', { rule_id: activeRuleId }, latestRef.current.screen).catch(()=>{});
    }
    clearActiveNag();
  }, [activeRuleId, clearBeatTimers, clearActiveNag, session.user.id]);

  const isTaskLocked = useCallback(
    (taskId: string) => {
      return controllerRef.current.isTaskLocked(taskId, nowTick);
    },
    [nowTick]
  );

  const getTaskLockRemainingMs = useCallback(
    (taskId: string) => {
      return controllerRef.current.getTaskLockRemainingMs(taskId, nowTick);
    },
    [nowTick]
  );

  const activeCooldownUntil = controllerRef.current.getCooldownUntil(nowTick);
  const cooldownRemainingMs = activeCooldownUntil && profile?.nags_enabled !== false
    ? Math.max(0, activeCooldownUntil.getTime() - nowTick.getTime())
    : 0;

  const submitReviewedPromise=useCallback(async (request:ReviewedPromiseRequest):Promise<ReviewedPromiseReceipt|null>=>{
    if(!supabase||request.owner!==session.user.id)return null;
    setBusy(true);setError(null);
    try{
      const before=await supabase.auth.getSession();
      if(before.error||before.data.session?.user.id!==request.owner)return null;
      const {data,error}=await supabase.rpc('create_reviewed_promise',{
        expected_owner:request.owner,expected_zone:request.zone,expected_today:request.day,
        p_request_id:request.requestId,p_text:request.text,p_check_type:request.checkType,p_params:request.params,
      });
      const receipt=parseReviewedPromiseReceipt(data,request);
      const after=await supabase.auth.getSession();
      if(error||!receipt||after.error||after.data.session?.user.id!==request.owner)return null;
      if(receipt.kind==='saved'&&!receipt.replayed){
        const nag=controllerRef.current.recordPromiseEvent({
          type:'promise_created',text:request.text,recentCreatedCount:receipt.recentCreatedCount,afterTrustDrop:receipt.afterTrustDrop,
          now:getNow(),screen:latestRef.current.screen,state:toEngineState(latestRef.current.profile,latestRef.current.userState),tasks:toTaskContexts(latestRef.current.occurrences)
        });
        presentNag(nag,latestRef.current.screen);
      }
      if(receipt.kind==='saved')await refreshData({silent:true});
      return receipt;
    }catch{return null;}finally{setBusy(false);}
  },[session.user.id,getNow,presentNag,refreshData]);

  const createPromise = useCallback(
    async (text: string, checkType: PromiseCheckType): Promise<boolean> => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return false;
      }

      setBusy(true);
      setError(null);
      try {
        const { data, error: rpcError } = await supabase.rpc('create_promise', {
          p_text: text,
          p_check_type: checkType,
          p_params: {},
          p_ends_at: null,
        });

        if (rpcError) {
          setError(rpcError.message);
          return false;
        }

        if (data && data.ok === false && data.reason === 'too_many_active') {
          const nag = controllerRef.current.recordPromiseEvent({
            type: 'promise_created',
            text,
            refusedTooMany: true,
            now: getNow(),
            screen: latestRef.current.screen,
            state: toEngineState(latestRef.current.profile, latestRef.current.userState),
            tasks: toTaskContexts(latestRef.current.occurrences),
          });
          presentNag(nag, latestRef.current.screen);
          setError(`You already have ${data.max_active ?? 5} active promises. Finish those first.`);
          return false;
        }

        if(!data||data.ok!==true){setError(data?.reason==='duplicate_check'?'That check is already active.':'Could not confirm this promise.');return false;}
        const nag = controllerRef.current.recordPromiseEvent({
          type: 'promise_created',
          text,
          recentCreatedCount: data?.recent_created_count ?? 1,
          afterTrustDrop: Boolean(data?.after_trust_drop),
          now: getNow(),
          screen: latestRef.current.screen,
          state: toEngineState(latestRef.current.profile, latestRef.current.userState),
          tasks: toTaskContexts(latestRef.current.occurrences),
        });
        presentNag(nag, latestRef.current.screen);

        await refreshData({ silent: true });
        return true;
      } catch (err) {
        setError(formatError(err, 'Failed to create promise.'));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [presentNag, refreshData]
  );

  const recordPromiseResult = useCallback(
    async (promise: PromiseItem, result: 'kept' | 'broken') => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return;
      }

      setBusy(true);
      setError(null);
      try {
        const resultDate = localDateForTimezone(timezone);
        const { data, error: rpcError } = await supabase.rpc('record_promise_result', {
          p_promise_id: promise.id,
          p_result: result,
          p_result_date: resultDate,
        });

        if (rpcError) {
          setError(rpcError.message);
          return;
        }

        const delta = Number(data?.trust_delta ?? 0);
        if (delta !== 0) {
          setLastTrustDelta({ delta, nonce: Date.now() });
        }

        if (result === 'broken') {
          const nag = controllerRef.current.recordPromiseEvent({
            type: 'promise_broken',
            text: promise.text,
            now: getNow(),
            screen: latestRef.current.screen,
            state: toEngineState(latestRef.current.profile, latestRef.current.userState),
            tasks: toTaskContexts(latestRef.current.occurrences),
          });
          presentNag(nag, latestRef.current.screen);
        }

        await refreshData({ silent: true });
      } catch (err) {
        setError(formatError(err, 'Failed to record promise result.'));
      } finally {
        setBusy(false);
      }
    },
    [presentNag, refreshData, timezone]
  );

  const checkInVow = useCallback(
    async (
      promiseId: string,
      kept: boolean
    ): Promise<{ data: VowCheckinRpcResult | null; error: string | null }> => {
      if (!supabase) {
        const msg = 'Supabase client is not configured.';
        setError(msg);
        return { data: null, error: msg };
      }

      setBusy(true);
      setError(null);
      try {
        const clientEventId = Crypto.randomUUID(),expectedDay=localDateForTimezone(timezone,nowTick);
        const { data, error: rpcError } = await supabase.rpc('reviewed_vow_checkin', {
          expected_owner:session.user.id,expected_zone:timezone,expected_day:expectedDay,
          p_promise_id: promiseId,
          p_kept: kept,
          p_client_event_id: clientEventId,
        });

        if (rpcError) {
          setError(rpcError.message);
          return { data: null, error: rpcError.message };
        }

        const parsed = (data ?? null) as VowCheckinRpcResult | null;
        const auth=await supabase.auth.getSession();
        if(!refreshOwnerMounted.current||auth.error||auth.data.session?.user.id!==session.user.id||!parsed?.ok||parsed.promise_id!==promiseId||parsed.result_date!==expectedDay){
          return {data:null,error:'Could not confirm this check-in. Refresh saved results.'};
        }
        if (parsed && typeof parsed.trust === 'number') {
          setUserState((prev) => (prev ? { ...prev, trust: parsed.trust! } : prev));
        }
        await refreshData({ silent: true });
        return { data: parsed, error: null };
      } catch (err) {
        const msg = formatError(err, 'Failed to record vow check-in.');
        setError(msg);
        return { data: null, error: msg };
      } finally {
        setBusy(false);
      }
    },
    [refreshData,session.user.id,timezone,nowTick]
  );

  const endPromise = useCallback(
    async (promiseId: string) => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return;
      }

      setBusy(true);
      setError(null);
      try {
        const { data, error: rpcError } = await supabase.rpc('end_promise', {
          p_promise_id: promiseId,
        });
        if (rpcError) {
          setError(rpcError.message);
          return;
        }
        if(!data||data.ok!==true||data.promise_id!==promiseId){setError('Could not confirm the promise ended. Refresh before retrying.');return;}
        await refreshData({ silent: true });
      } catch (err) {
        setError(formatError(err, 'Failed to end promise.'));
      } finally {
        setBusy(false);
      }
    },
    [refreshData]
  );

  const setDevClockOffset = useCallback(
    async (offsetMinutes: number): Promise<boolean> => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return false;
      }

      setBusy(true);
      setError(null);
      try {
        const { data, error: rpcError } = await supabase.rpc('dev_set_clock', {
          p_offset_minutes: Math.trunc(offsetMinutes) || 0,
        });
        if (rpcError) {
          setError(rpcError.message);
          return false;
        }
        const applied = Number((data as Record<string, unknown> | null)?.dev_clock_offset_minutes ?? offsetMinutes) || 0;
        devClockRef.current.setOffsetMinutes(applied);
        setDevClockOffsetMinutes(applied);
        setNowTick(devClockRef.current.now());
        await refreshData({ silent: true });
        return true;
      } catch (err) {
        setError(formatError(err, 'Failed to update dev clock.'));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refreshData]
  );

  const triggerShutdownTest = useCallback(async () => {
    await applyServerShutdown('dev_test');
  }, [applyServerShutdown]);

  const seedThreeTasks = useCallback(async () => {
    const samples: CreateTaskInput[] = [
      { title: 'Drink a glass of water', kind: 'one_off', effort: 1, important: false, scheduleTime: '' },
      { title: 'Read 10 pages', kind: 'one_off', effort: 2, important: false, scheduleTime: '' },
      { title: 'Stretch for 5 minutes', kind: 'one_off', effort: 1, important: true, scheduleTime: '' },
    ];
    for (const sample of samples) {
      await createTask(sample);
    }
  }, [createTask]);

  const addScheduledTaskOffset = useCallback(
    async (offsetMinutes: number, title: string, durationMinutes?: number) => {
      const target = new Date(Date.now() + offsetMinutes * 60_000);
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(target);
      const hh = parts.find((p) => p.type === 'hour')?.value ?? '12';
      const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
      const safeHour = hh === '24' ? '00' : hh;
      return createTask({
        title,
        kind: 'one_off',
        effort: 2,
        important: true,
        scheduleTime: `${safeHour}:${mm}`,
        durationMinutes,
      });
    },
    [createTask, timezone]
  );

  const burstPokeX = useCallback(
    async (count: number) => {
      const safeCount = Math.max(1, Math.min(12, Math.round(count)));
      for (let i = 0; i < safeCount; i++) {
        await pokeX();
      }
    },
    [pokeX]
  );

  const resetOnboarding = useCallback(async () => {
    if (!supabase) return false;
    setBusy(true);
    setError(null);
    try {
      const { error: updateErr } = await supabase
        .from('profiles')
        .update({ onboarded_at: null })
        .eq('user_id', session.user.id);
      if (updateErr) {
        setError(updateErr.message);
        return false;
      }
      await refreshData({ silent: true });
      return true;
    } catch (err) {
      setError(formatError(err, 'Failed to reset onboarding.'));
      return false;
    } finally {
      setBusy(false);
    }
  }, [refreshData, session.user.id]);

  const seedSamplePromises = useCallback(async () => {
    const samples: Array<{ text: string; checkType: PromiseCheckType }> = [
      { text: 'Finish all saved tasks today', checkType: 'task_linked' },
      { text: 'Record all five prayers', checkType: 'prayer_linked' },
      { text: 'No mindless scrolling before bed', checkType: 'vow' },
    ];
    for (const s of samples) {
      await createPromise(s.text, s.checkType);
    }
  }, [createPromise]);

  const evaluatePromisesNow = useCallback(async (): Promise<Record<string, unknown> | null> => {
    if (!supabase) return null;
    setBusy(true);
    setError(null);
    try {
      const today = localDateForTimezone(timezone,getNow());
      const { data, error: rpcError } = await supabase.rpc('evaluate_promises', {
        p_date: today,expected_owner:session.user.id,expected_zone:timezone,expected_today:today,
      });
      if (rpcError) {
        setError(rpcError.message);
        return null;
      }
      await refreshData({ silent: true });
      return (data as Record<string, unknown>) ?? { ok: true };
    } catch (err) {
      setError(formatError(err, 'Failed to evaluate promises.'));
      return null;
    } finally {
      setBusy(false);
    }
  }, [refreshData, timezone,getNow,session.user.id]);

  const closeTodayNow = useCallback(async (): Promise<Record<string, unknown> | null> => {
    if (!supabase) return null;
    setBusy(true);
    setError(null);
    try {
      const today = localDateForTimezone(timezone,getNow());
      const { data, error: rpcError } = await supabase.rpc('close_day', {
        p_date: today,expected_owner:session.user.id,expected_zone:timezone,expected_today:today,
      });
      if (rpcError) {
        setError(rpcError.message);
        return null;
      }
      await refreshData({ silent: true });
      return (data as Record<string, unknown>) ?? { ok: true };
    } catch (err) {
      setError(formatError(err, 'Failed to close today.'));
      return null;
    } finally {
      setBusy(false);
    }
  }, [refreshData, timezone,getNow,session.user.id]);

  const taskDueDebug: TaskDueDebugStatus[] = controllerRef.current.inspectTaskDueStatuses({
    now: nowTick,
    screen: currentScreen,
    state: toEngineState(profile, userState),
    tasks: toTaskContexts(occurrences),
    activeNagRuleId: activeRuleId,
    hasPendingBeats: pendingBeatsCountRef.current > 0,
  });

  const displayName =
    profile?.display_name?.trim() ||
    session.user.email?.split('@')[0] ||
    'Adventurer';

  const prayersEnabled = profile?.prayer_location?.enabled !== false;
  const hasPrayerLocation = Boolean(
    profile?.prayer_location &&
      typeof profile.prayer_location.lat === 'number' &&
      typeof profile.prayer_location.lng === 'number' &&
      Number.isFinite(profile.prayer_location.lat) && Number.isFinite(profile.prayer_location.lng) &&
      Math.abs(profile.prayer_location.lat)<=90 && Math.abs(profile.prayer_location.lng)<=180
  );
  const needsOnboarding = !loading && profile !== null && !profile.onboarded_at;

  const isPrayerEarlyLocked =
    prayerDayLocked &&
    (!prayerLockedUntil || new Date(prayerLockedUntil).getTime() > nowTick.getTime());

  return {
    profile,
    displayName,
    userState,progressionRules,
    occurrences,
    prayerOccurrences,
    prayerDayLocked: isPrayerEarlyLocked,
    prayerEarlyAttempts: isPrayerEarlyLocked || prayerEarlyAttempts < 3 ? prayerEarlyAttempts : 0,
    hasPrayerLocation,
    promises,promiseArchiveBefore,promiseListReady,
    lastTrustDelta,
    prayersEnabled,
    needsOnboarding,
    timezone,
    todayDate: localDateForTimezone(timezone, nowTick),
    now: nowTick,
    devClockOffsetMinutes,
    devClockBanner: formatDevClockBanner(devClockOffsetMinutes),
    setDevClockOffset,
    loading,
    agendaUnavailable,lastConfirmedAgenda:agendaReadback.snapshot,
    prayerReminderSourceReady:prayerPhoneReadVersion===refreshVersion.current&&!!profile?.onboarded_at&&hasPrayerLocation&&prayersEnabled&&!profile.prayer_location?.timezone_review_required&&!agendaUnavailable&&!loading&&!busy&&!calendarChanging&&prayerDataReadyRef.current&&loadedAgendaDateRef.current===localDateForTimezone(timezone,nowTick)&&localDateForTimezone(timezone,new Date())===localDateForTimezone(timezone,nowTick)&&!devClockOffsetMinutes,
    calendarSnapshotReady:!!profile?.onboarded_at&&!agendaUnavailable&&!loading&&!busy&&!calendarChanging&&taskSnapshotReadyRef.current&&loadedAgendaDateRef.current===localDateForTimezone(timezone,nowTick)&&localDateForTimezone(timezone,new Date())===localDateForTimezone(timezone,nowTick),
    busy,
    error,
    nagHistoryNotice:nagHistoryStatus==='partial'?'X is restoring recent activity. Automatic nags are held until history is ready.':nagHistoryStatus==='error'?'X could not restore recent activity. Automatic nags pause until reconnection; Agenda still works.':null,
    clearError: () => setError(null),
    bubbles:inAppPaused?bubbles.filter(bubble=>quietPauseAllowsRule(bubble.ruleId)):bubbles,
    dismissBubbles,
    refreshData,
    reminderTaskSourceReady:()=>taskSnapshotReadyRef.current&&!calendarChangeRef.current&&refreshOwnerMounted.current,
    pokeX,
    endRoomPokeVisit: () => controllerRef.current.endRoomPokeVisit(getNow()),
    toggleOccurrence,
    togglePrayer,
    simulateEarlyPrayer,
    devUnlockPrayers,
    createTask,reviewRoutineProjection,reviewedTaskConflictMessage,submitReviewedTaskCreation,checkReviewedTaskCreation,cancelReviewedTaskCreation,
    importGuestTask,checkGuestImport,
    createChatTaskBatch,
    submitReviewedTaskBatch,
    editTask,
    moveTask,
    upcomingOccurrences,
    taskReminderReviewSource:profile&&!agendaUnavailable&&!loading&&!busy&&!calendarChanging&&taskSnapshotReadyRef.current&&loadedAgendaDateRef.current===localDateForTimezone(profile.timezone,nowTick)&&localDateForTimezone(profile.timezone,new Date())===localDateForTimezone(profile.timezone,nowTick)&&!devClockOffsetMinutes?{tasks:toTaskContexts([...occurrences,...upcomingOccurrences]),state:accountStateForTaskPhoneAlerts({...toEngineState(profile,userState),user_id:session.user.id},taskPhoneAlert),deviceAlert:taskPhoneAlert,accountEnabled:!!profile.onboarded_at&&profile.nags_enabled!==false}:undefined,
    routines,
    deleteTask,stopReviewedRoutine,
    createPromise,
    submitReviewedPromise,
    recordPromiseResult,
    checkInVow,
    endPromise,
    completeOnboarding,
    updateProfileSettings,readCurrentProfileSettings,adoptCurrentProfileSettings,
    applyProfileTimezone,calendarChanging,
    previewPrayerLocation,savePrayerLocation,
    isTaskLocked,
    getTaskLockRemainingMs,
    cooldownRemainingMs,
    shutdownsToday: userState?.shutdowns_today ?? 0,
    triggerShutdownTest,
    seedThreeTasks,
    addScheduledTaskOffset,
    burstPokeX,
    resetOnboarding,
    seedSamplePromises,
    evaluatePromisesNow,
    closeTodayNow,
    taskDueDebug,
  };
}
