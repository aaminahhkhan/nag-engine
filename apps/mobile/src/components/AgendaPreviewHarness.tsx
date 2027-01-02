import {resolvePlannerReminder,type PlannerReminderTarget,type StudyFocusSeed} from '@foundation/core';
import PlannerReminderReview from './PlannerReminderReview';
import StudyFocusScreen from './StudyFocusScreen';
import {useEffect,useMemo,useRef,useState} from 'react';
import {AppState,Platform,Pressable,Text,View} from 'react-native';
import SelectedUsageScreen from './SelectedUsageScreen';
import {bindSelectedUsageOwner} from '../../modules/selected-usage';
import {blueHourButtons} from '../theme/blueHourButtons';
import CooldownLockoutOverlay from './CooldownLockoutOverlay';
import MedicationScreen from './MedicationScreen';
import {useMedicationLog} from '../lib/useMedicationLog';
import { listenForMedicationNotificationOpens,listenForProtectedReminderOpens,setAppForeground,type MedicationNotificationTarget } from '../lib/notifications';
import {activeStudyBlocks,applyProjectArchiveChange,mergeActiveProjectCards,checkAgendaSuggestion,updateStudySession,computeProtectedReminderPlan,profileDayKey,parseProtectedReminderTarget,type ProtectedReminderTarget,type AgendaSuggestion,type HomeTaskItem,type EditableTask,type ProjectCard} from '@foundation/core';
import AndroidReminderPreview from './AndroidReminderPreview';
import RoomPreviewHarness from './RoomPreviewHarness';
import AgendaScreen from './AgendaScreen';
import TaskMoveForm from './TaskMoveForm';
import PhoneFrame from './PhoneFrame';
import AddTaskModal from './AddTaskModal';
import ProjectCardsScreen from './ProjectCardsScreen';
import StudyCardsQAHarness from './StudyCardsQAHarness';
import GuestPlannerScreen from './GuestPlannerScreen';
import {useGuestPlanner} from '../lib/useGuestPlanner';
import type {CreateTaskInput} from '../lib/useLifeQuestData';
import {useProjectCards} from '../lib/useProjectCards';
import {useProtectedTime} from '../lib/useProtectedTime';
import {useProtectedReminders} from '../lib/useProtectedReminders';
import ProtectedTimeScreen from './ProtectedTimeScreen';
import * as Notifications from 'expo-notifications';
import type {ProfileData} from '../lib/useLifeQuestData';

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
  studyPlan:{targetMinutes:55,sessions:[{id:'fixture-study',day:today,minutes:30,topic:'Arrays',
    complete:false,onAgenda:true,reminderTime:'16:46'}, {id:'fixture-study-next',day:'2026-12-12',minutes:25,topic:'Recursion',complete:false,onAgenda:true}]},
},{id:'fixture-project',title:'Term project',kind:'project',dueDate:'2027-02-01',nextStep:'',progress:[],
}];
const noop=()=>{};
const protectedOwners=['00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000032'] as const;
const protectedProfile:ProfileData={display_name:'Fictional protected owner',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:true};
/** Exact Agenda screen, using fictional data only. Selected by the offline build guard in App. */
export default function AgendaPreviewHarness({blueHourReview = false, androidReminderQA = false,plannerReminderQA=false}: {blueHourReview?: boolean; androidReminderQA?: boolean;plannerReminderQA?:boolean} = {}) {
  const projects=useProjectCards('offline-agenda-fixture', 'Asia/Karachi');
  const [rows,setRows]=useState(tasks);
  const [fixtureReminder,setFixtureReminder]=useState<PlannerReminderTarget|null>(null);
  const [fixtureFocus,setFixtureFocus]=useState<PlannerReminderTarget|null>(null);
  const [fixtureStudyFocus,setFixtureStudyFocus]=useState<StudyFocusSeed|undefined>();
  const reviewNow=plannerReminderQA?new Date(today+'T17:12:00+05:00'):now;
  const [fixtureCards,setFixtureCards]=useState(cards);
  const activeFixtureCards=useMemo(()=>fixtureCards.filter(c=>!c.archived),[fixtureCards]);
  const fixtureLatest=useRef(fixtureCards);fixtureLatest.current=fixtureCards;
  const [cardId,setCardId]=useState<string|undefined>();
  const [returnToTimeline,setReturnToTimeline]=useState(false);
  const [view,setView]=useState<'agenda'|'cards'|'reminders'|'room'|'cooldown'|'medications'|'usage'|'study-qa'|'protected-qa'|'guest-qa'|'planner-focus'>('agenda');
  const [protectedIndex,setProtectedIndex]=useState(0);
  const protectedOwner=protectedOwners[protectedIndex];
  const protectedPlan=useProtectedTime(protectedOwner);
  const protectedStatus=useProtectedReminders(protectedOwner,protectedPlan,androidReminderQA?protectedProfile:null);
  const [protectedTarget,setProtectedTarget]=useState<ProtectedReminderTarget|undefined>();
  useEffect(()=>{
    if(!androidReminderQA)return;
    return listenForProtectedReminderOpens(protectedOwner,target=>{setProtectedTarget(target);setView('protected-qa');});
  },[androidReminderQA,protectedOwner]);
  const [medicationOpen,setMedicationOpen]=useState<MedicationNotificationTarget|null>(null);
  const [responseDebug,setResponseDebug]=useState('No response yet');
  // Match the authenticated app's root-level listener. A real tray tap may
  // recreate the Android activity, before the reminder QA panel is mounted.
  useEffect(()=>{
    if(!androidReminderQA)return;
    setAppForeground(AppState.currentState==='active');
    const sub=AppState.addEventListener('change',state=>setAppForeground(state==='active'));
    const unsubscribe=listenForMedicationNotificationOpens(target=>{
      setMedicationOpen(target);setView('medications');
    },setResponseDebug);
    return()=>{sub.remove();unsubscribe();};
  },[androidReminderQA]);
  const [editor,setEditor]=useState<{task?: EditableTask}|null>(null);
  const [move,setMove]=useState<{task:HomeTaskItem;reply:(notice:string|null)=>void}|null>(null);
  const counter=useRef(0);
  // The fixture must expose both views of its own fictional document,
  // not the unrelated empty storage hook's allCards. Use the same pure
  // archive/active merge rules without writing fixture records to a real account.
  const saveFixtureCards=(next:ProjectCard[])=>{fixtureLatest.current=next;setFixtureCards(next);};
  const sampleProjects:typeof projects={...projects,ready:true,cards:activeFixtureCards,allCards:fixtureCards,
    verifyCurrent:async expected=>expected===activeFixtureCards&&fixtureLatest.current===fixtureCards,
    write:async(change,guard=()=>true)=>{if(!guard())return false;const all=fixtureLatest.current,before=all.filter(c=>!c.archived),next=change(before);if(!guard())return false;if(next!==before)saveFixtureCards(mergeActiveProjectCards(all,next));return true;},
    changeStudy:async(ref,change,day)=>{const all=fixtureLatest.current,before=all.filter(c=>!c.archived),next=updateStudySession(before,ref,change,day,projects.timeZone);if(next===before)return false;saveFixtureCards(mergeActiveProjectCards(all,next));return true;},
    changeArchive:async(expected,action,scope,guard)=>{if(!guard())return {ok:false,error:'Fixture review changed.'};const result=applyProjectArchiveChange(fixtureLatest.current,expected,action,scope);if('error'in result)return {ok:false,error:result.error};if(!guard())return {ok:false,error:'Fixture review changed.'};saveFixtureCards(result.cards);return {ok:true,error:undefined};},
  };
  const saveRow=(input:CreateTaskInput)=> {
    const selected=editor?.task;
    const old=rows.find(row=>row.task_id===selected?.task_id);
    const id=old?.id ?? selected?.task_id ?? 'fixture-added-'+(++counter.current);
    const scheduled=input.scheduleTime || undefined;
    const edited={...task(id,input.title,input.durationMinutes??null,scheduled),
      kind:input.kind,effort:input.effort,important:input.important,routineDays:input.routineDays,status:old?.status??'pending' as const};
    setRows(current=>selected?current.map(row=>row.id===id?(selected.kind==='routine'?{
      ...edited,schedule_time:row.schedule_time,scheduled_at:row.scheduled_at,routineScheduleTime:input.scheduleTime||null
    }:edited):row):[...current,edited]);
    setEditor(null);
    return true;
  };
  const [draft,setDraft]=useState<{slot:AgendaSuggestion;reply:(notice:string|null)=>void}|null>(null);
  if(androidReminderQA&&view==='protected-qa')return <PhoneFrame><AndroidProtectedQA plan={protectedPlan} owner={protectedOwner} index={protectedIndex} target={protectedTarget} status={protectedStatus}
    onSwitch={()=>{setProtectedTarget(undefined);setProtectedIndex(v=>1-v);}} onBack={()=>{setProtectedTarget(undefined);setView('reminders');}}/></PhoneFrame>;
  if(androidReminderQA&&view==='guest-qa')return <PhoneFrame><OfflineGuestQAEntry onBack={()=>setView('reminders')}/></PhoneFrame>;
  if(androidReminderQA&&view==='study-qa')return <StudyCardsQAHarness onBack={()=>setView('reminders')}/>;
  if(androidReminderQA&&view==='usage')return <PhoneFrame><AndroidSelectedUsageQA onBack={()=>setView('reminders')}/></PhoneFrame>;
  if(androidReminderQA&&view==='cooldown')return <PhoneFrame><CooldownLockoutOverlay remainingMs={1800000} shutdownsToday={4}
      onHome={()=>setView('reminders')} onAgenda={()=>setView('agenda')} onHealth={()=>setView('medications')}/></PhoneFrame>;
  if(androidReminderQA&&view==='medications')return <PhoneFrame><AndroidMedicationQA target={medicationOpen??undefined} onShowToday={()=>setMedicationOpen(null)} onHome={()=>setView('reminders')}/></PhoneFrame>;
  if (androidReminderQA && view === 'room') return <RoomPreviewHarness photoReview="earned" onQAHome={()=>setView('reminders')}/>;
  if (androidReminderQA && view === 'reminders') {
    return <PhoneFrame><AndroidReminderPreview openedMedication={medicationOpen} responseDebug={responseDebug} onBack={() => setView('agenda')} onOpenRoom={()=>setView('room')} onStartCooldown={()=>setView('cooldown')} onOpenUsage={()=>setView('usage')} onOpenStudy={()=>setView('study-qa')} onOpenProtected={()=>setView('protected-qa')} onOpenGuest={()=>setView('guest-qa')}/></PhoneFrame>;
  }
  const fixtureAlertReview=fixtureReminder?resolvePlannerReminder(fixtureReminder,projects.ownerId,today,projects.timeZone,reviewNow,rows,fixtureCards):null;
  const fixtureAgendaReview=fixtureFocus?resolvePlannerReminder(fixtureFocus,projects.ownerId,today,projects.timeZone,reviewNow,rows,fixtureCards):null;
  const fixtureTime=Date.parse(today+'T17:10:00+05:00');
  const fixtureTaskAlert:PlannerReminderTarget={kind:'task-reminder',owner:projects.ownerId,taskId:'call',occurrenceId:'call',day:today,zone:'Asia/Karachi',startsAt:fixtureTime,atMs:fixtureTime,beat:1};
  const fixtureStudyAlert:PlannerReminderTarget={kind:'study-reminder',owner:projects.ownerId,cardId:'fixture-exam',sessionId:'fixture-study',atMs:Date.parse(today+'T16:46:00+05:00')};
  if(plannerReminderQA&&view==='planner-focus')return <PhoneFrame><StudyFocusScreen projects={sampleProjects} today={today} seed={fixtureStudyFocus} registerLeave={noop} onBack={()=>setView('agenda')} onOpenCard={id=>{setCardId(id);setView('cards');}}/></PhoneFrame>;
  return <PhoneFrame>{plannerReminderQA&&<View style={{padding:4,flexDirection:'row',gap:4}}>
    <Pressable accessibilityRole="button" onPress={()=>setFixtureReminder(fixtureTaskAlert)} style={{...blueHourButtons.tile,flex:1,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={blueHourButtons.label}>Sample task alert</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={()=>setFixtureReminder(fixtureStudyAlert)} style={{...blueHourButtons.tile,flex:1,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={blueHourButtons.label}>Sample study alert</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={()=>setFixtureReminder({...fixtureTaskAlert,occurrenceId:'missing'})} style={{...blueHourButtons.tile,flex:1,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={blueHourButtons.label}>Sample old alert</Text></Pressable>
  </View>}{view==='cards' ? <ProjectCardsScreen projects={sampleProjects} today={today} selectedCardId={cardId} returnToTimeline={returnToTimeline}
      onHome={()=>{setReturnToTimeline(false);setView('agenda');}} onAgenda={()=>setView('agenda')} /> :
    <AgendaScreen initialSection={returnToTimeline?'Timeline':'Today'} reminderFocus={fixtureFocus?{key:JSON.stringify(fixtureFocus),taskId:fixtureAgendaReview?.kind==='task'?fixtureAgendaReview.task.id:null,checking:false}:undefined} onClearReminderFocus={()=>setFixtureFocus(null)} blueHourReview={blueHourReview} timeZone="Asia/Karachi" restPreference={0}
    projects={blueHourReview?sampleProjects:{...projects,ready:true,cards,allCards:cards}} todayDate={today} now={reviewNow} occurrences={rows}
    upcomingOccurrences={blueHourReview?[{...task('future-review','Review tomorrow’s lesson',15,'17:00'),
      occurrence_date:'2026-12-11',scheduled_at:'2026-12-11T12:00:00.000Z'}]:[]}
    userState={null} loading={false} busy={false} error={null} bubbles={[]}
    onOpenCards={blueHourReview?id=>{setCardId(id);setReturnToTimeline(!!id);setView('cards');}:noop} onPreviewMove={blueHourReview?(task,reply)=>setMove({task,reply}):noop} onReviewSuggestion={(slot,reply)=>setDraft({slot,reply})} isTaskLocked={()=>false} getTaskLockRemainingMs={()=>0}
    onClearError={noop} onRefresh={noop} onBackHome={androidReminderQA ? () => setView('reminders') : noop}
    onToggleTask={blueHourReview?task=>setRows(current=>current.map(row=>row.id===task.id
      ? {...row,status:row.status==='done'?'pending':'done'}:row)):noop}
    onDeleteTask={blueHourReview?id=>setRows(current=>current.filter(row=>row.task_id!==id)):noop}
    onEditTask={task=>setEditor({task})} onOpenAddTask={()=>setEditor({})}
    onPokeX={noop} onDismissBubbles={noop}/>}
    {plannerReminderQA&&fixtureReminder&&<PlannerReminderReview target={fixtureReminder} review={fixtureAlertReview} checking={false} unavailable={false} onClose={()=>setFixtureReminder(null)} onRetry={noop} onOpen={()=>{
      if(fixtureAlertReview?.kind==='task'){setFixtureFocus(fixtureReminder);setView('agenda');}
      else if(fixtureAlertReview?.kind==='study'&&fixtureAlertReview.focus){setFixtureStudyFocus(fixtureAlertReview.focus);setView('planner-focus');}
      setFixtureReminder(null);
    }}/>}
    {editor && <AddTaskModal key={editor.task?.task_id??'create'} visible task={editor.task} timeZone="Asia/Karachi" today={today} error={null} busy={false}
      onClose={()=>setEditor(null)} onSubmit={async input=>saveRow(input)}/>}
    {move && <TaskMoveForm blueHourReview={blueHourReview} key={move.task.id} task={move.task} today={today} timezone="Asia/Karachi" busy={false}
      onClose={()=>setMove(null)}
      onSave={async (day,time)=>{
        const at=new Date(day+'T'+time+':00+05:00');
        if(!Number.isFinite(at.getTime())) return 'Choose a valid time.';
        setRows(previous=>previous.map(row=>row.id===move.task.id
          ? {...row,schedule_time:time,scheduled_at:at.toISOString(),occurrence_date:day}:row));
        move.reply('Sample task moved.');
        setMove(null);
        return null;
      }}/>}
    {draft && <TaskMoveForm blueHourReview={blueHourReview} key={draft.slot.task.id} task={draft.slot.task} today={today} timezone="Asia/Karachi"
      reviewOnly initialDay={draft.slot.day} initialTime={draft.slot.time} busy={false}
      onClose={()=>setDraft(null)}
      onSave={async (_,time)=>{
        // Simulate the existing account-scoped storage update offline. No server calls.
        const error=checkAgendaSuggestion(draft.slot,rows,now,'Asia/Karachi',activeStudyBlocks(blueHourReview?fixtureCards:cards,now,projects.timeZone));
        if(error) return error;
        setRows(prev=>prev.map(row=>row.id===draft.slot.task.id
          ? {...row,schedule_time:time,scheduled_at:draft.slot.startAt}:row));
        draft.reply(`Scheduled for ${time} today.`);
        setDraft(null);
        return null;
      }}/>}
  </PhoneFrame>;
}

/** Only the isolated .invalid Android QA route can mount this fixture. */
function AndroidMedicationQA({target,onHome,onShowToday}:{target?:MedicationNotificationTarget;onHome:()=>void;onShowToday:()=>void}){
 const log=useMedicationLog('offline-android-medication-fixture','UTC');
 return <MedicationScreen log={log} today={new Date().toISOString().slice(0,10)} timeZone="UTC" target={target} onHome={onHome} onShowToday={onShowToday}/>;
}

// Isolated QA only: real native bridge, fictional owner IDs. Switching owner
// uses the same binding function as auth; no fake usage events are injected.
const usageOwners=['00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000012'] as const;
function AndroidSelectedUsageQA({onBack}:{onBack:()=>void}){
  const [index,setIndex]=useState(0);
  const [bound,setBound]=useState(false);
  useEffect(()=>{setBound(bindSelectedUsageOwner(usageOwners[index]));},[index]);
  return <View style={{flex:1,minHeight:0}}>
    <Pressable accessibilityRole="button" accessibilityLabel="Switch fictional usage owner" onPress={()=>{
      setBound(false);setIndex(value=>1-value);
    }} style={{...blueHourButtons.tile,minHeight:44,justifyContent:'center',alignItems:'center'}}>
      <Text style={blueHourButtons.label}>Switch fictional usage owner ({index===0?'A':'B'})</Text>
    </Pressable>
    {bound?<SelectedUsageScreen key={usageOwners[index]} owner={usageOwners[index]} onBack={()=>{bindSelectedUsageOwner(null);onBack();}}/>:
      <Text>Binding private QA owner…</Text>}
  </View>;
}


/** Isolated native QA: real saved window UI and native alarm list, no mock
 * notifications or invented success state. Owner switching shares the same
 * account-keyed storage and reconciliation hook as the signed-in app. */
function AndroidProtectedQA({plan,owner,index,target,status,onSwitch,onBack}:{plan:ReturnType<typeof useProtectedTime>;owner:string;index:number;target?:ProtectedReminderTarget;status:string;onSwitch:()=>void;onBack:()=>void}){
 const [day,setDay]=useState(()=>profileDayKey(new Date(),'UTC')!);
 const [evidence,setEvidence]=useState('Checking native protected alarms…');
 useEffect(()=>{
  if(Platform.OS!=='android'||!plan.ready)return;
  let active=true;setEvidence('Checking native protected alarms…');
  const inspect=async()=>{
   const expected=computeProtectedReminderPlan(plan.rows,owner,new Date(),{enabled:true,timeZone:'UTC'}).items;
   try{
    const actual=(await Notifications.getAllScheduledNotificationsAsync()).filter(n=>n.identifier.startsWith('lq-protected:'));
    const matches=actual.length===expected.length&&expected.every(item=>actual.some(n=>{
     const saved=parseProtectedReminderTarget(n.content.data);
     return n.identifier===item.id&&saved?.owner===owner&&saved.windowId===item.target.windowId&&saved.atMs===item.target.atMs&&n.content.body==='A protected meal or water window is starting.';
    }));
    if(active)setEvidence(matches?'Native protected alarms: '+actual.length+' verified':'Checking native protected alarms…');
   }catch{if(active)setEvidence('Could not inspect native protected alarms.');}
  };
  void inspect();const timer=setInterval(()=>void inspect(),500);
  return()=>{active=false;clearInterval(timer);};
 },[plan.rows,plan.ready,owner,day]);
 useEffect(()=>{const timer=setInterval(()=>setDay(profileDayKey(new Date(),'UTC')!),1000);return()=>clearInterval(timer);},[]);
 return <View style={{flex:1,minHeight:0}}>
  <Pressable accessibilityRole="button" accessibilityLabel={'Switch fictional protected owner '+(index===0?'A':'B')} disabled={plan.saving}
    onPress={onSwitch} style={{...blueHourButtons.tile,minHeight:44,alignItems:'center',justifyContent:'center'}}>
   <Text style={blueHourButtons.label}>Fictional protected owner {index===0?'A':'B'} · switch</Text>
  </Pressable>
  <Text accessibilityLiveRegion="polite" style={{paddingVertical:4,paddingHorizontal:8,color:'#EDE2FA',backgroundColor:'#322A4B'}}>{evidence}</Text>
  <ProtectedTimeScreen key={owner} plan={plan} owner={owner} today={day} timeZone="UTC" notificationTarget={target} alertStatus={status} onBack={onBack}/>
 </View>;
}

/** Same real device-local guest entry/mode/storage and component, only
 * accessible from explicitly selected isolated QA routes. Do not bypass the
 * active-mode guard in prepareCopy/verifyCopy. */
export function OfflineGuestQAEntry({onBack}:{onBack:()=>void}){
 const guest=useGuestPlanner();
 const attempted=useRef(false),leaving=useRef(false);
 const [entering,setEntering]=useState(false);
 const enter=async()=>{
  if(entering||leaving.current||!guest.ready||guest.loading)return;
  attempted.current=true;setEntering(true);
  try{await guest.enterGuest();}finally{setEntering(false);}
 };
 useEffect(()=>{
  if(guest.ready&&!guest.loading&&!guest.guestMode&&!attempted.current&&!leaving.current)void enter();
 },[guest.ready,guest.loading,guest.guestMode]);
 const leave=async()=>{
  if(leaving.current)return;
  leaving.current=true;
  if(await guest.leaveGuest())onBack();else leaving.current=false;
 };
 if(guest.guestMode)return <GuestPlannerScreen guest={guest} onAccount={()=>void leave()}/>;
 return <View style={{flex:1,padding:16,justifyContent:'center',gap:10,backgroundColor:'#272440'}}>
  <Text accessibilityRole="header" style={{color:'#FFF4DB',fontSize:18,fontWeight:'700'}}>Opening offline guest QA</Text>
  {!!guest.error&&<Text accessibilityRole="alert" style={{color:'#FFF4DB'}}>{guest.error}</Text>}
  {attempted.current&&!entering&&<Pressable accessibilityRole="button" accessibilityLabel="Retry offline guest entry" onPress={()=>void enter()} style={{...blueHourButtons.tile,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={blueHourButtons.label}>Retry</Text></Pressable>}
  {!entering&&<Pressable accessibilityRole="button" accessibilityLabel="Back to Agenda QA" onPress={onBack} style={{...blueHourButtons.tile,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={blueHourButtons.label}>Back</Text></Pressable>}
 </View>;
}
