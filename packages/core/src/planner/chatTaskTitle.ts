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
// a named deliverable and the caller has already parsed an exact schedule.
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
