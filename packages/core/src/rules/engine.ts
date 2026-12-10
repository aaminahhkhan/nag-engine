import linesData from '../content/lines.sus.json';
import { DEFAULT_RULES_CONFIG } from './config';
import { bulkMarkDetector } from './detectors/bulkMarkDetector';
import { idleDetector } from './detectors/idleDetector';
import { pokeDetector } from './detectors/pokeDetector';
import { prayerDetector } from './detectors/prayerDetector';
import { promiseDetector } from './detectors/promiseDetector';
import { streakAndPraiseDetector } from './detectors/streakAndPraiseDetector';
import { taskDueDetector } from './detectors/taskDueDetector';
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
  const susPools = Object.keys((linesData as any).pools || {}).filter(key => !/_(gentle|direct)$/.test(key));
  const nonSusTiers: TrustTier[] = ['wary', 'grudging', 'reluctant'];
  const missingTrustTierPools: string[] = [];
  for (const tier of nonSusTiers) {
    for (const poolKey of susPools) {
      missingTrustTierPools.push(`${poolKey}_${tier}`);
    }
  }
  return {
    missingTrustTierPools,
    missingCatalogSusPools: [
      'A2 (merged into A1_taps_3_5 / 6_9 / 10_up)',
      'C1 (trivial tasks — silent by design)',
      'D6 (merged into D5)',
      'E4 (delegates to I2)',
      'F2 / F3 / F4 (grouped as F1_cooldown_screen, F1_back_too_soon, F1_back_and_calm)',
      'H1_beat_2 / H1_beat_3 (3-beat note in heading; pool H has single line)',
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

export function interpolateText(
  template: string,
  data: { task?: string; title?: string; n?: string | number; thing?: string; prayer?: string }
): string {
  let text = template;

  if (data.task !== undefined) {
    text = text.replace(/\{task\}/g, data.task);
  }
  if (data.thing !== undefined) {
    text = text.replace(/\{thing\}/g, data.thing);
  }
  if (data.prayer !== undefined) {
    text = text.replace(/\{prayer\}/g, data.prayer);
  }
  if (data.n !== undefined) {
    text = text.replace(/\{n\}/g, String(data.n));
  }

  const title = data.title || '';
  if (title) {
    text = text.replace(/\{title\}/g, title);
  } else if (/\{title\}/i.test(text)) {
    text = text
      .replace(/,\s*\{title\}\s*,/gi, ',')
      .replace(/\{title\},\s*/gi, '')
      .replace(/,\s*\{title\}/gi, '')
      .replace(/\{title\}\.\s*/gi, '')
      .replace(/\s*\{title\}\s*/gi, ' ')
      .replace(/\s+([.,!?])/g, '$1')
      .replace(/^,\s*/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  return text;
}

export function intensityPoolKey(pool: string, intensity: number | undefined, pools: Record<string, string[]>): string {
  const variant = intensity === 1 ? `${pool}_gentle` : intensity === 3 ? `${pool}_direct` : pool;
  return pools[variant]?.length ? variant : pool;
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

    const { events, state, now, context } = params;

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
    const teaseTier = getTeaseTier(events, now);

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
        const today = now.toISOString().slice(0, 10);
        const dailyCount = ruleHistory.filter((h) => h.fired_at.toISOString().slice(0, 10) === today).length;
        if (dailyCount >= rule.daily_cap) continue;
      }

      const evalContext: EngineContext = {
        ...(context || {}),
        random_roll: context?.random_roll ?? randomFn(),
      };
      const matchingSignal = signals.find((signal) => {
        if (signal.detector !== rule.detector || (rule.match && !rule.match(signal, state, evalContext))) return false;
        if (rule.detector === 'task_due' && signal.data?.reminder_key) {
          // Once per scheduled occurrence and phase, not a global cooldown
          // shared by all the user's tasks. Legacy records still count toward the cap.
          return !ruleHistory.some((h) => h.reminder_key === signal.data.reminder_key);
        }
        return rule.cooldown_s <= 0 || !ruleHistory.some(
          (h) => (now.getTime() - h.fired_at.getTime()) / 1000 < rule.cooldown_s,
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
      for (const beatConfig of rule.beats) {
        const poolKey = fatigueOverridePool || beatConfig.pool_key || rule.pool_id;
        const picked = this.pickLine(intensityPoolKey(poolKey, state.intensity, pools), trustTier, pools, config, context, now, randomFn, Boolean(title));
        if (picked) {
          if (!primaryLineId) primaryLineId = picked.line_id;
          beatsResult.push({
            text: interpolateText(picked.text, interpData),
            delay_ms: beatConfig.delay_ms
          });
        }
      }
      return { beats: beatsResult, line_id: primaryLineId };
    }

    // Single pool rule (may contain inline "(beat 2)" split marker as in H_streak_milestone)
    const poolKey = fatigueOverridePool || signal.data?.pool_key || rule.pool_id;
    const picked = this.pickLine(intensityPoolKey(poolKey, state.intensity, pools), trustTier, pools, config, context, now, randomFn, Boolean(title));
    if (!picked) return { beats: [] };

    const formatted = interpolateText(picked.text, interpData);
    if (formatted.includes('(beat 2)')) {
      const parts = formatted.split(/\s*\(beat 2\)\s*/i).filter(Boolean);
      return {
        line_id: picked.line_id,
        beats: parts.map((part, idx) => ({
          text: part.trim(),
          delay_ms: idx === 0 ? 0 : 2000,
        })),
      };
    }

    return {
      line_id: picked.line_id,
      beats: [
        {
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
    hasTitle = true
  ): { text: string; line_id: string } | null {
    // Look up tier-specific pool first (e.g. I2_wary), fall back to sus pool (poolKey)
    const tierPoolKey = trustTier !== 'sus' ? `${poolKey}_${trustTier}` : poolKey;
    const resolvedPoolKey =
      pools[tierPoolKey] && pools[tierPoolKey].length > 0 ? tierPoolKey : poolKey;
    const rawLines = pools[resolvedPoolKey];
    if (!rawLines || rawLines.length === 0) return null;

    // Filter out lines used within repetition_suppression_days (G7) by line_id OR raw/interpolated text
    const cutoffMs = config.repetition_suppression_days * 86400000;
    const recentLines = new Set<string>();
    const recentLineIds = new Set<string>();

    if (context?.rule_history) {
      for (const h of context.rule_history) {
        if (now.getTime() - h.fired_at.getTime() <= cutoffMs) {
          if (h.line) recentLines.add(h.line);
          if (h.line_id) recentLineIds.add(h.line_id);
        }
      }
    }

    const indexedPool = rawLines.map((text, index) => ({
      text,
      line_id: `${resolvedPoolKey}:${index}`,
    }));

    // When gender is unset (no title), prefer lines without {title} so phrasing stays natural (G5)
    const candidateLines = hasTitle
      ? indexedPool
      : (() => {
          const withoutTitle = indexedPool.filter((item) => !/\{title\}/i.test(item.text));
          return withoutTitle.length > 0 ? withoutTitle : indexedPool;
        })();

    const availableLines = candidateLines.filter(
      (item) => !recentLineIds.has(item.line_id) && !recentLines.has(item.text)
    );
    const poolToUse = availableLines.length > 0 ? availableLines : candidateLines;

    const idx = Math.floor(randomFn() * poolToUse.length);
    return poolToUse[idx];
  }
}
