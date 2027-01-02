import {containsUnresolvedChatSchedule,splitChatDuration} from './chatTimeWords';
import {applyLearningChange,learningKindLabels,parseLearningStep,type LearningKind,type LearningStep} from './learningPath';
import {validProjectDate,type ProjectCard} from './projects';

export type LearningRoadmapRow={kind:LearningKind;title:string;minutes:number|null;targetDate?:string};
export type LearningRoadmapSelection=LearningRoadmapRow&{id:string};
export type LearningRoadmapReview={original:ProjectCard;rows:LearningRoadmapSelection[];chain:boolean;owner:string;day:string;zone:string};
const titleKey=(title:string)=>title.trim().replace(/\s+/g,' ').toLowerCase();

/** Explicit types and exact durations, no inferred work or time. A list is a
 * draft, not an instruction to mark progress, schedule a task or start a timer. */
export function parseLearningRoadmap(text:string):{rows:LearningRoadmapRow[]}|{error:string}{
  if(text.length>2000)return {error:'Keep the roadmap under 2,000 characters.'};
  const parts=text.trim().split(/[;\n]+/).map(part=>part.trim()).filter(Boolean);
  if(parts.length<2||parts.length>8)return {error:'Write two to eight steps, one per line or separated by semicolons.'};
  const rows:LearningRoadmapRow[]=[],names=new Set<string>();
  for(const part of parts){
    const match=/^(skill|lesson|practice|review|milestone)\s*:\s*(.+)$/i.exec(part);
    if(!match)return {error:'Start each step with Skill:, Lesson:, Practice:, Review: or Milestone:.'};
    const kind=match[1].toLowerCase() as LearningKind;
    if(!Object.prototype.hasOwnProperty.call(learningKindLabels,kind))return {error:'Choose a known learning step type.'};
    const pieces=match[2].split(/\s*\|\s*/);
    if(pieces.length>2)return {error:'Use one optional target: YYYY-MM-DD per step.'};
    const target=pieces.length===2?/^target:\s*(\d{4}-\d{2}-\d{2})$/i.exec(pieces[1].trim()):null;
    if(pieces.length===2&&(!target||!validProjectDate(target[1])))return {error:'Use | target: YYYY-MM-DD with a valid date.'};
    const parsed=splitChatDuration(pieces[0]);
    const title=parsed.body.trim();
    if(parsed.invalid||parsed.minutes!==null&&parsed.minutes>240||containsUnresolvedChatSchedule(title)||/\bfor\s+\d+$/i.test(title))
      return {error:'Use an exact estimate of 1–240 minutes, or leave it out. Choose schedules separately.'};
    if(!title||title.length>100||names.has(titleKey(title)))return {error:'Give each step a distinct name of up to 100 characters.'};
    names.add(titleKey(title));rows.push({kind,title,minutes:parsed.minutes,...(target?{targetDate:target[1]}:{})});
  }
  return {rows};
}

export type LearningRoadmapRowEdit={kind:LearningKind;title:string;minutes:string;targetDate:string};

/** Reconstruct editable source after a reviewed row changes. The exact
 * authored fields survive going back to text; selection remains UI state. */
export function formatLearningRoadmap(rows:readonly LearningRoadmapRow[]):string{
 return rows.map(row=>learningKindLabels[row.kind]+': '+row.title+(row.minutes===null?'':' for '+row.minutes+' min')+(row.targetDate?' | target: '+row.targetDate:'')).join('\n');
}

/** Edit the draft only. Retain identity/order and all other reviewed rows.
 * The resulting text must round-trip through the same original parser. */
export function reviseLearningRoadmapRow(card:ProjectCard,rows:readonly LearningRoadmapSelection[],id:string,edit:LearningRoadmapRowEdit):{rows:LearningRoadmapSelection[];text:string}|{error:string}{
 if(rows.filter(row=>row.id===id).length!==1||new Set(rows.map(row=>row.id)).size!==rows.length)return {error:'This reviewed step changed. Open a fresh review.'};
 const parsed=parseLearningStep({id,kind:edit.kind,title:edit.title,minutes:edit.minutes,targetDate:edit.targetDate,prerequisites:[]});
 if('error'in parsed)return parsed;
 const {title,kind,minutes,targetDate}=parsed.step;
 if(/[;|\r\n]/.test(title)||containsUnresolvedChatSchedule(title)||/\bfor\s+\d+$/i.test(title))return {error:'Use a step name only. Put estimates and target dates in their own fields.'};
 if(rows.some(row=>row.id!==id&&titleKey(row.title)===titleKey(title)))return {error:'Give each step a distinct name.'};
 if(card.learningPath?.some(row=>titleKey(row.title)===titleKey(title)))return {error:'That learning step name already exists in this path.'};
 if(targetDate&&validProjectDate(card.dueDate)&&targetDate>card.dueDate)return {error:'The target is after this project’s saved deadline. Choose an earlier target or review the project deadline first.'};
 const next=rows.map(row=>row.id===id?{id,kind,title,minutes,...(targetDate?{targetDate}:{})}:row);
 const text=formatLearningRoadmap(next),roundTrip=parseLearningRoadmap(text);
 if('error'in roundTrip||roundTrip.rows.length!==next.length||roundTrip.rows.some((row,i)=>row.title!==next[i].title||row.kind!==next[i].kind||row.minutes!==next[i].minutes||row.targetDate!==next[i].targetDate))return {error:'These edited steps could not be represented in the roadmap text. Check the step name and fields.'};
 return {rows:next,text};
}

/** Compile the selected rows in order. The only added prerequisites are the
 * explicitly selected chain; skipped rows and existing steps are not changed.
 * Return one candidate card or an error, never a partial append. */
export function applyLearningRoadmap(card:ProjectCard,rows:readonly LearningRoadmapSelection[],chain:boolean,today:string):{card:ProjectCard;steps:LearningStep[]}|{error:string}{
  if(!Array.isArray(rows)||rows.length<1||rows.length>8||typeof chain!=='boolean')return {error:'Choose one to eight reviewed learning steps.'};
  const ids=new Set<string>();
  const steps:LearningStep[]=[];
  let next=card;
  for(const row of rows){
    if(!row||typeof row.id!=='string'||ids.has(row.id)||typeof row.title!=='string'||row.minutes!==null&&!Number.isInteger(row.minutes))return {error:'The reviewed learning rows changed. Open a new review.'};
    ids.add(row.id);
    const parsed=parseLearningStep({id:row.id,kind:row.kind,title:row.title,minutes:row.minutes===null?'':String(row.minutes),
      prerequisites:chain&&steps.length?[steps[steps.length-1].id]:[],targetDate:row.targetDate});
    if('error'in parsed)return parsed;
    const change=applyLearningChange(next,{kind:'save',expected:null,step:parsed.step},today);
    if('error'in change)return change;
    next=change.card;steps.push(parsed.step);
  }
  return {card:next,steps};
}
