import type { HomeTaskItem } from '../home/taskOrdering';
export type ChatTaskStatusRequest={title:string;desired:'done'|'pending'};
const clean=(title:string)=>title.trim().replace(/^["“']|["”']$/g,'').trim();
export function parseChatTaskStatus(message:string):ChatTaskStatusRequest|null{
 const text=message.trim().replace(/[.!?]+$/,'');
 const done=/^(?:mark\s+(?:task\s+)?(.+?)\s+(?:done|complete)|(?:i finished|i completed)\s+(.+))$/i.exec(text);
 const undo=/^(?:undo completion of\s+(.+)|mark\s+(?:task\s+)?(.+?)\s+(?:unfinished|pending))$/i.exec(text);
 const match=done??undo;
 if(!match)return null;
 const title=clean(match[1]??match[2]??'');
 if(!title||title.length>120||/\b(?:all tasks|every task|everything|all of them)\b/i.test(title))return null;
 return {title,desired:done?'done':'pending'};
}
export function chatTaskStatusMatches(tasks:readonly HomeTaskItem[],request:ChatTaskStatusRequest,day:string):HomeTaskItem[]{
 const title=clean(request.title).toLocaleLowerCase('en');
 return tasks.filter(task=>task.occurrence_date===day&&clean(task.title).toLocaleLowerCase('en')===title&&(task.status==='pending'||task.status==='done'));
}
