import linesData from '../content/lines.sus.json';
import { DEFAULT_RULES_CONFIG } from './config';
import { pokeDetector } from './detectors/pokeDetector';
import { taskDueDetector } from './detectors/taskDueDetector';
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
  UserState
} from './types';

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
  data: { task?: string; title?: string; n?: string | number }
): string {
  let text = template;

  if (data.task !== undefined) {
    text = text.replace(/\{task\}/g, data.task);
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

export function isQuietHours(now: Date, quiet_hours?: { start: string; end: string } | null): boolean {
  if (!quiet_hours || !quiet_hours.start || !quiet_hours.end) return false;

  const [startH, startM] = quiet_hours.start.split(':').map(Number);
  const [endH, endM] = quiet_hours.end.split(':').map(Number);

  const curH = now.getUTCHours();
  const curM = now.getUTCMinutes();
  const currentMinutes = curH * 60 + curM;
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
    this.detectors = options?.detectors || [pokeDetector, toggleLoopDetector, taskDueDetector];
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
    const inQuietHours = isQuietHours(now, state.quiet_hours);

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

      // Trust tier match if specified
      if (rule.min_trust_tier && trustTier < rule.min_trust_tier) continue;
      if (rule.max_trust_tier && trustTier > rule.max_trust_tier) continue;

      // Level match if specified
      if (rule.min_level && state.level < rule.min_level) continue;
      if (rule.max_level && state.level > rule.max_level) continue;

      // Match against signals
      const matchingSignal = signals.find((s) => {
        if (s.detector !== rule.detector) return false;
        if (rule.match) return rule.match(s, state, context || {});
        return true;
      });

      if (!matchingSignal) continue;

      // Check quiet hours: suppress non-poke / notification rules during quiet hours
      if (inQuietHours && rule.detector !== 'poke_count') {
        continue;
      }

      // Check cooldown & daily cap against rule history (G7)
      if (context?.rule_history && context.rule_history.length > 0) {
        // Cooldown
        if (rule.cooldown_s > 0) {
          const lastFired = context.rule_history
            .filter((h) => h.rule_id === rule.id)
            .sort((a, b) => b.fired_at.getTime() - a.fired_at.getTime())[0];

          if (lastFired) {
            const elapsedSec = (now.getTime() - lastFired.fired_at.getTime()) / 1000;
            if (elapsedSec < rule.cooldown_s) {
              continue; // On cooldown
            }
          }
        }

        // Daily cap
        if (rule.daily_cap > 0) {
          const todayStr = now.toISOString().slice(0, 10);
          const firedTodayCount = context.rule_history.filter(
            (h) => h.rule_id === rule.id && h.fired_at.toISOString().slice(0, 10) === todayStr
          ).length;

          if (firedTodayCount >= rule.daily_cap) {
            continue; // Daily cap reached
          }
        }
      }

      // We have our winning rule! Construct Nag and return (G1)
      const beats = this.constructBeats({
        rule,
        signal: matchingSignal,
        state,
        teaseTier,
        pools,
        config,
        context,
        now,
        randomFn
      });

      if (beats.length === 0) continue;

      return {
        speaker: rule.speaker,
        beats,
        delivery: rule.delivery,
        rule_id: rule.id
      };
    }

    return null;
  }

  private constructBeats(params: {
    rule: Rule;
    signal: Signal;
    state: UserState;
    teaseTier: string;
    pools: Record<string, string[]>;
    config: RulesConfig;
    context?: EngineContext;
    now: Date;
    randomFn: () => number;
  }): NagBeat[] {
    const { rule, signal, state, teaseTier, pools, config, context, now, randomFn } = params;

    // Determine title for interpolation
    let title = '';
    if (state.gender === 'male') title = 'Mr';
    else if (state.gender === 'female') title = 'Miss';

    const interpData = {
      task: signal.data?.task_title || 'task',
      title,
      n: signal.data?.tap_count || signal.data?.flip_count || ''
    };

    // Check teasing fatigue override
    let fatigueOverridePool: string | null = null;
    if (teaseTier === 'tired' || teaseTier === 'exhausted' || teaseTier === 'done') {
      if (rule.detector === 'poke_count') {
        fatigueOverridePool = `fatigue_${teaseTier}_poke`;
      } else if (rule.detector === 'toggle_loop') {
        if (signal.data?.locked) {
          fatigueOverridePool = `fatigue_${teaseTier}_shutdown`;
        } else {
          fatigueOverridePool = `fatigue_${teaseTier}_toggle`;
        }
      }
    }

    // If multi-beat rule (e.g. task_due)
    if (rule.beats && rule.beats.length > 0) {
      const beatsResult: NagBeat[] = [];
      for (const beatConfig of rule.beats) {
        const poolKey = fatigueOverridePool || beatConfig.pool_key || rule.pool_id;
        const line = this.pickLine(poolKey, pools, config, context, now, randomFn, Boolean(title));
        if (line) {
          beatsResult.push({
            text: interpolateText(line, interpData),
            delay_ms: beatConfig.delay_ms
          });
        }
      }
      return beatsResult;
    }

    // Single beat rule (e.g. pokes, toggle loop)
    const poolKey = fatigueOverridePool || signal.data?.pool_key || rule.pool_id;
    const line = this.pickLine(poolKey, pools, config, context, now, randomFn, Boolean(title));
    if (!line) return [];

    return [
      {
        text: interpolateText(line, interpData),
        delay_ms: 0
      }
    ];
  }

  private pickLine(
    poolKey: string,
    pools: Record<string, string[]>,
    config: RulesConfig,
    context: EngineContext | undefined,
    now: Date,
    randomFn: () => number,
    hasTitle = true
  ): string | null {
    const rawLines = pools[poolKey];
    if (!rawLines || rawLines.length === 0) return null;

    // Filter out lines used within repetition_suppression_days (G7)
    const cutoffMs = config.repetition_suppression_days * 86400000;
    const recentLines = new Set<string>();

    if (context?.rule_history) {
      for (const h of context.rule_history) {
        if (h.line && now.getTime() - h.fired_at.getTime() <= cutoffMs) {
          recentLines.add(h.line);
        }
      }
    }

    // When gender is unset (no title), prefer lines without {title} so phrasing stays natural (G5)
    const candidateLines = hasTitle
      ? rawLines
      : (() => {
          const withoutTitle = rawLines.filter((l) => !/\{title\}/i.test(l));
          return withoutTitle.length > 0 ? withoutTitle : rawLines;
        })();

    const availableLines = candidateLines.filter((l) => !recentLines.has(l));
    const poolToUse = availableLines.length > 0 ? availableLines : candidateLines;

    const idx = Math.floor(randomFn() * poolToUse.length);
    return poolToUse[idx];
  }
}
