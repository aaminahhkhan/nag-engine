import linesData from '../content/lines.sus.json';
import {profileDayKey} from '../clock/profileDay';
import { DEFAULT_RULES_CONFIG } from './config';
import { bulkMarkDetector } from './detectors/bulkMarkDetector';
import { idleDetector } from './detectors/idleDetector';
import { pokeDetector } from './detectors/pokeDetector';
import { prayerDetector } from './detectors/prayerDetector';
import { promiseDetector } from './detectors/promiseDetector';
import { streakAndPraiseDetector } from './detectors/streakAndPraiseDetector';
import { taskDueDetector } from './detectors/taskDueDetector';
import { taskMoveDetector } from './detectors/taskMoveDetector';
import {eveningReviewDetector} from './detectors/eveningReviewDetector';
import {morningReviewDetector} from './detectors/morningReviewDetector';
import {timedCompletionDetector} from './detectors/timedCompletionDetector';
import {calmReturnDetector} from './detectors/calmReturnDetector';
import {lateCompletionDetector} from './detectors/lateCompletionDetector';
import {planCheckInDetector} from './detectors/planCheckInDetector';
import {rhythmCheckInDetector} from './detectors/rhythmCheckInDetector';
import { taskOverdueDetector } from './detectors/taskOverdueDetector';
import {
  addDeleteLoopDetector,
  fatigueRecoveryDetector,
  idleTeasingDetector,
  markThenUndoDetector,
  teaseScoreDetector,
  undoAfterPraiseDetector,
} from './detectors/teasingDetectors';
import { toggleLoopDetector } from './detectors/toggleLoopDetector';
import { FIRST_THREE_RULES } from './rules';
import {
  Detector,
  EngineContext,
  Event,
  getTeaseTier,
  getTrustTier,
  Nag,
  NagBeat,
  Rule,
  RulesConfig,
  Signal,
  TrustTier,
  UserState
} from './types';

const TRUST_TIER_RANK: Record<TrustTier, number> = {
  sus: 0,
  wary: 1,
  grudging: 2,
  reluctant: 3,
};

/**
 * Returns every trust-tier pool and catalog situation that currently has no lines in the line bank.
 */
export function getMissingLinePoolsReport(): {
  missingTrustTierPools: string[];
  missingCatalogSusPools: string[];
} {
  const bank:Record<string,string[]>=(linesData as any).pools||{};
  const susPools=Object.keys(bank).filter(key=>! /_(mild|strict|wary|grudging|reluctant)(?:_(mild|strict))?$/.test(key));
  const nonSusTiers: TrustTier[] = ['wary', 'grudging', 'reluctant'];
  const missingTrustTierPools: string[] = [];
  for (const tier of nonSusTiers) {
    for (const poolKey of susPools) {
      if(!bank[`${poolKey}_${tier}`]?.length)missingTrustTierPools.push(`${poolKey}_${tier}`);
    }
  }
  return {
    missingTrustTierPools,
    missingCatalogSusPools: [
      'A2 (merged into A1_taps_3_5 / 6_9 / 10_up)',
      'C1 (trivial tasks — silent by design)',
      'E4 (delegates to I2)',
      'F2 / F3 (grouped as F1_cooldown_screen, F1_back_too_soon)',
      'H1_beat_2 / H1_beat_3 (safe single claimed care beat instead of repeat nags)',
      'I1 (tone modifier — no standalone pool)',
      'I3 (heavy day at high trust — needs wary/grudging/reluctant C3)',
      'I4 (trust crash — no standalone pool)',
    ],
  };
}

export interface EvaluateParams {
  events: Event[];
  state: UserState;
  now: Date;
  config?: Partial<RulesConfig>;
  context?: EngineContext;
  rules?: Rule[];
  detectors?: Detector[];
  linePools?: Record<string, string[]>;
  randomFn?: () => number;
}

export function voicePoolSuffix(intensity?: number): 'mild' | 'strict' | null {
  return intensity === 1 ? 'mild' : intensity === 3 ? 'strict' : null;
}

