import {parseChatCardProgress,chatCardDeadlineMatches,type ChatCardProgressRequest} from './chatExamDeadline';
import {applyProjectProgressChange,validProjectProgressNote,isManualProjectNote} from './projectProgress';
import {validProjectDate,type ProjectCard} from './projects';

export type ProgressBatchIntent={kind:'draft';requests:ChatCardProgressRequest[]}|{kind:'clarify'};
export type ProgressBatchRow={original:ProjectCard;id:string;note:string;selected:boolean};
export type ProgressBatchReview={owner:string;day:string;zone:string;rows:ProgressBatchRow[]};
/** A specifically requested list is distinct from a single free-text note,
 * whose semicolon and newline remain part of its original text. */
export function parseChatProgressBatch(message:string):ProgressBatchIntent|null{
 const text=message.trim(),prefix=/^(?:please )?(?:log|record|add) (?:several )?progress(?: notes)?\s*:\s*/i.exec(text);
 if(!prefix)return null;
 const clauses=text.slice(prefix[0].length).split(/;|\r?\n/).map(s=>s.trim());
 if(text.length>2400||clauses.length<2||clauses.length>8||clauses.some(x=>!x))return {kind:'clarify'};
 const requests:ChatCardProgressRequest[]=[];
 for(const clause of clauses){
  const parsed=parseChatCardProgress('Log progress for '+clause);
  if(parsed?.kind!=='review')return {kind:'clarify'};
  requests.push(parsed.request);
 }
 return {kind:'draft',requests};
}
/** All targets must resolve uniquely to separate active cards; never
 * silently create cards, select one of duplicate names or drop a clause. */
export function makeProgressBatchReview(requests:readonly ChatCardProgressRequest[],owner:string,day:string,zone:string,cards:readonly ProjectCard[],newId:()=>string):{review:ProgressBatchReview}|{error:string}{
 if(!owner||!zone||!validProjectDate(day)||requests.length<2||requests.length>8)return {error:'Choose two to eight saved cards.'};
 const rows:ProgressBatchRow[]=[];
 for(const request of requests){
  const matches=chatCardDeadlineMatches(cards,request).filter(card=>!card.archived);
  if(matches.length!==1)return {error:'I couldn’t match “'+request.title+'” to exactly one active '+request.cardKind+'. Check its name in Cards.'};
  const original=matches[0];
  if(rows.some(row=>row.original.id===original.id))return {error:'Use one note per card in this review. Combine notes for “'+original.title+'”.'};
  if(!validProjectProgressNote(request.progressNote))return {error:'Enter a note of up to 400 characters for each card.'};
  const id=newId();
  if(!id||rows.some(row=>row.id===id))return {error:'Could not create unique review IDs. Ask again.'};
  rows.push({original,id,note:request.progressNote,selected:true});
 }
 return {review:{owner,day,zone,rows}};
}
/** One local transaction over exactly the selected saved snapshots. The
 * unchanged fields (study, recall, focus, completion and other cards) never
 * get rewritten from the authored notes. */
export function applyProgressBatchReview(review:ProgressBatchReview,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):{cards:ProjectCard[];count:number}|{error:string}{
 if(!owner||!zone||review.owner!==owner||review.day!==day||review.zone!==zone||!validProjectDate(day)||review.rows.length<2||review.rows.length>8)return {error:'Your account or calendar changed. Open a fresh review.'};
 if(new Set(cards.map(card=>card.id)).size!==cards.length||new Set(review.rows.map(row=>row.original.id)).size!==review.rows.length||new Set(review.rows.map(row=>row.id)).size!==review.rows.length)return {error:'Could not verify distinct saved cards. Open a fresh review.'};
 const selected=review.rows.filter(row=>row.selected);
 if(!selected.length)return {error:'Choose at least one note.'};
 const next=new Map<string,ProjectCard>();
 for(const row of selected){
  const card=cards.find(item=>item.id===row.original.id);
  if(!card||card.completed||card.archived||JSON.stringify(card)!==JSON.stringify(row.original))return {error:'“'+row.original.title+'” changed. Close this review and check Cards.'};
  const result=applyProjectProgressChange(card,{kind:'add',id:row.id,day,recordedOn:day,note:row.note});
  if('error'in result)return {error:'“'+card.title+'”: '+result.error};
  if(result.card===card)return {error:'“'+card.title+'”: This note was already recorded.'};
  next.set(card.id,result.card);
 }
 return {cards:cards.map(card=>next.get(card.id)??card),count:selected.length};
}

export type CardNotesWindow='today'|'yesterday'|'week'|'week_to_date';
export function parseCardNotesRecap(message:string):CardNotesWindow|null{
 const text=message.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const match=/^(?:show(?: me)?|what did i (?:log|record)|what progress did i (?:log|record)) (?:my )?(?:card progress|card notes|progress notes on my cards|on my cards) (?:for )?(today|yesterday|this week|in the last 7 days|in the past seven days)$/i.exec(text);
 if(!match)return null;
 const value=match[1].toLowerCase();return value==='today'?'today':value==='yesterday'?'yesterday':value==='this week'?'week_to_date':'week';
}
export function cardNotesRange(today:string,window:CardNotesWindow|'month'):{start:string;end:string}|null{
 if(!validProjectDate(today))return null;
 const date=(offset:number)=>{const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);};
 const mondayOffset=-((new Date(today+'T00:00:00Z').getUTCDay()+6)%7);
 const start=date(window==='month'?-29:window==='week'?-6:window==='week_to_date'?mondayOffset:window==='yesterday'?-1:0),end=window==='yesterday'?start:today;
 return validProjectDate(start)&&validProjectDate(end)?{start,end}:null;
}
/** Only owner-authored card notes. Recorded focus/recall and task completion
 * are separate measures, never inferred from prose in this recap. */
export function recapCardNotes(cards:readonly ProjectCard[],today:string,window:CardNotesWindow,basis:'dated'|'recorded'='dated'){
 if(!validProjectDate(today))return null;
 const range=cardNotesRange(today,window);if(!range)return null;
 const {start,end}=range;
 if(new Set(cards.map(card=>card.id)).size!==cards.length)return null;
 let count=0,backfilled=0;
 const notes:{title:string;kind:ProjectCard['kind'];day:string;recordedOn?:string;note:string;archived:boolean}[]=[];
 for(const card of cards)for(const entry of card.progress){
  if(!isManualProjectNote(entry))continue;
  const day=basis==='recorded'?(entry.recordedOn??entry.date):entry.date;
  if(day<start||day>end)continue;
  count++;if(entry.recordedOn)backfilled++;
  // Keep at most four entries while counting all exact matches; equal days
  // preserve original card/record order instead of inventing clock times.
  const next={title:card.title,kind:card.kind,day:entry.date,note:entry.note,archived:!!card.archived,...(entry.recordedOn?{recordedOn:entry.recordedOn}:{})};
  const at=notes.findIndex(row=>day>(basis==='recorded'?(row.recordedOn??row.day):row.day));
  if(at>=0)notes.splice(at,0,next);else if(notes.length<4)notes.push(next);
  if(notes.length>4)notes.pop();
 }
 return {count,notes,start,end,backfilled};
}
