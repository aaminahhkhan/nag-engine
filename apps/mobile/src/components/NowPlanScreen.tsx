import {useEffect,useMemo,useRef,useState} from 'react';
import {AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,inspectNowPlan,profileDayKey,type AgendaPlanSnapshot,type NamedStudyBlock,type NowPlan,type NowPlanEntry,type ProjectCard} from '@foundation/core';
import {readNowPlan,type NowPlanScope} from '../lib/nowPlanReads';
import BlueHourHeader from './BlueHourHeader';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Props={scope:NowPlanScope;owner:string;today:string;zone:string;active:boolean;ready:boolean;waiting?:boolean;now:Date;cards:readonly ProjectCard[];blocks:readonly NamedStudyBlock[];verify:()=>Promise<boolean>;onClose:()=>void;onTimeline:()=>void;onAskTime:()=>void};
type Result={snapshot:AgendaPlanSnapshot;plan:NowPlan;source:string};
const clock=(value:string|number,day:string,zone:string)=>{
 const d=new Date(value),time=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d),date=profileDayKey(d,zone);
 return date===day?time:date&&date<day?'Yesterday '+time:time+' (next day)';
};
function PlanRow({row,day,zone}:{row:NowPlanEntry;day:string;zone:string}){
 const s=usePaletteStyles(styles),tone=row.type==='protected'?meaning.care:row.type==='study'?meaning.plan:row.type==='private'?meaning.muted:meaning.pending;
 return <View testID={'now-plan-entry-'+row.type} style={[s.row,{backgroundColor:tone.surface,borderColor:tone.border}]}>
  <Text style={[s.rowTitle,{color:tone.ink}]}>{row.title}</Text>
  <Text style={[s.rowCopy,{color:tone.ink}]}>{row.detail}{row.start?' · '+clock(row.start,day,zone)+(row.end?' – '+clock(row.end,day,zone):''):''}</Text>
 </View>;
}
/** A transient checked view, not a persisted conversation message or a
 * suggestion that an unscheduled interval is free. Refresh on source change
 * or elapsed boundary; the user must explicitly choose any next action. */
