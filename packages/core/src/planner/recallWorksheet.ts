import {validProjectDate,type ProjectCard,type RevisionQuestion} from './projects';
import {validRevisionQuestion,revisionLibraryCards,type RevisionLibraryFilter} from './revisionPlan';

export const MAX_WORKSHEET_QUESTIONS=40;
const MAX_WORKSHEET_CHARS=64_000;
export type RecallWorksheetView={chapterId:string|null;query:string;filter:RevisionLibraryFilter};
export type RecallWorksheet={filename:string;text:string;questionCount:number;answerKey:boolean};
export type RecallWorksheetSelection={original:ProjectCard;view:RecallWorksheetView;eligibleIds:readonly string[];owner:string;day:string;zone:string};

/** Scope is computed from the same library filter as the actual user's view,
 * not a second model or a different interpretation of chapter labels. */
export function recallWorksheetCandidates(card:ProjectCard,view:RecallWorksheetView,day:string):RevisionQuestion[]|null{
 const questions=card.revisionQuestions??[];
 if(card.archived||!card.id||!card.title.trim()||!validProjectDate(day)||!['all','due','scheduled'].includes(view.filter)||typeof view.query!=='string'||view.query.length>200||
    view.chapterId!==null&&!card.chapters?.some(c=>c.id===view.chapterId)||!questions.every(validRevisionQuestion)||new Set(questions.map(q=>q.id)).size!==questions.length||
    questions.some(q=>q.chapterId!==undefined&&!card.chapters?.some(c=>c.id===q.chapterId)))return null;
 return revisionLibraryCards(questions,day,view);
}
export function verifyRecallWorksheetSeed(seed:RecallWorksheetSelection,card:ProjectCard,owner:string,day:string,zone:string):boolean{
 if(!owner||!zone||seed.owner!==owner||seed.day!==day||seed.zone!==zone||seed.original.id!==card.id||JSON.stringify(seed.original)!==JSON.stringify(card))return false;
 const candidates=recallWorksheetCandidates(card,seed.view,day);
 return !!candidates&&candidates.length>0&&JSON.stringify(candidates.map(q=>q.id))===JSON.stringify(seed.eligibleIds);
}

/** A readable, deliberately non-restorable private document: exact authored
 * prompt/options, optional answer key. No internal IDs, scores, previous
 * attempts, deadlines, model-generated answers or inferred correctness. */
export function makeRecallWorksheet(seed:RecallWorksheetSelection,selected:readonly string[],includeKey:boolean):RecallWorksheet|null{
 const candidates=recallWorksheetCandidates(seed.original,seed.view,seed.day);
 if(!seed.owner||!seed.zone||!candidates||JSON.stringify(candidates.map(q=>q.id))!==JSON.stringify(seed.eligibleIds)||!selected.length||selected.length>MAX_WORKSHEET_QUESTIONS||new Set(selected).size!==selected.length||typeof includeKey!=='boolean')return null;
 const ids=new Set(selected),questions=candidates.filter(q=>ids.has(q.id));
 if(questions.length!==selected.length)return null;
 const lines=['LifeQuest — private practice sheet','Card: '+seed.original.title,'Selected authored questions: '+questions.length,'Reviewed date: '+seed.day,'','QUESTIONS',''];
 for(const [index,q] of questions.entries()){
  const chapter=q.chapterId?seed.original.chapters?.find(c=>c.id===q.chapterId):undefined;
  lines.push((index+1)+'. '+q.prompt);
  if(chapter)lines.push('   Topic: '+chapter.subject+' · '+chapter.title);
  if(q.choices)for(const [i,choice] of q.choices.entries())lines.push('   '+String.fromCharCode(65+i)+'. '+choice);
  else lines.push('   Answer: ________________________________________');
  lines.push('');
 }
 if(includeKey){
  lines.push('ANSWER KEY — original authored answers','');
  for(const [index,q] of questions.entries()){
   lines.push((index+1)+'. '+(q.choices?String.fromCharCode(65+q.correctChoice!)+'. ':'')+q.answer);
   if(q.explanation)lines.push('   Explanation: '+q.explanation);
   lines.push('');
  }
 }
 const text=lines.join('\n');
 if(text.length>MAX_WORKSHEET_CHARS)return null;
 return {filename:'lifequest-recall-'+seed.day+'.txt',text,questionCount:questions.length,answerKey:includeKey};
}
