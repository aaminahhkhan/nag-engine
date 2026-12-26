import {profileDayKey} from '../../clock/profileDay';
import {
  Detector,
  EngineContext,
  Event,
  inspectTeaseFatigue,
  RulesConfig,
  Signal,
  UserState,
} from '../types';
import { evaluateBulkMarkWindow } from './bulkMarkDetector';
import {toggleLoopDetector} from './toggleLoopDetector';

export interface TeaseScoreBreakdown {
  score: number;
  pokePoints: number;
  toggleLoopPoints: number;
  addDeletePoints: number;
  markThenUndoPoints: number;
  shouldLockMarking: boolean;
  shouldShutdown: boolean;
  lockedTaskId?: string;
  lockedTaskTitle?: string;
}

/**
 * C4: Detects 5 or more combined task_created and task_deleted events
 * (with at least 1 add and 1 delete) within 5 minutes (300s).
 */
export function hasAddDeleteLoop(events: Event[], now: Date, config: RulesConfig): boolean {
  const nowMs = now.getTime();
  const windowMs = config.add_delete_loop.window_s * 1000;
  const relevant = events.filter((ev) => {
    if (ev.type !== 'task_created' && ev.type !== 'task_deleted') return false;
    const t = new Date(ev.occurred_at).getTime();
    return t <= nowMs && nowMs - t <= windowMs;
  });

  if (relevant.length < config.add_delete_loop.threshold) return false;
  const latestMs = Math.max(...relevant.map((e) => new Date(e.occurred_at).getTime()));
  if (nowMs - latestMs > 15_000) return false;

  const adds = relevant.filter((e) => e.type === 'task_created').length;
  const deletes = relevant.filter((e) => e.type === 'task_deleted').length;
  return adds >= 1 && deletes >= 1 && adds + deletes >= config.add_delete_loop.threshold;
}

export const addDeleteLoopDetector: Detector = (events, _state, now, config) => {
  if (!hasAddDeleteLoop(events, now, config)) return [];

  return [
    {
      id: `c4_add_delete_loop_${Math.floor(now.getTime() / 1000)}`,
      detector: 'add_delete_loop',
      data: {},
      confidence: 1.0,
      occurred_at: now,
    },
  ];
};

/**
 * D3: Detects a non-catch-up bulk mark followed by 3 or more undos (task_uncompleted)
 * within 2 minutes (120s).
 */
export function hasMarkThenUndo(
  events: Event[],
  now: Date,
  config: RulesConfig,
  context?: EngineContext
): boolean {
  const nowMs = now.getTime();
  const windowMs = config.mark_then_undo.window_s * 1000;

  const recentUndos = events
    .filter((ev) => {
      if (ev.type !== 'task_uncompleted') return false;
      if (ev.payload?.reason === 'flip_lock_revert') return false;
      const t = new Date(ev.occurred_at).getTime();
      return t <= nowMs && nowMs - t <= windowMs;
    })
    .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime());

  if (recentUndos.length < config.mark_then_undo.undo_threshold) return false;
  const latestUndoMs = new Date(recentUndos[recentUndos.length - 1].occurred_at).getTime();
  if (nowMs - latestUndoMs > 15_000) return false;

  // Find if there was a bulk mark at or within 2 minutes before these undos
  const completionsInWindow = events
    .filter((ev) => {
      if (ev.type !== 'task_completed') return false;
      const t = new Date(ev.occurred_at).getTime();
      return t <= latestUndoMs && nowMs - t <= windowMs + 30_000;
    })
    .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime());

  for (const comp of completionsInWindow) {
    const compDate = new Date(comp.occurred_at);
    const bulkCheck = evaluateBulkMarkWindow(events, compDate, config, context);
    if (bulkCheck.triggered && !bulkCheck.isLateCatchUp) {
      const undosAfterBulk = recentUndos.filter(
        (u) => new Date(u.occurred_at).getTime() >= bulkCheck.windowStartMs
      );
      if (undosAfterBulk.length >= config.mark_then_undo.undo_threshold) {
        return true;
      }
    }
  }

  return false;
}

export const markThenUndoDetector: Detector = (events, _state, now, config, context) => {
  if (!hasMarkThenUndo(events, now, config, context)) return [];

  return [
    {
      id: `d3_mark_then_undo_${Math.floor(now.getTime() / 1000)}`,
      detector: 'mark_then_undo',
      data: {},
      confidence: 1.0,
      occurred_at: now,
    },
  ];
};

const PRAISE_OR_ACK_RULES = new Set([
  'I2_rare_praise',
  'B4_task_done_early',
  'H3_streak_milestone',
]);

