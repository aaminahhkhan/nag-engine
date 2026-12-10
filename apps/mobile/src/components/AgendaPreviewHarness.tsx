import {useState} from 'react';
import {activeStudyBlocks,checkAgendaSuggestion,type AgendaSuggestion,type HomeTaskItem,type ProjectCard} from '@foundation/core';
import AgendaScreen from './AgendaScreen';
import TaskMoveForm from './TaskMoveForm';
import PhoneFrame from './PhoneFrame';
import {useProjectCards} from '../lib/useProjectCards';

const today='2026-12-10';
const now=new Date(today+'T16:00:00+05:00');
const task=(id:string,title:string,minutes:number|null,localTime?:string):HomeTaskItem=>({
  id,task_id:id,title,effort:1,kind:'one_off',important:id==='test',
  duration_min:minutes,scheduled_at:localTime?new Date(today+'T'+localTime+':00+05:00').toISOString():null,
  schedule_time:localTime,occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,
});
const tasks=[
  task('test','Draft the Grade 10 test',20),
  task('class','Tuition class',70,'16:45'),
  task('call','School call',10,'17:10'),
  task('notes','Finish second-year notes',65),
  task('family','Family visit',null,'18:30'),
];
const cards:ProjectCard[]=[{
  id:'fixture-exam',title:'NCST sample exam',kind:'exam',dueDate:'2027-01-29',nextStep:'',progress:[],
  studyPlan:{targetMinutes:30,sessions:[{id:'fixture-study',day:today,minutes:30,topic:'Arrays',
    complete:false,onAgenda:true,reminderTime:'16:46'}]},
}];
const noop=()=>{};
/** Exact Agenda screen, using fictional data only. Selected by the offline build guard in App. */
export default function AgendaPreviewHarness() {
  const projects=useProjectCards('offline-agenda-fixture');
  const [rows,setRows]=useState(tasks);
  const [draft,setDraft]=useState<{slot:AgendaSuggestion;reply:(notice:string|null)=>void}|null>(null);
  return <PhoneFrame><AgendaScreen timeZone="Asia/Karachi" restPreference={0}
    projects={{...projects,ready:true,cards}} todayDate={today} now={now} occurrences={rows} upcomingOccurrences={[]}
    userState={null} loading={false} busy={false} error={null} bubbles={[]}
    onOpenCards={noop} onPreviewMove={noop} onReviewSuggestion={(slot,reply)=>setDraft({slot,reply})} isTaskLocked={()=>false} getTaskLockRemainingMs={()=>0}
    onClearError={noop} onRefresh={noop} onBackHome={noop} onToggleTask={noop} onDeleteTask={noop}
    onEditTask={noop} onOpenAddTask={noop} onPokeX={noop} onDismissBubbles={noop}/>
    {draft && <TaskMoveForm key={draft.slot.task.id} task={draft.slot.task} today={today} timezone="Asia/Karachi"
      reviewOnly initialDay={draft.slot.day} initialTime={draft.slot.time} busy={false}
      onClose={()=>setDraft(null)}
      onSave={async (_,time)=>{
        // Simulate the existing account-scoped storage update offline. No server calls.
        const error=checkAgendaSuggestion(draft.slot,rows,now,'Asia/Karachi',activeStudyBlocks(cards,now));
        if(error) return error;
        setRows(prev=>prev.map(row=>row.id===draft.slot.task.id
          ? {...row,schedule_time:time,scheduled_at:draft.slot.startAt}:row));
        draft.reply(`Scheduled for ${time} today.`);
        setDraft(null);
        return null;
      }}/>}
  </PhoneFrame>;
}
