import * as Crypto from 'expo-crypto';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,parseCarryReceipt,parseHistoryCorrectionReceipt,recoveryStatusLabel,recoveryDays,historyDays,recoveryStudy,recoveryTaskCounts,type ProjectCard,type CarryReview,type RecoverySnapshot,type RecoveryStudy,type HistoryCorrectionReview,type RecoveryStatus,type RecentRecoveryScope,type HistoricalTaskFocus,historicalTaskFocusCurrent,sameHistoricalTaskFocus,laterAgendaClock} from '@foundation/core';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import QuestArtBadge from './QuestArtBadge';
import {supabase} from '../lib/supabase';
import {readRecoveryDay} from '../lib/recoveryHistory';
import RecentRecoveryOverview from './RecentRecoveryOverview';

export default function PreviousDayRecovery({owner,today,zone,cards,studyReady,onStudy,onTodayPlan,onViewToday,onRecovered,onActiveChange,initialOpen=false,initialDay,initialOverview,initialFocus}:{
 owner:string;today:string;zone:string;cards:readonly ProjectCard[];studyReady:boolean;onStudy:(study:RecoveryStudy)=>void;onTodayPlan:()=>void;onViewToday:()=>void;onRecovered?:()=>Promise<void>|void;onActiveChange?:(active:boolean)=>void;initialOpen?:boolean;initialDay?:string;initialOverview?:RecentRecoveryScope;initialFocus?:HistoricalTaskFocus;
}){
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

 const [open,setOpen]=useState(initialOpen),[index,setIndex]=useState(()=>initialDay?historyDays(today).indexOf(initialDay):0),[reload,setReload]=useState(0);
 const [focus,setFocus]=useState<HistoricalTaskFocus|undefined>(initialFocus);
 const [overview,setOverview]=useState<RecentRecoveryScope|undefined>(initialOverview);
 const [snapshot,setSnapshot]=useState<RecoverySnapshot|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const request=useRef(0),savingRef=useRef(false),mounted=useRef(false);
 const [carry,setCarry]=useState<CarryReview|null>(null),[saving,setSaving]=useState(false),[carryNotice,setCarryNotice]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const [correction,setCorrection]=useState<HistoryCorrectionReview|null>(null),[correctionNotice,setCorrectionNotice]=useState('');
 const [choosing,setChoosing]=useState<string|null>(null);
 const resetCorrection=()=>{setCorrection(null);setChoosing(null);setCorrectionNotice('')};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{onActiveChange?.(open);return()=>onActiveChange?.(false)},[open,onActiveChange]);
 const days=historyDays(today),day=days[index],recent=recoveryDays(today).includes(day);
 const invalidFocus=!!focus&&(!day||!historicalTaskFocusCurrent(focus,owner,today,zone,day));
 const [dateEntry,setDateEntry]=useState(false),[dateInput,setDateInput]=useState(''),[dateError,setDateError]=useState('');
 // Identity, date and timezone are also checked on the server and in the
 // returned result. Older responses cannot populate another selected day.
 useEffect(()=>{
  setSnapshot(null);setError('');
  const generation=++request.current;
  if(!open||!day||overview||invalidFocus){setLoading(false);return;}
  setLoading(true);
  let active=true;
  const current=()=>active&&generation===request.current;
  void (async()=>{
   try{
    const result=await readRecoveryDay({owner,today,zone},day,current);
    if(current())setSnapshot(result);
   }catch{if(current())setError('Couldn’t confirm the saved records for that day. They were not changed.');}
   finally{if(current())setLoading(false);}
  })();
  return()=>{active=false;};
 },[owner,today,zone,day,open,reload,overview,invalidFocus]);
 const displayed=snapshot?.day===day?snapshot:null;
 const activeFocus=focus&&day&&historicalTaskFocusCurrent(focus,owner,today,zone,day)?focus:null;
 const focusedRow=activeFocus&&displayed?displayed.rows.find(row=>row.id===activeFocus.row.id):null;
 const focusMatches=!!(activeFocus&&focusedRow&&sameHistoricalTaskFocus(activeFocus,focusedRow));
 const visibleRows=activeFocus?(focusMatches&&focusedRow?[focusedRow]:[]):displayed?.rows??[];
 const counts=displayed?recoveryTaskCounts(displayed.rows):null;
 const study=studyReady&&day?recoveryStudy(cards,day):null;
 const resetCarry=()=>{setCarry(null);setCarryNotice('');setConfirmed(false)};
 const change=(next:number)=>{setFocus(undefined);++request.current;setOverview(undefined);setSnapshot(null);setError('');resetCarry();resetCorrection();setDateEntry(false);setDateError('');setIndex(next)};
 const openOverview=()=>{setFocus(undefined);++request.current;setSnapshot(null);setError('');resetCarry();resetCorrection();setDateEntry(false);setDateError('');setOverview({owner,today,zone});setOpen(true);};
 const jump=()=>{const next=days.indexOf(dateInput.trim());if(next<0){setDateError('Choose a valid date in the last 30 past days (YYYY-MM-DD).');return;}if(next===index){setDateEntry(false);setDateError('');return;}change(next)};
 const confirmCarry=async()=>{
  if(!carry||!day||!displayed||!recent||savingRef.current)return;
  const reviewed=carry,client=supabase;
  if(!client)return;
  savingRef.current=true;setSaving(true);setCarryNotice('');setConfirmed(false);
  try{
   const {data:auth,error:authError}=await client.auth.getSession();
   if(authError||auth.session?.user.id!==owner)throw Error();
   const {data,error}=await client.rpc('carry_forward_one_off_task',{
    expected_owner:owner,expected_zone:zone,expected_today:today,source_id:reviewed.id,expected_day:day,
    expected_title:reviewed.title,expected_effort:reviewed.effort,expected_important:reviewed.important,expected_duration:reviewed.durationMinutes
   });
   if(error)throw Error();
   const {data:after,error:afterError}=await client.auth.getSession();
   if(afterError||after.session?.user.id!==owner)throw Error();
   if(!mounted.current)return;
   const receipt=parseCarryReceipt(data,owner,reviewed.id,today);
   if(receipt){
    setCarry(null);setConfirmed(true);
    setCarryNotice('Brought forward to today with no time set. Your original history and rewards stayed unchanged.');
    ++request.current;setSnapshot(null);setReload(v=>v+1);
    // A refresh failure does not undo the confirmed server receipt.
    try{await onRecovered?.();}catch{if(mounted.current)setCarryNotice('Brought forward. Refresh Agenda to see the saved task.');}
   }else if(['already_carried','source_changed','calendar_changed','day_unavailable','locked'].includes(data?.outcome)){
    setCarry(null);setCarryNotice(data.outcome==='locked'?'This task is temporarily locked. Try again later.':'The saved task or calendar changed. Review the updated history before deciding.');
    ++request.current;setSnapshot(null);setReload(v=>v+1);
   }else throw Error();
  }catch{if(mounted.current)setCarryNotice('Couldn’t confirm the change. You can retry this exact review safely or refresh and look at the saved history.');}
  finally{savingRef.current=false;if(mounted.current)setSaving(false);}
 };
 const confirmCorrection=async()=>{
  if(!correction||!day||!displayed||!recent||savingRef.current)return;
  const reviewed=correction,client=supabase;if(!client)return;
  savingRef.current=true;setSaving(true);setCorrectionNotice('');
  try{
   const {data:auth,error:authError}=await client.auth.getSession();
   if(authError||auth.session?.user.id!==owner)throw Error();
   const {data,error}=await client.rpc('correct_closed_task_history',{
    expected_owner:owner,expected_zone:zone,expected_today:today,expected_day:day,source_id:reviewed.id,
    expected_title:reviewed.title,expected_original:reviewed.original,expected_revision:reviewed.revision,
    reported:reviewed.reported,request_id:reviewed.requestId
   });
   if(error)throw Error();
   const {data:after,error:afterError}=await client.auth.getSession();
   if(afterError||after.session?.user.id!==owner)throw Error();
   if(!mounted.current)return;
   if(parseHistoryCorrectionReceipt(data,owner,zone,today,day,reviewed)){
    setFocus(current=>current?.row.id===reviewed.id?{...current,row:{...current.row,corrected_status:reviewed.reported}}:current);setCorrection(null);setChoosing(null);setCorrectionNotice('Your correction is saved separately. Original rewards and day results stayed the same.');
    ++request.current;setSnapshot(null);setReload(v=>v+1);
   }else if(['source_changed','calendar_changed','day_unavailable','already_carried'].includes(data?.outcome)){
    setCorrection(null);setChoosing(null);setCorrectionNotice('The saved history changed. Please review it again before correcting.');
    ++request.current;setSnapshot(null);setReload(v=>v+1);
   }else throw Error();
  }catch{if(mounted.current)setCorrectionNotice('Couldn’t confirm the correction. Retry this exact review safely, or refresh the history.');}
  finally{savingRef.current=false;if(mounted.current)setSaving(false)}
 };
 const [visible,setVisible]=useState(8),[studyVisible,setStudyVisible]=useState(8);
 useEffect(()=>{setVisible(8);setStudyVisible(8);},[day,open]);
 const button=(label:string,action:()=>void,disabled=false,primary=false,visibleLabel=label,fill=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled||saving}
  accessibilityState={{disabled:disabled||saving}} onPress={action} style={({pressed})=>[styles.button,fill&&styles.navButton,primary&&buttonArt.primary,(disabled||saving)&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={[buttonArt.label,fill&&styles.navLabel]}>{visibleLabel}</Text></Pressable>;
 return <View style={styles.panel} testID="previous-day-recovery">
  <View style={styles.row}><QuestArtBadge id="agenda" tone={meaning.plan} compact inset/><Text accessibilityRole="header" style={styles.heading}>{open?(overview?'Recent days':'Look back'):'A fresh start'}</Text>
   {button(open?'Close previous day review':'Review a previous day',()=>{++request.current;setSnapshot(null);setFocus(undefined);resetCarry();resetCorrection();setDateEntry(false);setDateError('');setOverview(undefined);setOpen(v=>!v)},!open&&!day&&index!==-1,false,open?'Close review':'Review a previous day')}</View>
  {!open&&<Text style={styles.copy}>A rough day doesn’t erase your progress. Look back only if it helps you.</Text>}
  {open&&overview&&<RecentRecoveryOverview scope={overview} owner={owner} today={today} zone={zone} cards={studyReady?cards:null} onDay={value=>{const next=days.indexOf(value);if(next>=0)change(next)}} onRefresh={openOverview} onToday={()=>{++request.current;setOverview(undefined);setOpen(false);onTodayPlan()}}/>}
  {open&&!overview&&!focus&&button('Review recent days',openOverview,!!carry||!!correction||!!choosing,false,'Last 3 days')}
  {open&&!overview&&!day&&<><Text accessibilityLiveRegion="polite" style={styles.error}>That exact date is outside the current review window. No other date was opened.</Text>{button('Choose a recent day',()=>change(0),!days.length)}</>}
  {open&&!overview&&invalidFocus&&<Text accessibilityRole="alert" style={styles.error}>Your account, profile date or time zone changed. Close this review and look up the task again.</Text>}
  {open&&!overview&&day&&!invalidFocus&&<>
   <View style={styles.day}><Text style={styles.date}>{formatProjectDate(day)}{index===0?' · Yesterday':''}</Text><Text style={styles.copy}>{zone} · {index+1} of 30 past days</Text>
    {!activeFocus&&<View style={styles.dateNav}>{button('Earlier day',()=>change(index+1),index===days.length-1,false,'‹ Earlier',true)}{button('Later day',()=>change(index-1),index===0,false,'Later ›',true)}</View>}
    <View style={styles.dateNav}>{!activeFocus&&button('Jump to date',()=>{setDateInput(day);setDateError('');setDateEntry(v=>!v)},false,false,'Jump to date',true)}{button('Refresh previous day',()=>{++request.current;setSnapshot(null);resetCarry();resetCorrection();setReload(v=>v+1)},loading,false,'Refresh',true)}</View>
    {dateEntry&&<View style={styles.dateEntry}><Text style={styles.copy}>Enter a date (YYYY-MM-DD)</Text><TextInput accessibilityLabel="History date" style={styles.dateInput} value={dateInput} onChangeText={text=>{setDateInput(text);setDateError('')}} autoCorrect={false} autoCapitalize="none" maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={blue.secondary} editable={!saving}/>
      {!!dateError&&<Text accessibilityRole="alert" style={styles.error}>{dateError}</Text>}
      {button('Open date',jump,false,true)}{button('Cancel date jump',()=>{setDateEntry(false);setDateError('')})}</View>}
   </View>
   {!recent&&<View style={styles.older}><Text style={styles.olderTitle}>Older saved records</Text><Text style={styles.copy}>Task history is read-only after 7 days. You can still see original entries and saved corrections.</Text></View>}
   {loading&&<View style={styles.row}><ActivityIndicator color={blue.ink}/><Text style={styles.copy}>Reading saved task records…</Text></View>}
   {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
   {!!carryNotice&&!carry&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{carryNotice}</Text>}
   {confirmed&&button('View today’s tasks',onViewToday)}
   {!!correctionNotice&&!correction&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{correctionNotice}</Text>}
   {displayed&&counts&&<View style={styles.card}>
    {!activeFocus&&<><Text style={styles.subheading}>Saved Agenda history</Text>
    <View style={styles.stats}>{([['Done',counts.done,meaning.done],['Left open',counts.pending,meaning.pending],['Skipped',counts.skipped,meaning.muted]] as const).map(([label,count,tone])=><View testID={'history-stat-'+label} style={[styles.stat,{backgroundColor:tone.surface,borderColor:tone.border}]} key={label}><Text style={[styles.number,{color:tone.ink}]}>{count}</Text><Text style={[styles.copy,{color:tone.ink}]}>{label}</Text></View>)}</View></>}
    {activeFocus&&<View testID="historical-task-focus" style={styles.review}>
      <Text style={styles.subheading}>Selected past task</Text>
      <Text style={styles.copy}>Chosen from lookup: {laterAgendaClock(activeFocus.row,zone)}{activeFocus.row.minutes!==null?' · '+activeFocus.row.minutes+' min':''}</Text>
      <Text style={styles.copy}>You reported: {recoveryStatusLabel(activeFocus.reported)}. {focusMatches?'Review the saved entry before making a personal correction.':'This entry changed or is no longer verified. Open all records or look it up again before correcting.'}</Text>
    </View>}
    <Text style={styles.copy}>{displayed.closed?'This day is closed. Game results stay as recorded; personal corrections are separate.':'This view does not close the day or change any records.'}</Text>
    {!displayed.rows.length?<Text style={styles.copy}>No saved task entries for this date. That does not mean you had nothing to do.</Text>:<>
     {!activeFocus&&<Text style={styles.copy}>Names are the current saved task names. Removed tasks may no longer have a name.</Text>}
     {!activeFocus&&displayed.rows.some(r=>r.correction)&&<Text style={styles.copy}>The counts above show the original day. Later self-reported corrections are listed with each task.</Text>}
     {visibleRows.slice(0,visible).map(row=><View key={row.id} testID={'history-task-'+row.id} style={styles.entry}>
      <Text style={styles.title}>{row.title??'Task no longer available'}</Text>
      <Text style={styles.copy}>{recoveryStatusLabel(row.status)}{row.kind==='routine'?' · Routine':row.kind==='one_off'?' · One-off':''}{row.carriedOn?' · Already brought forward on '+formatProjectDate(row.carriedOn):row.unavailable?' · Archived/unavailable':''}</Text>
      {row.correction&&<View style={styles.correctionTag}><Text style={styles.title}>Your correction: {recoveryStatusLabel(row.correction.status)}</Text><Text style={styles.copy}>Reported {formatProjectDate(row.correction.reportedOn)} · original: {recoveryStatusLabel(row.status)}</Text></View>}
      {recent&&row.canCorrect&&!carry&&!correction&&!choosing&&button('Correct history: '+row.title,()=>{setChoosing(row.id);setCorrectionNotice('');setConfirmed(false)})}
      {choosing===row.id&&!correction&&<View style={styles.review} testID="history-correction-choice">
       <Text style={styles.subheading}>What actually happened?</Text>
       <Text style={styles.copy}>Recorded: {recoveryStatusLabel(row.status)}. Choose your own account of that day.</Text>
       {(['done','pending','skipped'] as const).filter(status=>status!==(row.correction?.status??row.status)).map((status:RecoveryStatus)=><View key={status}>{button(status==='done'?'I finished this task':status==='pending'?'I left this task unfinished':'I skipped this task',()=>{if(row.title)setCorrection({id:row.id,title:row.title,original:row.status,previous:row.correction?.status??row.status,revision:row.correction?.revision??0,reported:status,requestId:Crypto.randomUUID()})})}</View>)}
       {button('Cancel correction',resetCorrection)}
      </View>}
      {correction?.id===row.id&&<View style={styles.review} testID="history-correction-review">
       <Text style={styles.subheading}>Save a personal correction?</Text>
       <Text style={styles.title}>{correction.title}</Text>
       <Text style={styles.copy}>{recoveryStatusLabel(correction.previous)} → {recoveryStatusLabel(correction.reported)}</Text>
       <Text style={styles.copy}>This is your report, not verified evidence. It won’t change XP, Coins, Trust, streaks or the original day result.</Text>
       {!!correctionNotice&&<Text accessibilityLiveRegion="polite" style={styles.error}>{correctionNotice}</Text>}
       {button(saving?'Saving…':'Confirm history correction',()=>void confirmCorrection())}
       {button('Cancel correction',resetCorrection)}
      </View>}
      {recent&&!activeFocus&&row.carryReview&&!carry&&!correction&&!choosing&&button('Bring forward: '+row.title,()=>{setCarry(row.carryReview);setCarryNotice('');setConfirmed(false)})}
      {carry?.id===row.id&&<View style={styles.review} testID="carry-forward-review">
       <Text style={styles.subheading}>Bring this task into today?</Text>
       <Text style={styles.title}>{carry.title}</Text>
       <Text style={styles.copy}>No time set · Effort {carry.effort}/5 · {carry.important?'Important':'Regular'} · {carry.durationMinutes===null?'No duration set':carry.durationMinutes+' min'}</Text>
       <Text style={styles.copy}>Makes one task for today and retires the original from active lists. Its entry stays in the closed day and cannot be completed again. No XP, Coins or alarms are awarded now.</Text>
       {!!carryNotice&&<Text accessibilityLiveRegion="polite" style={styles.error}>{carryNotice}</Text>}
       {button(saving?'Saving…':'Confirm bring forward',()=>void confirmCarry())}
       {button('Keep the old plan',()=>{setCarry(null);setCarryNotice('')})}
      </View>}
     </View>)}
     {visibleRows.length>visible&&button('Show more saved tasks',()=>setVisible(v=>v+8))}
    </>}
    {activeFocus&&<Pressable accessibilityRole="button" accessibilityLabel="Show all tasks for this day" accessibilityState={{disabled:!!correction||!!carry||!!choosing||saving}} disabled={!!correction||!!carry||!!choosing||saving} onPress={()=>{setFocus(undefined);resetCorrection();resetCarry()}} style={[styles.focusSecondary,(!!correction||!!carry||!!choosing||saving)&&styles.disabled]}><Text style={styles.focusLink}>Show all tasks</Text></Pressable>}
   </View>}
   {!activeFocus&&<><View style={[styles.card,styles.studyCard]}>
    <View style={styles.row}><QuestArtBadge id="cards" tone={meaning.care} compact inset/><Text style={[styles.subheading,{color:meaning.care.ink}]}>Study on this device</Text></View>
    {!study?<Text style={styles.copy}>Study cards aren’t available right now. No estimate is shown.</Text>:<>
     <Text style={styles.copy}>{study.credited} min credited · {study.missed.length} unfinished study {study.missed.length===1?'block':'blocks'}</Text>
     {study.missed.slice(0,studyVisible).map(s=><View key={s.cardId+'/'+s.sessionId} style={styles.entry}>
      <Text style={styles.title}>{s.topic||s.title}</Text><Text style={styles.copy}>{s.title} · {s.minutes} min</Text>
      {button('Review study: '+(s.topic||s.title),()=>onStudy(s))}
     </View>)}
     {study.missed.length>studyVisible&&button('Show more missed study',()=>setStudyVisible(v=>v+8))}
    </>}
   </View>
   <View style={styles.card}><Text style={styles.subheading}>What now?</Text><Text style={styles.copy}>You don’t need to make up every missed task. Pick a realistic step for today, or keep the time for rest. Past task history stays as saved. You decide what to bring forward; nothing is scheduled automatically.</Text>
    {button('Plan or rest today',()=>{++request.current;setOpen(false);onTodayPlan()},false,true)}</View></>}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:10},
 row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:7},
 heading:{fontSize:18,fontWeight:'800',color:blue.ink,flexGrow:1},
 copy:{fontSize:13,lineHeight:19,color:blue.ink},title:{fontSize:15,fontWeight:'700',color:blue.ink},subheading:{fontSize:15,color:blue.ink,fontWeight:'800'},
 button:{...buttonArt.tile,minHeight:48,minWidth:48,justifyContent:'center',padding:8},disabled:{opacity:.5},
 day:{padding:10,backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,borderWidth:1,borderRadius:8,gap:7},date:{fontSize:19,fontWeight:'800',color:meaning.plan.ink},
 dateNav:{flexDirection:'row',gap:6},navButton:{flex:1,minWidth:48,minHeight:48,paddingHorizontal:6},navLabel:{textAlign:'center'},studyCard:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border},dateEntry:{padding:8,gap:7,backgroundColor:'#fffaf0',borderRadius:8},dateInput:{minHeight:44,padding:9,fontSize:16,borderWidth:1,borderColor:meaning.plan.border,borderRadius:6,color:blue.ink},older:{backgroundColor:meaning.muted.surface,borderColor:meaning.muted.border,borderWidth:1,padding:9,borderRadius:8,gap:3},olderTitle:{fontSize:14,fontWeight:'800',color:meaning.muted.ink},
 stats:{flexDirection:'row',gap:5},stat:{flex:1,alignItems:'center',justifyContent:'center',paddingVertical:7,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7},number:{fontSize:21,fontWeight:'800',color:blue.ink},
 card:{borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,gap:8,padding:10,backgroundColor:'#fff8e9'},entry:{borderTopColor:blue.paperBorder,borderTopWidth:1,paddingTop:7,gap:5},
 review:{backgroundColor:'#efe1c1',padding:10,gap:8,borderRadius:7,borderColor:blue.paperBorder,borderWidth:1},
 focusSecondary:{minHeight:44,padding:8,alignItems:'center',justifyContent:'center',borderRadius:6,borderColor:blue.paperBorder,borderWidth:1},focusLink:{fontSize:13,fontWeight:'800',color:meaning.paperLink},
 correctionTag:{backgroundColor:'#efe1c1',padding:8,borderRadius:7,gap:3},
 error:{color:blue.ember,fontSize:14,fontWeight:'700'}
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