/**
 * D4: Detects an undo (task_uncompleted) within 20 seconds of X's praise/acknowledgment.
 */
export const undoAfterPraiseDetector: Detector = (events, _state, now, config, context) => {
  const nowMs = now.getTime();
  const windowMs = config.undo_after_praise.window_s * 1000;

  const recentUndos = events
    .filter((ev) => {
      if (ev.type !== 'task_uncompleted') return false;
      if (ev.payload?.reason === 'flip_lock_revert') return false;
      const t = new Date(ev.occurred_at).getTime();
      return t <= nowMs && nowMs - t <= 10_000;
    })
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

  if (recentUndos.length === 0) return [];
  const undoMs = new Date(recentUndos[0].occurred_at).getTime();

  // Check rule_history or nag_shown events for praise/acknowledgment within 20s before the undo
  const ackInHistory = (context?.rule_history ?? []).some((h) => {
    if (!PRAISE_OR_ACK_RULES.has(h.rule_id)) return false;
    const diff = undoMs - h.fired_at.getTime();
    return diff >= 0 && diff <= windowMs;
  });

  const ackInEvents = events.some((ev) => {
    if (ev.type !== 'nag_shown') return false;
    const rId = String(ev.payload?.rule_id ?? '');
    if (!PRAISE_OR_ACK_RULES.has(rId)) return false;
    const diff = undoMs - new Date(ev.occurred_at).getTime();
    return diff >= 0 && diff <= windowMs;
  });

  if (!ackInHistory && !ackInEvents) return [];

  return [
    {
      id: `d4_undo_after_praise_${undoMs}`,
      detector: 'undo_after_praise',
      data: {},
      confidence: 1.0,
      occurred_at: new Date(undoMs),
    },
  ];
};

/**
 * A3: Idle with teasing (pokes or toggles while app is open without real work):
 * - Warn at 5 minutes (300s)
 * - Close (shutdown) at 10 minutes (600s)
 */
export const idleTeasingDetector: Detector = (events, _state, now, config, context) => {
  const screen = context?.current_screen;
  if (screen !== 'home' && screen !== 'agenda') return [];
  if(!(context?.tasks??[]).some(task=>task.status==='pending'))return [];
  events=freshShutdownEvidence(events,now);

  const nowMs = now.getTime();
  const openEvents = events
    .filter((ev) => ev.type === 'app_opened'||ev.type==='screen_viewed')
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

  if (openEvents.length === 0) return [];
  const sessionStartMs = new Date(openEvents[0].occurred_at).getTime();
  const openDurationSec = (nowMs - sessionStartMs) / 1000;

  if (openDurationSec < config.idle_teasing.warn_s) return [];

  // A stray tap eight minutes ago is not ongoing teasing. A room poke
  // belongs to that activity, and automatic lock reversals are not actions.
  const recentTeases=events.filter(ev=>{
    const at=new Date(ev.occurred_at).getTime();
    return at>=Math.max(sessionStartMs,nowMs-config.idle_teasing.warn_s*1000)&&at<=nowMs&&
      ((ev.type==='x_poked'&&ev.screen!=='room')||(ev.type==='task_uncompleted'&&ev.payload?.reason!=='flip_lock_revert'));
  });
  if(!recentTeases.length)return [];
  const workWindowMs=config.idle_teasing.warn_s*1000;
  const recentWork=events.filter(ev=>{
    const at=new Date(ev.occurred_at).getTime();
    return at>=nowMs-workWindowMs&&at<=nowMs;
  }).sort((a,b)=>new Date(a.occurred_at).getTime()-new Date(b.occurred_at).getTime());
  const latestToggles=new Map<string,Event>();
  for(const ev of recentWork){
    if(ev.type==='task_completed'||ev.type==='task_uncompleted'){
      const key=ev.payload?.occurrence_id||ev.payload?.task_id;
      if(key)latestToggles.set(String(key),ev);
    }
  }
  if(recentWork.some(ev=>ev.type==='task_created')||[...latestToggles.values()].some(ev=>ev.type==='task_completed'))return [];
  const continuing=recentTeases.filter(ev=>ev.type==='x_poked').length>=3||recentTeases.filter(ev=>ev.type==='task_uncompleted').length>=2;
  const phase:'close'|'warn'=openDurationSec>=config.idle_teasing.close_s&&continuing?'close':'warn';

  return [
    {
      id: `a3_idle_teasing_${phase}_${Math.floor(nowMs / 60_000)}`,
      detector: 'idle_teasing',
      data: {
        phase,
        should_shutdown: phase === 'close',
      },
      confidence: 1.0,
      occurred_at: now,
    },
  ];
};

