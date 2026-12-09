import { frameForX, xRoomToViewport, type XBody } from './xProportions';
import { movementFrame } from './xMotion';

export type RoomPoint = {x:number;y:number};

// Opaque hair span in the existing, approved chair art at eye height.
// The standing source contains more transparent padding around his body.
const seated = {width:73,height:116,headSpan:46};
const standing = {width:80,height:112,headSpan:40,footX:49,footY:108};
const chairBox = {left:.73,top:.441,width:.19,height:.188};

export const rugFoot = {x:.54,y:.76};
export const chairFoot = {x:chairBox.left+chairBox.width/2,y:chairBox.top+chairBox.height};
export const chairFloor = {x:.80,y:.704};

export function chairActorBox(room:{width:number;height:number}) {
  return {left:room.width*chairBox.left,top:room.height*chairBox.top,
    width:room.width*chairBox.width,height:room.height*chairBox.height};
}

/** Preserve the standing artwork's aspect ratio and put its boots, not its padded image, on the floor. */
export function standingActorBox(room:{width:number;height:number},foot:RoomPoint,facing:1|-1=1,warning=false) {
  const chair=chairActorBox(room);
  const scale=Math.min(chair.width/seated.width,chair.height/seated.height)*seated.headSpan/standing.headSpan;
  const pivot=facing===1?standing.footX:standing.width-standing.footX;
  const sole=warning?110:standing.footY;
  if (scale <= 0) return {left:0,top:0,width:0,height:0};
  const body: XBody={width:standing.width,standingHeight:standing.height,
    seatedHeight:seated.height,floorY:room.height*foot.y/scale+standing.height-sole,
    chairSeatY:chair.top/scale+seated.height,chairX:chair.left/scale};
  const center=room.width*foot.x/scale+standing.width/2-pivot;
  const frame=xRoomToViewport(frameForX('stand',center,body),scale);
  return {left:frame.left,top:frame.top,width:frame.width,height:frame.height};
}

/** Convert the shared deterministic walk endpoints to an animated room offset. */
export function roomWalkDelta(room:{width:number;height:number},from:RoomPoint,to:RoomPoint) {
  const travel=(a:number,b:number)=>{
    const route={fromX:a,toX:b,durationMs:1,pose:'walk' as const};
    return movementFrame({...route,elapsedMs:1}).left-movementFrame({...route,elapsedMs:0}).left;
  };
  return {dx:travel(from.x*room.width,to.x*room.width),dy:travel(from.y*room.height,to.y*room.height)};
}
