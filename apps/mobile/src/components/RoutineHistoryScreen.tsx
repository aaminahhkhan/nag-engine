import {useEffect,useRef,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,parseRoutineHistory,parseRoutineSchedule,profileDayKey,summarizeRoutineHistory,summarizeRoutineSchedule,routineDaysLabel,validReminderTime,type ProgressWindow,type RoutineHistory,type RoutineHistoryDay,type RoutineSchedule,type RoutineScheduleDay,type RoutineScheduleSource,type RoutineCalendarCandidate} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {readStoppedRoutineHistory} from '../lib/stoppedRoutineReads';
import BlueHourHeader from './BlueHourHeader';
import FocusedSectionTabs from './FocusedSectionTabs';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

const periods=[{id:'7',label:'7 days'},{id:'14',label:'14 days'},{id:'30',label:'30 days'}] as const;
const modes=[{id:'schedule',label:'Upcoming',accessibleLabel:'Upcoming routine dates'},{id:'history',label:'History',accessibleLabel:'Routine history'}] as const;
const labels={done:'Checked',pending:'Open',skipped:'Skipped',missing:'No record'} as const;
const tones={done:meaning.done,pending:meaning.plan,skipped:meaning.pending,missing:meaning.muted};
const kind=(row:RoutineHistoryDay)=>row.status??'missing';
const shortDate=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});

