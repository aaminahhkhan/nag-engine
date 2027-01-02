import {validProjectDate,validateProject,checkProjectEdit,type ProjectCard,type ProjectInput} from './projects';
import {validLearningPath,learningKindLabels,type LearningStep} from './learningPath';

export type RoadmapDeadlineChoice={kind:'keep'}|{kind:'move';day:string};
export type RoadmapDeadlineRow={step:LearningStep;kindLabel:string;alreadyBeyond:boolean};
/** Open personal goals, not scheduled work. A newly added/earlier deadline
 * may leave actual dated targets beyond it. This review includes already
 * displaced open targets too if the deadline is tightened again. */
export function roadmapDeadlineRows(card:ProjectCard|undefined,deadline:string,today:string):RoadmapDeadlineRow[]|null{
 if(!card||card.kind!=='project'||card.completed||card.archived||!validProjectDate(deadline)||card.dueDate===deadline)return [];
 if(!validProjectDate(today)||(card.dueDate&&!validProjectDate(card.dueDate)))return null;
 if(card.dueDate&&deadline>=card.dueDate)return [];
 const path=card.learningPath??[];
 if(!validLearningPath(path)||path.some(s=>s.completedOn&&s.completedOn>today))return null;
 return path.filter(s=>!s.completedOn&&s.targetDate&&s.targetDate>deadline).map(step=>({
  step,kindLabel:learningKindLabels[step.kind],alreadyBeyond:!!card.dueDate&&step.targetDate!>card.dueDate
 })).sort((a,b)=>a.step.targetDate!.localeCompare(b.step.targetDate!)||a.step.title.localeCompare(b.step.title)||a.step.id.localeCompare(b.step.id));
}

/** Pure atomic candidate for the existing owner-scoped card writer. Every
 * affected target must have an explicit keep or a feasible moved date.
 * Never silently change a target, invent an appointment or rewrite history.
 * Preserve legacy conflicts on unchanged edges; reject any moved edge that
 * would put an incomplete dated prerequisite after its dependent target. */
export function reviewRoadmapDeadline(card:ProjectCard,input:ProjectInput,choices:Readonly<Record<string,RoadmapDeadlineChoice>>,today:string):{card:ProjectCard;moved:number;kept:number}|{error:string}{
 const form=validateProject(input);if('error'in form)return form;
 if(card.kind!=='project'||input.kind!=='project'||card.completed||card.archived||input.dueDate!==form.value.dueDate)return {error:'Review an active project and an exact saved deadline.'};
 const rows=roadmapDeadlineRows(card,input.dueDate,today);
 if(!rows?.length)return {error:'The saved roadmap or deadline changed. Open a fresh project review.'};
 const ids=new Set(rows.map(r=>r.step.id));
 if(Object.keys(choices).length!==rows.length||Object.keys(choices).some(id=>!ids.has(id)))return {error:'Choose keep or move for every affected target.'};
 const moved=new Map<string,string>();
 for(const {step} of rows){
  const choice=Object.hasOwn(choices,step.id)?choices[step.id]:undefined;
  if(!choice||choice.kind!=='keep'&&choice.kind!=='move')return {error:'Choose keep or move for every affected target.'};
  if(choice.kind==='move'){
   if(!validProjectDate(choice.day)||choice.day<today||choice.day>input.dueDate)return {error:'Choose a real moved target date from today through the new deadline, or keep its original date.'};
   moved.set(step.id,choice.day);
  }
 }
 const path=(card.learningPath??[]).map(s=>moved.has(s.id)?{...s,targetDate:moved.get(s.id)!}:s);
 const byId=new Map(path.map(s=>[s.id,s]));
 for(const step of path)if(!step.completedOn&&step.targetDate)for(const id of step.prerequisites){
  const prior=byId.get(id);
  if(prior&&!prior.completedOn&&prior.targetDate&&(moved.has(step.id)||moved.has(prior.id))&&prior.targetDate>step.targetDate)
   return {error:'A dated prerequisite must be on or before its dependent target. Review the selected dates.'};
 }
 if(!validLearningPath(path))return {error:'The reviewed learning path could not be verified.'};
 const blocker=checkProjectEdit(card,input);if(blocker)return {error:blocker};
 return {card:{...card,...input,learningPath:path},moved:moved.size,kept:rows.length-moved.size};
}