export function interpolateText(
  template: string,
  data: { task?: string; title?: string; n?: string | number; thing?: string; prayer?: string; time?: string }
): string {
  let text = template;
  if (!data.title && /\{title\}/i.test(text)) {
    text=text.replace(/,\s*\{title\}\s*,/gi, ',')
      .replace(/\{title\},\s*/gi, '')
      .replace(/,\s*\{title\}/gi, '')
      .replace(/\{title\}\.\s*/gi, '')
      .replace(/\s*\{title\}\s*/gi, ' ')
      .replace(/\s+([.,!?])/g,'$1').replace(/^,\s*/,'').replace(/\s{2,}/g,' ').trim();
  }
  // One pass over the authored template: a user's title may literally
  // contain "$&", "{prayer}" or "(beat 2)" and must remain ordinary text.
  text=text.replace(/\{(task|thing|prayer|n|title|time)\}/g,(match,key:keyof typeof data)=>{
    const value=data[key];return value===undefined?match:String(value);
  });

  return text;
}

export function isQuietHours(now: Date, quiet_hours?: { start: string; end: string } | null, timeZone = 'UTC'): boolean {
  if (!quiet_hours || !quiet_hours.start || !quiet_hours.end) return false;

  const [startH, startM] = quiet_hours.start.split(':').map(Number);
  const [endH, endM] = quiet_hours.end.split(':').map(Number);

  let currentMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  if (timeZone !== 'UTC') {
    try {
      const local = new Intl.DateTimeFormat('en-GB', {
        timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(now);
      currentMinutes = Number(local.find(part => part.type === 'hour')?.value) * 60
        + Number(local.find(part => part.type === 'minute')?.value);
    } catch {
      // Existing profiles with a missing or invalid zone keep the original UTC behavior.
    }
  }
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  if (startMinutes <= endMinutes) {
    // Within same day (e.g. 13:00 to 15:00)
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  } else {
    // Crosses midnight (e.g. 22:00 to 07:00)
    return currentMinutes >= startMinutes || currentMinutes < endMinutes;
  }
}

export class RulesEngine {
  private config: RulesConfig;
  private rules: Rule[];
  private detectors: Detector[];
  private linePools: Record<string, string[]>;
  private randomFn: () => number;

  constructor(options?: {
    config?: Partial<RulesConfig>;
    rules?: Rule[];
    detectors?: Detector[];
    linePools?: Record<string, string[]>;
    randomFn?: () => number;
  }) {
    this.config = {
      ...DEFAULT_RULES_CONFIG,
      ...(options?.config || {})
    };
    this.rules = options?.rules || FIRST_THREE_RULES;
    this.detectors = options?.detectors || [
      pokeDetector,
      toggleLoopDetector,
      taskDueDetector,
      prayerDetector,
      bulkMarkDetector,
      taskOverdueDetector,
      taskMoveDetector,
      eveningReviewDetector,
      morningReviewDetector,
      rhythmCheckInDetector,
      planCheckInDetector,
      lateCompletionDetector,timedCompletionDetector,calmReturnDetector,
      idleDetector,
      promiseDetector,
      streakAndPraiseDetector,
      addDeleteLoopDetector,
      markThenUndoDetector,
      undoAfterPraiseDetector,
      idleTeasingDetector,
      teaseScoreDetector,
      fatigueRecoveryDetector,
    ];
    this.linePools = options?.linePools || (linesData as any).pools || {};
    this.randomFn = options?.randomFn || Math.random;
  }

  public evaluate(params: EvaluateParams): Nag | null {
    const config: RulesConfig = {
      ...this.config,
      ...(params.config || {})
    };
    const rules = params.rules || this.rules;
    const detectors = params.detectors || this.detectors;
    const pools = params.linePools || this.linePools;
    const randomFn = params.randomFn || this.randomFn;

    const { state, now, context } = params;
    const events=params.events.filter(event=>{const t=new Date(event.occurred_at).getTime();return Number.isFinite(t)&&t<=now.getTime();});

    // G8: Off-switch check
    if (state.nags_enabled === false) {
      return null;
    }

    // G10, G19: Screen awareness check
    const currentScreen = context?.current_screen;
    if (currentScreen && config.silenced_screens.includes(currentScreen.toLowerCase())) {
      return null;
    }

    // G8: Quiet hours
    const inQuietHours = isQuietHours(now, state.quiet_hours, state.timezone);

    // Derived tiers
    const trustTier = getTrustTier(state.trust);
    const teaseTier = getTeaseTier(events, now,state.timezone);

    // Run detectors to collect signals
    const signals: Signal[] = [];
    for (const detector of detectors) {
      const detected = detector(events, state, now, config, context);
      signals.push(...detected);
    }

    if (signals.length === 0) {
      return null;
    }

    // Sort rules by priority descending (G1, G3)
    const sortedRules = [...rules].sort((a, b) => b.priority - a.priority);

    for (const rule of sortedRules) {
      if (!rule.enabled) continue;

      // Screen match if specified
      if (rule.screens && rule.screens.length > 0) {
        if (!currentScreen || !rule.screens.includes(currentScreen)) {
          continue;
        }
      }

      // Trust tier match if specified (compare numerical rank, not alphabetical string!)
      if (rule.min_trust_tier && TRUST_TIER_RANK[trustTier] < TRUST_TIER_RANK[rule.min_trust_tier]) continue;
      if (rule.max_trust_tier && TRUST_TIER_RANK[trustTier] > TRUST_TIER_RANK[rule.max_trust_tier]) continue;

      // Level match if specified
      if (rule.min_level && state.level < rule.min_level) continue;
      if (rule.max_level && state.level > rule.max_level) continue;

      if (inQuietHours && rule.detector !== 'poke_count') continue;

      const ruleHistory = context?.rule_history?.filter((h) => h.rule_id === rule.id) ?? [];
      if (rule.daily_cap > 0) {
        const today = profileDayKey(now,state.timezone);
        const dailyCount = ruleHistory.filter(h => profileDayKey(h.fired_at,state.timezone) === today && h.fired_at<=now).length;
        if (dailyCount >= rule.daily_cap) continue;
      }

      const evalContext: EngineContext = {
        ...(context || {}),
        random_roll: context?.random_roll ?? randomFn(),
      };
      const matchingSignal = signals.find((signal) => {
        if (signal.detector !== rule.detector || (rule.match && !rule.match(signal, state, evalContext))) return false;
        if(context?.excluded_passive_claims?.some(x=>x.rule_id===rule.id&&(x.reminder_key===undefined||x.reminder_key===signal.data?.reminder_key)))return false;
        if (rule.detector === 'task_due' && signal.data?.reminder_key) {
          // Once per scheduled occurrence and phase, not a global cooldown
          // shared by all the user's tasks. Legacy records still count toward the cap.
          return !ruleHistory.some((h) => h.fired_at<=now && h.reminder_key === signal.data.reminder_key);
        }
        if((rule.detector==='prayer_window_passed'||rule.detector==='task_move'||rule.detector==='evening_review'||rule.detector==='morning_review'||rule.detector==='rhythm_checkin'||rule.detector==='plan_checkin'||rule.detector==='late_completion'||rule.detector==='timed_completion'||rule.detector==='calm_return') && signal.data?.reminder_key &&
          ruleHistory.some(h=>h.fired_at<=now&&h.reminder_key===signal.data.reminder_key))return false;
        return rule.cooldown_s <= 0 || !ruleHistory.some(
          (h) => h.fired_at<=now && (now.getTime() - h.fired_at.getTime()) / 1000 < rule.cooldown_s,
        );
      });
      if (!matchingSignal) continue;

      // We have our winning rule! Construct Nag and return (G1)
      const constructed = this.constructBeats({
        rule,
        signal: matchingSignal,
        state,
        trustTier,
        teaseTier,
        pools,
        config,
        context,
        now,
        randomFn
      });

      if (constructed.beats.length === 0) continue;

      return {
        speaker: rule.speaker,
        beats: constructed.beats,
        delivery: rule.delivery,
        rule_id: rule.id,
        line_id: constructed.line_id,
        ...(rule.detector === 'task_due' && matchingSignal.data?.reminder_key ? {
          task_id: matchingSignal.data.task_id,
          reminder_key: matchingSignal.data.reminder_key,
          ...(matchingSignal.data.deferred_task_reminder?{deferred_task_reminder:matchingSignal.data.deferred_task_reminder}:{}),
        } : {}),
        ...(rule.detector === 'prayer_window_passed' && matchingSignal.data?.prayer_key ? {
          prayer: matchingSignal.data.prayer_key,
          prayer_date: matchingSignal.data.prayer_date,
          reminder_key: matchingSignal.data.reminder_key,
        } : {}),
        ...(rule.detector==='task_overdue'&&matchingSignal.data?.overdue_target?{
          reminder_key:matchingSignal.data.reminder_key,overdue_target:matchingSignal.data.overdue_target,task_id:matchingSignal.data.task_id,
        }:{}),
        ...(rule.detector==='calm_return'&&matchingSignal.data?.calm_return_target?{
          reminder_key:matchingSignal.data.reminder_key,calm_return_target:matchingSignal.data.calm_return_target,
        }:{}),
        ...(rule.detector==='timed_completion'&&matchingSignal.data?.timed_completion_target?{
          reminder_key:matchingSignal.data.reminder_key,timed_completion_target:matchingSignal.data.timed_completion_target,
        }:{}),
        ...(rule.detector==='late_completion'&&matchingSignal.data?.late_completion_target?{
          reminder_key:matchingSignal.data.reminder_key,late_completion_target:matchingSignal.data.late_completion_target,
        }:{}),
        ...(rule.detector==='plan_checkin'&&matchingSignal.data?.plan_target?{
          reminder_key:matchingSignal.data.reminder_key,plan_target:matchingSignal.data.plan_target,
        }:{}),
        ...(rule.detector==='rhythm_checkin'&&matchingSignal.data?.rhythm_target?{
          reminder_key:matchingSignal.data.reminder_key,rhythm_target:matchingSignal.data.rhythm_target,
        }:{}),
        ...(rule.detector==='morning_review'&&matchingSignal.data?.morning_target?{
          reminder_key:matchingSignal.data.reminder_key,morning_target:matchingSignal.data.morning_target,
        }:{}),
        ...(rule.detector==='evening_review'&&matchingSignal.data?.evening_target?{
          reminder_key:matchingSignal.data.reminder_key,evening_target:matchingSignal.data.evening_target,
        }:{}),
        ...(rule.detector==='task_move'&&matchingSignal.data?.move_target?{
          task_id:matchingSignal.data.task_id,reminder_key:matchingSignal.data.reminder_key,move_target:matchingSignal.data.move_target,
        }:{}),
        ...(rule.detector === 'toggle_loop' && matchingSignal.data?.task_id ? {
          task_id: matchingSignal.data.task_id,
        } : {}),
      };
    }

    return null;
  }

  private constructBeats(params: {
    rule: Rule;
    signal: Signal;
    state: UserState;
    trustTier: TrustTier;
    teaseTier: string;
    pools: Record<string, string[]>;
    config: RulesConfig;
    context?: EngineContext;
    now: Date;
    randomFn: () => number;
  }): { beats: NagBeat[]; line_id?: string } {
    const { rule, signal, state, trustTier, teaseTier, pools, config, context, now, randomFn } = params;

    // Determine title for interpolation
    let title = '';
    if (state.gender === 'male') title = 'Mr';
    else if (state.gender === 'female') title = 'Miss';

    const interpData = {
      task: signal.data?.task_title || 'task',
      thing: signal.data?.thing || signal.data?.task_title || 'that',
      prayer: signal.data?.prayer || 'prayer',
      time: signal.data?.time,
      title,
      n: signal.data?.n ?? signal.data?.tap_count ?? signal.data?.flip_count ?? ''
    };

    // Check teasing fatigue override
    let fatigueOverridePool: string | null = null;
    if (teaseTier === 'tired' || teaseTier === 'exhausted' || teaseTier === 'done') {
      if (rule.detector === 'poke_count') {
        fatigueOverridePool = `fatigue_${teaseTier}_poke`;
      } else if (rule.detector === 'toggle_loop') {
        fatigueOverridePool = `fatigue_${teaseTier}_toggle`;
      } else if (
        (rule.id === 'F1_tease_shutdown' && !signal.data?.back_too_soon) ||
        rule.id === 'A3_idle_teasing_close'
      ) {
        fatigueOverridePool = `fatigue_${teaseTier}_shutdown`;
      }
    }

    // If multi-beat rule (e.g. task_due, bulk_mark)
    if (rule.beats && rule.beats.length > 0) {
      const beatsResult: NagBeat[] = [];
      let primaryLineId: string | undefined;
      const reserved=new Set<string>();
      for (const beatConfig of rule.beats) {
        const poolKey = fatigueOverridePool || (signal.data?.deferred_task_reminder?signal.data.pool_key:undefined) || beatConfig.pool_key || rule.pool_id;
        const picked = this.pickLine(poolKey, trustTier, pools, config, context, now, randomFn, Boolean(title), state.intensity,interpData,reserved);
        if (picked) {
          if (!primaryLineId) primaryLineId = picked.line_id;
          reserved.add(picked.line_id);reserved.add(interpolateText(picked.text,interpData));
          beatsResult.push({
            line_id:picked.line_id,
            text: interpolateText(picked.text, interpData),
            delay_ms: beatConfig.delay_ms
          });
        }
      }
      return { beats: beatsResult, line_id: primaryLineId };
    }

    // Single pool rule (may contain inline "(beat 2)" split marker as in H_streak_milestone)
    const poolKey = fatigueOverridePool || signal.data?.pool_key || rule.pool_id;
    const picked = this.pickLine(poolKey, trustTier, pools, config, context, now, randomFn, Boolean(title), state.intensity,interpData);
    if (!picked) return { beats: [] };

    const formatted = interpolateText(picked.text, interpData);
    if (picked.text.includes('(beat 2)')) {
      const parts = picked.text.split(/\s*\(beat 2\)\s*/i).filter(Boolean).map(part=>interpolateText(part,interpData));
      return {
        line_id: picked.line_id,
        beats: parts.map((part, idx) => ({
          line_id:picked.line_id,
          text: part.trim(),
          delay_ms: idx === 0 ? 0 : 2000,
        })),
      };
    }

    return {
      line_id: picked.line_id,
      beats: [
        {
          line_id:picked.line_id,
          text: formatted,
          delay_ms: 0
        }
      ]
    };
  }

  private pickLine(
    poolKey: string,
    trustTier: TrustTier,
    pools: Record<string, string[]>,
    config: RulesConfig,
    context: EngineContext | undefined,
    now: Date,
    randomFn: () => number,
    hasTitle = true,
    intensity?: number,
    interpData:Parameters<typeof interpolateText>[1]={},
    reserved:ReadonlySet<string>=new Set(),
  ): { text: string; line_id: string } | null {
    const tierPoolKey=trustTier==='sus'?poolKey:`${poolKey}_${trustTier}`;
    const tone=voicePoolSuffix(intensity);
    const candidates=[...new Set(tone?[`${tierPoolKey}_${tone}`,tierPoolKey,`${poolKey}_${tone}`,poolKey]:[tierPoolKey,poolKey])];
    const cutoffMs=config.repetition_suppression_days*86400000;
    const recent=new Map<string,number>();
    for(const h of context?.rule_history??[]){
      const at=h.fired_at.getTime();
      if(at>now.getTime()||now.getTime()-at>cutoffMs)continue;
      for(const id of [...(h.line_ids??[]),...(h.line_id?[h.line_id]:[]),...(h.lines??[]),...(h.line?[h.line]:[])])
        recent.set(id,Math.max(at,recent.get(id)??-Infinity));
    }
    const pick=<T>(items:T[])=>items[Math.min(items.length-1,Math.max(0,Math.floor(randomFn()*items.length)))];
    const fallback:Array<{text:string;line_id:string;last:number}>=[];
    for(const key of candidates){
      const indexed=(pools[key]??[]).map((text,index)=>({text,line_id:key+':'+index})).filter(item=>!reserved.has(item.line_id)&&!reserved.has(interpolateText(item.text,interpData)));
      const neutral=indexed.filter(item=>! /\{title\}/i.test(item.text));
      const lines=!hasTitle&&neutral.length?neutral:indexed;
      const age=lines.map(item=>{
        const rendered=interpolateText(item.text,interpData);
        return {...item,last:Math.max(recent.get(item.line_id)??-Infinity,recent.get(item.text)??-Infinity,recent.get(rendered)??-Infinity)};
      });
      const newLines=age.filter(item=>item.last===-Infinity);
      if(newLines.length)return pick(newLines);
      fallback.push(...age);
    }
    if(!fallback.length)return null;
    // A genuinely exhausted bank reuses the least recently shown line,
    // never a random repeat while fresh lines in the same situation exist.
    const oldest=Math.min(...fallback.map(item=>item.last));
    return pick(fallback.filter(item=>item.last===oldest));
  }
}
