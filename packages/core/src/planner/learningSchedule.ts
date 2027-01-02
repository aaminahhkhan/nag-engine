import {CHAT_DAY_SOURCE,resolveChatTaskDay,containsUnresolvedChatSchedule} from './chatTimeWords';
import {validReviewedTaskDate,type ReviewedTaskCreation} from './reviewedTaskCreation';
import {validLearningPath,learningPathSummary,type LearningStep} from './learningPath';
import type {ProjectCard} from './projects';

export type LearningScheduleRequest={name:string|null;targetDay:string};
export type LearningScheduleIntent={kind:'review';request:LearningScheduleRequest}|{kind:'clarify'};
export type LearningScheduleSeed={owner:string;day:string;zone:string;original:ProjectCard;targetDay:string;step:LearningStep|null;selectedStepId?:string};
const titleKey=(v:string)=>v.trim().replace(/\s+/g,' ').toLowerCase();
const daySuffix=new RegExp('^(.+?)\\s+('+CHAT_DAY_SOURCE+')$','i');
const exactDay=new RegExp('^'+CHAT_DAY_SOURCE+'$','i');

/** Only explicit named/dated scheduling requests take this new lane. Keep
 * the legacy plain "Draft my next learning task" independent. */
export function learningScheduleIntent(message:string,today:string):LearningScheduleIntent|null{
 const m=/^(?:please )?(?:plan|draft|schedule|add) (?:my )?next learning (?:step|task)(?:\s+(.*))?$/i.exec(message.trim().replace(/[.!?]+$/,''));
 if(!m||!m[1]||/^to (?:my )?agenda$/i.test(m[1]))return null;
 if(!validReviewedTaskDate(today,today)||/[\r\n;]/.test(message))return {kind:'clarify'};
 let rest=m[1].trim().replace(/^to (?:my )?agenda\s+/i,''),name:string|null=null,when='today';
 if(exactDay.test(rest)){when=rest;}
 else if(/^for\s+/i.test(rest)){
  rest=rest.replace(/^for\s+/i,'').trim();
  const quoted=/^(?:"([^"]+)"|“([^”]+)”)(?:\s+(.+))?$/.exec(rest);
  if(quoted){name=quoted[1]??quoted[2];when=quoted[3]??'today';}
  else {
   if(/["“”]/.test(rest))return {kind:'clarify'};
   const suffix=daySuffix.exec(rest);
   name=suffix?.[1]??rest;when=suffix?.[2]??'today';
   if(containsUnresolvedChatSchedule(name))return {kind:'clarify'};
  }
 }else return {kind:'clarify'};
 if(name!==null){name=name.trim().replace(/\s+/g,' ');if(!name||name.length>100)return {kind:'clarify'};}
 if(!exactDay.test(when))return {kind:'clarify'};
 const targetDay=resolveChatTaskDay(when,today);
 return targetDay&&validReviewedTaskDate(targetDay,today)?{kind:'review',request:{name,targetDay}}:{kind:'clarify'};
}
export function learningScheduleMatches(cards:readonly ProjectCard[],request:LearningScheduleRequest):ProjectCard[]{
 // Match named projects even when their path is blocked or missing: don't
 // silently choose a different identically named project.
 const rows=cards.filter(c=>c.kind==='project'&&!c.completed&&(request.name!==null?titleKey(c.title)===titleKey(request.name):!!c.learningPath?.length));
 return rows.slice().sort((a,b)=>(a.dueDate??'9999').localeCompare(b.dueDate??'9999')||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
}
export function nextReadyLearningStep(card:ProjectCard,today:string):LearningStep|null{
 const path=card.learningPath;
 if(card.kind!=='project'||card.completed||card.archived||!path||!validLearningPath(path)||!validReviewedTaskDate(today,today))return null;
 return learningPathSummary(path).ready.find(step=>step.prerequisites.every(id=>path.some(p=>p.id===id&&!!p.completedOn&&p.completedOn<=today)))??null;
}
/** The ordinary path may plan a particular ready step, not just the
 * first item. Prerequisites must actually be checked by the profile day;
 * future-dated evidence is never used to manufacture readiness. */
export function selectedReadyLearningStep(card:ProjectCard,today:string,stepId:string):LearningStep|null{
 const path=card.learningPath;
 if(card.kind!=='project'||card.completed||card.archived||!path||!validLearningPath(path)||!validReviewedTaskDate(today,today)||!stepId||path.some(s=>s.completedOn&&s.completedOn>today))return null;
 const step=learningPathSummary(path).ready.find(s=>s.id===stepId);
 return step&&step.prerequisites.every(id=>path.some(p=>p.id===id&&!!p.completedOn&&p.completedOn<=today))?step:null;
}
export function makeSelectedLearningScheduleSeed(card:ProjectCard,owner:string,day:string,zone:string,stepId:string):LearningScheduleSeed|null{
 const step=selectedReadyLearningStep(card,day,stepId);
 if(!owner||!zone||!step)return null;
 const targetDay=step.targetDate&&validReviewedTaskDate(step.targetDate,day)?step.targetDate:day;
 return {owner,day,zone,original:card,targetDay,step,selectedStepId:stepId};
}
export function makeLearningScheduleSeed(card:ProjectCard,owner:string,day:string,zone:string,targetDay:string):LearningScheduleSeed{
 return {owner,day,zone,original:card,targetDay,step:nextReadyLearningStep(card,day)};
}
export function verifyLearningScheduleSeed(seed:LearningScheduleSeed,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):boolean{
 if(!owner||!zone||seed.owner!==owner||seed.day!==day||seed.zone!==zone||!validReviewedTaskDate(seed.targetDay,day))return false;
 const matches=cards.filter(card=>card.id===seed.original.id);
 if(matches.length!==1||matches[0].kind!=='project'||matches[0].completed||matches[0].archived||JSON.stringify(matches[0])!==JSON.stringify(seed.original))return false;
 if(seed.selectedStepId!==undefined){
  const expected=makeSelectedLearningScheduleSeed(matches[0],owner,day,zone,seed.selectedStepId);
  return !!expected&&expected.targetDay===seed.targetDay&&!!seed.step&&JSON.stringify(expected.step)===JSON.stringify(seed.step);
 }
 return JSON.stringify(nextReadyLearningStep(matches[0],day))===JSON.stringify(seed.step);
}
export type LearningDayCheck={saved:number;planned:number;outcome:'clear'|'duplicate'};
export function parseLearningDayCheck(value:unknown,owner:string,today:string,zone:string,day:string,title:string):LearningDayCheck|null{
 if(!value||typeof value!=='object'||!validReviewedTaskDate(day,today))return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||r.today!==today||r.zone!==zone||r.day!==day||r.title!==title||
   !Number.isSafeInteger(r.saved)||Number(r.saved)<0||!Number.isSafeInteger(r.planned)||Number(r.planned)<0||
   r.outcome!==(Number(r.saved)+Number(r.planned)>0?'duplicate':'clear'))return null;
 return {saved:Number(r.saved),planned:Number(r.planned),outcome:r.outcome as LearningDayCheck['outcome']};
}

/** An ephemeral receipt for an explicitly confirmed separate Agenda task.
 * Never a learning completion; do not use it to mutate project records. */
export type SelectedLearningTaskReceipt={owner:string;day:string;zone:string;cardId:string;stepId:string;title:string;date:string};
export function selectedLearningTaskReceipt(seed:LearningScheduleSeed,request:ReviewedTaskCreation):SelectedLearningTaskReceipt|null{
 const date=request.task.target_day??request.day;
 if(!seed.selectedStepId||!seed.step||seed.step.id!==seed.selectedStepId||seed.owner!==request.owner||seed.day!==request.day||seed.zone!==request.zone||
   request.task.kind!=='one_off'||request.task.distinct_title!==true||request.task.title!==seed.step.title||!validReviewedTaskDate(date,seed.day))return null;
 return {owner:seed.owner,day:seed.day,zone:seed.zone,cardId:seed.original.id,stepId:seed.selectedStepId,title:seed.step.title,date};
}
