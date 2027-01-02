import {useEffect,useRef,useState,type ComponentRef,type ReactNode} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,laterAgendaClock,laterAgendaOffset,laterAgendaWindow,parseLaterAgendaPage,verifiedLaterAgendaSeed,type LaterAgendaSeed,type LaterAgendaCursor,type LaterAgendaRow} from '@foundation/core';
import {supabase} from '../lib/supabase';
import LaterRoutineDay,{LaterOneOffContinuations} from './LaterRoutineDay';
import LaterProtectedTime,{type LaterProtectedSource} from './LaterProtectedTime';
import LaterPrivateReminders,{type LaterPrivateReminderSource} from './LaterPrivateReminders';
import LaterPrayerWindows,{type LaterPrayerSource} from './LaterPrayerWindows';
import LaterPlanCards,{type LaterPlanCardSource} from './LaterPlanCards';
import BlueHourHeader from './BlueHourHeader';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {theme} from '../theme/theme';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';

const sections=[
 {id:'date',label:'Date & controls',tone:semantic.muted},
 {id:'tasks',label:'Saved tasks',tone:semantic.plan},
 {id:'earlier',label:'Earlier tasks',tone:semantic.done},
 {id:'routines',label:'Routine plans',tone:semantic.plan},
 {id:'study',label:'Study & deadlines',tone:semantic.deadline},
 {id:'protected',label:'Protected time',tone:semantic.care},
 {id:'private',label:'Private reminders',tone:semantic.muted},
 {id:'prayer',label:'Prayer windows',tone:semantic.prayer},
] as const;
type PlanSection=typeof sections[number]['id'];
type Props={owner:string;today:string;zone:string;ready:boolean;backLabel:string;onBack:()=>void;onRefreshProfile:()=>void;revision?:number;initialSeed?:LaterAgendaSeed;onReviewTask?:(id:string)=>void;onReviewRecovery?:()=>void;cardSource?:LaterPlanCardSource;protectedSource?:LaterProtectedSource;privateReminderSource?:LaterPrivateReminderSource;prayerSource?:LaterPrayerSource;onOpenCard?:(id:string,day:string,overview?:boolean,stepId?:string)=>void;onCreateTask?:(date:string)=>void;creationNotice?:{message:string;date:string};onDismissCreation?:()=>void};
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
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const sectionScope=JSON.stringify([scope,offset,singleDay,full]);
 const anchorState=useRef<{scope:string;positions:Partial<Record<PlanSection,number>>}>({scope:sectionScope,positions:{}});
 if(anchorState.current.scope!==sectionScope)anchorState.current={scope:sectionScope,positions:{}};
 const [sectionMenu,setSectionMenu]=useState(false),[sectionMessage,setSectionMessage]=useState('');
 const jumpSequence=useRef(0);
 useEffect(()=>{++jumpSequence.current;setSectionMenu(false);setSectionMessage('');scroll.current?.scrollTo({y:0,animated:false});return()=>{++jumpSequence.current;};},[sectionScope]);
 const anchor=(id:PlanSection,children:ReactNode)=><View key={sectionScope+id} collapsable={false} testID={'later-anchor-'+id} onLayout={event=>{
   if(anchorState.current.scope===sectionScope)anchorState.current.positions[id]=event.nativeEvent.layout.y;
 }}>{children}</View>;
 const goToSection=(id:PlanSection)=>{
   const sequence=++jumpSequence.current,requestedScope=sectionScope;
   setSectionMenu(false);setSectionMessage('');
   // The navigator sits outside the ScrollView. Resolve the latest committed
   // layout after it closes, including any preceding asynchronously loaded rows.
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(jumpSequence.current!==sequence||anchorState.current.scope!==requestedScope)return;
    const positions=anchorState.current.positions,local=positions[id];
    const nested=id==='private'||id==='prayer';
    const y=id==='date'?0:local===undefined||nested&&positions.protected===undefined?undefined:local+(nested?positions.protected!:0);
    if(y===undefined){setSectionMessage('That section is still loading. Try again.');return;}
    scroll.current?.scrollTo({y:Math.max(0,y-3),animated:false});
   }));
 };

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
  {full&&range&&<View style={styles.navigator} testID="later-section-nav">
   <Pressable accessibilityRole="button" accessibilityLabel="Jump to plan section" accessibilityState={{expanded:sectionMenu}} onPress={()=>{++jumpSequence.current;setSectionMenu(v=>!v);setSectionMessage('');}} style={styles.navigatorToggle}>
    <View style={styles.navigatorDate}><Text style={styles.navigatorKicker}>ON THIS DATE</Text><Text style={styles.navigatorLabel}>{formatProjectDate(range.start)}</Text></View>
    <View style={styles.navigatorAction}><Text style={styles.navigatorActionText}>Jump to section {sectionMenu?'▴':'▾'}</Text></View>
   </Pressable>
   {sectionMenu&&<View style={styles.navigatorGrid} testID="later-section-menu">
    {sections.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Go to '+item.label} accessibilityState={{disabled:item.id==='tasks'&&!visible}} disabled={item.id==='tasks'&&!visible} onPress={()=>goToSection(item.id)} style={[styles.navigatorOption,{backgroundColor:item.tone.surface,borderColor:item.tone.border},item.id==='tasks'&&!visible&&styles.disabled]}>
      <Text style={[styles.navigatorOptionText,{color:item.tone.ink}]}>{item.label}</Text><Text accessible={false} aria-hidden style={{color:item.tone.ink,fontWeight:'800'}}>›</Text>
    </Pressable>)}
   </View>}
   {!!sectionMessage&&<Text style={styles.navigatorLabel} accessibilityLiveRegion="polite">{sectionMessage}</Text>}
  </View>}
  <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <View style={styles.panel} testID="later-anchor-date">
    <View style={styles.dateNavigation}>
     <Pressable accessibilityRole="button" accessibilityLabel={singleDay?"Previous day":"Previous range"} accessibilityState={{disabled:offset===7||busy}} disabled={offset===7||busy} onPress={()=>choose(Math.max(7,offset-(singleDay?1:30)))} style={[styles.dateArrow,buttons.tile,(offset===7||busy)&&styles.disabled]}><Text style={styles.arrowText}>‹</Text></Pressable>
     <View style={styles.dateCenter}><Text accessibilityRole="header" style={styles.dateKicker}>{singleDay?'Selected date':'Date range'}</Text><Text style={styles.dateLarge} accessibilityLiveRegion="polite">{range?formatProjectDate(range.start):'Calendar unavailable'}</Text>{range&&!singleDay&&<Text style={styles.dateEnd}>to {formatProjectDate(range.end)}</Text>}<Text style={styles.zone}>{props.zone}</Text></View>
     <Pressable accessibilityRole="button" accessibilityLabel={singleDay?"Next day":"Next range"} accessibilityState={{disabled:offset+(singleDay?0:29)>=365||busy}} disabled={offset+(singleDay?0:29)>=365||busy} onPress={()=>choose(Math.min(365,offset+(singleDay?1:30)))} style={[styles.dateArrow,buttons.tile,(offset+(singleDay?0:29)>=365||busy)&&styles.disabled]}><Text style={styles.arrowText}>›</Text></Pressable>
    </View>
    <Text style={styles.planLimit}>{full?'Not your full schedule. Saved task starts, earlier windows and routine plans are separate; private and prayer times can be checked explicitly below.':singleDay?'Only tasks saved for this exact date. This is not your full schedule.':'Your saved one-off tasks beyond this week. Review a task to edit or archive it.'}</Text>
    {singleDay&&props.cardSource&&<View style={styles.modeRow}>{([{label:'Tasks only',value:false},{label:'Saved plan',value:true}] as const).map(item=><Pressable key={item.label} accessibilityRole="radio" accessibilityLabel={item.label} aria-checked={includeCards===item.value} accessibilityState={{checked:includeCards===item.value}} onPress={()=>setSelection({...view,includeCards:item.value})} style={[styles.mode,includeCards===item.value&&styles.modeSelected]}><Text style={includeCards===item.value?styles.modeSelectedText:styles.modeText}>{includeCards===item.value?'✓ ':''}{item.label}</Text></Pressable>)}</View>}
    <View style={styles.modeRow}>
     <Pressable accessibilityRole="button" accessibilityLabel={singleDay?'Show 30-day range':'Show only this date'} accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>setSelection({...view,singleDay:!singleDay})} style={[styles.secondary,busy&&styles.disabled]}><Text style={styles.secondaryText}>{singleDay?'30-day range':'Single date'}</Text></Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel={jumpOpen?'Hide date jump':'Jump to date'} accessibilityState={{expanded:jumpOpen}} onPress={()=>setJumpOpen(v=>!v)} style={styles.secondary}><Text style={styles.secondaryText}>{jumpOpen?'Hide jump':'Jump to date'}</Text></Pressable>
    </View>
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
   {full&&range&&anchor("study",<LaterPlanCards key={"cards:"+range.start} source={props.cardSource} owner={props.owner} day={range.start} today={props.today} zone={props.zone} ready={props.ready} revision={reload} onOpen={props.onOpenCard?(id,overview,stepId)=>props.onOpenCard?.(id,range.start,overview,stepId):undefined}/>)}
   {full&&range&&anchor("protected",<LaterProtectedTime key={"protected:"+range.start} source={props.protectedSource} owner={props.owner} day={range.start} today={props.today} zone={props.zone} ready={props.ready} revision={reload}>{anchor("private",<LaterPrivateReminders source={props.privateReminderSource} owner={props.owner} day={range.start} today={props.today} zone={props.zone} revision={reload} ready={props.ready}/>)}{anchor("prayer",<LaterPrayerWindows source={props.prayerSource} owner={props.owner} day={range.start} today={props.today} zone={props.zone} revision={reload} ready={props.ready}/>)}</LaterProtectedTime>)}
   {full&&range&&anchor("earlier",<LaterOneOffContinuations key={"earlier-tasks:"+range.start} owner={props.owner} today={props.today} zone={props.zone} day={range.start} ready={props.ready} revision={identity}/>)}
   {visible&&anchor("tasks",<View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>{full?'Tasks starting on this date':'Saved tasks'} · {rows.length} loaded{more?' +':''}</Text>
    {!rows.length?<View style={styles.empty}><Text style={styles.emptyTitle}>{full?'No new task starts':'A clear page'}</Text><Text style={styles.copy}>{full?'No saved one-off tasks start on this date.':singleDay?'No saved one-off tasks on this date.':'No saved one-off tasks in this range.'}</Text></View>:rows.map((task,i)=>{
     const newDay=i===0||rows[i-1].day!==task.day;
     const done=task.status==='done',skipped=task.status==='skipped';
     const statusSurface=done?styles.doneBadge:skipped?styles.skippedBadge:task.important?styles.importantBadge:styles.pendingBadge;
     const statusInk=done?styles.doneInk:skipped?styles.skippedInk:task.important?styles.importantInk:styles.pendingInk;
     return <View key={task.id} style={styles.taskGroup}>
      {newDay&&<View style={styles.dayBanner}><Text accessibilityRole="header" style={styles.day}>{formatProjectDate(task.day)}</Text></View>}
      <View style={[styles.task,done?styles.taskDone:skipped?styles.taskSkipped:task.important?styles.taskImportant:styles.taskPending]}>
       <View style={styles.taskTop}><Text style={styles.taskTitle}>{task.title}</Text><View style={[styles.statusBadge,statusSurface]}><Text style={[styles.badgeText,statusInk]}>{task.important?'Important · ':''}{done?'Completed':skipped?'Skipped':'Pending'}</Text></View></View>
       <Text style={styles.copy}>{laterAgendaClock(task,props.zone)} · {task.minutes===null?'No length set':task.minutes+' min'} · Effort {task.effort}/5</Text>
       {task.status==='pending'&&props.onReviewTask&&<Pressable accessibilityRole="button" accessibilityLabel={'Review task '+task.title} accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>props.onReviewTask?.(task.id)} style={[styles.reviewLink,busy&&styles.disabled]}><Text style={styles.reviewText}>Review task →</Text></Pressable>}
      </View>
     </View>;
    })}
    {more&&last&&button('Load more saved tasks',()=>void load({day:last.day,id:last.id}),busy,true)}
    {!!rows.length&&!more&&!error&&<Text style={styles.copy}>{singleDay?'All saved one-off tasks on this date are shown.':'All saved one-off tasks in this date range are shown.'}</Text>}
   </View>)}
   {full&&range&&anchor("routines",<LaterRoutineDay key={"routines:"+range.start} owner={props.owner} today={props.today} zone={props.zone} day={range.start} ready={props.ready} revision={identity}/>)}
   <View style={styles.panel}><Text style={styles.copy}>Routine definitions and their start dates are shown under Agenda → Coming up. Nothing changes without your review.</Text>{props.onReviewRecovery&&button('Check unfinished edit',props.onReviewRecovery,busy)}{button('Back to '+props.backLabel,props.onBack)}</View>
  </ScrollView>
 </View>;
}
const base=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},content:{padding:12,gap:12,paddingBottom:28},
 navigator:{paddingHorizontal:12,paddingVertical:6,backgroundColor:blue.night,borderBottomWidth:1,borderBottomColor:blue.tileBorder,gap:6},
 navigatorToggle:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:44,gap:8},
 navigatorDate:{flex:1,gap:2},navigatorKicker:{fontSize:9,fontWeight:'800',letterSpacing:.9,color:semantic.secondaryLink},navigatorLabel:{fontSize:13,color:blue.paper,fontWeight:'800'},
 navigatorAction:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,paddingHorizontal:10,minHeight:44,justifyContent:'center'},navigatorActionText:{color:semantic.plan.ink,fontSize:12,fontWeight:'800'},
 navigatorGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:6,paddingBottom:4},
 navigatorOption:{width:'48%',minHeight:44,borderRadius:8,borderWidth:1,paddingHorizontal:9,paddingVertical:6,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4},
 navigatorOptionText:{fontSize:12,fontWeight:'800',flexShrink:1},
 panel:{padding:14,borderRadius:12,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,gap:10},
 heading:{fontSize:16,fontWeight:'700',color:theme.colors.textPrimary},copy:{fontSize:13,lineHeight:18,color:theme.colors.textSecondary},
 input:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,paddingHorizontal:12,color:theme.colors.textPrimary,backgroundColor:theme.colors.surfaceMuted},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8},button:{minHeight:44,paddingHorizontal:12,paddingVertical:8,alignItems:'center',justifyContent:'center',flexGrow:1},disabled:{opacity:.48},
 dateNavigation:{flexDirection:'row',alignItems:'center',gap:8},dateCenter:{flex:1,alignItems:'center',gap:2},dateKicker:{fontSize:11,fontWeight:'800',letterSpacing:.7,color:semantic.plan.ink},dateLarge:{fontSize:19,fontWeight:'800',color:theme.colors.textPrimary,textAlign:'center'},dateEnd:{fontSize:15,fontWeight:'700',color:theme.colors.textSecondary,textAlign:'center'},zone:{fontSize:11,color:theme.colors.textMuted,textAlign:'center'},dateArrow:{width:48,minWidth:48,minHeight:48,flexShrink:0,alignItems:'center',justifyContent:'center'},arrowText:{fontSize:26,fontWeight:'800',color:blue.paper},
 planAdd:{minHeight:48,padding:8,alignItems:'center',justifyContent:'center'},creationNotice:{backgroundColor:semantic.done.surface,borderWidth:1,borderColor:semantic.done.border,borderRadius:10,padding:10,gap:6},creationText:{fontSize:14,lineHeight:20,color:semantic.done.ink,fontWeight:'800'},
 planLimit:{fontSize:12,lineHeight:17,color:semantic.plan.ink,backgroundColor:semantic.plan.surface,borderRadius:7,padding:8},savedCountLabel:{fontWeight:'700',fontSize:12,color:semantic.muted.ink},
 modeRow:{flexDirection:'row',gap:8},mode:{flex:1,minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center',padding:6,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,backgroundColor:theme.colors.surfaceMuted},modeSelected:{borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},modeText:{fontSize:12,fontWeight:'700',color:theme.colors.textSecondary},modeSelectedText:{fontSize:12,fontWeight:'800',color:semantic.plan.ink},
 secondary:{flex:1,minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:theme.colors.border},secondaryText:{fontSize:12,fontWeight:'700',color:semantic.paperLink},
 taskGroup:{gap:6},dayBanner:{paddingVertical:5,paddingHorizontal:9,borderRadius:6,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1},day:{fontSize:13,fontWeight:'800',color:semantic.plan.ink},
 task:{paddingHorizontal:10,paddingTop:10,paddingBottom:8,gap:5,borderRadius:8,borderWidth:1,borderLeftWidth:4,backgroundColor:theme.colors.surfaceMuted},taskPending:{borderColor:theme.colors.border,borderLeftColor:semantic.plan.border},taskImportant:{borderColor:semantic.pending.border,borderLeftColor:semantic.pending.border},taskDone:{borderColor:semantic.done.border,borderLeftColor:semantic.done.border},taskSkipped:{borderColor:semantic.muted.border,borderLeftColor:semantic.muted.border},
 taskTop:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',columnGap:8,rowGap:5},taskTitle:{flexGrow:1,flexShrink:1,minWidth:100,fontSize:16,lineHeight:21,fontWeight:'800',color:theme.colors.textPrimary},
 statusBadge:{borderWidth:1,borderRadius:6,paddingHorizontal:7,paddingVertical:4,alignSelf:'flex-start'},badgeText:{fontSize:11,fontWeight:'800'},
 pendingBadge:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},pendingInk:{color:semantic.plan.ink},importantBadge:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},importantInk:{color:semantic.pending.ink},doneBadge:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},doneInk:{color:semantic.done.ink},skippedBadge:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},skippedInk:{color:semantic.muted.ink},
 reviewLink:{alignSelf:'flex-start',minHeight:44,justifyContent:'center',paddingRight:12},reviewText:{color:semantic.paperLink,fontWeight:'800',fontSize:13},empty:{padding:12,gap:5,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8},emptyTitle:{fontSize:16,fontWeight:'800',color:semantic.care.ink},
 error:{fontSize:13,color:theme.colors.errorText},status:{color:theme.colors.textInverse,paddingHorizontal:8,fontSize:13}
});
