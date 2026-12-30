import {useEffect,useRef,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,matchingRoutineCalendarSources,parseLiveRoutineCalendarSources,profileDayKey,routineCalendarChoicesDistinct,routineDaysLabel,sameRoutineCalendarSources,validReminderTime,type EditableTask,type RoutineCalendarCandidate,type RoutineCalendarSeed} from '@foundation/core';
import {supabase} from '../lib/supabase';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import RoutineHistoryScreen from './RoutineHistoryScreen';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Props={seed:RoutineCalendarSeed;owner:string;today:string;zone:string;ready:boolean;blocked?:boolean;routines:readonly EditableTask[];onClose:()=>void};
/** Actual read-only route from X. Only the complete verified local/remote
 * match set is displayed. Uses the ordinary Calendar/History reader once
 * the exact series has been selected; no shadow database or mutation. */
export default function RoutineCalendarLookupScreen(props:Props){
 const {seed,owner,today,zone,ready,blocked=false,routines,onClose}=props;
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [rows,setRows]=useState<RoutineCalendarCandidate[]|null>(null),[choice,setChoice]=useState<string|null>(null),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const alive=useRef(true),serial=useRef(0),locked=useRef(false),live=useRef(props);live.current=props;
 const scopeCurrent=()=>{const p=live.current;return p.owner===seed.owner&&p.today===seed.day&&p.zone===seed.zone&&profileDayKey(new Date(),p.zone)===seed.day;};
 const local=()=>matchingRoutineCalendarSources(live.current.routines,seed.query.title);
 const exact=(expected:RoutineCalendarCandidate[])=>{const current=local();return scopeCurrent()&&live.current.ready&&!!current&&sameRoutineCalendarSources(expected,current);};
 const currentScope=owner===seed.owner&&today===seed.day&&zone===seed.zone&&profileDayKey(new Date(),zone)===seed.day;
 const stale=!!rows&&ready&&!exact(rows);
 const current=rows?.find(r=>r.source.id===choice);
 const run=async(expected:RoutineCalendarCandidate[]|null,selected?:string)=>{
  if(locked.current)return;
  setError('');
  if(!scopeCurrent()||!live.current.ready||!supabase){setError('Your saved routines or profile calendar cannot be checked yet.');return;}
  const beforeRows=local();
  if(!beforeRows||expected&&!sameRoutineCalendarSources(expected,beforeRows)){setError('The saved matching routines changed or could not be verified. Check again.');return;}
  locked.current=true;setBusy(true);const id=++serial.current,controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  const isCurrent=()=>alive.current&&serial.current===id&&!controller.signal.aborted&&exact(beforeRows);
  try{
   const client=supabase,before=await client.auth.getSession();
   if(!isCurrent()||before.error||before.data.session?.user.id!==seed.owner)throw Error('Account changed');
   const {data,error}=await client.from('tasks').select('id,user_id,title,kind,effort,important,schedule_time,duration_min,recurrence,routine_start_date,offline_revision,archived_at')
    .eq('user_id',seed.owner).eq('kind','routine').is('archived_at',null).limit(501).abortSignal(controller.signal);
   const after=await client.auth.getSession(),verified=parseLiveRoutineCalendarSources(data,seed.owner,seed.query.title);
   if(!isCurrent()||error||after.error||after.data.session?.user.id!==seed.owner||!verified||!sameRoutineCalendarSources(beforeRows,verified))throw Error('Changed routines');
   if(selected&&!verified.some(r=>r.source.id===selected))throw Error('Invalid choice');
   setRows(verified);setChoice(selected??(verified.length===1?verified[0].source.id:null));
  }catch{if(alive.current&&serial.current===id){setRows(null);setChoice(null);setError('Could not verify the exact saved routines. Nothing was changed. Refresh Agenda if the saved list changed.');}}
  finally{clearTimeout(timer);if(serial.current===id){locked.current=false;if(alive.current)setBusy(false);}}
 };
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;++serial.current;locked.current=false;};},[]);
 // Read the opening scope, and allow an explicit retry (or initial profile
 // readiness) without silently broadening an already-reviewed match set.
 useEffect(()=>{if(ready&&currentScope&&!rows&&!locked.current)void run(null);},[attempt,ready,currentScope]);
 useEffect(()=>{if(Platform.OS==='web'||current)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true;});return()=>sub.remove();},[current,onClose]);
 const reload=()=>{++serial.current;locked.current=false;setBusy(false);setRows(null);setChoice(null);setError('');setAttempt(n=>n+1);};
 if(current&&rows&&currentScope&&!stale){
  const multiple=rows.length>1;
  return <RoutineHistoryScreen key={current.source.id} owner={seed.owner} today={seed.day} zone={seed.zone} source={current.source} ready={ready&&exact(rows)} initialMode={seed.query.mode} initialPeriod={seed.query.window} backLabel={multiple?'Back to routine choices':'Back to Chat'} backVisibleLabel={multiple?'Choices':'Chat'} onClose={multiple?()=>setChoice(null):onClose}/>;
 }
 const action=(label:string,handler:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={handler} style={({pressed})=>[s.action,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View style={s.root} testID="chat-routine-calendar-lookup">
  <BlueHourHeader title="Routine records" back={{label:'Back to Chat',visibleLabel:'Chat',onPress:onClose}}/>
  <ScrollView contentContainerStyle={s.content}>
   <View style={s.hero}><QuestArtBadge id="agenda" tone={semantic.plan}/><View style={s.fill}><Text style={s.kicker}>{seed.query.mode==='history'?'SAVED ROUTINE HISTORY':'UPCOMING ROUTINE CALENDAR'}</Text><Text accessibilityRole="header" style={s.title}>{seed.query.title}</Text><Text style={s.copy}>{seed.query.window} dates · {seed.zone}. Nothing is edited or marked here.</Text></View></View>
   {!currentScope?<View style={s.paper}><Text accessibilityRole="alert" style={s.heading}>Your profile calendar changed.</Text><Text style={s.copy}>Return to Chat and ask for the current dates.</Text></View>:
   blocked&&!ready?<View style={s.warning}><Text accessibilityRole="alert" style={s.heading}>Live Agenda is unavailable.</Text><Text style={s.copy}>Return to Chat and open Agenda to refresh. No saved dates have been assumed.</Text></View>:
   busy||!ready?<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>{busy?'Checking the exact saved routine…':'Waiting for your saved routine list…'}</Text></View>:
   error||stale?<View style={s.warning}><Text accessibilityRole="alert" style={s.heading}>{stale?'The saved matching routines changed':error}</Text>{action('Check saved routines again',reload)}</View>:
   rows?.length===0?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>No active routine matches that exact name.</Text><Text style={s.copy}>A missing match is not a missed day. Check the saved name in Agenda.</Text></View>:
   rows&&!routineCalendarChoicesDistinct(rows)?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>These saved routines look identical.</Text><Text style={s.copy}>Open the ordinary routine list in Agenda to choose one. X won’t guess which series is yours.</Text></View>:
   rows&&rows.length>1?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>Choose the exact saved routine</Text><Text style={s.copy}>These routines have the same name. Read just one calendar or history.</Text>{rows.map(({source,effort,important})=>{const details=[source.days?routineDaysLabel(source.days):'Repeat days need review',source.clock===null?'No time set':validReminderTime(source.clock)?source.clock:'Time needs review ('+source.clock+')',source.minutes?source.minutes+' min':'No estimate','Effort '+effort+'/5',important?'Important':'Normal',source.startDay?'Starts '+formatProjectDate(source.startDay):'No verified start date'].join(' · ');return <Pressable key={source.id} accessibilityRole="button" accessibilityLabel={'Open saved routine: '+source.title+' · '+details} onPress={()=>void run(rows,source.id)} style={({pressed})=>[s.choice,pressed&&buttons.pressed]}><Text style={s.choiceTitle}>{source.title}</Text><Text style={s.copy}>{details}</Text><Text style={s.link}>Open {seed.query.mode==='history'?'history':'calendar'} ›</Text></Pressable>;})}</View>:null}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,gap:10,paddingBottom:24},hero:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:10,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},fill:{flex:1,minWidth:0,gap:4},kicker:{fontSize:10,letterSpacing:.6,color:semantic.plan.ink,fontWeight:'800'},title:{fontSize:20,lineHeight:25,color:semantic.plan.ink,fontWeight:'800'},copy:{fontSize:13,lineHeight:19,color:blue.ink},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderRadius:10,borderWidth:1,padding:12,gap:9},heading:{fontSize:17,lineHeight:23,color:blue.ink,fontWeight:'800'},warning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:9,padding:12,gap:10},action:{...art.primary,minHeight:48,alignItems:'center',justifyContent:'center',padding:8},disabled:{opacity:.5},choice:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:10,minHeight:48,gap:5},choiceTitle:{fontSize:15,color:semantic.plan.ink,fontWeight:'800'},link:{fontSize:13,color:semantic.plan.ink,fontWeight:'800'}
});
