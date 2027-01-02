import type { HomeTaskItem, ProjectCard } from '@foundation/core';
import PhoneFrame from './PhoneFrame';
import XChatScreen from './XChatScreen';

const today = '2026-12-10';
const tasks: HomeTaskItem[] = [{
  id:'offline-task',task_id:'offline-task',title:'Outline a practice test',kind:'one_off',
  effort:1,important:true,duration_min:15,scheduled_at:null,occurrence_date:today,status:'pending',
  xp_awarded:0,coins_awarded:0,
}];
const projects: ProjectCard[] = [{
  id:'offline-exam',title:'Sample exam prep',kind:'exam',dueDate:'2027-01-29',nextStep:'',progress:[],
  studyPlan:{targetMinutes:30,sessions:[{id:'offline-study',day:today,minutes:30,topic:'Practice',
    complete:false,onAgenda:true,reminderTime:'16:45'}]},
}];
const noop = () => {};
const unexpectedWrite = async (): Promise<never> => {
  throw new Error('A check-in preview tried to modify fictional data');
};

/** Available only in the isolated .invalid offline visual-QA build. */
export default function DayCheckInHarness() {
  return <PhoneFrame><XChatScreen ownerId="day-checkin-fixture" onCreateBatch={unexpectedWrite} onToggleTask={unexpectedWrite} tasks={tasks} restPreference={0} upcomingTasks={[]}
    onPreviewReviewedMove={noop} projects={projects} memories={[]} onVerifyMemory={async snapshot=>snapshot==="[]"} onMemory={noop} onDraftMemory={noop}
    memoryReady projectsReady agendaLoading={false} today={today} timeZone="Asia/Karachi" now={new Date()} busy={false} taskError={null}
    onHome={noop} onAgenda={noop} onCaptureCards={unexpectedWrite}
    onCards={noop} onSaveCatchUp={unexpectedWrite}/></PhoneFrame>;
}
