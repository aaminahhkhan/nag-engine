export const STAR_ROUND_MS=25_000;
export const STAR_SLOT_MS=1_800;
export type StarRound=Readonly<{startedAt:number;pausedAt?:number;lastCaught:number;score:number}>;
export function startStarRound(startedAt:number):StarRound{
  return {startedAt,lastCaught:-1,score:0};
}
export function starRoundAt(round:StarRound,now:number){
  const elapsed=Math.max(0,(round.pausedAt??now)-round.startedAt);
  const remaining=Math.max(0,STAR_ROUND_MS-elapsed);
  const slot=Math.floor(elapsed/STAR_SLOT_MS);
  return {remaining,slot:round.pausedAt!==undefined||remaining===0||round.lastCaught===slot?null:slot};
}
export function pauseStarRound(round:StarRound,now:number):StarRound{
  return round.pausedAt===undefined?{...round,pausedAt:now}:round;
}
export function resumeStarRound(round:StarRound,now:number):StarRound{
  const {pausedAt,...active}=round;
  if(pausedAt===undefined)return round;
  return {...active,startedAt:round.startedAt+Math.max(0,now-pausedAt)};
}
export function catchRoomStar(round:StarRound,slot:number,now:number):StarRound{
  if(starRoundAt(round,now).slot!==slot)return round;
  return {...round,lastCaught:slot,score:round.score+1};
}
export function readBestStarScore(raw:string|null){
  if (raw===null) return 0;
  const score=Number(raw);
  if (!/^\d+$/.test(raw)||!Number.isSafeInteger(score)) throw Error('Unreadable best star score');
  return score;
}
