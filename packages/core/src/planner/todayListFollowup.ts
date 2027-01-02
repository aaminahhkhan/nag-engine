import {profileDayKey} from '../clock/profileDay';
import type {HomeTaskItem} from '../home/taskOrdering';
import {conversationIntent,type TodayConversationIntent} from './chatConversation';
import {validTodayTaskSource,type TaskSpotlightKind} from './chatTaskSpotlight';

type ListKind=Extract<TaskSpotlightKind,'open'|'done'|'skipped'>;
export type TodayListReference={owner:string;day:string;zone:string;at:number;question:string;answer:string;messages:number;signature:string;kind:ListKind|'clarify'};
const clean=(s:string)=>s.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ');
export const TODAY_LIST_LIFETIME=120_000;

export function todayListKind(question:string,intent:TodayConversationIntent):ListKind|'clarify'{
 if(intent==='today_plan')return 'open';
 const s=clean(question);
 if(/\b(skipped|skip)\b/.test(s))return 'skipped';
 if(/\b(left|pending|unfinished|open|remaining|not finished)\b/.test(s))return 'open';
 if(/\b(done|completed|finished|checked off)\b/.test(s)&&/how many/.test(s))return 'done';
 return 'clarify';
}
/** Anaphora is a read-only request, never a generic affirmative. */
export function todayListFollowup(message:string,kind:TodayListReference['kind']):ListKind|'clarify'|null{
 if(/[;\r\n]/.test(message))return null;
 const s=clean(message);
 if(/^(?:show|list)(?: me)?(?: my)? (?:completed|done|skipped|open|pending|unfinished) tasks$/.test(s))return null;
 const explicit=s.match(/^(?:(?:what about|show me|show|the) (?:the )?)?(completed|checked off|done|skipped|open|pending|unfinished|remaining|left)(?: (?:ones|tasks))?$/);
 if(explicit&&(kind==='clarify'||/^(what about|the) /.test(s))){
  if(explicit[1]==='done'&&!/^(what about|the) /.test(s))return null;
  return /completed|checked off|done/.test(explicit[1])?'done':explicit[1]==='skipped'?'skipped':'open';
 }
 return /^(which (?:ones|tasks)(?: exactly)?|(?:show|tell|give) me (?:the rest|those(?: tasks)?|them|all of them)|what are they|which are they)$/.test(s)?kind:null;
}
export function todayListSignature(tasks:readonly HomeTaskItem[],day:string,now:Date):string|null{
 if(!validTodayTaskSource(tasks,day,now))return null;
 return JSON.stringify([...tasks].sort((a,b)=>a.id.localeCompare(b.id)).map(t=>[t.id,t.task_id,t.occurrence_date,t.status,t.title,t.kind??null,t.effort,t.important,t.duration_min??null,t.schedule_time??null,t.scheduled_at??null,t.completed_at??null,t.clock_override??false,t.taskRevision??null,t.occurrenceRevision??null]));
}
export function todayListReferenceCurrent(ref:TodayListReference,owner:string,day:string,zone:string,now:Date,messages:readonly {from:string;text:string}[]):boolean{
 return !!owner&&ref.owner===owner&&ref.day===day&&ref.zone===zone&&profileDayKey(now,zone)===day&&+now>=ref.at&&+now-ref.at<TODAY_LIST_LIFETIME&&
 messages.length===ref.messages&&messages.at(-2)?.from==='you'&&messages.at(-2)?.text===ref.question&&messages.at(-1)?.from==='x'&&messages.at(-1)?.text===ref.answer;
}
export function todayListQuestionKind(question:string):ListKind|'clarify'|null{
 const intent=conversationIntent(question);
 return intent==='today_count'||intent==='today_plan'||intent==='today_progress'?todayListKind(question,intent):null;
}
