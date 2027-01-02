import { describe, expect, it } from 'vitest';
import { giftCoins, nextGiftDay, shopItems, achievementDefs, wardrobeItems, starterOutfit, parseOwnedRewards } from '../src';

describe('reward progression', () => {
  it('rejects another account or damaged receipt without inventing wallet values',()=>{
    const receipt={owner_id:'A',coins:-10,level:2,tasks:3,best_streak:1,gift_day:2,claimed_today:false,room_open:true,owned:['plant'],claimed:[],equipped:'plant',outcome:'view'};
    expect(parseOwnedRewards(receipt,'A')?.coins).toBe(-10);
    expect(parseOwnedRewards(receipt,'B')).toBeNull();
    for(const invalid of [{coins:null},{gift_photo_pieces:4},{gift_note_pages:6},{gift_note_pages:-1},{gift_photo_pieces:-1},{gift_photo_pieces:'1'},{gift_day:8},{owned:null},{equipped:'lamp'},{claimed_today:'false'},{outfit_owned:['moonlit_vest']},{equipped_outfit:'moonlit_vest'}])
      expect(parseOwnedRewards({...receipt,...invalid},'A')).toBeNull();
  });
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


it('uses canonical focus milestone eligibility without interpreting a bulk checkbox count as spendable progress',()=>{
 const row={owner_id:'A',coins:10,level:2,tasks:1000,best_streak:5,gift_day:2,claimed_today:false,room_open:true,owned:[],claimed:[],equipped:null,outcome:'view',earning_model:'focus',focus_sessions:0,focus_days:0,first_steps_ready:false,showed_up_ready:false};
 expect(parseOwnedRewards(row,'A')).toMatchObject({tasks:1000,focus_sessions:0,first_steps_ready:false,showed_up_ready:false});
 expect(parseOwnedRewards({...row,focus_sessions:3,first_steps_ready:false},'A')).toBeNull();
 expect(parseOwnedRewards({...row,focus_days:4},'A')).toBeNull();
 expect(parseOwnedRewards({...row,first_steps_ready:true},'A')).toMatchObject({first_steps_ready:true}); // grandfathered eligibility
});
