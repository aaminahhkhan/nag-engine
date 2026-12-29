import {validProjectDate,type ProjectCard,type RevisionQuestion} from './projects';
import {dueRevisionCards,revisionDue,validRevisionQuestion,latestRevisionAttempts} from './revisionPlan';

export type DueRecallRow={id:string;title:string;kind:ProjectCard['kind'];deadline:string;due:number;total:number};
export type DueRecallSeed={owner:string;day:string;zone:string;original:ProjectCard};
export type RecallWeekDay={day:string;count:number;rows:DueRecallRow[]};
export type RecallWeekSeed={kind:'week';owner:string;day:string;zone:string;week:RecallWeekDay[]};
export type MissedRecallRow={id:string;title:string;kind:ProjectCard['kind'];deadline:string;missed:number;total:number};
export type MissedRecallSeed={kind:'missed';owner:string;day:string;zone:string;rows:MissedRecallRow[];originals:ProjectCard[]};
export type RecallNavigationSeed=DueRecallSeed|RecallWeekSeed|MissedRecallSeed;
export const isMissedRecallSeed=(seed:RecallNavigationSeed|undefined):seed is MissedRecallSeed=>!!seed&&'kind'in seed&&seed.kind==='missed';
export const isRecallWeekSeed=(seed:RecallNavigationSeed|undefined):seed is RecallWeekSeed=>!!seed&&'kind'in seed&&seed.kind==='week';

/** The existing due-date ordering is the source of truth. Refuse ambiguous
 * local IDs and malformed question sets rather than choosing a wrong card. */
export function eligibleRecallCards(cards:readonly ProjectCard[]):ProjectCard[]{
 const counts=new Map<string,number>();for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
 return cards.filter(card=>!card.archived&&!card.completed&&!!card.id&&counts.get(card.id)===1&&(card.kind==='exam'||card.kind==='project')&&
   Array.isArray(card.revisionQuestions)&&card.revisionQuestions.length>0&&card.revisionQuestions.every(validRevisionQuestion)&&
   new Set(card.revisionQuestions.map(q=>q.id)).size===card.revisionQuestions.length);
}
export function dueRecallQueue(cards:readonly ProjectCard[],today:string):DueRecallRow[]{
 if(!validProjectDate(today))return [];
 const active=eligibleRecallCards(cards);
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

/** The same exact subset powers both the forecast row and its practice route.
 * Today includes all overdue/unreviewed questions; a future date includes
 * only the stored date, never a guessed recurrence. */
export function recallQuestionsForDay(questions:readonly RevisionQuestion[],today:string,day:string):RevisionQuestion[]{
 if(!validProjectDate(today)||!validProjectDate(day)||day<today)return [];
 const distance=(Date.parse(day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
 if(distance>6)return [];
 return questions.filter(q=>day===today?revisionDue(q,today):q.schedule?.dueOn===day);
}

// Forecast only the next saved date of each question. Prior due and unreviewed
// questions count once today; tomorrow is not a speculative recurrence.
export function recallWeek(cards:readonly ProjectCard[],today:string):RecallWeekDay[]{
 if(!validProjectDate(today))return [];
 const active=eligibleRecallCards(cards),week:RecallWeekDay[]=[];
 for(let offset=0;offset<7;offset++){
  const date=new Date(today+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+offset);
  const day=date.toISOString().slice(0,10);if(!validProjectDate(day))break;
  const rows=offset===0?dueRecallQueue(active,today):active.map(card=>({
   id:card.id,title:card.title,kind:card.kind,deadline:card.dueDate,
   due:recallQuestionsForDay(card.revisionQuestions!,today,day).length,total:card.revisionQuestions!.length
  })).filter(row=>row.due>0).sort((a,b)=>(a.deadline||'9999').localeCompare(b.deadline||'9999')||b.due-a.due||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
  week.push({day,count:rows.reduce((n,row)=>n+row.due,0),rows});
 }
 return week;
}
export function makeRecallWeekSeed(cards:readonly ProjectCard[],owner:string,day:string,zone:string):RecallWeekSeed|null{
 if(!owner||!zone||!validProjectDate(day)||!eligibleRecallCards(cards).length)return null;
 return {kind:'week',owner,day,zone,week:recallWeek(cards,day)};
}
export function verifyRecallWeekSeed(seed:RecallWeekSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):boolean{
 if(!seed||seed.owner!==owner||seed.day!==day||seed.zone!==zone)return false;
 const current=makeRecallWeekSeed(cards,owner,day,zone);
 return !!current&&JSON.stringify(current.week)===JSON.stringify(seed.week);
}
export function verifyRecallNavigationSeed(seed:RecallNavigationSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):boolean{
 return isRecallWeekSeed(seed)?verifyRecallWeekSeed(seed,owner,day,zone,cards):isMissedRecallSeed(seed)?verifyMissedRecallSeed(seed,owner,day,zone,cards):!!verifyDueRecallSeed(seed,owner,day,zone,cards);
}


/** Current saved results, not mastery or a new due date. Keep unusable
 * histories out of the count and distinguish no evidence from no misses. */
export function missedRecallQueue(cards:readonly ProjectCard[],today:string):{rows:MissedRecallRow[];matched:number;unverified:number}{
 const rows:MissedRecallRow[]=[];let matched=0,unverified=0;
 if(!validProjectDate(today))return {rows,matched,unverified};
 const active=eligibleRecallCards(cards);
 unverified=cards.filter(c=>!c.archived&&!c.completed&&Array.isArray(c.revisionQuestions)&&c.revisionQuestions.length>0&&!active.includes(c)).length;
 for(const c of active){
  const review=latestRevisionAttempts(c.revisionQuestions!,c.progress,today);
  if(!review){unverified++;continue;}
  matched+=review.matched;
  if(review.missed.length)rows.push({id:c.id,title:c.title,kind:c.kind,deadline:c.dueDate,missed:review.missed.length,total:c.revisionQuestions!.length});
 }
 rows.sort((a,b)=>(a.deadline||'9999').localeCompare(b.deadline||'9999')||b.missed-a.missed||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
 return {rows,matched,unverified};
}
export function makeMissedRecallSeed(cards:readonly ProjectCard[],owner:string,day:string,zone:string):MissedRecallSeed|null{
 if(!owner||!zone||!validProjectDate(day))return null;
 const {rows}=missedRecallQueue(cards,day);
 return rows.length?{kind:'missed',owner,day,zone,rows,originals:rows.map(row=>cards.find(c=>c.id===row.id)!)}:null;
}
export function verifyMissedRecallSeed(seed:MissedRecallSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):boolean{
 if(!seed||seed.owner!==owner||seed.day!==day||seed.zone!==zone)return false;
 const current=makeMissedRecallSeed(cards,owner,day,zone);
 return !!current&&JSON.stringify(current)===JSON.stringify(seed);
}
