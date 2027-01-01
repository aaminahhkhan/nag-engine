import {datedLearningTargets,validLearningPath,learningKindLabels,type LearningStep} from './learningPath';
import {validProjectDate,type ProjectCard} from './projects';

export type LearningTargetFilter='all'|'passed'|'upcoming';
export type LearningTargetReviewRow={card:ProjectCard;step:LearningStep;waiting:boolean;label:string;period:'passed'|'today'|'later';canOpen:boolean};
const visibleKey=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
/** A complete read-only projection of the verified active project library.
 * Never describe an invalid/duplicated active path as an empty result. */
export function learningTargetReviewRows(cards:readonly ProjectCard[],today:string):LearningTargetReviewRow[]|null {
 if(!validProjectDate(today))return null;
 const counts=new Map<string,number>();
 for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
 const active=cards.filter(c=>c.kind==='project'&&!c.completed&&!c.archived);
 if(active.some(c=>typeof c.id!=='string'||!c.id||counts.get(c.id)!==1||typeof c.title!=='string'||!c.title.trim()||typeof c.dueDate!=='string'||!!c.dueDate&&!validProjectDate(c.dueDate)||
   !validLearningPath(c.learningPath??[])||c.learningPath?.some(s=>!!s.completedOn&&s.completedOn>today)))return null;
 const known=datedLearningTargets(cards,today);
 // The user sees exact project and step wording, due and target date, state
 // and estimate. If every visible fact is identical, do not invent which
 // project they mean or make its internal ID a distinguishing label.
 const identity=(r:typeof known[number])=>JSON.stringify([visibleKey(r.card.title),r.card.dueDate||'',visibleKey(r.step.title),r.step.kind,r.step.targetDate,r.step.minutes,r.waiting,r.label]);
 const identities=new Map<string,number>();
 for(const row of known){const k=identity(row);identities.set(k,(identities.get(k)??0)+1);}
 return known.map(row=>({...row,period:row.step.targetDate!<today?'passed':row.step.targetDate===today?'today':'later',canOpen:identities.get(identity(row))===1}));
}
export function filterLearningTargetReview(rows:readonly LearningTargetReviewRow[],filter:LearningTargetFilter){
 return rows.filter(row=>filter==='all'||(filter==='passed'?row.period==='passed':row.period!=='passed'));
}

/** The same verified open target rows across planning surfaces. Estimates are
 * descriptive only: neither a target nor its estimate reserves time. */
export type SavedRoadmapDate={cardId:string;cardTitle:string;cardDueDate:string|null;stepId:string;stepTitle:string;stepKind:string;day:string;minutes:number|null;waiting:boolean;label:string;canOpen:boolean};
export function savedRoadmapDates(cards:readonly ProjectCard[],today:string,start:string,end=start):SavedRoadmapDate[]|null{
 if(!validProjectDate(start)||!validProjectDate(end)||start>end)return null;
 const rows=learningTargetReviewRows(cards,today);
 return rows&&rows.filter(row=>row.step.targetDate!>=start&&row.step.targetDate!<=end).map(row=>({
  cardId:row.card.id,cardTitle:row.card.title,cardDueDate:row.card.dueDate||null,stepId:row.step.id,stepTitle:row.step.title,
  stepKind:learningKindLabels[row.step.kind],day:row.step.targetDate!,minutes:row.step.minutes,waiting:row.waiting,label:row.label,canOpen:row.canOpen,
 }));
}

/** One exact factual target for today's small Home/check-in slot. Do not
 * turn old/undated targets into obligations or guess between identical rows.
 * Prefer ready work, then a user-marked important project, then saved labels.
 */
export function todayRoadmapFocus(cards:readonly ProjectCard[],today:string){
 const rows=savedRoadmapDates(cards,today,today);
 if(!rows?.length)return null;
 const important=new Set(cards.filter(c=>c.important===true).map(c=>c.id));
 const target=rows.filter(row=>row.canOpen).sort((a,b)=>Number(a.waiting)-Number(b.waiting)||Number(important.has(b.cardId))-Number(important.has(a.cardId))||a.cardTitle.localeCompare(b.cardTitle)||a.stepTitle.localeCompare(b.stepTitle)||a.cardId.localeCompare(b.cardId)||a.stepId.localeCompare(b.stepId))[0];
 return target?{target,otherTargets:rows.length-1,cardIds:[...new Set(rows.map(row=>row.cardId))]}:null;
}
