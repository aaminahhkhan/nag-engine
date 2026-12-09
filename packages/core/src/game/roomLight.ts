import type { RewardsState } from './rewards';

type DecorState = Pick<RewardsState, 'room_open' | 'owned' | 'equipped'>;

// Reuse the existing shop unlock and ownership. Never remove an earned interaction.
export function canUseStudyLamp(state: DecorState | null): boolean {
  return state?.room_open === true && state.equipped === 'lamp' && state.owned.includes('lamp');
}

export function studyLampStorageKey(account: string): string | null {
  return account.trim() ? '@lifequest/room-light/v1/' + encodeURIComponent(account) : null;
}

export function readStudyLamp(raw: string | null): boolean {
  return raw === 'lit';
}
