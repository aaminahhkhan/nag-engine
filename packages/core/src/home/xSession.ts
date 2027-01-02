import {pokeDetector} from '../rules/detectors/pokeDetector';
import {toggleLoopDetector} from '../rules/detectors/toggleLoopDetector';
import {profileDayKey} from '../clock/profileDay';
import {mergeEventHistory} from './eventHistory';
import { getTaskReminderTimes } from '../notifications/taskTiming';
import { DEFAULT_RULES_CONFIG } from '../rules/config';
import { isQuietHours, RulesEngine, type EvaluateParams } from '../rules/engine';
import { idleDetector } from '../rules/detectors/idleDetector';
import { prayerDetector,prayerWindowDetector } from '../rules/detectors/prayerDetector';
import { taskDueDetector, taskReminderKey } from '../rules/detectors/taskDueDetector';
import { taskOverdueDetector } from '../rules/detectors/taskOverdueDetector';
import { computeTeaseScore, freshShutdownEvidence, idleTeasingDetector } from '../rules/detectors/teasingDetectors';
import { FIRST_THREE_RULES } from '../rules/rules';
import {eveningReviewDetector} from '../rules/detectors/eveningReviewDetector';
import {morningReviewDetector} from '../rules/detectors/morningReviewDetector';
import {timedCompletionDetector} from '../rules/detectors/timedCompletionDetector';
import {calmReturnDetector} from '../rules/detectors/calmReturnDetector';
import {lateCompletionDetector} from '../rules/detectors/lateCompletionDetector';
import {planCheckInDetector} from '../rules/detectors/planCheckInDetector';
import {rhythmCheckInDetector} from '../rules/detectors/rhythmCheckInDetector';
import {taskMoveDetector} from '../rules/detectors/taskMoveDetector';
import {promiseDetector} from '../rules/detectors/promiseDetector';
import { Event, Nag, PrayerContext, RulesConfig, TaskContext, UserState } from '../rules/types';

export interface RuleHistoryEntry {
  rule_id: string;
  fired_at: Date;
  line_id?: string;
  line_ids?:string[];
  lines?:string[];
  sequence_id?:string;
  line?: string;
  task_id?: string;
  reminder_key?: string;
  prayer?: string;
  prayer_date?: string;
}

/**
 * Rebuilds rule_history from persisted `nag_shown` events (single source of truth).
 */
export function buildRuleHistoryFromEvents(events: Event[]): RuleHistoryEntry[] {
  const history: RuleHistoryEntry[] = [], sequences=new Map<string,RuleHistoryEntry>();
  for (const ev of events) {
    if (ev.type !== 'nag_shown') continue;
    const payload=ev.payload,ruleId=payload?.rule_id;
    if(typeof ruleId!=='string'||!ruleId)continue;
    const shownAt=new Date(ev.occurred_at);
    if(!Number.isFinite(shownAt.getTime()))continue;
    const sequenceId=typeof payload.sequence_id==='string'&&payload.sequence_id?payload.sequence_id:undefined;
    const sequenceAt=sequenceId&&typeof payload.sequence_started_at==='string'?new Date(payload.sequence_started_at):shownAt;
    const firedAt=Number.isFinite(sequenceAt.getTime())&&sequenceAt<=shownAt?sequenceAt:shownAt;
    const lineId=typeof payload.line_id==='string'?payload.line_id:undefined;
    const line=typeof payload.line_text==='string'?payload.line_text:typeof payload.line==='string'?payload.line:undefined;
    const key=sequenceId?ruleId+':'+sequenceId:undefined;
    const prior=key?sequences.get(key):undefined;
    if(prior){
      prior.line_ids=[...new Set([...(prior.line_ids??[]),...(lineId?[lineId]:[])])];
      prior.lines=[...new Set([...(prior.lines??[]),...(line?[line]:[])])];
      if(payload.beat_index===0){prior.line_id=lineId;prior.line=line;}
      continue;
    }
    const entry:RuleHistoryEntry={rule_id:ruleId,fired_at:firedAt,line_id:lineId,line,
      line_ids:lineId?[lineId]:[],lines:line?[line]:[],sequence_id:sequenceId,
      task_id:typeof payload.task_id==='string'?payload.task_id:undefined,
      reminder_key:typeof payload.reminder_key==='string'?payload.reminder_key:undefined,
      prayer:typeof payload.prayer==='string'?payload.prayer:undefined,
      prayer_date:typeof payload.prayer_date==='string'?payload.prayer_date:undefined,
    };
    history.push(entry);if(key)sequences.set(key,entry);
  }
  return history;
}

