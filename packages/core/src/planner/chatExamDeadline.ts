import { CHAT_WEEKDAY_SOURCE, resolveChatTaskDay } from './chatTimeWords';
import { validProjectDate, type ProjectCard, type ProjectInput } from './projects';

export type ChatExamDeadlineRequest = {title:string;literalTitle:string;deadline:string};
export type ChatExamDeadlineIntent = {kind:'review';request:ChatExamDeadlineRequest}|{kind:'clarify'};
const key=(value:string)=>value.trim().replace(/\s+/g,' ').toLowerCase();

/** An explicit exam-date command, never a generic task move or a new card.
 * Both "Software testing exam" and "exam Software testing" are accepted;
 * suffix wording can match the literal saved suffix as well as the name. */
export function parseChatExamDeadline(message:string,today:string):ChatExamDeadlineIntent|null{
  const text=message.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
  const prefix=/^(?:please )?(?:move|reschedule|change|set) (?:my )?/i.exec(text);
  if(!prefix)return null;
  const body=text.slice(prefix[0].length);
  const split=body.toLowerCase().lastIndexOf(' to ');
  const name=(split<0?body:body.slice(0,split)).replace(/ (?:date|deadline)$/i,'');
  const suffix=/^(.+) exam$/i.exec(name),explicit=/^exam (.+)$/i.exec(name);
  if(!suffix&&!explicit){
    if(/^exam(?: (?:date|deadline))?$/i.test(name)||split<0&&/\bexam(?: (?:date|deadline))? (?:today|tomorrow|next|on|\d)/i.test(body))return {kind:'clarify'};
    return null;
  }
  if(split<0||!validProjectDate(today))return {kind:'clarify'};
  const raw=(explicit?.[1]??suffix?.[1]??'').trim();
  const quoted=/^["“](.+)["”]$/.exec(raw);
  const title=(quoted?.[1]??raw).trim();
  if(!title||title.length>100)return {kind:'clarify'};
  const dateText=body.slice(split+4).trim().toLowerCase();
  const iso=/^(?:on )?(\d{4}-\d{2}-\d{2})$/.exec(dateText);
  const bareWeekday=new RegExp('^'+CHAT_WEEKDAY_SOURCE+'$','i').test(dateText);
  const deadline=iso?(validProjectDate(iso[1])&&iso[1]>=today?iso[1]:null):
    resolveChatTaskDay(bareWeekday?'on '+dateText:dateText,today);
  if(!deadline)return {kind:'clarify'};
  return {kind:'review',request:{title,literalTitle:explicit||quoted?title:name,deadline}};
}

export function chatExamDeadlineMatches(cards:readonly ProjectCard[],request:ChatExamDeadlineRequest):ProjectCard[]{
  const names=new Set([key(request.title),key(request.literalTitle)]);
  const idCounts=new Map<string,number>();
  for(const card of cards)idCounts.set(card.id,(idCounts.get(card.id)??0)+1);
  // A duplicate identity is corrupt, not a second selectable card.
  return cards.filter(card=>card.kind==='exam'&&!card.completed&&names.has(key(card.title))&&idCounts.get(card.id)===1);
}

/** Local navigation only; does not change a stored deadline or reserve a clock. */
export type ChatExamDeadlineSeed={owner:string;day:string;zone:string;original:ProjectCard;deadline:string};
export function verifyChatExamDeadlineSeed(seed:ChatExamDeadlineSeed|undefined,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):ProjectInput|null{
  if(!seed||!owner||!zone||seed.owner!==owner||seed.day!==today||seed.zone!==zone||!validProjectDate(today)||
    !validProjectDate(seed.deadline)||seed.deadline<today||!seed.original)return null;
  const matches=cards.filter(card=>card.id===seed.original.id);
  if(matches.length!==1)return null;
  const card=matches[0];
  if(card.kind!=='exam'||card.completed||JSON.stringify(card)!==JSON.stringify(seed.original))return null;
  return {title:card.title,kind:card.kind,dueDate:seed.deadline,nextStep:card.nextStep};
}
