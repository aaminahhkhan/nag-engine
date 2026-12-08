import { Detector, Event, RulesConfig, Signal, UserState, EngineContext } from '../types';

export const pokeDetector: Detector = (
  events: Event[],
  _state: UserState,
  now: Date,
  config: RulesConfig,
  context?: EngineContext
): Signal[] => {
  if (context?.allow_poke_reply === false) return [];

  // Find all x_poked events sorted chronologically
  const pokes = events
    .filter((event) => {
      if (event.type !== 'x_poked') return false;
      if (context?.current_screen === 'room') {
        return event.screen === 'room' && (context.room_poke_boundary === undefined ||
          new Date(event.occurred_at).getTime() > context.room_poke_boundary);
      }
      return context?.current_screen ? event.screen !== 'room' : true;
    })
    .map((e) => ({
      ...e,
      date: new Date(e.occurred_at)
    }))
    .filter((e) => e.date <= now)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  if (pokes.length === 0) return [];

  const latestPoke = pokes[pokes.length - 1];
  const timeSinceLastPokeSec = (now.getTime() - latestPoke.date.getTime()) / 1000;

  // If the latest poke is too old (e.g. > 10 seconds ago relative to now), don't trigger a new nag
  if (timeSinceLastPokeSec > 10) {
    return [];
  }

  // Calculate session pokes: consecutive pokes where each gap <= reset_s (120s)
  let sessionPokes = [latestPoke];
  for (let i = pokes.length - 2; i >= 0; i--) {
    const current = pokes[i];
    const prev = sessionPokes[0];
    const gapSec = (prev.date.getTime() - current.date.getTime()) / 1000;
    if (gapSec <= config.poke.reset_s) {
      sessionPokes.unshift(current);
    } else {
      break;
    }
  }

  const tapCount = sessionPokes.length;

  let tier: 'flat' | 'irritated' | 'annoyed' | 'angry' = 'flat';
  let poolKey = 'A1_taps_1_2';

  if (tapCount >= config.poke.threshold_angry) {
    tier = 'angry';
    poolKey = 'A1_taps_1_2'; // fallback or specific
    poolKey = 'A1_taps_10_up';
  } else if (tapCount >= config.poke.threshold_annoyed) {
    tier = 'annoyed';
    poolKey = 'A1_taps_6_9';
  } else if (tapCount >= config.poke.threshold_irritated) {
    tier = 'irritated';
    poolKey = 'A1_taps_3_5';
  } else {
    tier = 'flat';
    poolKey = 'A1_taps_1_2';
  }

  return [
    {
      id: 'poke_count',
      detector: 'poke_count',
      data: {
        tap_count: tapCount,
        tier,
        pool_key: poolKey,
        last_poke_time: latestPoke.date
      },
      confidence: 1.0,
      occurred_at: latestPoke.date
    }
  ];
};