export interface ScheduledBeat {
  index: number;
  text: string;
  showAtOffsetMs: number;
}

export interface TaskDueDebugStatus {
  taskId: string;
  title: string;
  scheduledAt: string;
  scheduledTime: string | null;
  status: 'pending' | 'done' | 'skipped';
  firedBeats: string[];
  nextBeatLabel: string;
  nextBeatAt: string | null;
  suppressedReason: string | null;
}

export const TOGGLE_LOCK_DURATION_MS = 120_000; // 2 minutes (D1)

const RULE_PRIORITY_MAP = new Map<string, number>(
  FIRST_THREE_RULES.map((rule) => [rule.id, rule.priority])
);

export function getRulePriority(ruleId: string | null | undefined): number {
  if (!ruleId) return 0;
  return RULE_PRIORITY_MAP.get(ruleId) ?? 0;
}

/**
 * Enforces G1/G3 priority when a multi-beat nag still has pending beats in flight:
 * a lower-priority nag (e.g. A1_poke_*, priority 20-40) must NOT cancel or replace
 * an in-flight higher-priority nag (e.g. B1_task_due_unmarked, priority 60).
 */
export function shouldPreemptInFlightNag(
  activeRuleId: string | null,
  incomingRuleId: string,
  hasPendingBeats: boolean
): boolean {
  if (!activeRuleId || !hasPendingBeats) return true;
  return getRulePriority(incomingRuleId) >= getRulePriority(activeRuleId);
}

/**
 * Converts a Nag's beats into cumulative display offsets (ms) so the UI can
 * render each beat as a separate bubble with its configured delay (G12).
 */
export function buildBeatSchedule(nag: Nag): ScheduledBeat[] {
  let cumulativeMs = 0;
  return nag.beats.map((beat, index) => {
    cumulativeMs += Math.max(0, beat.delay_ms);
    return {
      index,
      text: beat.text,
      showAtOffsetMs: cumulativeMs,
    };
  });
}

/**
 * Pure, in-memory session controller bridging UI events to RulesEngine.
 * Note: rule_history, cooldowns, daily caps, and tease-fatigue events live in
 * memory for Milestone 5 and reset on reload (persisted via nag_log in M8).
 */
export class XSessionController {
  private engine: RulesEngine;
  private config: RulesConfig;
  private events: Event[] = [];
  private roomPokeBoundary: number | undefined;
  private ruleHistory: RuleHistoryEntry[] = [];
  private provisionalHistory = new WeakMap<Nag,RuleHistoryEntry>();
  private deliveredHistory = new WeakMap<Nag,RuleHistoryEntry>();
  private lockedTasks = new Map<string, Date>();
  private cooldownUntil: Date | null = null;
  private lastCooldownEndedAt: Date | null = null;

  constructor(options?: {
    config?: Partial<RulesConfig>;
    randomFn?: () => number;
    linePools?: Record<string, string[]>;
  }) {
    this.config = {
      ...DEFAULT_RULES_CONFIG,
      ...(options?.config || {}),
    };
    this.engine = new RulesEngine(options);
  }

  public getEvents(): readonly Event[] {
    return this.events;
  }

  public getRuleHistory(): readonly RuleHistoryEntry[] {
    return this.ruleHistory;
  }

  public isTaskLocked(taskId: string, now: Date): boolean {
    const until = this.lockedTasks.get(taskId);
    if (!until) return false;
    if (now.getTime() >= until.getTime()) {
      this.lockedTasks.delete(taskId);
      return false;
    }
    return true;
  }

  public clearTaskLock(taskId:string):void{this.lockedTasks.delete(taskId);}

