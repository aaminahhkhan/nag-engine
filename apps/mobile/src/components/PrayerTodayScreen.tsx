import {useEffect,useRef,useState} from 'react';
import {AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,profileDayKey,prayerTodayView,prayerWindowTiming,PRAYER_LABELS,type PrayerTodayIntent,type SavedPrayerHistoryRow} from '@foundation/core';
import {readPrayerToday,type PrayerTodayResult,type PrayerTodayScope} from '../lib/readPrayerToday';
import BlueHourHeader from './BlueHourHeader';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Props={scope:PrayerTodayScope;intent:PrayerTodayIntent;owner:string;today:string;zone:string;active:boolean;ready:boolean;onClose:()=>void;onTracker:(row:SavedPrayerHistoryRow|null,settings:boolean)=>boolean};
type Result={value:PrayerTodayResult;checked:number;expires:number};
function windowLabel(row:SavedPrayerHistoryRow,today:string){return row.day===today?PRAYER_LABELS[row.prayer]:'Last night’s '+PRAYER_LABELS[row.prayer];}
function timeLabel(value:string,day:string,zone:string){
 const date=profileDayKey(value,zone),time=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
 return date===day?time:date?formatProjectDate(date)+' '+time:time;
}
function windowText(row:SavedPrayerHistoryRow,zone:string){return timeLabel(row.start,row.day,zone)+' – '+timeLabel(row.end,row.day,zone);}
const timingLabel=(row:SavedPrayerHistoryRow,now:Date)=>({upcoming:'Upcoming',active:'Within saved window',ended:'Window ended'}[prayerWindowTiming(row,now)]);
function PrayerRow({row,today,zone,now,focus}:{row:SavedPrayerHistoryRow;today:string;zone:string;now:Date;focus:boolean}){
 const s=usePaletteStyles(styles),active=prayerWindowTiming(row,now)==='active',tone=active?meaning.care:meaning.muted;
 return <View testID={'prayer-time-'+(row.day===today?'today-':'prior-')+row.prayer} style={[s.row,{backgroundColor:active?tone.surface:blue.paper,borderColor:focus?blue.violet:active?tone.border:blue.paperBorder}]}>
  <View style={s.rowMain}><Text style={s.rowTitle}>{windowLabel(row,today)}</Text><Text style={s.clock}>{windowText(row,zone)}</Text></View>
  <View style={[s.badge,{backgroundColor:tone.surface,borderColor:tone.border}]}><Text style={[s.badgeText,{color:tone.ink}]}>{timingLabel(row,now)}</Text></View>
 </View>;
}
/** A transient view of exact stored prayer windows. It never computes a
 * timetable or infers worship, sends a provider request, or marks anything. */
