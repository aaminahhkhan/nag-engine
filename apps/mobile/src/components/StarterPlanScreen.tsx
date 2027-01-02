import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {emptyStarter,previewStarter,routineDaysLabel,starterReviewStale,starterGoalAdmission,profileDayKey,formatProjectDate,ISO_WEEKDAYS,WEEKDAY_LABELS,type ChatTaskBatch,type StarterDraft,type StarterState} from '@foundation/core';
import type {useStarterPlan} from '../lib/useStarterPlan';
import type {useProjectCards} from '../lib/useProjectCards';
import BlueHourHeader from './BlueHourHeader';
import FocusedSectionTabs from './FocusedSectionTabs';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

import XPortrait from './XPortrait';
import QuestArtBadge from './QuestArtBadge';
import {visualSemantics as meaning} from '../theme/visualSemantics';
function Action({label,onPress,primary=false,disabled=false}:{label:string;onPress:()=>void;primary?:boolean;disabled?:boolean}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
 style={({pressed})=>[styles.action,primary?buttons.primary:buttons.tile,disabled&&styles.disabled,pressed&&buttons.pressed]}>
  <Text style={buttons.label}>{label}</Text>
 </Pressable>;
}
function Field({label,value,onChange,placeholder,maxLength=120,keyboardType='default',disabled=false}:{
 label:string;value:string;onChange:(text:string)=>void;placeholder?:string;maxLength?:number;keyboardType?:'default'|'number-pad';disabled?:boolean;
}){
  const styles=usePaletteStyles(paletteBase_styles);

 return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label}
  value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={blue.secondary}
  maxLength={maxLength} keyboardType={keyboardType} editable={!disabled} style={styles.input}/></View>;
}
export function StarterInvite({pending,onOpen,onSkip,onFirstPromise}:{pending:boolean;onOpen:()=>void;onSkip:()=>void;onFirstPromise?:()=>void}){
  const styles=usePaletteStyles(paletteBase_styles);

 return <View style={[styles.invite,pending&&styles.invitePending]} testID="starter-plan-invitation">
   <Text style={[styles.inviteText,pending&&styles.invitePendingText]}>{pending?'Your first plan is waiting for confirmation.':'Let’s make a plan for your first day.'}</Text>
   <View style={styles.inviteActions}><Action label={pending?'Resume first plan':'Make first plan'} primary onPress={onOpen}/>
    {!pending&&onFirstPromise&&<Pressable accessibilityRole="button" accessibilityLabel="First promise" onPress={onFirstPromise} style={[styles.inviteSecondary,styles.invitePromise]}><Text style={styles.invitePromiseText}>First promise</Text></Pressable>}
    {!pending&&<Pressable accessibilityRole="button" accessibilityLabel="Not now" onPress={onSkip} style={styles.inviteSecondary}><Text style={styles.inviteSecondaryText}>Not now</Text></Pressable>}</View>
 </View>;
}
type GoalIssue='duplicate'|'reload'|'date'|null;
const duplicateGoalMessage='A matching goal is already in Cards. Edit its deadline there, or leave this optional goal out. No new duplicate was added.';
type StarterSection='task'|'routine'|'goal'|'time';
type LeaveGuard=(next:()=>void)=>boolean;
const starterSections=[{id:'task',label:'Task'},{id:'routine',label:'Routine'},{id:'goal',label:'Goal'},{id:'time',label:'Time'}] as const;
function DraftForm({state,today,save,onReview,onClose,error,stale,onReload,registerLeave,dataReady,protectedCount,onProtected,goalIssue,onOpenCards,onReloadCards,onClearGoalIssue}:{state:StarterState;today:string;save:ReturnType<typeof useStarterPlan>['save'];onReview:(draft:StarterDraft)=>Promise<boolean>;onClose:()=>void;error:string;stale:boolean;onReload:()=>void;registerLeave:(guard:LeaveGuard|null)=>void;dataReady:boolean;protectedCount:number|null;onProtected:()=>void;goalIssue:GoalIssue;onOpenCards:()=>void;onReloadCards:()=>void;onClearGoalIssue:()=>void}){
 const buttons=usePaletteStyles(paletteBase_buttons),styles=usePaletteStyles(paletteBase_styles);
 const [draft,setDraft]=useState(state.draft),[busy,setBusy]=useState(false),[section,setSection]=useState<StarterSection>('task'),[leave,setLeave]=useState<(()=>void)|null>(null);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null),busyRef=useRef(false),lastDraft=useRef(draft),savedDraft=useRef(JSON.stringify(draft)),discard=useRef(false),alive=useRef(true);
 const update=(next:StarterDraft)=>{if(busyRef.current)return;if(goalIssue==='duplicate'&&(next.goal.title!==lastDraft.current.goal.title||next.goal.kind!==lastDraft.current.goal.kind))onClearGoalIssue();lastDraft.current=next;setDraft(next);};
 const cancelTimer=()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;};
 const isDirty=()=>savedDraft.current!==JSON.stringify(lastDraft.current);
 const write=async(value:StarterDraft)=>{const ok=await save({version:1,stage:'draft',draft:value},'draft');if(ok)savedDraft.current=JSON.stringify(value);return ok;};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  if(!isDirty()||busy||stale||leave)return;
  timer.current=setTimeout(()=>void write(draft),180);
  return cancelTimer;
 },[draft,busy,save,stale,leave]);
 useEffect(()=>()=>{cancelTimer();if(!discard.current&&!stale&&isDirty())void save({version:1,stage:'draft',draft:lastDraft.current},'draft');},[save]);
 const lock=()=>{if(busyRef.current)return false;busyRef.current=true;cancelTimer();setBusy(true);return true;};
 const unlock=()=>{busyRef.current=false;if(alive.current)setBusy(false);};
 const guard:LeaveGuard=next=>{
  if(busyRef.current||leave)return true;
  if(!isDirty())return false;
  if(stale){setLeave(()=>next);return true;}
  if(!lock())return true;
  void write(lastDraft.current).then(ok=>{if(!alive.current)return;if(ok){discard.current=true;busyRef.current=false;next();}else{unlock();setLeave(()=>next);}});
  return true;
 };
 useLayoutEffect(()=>{registerLeave(guard);return()=>registerLeave(null);});
 const review=async()=>{
  if(stale||!dataReady||!lock())return;const snapshot=lastDraft.current;
  if(await onReview(snapshot)){savedDraft.current=JSON.stringify(snapshot);discard.current=true;}
  unlock();
 };
 const leaveSaved=async()=>{if(stale||!lock())return;if(await write(lastDraft.current)){discard.current=true;busyRef.current=false;onClose();}else unlock();};
 const reloadSaved=()=>{if(isDirty()){setLeave(()=>onReload);return;}discard.current=true;onReload();};
 if(leave)return <View style={styles.leaveReview}>
  <Text style={styles.heroText}>Leave without saving your latest changes?</Text>
  <Text style={styles.note}>The saved plan stays intact. Your latest typed changes could not be saved.</Text>
  <Action label="Keep editing" primary onPress={()=>setLeave(null)}/>
  <Action label="Leave without saving latest changes" onPress={()=>{discard.current=true;savedDraft.current=JSON.stringify(lastDraft.current);const next=leave;setLeave(null);next();}}/>
 </View>;
 return <View style={styles.draftRoot} testID="starter-draft-form">
  <View style={styles.hero}><View style={styles.portrait}><XPortrait size={48} testID="starter-x-portrait"/></View><View style={styles.heroCopy}><Text style={styles.eyebrow}>A SMALL START</Text><Text style={styles.heroText}>One thing at a time.</Text><Text style={styles.note}>Start with what you need. Everything is optional.</Text></View></View>
  <FocusedSectionTabs sections={starterSections} selected={section} onSelect={setSection} label="First plan sections" disabled={busy}/>
  <ScrollView key={section} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   {!!stale&&<View style={styles.card}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Action label="Reload saved first plan" onPress={reloadSaved}/></View>}
   {section==='task'&&<View style={styles.card}>
   <View style={[styles.sectionHead,styles.taskHead]}><QuestArtBadge id="agenda" tone={meaning.plan} inset/><Text accessibilityRole="header" style={[styles.sectionTitle,styles.taskInk]}>One thing to do</Text></View>
   <Text style={styles.copy}>Something real, not a random task for coins. Leave blank to skip.</Text>
   <Field disabled={busy} label="First task" value={draft.task} onChange={task=>update({...draft,task})} placeholder="e.g. Check my notes"/>
   {!!draft.task.trim()&&<>
    <Field disabled={busy} label="Task date" value={draft.taskDay} onChange={taskDay=>update({...draft,taskDay})} maxLength={10} placeholder={today}/>
    <Field disabled={busy} label="Task minutes (optional)" value={draft.taskMinutes} onChange={taskMinutes=>update({...draft,taskMinutes})} maxLength={4} keyboardType="number-pad"/>
   </>}
  </View>}
   {section==='routine'&&<View style={styles.card}>
   <View style={[styles.sectionHead,styles.routineHead]}><QuestArtBadge id="plan" tone={meaning.care} inset/><Text accessibilityRole="header" style={[styles.sectionTitle,styles.routineInk]}>A repeating routine</Text></View>
   <Text style={styles.copy}>Only on the days you actually need it.</Text>
   <Field disabled={busy} label="Routine name" value={draft.routine} onChange={routine=>update({...draft,routine})} placeholder="e.g. Review tomorrow’s lessons"/>
   {!!draft.routine.trim()&&<>
    <Field disabled={busy} label="Routine minutes (optional)" value={draft.routineMinutes} onChange={routineMinutes=>update({...draft,routineMinutes})} maxLength={4} keyboardType="number-pad"/>
    <View style={styles.row}>{ISO_WEEKDAYS.map(day=>{
      const selected=draft.routineDays.includes(day);
      return <Pressable key={day} accessibilityRole="checkbox" accessibilityLabel={'Routine '+WEEKDAY_LABELS[day-1]} accessibilityState={{checked:selected,disabled:busy}} aria-checked={selected}
       disabled={busy} onPress={()=>update({...draft,routineDays:selected?draft.routineDays.filter(n=>n!==day):[...draft.routineDays,day].sort((a,b)=>a-b)})}
       style={[styles.day,selected?styles.selectedRoutine:buttons.tile]}><Text style={selected?styles.routineChoiceText:buttons.label}>{selected?'✓ ':''}{WEEKDAY_LABELS[day-1].slice(0,3)}</Text></Pressable>;
    })}</View>
   </>}
  </View>}
   {section==='time'&&<View style={styles.card} testID="starter-protected-choice">
    <View style={[styles.sectionHead,styles.routineHead]}><QuestArtBadge id="rest" tone={meaning.care} inset/><Text accessibilityRole="header" style={[styles.sectionTitle,styles.routineInk]}>Time you need to keep free</Text></View>
    <Text style={styles.copy}>Tell X when you have class, tuition, travel, meals or rest. These are commitments, not tasks to check off.</Text>
    <Text style={styles.copy}>{protectedCount===null?'Checking your saved windows…':protectedCount===0?'No protected windows saved yet.':protectedCount+' protected '+(protectedCount===1?'window':'windows')+' already saved.'}</Text>
    <Action label="Set protected time" primary disabled={busy||stale||!dataReady} onPress={onProtected}/>
    <Text style={styles.copy}>You choose the times and repeat days. Your first-plan draft stays saved; no extra tasks or rewards are created.</Text>
   </View>}
   {section==='goal'&&<View style={styles.card}>
   <View style={[styles.sectionHead,styles.goalHead]}><QuestArtBadge id="cards" tone={meaning.pending} inset/><Text accessibilityRole="header" style={[styles.sectionTitle,styles.goalInk]}>Something you’re working towards</Text></View>
   <Text style={styles.copy}>Optional exam or project card. Unknown deadlines can stay blank.</Text>
   <Field disabled={busy} label="Goal name" value={draft.goal.title} onChange={title=>update({...draft,goal:{...draft.goal,title}})} placeholder="e.g. Upcoming exam"/>
   {!!draft.goal.title.trim()&&<>
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Goal type">{(['exam','project'] as const).map(kind=><Pressable accessibilityRole="radio" accessibilityState={{checked:draft.goal.kind===kind,disabled:busy}} aria-checked={draft.goal.kind===kind} accessibilityLabel={kind==='exam'?'Exam goal':'Project goal'} key={kind}
     disabled={busy} onPress={()=>update({...draft,goal:{...draft.goal,kind}})} style={[styles.day,draft.goal.kind===kind?styles.selectedGoal:buttons.tile]}>
     <Text style={draft.goal.kind===kind?styles.goalChoiceText:buttons.label}>{draft.goal.kind===kind?'✓ ':''}{kind==='exam'?'Exam':'Project'}</Text></Pressable>)}</View>
    <Field disabled={busy} label="Goal deadline (optional)" value={draft.goal.dueDate} onChange={dueDate=>update({...draft,goal:{...draft.goal,dueDate}})} maxLength={10} placeholder="YYYY-MM-DD"/>
    <Field disabled={busy} label="Next step (optional)" value={draft.goal.nextStep} maxLength={200} onChange={nextStep=>update({...draft,goal:{...draft.goal,nextStep}})}/>
   </>}
  </View>}
  </ScrollView>
  <View style={styles.footer} testID="starter-draft-actions">
   {!stale&&!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
   {!stale&&goalIssue==='duplicate'&&<View style={styles.actionRow} testID="starter-goal-conflict"><View style={styles.actionCell}><Action label="Open saved Cards" primary disabled={busy} onPress={onOpenCards}/></View><View style={styles.actionCell}><Action label="Leave goal out" disabled={busy} onPress={()=>{update({...draft,goal:{title:'',kind:draft.goal.kind,dueDate:'',nextStep:''}});onClearGoalIssue();}}/></View></View>}
   {!stale&&goalIssue==='reload'&&<Action label="Reload saved cards" disabled={busy} onPress={onReloadCards}/>}
   <Text style={styles.note}>{[draft.task.trim()?'Task entered':'',draft.routine.trim()?'Routine entered':'',draft.goal.title.trim()?'Goal entered':''].filter(Boolean).join(' · ')||'Nothing is added until you review it.'}</Text>
   {goalIssue!=='duplicate'&&<Action label="Review first plan" primary={section!=='time'} disabled={busy||stale||!dataReady} onPress={()=>void review()}/>}
   <Action label="Save draft & leave" disabled={busy||stale} onPress={()=>void leaveSaved()}/>
  </View>
 </View>;
}

