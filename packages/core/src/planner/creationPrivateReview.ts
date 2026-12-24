import {privateTaskWindowCheck} from './reviewedOneOffEdit';
import type {ReviewedTaskCreation} from './reviewedTaskCreation';
import type {ProjectCard} from './projects';
import type {ProtectedTime} from './protectedTime';
import type {MedicationStore} from './medication';
export type CreationPrivateResult={kind:'conflict'|'unavailable';message:string};
export function creationPrivateReview(request:ReviewedTaskCreation,cards:readonly ProjectCard[],windows:readonly ProtectedTime[],medication:MedicationStore):CreationPrivateResult|null{
 const task=request.task;if(!task.clock)return null;
 const target=task.target_day??request.day;
 const dates=task.kind==='one_off'?[target]:Array.from({length:7},(_,i)=>new Date(Date.parse(target+'T00:00:00Z')+i*86400000)).filter(d=>(task.days??[]).includes(d.getUTCDay()||7)).map(d=>d.toISOString().slice(0,10));
 let conflict=false;
 for(const day of dates){
  const result=privateTaskWindowCheck(day,task.clock,task.duration,request.zone,cards,windows,medication,true);
  if(result?.startsWith('That time overlaps'))conflict=true;
  else if(result)return {kind:'unavailable',message:result};
 }
 return conflict&&!request.private_overlap_ack?{kind:'conflict',message:'The proposed time overlaps a saved study or private commitment.'}:null;
}
