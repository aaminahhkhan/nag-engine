import {endProtectedRepeatsAfter,isDateAdjustableProtectedKind,cancelledProtectedDates,rescheduledProtectedDates,protectedDateCancelled,type ProtectedDateAction,type ProtectedDateSeed} from '@foundation/core';
import ProtectedSeriesEndReview,{type ProtectedSeriesEndSeed} from './ProtectedSeriesEndReview';
import ProtectedDateReview from './ProtectedDateReview';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {protectedKinds,protectedLabels,protectedOccurrence,applyReviewedProtectedTime,unresolvedProtectedTimes,validProtectedTime,validProtectedRepeatEnd,formatProjectDate,ISO_WEEKDAYS,WEEKDAY_LABELS,routineDaysLabel,type ProtectedKind,type ProtectedTime,resolveProtectedReminder,type ProtectedReminderTarget,type ChatProtectedTimeDraft,type ChatProtectedEditSeed,matchingProtectedEditWindows,protectedEditSelection,recentEarlyEnds,restoreReviewedEarlyEnd,type ProtectedEarlyEnd,profileDayKey} from '@foundation/core';
import type {useProtectedTime} from '../lib/useProtectedTime';
import {requestNotificationPermissions} from '../lib/notifications';
import BlueHourHeader from './BlueHourHeader';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantics} from '../theme/visualSemantics';

const kindTone=(kind:ProtectedKind)=>kind==='prayer'?semantics.prayer:
 kind==='class'||kind==='work'||kind==='travel'||kind==='appointment'||kind==='exam'?semantics.plan:semantics.care;
const kindGroups=[
 {label:'Care & rest',kinds:protectedKinds.filter(k=>['meal','rest','sleep','hydration'].includes(k))},
 {label:'Fixed commitments',kinds:protectedKinds.filter(k=>['appointment','class','work','travel','exam'].includes(k))},
];

