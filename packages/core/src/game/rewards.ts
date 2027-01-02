export const giftCoins = [10, 10, 10, 15, 15, 15, 40] as const;
export const shopItems = [
  { id: 'lamp', name: 'Study lamp', icon: '◒', cost: 20, detail: 'A little light for X’s desk.' },
  { id: 'plant', name: 'Desk plant', icon: '✿', cost: 30, detail: 'X insists it can keep this alive.' },
  { id: 'books', name: 'Book stack', icon: '▤', cost: 45, detail: 'A place for the notes X won’t show you yet.' },
] as const;
export const wardrobeItems = [
  { id: 'starter_coat', name: 'Everyday coat', cost: 0, source: 'starter', detail: 'X’s original coat. Always available.' },
  { id: 'blue_hour_cardigan', name: 'Blue Hour cardigan', cost: 0, source: 'earned', detail: 'Earned after three completed tasks. A midnight-blue cardigan with gold stitching.' },
  { id: 'moonlit_vest', name: 'Moonlit vest', cost: 60, source: 'shop', detail: 'A fitted plum vest and soft scarf, tailored for every room pose.' },
] as const;
export type WardrobeItemId = typeof wardrobeItems[number]['id'];
export const starterOutfit: WardrobeItemId = 'starter_coat';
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
  outfit_owned: WardrobeItemId[];
  equipped_outfit: WardrobeItemId;
  outcome: string;
  star_jar_available?: boolean;
  gift_photo_pieces?:number;
  gift_note_pages?:number;
  earning_model?:'focus'|'legacy_capped';
  focus_sessions?:number;focus_days?:number;first_steps_ready?:boolean;showed_up_ready?:boolean;
}
/** Refuse wrong-owner or incomplete wallet receipts before changing the UI.
 * A negative balance may be genuine after undoing an already spent credit. */
export function parseOwnedRewards(value:unknown,owner:string):RewardsState|null {
  if(!owner||!value||typeof value!=='object')return null;
  const v=value as Record<string,unknown>;
  const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n);
  const list=(rows:unknown):rows is string[]=>Array.isArray(rows)&&rows.length<=500&&
    rows.every(r=>typeof r==='string'&&r.length>0&&r.length<=100)&&new Set(rows).size===rows.length;
  if(v.owner_id!==owner||!int(v.coins)||!int(v.level)||v.level<1||!int(v.tasks)||v.tasks<0||
    !int(v.best_streak)||v.best_streak<0||!int(v.gift_day)||v.gift_day<1||v.gift_day>7||
    typeof v.claimed_today!=='boolean'||typeof v.room_open!=='boolean'||
    !list(v.owned)||!list(v.claimed)||(v.equipped!==null&&(typeof v.equipped!=='string'||!v.owned.includes(v.equipped)))||
    typeof v.outcome!=='string'||!v.outcome||v.outcome.length>100||
    (v.star_jar_available!==undefined&&typeof v.star_jar_available!=='boolean')||
    (v.gift_photo_pieces!==undefined&&(!int(v.gift_photo_pieces)||v.gift_photo_pieces<0||v.gift_photo_pieces>3))||
    (v.gift_note_pages!==undefined&&(!int(v.gift_note_pages)||v.gift_note_pages<0||v.gift_note_pages>5)))return null;
  if(v.earning_model!==undefined&&v.earning_model!=='focus'&&v.earning_model!=='legacy_capped')return null;
  if(v.earning_model==='focus'&&(!int(v.focus_sessions)||v.focus_sessions<0||!int(v.focus_days)||v.focus_days<0||v.focus_days>v.focus_sessions||
   typeof v.first_steps_ready!=='boolean'||typeof v.showed_up_ready!=='boolean'||(v.focus_sessions>=3&&!v.first_steps_ready)||(v.focus_days>=5&&!v.showed_up_ready)))return null;
  const outfit=v.outfit_owned??[starterOutfit],equippedOutfit=v.equipped_outfit??starterOutfit;
  if(!list(outfit)||!outfit.includes(starterOutfit)||outfit.some(o=>!wardrobeItems.some(w=>w.id===o))||
    typeof equippedOutfit!=='string'||!outfit.includes(equippedOutfit))return null;
  return {coins:v.coins,level:v.level,tasks:v.tasks,best_streak:v.best_streak,gift_day:v.gift_day,
    claimed_today:v.claimed_today,room_open:v.room_open,owned:v.owned,claimed:v.claimed,equipped:v.equipped as string|null,
    outfit_owned:outfit as WardrobeItemId[],equipped_outfit:equippedOutfit as WardrobeItemId,outcome:v.outcome,
    star_jar_available:v.star_jar_available as boolean|undefined,gift_photo_pieces:v.gift_photo_pieces as number|undefined,gift_note_pages:v.gift_note_pages as number|undefined,
    ...(v.earning_model===undefined?{}:{earning_model:v.earning_model as 'focus'|'legacy_capped'}),
    ...(v.earning_model==='focus'?{focus_sessions:v.focus_sessions as number,focus_days:v.focus_days as number,first_steps_ready:v.first_steps_ready as boolean,showed_up_ready:v.showed_up_ready as boolean}:{})};
}
export function nextGiftDay(lastStep: number, daysSince: number | null): number {
  if (daysSince === null || lastStep < 1 || lastStep > 7) return 1;
  if (daysSince <= 0) return lastStep;
  return lastStep === 7 ? 1 : lastStep + 1;
}

/** Present the server's current gift without guessing eligibility from device time. */
export function describeDailyGift(state: Pick<RewardsState, 'gift_day' | 'claimed_today' | 'gift_photo_pieces' | 'gift_note_pages'>) {
  const index = state.gift_day - 1;
  const coins = giftCoins[index];
  if (coins === undefined) return null;
  return {
    step: state.gift_day,
    coins,
    claimed: state.claimed_today,
    photoPieces:state.gift_photo_pieces,
    notePages:state.gift_note_pages,
    noteBonus:state.gift_note_pages!==undefined&&state.gift_note_pages<5&&state.gift_day===7&&!state.claimed_today,
    photoBonus:state.gift_photo_pieces!==undefined&&state.gift_photo_pieces<3&&state.gift_day===5&&!state.claimed_today,
    nextStep: state.claimed_today ? nextGiftDay(state.gift_day, 1) : null,
    slots: giftCoins.map((amount, i) => ({
      step: i + 1,
      coins: amount,
      status: i < index || (i === index && state.claimed_today)
        ? 'collected' as const
        : i === index ? 'ready' as const : 'upcoming' as const,
    })),
  };
}

