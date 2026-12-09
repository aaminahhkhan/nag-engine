import { movementFrame } from './xMotion';

export type RoomPoint = {x:number;y:number};
type Room = {width:number;height:number};
type ActorArt = Readonly<{width:number;height:number;headSpan:number;pivotX:number;pivotY:number}>;

// Landmarks in the original raster, not the transparent canvas. The seated
// anchor is the back of X's coat where it meets the cushion.
const seated: ActorArt = { width:73, height:116, headSpan:46, pivotX:49, pivotY:76 };
const idle: ActorArt = { width:80, height:112, headSpan:40, pivotX:49, pivotY:108 };
const warningArt: ActorArt = { width:80, height:112, headSpan:44, pivotX:49, pivotY:111 };
const curled: ActorArt = { width:80, height:84, headSpan:33, pivotX:44, pivotY:76 };
const priorChair = { left:.73, top:.441, width:.19, height:.188 };
export const chairSeat = {
  x:priorChair.left + priorChair.width * seated.pivotX/seated.width,
  y:priorChair.top + priorChair.height * seated.pivotY/seated.height,
};
export const rugFoot = {x:.54,y:.76};
export const chairFloor = {x:.80,y:.704};
// The original feet were here before canvas padding was included in the box.
export const chairFoot = {x:.80,y:.629};
export const cornerFloor = {x:.69,y:.625};

function actorBox(room:Room, anchor:RoomPoint, art:ActorArt, facing:1|-1=1) {
  const base = Math.max(0, Math.min(room.width * priorChair.width / seated.width,
    room.height * priorChair.height / seated.height));
  const scale = base * seated.headSpan / art.headSpan;
  const pivot = facing === 1 ? art.pivotX : art.width - art.pivotX;
  return {
    left:room.width * anchor.x - pivot * scale,
    top:room.height * anchor.y - art.pivotY * scale,
    width:art.width * scale,
    height:art.height * scale,
  };
}

export function chairActorBox(room:Room) {
  return actorBox(room,chairSeat,seated);
}

/** Each source retains its native aspect; only the shared head reference sets scale. */
export function standingActorBox(room:Room,foot:RoomPoint,facing:1|-1=1,warning=false) {
  return actorBox(room,foot,warning ? warningArt : idle,facing);
}

export function cornerActorBox(room:Room) {
  return actorBox(room,cornerFloor,curled);
}

/** Convert the shared deterministic walk endpoints to an animated room offset. */
export function roomWalkDelta(room:Room,from:RoomPoint,to:RoomPoint) {
  const travel=(a:number,b:number)=>{
    const route={fromX:a,toX:b,durationMs:1,pose:'walk' as const};
    return movementFrame({...route,elapsedMs:1}).left-movementFrame({...route,elapsedMs:0}).left;
  };
  return {dx:travel(from.x*room.width,to.x*room.width),dy:travel(from.y*room.height,to.y*room.height)};
}

/** Place X's revealed gesture beside the sleeve of the current painted pose. */
export function roomHandRevealBox(room:Room,pose:'chair'|'rug',warning=false) {
  const box=pose==='chair'?chairActorBox(room):standingActorBox(room,rugFoot,1,warning);
  const wrist=pose==='chair' ? {x:.38,y:.57} : {x:.85,y:.65};
  const size=Math.min(31,box.width*.4);
  return { left:box.left+wrist.x*box.width-size/2, top:box.top+wrist.y*box.height-size*.65, size };
}