export default function StarterPlanScreen({plan,today,owner,zone,projects,onSubmit,onHome,onAgenda,onCards,onFirstPromise,taskError,dataReady,registerLeave,protectedCount,onProtected}:{
 plan:ReturnType<typeof useStarterPlan>;today:string;owner:string;zone:string;projects:ReturnType<typeof useProjectCards>;
 onSubmit:(batch:ChatTaskBatch)=>Promise<'saved'|'stale'|'unconfirmed'>;onHome:()=>void;onAgenda:()=>void;onCards:()=>void;onFirstPromise?:()=>void;taskError:string|null;dataReady:boolean;protectedCount:number|null;onProtected:()=>void;registerLeave?:(guard:LeaveGuard|null)=>void;
}){
  const styles=usePaletteStyles(paletteBase_styles);

 const state=plan.state;
 const isoToday=new Date(today+'T00:00:00Z').getUTCDay()||7;
 const todayRows=state?.review?.batch?.rows.filter(row=>row.kind==='routine'?row.routineDays?.includes(isoToday):row.day===today)??[];
 const knownMinutes=todayRows.reduce((sum,row)=>sum+(row.durationMinutes??0),0),unknown=todayRows.filter(row=>row.durationMinutes===null).length;
 const [error,setError]=useState(''),[saving,setSaving]=useState(false),[goalIssue,setGoalIssue]=useState<GoalIssue>(null);
 const alive=useRef(true),scope=useRef({owner,today,zone,dataReady});scope.current={owner,today,zone,dataReady};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const currentScope=()=>alive.current&&scope.current.owner===owner&&scope.current.today===today&&scope.current.zone===zone&&scope.current.dataReady&&projects.ownerId===owner&&projects.timeZone===zone&&profileDayKey(new Date(),zone)===today;
 const clearGoalIssue=()=>{setGoalIssue(null);setError('');};
 const refuseGoal=(issue:Exclude<GoalIssue,null>,message:string)=>{if(alive.current){setGoalIssue(issue);setError(message);}return false;};
 const checkLibrary=async()=>currentScope()&&projects.ready&&await projects.verifyCurrent(projects.cards)&&currentScope();
 const inflight=useRef(false),draftLeave=useRef<LeaveGuard|null>(null);
 const registerDraftLeave=(guard:LeaveGuard|null)=>{draftLeave.current=guard;};
 useLayoutEffect(()=>{registerLeave?.(next=>inflight.current||!!draftLeave.current?.(next));return()=>registerLeave?.(null);});
 useEffect(()=>{if(Platform.OS==='web')return;const back=BackHandler.addEventListener('hardwareBackPress',()=>{onHome();return true;});return()=>back.remove();},[onHome]);
 const preview=async(draft:StarterDraft)=>{
  const result=previewStarter(draft,today,{batch:Crypto.randomUUID(),goal:Crypto.randomUUID()});
  if('error' in result){setError(result.error);return false;}
  clearGoalIssue();
  const review=result.review;
  if(review.goal){
   if(!await checkLibrary())return refuseGoal('reload','Could not verify your saved Cards. Reload before reviewing a new goal.');
   if(starterGoalAdmission(review.goal,projects.allCards)!=='new')return refuseGoal('duplicate',duplicateGoalMessage);
  }
  if(review.batch)review.batch={...review.batch,calendar:{owner,day:today,zone}};
  return plan.save({version:1,stage:'review',draft,review},'draft');
 };
 const confirm=async()=>{
  if(!state?.review||inflight.current||plan.stale)return;
  const stale=state.stage==='review'&&starterReviewStale(state.review,today)||state.stage==='review'&&!!state.review.batch&&!state.review.tasksSaved&&(!state.review.batch.calendar||state.review.batch.calendar.owner!==owner||state.review.batch.calendar.zone!==zone||state.review.batch.calendar.day!==today);
  if(stale){setError('Your plan date changed. Edit the preview before saving.');return;}
  inflight.current=true;setSaving(true);clearGoalIssue();
  let r={...state.review};
  let checkpoint:StarterState={...state,stage:'pending',review:r};
  try{
   // Before the first explicit submit, check the goal library again. This
   // keeps an already-known collision from partially saving the task batch.
   if(state.stage==='review'&&r.goal&&!r.goalSaved){
    if(!await checkLibrary()){refuseGoal('reload','Could not verify your saved Cards. Reload before confirming; nothing was added.');return;}
    if(starterGoalAdmission(r.goal,projects.allCards)!=='new'){refuseGoal('duplicate',duplicateGoalMessage);return;}
   }
   if(!await plan.save(checkpoint,state.stage))return;
   if(r.batch&&!r.tasksSaved){
    const result=await onSubmit(r.batch);
    if(result==='stale'){
     if(await plan.save({version:1,stage:'draft',draft:state.draft},'pending'))setError('Those dates are no longer current. Edit the draft and review it again. Nothing was added.');
     return;
    }
    if(result!=='saved'){setError('Could not confirm the tasks. Retry this exact review; it will not create another copy.');return;}
    r={...r,tasksSaved:true};checkpoint={...checkpoint,review:r};
    if(!await plan.save(checkpoint,'pending'))return;
   }
   if(r.goal&&!r.goalSaved){
    const goal=r.goal;
    if(!await checkLibrary()){refuseGoal('reload','Could not verify saved Cards. Confirmed Agenda tasks are kept. Reload before retrying.');return;}
    const admission=starterGoalAdmission(goal,projects.allCards);
    if(admission==='conflict'){refuseGoal('duplicate',duplicateGoalMessage);return;}
    if(admission==='new'){
     if(goal.dueDate&&goal.dueDate<today){refuseGoal('date','The goal deadline has passed. Confirmed Agenda tasks are kept. Leave this goal out and edit it in Cards if needed.');return;}
     const original=projects.cards;let added=false;
     const ok=await projects.write(before=>{
      if(before!==original||starterGoalAdmission(goal,projects.allCards)!=='new')return before;
      added=true;return [...before,goal];
     },currentScope);
     if(!ok||!added){refuseGoal('reload','Could not confirm the goal card. Confirmed Agenda tasks are kept. Reload Cards before retrying this exact plan.');return;}
    }
    r={...r,goalSaved:true};checkpoint={...checkpoint,review:r};
    if(!await plan.save(checkpoint,'pending'))return;
   }
   await plan.save({...checkpoint,stage:'done'},'pending');
  }finally{inflight.current=false;setSaving(false);}
 };
 const omitPendingGoal=async()=>{
  if(!state?.review?.goal||state.stage!=='pending'||!state.review.tasksSaved||state.review.goalSaved||inflight.current||plan.stale||!currentScope())return;
  inflight.current=true;setSaving(true);
  try{if(await plan.save({...state,stage:'done',review:{...state.review,goalOmitted:true}},'pending'))clearGoalIssue();}
  finally{inflight.current=false;setSaving(false);}
 };
 const restart=()=>{if(!plan.stale){clearGoalIssue();void plan.save(emptyStarter(today),state?.stage??null);}};
 return <View style={styles.root} testID="starter-plan-screen">
  <BlueHourHeader title="First plan" back={{label:'Home',onPress:onHome,disabled:saving}}/>
  {plan.ready&&state?.stage==='draft'?<DraftForm protectedCount={protectedCount} onProtected={onProtected} dataReady={dataReady} key="draft" state={state} today={today} save={plan.save} onReview={preview} onClose={onHome} error={error||plan.error} goalIssue={goalIssue} onOpenCards={onCards} onReloadCards={projects.retryLoad} onClearGoalIssue={clearGoalIssue} stale={plan.stale} onReload={()=>{clearGoalIssue();plan.reload();}} registerLeave={registerDraftLeave}/>:<>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <View style={styles.hero}><View style={styles.portrait}><XPortrait size={48} testID="starter-x-portrait"/></View>
    <View style={styles.heroCopy}><Text style={styles.eyebrow}>A SMALL START</Text><Text style={styles.heroText}>One thing at a time. Leave some room to breathe.</Text></View></View>
   {!dataReady?<Text style={styles.note}>Opening your current profile date…</Text>:!plan.ready?<><Text style={styles.note}>{plan.error||'Opening the saved plan…'}</Text>{!!plan.error&&<Action label="Retry opening plan" onPress={plan.reload}/>}</>
   :!state||state.stage==='skipped'?<View style={styles.card}><Text style={styles.copy}>Choose a task, routine, goal or time to protect. Nothing is added until you review and confirm.</Text><Action label="Start optional plan" primary disabled={plan.stale} onPress={restart}/></View>
   :state.review&&<>
    <View style={styles.card}>
     <Text accessibilityRole="header" style={styles.heading}>{state.stage==='done'?(state.review.goalOmitted?(state.review.batch?'Your tasks are saved':'First plan finished'):'Your plan is saved'):'Review first plan'}</Text>
     {state.review.batch?.calendar&&<Text style={styles.copy} testID="starter-review-calendar">Reviewed · {formatProjectDate(state.review.batch.calendar.day)} · {state.review.batch.calendar.zone}</Text>}
     {state.stage==='pending'&&state.review.batch&&!state.review.batch.calendar&&!state.review.tasksSaved&&<Text style={styles.copy}>Older recovery copy: checking an existing task receipt only.</Text>}
     {state.review.batch?.rows.map((row,index)=><View key={index} style={[styles.previewRow,row.kind==='routine'?styles.routineHead:styles.taskHead]} testID={'starter-review-'+row.kind}>
      <QuestArtBadge id={row.kind==='routine'?'plan':'agenda'} tone={row.kind==='routine'?meaning.care:meaning.plan} compact inset/>
      <View style={styles.previewBody}>
       <Text style={[styles.heading,row.kind==='routine'?styles.routineInk:styles.taskInk]}>{row.title}</Text>
       <Text style={[styles.copy,row.kind==='routine'?styles.routineInk:styles.taskInk]}>{row.kind==='routine'?'Repeats · '+routineDaysLabel(row.routineDays??[]):'Task · '+formatProjectDate(row.day)} · {row.durationMinutes?row.durationMinutes+' min':'No estimate'}</Text>
       <Text style={[styles.statusText,state.review!.tasksSaved?styles.savedState:styles.unsavedState]}>{state.review!.tasksSaved?'✓ Saved in Agenda':'Not saved yet · no scheduled time'}</Text>
      </View>
     </View>)}
     {!!state.review.goal&&<View style={[styles.previewRow,styles.goalHead]} testID="starter-review-goal">
      <QuestArtBadge id="cards" tone={meaning.pending} compact inset/>
      <View style={styles.previewBody}>
       <Text style={[styles.heading,styles.goalInk]}>{state.review.goal.title}</Text>
       <Text style={[styles.copy,styles.goalInk]}>{state.review.goal.kind==='exam'?'Exam':'Project'} · {state.review.goal.dueDate?formatProjectDate(state.review.goal.dueDate):'Deadline unknown'}</Text>
       {!!state.review.goal.nextStep&&<Text style={[styles.copy,styles.goalInk]}>{state.review.goal.nextStep}</Text>}
       <Text style={[styles.statusText,state.review.goalSaved?styles.savedState:styles.unsavedState]}>{state.review.goalSaved?'✓ Saved in Cards':state.review.goalOmitted?'Not confirmed · left out by you':'Not saved yet · no study sessions scheduled'}</Text>
      </View>
     </View>}
     {!!todayRows.length&&<Text style={styles.copy}>Today’s estimate: {knownMinutes} min{unknown?' + '+unknown+' without estimates':''}. Effort starts at 2/5 and can be edited in Agenda.</Text>}
     <Text style={styles.copy}>Nothing here schedules an alarm, awards XP or Coins, or fills your rest time. Protected windows are saved separately, before or after the first plan.</Text>
    </View>
    {state.stage==='done'?<><Action label="Open Agenda" primary onPress={onAgenda}/><Action label="Open Cards" onPress={onCards}/><View style={[styles.card,styles.routineHead]}><Text style={[styles.heading,styles.routineInk]}>Make room for your real day</Text><Text style={[styles.copy,styles.routineInk]}>{protectedCount===null?"Your protected times are loading.":protectedCount===0?"Set class, work or rest hours whenever you’re ready.":protectedCount+" protected "+(protectedCount===1?"window":"windows")+" saved on this device."}</Text><Action label="Set protected time" onPress={onProtected}/></View>{onFirstPromise&&<View style={styles.card}><Text style={styles.heading}>A word to X?</Text><Text style={styles.copy}>Optional. Pick a promise you want to keep and review the exact check. You don’t need to make one.</Text><Action label="Make a first promise" onPress={onFirstPromise}/></View>}<Action label="Back to Home" onPress={onHome}/></>
    :<>
     {state.stage==='pending'&&<Text style={styles.note}>The exact request is saved. Retry it without duplicating tasks or the goal; confirmed sections are shown above.</Text>}
     {!plan.stale&&!!(error||plan.error||taskError)&&<Text accessibilityRole="alert" style={styles.error}>{error||plan.error||taskError}</Text>}
     {!plan.stale&&goalIssue==='reload'&&<Action label="Reload saved cards" disabled={saving} onPress={projects.retryLoad}/>}
     {!plan.stale&&goalIssue==='duplicate'&&<Action label="Open saved Cards" disabled={saving} onPress={onCards}/>}

    </>}
   </>}
   {plan.stale&&<View style={styles.card}><Text accessibilityRole="alert" style={styles.error}>{plan.error}</Text><Action label="Reload saved first plan" onPress={()=>{clearGoalIssue();plan.reload();}}/></View>}
  </ScrollView>
  {dataReady&&plan.ready&&state?.review&&(state.stage==='review'||state.stage==='pending')&&<View style={styles.footer} testID="starter-review-actions">
   {state.stage==='pending'&&state.review.tasksSaved&&!state.review.goalSaved&&state.review.goal&&(goalIssue==='duplicate'||goalIssue==='date')?
    <Action label="Leave goal out" primary disabled={saving||plan.stale} onPress={()=>void omitPendingGoal()}/>:
    goalIssue!=='duplicate'&&<Action label={saving?'Saving…':state.stage==='pending'?'Retry same plan':'Confirm first plan'} primary disabled={saving||plan.stale} onPress={()=>void confirm()}/>}
   <View style={styles.actionRow}>{state.stage==='review'&&<View style={styles.actionCell}><Action label="Edit preview" primary={goalIssue==='duplicate'} disabled={saving||plan.stale} onPress={()=>{clearGoalIssue();void plan.save({version:1,stage:'draft',draft:state.draft},'review');}}/></View>}<View style={styles.actionCell}><Action label="Leave for later" disabled={saving} onPress={onHome}/></View></View>
  </View>}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},draftRoot:{flex:1,minHeight:0},footer:{borderTopWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.night,gap:7,padding:12},actionRow:{flexDirection:'row',gap:7},actionCell:{flex:1,minWidth:0},leaveReview:{flex:1,justifyContent:'center',padding:16,gap:12},content:{padding:14,gap:12,paddingBottom:28},
 invite:{backgroundColor:meaning.care.surface,padding:9,borderWidth:1,borderRadius:10,borderColor:meaning.care.border,gap:5},invitePending:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border},
 inviteActions:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:4},inviteSecondary:{minHeight:44,minWidth:44,justifyContent:'center',alignItems:'center',paddingHorizontal:6},inviteSecondaryText:{color:meaning.care.ink,fontWeight:'700',fontSize:13},invitePromise:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,borderWidth:1,borderRadius:4},invitePromiseText:{color:meaning.plan.ink,fontWeight:'800',fontSize:13},
 inviteText:{color:meaning.care.ink,fontWeight:'800',fontSize:13},invitePendingText:{color:meaning.pending.ink},row:{flexDirection:'row',flexWrap:'wrap',gap:6},
 hero:{flexDirection:'row',alignItems:'center',gap:10,padding:8},portrait:{width:52,height:52,backgroundColor:blue.tile,borderColor:blue.gold,borderWidth:1,borderRadius:8,overflow:'hidden',alignItems:'center',justifyContent:'center'},
 heroCopy:{flex:1,gap:4},eyebrow:{color:blue.gold,fontSize:11,fontWeight:'800',letterSpacing:1},heroText:{color:blue.cream,fontSize:17,fontWeight:'700',lineHeight:23},
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,padding:12,gap:8},heading:{fontSize:17,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.secondary},
 label:{fontSize:13,fontWeight:'700',color:blue.ink},field:{gap:4},input:{backgroundColor:'#fff9ec',borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,minHeight:44,paddingHorizontal:9,color:blue.ink},
 day:{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center',paddingHorizontal:5},action:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:10,paddingVertical:6},
 disabled:{opacity:.5},note:{fontSize:14,lineHeight:20,color:blue.cream},error:{backgroundColor:'#f4dbd5',color:blue.ember,borderRadius:6,padding:9,fontSize:14,lineHeight:19},
 sectionHead:{flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderRadius:8,padding:8},sectionTitle:{fontSize:17,fontWeight:'800',flex:1,minWidth:0},taskHead:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border},routineHead:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border},goalHead:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border},taskInk:{color:meaning.plan.ink},routineInk:{color:meaning.care.ink},goalInk:{color:meaning.pending.ink},selectedRoutine:{...buttons.tile,backgroundColor:meaning.care.surface,borderColor:meaning.care.ink,borderBottomColor:meaning.care.ink},routineChoiceText:{color:meaning.care.ink,fontWeight:'800'},selectedGoal:{...buttons.tile,backgroundColor:meaning.pending.surface,borderColor:meaning.pending.ink,borderBottomColor:meaning.pending.ink},goalChoiceText:{color:meaning.pending.ink,fontWeight:'800'},previewRow:{flexDirection:'row',alignItems:'flex-start',borderWidth:1,borderRadius:8,padding:8,gap:8},previewBody:{flex:1,minWidth:0,gap:3},statusText:{fontSize:12,lineHeight:17,fontWeight:'700',paddingHorizontal:5,paddingVertical:3,borderRadius:4,alignSelf:'flex-start'},savedState:{backgroundColor:meaning.done.surface,color:meaning.done.ink},unsavedState:{backgroundColor:meaning.muted.surface,color:meaning.muted.ink}
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
