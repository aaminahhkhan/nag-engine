import type {HomeTaskItem} from '../home/taskOrdering';
import type {TaskContext} from '../rules/types';
import {validProjectDate} from './projects';
import {profileDayKey} from '../clock/profileDay';
import {makeSavedTaskRecordOpenSeed,agendaRecordReadStillMatches,type SavedTaskRecordOpenSeed,type ProjectTaskRecord} from './projectTaskLinks';

export type TaskReminderRecordSelection={seed:SavedTaskRecordOpenSeed;effort:number};

const normalClock=(value:unknown):string|null|undefined=>{
 if(value==null)return null;
 return typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d(?::00(?:\.0+)?)?$/.test(value)?value.slice(0,5):undefined;
};
const instant=(value:unknown):number|null|undefined=>{
 if(value==null)return null;
 const ms=typeof value==='string'?Date.parse(value):value instanceof Date?+value:NaN;
 return Number.isFinite(ms)?ms:undefined;
};

/** Build a transient exact record from the selected reminder and the same
 * full canonical Agenda occurrence. Neither name nor a projected routine
 * is a sufficient identity. The reminder plan never writes the record. */
export function selectTaskReminderRecord(selected:TaskContext,tasks:readonly HomeTaskItem[],owner:string,today:string,zone:string,now:Date):TaskReminderRecordSelection|null{
 if(!owner||!validProjectDate(today)||!zone||!Number.isFinite(+now)||profileDayKey(now,zone)!==today||!selected.occurrence_id||selected.status!=='pending')return null;
 const matches=tasks.filter(t=>t.id===selected.occurrence_id);
 if(matches.length!==1)return null;
 const t=matches[0],clock=normalClock(t.schedule_time),at=instant(t.scheduled_at);
 const last=new Date(Date.parse(today+'T00:00:00Z')+6*86400000).toISOString().slice(0,10);
 if(t.task_id!==selected.id||t.title!==selected.title||t.occurrence_date!==selected.occurrence_date||t.occurrence_date<today||t.occurrence_date>last||t.status!=='pending'||
    t.taskRevision!==selected.task_revision||t.occurrenceRevision!==selected.occurrence_revision||
    (t.kind!=='one_off'&&t.kind!=='routine')||clock===undefined||!clock||clock!==normalClock(selected.scheduled_time)||at===undefined||at!==instant(selected.scheduled_at)||
    (t.duration_min??null)!==(selected.duration_min??null)||typeof t.important!=='boolean'||t.important!==selected.important||
    !Number.isInteger(t.effort)||t.effort<1||t.effort>5||!(t.duration_min==null||Number.isInteger(t.duration_min)&&t.duration_min>=1&&t.duration_min<=1440))return null;
 const seed=makeSavedTaskRecordOpenSeed({id:t.id,task_id:t.task_id,day:t.occurrence_date,title:t.title,kind:t.kind,status:'pending',archived:false,important:t.important,minutes:t.duration_min??null,clock,at:at===null?null:new Date(at).toISOString(),corrected_status:null,carried_on:null},owner,today,zone);
 return seed?{seed,effort:t.effort}:null;
}

export function taskReminderRecordStillMatches(selection:TaskReminderRecordSelection,record:ProjectTaskRecord,owner:string):boolean{
 const {seed,effort}=selection,d=record.detail;
 return !!d&&agendaRecordReadStillMatches(seed,record,owner)&&seed.row.status==='pending'&&
  d.effort===effort&&d.important===seed.row.important&&d.minutes===seed.row.minutes&&d.clock===seed.row.clock&&
  instant(d.at)!==undefined&&instant(d.at)===instant(seed.row.at);
}
