import type { HomeTaskItem } from '../home/taskOrdering';
import {separateChatTaskTitle,balancedInteriorTaskQuotes} from './chatTaskTitle';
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
  if(!request||/\b(?:if|unless|maybe|or|and then)\b/i.test(request.title)||/\b(?:and|also)\s+(?:mark|complete|delete|archive|move|add|undo|rename)\b/i.test(request.title)||
    (!/^mark task\s+/i.test(part)&&/^(?:my |the )?(?:project|exam|card)\b|\b(?:project|exam|card)$/i.test(request.title))||requests.some(r=>exact(r.title)===exact(request.title)))return clarify;
  requests.push(request);
 }
 return {kind:'review',requests};
}
