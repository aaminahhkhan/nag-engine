import {validProjectDate,type ProjectCard} from './projects';
import {updateStudySession,studySessionClock,type StudySession} from './studyWeek';

export type StudyStatusRequest={topic:string;exam?:string;scheduledDay:string;complete:boolean};
export type StudyStatusChoice={cardId:string;title:string;session:StudySession};
export type StudyStatusReview={owner:string;day:string;zone:string;request:StudyStatusRequest;choices:StudyStatusChoice[]};
const key=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
const bounded=(s:string)=>!!s&&s.length<=120&&!/[\r\n;|\u0000]/.test(s);
const previousDay=(day:string)=>new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
export function parseChatStudyStatus(text:string,today:string):StudyStatusRequest|'clarify'|null {
 const match=/^(mark (?:my )?study session(?: as studied)?|i (?:finished|completed) (?:(?:my|the) )?study session|undo (?:my )?study session)\b(.*)$/i.exec(text.trim());
 if(!match)return null;
 if(!validProjectDate(today)||!/^(?:\s*:\s*|\s+for\s+)/i.test(match[2]))return 'clarify';
 const parts=match[2].replace(/^(?:\s*:\s*|\s+for\s+)/i,'').replace(/[.!?]$/,'').split('|').map(x=>x.trim());
 if(parts.length>3||!bounded(parts[0])||parts.length>=2&&!bounded(parts[1]))return 'clarify';
 const date=parts[2]?.toLowerCase()??'today';
 const scheduledDay=date==='today'?today:date==='yesterday'?previousDay(today):date;
 if(!validProjectDate(scheduledDay)||scheduledDay>today)return 'clarify';
 return {topic:parts[0],...(parts[1]?{exam:parts[1]}:{}),scheduledDay,complete:!/^undo/i.test(match[1])};
}
export function studyStatusChoices(cards:readonly ProjectCard[],request:StudyStatusRequest,today:string):StudyStatusChoice[]{
 if(!validProjectDate(today)||!validProjectDate(request.scheduledDay)||request.scheduledDay>today||!bounded(request.topic)||request.exam!==undefined&&!bounded(request.exam))return [];
 const choices:StudyStatusChoice[]=[];
 for(const card of cards){
  if(card.kind!=='exam'||card.archived||card.completed||!card.studyPlan||request.exam&&key(card.title)!==key(request.exam))continue;
  if(cards.filter(c=>c.id===card.id).length!==1)continue;
  for(const session of card.studyPlan.sessions){
   if(session.day!==request.scheduledDay||key(session.topic||card.title)!==key(request.topic)||session.complete===request.complete||
       (!request.complete&&(session.completedOn??session.day)!==today)||!Number.isSafeInteger(session.minutes)||session.minutes<1||session.minutes>1440||
       card.studyPlan.sessions.filter(s=>s.id===session.id).length!==1)continue;
   choices.push({cardId:card.id,title:card.title,session});
  }
 }
 return choices.sort((a,b)=>a.title.localeCompare(b.title)||(studySessionClock(a.session)??'99:99').localeCompare(studySessionClock(b.session)??'99:99')||a.session.id.localeCompare(b.session.id));
}
export function makeStudyStatusReview(cards:readonly ProjectCard[],request:StudyStatusRequest,owner:string,day:string,zone:string):StudyStatusReview|null{
 const choices=studyStatusChoices(cards,request,day);
 if(!owner||!zone||!choices.length||choices.length>8)return null;
 return {owner,day,zone,request,choices};
}
export function verifyStudyStatusReview(review:StudyStatusReview,cards:readonly ProjectCard[],owner:string,day:string,zone:string):boolean{
 if(review.owner!==owner||review.day!==day||review.zone!==zone)return false;
 const current=makeStudyStatusReview(cards,review.request,owner,day,zone);
 return !!current&&JSON.stringify(current)===JSON.stringify(review);
}
export function applyStudyStatusReview(review:StudyStatusReview,selected:StudyStatusChoice,cards:ProjectCard[],owner:string,day:string,zone:string):{cards:ProjectCard[];session:StudySession}|{error:string}{
 if(!verifyStudyStatusReview(review,cards,owner,day,zone)||!review.choices.some(c=>JSON.stringify(c)===JSON.stringify(selected)))return {error:'The saved study session or calendar changed. Ask again before confirming.'};
 const next=updateStudySession(cards,{cardId:selected.cardId,sessionId:selected.session.id},{kind:'complete',complete:review.request.complete},day,zone);
 const session=next.find(c=>c.id===selected.cardId)?.studyPlan?.sessions.find(s=>s.id===selected.session.id);
 if(next===cards||!session||session.complete!==review.request.complete)return {error:'That study change could not be verified.'};
 return {cards:next,session};
}
