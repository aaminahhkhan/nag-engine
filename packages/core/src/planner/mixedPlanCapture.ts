import {parseDatedChatTaskList,type ChatTaskBatchRow} from './chatTaskBatch';
import {captureCardBatch,type CardBatchRow} from './workloadCapture';
import {validProjectDate} from './projects';

export type MixedPlanCapture={kind:'draft';tasks:ChatTaskBatchRow[];cards:CardBatchRow[]}|{kind:'clarify'};
const taskStart=/^(?:please )?(?:add(?: a)? task\s*[:–-]\s*|i need to |i have to )(.+)$/i;
const cardStart=/^(?:(?:my |i have ).*\b(?:exam|exams|final|finals|project)\b|(?:please )?(?:add|create) (?:a )?(?:project|goal)\s*[:–-])/i;
/** Separate only independently recognizable authored clauses. Do not
 * silently save a subset, infer an appointment, or promote a task to a card. */
export function captureMixedPlan(input:string,today:string):MixedPlanCapture|null{
 const text=input.trim(),prefix=/^(?:please )?(?:add to my plans|add mixed plans|plan these)\s*:\s*/i.exec(text);
 // Ordinary sentences and independently authored first-person clauses
 // can form the same review. Preserve bare "and" inside task or card names;
 // never use punctuation splitting on the explicit typed-list grammar.
 const clauses=(prefix?text.slice(prefix[0].length).split(/;|\r?\n/):
  text.split(/;|\r?\n|[.!]\s+(?=[A-Z])|(?:,?\s+and\s+)(?=(?:i (?:need to |have to |have )|my ))/i))
  .map(x=>x.trim());
 if(!prefix&&!(clauses.some(x=>taskStart.test(x))&&clauses.some(x=>cardStart.test(x))))return null;
 if(!validProjectDate(today)||text.length>2400||clauses.length<2||clauses.length>8||clauses.some(x=>!x||(!prefix&&x.includes('?'))))return {kind:'clarify'};
 const tasks:ChatTaskBatchRow[]=[],cards:CardBatchRow[]=[];
 for(const clause of clauses){
  const task=prefix?/^task\s*:\s*(.+)$/i.exec(clause):taskStart.exec(clause);
  if(task){
   const parsed=parseDatedChatTaskList('Add tasks: '+task[1],today,1);
   if(!parsed||parsed.rows.length!==1)return {kind:'clarify'};
   tasks.push(parsed.rows[0]);continue;
  }
  if(prefix&&!/^(?:exam|project|goal)\s*:/i.test(clause)||!prefix&&!cardStart.test(clause))return {kind:'clarify'};
  const parsed=captureCardBatch(prefix?'Add cards: '+clause:clause,today,1);
  if(parsed?.kind!=='draft'||parsed.rows.length!==1)return {kind:'clarify'};
  cards.push(parsed.rows[0]);
 }
 return tasks.length&&cards.length&&cards.length<=6?{kind:'draft',tasks,cards}:{kind:'clarify'};
}