export default function ProtectedTimeScreen({plan,today,timeZone,onBack,initialId,owner,notificationTarget,alertStatus='',profileReady=true,dateReady=true,chatDraft,chatEdit,onEditSaved,firstPlan=false}:{
 plan:ReturnType<typeof useProtectedTime>;today:string;timeZone:string;onBack:()=>void;initialId?:string;owner?:string;notificationTarget?:ProtectedReminderTarget;alertStatus?:string;profileReady?:boolean;dateReady?:boolean;chatDraft?:ChatProtectedTimeDraft;chatEdit?:ChatProtectedEditSeed;onEditSaved?:(title:string)=>void;firstPlan?:boolean;
}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const initial=chatEdit?undefined:plan.rows.find(x=>x.id===initialId&&x.kind!=='prayer');
 const [editing,setEditing]=useState<ProtectedTime|null>(initial??null),[kind,setKind]=useState<ProtectedKind>(initial?.kind??chatDraft?.kind??'rest'),
 [title,setTitle]=useState(initial?.title??chatDraft?.title??''),[day,setDay]=useState(initial?.day??chatDraft?.day??today),[time,setTime]=useState(initial?.time??chatDraft?.time??''),[minutes,setMinutes]=useState(initial?String(initial.minutes):(chatDraft?.minutes??'')),
 [reminderEnabled,setReminderEnabled]=useState(initial?.reminderEnabled===true||chatDraft?.reminderEnabled===true),[days,setDays]=useState<number[]|undefined>(initial?.days??chatDraft?.days),[repeatUntil,setRepeatUntil]=useState(initial?.repeatUntil??chatDraft?.repeatUntil??''),[open,setOpen]=useState(!!initial||!!chatDraft),[error,setError]=useState(''),[notice,setNotice]=useState(''),[remove,setRemove]=useState<ProtectedTime|null>(null),[restore,setRestore]=useState<{row:ProtectedTime;record:ProtectedEarlyEnd;rows:ProtectedTime[];owner?:string;day:string;zone:string}|null>(null);
 const [dateReview,setDateReview]=useState<ProtectedDateSeed|null>(null);
 const [endReview,setEndReview]=useState<ProtectedSeriesEndSeed|null>(null);
 const windowsScroll=useRef<ComponentRef<typeof ScrollView>>(null),returnWindow=useRef<string|null>(null);
 const returnFromEnd=(saved=false)=>{if(endReview&&owner===endReview.owner)returnWindow.current=endReview.row.id;setEndReview(null);if(saved)setNotice('Future repeats ended. Earlier dates and today are kept.');};
 const [leaveReview,setLeaveReview]=useState(false);
 const [showDetails,setShowDetails]=useState(false);
 const [acceptedAlert,setAcceptedAlert]=useState<ProtectedReminderTarget|null>(null);
 const start=(row?:ProtectedTime)=>{
   if(row?.kind==='prayer'){setError('Remove the saved prayer break and review a new window from Agenda to change it.');return;}
   setAcceptedAlert(null);setDateReview(null);setEditing(row??null);setReminderEnabled(row?.reminderEnabled===true);setDays(row?.days);setRepeatUntil(row?.repeatUntil??'');setKind(row?.kind??'rest');setTitle(row?.title??'');setDay(row?.day??today);setTime(row?.time??'');setMinutes(row?String(row.minutes):'');setRemove(null);setRestore(null);setError('');setNotice('');setLeaveReview(false);setOpen(true);
 };
 const [editVerified,setEditVerified]=useState(false),[editChecking,setEditChecking]=useState(!!chatEdit);
 const editScope=useRef({owner,today,timeZone,rows:plan.rows,ready:plan.ready,profileReady});editScope.current={owner,today,timeZone,rows:plan.rows,ready:plan.ready,profileReady};
 const mounted=useRef(true);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const isChatEditCurrent=()=>!chatEdit||mounted.current&&editScope.current.owner===chatEdit.owner&&editScope.current.today===chatEdit.reviewedDay&&editScope.current.timeZone===chatEdit.zone&&editScope.current.rows===chatEdit.rows&&editScope.current.ready&&editScope.current.profileReady&&profileDayKey(new Date(),timeZone)===today;
 const editCandidates=chatEdit?matchingProtectedEditWindows(chatEdit.rows,chatEdit.request.title)??[]:[];
 const chooseEdit=(row:ProtectedTime)=>{
   if(!chatEdit||!owner||!isChatEditCurrent()||!protectedEditSelection(chatEdit,row,owner,today,timeZone)){setError('This saved window or calendar changed. Return to chat and ask again.');return;}
   start(row);const proposed=chatEdit.request.proposal;
   if(proposed.time!==undefined)setTime(proposed.time);if(proposed.minutes!==undefined)setMinutes(String(proposed.minutes));if(proposed.days!==undefined)setDays(proposed.days);if(proposed.repeatUntil!==undefined)setRepeatUntil(proposed.repeatUntil??'');
 };
 useEffect(()=>{
   if(!chatEdit)return;let cancelled=false;
   void (async()=>{const valid=isChatEditCurrent()&&editCandidates.length>0&&await plan.verifyCurrent(chatEdit.rows)&&isChatEditCurrent();if(cancelled)return;
    setEditChecking(false);setEditVerified(valid);if(!valid){setError('The saved windows or calendar changed. Return to chat and ask again.');return;}if(editCandidates.length===1)chooseEdit(editCandidates[0]);
   })();return()=>{cancelled=true;};
 },[chatEdit]);
 const processedTarget=useRef(''),saveLock=useRef(false);const scope=useRef({today,timeZone,profileReady,dateReady});scope.current={today,timeZone,profileReady,dateReady};const [permissionPending,setPermissionPending]=useState(false);
 useEffect(()=>{if(restore&&!permissionPending&&(restore.rows!==plan.rows||restore.owner!==owner||restore.day!==today||restore.zone!==timeZone)){setRestore(null);setError('The saved window or calendar changed. Reopen the restore review.');}},[restore,permissionPending,plan.rows,owner,today,timeZone]);
 useEffect(()=>{if(!notificationTarget||!owner||!plan.ready||!profileReady)return;const id=JSON.stringify(notificationTarget);if(processedTarget.current===id)return;processedTarget.current=id;const row=resolveProtectedReminder(plan.rows,notificationTarget,owner,timeZone,new Date());if(row){start(row);setAcceptedAlert(notificationTarget);}else{setAcceptedAlert(null);setOpen(false);setError('This alert no longer matches a saved meal or water window.');}},[notificationTarget,owner,plan.ready,profileReady,timeZone]);
 const save=async()=>{
   if(saveLock.current)return;
   if(firstPlan&&(!profileReady||!dateReady||!plan.ready)){setError('Your profile or saved schedule is unavailable. Reopen this window after it loads.');return;}
   if(chatEdit&&(!editing||!editVerified||!isChatEditCurrent()||!owner||!protectedEditSelection(chatEdit,editing,owner,today,timeZone))){setError('This saved window or calendar changed. Return to chat and ask again.');return;}
   if(chatDraft&&(chatDraft.zone!==timeZone||chatDraft.reviewedDay!==today||profileDayKey(new Date(),timeZone)!==today)){setError('Your profile date or timezone changed. Return to chat and open a fresh review.');return;}
   const entry:ProtectedTime={id:editing?.id??Crypto.randomUUID(),kind,title:title.trim()||protectedLabels[kind],day:day.trim(),time:time.trim(),minutes:Number(minutes),...(kind==='exam'?{examZone:editing?.examZone??timeZone}:{}),...((kind==='meal'||kind==='hydration')&&reminderEnabled?{reminderEnabled:true}:{}),...(days!==undefined?{days:[...days].sort((a,b)=>a-b),...(repeatUntil.trim()?{repeatUntil:repeatUntil.trim()}: {})}:{}),...(editing?.earlyEnds?{earlyEnds:editing.earlyEnds}:{}),...(editing?.cancelledDates?{cancelledDates:editing.cancelledDates}:{}),...(editing?.rescheduledDates?{rescheduledDates:editing.rescheduledDates}:{})};
   if(days!==undefined&&!days.length){setError('Choose at least one weekday, or choose One time.');return;}
   if(entry.repeatUntil&&!validProtectedRepeatEnd(entry.day,entry.days,entry.repeatUntil)){setError('Choose a real last repeat date that includes at least one selected weekday, or leave it blank.');return;}
   if(!/^\d+$/.test(minutes.trim())||!validProtectedTime(entry)){setError('Enter a valid date, 24-hour time and duration from 1 to 1440 minutes.');return;}
   if(!protectedOccurrence(entry,timeZone)){setError('That clock time is missing or repeated in your time zone. Choose an unambiguous time.');return;}
   if(entry.day<today&&!editing){setError('Choose today or a future date for a new window.');return;}
   saveLock.current=true;setPermissionPending(true);
   try{
   if(chatEdit&&(!await plan.verifyCurrent(chatEdit.rows)||!isChatEditCurrent())){setError('This saved window changed. Return to chat and ask again.');return;}
   if(entry.reminderEnabled&&!editing?.reminderEnabled&&Platform.OS!=='web')await requestNotificationPermissions().catch(()=>false);
   const exactScope=()=>mounted.current&&(!firstPlan||scope.current.profileReady&&scope.current.dateReady)&&scope.current.today===today&&scope.current.timeZone===timeZone&&profileDayKey(new Date(),timeZone)===today&&(!chatDraft||chatDraft.zone===timeZone&&chatDraft.reviewedDay===today)&&isChatEditCurrent();
   if(!exactScope()){setError(chatDraft?'Your profile date or timezone changed. Return to chat and open a fresh review.':'Your profile date or timezone changed. Reopen the window before saving.');return;}
   let changed=false;
   const ok=await plan.write(rows=>{
    const next=applyReviewedProtectedTime(rows,editing,entry);if(!next)return rows;changed=true;return next;
   },exactScope);
   if(!ok&&!exactScope()){setError(chatDraft?'Your profile date or timezone changed. Return to chat and open a fresh review.':'Your profile date or timezone changed. Reopen the window before saving.');return;}
   if(ok&&!changed){setError(kind==='exam'?'That exam sitting is already saved, or its reviewed window changed. Check saved windows before trying again.':'This saved window changed. Cancel, then reopen it before editing.');return;}
   if(ok){setOpen(false);setEditing(null);setError('');setLeaveReview(false);if(chatEdit&&mounted.current){onEditSaved?.(entry.title);onBack();}else setNotice('Saved “'+entry.title+'”. X will keep that time free.');}
   }finally{saveLock.current=false;setPermissionPending(false);}
 };
 const clear=async(reviewed:ProtectedTime)=>{let removed=false;const ok=await plan.write(rows=>{const next=applyReviewedProtectedTime(rows,reviewed,null);if(!next)return rows;removed=true;return next;});if(ok){setRemove(null);if(!removed)setError('That window changed. Nothing was removed. Open a new removal review.');}};
 const restoreFinish=async()=>{
   const review=restore;if(!review||saveLock.current)return;
   const current=()=>mounted.current&&!!review.owner&&editScope.current.ready&&editScope.current.profileReady&&editScope.current.owner===review.owner&&editScope.current.today===review.day&&editScope.current.timeZone===review.zone&&editScope.current.rows===review.rows&&profileDayKey(new Date(),review.zone)===review.day;
   saveLock.current=true;setPermissionPending(true);setError('');
   try{
    if(!current()||!await plan.verifyCurrent(review.rows)||!current()){setRestore(null);setError('That window changed. Nothing was restored. Reopen Protected time and review again.');return;}
    let changed=false;const ok=await plan.write(rows=>{const next=restoreReviewedEarlyEnd(rows,review.row,review.record,today);if(!next)return rows;changed=true;return next;},current);
    if(ok&&changed){setRestore(null);setNotice('Original finish restored for '+review.record.date+'. No tasks or reminders were moved.');}
    else {setRestore(null);setError('That window changed. Nothing was restored. Reopen Protected time and review again.');}
   }finally{saveLock.current=false;setPermissionPending(false);}
 };
 const format=(date:Date)=>new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date);
 const unresolved=new Set(unresolvedProtectedTimes(plan.rows,today,timeZone).map(row=>row.id));
 const display=(row:ProtectedTime)=>{const occurrence=protectedOccurrence(row,timeZone);if(!occurrence)return 'Time needs review';const ends=new Date(occurrence.endsAt);const startDay=profileDayKey(occurrence.startsAt,timeZone),endDay=profileDayKey(ends,timeZone);
  return row.days?row.time+' · '+row.minutes+' min':format(new Date(occurrence.startsAt))+' – '+format(ends)+(endDay&&endDay!==startDay?' on '+formatProjectDate(endDay):'')+' · '+(occurrence.earlyEnd?Math.floor(occurrence.earlyEnd.elapsedMs/60000):row.minutes)+' min'+(row.examZone&&row.examZone!==timeZone?' · original '+row.examZone:'');};
 const previewEntry:ProtectedTime={id:'preview',kind,title:title.trim()||protectedLabels[kind],day,time,minutes:Number(minutes),...(days?{days,...(repeatUntil.trim()?{repeatUntil:repeatUntil.trim()}: {})}:{}),...(kind==='exam'?{examZone:editing?.examZone??timeZone}:{})};
 const previewOccurrence=/^\d+$/.test(minutes)&&validProtectedTime(previewEntry)?protectedOccurrence(previewEntry,timeZone):null;
 const previewStart=previewOccurrence?profileDayKey(previewOccurrence.startsAt,timeZone):null,previewEnd=previewOccurrence?profileDayKey(previewOccurrence.endsAt,timeZone):null;

 const action=(label:string,onPress:()=>void,primary=false,disabled=false,flex=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} style={({pressed})=>[primary?styles.primary:styles.button,flex&&styles.dockButton,disabled&&styles.disabled,pressed&&buttons.pressed]} onPress={onPress}><Text style={primary?buttons.label:styles.actionLabel}>{label}</Text></Pressable>;
 const editorVisible=open&&plan.ready&&isChatEditCurrent();
 const focusedExam=(chatDraft?.kind==='exam'&&kind==='exam')||editing?.kind==='exam';
 const cancelEditor=()=>{setOpen(false);setError('');setLeaveReview(false);if(chatEdit)onBack();};
 const back=()=>{if(editorVisible){setLeaveReview(true);return;}onBack();};
 // The optional setup returns to the same first-plan draft, including after a cold launch.
 useEffect(()=>{if(!firstPlan||Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(!plan.saving&&!permissionPending){if(dateReview)setDateReview(null);else back();}return true;});return()=>sub.remove();},[firstPlan,plan.saving,permissionPending,dateReview,editorVisible,onBack]);
 const startDateReview=(row:ProtectedTime,action:ProtectedDateAction,date=today)=>{
   if(!owner||!profileReady||!dateReady||!plan.ready||plan.saving)return;
   setDateReview({owner,day:today,zone:timeZone,rows:plan.rows,request:{title:row.title,date,action,rowId:row.id}});
 };
 const tone=kindTone(kind);
 const radioStyle=(selected:boolean,choiceTone:{surface:string;ink:string;border:string}=semantics.plan)=>[styles.choice,selected&&{backgroundColor:choiceTone.surface,borderColor:choiceTone.border,borderBottomColor:choiceTone.ink}];
 const radioLabel=(selected:boolean,choiceTone:{surface:string;ink:string;border:string}=semantics.plan)=>[styles.choiceLabel,selected&&{color:choiceTone.ink}];
 if(endReview&&owner)return <ProtectedSeriesEndReview seed={endReview} plan={plan} owner={owner} today={today} zone={timeZone} ready={profileReady&&dateReady&&plan.ready&&!plan.error} onBack={()=>returnFromEnd()} onSaved={()=>returnFromEnd(true)}/>;
 if(dateReview&&owner)return <ProtectedDateReview seed={dateReview} plan={plan} owner={owner} today={today} zone={timeZone} ready={profileReady&&dateReady&&plan.ready&&!plan.error} onBack={()=>setDateReview(null)}/>;
 return <View style={styles.root} testID="protected-time-screen">
   <BlueHourHeader title={firstPlan?"Your time":"Protected time"} back={{label:firstPlan?'First plan':chatDraft||chatEdit?'Chat':'Agenda',onPress:back,disabled:plan.saving||permissionPending}}/>
   <ScrollView ref={windowsScroll} key={open?"editor":"windows"} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
     {!chatEdit&&!open&&<View style={styles.hero}>
       <Text style={styles.eyebrow}>YOUR TIME · {plan.ready?plan.rows.length+' SAVED':'LOADING'}</Text>
       <Text accessibilityRole="header" style={styles.heroHeading}>{firstPlan?"Protect the time you already need":"Make room for life"}</Text>
       <Text style={styles.heroCopy}>Keep meals, rest, class and other commitments free from extra work.</Text>
       <Text style={styles.heroHint}>Times use {timeZone}. Saved on this device.</Text>{firstPlan&&<Text style={styles.heroHint}>Optional first-plan step. Save only the windows you choose, then return to your plan.</Text>}
       <Pressable accessibilityRole="button" accessibilityLabel={showDetails?'Hide protected time details':'About protected time'} accessibilityState={{expanded:showDetails}} onPress={()=>setShowDetails(v=>!v)} style={styles.details}><Text style={styles.detailLabel}>{showDetails?'−':'+'} How it works</Text></Pressable>
       {showDetails&&<Text style={styles.heroCopy}>Prayer breaks can be reviewed from the verified Agenda prayer window. No XP, Coins or checkmarks. Meal and water windows can optionally have a phone alert, off by default.</Text>}
     </View>}
     {!chatEdit&&!open&&!!alertStatus&&<View style={styles.card}><Text accessibilityLiveRegion="polite" style={styles.hint}>{alertStatus}</Text></View>}
     {!!notice&&!open&&<View style={styles.card}><Text accessibilityLiveRegion="polite" style={styles.hint}>{notice}</Text></View>}
     {!!error&&!open&&<Text accessibilityRole="alert" style={styles.warning}>{error}</Text>}
     {!!plan.error&&<View style={styles.card}><Text accessibilityRole="alert" style={styles.warning}>{plan.error}</Text>{!plan.ready&&!chatEdit&&action('Retry',plan.retry)}</View>}
     {chatEdit&&editChecking&&<View style={styles.card}><Text accessibilityLiveRegion="polite" style={styles.copy}>Checking your saved windows…</Text></View>}
     {chatEdit&&editVerified&&!open&&isChatEditCurrent()&&<View style={styles.card}><Text accessibilityRole="header" style={styles.heading}>Choose the saved window</Text><Text style={styles.copy}>These have the same name. Nothing will be saved until you review one.</Text>{editCandidates.map((row,index)=><View key={row.id} style={styles.options}>{action('Choose '+(index+1)+': '+row.title+' · '+row.day+' · '+row.time+' · '+row.minutes+' min'+(row.days?' · '+routineDaysLabel(row.days)+(row.repeatUntil?' · until '+formatProjectDate(row.repeatUntil):'') :''),()=>chooseEdit(row))}</View>)}{action('Cancel',onBack)}</View>}
     {chatEdit&&editVerified&&!isChatEditCurrent()&&<Text accessibilityRole="alert" style={styles.warning}>The saved windows or calendar changed. Return to chat and ask again.</Text>}
     {editorVisible&&<View style={styles.editor} testID="protected-time-editor">
       <View style={[styles.editorHeading,{backgroundColor:tone.surface,borderColor:tone.border}]}>
         <Text style={[styles.sectionKicker,{color:tone.ink}]}>{protectedLabels[kind].toUpperCase()}</Text>
         <Text accessibilityRole="header" style={[styles.heading,{color:tone.ink}]}>{editing?'Edit window':chatDraft?'Review personal time':'New window'}</Text>
         <Text style={[styles.hint,{color:tone.ink}]}>Set a time X should leave alone · {kind==='exam'?editing?.examZone??timeZone:timeZone}</Text>
         {!!chatDraft&&<Text style={[styles.hint,{color:tone.ink}]}>Nothing saved yet. {kind==='exam'?'Review the exact exam date and time.':'Review the date, time, duration and optional phone alert.'}</Text>}
       </View>
       {acceptedAlert&&editing?.id===acceptedAlert.windowId&&<View style={[styles.reviewSummary,styles.alertReview]} testID="protected-alert-context">
         <Text style={styles.reviewProposal}>From your reminder · {formatProjectDate(acceptedAlert.day)} · {acceptedAlert.clock}</Text>
         <Text style={styles.hint}>{editing.days?'This alert was for that date only. The fields below edit the regular repeating window.':'This is the saved window.'} No meal or water intake was recorded.</Text>
       </View>}
       {!!chatEdit&&editing&&<View style={styles.reviewSummary}><Text style={styles.hint}>Saved · {editing.title} · {editing.day} · {editing.time} · {editing.minutes} min{editing.days?' · '+routineDaysLabel(editing.days)+' · '+(editing.repeatUntil?'until '+formatProjectDate(editing.repeatUntil):'no end') :''}</Text><Text style={styles.reviewProposal}>Review · {day} · {time||'Choose time'} · {minutes||'Choose duration'} min{days?' · '+routineDaysLabel(days)+' · '+(repeatUntil?'until '+repeatUntil:'no end') :''}</Text><Text style={styles.hint}>Nothing changes until you save. Times use {timeZone}.</Text></View>}
       <View style={styles.section} testID="protected-kind-options">
       {!focusedExam&&kindGroups.map(group=><View key={group.label} style={styles.choiceGroup}><Text style={styles.sectionKicker}>{group.label}</Text><View style={styles.options}>{group.kinds.map(value=>{const lockedType=!!editing&&editing.kind!==value&&(editing.kind==='exam'||value==='exam');return <Pressable key={value} accessibilityRole="radio" accessibilityLabel={protectedLabels[value]} aria-checked={kind===value} accessibilityState={{checked:kind===value,disabled:lockedType}} disabled={lockedType} onPress={()=>{setKind(value);if(value==='exam'){setDays(undefined);setRepeatUntil('');}if(value!=='meal'&&value!=='hydration')setReminderEnabled(false);setError('');}} style={[...radioStyle(kind===value,kindTone(value)),lockedType&&styles.disabled]}><Text style={radioLabel(kind===value,kindTone(value))}>{kind===value?"✓ ":""}{protectedLabels[value]}</Text></Pressable>;})}</View></View>)}
       <Text style={styles.fieldLabel}>Name (optional)</Text><TextInput accessibilityLabel="Window name" style={styles.input} value={title} maxLength={80} onChangeText={value=>{setTitle(value);setError('');}} placeholder={protectedLabels[kind]}/>
       </View>
       <View style={styles.section} testID="protected-clock-options">
       <Text style={styles.sectionKicker}>Schedule</Text>
       {kind==='exam'?<View style={styles.reviewSummary}><Text style={styles.reviewProposal}>One fixed exam sitting</Text><Text style={styles.hint}>Fixed to {editing?.examZone??timeZone}, even if your profile zone changes. No card, task, reminder or result is created or changed.</Text></View>:<><Text style={styles.fieldLabel}>Repeat</Text>
       <View style={styles.options}>
        {([{label:'One time',value:undefined,checked:days===undefined},{label:'Every day',value:[...ISO_WEEKDAYS],checked:days?.length===7},
          {label:'Weekdays',value:[1,2,3,4,5],checked:days?.join(',')==='1,2,3,4,5'},{label:'Weekends',value:[6,7],checked:days?.join(',')==='6,7'},{label:'Custom days',value:[],checked:days!==undefined&&days.length!==7&&days.join(',')!=='1,2,3,4,5'&&days.join(',')!=='6,7'}]).map(item=>
           <Pressable key={item.label} accessibilityRole="radio" accessibilityLabel={item.label} aria-checked={!!item.checked} accessibilityState={{checked:!!item.checked}} style={radioStyle(!!item.checked,semantics.prayer)} onPress={()=>{setDays(item.value);if(item.value===undefined)setRepeatUntil('');setError('');}}><Text style={radioLabel(!!item.checked,semantics.prayer)}>{item.checked?"✓ ":""}{item.label}</Text></Pressable>)}
       </View>
       {days!==undefined&&<View style={styles.options}>{ISO_WEEKDAYS.map(value=><Pressable key={value} accessibilityRole="checkbox" accessibilityLabel={'Repeat '+WEEKDAY_LABELS[value-1]} aria-checked={days.includes(value)} accessibilityState={{checked:days.includes(value)}} onPress={()=>setDays(current=>current?.includes(value)?current.filter(day=>day!==value):[...(current??[]),value].sort((a,b)=>a-b))} style={[...radioStyle(days.includes(value),semantics.prayer),styles.weekday]}><Text style={radioLabel(days.includes(value),semantics.prayer)}>{WEEKDAY_LABELS[value-1]}</Text></Pressable>)}</View>}
       </>}
       <Text style={styles.fieldLabel}>{days?'Starts on':'Date'} (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Window date" style={styles.input} value={day} maxLength={10} onChangeText={value=>{setDay(value);setError('');}}/>
       {days!==undefined&&<View style={styles.reviewSummary}><Text style={styles.fieldLabel}>Last repeat date (optional)</Text><TextInput accessibilityLabel="Last repeat date" style={styles.input} value={repeatUntil} maxLength={10} placeholder="YYYY-MM-DD" onChangeText={value=>{setRepeatUntil(value);setError('');}}/><Text style={styles.hint}>Only selected weekdays on or before this date. Leave blank for no end. A final window can finish after midnight.</Text></View>}
       <View style={styles.options}><View style={styles.field}><Text style={styles.fieldLabel}>Start (HH:MM)</Text><TextInput accessibilityLabel="Window start" style={styles.input} value={time} maxLength={5} onChangeText={value=>{setTime(value);setError('');}} placeholder="15:00"/></View><View style={styles.field}><Text style={styles.fieldLabel}>Minutes</Text><TextInput accessibilityLabel="Window minutes" style={styles.input} value={minutes} maxLength={4} keyboardType="number-pad" onChangeText={value=>{setMinutes(value);setError('');}} placeholder="30"/></View></View>
       {previewOccurrence&&previewStart&&previewEnd&&previewStart!==previewEnd&&<View style={[styles.reviewSummary,{backgroundColor:tone.surface,borderColor:tone.border}]} testID="protected-overnight-preview"><Text style={[styles.reviewProposal,{color:tone.ink}]}>Ends on a different date</Text><Text style={[styles.hint,{color:tone.ink}]}>{formatProjectDate(previewStart)} · {format(new Date(previewOccurrence.startsAt))} – {formatProjectDate(previewEnd)} · {format(new Date(previewOccurrence.endsAt))}</Text><Text style={[styles.hint,{color:tone.ink}]}>One {days?'repeating':'saved'} window. X keeps the time free across both dates.</Text></View>}
       </View>
       {(kind==='meal'||kind==='hydration')&&<Pressable accessibilityRole="checkbox" accessibilityLabel="Remind me when this window starts" accessibilityState={{checked:reminderEnabled}} aria-checked={reminderEnabled} onPress={()=>setReminderEnabled(v=>!v)} style={[styles.reminder,reminderEnabled&&styles.reminderSelected]}><Text style={styles.reminderLabel}>{reminderEnabled?'✓':'□'} Remind me when this window starts</Text><Text style={styles.choiceHint}>Optional phone alert only. No automatic care log. X reminder settings and quiet hours apply.</Text></Pressable>}
       {!!(editing?.cancelledDates?.length||editing?.rescheduledDates?.length)&&<Text style={styles.hint}>A one-date exception applies only to its original schedule and date. Changed times or weekdays do not inherit exceptions.</Text>}{!!editing?.earlyEnds?.length&&(editing.kind!==kind||editing.time!==time||editing.minutes!==Number(minutes))&&<Text style={styles.hint}>Recorded early finishes belong to their original clock and duration; they do not shorten a changed regular schedule.</Text>}

     </View>}
     {!chatEdit&&plan.ready&&!plan.rows.length&&!open&&<View style={styles.empty}><Text accessibilityRole="header" style={styles.heading}>No protected windows yet</Text><Text style={styles.copy}>Add one when you want X to leave time alone.</Text></View>}
     {!chatEdit&&!open&&plan.rows.length>0&&<Text accessibilityRole="header" style={styles.listHeading}>Saved windows</Text>}
     {!chatEdit&&!open&&[...plan.rows].sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time)).map(row=><View key={row.id} style={styles.card} testID={'protected-window-'+row.id} onLayout={event=>{if(returnWindow.current!==row.id)return;const y=event.nativeEvent.layout.y;returnWindow.current=null;requestAnimationFrame(()=>windowsScroll.current?.scrollTo({y:Math.max(0,y-12),animated:false}));}}>
       <View style={[styles.kindBadge,{backgroundColor:kindTone(row.kind).surface,borderColor:kindTone(row.kind).border}]}><Text style={[styles.kindBadgeLabel,{color:kindTone(row.kind).ink}]}>{row.title.trim().toLowerCase()===protectedLabels[row.kind].toLowerCase()?(row.kind==='prayer'?'Protected prayer':kindTone(row.kind)===semantics.plan?'Fixed commitment':'Care & rest'):protectedLabels[row.kind]}</Text></View>
       <Text style={styles.heading}>{row.title}</Text>
       <Text style={styles.copy}>{row.days?'From ':''}{formatProjectDate((row.prayerWindow||row.examZone)?profileDayKey(protectedOccurrence(row,timeZone)?.startsAt??row.day,timeZone)??row.day:row.day)}{row.days?' · '+routineDaysLabel(row.days):''}{row.repeatUntil?' · Until '+formatProjectDate(row.repeatUntil):''}</Text>{row.repeatUntil&&row.repeatUntil<=today&&<Text style={styles.hint}>No new repeats after the saved end date.</Text>}
       <Text style={[styles.clock,{color:kindTone(row.kind).ink}]}>{display(row)}{row.reminderEnabled?' · Phone alert requested':''}</Text>{recentEarlyEnds(row,today).map(record=><View key={record.date} style={styles.restoreNote}><Text style={styles.hint}>Early finish recorded for {record.date} only. Your regular schedule stays saved.</Text>{restore?.row.id===row.id&&restore.record.date===record.date?<><Text style={styles.copy}>Restore the original finish for this date? This could overlap later plans. No task or reminder will move.</Text><View style={styles.options}>{action('Restore original finish',()=>void restoreFinish(),true,plan.saving||permissionPending)}{action('Keep early finish',()=>{setRestore(null);setError('');},false,plan.saving||permissionPending)}</View></>:action('Review restore for '+record.date,()=>{setRemove(null);setError('');setNotice('');setRestore({row,record,rows:plan.rows,owner,day:today,zone:timeZone});},false,plan.saving||permissionPending||open||!!restore)}</View>)}{cancelledProtectedDates(row).filter(c=>c.date>=today).map(record=><View key={'cancel-'+record.date} style={styles.restoreNote}><Text style={styles.hint}>Cancelled on {record.date} only. The regular schedule is unchanged.</Text>{action('Review restore date '+record.date,()=>startDateReview(row,'restore',record.date),false,!profileReady||!dateReady||plan.saving||permissionPending||!!restore||!!remove)}</View>)}{rescheduledProtectedDates(row).filter(r=>r.date>=today&&!protectedDateCancelled(row,r.date)).map(record=><View key={'moved-'+record.date} style={styles.restoreNote}><Text style={styles.hint}>Time changed only on {record.date}: {record.newClock} · {row.minutes} min.</Text>{action('Review regular time '+record.date,()=>startDateReview(row,'restore-time',record.date),false,!profileReady||!dateReady||plan.saving||permissionPending||!!restore||!!remove)}</View>)}{row.prayerWindow&&<Text style={styles.hint}>Originally reviewed in {row.prayerWindow.zone} on {formatProjectDate(row.prayerWindow.date)}. It stays at that saved instant; remove it and review a new window to change it.</Text>}{unresolved.has(row.id)&&<Text style={styles.warning}>An upcoming clock time needs review. X will hold planning suggestions until this is corrected.</Text>}
       {remove?.id===row.id?<><Text style={styles.warning}>{row.days?'Delete the whole repeating window, including any past dates and saved one-date changes?'+(!firstPlan&&owner&&endProtectedRepeatsAfter(row,today)?' To keep history, use End future repeats instead.':''):'Remove this protected window?'} Other plans remain unchanged.</Text><View style={styles.options}>{action('Confirm remove window',()=>void clear(remove!),true,plan.saving)}{action('Keep window',()=>setRemove(null),false,plan.saving)}</View></>:
        <View style={styles.options}>{row.days?.length&&(!row.repeatUntil||row.repeatUntil>=today)&&isDateAdjustableProtectedKind(row.kind)?<>{action('Cancel one date: '+row.title,()=>startDateReview(row,'cancel'),false,!profileReady||!dateReady||plan.saving||permissionPending||!!restore||!!remove)}{action('Move one time: '+row.title,()=>startDateReview(row,'move'),false,!profileReady||!dateReady||plan.saving||permissionPending||!!restore||!!remove)}</>:null}{!firstPlan&&owner&&endProtectedRepeatsAfter(row,today)&&action('End future repeats: '+row.title,()=>{setNotice('');setError('');setEndReview({owner,day:today,zone:timeZone,rows:plan.rows,row});},false,!profileReady||!dateReady||!plan.ready||plan.saving||permissionPending||!!restore||!!remove)}{row.kind!=='prayer'&&action('Edit '+row.title,()=>start(row),false,plan.saving||permissionPending||open||!!restore)}{action('Remove '+row.title,()=>{setError('');setRemove(row);},false,plan.saving||permissionPending||open||!!restore)}</View>}
     </View>)}
   </ScrollView>
   {!chatEdit&&!open&&!remove&&!restore&&<View style={styles.dock} testID="protected-list-dock">{action('Add window',()=>start(),true,!plan.ready||plan.saving||permissionPending||firstPlan&&(!profileReady||!dateReady))}</View>}
   {editorVisible&&<View style={styles.dock} testID="protected-editor-dock">
     {!!error&&<Text accessibilityRole="alert" style={styles.warning}>{error}</Text>}
     {leaveReview?<><Text accessibilityRole="alert" style={styles.dockNotice}>Leave this window without saving?</Text><View style={styles.dockRow}>{action('Keep editing',()=>setLeaveReview(false),true,plan.saving||permissionPending,true)}{action('Discard and leave',()=>{setLeaveReview(false);onBack();},false,plan.saving||permissionPending,true)}</View></>:
     <View style={styles.dockRow}>{action('Cancel',cancelEditor,false,plan.saving||permissionPending,true)}{action('Save window',()=>void save(),true,plan.saving||permissionPending||firstPlan&&(!profileReady||!dateReady),true)}</View>}
   </View>}
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},scroll:{flex:1,minHeight:0},content:{padding:12,gap:12,paddingBottom:20},
 hero:{backgroundColor:semantics.care.surface,borderColor:semantics.care.border,borderWidth:1,borderRadius:12,padding:14,gap:6},
 eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:1,color:semantics.care.ink},
 heroHeading:{fontSize:22,fontWeight:'800',color:semantics.care.ink},heroCopy:{fontSize:14,lineHeight:20,color:semantics.care.ink},
 heroHint:{fontSize:12,lineHeight:18,color:semantics.care.ink},details:{minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingHorizontal:4},detailLabel:{fontSize:13,fontWeight:'700',color:semantics.care.ink},
 listHeading:{fontWeight:'800',fontSize:15,color:blue.cream,marginTop:2},empty:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderStyle:'dashed',borderRadius:12,padding:16,gap:6},
 editor:{gap:10},editorHeading:{borderRadius:12,borderWidth:1,padding:12,gap:4},
 choiceGroup:{gap:5},section:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:12,gap:8},sectionKicker:{fontSize:12,fontWeight:'800',color:blue.secondary,letterSpacing:.6},
 fieldLabel:{fontSize:13,fontWeight:'700',color:blue.ink},kindBadge:{borderWidth:1,borderRadius:6,paddingHorizontal:8,paddingVertical:4,alignSelf:'flex-start'},kindBadgeLabel:{fontSize:12,fontWeight:'800'},clock:{fontSize:18,lineHeight:24,fontWeight:'800'},
 dock:{paddingHorizontal:12,paddingVertical:10,backgroundColor:blue.night,borderTopColor:blue.tileBorder,borderTopWidth:1,gap:8},dockRow:{flexDirection:'row',gap:8},dockButton:{flex:1,alignItems:'center'},dockNotice:{color:blue.cream,fontSize:13,fontWeight:'700'},
 reminder:{minHeight:52,padding:12,borderRadius:8,borderWidth:1,borderColor:semantics.care.border,backgroundColor:blue.paper,gap:5},reminderSelected:{backgroundColor:semantics.care.surface},reminderLabel:{color:semantics.care.ink,fontWeight:'800',fontSize:14},
 restoreNote:{gap:6,padding:8,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8},
 alertReview:{backgroundColor:semantics.care.surface,borderColor:semantics.care.border},reviewSummary:{padding:10,gap:6,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},reviewProposal:{fontSize:15,fontWeight:'800',color:blue.ink},
 card:{backgroundColor:blue.paper,borderRadius:10,padding:12,gap:8,borderWidth:1,borderColor:blue.paperBorder},
 heading:{fontSize:18,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.ink},
 hint:{fontSize:12,lineHeight:17,color:blue.ink,opacity:.85},warning:{fontSize:14,lineHeight:20,fontWeight:'700',color:'#742f3a',backgroundColor:'#f8ded5',padding:10,borderRadius:8},
 options:{flexDirection:'row',gap:6,flexWrap:'wrap'},field:{flex:1,minWidth:100,gap:4},
 input:{minHeight:44,borderColor:blue.paperBorder,borderWidth:1,borderRadius:6,padding:8,backgroundColor:'#fffaf0',color:blue.ink},
 choice:{...buttons.tile,backgroundColor:'#fffaf0',borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,paddingHorizontal:9,paddingVertical:7,minHeight:44,justifyContent:'center'},
 choiceLabel:{fontSize:13,color:blue.ink,fontWeight:'700'},weekday:{paddingHorizontal:8},choiceHint:{color:semantics.care.ink,fontSize:12,lineHeight:17},
 primary:{...buttons.primary,minHeight:48,padding:8,justifyContent:'center',alignItems:'center'},button:{...buttons.tile,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,minHeight:44,padding:8,justifyContent:'center'},actionLabel:{fontSize:14,fontWeight:'700',color:blue.ink},disabled:{opacity:.5}
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
