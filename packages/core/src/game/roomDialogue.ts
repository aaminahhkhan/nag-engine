export type RoomExitMemory = { count: number; at: number };
export const ROOM_EXIT_MEMORY_MS = 10 * 60_000;

export function recentRoomExits(memory: RoomExitMemory | null, now: number): number {
  return memory && now >= memory.at && now - memory.at < ROOM_EXIT_MEMORY_MS ? memory.count : 0;
}

export function recordRoomExit(memory: RoomExitMemory | null, now: number): RoomExitMemory {
  return {count:Math.min(4,recentRoomExits(memory,now)+1),at:now};
}

const responses = [
  {nudge:'Once was enough. Let me get back to my page.',warning:'Hey. Give me a little space.', exit:'Out. I need a minute.'},
  {nudge:'I saved your spot. Can we not start that again?',warning:'You just came back. Were we not done?', exit:'We just did this. Give me a real minute.'},
  {nudge:'I left the book open this time. Let me finish the page.',warning:'I was going to finish this page, you know.', exit:'Third time. I’m finishing my chapter in peace.'},
  {nudge:'Can we sit here without the poking for a bit?',warning:'Listen. I’m not playing this game again.', exit:'I’m closing the door for a bit. We can start over later.'},
];

export function roomDialogueForVisit(priorExits: number) {
  const index = Number.isFinite(priorExits) ? Math.max(0,Math.min(3,Math.floor(priorExits))) : 0;
  return responses[index];
}

export function roomLineReadingMs(text: string): number {
  return Math.min(12_000, Math.max(3800, 2200 + [...text.trim()].length * 55));
}

export type RoomSpeechLine = {id: string; text: string};
export function queueRoomSpeech(current: readonly RoomSpeechLine[], incoming: readonly RoomSpeechLine[]) {
  const next = [...current];
  for (const line of incoming) {
    if (next.length >= 4) break;
    if (!line.text.trim() || next.some(item => item.id === line.id || item.text === line.text)) continue;
    next.push(line);
  }
  return next;
}

// Once X asks for space, leave the currently visible beat readable but don't
// make the boundary wait behind unrelated reactions. The exit is never dropped.
export function prioritizeRoomExit(current: readonly RoomSpeechLine[], exit: RoomSpeechLine) {
  const shown = current[0];
  return shown && shown.id !== exit.id ? [shown,exit] : [exit];
}
