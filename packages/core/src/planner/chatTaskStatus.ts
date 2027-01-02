import type { HomeTaskItem } from '../home/taskOrdering';
import {separateChatTaskTitle,balancedInteriorTaskQuotes} from './chatTaskTitle';
import {CHAT_NAMED_DATE_SOURCE,hasChatCalendarDateHint,normalizeChatNamedDate} from './chatTimeWords';
import {validProjectDate} from './projects';
import {historyDays} from './previousDayRecovery';
import type {SavedTaskQuery} from './chatSavedTaskLookup';
export type ChatTaskStatusRequest={title:string;desired:'done'|'pending'};
const exact=(title:string)=>title.trim().toLocaleLowerCase('en');
function statusTitle(raw:string):string|null{
 const text=raw.trim(),named=separateChatTaskTitle(text);
 if(!named||/[;|\r\n]/.test(raw))return null;
 if(named.literal!==null)return named.span===text.length?named.literal:null;
 if(!balancedInteriorTaskQuotes(text))return null;
 // Retain the legacy paired single-quote spelling, but never remove only
 // one delimiter and accidentally match a saved task on malformed input.
 if(text.startsWith("'")||text.endsWith("'")){
  if(!text.startsWith("'")||!text.endsWith("'")||text.length<3)return null;
  return text.slice(1,-1).trim()||null;
 }
 return text;
}
export function parseChatTaskStatus(message:string):ChatTaskStatusRequest|null{
 const text=message.trim().replace(/[.!?]+$/,'');
 const done=/^(?:mark\s+(?:task\s+)?(.+?)\s+(?:done|complete)|(?:i finished|i completed)\s+(.+))$/i.exec(text);
 const undo=/^(?:undo completion of\s+(.+)|mark\s+(?:task\s+)?(.+?)\s+(?:unfinished|pending))$/i.exec(text);
 const match=done??undo;
 if(!match)return null;
 const title=statusTitle(match[1]??match[2]??'');
 if(!title||title.length>120||/\b(?:all tasks|every task|everything|all of them)\b/i.test(title))return null;
 return {title,desired:done?'done':'pending'};
}
// A dated self-report is distinct from checking off today’s occurrence.
// Preserve a fully quoted literal title, even when it ends in a date word.
const pastDateSuffix=new RegExp('^(.+?)\\s+(yesterday|(?:the )?day before yesterday|today|tomorrow|\\d{1,3} days? ago|on (?:\\d{4}-\\d{2}-\\d{2}|'+CHAT_NAMED_DATE_SOURCE+'))$','i');
const dateHint=(text:string)=>/\b(?:yesterday|tomorrow|today|days? ago)\s*$/i.test(text)||/\b(?:last (?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,4}[-/]))\b/i.test(text)||hasChatCalendarDateHint(text);
function datedStatusParts(message:string):{body:string;desired:ChatTaskStatusRequest['desired'];explicitTask:boolean}|null{
 const text=message.trim().replace(/[.!?]+$/,'');
 const report=/^(?:i (finished|completed|did not finish|didn't finish|didn’t finish|did not complete|didn't complete|didn’t complete))\s+(.+)$/i.exec(text);
 const undo=/^undo completion of\s+(.+)$/i.exec(text);
 const mark=/^mark\s+(.+)\s+(done|complete|unfinished|pending)(?:\s+(.+))?$/i.exec(text);
 if(!report&&!undo&&!mark)return null;
 let body=report?.[2]??undo?.[1]??(mark![1]+(mark![3]?' '+mark![3]:''));
 const explicitTask=/^(?:task\s+|task:\s*)/i.test(body);if(explicitTask)body=body.replace(/^(?:task\s+|task:\s*)/i,'');
 const named=separateChatTaskTitle(body),single=/^'[^']+'(?=$|\s)/.exec(body);
 if(named?.literal!==null&&named?.span===body.length||single?.[0].length===body.length)return null;
 // Ignore date words inside quoted names, not a date outside the name.
 const outside=named?.literal!=null?body.slice(named.span):single?body.slice(single[0].length):body.replace(/"[^"]*"|“[^”]*”/g,'');
 if(!dateHint(outside)&&!/\b(?:yesterday|tomorrow|today|days? ago)(?:\s+(?:if|unless|and then|also)\b|\s*[;|,])/i.test(outside))return null;
 const desired=undo||report&&!/^(finished|completed)$/i.test(report[1])||mark&&/^(unfinished|pending)$/i.test(mark[2])?'pending':'done';
 return {body,desired,explicitTask};
}
export type DatedChatTaskStatusIntent={kind:'clarify'}|{kind:'outside'}|{kind:'today';request:ChatTaskStatusRequest}|{kind:'review';query:SavedTaskQuery;desired:ChatTaskStatusRequest['desired']};
export function parseDatedChatTaskStatus(message:string,today:string):DatedChatTaskStatusIntent|null{
 const parts=datedStatusParts(message);if(!parts)return null;
 const clarify={kind:'clarify' as const};
 if(!validProjectDate(today)||/[;|\r\n\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(message))return clarify;
 const split=pastDateSuffix.exec(parts.body);
 if(!split)return clarify;
 const name=statusTitle(split[1]),date=split[2].toLowerCase();
 if(!name||name.length>120||/^(?:it|that|them|everything|all tasks|my tasks)$/i.test(name)||/\b(?:all tasks|every task|everything|all of them)\b/i.test(name)||
  (!/^["“']/.test(split[1])&&(/\b(?:if|unless|maybe|and then|or|also (?:mark|add|delete|move))\b/i.test(name)||dateHint(name)||!parts.explicitTask&&/^(?:my |the )?(?:project|exam|card|study session|learning step|chapter)\b|\b(?:project|exam|card)$/i.test(name))))return clarify;
 const days=historyDays(today);
 let day:string|null=null;
 if(date==='yesterday')day=days[0];
 else if(/^(?:the )?day before yesterday$/.test(date))day=days[1];
 else if(date==='today')return {kind:'today',request:{title:name,desired:parts.desired}};
 else if(date==='tomorrow')return {kind:'outside'};
 else if(/^\d{1,3} days? ago$/.test(date)){
  const n=Number(date.split(' ')[0]);if(n<1)return clarify;if(n>30)return {kind:'outside'};day=days[n-1];
 }else if(date.startsWith('on '))day=validProjectDate(date.slice(3))?date.slice(3):normalizeChatNamedDate(date.slice(3));
 if(!day)return clarify;
 if(day===today)return {kind:'today',request:{title:name,desired:parts.desired}};
 if(!days.includes(day))return {kind:'outside'};
 return {kind:'review',query:{title:name,start:day,end:day},desired:parts.desired};
}
export function chatTaskStatusMatches(tasks:readonly HomeTaskItem[],request:ChatTaskStatusRequest,day:string):HomeTaskItem[]{
 const title=exact(request.title);
 return tasks.filter(task=>task.occurrence_date===day&&exact(task.title)===title&&(task.status==='pending'||task.status==='done'));
}

// Only explicitly separated, complete status statements. A plain title
// containing "and" is not split or guessed. Quoted names may share one verb.
export type ChatTaskStatusBatchIntent={kind:'clarify'}|{kind:'review';requests:ChatTaskStatusRequest[]};
export function parseChatTaskStatusBatch(message:string):ChatTaskStatusBatchIntent|null{
 const text=message.trim(),clarify={kind:'clarify' as const};
 const starts=/^(?:mark\s+|i (?:finished|completed)\s+|undo completion of\s+)/i;
 if(!starts.test(text))return null;
 const quote='(?:"[^"]+"|“[^”]+”)';
 const quotedList=new RegExp('^(i (?:finished|completed) |undo completion of )('+quote+'(?:\\s*(?:,| and )\\s*'+quote+')+)[.!?]*$','i').exec(text);
 let parts:string[];
 if(quotedList){
  const names=quotedList[2].match(/"[^"]+"|“[^”]+”/g)??[];
  parts=names.map(name=>quotedList[1]+name);
 }else{
  const masked=text.replace(/"[^"]*"|“[^”]*”/g,value=>'•'.repeat(value.length));
  const separators=[...masked.matchAll(/;|\r?\n|,?\s+and\s+(?=(?:i (?:finished|completed)|mark|undo completion of)\s+)/gi)];
  if(!separators.length)return /^(?:i (?:finished|completed)|undo completion of)\s+["“]/i.test(text)&&/["”]\s*(?:,|and)\s*["“]/i.test(text)?clarify:null;
  parts=[];let start=0;
  for(const separator of separators){parts.push(text.slice(start,separator.index).trim());start=separator.index+separator[0].length;}
  parts.push(text.slice(start).trim());
 }
 if(parts.length<2||parts.length>6||text.length>850||parts.some(part=>!part||!starts.test(part)||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(part)))return clarify;
 const requests:ChatTaskStatusRequest[]=[];
 for(const part of parts){
  const request=parseChatTaskStatus(part);
  // Do not let the batch route absorb explicit project/exam/card commands,
  // conditions or commands that also request a different operation.
  if(!request||datedStatusParts(part)||/\b(?:if|unless|maybe|or|and then)\b/i.test(request.title)||/\b(?:and|also)\s+(?:mark|complete|delete|archive|move|add|undo|rename)\b/i.test(request.title)||
    (!/^mark task\s+/i.test(part)&&/^(?:my |the )?(?:project|exam|card)\b|\b(?:project|exam|card)$/i.test(request.title))||requests.some(r=>exact(r.title)===exact(request.title)))return clarify;
  requests.push(request);
 }
 return {kind:'review',requests};
}
