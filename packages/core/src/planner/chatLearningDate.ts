import {applyLearningChange,learningKindLabels,type LearningStep} from './learningPath';
import {learningTargetReviewRows} from './learningTargetReview';
import {learningStatusChoices,type LearningStatusChoice} from './chatLearningStatus';
import {validProjectDate,type ProjectCard} from './projects';
import {normalizeChatNamedDate,resolveChatTaskDay,CHAT_WEEKDAY_SOURCE} from './chatTimeWords';

export type LearningDateRequest={step:string;project?:string;targetDate:string|null};
export type LearningDateChoice=LearningStatusChoice & {original:ProjectCard;distinguishable:boolean};
export type LearningDateReview={owner:string;day:string;zone:string;request:LearningDateRequest;choices:LearningDateChoice[]};
const normalize=(text:string)=>text.trim().replace(/\s+/g,' ').toLowerCase();
const title=(raw:string)=>{
 const value=raw.trim(),quoted=/^(?:"([^"]+)"|“([^”]+)”)$/.exec(value);
 const name=(quoted?.[1]??quoted?.[2]??value).trim();
 return name&&name.length<=100&&!/[\r\n;|\x00"“”]/.test(name)?name:null;
};
const exactNames=(body:string):{step:string;project?:string}|null=>{
 const candidates=body.split(/\s+(?:in|for)\s+(?:the\s+)?project\s+/i);
 // A quoted name may contain this phrase; if there are multiple possible
 // splits, ask for the pipe-qualified exact names rather than guess.
 const parts=body.includes('|')?body.split('|'):candidates;
 if(parts.length>2)return null;
 const step=title(parts[0]??''),project=parts.length===2?title(parts[1]):undefined;
 return step&&(parts.length===1||project)?{step,...(project?{project}:{})}:null;
};

/** Personal roadmap dates are not whole-project deadlines or Agenda tasks.
 * Reserve explicit target verbs even when the rest is malformed. */
export function parseChatLearningDate(message:string,today:string):LearningDateRequest|'clarify'|null{
 const prefix=/^(?:please\s+)?(move|reschedule|change|set|clear|remove)\s+(?:(?:my|the)\s+)?(?:roadmap target(?: date)?|learning target(?: date)?|target date(?: for| of)?|milestone target(?: date)?)\b/i.exec(message.trim());
 if(!prefix)return null;
 if(!validProjectDate(today)||/[\r\n;\x00]/.test(message))return 'clarify';
 const body=message.trim().slice(prefix[0].length).replace(/^\s*:\s*|^\s+(?:for|of)\s+/i,'').trim().replace(/[.!?]+$/,'').trim();
 const clear=/^(clear|remove)$/i.test(prefix[1]);
 if(clear){
  const names=exactNames(body);
  return names?{...names,targetDate:null}:'clarify';
 }
 const split=body.toLowerCase().lastIndexOf(' to ');
 if(split<0)return 'clarify';
 const names=exactNames(body.slice(0,split));
 const dateText=body.slice(split+4).trim().toLowerCase();
 const absolute=dateText.replace(/^on /,'');
 const named=normalizeChatNamedDate(absolute);
 const targetDate=validProjectDate(absolute)?absolute:named??resolveChatTaskDay(new RegExp('^'+CHAT_WEEKDAY_SOURCE+'$','i').test(dateText)?'on '+dateText:dateText,today);
 if(!names||!targetDate||!validProjectDate(targetDate)||targetDate<today)return 'clarify';
 return {...names,targetDate};
}
const requestValid=(r:LearningDateRequest,day:string)=>validProjectDate(day)&&title(r.step)===r.step&&(r.project===undefined||title(r.project)===r.project)&&(r.targetDate===null||typeof r.targetDate==='string'&&validProjectDate(r.targetDate)&&r.targetDate>=day);
const displayKey=(c:LearningStatusChoice)=>JSON.stringify([normalize(c.title),c.dueDate,normalize(c.step.title),c.step.kind,c.step.targetDate??null,c.step.minutes,c.step.completedOn??null,c.requires.map(normalize)]);

