export const giftCoins = [10, 10, 10, 15, 15, 15, 40] as const;
export const shopItems = [
  { id: 'lamp', name: 'Study lamp', icon: '◒', cost: 20, detail: 'A little light for X’s desk.' },
  { id: 'plant', name: 'Desk plant', icon: '✿', cost: 30, detail: 'X insists it can keep this alive.' },
  { id: 'books', name: 'Book stack', icon: '▤', cost: 45, detail: 'A place for the notes X won’t show you yet.' },
] as const;
export const achievementDefs = [
  { id: 'first_steps', name: 'First steps', metric: 'tasks', target: 3, coins: 10, detail: 'Complete three tasks.' },
  { id: 'showed_up', name: 'Showed up', metric: 'best_streak', target: 5, coins: 15, detail: 'Reach a five-day best streak.' },
  { id: 'getting_there', name: 'Getting there', metric: 'level', target: 5, coins: 20, detail: 'Reach level five.' },
] as const;
export type RewardAction = 'view' | 'gift' | 'buy' | 'equip' | 'claim';
export interface RewardsState {
  coins: number;
  level: number;
  tasks: number;
  best_streak: number;
  gift_day: number;
  claimed_today: boolean;
  room_open: boolean;
  owned: string[];
  claimed: string[];
  equipped: string | null;
  outcome: string;
}
export function nextGiftDay(lastStep: number, daysSince: number | null): number {
  if (daysSince === null || lastStep < 1 || lastStep > 7) return 1;
  if (daysSince <= 0) return lastStep;
  return lastStep === 7 ? 1 : lastStep + 1;
}
