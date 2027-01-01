import {todayRoadmapFocus,type SavedRoadmapDate} from '../planner/learningTargetReview';
import {projectDeadlineState,validProjectDate,savedProjectCheckIns,type ProjectCard} from '../planner/projects';

/** At most one factual, nearby active card date on Home. It is not an
 * Agenda task, a study session, an alarm or proof of completed work. */
export type HomeDeadlinePreview={id:string;title:string;kind:ProjectCard['kind'];dueDate:string;days:number;otherCount:number};
function nearbyHomeDeadlines(cards:readonly ProjectCard[],today:string){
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
 return eligible;
}
export function homeDeadlinePreview(cards:readonly ProjectCard[],today:string,ready:boolean):HomeDeadlinePreview|null{
 if(!ready||!validProjectDate(today))return null;
 const eligible=nearbyHomeDeadlines(cards,today),first=eligible[0];
 if(!first)return null;
 const {important:_,...preview}=first;return {...preview,otherCount:eligible.length-1};
}
export function sameHomeDeadline(a:HomeDeadlinePreview|null,b:HomeDeadlinePreview|null):boolean{
 return !!a&&!!b&&a.id===b.id&&a.title===b.title&&a.kind===b.kind&&a.dueDate===b.dueDate&&a.days===b.days&&a.otherCount===b.otherCount;
}

/** One compact Home card-date slot. Today's real deadlines keep precedence;
 * a deliberately chosen follow-up and then today's exact advisory roadmap
 * target come before later/past dates. The follow-up or target is a saved calendar fact, not an X prompt, alarm, task or
 * proof of work. Other cards are counted once even if they have two dates. */
export type HomeCardDatePreview=
 | (HomeDeadlinePreview&{source:'deadline';countKind:'dates'|'cards';checkInToday:boolean;todayTargetCount?:number})
 | {source:'check-in';id:string;title:string;kind:ProjectCard['kind'];checkInOn:string;nearbyDeadline:string|null;otherCount:number;countKind:'cards';todayTargetCount?:number}
 | {source:'roadmap';id:string;title:string;kind:'project';target:SavedRoadmapDate;otherTargets:number;otherCount:number;countKind:'cards'};
export function homeCardDatePreview(cards:readonly ProjectCard[],today:string,ready:boolean):HomeCardDatePreview|null{
 if(!ready||!validProjectDate(today))return null;
 const deadlines=nearbyHomeDeadlines(cards,today);
 const followUps=savedProjectCheckIns(cards,today).sort((a,b)=>Number(b.important===true)-Number(a.important===true)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
 const first=deadlines[0],chosen=followUps[0],roadmap=todayRoadmapFocus(cards,today);
 const distinctCount=new Set([...deadlines.map(c=>c.id),...followUps.map(c=>c.id),...(roadmap?.cardIds??[])]).size;
 const extra=roadmap?{todayTargetCount:roadmap.otherTargets+1}:{};
 if(first&&(first.days===0||!chosen&&!roadmap)){
  const {important:_,...preview}=first;
  return {...preview,source:'deadline',countKind:chosen||roadmap?'cards':'dates',checkInToday:followUps.some(c=>c.id===first.id),otherCount:distinctCount-1,...extra};
 }
 if(!chosen)return roadmap?{source:'roadmap',id:roadmap.target.cardId,title:roadmap.target.cardTitle,kind:'project',target:roadmap.target,otherTargets:roadmap.otherTargets,otherCount:distinctCount-1,countKind:'cards'}:null;
 return {source:'check-in',id:chosen.id,title:chosen.title,kind:chosen.kind,checkInOn:today,
  nearbyDeadline:deadlines.find(c=>c.id===chosen.id)?.dueDate??null,otherCount:distinctCount-1,countKind:'cards',...extra};
}
export function sameHomeCardDate(a:HomeCardDatePreview|null,b:HomeCardDatePreview|null):boolean{
 if(!a||!b||a.source!==b.source||a.id!==b.id||a.title!==b.title||a.kind!==b.kind||a.otherCount!==b.otherCount||a.countKind!==b.countKind)return false;
 if(a.source==='deadline'&&b.source==='deadline')return sameHomeDeadline(a,b)&&a.checkInToday===b.checkInToday&&a.todayTargetCount===b.todayTargetCount;
 if(a.source==='roadmap'&&b.source==='roadmap')return a.otherTargets===b.otherTargets&&JSON.stringify(a.target)===JSON.stringify(b.target);
 return a.source==='check-in'&&b.source==='check-in'&&a.checkInOn===b.checkInOn&&a.nearbyDeadline===b.nearbyDeadline&&a.todayTargetCount===b.todayTargetCount;
}
