import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {protectedKinds,protectedLabels,protectedOccurrence,applyReviewedProtectedTime,unresolvedProtectedTimes,validProtectedTime,formatProjectDate,ISO_WEEKDAYS,WEEKDAY_LABELS,routineDaysLabel,type ProtectedKind,type ProtectedTime,resolveProtectedReminder,type ProtectedReminderTarget,type ChatProtectedTimeDraft,type ChatProtectedEditSeed,matchingProtectedEditWindows,protectedEditSelection,recentEarlyEnds,restoreReviewedEarlyEnd,type ProtectedEarlyEnd,profileDayKey} from '@foundation/core';
import type {useProtectedTime} from '../lib/useProtectedTime';
import {requestNotificationPermissions} from '../lib/notifications';
import BlueHourHeader from './BlueHourHeader';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

export default function ProtectedTimeScreen({plan,today,timeZone,onBack,initialId,owner,notificationTarget,alertStatus='',profileReady=true,chatDraft,chatEdit,onEditSaved}:{
 plan:ReturnType<typeof useProtectedTime>;today:string;timeZone:string;onBack:()=>void;initialId?:string;owner?:string;notificationTarget?:ProtectedReminderTarget;alertStatus?:string;profileReady?:boolean;chatDraft?:ChatProtectedTimeDraft;chatEdit?:ChatProtectedEditSeed;onEditSaved?:(title:string)=>void;
}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const initial=chatEdit?undefined:plan.rows.find(x=>x.id===initialId&&x.kind!=='prayer');
 const [editing,setEditing]=useState<ProtectedTime|null>(initial??null),[kind,setKind]=useState<ProtectedKind>(initial?.kind??chatDraft?.kind??'rest'),
 [title,setTitle]=useState(initial?.title??chatDraft?.title??''),[day,setDay]=useState(initial?.day??chatDraft?.day??today),[time,setTime]=useState(initial?.time??chatDraft?.time??''),[minutes,setMinutes]=useState(initial?String(initial.minutes):(chatDraft?.minutes??'')),
 [reminderEnabled,setReminderEnabled]=useState(initial?.reminderEnabled===true||chatDraft?.reminderEnabled===true),[days,setDays]=useState<number[]|undefined>(initial?.days??chatDraft?.days),[open,setOpen]=useState(!!initial||!!chatDraft),[error,setError]=useState(''),[notice,setNotice]=useState(''),[remove,setRemove]=useState<ProtectedTime|null>(null),[restore,setRestore]=useState<{row:ProtectedTime;record:ProtectedEarlyEnd;rows:ProtectedTime[];owner?:string;day:string;zone:string}|null>(null);
 const start=(row?:ProtectedTime)=>{
   if(row?.kind==='prayer'){setError('Remove the saved prayer break and review a new window from Agenda to change it.');return;}
   setEditing(row??null);setReminderEnabled(row?.reminderEnabled===true);setDays(row?.days);setKind(row?.kind??'rest');setTitle(row?.title??'');setDay(row?.day??today);setTime(row?.time??'');setMinutes(row?String(row.minutes):'');setRemove(null);setRestore(null);setError('');setNotice('');setOpen(true);
 };
 const [editVerified,setEditVerified]=useState(false),[editChecking,setEditChecking]=useState(!!chatEdit);
 const editScope=useRef({owner,today,timeZone,rows:plan.rows,ready:plan.ready,profileReady});editScope.current={owner,today,timeZone,rows:plan.rows,ready:plan.ready,profileReady};
 const mounted=useRef(true);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const isChatEditCurrent=()=>!chatEdit||mounted.current&&editScope.current.owner===chatEdit.owner&&editScope.current.today===chatEdit.reviewedDay&&editScope.current.timeZone===chatEdit.zone&&editScope.current.rows===chatEdit.rows&&editScope.current.ready&&editScope.current.profileReady&&profileDayKey(new Date(),timeZone)===today;
 const editCandidates=chatEdit?matchingProtectedEditWindows(chatEdit.rows,chatEdit.request.title)??[]:[];
 const chooseEdit=(row:ProtectedTime)=>{
   if(!chatEdit||!owner||!isChatEditCurrent()||!protectedEditSelection(chatEdit,row,owner,today,timeZone)){setError('This saved window or calendar changed. Return to chat and ask again.');return;}
   start(row);const proposed=chatEdit.request.proposal;
   if(proposed.time!==undefined)setTime(proposed.time);if(proposed.minutes!==undefined)setMinutes(String(proposed.minutes));if(proposed.days!==undefined)setDays(proposed.days);
 };
 useEffect(()=>{
   if(!chatEdit)return;let cancelled=false;
   void (async()=>{const valid=isChatEditCurrent()&&editCandidates.length>0&&await plan.verifyCurrent(chatEdit.rows)&&isChatEditCurrent();if(cancelled)return;
    setEditChecking(false);setEditVerified(valid);if(!valid){setError('The saved windows or calendar changed. Return to chat and ask again.');return;}if(editCandidates.length===1)chooseEdit(editCandidates[0]);
   })();return()=>{cancelled=true;};
 },[chatEdit]);
 const processedTarget=useRef(''),saveLock=useRef(false);const scope=useRef({today,timeZone});scope.current={today,timeZone};const [permissionPending,setPermissionPending]=useState(false);
 useEffect(()=>{if(restore&&!permissionPending&&(restore.rows!==plan.rows||restore.owner!==owner||restore.day!==today||restore.zone!==timeZone)){setRestore(null);setError('The saved window or calendar changed. Reopen the restore review.');}},[restore,permissionPending,plan.rows,owner,today,timeZone]);
 useEffect(()=>{if(!notificationTarget||!owner||!plan.ready||!profileReady)return;const id=JSON.stringify(notificationTarget);if(processedTarget.current===id)return;processedTarget.current=id;const row=resolveProtectedReminder(plan.rows,notificationTarget,owner,timeZone,new Date());if(row)start(row);else{setOpen(false);setError('This alert no longer matches a saved meal or water window.');}},[notificationTarget,owner,plan.ready,profileReady,timeZone]);
 const save=async()=>{
   if(saveLock.current)return;
   if(chatEdit&&(!editing||!editVerified||!isChatEditCurrent()||!owner||!protectedEditSelection(chatEdit,editing,owner,today,timeZone))){setError('This saved window or calendar changed. Return to chat and ask again.');return;}
   if(chatDraft&&(chatDraft.zone!==timeZone||chatDraft.reviewedDay!==today||profileDayKey(new Date(),timeZone)!==today)){setError('Your profile date or timezone changed. Return to chat and open a fresh review.');return;}
   const entry:ProtectedTime={id:editing?.id??Crypto.randomUUID(),kind,title:title.trim()||protectedLabels[kind],day:day.trim(),time:time.trim(),minutes:Number(minutes),...((kind==='meal'||kind==='hydration')&&reminderEnabled?{reminderEnabled:true}:{}),...(days!==undefined?{days:[...days].sort((a,b)=>a-b)}:{}),...(editing?.earlyEnds?{earlyEnds:editing.earlyEnds}:{})};
   if(days!==undefined&&!days.length){setError('Choose at least one weekday, or choose One time.');return;}
   if(!/^\d+$/.test(minutes.trim())||!validProtectedTime(entry)){setError('Enter a valid date, 24-hour time and duration from 1 to 1440 minutes.');return;}
   if(!protectedOccurrence(entry,timeZone)){setError('That clock time is missing or repeated in your time zone. Choose an unambiguous time.');return;}
   if(entry.day<today&&!editing){setError('Choose today or a future date for a new window.');return;}
   saveLock.current=true;setPermissionPending(true);
   try{
   if(chatEdit&&(!await plan.verifyCurrent(chatEdit.rows)||!isChatEditCurrent())){setError('This saved window changed. Return to chat and ask again.');return;}
   if(entry.reminderEnabled&&!editing?.reminderEnabled&&Platform.OS!=='web')await requestNotificationPermissions().catch(()=>false);
   const exactScope=()=>scope.current.today===today&&scope.current.timeZone===timeZone&&profileDayKey(new Date(),timeZone)===today&&(!chatDraft||chatDraft.zone===timeZone&&chatDraft.reviewedDay===today)&&isChatEditCurrent();
   if(!exactScope()){setError(chatDraft?'Your profile date or timezone changed. Return to chat and open a fresh review.':'Your profile date or timezone changed. Reopen the window before saving.');return;}
   let changed=false;
   const ok=await plan.write(rows=>{
    const next=applyReviewedProtectedTime(rows,editing,entry);if(!next)return rows;changed=true;return next;
   },exactScope);
   if(!ok&&!exactScope()){setError(chatDraft?'Your profile date or timezone changed. Return to chat and open a fresh review.':'Your profile date or timezone changed. Reopen the window before saving.');return;}
   if(ok&&!changed){setError('This saved window changed. Cancel, then reopen it before editing.');return;}
   if(ok){setOpen(false);setEditing(null);setError('');if(chatEdit&&mounted.current){onEditSaved?.(entry.title);onBack();}}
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
 const display=(row:ProtectedTime)=>{const occurrence=protectedOccurrence(row,timeZone);if(!occurrence)return 'Time needs review';const ends=new Date(occurrence.endsAt);return row.days?row.time+' · '+row.minutes+' min':format(new Date(occurrence.startsAt))+' – '+format(ends)+' · '+(occurrence.earlyEnd?Math.floor(occurrence.earlyEnd.elapsedMs/60000):row.minutes)+' min';};
 const action=(label:string,onPress:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} style={({pressed})=>[primary?styles.primary:styles.button,disabled&&styles.disabled,pressed&&buttons.pressed]} onPress={onPress}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View style={styles.root} testID="protected-time-screen">
   <BlueHourHeader title="Protected time" back={{label:chatDraft||chatEdit?'Chat':'Agenda',onPress:onBack,disabled:plan.saving||permissionPending}} action={chatEdit?undefined:{label:'Add window',visibleLabel:'Add',onPress:()=>start(),disabled:!plan.ready||plan.saving||permissionPending||open||!!restore}}/>
   <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
     {!chatEdit&&<View style={styles.card}><Text style={styles.heading}>Make room for life</Text><Text style={styles.copy}>Set aside time for class, work, travel, meals, rest, sleep, water or appointments. Prayer breaks can be reviewed from the verified Agenda prayer window. X won’t fill these fixed windows with other work. No XP, Coins or checkmarks. Meal and water windows can optionally have a phone alert, off by default.</Text><Text style={styles.hint}>Times use {timeZone}. Your windows are saved on this device.</Text></View>}
     {!chatEdit&&!!alertStatus&&<View style={styles.card}><Text accessibilityLiveRegion="polite" style={styles.hint}>{alertStatus}</Text></View>}
     {!!notice&&!open&&<View style={styles.card}><Text accessibilityLiveRegion="polite" style={styles.hint}>{notice}</Text></View>}
     {!!error&&!open&&<Text accessibilityRole="alert" style={styles.warning}>{error}</Text>}
     {!!plan.error&&<View style={styles.card}><Text accessibilityRole="alert" style={styles.warning}>{plan.error}</Text>{!plan.ready&&!chatEdit&&action('Retry',plan.retry)}</View>}
     {chatEdit&&editChecking&&<View style={styles.card}><Text accessibilityLiveRegion="polite" style={styles.copy}>Checking your saved windows…</Text></View>}
     {chatEdit&&editVerified&&!open&&isChatEditCurrent()&&<View style={styles.card}><Text accessibilityRole="header" style={styles.heading}>Choose the saved window</Text><Text style={styles.copy}>These have the same name. Nothing will be saved until you review one.</Text>{editCandidates.map((row,index)=><View key={row.id} style={styles.options}>{action('Choose '+(index+1)+': '+row.title+' · '+row.day+' · '+row.time+' · '+row.minutes+' min'+(row.days?' · '+routineDaysLabel(row.days):''),()=>chooseEdit(row))}</View>)}{action('Cancel',onBack)}</View>}
     {chatEdit&&editVerified&&!isChatEditCurrent()&&<Text accessibilityRole="alert" style={styles.warning}>The saved windows or calendar changed. Return to chat and ask again.</Text>}
     {open&&plan.ready&&isChatEditCurrent()&&<View style={styles.card} testID="protected-time-editor">
       <Text accessibilityRole="header" style={styles.heading}>{editing?'Edit window':chatDraft?'Review personal time':'New window'}</Text>
       {!!chatEdit&&editing&&<View style={styles.reviewSummary}><Text style={styles.hint}>Saved · {editing.title} · {editing.day} · {editing.time} · {editing.minutes} min{editing.days?' · '+routineDaysLabel(editing.days):''}</Text><Text style={styles.reviewProposal}>Review · {day} · {time||'Choose time'} · {minutes||'Choose duration'} min{days?' · '+routineDaysLabel(days):''}</Text><Text style={styles.hint}>Nothing changes until you save. Times use {timeZone}.</Text></View>}
       {!!chatDraft&&<Text style={styles.hint}>Nothing is saved yet. Review the date, time, duration and optional phone alert.</Text>}
       <View style={styles.options}>{protectedKinds.filter(value=>value!=='prayer').map(value=><Pressable key={value} accessibilityRole="radio" accessibilityLabel={protectedLabels[value]} aria-checked={kind===value} accessibilityState={{checked:kind===value}} onPress={()=>{setKind(value);if(value!=='meal'&&value!=='hydration')setReminderEnabled(false);setError('');}} style={[styles.kind,kind===value&&styles.selected]}><Text style={styles.kindText}>{kind===value?"✓ ":""}{protectedLabels[value]}</Text></Pressable>)}</View>
       <Text style={styles.hint}>Name (optional)</Text><TextInput accessibilityLabel="Window name" style={styles.input} value={title} maxLength={80} onChangeText={setTitle} placeholder={protectedLabels[kind]}/>
       <Text style={styles.hint}>Repeat</Text>
       <View style={styles.options}>
        {([{label:'One time',value:undefined,checked:days===undefined},{label:'Every day',value:[...ISO_WEEKDAYS],checked:days?.length===7},
          {label:'Weekdays',value:[1,2,3,4,5],checked:days?.join(',')==='1,2,3,4,5'},{label:'Weekends',value:[6,7],checked:days?.join(',')==='6,7'},{label:'Custom days',value:[],checked:days!==undefined&&days.length!==7&&days.join(',')!=='1,2,3,4,5'&&days.join(',')!=='6,7'}]).map(item=>
           <Pressable key={item.label} accessibilityRole="radio" accessibilityLabel={item.label} aria-checked={!!item.checked} accessibilityState={{checked:!!item.checked}} style={[styles.kind,item.checked&&styles.selected]} onPress={()=>{setDays(item.value);setError('');}}><Text style={styles.kindText}>{item.checked?"✓ ":""}{item.label}</Text></Pressable>)}
       </View>
       {days!==undefined&&<View style={styles.options}>{ISO_WEEKDAYS.map(value=><Pressable key={value} accessibilityRole="checkbox" accessibilityLabel={'Repeat '+WEEKDAY_LABELS[value-1]} aria-checked={days.includes(value)} accessibilityState={{checked:days.includes(value)}} onPress={()=>setDays(current=>current?.includes(value)?current.filter(day=>day!==value):[...(current??[]),value].sort((a,b)=>a-b))} style={[styles.kind,days.includes(value)&&styles.selected]}><Text style={styles.kindText}>{WEEKDAY_LABELS[value-1]}</Text></Pressable>)}</View>}
       <Text style={styles.hint}>{days?'Starts on':'Date'} (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Window date" style={styles.input} value={day} maxLength={10} onChangeText={setDay}/>
       <View style={styles.options}><View style={styles.field}><Text style={styles.hint}>Start (HH:MM)</Text><TextInput accessibilityLabel="Window start" style={styles.input} value={time} maxLength={5} onChangeText={setTime} placeholder="15:00"/></View><View style={styles.field}><Text style={styles.hint}>Minutes</Text><TextInput accessibilityLabel="Window minutes" style={styles.input} value={minutes} maxLength={4} keyboardType="number-pad" onChangeText={setMinutes} placeholder="30"/></View></View>
       {(kind==='meal'||kind==='hydration')&&<Pressable accessibilityRole="checkbox" accessibilityLabel="Remind me when this window starts" accessibilityState={{checked:reminderEnabled}} aria-checked={reminderEnabled} onPress={()=>setReminderEnabled(v=>!v)} style={[styles.kind,reminderEnabled&&styles.selected]}><Text style={styles.kindText}>{reminderEnabled?'✓':'□'} Remind me when this window starts</Text><Text style={styles.choiceHint}>Optional phone alert only. No automatic water log. X reminder settings and quiet hours apply.</Text></Pressable>}
       {!!editing?.earlyEnds?.length&&(editing.kind!==kind||editing.time!==time||editing.minutes!==Number(minutes))&&<Text style={styles.hint}>Recorded early finishes belong to their original clock and duration; they do not shorten a changed regular schedule.</Text>}
       {!!error&&<Text accessibilityRole="alert" style={styles.warning}>{error}</Text>}
       <View style={styles.options}>{action('Save window',()=>void save(),true,plan.saving||permissionPending)}{action('Cancel',()=>{setOpen(false);setError('');if(chatEdit)onBack();},false,plan.saving||permissionPending)}</View>
     </View>}
     {!chatEdit&&plan.ready&&!plan.rows.length&&!open&&<View style={styles.card}><Text style={styles.heading}>No protected windows yet</Text><Text style={styles.copy}>Add one when you want X to leave time alone.</Text></View>}
     {!chatEdit&&[...plan.rows].sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time)).map(row=><View key={row.id} style={styles.card}>
       <Text style={styles.heading}>{row.title}</Text><Text style={styles.copy}>{protectedLabels[row.kind]} · {row.days?'From ':''}{formatProjectDate(row.prayerWindow?profileDayKey(protectedOccurrence(row,timeZone)?.startsAt??row.day,timeZone)??row.day:row.day)}{row.days?' · '+routineDaysLabel(row.days):''}</Text>
       <Text style={styles.hint}>{display(row)}{row.reminderEnabled?' · Phone alert requested':''}</Text>{recentEarlyEnds(row,today).map(record=><View key={record.date} style={styles.restoreNote}><Text style={styles.hint}>Early finish recorded for {record.date} only. Your regular schedule stays saved.</Text>{restore?.row.id===row.id&&restore.record.date===record.date?<><Text style={styles.copy}>Restore the original finish for this date? This could overlap later plans. No task or reminder will move.</Text><View style={styles.options}>{action('Restore original finish',()=>void restoreFinish(),true,plan.saving||permissionPending)}{action('Keep early finish',()=>{setRestore(null);setError('');},false,plan.saving||permissionPending)}</View></>:action('Review restore for '+record.date,()=>{setRemove(null);setError('');setNotice('');setRestore({row,record,rows:plan.rows,owner,day:today,zone:timeZone});},false,plan.saving||permissionPending||open||!!restore)}</View>)}{row.prayerWindow&&<Text style={styles.hint}>Originally reviewed in {row.prayerWindow.zone} on {formatProjectDate(row.prayerWindow.date)}. It stays at that saved instant; remove it and review a new window to change it.</Text>}{unresolved.has(row.id)&&<Text style={styles.warning}>An upcoming clock time needs review. X will hold planning suggestions until this is corrected.</Text>}
       {remove?.id===row.id?<><Text style={styles.warning}>{row.days?'Remove this repeating window and its future occurrences?':'Remove this protected window?'} Other plans remain unchanged.</Text><View style={styles.options}>{action('Confirm remove window',()=>void clear(remove!),true,plan.saving)}{action('Keep window',()=>setRemove(null),false,plan.saving)}</View></>:
        <View style={styles.options}>{row.kind!=='prayer'&&action('Edit '+row.title,()=>start(row),false,plan.saving||permissionPending||open||!!restore)}{action('Remove '+row.title,()=>{setError('');setRemove(row);},false,plan.saving||permissionPending||open||!!restore)}</View>}
     </View>)}
   </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},content:{padding:12,gap:10,paddingBottom:24},
 restoreNote:{gap:6,padding:8,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8},
 reviewSummary:{padding:10,gap:6,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},reviewProposal:{fontSize:15,fontWeight:'800',color:blue.ink},
 card:{backgroundColor:blue.paper,borderRadius:10,padding:12,gap:8,borderWidth:1,borderColor:blue.paperBorder},
 heading:{fontSize:18,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.ink},
 hint:{fontSize:12,color:blue.ink,opacity:.85},warning:{fontSize:14,lineHeight:20,fontWeight:'700',color:blue.ember},
 options:{flexDirection:'row',gap:6,flexWrap:'wrap'},field:{flex:1,minWidth:100,gap:4},
 input:{minHeight:44,borderColor:blue.paperBorder,borderWidth:1,borderRadius:6,padding:8,backgroundColor:'#fffaf0',color:blue.ink},
 kind:{...buttons.tile,padding:8,minHeight:44,justifyContent:'center'},
 selected:{...buttons.selected},kindText:{...buttons.label,fontSize:13},choiceHint:{color:blue.cream,fontSize:12,lineHeight:17},
 primary:{...buttons.primary,minHeight:44,padding:8,justifyContent:'center'},button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center'},disabled:{opacity:.5}
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
