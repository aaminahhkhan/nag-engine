import type {ChatChapterPlanSeed} from './chatChapterPlan';
import type {ChatCardCompletionSeed} from './projectCompletion';
import type {ChatProjectTaskLinkSeed} from './chatProjectTaskLink';
import {applyProjectProgressChange,hasMatchingProjectNote,validProjectProgressNote,validReportedStudyMinutes,validProjectProgressDate} from './projectProgress';
import { CHAT_WEEKDAY_SOURCE, CHAT_DAY_SOURCE, containsUnresolvedChatSchedule, resolveChatTaskDay, normalizeChatNamedDate } from './chatTimeWords';
import { validProjectDate, validProjectCheckInChange, type ProjectCard, type ProjectInput } from './projects';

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
  const named=normalizeChatNamedDate(dateText.replace(/^on /,''));
  const absolute=iso?.[1]??named;
  const deadline=absolute?(validProjectDate(absolute)&&absolute>=today?absolute:null):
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

export function chatCardDeadlineMatches(cards:readonly ProjectCard[],request:Pick<ChatCardDeadlineRequest,'title'|'literalTitle'|'cardKind'>):ProjectCard[]{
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
type ExactCardReviewScope=Pick<ChatCardDeadlineSeed,'owner'|'day'|'zone'|'original'>;
function exactActiveCard(seed:ExactCardReviewScope|undefined,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):ProjectCard|null{
  if(!seed||!owner||!zone||seed.owner!==owner||seed.day!==today||seed.zone!==zone||!validProjectDate(today)||!seed.original)return null;
  const matches=cards.filter(card=>card.id===seed.original.id);
  if(matches.length!==1)return null;
  const card=matches[0];
  return (card.kind==='exam'||card.kind==='project')&&!card.completed&&JSON.stringify(card)===JSON.stringify(seed.original)?card:null;
}
export function verifyChatCardDeadlineSeed(seed:ChatCardDeadlineSeed|undefined,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):ProjectInput|null{
  if(!seed||!validProjectDate(seed.deadline)||seed.deadline<today)return null;
  const card=exactActiveCard(seed,owner,today,zone,cards);
  return card?{title:card.title,kind:card.kind,dueDate:seed.deadline,nextStep:card.nextStep}:null;
}
export function verifyChatExamDeadlineSeed(seed:ChatExamDeadlineSeed|undefined,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):ProjectInput|null{
  return seed?.original?.kind==='exam'?verifyChatCardDeadlineSeed(seed,owner,today,zone,cards):null;
}

// Explicit next-step edits share the exact active-card matching and review mechanism.
// Keep the authored step intact apart from surrounding whitespace. Do not interpret it as a task.
export type ChatCardNextStepRequest=Pick<ChatCardDeadlineRequest,'title'|'literalTitle'|'cardKind'>&{nextStep:string};
export type ChatCardNextStepIntent={kind:'review';request:ChatCardNextStepRequest}|{kind:'clarify'};
export function parseChatCardNextStep(message:string):ChatCardNextStepIntent|null{
  const text=message.trim();
  const prefix=/^(?:please )?(?:set|change|update) (?:my )?/i.exec(text);
  if(!prefix)return null;
  const body=text.slice(prefix[0].length);
  const marker=/\s+next step(?:\s+to(?:\s+|$)|\s*:\s*|$)/i.exec(body);
  if(!marker)return null;
  const name=body.slice(0,marker.index).trim();
  const explicit=/^(exam|project)\s+(.+)$/i.exec(name);
  const suffix=/^(.+)\s+(exam|project)$/i.exec(name);
  const cardKind=(explicit?.[1]??suffix?.[2])?.toLowerCase() as ProjectInput['kind']|undefined;
  if(!cardKind)return /^(exam|project)$/i.test(name)?{kind:'clarify'}:null;
  const raw=(explicit?.[2]??suffix?.[1]??'').trim(),quoted=/^["“](.+)["”]$/.exec(raw);
  const title=(quoted?.[1]??raw).trim(),nextStep=body.slice(marker.index+marker[0].length).trim();
  if(!title||title.length>100||!nextStep||nextStep.length>200||/[\r\n]/.test(text))return {kind:'clarify'};
  return {kind:'review',request:{cardKind,title,literalTitle:explicit||quoted?title:name,nextStep}};
}
// A chosen follow-up is a date-only, opt-in check-in, distinct from the
// card's deadline and from an OS reminder. Only explicit language is accepted.
export type ChatCardCheckInRequest={title:string;literalTitle:string;cardKind?:ProjectInput['kind'];checkInOn:string};
export type ChatCardCheckInIntent={kind:'review';request:ChatCardCheckInRequest}|{kind:'clarify'};
const checkInDateSuffix=new RegExp('\\s+('+CHAT_DAY_SOURCE+')$','i');
function checkInName(raw:string):Pick<ChatCardCheckInRequest,'title'|'literalTitle'|'cardKind'>|null{
 const name=raw.trim(),explicit=/^(exam|project)\s+(.+)$/i.exec(name),suffix=/^(.+)\s+(exam|project)$/i.exec(name);
 const cardKind=(explicit?.[1]??suffix?.[2])?.toLowerCase() as ProjectInput['kind']|undefined;
 const literal=(explicit?.[2]??suffix?.[1]??name).trim(),quoted=/^["“](.+)["”]$/.exec(literal),title=(quoted?.[1]??literal).trim();
 if(!title||title.length>100||/^(?:exam|project)$/i.test(title)||/[\r\n]/.test(title)||(!quoted&&(/["“”]/.test(title)||containsUnresolvedChatSchedule(title)||/\b(?:and then|plus|also|or)\b/i.test(title))))return null;
 return {title,literalTitle:explicit||quoted?title:name,...(cardKind?{cardKind}:{})};
}
export function parseChatCardCheckIn(message:string,today:string):ChatCardCheckInIntent|null{
 const text=message.trim().replace(/[.!?]+$/,'');
 const clear=/^(?:please )?(?:clear|remove|cancel) (?:my )?(?:X )?check[ -]?in (?:for|on|about) (?:my )?/i.exec(text);
 const set=/^(?:please )?(?:(?:check[ -]?in (?:on|about)|ask me about)|(?:set|move|reschedule) (?:my )?(?:X )?check[ -]?in (?:for|on|about)) (?:my )?/i.exec(text);
 if(!clear&&!set)return null;
 if(/[\r\n]/.test(text)||!validProjectDate(today))return {kind:'clarify'};
 const body=text.slice((clear??set)![0].length).trim();
 if(clear){const name=checkInName(body);return name?{kind:'review',request:{...name,checkInOn:''}}:{kind:'clarify'};}
 const date=checkInDateSuffix.exec(body);
 if(!date)return {kind:'clarify'};
 const checkInOn=resolveChatTaskDay(date[1],today),name=checkInName(body.slice(0,date.index));
 return checkInOn&&name&&validProjectCheckInChange(checkInOn,undefined,today)?{kind:'review',request:{...name,checkInOn}}:{kind:'clarify'};
}
export function chatCardCheckInMatches(cards:readonly ProjectCard[],request:ChatCardCheckInRequest):ProjectCard[]{
 const names=new Set([key(request.title),key(request.literalTitle)]),counts=new Map<string,number>();
 for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
 return cards.filter(card=>!card.archived&&!card.completed&&(!request.cardKind||card.kind===request.cardKind)&&names.has(key(card.title))&&counts.get(card.id)===1);
}
export type ChatCardCheckInSeed=ExactCardReviewScope&{checkInOn:string};
export type ChatCardNextStepSeed=Omit<ChatCardDeadlineSeed,'deadline'>&{nextStep:string};
export type ChatCardEditSeed=ChatCardDeadlineSeed|ChatCardNextStepSeed|ChatCardCheckInSeed;
export type ChatCardProgressSeed=Omit<ChatCardDeadlineSeed,'deadline'>&{progressNote:string;reportedStudy?:{minutes:number;date:string}};
export type ChatCardFileSeed=ExactCardReviewScope & {fileReview:true};
export type ChatCardReviewSeed=ChatCardEditSeed|ChatCardProgressSeed|ChatCardFileSeed|ChatCardCompletionSeed|ChatChapterPlanSeed|ChatProjectTaskLinkSeed;
export type ChatCardFileRequest=Pick<ChatCardDeadlineRequest,'title'|'literalTitle'|'cardKind'>;
export type ChatCardFileIntent={kind:'review';request:ChatCardFileRequest}|{kind:'clarify'};
/** Explicit card handoff only. Never interprets a typed path or reads a file. */
export function parseChatCardFile(message:string):ChatCardFileIntent|null{
 const prefix=/^(?:please )?(?:review|choose|select) (?:a |my )?(?:local )?(?:text file|word (?:document|file)|docx (?:document|file))(?:\s+|$)/i.exec(message.trim());
 if(!prefix)return null;
 const body=message.trim().slice(prefix[0].length).trim();
 const exact=/^(?:for|on) (?:my )?(exam|project)(?:\s+(.*))?$/i.exec(body);
 if(!exact)return {kind:'clarify'};
 const raw=(exact[2]??'').trim().replace(/[.!?]+$/,'');
 const quoted=/^["“](.+)["”]$/.exec(raw),title=(quoted?.[1]??raw).trim();
 if(!title||title.length>100||/[\r\n\\/]/.test(title)||(!quoted&&/["“”]/.test(title)))return {kind:'clarify'};
 return {kind:'review',request:{cardKind:exact[1].toLowerCase() as ProjectInput['kind'],title,literalTitle:title}};
}
export function verifyChatCardFileSeed(seed:ChatCardFileSeed|undefined,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):ProjectCard|null{
 const card=seed?.fileReview===true?exactActiveCard(seed,owner,today,zone,cards):null;
 return card&&!card.archived?card:null;
}
export function verifyChatCardReviewSeed(seed:ChatCardEditSeed|undefined,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):ProjectInput|null{
  if(!seed)return null;
  if('deadline'in seed)return verifyChatCardDeadlineSeed(seed,owner,today,zone,cards);
  if('checkInOn'in seed){
    if(typeof seed.checkInOn!=='string'||!validProjectCheckInChange(seed.checkInOn,undefined,today))return null;
    const card=exactActiveCard(seed,owner,today,zone,cards);
    return card&&!card.archived?{title:card.title,kind:card.kind,dueDate:card.dueDate,nextStep:card.nextStep,checkInOn:seed.checkInOn}:null;
  }
  if(typeof seed.nextStep!=='string'||!seed.nextStep.trim()||seed.nextStep.length>200||/[\r\n]/.test(seed.nextStep))return null;
  const card=exactActiveCard(seed,owner,today,zone,cards);
  return card?{title:card.title,kind:card.kind,dueDate:card.dueDate,nextStep:seed.nextStep}:null;
}


// A progress note is authored by the user, not a completed task or a scored study session.
// Split only at the first colon outside quotes, keeping the rest of the note literal.
export type ChatCardProgressRequest=Pick<ChatCardDeadlineRequest,'title'|'literalTitle'|'cardKind'>&{progressNote:string;reportedStudy?:{minutes:number;date:string}};
export type ChatCardProgressIntent={kind:'review';request:ChatCardProgressRequest}|{kind:'clarify'};
export function parseChatCardProgress(message:string):ChatCardProgressIntent|null{
  const text=message.trim();
  const prefix=/^(?:please )?(?:log|record|add) (?:my )?progress (?:for|on) (?:my )?/i.exec(text);
  if(!prefix)return null;
  const body=text.slice(prefix[0].length);
  // Only a quoted card name can contain a colon. Subsequent punctuation and line
  // breaks belong to the note, which is never parsed as a second command.
  let quote='',split=-1;
  for(let i=0;i<body.length;i++){
    const c=body[i];
    if(quote){if(c===quote)quote='';continue;}
    if(c==='"'||c==='“'){quote=c==='“'?'”':c;continue;}
    if(c===':'){split=i;break;}
  }
  if(split<0)return {kind:'clarify'};
  const name=body.slice(0,split).trim();
  const explicit=/^(exam|project)\s+(.+)$/i.exec(name),suffix=/^(.+)\s+(exam|project)$/i.exec(name);
  const cardKind=(explicit?.[1]??suffix?.[2])?.toLowerCase() as ProjectInput['kind']|undefined;
  const raw=(explicit?.[2]??suffix?.[1]??'').trim(),quoted=/^["“](.+)["”]$/.exec(raw);
  const title=(quoted?.[1]??raw).trim(),progressNote=body.slice(split+1).trim();
  if(!cardKind||!title||title.length>100||!validChatProgressNote(progressNote))return {kind:'clarify'};
  return {kind:'review',request:{cardKind,title,literalTitle:explicit||quoted?title:name,progressNote}};
}
// Only explicit retrospective study reports. No implicit completion, inferred
// time, or conversion from an ambiguous duration. The ordinary Records editor
// owns the final editable minutes/date/note and the exact card save.
const reportedStudyPrefix=/^(?:(?:please )?(?:log|record) (?:my )?study time\b|I (?:studied|revised)\s+(?:for\s+)?\d)/i;
export const isPrivateReportedStudyText=(message:string)=>reportedStudyPrefix.test(message.trim());
export function parseChatReportedStudy(message:string,today:string):ChatCardProgressIntent|null{
 const text=message.trim();
 if(!isPrivateReportedStudyText(text))return null;
 const clarify={kind:'clarify' as const};
 if(!validProjectDate(today)||text.length>700||/[\r\n]/.test(text))return clarify;
 const match=/^(?:(?:please )?(?:log|record) (?:my )?study time\s*:\s*|I (?:studied|revised)\s+(?:for\s+)?)([0-9]{1,4})\s+(?:min(?:ute)?s?)\s+for\s+(exam|project)(?:\s*:\s*|\s+)(.+?)\s+(today|yesterday|(?:on\s+)?\d{4}-\d{2}-\d{2})\s+(?:—|–|-)\s+(.+)$/i.exec(text);
 if(!match)return clarify;
 const minutes=Number(match[1]),raw=match[3].trim(),quoted=/^(?:"([^"\n]+)"|“([^”\n]+)”)$/.exec(raw),title=(quoted?.[1]??quoted?.[2]??raw).trim();
 const when=match[4].toLowerCase(),date=when==='today'?today:when==='yesterday'?new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10):when.replace(/^on\s+/,'');
 const note=match[5].trim();
 if(!validReportedStudyMinutes(minutes)||!validProjectProgressDate(date,today)||!title||title.length>100||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(title)||(!quoted&&(/["“”]/.test(title)||containsUnresolvedChatSchedule(title)||/\b(?:and then|plus|also|or)\b/i.test(title)))||!validProjectProgressNote(note))return clarify;
 return {kind:'review',request:{cardKind:match[2].toLowerCase() as ProjectInput['kind'],title,literalTitle:title,progressNote:note,reportedStudy:{minutes,date}}};
}
export const validChatProgressNote=validProjectProgressNote;
export function verifyChatCardProgressSeed(seed:ChatCardProgressSeed|undefined,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):ProjectCard|null{
  if(!seed||!validChatProgressNote(seed.progressNote))return null;
  const card=exactActiveCard(seed,owner,today,zone,cards);
  if(seed.reportedStudy!==undefined&&(!seed.reportedStudy||!validReportedStudyMinutes(seed.reportedStudy.minutes)||!validProjectProgressDate(seed.reportedStudy.date,today)||card?.archived))return null;
  return card;
}
export function hasSameProgressNote(card:ProjectCard,day:string,note:string):boolean{
 return hasMatchingProjectNote(card,day,note);
}
/** Append only a dated plain note, preserving all other card fields and structured
 * focus/revision records. Whitespace-equivalent notes on the same date are no-ops. */
export function applyChatCardProgress(seed:ChatCardProgressSeed,owner:string,today:string,zone:string,cards:readonly ProjectCard[],note:string,id:string):{cards:ProjectCard[]}|{error:string}{
  const card=verifyChatCardProgressSeed(seed,owner,today,zone,cards);
  if(!card||seed.reportedStudy!==undefined)return {error:'The saved card or profile calendar changed. Open a new review. Nothing was saved.'};
  if(!validChatProgressNote(note))return {error:'Enter a progress note of up to 400 characters.'};
  // Chat still requires the exact reviewed card snapshot before appending.
  if(hasSameProgressNote(card,today,note))return {error:'This progress note is already saved for today.'};
  if(!id||card.progress.some(entry=>entry.id===id))return {error:'Could not create a unique note. Try again.'};
  const result=applyProjectProgressChange(card,{kind:'add',id,day:today,recordedOn:today,note});
  if('error'in result)return result;
  return {cards:cards.map(item=>item.id===card.id?result.card:item)};
}
