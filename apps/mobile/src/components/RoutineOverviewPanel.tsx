import {useEffect,useRef,useState} from 'react';
import {AppState,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,parseRoutineHistory,profileDayKey,progressHistoryDays,routineDaysLabel,summarizeRoutineHistory,validReminderTime,type ProgressWindow,type RoutineCalendarCandidate,type RoutineHistory} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {readStoppedRoutineHistory} from '../lib/stoppedRoutineReads';
import FocusedSectionTabs from './FocusedSectionTabs';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

const PAGE=4;
const periods=[{id:'7',label:'7 days'},{id:'14',label:'14 days'},{id:'30',label:'30 days'}] as const;
type Props={stopped?:boolean;owner:string;today:string;zone:string;rows:readonly RoutineCalendarCandidate[];period:ProgressWindow;page:number;ready:boolean;onPeriod:(value:ProgressWindow)=>void;onPage:(page:number)=>void;onChoose:(id:string)=>void;verify:(signal:AbortSignal,guard:()=>boolean)=>Promise<boolean>};
/** A page of actual active routine histories. No global count is inferred
 * from partial pages, and a failed page never becomes zero or missed work. */
export default function RoutineOverviewPanel({stopped=false,owner,today,zone,rows,period,page,ready,onPeriod,onPage,onChoose,verify}:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art),[attempt,setAttempt]=useState(0),[result,setResult]=useState<{key:string;histories:RoutineHistory[]}|null>(null),[failed,setFailed]=useState(false);
 const count=rows.length,pages=Math.max(1,Math.ceil(count/PAGE)),selectedPage=Math.max(0,Math.min(page,pages-1)),slice=rows.slice(selectedPage*PAGE,(selectedPage+1)*PAGE);
 const key=JSON.stringify([stopped,owner,today,zone,rows,period,selectedPage,ready,attempt]),liveKey=useRef(key);liveKey.current=key;
 const check=useRef(verify);check.current=verify;
 const currentDay=profileDayKey(new Date(),zone)===today,visible=ready&&currentDay&&result?.key===key?result.histories:null;
 const refresh=()=>{setResult(null);setFailed(false);setAttempt(n=>n+1);};
 useEffect(()=>{
  const controller=new AbortController();let active=true;setResult(null);setFailed(false);
  if(!ready||!currentDay||!supabase||!slice.length)return;
  const guard=()=>active&&liveKey.current===key&&!controller.signal.aborted&&profileDayKey(new Date(),zone)===today;
  const timer=setTimeout(()=>controller.abort(),12000);
  void (async()=>{try{
   if(!await check.current(controller.signal,guard)||!guard())throw Error('Routine list changed');
   const answers=await Promise.all(slice.map(async candidate=>{const {source}=candidate;if(stopped)return readStoppedRoutineHistory({owner,today,zone},candidate,period,controller.signal,guard);const response=await supabase!.rpc('routine_history_snapshot',{expected_owner:owner,expected_zone:zone,expected_today:today,routine_id:source.id,expected_revision:source.revision,window_days:period}).abortSignal(controller.signal);const decoded=response.error?null:parseRoutineHistory(response.data,owner,today,zone,source,period);if(!decoded)throw Error('History changed');return decoded;}));
   if(!guard()||!await check.current(controller.signal,guard)||!guard())throw Error('Routine list changed');
   setResult({key,histories:answers});
  }catch{if(active&&liveKey.current===key)setFailed(true);}finally{clearTimeout(timer);}})();
  return()=>{active=false;controller.abort();clearTimeout(timer);};
 },[key]);
 useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state==='active')refresh();});const visibility=()=>{if(document.visibilityState==='visible')refresh();};if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('visibilitychange',visibility);return()=>{sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('visibilitychange',visibility);};},[]);
 const dates=progressHistoryDays(today,period),first=selectedPage*PAGE+1,last=Math.min(count,(selectedPage+1)*PAGE);
 const control=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={action} style={({pressed})=>[s.secondary,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={s.link}>{label}</Text></Pressable>;
 return <View testID="routine-overview" style={s.root}>
  <View style={s.paper}><Text accessibilityRole="header" style={s.heading}>{stopped?'Stopped routine history':'Active routine progress'}</Text><Text style={s.copy}>Original checkmarks, separate corrections. No record does not mean a missed day.</Text>
   <FocusedSectionTabs label="Routine overview period" sections={periods} selected={String(period) as '7'|'14'|'30'} onSelect={v=>{onPage(0);onPeriod(Number(v) as ProgressWindow);}} disabled={!ready||!currentDay}/>
   {!!dates.length&&<Text style={s.range}>{formatProjectDate(dates[0])} – {formatProjectDate(today)} · includes today</Text>}
  </View>
  {!ready||!currentDay?<View style={s.paper}><Text accessibilityRole="alert" style={s.heading}>Your saved routines or profile day changed.</Text><Text style={s.copy}>Return and reopen the current list. Old counts are not shown.</Text></View>:
   count===0?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>{stopped?'No stopped routines':'No active routines'}</Text><Text style={s.copy}>{stopped?'No matching stopped series is saved.':'No active series is saved.'} This is not a missed-day result.</Text></View>:<>
   <View style={s.pageCaption}><Text style={s.pageText}>Showing {first}–{last} of {count} {stopped?'stopped':'active'} routines</Text><Text style={s.pageHint}>Page only, not a whole-history total.</Text></View>
   {!visible?<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>{failed?'Could not verify this page of routine histories. No counts have been assumed.':'Checking the saved entries for this page…'}</Text>{failed&&control('Retry routine progress',refresh)}</View>:visible.map((history,i)=>{
    const candidate=slice[i],source=candidate.source,c=summarizeRoutineHistory(history.days),archiveDay=candidate.archivedAt?profileDayKey(new Date(candidate.archivedAt),zone):null,details=[...(stopped&&candidate.archivedAt?[archiveDay?'Stopped '+formatProjectDate(archiveDay):'Stopped date unavailable','Saved settings']:[]),source.days?routineDaysLabel(source.days):'Repeat days need review',source.clock===null?'No time set':validReminderTime(source.clock)?source.clock:'Time needs review',source.minutes===null?'No estimate':source.minutes+' min',source.startDay?'Starts '+formatProjectDate(source.startDay):'No verified start date'].join(' · ');
    return <View key={source.id} testID={'routine-overview-series-'+source.id} style={s.paper}><Text style={s.range}>Saved routine {first+i} of {count}</Text><Text accessibilityRole="header" style={s.heading}>{source.title}</Text><Text style={s.copy}>{details}</Text><View style={s.stats}><Text style={[s.stat,{backgroundColor:semantic.done.surface,color:semantic.done.ink}]}>{c.done} checked</Text><Text style={[s.stat,{backgroundColor:semantic.plan.surface,color:semantic.plan.ink}]}>{c.pending} open</Text><Text style={[s.stat,{backgroundColor:semantic.muted.surface,color:semantic.muted.ink}]}>{c.skipped} skipped</Text><Text style={[s.stat,{backgroundColor:semantic.pending.surface,color:semantic.pending.ink}]}>{c.noRecord} no record</Text></View><Text style={s.copy}>{c.done+c.pending+c.skipped} saved entries · {c.corrected} personal {c.corrected===1?'correction':'corrections'}</Text>
     <Pressable accessibilityRole="button" accessibilityLabel={'Open history for '+source.title+' · saved routine '+(first+i)+' · '+details} onPress={()=>onChoose(source.id)} style={({pressed})=>[buttons.primary,s.primary,pressed&&buttons.pressed]}><Text style={buttons.label}>Open routine history</Text></Pressable></View>;
   })}
   <View style={s.paper}><View style={s.pages}>{control('Previous routines',()=>onPage(selectedPage-1),selectedPage===0)}{control('Next routines',()=>onPage(selectedPage+1),selectedPage+1>=pages)}</View>{control('Refresh routine progress',refresh)}<Text style={s.copy}>{stopped?'Only original saved entries are shown; no future dates are projected.':'Stopped routines are still searchable by date in Agenda.'} Nothing is edited or marked here.</Text></View>
   </>}
 </View>;
}
const styles=StyleSheet.create({root:{gap:10},pageCaption:{gap:3,paddingHorizontal:6},pageText:{color:blue.cream,fontSize:14,lineHeight:19,fontWeight:'800'},pageHint:{color:blue.cream,fontSize:12,lineHeight:17},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:12,gap:8},heading:{fontSize:18,lineHeight:23,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},range:{fontSize:12,lineHeight:18,fontWeight:'700',color:blue.secondary},stats:{flexDirection:'row',flexWrap:'wrap',gap:6},stat:{fontSize:13,fontWeight:'800',lineHeight:19,borderRadius:7,paddingVertical:6,paddingHorizontal:8},pages:{flexDirection:'row',gap:8},secondary:{borderColor:blue.paperBorder,borderWidth:1,borderRadius:7,flexGrow:1,minHeight:44,justifyContent:'center',alignItems:'center',padding:8},link:{color:semantic.paperLink,fontWeight:'800',fontSize:13,textAlign:'center'},primary:{minHeight:48,justifyContent:'center',alignItems:'center',padding:8},disabled:{opacity:.45}});
