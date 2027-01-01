import {useEffect,useRef,useState} from 'react';
import {AppState,BackHandler,Keyboard,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {agendaSavedTaskQuery,formatProjectDate,laterAgendaClock,profileDayKey,agendaRecordReadStillMatches,type AgendaSavedTaskRange,type SavedTaskQuery,type AgendaRecordOpenSeed,type ProjectTaskRecord,type SavedTaskRow} from '@foundation/core';
import BlueHourHeader from './BlueHourHeader';
import ChatSavedTaskLookup from './ChatSavedTaskLookup';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Props={owner:string;today:string;zone:string;ready:boolean;onBack:()=>void;onOpen:(day:string)=>void;canOpen:(day:string)=>boolean;onOpenRecord?:(row:SavedTaskRow,guard:()=>boolean)=>Promise<boolean>};
export type LinkedAgendaRecordProps={seed:AgendaRecordOpenSeed;backLabel:'Chat'|'Card'|'Search'|'Reminders';read:(seed:AgendaRecordOpenSeed,signal:AbortSignal,guard:()=>boolean)=>Promise<ProjectTaskRecord>;onOpenDay?:(record:ProjectTaskRecord,guard:()=>boolean)=>Promise<boolean>};

const choices:{id:AgendaSavedTaskRange;label:string}[]=[
 {id:'all',label:'All saved dates'},{id:'past',label:'Past 30 days'},{id:'upcoming',label:'Today & later'},{id:'date',label:'One date'},
];
/** One transient form, one explicit read. A changed field cancels its open
 * result instead of presenting old matches under a new query. */
export default function AgendaSavedTaskFinder({owner,today,zone,ready,onBack,onOpen,canOpen,onOpenRecord,linkedRecord}:Props&{linkedRecord?:LinkedAgendaRecordProps}){
 const scope=JSON.stringify([owner,today,zone]);
 const preserveFinder=!linkedRecord||linkedRecord.backLabel==='Search';
 return <View style={{flex:1}}>
  {preserveFinder&&<View style={{flex:1,...(linkedRecord?{display:'none' as const}:{})}} aria-hidden={!!linkedRecord} accessibilityElementsHidden={!!linkedRecord} importantForAccessibility={linkedRecord?'no-hide-descendants':'auto'}>
   <FinderForm key={scope} owner={owner} today={today} zone={zone} ready={ready} onBack={onBack} onOpen={onOpen} canOpen={canOpen} onOpenRecord={onOpenRecord} visible={!linkedRecord}/>
  </View>}
  {linkedRecord&&<LinkedRecordForm key={scope+':'+linkedRecord.seed.selected.link.occurrenceId} owner={owner} today={today} zone={zone} ready={ready} onBack={onBack} onOpen={onOpen} canOpen={canOpen} linked={linkedRecord}/>}
 </View>;
}
/** Exact saved-record mode of the existing Agenda finder. Same owner/ID
 * reader as Cards and X; there is no name search or second task store. */
function LinkedRecordForm({owner,today,zone,ready,onBack,canOpen,linked}:Props&{linked:LinkedAgendaRecordProps}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const {seed,backLabel}=linked,latest=useRef(linked);latest.current=linked;
 const routine='source'in seed&&seed.row.kind==='routine';
 const back=useRef(onBack);back.current=onBack;
 const scopeCurrent=ready&&owner===seed.owner&&today===seed.today&&zone===seed.zone&&profileDayKey(new Date(),zone)===today;
 const [attempt,setAttempt]=useState(0),[record,setRecord]=useState<ProjectTaskRecord|null>(null),[loading,setLoading]=useState(true),[problem,setProblem]=useState(false),[opening,setOpening]=useState(false);
 const live=useRef({scopeCurrent,seed,record,attempt});live.current={scopeCurrent,seed,record,attempt};
 const generation=useRef(0),mounted=useRef(false),openingRef=useRef(false);
 const refresh=()=>{++generation.current;setRecord(null);setProblem(false);setLoading(true);setAttempt(n=>n+1);};
 useEffect(()=>{
  mounted.current=true;
  const native=Platform.OS==='web'?null:BackHandler.addEventListener('hardwareBackPress',()=>{back.current();return true;});
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();back.current();}};
  if(Platform.OS==='web'&&typeof window!=='undefined')window.addEventListener('keydown',escape);
  return()=>{mounted.current=false;++generation.current;native?.remove();if(Platform.OS==='web'&&typeof window!=='undefined')window.removeEventListener('keydown',escape);};
 },[]);
 useEffect(()=>{
  if(!scopeCurrent){++generation.current;setRecord(null);setLoading(false);setProblem(true);return;}
  const controller=new AbortController(),serial=++generation.current;
  const guard=()=>mounted.current&&generation.current===serial&&!controller.signal.aborted&&live.current.seed===seed&&live.current.scopeCurrent&&profileDayKey(new Date(),zone)===today;
  setRecord(null);setProblem(false);setLoading(true);
  const timeout=setTimeout(()=>{if(guard()){setProblem(true);setLoading(false);controller.abort();}},12000);
  void latest.current.read(seed,controller.signal,guard).then(value=>{
    if(!guard())return;
    if(!agendaRecordReadStillMatches(seed,value,owner)){setProblem(true);return;}
    setRecord(value);
  }).catch(()=>{if(guard())setProblem(true);}).finally(()=>{clearTimeout(timeout);if(guard())setLoading(false);});
  return()=>{++generation.current;clearTimeout(timeout);controller.abort();};
 },[scopeCurrent,seed,attempt,owner,today,zone]);
 // A peer edit, foreground or visibility change invalidates the old
 // displayed record before checking the exact same reference again.
 useEffect(()=>{
  const storage=(event:StorageEvent)=>{if(event.key===`@lifequest/project-cards/v1/${owner}`||event.key===null)refresh();};
  const visible=()=>{if(document.visibilityState==='visible')refresh();};
  const sub=AppState.addEventListener('change',state=>{if(state==='active')refresh();});
  if(Platform.OS==='web'&&typeof window!=='undefined'){window.addEventListener('storage',storage);document.addEventListener('visibilitychange',visible);}
  return()=>{sub.remove();if(Platform.OS==='web'&&typeof window!=='undefined'){window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',visible);}};
 },[owner]);
 const shown=scopeCurrent&&record?.detail&&agendaRecordReadStillMatches(seed,record,owner)?record:null;
 const current=shown?.read.current,detail=shown?.detail;
 const tone=current?.status==='done'?semantic.done:current?.status==='skipped'?semantic.muted:semantic.plan;
 const statusLabel=(value:SavedTaskRow['status'])=>value==='done'?'Checked off':value==='skipped'?'Skipped':'Pending';
 const status=current?statusLabel(current.status):'Pending';
 const routineClock=detail?.routine?(detail.at?'Saved occurrence time: '+laterAgendaClock({at:detail.at,clock:detail.clock,day:current!.day},zone):detail.clock?'Saved clock: '+detail.clock+' · no verified instant':'No clock saved for this occurrence')+(detail.routine.clockOverride?' · individual time':''):null;
 const openDay=async()=>{
  if(!shown||!current||!canOpen(current.day)||!linked.onOpenDay||openingRef.current)return;
  const expected=shown,serial=generation.current;
  const guard=()=>mounted.current&&openingRef.current&&generation.current===serial&&live.current.record===expected&&live.current.scopeCurrent&&profileDayKey(new Date(),zone)===today;
  openingRef.current=true;setOpening(true);
  try{const ok=await latest.current.onOpenDay?.(shown,guard);if(!ok&&guard()){setRecord(null);setProblem(true);}}
  catch{if(guard()){setRecord(null);setProblem(true);}}
  finally{openingRef.current=false;if(mounted.current)setOpening(false);}
 };
 const button=(label:string,run:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={run} style={[primary?buttons.primary:buttons.tile,s.primary,disabled&&s.disabled]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View style={s.root} testID="agenda-saved-task-finder">
  <BlueHourHeader title="Agenda record" back={{label:backLabel,onPress:onBack}}/>
  <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   <View style={s.hero} testID="linked-agenda-record">
    <Text style={s.kicker}>YOUR SAVED AGENDA · {routine?'ROUTINE':'ONE-OFF'}</Text>
    <Text accessibilityRole="header" style={s.title}>{routine?'Exact saved routine day':'Exact saved task'}</Text>
    <Text style={s.copy}>{routine?'Read only. This is one real saved occurrence, not a predicted repeat or another routine with the same name.':'Read only. This opens the '+('original'in seed?'linked':'selected')+' occurrence, not another task with the same name.'}</Text>
   </View>
   {!scopeCurrent?<View style={s.form}><Text accessibilityRole="alert" style={s.warning}>Your account or calendar changed. Return to {backLabel} and reopen the current reference.</Text></View>:
    loading?<View style={s.form}><Text accessibilityLiveRegion="polite" style={s.copy}>Checking the exact Agenda record…</Text></View>:
    !shown||!current||!detail?<View style={s.form}><Text accessibilityRole="alert" style={s.warning}>{problem?(routine?'Couldn’t verify the same saved record. Return and refresh the selected routine if it changed.':'Couldn’t verify the same saved record. Return and refresh the linked status if the task or card changed.'):'The saved task is unavailable.'}</Text>{button('Retry exact record',refresh,opening)}</View>:
    <View style={[s.form,s.record,{backgroundColor:tone.surface,borderColor:tone.border}]} testID={'linked-agenda-occurrence-'+shown.read.link.occurrenceId}>
     <Text accessibilityRole="header" style={[s.title,{color:tone.ink}]}>{current.title}</Text>
     <Text style={[s.recordDate,{color:tone.ink}]}>{formatProjectDate(current.day)} · {routine?'Original: ':''}{status}{current.archived?' · Archived':''}</Text>
     {detail.routine?<><Text style={[s.copy,{color:tone.ink}]}>{routineClock}</Text>
      <Text style={[s.copy,{color:tone.ink}]}>Current routine settings: {detail.minutes===null?'No estimate saved':detail.minutes+' min'} · Effort {detail.effort}/5{detail.important?' · Important':''}</Text>
      {current.day<today&&<Text style={[s.copy,{color:tone.ink}]}>{detail.routine.correction?'Personal correction: '+statusLabel(detail.routine.correction.reportedStatus)+' · original stays above':'No personal correction saved.'}</Text>}
      <Text style={[s.hint,{color:tone.ink}]}>The current series estimate is not a record of time spent on this day.</Text></>:<Text style={[s.copy,{color:tone.ink}]}>{laterAgendaClock({at:detail.at,clock:detail.clock,day:current.day},zone)} · {detail.minutes===null?'No estimate saved':detail.minutes+' min'} · Effort {detail.effort}/5{detail.important?' · Important':''}</Text>}
     {'original'in seed?<Text style={[s.copy,{color:tone.ink}]}>Linked from: {seed.original.title}</Text>:<Text style={[s.copy,{color:tone.ink}]}>{backLabel==='Reminders'?'Selected from your saved reminder plan. Opening this record does not change alerts.':'Selected from saved tasks.'}</Text>}
     {(current.title!==shown.read.link.titleAtLink||current.day!==shown.read.link.dayAtLink)&&<Text style={[s.copy,{color:tone.ink}]}>Originally linked: {shown.read.link.titleAtLink} · {formatProjectDate(shown.read.link.dayAtLink)}</Text>}
     {current.archived&&<Text style={[s.copy,{color:tone.ink}]}>Archived history. The original saved result is retained.</Text>}
     {'source'in seed&&(!routine&&seed.row.corrected_status||seed.row.carried_on)&&<Text style={[s.copy,{color:tone.ink}]}>Original saved status only. Open full saved day for later personal corrections or carry history.</Text>}
     <Text style={[s.hint,{color:tone.ink}]}>Verified when opened. Refresh if you change it elsewhere.</Text>
     {button('Refresh exact record',refresh,opening)}
     {linked.onOpenDay&&canOpen(current.day)&&button('Open full saved day',()=>void openDay(),opening,true)}
    </View>}
   <Text style={s.note}>Nothing was marked, moved, edited or rewarded. Back returns to {backLabel}.</Text>
  </ScrollView>
 </View>;
}
function FinderForm({owner,today,zone,ready,onBack,onOpen,canOpen,onOpenRecord,visible=true}:Props&{visible?:boolean}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art),serial=useRef(0);
 const [term,setTerm]=useState(''),[range,setRange]=useState<AgendaSavedTaskRange>('all'),[day,setDay]=useState(today);
 const [request,setRequest]=useState<{query:SavedTaskQuery;serial:number}|null>(null),[error,setError]=useState('');
 const current=ready&&profileDayKey(new Date(),zone)===today;
 useEffect(()=>{if(!current)setRequest(null);},[current]);
 const clear=()=>{setRequest(null);setError('');};
 const submit=()=>{
  if(!current)return;
  const query=agendaSavedTaskQuery(term,today,range,day);
  if(!query){setRequest(null);setError(term.trim().length<2?'Enter at least two characters from the saved task name.':'Choose a valid task name and date from the past 30 days through 365 days ahead.');return;}
  Keyboard.dismiss();setError('');setRequest({query,serial:++serial.current});
 };
 return <View style={s.root} testID={visible?'agenda-saved-task-finder':undefined}>
  <BlueHourHeader title="Find a task" back={{label:'Agenda',onPress:onBack}}/>
  <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {!request&&<><View style={s.hero}><Text style={s.kicker}>YOUR SAVED AGENDA</Text><Text accessibilityRole="header" style={s.title}>Find the day you need</Text>
    <Text style={s.copy}>Search part of a task name, from 30 days ago through 365 days ahead. Open the actual saved day to review it.</Text></View>
   <View style={s.form}>
    <Text style={s.label}>Task name</Text>
    <TextInput accessibilityLabel="Search saved task names" placeholder="e.g. chapter, test, tuition" placeholderTextColor={blue.secondary}
      maxLength={120} value={term} editable={current} onChangeText={v=>{setTerm(v);clear();}} onSubmitEditing={submit} returnKeyType="search" style={s.input}/>
    <Text style={s.label}>Search dates</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="Saved task date range" style={s.choices}>
     {choices.map(c=><Pressable key={c.id} accessibilityRole="radio" accessibilityLabel={c.label} accessibilityState={{checked:range===c.id,disabled:!current}} disabled={!current}
      onPress={()=>{setRange(c.id);clear();}} style={[s.choice,range===c.id&&s.chosen]}>
      <Text style={[s.choiceText,range===c.id&&s.chosenText]}>{range===c.id?'✓ ':''}{c.label}</Text></Pressable>)}
    </View>
    {range==='date'&&<View style={s.dateField}><Text style={s.label}>Exact date (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Saved task search date" maxLength={10}
      autoCapitalize="none" value={day} editable={current} onChangeText={v=>{setDay(v);clear();}} style={s.input} placeholder="YYYY-MM-DD"/></View>}
    <Text style={s.hint}>Profile date: {formatProjectDate(today)} · {zone}</Text>
    {!current&&<Text accessibilityRole="alert" style={s.warning}>Your Agenda or calendar cannot be verified right now. Return to Agenda and refresh before searching.</Text>}
    {!!error&&<Text accessibilityRole="alert" style={s.warning}>{error}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel="Search saved tasks" accessibilityState={{disabled:!current}} disabled={!current} onPress={submit}
      style={({pressed})=>[buttons.primary,s.primary,!current&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>Search saved tasks</Text></Pressable>
   </View></>}
   {request&&<ChatSavedTaskLookup key={request.serial} owner={owner} today={today} zone={zone} query={request.query} matchMode="contains"
    ready={current} onClose={()=>setRequest(null)} onOpen={onOpen} canOpen={canOpen} onOpenRecord={onOpenRecord}/>}
   {!request&&<Text style={s.note}>Only existing saved entries are searched. Uncreated future routines, notes and other people’s records are not included. Nothing is changed.</Text>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},content:{padding:12,paddingBottom:30,gap:10},
 hero:{backgroundColor:semantic.plan.surface,borderRadius:12,borderWidth:1,borderColor:semantic.plan.border,padding:12,gap:5},
 kicker:{color:semantic.plan.ink,fontSize:10,fontWeight:'800',letterSpacing:1},title:{fontSize:21,lineHeight:25,fontWeight:'800',color:blue.ink},
 copy:{fontSize:14,lineHeight:20,color:blue.secondary},form:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},
 label:{color:blue.ink,fontSize:13,fontWeight:'800'},input:{backgroundColor:'#fffbf0',minHeight:44,paddingHorizontal:10,borderColor:blue.paperBorder,borderWidth:1,borderRadius:7,fontSize:15,color:blue.ink},
 choices:{flexDirection:'row',flexWrap:'wrap',gap:6},choice:{minHeight:44,width:'48%',borderRadius:6,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:semantic.muted.surface,justifyContent:'center',paddingHorizontal:8},
 chosen:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},choiceText:{color:semantic.muted.ink,fontSize:12,fontWeight:'700'},chosenText:{color:semantic.care.ink,fontWeight:'800'},
 hint:{fontSize:11,lineHeight:16,color:blue.secondary},dateField:{gap:6},warning:{fontSize:13,lineHeight:18,color:semantic.pending.ink,backgroundColor:semantic.pending.surface,padding:8,borderRadius:6},
 primary:{minHeight:48,justifyContent:'center',alignItems:'center',paddingHorizontal:10,borderRadius:7},disabled:{opacity:.5},
 record:{gap:9},recordDate:{fontSize:15,fontWeight:'800',lineHeight:22},note:{fontSize:12,lineHeight:18,color:blue.cream,paddingHorizontal:5}
});
