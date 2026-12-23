import { describe, expect, it } from 'vitest';
import { describeDailyGift } from '../src';

describe('Daily Gift visible progress', () => {
  it('shows the server-selected gift ready, leaving future gifts upcoming', () => {
    const gift = describeDailyGift({gift_day: 3, claimed_today: false});
    expect(gift?.coins).toBe(10);
    expect(gift?.nextStep).toBeNull();
    expect(gift?.slots.map(slot => slot.status)).toEqual([
      'collected', 'collected', 'ready', 'upcoming', 'upcoming', 'upcoming', 'upcoming',
    ]);
  });
  it('marks the last gift collected and points to the new cycle without enabling it', () => {
    const gift = describeDailyGift({gift_day: 7, claimed_today: true});
    expect(gift?.coins).toBe(40);
    expect(gift?.nextStep).toBe(1);
    expect(gift?.slots.every(slot => slot.status === 'collected')).toBe(true);
    expect(describeDailyGift({gift_day: 1, claimed_today: false})?.slots[0].status).toBe('ready');
  });
  it('shows a photo bonus only on an unclaimed fifth step with a known incomplete collection',()=>{
    expect(describeDailyGift({gift_day:5,claimed_today:false,gift_photo_pieces:1})?.photoBonus).toBe(true);
    expect(describeDailyGift({gift_day:5,claimed_today:true,gift_photo_pieces:2})?.photoBonus).toBe(false);
    expect(describeDailyGift({gift_day:5,claimed_today:false,gift_photo_pieces:3})?.photoBonus).toBe(false);
    expect(describeDailyGift({gift_day:4,claimed_today:false,gift_photo_pieces:1})?.photoBonus).toBe(false);
    expect(describeDailyGift({gift_day:5,claimed_today:false})?.photoPieces).toBeUndefined();
  });
  it('shows the seventh gift note only while an unclaimed page is available',()=>{
    expect(describeDailyGift({gift_day:7,claimed_today:false,gift_note_pages:4})?.noteBonus).toBe(true);
    expect(describeDailyGift({gift_day:7,claimed_today:true,gift_note_pages:5})?.noteBonus).toBe(false);
    expect(describeDailyGift({gift_day:7,claimed_today:false,gift_note_pages:5})?.noteBonus).toBe(false);
    expect(describeDailyGift({gift_day:6,claimed_today:false,gift_note_pages:1})?.noteBonus).toBe(false);
    expect(describeDailyGift({gift_day:7,claimed_today:false})?.notePages).toBeUndefined();
  });
  it.each([-1,0,1.5,8,NaN])('does not show an actionable claim for invalid gift %s', gift_day => {
    expect(describeDailyGift({gift_day, claimed_today:false})).toBeNull();
  });
});
