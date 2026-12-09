/** Original daily gift rotation; never a wish, purchase, or task prerequisite. */
export type DailyGift = Readonly<{ id: string; title: string; note: string; kind: 'keepsake'|'decor'|'letter' }>;
export type GiftClaim = Readonly<{ dayKey: string; giftId: string }>;
export const DAILY_GIFTS: readonly DailyGift[] = [
 {id:'pressed-leaf',title:'Pressed leaf',note:'It looked better before I found it.',kind:'keepsake'},
 {id:'tiny-lantern',title:'Tiny lantern',note:'For when you stay up too late.',kind:'decor'},
 {id:'folded-note',title:'Folded note',note:'Do not make a big deal of this.',kind:'letter'},
 {id:'paper-crane',title:'Paper crane',note:'It took exactly one attempt. Obviously.',kind:'keepsake'},
 {id:'window-star',title:'Window star',note:'The room needed something less gloomy.',kind:'decor'},
 {id:'tea-ticket',title:'Tea ticket',note:'One imaginary tea. No refunds.',kind:'keepsake'},
 {id:'ink-letter',title:'Ink letter',note:'I wrote something. You may read it.',kind:'letter'},
];
/** dayKey must be a real YYYY-MM-DD calendar date; timezone is chosen by the caller. */
export function giftForDay(dayKey: string, gifts: readonly DailyGift[] = DAILY_GIFTS): DailyGift {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) throw new Error('Expected YYYY-MM-DD');
 const [y,m,d]=dayKey.split('-').map(Number);
 const date=new Date(Date.UTC(y,m-1,d));
 if(date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d) throw new Error('Invalid date');
 if(gifts.length===0) throw new Error('No gifts configured');
 const days=Math.floor(date.getTime()/86400000);
 return gifts[((days%gifts.length)+gifts.length)%gifts.length];
}
export function claimDailyGift(dayKey: string, previous: readonly GiftClaim[], gifts: readonly DailyGift[] = DAILY_GIFTS): Readonly<{ claims: readonly GiftClaim[]; gift: DailyGift; alreadyClaimed: boolean }> {
 const gift=giftForDay(dayKey,gifts);
 const alreadyClaimed=previous.some(c=>c.dayKey===dayKey);
 return {claims:alreadyClaimed?previous:[...previous,{dayKey,giftId:gift.id}],gift,alreadyClaimed};
}
