import { describe, expect, it } from 'vitest';
import { initialHunt, inspectHuntSpot, huntProgress, ROOM_HUNT_CLUES } from '../src/game/roomScavengerHunt';
describe('room scavenger hunt', () => {
 it('finds each clue once and keeps old state immutable', () => {
  const a=initialHunt(); const b=inspectHuntSpot(a,'desk');
  expect(a.found).toHaveLength(0); expect(b.discovered).toHaveLength(1);
  expect(inspectHuntSpot(b.state,'desk').discovered).toHaveLength(0);
 });
 it('completes after all five spots are explored', () => {
  let s=initialHunt();
  for(const c of ROOM_HUNT_CLUES) s=inspectHuntSpot(s,c.spot).state;
  expect(huntProgress(s)).toEqual({found:5,total:5,complete:true});
  expect(s.finished).toBe(true);
 });
});
