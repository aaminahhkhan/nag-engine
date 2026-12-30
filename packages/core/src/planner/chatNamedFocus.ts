import {profileDayKey} from '../clock/profileDay';
import {type HomeTaskItem} from '../home/taskOrdering';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import type {AgendaPlanSource} from './agendaBatchSchedule';
import {focusDurations,type FocusAction} from './focusSession';
import {validLifeQuestTimezone} from './onboarding';
import {validProjectDate,type ProjectCard} from './projects';
import {activeStudyBlocks,type NamedStudyBlock} from './taskMove';

export type NamedFocusMinutes=(typeof focusDurations)[number];
export type NamedFocusRequest={title:string;cardKind:'exam'|'project'|'all';minutes:NamedFocusMinutes};
export type NamedFocusIntent={kind:'review';request:NamedFocusRequest}|{kind:'clarify'};
export type NamedFocusSeed={owner:string;day:string;zone:string;original:ProjectCard;focusMinutes:NamedFocusMinutes};
const start=/^(?:please\s+)?(?:focus|start (?:a )?focus(?: timer)?)\b/i;
const noun=/\b(?:exam|project|card)\b/i;
const nameKey=(s:string)=>s.normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('en');
export function isPrivateNamedFocusText(text:string):boolean{return start.test(text.trim())&&(noun.test(text)||/\bfor\s+\d+\s*(?:minutes?|mins?)\s+(?:on|for)\b/i.test(text));}
export function parseNamedFocus(text:string):NamedFocusIntent|null{
 const clean=text.trim();if(!isPrivateNamedFocusText(clean))return null;
 const clarify={kind:'clarify' as const};
 if(clean.length>200||/[\r\n;\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(clean))return clarify;
 const match=/^(?:please\s+)?(?:focus|start (?:a )?focus(?: timer)?)\s+for\s+(\d{1,3})\s*(?:minutes?|mins?)\s+(?:on|for)\s+(?:my\s+|the\s+)?(.+?)[.!?]*$/i.exec(clean);
 if(!match)return clarify;
 const minutes=Number(match[1]);if(!(focusDurations as readonly number[]).includes(minutes))return clarify;
 const prefix=/^(exam|project|card)(?:\s*:\s*|\s+)(.+)$/i.exec(match[2]),suffix=prefix?null:/^(.+?)\s+(exam|project|card)$/i.exec(match[2]);
 if(!prefix&&!suffix)return clarify;
 const raw=(prefix?.[2]??suffix?.[1]??'').trim(),kind=(prefix?.[1]??suffix?.[2])!.toLowerCase();
 const quoted=/^(?:"([^"]+)"|“([^”]+)”)$/.exec(raw),title=(quoted?.[1]??quoted?.[2]??raw).trim();
 if(!title||title.length>100||!quoted&&(/[“”"]/.test(title)||/\b(?:all|every|or|and then|also|plus|tomorrow|later|at \d)\b/i.test(title)))return clarify;
 return {kind:'review',request:{title,cardKind:kind==='card'?'all':kind as 'exam'|'project',minutes:minutes as NamedFocusMinutes}};
}
export function namedFocusMatches(cards:readonly ProjectCard[],request:NamedFocusRequest):ProjectCard[]|null{
 if(new Set(cards.map(c=>c.id)).size!==cards.length)return null;
 return cards.filter(c=>!c.archived&&(request.cardKind==='all'||c.kind===request.cardKind)&&nameKey(c.title)===nameKey(request.title));
}
export function verifyNamedFocusSeed(seed:NamedFocusSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):ProjectCard|null{
 if(!owner||!seed||seed.owner!==owner||seed.day!==day||seed.zone!==zone||!validProjectDate(day)||!validLifeQuestTimezone(zone)||!(focusDurations as readonly number[]).includes(seed.focusMinutes)||new Set(cards.map(c=>c.id)).size!==cards.length)return null;
 const card=cards.find(c=>c.id===seed.original?.id);
 return card&&!card.archived&&JSON.stringify(card)===JSON.stringify(seed.original)?card:null;
}
/** Start is a separate explicit action. Never silently replace a saved timer,
 * overlap a protected window, or reserve an Agenda/learning/study row. */
export function namedFocusWindowBlocker(minutes:number,now:Date,day:string,zone:string,cards:readonly ProjectCard[],protectedBlocks:readonly NamedStudyBlock[],tasks:readonly HomeTaskItem[]):string|null{
 const start=now.getTime(),end=start+minutes*60000;
 if(!Number.isFinite(start)||!(focusDurations as readonly number[]).includes(minutes)||profileDayKey(now,zone)!==day)return 'Your profile calendar changed. Ask X again.';
 if(profileDayKey(new Date(end-1),zone)!==day)return 'This timer would cross the profile day. Choose a shorter block or start after midnight.';
 const overlap=(a:number,b:number)=>a<end&&b>start;
 const blocks=[...protectedBlocks,...activeStudyBlocks(cards,now,zone)];
 if(blocks.some(row=>!Number.isFinite(Date.parse(row.starts_at))||!Number.isFinite(Date.parse(row.ends_at))||Date.parse(row.ends_at)<=Date.parse(row.starts_at)))return 'A saved commitment needs its time checked first.';
 if(blocks.some(row=>overlap(Date.parse(row.starts_at),Date.parse(row.ends_at))))return 'A protected or planned study window overlaps this timer. Check Agenda first.';
 if(tasks.some(t=>t.status==='pending'&&t.occurrence_date<=day&&!!t.schedule_time&&!t.scheduled_at))return 'An Agenda time needs review before starting this timer.';
 return namedFocusAgendaBlocker(minutes,now,day,zone,tasks.filter(t=>t.status==='pending').map(t=>({day:t.occurrence_date,clock:t.schedule_time??null,at:t.scheduled_at??null,minutes:t.duration_min??null})));
}
/** A fresh owner-checked server Agenda snapshot also contains virtual
 * routines and previous-day carry-in. Unknown end times are not guessed. */
export function namedFocusAgendaBlocker(minutes:number,now:Date,day:string,zone:string,rows:readonly (Pick<AgendaPlanSource,'day'|'clock'|'at'|'minutes'>&{virtual?:boolean})[]):string|null{
 const start=now.getTime(),end=start+minutes*60000;
 if(!Number.isFinite(start)||profileDayKey(now,zone)!==day)return 'Your profile calendar changed. Ask X again.';
 for(const row of rows){
  if(!row.clock&&!row.at||row.day>day)continue;
  const instant=row.at?new Date(row.at):row.virtual&&row.clock?uniqueWallTimeDate(row.day,row.clock,zone):null;
  // Missing canonical clock is unsafe for an ordinary saved row. A
  // virtual routine supplies its wall clock through the fresh server read.
  if(!instant||!Number.isFinite(+instant))return 'An Agenda time needs review before starting this timer.';
  const at=+instant;if(at>=end)continue;
  if(typeof row.minutes!=='number'||!Number.isFinite(row.minutes)||row.minutes<1)return 'A scheduled Agenda task needs an estimated end before starting this timer.';
  if(at+row.minutes*60000>start)return 'A scheduled Agenda task overlaps this timer. Check Agenda first.';
 }
 return null;
}
export function namedFocusStartMatches(seed:NamedFocusSeed,action:FocusAction):boolean{
 return action.kind==='start'&&action.minutes===seed.focusMinutes&&action.zone===seed.zone;
}
