import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useLayoutEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {careDay,careDuration,careMealLabels,type CareMealKind,careSummary,careHistoryDateOffset,careHistoryWindow,type CareHistoryPeriod,profileDayKey,formatProjectDate,MAX_CARE_ENTRIES,reviewedCareEntry,validProjectDate,sameChatCareScope,sameChatCareReadScope,duplicateChatCareEntry,type ChatDailyCareSeed,type ChatDailyCareReadSeed,type CareEntry,type CareInput} from '@foundation/core';
import {useDailyCareLog} from '../lib/useDailyCareLog';
import BlueHourHeader from './BlueHourHeader';
import FocusedSectionTabs from './FocusedSectionTabs';
import QuestArtBadge from './QuestArtBadge';
import {pixelRendering} from '../theme/pixelArt';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

type RecordView='all'|'water'|'sleep'|'meal';
type CareView='day'|'history';
const historyPeriods=[{id:'7',label:'7 days'},{id:'14',label:'14 days'},{id:'30',label:'30 days'}] as const;
const historyPageSize=7;
const careSections=[{id:'all',label:'All records'},{id:'water',label:'Water'},{id:'sleep',label:'Sleep'},{id:'meal',label:'Meals'}] as const;
const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export default function DailyCareScreen({owner,today,zone,profileReady,onBack,chatSeed,readSeed,backLabel='Health log',onChatSaved}:{owner:string;today:string;zone:string;profileReady:boolean;onBack:()=>void;chatSeed?:ChatDailyCareSeed;readSeed?:ChatDailyCareReadSeed;backLabel?:string;onChatSaved?:()=>void}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const log=useDailyCareLog(owner);
 const [initialRead]=useState(()=>readSeed&&sameChatCareReadScope(readSeed,owner,today,zone,new Date())?readSeed.target:undefined);
 const invalidRead=!!readSeed&&(!initialRead||initialRead.date>today);
 const pinnedRead=useRef(!!initialRead);
 // A verified profile identity can already be visible while Agenda is
 // refreshing. Retain the exact private draft, but never allow editing or
 // saving until that calendar is ready. A real identity change still refuses.
 const [chatScope,setChatScope]=useState<ChatDailyCareSeed|undefined>(()=>chatSeed&&sameChatCareScope(chatSeed,owner,today,zone,new Date())?chatSeed:undefined);
 const scopeRef=useRef({owner,today,zone,profileReady});scopeRef.current={owner,today,zone,profileReady};
 const chatSnapshot=useRef<string|null>(null);
 const logIdentity=useMemo(()=>chatScope?JSON.stringify(log.entries):null,[chatScope,log.entries]);
 const logChanged=!!chatScope&&chatSnapshot.current!==null&&logIdentity!==chatSnapshot.current;
 useLayoutEffect(()=>{if(chatScope&&log.ready&&chatSnapshot.current===null)chatSnapshot.current=logIdentity;},[chatScope,log.ready,logIdentity]);
 const chatIdentityCurrent=()=>{const live=scopeRef.current;return !chatScope||sameChatCareScope(chatScope,live.owner,live.today,live.zone,new Date());};
 const currentChatScope=()=>!chatScope||(scopeRef.current.profileReady&&chatIdentityCurrent());
 const chatStale=!!chatScope&&(!chatIdentityCurrent()||logChanged);
 const chatWaiting=!!chatScope&&!profileReady&&!chatStale;

 const [day,setDay]=useState(initialRead?.date??today),[dayDraft,setDayDraft]=useState(initialRead?.date??today),[editor,setEditor]=useState<CareInput|null>(()=>chatScope?.input??null);
 // Manual entries also pin the calendar that was visible when the form opened.
 // A profile-zone change or midnight while waiting for the storage lock must
 // never reinterpret a typed clock or silently book it to a newer day.
 const [manualScope,setManualScope]=useState<{owner:string;today:string;zone:string}|null>(null);
 const currentManualScope=()=>{const live=scopeRef.current;return !!manualScope&&live.profileReady&&manualScope.owner===live.owner&&manualScope.today===live.today&&manualScope.zone===live.zone&&profileDayKey(new Date(),live.zone)===live.today;};
 const manualStale=!!manualScope&&!currentManualScope();
 const [editing,setEditing]=useState<CareEntry|null>(null),[error,setError]=useState(chatSeed&&!chatScope?'The profile calendar or account changed. Open a new care review from Chat. Nothing was saved.':''),[notice,setNotice]=useState(''),[removing,setRemoving]=useState<CareEntry|null>(null);
 const [view,setView]=useState<CareView>(initialRead?.view??'day'),[weekEnd,setWeekEnd]=useState(initialRead?.date??today);
 const [period,setPeriod]=useState<CareHistoryPeriod>(initialRead?.period??7),[historyPage,setHistoryPage]=useState(0),[returnToHistory,setReturnToHistory]=useState(false);
 const careViews=[{id:'day',label:'Day'},{id:'history',label:period+'-day history'}] as const;
 const [recordView,setRecordView]=useState<RecordView>(initialRead?.category??'all'),[leave,setLeave]=useState(false),[chooseDate,setChooseDate]=useState(false);
 const previousToday=useRef(today),locked=useRef(false);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 useEffect(()=>{if(!pinnedRead.current&&day===previousToday.current&&!editor){setDay(today);setDayDraft(today);}if((!pinnedRead.current&&weekEnd===previousToday.current)||weekEnd>today){setWeekEnd(today);setHistoryPage(0);}previousToday.current=today;},[today]);
 const editable=log.ready&&profileReady&&!log.saving&&!chatStale&&!manualStale;
 const summary=careSummary(log.entries,day);
 const week=useMemo(()=>view==='history'&&log.ready&&profileReady?careHistoryWindow(log.entries,weekEnd,today,period):null,[view,log.ready,profileReady,log.entries,weekEnd,today,period]);
 const priorWeek=careHistoryDateOffset(weekEnd,-period),nextWeek=careHistoryDateOffset(weekEnd,period);
 const canEarlier=!!priorWeek&&!!careHistoryDateOffset(priorWeek,1-period);
 const pageCount=Math.ceil(period/historyPageSize),shownPage=Math.min(historyPage,pageCount-1);
 const visibleHistoryDays=week?.days.slice(shownPage*historyPageSize,(shownPage+1)*historyPageSize)??[];
 const changeView=(next:CareView)=>{
   if(next===view)return;
   setRemoving(null);setNotice('');setError('');setChooseDate(false);
   if(next==='history'&&view!=='history'){
    if(!returnToHistory){setWeekEnd(careHistoryDateOffset(day,1-period)?day:today);setHistoryPage(0);}
    setReturnToHistory(false);
   }else if(next==='day')setReturnToHistory(true);
   setView(next);scroll.current?.scrollTo({y:0,animated:false});
 };
 const showWeek=(candidate:string)=>{if(candidate<=today&&careHistoryDateOffset(candidate,1-period)){setWeekEnd(candidate);setHistoryPage(0);setError('');}};
 const selectPeriod=(value:'7'|'14'|'30')=>{
  const next=Number(value) as CareHistoryPeriod;
  if(!careHistoryDateOffset(weekEnd,1-next)){setError('That period is outside the supported calendar.');return;}
  setPeriod(next);setHistoryPage(0);setError('');
 };

 const dated=log.entries.filter(entry=>careDay(entry)===day);
 const visible=dated.filter(entry=>recordView==='all'||entry.kind===recordView).sort((a,b)=>(a.kind==='sleep'?a.endsAt:a.at).localeCompare(b.kind==='sleep'?b.endsAt:b.at));
 const clockNow=()=>{try{return new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());}catch{return '';}};
 const showDay=(candidate:string)=>{
   if(!validProjectDate(candidate)||candidate>today){setError('Choose today or a date in the past.');return;}
   setDay(candidate);setDayDraft(candidate);setReturnToHistory(false);setChooseDate(false);setError('');setNotice('');setRemoving(null);
 };
 const openHistoryDay=(date:string)=>{if(!log.ready||!profileReady||!week?.days.some(row=>row.day===date))return;showDay(date);setRecordView('all');setReturnToHistory(true);setView('day');scroll.current?.scrollTo({y:0,animated:false});};
 const start=(kind:CareInput['kind'],entry?:CareEntry)=>{
   if(!editable||locked.current)return;
   if(profileDayKey(new Date(),zone)!==today){setError('The profile date is changing. Wait for the calendar to refresh before recording.');return;}
   setManualScope({owner,today,zone});setChatScope(undefined);chatSnapshot.current=null;setChooseDate(false);setRemoving(null);setEditing(entry??null);setError('');setNotice('');
   if(entry?.kind==='water')setEditor({kind:'water',day:entry.day,time:entry.time,ml:String(entry.ml)});
   else if(entry?.kind==='meal')setEditor({kind:'meal',day:entry.day,time:entry.time,meal:entry.meal});
   else if(entry?.kind==='sleep')setEditor({kind:'sleep',startDay:entry.startDay,startTime:entry.startTime,wakeDay:entry.wakeDay,wakeTime:entry.wakeTime});
   else if(kind==='water')setEditor({kind,day,time:day===today?clockNow():'',ml:''});
   else if(kind==='meal')setEditor({kind,day,time:day===today?clockNow():'',meal:''});
   else setEditor({kind,startDay:shift(day,-1),startTime:'',wakeDay:day,wakeTime:day===today?clockNow():''});
   scroll.current?.scrollTo({y:0,animated:false});
 };
 const editZone=editing?.zone??chatScope?.zone??manualScope?.zone??zone;
 const preview=editor&&log.ready?reviewedCareEntry(editor,editZone,editing?.id??'preview',new Date(),log.entries):null;
 const save=async()=>{
   if(!editor||!editable||locked.current)return;
   if(chatScope&&(!currentChatScope()||chatSnapshot.current===null||logChanged)){setError('The private review changed. Open it again from Chat. Nothing was saved.');return;}
   if(!editing&&log.entries.length>=MAX_CARE_ENTRIES){setError('The local log is full. Export your records, then remove entries you no longer need.');return;}
   if(editing&&!log.entries.some(row=>JSON.stringify(row)===JSON.stringify(editing))){setError('This record changed since you opened it. Close this edit and choose the saved record again.');return;}
   const id=editing?.id??Crypto.randomUUID();
   const scopeStillValid=()=>chatScope?currentChatScope():currentManualScope();
   if(!scopeStillValid()){setError('The profile calendar changed. Review the dates again before saving. Nothing was saved.');return;}
   const saveNow=new Date();
   const reviewed=reviewedCareEntry(editor,editZone,id,saveNow,log.entries);
   if('error' in reviewed){setError(reviewed.error);return;}
   if(chatScope&&duplicateChatCareEntry(reviewed.value,log.entries)){setError('This identical care record is already saved. Nothing was added.');return;}
   locked.current=true;setError('');
   try{
     const ok=await log.write(rows=>{
       const latest=reviewedCareEntry(editor,editZone,id,saveNow,rows);
       if('error' in latest||editing&&!rows.some(row=>JSON.stringify(row)===JSON.stringify(editing))||chatScope&&(JSON.stringify(rows)!==chatSnapshot.current||duplicateChatCareEntry(latest.value,rows)))throw Error('Care entry changed');
       return editing?rows.map(row=>row.id===id?latest.value:row):[...rows,latest.value];
     },scopeStillValid);
     if(ok){if(chatScope){setChatScope(undefined);chatSnapshot.current=null;onChatSaved?.();}if(recordView!=='all'&&recordView!==editor.kind)setRecordView(editor.kind);setDay(careDay(reviewed.value));setDayDraft(careDay(reviewed.value));setNotice(editing?'Record updated.':'Recorded.');setEditor(null);setEditing(null);setManualScope(null);}
   }finally{locked.current=false;}
 };
 const remove=async(entry:CareEntry)=>{
   if(!editable||locked.current)return;
   if(!log.entries.some(row=>JSON.stringify(row)===JSON.stringify(entry))){setError('This record changed. Close this review and choose the saved record again.');return;}
   locked.current=true;setError('');
   try{if(await log.write(rows=>{
     if(!rows.some(row=>JSON.stringify(row)===JSON.stringify(entry)))throw Error('Care entry changed');
     return rows.filter(row=>row.id!==entry.id);
   })){setRemoving(null);setNotice('Record removed.');}}finally{locked.current=false;}
 };
 const cancelEditor=()=>{setManualScope(null);setChatScope(undefined);chatSnapshot.current=null;setEditing(null);setEditor(null);setError('');};
 const back=()=>{if(log.saving)return;if(editor){setLeave(true);return;}onBack();};

 const action=(label:string,fn:()=>void,primary=false,disabled=false,danger=false,kind?:'water'|'sleep'|'meal')=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} onPress={fn} disabled={disabled} style={({pressed})=>[primary?styles.primary:styles.button,kind==='water'?styles.waterAction:kind==='sleep'?styles.sleepAction:kind==='meal'?styles.mealAction:null,danger&&styles.dangerAction,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={danger?styles.dangerText:kind==='water'?styles.waterInk:kind==='sleep'?styles.sleepInk:kind==='meal'?styles.mealInk:buttons.label}>{label}</Text></Pressable>;
 const field=(label:string,value:string,change:(v:string)=>void,placeholder?:string,number=false,maxLength=10)=><View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} editable={editable} value={value} onChangeText={v=>{setError('');change(v);}} style={styles.input} placeholder={placeholder} keyboardType={number?'number-pad':'default'} maxLength={maxLength}/></View>;
 return <View style={styles.root} testID="daily-care-screen">
  <BlueHourHeader title={editor?'Review record':'Daily care'} back={{label:backLabel,onPress:back,disabled:log.saving||leave}}/>
  {invalidRead?<View style={styles.leave}><Text accessibilityRole="alert" style={styles.error}>The profile calendar or account changed. Open the private date again from Chat.</Text>{action('Return to Chat',onBack)}</View>:leave?<View style={styles.leave} testID="care-draft-leave"><Text accessibilityRole="header" style={styles.heading}>Leave this unfinished record?</Text><Text style={styles.copy}>Your saved log stays unchanged. Keep editing to retain this draft.</Text>{action('Keep editing',()=>setLeave(false))}{action('Discard draft and continue',()=>{setLeave(false);cancelEditor();onBack();},false,false,true)}</View>:<>
  <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   {!editor&&!!error&&(!profileReady||!log.ready)&&<Text accessibilityRole="alert" style={styles.lightCopy}>{error}</Text>}
   {!editor&&view==='day'&&<View style={styles.intro}><QuestArtBadge id="rest" tone={semantic.care} inset/><View style={styles.introText}><Text style={styles.title}>Care journal</Text><Text style={styles.introCopy}>{initialRead?'Water, sleep and meals · opened privately from X.':'Water, sleep and meals. Private records, not goals or rewards.'}</Text></View></View>}
   {!!log.error&&!(manualStale&&log.error==='The private review expired. Open a fresh review. Nothing was overwritten.')&&<View style={styles.card}><Text accessibilityRole="alert" style={styles.error}>{log.error}</Text>{!log.ready&&action('Retry daily care',log.retry)}</View>}
   {!log.ready&&!log.error&&<Text accessibilityLiveRegion="polite" style={styles.lightCopy}>Opening private records…</Text>}
   {!editor&&profileReady&&log.ready&&<FocusedSectionTabs sections={careViews} selected={view} onSelect={changeView} label="Care time views" disabled={log.saving}/>}
   {editor?<View style={[styles.card,editor.kind==='water'?styles.waterEditor:editor.kind==='meal'?styles.mealEditor:styles.sleepEditor]} testID="daily-care-editor">
      <Text accessibilityRole="header" style={styles.heading}>{editing?'Edit record':editor.kind==='water'?'Record water':editor.kind==='meal'?'Record meal':'Record sleep'}</Text>
      {!!chatScope&&<Text style={styles.hint}>Private review from Chat. Check the details before saving.</Text>}
      {chatStale&&<Text accessibilityRole="alert" style={styles.error}>The account, profile calendar or records changed. Cancel and reopen from Chat. Nothing was saved.</Text>}
      {chatWaiting&&<Text accessibilityLiveRegion="polite" style={styles.hint}>Waiting for your profile calendar. Your private review is kept; nothing was saved.</Text>}
      {manualStale&&<View style={styles.calendarWarning} testID="care-calendar-changed"><Text accessibilityRole="alert" style={styles.calendarWarningText}>The profile calendar changed. Your typed dates and original timezone are still here. Nothing was saved.</Text>{manualScope?.owner===owner&&manualScope.zone===zone&&profileReady&&profileDayKey(new Date(),zone)===today?action('Review these dates again',()=>{setManualScope({owner,today,zone});setError('');log.clearExpiredReview();},false,log.saving):<Text style={styles.calendarWarningText}>{manualScope?.zone===zone?'Wait for the current profile date to finish loading.':'Cancel and reopen to use the current timezone.'}</Text>}</View>}
      <Text style={styles.hint}>Actual dates and times · {editZone}{editing&&editZone!==zone?' (original record timezone)':''}</Text>
      {editor.kind==='water'?<>
        <View style={styles.row}>{field('Water date',editor.day,value=>setEditor({...editor,day:value}),'YYYY-MM-DD')}{field('Water time',editor.time,value=>setEditor({...editor,time:value}),'HH:MM',false,5)}</View>
        {field('Amount (mL)',editor.ml,value=>setEditor({...editor,ml:value}),'e.g. 250',true,5)}
        <View style={styles.row}>{[150,250,500].map(ml=><Pressable accessibilityRole="button" key={ml} disabled={!editable} onPress={()=>{setEditor({...editor,ml:String(ml)});setError('');}} style={[styles.amount,editor.ml===String(ml)&&styles.amountActive]}><Text style={styles.amountText}>{ml} mL</Text></Pressable>)}</View>
        <Text style={styles.hint}>Enter the amount you drank. A preset only fills in the field.</Text>
      </>:editor.kind==='meal'?<>
        <Text style={styles.label}>What did you have?</Text>
        <View style={styles.mealChoices}>{Object.entries(careMealLabels).map(([key,label])=><Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:editor.meal===key,disabled:!editable}} aria-pressed={editor.meal===key} disabled={!editable} onPress={()=>{setEditor({...editor,meal:key as CareMealKind});setError('');}} style={[styles.mealChoice,editor.meal===key&&styles.mealChoiceSelected]}><Text style={styles.mealInk}>{editor.meal===key?'✓ ':''}{label}</Text></Pressable>)}</View>
        <View style={styles.row}>{field('Meal date',editor.day,value=>setEditor({...editor,day:value}),'YYYY-MM-DD')}{field('Meal time',editor.time,value=>setEditor({...editor,time:value}),'HH:MM',false,5)}</View>
        <Text style={styles.hint}>Only a meal you actually had. No calories, targets, scores or judgment.</Text>
      </>:<>
        <Text style={styles.label}>Fell asleep</Text><View style={styles.row}>{field('Sleep start date',editor.startDay,value=>setEditor({...editor,startDay:value}),'YYYY-MM-DD')}{field('Sleep start time',editor.startTime,value=>setEditor({...editor,startTime:value}),'HH:MM',false,5)}</View>
        <Text style={styles.label}>Woke up</Text><View style={styles.row}>{field('Wake date',editor.wakeDay,value=>setEditor({...editor,wakeDay:value}),'YYYY-MM-DD')}{field('Wake time',editor.wakeTime,value=>setEditor({...editor,wakeTime:value}),'HH:MM',false,5)}</View>
        {!!preview&&'value' in preview&&preview.value.kind==='sleep'&&<View style={styles.preview}><Text style={styles.heading}>{careDuration((Date.parse(preview.value.endsAt)-Date.parse(preview.value.startsAt))/60000)}</Text><Text style={styles.hint}>Calculated elapsed time · appears on the date you woke.</Text></View>}
      </>}
      {!log.ready&&<Text style={styles.hint}>Your unsaved draft stays here. Retry the private records before saving.</Text>}
    </View>:profileReady&&log.ready&&view==='history'?<View style={styles.historyBody} testID="care-history">
      <View style={styles.historyHeader}>
       <Text accessibilityRole="header" style={styles.heading}>Your {period}-day history</Text>
       <FocusedSectionTabs sections={historyPeriods} selected={String(period) as '7'|'14'|'30'} onSelect={selectPeriod} label="Care history period" paper/>
       {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
       {initialRead&&<Text style={styles.hint}>Opened from X · private records only</Text>}
       <View style={styles.historyRangeRow}>
        {week?<Text accessibilityLiveRegion="polite" style={[styles.rangeText,styles.rangeDate]} testID="care-history-range">{formatProjectDate(week.startDay)} – {formatProjectDate(week.endDay)}</Text>:<Text accessibilityRole="alert" style={styles.error}>This date range is unavailable.</Text>}
        {weekEnd!==today&&<Pressable accessibilityRole="button" onPress={()=>showWeek(today)} style={styles.latestButton}><Text style={styles.linkText}>Latest {period} days</Text></Pressable>}
       </View>
       <View style={styles.historyNav}>
        <Pressable accessibilityRole="button" accessibilityLabel={'Earlier '+period+' days'} accessibilityState={{disabled:!canEarlier}} disabled={!canEarlier} onPress={()=>{if(priorWeek)showWeek(priorWeek);}} style={[styles.historyNavButton,!canEarlier&&styles.disabled]}><Text style={styles.historyNavText}>‹ Earlier</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={'Newer '+period+' days'} accessibilityState={{disabled:weekEnd>=today}} disabled={weekEnd>=today} onPress={()=>showWeek(nextWeek&&nextWeek<today?nextWeek:today)} style={[styles.historyNavButton,weekEnd>=today&&styles.disabled]}><Text style={styles.historyNavText}>Newer ›</Text></Pressable>
       </View>
       <Text style={styles.hint}>Saved entries only. Missing days are unknown, not skipped.</Text>
      </View>
      {!!week&&<>
       <View style={styles.statRow}>
        <View style={[styles.weekMetric,styles.water]}><Text style={[styles.statIcon,styles.waterInk]}>WATER LOGGED</Text><Text style={[styles.weekMetricValue,styles.waterInk]} testID="care-week-water-total">{week.waterMl!==null?week.waterMl.toLocaleString('en-US')+' mL':'Not logged'}</Text><Text style={[styles.hint,styles.waterInk]}>{week.waterDays} of {period} dates</Text></View>
        <View style={[styles.weekMetric,styles.sleep]}><Text style={[styles.statIcon,styles.sleepInk]}>SLEEP LOGGED</Text><Text style={[styles.weekMetricValue,styles.sleepInk]} testID="care-week-sleep-total">{week.sleepMinutes!==null?careDuration(week.sleepMinutes):'Not logged'}</Text><Text style={[styles.hint,styles.sleepInk]}>{week.sleepDays} of {period} dates</Text></View>
       </View>
       <View style={[styles.mealSummary,styles.meal]}><Text style={styles.mealInk}>Meals recorded</Text><Text testID="care-week-meal-total" style={styles.mealInk}>{week.mealCount?week.mealCount+' saved · '+week.mealDays+' of '+period+' dates':'Not logged'}</Text></View>
       <Text style={styles.lightCopy}>Choose a date · Sleep uses its saved wake date.</Text>
       {pageCount>1&&<View style={styles.historyPager} testID="care-history-page">
          <Pressable accessibilityRole="button" accessibilityLabel="Newer dates in this period" accessibilityState={{disabled:shownPage===0}} disabled={shownPage===0} onPress={()=>setHistoryPage(shownPage-1)} style={[styles.historyPageButton,shownPage===0&&styles.disabled]}><Text style={styles.historyNavText}>‹ Newer</Text></Pressable>
          <Text accessibilityLiveRegion="polite" style={styles.historyPageText}>Dates {shownPage*historyPageSize+1}–{Math.min((shownPage+1)*historyPageSize,period)} of {period}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Older dates in this period" accessibilityState={{disabled:shownPage===pageCount-1}} disabled={shownPage===pageCount-1} onPress={()=>setHistoryPage(shownPage+1)} style={[styles.historyPageButton,shownPage===pageCount-1&&styles.disabled]}><Text style={styles.historyNavText}>Older ›</Text></Pressable>
       </View>}
       <View style={styles.historyRows}>
       {visibleHistoryDays.map(row=>{
        const waterLabel=row.waterMl===null?'Not logged':row.waterMl.toLocaleString('en-US')+' mL',sleepLabel=row.sleepMinutes===null?'Not logged':careDuration(row.sleepMinutes);
        return <Pressable key={row.day} accessibilityRole="button" accessibilityLabel={'Open care records for '+formatProjectDate(row.day)+'. Water: '+waterLabel+'. Sleep: '+sleepLabel+(row.mealCount?'. Meals recorded: '+row.mealCount:'')} accessibilityHint="View this day’s saved records" onPress={()=>openHistoryDay(row.day)} testID={'care-history-day-'+row.day}
         style={({pressed})=>[styles.historyRow,pressed&&buttons.pressed]}>
         <View style={styles.historyRowTitle}><Text style={styles.historyDate}>{formatProjectDate(row.day)}{row.day===today?' · Today':''}</Text><Text style={styles.historyArrow}>›</Text></View>
         <View style={styles.historyValues}><View style={[styles.historyValue, row.waterCount?styles.water:styles.unknown]}><Text style={row.waterCount?styles.waterInk:styles.unknownInk}>Water</Text><Text style={[styles.historyAmount,row.waterCount?styles.waterInk:styles.unknownInk]}>{waterLabel}</Text></View><View style={[styles.historyValue,row.sleepCount?styles.sleep:styles.unknown]}><Text style={row.sleepCount?styles.sleepInk:styles.unknownInk}>Sleep</Text><Text style={[styles.historyAmount,row.sleepCount?styles.sleepInk:styles.unknownInk]}>{sleepLabel}</Text></View></View>
         {row.mealCount>0&&<Text style={styles.mealInk}>{row.mealCount} {row.mealCount===1?'meal':'meals'} recorded</Text>}
        </Pressable>;
       })}
       </View>
      </>}
      <Text style={styles.lightCopy}>Private device history. No new records, goals, rewards or reminders are created by browsing.</Text>
    </View>:profileReady&&log.ready?<>
      {returnToHistory&&<Pressable accessibilityRole="button" accessibilityLabel="Return to care history" onPress={()=>changeView('history')} style={styles.historyReturn}><Text style={styles.linkText}>‹ Back to {period}-day history</Text></Pressable>}
      <View style={styles.card}>
       <View style={styles.dateHead}><Text accessibilityRole="header" style={[styles.heading,styles.dateHeading]}>{day===today?'Today':formatProjectDate(day)}</Text><View style={styles.dateNav}><View style={styles.dateNavAction}>{action('Previous day',()=>showDay(shift(day,-1)))}</View><View style={styles.dateNavAction}>{action('Next day',()=>showDay(shift(day,1)),false,day===today)}</View></View></View>
       <View style={styles.dateTools}><Pressable accessibilityRole="button" accessibilityLabel="Choose record date" accessibilityState={{expanded:chooseDate}} aria-expanded={chooseDate} onPress={()=>{setChooseDate(v=>!v);setDayDraft(day);setError('');}} style={styles.dateLink}><Text style={styles.linkText}>{chooseDate?'Close date picker':'Choose date'}</Text></Pressable>{day!==today&&action('Today',()=>showDay(today))}</View>
       {chooseDate&&<View style={styles.row} testID="care-date-picker">{field('View date',dayDraft,setDayDraft,'YYYY-MM-DD')}{action('Show date',()=>showDay(dayDraft))}</View>}
       {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      </View>
      <View style={styles.statRow}>
       <View style={[styles.stat,styles.water]}><View style={styles.metricHeader}><Image source={require('../../assets/home/care-water.png')} accessible={false} accessibilityElementsHidden style={[styles.waterArt,pixelRendering]}/><Text style={[styles.statIcon,styles.waterInk]}>WATER</Text></View><Text testID="water-total" style={[styles.statValue,{color:semantic.plan.ink}]}>{summary.waterMl} mL</Text><Text style={[styles.hint,styles.waterInk]}>{summary.waterCount} recorded {summary.waterCount===1?'drink':'drinks'}</Text>{action('Record water',()=>start('water'),false,!editable,false,'water')}</View>
       <View style={[styles.stat,styles.sleep]}><View style={styles.metricHeader}><QuestArtBadge id="rest" tone={semantic.care} inset compact/><Text style={[styles.statIcon,styles.sleepInk]}>SLEEP</Text></View><Text testID="sleep-total" style={[styles.statValue,{color:semantic.care.ink}]}>{summary.sleepCount?careDuration(summary.sleepMinutes):'Not logged'}</Text><Text style={[styles.hint,styles.sleepInk]}>{summary.sleepCount} {summary.sleepCount===1?'interval':'intervals'} ending this day</Text>{action('Record sleep',()=>start('sleep'),false,!editable,false,'sleep')}</View>
      </View>
      <View style={[styles.mealSummary,styles.meal]}><View style={styles.mealText}><Text style={[styles.statIcon,styles.mealInk]}>MEALS</Text><Text testID="meal-total" style={styles.mealInk}>{summary.mealCount?summary.mealCount+' '+(summary.mealCount===1?'meal':'meals')+' recorded':'Not logged'}</Text></View>{action('Record meal',()=>start('meal'),false,!editable,false,'meal')}</View>
      {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
      <View style={styles.card}><Text accessibilityRole="header" style={styles.heading}>Your records</Text>
       <FocusedSectionTabs sections={careSections} selected={recordView} label="Care record views" onSelect={view=>{setRecordView(view);setRemoving(null);setError('');}} disabled={log.saving}/>
       {!dated.length?<Text style={styles.copy}>Nothing recorded for this day. It doesn’t mean you did nothing.</Text>:!visible.length?<Text style={styles.copy}>Nothing recorded in this category for the selected day.</Text>:null}
       {visible.map(entry=><View key={entry.id} style={[styles.record,entry.kind==='water'?styles.water:entry.kind==='meal'?styles.meal:styles.sleep]}>
         <Text style={styles.heading}>{entry.kind==='water'?'Water · '+entry.ml+' mL':entry.kind==='meal'?careMealLabels[entry.meal]:'Sleep · '+careDuration((Date.parse(entry.endsAt)-Date.parse(entry.startsAt))/60000)}</Text>
         <Text style={styles.copy}>{entry.kind!=='sleep'?entry.time:formatProjectDate(entry.startDay)+' '+entry.startTime+' → '+formatProjectDate(entry.wakeDay)+' '+entry.wakeTime}</Text>
         <Text style={styles.hint}>{entry.zone}</Text>
         {removing?.id===entry.id?<><Text style={styles.error}>Remove only this record?</Text><View style={styles.row}>{action('Confirm remove care record',()=>void remove(removing),false,!editable,true)}{action('Keep care record',()=>{setRemoving(null);setError('');},false,log.saving)}</View></>:
          <View style={styles.row}>{action('Edit '+entry.kind+' record',()=>start(entry.kind,entry),false,!editable)}{action('Remove '+entry.kind+' record',()=>{setRemoving(entry);setError('');},false,!editable)}</View>}
       </View>)}
      </View><Text style={styles.lightCopy}>Only your entered records are counted. No meal or water goals, sleep judgement, calendar changes or phone alerts. Stored on this device; export or delete from Your data & privacy.</Text>
    </>:null}
  </ScrollView>
  {!!editor&&<View style={styles.footer} testID="care-review-actions">{!!error&&<Text accessibilityRole="alert" style={styles.footerError}>{error}</Text>}<View style={styles.footerRow}><View style={styles.cancel}>{action('Cancel care record',cancelEditor,false,log.saving)}</View><View style={styles.save}>{action('Save care record',()=>void save(),true,!editable)}</View></View></View>}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},footer:{padding:12,gap:8,borderTopWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.night},footerRow:{flexDirection:'row',gap:7},cancel:{flex:1},save:{flex:1.3},footerError:{color:'#ffe1c1',fontSize:13,lineHeight:18},leave:{margin:12,padding:12,gap:12,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},dangerAction:{backgroundColor:blue.paper,borderColor:blue.ember},dangerText:{...buttons.label,color:blue.ember},content:{padding:10,gap:10,paddingBottom:24},intro:{padding:10,gap:8,flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:semantic.care.border,borderRadius:12,backgroundColor:semantic.care.surface},
 introText:{flex:1,minWidth:0,gap:3},kicker:{color:blue.gold,fontSize:11,fontWeight:'800',letterSpacing:1},title:{color:semantic.care.ink,fontSize:24,fontWeight:'800'},introCopy:{color:semantic.care.ink,fontSize:13,lineHeight:19},lightCopy:{color:blue.cream,fontSize:13,lineHeight:19},
 calendarWarning:{padding:10,borderRadius:8,borderWidth:1,borderColor:semantic.pending.border,backgroundColor:semantic.pending.surface,gap:6},calendarWarningText:{color:semantic.pending.ink,fontSize:13,lineHeight:19,fontWeight:'700'},
 card:{backgroundColor:blue.paper,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,padding:11,gap:9},
 heading:{color:blue.ink,fontSize:17,fontWeight:'800'},label:{color:blue.ink,fontSize:12,fontWeight:'700'},copy:{color:blue.ink,fontSize:14,lineHeight:20},hint:{color:blue.ink,fontSize:12,lineHeight:17,opacity:.85},
 row:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'flex-end'},field:{minWidth:100,flex:1,gap:4},input:{minHeight:44,padding:8,borderRadius:6,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:'#fffaf0',color:blue.ink},
 dateHead:{gap:8},dateHeading:{textAlign:'center',fontSize:19},dateNav:{flexDirection:'row',gap:7},dateNavAction:{flex:1,minWidth:0},statRow:{flexDirection:'row',gap:7},mealSummary:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,padding:10,borderRadius:10,borderWidth:1},mealText:{flex:1,minWidth:0,gap:4},meal:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},mealInk:{color:semantic.pending.ink,fontWeight:'700'},mealAction:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.ink,borderBottomColor:semantic.pending.ink},mealEditor:{borderTopWidth:4,borderTopColor:semantic.pending.ink},mealChoices:{flexDirection:'row',flexWrap:'wrap',gap:7},mealChoice:{flexBasis:'45%',flexGrow:1,minHeight:48,justifyContent:'center',alignItems:'center',padding:7,borderWidth:1,borderRadius:7,borderColor:semantic.pending.border,backgroundColor:blue.paper},mealChoiceSelected:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.ink,borderWidth:2},dateTools:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},dateLink:{minHeight:44,paddingHorizontal:5,justifyContent:'center'},linkText:{color:semantic.paperLink,fontWeight:'800',fontSize:13,textDecorationLine:'underline'},metricHeader:{flexDirection:'row',alignItems:'center',gap:5},waterArt:{width:32,height:32,flexShrink:0},
 stat:{flex:1,minWidth:0,padding:10,borderRadius:11,borderWidth:1,borderColor:blue.paperBorder,gap:9,justifyContent:'space-between'},
 water:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},sleep:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},waterInk:{color:semantic.plan.ink,fontWeight:'700'},sleepInk:{color:semantic.care.ink,fontWeight:'700'},waterAction:{backgroundColor:'#c7dce9',borderColor:semantic.plan.ink,borderBottomColor:semantic.plan.ink},sleepAction:{backgroundColor:'#c4e2d2',borderColor:semantic.care.ink,borderBottomColor:semantic.care.ink},waterEditor:{borderTopWidth:4,borderTopColor:semantic.plan.ink},sleepEditor:{borderTopWidth:4,borderTopColor:semantic.care.ink},statIcon:{color:blue.ink,fontSize:12,fontWeight:'800',letterSpacing:1},statValue:{color:blue.ink,fontSize:21,fontWeight:'800'},
 primary:{...buttons.primary,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},
 disabled:{opacity:.5},amount:{minHeight:44,justifyContent:'center',borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,padding:8},amountActive:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderWidth:2,padding:7},amountText:{color:blue.ink,fontSize:13,fontWeight:'800'},
 preview:{padding:8,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderRadius:7,borderWidth:1,gap:4},
 historyBody:{gap:9},historyPager:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,padding:6,gap:5,flexDirection:'row',alignItems:'center'},historyPageButton:{minHeight:44,minWidth:65,paddingHorizontal:6,borderWidth:1,borderColor:semantic.plan.ink,borderRadius:7,backgroundColor:blue.paper,justifyContent:'center',alignItems:'center'},historyPageText:{flex:1,minWidth:0,textAlign:'center',color:semantic.plan.ink,fontSize:12,lineHeight:16,fontWeight:'800'},historyRangeRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5},rangeDate:{flexGrow:1},historyReturn:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:8,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8},historyHeader:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:11,padding:10,gap:6},rangeText:{color:semantic.plan.ink,fontWeight:'800',fontSize:15,lineHeight:20},historyNav:{flexDirection:'row',gap:7},historyNavButton:{flex:1,minHeight:44,borderWidth:1,borderColor:semantic.plan.ink,borderRadius:7,backgroundColor:blue.paper,justifyContent:'center',alignItems:'center'},historyNavText:{color:semantic.plan.ink,fontSize:13,fontWeight:'800'},latestButton:{minHeight:44,justifyContent:'center',alignSelf:'center',paddingHorizontal:5},
 weekMetric:{flex:1,minWidth:0,borderWidth:1,borderRadius:10,padding:9,gap:4},weekMetricValue:{fontSize:19,lineHeight:24,fontWeight:'800'},historyRows:{gap:6},historyRow:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderRadius:10,borderWidth:1,padding:9,gap:6,minHeight:44},historyRowTitle:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4},historyDate:{fontSize:14,fontWeight:'800',color:blue.ink,flex:1},historyArrow:{fontSize:22,fontWeight:'800',color:blue.violet},historyValues:{flexDirection:'row',gap:5},historyValue:{flex:1,minWidth:0,borderWidth:1,borderRadius:6,padding:6,gap:2},historyAmount:{fontSize:14,fontWeight:'800',lineHeight:19},unknown:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},unknownInk:{color:semantic.muted.ink,fontSize:13},
 notice:{color:semantic.done.ink,backgroundColor:semantic.done.surface,borderRadius:8,padding:9,fontSize:14,fontWeight:'700'},error:{color:blue.ember,fontSize:13,lineHeight:19,fontWeight:'700'},record:{borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,padding:9,gap:6},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
