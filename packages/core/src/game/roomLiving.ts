/**
 * Reusable room-life state: local-only atmosphere and furniture interactions.
 * No rewards, payment, essential scheduling, or server mutation depend on these.
 */
export type LivingRoomSide = 'chair' | 'cupboard';
export type RoomLivingState = Readonly<{
  lampOn: boolean;
  candleOn: boolean;
  curtainsOpen: boolean;
  wateredOn: string | null;
  bookPage: number;
  bedMade: boolean;
  tidyDesk: boolean;
  mirrorChecks: number;
  wardrobeOpened: boolean;
  cupboardUnlocked: boolean;
  visits: number;
}>;
export type RoomLivingAction =
  | 'lamp' | 'candle' | 'curtains' | 'view-window' | 'open-curtains' | 'water-plant' | 'read-book' | 'make-bed'
  | 'tidy-desk' | 'mirror' | 'wardrobe' | 'arrive-cupboard' | 'visit';
export type RoomLivingResult = Readonly<{
  state: RoomLivingState;
  line: string;
  changed: boolean;
}>;
export const ROOM_LIVING_DEFAULT: RoomLivingState = Object.freeze({
  lampOn: true,
  candleOn: true,
  curtainsOpen: true,
  wateredOn: null,
  bookPage: 0,
  bedMade: false,
  tidyDesk: false,
  mirrorChecks: 0,
  wardrobeOpened: false,
  cupboardUnlocked: false,
  visits: 0,
});
const bookLines = [
  'X turns a page. “That one has a good ending.”',
  '“There is a folded map between these chapters.”',
  '“This one is about finding your way home.”',
  '“I did not say I was reading it twice.”',
] as const;
function validDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = new Date(day + 'T00:00:00.000Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0,10) === day;
}
export function roomLivingFromUnknown(value: unknown): RoomLivingState {
  if (typeof value !== 'object' || !value) return ROOM_LIVING_DEFAULT;
  const v = value as Record<string, unknown>;
  const int = (name: string, max: number) =>
    typeof v[name] === 'number' && Number.isSafeInteger(v[name]) && (v[name] as number) >= 0 && (v[name] as number) <= max
      ? v[name] as number : 0;
  // Old room saves had cupboard access without a gate. Preserve that access.
  const cupboardUnlocked=typeof v.cupboardUnlocked==='boolean'
    ? v.cupboardUnlocked : typeof v.wardrobeOpened==='boolean';
  return {
    // Older previews used lampOn for the candle. The wall lamp was
    // always lit in that art, so preserve the legacy candle choice.
    lampOn: typeof v.candleOn === 'boolean' && typeof v.lampOn === 'boolean' ? v.lampOn : true,
    candleOn: typeof v.candleOn === 'boolean' ? v.candleOn : typeof v.lampOn === 'boolean' ? v.lampOn : true,
    curtainsOpen: typeof v.curtainsOpen === 'boolean' ? v.curtainsOpen : true,
    wateredOn: typeof v.wateredOn === 'string' && validDay(v.wateredOn) ? v.wateredOn : null,
    bookPage: int('bookPage', 999999),
    bedMade: typeof v.bedMade === 'boolean' ? v.bedMade : false,
    tidyDesk: typeof v.tidyDesk === 'boolean' ? v.tidyDesk : false,
    mirrorChecks: int('mirrorChecks', 999999),
    wardrobeOpened: cupboardUnlocked && v.wardrobeOpened===true,
    cupboardUnlocked,
    visits: int('visits', 999999),
  };
}
export const STARTER_WARDROBE_OUTFIT={id:'old-olive-coat',name:'Old olive coat',coins:0} as const;

/** The first outfit is X's existing look, not a Shop purchase or new currency grant. */
export function starterWardrobeOutfit(state:RoomLivingState){
  return state.cupboardUnlocked?STARTER_WARDROBE_OUTFIT:null;
}

export function interactWithRoom(
  state: RoomLivingState, action: RoomLivingAction, localDay: string,
): RoomLivingResult {
  if (!validDay(localDay)) throw new Error('Expected valid local YYYY-MM-DD date');
  switch (action) {
    case 'lamp': {
      const lampOn = !state.lampOn;
      return {state:{...state,lampOn},line:lampOn
        ? 'X: “That’s better. I can see the page again.”'
        : 'X: “Let’s leave the big light off for a bit.”',changed:true};
    }
    case 'candle': {
      const candleOn = !state.candleOn;
      return {state:{...state,candleOn},line:candleOn
        ? 'X: “The candle’s enough for me.”'
        : 'X: “I’ll light it again when it gets darker.”',changed:true};
    }
    case 'view-window':
      return {state,line:'',changed:false};
    case 'open-curtains':
      return state.curtainsOpen
        ? {state,line:'',changed:false}
        : {state:{...state,curtainsOpen:true},line:'',changed:true};
    case 'curtains': {
      const curtainsOpen = !state.curtainsOpen;
      return {state:{...state,curtainsOpen},line:curtainsOpen
        ? 'X: “There. The world is still out there.”'
        : 'X: “No peeking, then.”',changed:true};
    }
    case 'water-plant': {
      if (state.wateredOn === localDay) return {state,line:'X: “It has had enough water today.”',changed:false};
      return {state:{...state,wateredOn:localDay},line:'X: “There. It was looking a little thirsty.”',changed:true};
    }
    case 'read-book': {
      const bookPage = state.bookPage + 1;
      return {state:{...state,bookPage},line:bookLines[(bookPage-1)%bookLines.length],changed:true};
    }
    case 'make-bed': {
      const bedMade = !state.bedMade;
      return {state:{...state,bedMade},line:bedMade
        ? 'X: “That blanket is folded perfectly.”'
        : 'X: “Back to a comfortable heap.”',changed:true};
    }
    case 'tidy-desk': {
      const tidyDesk = !state.tidyDesk;
      return {state:{...state,tidyDesk},line:tidyDesk
        ? 'X: “I can find my pencil again.”'
        : 'X: “A bit of mess has its uses.”',changed:true};
    }
    case 'mirror': {
      const mirrorChecks = state.mirrorChecks + 1;
      const lines = [
        'X: “You look like you have a plan.”',
        'X: “That face says you need a break.”',
        'X: “You are still here. That counts.”',
      ];
      return {state:{...state,mirrorChecks},line:lines[(mirrorChecks-1)%lines.length],changed:true};
    }
    case 'arrive-cupboard': {
      if(state.cupboardUnlocked)return {state,line:'',changed:false};
      return {state:{...state,cupboardUnlocked:true},line:'X: “Go on, have a look. I don’t keep much in there.”',changed:true};
    }
    case 'wardrobe': {
      if(!state.cupboardUnlocked)return {state,line:'Walk over with X to open the cupboard.',changed:false};
      const wardrobeOpened = !state.wardrobeOpened;
      return {state:{...state,wardrobeOpened},line:wardrobeOpened
        ? 'X: “The olive coat is mine. You may borrow the scarf.”'
        : 'X: “Mind the door. It sticks.”',changed:true};
    }
    case 'visit': return {state:{...state,visits:state.visits+1},line:'X: “Back again? Make yourself at home.”',changed:true};
    default: throw new Error('Unknown room interaction');
  }
}
