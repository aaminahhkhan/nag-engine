/** Anchor a selected rest interval rather than reapplying it on every tick. */
const MIN=60_000;
export type RestFollowUp={owner:string;day:string;zone:string;until:number;restEndsAt:number};
export function remainingReservedRest(restEndsAt:number,now:number):number {
 if(!Number.isFinite(restEndsAt)||!Number.isFinite(now))return 0;
 return Math.max(0,Math.min(120,Math.ceil((restEndsAt-now)/MIN)));
}
export function makeRestFollowUp(owner:string,day:string,zone:string,now:number,until:number,restEndsAt:number):RestFollowUp|null{
 if(!owner||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!zone||![now,until,restEndsAt].every(Number.isFinite)||
  restEndsAt<=now||until-restEndsAt<3*MIN||until-now>240*MIN)return null;
 return {owner,day,zone,until,restEndsAt};
}
export function restFollowUpState(follow:RestFollowUp,owner:string,day:string,zone:string,now:number):'waiting'|'ready'|'expired'{
 if(follow.owner!==owner||follow.day!==day||follow.zone!==zone||!Number.isFinite(now)||
  now>=follow.until-2*MIN||now>=follow.restEndsAt+3*MIN)return 'expired';
 return now>=follow.restEndsAt?'ready':'waiting';
}
