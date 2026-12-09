import { describe, expect, it } from 'vitest';
import { playRps, xHandForRound, tallyRps } from '../src/game/rockPaperScissors';
describe('X rock paper scissors', () => {
 it('is deterministic per round and seed', () => {
  expect(xHandForRound(2, 42)).toBe(xHandForRound(2, 42));
  expect(playRps('rock', 2, 42)).toEqual(playRps('rock', 2, 42));
 });
 it('correctly evaluates all nine outcomes', () => {
  for (let i = 0; i < 30; i++) {
   const x = xHandForRound(i, 42);
   for (const player of ['rock', 'paper', 'scissors'] as const) {
    const r = playRps(player, i, 42);
    expect(r.result).toBe(player === x ? 'draw'
      : (player === 'rock' && x === 'scissors') || (player === 'paper' && x === 'rock') || (player === 'scissors' && x === 'paper') ? 'win' : 'lose');
   }
  }
 });
 it('tallies rounds without changing the input', () => {
  const start = { wins: 0, losses: 0, draws: 0 };
  const round = playRps('paper', 1, 7);
  const next = tallyRps(start, round);
  expect(next.wins + next.losses + next.draws).toBe(1);
  expect(start.wins).toBe(0);
 });
 it('rejects invalid values', () => {
  expect(() => xHandForRound(-1, 0)).toThrow();
  expect(() => playRps('invalid' as never, 0, 0)).toThrow();
 });
});
