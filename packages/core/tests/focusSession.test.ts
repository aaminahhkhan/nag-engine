import { describe, expect, it } from 'vitest';
import { focusRemainingMs, isFocusSession, updateCardFocus } from '../src/planner/focusSession';
import type { ProjectCard } from '../src/planner/projects';

const today = '2026-12-10';
const now = Date.parse(today + 'T12:00:00Z');
const minutes = (amount: number) => amount * 60_000;
const card = (id: string): ProjectCard => ({ id, title: id, kind: 'exam', dueDate: '', nextStep: '', progress: [] });

describe('project focus timer', () => {
  it('restores a running timer from its deadline and protects paused time', () => {
    const started = updateCardFocus([card('exam')], 'exam', { kind: 'start', id: 'run', minutes: 15 }, today, now);
    const restored = JSON.parse(JSON.stringify(started[0].focusSession));
    expect(isFocusSession(restored)).toBe(true);
    expect(focusRemainingMs(restored, now + minutes(5))).toBe(minutes(10));
    expect(focusRemainingMs(restored, now - minutes(10))).toBe(minutes(15));

    const paused = updateCardFocus(started, 'exam', { kind: 'pause', id: 'run' }, today, now + minutes(5));
    expect(focusRemainingMs(paused[0].focusSession!, now + minutes(45))).toBe(minutes(10));
    const resumed = updateCardFocus(paused, 'exam', { kind: 'resume', id: 'run' }, today, now + minutes(45));
    expect(focusRemainingMs(resumed[0].focusSession!, now + minutes(50))).toBe(minutes(5));
    expect(focusRemainingMs(resumed[0].focusSession!, now + minutes(55))).toBe(0);
  });

  it('prevents a competing session and logs elapsed time once on the owning card', () => {
    const started = updateCardFocus([card('exam'), card('other')], 'exam', { kind: 'start', id: 'run', minutes: 15 }, today, now);
    expect(updateCardFocus(started, 'other', { kind: 'start', id: 'second', minutes: 25 }, today, now)).toBe(started);
    expect(updateCardFocus(started, 'exam', { kind: 'log', id: 'run' }, today, now)).toBe(started);
    expect(updateCardFocus(started, 'exam', { kind: 'pause', id: 'stale' }, today, now)).toBe(started);

    const logged = updateCardFocus(started, 'exam', { kind: 'log', id: 'run' }, today, now + minutes(15));
    expect(logged[0].focusSession).toBeUndefined();
    expect(logged[0].progress).toEqual([{ id: 'run', date: today, note: 'Focus session: 15 min.' }]);
    expect(logged[1]).toBe(started[1]);
    expect(updateCardFocus(logged, 'exam', { kind: 'log', id: 'run' }, today, now + minutes(16))).toBe(logged);

    const next = updateCardFocus(logged, 'other', { kind: 'start', id: 'next', minutes: 25 }, today, now + minutes(17));
    const discarded = updateCardFocus(next, 'other', { kind: 'discard', id: 'next' }, today, now + minutes(18));
    expect(discarded[1]).toEqual(card('other'));
  });

  it('rejects invalid timer data and missing or complete cards', () => {
    expect(isFocusSession({ id: 'bad', minutes: 15, remainingMs: minutes(16), endAtMs: null })).toBe(false);
    expect(isFocusSession({ id: 'bad', minutes: 15, remainingMs: minutes(5), endAtMs: Infinity })).toBe(false);
    const cards = [{ ...card('exam'), completed: true }];
    const start = { kind: 'start', id: 'run', minutes: 15 } as const;
    expect(updateCardFocus(cards, 'exam', start, today, now)).toBe(cards);
    expect(updateCardFocus(cards, 'deleted', start, today, now)).toBe(cards);
  });
});