  // The server's durable receipt is authoritative, even when the provisional
  // client countdown was longer because of network latency or clock skew.
  public setConfirmedTaskLock(taskId:string,lockedUntil:Date):void{this.lockedTasks.set(taskId,lockedUntil);}

  public getTaskLockUntil(taskId: string, now: Date): Date | null {
    return this.isTaskLocked(taskId, now) ? this.lockedTasks.get(taskId) ?? null : null;
  }

  public getTaskLockRemainingMs(taskId: string, now: Date): number {
    const until = this.getTaskLockUntil(taskId, now);
    if (!until) return 0;
    return Math.max(0, until.getTime() - now.getTime());
  }

  public setTaskLock(taskId: string, lockedUntil: Date): void {
    const existing = this.lockedTasks.get(taskId);
    if (!existing || lockedUntil.getTime() > existing.getTime()) {
      this.lockedTasks.set(taskId, lockedUntil);
    }
  }

  public getCooldownUntil(now: Date): Date | null {
    if (!this.cooldownUntil) return null;
    if (now.getTime() >= this.cooldownUntil.getTime()) {
      this.lastCooldownEndedAt=this.cooldownUntil;
      this.cooldownUntil = null;
      return null;
    }
    return this.cooldownUntil;
  }

  public setCooldownUntil(until: Date | null): void {
    this.cooldownUntil = until;
  }

  public recordShutdownReceipt(id:string,occurredAt:string,until:string):void{
    if(!this.events.some(e=>e.client_event_id===id))this.events.push({
      type:'shutdown_started',client_event_id:id,screen:'home',occurred_at:occurredAt,payload:{cooldown_until:until},
    });
  }

  /**
   * Hydrates controller state from Supabase (`events`, `nag_log`, `task_locks`, `user_state.cooldown_until`)
   * so locks, cooldowns, daily caps, repetition suppression, and teasing fatigue survive page reloads.
   */
  public hydrateFromServer(params: {
    events?: Event[];
    ruleHistory?: RuleHistoryEntry[];
    taskLocks?: Array<{ task_id: string; locked_until: string | Date }>;
    cooldownUntil?: string | Date | null;
    now: Date;
  }): void {
    const { events, ruleHistory, taskLocks, cooldownUntil, now } = params;

    if(events)this.events=mergeEventHistory(this.events,events,now);

    const mergedRuleHistory: RuleHistoryEntry[] = [
      ...(events ? buildRuleHistoryFromEvents(events) : []),
      ...(ruleHistory ?? []),
    ];

    this.ruleHistory=this.ruleHistory.filter(entry=>entry.fired_at.getTime()>=now.getTime()-15*86400000);
    if (mergedRuleHistory.length > 0) {
      const key=(h:RuleHistoryEntry)=>h.rule_id+':'+(h.sequence_id??h.reminder_key??h.fired_at.getTime());
      const seen=new Map(this.ruleHistory.map(h=>[key(h),h]));
      for(const h of mergedRuleHistory){
        if(!Number.isFinite(h.fired_at.getTime())||h.fired_at.getTime()<now.getTime()-15*86400000)continue;
        const old=seen.get(key(h));
        if(old){
          old.line_ids=[...new Set([...(old.line_ids??(old.line_id?[old.line_id]:[])),...(h.line_ids??(h.line_id?[h.line_id]:[]))])];
          old.lines=[...new Set([...(old.lines??(old.line?[old.line]:[])),...(h.lines??(h.line?[h.line]:[]))])];
        }else{this.ruleHistory.push(h);seen.set(key(h),h);}
      }
    }

    if (taskLocks) {
      for (const lock of taskLocks) {
        const until = new Date(lock.locked_until);
        if (!Number.isNaN(until.getTime()) && until.getTime() > now.getTime()) {
          this.setTaskLock(lock.task_id, until);
        }
      }
    }

    if (cooldownUntil!==undefined) {
      const until = cooldownUntil?new Date(cooldownUntil):null;
      if (until&&Number.isFinite(until.getTime())&&until>now) this.cooldownUntil=until;
      else{
        if(until&&Number.isFinite(until.getTime()))this.lastCooldownEndedAt=until;
        this.cooldownUntil=null;
      }
    }
  }

