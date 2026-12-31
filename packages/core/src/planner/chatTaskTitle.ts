import {containsUnresolvedChatSchedule} from './chatTimeWords';

/** Only a leading, explicitly delimited task name is literal. Mask it
 * before parsing metadata and schedules; restore it only if the entire
 * parsed name is the placeholder. Never reinterpret leftover clauses. */
const placeholder='LifeQuestLiteralTitle';
const quoted=/^(?:"([^"]+)"|“([^”]+)”)(?=$|\s|[,|])/u;
export function separateChatTaskTitle(body:string):{body:string;literal:string|null;span:number}|null{
 if(!/^["“”]/u.test(body))return {body,literal:null,span:0};
 const match=quoted.exec(body);
 if(!match)return null;
 const literal=(match[1]??match[2]).trim();
 if(!literal||literal.length>120||/[;"“”|\u0000-\u001f\u007f]/u.test(literal))return null;
 return {body:placeholder+body.slice(match[0].length),literal,span:match[0].length};
}

const conditional=/\b(?:if|unless|depending on|or maybe|and then)\b/i;
// These are conventional labels, not scheduling clauses, when they modify
// a named deliverable and the caller has already parsed an exact schedule
// or recognized an explicit saved-task name reference.
// Keep naked weekdays/cadences, relative dates and other residual timings
// subject to the original fail-closed check.
const namedDeliverable=/\b(?:weekend|weekday|daily|weekly|monthly|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?=\s+(?:review|report|notes|worksheet|test|agenda|checklist|summary|journal|lesson|assignment)\b)/gi;
export function reviewedChatTaskTitle(parsed:string,literal:string|null,exactSchedule:boolean):string|null{
 if(literal!==null)return parsed===placeholder?literal:null;
 if(!parsed||parsed.length>120||/[;\r\n]/.test(parsed)||conditional.test(parsed))return null;
 const checked=exactSchedule?parsed.replace(namedDeliverable,(word:string,index:number)=>
  /\b(?:on|every|next|this|by|before|after|until|from|starting|at|for)\s*$/i.test(parsed.slice(0,index))?word:'Named'):parsed;
 return containsUnresolvedChatSchedule(checked)?null:parsed;
}


/** Existing ordinary editor titles can contain paired quotation marks
 * inside a name (e.g. Read "chapter"). Keep those characters literal,
 * while refusing a dangling or mixed delimiter. Leading quote forms are
 * handled by separateChatTaskTitle, not by this check. */
export function balancedInteriorTaskQuotes(text:string):boolean{
 let straight=false,curly=0;
 for(const ch of text){
  if(ch==='"')straight=!straight;
  else if(ch==='“')curly++;
  else if(ch==='”'&&--curly<0)return false;
 }
 return !straight&&curly===0;
}

/** Explicit name references use the same title boundaries as authoring.
 * A malformed or partial quote is never silently removed. A conventional
 * deliverable name can be used unchanged in an exact edit/move command;
 * other date-like names require a fully delimited literal. */
export function exactChatTaskReferenceName(raw:string):string|null{
 const text=raw.trim(),named=separateChatTaskTitle(text);
 if(!named||/[;|\r\n]/.test(raw))return null;
 if(named.literal!==null)return named.span===text.length?named.literal:null;
 if(!balancedInteriorTaskQuotes(text)||/\b(?:and (?:delete|remove|archive|rename|edit|move|add))\b/i.test(text))return null;
 return reviewedChatTaskTitle(text,null,true);
}
