import { CHAT_WEEKDAY_SOURCE, resolveChatTaskDay } from './chatTimeWords';
import { validProjectDate, type ProjectCard, type ProjectInput } from './projects';

export type ChatExamDeadlineRequest = {title:string;literalTitle:string;deadline:string};
export type ChatExamDeadlineIntent = {kind:'review';request:ChatExamDeadlineRequest}|{kind:'clarify'};
export type ChatCardDeadlineRequest=ChatExamDeadlineRequest & {cardKind:ProjectInput['kind']};
export type ChatCardDeadlineIntent={kind:'review';request:ChatCardDeadlineRequest}|{kind:'clarify';cardKind:ProjectInput['kind']};
const key=(value:string)=>value.trim().replace(/\s+/g,' ').toLowerCase();

/** Explicit stored exam/project date commands only, never a generic task move. */
export function parseChatCardDeadline(message:string,today:string):ChatCardDeadlineIntent|null{
  const text=message.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
  const prefix=/^(?:please )?(?:move|reschedule|change|set) (?:my )?/i.exec(text);
  if(!prefix)return null;
  const body=text.slice(prefix[0].length);
  const split=body.toLowerCase().lastIndexOf(' to ');
  const name=(split<0?body:body.slice(0,split)).replace(/ (?:date|deadline)$/i,'');
  const explicit=/^(?:deadline for )?(exam|project) (.+)$/i.exec(name);
  const suffix=/^(.+) (exam|project)$/i.exec(name);
  const missing=/^(exam|project)(?: (?:date|deadline))?$/i.exec(name);
  const incomplete=split<0?/\b(exam|project)(?: (?:date|deadline))? (?:today|tomorrow|next|on|\d)/i.exec(body):null;
  const cardKind=(explicit?.[1]??suffix?.[2]??missing?.[1]??incomplete?.[1])?.toLowerCase() as ProjectInput['kind']|undefined;
  if(!cardKind)return null;
  const clarify={kind:'clarify' as const,cardKind};
  if(split<0||!validProjectDate(today))return clarify;
  const raw=(explicit?.[2]??suffix?.[1]??'').trim();
  const quoted=/^["“](.+)["”]$/.exec(raw);
  const title=(quoted?.[1]??raw).trim();
  if(!title||title.length>100)return clarify;
  const dateText=body.slice(split+4).trim().toLowerCase();
  const iso=/^(?:on )?(\d{4}-\d{2}-\d{2})$/.exec(dateText);
  const bareWeekday=new RegExp('^'+CHAT_WEEKDAY_SOURCE+'$','i').test(dateText);
  const deadline=iso?(validProjectDate(iso[1])&&iso[1]>=today?iso[1]:null):
    resolveChatTaskDay(bareWeekday?'on '+dateText:dateText,today);
  if(!deadline)return clarify;
  return {kind:'review',request:{cardKind,title,literalTitle:explicit||quoted?title:name,deadline}};
}

// Preserve the existing exam-only API and exact exam result shape.
export function parseChatExamDeadline(message:string,today:string):ChatExamDeadlineIntent|null{
  const intent=parseChatCardDeadline(message,today);
  if(!intent)return null;
  if(intent.kind==='clarify')return intent.cardKind==='exam'?{kind:'clarify'}:null;
  const {cardKind,...request}=intent.request;
  return cardKind==='exam'?{kind:'review',request}:null;
}

export function chatCardDeadlineMatches(cards:readonly ProjectCard[],request:ChatCardDeadlineRequest):ProjectCard[]{
  const names=new Set([key(request.title),key(request.literalTitle)]);
  const idCounts=new Map<string,number>();
  for(const card of cards)idCounts.set(card.id,(idCounts.get(card.id)??0)+1);
  return cards.filter(card=>card.kind===request.cardKind&&!card.completed&&names.has(key(card.title))&&idCounts.get(card.id)===1);
}
export function chatExamDeadlineMatches(cards:readonly ProjectCard[],request:ChatExamDeadlineRequest):ProjectCard[]{
  return chatCardDeadlineMatches(cards,{...request,cardKind:'exam'});
}

/** Local navigation only; no automatic write or clock reservation. */
export type ChatCardDeadlineSeed={owner:string;day:string;zone:string;original:ProjectCard;deadline:string};
export type ChatExamDeadlineSeed=ChatCardDeadlineSeed;
export function verifyChatCardDeadlineSeed(seed:ChatCardDeadlineSeed|undefined,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):ProjectInput|null{
  if(!seed||!owner||!zone||seed.owner!==owner||seed.day!==today||seed.zone!==zone||!validProjectDate(today)||
    !validProjectDate(seed.deadline)||seed.deadline<today||!seed.original)return null;
  const matches=cards.filter(card=>card.id===seed.original.id);
  if(matches.length!==1)return null;
  const card=matches[0];
  if((card.kind!=='exam'&&card.kind!=='project')||card.completed||JSON.stringify(card)!==JSON.stringify(seed.original))return null;
  return {title:card.title,kind:card.kind,dueDate:seed.deadline,nextStep:card.nextStep};
}
export function verifyChatExamDeadlineSeed(seed:ChatExamDeadlineSeed|undefined,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):ProjectInput|null{
  return seed?.original?.kind==='exam'?verifyChatCardDeadlineSeed(seed,owner,today,zone,cards):null;
}
