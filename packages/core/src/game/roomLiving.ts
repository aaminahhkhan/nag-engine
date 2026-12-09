/**
 * Reusable room-life state: local-only atmosphere and furniture interactions.
 * No rewards, payment, essential scheduling, or server mutation depend on these.
 */
export type LivingRoomSide = 'chair' | 'cupboard';
export type RoomLivingState = Readonly<{
  lampOn: boolean;
  curtainsOpen: boolean;
  wateredOn: string | null;
  bookPage: number;
  bedMade: boolean;
  tidyDesk: boolean;
  mirrorChecks: number;
  wardrobeOpened: boolean;
  visits: number;
}>;
export type RoomLivingAction =
  | 'lamp' | 'curtains' | 'water-plant' | 'read-book' | 'make-bed'
  | 'tidy-desk' | 'mirror' | 'wardrobe' | 'visit';
export type RoomLivingResult = Readonly<{
  state: RoomLivingState;
  line: string;
  changed: boolean;
}>;
export const ROOM_LIVING_DEFAULT: RoomLivingState = Object.freeze({
  lampOn: false,
  curtainsOpen: true,
  wateredOn: null,
  bookPage: 0,
  bedMade: false,
  tidyDesk: false,
  mirrorChecks: 0,
  wardrobeOpened: false,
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
  return {
    lampOn: typeof v.lampOn === 'boolean' ? v.lampOn : false,
    curtainsOpen: typeof v.curtainsOpen === 'boolean' ? v.curtainsOpen : true,
    wateredOn: typeof v.wateredOn === 'string' && validDay(v.wateredOn) ? v.wateredOn : null,
    bookPage: int('bookPage', 999999),
    bedMade: typeof v.bedMade === 'boolean' ? v.bedMade : false,
    tidyDesk: typeof v.tidyDesk === 'boolean' ? v.tidyDesk : false,
    mirrorChecks: int('mirrorChecks', 999999),
    wardrobeOpened: typeof v.wardrobeOpened === 'boolean' ? v.wardrobeOpened : false,
    visits: int('visits', 999999),
  };
}
export function interactWithRoom(
  state: RoomLivingState, action: RoomLivingAction, localDay: string,
): RoomLivingResult {
  if (!validDay(localDay)) throw new Error('Expected valid local YYYY-MM-DD date');
  switch (action) {
    case 'lamp': {
      const lampOn = !state.lampOn;
      return {state:{...state,lampOn},line:lampOn
        ? 'X: “It feels warmer with the lamp on.”'
        : 'X: “A little darkness is fine, too.”',changed:true};
    }
    case 'curtains': {
      const curtainsOpen = !state.curtainsOpen;
      return {state:{...state,curtainsOpen},line:curtainsOpen
        ? 'X: “There. The world is still out there.”'
        : 'X: “No peeking, then.”',changed:true};
    }
    case 'water-plant': {
      if (state.wateredOn === localDay) return {state,line:'X: “It has had enough water today.”',changed:false};
      return {state:{...state,wateredOn:localDay},line:'X: “Good. You remembered the little things.”',changed:true};
    }
    case 'read-book': {
      const bookPage = state.bookPage + 1;
      return {state:{...state,bookPage},line:bookLines[(bookPage-1)%bookLines.length],changed:true};
    }
    case 'make-bed': {
      const bedMade = !state.bedMade;
      return {state:{...state,bedMade},line:bedMade
        ? 'X: “Neat. It almost looks like someone responsible lives here.”'
        : 'X: “That blanket had a good run.”',changed:true};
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
    case 'wardrobe': {
      const wardrobeOpened = !state.wardrobeOpened;
      return {state:{...state,wardrobeOpened},line:wardrobeOpened
        ? 'X: “The olive coat is mine. You may borrow the scarf.”'
        : 'X: “Mind the door. It sticks.”',changed:true};
    }
    case 'visit': return {state:{...state,visits:state.visits+1},line:'X: “Back again? Make yourself at home.”',changed:true};
    default: throw new Error('Unknown room interaction');
  }
}
