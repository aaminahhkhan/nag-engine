import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {emptyStarter,previewStarter,routineDaysLabel,starterReviewStale,formatProjectDate,ISO_WEEKDAYS,WEEKDAY_LABELS,type ChatTaskBatch,type ProjectCard,type StarterDraft,type StarterState} from '@foundation/core';
import type {useStarterPlan} from '../lib/useStarterPlan';
import type {useProjectCards} from '../lib/useProjectCards';
import BlueHourHeader from './BlueHourHeader';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

import XPortrait from './XPortrait';
function Action({label,onPress,primary=false,disabled=false}:{label:string;onPress:()=>void;primary?:boolean;disabled?:boolean}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
 style={({pressed})=>[styles.action,primary?buttons.primary:buttons.tile,disabled&&styles.disabled,pressed&&buttons.pressed]}>
  <Text style={buttons.label}>{label}</Text>
 </Pressable>;
}
function Field({label,value,onChange,placeholder,maxLength=120,keyboardType='default'}:{
 label:string;value:string;onChange:(text:string)=>void;placeholder?:string;maxLength?:number;keyboardType?:'default'|'number-pad';
}){
  const styles=usePaletteStyles(paletteBase_styles);

 return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label}
  value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={blue.secondary}
  maxLength={maxLength} keyboardType={keyboardType} style={styles.input}/></View>;
}
export function StarterInvite({pending,onOpen,onSkip,onFirstPromise}:{pending:boolean;onOpen:()=>void;onSkip:()=>void;onFirstPromise?:()=>void}){
  const styles=usePaletteStyles(paletteBase_styles);

 return <View style={styles.invite} testID="starter-plan-invitation">
   <Text style={styles.inviteText}>{pending?'Your first plan is waiting for confirmation.':'Let’s make a plan for your first day.'}</Text>
   <View style={styles.row}><Action label={pending?'Resume first plan':'Make first plan'} primary onPress={onOpen}/>
    {!pending&&onFirstPromise&&<Action label="First promise" onPress={onFirstPromise}/>}
    {!pending&&<Action label="Not now" onPress={onSkip}/>}</View>
 </View>;
}
function DraftForm({state,today,save,onReview,onClose,error}:{state:StarterState;today:string;save:ReturnType<typeof useStarterPlan>['save'];onReview:(draft:StarterDraft)=>Promise<boolean>;onClose:()=>void;error:string}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [draft,setDraft]=useState(state.draft),[busy,setBusy]=useState(false);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const changed=useRef(false),lastDraft=useRef(draft);
 const update=(next:StarterDraft)=>{lastDraft.current=next;setDraft(next);changed.current=true;};
 const cancelTimer=()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;};
 useEffect(()=>{
  if(!changed.current||busy)return;
  timer.current=setTimeout(()=>void save({version:1,stage:'draft',draft},'draft'),180);
  return cancelTimer;
 },[draft,busy,save]);
 useEffect(()=>()=>{cancelTimer();if(changed.current)void save({version:1,stage:'draft',draft:lastDraft.current},'draft');},[save]);
 const review=async()=>{
  cancelTimer();setBusy(true);
  if(!await onReview(draft))setBusy(false);
 };
 const leave=async()=>{cancelTimer();setBusy(true);if(await save({version:1,stage:'draft',draft},'draft'))onClose();else setBusy(false);};
 return <>
  <View style={styles.card}>
   <Text accessibilityRole="header" style={styles.heading}>One thing to do</Text>
   <Text style={styles.copy}>Something real, not a random task for coins. Leave blank to skip.</Text>
   <Field label="First task" value={draft.task} onChange={task=>update({...draft,task})} placeholder="e.g. Check my notes"/>
   {!!draft.task.trim()&&<>
    <Field label="Task date" value={draft.taskDay} onChange={taskDay=>update({...draft,taskDay})} maxLength={10} placeholder={today}/>
    <Field label="Task minutes (optional)" value={draft.taskMinutes} onChange={taskMinutes=>update({...draft,taskMinutes})} maxLength={4} keyboardType="number-pad"/>
   </>}
  </View>
  <View style={styles.card}>
   <Text accessibilityRole="header" style={styles.heading}>A repeating routine</Text>
   <Text style={styles.copy}>Only on the days you actually need it.</Text>
   <Field label="Routine name" value={draft.routine} onChange={routine=>update({...draft,routine})} placeholder="e.g. Review tomorrow’s lessons"/>
   {!!draft.routine.trim()&&<>
    <Field label="Routine minutes (optional)" value={draft.routineMinutes} onChange={routineMinutes=>update({...draft,routineMinutes})} maxLength={4} keyboardType="number-pad"/>
    <View style={styles.row}>{ISO_WEEKDAYS.map(day=>{
      const selected=draft.routineDays.includes(day);
      return <Pressable key={day} accessibilityRole="checkbox" accessibilityLabel={'Routine '+WEEKDAY_LABELS[day-1]} accessibilityState={{checked:selected}}
       onPress={()=>update({...draft,routineDays:selected?draft.routineDays.filter(n=>n!==day):[...draft.routineDays,day].sort((a,b)=>a-b)})}
       style={[styles.day,selected?buttons.selected:buttons.tile]}><Text style={buttons.label}>{WEEKDAY_LABELS[day-1].slice(0,3)}</Text></Pressable>;
    })}</View>
   </>}
  </View>
  <View style={styles.card}>
   <Text accessibilityRole="header" style={styles.heading}>Something you’re working towards</Text>
   <Text style={styles.copy}>Optional exam or project card. Unknown deadlines can stay blank.</Text>
   <Field label="Goal name" value={draft.goal.title} onChange={title=>update({...draft,goal:{...draft.goal,title}})} placeholder="e.g. Upcoming exam"/>
   {!!draft.goal.title.trim()&&<>
    <View style={styles.row}>{(['exam','project'] as const).map(kind=><Pressable accessibilityRole="radio" accessibilityState={{checked:draft.goal.kind===kind}} accessibilityLabel={kind==='exam'?'Exam goal':'Project goal'} key={kind}
     onPress={()=>update({...draft,goal:{...draft.goal,kind}})} style={[styles.day,draft.goal.kind===kind?buttons.selected:buttons.tile]}>
     <Text style={buttons.label}>{kind==='exam'?'Exam':'Project'}</Text></Pressable>)}</View>
    <Field label="Goal deadline (optional)" value={draft.goal.dueDate} onChange={dueDate=>update({...draft,goal:{...draft.goal,dueDate}})} maxLength={10} placeholder="YYYY-MM-DD"/>
    <Field label="Next step (optional)" value={draft.goal.nextStep} maxLength={200} onChange={nextStep=>update({...draft,goal:{...draft.goal,nextStep}})}/>
   </>}
  </View>
  {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  <Action label="Review first plan" primary disabled={busy} onPress={()=>void review()}/>
  <Action label="Save draft & leave" disabled={busy} onPress={()=>void leave()}/>
 </>;
}

