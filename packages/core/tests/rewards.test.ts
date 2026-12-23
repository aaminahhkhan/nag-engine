import { describe, expect, it } from 'vitest';
import { giftCoins, nextGiftDay, shopItems, achievementDefs, wardrobeItems, starterOutfit } from '../src';

describe('reward progression', () => {
  it('advances on the next day but keeps one claim per day', () => {
    expect(nextGiftDay(0, null)).toBe(1);
    expect(nextGiftDay(4, 0)).toBe(4);
    expect(nextGiftDay(4, 1)).toBe(5);
    expect(nextGiftDay(7, 1)).toBe(1);
  });
  it('resumes at the next gift after any gap, and day seven is highest', () => {
    expect(nextGiftDay(6, 9)).toBe(7);
    expect(nextGiftDay(1, 2)).toBe(2);
    expect(nextGiftDay(7, 24)).toBe(1);
    expect(nextGiftDay(4, -1)).toBe(4);
    expect(giftCoins[6]).toBe(Math.max(...giftCoins));
  });
  it('separates earned achievements and shop cosmetics', () => {
    expect(shopItems.every(item => item.cost > 0)).toBe(true);
    expect(achievementDefs.map(item => item.id).some(id => shopItems.some(item => item.id === (id as string)))).toBe(false);
  });
  it('keeps starter, earned and purchased outfits distinct', () => {
    expect(starterOutfit).toBe('starter_coat');
    expect(wardrobeItems.map(item => item.source)).toEqual(['starter','earned','shop']);
    expect(wardrobeItems.find(item => item.id === 'moonlit_vest')?.cost).toBeGreaterThan(0);
    expect(wardrobeItems.find(item => item.id === 'blue_hour_cardigan')?.cost).toBe(0);
  });
});

