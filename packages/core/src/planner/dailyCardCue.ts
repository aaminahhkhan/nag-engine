import {todayRoadmapFocus,type SavedRoadmapDate} from './learningTargetReview';
import {dailyExamCue,type DailyExamCue} from './dailyReview';
import {validProjectDate,projectDeadlineState,type ProjectCard} from './projects';
import {validLifeQuestTimezone} from './onboarding';

/** Keep the established chosen follow-up and exam/deadline cues. An explicitly
 * saved roadmap target for today can be offered as one optional factual cue,
 * after today's real deadline and before later dates. Never infer failure,
 * completion, or availability from any of these calendar facts. */
type DailyCardCueCard={id:string;title:string;kind:ProjectCard['kind'];day:string;days:number;nextStep:string|null};
export type DailyCardCue={type:'upcoming-exam';cue:DailyExamCue}|
 ({type:'card-date'}&DailyCardCueCard)|({type:'card-check-in';otherCheckIns:DailyCardCueCard[]}&DailyCardCueCard)|
 ({type:'roadmap-target';target:SavedRoadmapDate;otherTargets:number}&DailyCardCueCard);
export function dailyCardCue(cards:readonly ProjectCard[],day:string):DailyCardCue|null{
 if(!validProjectDate(day))return null;
 const ids=new Map<string,number>();for(const card of cards)ids.set(card.id,(ids.get(card.id)??0)+1);
 const eligible=cards.filter(card=>!card.archived&&!card.completed&&!!card.id&&ids.get(card.id)===1&&!!card.title.trim()&&['exam','project'].includes(card.kind));
 // A user-authored follow-up for today outranks inferred deadline advice.
 // It is not repeated on subsequent dates, and never implies missed work.
 const [chosen,...otherCheckIns]=eligible.filter(card=>card.checkInOn===day).sort((a,b)=>Number(b.important===true)-Number(a.important===true)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id)).map(card=>({id:card.id,title:card.title,kind:card.kind,day,days:0,nextStep:card.nextStep.trim()||null}));
 if(chosen)return {type:'card-check-in',...chosen,otherCheckIns};
 const rows:Extract<DailyCardCue,{type:'card-date'}>[]=[];
 for(const card of eligible){
  const date=projectDeadlineState(card,day);
  if(date.kind==='today'||date.kind==='upcoming'&&card.kind==='project'&&date.days<=3||date.kind==='past'&&date.days>=-7){
   rows.push({type:'card-date',id:card.id,title:card.title,kind:card.kind,day:card.dueDate,days:date.days,nextStep:card.nextStep.trim()||null});
  }
 }
 // Today, then upcoming commitments, then most recent passed date.
 // No penalty for ignoring an elapsed date and no nag about ancient cards.
 const priority=(r:typeof rows[number])=>r.days===0?0:r.days>0?1:2;
 const ordered=rows.sort((a,b)=>priority(a)-priority(b)||Math.abs(a.days)-Math.abs(b.days)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id)),roadmap=todayRoadmapFocus(cards,day);
 // A real deadline today takes precedence over the optional personal target.
 if(roadmap){if(ordered[0]?.days===0)return ordered[0];
  return {type:'roadmap-target',id:roadmap.target.cardId,title:roadmap.target.cardTitle,kind:'project',day,days:0,nextStep:null,target:roadmap.target,otherTargets:roadmap.otherTargets};}
 const exam=dailyExamCue(cards,day);
 if(exam)return {type:'upcoming-exam',cue:exam};
 return ordered[0]??null;
}
export type DailyCardCueDismissal={day:string;zone:string};
export function decodeDailyCardCueDismissal(raw:string|null):{status:'empty'}|{status:'saved';value:DailyCardCueDismissal}|{status:'unreadable'}{
 if(raw===null)return {status:'empty'};
 try{
  const v=JSON.parse(raw);
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='day,zone'||typeof v.day!=='string'||typeof v.zone!=='string'||!validProjectDate(v.day)||!validLifeQuestTimezone(v.zone))return {status:'unreadable'};
  return {status:'saved',value:{day:v.day,zone:v.zone}};
 }catch{return {status:'unreadable'};}
}
export function canShowDailyCardCue(raw:string|null,day:string,zone:string):boolean{
 if(!validProjectDate(day)||!validLifeQuestTimezone(zone))return false;
 const state=decodeDailyCardCueDismissal(raw);
 // A same or future saved day suppresses a duplicate even after a profile
 // zone/clock shift. Unreadable bytes are kept and optional prompts disabled.
 return state.status==='empty'||state.status==='saved'&&state.value.day<day;
}