export default function StarterPlanScreen({plan,today,projects,onSubmit,onHome,onAgenda,onCards,onFirstPromise,taskError,dataReady}:{
 plan:ReturnType<typeof useStarterPlan>;today:string;projects:ReturnType<typeof useProjectCards>;
 onSubmit:(batch:ChatTaskBatch)=>Promise<'saved'|'stale'|'unconfirmed'>;onHome:()=>void;onAgenda:()=>void;onCards:()=>void;onFirstPromise?:()=>void;taskError:string|null;dataReady:boolean;
}){
  const styles=usePaletteStyles(paletteBase_styles);

 const state=plan.state;
 const isoToday=new Date(today+'T00:00:00Z').getUTCDay()||7;
 const todayRows=state?.review?.batch?.rows.filter(row=>row.kind==='routine'?row.routineDays?.includes(isoToday):row.day===today)??[];
 const knownMinutes=todayRows.reduce((sum,row)=>sum+(row.durationMinutes??0),0),unknown=todayRows.filter(row=>row.durationMinutes===null).length;
 const [error,setError]=useState(''),[saving,setSaving]=useState(false);
 const inflight=useRef(false);
 const preview=async(draft:StarterDraft)=>{
  const result=previewStarter(draft,today,{batch:Crypto.randomUUID(),goal:Crypto.randomUUID()});
  if('error' in result){setError(result.error);return false;}
  setError('');
  return plan.save({version:1,stage:'review',draft,review:result.review},'draft');
 };
 const confirm=async()=>{
  if(!state?.review||inflight.current)return;
  const stale=state.stage==='review'&&starterReviewStale(state.review,today);
  if(stale){setError('Your plan date changed. Edit the preview before saving.');return;}
  inflight.current=true;setSaving(true);setError('');
  let r={...state.review};
  let checkpoint:StarterState={...state,stage:'pending',review:r};
  try{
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
    if(!projects.ready){setError('Your goal cards have not loaded. The confirmed Agenda tasks are kept. Retry this review.');return;}
    if(!await projects.write(before=>before.some(card=>card.id===goal.id)?before:[...before,goal])){
     setError('Could not save the goal card. Any confirmed Agenda tasks are kept. Retry this review.');return;
    }
    r={...r,goalSaved:true};checkpoint={...checkpoint,review:r};
    if(!await plan.save(checkpoint,'pending'))return;
   }
   await plan.save({...checkpoint,stage:'done'},'pending');
  }finally{inflight.current=false;setSaving(false);}
 };
 const restart=()=>void plan.save(emptyStarter(today),state?.stage??null);
 return <View style={styles.root} testID="starter-plan-screen">
  <BlueHourHeader title="First plan" back={{label:'Home',onPress:onHome,disabled:saving}}/>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <View style={styles.hero}><View style={styles.portrait}><XPortrait size={48} testID="starter-x-portrait"/></View>
    <View style={styles.heroCopy}><Text style={styles.eyebrow}>A SMALL START</Text><Text style={styles.heroText}>One thing at a time. Leave some room to breathe.</Text></View></View>
   {!dataReady?<Text style={styles.note}>Opening your current profile date…</Text>:!plan.ready?<><Text style={styles.note}>{plan.error||'Opening the saved plan…'}</Text>{!!plan.error&&<Action label="Retry opening plan" onPress={plan.reload}/>}</>
   :!state||state.stage==='skipped'?<View style={styles.card}><Text style={styles.copy}>Choose a task, routine or goal. Nothing is added until you review and confirm.</Text><Action label="Start optional plan" primary onPress={restart}/></View>
   :state.stage==='draft'?<DraftForm key="draft" state={state} today={today} save={plan.save} onReview={preview} onClose={onHome} error={error||plan.error}/>
   :state.review&&<>
    <View style={styles.card}>
     <Text accessibilityRole="header" style={styles.heading}>{state.stage==='done'?'Your plan is saved':'Review first plan'}</Text>
     {state.review.batch?.rows.map((row,index)=><View key={index} style={styles.previewRow}>
      <Text style={styles.heading}>{row.title}</Text>
      <Text style={styles.copy}>{row.kind==='routine'?'Repeats · '+routineDaysLabel(row.routineDays??[]):'Task · '+formatProjectDate(row.day)} · {row.durationMinutes?row.durationMinutes+' min':'No estimate'}</Text>
      <Text style={styles.copy}>{state.review!.tasksSaved?'✓ Saved in Agenda':'Not saved yet · no scheduled time'}</Text>
     </View>)}
     {!!state.review.goal&&<View style={styles.previewRow}>
      <Text style={styles.heading}>{state.review.goal.title}</Text>
      <Text style={styles.copy}>{state.review.goal.kind==='exam'?'Exam':'Project'} · {state.review.goal.dueDate?formatProjectDate(state.review.goal.dueDate):'Deadline unknown'}</Text>
      {!!state.review.goal.nextStep&&<Text style={styles.copy}>{state.review.goal.nextStep}</Text>}
      <Text style={styles.copy}>{state.review.goalSaved?'✓ Saved in Cards':'Not saved yet · no study sessions scheduled'}</Text>
     </View>}
     {!!todayRows.length&&<Text style={styles.copy}>Today’s estimate: {knownMinutes} min{unknown?' + '+unknown+' without estimates':''}. Effort starts at 2/5 and can be edited in Agenda.</Text>}
     <Text style={styles.copy}>Nothing here schedules an alarm, awards XP or Coins, or fills your rest time. Set times later in Agenda.</Text>
    </View>
    {state.stage==='done'?<><Action label="Open Agenda" primary onPress={onAgenda}/><Action label="Open Cards" onPress={onCards}/>{onFirstPromise&&<View style={styles.card}><Text style={styles.heading}>A word to X?</Text><Text style={styles.copy}>Optional. Pick a promise you want to keep and review the exact check. You don’t need to make one.</Text><Action label="Make a first promise" onPress={onFirstPromise}/></View>}<Action label="Back to Home" onPress={onHome}/></>
    :<>
     {state.stage==='pending'&&<Text style={styles.note}>The exact request is saved. Retry it without duplicating tasks or the goal; confirmed sections are shown above.</Text>}
     {!!(error||plan.error||taskError)&&<Text accessibilityRole="alert" style={styles.error}>{error||plan.error||taskError}</Text>}
     <Action label={saving?'Saving…':state.stage==='pending'?'Retry same plan':'Confirm first plan'} primary disabled={saving} onPress={()=>void confirm()}/>
     {state.stage==='review'&&<Action label="Edit preview" disabled={saving} onPress={()=>{setError('');void plan.save({version:1,stage:'draft',draft:state.draft},'review');}}/>}
     <Action label="Leave for later" disabled={saving} onPress={onHome}/>
    </>}
   </>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:14,gap:12,paddingBottom:28},
 invite:{backgroundColor:blue.violet,padding:9,borderBottomWidth:1,borderColor:blue.tileBorder,gap:5},
 inviteText:{color:blue.cream,fontWeight:'700',fontSize:13},row:{flexDirection:'row',flexWrap:'wrap',gap:6},
 hero:{flexDirection:'row',alignItems:'center',gap:10,padding:8},portrait:{width:52,height:52,backgroundColor:blue.tile,borderColor:blue.gold,borderWidth:1,borderRadius:8,overflow:'hidden',alignItems:'center',justifyContent:'center'},
 heroCopy:{flex:1,gap:4},eyebrow:{color:blue.gold,fontSize:11,fontWeight:'800',letterSpacing:1},heroText:{color:blue.cream,fontSize:17,fontWeight:'700',lineHeight:23},
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,padding:12,gap:8},heading:{fontSize:17,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.secondary},
 label:{fontSize:13,fontWeight:'700',color:blue.ink},field:{gap:4},input:{backgroundColor:'#fff9ec',borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,minHeight:44,paddingHorizontal:9,color:blue.ink},
 day:{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center',paddingHorizontal:5},action:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:10,paddingVertical:6},
 disabled:{opacity:.5},note:{fontSize:14,lineHeight:20,color:blue.cream},error:{backgroundColor:'#f4dbd5',color:blue.ember,borderRadius:6,padding:9,fontSize:14,lineHeight:19},
 previewRow:{borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:8,gap:3}
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
