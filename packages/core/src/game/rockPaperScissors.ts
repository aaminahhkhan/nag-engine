/** Original rock-paper-scissors game against X; deterministic for replay and tests. */
export type Hand = 'rock' | 'paper' | 'scissors';
export type MatchResult = 'win' | 'lose' | 'draw';
export type RpsRound = Readonly<{ player: Hand; x: Hand; result: MatchResult; xLine: string }>;
const hands: readonly Hand[] = ['rock', 'paper', 'scissors'];
export function xHandForRound(roundIndex: number, seed: number): Hand {
  if (!Number.isSafeInteger(roundIndex) || roundIndex < 0 || !Number.isSafeInteger(seed)) {
    throw new Error('Round and seed must be safe integers; round must be nonnegative');
  }
  // Predictable seeded mix for offline gameplay, not cryptographic randomness.
  let n = (Math.imul((roundIndex + 1) | 0, 1664525) + (seed | 0) + 1013904223) | 0;
  n ^= n >>> 16;
  return hands[(n >>> 0) % 3];
}
export function playRps(player: Hand, roundIndex: number, seed: number): RpsRound {
  if (!hands.includes(player)) throw new Error('Invalid hand');
  const x = xHandForRound(roundIndex, seed);
  const result: MatchResult = player === x ? 'draw'
    : (player === 'rock' && x === 'scissors') ||
      (player === 'paper' && x === 'rock') ||
      (player === 'scissors' && x === 'paper') ? 'win' : 'lose';
  const xLine = result === 'win' ? 'Fine. One point to you.'
    : result === 'lose' ? 'Predictable. Again?' : 'A tie. How inconvenient.';
  return { player, x, result, xLine };
}
export type RpsScore = Readonly<{ wins: number; losses: number; draws: number }>;
export function tallyRps(score: RpsScore, round: RpsRound): RpsScore {
  return { wins: score.wins + (round.result === 'win' ? 1 : 0),
    losses: score.losses + (round.result === 'lose' ? 1 : 0),
    draws: score.draws + (round.result === 'draw' ? 1 : 0) };
}