export function makeLearningDateReview(cards:readonly ProjectCard[],request:LearningDateRequest,owner:string,day:string,zone:string):LearningDateReview|null{
 if(!owner||!zone||!requestValid(request,day)||learningTargetReviewRows(cards,day)===null)return null;
 const matched=learningStatusChoices(cards,request,day);
 if(!matched.length||matched.length>8)return null;
 const counts=new Map<string,number>();
 for(const c of matched){const key=displayKey(c);counts.set(key,(counts.get(key)??0)+1);}
 const choices=matched.map(c=>({...c,original:cards.find(card=>card.id===c.cardId)!,distinguishable:counts.get(displayKey(c))===1}));
 return {owner,day,zone,request,choices};
}

export function verifyLearningDateReview(review:LearningDateReview,cards:readonly ProjectCard[],owner:string,day:string,zone:string):boolean{
 if(review.owner!==owner||review.day!==day||review.zone!==zone)return false;
 const current=makeLearningDateReview(cards,review.request,owner,day,zone);
 return !!current&&JSON.stringify(current)===JSON.stringify(review);
}

function withTarget(step:LearningStep,targetDate:string|null):LearningStep{
 if(targetDate!==null)return {...step,targetDate};
 const {targetDate:_,...rest}=step;
 return rest;
}

export function learningDateBlocker(choice:LearningDateChoice,request:LearningDateRequest,day:string):string|null{
 if(!choice.distinguishable)return 'These saved matches look identical. Open Cards to distinguish them.';
 if(!requestValid(request,day))return 'Choose today or a future valid target date, or clear the date.';
 if(choice.step.completedOn)return 'This step is already checked. Completed history stays as it is.';
 const target=request.targetDate;
 if((choice.step.targetDate??null)===target)return target===null?'This step already has no target date.':'This is already the saved target date.';
 const result=applyLearningChange(choice.original,{kind:'save',expected:choice.step,step:withTarget(choice.step,target)},day);
 if('error'in result)return result.error;
 if(target!==null){
  const next=result.card.learningPath??[];
  const selected=next.find(s=>s.id===choice.step.id)!;
  if(selected.prerequisites.some(id=>next.some(s=>s.id===id&&!s.completedOn&&!!s.targetDate&&s.targetDate>target)))
   return 'A dated prerequisite is later than this proposed target. Choose a later date or review the prerequisite.';
  if(next.some(s=>!s.completedOn&&s.prerequisites.includes(selected.id)&&!!s.targetDate&&s.targetDate<target))
   return 'A dependent step has an earlier target. Choose an earlier date or review the dependent step.';
 }
 return null;
}

export function applyLearningDateReview(review:LearningDateReview,choice:LearningDateChoice,cards:ProjectCard[],owner:string,day:string,zone:string):{cards:ProjectCard[];targetDate:string|null}|{error:string}{
 if(!verifyLearningDateReview(review,cards,owner,day,zone)||!review.choices.some(c=>JSON.stringify(c)===JSON.stringify(choice)))return {error:'The saved learning path or calendar changed. Ask again before confirming.'};
 const blocker=learningDateBlocker(choice,review.request,day);
 if(blocker)return {error:blocker};
 const card=cards.find(c=>c.id===choice.cardId)!;
 const result=applyLearningChange(card,{kind:'save',expected:choice.step,step:withTarget(choice.step,review.request.targetDate)},day);
 if('error'in result)return result;
 return {cards:cards.map(c=>c.id===card.id?result.card:c),targetDate:review.request.targetDate};
}
export const learningDateChoiceLabel=(choice:LearningDateChoice)=>learningKindLabels[choice.step.kind]+' · '+(choice.step.minutes===null?'No estimate':choice.step.minutes+' min estimate');
