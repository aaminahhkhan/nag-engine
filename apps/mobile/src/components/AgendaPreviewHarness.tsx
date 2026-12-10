import type {HomeTaskItem, ProjectCard} from '@foundation/core';
import AgendaScreen from './AgendaScreen';
import PhoneFrame from './PhoneFrame';
import {useProjectCards} from '../lib/useProjectCards';

const today='2026-12-10';
const now=new Date(today+'T16:00:00+05:00');
const task=(id:string,title:string,minutes:number|null,localTime?:string):HomeTaskItem=>({
  id,task_id:id,title,effort:1,important:id==='test',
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
  return <PhoneFrame><AgendaScreen timeZone="Asia/Karachi" restPreference={0}
    projects={{...projects,ready:true,cards}} todayDate={today} now={now} occurrences={tasks} upcomingOccurrences={[]}
    userState={null} loading={false} busy={false} error={null} bubbles={[]}
    onOpenCards={noop} onPreviewMove={noop} isTaskLocked={()=>false} getTaskLockRemainingMs={()=>0}
    onClearError={noop} onRefresh={noop} onBackHome={noop} onToggleTask={noop} onDeleteTask={noop}
    onEditTask={noop} onOpenAddTask={noop} onPokeX={noop} onDismissBubbles={noop}/></PhoneFrame>;
}
