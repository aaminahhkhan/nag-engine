import {applyLearningChange,learningKindLabels,validLearningPath,type LearningStep} from './learningPath';
import {validProjectDate,type ProjectCard} from './projects';

export type LearningStatusRequest={step:string;project?:string;complete:boolean};
export type LearningStatusChoice={cardId:string;title:string;dueDate:string;step:LearningStep;path:LearningStep[];requires:string[]};
export type LearningStatusReview={owner:string;day:string;zone:string;request:LearningStatusRequest;choices:LearningStatusChoice[]};
const key=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
const bounded=(s:string)=>!!s&&s.length<=100&&!/[\r\n;|\u0000]/.test(s);

export function parseChatLearningStatus(text:string):LearningStatusRequest|'clarify'|null{
 const match=/^(mark (?:my )?learning step(?: as complete)?|i (?:finished|completed) (?:(?:my|the) )?learning step|undo (?:my )?learning step)\b(.*)$/i.exec(text.trim());
 if(!match)return null;
 if(!/^(?:\s*:\s*|\s+for\s+)/i.test(match[2]))return 'clarify';
 const parts=match[2].replace(/^(?:\s*:\s*|\s+for\s+)/i,'').split('|').map(x=>x.trim());
 if(parts.length>2||!parts.every(bounded))return 'clarify';
 return {step:parts[0],...(parts[1]?{project:parts[1]}:{}),complete:!/^undo/i.test(match[1])};
}

// The identity matcher is independent of the requested mutation.
export function learningStatusChoices(cards:readonly ProjectCard[],request:Pick<LearningStatusRequest,'step'|'project'>,day:string):LearningStatusChoice[]{
 if(!validProjectDate(day)||!bounded(request.step)||request.project!==undefined&&!bounded(request.project))return [];
 const choices:LearningStatusChoice[]=[];
 for(const card of cards){
  const path=card.learningPath;
  if(card.kind!=='project'||card.archived||card.completed||!path||!validLearningPath(path)||cards.filter(c=>c.id===card.id).length!==1||request.project&&key(card.title)!==key(request.project))continue;
  const step=path.find(s=>key(s.title)===key(request.step));
  if(!step)continue;
  // Keep even blocked matches visible, so an ambiguous command cannot silently
  // act on a different project merely because one path isn't ready.
  choices.push({cardId:card.id,title:card.title,dueDate:card.dueDate,step,path,requires:step.prerequisites.map(id=>path.find(s=>s.id===id)!.title)});
 }
 return choices.sort((a,b)=>a.title.localeCompare(b.title)||a.dueDate.localeCompare(b.dueDate)||a.cardId.localeCompare(b.cardId));
}

export function learningStatusBlocker(choice:LearningStatusChoice,request:LearningStatusRequest,day:string):string|null{
 if(!validLearningPath(choice.path)||choice.step.completedOn&&choice.step.completedOn>day)return 'The saved learning dates need review.';
 if(request.complete){
  if(choice.step.completedOn)return 'Already completed.';
  const pending=choice.step.prerequisites.filter(id=>!choice.path.some(s=>s.id===id&&s.completedOn&&s.completedOn<=day));
  if(pending.length)return 'Finish '+pending.map(id=>choice.path.find(s=>s.id===id)!.title).join(', ')+' first.';
 }else{
  if(!choice.step.completedOn)return 'Not completed yet.';
  const dependents=choice.path.filter(s=>s.completedOn&&s.prerequisites.includes(choice.step.id));
  if(dependents.length)return 'Undo '+dependents.map(s=>s.title).join(', ')+' first.';
 }
 return null;
}
export function makeLearningStatusReview(cards:readonly ProjectCard[],request:LearningStatusRequest,owner:string,day:string,zone:string):LearningStatusReview|null{
 const choices=learningStatusChoices(cards,request,day);
 return owner&&zone&&choices.length>0&&choices.length<=8?{owner,day,zone,request,choices}:null;
}
export function verifyLearningStatusReview(review:LearningStatusReview,cards:readonly ProjectCard[],owner:string,day:string,zone:string):boolean{
 if(review.owner!==owner||review.day!==day||review.zone!==zone)return false;
 const current=makeLearningStatusReview(cards,review.request,owner,day,zone);
 return !!current&&JSON.stringify(current)===JSON.stringify(review);
}
export function applyLearningStatusReview(review:LearningStatusReview,choice:LearningStatusChoice,cards:ProjectCard[],owner:string,day:string,zone:string):{cards:ProjectCard[];complete:boolean}|{error:string}{
 if(!verifyLearningStatusReview(review,cards,owner,day,zone)||!review.choices.some(c=>JSON.stringify(c)===JSON.stringify(choice)))return {error:'The learning path or calendar changed. Ask again before confirming.'};
 const blocker=learningStatusBlocker(choice,review.request,day);
 if(blocker)return {error:blocker};
 const card=cards.find(c=>c.id===choice.cardId)!;
 const result=applyLearningChange(card,{kind:review.request.complete?'complete':'undo',expected:choice.step},day);
 if('error'in result)return result;
 return {cards:cards.map(c=>c.id===card.id?result.card:c),complete:review.request.complete};
}
export function learningStatusLabel(choice:LearningStatusChoice){
 return learningKindLabels[choice.step.kind]+' · '+(choice.step.minutes===null?'No estimate':choice.step.minutes+' min estimate');
}
