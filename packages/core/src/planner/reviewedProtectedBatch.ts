import type {ChatProtectedTimeDraft} from './chatProtectedTime';
import {protectedOccurrence,validProtectedTime,sameExamSitting,type ProtectedTime} from './protectedTime';
import {validReviewedTaskDate} from './reviewedTaskCreation';
import {validLifeQuestTimezone} from './onboarding';

export type ProtectedBatchSeed={owner:string;reviewedDay:string;zone:string;drafts:ChatProtectedTimeDraft[];rows:ProtectedTime[]};
export type ProtectedBatchItem={id:string;draft:ChatProtectedTimeDraft;selected:boolean};
export type ProtectedBatchPreview={entries:ProtectedTime[]}|{error:string};
const weekday=(day:string)=>new Date(day+'T00:00:00Z').getUTCDay()||7;
const applies=(series:ProtectedTime,day:string)=>series.days===undefined?series.day===day:day>=series.day&&series.days.includes(weekday(day));
const sameSlot=(a:ProtectedTime,b:ProtectedTime)=>{
 if(a.kind==='exam'||b.kind==='exam')return sameExamSitting(a,b);
 if(a.kind!==b.kind||a.title.toLowerCase().replace(/\s+/g,' ')!==b.title.toLowerCase().replace(/\s+/g,' ')||a.time!==b.time||a.minutes!==b.minutes||a.examZone!==b.examZone)return false;
 if(!a.days)return applies(b,a.day);
 if(!b.days)return applies(a,b.day);
 return a.days.some(day=>b.days!.includes(day));
};
/** The batch writes only existing protected-window records. No reward,
 * reminder, task or other domain is created. Distinct overlapping windows
 * (e.g. lunch within class hours) are intentionally allowed. */
export function reviewProtectedBatch(items:readonly ProtectedBatchItem[],original:readonly ProtectedTime[],today:string,zone:string):ProtectedBatchPreview{
 if(!validReviewedTaskDate(today,today)||!validLifeQuestTimezone(zone)||items.length<1||items.length>6||
   !original.every(validProtectedTime)||new Set(original.map(row=>row.id)).size!==original.length)
  return {error:'Could not verify the saved schedule. Open a fresh review.'};
 const chosen=items.filter(row=>row.selected);
 if(!chosen.length)return {error:'Choose at least one window to save.'};
 if(original.length+chosen.length>500)return {error:'Your protected-window list is full.'};
 const entries:ProtectedTime[]=[];
 for(const {id,draft} of chosen){
  const row:ProtectedTime={id,kind:draft.kind,title:draft.title.trim(),day:draft.day.trim(),time:draft.time.trim(),minutes:Number(draft.minutes),...(draft.kind==='exam'?{examZone:zone}:{}),...(draft.days?{days:[...draft.days].sort((a,b)=>a-b)}:{})};
  if(draft.reviewedDay!==today||draft.zone!==zone||draft.kind==='prayer'||draft.reminderEnabled||
    !/^\d+$/.test(draft.minutes.trim())||!validReviewedTaskDate(row.day,today)||!validProtectedTime(row)||!protectedOccurrence(row,zone))
   return {error:'Check '+(row.title||'the selected window')+': choose an exact future or current date, valid time, duration and repeat days.'};
  if([...original,...entries].some(saved=>saved.id===id||sameSlot(saved,row)))
   return {error:'“'+row.title+'” already reserves the same time. Deselect that window, or edit the existing one instead.'};
  entries.push(row);
 }
 return {entries};
}
