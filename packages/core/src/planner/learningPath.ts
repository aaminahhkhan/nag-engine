import {validProjectDate,type ProjectCard} from './projects';
export const learningKindLabels={skill:'Skill',lesson:'Lesson',practice:'Practice',review:'Review',milestone:'Milestone'} as const;
export type LearningKind=keyof typeof learningKindLabels;
export type LearningStep={id:string;kind:LearningKind;title:string;minutes:number|null;prerequisites:string[];completedOn?:string};
export type LearningStepInput={id:string;kind:LearningKind;title:string;minutes:string;prerequisites:string[]};
export type LearningChange={kind:'save';expected:LearningStep|null;step:LearningStep}|{kind:'remove'|'complete'|'undo';expected:LearningStep};
const MAX_STEPS=150,MAX_DEPS=20;
const validKind=(value:unknown):value is LearningKind=>typeof value==='string'&&Object.prototype.hasOwnProperty.call(learningKindLabels,value);
function validId(id:unknown):id is string{return typeof id==='string'&&id.length>0&&id.length<=100&&/^[a-zA-Z0-9:_-]+$/.test(id);}
export function parseLearningStep(input:LearningStepInput):{step:LearningStep}|{error:string}{
 const title=input.title.trim(),raw=input.minutes.trim(),minutes=raw?Number(raw):null;
 if(!validId(input.id)||!validKind(input.kind)||!title||title.length>100)return {error:'Choose the step type and a name up to 100 characters.'};
 if(minutes!==null&&(!/^\d+$/.test(raw)||!Number.isInteger(minutes)||minutes<1||minutes>240))return {error:'Enter 1–240 minutes or leave the estimate blank.'};
 if(!Array.isArray(input.prerequisites)||input.prerequisites.length>MAX_DEPS||!input.prerequisites.every(validId)||new Set(input.prerequisites).size!==input.prerequisites.length||input.prerequisites.includes(input.id))
  return {error:'Choose distinct prerequisites other than this step.'};
 return {step:{id:input.id,kind:input.kind,title,minutes,prerequisites:[...input.prerequisites]}};
}
export function validLearningStep(value:unknown):value is LearningStep{
 const s=value as LearningStep;
 return !!s&&validId(s.id)&&validKind(s.kind)&&typeof s.title==='string'&&s.title.trim()===s.title&&s.title.length>0&&s.title.length<=100&&
   (s.minutes===null||Number.isInteger(s.minutes)&&s.minutes>=1&&s.minutes<=240)&&Array.isArray(s.prerequisites)&&s.prerequisites.length<=MAX_DEPS&&
   s.prerequisites.every(validId)&&new Set(s.prerequisites).size===s.prerequisites.length&&!s.prerequisites.includes(s.id)&&
   (s.completedOn===undefined||typeof s.completedOn==='string'&&validProjectDate(s.completedOn));
}
const identity=(s:Pick<LearningStep,'title'>)=>s.title.trim().replace(/\s+/g,' ').toLowerCase();
/** A valid path is a bounded DAG; every completed step has complete prerequisites. */
export function validLearningPath(value:unknown):value is LearningStep[]{
 if(!Array.isArray(value)||value.length>MAX_STEPS||!value.every(validLearningStep)||new Set(value.map(s=>s.id)).size!==value.length||
   new Set(value.map(identity)).size!==value.length)return false;
 const byId=new Map(value.map(s=>[s.id,s])),done=new Set<string>(),visiting=new Set<string>();
 function visit(id:string):boolean{
  if(done.has(id))return true;if(visiting.has(id))return false;
  const step=byId.get(id);if(!step)return false;visiting.add(id);
  for(const dependency of step.prerequisites){
   const required=byId.get(dependency);
   if(!required||step.completedOn&&(!required.completedOn||required.completedOn>step.completedOn)||!visit(dependency))return false;
  }
  visiting.delete(id);done.add(id);return true;
 }
 return value.every(step=>visit(step.id));
}
export function learningPathSummary(path:readonly LearningStep[]){
 const byId=new Map(path.map(s=>[s.id,s]));
 const complete=path.filter(s=>!!s.completedOn),ready=path.filter(s=>!s.completedOn&&s.prerequisites.every(id=>!!byId.get(id)?.completedOn));
 const blocked=path.filter(s=>!s.completedOn&&!ready.includes(s));
 return {complete,ready,blocked,total:path.length};
}
export function applyLearningChange(card:ProjectCard,change:LearningChange,today:string):{card:ProjectCard}|{error:string}{
 if(card.kind!=='project'||card.completed)return {error:'Reopen this project before changing its learning path.'};
 if(!validProjectDate(today))return {error:'The profile date needs review.'};
 const path=card.learningPath??[];
 if(!validLearningPath(path))return {error:'The saved learning path could not be verified.'};
 const id=change.expected?.id??(change.kind==='save'?change.step.id:'');
 const current=path.find(s=>s.id===id);
 if(change.expected?JSON.stringify(current)!==JSON.stringify(change.expected):!!current)return {error:'That learning step changed. Open its current review before saving.'};
 let next:LearningStep[];
 if(change.kind==='save'){
  if(change.step.id!==id||!validLearningStep(change.step)||change.step.completedOn||current?.completedOn)return {error:'A completed learning step cannot be rewritten.'};
  if(path.some(s=>s.id!==id&&identity(s)===identity(change.step)))return {error:'That learning step name already exists in this path.'};
  next=current?path.map(s=>s.id===id?change.step:s):[...path,change.step];
 }else{
  if(!current)return {error:'This step no longer exists.'};
  if(change.kind==='remove'){
   if(current.completedOn||path.some(s=>s.prerequisites.includes(id)))return {error:'Keep completed steps or steps required by other learning steps.'};
   next=path.filter(s=>s.id!==id);
  }else if(change.kind==='complete'){
   if(current.completedOn||!current.prerequisites.every(dep=>path.some(s=>s.id===dep&&!!s.completedOn&&s.completedOn<=today)))
    return {error:'Finish the required steps before checking this one off.'};
   next=path.map(s=>s.id===id?{...s,completedOn:today}:s);
  }else{
   if(!current.completedOn||path.some(s=>s.completedOn&&s.prerequisites.includes(id)))return {error:'Undo dependent completed steps first so the learning history stays consistent.'};
   next=path.map(s=>{if(s.id!==id)return s;const{completedOn:_,...rest}=s;return rest;});
  }
 }
 if(!validLearningPath(next))return {error:'That change would create a circular prerequisite, missing step or invalid learning history.'};
 return {card:{...card,learningPath:next}};
}
export function learningChatIntent(message:string):'next'|'progress'|'draft'|null{
 const text=message.trim().replace(/[?.!]$/,'').toLowerCase();
 if(/^(what should i learn next|what is next in my learning path|what's next in my learning path|what is my next learning step|what's my next learning step)$/.test(text))return 'next';
 if(/^(?:please )?(?:draft (?:my )?next learning (?:task|step)|plan (?:my )?next learning step|add (?:my )?next learning step to (?:my )?agenda)$/.test(text))return 'draft';
 if(/^(show my learning progress|how is my learning going|how's my learning going)$/.test(text))return 'progress';
 return null;
}
export function learningForChat(cards:readonly ProjectCard[]){
 return cards.filter(c=>c.kind==='project'&&!c.completed&&c.learningPath?.length&&validLearningPath(c.learningPath))
   .sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999')||a.title.localeCompare(b.title)||a.id.localeCompare(b.id))
   .map(card=>({card,...learningPathSummary(card.learningPath!)}));
}

/** One suggested ready step in the same order as the read-only learning recap.
 * A task is an independent, reviewed Agenda record, not a learning completion. */
export function nextLearningTaskDraft(cards:readonly ProjectCard[],today:string,tasks:readonly {title:string;occurrence_date:string}[]){
 if(!validProjectDate(today))return null;
 const counts=new Map<string,number>();
 for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
 for(const course of learningForChat(cards)){
  if(counts.get(course.card.id)!==1)continue;
  const path=course.card.learningPath!;
  const step=course.ready.find(s=>s.prerequisites.every(id=>path.some(p=>p.id===id&&!!p.completedOn&&p.completedOn<=today)));
  if(!step)continue;
  const duplicate=tasks.some(task=>task.occurrence_date===today&&identity(task)===identity(step));
  return {card:course.card,step,duplicate};
 }
 return null;
}
