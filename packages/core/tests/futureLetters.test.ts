import { describe, expect, it } from 'vitest';
import { createFutureLetter, canOpenFutureLetter, openFutureLetter, visibleFutureLetters } from '../src/game/futureLetters';
describe('future-self letters', () => {
 const draft = { id: 'letter-1', writtenAt: '2026-12-09', openOn: '2027-01-09', message: 'Keep going.' };
 it('seals letters until their chosen date', () => {
  const letter = createFutureLetter(draft);
  expect(canOpenFutureLetter(letter, '2027-01-08')).toBe(false);
  expect(canOpenFutureLetter(letter, '2027-01-09')).toBe(true);
  expect(() => openFutureLetter(letter, '2027-01-08')).toThrow();
  expect(openFutureLetter(letter, '2027-01-09').openedAt).toBe('2027-01-09');
 });
 it('does not reveal sealed messages in view models', () => {
  const letter = createFutureLetter(draft);
  expect(visibleFutureLetters([letter], '2026-12-10')[0]).not.toHaveProperty('message');
  expect(visibleFutureLetters([letter], '2027-01-09')[0].message).toBe('Keep going.');
 });
 it('rejects invalid dates and empty messages', () => {
  expect(() => createFutureLetter({ ...draft, openOn: '2026-02-30' })).toThrow();
  expect(() => createFutureLetter({ ...draft, openOn: '2026-12-09' })).toThrow();
  expect(() => createFutureLetter({ ...draft, message: ' ' })).toThrow();
 });
});
