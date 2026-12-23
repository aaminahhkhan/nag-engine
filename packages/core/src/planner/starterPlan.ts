import {validateChatTaskBatch,type ChatTaskBatch,type ChatTaskBatchRow} from './chatTaskBatch';
import {normalizeRoutineDays} from './routineDays';
import {validProjectDate,validateProject,type ProjectCard,type ProjectInput} from './projects';

export type StarterDraft={task:string;taskDay:string;taskMinutes:string;routine:string;routineMinutes:string;
 routineDays:number[];goal:ProjectInput};
export type StarterReview={batch:ChatTaskBatch|null;goal:ProjectCard|null;tasksSaved:boolean;goalSaved:boolean};
export type StarterState={version:1;stage:'draft'|'review'|'pending'|'done'|'skipped';draft:StarterDraft;review?:StarterReview};
export const emptyStarter=(today:string):StarterState=>({
 version:1,stage:'draft',draft:{task:'',taskDay:today,taskMinutes:'',routine:'',routineMinutes:'',routineDays:[],
 goal:{title:'',kind:'exam',dueDate:'',nextStep:''}}
});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function estimate(s:string){return !s.trim()?null:/^\d{1,4}$/.test(s.trim())&&Number(s)>=1&&Number(s)<=1440?Number(s):undefined;}
export function previewStarter(draft:StarterDraft,today:string,ids:{batch:string;goal:string}):{review:StarterReview}|{error:string}{
 const rows:ChatTaskBatchRow[]=[];
 if(draft.task.trim()){
  if(!validProjectDate(draft.taskDay)||draft.taskDay<today||Date.parse(draft.taskDay)>Date.parse(today)+365*86400000)return {error:'Choose today or a date within the next year for your first task.'};
  const minutes=estimate(draft.taskMinutes);
  if(minutes===undefined)return {error:'Enter a task estimate from 1 to 1440 minutes, or leave it blank.'};
  rows.push({title:draft.task.trim(),kind:'one_off',day:draft.taskDay,durationMinutes:minutes,effort:2,important:false});
 }
 if(draft.routine.trim()){
  const days=normalizeRoutineDays(draft.routineDays),minutes=estimate(draft.routineMinutes);
  if(!days)return {error:'Choose at least one weekday for your routine.'};
  if(minutes===undefined)return {error:'Enter a routine estimate from 1 to 1440 minutes, or leave it blank.'};
  rows.push({title:draft.routine.trim(),kind:'routine',routineDays:days,day:today,durationMinutes:minutes,effort:2,important:false});
 }
 const batch=rows.length?{id:ids.batch,rows}:null;
 if(batch&&!validateChatTaskBatch(batch))return {error:'Keep task and routine names within 120 characters and check their details.'};
 let goal:ProjectCard|null=null;
 if(draft.goal.title.trim()){
  const check=validateProject(draft.goal);
  if('error' in check)return check;
  if(check.value.dueDate&&check.value.dueDate<today)return {error:'Choose a current or future goal date, or leave it unknown.'};
  if(!uuid.test(ids.goal))return {error:'Could not prepare this goal review.'};
  goal={...check.value,id:ids.goal,progress:[]};
 }
 if(!batch&&!goal)return {error:'Add at least one item, or skip this optional setup.'};
 return {review:{batch,goal,tasksSaved:!batch,goalSaved:!goal}};
}
export function decodeStarter(raw:string|null):StarterState|null{
 if(raw===null)return null;
 const s=JSON.parse(raw) as StarterState;
 if(!s||s.version!==1||!['draft','review','pending','done','skipped'].includes(s.stage)||!s.draft)throw new Error('Invalid first plan');
 const d=s.draft;
 if([d.task,d.taskDay,d.taskMinutes,d.routine,d.routineMinutes].some(v=>typeof v!=='string'||v.length>120)||
   !Array.isArray(d.routineDays)||d.routineDays.length>7||d.routineDays.some(n=>!Number.isInteger(n)||n<1||n>7)||
   !d.goal||!['exam','project'].includes(d.goal.kind)||
   [d.goal.title,d.goal.dueDate,d.goal.nextStep].some(v=>typeof v!=='string'||v.length>200))throw new Error('Invalid first plan draft');
 const r=s.review;
 if(['review','pending','done'].includes(s.stage)){
  if(!r||typeof r.tasksSaved!=='boolean'||typeof r.goalSaved!=='boolean'||(!r.batch&&!r.goal)||
    (r.batch!==null&&!validateChatTaskBatch(r.batch))||
    (r.goal!==null&&(!uuid.test(r.goal.id)||!Array.isArray(r.goal.progress)||r.goal.progress.length!==0||
       !['exam','project'].includes(r.goal.kind)||'error' in validateProject(r.goal)))||
    (!r.batch&&!r.tasksSaved)||(!r.goal&&!r.goalSaved)||
    (s.stage==='done'&&(!r.tasksSaved||!r.goalSaved)))throw new Error('Invalid first plan review');
 }
 return s;
}
export function starterReviewStale(review:StarterReview,today:string){
 return !review.tasksSaved&&!!review.batch?.rows.some(row=>row.kind==='routine'?row.day!==today:row.day<today);
}
