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