export default function RoutineHistoryScreen({owner,today,zone,source,ready,onClose,initialMode='schedule',initialPeriod=7,backLabel='Back to routines',backVisibleLabel='Routines',stopped}:{owner:string;today:string;zone:string;source:RoutineScheduleSource;ready:boolean;onClose:()=>void;initialMode?:'schedule'|'history';initialPeriod?:ProgressWindow;backLabel?:string;backVisibleLabel?:string;stopped?:RoutineCalendarCandidate}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [mode,setMode]=useState<'schedule'|'history'>(initialMode),[period,setPeriod]=useState<ProgressWindow>(initialPeriod),[attempt,setAttempt]=useState(0),[selected,setSelected]=useState(today),[loaded,setLoaded]=useState<{key:string;result:RoutineHistory|RoutineSchedule;mode:'schedule'|'history'}|null>(null),[failed,setFailed]=useState(false);
 const key=JSON.stringify([owner,today,zone,source,stopped,mode,period,attempt,ready]),liveKey=useRef(key);liveKey.current=key;
 const currentDay=profileDayKey(new Date(),zone)===today;
 const verified=ready&&currentDay&&loaded?.key===key?loaded:null;
 const result=verified?.mode==='history'?verified.result as RoutineHistory:null;
 const schedule=verified?.mode==='schedule'?verified.result as RoutineSchedule:null;
 const counts=result?summarizeRoutineHistory(result.days):null;
 const detail=result?.days.find(d=>d.day===selected);
 useEffect(()=>{
  const controller=new AbortController();let live=true;
  setLoaded(null);setFailed(false);setSelected(today);
  if(!ready||!supabase||!currentDay)return;
  const current=()=>live&&liveKey.current===key&&profileDayKey(new Date(),zone)===today;
  const timer=setTimeout(()=>controller.abort(),8000);
  void (async()=>{try{
   if(stopped){
    const decoded=await readStoppedRoutineHistory({owner,today,zone},stopped,period,controller.signal,current);
    if(!current()||controller.signal.aborted)throw Error('Changed history');
    setLoaded({key,result:decoded,mode:'history'});return;
   }
   const client=supabase!,before=await client.auth.getSession();
   if(!current()||controller.signal.aborted||before.error||before.data.session?.user.id!==owner)throw Error('Changed session');
   const response=await client.rpc(mode==='history'?'routine_history_snapshot':'routine_schedule_snapshot',{expected_owner:owner,expected_zone:zone,expected_today:today,routine_id:source.id,expected_revision:source.revision,window_days:period}).abortSignal(controller.signal);
   const after=await client.auth.getSession();
   if(!current()||controller.signal.aborted||response.error||after.error||after.data.session?.user.id!==owner)throw Error('Changed history');
   const decoded=mode==='history'?parseRoutineHistory(response.data,owner,today,zone,source,period):parseRoutineSchedule(response.data,owner,today,zone,source,period);
   if(!decoded)throw Error('Invalid routine calendar');setLoaded({key,result:decoded,mode});
  }catch{if(current())setFailed(true);}finally{clearTimeout(timer);}})();
  return()=>{live=false;controller.abort();clearTimeout(timer);};
 },[key]);
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true;});return()=>sub.remove();},[onClose]);
 return <View style={s.root} testID={mode==='history'?"routine-history-screen":"routine-schedule-screen"}>
  <BlueHourHeader title={mode==='history'?"History":"Calendar"} back={{label:backLabel,visibleLabel:backVisibleLabel,onPress:onClose}} action={{label:mode==='history'?'Refresh history':'Refresh schedule',visibleLabel:'Refresh',onPress:()=>setAttempt(n=>n+1),disabled:!ready||!currentDay}}/>
  <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   <View style={[s.hero,mode==='schedule'&&s.scheduleHero]}><Text style={s.kicker}>{stopped?'STOPPED ROUTINE · SAVED RECORDS':mode==='history'?'YOUR HABIT · SAVED RECORDS':'YOUR HABIT · NEXT DATES'}</Text><Text accessibilityRole="header" style={[s.heading,mode==='schedule'&&s.scheduleHeading]}>{source.title}</Text>
    <Text style={s.copy}>{mode==='history'?'Actual checkmarks for this routine, not a guess based on its current repeat days.':'Saved entries and future repeat dates.'}</Text></View>
   {!stopped&&<FocusedSectionTabs label="Routine calendar view" sections={modes} selected={mode} onSelect={value=>setMode(value)} disabled={!ready||!currentDay}/>}
   <FocusedSectionTabs label={mode==='history'?"Routine history period":"Routine schedule period"} sections={periods} selected={String(period) as '7'|'14'|'30'} onSelect={id=>setPeriod(Number(id) as ProgressWindow)} disabled={!ready||!currentDay}/>
   {mode==='schedule'?(!schedule?<View style={s.panel}><Text accessibilityLiveRegion="polite" style={s.copy}>{!ready||!currentDay?'The saved routine or calendar changed. Return to routines and reopen its calendar.':failed?'Could not verify this routine schedule. No future dates have been assumed.':'Checking this routine’s next dates…'}</Text>{failed&&ready&&currentDay&&<Pressable accessibilityRole="button" style={[buttons.primary,s.action]} onPress={()=>setAttempt(n=>n+1)}><Text style={buttons.label}>Retry schedule</Text></Pressable>}</View>:<RoutineScheduleContent schedule={schedule} selected={selected} onSelect={setSelected}/>):!result?<View style={s.panel}><Text accessibilityLiveRegion="polite" style={s.copy}>{!ready||!currentDay?'The saved routine or calendar changed. Return to routines and reopen its history.':failed?'Could not verify this routine history. No empty or missed days have been assumed.':'Checking saved routine entries…'}</Text>
    {failed&&ready&&currentDay&&<Pressable accessibilityRole="button" style={[buttons.primary,s.action]} onPress={()=>setAttempt(n=>n+1)}><Text style={buttons.label}>Retry history</Text></Pressable>}</View>:<>
    <View style={s.panel} testID="routine-history-summary"><Text style={s.range}>{formatProjectDate(result.days[0].day)} – {formatProjectDate(today)}</Text>
     <Text accessibilityRole="header" style={s.big}>{counts!.done} checked</Text>
     <Text style={s.copy}>{counts!.done+counts!.pending+counts!.skipped} saved entries · {counts!.noRecord} dates without a record</Text>
     <View style={s.stats}>{([{k:'pending',v:counts!.pending,label:'Open'},{k:'skipped',v:counts!.skipped,label:'Skipped'},{k:'missing',v:counts!.noRecord,label:'No record'}] as const).map(x=><View key={x.k} style={[s.stat,{backgroundColor:tones[x.k].surface,borderColor:tones[x.k].border}]}><Text style={[s.num,{color:tones[x.k].ink}]}>{x.v}</Text><Text style={[s.statLabel,{color:tones[x.k].ink}]}>{x.label}</Text></View>)}</View>
     <Text style={s.copy}>Missing dates are not failures. Personal corrections remain separate from original checkmarks and rewards.</Text></View>
    <View style={s.panel}><Text accessibilityRole="header" style={s.section}>Choose a date</Text>
     <View accessibilityRole="radiogroup" accessibilityLabel="Saved routine dates" style={s.dateRows}>
      {Array.from({length:Math.ceil(result.days.length/4)},(_,i)=>result.days.slice(i*4,i*4+4)).map(group=><View key={group[0].day} style={s.dateRows}>
       <View style={s.grid}>{group.map(row=>{const k=kind(row),tone=tones[k],chosen=row.day===selected;
        return <Pressable key={row.day} testID={'routine-history-date-'+row.day} accessibilityRole="radio" accessibilityLabel={formatProjectDate(row.day)+', '+labels[k]+(row.correctedStatus?', correction recorded':'')} accessibilityState={{checked:chosen}} onPress={()=>setSelected(row.day)} style={[s.day,{backgroundColor:tone.surface,borderColor:chosen?tone.ink:tone.border},chosen&&s.chosen]}>
         <Text style={[s.dayNumber,{color:tone.ink}]}>{shortDate.format(new Date(row.day+'T00:00:00Z'))}</Text><Text style={[s.dayLabel,{color:tone.ink}]}>{labels[k]}</Text>{row.correctedStatus&&<Text style={[s.dot,{color:tone.ink}]}>• note</Text>}</Pressable>;
       })}</View>
       {detail&&group.some(row=>row.day===detail.day)&&<View testID="routine-history-detail" style={[s.detail,{backgroundColor:tones[kind(detail)].surface,borderColor:tones[kind(detail)].border}]}>
        <Text style={[s.detailTitle,{color:tones[kind(detail)].ink}]}>{formatProjectDate(detail.day)}{detail.day===today?' · Today':''}</Text>
        <Text style={[s.copy,{color:tones[kind(detail)].ink}]}>{detail.status===null?'No saved routine occurrence for this date.': 'Original: '+labels[kind(detail)]}</Text>
        {detail.correctedStatus&&<Text style={[s.copy,{color:tones[kind(detail)].ink}]}>Personal correction: {labels[detail.correctedStatus]} · original record unchanged</Text>}
       </View>}
      </View>)}
     </View>
    </View>
   </>}
  </ScrollView>
 </View>;
}
const scheduleLabel=(row:RoutineScheduleDay)=>row.kind==='saved'?labels[row.status!]:row.kind==='planned'?'Planned':row.kind==='before'?'Not started':row.kind==='off'?'Day off':row.kind==='closed'?'Closed':'Review';
const projectedTone={surface:blue.paper,ink:meaning.plan.ink,border:meaning.plan.border};
const scheduleTone=(row:RoutineScheduleDay)=>row.clockNeedsReview||row.kind==='review'?meaning.pending:row.kind==='saved'?tones[row.status!]:row.kind==='planned'?projectedTone:meaning.muted;
function RoutineScheduleContent({schedule,selected,onSelect}:{schedule:RoutineSchedule;selected:string;onSelect:(day:string)=>void}){
 const s=usePaletteStyles(styles),columns=4;
 const counts=summarizeRoutineSchedule(schedule.days),detail=schedule.days.find(row=>row.day===selected);
 return <>
  <View style={[s.panel,s.scheduleSummary]} testID="routine-schedule-summary">
   <Text style={s.range}>{formatProjectDate(schedule.days[0].day)} – {formatProjectDate(schedule.days.at(-1)!.day)} · {schedule.zone}</Text>
   <Text accessibilityRole="header" style={[s.big,s.scheduleBig]}>{counts.saved+counts.planned} planned or saved</Text>
   <View style={s.stats}>{([{label:'Saved',v:counts.saved,tone:meaning.plan},{label:'Not created',v:counts.planned,tone:projectedTone},{label:'Needs review',v:counts.needsReview,tone:meaning.pending}] as const).map(x=><View key={x.label} style={[s.stat,s.scheduleStat,{backgroundColor:x.tone.surface,borderColor:x.tone.border}]}><Text style={[s.num,s.scheduleNum,{color:x.tone.ink}]}>{x.v}</Text><Text style={[s.statLabel,s.scheduleStatLabel,{color:x.tone.ink}]}>{x.label}</Text></View>)}</View>
   <Text style={s.copy}>{schedule.source.days?routineDaysLabel(schedule.source.days):'Repeat days need review'} · {schedule.source.clock===null?'No time set':validReminderTime(schedule.source.clock)?schedule.source.clock:'Repeat time needs review'}{schedule.source.minutes?' · '+schedule.source.minutes+' min':''}</Text>
   {schedule.source.startDay&&schedule.source.startDay>=schedule.today&&<Text style={s.copy}>Starts {formatProjectDate(schedule.source.startDay)}</Text>}
   <Text style={s.copy}>Planned dates are not saved entries or alerts.</Text>
   {counts.needsReview>0&&<Text style={s.copy}>Needs review can include saved or planned dates.</Text>}
  </View>
  <View style={s.panel}>
   <Text accessibilityRole="header" style={s.section}>Choose a date</Text>
   <View accessibilityRole="radiogroup" accessibilityLabel="Upcoming routine dates" style={s.dateRows}>{Array.from({length:Math.ceil(schedule.days.length/columns)},(_,i)=>schedule.days.slice(i*columns,i*columns+columns)).map(group=><View key={group[0].day} style={s.dateRows}>
    <View style={s.grid}>{group.map(row=>{const tone=scheduleTone(row),chosen=row.day===selected;return <Pressable key={row.day} accessibilityRole="radio" testID={'routine-schedule-date-'+row.day} accessibilityLabel={formatProjectDate(row.day)+', '+scheduleLabel(row)+(row.clockNeedsReview?', time needs review':'')+(row.override?', individual time':'')} accessibilityState={{checked:chosen}} onPress={()=>onSelect(row.day)} style={[s.day,{backgroundColor:tone.surface,borderColor:chosen?tone.ink:tone.border},row.kind==='planned'&&!row.clockNeedsReview&&s.projected,chosen&&s.chosen]}><Text style={[s.dayNumber,{color:tone.ink}]}>{shortDate.format(new Date(row.day+'T00:00:00Z'))}</Text><Text style={[s.dayLabel,{color:tone.ink}]}>{scheduleLabel(row)}</Text>{row.clockNeedsReview&&<Text style={[s.dot,{color:tone.ink}]}>! time</Text>}{row.override&&<Text style={[s.dot,{color:tone.ink}]}>• exception</Text>}</Pressable>;})}</View>
    {detail&&group.some(row=>row.day===detail.day)&&<View testID="routine-schedule-detail" style={[s.detail,{backgroundColor:scheduleTone(detail).surface,borderColor:scheduleTone(detail).border}]}><Text style={[s.detailTitle,{color:scheduleTone(detail).ink}]}>{formatProjectDate(detail.day)}{detail.day===schedule.today?' · Today':''}</Text>
    <Text style={[s.copy,{color:scheduleTone(detail).ink}]}>{detail.kind==='saved'?'Saved occurrence · '+labels[detail.status!]:detail.kind==='planned'?'Expected by repeat pattern · not yet saved':detail.kind==='before'?'Before the saved routine start date.':detail.kind==='off'?'Not selected in the current repeat days.':detail.kind==='closed'?'Date is closed and no occurrence is saved.':'Start date or repeat days need review.'}</Text>
    {(detail.kind==='saved'||detail.kind==='planned')&&<Text style={[s.copy,{color:scheduleTone(detail).ink}]}>{detail.clockNeedsReview?'Time needs review · no alarm':detail.clockUnverified?'Saved time could not be verified':detail.clock??'No time set'}{detail.override?' · individual saved time (not the repeat time)':''}</Text>}
    </View>}
   </View>)}</View>
   <Text style={s.copy}>Day off is only for this routine, not a free-time estimate.</Text>
  </View>
 </>;
}
const styles=StyleSheet.create({root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,paddingBottom:24,gap:10},hero:{padding:14,borderRadius:12,borderWidth:1,borderColor:meaning.plan.border,backgroundColor:meaning.plan.surface,gap:6},scheduleHero:{padding:9,gap:3},scheduleHeading:{fontSize:20,lineHeight:25},scheduleSummary:{padding:10,gap:6},scheduleBig:{fontSize:21,lineHeight:27},scheduleStat:{minHeight:47,padding:5,gap:2},scheduleNum:{fontSize:16,lineHeight:21},scheduleStatLabel:{fontSize:11,lineHeight:15},kicker:{fontSize:11,letterSpacing:.5,fontWeight:'800',color:meaning.plan.ink},heading:{fontSize:23,lineHeight:28,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.secondary},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:9},action:{minHeight:44,alignItems:'center',justifyContent:'center'},range:{fontSize:11,color:blue.secondary,fontWeight:'700'},big:{fontSize:29,lineHeight:34,fontWeight:'800',color:meaning.care.ink},stats:{flexDirection:'row',gap:6},stat:{flex:1,minWidth:0,minHeight:54,padding:7,borderRadius:8,borderWidth:1,gap:3},num:{fontSize:18,fontWeight:'800'},statLabel:{fontSize:12,fontWeight:'700'},section:{fontSize:17,lineHeight:22,fontWeight:'800',color:blue.ink},dateRows:{gap:6},grid:{flexDirection:'row',gap:6},day:{flexBasis:'23%',flexGrow:1,maxWidth:'25%',minHeight:54,borderWidth:2,borderRadius:8,paddingVertical:6,paddingHorizontal:3,alignItems:'center',justifyContent:'center',gap:2},chosen:{borderWidth:3},projected:{borderStyle:'dashed'},dayNumber:{fontSize:13,fontWeight:'800'},dayLabel:{fontSize:10,fontWeight:'700'},dot:{fontSize:9},detail:{borderWidth:1,borderRadius:9,padding:10,gap:4},detailTitle:{fontSize:15,fontWeight:'800'}});
