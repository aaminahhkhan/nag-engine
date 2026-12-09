/** Offline room scavenger hunt: deterministic discovery progress, no essential features gated. */
export type HuntSpot = 'desk' | 'window' | 'bookshelf' | 'wardrobe' | 'bed';
export type HuntClue = Readonly<{ id: string; spot: HuntSpot; hint: string }>;
export type HuntState = Readonly<{ found: readonly string[]; finished: boolean }>;
export const ROOM_HUNT_CLUES: readonly HuntClue[] = [
 { id: 'ink-mark', spot: 'desk', hint: 'A faint mark beside the place you work.' },
 { id: 'rain-note', spot: 'window', hint: 'Something hides where raindrops gather.' },
 { id: 'folded-page', spot: 'bookshelf', hint: 'A page that was never part of the book.' },
 { id: 'loose-button', spot: 'wardrobe', hint: 'One button has no coat to belong to.' },
 { id: 'paper-moon', spot: 'bed', hint: 'A little moon sleeps where X rests.' },
];
export function initialHunt(): HuntState { return { found: [], finished: false }; }
export function inspectHuntSpot(state: HuntState, spot: HuntSpot, clues: readonly HuntClue[] = ROOM_HUNT_CLUES): Readonly<{ state: HuntState; discovered: readonly HuntClue[] }> {
 const discovered = clues.filter(c => c.spot === spot && !state.found.includes(c.id));
 const found = [...state.found, ...discovered.map(c => c.id)];
 return { state: { found, finished: clues.every(c => found.includes(c.id)) }, discovered };
}
export function huntProgress(state: HuntState, clues: readonly HuntClue[] = ROOM_HUNT_CLUES): Readonly<{ found: number; total: number; complete: boolean }> {
 const found = clues.filter(c => state.found.includes(c.id)).length;
 return { found, total: clues.length, complete: found === clues.length };
}