export default function NowPlanScreen(props:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art),{scope,onClose,onTimeline,onAskTime}=props;
 const ownerValid=props.active&&props.owner===scope.owner&&props.today===scope.today&&props.zone===scope.zone&&profileDayKey(new Date(),scope.zone)===scope.today;
 const cardsBytes=useMemo(()=>JSON.stringify(props.cards),[props.cards]),blocksBytes=useMemo(()=>JSON.stringify(props.blocks),[props.blocks]),source=cardsBytes+'|'+blocksBytes;
 const [attempt,setAttempt]=useState(0),[result,setResult]=useState<Result|null>(null),[status,setStatus]=useState<'loading'|'ready'|'error'|'stale'>('loading'),[opening,setOpening]=useState(false);
 const [tick,setTick]=useState(()=>Date.now());
 const live=useRef({props,source,ownerValid});live.current={props,source,ownerValid};
 const generation=useRef(0),controller=useRef<AbortController|null>(null),mounted=useRef(false),actionLock=useRef(false);
 const invalidate=()=>{++generation.current;controller.current?.abort();controller.current=null;actionLock.current=false;setOpening(false);setResult(null);setStatus('stale');};
 const closeRef=useRef(onClose);closeRef.current=onClose;
 useEffect(()=>{mounted.current=true;const id=setInterval(()=>setTick(Date.now()),1000);return()=>{mounted.current=false;++generation.current;controller.current?.abort();clearInterval(id);};},[]);
 useEffect(()=>{
  const gen=++generation.current,c=new AbortController();controller.current=c;setResult(null);setStatus('loading');setOpening(false);actionLock.current=false;
  const origin=live.current;
  if(!origin.ownerValid||!origin.props.ready){setStatus('error');return()=>c.abort();}
  const valid=()=>mounted.current&&gen===generation.current&&!c.signal.aborted&&live.current.ownerValid&&live.current.props.ready&&live.current.source===origin.source;
  const timer=setTimeout(()=>c.abort(),10000);
  void (async()=>{try{
   const snapshot=await readNowPlan(scope,()=>origin.props.verify(),valid,c.signal);
   const plan=inspectNowPlan(snapshot,origin.props.cards,origin.props.blocks,new Date());
   if(!plan||!valid())throw Error('Changed plan');
   setResult({snapshot,plan,source:origin.source});setStatus('ready');
  }catch{if(mounted.current&&gen===generation.current)setStatus('error');}finally{clearTimeout(timer);}})();
  return()=>{c.abort();clearTimeout(timer);};
 },[attempt,ownerValid,props.ready]);
 useEffect(()=>{
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')invalidate();});
  const visibility=()=>{if(document.visibilityState!=='visible')invalidate();};
  if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('visibilitychange',visibility);
  return()=>{sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('visibilitychange',visibility);};
 },[]);
 useEffect(()=>{
  if(Platform.OS==='web'){const handler=(ev:KeyboardEvent)=>{if(ev.key==='Escape'){ev.preventDefault();closeRef.current();}};document.addEventListener('keydown',handler);return()=>document.removeEventListener('keydown',handler);}
  const sub=BackHandler.addEventListener('hardwareBackPress',()=>{closeRef.current();return true;});return()=>sub.remove();
 },[]);
 const stale=!!result&&(!ownerValid||!props.ready||result.source!==source||Math.max(tick,props.now.getTime(),Date.now())>=result.plan.validUntil);
 const plan=result&&status==='ready'&&!stale?result.plan:null;
 const reload=()=>{invalidate();setAttempt(n=>n+1);};
 const open=async()=>{
  if(actionLock.current||!plan||!result)return;
  const before=result,origin=live.current,gen=++generation.current,c=new AbortController();controller.current=c;
  actionLock.current=true;setOpening(true);
  const guard=()=>mounted.current&&generation.current===gen&&!c.signal.aborted&&live.current.ownerValid&&live.current.props.ready&&live.current.source===before.source&&Date.now()<plan.validUntil;
  const timer=setTimeout(()=>c.abort(),10000);
  try{
   const fresh=await readNowPlan(scope,()=>origin.props.verify(),guard,c.signal);
   if(!guard()||JSON.stringify(fresh.rows)!==JSON.stringify(before.snapshot.rows))throw Error('Changed saved plan');
   onTimeline();
  }catch{if(mounted.current&&generation.current===gen){setResult(null);setStatus('stale');}}
  finally{clearTimeout(timer);if(mounted.current&&generation.current===gen){actionLock.current=false;setOpening(false);}}
 };
 const action=(label:string,press:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} style={({pressed})=>[primary?buttons.primary:s.secondary,s.action,disabled&&s.disabled,pressed&&buttons.pressed]} onPress={press}><Text style={primary?buttons.label:s.link}>{label}</Text></Pressable>;
 return <View style={s.root} testID="now-plan-panel">
  <BlueHourHeader title="Now & next" back={{label:'Close now and next',visibleLabel:'Chat',onPress:onClose}} action={{label:'Refresh now and next',visibleLabel:'Refresh',onPress:reload,disabled:!ownerValid||!props.ready}} focusBack/>
  <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {!ownerValid?<View style={s.paper}><Text accessibilityRole="alert" style={s.heading}>Your profile calendar changed.</Text><Text style={s.copy}>Close this and ask again for the current day.</Text></View>:
    !props.ready?<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.heading}>{props.waiting?'Waiting for your saved plan…':"Your saved plan isn't ready."}</Text><Text style={s.copy}>{props.waiting?'I’ll check the calendar when it is ready. No work is suggested meanwhile.':'Open Agenda or Cards to review it. I won’t guess.'}</Text></View>:
    stale||status==='stale'?<View style={s.paper}><Text accessibilityRole="alert" style={s.heading}>Your time or saved plan changed.</Text><Text style={s.copy}>Refresh before deciding what fits. Nothing was moved.</Text>{action('Check again',reload,true)}</View>:
    status==='error'?<View style={s.paper}><Text accessibilityRole="alert" style={s.heading}>Could not verify your saved plan.</Text><Text style={s.copy}>No missing entries have been assumed.</Text>{action('Check again',reload,true)}</View>:
    !plan?<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>Checking your actual saved commitments…</Text></View>:<>
     <View style={s.paper}>
      <Text style={s.kicker}>YOUR SAVED PLAN · {formatProjectDate(plan.today)}</Text>
      <Text accessibilityRole="header" style={s.heading}>Right now</Text>
      <Text style={s.copy}>{plan.currentCount>1?'These saved windows overlap now.':plan.currentCount?'This saved window covers the current time.':plan.needsReview?'No confirmed active window; some times need review.':'No verified active saved window. That does not mean you are free.'}</Text>
      {plan.current.map(row=><PlanRow key={row.key} row={row} day={plan.today} zone={plan.zone}/>)}
      {plan.currentCount>plan.current.length&&<Text style={s.copy}>{plan.currentCount-plan.current.length} more current entries in Agenda.</Text>}
      {!!plan.runningFocus&&<View style={s.focus}><Text style={s.copy}>{plan.runningFocus===1?'A saved focus timer is running.':'Saved focus timers are running.'} Finish or pause before choosing more work.</Text></View>}
     </View>
     <View style={s.paper}>
      <Text accessibilityRole="header" style={s.heading}>{plan.needsReview?'Earliest verified start':'Next saved time'}</Text>
      {plan.nextOverlapsCurrent&&<View style={s.warning}><Text style={s.warningText}>The next start overlaps a current window or focus timer. Review Agenda before choosing work.</Text></View>}
      {plan.next.length?plan.next.map(row=><PlanRow key={row.key} row={row} day={plan.today} zone={plan.zone}/>):<Text style={s.copy}>No later verified start today.</Text>}
      {plan.nextCount>plan.next.length&&<Text style={s.copy}>{plan.nextCount-plan.next.length} more at that start in Agenda.</Text>}
     </View>
     <View style={s.paper}>
      <Text accessibilityRole="header" style={s.heading}>Still on your list</Text>
      <Text style={s.copy}>{plan.pastOpenTasks} past timed task{plan.pastOpenTasks===1?'':'s'} still open · {plan.untimedTasks} unscheduled task{plan.untimedTasks===1?'':'s'} · {plan.untimedStudy} study block{plan.untimedStudy===1?'':'s'} without a time</Text>
      {!!plan.needsReview&&<View style={s.warning}><Text style={s.warningText}>{plan.needsReview} saved time{plan.needsReview===1?' needs':'s need'} review. {plan.reviewNames.join(' · ')}</Text></View>}
      <Text style={s.small}>Checked at {clock(plan.checkedAt,plan.today,plan.zone)} · {plan.zone}. Not a claim of free time or completed work. No changes made.</Text>
     </View>
    </>}
  </ScrollView>
  {!!plan&&<View style={s.footer} testID="now-plan-actions">{action(opening?'Checking Agenda…':"Open today's Agenda",()=>void open(),true,opening)}
   {!plan.currentCount&&!plan.runningFocus&&!plan.needsReview&&action('Tell X how much time I have',onAskTime,false,opening)}
  </View>}
 </View>;
}
const styles=StyleSheet.create({root:{flex:1,minHeight:0,backgroundColor:blue.night},footer:{backgroundColor:blue.paper,borderTopWidth:1,borderColor:blue.paperBorder,padding:10,gap:6},content:{padding:12,gap:10,paddingBottom:24},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:12,gap:8},kicker:{fontSize:11,fontWeight:'800',color:blue.secondary,lineHeight:16},heading:{fontSize:19,lineHeight:24,fontWeight:'800',color:blue.ink},copy:{color:blue.ink,fontSize:14,lineHeight:20},small:{color:blue.secondary,fontSize:12,lineHeight:17},row:{padding:10,borderWidth:1,borderRadius:8,gap:4},rowTitle:{fontSize:16,lineHeight:21,fontWeight:'800'},rowCopy:{fontSize:13,lineHeight:18},focus:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,borderWidth:1,borderRadius:7,padding:9},warning:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border,borderWidth:1,borderRadius:7,padding:9},warningText:{fontSize:13,fontWeight:'700',lineHeight:19,color:meaning.pending.ink},secondary:{borderWidth:1,borderColor:blue.paperBorder,borderRadius:8},action:{minHeight:48,justifyContent:'center',alignItems:'center',padding:8},link:{color:meaning.paperLink,fontWeight:'800',textAlign:'center',fontSize:14},disabled:{opacity:.45}});
