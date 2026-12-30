import {datedLearningTargets,validLearningPath,type LearningStep} from './learningPath';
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