export default function PrayerTodayScreen(props:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art),{scope,intent,onClose,onTracker}=props;
 const validOwner=props.active&&props.owner===scope.owner&&props.today===scope.today&&props.zone===scope.zone&&profileDayKey(new Date(),scope.zone)===scope.today;
 const [attempt,setAttempt]=useState(0),[result,setResult]=useState<Result|null>(null),[status,setStatus]=useState<'loading'|'ready'|'error'|'stale'>('loading'),[opening,setOpening]=useState(false),[tick,setTick]=useState(Date.now);
 const live=useRef({validOwner,ready:props.ready,onTracker});live.current={validOwner,ready:props.ready,onTracker};
 const generation=useRef(0),controller=useRef<AbortController|null>(null),mounted=useRef(false),lock=useRef(false);
 const closeRef=useRef(onClose);closeRef.current=onClose;
 const invalidate=()=>{++generation.current;controller.current?.abort();controller.current=null;lock.current=false;setOpening(false);setResult(null);setStatus('stale');};
 const reload=()=>{invalidate();setAttempt(n=>n+1);};
 useEffect(()=>{mounted.current=true;const timer=setInterval(()=>setTick(Date.now()),1000);return()=>{mounted.current=false;++generation.current;controller.current?.abort();clearInterval(timer);};},[]);
 useEffect(()=>{
  const gen=++generation.current,c=new AbortController();controller.current=c;setResult(null);setStatus('loading');setOpening(false);lock.current=false;
  if(!validOwner||!props.ready){setStatus('error');return()=>c.abort();}
  const guard=()=>mounted.current&&gen===generation.current&&live.current.validOwner&&live.current.ready&&!c.signal.aborted;
  const timer=setTimeout(()=>c.abort(),10000);
  void (async()=>{try{
   const value=await readPrayerToday(scope,guard,c.signal),now=new Date();
   const view=value.state==='ready'?prayerTodayView(value.source,intent,now):null;
   if(!guard()||value.state==='ready'&&!view)throw Error('Calendar changed');
   setResult({value,checked:now.getTime(),expires:view?.validUntil??now.getTime()+120000});setStatus('ready');
  }catch{if(mounted.current&&gen===generation.current)setStatus('error');}finally{clearTimeout(timer);}})();
  return()=>{c.abort();clearTimeout(timer);};
 },[attempt,validOwner,props.ready]);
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
 const stale=!!result&&(!validOwner||!props.ready||Math.max(tick,Date.now())>=result.expires),value=result&&status==='ready'&&!stale?result.value:null;
 const now=new Date(Math.max(tick,Date.now())),view=value?.state==='ready'?prayerTodayView(value.source,intent,now):null;
 async function open(){
  if(!result||!value||lock.current)return;
  lock.current=true;setOpening(true);const before=result,gen=++generation.current,c=new AbortController();controller.current=c;
  const guard=()=>mounted.current&&generation.current===gen&&!c.signal.aborted&&live.current.validOwner&&live.current.ready&&Date.now()<before.expires;
  const timer=setTimeout(()=>c.abort(),10000);
  try{const fresh=await readPrayerToday(scope,guard,c.signal);if(!guard()||JSON.stringify(fresh)!==JSON.stringify(before.value)||!live.current.onTracker(view?.focus??null,value.state!=='ready'))throw Error('Saved window changed');}
  catch{if(mounted.current&&generation.current===gen){setResult(null);setStatus('stale');}}
  finally{clearTimeout(timer);if(mounted.current&&generation.current===gen){lock.current=false;setOpening(false);}}
 }
 const carry=value?.state==='ready'?value.source.carry:null;
 const carryActive=!!carry&&prayerWindowTiming(carry,now)==='active';
 const carryAbove=carryActive&&view?.focus?.id!==carry?.id;
 const carryPanel=carry?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>Previous date</Text><PrayerRow row={carry} today={scope.today} zone={scope.zone} now={now} focus={view?.focus?.id===carry.id}/><Text style={s.small}>Original date {formatProjectDate(carry.day)}. Separate from today's Isha.</Text></View>:null;
 const action=(label:string,callback:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={callback} style={({pressed})=>[buttons.primary,s.action,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View style={s.root} testID="prayer-today-panel">
  <BlueHourHeader title="Prayer times" focusBack back={{label:'Close prayer times',visibleLabel:'Chat',onPress:onClose}} action={{label:'Refresh prayer times',visibleLabel:'Refresh',onPress:reload,disabled:!validOwner||!props.ready}}/>
  <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {!validOwner?<View style={s.paper}><Text accessibilityRole="alert" style={s.heading}>Your profile calendar changed.</Text><Text style={s.copy}>Close this and ask again for the current day.</Text></View>:
    !props.ready?<View style={s.paper}><Text style={s.heading}>Waiting for your saved profile.</Text><Text style={s.copy}>No prayer times guessed.</Text></View>:
    stale||status==='stale'?<View style={s.paper}><Text accessibilityRole="alert" style={s.heading}>The saved time or calendar changed.</Text><Text style={s.copy}>Check again for the current window. No mark was made.</Text>{action('Check prayer times again',reload)}</View>:
    status==='error'?<View style={s.paper}><Text accessibilityRole="alert" style={s.heading}>Could not verify prayer times.</Text><Text style={s.copy}>I won't substitute a default or location guess.</Text>{action('Check prayer times again',reload)}</View>:
    !value?<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>Checking your actual saved prayer windows…</Text></View>:
    value.state!=='ready'?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>{value.state==='off'?'Prayer tracking is off':value.state==='review'?'Your prayer timezone needs review':'Prayer location needed'}</Text><Text style={s.copy}>Review Prayer & calendar settings to change this. No times have been invented or settings changed.</Text></View>:
    view?<><View style={s.feature}>
      <Text style={s.kicker}>SAVED PRAYER WINDOWS · {formatProjectDate(scope.today)}</Text>
      <Text accessibilityRole="header" style={s.heading}>{intent.kind==='named'?(view.named?windowLabel(view.named,scope.today):PRAYER_LABELS[intent.prayer]):intent.kind==='next'?'Next prayer':intent.kind==='current'?'Current prayer window':'Current & next'}</Text>
      {intent.kind==='named'&&view.named?<><Text accessibilityLiveRegion="polite" testID="prayer-today-answer" style={s.answer}>{timingLabel(view.named,now)}</Text><Text style={s.copy}>{windowText(view.named,scope.zone)}{view.named.day!==scope.today?' · Original date '+formatProjectDate(view.named.day):''}</Text></>:
       intent.kind==='next'?<Text style={s.answer} testID="prayer-today-answer">{view.next?PRAYER_LABELS[view.next.prayer]+' · '+timeLabel(view.next.start,scope.today,scope.zone):value.source.dayComplete?'No later verified start today.':'Today’s saved times are incomplete.'}</Text>:
       intent.kind==='named'?<Text style={s.answer} testID="prayer-today-answer">No verified window for that prayer yet.</Text>:
       <Text style={s.answer} testID="prayer-today-answer">{view.active?windowLabel(view.active,scope.today)+' · within saved window':'No verified active window.'}</Text>}
      {(intent.kind==='today'||intent.kind==='current')&&view.active&&<Text style={s.copy}>{windowText(view.active,scope.zone)}</Text>}
      {intent.kind!=='next'&&<Text style={s.copy}>{view.next?'Next saved start: '+PRAYER_LABELS[view.next.prayer]+' at '+timeLabel(view.next.start,scope.today,scope.zone):value.source.dayComplete?'No later saved start today.':'No complete current-day timetable.'}</Text>}
      <Text style={s.small}>Profile time {timeLabel(now.toISOString(),scope.today,scope.zone)} · {scope.zone}. Saved schedule, not a new calculation or a statement about whether you prayed.</Text>
    </View>
    {carryAbove&&carryPanel}
    <View style={s.paper}><Text accessibilityRole="header" style={s.heading}>Today's five prayers</Text>
      {value.source.dayComplete?value.source.rows.map(row=><PrayerRow key={row.id} row={row} today={scope.today} zone={scope.zone} now={now} focus={view.focus?.id===row.id}/>):<Text style={s.copy}>The complete current-day timetable could not be verified. No partial or default times are shown.</Text>}
      {!value.source.priorKnown&&<Text style={s.small}>No verified previous-night Isha record. An earlier window may be unknown.</Text>}
    </View>{!carryAbove&&carryPanel}</>:null}
  </ScrollView>
  {!!value&&<View style={s.footer}>{action(opening?'Checking…':value.state==='ready'?'Open Home prayer tracker':'Open prayer settings',()=>void open(),opening)}</View>}
 </View>;
}
const styles=StyleSheet.create({root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,gap:10,paddingBottom:24},feature:{backgroundColor:meaning.prayer.surface,borderColor:meaning.prayer.border,borderWidth:1,borderRadius:12,padding:13,gap:7},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:12,gap:8},kicker:{fontSize:11,lineHeight:16,fontWeight:'800',color:meaning.prayer.ink},heading:{fontSize:18,lineHeight:23,fontWeight:'800',color:blue.ink},answer:{fontSize:22,lineHeight:28,fontWeight:'800',color:meaning.prayer.ink},copy:{fontSize:14,lineHeight:20,color:blue.ink},small:{fontSize:12,lineHeight:17,color:blue.secondary},row:{flexDirection:'row',alignItems:'center',gap:6,borderWidth:1,borderRadius:8,padding:9},rowMain:{flex:1,minWidth:0,gap:3},rowTitle:{fontSize:15,lineHeight:20,fontWeight:'800',color:blue.ink},clock:{fontSize:13,lineHeight:18,color:blue.ink},badge:{maxWidth:105,borderWidth:1,borderRadius:7,padding:5},badgeText:{fontSize:11,lineHeight:15,fontWeight:'700',textAlign:'center'},footer:{padding:10,backgroundColor:blue.paper,borderTopWidth:1,borderColor:blue.paperBorder},action:{minHeight:48,justifyContent:'center',alignItems:'center',padding:8},disabled:{opacity:.45}});
