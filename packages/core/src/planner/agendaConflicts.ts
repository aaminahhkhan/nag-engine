import type {AgendaPlanSnapshot} from './agendaBatchSchedule';
import type {NamedStudyBlock} from './taskMove';
import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import {studySlotDay} from './studySlots';
import {validProjectDate} from './projects';

type Source='task'|'routine'|'study'|'protected'|'private';
type Commitment={id:string;title:string;source:Source;startAt:string;endAt:string};
export type AgendaConflict={first:Commitment;second:Commitment;startAt:string;endAt:string};
export type ConflictParticipant=Commitment&{overlapCount:number;windowStartAt:string;windowEndAt:string};
export type AgendaConflictReview={day:string;zone:string;checkedAt:string;timedCount:number;pairCount:number;conflicts:AgendaConflict[];participants:ConflictParticipant[];needsDetails:{id:string;title:string}[]};
// Count endpoints without materializing a potentially quadratic list of pairs.
function bound(values:readonly number[],target:number,inclusive:boolean):number{
 let lo=0,hi=values.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(values[mid]<target||(inclusive&&values[mid]===target))lo=mid+1;else hi=mid;}
 return lo;
}
/** For an explicitly selected saved participant, derive every exact related
 * overlap from the same immutable redacted snapshot. No fresh read or writes. */
export function relatedAgendaConflicts(review:AgendaConflictReview,id:string):AgendaConflict[]{
 const selected=review.participants.find(p=>p.id===id);if(!selected)return [];
 const start=Date.parse(selected.windowStartAt),end=Date.parse(selected.windowEndAt);
 return review.participants.flatMap(other=>{
  if(other.id===id)return [];
  const from=Math.max(start,Date.parse(other.windowStartAt)),until=Math.min(end,Date.parse(other.windowEndAt));
  return from<until?[{first:selected,second:other,startAt:new Date(from).toISOString(),endAt:new Date(until).toISOString()}]:[];
 });
}
const minute=60000;
/** Read-only check of actual pending timed commitments in the remaining selected
 * profile date. Unknown durations are never treated as free time. A conflict
 * is an intersection, not an obligation to move either entry. Private reminder
 * minutes remain redacted and are not medication adherence evidence. */
export function inspectAgendaConflicts(snapshot:AgendaPlanSnapshot,now:Date,blocks:readonly NamedStudyBlock[]):AgendaConflictReview|{error:string}{
 const {day,today,zone}=snapshot,checked=now.getTime();
 if(!validProjectDate(day)||!validProjectDate(today)||day<today||day>(studySlotDay(today,6)??'')||profileDayKey(now,zone)!==today||!Number.isFinite(checked)||!Number.isFinite(Date.parse(snapshot.at))||profileDayKey(new Date(snapshot.at),zone)!==today)return {error:'Choose a valid date on your current profile calendar.'};
 const start=uniqueWallTimeDate(day,'00:00',zone),next=studySlotDay(day,1),end=next?uniqueWallTimeDate(next,'00:00',zone):null;
 if(!start||!end||end.getTime()-start.getTime()!==24*60*minute)return {error:'This date crosses a clock change. Review its saved times individually in Agenda.'};
 const lower=Math.max(start.getTime(),checked,Date.parse(snapshot.at)),upper=end.getTime();
 if(lower>=upper)return {error:'There is no remaining time on this saved date. Choose another day.'};
 if(snapshot.rows.length+blocks.length>5000)return {error:'There are too many saved entries to check safely at once. Review their times individually in Agenda.'};
 const rows:(Commitment&{from:number;until:number})[]=[],needsDetails:AgendaConflictReview['needsDetails']=[];
 const seen=new Set<string>();
 const add=(id:string,title:string,source:Source,at:number,until:number)=>{
  if(!id||seen.has(id)||!title.trim()||!Number.isFinite(at)||!Number.isFinite(until)||until<=at)return false;
  seen.add(id);
  if(at<upper&&until>lower)rows.push({id,title,source,startAt:new Date(at).toISOString(),endAt:new Date(until).toISOString(),from:at,until});
  return true;
 };
 for(const row of snapshot.rows){
  if(row.at===null&&row.clock===null)continue;
  const at=row.at===null?NaN:Date.parse(row.at);
  if(Number.isFinite(at)&&at>=upper)continue;
  if(!Number.isFinite(at)||row.minutes===null||!Number.isInteger(row.minutes)||row.minutes<1||row.minutes>1440){
    if(!row.id||seen.has(row.id))return {error:'The saved calendar contains an ambiguous commitment.'};
    seen.add(row.id);needsDetails.push({id:row.id,title:row.title});continue;
  }
  if(!add(row.id,row.title,row.kind==='routine'?'routine':'task',at,at+row.minutes*minute))return {error:'A saved task time could not be checked.'};
 }
 for(const block of blocks){
  const source=block.domain==='medication'?'private':(block.domain==='study'||block.domain===undefined)?'study':'protected';
  // No private name or instructions may appear in this projection.
  if(!add(source==='private'?'redacted-reminder:'+block.starts_at:block.id,source==='private'?'Private reminder':block.title,source,Date.parse(block.starts_at),Date.parse(block.ends_at)))return {error:'A saved private commitment could not be checked.'};
 }
 rows.sort((a,b)=>a.from-b.from||a.id.localeCompare(b.id));
 const result:AgendaConflictReview={day,zone,checkedAt:snapshot.at,timedCount:rows.length,pairCount:0,conflicts:[],participants:[],needsDetails};
 const starts=rows.map(r=>r.from),ends=rows.map(r=>r.until).sort((a,b)=>a-b);
 let degreeSum=0;
 for(const {from,until,...row} of rows){
  const overlapCount=bound(starts,until,false)-bound(ends,from,true)-1;
  if(overlapCount>0){
   degreeSum+=overlapCount;
   result.participants.push({...row,overlapCount,windowStartAt:new Date(Math.max(lower,from)).toISOString(),windowEndAt:new Date(Math.min(upper,until)).toISOString()});
  }
 }
 result.pairCount=degreeSum/2;
 let active:typeof rows=[];
 for(const row of rows){
  const from=Math.max(lower,row.from),until=Math.min(upper,row.until);
  active=active.filter(a=>a.until>from);
  // Preserve the original first-twenty ordering for compact reviews.
  // The complete bounded participant index above avoids pair expansion.
  for(const other of active.slice(0,Math.max(0,20-result.conflicts.length))){
   const overlapEnd=Math.min(until,other.until);
   result.conflicts.push({first:other,second:row,startAt:new Date(from).toISOString(),endAt:new Date(overlapEnd).toISOString()});
  }
  if(result.conflicts.length===20)break;
  active.push(row);
 }
 return result;
}
