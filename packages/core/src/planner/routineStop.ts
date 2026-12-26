import type {EditableTask} from '../home/taskOrdering';
import {chatRoutineSource} from './chatRoutineEdit';
import type {ReviewedRoutineSource} from './reviewedTaskCreation';
export type ReviewedRoutineStop={owner:string;day:string;zone:string;requestId:string;source:ReviewedRoutineSource};
export type RoutineStopOutcome='stopped'|'changed'|'uncertain';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function makeReviewedRoutineStop(task:EditableTask,owner:string,day:string,zone:string,requestId:string):ReviewedRoutineStop|null{
 const source=chatRoutineSource(task,owner,day,zone);
 return source&&uuid.test(requestId)?{owner,day,zone,requestId,source}:null;
}
export function routineStopStillMatches(review:ReviewedRoutineStop,task:EditableTask|undefined,owner:string,day:string,zone:string):boolean{
 if(!task||review.owner!==owner||review.day!==day||review.zone!==zone)return false;
 const current=chatRoutineSource(task,owner,day,zone);
 return !!current&&JSON.stringify(current)===JSON.stringify(review.source);
}
export function parseRoutineStopReceipt(value:unknown,expected:ReviewedRoutineStop):RoutineStopOutcome{
 if(!value||typeof value!=='object')return 'uncertain';
 const r=value as Record<string,unknown>;
 if(r.owner_id!==expected.owner||r.request_id!==expected.requestId||r.task_id!==expected.source.id||r.revision!==expected.source.revision||r.day!==expected.day||r.zone!==expected.zone)return 'uncertain';
 if(r.outcome==='stopped'&&Number.isInteger(r.pending_removed)&&Number(r.pending_removed)>=0)return 'stopped';
 if(r.outcome==='series_changed'||r.outcome==='calendar_changed')return 'changed';
 return 'uncertain';
}
