import {useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,laterAgendaClock,laterAgendaOffset,laterAgendaWindow,parseLaterAgendaPage,verifiedLaterAgendaSeed,type LaterAgendaSeed,type LaterAgendaCursor,type LaterAgendaRow} from '@foundation/core';
import {supabase} from '../lib/supabase';
import LaterPlanCards,{type LaterPlanCardSource} from './LaterPlanCards';
import BlueHourHeader from './BlueHourHeader';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {theme} from '../theme/theme';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Props={owner:string;today:string;zone:string;ready:boolean;backLabel:string;onBack:()=>void;onRefreshProfile:()=>void;revision?:number;initialSeed?:LaterAgendaSeed;onReviewTask?:(id:string)=>void;onReviewRecovery?:()=>void;cardSource?:LaterPlanCardSource;onOpenCard?:(id:string,day:string)=>void;onCreateTask?:(date:string)=>void;creationNotice?:{message:string;date:string};onDismissCreation?:()=>void};
export default function LaterAgendaScreen(props:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art),current=useRef(props);current.current=props;
 const scope=JSON.stringify([props.owner,props.today,props.zone]);
 const seedOffset=verifiedLaterAgendaSeed(props.initialSeed,props.owner,props.today,props.zone);
 const initialSelection={scope,offset:seedOffset??7,singleDay:seedOffset!==null,includeCards:seedOffset!==null&&props.initialSeed?.includeCards===true};
 const [selection,setSelection]=useState(initialSelection);
 // Never query with an old owner/calendar's selected offset during rollover.
 const view=selection.scope===scope?selection:initialSelection;
 const {offset,singleDay,includeCards}=view;
 const full=singleDay&&includeCards;
 const [jump,setJump]=useState(''),[jumpOpen,setJumpOpen]=useState(false),[reload,setReload]=useState(0);
 const [rows,setRows]=useState<LaterAgendaRow[]>([]),[more,setMore]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[verified,setVerified]=useState(false);
 const generation=useRef(0),lock=useRef(false),range=laterAgendaWindow(props.today,offset,singleDay);
 const identity=JSON.stringify([props.owner,props.today,props.zone,props.ready,offset,singleDay,reload,props.revision??0]);
 const currentIdentity=useRef(identity);currentIdentity.current=identity;
 const [displayIdentity,setDisplayIdentity]=useState<string|null>(null);
 const visible=displayIdentity===identity&&verified;
 const load=async(after:LaterAgendaCursor|null=null)=>{
  if(lock.current||!props.ready||!range||!supabase)return;
  lock.current=true;setBusy(true);setError('');
  const g=++generation.current,origin=identity;
  const guard=()=>generation.current===g&&currentIdentity.current===origin&&current.current.owner===props.owner;
  try{
   const first=await supabase.auth.getSession();
   if(!guard()||first.error||first.data.session?.user.id!==props.owner)throw Error('Account changed');
   const {data,error:rpcError}=await supabase.rpc('later_agenda_snapshot',{expected_owner:props.owner,expected_today:props.today,expected_zone:props.zone,start_day:range.start,end_day:range.end,after_day:after?.day??null,after_id:after?.id??null});
   const actual=await supabase.auth.getSession();
   if(!guard()||rpcError||actual.error||actual.data.session?.user.id!==props.owner)throw Error('Unverified page');
   const parsed=parseLaterAgendaPage(data,props.owner,props.today,props.zone,range,after);
   if(!parsed||after&&parsed.rows.some(r=>rows.some(existing=>existing.id===r.id)))throw Error('Changed page');
   if(!guard())return;
   setRows(previous=>after?[...previous,...parsed.rows]:parsed.rows);setMore(parsed.hasMore);setVerified(true);setDisplayIdentity(identity);
  }catch{
   if(guard()){setError('Could not verify these saved tasks. Refresh the date range before relying on the list.');setMore(false);if(!after){setRows([]);setVerified(false);setDisplayIdentity(null);}}
  }finally{if(guard()){lock.current=false;setBusy(false);}}
 };
 useEffect(()=>{
  ++generation.current;lock.current=false;setBusy(false);setRows([]);setMore(false);setVerified(false);setDisplayIdentity(null);setError('');
  if(props.ready&&range)void load();
  return()=>{++generation.current;lock.current=false;};
 },[identity]);
 useEffect(()=>{setSelection(previous=>previous.scope===scope?previous:initialSelection);setJump('');setJumpOpen(false);},[scope]);
 const choose=(next:number)=>{if(next!==offset){setSelection({...view,offset:next});setJump('');}else setReload(n=>n+1);};
 const refresh=()=>{if(!props.ready)props.onRefreshProfile();setReload(n=>n+1);};
 const go=()=>{
  const value=laterAgendaOffset(props.today,jump.trim());
  if(value===null){setError('Choose a date from seven days ahead through the next 365 days. Use YYYY-MM-DD.');return;}
  choose(value);setJumpOpen(false);
 };
 const button=(label:string,action:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{disabled}} style={[styles.button,primary?buttons.primary:buttons.tile,disabled&&styles.disabled]} onPress={action}><Text style={buttons.label}>{label}</Text></Pressable>;
 const last=rows.at(-1);
 return <View style={styles.root} testID="later-agenda-screen">
  <BlueHourHeader title={full?"Saved plan":"Later tasks"} back={{label:props.backLabel,onPress:props.onBack}} action={{label:'Refresh',onPress:refresh,disabled:busy}}/>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   {!full&&<View style={styles.hero}><Text style={styles.heroKicker}>SAVED ONE-OFF TASKS</Text><Text style={styles.heroText}>{singleDay?"Only tasks saved for this exact date. This is not your full schedule.":"Your saved one-off tasks beyond this week. Review a task to edit or archive it."}</Text></View>}
   <View style={styles.panel}>
    {full?<><View style={styles.dateNavigation}>
     <Pressable accessibilityRole="button" accessibilityLabel="Previous day" accessibilityState={{disabled:offset===7||busy}} disabled={offset===7||busy} onPress={()=>choose(Math.max(7,offset-1))} style={[styles.dateArrow,buttons.tile,(offset===7||busy)&&styles.disabled]}><Text style={styles.arrowText}>‹</Text></Pressable>
     <View style={styles.dateCenter}><Text accessibilityRole="header" style={styles.dateKicker}>Selected date</Text><Text style={styles.dateLarge} accessibilityLiveRegion="polite">{range?formatProjectDate(range.start):'Calendar unavailable'}</Text><Text style={styles.copy}>{props.zone}</Text></View>
     <Pressable accessibilityRole="button" accessibilityLabel="Next day" accessibilityState={{disabled:offset===365||busy}} disabled={offset===365||busy} onPress={()=>choose(Math.min(365,offset+1))} style={[styles.dateArrow,buttons.tile,(offset===365||busy)&&styles.disabled]}><Text style={styles.arrowText}>›</Text></Pressable>
    </View><Text style={styles.planLimit}>Not your full schedule. Routines, prayers and private reminders are not projected.</Text></>:<>
    <Text accessibilityRole="header" style={styles.heading}>{singleDay?"Selected date":"Date range"}</Text>
    {!!range&&<Text style={styles.copy} accessibilityLiveRegion="polite">{formatProjectDate(range.start)}{singleDay?"":" to "+formatProjectDate(range.end)} · {props.zone}</Text>}
    <View style={styles.row}>{button(singleDay?'Previous day':'Previous range',()=>choose(Math.max(7,offset-(singleDay?1:30))),offset===7||busy)}{button(singleDay?'Next day':'Next range',()=>choose(Math.min(365,offset+(singleDay?1:30))),offset+(singleDay?0:29)>=365||busy)}</View>
    {button(singleDay?'Show 30-day range':'Show only this date',()=>setSelection({...view,singleDay:!singleDay}),busy)}</>}
    {singleDay&&props.cardSource&&<View style={styles.modeRow}>{([{label:'Tasks only',value:false},{label:'Tasks + cards',value:true}] as const).map(item=><Pressable key={item.label} accessibilityRole="radio" accessibilityLabel={item.label} aria-checked={includeCards===item.value} accessibilityState={{checked:includeCards===item.value}} onPress={()=>setSelection({...view,includeCards:item.value})} style={[styles.mode,includeCards===item.value&&styles.modeSelected]}><Text style={includeCards===item.value?styles.modeSelectedText:styles.modeText}>{includeCards===item.value?'✓ ':''}{item.label}</Text></Pressable>)}</View>}
    {full?<View style={styles.modeRow}><Pressable accessibilityRole="button" accessibilityLabel="Show 30-day range" disabled={busy} onPress={()=>setSelection({...view,singleDay:false})} style={[styles.secondary,(busy)&&styles.disabled]}><Text style={styles.secondaryText}>30-day range</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={jumpOpen?'Hide date jump':'Jump to date'} accessibilityState={{expanded:jumpOpen}} onPress={()=>setJumpOpen(v=>!v)} style={styles.secondary}><Text style={styles.secondaryText}>{jumpOpen?'Hide jump':'Jump to date'}</Text></Pressable></View>:
    <Pressable accessibilityRole="button" accessibilityState={{expanded:jumpOpen}} onPress={()=>setJumpOpen(v=>!v)} style={[styles.button,buttons.tile]}><Text style={buttons.label}>{jumpOpen?'Hide date jump':'Jump to date'}</Text></Pressable>}
    {full&&visible&&<Text style={styles.savedCountLabel}>{rows.length}{more?'+':''} saved task{rows.length===1&&!more?'':'s'} · listed below</Text>}
    {singleDay&&range&&props.onCreateTask&&<Pressable accessibilityRole="button" accessibilityLabel="Add task on selected date"
      accessibilityHint={'Open reviewed task creation for '+formatProjectDate(range.start)}
      accessibilityState={{disabled:!visible||busy||!!error||!props.ready}} disabled={!visible||busy||!!error||!props.ready}
      onPress={()=>{if(!lock.current&&visible&&!busy&&!error&&props.ready&&currentIdentity.current===identity)props.onCreateTask?.(range.start);}}
      style={[styles.planAdd,buttons.primary,(!visible||busy||!!error||!props.ready)&&styles.disabled]}><Text style={buttons.label}>+ Add task for date</Text></Pressable>}

    {jumpOpen&&<><TextInput accessibilityLabel="Later task start date" placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} value={jump} onChangeText={setJump} maxLength={10} style={styles.input}/>
    {button(singleDay?'Show selected date':'Show date range',go,busy,true)}</>}
   </View>
   {singleDay&&props.creationNotice&&<View style={styles.creationNotice} testID="later-date-task-saved">
    <Text accessibilityLiveRegion="polite" style={styles.creationText}>{props.creationNotice.message}</Text>
    <View style={styles.row}>{range?.start!==props.creationNotice.date&&laterAgendaOffset(props.today,props.creationNotice.date)!==null&&button('Open saved date',()=>{const next=laterAgendaOffset(props.today,props.creationNotice!.date);if(next!==null){choose(next);setJumpOpen(false);}},busy)}
    {props.onDismissCreation&&button('Dismiss saved task notice',props.onDismissCreation)}</View>
   </View>}
   {!props.ready?<View style={styles.panel}><Text style={styles.copy}>Your account calendar is not available yet. Refresh when connected.</Text>{button('Refresh calendar',refresh,busy)}</View>:null}
   {!!error&&<View style={styles.panel}><Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>{button('Refresh saved tasks',refresh,busy)}</View>}
   {busy&&<Text style={styles.status} accessibilityLiveRegion="polite">Checking saved tasks…</Text>}
   {full&&range&&<LaterPlanCards key={range.start} source={props.cardSource} owner={props.owner} day={range.start} today={props.today} zone={props.zone} ready={props.ready} revision={reload} onOpen={props.onOpenCard?id=>props.onOpenCard?.(id,range.start):undefined}/>}
   {visible&&<View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>Saved tasks · {rows.length} loaded{more?' +':''}</Text>
    {!rows.length?<Text style={styles.copy}>{singleDay?'No saved one-off tasks on this date.':'No saved one-off tasks in this range.'}</Text>:rows.map((task,i)=><View key={task.id} style={styles.task}>
     {(i===0||rows[i-1].day!==task.day)&&<Text accessibilityRole="header" style={styles.day}>{formatProjectDate(task.day)}</Text>}
     <Text style={styles.taskTitle}>{task.title}</Text>
     <Text style={styles.copy}>{laterAgendaClock(task,props.zone)} · {task.minutes===null?'No length set':task.minutes+' min'} · Effort {task.effort}/5</Text>
     <Text style={styles.copy}>{task.important?'Important · ':''}{task.status==='done'?'Completed':task.status==='skipped'?'Skipped':'Pending'}</Text>
     {task.status==='pending'&&props.onReviewTask&&<Pressable accessibilityRole="button" accessibilityLabel={'Review task '+task.title} disabled={busy} onPress={()=>props.onReviewTask?.(task.id)} style={[styles.button,buttons.tile,busy&&styles.disabled]}><Text style={buttons.label}>Review task</Text></Pressable>}
    </View>)}
    {more&&last&&button('Load more saved tasks',()=>void load({day:last.day,id:last.id}),busy,true)}
    {!!rows.length&&!more&&!error&&<Text style={styles.copy}>{singleDay?'All saved one-off tasks on this date are shown.':'All saved one-off tasks in this date range are shown.'}</Text>}
   </View>}
   <View style={styles.panel}><Text style={styles.copy}>Routine definitions and their start dates are shown under Agenda → Coming up. Nothing changes without your review.</Text>{props.onReviewRecovery&&button('Check unfinished edit',props.onReviewRecovery,busy)}{button('Back to '+props.backLabel,props.onBack)}</View>
  </ScrollView>
 </View>;
}
const base=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},content:{padding:16,gap:12,paddingBottom:28},
 hero:{padding:12,borderRadius:10,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border,gap:5},
 heroKicker:{fontSize:12,fontWeight:"800",letterSpacing:1,color:semantic.plan.ink},heroText:{fontSize:14,color:semantic.plan.ink,lineHeight:20},
 panel:{padding:14,borderRadius:12,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,gap:10},
 heading:{fontSize:16,fontWeight:'700',color:theme.colors.textPrimary},copy:{fontSize:13,lineHeight:18,color:theme.colors.textSecondary},
 input:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,paddingHorizontal:12,color:theme.colors.textPrimary,backgroundColor:theme.colors.surfaceMuted},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8},button:{minHeight:44,paddingHorizontal:12,paddingVertical:8,alignItems:'center',justifyContent:'center',flexGrow:1},disabled:{opacity:.48},
 dateNavigation:{flexDirection:'row',alignItems:'center',gap:8},dateCenter:{flex:1,alignItems:'center',gap:2},dateKicker:{fontSize:11,fontWeight:'800',color:theme.colors.textSecondary},dateLarge:{fontSize:18,fontWeight:'800',color:theme.colors.textPrimary,textAlign:'center'},dateArrow:{width:48,minWidth:48,minHeight:48,flexShrink:0,alignItems:'center',justifyContent:'center'},arrowText:{fontSize:26,fontWeight:'800',color:blue.paper},
 planAdd:{minHeight:48,padding:8,alignItems:'center',justifyContent:'center'},creationNotice:{backgroundColor:semantic.done.surface,borderWidth:1,borderColor:semantic.done.border,borderRadius:10,padding:10,gap:6},creationText:{fontSize:14,lineHeight:20,color:semantic.done.ink,fontWeight:'800'},
 planLimit:{fontSize:12,lineHeight:17,color:semantic.plan.ink,backgroundColor:semantic.plan.surface,borderRadius:7,padding:8},savedCountLabel:{fontWeight:'700',fontSize:12,color:semantic.muted.ink},
 modeRow:{flexDirection:'row',gap:8},mode:{flex:1,minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center',padding:6,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,backgroundColor:theme.colors.surfaceMuted},modeSelected:{borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},modeText:{fontSize:12,fontWeight:'700',color:theme.colors.textSecondary},modeSelectedText:{fontSize:12,fontWeight:'800',color:semantic.plan.ink},
 secondary:{flex:1,minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:theme.colors.border},secondaryText:{fontSize:12,fontWeight:'700',color:semantic.paperLink},
 task:{paddingVertical:8,gap:4,borderTopWidth:1,borderColor:theme.colors.border},day:{fontSize:13,fontWeight:'700',color:theme.colors.textSecondary},taskTitle:{fontSize:16,fontWeight:'700',color:theme.colors.textPrimary},
 error:{fontSize:13,color:theme.colors.errorText},status:{color:theme.colors.textInverse,paddingHorizontal:8,fontSize:13}
});
