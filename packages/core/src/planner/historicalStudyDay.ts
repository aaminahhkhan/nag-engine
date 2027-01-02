import {validProjectDate,type ProjectCard} from './projects';
import {historyDays} from './previousDayRecovery';

export type HistoricalStudyRow={
 cardId:string;sessionId:string;title:string;topic:string;cardKind:ProjectCard['kind'];cardState:'active'|'completed'|'archived';
 minutes:number;plannedDay:string;completionDay:string|null;legacyCompletionDate:boolean;linkedToAgenda:boolean;checked:boolean;
};
export type HistoricalStudyDay={day:string;rows:HistoricalStudyRow[];creditedMinutes:number;checkedCount:number;plannedCount:number;uncheckedPlannedCount:number};
/** Only actual retained records. A late check belongs to its recorded day;
 * show the original planned date without crediting it twice. Legacy records
 * use the same documented completion-date fallback as studyCreditRecap,
 * explicitly labelled in the view. Inactive cards are records, not duties. */
export function historicalStudyDay(cards:readonly ProjectCard[],day:string,today:string):HistoricalStudyDay|null{
 if(!historyDays(today).includes(day)||new Set(cards.map(c=>c.id)).size!==cards.length)return null;
 const rows:HistoricalStudyRow[]=[];
 for(const card of cards){
  if(!card.id||typeof card.title!=='string'||!card.title.trim()||!['project','exam'].includes(card.kind))return null;
  const sessions=card.studyPlan?.sessions??[];
  if(new Set(sessions.map(s=>s.id)).size!==sessions.length)return null;
  for(const session of sessions){
   if(!session.id||typeof session.topic!=='string'||!validProjectDate(session.day)||!Number.isSafeInteger(session.minutes)||session.minutes<1||session.minutes>1440||
    typeof session.complete!=='boolean'||session.completedOn!==undefined&&(!validProjectDate(session.completedOn)||session.complete&&session.completedOn>today))return null;
   const completionDay=session.complete?(session.completedOn??session.day):null;
   if(completionDay&&completionDay>today)return null;
   if(session.day!==day&&completionDay!==day)continue;
   rows.push({cardId:card.id,sessionId:session.id,title:card.title,topic:session.topic.trim()||card.title,cardKind:card.kind,
    cardState:card.archived?'archived':card.completed?'completed':'active',minutes:session.minutes,plannedDay:session.day,
    completionDay,legacyCompletionDate:session.complete&&session.completedOn===undefined,linkedToAgenda:session.onAgenda===true,checked:session.complete});
  }
 }
 rows.sort((a,b)=>Number(b.completionDay===day)-Number(a.completionDay===day)||a.title.localeCompare(b.title)||a.topic.localeCompare(b.topic)||a.cardId.localeCompare(b.cardId)||a.sessionId.localeCompare(b.sessionId));
 const credited=rows.filter(r=>r.completionDay===day),planned=rows.filter(r=>r.plannedDay===day);
 return {day,rows,creditedMinutes:credited.reduce((sum,r)=>sum+r.minutes,0),checkedCount:credited.length,plannedCount:planned.length,uncheckedPlannedCount:planned.filter(r=>!r.checked).length};
}
