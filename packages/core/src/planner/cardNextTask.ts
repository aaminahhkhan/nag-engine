import {CHAT_DAY_SOURCE,containsUnresolvedChatSchedule,resolveChatTaskDay,splitChatDuration} from './chatTimeWords';
import {validReviewedTaskDate} from './reviewedTaskCreation';
import type {ProjectCard} from './projects';

export type CardNextTaskRequest={kind:'exam'|'project';name:string;targetDay:string;minutes:number|null};
export type CardNextTaskIntent={kind:'review';request:CardNextTaskRequest}|{kind:'clarify'};
export type CardNextTaskSeed={owner:string;day:string;zone:string;original:ProjectCard;targetDay:string;nextTaskTitle:string|null;minutes:number|null};
const daySuffix=new RegExp('^(.+?)\\s+('+CHAT_DAY_SOURCE+')$','i');
const key=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();

/** Explicitly schedule the *authored next step*, not the card's title,
 * guessed work or the chapter/learning-path next step. A date is required. */
export function cardNextTaskIntent(message:string,today:string):CardNextTaskIntent|null{
 const m=/^(?:please )?(?:plan|draft|schedule|add) (?:my )?next step (?:for|from)\s+(?:my )?(exam|project)\b\s*(.*)$/i.exec(message.trim().replace(/[.!?]+$/,''));
 if(!m)return null;
 if(!validReviewedTaskDate(today,today)||/[\r\n;]/.test(message))return {kind:'clarify'};
 const duration=splitChatDuration(m[2].trim());
 if(duration.invalid)return {kind:'clarify'};
 const suffix=daySuffix.exec(duration.body);
 if(!suffix)return {kind:'clarify'};
 const raw=suffix[1].trim(),quoted=/^(?:"([^"]+)"|“([^”]+)”)$/.exec(raw);
 const name=(quoted?.[1]??quoted?.[2]??raw).trim();
 if(!name||name.length>100||!quoted&&(/[“”"]/.test(raw)||containsUnresolvedChatSchedule(raw)))return {kind:'clarify'};
 const targetDay=resolveChatTaskDay(suffix[2],today);
 return targetDay&&validReviewedTaskDate(targetDay,today)?{kind:'review',request:{kind:m[1].toLowerCase() as CardNextTaskRequest['kind'],name,targetDay,minutes:duration.minutes}}:{kind:'clarify'};
}
export function cardNextTaskMatches(cards:readonly ProjectCard[],request:CardNextTaskRequest){
 return cards.filter(card=>!card.completed&&!card.archived&&card.kind===request.kind&&key(card.title)===key(request.name))
  .sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.id.localeCompare(b.id));
}
export function cardNextTaskTitle(card:ProjectCard):string|null{
 const title=card.nextStep.trim();
 return !card.completed&&!card.archived&&title.length>0&&title.length<=120&&!/[\r\n]/.test(title)?title:null;
}
export function makeCardNextTaskSeed(card:ProjectCard,owner:string,day:string,zone:string,request:CardNextTaskRequest):CardNextTaskSeed{
 return {owner,day,zone,original:card,targetDay:request.targetDay,nextTaskTitle:cardNextTaskTitle(card),minutes:request.minutes};
}
export function verifyCardNextTaskSeed(seed:CardNextTaskSeed,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):boolean{
 if(!owner||!zone||seed.owner!==owner||seed.day!==day||seed.zone!==zone||!validReviewedTaskDate(seed.targetDay,day)||
    seed.minutes!==null&&(!Number.isSafeInteger(seed.minutes)||seed.minutes<1||seed.minutes>1440))return false;
 const matches=cards.filter(card=>card.id===seed.original.id);
 return matches.length===1&&!matches[0].completed&&!matches[0].archived&&JSON.stringify(matches[0])===JSON.stringify(seed.original)&&cardNextTaskTitle(matches[0])===seed.nextTaskTitle;
}
