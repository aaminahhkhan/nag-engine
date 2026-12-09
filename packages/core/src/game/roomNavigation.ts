/** Room-side navigation: keeps X's world coordinates stable across views. */
export type RoomSide = 'desk'|'window';
export type RoomNavigation = Readonly<{side:RoomSide; previousSide:RoomSide|null; transitions:number}>;
export function initialRoomNavigation(side:RoomSide='desk'):RoomNavigation {
 if(side!=='desk'&&side!=='window') throw new Error('Unknown room side');
 return {side,previousSide:null,transitions:0};
}
export function navigateRoom(state:RoomNavigation,side:RoomSide):RoomNavigation {
 if(side!=='desk'&&side!=='window') throw new Error('Unknown room side');
 if(state.side===side) return state;
 return {side,previousSide:state.side,transitions:state.transitions+1};
}
export function toggleRoomSide(state:RoomNavigation):RoomNavigation {
 return navigateRoom(state,state.side==='desk'?'window':'desk');
}
export type RoomObject = 'chair'|'desk'|'bookshelf'|'cupboard'|'window'|'bed'|'plant';
export const ROOM_SIDE_OBJECTS:Readonly<Record<RoomSide,readonly RoomObject[]>> = Object.freeze({
 desk:Object.freeze(['chair','desk','bookshelf','cupboard'] as const),
 window:Object.freeze(['window','bed','plant'] as const),
});
export function objectIsVisible(side:RoomSide,object:RoomObject):boolean {
 if(side!=='desk'&&side!=='window') throw new Error('Unknown room side');
 return ROOM_SIDE_OBJECTS[side].includes(object);
}
