export const ROOM_SULK_MS = 20_000;

export function roomSulkRemaining(sulkEndsAt: number, now: number) {
  return Math.max(0, sulkEndsAt - now);
}
const TAP_GAP_MS = 15_000;

export type RoomVisit = { taps: number; lastTap: number };
export function pokeDuringRoomVisit(previous: RoomVisit | null, now: number) {
  const consecutive = previous !== null && now >= previous.lastTap && now - previous.lastTap < TAP_GAP_MS;
  const taps = consecutive ? previous.taps + 1 : 1;
  return { visit: { taps, lastTap: now }, reaction: taps >= 10 ? 'leave' : taps === 6 ? 'warn' : 'normal' } as const;
}
