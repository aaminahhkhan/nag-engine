import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,laterRoutineClock,laterRoutineEnd,parseLaterRoutineDay,parseLaterRoutineContinuations,parseLaterOneOffContinuations,profileDayKey,type LaterRoutinePage,type LaterRoutineRow} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {theme} from '../theme/theme';

type Props={owner:string;today:string;zone:string;day:string;ready:boolean;revision:string};
export default function LaterRoutineDay({owner,today,zone,day,ready,revision}:Props){
 const s=usePaletteStyles(styles);
 return <View style={s.panel} testID="later-routine-day">
  <Text accessibilityRole="header" style={s.title}>Routine plans</Text>
  <RoutineSection {...{owner,today,zone,day,ready,revision}} continuations/>
  <RoutineSection {...{owner,today,zone,day,ready,revision}}/>
 </View>;
}
export function LaterOneOffContinuations(props:Props){
 const s=usePaletteStyles(styles);
 return <View style={s.panel} testID="later-one-off-panel">
  <Text accessibilityRole="header" style={s.title}>Earlier saved tasks</Text>
  <RoutineSection {...props} continuations oneOff/>
 </View>;
}
function RoutineSection({owner,today,zone,day,ready,revision,continuations=false,oneOff=false}:Props&{continuations?:boolean;oneOff?:boolean}){
 const subject=oneOff?'saved tasks':'routines';
 const interval=oneOff?'one-off task':'routine';
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [attempt,setAttempt]=useState(0),[result,setResult]=useState<{key:string;page:LaterRoutinePage}|null>(null),[failure,setFailure]=useState(''),[busy,setBusy]=useState(false),[limit,setLimit]=useState(4);
 const key=JSON.stringify([owner,today,zone,day,ready,revision,attempt,continuations,oneOff]);
 const current=useRef(key);current.current=key;
 const generation=useRef(0),locked=useRef(false);
 const verified=ready&&result?.key===key?result.page:null;
 const load=async(after:LaterRoutineRow|null=null)=>{
  if(locked.current||!ready||!supabase)return;
  locked.current=true;setBusy(true);setFailure('');
  const g=++generation.current;
  const live=()=>current.current===key&&generation.current===g;
  const sameCalendar=()=>profileDayKey(new Date(),zone)===today;
  try{
   const first=await supabase.auth.getSession();
   if(!live()||!sameCalendar()||first.error||first.data.session?.user.id!==owner)throw Error('Calendar changed');
   const args={expected_owner:owner,expected_today:today,expected_zone:zone,selected_day:day,after_id:after?.task_id??null,expected_fingerprint:after?verified?.fingerprint??null:null};
   const reply=continuations?await supabase.rpc(oneOff?'later_one_off_continuations':'later_routine_continuations',{...args,after_day:after?.day??null}):await supabase.rpc('later_routine_day',args);
   const final=await supabase.auth.getSession();
   if(!live()||!sameCalendar()||reply.error||final.error||final.data.session?.user.id!==owner)throw Error('Unverified routine plan');
   const cursor=after&&verified?{id:after.task_id,day:after.day,fingerprint:verified.fingerprint}:null;
   const page=continuations?(oneOff?parseLaterOneOffContinuations:parseLaterRoutineContinuations)(reply.data,owner,today,zone,day,cursor):parseLaterRoutineDay(reply.data,owner,today,zone,day,cursor);
   if(!page||after&&(!verified||verified.unresolved!==page.unresolved||page.rows.some(r=>verified.rows.some(old=>old.task_id===r.task_id&&old.day===r.day))))throw Error('Changed plan');
   if(live()){
    setResult({key,page:after&&verified?{...page,rows:[...verified.rows,...page.rows]}:page});
    if(after)setLimit(n=>n+8);
   }
  }catch{if(live()){setFailure(continuations?'Earlier '+interval+' times could not be verified. Refresh before relying on this list.':'Routine plans could not be verified. Refresh before relying on this list.');setResult(null);}}
  finally{if(live()){locked.current=false;setBusy(false);}}
 };
 useEffect(()=>{
  ++generation.current;locked.current=false;setResult(null);setFailure('');setBusy(false);setLimit(4);
  if(ready)void load();
  return()=>{++generation.current;locked.current=false;};
 },[key]);
 const refresh=()=>setAttempt(n=>n+1);
 const count=verified?.rows.length??0;
 // Sort only the displayed slice; page cursors always follow canonical IDs.
 const shown=verified?.rows.slice(0,limit).sort((a,b)=>(a.at&&b.at?Date.parse(a.at)-Date.parse(b.at):a.at?-1:b.at?1:0)||a.title.localeCompare(b.title))??[];
 return <View style={s.section} testID={oneOff?'later-one-off-continuations':continuations?'later-routine-continuations':'later-routine-starts'}>
  <Text accessibilityRole="header" style={s.sectionTitle}>{continuations?(oneOff?'Continues into this date':'From earlier dates'):'Starts on '+formatProjectDate(day)}</Text>
  <Text style={s.copy}>{continuations?'Earlier '+interval+' windows that extend into this date. Original planned time, not time worked.':'A repeating plan is not a saved task entry or a completion.'}</Text>
  {!verified?<><Text accessibilityLiveRegion="polite" style={s.copy}>{failure||(!ready?(continuations?'Earlier '+subject+' are unavailable.':'Routine plans are unavailable. This is not an empty result.'):(continuations?'Checking earlier '+subject+'…':'Checking routine plans…'))}</Text>{!!failure&&<Pressable accessibilityRole="button" onPress={refresh} style={[s.button,buttons.tile]}><Text style={buttons.label}>{continuations?'Reload earlier '+subject:'Reload routine plans'}</Text></Pressable>}</>:<>
   {!!verified.unresolved&&<View style={s.warning}><Text style={s.warningCopy}>{continuations?verified.unresolved+' earlier '+interval+' record'+(verified.unresolved===1?'':'s')+(verified.unresolved===1?' lacks':' lack')+' a verified date, time or length. No overnight interval assumed.':verified.unresolved+' routine'+(verified.unresolved===1?' needs':'s need')+' a saved start date or repeat days. Not projected here.'}</Text></View>}
   {!count?<Text style={s.copy}>{continuations?'No verified overnight '+interval+' windows.':'No verified routine starts on this date.'}</Text>:<>
    <Text style={s.copy}>{count}{verified.hasMore?'+':''} loaded · refresh to check changes</Text>
    {shown.map(row=>{
     const clock=laterRoutineClock(row,zone),warning=clock.startsWith('Time needs review');
     const label=row.kind==='plan'?'Repeating plan':row.kind==='exception'?'Saved exception':'Saved entry';
     const end=continuations?laterRoutineEnd(row,zone):null;
     return <View key={row.day+':'+row.task_id} style={[s.row,row.kind!=='plan'&&s.saved,warning&&s.warning]}>
      <Text style={[s.kicker,row.kind!=='plan'&&s.savedInk,warning&&s.warningInk]}>{label}{row.status?' · '+(row.status==='done'?'Completed':row.status==='skipped'?'Skipped':'Pending'):''}{row.important?' · Important':''}</Text>
      <Text style={[s.rowTitle,row.kind!=='plan'&&s.savedInk,warning&&s.warningInk]}>{row.title}</Text>
      <Text style={[s.kicker,row.kind!=='plan'&&s.savedInk,warning&&s.warningInk]}>{continuations&&end?'Until '+end.clock+(end.day!==day?' · '+formatProjectDate(end.day):''):clock+' · '+(row.minutes===null?'No length set':row.minutes+' min')+' · Effort '+row.effort+'/5'}</Text>
      {continuations&&<Text style={[s.kicker,row.kind!=='plan'&&s.savedInk]}>{row.kind==='plan'?'Planned start':'Saved start'} {formatProjectDate(row.day)} · {clock} · {row.minutes} min planned</Text>}
     </View>;
    })}
    {(count>limit||verified.hasMore)&&<Pressable accessibilityRole="button" accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>{if(count>limit)setLimit(n=>n+8);else if(verified.hasMore&&verified.rows.at(-1))void load(verified.rows.at(-1)!);}} style={[s.button,buttons.tile,busy&&s.disabled]}><Text style={buttons.label}>{busy?'Checking…':continuations?'Show more earlier '+subject:'Show more routine plans'}</Text></Pressable>}
   </>}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{padding:14,borderRadius:12,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,gap:8},
 section:{gap:8},sectionTitle:{fontSize:14,fontWeight:'800',color:semantic.plan.ink,marginTop:4},
 title:{fontSize:17,fontWeight:'800',color:theme.colors.textPrimary},copy:{fontSize:13,lineHeight:19,color:theme.colors.textSecondary},
 row:{padding:10,gap:4,borderRadius:8,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},
 kicker:{fontSize:12,lineHeight:18,color:semantic.plan.ink},rowTitle:{fontSize:16,fontWeight:'800',color:semantic.plan.ink},
 saved:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},savedInk:{color:semantic.care.ink},
 warning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,padding:10,borderRadius:8},warningInk:{color:semantic.pending.ink},warningCopy:{color:semantic.pending.ink,fontSize:13,lineHeight:19},
 button:{minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},disabled:{opacity:.5},
});
