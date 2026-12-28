import {projectDeadlineState,validProjectDate,type ProjectCard} from '../planner/projects';

/** At most one factual, nearby active card date on Home. It is not an
 * Agenda task, a study session, an alarm or proof of completed work. */
export type HomeDeadlinePreview={id:string;title:string;kind:ProjectCard['kind'];dueDate:string;days:number;otherCount:number};
export function homeDeadlinePreview(cards:readonly ProjectCard[],today:string,ready:boolean):HomeDeadlinePreview|null{
 if(!ready||!validProjectDate(today))return null;
 const ids=new Map<string,number>();
 for(const card of cards)ids.set(card.id,(ids.get(card.id)??0)+1);
 const eligible=cards.flatMap(card=>{
  if(card.completed||card.archived||!card.id||ids.get(card.id)!==1||!card.title.trim()||!['exam','project'].includes(card.kind))return [];
  const state=projectDeadlineState(card,today);
  if((state.kind!=='today'&&state.kind!=='upcoming'&&state.kind!=='past')||Math.abs(state.days)>7)return [];
  return [{id:card.id,title:card.title,kind:card.kind,dueDate:card.dueDate,days:state.days,important:card.important===true}];
 });
 // Today first, nearest upcoming date next, then the most recently elapsed
 // date. An older date is never described as failed or uncompleted work.
 const priority=(days:number)=>days===0?0:days>0?1:2;
 eligible.sort((a,b)=>priority(a.days)-priority(b.days)||Math.abs(a.days)-Math.abs(b.days)||Number(b.important)-Number(a.important)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
 const first=eligible[0];
 if(!first)return null;
 const {important:_,...preview}=first;return {...preview,otherCount:eligible.length-1};
}
export function sameHomeDeadline(a:HomeDeadlinePreview|null,b:HomeDeadlinePreview|null):boolean{
 return !!a&&!!b&&a.id===b.id&&a.title===b.title&&a.kind===b.kind&&a.dueDate===b.dueDate&&a.days===b.days&&a.otherCount===b.otherCount;
}
