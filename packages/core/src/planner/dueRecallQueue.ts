import {validProjectDate,type ProjectCard} from './projects';
import {dueRevisionCards,validRevisionQuestion} from './revisionPlan';

export type DueRecallRow={id:string;title:string;kind:ProjectCard['kind'];deadline:string;due:number;total:number};
export type DueRecallSeed={owner:string;day:string;zone:string;original:ProjectCard};

/** The existing due-date ordering is the source of truth. Refuse ambiguous
 * local IDs and malformed question sets rather than choosing a wrong card. */
export function dueRecallQueue(cards:readonly ProjectCard[],today:string):DueRecallRow[]{
 if(!validProjectDate(today))return [];
 const counts=new Map<string,number>();for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
 const active=cards.filter(card=>!card.completed&&!!card.id&&counts.get(card.id)===1&&(card.kind==='exam'||card.kind==='project')&&
   Array.isArray(card.revisionQuestions)&&card.revisionQuestions.every(validRevisionQuestion)&&
   new Set(card.revisionQuestions.map(q=>q.id)).size===card.revisionQuestions.length);
 const byId=new Map(active.map(card=>[card.id,card]));
 return dueRevisionCards(active,today).map(row=>({...row,kind:byId.get(row.id)!.kind,total:byId.get(row.id)!.revisionQuestions!.length}));
}

/** Read-only handoff, not an instruction to start or log a round. */
export function makeDueRecallSeed(cards:readonly ProjectCard[],id:string,owner:string,day:string,zone:string):DueRecallSeed|null{
 if(!owner||!zone||!dueRecallQueue(cards,day).some(row=>row.id===id))return null;
 const original=cards.find(card=>card.id===id);
 return original?{owner,day,zone,original}:null;
}
export function verifyDueRecallSeed(seed:DueRecallSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):ProjectCard|null{
 if(!seed||!seed.original||seed.owner!==owner||seed.day!==day||seed.zone!==zone)return null;
 const current=makeDueRecallSeed(cards,seed.original.id,owner,day,zone);
 return current&&JSON.stringify(current.original)===JSON.stringify(seed.original)?current.original:null;
}
