import {validProjectDate} from './projects';

const ownerPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PLAN_ADVICE_PACING_LIMIT=7;
export type PlanAdvicePacing={version:1;owner:string;days:string[]};
export const planAdvicePacingKey=(owner:string)=>ownerPattern.test(owner)?'@lifequest/plan-advice-pacing/v1/'+owner:null;

/** Technical UI acknowledgement only. No title, history rows, minutes, or
 * verdict is stored. Profile date, not device date, is the daily scope;
 * changing zones within the same profile date does not revive the prompt. */
export function readPlanAdvicePacing(raw:string|null,owner:string):PlanAdvicePacing|null{
 if(!planAdvicePacingKey(owner))return null;
 if(raw===null)return {version:1,owner,days:[]};
 try{
  const v=JSON.parse(raw);
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==3||v.version!==1||v.owner!==owner||
    !Array.isArray(v.days)||v.days.length>PLAN_ADVICE_PACING_LIMIT||!v.days.every((day:unknown,i:number)=>typeof day==='string'&&validProjectDate(day)&&(i===0||v.days[i-1]<day)))return null;
  return {version:1,owner,days:[...v.days]};
 }catch{return null;}
}
export function acknowledgePlanAdviceDay(previous:PlanAdvicePacing,day:string):PlanAdvicePacing|null{
 if(!validProjectDate(day)||!readPlanAdvicePacing(JSON.stringify(previous),previous.owner))return null;
 if(previous.days.includes(day))return previous;
 return {...previous,days:[...previous.days,day].sort().slice(-PLAN_ADVICE_PACING_LIMIT)};
}
