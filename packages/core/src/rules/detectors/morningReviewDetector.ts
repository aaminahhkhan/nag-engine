import {dailyReviewSlot} from './eveningReviewDetector';
import type {Detector,ReviewSlotTarget} from '../types';

/** An optional invitation, not a claim that a person is awake/free, or a
 * request to do work. Uses the same exact profile-wall-time window as B3. */
export const morningReviewSlot=dailyReviewSlot;
export function morningReviewStillRelevant(target:ReviewSlotTarget,now:Date,zone:string,preference:unknown):boolean{
 const current=morningReviewSlot(now,zone,preference);
 return !!current&&JSON.stringify(current)===JSON.stringify(target);
}
export const morningReviewDetector:Detector=(_events,state,now,_config,context)=>{
 if(!context?.task_snapshot_authoritative)return [];
 const target=morningReviewSlot(now,state.timezone??'UTC',state.morning_review_time);
 return target?[{id:'morning-review/'+target.day,detector:'morning_review',occurred_at:new Date(target.at),confidence:1,
  data:{reminder_key:'morning-review/'+target.day,morning_target:target}}]:[];
};
