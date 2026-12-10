import type { ProjectCard } from './projects';

export const focusDurations = [15, 25, 45] as const;
type FocusDuration = (typeof focusDurations)[number];

export type FocusSession = {
  id: string;
  minutes: FocusDuration;
  remainingMs: number;
  endAtMs: number | null;
};

export type FocusAction =
  | { kind: 'start'; id: string; minutes: FocusDuration }
  | { kind: 'pause' | 'resume' | 'discard' | 'log'; id: string };

export function isFocusSession(value: unknown): value is FocusSession {
  if (!value || typeof value !== 'object') return false;
  const session = value as Partial<FocusSession>;
  return typeof session.id === 'string' && session.id.length > 0
    && session.minutes !== undefined && focusDurations.includes(session.minutes)
    && typeof session.remainingMs === 'number' && Number.isFinite(session.remainingMs)
    && session.remainingMs > 0 && session.remainingMs <= session.minutes * 60_000
    && (session.endAtMs === null || (typeof session.endAtMs === 'number' && Number.isFinite(session.endAtMs)));
}

export function focusRemainingMs(session: FocusSession, nowMs: number): number {
  if (session.endAtMs === null) return session.remainingMs;
  return Math.max(0, Math.min(session.remainingMs, session.endAtMs - nowMs));
}

export function updateCardFocus(
  cards: ProjectCard[], cardId: string, action: FocusAction, today: string, nowMs: number,
): ProjectCard[] {
  const card = cards.find(item => item.id === cardId);
  if (!card) return cards;
  const session = card.focusSession;
  let update: Partial<ProjectCard>;

  if (action.kind === 'start') {
    if (card.completed || cards.some(item => item.focusSession)) return cards;
    const remainingMs = action.minutes * 60_000;
    update = { focusSession: { id: action.id, minutes: action.minutes, remainingMs, endAtMs: nowMs + remainingMs } };
  } else {
    if (!session || session.id !== action.id) return cards;
    const remainingMs = focusRemainingMs(session, nowMs);
    switch (action.kind) {
      case 'pause':
        if (session.endAtMs === null || remainingMs === 0) return cards;
        update = { focusSession: { ...session, remainingMs, endAtMs: null } };
        break;
      case 'resume':
        if (session.endAtMs !== null) return cards;
        update = { focusSession: { ...session, endAtMs: nowMs + remainingMs } };
        break;
      case 'discard':
        update = { focusSession: undefined };
        break;
      case 'log':
        if (remainingMs > 0) return cards;
        update = {
          focusSession: undefined,
          progress: [{ id: session.id, date: today, note: `Focus session: ${session.minutes} min.` }, ...card.progress],
        };
        break;
    }
  }

  return cards.map(item => item === card ? { ...item, ...update } : item);
}