/**
 * Rolling 60-second tease_score calculation:
 * - poke past 6 = 1 point each
 * - toggle loop = 2 points (per toggle-loop threshold crossed on a task: 3 flips = 2, 5 flips = 4, 6 flips = 6)
 * - add/delete loop = 2 points
 * - mark_then_undo = 3 points
 * Marking locks at 6 points; shutdown at 10 points.
 */
export function computeTeaseScore(
  events: Event[],
  now: Date,
  config: RulesConfig,
  context?: EngineContext
): TeaseScoreBreakdown {
  const nowMs = now.getTime();
  const windowMs = config.tease_score.window_s * 1000;
  const cutoffMs = nowMs - windowMs;

  // 1. Pokes in rolling 60s
  const pokesIn60s = events.filter((ev) => {
    // The room handles its own playful boundary without locking X elsewhere.
    if (ev.type !== 'x_poked' || ev.screen === 'room') return false;
    const t = new Date(ev.occurred_at).getTime();
    return t >= cutoffMs && t <= nowMs;
  }).length;
  const pokePoints =
    Math.max(0, pokesIn60s - config.tease_score.poke_threshold) *
    config.tease_score.poke_points_each;

  // 2. Toggle loops in rolling 60s
  const togglesIn60s = events.filter((ev) => {
    if (ev.type !== 'task_completed' && ev.type !== 'task_uncompleted') return false;
    if (ev.payload?.reason === 'flip_lock_revert') return false;
    const t = new Date(ev.occurred_at).getTime();
    return t >= cutoffMs && t <= nowMs;
  });

  const flipsByTask = new Map<string, { count: number; taskId:string; title?: string; latestMs: number }>();
  for (const ev of togglesIn60s) {
    const taskId=ev.payload?.task_id||ev.payload?.occurrence_id;
    if(!taskId)continue;
    const key=String(ev.payload?.occurrence_id||taskId);
    const prev=flipsByTask.get(key)??{count:0,taskId:String(taskId),title:undefined,latestMs:0};
    prev.count += 1;
    prev.title = ev.payload?.task_title || ev.payload?.title || prev.title;
    prev.latestMs = Math.max(prev.latestMs, new Date(ev.occurred_at).getTime());
    flipsByTask.set(key, prev);
  }

  let toggleLoopPoints = 0;
  let lockedTaskId: string | undefined;
  let lockedTaskTitle: string | undefined;
  let highestFlipCount = 0;

  for (const info of flipsByTask.values()) {
    let pts = 0;
    if (info.count >= config.toggle_loop.lock) {
      pts = config.tease_score.toggle_loop_points * 3; // 6 points (reaches marking lock threshold)
    } else if (info.count >= config.toggle_loop.tier_2) {
      pts = config.tease_score.toggle_loop_points * 2; // 4 points
    } else if (info.count >= config.toggle_loop.tier_1) {
      pts = config.tease_score.toggle_loop_points; // 2 points
    }
    toggleLoopPoints += pts;
    if (info.count > highestFlipCount) {
      highestFlipCount = info.count;
      lockedTaskId = info.taskId;
      lockedTaskTitle = info.title;
    }
  }

  if (!lockedTaskTitle && lockedTaskId && context?.tasks) {
    lockedTaskTitle = context.tasks.find((t) => t.id === lockedTaskId)?.title;
  }

  // 3. Add/delete loop (2 pts)
  const addDeletePoints = hasAddDeleteLoop(events, now, config)
    ? config.tease_score.add_delete_points
    : 0;

  // 4. Mark then undo (3 pts)
  const markThenUndoPoints = hasMarkThenUndo(events, now, config, context)
    ? config.tease_score.mark_then_undo_points
    : 0;

  const score = pokePoints + toggleLoopPoints + addDeletePoints + markThenUndoPoints;

  return {
    score,
    pokePoints,
    toggleLoopPoints,
    addDeletePoints,
    markThenUndoPoints,
    shouldLockMarking: score >= config.tease_score.lock_threshold,
    shouldShutdown: score >= config.tease_score.shutdown_threshold,
    lockedTaskId,
    lockedTaskTitle,
  };
}

/** Ignore already-served teasing when considering another shutdown. Keep
 * the original event history for fatigue, rewards and per-task flip locks. */
