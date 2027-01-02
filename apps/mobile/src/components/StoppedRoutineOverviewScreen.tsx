import {useEffect,useRef,useState} from 'react';
import {AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {profileDayKey,sameRoutineCalendarSources,type RoutineCalendarSeed,type RoutineCalendarCandidate,type ProgressWindow} from '@foundation/core';
import {readStoppedRoutines} from '../lib/stoppedRoutineReads';
import BlueHourHeader from './BlueHourHeader';
import RoutineOverviewPanel from './RoutineOverviewPanel';
import RoutineHistoryScreen from './RoutineHistoryScreen';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Props={seed:RoutineCalendarSeed;owner:string;today:string;zone:string;ready:boolean;blocked?:boolean;origin?:'chat'|'routines';onClose:()=>void;onActive:(period:ProgressWindow)=>void};
export default function StoppedRoutineOverviewScreen(props:Props){
 const {seed,owner,today,zone,ready,blocked=false,origin='chat',onClose,onActive}=props;
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [period,setPeriod]=useState(seed.query.window),[page,setPage]=useState(0),[attempt,setAttempt]=useState(0),[rows,setRows]=useState<{key:string;list:RoutineCalendarCandidate[]}|null>(null),[choice,setChoice]=useState<string|null>(null),[error,setError]=useState(false);
 const backName=origin==='chat'?'Chat':'Routines',title=seed.query.title||null;
 const key=JSON.stringify([seed,owner,today,zone,ready,attempt]),live=useRef({key,owner,today,zone,ready});live.current={key,owner,today,zone,ready};
 const scope={owner:seed.owner,today:seed.day,zone:seed.zone};
 const currentScope=()=>{const p=live.current;return p.owner===seed.owner&&p.today===seed.day&&p.zone===seed.zone&&profileDayKey(new Date(),p.zone)===seed.day;};
 const valid=ready&&currentScope(),list=valid&&rows?.key===key?rows.list:null,current=list?.find(r=>r.source.id===choice);
 const retry=()=>{setRows(null);setChoice(null);setPage(0);setError(false);setAttempt(n=>n+1);};
 useEffect(()=>{
  const controller=new AbortController();let active=true;setRows(null);setChoice(null);setError(false);
  if(!valid)return;
  const guard=()=>active&&live.current.key===key&&currentScope()&&live.current.ready&&!controller.signal.aborted;
  const timer=setTimeout(()=>controller.abort(),10000);
  void (async()=>{try{const verified=await readStoppedRoutines(scope,title,controller.signal,guard);if(guard())setRows({key,list:verified});}catch{if(active&&live.current.key===key)setError(true);}finally{clearTimeout(timer);}})();
  return()=>{active=false;controller.abort();clearTimeout(timer);};
 },[key,valid]);
 const verify=async(signal:AbortSignal,guard:()=>boolean)=>{
  if(!list||!valid||!guard())return false;
  const refreshed=await readStoppedRoutines(scope,title,signal,()=>guard()&&currentScope()&&live.current.key===key);
  return guard()&&sameRoutineCalendarSources(list,refreshed);
 };
 useEffect(()=>{if(Platform.OS==='web'||current)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true;});return()=>sub.remove();},[current,onClose]);
 useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state==='active'){setChoice(null);setAttempt(n=>n+1);}});return()=>sub.remove();},[]);
 if(current)return <RoutineHistoryScreen key={current.source.id} owner={scope.owner} today={scope.today} zone={scope.zone} source={current.source} stopped={current} ready={valid} initialMode="history" initialPeriod={period} backLabel="Back to stopped routine overview" backVisibleLabel="Overview" onClose={()=>setChoice(null)}/>;
 const action=(label:string,onPress:()=>void)=><Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>[buttons.primary,s.action,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View style={s.root} testID="stopped-routine-lookup">
  <BlueHourHeader title="Routine records" back={{label:'Back to '+backName,visibleLabel:backName,onPress:onClose}} action={{label:'Review active routine progress',visibleLabel:'Active',onPress:()=>onActive(period)}}/>
  <ScrollView contentContainerStyle={s.content}>
   {title&&<View style={s.paper}><Text style={s.copy}>Exact stopped routine name: {title}</Text></View>}
   {!currentScope()?<View style={s.paper}><Text accessibilityRole="alert" style={s.copy}>Your profile calendar changed. Return and open the current dates.</Text></View>:
    !valid?<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>{blocked?'Live Agenda is unavailable. Return to Agenda to refresh.':'Waiting for your profile calendar…'}</Text></View>:
    error?<View style={s.paper}><Text accessibilityRole="alert" style={s.copy}>Could not verify the stopped routine list. No records have been assumed.</Text>{action('Reload stopped routines',retry)}</View>:
    !list?<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>Checking saved stopped routines…</Text></View>:
    <><RoutineOverviewPanel stopped owner={scope.owner} today={scope.today} zone={scope.zone} rows={list} period={period} page={page} ready={valid} onPeriod={setPeriod} onPage={setPage} onChoose={setChoice} verify={verify}/>{action('Reload stopped routines',retry)}</>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,gap:10,paddingBottom:24},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:12,gap:8},copy:{color:blue.ink,fontSize:14,lineHeight:20},action:{minHeight:48,justifyContent:'center',alignItems:'center',padding:8}});
