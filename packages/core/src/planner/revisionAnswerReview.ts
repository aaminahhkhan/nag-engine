import {sameRevisionQuestion,validRevisionAnswer,validRevisionQuestion,type RevisionAnswer} from './revisionPlan';
import type {RevisionQuestion} from './projects';

export type RevisionAnswerFilter='all'|'missed'|'successful';
export const REVISION_ANSWER_PAGE_SIZE=4;
const validAnswers=(answers:readonly RevisionAnswer[])=>answers.length>0&&answers.length<=500&&answers.every(validRevisionAnswer)&&new Set(answers.map(a=>a.question.id)).size===answers.length;

/** Review exact completed answer snapshots in their original round order.
 * Never rebuild answers from the current, possibly edited question library. */
export function revisionAnswerPage(answers:readonly RevisionAnswer[],filter:RevisionAnswerFilter,requestedPage:number){
 if(!validAnswers(answers))return null;
 const successful=answers.filter(a=>a.recalled).length,missed=answers.length-successful;
 const matches=answers.map((answer,index)=>({number:index+1,answer})).filter(({answer})=>filter==='all'||(filter==='successful'?answer.recalled:!answer.recalled));
 const pages=Math.max(1,Math.ceil(matches.length/REVISION_ANSWER_PAGE_SIZE)),page=Math.min(Math.max(0,Number.isInteger(requestedPage)?requestedPage:0),pages-1);
 return {successful,missed,total:answers.length,matched:matches.length,page,pages,
  first:matches.length?page*REVISION_ANSWER_PAGE_SIZE+1:0,last:Math.min((page+1)*REVISION_ANSWER_PAGE_SIZE,matches.length),
  rows:matches.slice(page*REVISION_ANSWER_PAGE_SIZE,(page+1)*REVISION_ANSWER_PAGE_SIZE)};
}

/** A saved miss can be retried from the current question only if all authored
 * fields still match. Its review schedule may legitimately have changed when
 * the previous result was logged. Changed or missing questions are not
 * silently substituted. Preserve the completed round's missed order. */
export function exactMissedRevisionRetry(answers:readonly RevisionAnswer[],questions:readonly RevisionQuestion[]){
 if(!validAnswers(answers)||new Set(questions.map(q=>q.id)).size!==questions.length)return null;
 const current=new Map(questions.map(q=>[q.id,q])),eligible:RevisionQuestion[]=[];
 let unavailable=0;
 for(const a of answers){
  if(a.recalled)continue;
  const question=current.get(a.question.id);
  if(!question||!validRevisionQuestion(question)||!sameRevisionQuestion({...question,schedule:undefined},{...a.question,schedule:undefined})){unavailable++;continue;}
  eligible.push(question);
 }
 return {eligible,unavailable};
}