export function freshShutdownEvidence(events:Event[],now:Date):Event[]{
  const at=now.getTime();
  let boundary=-Infinity;
  for(const e of events){
    if(e.type!=='shutdown_started'&&!(e.type==='app_closed'&&e.payload?.reason==='shutdown'))continue;
    const occurred=new Date(e.occurred_at).getTime();
    if(!Number.isFinite(occurred)||occurred>at)continue;
    const explicit=typeof e.payload?.cooldown_until==='string'?Date.parse(e.payload.cooldown_until):NaN;
    const duration=Number(e.payload?.duration_seconds);
    const end=Number.isFinite(explicit)?explicit:Number.isFinite(duration)&&duration>=0?occurred+duration*1000:occurred;
    boundary=Math.max(boundary,occurred,end);
  }
  return events.filter(e=>new Date(e.occurred_at).getTime()>boundary&&new Date(e.occurred_at).getTime()<=at);
}

export const teaseScoreDetector: Detector = (events, _state, now, config, context) => {
  const fresh=freshShutdownEvidence(events,now);
  const breakdown = computeTeaseScore(fresh, now, config, context);
  if (breakdown.score < config.tease_score.lock_threshold) return [];

  // Only emit when a teasing event happened within the last 10s
  const latestTeaseEvent = fresh
    .filter((ev) =>
      ['x_poked', 'task_completed', 'task_uncompleted', 'task_created', 'task_deleted'].includes(
        ev.type
      )
    )
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())[0];

  if (!latestTeaseEvent || now.getTime() - new Date(latestTeaseEvent.occurred_at).getTime() > 10_000) {
    return [];
  }

  if (breakdown.shouldShutdown) {
    let backTooSoon = false;
    if (context?.last_cooldown_ended_at) {
      const endedMs = new Date(context.last_cooldown_ended_at).getTime();
      if (
        !Number.isNaN(endedMs) &&
        now.getTime() - endedMs <= config.tease_score.back_too_soon_window_s * 1000
      ) {
        backTooSoon = true;
      }
    } else {
      // Also check shutdown_started events in the last 10 minutes
      const recentShutdown = events
        .filter((ev) => ev.type === 'shutdown_started')
        .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())[0];
      if (recentShutdown) {
        const prevUntil = recentShutdown.payload?.cooldown_until
          ? new Date(recentShutdown.payload.cooldown_until).getTime()
          : new Date(recentShutdown.occurred_at).getTime();
        if (
          now.getTime() >= prevUntil &&
          now.getTime() - prevUntil <= config.tease_score.back_too_soon_window_s * 1000
        ) {
          backTooSoon = true;
        }
      }
    }

    return [
      {
        id: `f1_shutdown_${Math.floor(now.getTime() / 1000)}`,
        detector: 'tease_score',
        data: {
          tier: 'shutdown',
          score: breakdown.score,
          back_too_soon: backTooSoon,
          pool_key: backTooSoon ? 'F1_back_too_soon' : 'F1_shutdown',
          locked: true,
        },
        confidence: 1.0,
        occurred_at: now,
      },
    ];
  }

  // score >= 6 and < 10 -> Marking lock (fires when latest teasing action is a task toggle)
  if (
    latestTeaseEvent.type !== 'task_completed' &&
    latestTeaseEvent.type !== 'task_uncompleted'
  ) {
    return [];
  }

  const currentLoop=toggleLoopDetector(events,_state,now,config,context)[0];
  if(!currentLoop)return [];
  return [
    {
      id: `tease_lock_${currentLoop.data.task_id}_${Math.floor(now.getTime() / 1000)}`,
      detector: 'toggle_loop',
      data: {
        tier: 'lock',
        score: breakdown.score,
        task_id: currentLoop.data.task_id,
        task_title: currentLoop.data.task_title || 'task',
        pool_key: 'D1_lock',
        locked: true,
      },
      confidence: 1.0,
      occurred_at: now,
    },
  ];
};

/**
 * Fatigue recovery detector: fires on app_opened when 3+ consecutive clean days
 * have stepped X down one fatigue tier from a higher base tier.
 */
export const fatigueRecoveryDetector: Detector = (events, state, now) => {
  const nowMs = now.getTime();
  const recentOpen = events.some((ev) => {
    if (ev.type !== 'app_opened') return false;
    const diff = nowMs - new Date(ev.occurred_at).getTime();
    return diff >= 0 && diff <= 15_000;
  });
  if (!recentOpen) return [];

  const info = inspectTeaseFatigue(events, now,state.timezone);
  if (!info.recovered) return [];

  return [
    {
      id: `fatigue_recovery_${profileDayKey(now,state.timezone)}`,
      detector: 'fatigue_recovery',
      data: {
        n: info.cleanConsecutiveDays,
        clean_days: info.cleanConsecutiveDays,
        from_tier: info.baseTier,
        to_tier: info.effectiveTier,
      },
      confidence: 1.0,
      occurred_at: now,
    },
  ];
};
