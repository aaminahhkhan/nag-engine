import {useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {AppState,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,monthPlanDays,MONTH_PLAN_PAGE_LIMIT,parseLaterAgendaPage,parseMonthRoutineSummary,profileDayKey,projectHorizonRange,type EditableTask,type HomeTaskItem,type LaterAgendaCursor,type LaterAgendaRow,type MonthPlanDay,type MonthRoutineDay,type ProjectCard,type ProtectedTime} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {isAppForeground} from '../lib/notifications';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Props={active:boolean;owner:string;today:string;zone:string;ready:boolean;tasks:readonly HomeTaskItem[];routines:readonly EditableTask[];cards:readonly ProjectCard[];protectedRows:readonly ProtectedTime[];revision?:number;verify:()=>Promise<boolean>;onOpen:(date:string)=>void};
type Result={key:string;rows:MonthPlanDay[];laterVerified:boolean;routineVerified:boolean};
const dayLabel=(day:string)=>formatProjectDate(day);
const visibleApp=()=>isAppForeground()&&(typeof document==='undefined'||document.visibilityState!=='hidden');
/** No monthly write or guessed recurring attendance. Reuse the existing
 * owner-bound read-only later task pages and exact day routes. */
export default function MonthPlanPanel(props:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [week,setWeek]=useState(0),[reload,setReload]=useState(0),[foreground,setForeground]=useState(visibleApp);
 const [result,setResult]=useState<Result|null>(null),[failed,setFailed]=useState(false),[opening,setOpening]=useState(false);
 const sourceBytes=useMemo(()=>JSON.stringify([props.tasks,props.routines,props.cards,props.protectedRows,props.revision]),[props.tasks,props.routines,props.cards,props.protectedRows,props.revision]);
 const key=JSON.stringify([props.owner,props.today,props.zone,sourceBytes,reload,props.active,props.ready,foreground]);
 const live=useRef({props,key});live.current={props,key};
 const generation=useRef(0),openLock=useRef(false);
 const range=projectHorizonRange(props.today,'next30');
 const current=()=>live.current.key===key&&live.current.props.ready&&live.current.props.active&&visibleApp()&&profileDayKey(new Date(),props.zone)===props.today;
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 useEffect(()=>{
  const update=()=>setForeground(visibleApp());const chunk=AppState.addEventListener('change',update);
  if(typeof document!=='undefined')document.addEventListener('visibilitychange',update);
  return()=>{chunk.remove();if(typeof document!=='undefined')document.removeEventListener('visibilitychange',update);};
 },[]);
 const readLater=async(signal:AbortSignal,valid:()=>boolean):Promise<LaterAgendaRow[]|null>=>{
  const client=supabase;if(!client||!range)return null;
  const laterRange={start:new Date(Date.parse(props.today+'T00:00:00Z')+7*86400000).toISOString().slice(0,10),end:range.end};
  const pass=async()=>{
   let cursor:LaterAgendaCursor|null=null;const rows:LaterAgendaRow[]=[];
   for(let i=0;i<MONTH_PLAN_PAGE_LIMIT;i++){
    if(!valid()||signal.aborted)return null;
    const auth=await client.auth.getSession();
    if(!valid()||signal.aborted||auth.error||auth.data.session?.user.id!==props.owner)return null;
    const {data,error}=await client.rpc('later_agenda_snapshot',{expected_owner:props.owner,expected_today:props.today,expected_zone:props.zone,start_day:laterRange.start,end_day:laterRange.end,after_day:cursor?.day??null,after_id:cursor?.id??null}).abortSignal(signal);
    if(!valid()||signal.aborted||error)return null;
    const page=parseLaterAgendaPage(data,props.owner,props.today,props.zone,laterRange,cursor);
    if(!page||page.rows.some(r=>rows.some(old=>old.id===r.id)))return null;
    rows.push(...page.rows);
    if(!page.hasMore)return rows;
    const last=page.rows.at(-1);if(!last)return null;cursor={day:last.day,id:last.id};
   }
   return null;
  };
  try{
   const first=await pass();if(!first)return null;
   // The existing RPC has cursor order but no range version. Re-read the
   // complete bounded list to catch changed pages rather than joining a
   // silently partial month. Never present excess data as a zero count.
   const second=await pass(),auth=await client.auth.getSession();
   return valid()&&!signal.aborted&&!auth.error&&auth.data.session?.user.id===props.owner&&second&&JSON.stringify(first)===JSON.stringify(second)?second:null;
  }catch{return null;}
 };
 const readRoutines=async(signal:AbortSignal,valid:()=>boolean):Promise<MonthRoutineDay[]|null>=>{
  const client=supabase;if(!client||!valid()||signal.aborted)return null;
  try{
   const before=await client.auth.getSession();if(!valid()||signal.aborted||before.error||before.data.session?.user.id!==props.owner)return null;
   const {data,error}=await client.rpc('month_routine_summary',{expected_owner:props.owner,expected_today:props.today,expected_zone:props.zone}).abortSignal(signal);
   const after=await client.auth.getSession();
   return valid()&&!signal.aborted&&!error&&!after.error&&after.data.session?.user.id===props.owner?parseMonthRoutineSummary(data,props.owner,props.today,props.zone):null;
  }catch{return null;}
 };
 useEffect(()=>{
  const g=++generation.current,controller=new AbortController();
  setResult(null);setFailed(false);setOpening(false);openLock.current=false;
  const valid=()=>generation.current===g&&current();
  const timer=setTimeout(()=>controller.abort(),18000);
  if(valid()&&range){
   void (async()=>{
    try{
     if(!await live.current.props.verify()||!valid()){if(valid())setFailed(true);return;}
     const [later,routineSummary]=await Promise.all([readLater(controller.signal,valid),readRoutines(controller.signal,valid)]);
     if(!valid())return;
     if(!await live.current.props.verify()||!valid()){if(valid())setFailed(true);return;}
     const rows=monthPlanDays(props.today,props.zone,props.tasks,later,props.cards,props.protectedRows,routineSummary);
     if(!rows){setFailed(true);return;}setResult({key,rows,laterVerified:later!==null,routineVerified:routineSummary!==null});
    }catch{if(valid())setFailed(true);}finally{clearTimeout(timer);}
   })();
  }else clearTimeout(timer);
  return()=>{++generation.current;controller.abort();clearTimeout(timer);openLock.current=false;};
 },[key]);
 const shown=result?.key===key&&current()?result:null;
 const move=(next:number)=>{setWeek(next);scroll.current?.scrollTo({y:0,animated:false});};
 const open=async(day:string)=>{
  if(!shown||openLock.current||!shown.rows.some(row=>row.day===day)||!current())return;
  const g=generation.current;openLock.current=true;setOpening(true);
  try{
   if(!await live.current.props.verify()||g!==generation.current||!current()){if(g===generation.current){setResult(null);setFailed(true);}return;}
   // Canonical daily destination independently verifies its own actual
   // sources; no month counts or guessed times are carried into it.
   live.current.props.onOpen(day);
  }catch{if(g===generation.current){setResult(null);setFailed(true);}}
  finally{if(g===generation.current){openLock.current=false;setOpening(false);}}
 };
 const button=(label:string,run:()=>void,disabled=false,primary=false,visibleLabel=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={run} style={[s.button,primary?buttons.primary:buttons.tile,disabled&&s.disabled]}><Text style={buttons.label}>{visibleLabel}</Text></Pressable>;
 const count=(n:number,label:string,plural=label+'s')=>n+' '+(n===1?label:plural);
 return <View style={s.root} testID="month-life-overview">
  {shown&&<View style={s.navigation}>
    {button('Previous seven dates',()=>move(week-1),week===0||opening,false,'‹ Previous 7')}
    <Text style={s.pageLabel} accessibilityLiveRegion="polite">{week+1} / 5</Text>
    {button('Next seven dates',()=>move(week+1),week===4||opening,false,'Next 7 ›')}
   </View>}
  <ScrollView ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
  <View style={s.hero}><Text style={s.kicker}>YOUR SAVED PLAN · READ ONLY</Text><Text accessibilityRole="header" style={s.heading}>Your next 30 days</Text>
   {!!range&&<Text style={s.date}>{dayLabel(range.start)} – {dayLabel(range.end)}</Text>}
   <Text style={s.copy}>{props.zone} · Today and the next 29 profile dates. Open any date for the saved details.</Text>
  </View>
  {!shown?<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>{failed||!props.ready||!foreground?'Saved dates could not be verified. Reload when ready.':'Checking your saved dates…'}</Text>{button('Refresh saved dates',()=>setReload(n=>n+1),!props.ready||!foreground,true)}</View>:<>
   <View style={s.paper}>
    {shown.laterVerified&&shown.routineVerified?<Text accessibilityLiveRegion="polite" style={s.status}>Verified saved dates</Text>:<>
      {!shown.laterVerified&&<Text accessibilityLiveRegion="polite" style={s.status}>Later task starts could not be verified.</Text>}
      {!shown.routineVerified&&<Text accessibilityLiveRegion="polite" style={s.status}>Later routine starts could not be verified.</Text>}
    </>}
    <Text style={s.copy}>First seven dates: saved task entries. Later dates separate one-off starts, repeating plans and saved routine entries (all statuses). Plans are not new occurrences. Active-card dates, advisory roadmap targets and protected windows count separately. Open the date for earlier windows, private reminders and prayer times. This is not remaining workload or free time; refresh to check changes.</Text>
    {button('Refresh saved dates',()=>setReload(n=>n+1),opening,!shown.laterVerified||!shown.routineVerified)}
   </View>
   {shown.rows.slice(week*7,week*7+7).map(row=>{
    const routine=row.routine;
    const hasOther=!!(row.study||row.deadlines||row.protected||row.checkIns||row.targets||row.unresolvedProtected||routine?.planned||routine?.saved||routine?.unresolved);
    const unknown=row.tasks===null||!row.near&&routine==null;
    const hasKnown=!!row.tasks||hasOther;
    return <View key={row.day} testID={'month-day-'+row.day} style={[s.paper,!hasKnown&&!unknown&&s.quietDay]}>
    <Text accessibilityRole="header" style={s.day}>{dayLabel(row.day)}{row.day===props.today?' · Today':''}</Text>
    <View style={s.chips}>
     {(row.tasks===null||row.tasks>0)&&<View style={[s.chip,s.task]}><Text style={s.taskText}>{row.tasks===null?'Task starts unavailable':count(row.tasks,row.near?'saved task entry':'one-off task start',row.near?'saved task entries':'one-off task starts')}</Text></View>}
     {!row.near&&routine==null&&<View style={[s.chip,s.deadline]}><Text style={s.deadlineText}>Routine starts unavailable</Text></View>}
     {!!routine?.planned&&<View style={[s.chip,s.routine]}><Text style={s.routineText}>{count(routine.planned,'repeating plan')}</Text></View>}
     {!!routine?.saved&&<View style={[s.chip,s.task]}><Text style={s.taskText}>{count(routine.saved,'saved routine entry','saved routine entries')}{routine.exceptions?' · '+count(routine.exceptions,'exception'):''}</Text></View>}
     {!!routine?.unresolved&&<View style={[s.chip,s.deadline]}><Text style={s.deadlineText}>{count(routine.unresolved,'routine needs review','routines need review')}</Text></View>}
     {!!row.study&&<View style={[s.chip,s.study]}><Text style={s.studyText}>{count(row.study,'study session')}</Text></View>}
     {!!row.deadlines&&<View style={[s.chip,s.deadline]}><Text style={s.deadlineText}>{count(row.deadlines,'deadline')}</Text></View>}
     {!!row.protected&&<View style={[s.chip,s.care]}><Text style={s.careText}>{count(row.protected,'protected window')}</Text></View>}
     {!!row.targets&&<View style={[s.chip,s.routine]}><Text style={s.routineText}>{count(row.targets,'roadmap target')}</Text></View>}
     {!!row.checkIns&&<View style={[s.chip,s.care]}><Text style={s.careText}>{count(row.checkIns,'check-in')}</Text></View>}
     {!!row.unresolvedProtected&&<View style={[s.chip,s.deadline]}><Text style={s.deadlineText}>{count(row.unresolvedProtected,'protected clock needs review','protected clocks need review')}</Text></View>}
    </View>
    {!hasKnown&&<Text style={s.quietCopy}>{unknown?'No other counted records.':'No records in the counted sources.'}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={'Open saved date '+dayLabel(row.day)} accessibilityState={{disabled:opening}} disabled={opening} onPress={()=>void open(row.day)} style={[s.open,opening&&s.disabled]}><Text style={s.openText}>Open saved date →</Text></Pressable>
   </View>;})}
  </>}
 </ScrollView></View>;
}
const styles=StyleSheet.create({
 root:{flex:1},content:{padding:12,paddingBottom:28,gap:10},hero:{padding:14,borderRadius:12,gap:5,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1},
 kicker:{fontSize:11,fontWeight:'800',letterSpacing:1,color:semantic.plan.ink},heading:{fontSize:23,lineHeight:28,fontWeight:'800',color:blue.ink},date:{fontSize:15,lineHeight:21,fontWeight:'800',color:semantic.plan.ink},
 copy:{fontSize:13,lineHeight:19,color:blue.ink},paper:{padding:12,borderRadius:12,gap:8,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1},
 status:{fontSize:14,fontWeight:'800',color:blue.ink},day:{fontSize:16,fontWeight:'800',color:blue.ink},chips:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{borderWidth:1,borderRadius:7,padding:6},
 task:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},taskText:{color:semantic.muted.ink,fontSize:12,fontWeight:'700'},
 routine:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},routineText:{color:semantic.plan.ink,fontSize:12,fontWeight:'700'},
 study:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},studyText:{color:semantic.plan.ink,fontSize:12,fontWeight:'700'},
 deadline:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},deadlineText:{color:semantic.pending.ink,fontSize:12,fontWeight:'700'},
 care:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},careText:{color:semantic.care.ink,fontSize:12,fontWeight:'700'},
 quietDay:{gap:3,paddingVertical:8},quietCopy:{fontSize:13,lineHeight:19,color:semantic.muted.ink},
 navigation:{paddingHorizontal:12,paddingVertical:6,borderBottomWidth:1,borderBottomColor:blue.tileBorder,backgroundColor:blue.night,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},pageLabel:{fontSize:13,fontWeight:'700',color:blue.cream},
 button:{flexShrink:1,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},disabled:{opacity:.5},
 open:{minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingRight:8},openText:{fontSize:14,fontWeight:'800',color:semantic.paperLink}
});