  /**
   * Returns true when rolling 60s tease_score reaches the shutdown threshold (10 points).
   */
  public shouldTriggerShutdown(now: Date, tasks?: TaskContext[]): boolean {
    const breakdown = computeTeaseScore(freshShutdownEvidence(this.events,now), now, this.config, { tasks });
    return breakdown.shouldShutdown;
  }

  public getTeaseScore(now: Date, tasks?: TaskContext[]) {
    return computeTeaseScore(this.events, now, this.config, { tasks });
  }

  private evaluateAction(params: EvaluateParams, allowPokeReply = false): Nag | null {
    // Persisted promise lifecycle events remain audit history. Only the
    // explicit, current promise action may evaluate its reaction; hydration,
    // opening the app and ordinary interactions must never replay one.
    const explicitPromise=params.detectors?.length===1&&params.detectors[0]===promiseDetector;
    const events=explicitPromise?params.events:params.events.filter(e=>e.type!=='promise_created'&&e.type!=='promise_broken');
    return this.engine.evaluate({...params,events,context:{...params.context,allow_poke_reply:allowPokeReply}});
  }

  public recordTaskCreatedOrDeleted(params: {
    type: 'task_created' | 'task_deleted';
    taskId?: string;
    title?: string;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): { nag: Nag | null; shouldShutdown: boolean } {
    const { type, taskId, title, now, screen, state, tasks } = params;
    this.events.push({
      type,
      payload: { task_id: taskId, title },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.evaluateAction({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now);
    }

    const scoreInfo = computeTeaseScore(this.events, now, this.config, { tasks });
    return {
      nag,
      shouldShutdown: scoreInfo.shouldShutdown || nag?.rule_id === 'F1_tease_shutdown',
    };
  }

  public recordScreenViewed(screen:string,now:Date,clientEventId?:string):void {
    this.events.push({type:'screen_viewed',client_event_id:clientEventId,screen,payload:{screen},occurred_at:now.toISOString()});
  }

  public recordAppOpened(params: {
    daysAway?: number;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    const { daysAway, now, screen, state, tasks } = params;
    this.events.push({
      type: 'app_opened',
      payload: daysAway !== undefined ? { days_away: daysAway } : {},
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.evaluateAction({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now);
    }

    return nag;
  }

  public recordDayClosed(params: {
    date: string;
    goodDay: boolean;
    streakBefore: number;
    streakCurrent: number;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    const { date, goodDay, streakBefore, streakCurrent, now, screen, state, tasks } = params;
    this.events.push({
      type: 'day_closed',
      payload: {
        date,
        good_day: goodDay,
        streak_before: streakBefore,
        streak_current: streakCurrent,
      },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.evaluateAction({
      events: this.events,
      state: { ...state, streak_current: streakCurrent },
      now,
      context: {
        current_screen: screen,
        tasks,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now);
    }

    return nag;
  }

  public recordPoke(params: {
    directOnly?:boolean;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    return this.recordPokeBurst({ ...params, taps: [params.now] });
  }

  public endRoomPokeVisit(now: Date): void {
    this.roomPokeBoundary = now.getTime();
  }

  public recordPokeBurst(params: {
    taps: Date[];
    tapIds?:string[];
    reply?: boolean;
    directOnly?:boolean;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    const { taps, now, screen, state, tasks } = params;
    if (!taps.length) return null;
    for (const [index,tap] of taps.entries()) {
      this.events.push({
        type: 'x_poked',client_event_id:params.tapIds?.[index],
        payload: { count: 1 },
        screen,
        occurred_at: tap.toISOString(),
      });
    }

    // The room owns its authored conversation and its own boundaries. Keep
    // tap events, but don't also issue generic poke dialogue from Home here.
    if (screen === 'room' || params.reply === false) return null;

    const nag = this.evaluateAction({
      events: this.events,
      state,
      now,
      // A quiet in-app break still permits an explicitly requested poke
      // response. Do not let an unrelated due task take the poke's slot.
      ...(params.directOnly?{detectors:[pokeDetector]}:{}),
      context: {
        current_screen: screen,
        room_poke_boundary: this.roomPokeBoundary,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    },true);

    if (nag) {
      this.recordNagHistory(nag, now);
    }

    return nag;
  }

  public recordEarlyPrayerMark(params: {
    prayer: string;
    attempt?: number;
    locked?: boolean;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    const { prayer, attempt = 1, locked = false, now, screen, state, tasks } = params;
    this.events.push({
      type: 'prayer_marked',
      payload: { prayer, early: true, within_window: false, attempt, locked },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.evaluateAction({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now);
    }

    return nag;
  }

  public recordPrayerMarked(params: {
    prayer: string;
    prayerDate?:string;
    withinWindow: boolean;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
    prayers?: PrayerContext[];
  }): Nag | null {
    const { prayer, prayerDate,withinWindow, now, screen, state, tasks, prayers } = params;
    this.events.push({
      type: 'prayer_marked',
      payload: { prayer, ...(prayerDate?{occurrence_date:prayerDate}:{}),early: false, within_window: withinWindow },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.evaluateAction({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        prayers,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now);
    }

    return nag;
  }

  public recordPromiseEvent(params: {
    type: 'promise_created' | 'promise_broken';
    text: string;
    recentCreatedCount?: number;
    afterTrustDrop?: boolean;
    refusedTooMany?: boolean;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    const {
      type,
      text,
      recentCreatedCount,
      afterTrustDrop,
      refusedTooMany,
      now,
      screen,
      state,
      tasks,
    } = params;

    // A promise outcome is a one-shot confirmed event, not a rolling
    // task/poke input. Never let a subsequent interaction replay this line.
    const event:Event={
      type,
      payload: {
        text,
        recent_created_count: recentCreatedCount ?? 1,
        after_trust_drop: Boolean(afterTrustDrop),
        refused_too_many: Boolean(refusedTooMany),
      },
      screen,
      occurred_at: now.toISOString(),
    };

    const nag = this.evaluateAction({
      events:[...this.events.filter(e=>e.type!=='promise_created'&&e.type!=='promise_broken'),event],
      detectors:[promiseDetector],
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now);
    }

    return nag;
  }

  public recordTaskToggle(params: {
    taskId: string;
    occurrenceId: string;
    taskTitle: string;
    nextStatus: 'done' | 'pending';
    clientEventId?:string;
    revertEventId?:string;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): { nag: Nag | null; lockedUntil: Date | null; requiresUnmark: boolean } {
    const { taskId, occurrenceId, taskTitle, nextStatus, now, screen, state, tasks } = params;

    this.events.push({
      type: nextStatus === 'done' ? 'task_completed' : 'task_uncompleted',
      client_event_id:params.clientEventId,
      payload: {
        task_id: taskId,
        occurrence_id: occurrenceId,
        task_title: taskTitle,
        title: taskTitle,
      },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.evaluateAction({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    let requiresUnmark = false;
    if(nag)this.recordNagHistory(nag,now);
    const currentLoop=toggleLoopDetector(this.events,state,now,this.config,{tasks})[0];
    // A six-flip lock is a marking safeguard, not a consequence of which
    // dialogue happened to win. Quiet/off/silence must not bypass it.
    const directLock=currentLoop?.data.task_id===taskId&&currentLoop.data.tier==='lock';
    const combinedLock=currentLoop?.data.task_id===taskId&&state.nags_enabled!==false&&
      computeTeaseScore(this.events,now,this.config,{tasks}).shouldLockMarking;
    if((directLock||combinedLock)&&!this.isTaskLocked(taskId,now)){
      this.lockedTasks.set(taskId,new Date(now.getTime()+TOGGLE_LOCK_DURATION_MS));
      if(nextStatus==='done'){
        requiresUnmark=true;
        // With a real server request, wait for the committed reversal event.
        // Pure in-memory simulations without a request ID retain local behavior.
        if(!params.revertEventId)this.events.push({type:'task_uncompleted',payload:{
          task_id:taskId,occurrence_id:occurrenceId,task_title:taskTitle,title:taskTitle,reason:'flip_lock_revert',
        },screen,occurred_at:now.toISOString()});
      }
    }

    return {
      nag,
      lockedUntil: this.getTaskLockUntil(taskId, now),
      requiresUnmark,
    };
  }

  /**
   * Runs only the task_due detector (for the 30s tick, focus, and task-change checks)
   * so periodic checks never re-trigger old pokes or toggles.
   */
  public evaluateDueTasks(params: {
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
    prayers?: PrayerContext[];
    authoritativeTasks?:boolean;
    rhythmTarget?:import('../rules/types').ReviewSlotTarget;
    planTarget?:import('../rules/types').ReviewSlotTarget;
    timedCompletionTarget?:import('../rules/types').TimedCompletionTarget;
    calmReturnTarget?:import('../rules/types').CalmReturnTarget;
    lateCompletionTarget?:import('../rules/types').LateCompletionTarget;
    rhythmProtectedReady?:boolean;
    overdueProtectedReady?:boolean;
    moveTasks?:TaskContext[];
    deferredTaskReminders?:readonly import('../rules/types').DeferredTaskReminder[];
    excludedPassiveClaims?:import('../rules/types').EngineContext['excluded_passive_claims'];
  }): Nag | null {
    const { now, screen, state, tasks, prayers } = params;

    const nag = this.evaluateAction({
      events: this.events,
      state,
      now,
      detectors: [taskDueDetector, taskOverdueDetector, idleDetector, idleTeasingDetector, prayerWindowDetector,taskMoveDetector,eveningReviewDetector,morningReviewDetector,rhythmCheckInDetector,planCheckInDetector,lateCompletionDetector,timedCompletionDetector,calmReturnDetector],
      context: {
        current_screen: screen,
        tasks,
        task_snapshot_authoritative:params.authoritativeTasks===true,
        overdue_protected_ready:params.overdueProtectedReady===true,
        rhythm_target:params.rhythmTarget,plan_target:params.planTarget,late_completion_target:params.lateCompletionTarget,timed_completion_target:params.timedCompletionTarget,calm_return_target:params.calmReturnTarget,rhythm_protected_ready:params.rhythmProtectedReady===true,
        move_tasks:params.moveTasks,
        deferred_task_reminders:params.deferredTaskReminders,
        excluded_passive_claims:params.excludedPassiveClaims,
        prayers,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if(nag)this.recordNagHistory(nag,now);

    return nag;
  }

  /**
   * Returns a diagnostic snapshot for every scheduled task today (for the #/dev debug panel).
   */
  public inspectTaskDueStatuses(params: {
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
    activeNagRuleId?: string | null;
    hasPendingBeats?: boolean;
  }): TaskDueDebugStatus[] {
    const { now, screen, state, tasks, activeNagRuleId = null, hasPendingBeats = false } = params;
    const atTimeRule = FIRST_THREE_RULES.find((r) => r.id === 'B1_task_due_at_time');
    const unmarkedRule = FIRST_THREE_RULES.find((r) => r.id === 'B1_task_due_unmarked');
    const todayStr = profileDayKey(now,state.timezone);

    return tasks.flatMap((task) => {
      if (!task.scheduled_at) return [];
      const timing = getTaskReminderTimes(task.scheduled_at, task.duration_min, this.config.task_due.grace_period_s);
      if (!timing) return [];
      const scheduledDate = new Date(timing.startsAt);
      const reminderKey = taskReminderKey(task, timing.startsAt);
      const alreadyFired = (ruleId?: string) => this.ruleHistory.some(
        (h) => h.rule_id === ruleId && h.reminder_key === reminderKey,
      );
      const startFired = alreadyFired(atTimeRule?.id);
      const checkInFired = alreadyFired(unmarkedRule?.id);
      const firedBeats: string[] = [];
      if (startFired) firedBeats.push('Beat 1 (at_time)');
      if (checkInFired) firedBeats.push('Check-in after work block');

      const status = task.status ?? 'pending';
      let nextBeatLabel = 'None';
      let nextBeatAt: string | null = null;
      let suppressedReason: string | null = null;

      if (status === 'done') {
        suppressedReason = 'task done';
      } else if (status === 'skipped') {
        suppressedReason = 'task skipped';
      } else {
        const currentMs = now.getTime();
        const elapsedMs = currentMs - timing.startsAt;
        const atStart = elapsedMs >= 0 && elapsedMs < timing.windowMs;
        const atCheckIn = timing.checkInAt !== null && currentMs >= timing.checkInAt
          && currentMs < timing.checkInAt + timing.windowMs;
        const targetRule = atCheckIn ? unmarkedRule : atStart ? atTimeRule : undefined;

        if (elapsedMs < 0 || (atStart && !startFired)) {
          nextBeatLabel = 'Start reminder';
          nextBeatAt = scheduledDate.toISOString();
          if (elapsedMs < 0) suppressedReason = 'not due yet';
        } else if (timing.checkInAt !== null && currentMs < timing.checkInAt + timing.windowMs
          && !checkInFired) {
          nextBeatLabel = 'Check-in after work block';
          nextBeatAt = new Date(timing.checkInAt).toISOString();
        }

        if (state.nags_enabled === false) {
          suppressedReason = 'nags disabled';
        } else if (screen && this.config.silenced_screens.includes(screen.toLowerCase())) {
          suppressedReason = `silenced screen (${screen})`;
        } else if (isQuietHours(now, state.quiet_hours, state.timezone)) {
          suppressedReason = 'quiet hours';
        } else if (
          activeNagRuleId &&
          hasPendingBeats &&
          targetRule &&
          !shouldPreemptInFlightNag(activeNagRuleId, targetRule.id, true)
        ) {
          suppressedReason = `another nag active (${activeNagRuleId})`;
        } else if (elapsedMs >= 0 && targetRule) {
          const count = this.ruleHistory.filter(
            (h) => h.rule_id === targetRule.id && profileDayKey(h.fired_at,state.timezone) === todayStr && h.fired_at<=now,
          ).length;
          if (alreadyFired(targetRule.id)) suppressedReason = 'already shown for this reminder';
          else if (targetRule.daily_cap > 0 && count >= targetRule.daily_cap) {
            suppressedReason = `daily cap (${count}/${targetRule.daily_cap})`;
          }
        }
      }

      return {
        taskId: task.id,
        title: task.title,
        scheduledAt: scheduledDate.toISOString(),
        scheduledTime: task.scheduled_time ?? null,
        status,
        firedBeats,
        nextBeatLabel,
        nextBeatAt,
        suppressedReason,
      };
    });
  }

  public confirmNagDelivered(nag:Nag,sequenceId?:string,actualAt?:Date):Date|undefined {
    const entry=this.provisionalHistory.get(nag);this.provisionalHistory.delete(nag);
    if(entry){entry.sequence_id=sequenceId;if(actualAt)entry.fired_at=actualAt;this.deliveredHistory.set(nag,entry);}
    return entry?.fired_at;
  }
  public confirmNagBeatDelivered(nag:Nag,index:number):void{
    const entry=this.deliveredHistory.get(nag),beat=nag.beats[index];
    if(!entry||!beat||index===0)return;
    const id=beat.line_id??nag.line_id;
    if(id)entry.line_ids=[...new Set([...(entry.line_ids??[]),id])];
    entry.lines=[...new Set([...(entry.lines??[]),beat.text])];
  }
  public discardUndeliveredNag(nag:Nag):void {
    const entry=this.provisionalHistory.get(nag);
    if(!entry)return;
    this.ruleHistory=this.ruleHistory.filter(value=>value!==entry);
    this.provisionalHistory.delete(nag);
  }

  private recordNagHistory(nag: Nag, now: Date) {
    const entry:RuleHistoryEntry={
      rule_id: nag.rule_id,
      fired_at: now,
      line_id: nag.line_id,
      line: nag.beats[0]?.text,
      line_ids:nag.line_id?[nag.line_id]:[],
      lines:nag.beats[0]?[nag.beats[0].text]:[],
      task_id: nag.task_id,
      reminder_key: nag.reminder_key,
      prayer:nag.prayer,
      prayer_date:nag.prayer_date,
    };
    this.ruleHistory.push(entry);
    this.provisionalHistory.set(nag,entry);
  }
}
