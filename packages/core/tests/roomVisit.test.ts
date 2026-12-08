import { expect, it } from 'vitest';
import { pokeDuringRoomVisit, type RoomVisit } from '../src/game/roomVisit';

it('lets a visitor tap normally, warns, and asks them to leave only after they keep tapping', () => {
  let visit: RoomVisit | null = null;
  const reactions = Array.from({length:10}, (_,i) => {
    const next = pokeDuringRoomVisit(visit, 1000 * i);
    visit = next.visit;
    return next.reaction;
  });
  expect(reactions).toEqual(['normal','normal','normal','normal','normal','warn','normal','normal','normal','leave']);
});

it('does not carry teasing into a fresh visit or after a break', () => {
  expect(pokeDuringRoomVisit({ taps:9,lastTap:1000 },16000).reaction).toBe('normal');
  expect(pokeDuringRoomVisit(null,1500).visit.taps).toBe(1);
});

it('lets the room be revisited while X calms down on a fixed deadline', async () => {
  const { ROOM_SULK_MS, roomSulkRemaining } = await import('../src/game/roomVisit');
  const end = 1000 + ROOM_SULK_MS;
  expect(roomSulkRemaining(end, 1000)).toBe(ROOM_SULK_MS);
  expect(roomSulkRemaining(end, 8000)).toBe(ROOM_SULK_MS - 7000);
  expect(roomSulkRemaining(end, end)).toBe(0);
  expect(roomSulkRemaining(end, end + 1)).toBe(0);
});

it('does not let pre-sulk pokes make the first tap after returning count as angry', async () => {
  const { pokeDetector } = await import('../src/rules/detectors/pokeDetector');
  const { DEFAULT_RULES_CONFIG } = await import('../src/rules/config');
  const { ROOM_SULK_MS } = await import('../src/game/roomVisit');
  const start = Date.parse('2026-12-08T10:00:00Z');
  const now = new Date(start + ROOM_SULK_MS + 100);
  const events = Array.from({length:10}, (_,i) => ({
    type:'x_poked', screen:'room', occurred_at:new Date(start-20+i).toISOString(), payload:{count:1},
  }));
  events.push({ type:'x_poked', screen:'room', occurred_at:now.toISOString(), payload:{count:1} });
  const signal = pokeDetector(events, {} as Parameters<typeof pokeDetector>[1], now, DEFAULT_RULES_CONFIG,
    { current_screen:'room', room_poke_boundary:start });
  expect(signal[0].data.tier).toBe('flat');
});

it('retains the original home shutdown without counting room teasing toward it', async () => {
  const { computeTeaseScore } = await import('../src/rules/detectors/teasingDetectors');
  const { DEFAULT_RULES_CONFIG } = await import('../src/rules/config');
  const now=new Date('2026-12-08T10:00:00Z');
  const taps=(screen: string, count: number) => Array.from({length:count},(_,i)=>({
    type:'x_poked',screen,occurred_at:new Date(now.getTime()-1000-i).toISOString(),payload:{count:1},
  }));
  expect(computeTeaseScore(taps('room',30),now,DEFAULT_RULES_CONFIG).shouldShutdown).toBe(false);
  expect(computeTeaseScore([...taps('room',30),...taps('home',1)],now,DEFAULT_RULES_CONFIG).shouldShutdown).toBe(false);
  expect(computeTeaseScore(taps('home',30),now,DEFAULT_RULES_CONFIG).shouldShutdown).toBe(true);
});
