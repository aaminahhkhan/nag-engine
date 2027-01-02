import {usePaletteStyles} from '../theme/PlayerPalette';
import AsyncStorage from '../lib/accountStorage';
import {useEffect,useMemo,useRef,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {dailyCarryoverTasks,dailyCardCue,formatProjectDate,dailyReviewSnapshot,dailyReviewProtectedSummary,dailyReviewHistory,validProjectDate,protectedLabels,careDuration,careSummary,inspectDailyReviewDocument,saveDailyReview,profileDayKey,type DailyReviewEntry,type DailyReviewRecoveryReview,type DailyReviewEnergy,type DailyReviewHistoryFilter,type DailyReviewStage,type HomeTaskItem,type ProjectCard,type ProtectedTime,type ProtectedKind} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import FocusedSectionTabs from './FocusedSectionTabs';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {useDailyCardCuePacing} from '../lib/useDailyCardCuePacing';
import {useDailyCareLog} from '../lib/useDailyCareLog';
import DailyReviewRecoveryPanel from './DailyReviewRecoveryPanel';

const energyTone={low:meaning.care,steady:meaning.plan,high:meaning.pending,unspecified:meaning.muted} as const;
const historySections=[{id:'all',label:'All'},{id:'morning',label:'Morning'},{id:'evening',label:'Evening'}] as const;

type Props={active:boolean;ownerId:string;mode:DailyReviewStage|'history';day:string;today:string;timeZone:string;now:Date;tasks:HomeTaskItem[];projects:ProjectCard[];historyProjects?:ProjectCard[];dataReady:boolean;prayerSummary?:string;protectedTimes?:ProtectedTime[];protectedReady?:boolean;examCueAllowed?:boolean;verifyCards?:(cards:ProjectCard[])=>Promise<boolean>;onReviewCard?:(id:string,overview?:boolean,stepId?:string)=>void;onTimeline?:()=>void;onCare?:()=>boolean;onCarryOver?:(task:HomeTaskItem)=>Promise<boolean>;onYesterday?:()=>boolean;onTomorrow?:()=>boolean;onClose:()=>void;onAgenda:()=>void;onCards:()=>void;onSaved:()=>void};
export default function DailyReviewPanel({active,ownerId,mode,day,today,timeZone,now,tasks,projects,historyProjects,dataReady,prayerSummary,protectedTimes=[],protectedReady=false,examCueAllowed=false,verifyCards,onReviewCard,onTimeline,onCare,onCarryOver,onYesterday,onTomorrow,onClose,onAgenda,onCards,onSaved}:Props){
  const art=usePaletteStyles(paletteBase_art);
  const styles=usePaletteStyles(paletteBase_styles);

  const key='@lifequest/day-reviews/v1/'+ownerId,backupKey='@lifequest/day-review-recovery/v1/'+ownerId;
  const [history,setHistory]=useState<DailyReviewEntry[]|null>(null);
  const [recovery,setRecovery]=useState<DailyReviewRecoveryReview|null>(null),[original,setOriginal]=useState<string|null>(null),[backupReady,setBackupReady]=useState<boolean|null>(null),[recoveryNotice,setRecoveryNotice]=useState('');
  const recoveryLive=useRef({ownerId,active,scope:'',recovery,original,backupReady});

  const [energy,setEnergy]=useState<DailyReviewEnergy>('unspecified');
  const [note,setNote]=useState('');
  const [focus,setFocus]=useState<string|null>(null);
  const [savedFocus,setSavedFocus]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const [saved,setSaved]=useState(false);
  const [personalOpen,setPersonalOpen]=useState(false);
  const [carryOpen,setCarryOpen]=useState(false),[carryCount,setCarryCount]=useState(4),[carryBusy,setCarryBusy]=useState(false),[carryNotice,setCarryNotice]=useState('');
  const carrySerial=useRef(0),carryLock=useRef(false);
  useEffect(()=>()=>{++carrySerial.current;carryLock.current=false;},[ownerId,day,mode,timeZone]);
  const [dayLinkNotice,setDayLinkNotice]=useState('');
  const [dirty,setDirty]=useState(false),[leave,setLeave]=useState(false);
  const [visibleCount,setVisibleCount]=useState(mode==='history'?8:5);
  const lock=useRef(false),savedBytes=useRef<string|null>(null),generation=useRef(0),loadedScope=useRef<string|null>(null);
  const [reload,setReload]=useState(0),[stale,setStale]=useState(false);
  const scope=key+'/'+day+'/'+mode+'/'+timeZone;
  recoveryLive.current={ownerId,active,scope,recovery,original,backupReady};
  useEffect(()=>{setRecoveryNotice('');},[scope]);
  const latest=useRef({scope,today,dataReady,evidence:''});
  const [historyFilter,setHistoryFilter]=useState<DailyReviewHistoryFilter>('all'),[historyDate,setHistoryDate]=useState('');
  const [replaceCalendar,setReplaceCalendar]=useState(false);
  const [deleteKey,setDeleteKey]=useState<string|null>(null);
  useEffect(()=>{
    const id=++generation.current;let active=true;loadedScope.current=null;
    setHistory(null);savedBytes.current=null;setRecovery(null);setOriginal(null);setBackupReady(null);setError('');setStale(false);setSaving(false);lock.current=false;
    setFocus(null);setSavedFocus(null);setDeleteKey(null);setSaved(false);setDirty(false);setLeave(false);
    setVisibleCount(mode==='history'?8:5);setPersonalOpen(false);setHistoryFilter('all');setHistoryDate('');setReplaceCalendar(false);setCarryOpen(false);setCarryCount(4);setCarryBusy(false);setCarryNotice('');setDayLinkNotice('');

    const still=()=>active&&id===generation.current;
    void AsyncStorage.getItem(backupKey).then(raw=>{if(still()){setOriginal(raw);setBackupReady(true);}}).catch(()=>{if(still())setBackupReady(false);});
    void AsyncStorage.getItem(key).then(raw=>{
      if(!still())return;
      const document=inspectDailyReviewDocument(raw);
      if(document.kind!=='valid'){if(document.kind==='recoverable')setRecovery(document.review);setError('The saved reviews could not be read. They were left untouched.');return;}
      const entries=document.entries,existing=entries.find(e=>e.day===day&&e.stage===mode);
      savedBytes.current=raw;loadedScope.current=scope;setHistory(entries);setEnergy(existing?.energy??'unspecified');setNote(existing?.note??'');setSavedFocus(existing?.focusTitle??null);
      setSaved(!!existing);
    }).catch(()=>{if(still())setError('The saved reviews could not be read. They were left untouched.');});
    return()=>{active=false;++generation.current;loadedScope.current=null;};
  },[key,backupKey,day,mode,timeZone,reload]);
  const snapshot=dailyReviewSnapshot(tasks,historyProjects??projects,day,now);
  const current=day===today&&dataReady&&profileDayKey(new Date(),timeZone)===day,opened=loadedScope.current===scope&&history!==null;
  const pacing=useDailyCardCuePacing(ownerId,day,timeZone,active&&mode!=='history');
  const canOfferCard=mode!=='history'&&current&&active&&examCueAllowed&&opened&&energy!=='low'&&pacing.allowed&&!!onReviewCard&&!!verifyCards;
  const candidate=useMemo(()=>canOfferCard?dailyCardCue(projects,day):null,[canOfferCard,projects,day]);
  // Bind the suggestion to the exact loaded card array, owner, day and zone.
  // Only a verified current snapshot earns an actionable line.
  const candidateIdentity=candidate?JSON.stringify([scope,candidate]):null;
  const [verifiedExam,setVerifiedExam]=useState<{identity:string;cards:ProjectCard[]}|null>(null);
  const [examNotice,setExamNotice]=useState(''),[examOpening,setExamOpening]=useState(false);
  const [otherCheckInOpen,setOtherCheckInOpen]=useState(false);
  useEffect(()=>{setOtherCheckInOpen(false);},[candidateIdentity]);
  const examLive=useRef({candidateIdentity,projects,active,current,examCueAllowed,scope});examLive.current={candidateIdentity,projects,active,current,examCueAllowed,scope};
  const examSerial=useRef(0),examLock=useRef(false);
  useEffect(()=>{
   const serial=++examSerial.current;let live=true;
   examLock.current=false;setExamOpening(false);setVerifiedExam(null);setExamNotice('');
   if(candidateIdentity&&verifyCards)void verifyCards(projects).then(ok=>{
    if(live&&ok&&serial===examSerial.current&&examLive.current.candidateIdentity===candidateIdentity&&examLive.current.projects===projects)
      setVerifiedExam({identity:candidateIdentity,cards:projects});
   }).catch(()=>{});
   return()=>{live=false;++examSerial.current;examLock.current=false;};
  },[candidateIdentity,projects,verifyCards]);
  const cue=candidate&&verifiedExam?.identity===candidateIdentity&&verifiedExam.cards===projects?candidate:null;
  const reviewCard=async(targetId?:string)=>{
   if(!cue||!onReviewCard||!verifyCards||examLock.current||saving)return;
   const primaryId=cue.type==='upcoming-exam'?cue.cue.id:cue.id;
   const chosen=targetId??primaryId;
   if(chosen!==primaryId&&(cue.type!=='card-check-in'||!cue.otherCheckIns.some(row=>row.id===chosen)))return;
   const start=examLive.current,serial=++examSerial.current;
   const still=()=>{const live=examLive.current;return serial===examSerial.current&&live.active&&live.current&&live.examCueAllowed&&live.scope===start.scope&&live.projects===start.projects&&live.candidateIdentity===start.candidateIdentity&&profileDayKey(new Date(),timeZone)===day;};
   examLock.current=true;setExamOpening(true);setExamNotice('');
   try{
    if(!still()||!await verifyCards(projects)||!still()){if(serial===examSerial.current){setVerifiedExam(null);setExamNotice('The saved card changed. Reopen the check-in to review it.');}return;}
    onReviewCard(chosen,cue.type==='card-check-in',cue.type==='roadmap-target'?cue.target.stepId:undefined);
   }catch{if(serial===examSerial.current){setVerifiedExam(null);setExamNotice('Could not confirm that saved card. Nothing changed.');}}
   finally{if(serial===examSerial.current){examLock.current=false;setExamOpening(false);}}
  };
  const carryRows=mode==='evening'&&current&&onCarryOver?dailyCarryoverTasks(tasks,day,now):[];
  const openCarry=async(task:HomeTaskItem)=>{
   if(carryLock.current||!current||!active||!onCarryOver||saving)return;
   carryLock.current=true;setCarryBusy(true);setCarryNotice('');const serial=++carrySerial.current;
   try{const ok=await onCarryOver(task);if(serial===carrySerial.current)setCarryNotice(ok?'':'That saved task or calendar changed. Refresh Agenda before choosing again. Nothing moved.');}
   finally{if(serial===carrySerial.current){carryLock.current=false;setCarryBusy(false);}}
  };
  const chosen=snapshot.focus.find(item=>item.id===focus);
  const activeFocus=chosen?.title??savedFocus;
  const savedEntry=mode==='history'?undefined:history?.find(entry=>entry.day===day&&entry.stage===mode);
  const calendarChanged=!!savedEntry&&savedEntry.timeZone!==timeZone;
  const savedCountsMatch=!!savedEntry&&(['done','pending','skipped','studyDoneMinutes','studyPendingMinutes'] as const).every(key=>savedEntry.counts[key]===snapshot.counts[key]);
  // The counts and exact selected focus displayed at the point of Save must
  // still match when the guarded storage commit runs, even after a refresh.
  const snapshotEvidence=JSON.stringify({counts:snapshot.counts,focus:chosen??null});
  latest.current={scope,today,dataReady,evidence:snapshotEvidence};
  const filteredHistory=history?dailyReviewHistory(history,historyFilter,historyDate.trim()):[];
  const invalidHistoryDate=!!historyDate.trim()&&!validProjectDate(historyDate.trim());
  const changeHistoryFilter=(value:DailyReviewHistoryFilter)=>{setHistoryFilter(value);setVisibleCount(8);setDeleteKey(null);};
  const time=(iso?:string|null)=>{
    if(!iso)return '';
    try{return new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(iso));}
    catch{return '';}
  };
  const write=async(next:DailyReviewEntry[],checkCalendar:boolean,expectedEvidence?:string)=>{
    const id=generation.current,expected=savedBytes.current,bytes=JSON.stringify(next);
    const isCurrent=()=>id===generation.current&&loadedScope.current===scope&&latest.current.scope===scope&&
      (!checkCalendar||(latest.current.today===day&&latest.current.dataReady&&profileDayKey(new Date(),timeZone)===day&&latest.current.evidence===expectedEvidence));
    const commit=()=>AsyncStorage.compareAndSetItem(key,expected,bytes,isCurrent);
    const saved=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?
      await navigator.locks.request('lifequest:'+key,commit):await commit();
    if(!isCurrent()){if(id===generation.current&&loadedScope.current===scope&&checkCalendar)setError('Your profile day or plan changed. Nothing was saved.');return false;}
    if(!saved){setStale(true);setError('Your saved check-ins changed. Reload before editing so nothing is overwritten.');return false;}
    savedBytes.current=bytes;setHistory(next);return true;
  };
  const save=async()=>{
    if(lock.current||stale||history===null||!opened||mode==='history'||!current||calendarChanged&&!replaceCalendar)return;
    if(focus&&!chosen){setError('That task changed. Choose another or leave the focus blank.');return;}
    const id=generation.current;
    lock.current=true;setSaving(true);setError('');
    try{
      const next=saveDailyReview(history,{day,stage:mode,energy,note:note.trim(),focusTitle:activeFocus,counts:snapshot.counts,updatedAt:new Date().toISOString(),timeZone},replaceCalendar);
      if(await write(next,true,snapshotEvidence)&&id===generation.current){setSaved(true);setDirty(false);setReplaceCalendar(false);onSaved();}
    }catch(e){if(id===generation.current)setError(e instanceof Error?e.message:'Could not save this review. Try again.');}
    finally{if(id===generation.current){lock.current=false;setSaving(false);}}
  };
  const remove=async(entry:DailyReviewEntry)=>{
    if(lock.current||stale||history===null||!opened)return;
    const id=generation.current;lock.current=true;setSaving(true);setError('');
    try{
      const next=history.filter(e=>e.day!==entry.day||e.stage!==entry.stage||e.updatedAt!==entry.updatedAt);
      if(next.length!==history.length)await write(next,false);
    }catch{if(id===generation.current)setError('Could not remove the saved review. Try again.');}
    finally{if(id===generation.current){lock.current=false;setSaving(false);}}
  };
  const reloadReviews=()=>{setRecoveryNotice('');setReload(n=>n+1);};
  const refreshOriginal=async(still:()=>boolean)=>{
    try{const bytes=await AsyncStorage.getItem(backupKey);if(still()){setOriginal(bytes);setBackupReady(true);}}catch{if(still())setBackupReady(false);}
  };
  const recoverReviews=async(review:DailyReviewRecoveryReview)=>{
    if(lock.current||!active||backupReady!==true||opened||recovery!==review)return;
    const id=generation.current,still=()=>{const live=recoveryLive.current;return id===generation.current&&live.active&&live.ownerId===ownerId&&live.scope===scope&&live.recovery===review;};
    if(!still())return;
    lock.current=true;setSaving(true);setRecoveryNotice('');
    try{
      const verified=inspectDailyReviewDocument(review.raw);
      if(verified.kind!=='recoverable'||JSON.stringify(verified.review.entries)!==JSON.stringify(review.entries)||JSON.stringify(verified.review.rejected)!==JSON.stringify(review.rejected))return;
      const commit=()=>AsyncStorage.preserveAndRecoverDayReviews(ownerId,review.raw,JSON.stringify(verified.review.entries),still);
      const result=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
      if(!still())return;
      if(result==='recovered'){setRecoveryNotice('Readable check-ins recovered. The exact original stays private on this device.');setReload(n=>n+1);return;}
      await refreshOriginal(still);
      if(still())setRecoveryNotice(result==='retained-copy-exists'?'A different original is already preserved. Export it first and explicitly review its removal before recovering again.':result==='unconfirmed'?'The replacement could not be verified. Reload to check the saved reviews; the original stays preserved.':'The saved reviews changed. No old review was applied. Reload before trying again.');
    }catch{if(still()){await refreshOriginal(still);if(still())setRecoveryNotice('Could not confirm recovery. Reload to inspect your saved reviews and original copy.');}}
    finally{if(id===generation.current){lock.current=false;setSaving(false);}}
  };
  const removeOriginal=async()=>{
    const expected=original;if(lock.current||!active||backupReady!==true||expected===null)return;
    const id=generation.current,still=()=>{const live=recoveryLive.current;return id===generation.current&&live.active&&live.ownerId===ownerId&&live.scope===scope&&live.original===expected;};
    if(!still())return;
    lock.current=true;setSaving(true);setRecoveryNotice('');
    try{
      const commit=()=>AsyncStorage.compareAndRemoveItem(backupKey,expected,still);
      const removed=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
      if(!still())return;
      if(removed){const remaining=await AsyncStorage.getItem(backupKey);if(!still())return;setOriginal(remaining);setRecoveryNotice(remaining===null?'Preserved check-in original removed. Active reviews are unchanged.':'Another original copy appeared. Reload before removing anything else.');}
      else setRecoveryNotice('The preserved original changed. Reload before reviewing removal.');
    }catch{if(still())setRecoveryNotice('Could not confirm original removal. Reload before trying again.');}
    finally{if(id===generation.current){lock.current=false;setSaving(false);}}
  };
  const button=(label:string,onPress:()=>void,primary=false,disabled=false,visibleLabel=label,secondary=false,largeTarget=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled||saving} onPress={onPress} style={[styles.button,primary?art.primary:secondary?styles.secondaryButton:art.tile,largeTarget&&styles.cueTarget,(disabled||saving)&&styles.disabled]}><Text style={secondary?styles.secondaryLabel:art.label}>{visibleLabel}</Text></Pressable>;
  const title=mode==='history'?'Your check-in history':mode==='morning'?'Morning check-in':'Evening wrap-up';
  const close=()=>{if(saving||lock.current)return;if(leave){setLeave(false);return;}if(dirty&&mode!=='history')setLeave(true);else onClose();};
  useEffect(()=>{if(Platform.OS==='web'||!active)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});return()=>sub.remove();},[active,dirty,saving,leave,mode,onClose]);
  return <View style={styles.panel} testID="daily-review">
    <BlueHourHeader title={title} back={{label:'Close check-in',visibleLabel:'Chat',onPress:close,disabled:saving||leave}}/>
    {leave?<View style={styles.leave} testID="daily-review-leave"><Text accessibilityRole="header" style={styles.title}>Leave this unfinished check-in?</Text><Text style={styles.note}>Your previously saved review stays unchanged.</Text>{button('Keep editing',()=>setLeave(false),true)}{button('Discard changes and close',()=>{setLeave(false);onClose();})}</View>:<>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={styles.note}>{mode==='history'?'Private snapshots saved on this device. They are not current Agenda records.':day+' · '+timeZone}</Text>
    {!opened&&!error&&<Text style={styles.note}>Opening your saved reviews…</Text>}
    {(mode==='history'||!opened)&&backupReady!==null&&<DailyReviewRecoveryPanel recovery={recovery} original={original!==null} backupReady={backupReady} unreadable={!opened&&!!error} saving={saving} notice={recoveryNotice} onRecover={review=>void recoverReviews(review)} onRemoveOriginal={()=>void removeOriginal()} onReload={reloadReviews}/>}
    {mode!=='history'&&opened&&!!recoveryNotice&&<Text accessibilityLiveRegion="polite" style={styles.note}>{recoveryNotice}</Text>}
    {mode==='history'&&opened&&history!==null&&<>
      {!history.length&&<Text style={styles.note}>No check-ins saved yet.</Text>}
      {!!history.length&&<View style={styles.historyFilter}>
        <Text style={styles.workTitle}>Find a saved check-in</Text>
        <FocusedSectionTabs label="Filter check-in history" sections={historySections} selected={historyFilter} onSelect={changeHistoryFilter} disabled={saving}/>
        <Text style={styles.workNote}>Date (optional, YYYY-MM-DD)</Text>
        <View style={styles.historyDateRow}><TextInput accessibilityLabel="Check-in history date" placeholder="All dates" placeholderTextColor={blue.secondary} value={historyDate} onChangeText={text=>{setHistoryDate(text);setDeleteKey(null);setVisibleCount(8);}} maxLength={10} editable={!saving} style={styles.historyDate}/>{!!historyDate&&button('Clear history date',()=>{setHistoryDate('');setDeleteKey(null);setVisibleCount(8);},false,false,'Clear',true)}</View>
        {invalidHistoryDate?<Text accessibilityLiveRegion="polite" style={styles.workNote}>Enter a valid date in YYYY-MM-DD format.</Text>:<Text accessibilityLiveRegion="polite" style={styles.workNote}>{filteredHistory.length} of {history.length} saved check-ins</Text>}
      </View>}
      {!!history.length&&!invalidHistoryDate&&!filteredHistory.length&&<Text style={styles.note}>No saved check-ins match this filter.</Text>}
      {filteredHistory.slice(0,visibleCount).map(entry=>{
        const id=entry.day+'/'+entry.stage,tone=entry.stage==='morning'?meaning.pending:meaning.plan;
        return <View key={id} style={styles.historyCard} testID="daily-review-history-entry">
          <View style={[styles.historyHeader,{backgroundColor:tone.surface,borderColor:tone.border}]}><Text style={[styles.historyTitle,{color:tone.ink}]}>{entry.day} · {entry.stage==='morning'?'Morning':'Evening'}</Text><Text style={[styles.historyMeta,{color:tone.ink}]}>{entry.timeZone?'Saved in '+entry.timeZone:'Original timezone not recorded'}</Text></View>
          <Text style={styles.workNote}>{entry.counts.done} done · {entry.counts.pending} left · {entry.counts.skipped} skipped</Text>
          <Text style={styles.workNote}>Study: {entry.counts.studyDoneMinutes} min logged · {entry.counts.studyPendingMinutes} min left</Text>
          {entry.energy!=='unspecified'&&<Text style={styles.workNote}>Energy: {entry.energy}</Text>}
          {!!entry.focusTitle&&<Text style={styles.workNote}>Focus: {entry.focusTitle}</Text>}
          {!!entry.note&&<View style={styles.historyNote}><Text style={styles.workNote}>{entry.note}</Text></View>}
          {deleteKey===id&&<Text style={styles.workNote}>Remove this saved snapshot? Your Agenda and study records stay unchanged.</Text>}
          <View style={styles.historyActions}>{button(deleteKey===id?'Confirm remove review':'Remove '+entry.stage+' review for '+entry.day,()=>{
            if(deleteKey===id){void remove(entry);setDeleteKey(null);}else setDeleteKey(id);
          },false,stale,deleteKey===id?'Confirm remove':'Remove review',true)}
          {deleteKey===id&&button('Keep review',()=>setDeleteKey(null),true)}</View>
        </View>;
      })}
      {filteredHistory.length>visibleCount&&button('Show 8 more reviews',()=>setVisibleCount(value=>value+8))}
      {visibleCount>8&&button('Show recent reviews',()=>setVisibleCount(8))}
    </>}
    {mode!=='history'&&opened&&history!==null&&<>
      {!current?<Text style={styles.note}>{(profileDayKey(new Date(),timeZone)!==day)?'Your profile day changed. Close this review and open the new day.':'Your plan is still loading. Nothing can be saved until it is ready.'}</Text>:<>
        {calendarChanged&&<View style={styles.historyFilter} testID="checkin-calendar-replacement">
          <Text style={styles.workTitle}>Review saved calendar</Text>
          <Text style={styles.workNote}>{savedEntry?.timeZone?'This '+savedEntry.stage+' snapshot was saved in '+savedEntry.timeZone+'.':'The original timezone of this saved snapshot was not recorded.'} Your current calendar uses {timeZone}. Saving again replaces only this private snapshot.</Text>
          <Pressable accessibilityRole="checkbox" accessibilityLabel="Replace snapshot using current calendar" accessibilityState={{checked:replaceCalendar,disabled:saving}} aria-checked={replaceCalendar} disabled={saving} onPress={()=>{setReplaceCalendar(value=>!value);setDirty(true);}} style={[styles.button,styles.secondaryButton]}><Text style={styles.secondaryLabel}>{replaceCalendar?'✓ ':'□ '}Replace snapshot using current calendar</Text></Pressable>
        </View>}
        <View style={styles.workCard}>
          <Text style={styles.workKicker}>YOUR DAY</Text>
          <Text style={styles.workTitle}>{mode==='morning'?'What’s on your plate':'What you actually did'}</Text>
          <View style={styles.stats}>
            {([{label:'Done',count:snapshot.counts.done,tone:'done'},{label:'Left',count:snapshot.counts.pending,tone:'pending'},{label:'Skipped',count:snapshot.counts.skipped,tone:'muted'}] as const).map(({label,count,tone})=><View key={label} style={[styles.stat,{backgroundColor:meaning[tone].surface,borderColor:meaning[tone].border}]}><Text style={[styles.number,{color:meaning[tone].ink}]}>{count}</Text><Text style={[styles.statLabel,{color:meaning[tone].ink}]}>{label}</Text></View>)}
          </View>
          <Text style={styles.workNote}>Study: {snapshot.counts.studyDoneMinutes} min logged today · {snapshot.counts.studyPendingMinutes} min left today</Text>
          {snapshot.deadline&&(!cue||cue.type==='card-check-in'||cue.type==='roadmap-target'||(cue.type==='upcoming-exam'?cue.cue.title!==snapshot.deadline.title||cue.cue.day!==snapshot.deadline.day:cue.title!==snapshot.deadline.title||cue.day!==snapshot.deadline.day))&&<Text style={styles.workNote}>Next deadline: {snapshot.deadline.title} · {snapshot.deadline.day}</Text>}
          {!!(examNotice||pacing.notice)&&<Text accessibilityLiveRegion="polite" style={styles.workNote}>{examNotice||pacing.notice}</Text>}
          <Text style={styles.workNote}>{mode==='morning'?'Pick one priority only if you have time.':'Anything unfinished can stay unfinished. Rest is allowed.'}</Text>
        </View>
        <View style={styles.reflection} testID="daily-review-reflection">
          <Text style={styles.reflectionKicker}>YOUR MOMENT</Text>
          <Text accessibilityRole="header" style={styles.reflectionTitle}>{mode==='morning'?'How are you starting today?':'How are you feeling now?'}</Text>
        <Text style={styles.reflectionLabel}>Energy right now</Text>
        <View style={styles.actions} accessibilityRole="radiogroup" accessibilityLabel="Energy right now">{(['low','steady','high','unspecified'] as const).map(value=>{const tone=energyTone[value],checked=energy===value;return <Pressable key={value} accessibilityRole="radio" accessibilityLabel={'Energy '+value}
          accessibilityState={{checked,disabled:saving}} aria-checked={checked} disabled={saving} style={[styles.button,styles.secondaryButton,styles.energyChoice,checked&&{backgroundColor:tone.surface,borderColor:tone.ink,borderBottomColor:tone.ink}]}
          onPress={()=>{setEnergy(value);setSaved(false);setDirty(true);}}><Text style={[styles.secondaryLabel,checked&&{color:tone.ink}]}>{checked?'✓ ':''}{value==='low'?'Low':value==='steady'?'Steady':value==='high'?'High':'Skip'}</Text></Pressable>;})}</View>
        <TextInput accessibilityLabel="Private check-in note" placeholder="Anything you want to remember (optional)" placeholderTextColor={blue.secondary}
          style={styles.reflectionInput} value={note} maxLength={280} multiline editable={!saving} onChangeText={value=>{setNote(value);setSaved(false);setDirty(true);}}/>
        <Text style={styles.reflectionCopy}>Your note stays on this device. The saved check-in does not change tasks, study, alerts or rewards.</Text>
        </View>
        <View style={styles.historyFilter} testID="daily-review-focus">
        <Text style={styles.workTitle}>{mode==='morning'?'One thing to focus on':'One thing to revisit later'}</Text>
        {snapshot.focus.length===0&&<Text style={styles.workNote}>No pending tasks or study blocks today.</Text>}
        <View style={styles.focusChoices} accessibilityRole="radiogroup" accessibilityLabel={mode==='morning'?'Focus choice':'Revisit choice'}>{snapshot.focus.slice(0,visibleCount).map(item=><Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={'Focus '+item.title}
          accessibilityState={{checked:focus===item.id,disabled:saving}} aria-checked={focus===item.id} disabled={saving} onPress={()=>{setFocus(item.id);setSavedFocus(null);setSaved(false);setDirty(true);}} style={[styles.button,styles.secondaryButton,styles.focusChoice,focus===item.id&&{borderColor:meaning.plan.ink,borderBottomColor:meaning.plan.ink}]}>
          <Text style={[styles.secondaryLabel,styles.focusLabel]}>{focus===item.id?'✓ ':''}{item.kind==='study'?'Study · ':''}{item.title}{item.minutes?' · '+item.minutes+' min':''}{time(item.scheduledAt)?' · '+time(item.scheduledAt):''}</Text>
        </Pressable>)}</View>
        {snapshot.focus.length>visibleCount&&button('Show 5 more pending items',()=>setVisibleCount(value=>value+5))}
        {visibleCount>5&&button('Show fewer items',()=>setVisibleCount(5))}
        {!!savedFocus&&!focus&&<Text style={styles.workNote}>Previously saved focus: {savedFocus} (snapshot)</Text>}
        {button('Leave focus open',()=>{setFocus(null);setSavedFocus(null);setSaved(false);setDirty(true);},false,false,'Leave focus open',true)}
        </View>
        <View style={styles.nextHeader}>
          <Text style={styles.title}>{mode==='morning'?'A little planning, if useful':'Optional next steps'}</Text>
          <Text style={styles.note}>You can save the check-in without doing any of these.</Text>
        </View>
          {cue?.type==='upcoming-exam'?<View style={styles.examCue} testID="daily-exam-cue">
            <Text style={styles.examKicker}>X NOTICED</Text>
            <Text style={styles.examTitle}>{cue.cue.title} is {cue.cue.days===1?'tomorrow':'in '+cue.cue.days+' days'}.</Text>
            <Text style={styles.workNote}>{formatProjectDate(cue.cue.day)} · {cue.cue.beforeExam?cue.cue.beforeExam+' unchecked study block'+(cue.cue.beforeExam===1?'':'s')+' saved before the exam.':'No upcoming study blocks are saved before the exam.'} Take a look only if you want to. Nothing new is scheduled.</Text>
            <View style={styles.actions}>
              {button('Review saved exam plan',()=>void reviewCard(),false,examOpening,'Review exam plan',true,true)}
              <Pressable accessibilityRole="button" accessibilityLabel="Skip card check-in today" disabled={examOpening||saving} onPress={()=>void pacing.dismiss()} style={[styles.disclosure,styles.cueTarget,(examOpening||saving)&&styles.disabled]}><Text style={styles.paperLink}>Not today</Text></Pressable>
            </View>
          </View>:cue?.type==='roadmap-target'?<View style={styles.cardCue} testID="daily-roadmap-cue">
            <Text style={styles.cardCueKicker}>YOUR ROADMAP · TODAY</Text>
            <Text style={styles.cardCueTitle}>{cue.target.stepTitle}</Text>
            <Text style={styles.workNote}>{cue.title} · {formatProjectDate(cue.day)}</Text>
            <Text style={styles.workNote}>{cue.target.waiting?'Waiting for prerequisites. No need to skip ahead.':'Ready to review, if you have time.'}{cue.target.minutes!==null?' · '+cue.target.minutes+' min estimate.':''}</Text>
            <Text style={styles.workNote}>Personal target, not booked time. Nothing new is scheduled.{cue.otherTargets?' '+cue.otherTargets+' other target'+(cue.otherTargets===1?'':'s')+' today in Cards.':''}</Text>
            <View style={styles.actions}>
              {button('Review saved roadmap target',()=>void reviewCard(),false,examOpening,'Open step',true,true)}
              <Pressable accessibilityRole="button" accessibilityLabel="Skip card check-in today" disabled={examOpening||saving} onPress={()=>void pacing.dismiss()} style={[styles.disclosure,styles.cueTarget,(examOpening||saving)&&styles.disabled]}><Text style={styles.paperLink}>Not today</Text></Pressable>
            </View>
          </View>:(cue?.type==='card-date'||cue?.type==='card-check-in')?<View style={styles.cardCue} testID="daily-card-cue">
            <Text style={styles.cardCueKicker}>{cue.type==='card-check-in'?'YOUR CHOSEN CHECK-IN':'X NOTICED'} · {cue.kind==='exam'?'EXAM':'PROJECT'}</Text>
            <Text style={styles.cardCueTitle}>{cue.type==='card-check-in'?'How is '+cue.title+' going?':cue.days<0?'How did '+cue.title+' go?':cue.title+(cue.days===0?' has a saved date today.':cue.days===1?' is due tomorrow.':' is due in '+cue.days+' days.')}</Text>
            <Text style={styles.workNote}>{formatProjectDate(cue.day)}{cue.type==='card-check-in'?' · You chose to check in today. No deadline or completed work is assumed.':cue.days<0?' · The saved date has passed. I don’t know whether you finished.':' · That’s the date you saved. Want to take a look?'}</Text>
            {!!cue.nextStep&&<Text style={styles.workNote}>Your saved next step: {cue.nextStep}</Text>}
            <View style={styles.actions}>
              {button('Review this saved card',()=>void reviewCard(),false,examOpening,'Open card',true,true)}
              <Pressable accessibilityRole="button" accessibilityLabel="Skip card check-in today" disabled={examOpening||saving} onPress={()=>void pacing.dismiss()} style={[styles.disclosure,styles.cueTarget,(examOpening||saving)&&styles.disabled]}><Text style={styles.paperLink}>Not today</Text></Pressable>
            </View>
            {cue.type==='card-check-in'&&cue.otherCheckIns.length>0&&<>
              <Pressable accessibilityRole="button" accessibilityLabel="Other chosen check-ins" accessibilityState={{expanded:otherCheckInOpen,disabled:examOpening||saving}} aria-expanded={otherCheckInOpen} disabled={examOpening||saving} onPress={()=>setOtherCheckInOpen(v=>!v)} style={[styles.disclosure,(examOpening||saving)&&styles.disabled]}>
                <Text style={styles.paperLink}>{otherCheckInOpen?'Hide':'Show'} {cue.otherCheckIns.length} other chosen {cue.otherCheckIns.length===1?'check-in':'check-ins'}</Text>
              </Pressable>
              {otherCheckInOpen&&cue.otherCheckIns.map(row=><View key={row.id} style={styles.historyFilter}>
                <Text style={styles.workTitle}>{row.title} · {row.kind==='exam'?'Exam':'Project'}</Text>
                {!!row.nextStep&&<Text style={styles.workNote}>Next: {row.nextStep}</Text>}
                {button('Review check-in: '+row.title+' ('+row.kind+')',()=>void reviewCard(row.id),false,examOpening,'Open card',true,true)}
              </View>)}
              <Text style={styles.workNote}>Not today hides all card check-in prompts for today on this device.</Text>
            </>}
          </View>:null}
        {mode==='morning'&&onYesterday&&<View style={styles.historyFilter} testID="morning-yesterday">
          <Text style={styles.workTitle}>Yesterday, if it helps</Text>
          <Text style={styles.workNote}>Look back at saved tasks and study. You can leave unfinished work where it is. Your check-in draft stays here.</Text>
          {button('Review yesterday in Day history',()=>{if(!active||!current||!onYesterday())setDayLinkNotice('Your saved calendar is unavailable or changed. Reopen the check-in before looking back.');else setDayLinkNotice('');},false,!active,'Review yesterday',true)}
          {!!dayLinkNotice&&<Text accessibilityLiveRegion="polite" style={styles.workNote}>{dayLinkNotice}</Text>}
        </View>}
        {mode==='evening'&&current&&(onCarryOver||onTomorrow)&&<View style={styles.historyFilter} testID="evening-carryover">
          {onTomorrow&&<>
            <Text style={styles.workTitle}>Tomorrow, at your pace</Text>
            <Text style={styles.workNote}>See what is already saved for tomorrow before choosing any extra work. Empty space is not assumed to be free time.</Text>
            {button('Open tomorrow’s saved Agenda',()=>{if(carryLock.current||!active||!current||!onTomorrow())setDayLinkNotice('Your calendar changed or is unavailable. Reopen the check-in before planning ahead.');else setDayLinkNotice('');},false,carryBusy||!active,'Review tomorrow’s plan',true)}
            {!!dayLinkNotice&&<Text accessibilityLiveRegion="polite" style={styles.workNote}>{dayLinkNotice}</Text>}
          </>}
          {onCarryOver&&<>
          <Pressable accessibilityRole="button" accessibilityLabel={carryOpen?'Hide unfinished tasks':'Review unfinished tasks'} accessibilityState={{expanded:carryOpen}} aria-expanded={carryOpen} onPress={()=>setCarryOpen(value=>!value)} style={styles.disclosure}>
            <Text style={styles.paperLink}>{carryOpen?'Unfinished tasks ↑':'Unfinished tasks · '+carryRows.length+' to review ↓'}</Text>
          </Pressable>
          {carryOpen&&<>
            <Text style={styles.workNote}>Optional: review one unfinished one-off for tomorrow, with no time reserved yet. Routines, completed work and earlier days stay unchanged. You can leave everything as it is.</Text>
            {!carryRows.length&&<Text style={styles.workNote}>No unfinished one-offs to move today.</Text>}
            {carryRows.slice(0,carryCount).map((row,index)=><View key={row.id} style={[styles.workCard,{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border}]}>
              <Text style={[styles.workTitle,{color:meaning.pending.ink}]}>{row.title}{carryRows.filter(item=>item.title===row.title).length>1?' · item '+(index+1):''}</Text><Text style={styles.workNote}>{row.schedule_time?row.schedule_time.slice(0,5):'Any time'} · {row.duration_min?row.duration_min+' min':'No duration saved'}{row.important?' · Important':''}</Text>
              {button('Review tomorrow: '+row.title+' · '+(row.schedule_time?.slice(0,5)??'Any time')+' · item '+(index+1),()=>void openCarry(row),false,carryBusy,'Review for tomorrow',true)}
            </View>)}
            {carryRows.length>carryCount&&button('Show more unfinished tasks',()=>setCarryCount(n=>n+4),false,carryBusy)}
          </>}
          </>}
        </View>}
        {!!carryNotice&&<Text accessibilityLiveRegion="polite" style={styles.note}>{carryNotice}</Text>}
        <Pressable accessibilityRole="button" accessibilityLabel={personalOpen?'Hide personal day':'Show personal day'}
          accessibilityState={{expanded:personalOpen}} aria-expanded={personalOpen} style={styles.disclosure}
          onPress={()=>setPersonalOpen(value=>!value)}>
          <Text style={styles.disclosureLabel}>{personalOpen?'Hide personal day ↑':'Show personal day ↓'}</Text>
        </Pressable>
        {personalOpen&&active&&<PersonalDayContext key={ownerId+'/'+day+'/'+timeZone} ownerId={ownerId} day={day} zone={timeZone}
          prayerSummary={prayerSummary} protectedTimes={protectedTimes} protectedReady={protectedReady} onTimeline={onTimeline} onCare={onCare}/>}
        <View style={styles.actions}>{button('Open Agenda',onAgenda,false,false,'Open Agenda',true)}{button('Open study cards',onCards,false,false,'Open study cards',true)}</View>
      </>}
    </>}
    {mode==='history'&&!!error&&(opened||backupReady===null)&&<Text style={styles.note} accessibilityLiveRegion="polite">{error}</Text>}
    {mode==='history'&&stale&&button('Reload saved check-ins',reloadReviews)}
    </ScrollView>
    {mode!=='history'&&<View style={styles.footer} testID="daily-review-actions">
      {!!error&&(opened||backupReady===null)&&<Text accessibilityRole="alert" style={styles.note}>{error}</Text>}
      {stale&&button('Reload saved check-ins',reloadReviews)}
      {saved&&!dirty&&<Text accessibilityLiveRegion="polite" style={styles.note}>{calendarChanged?'Earlier saved snapshot remains unchanged.':savedCountsMatch?'Check-in saved on this device.':'Saved check-in is unchanged. Your current counts have changed; updating is optional.'}</Text>}
      {current&&opened&&history!==null&&button(saving?'Saving…':history.some(entry=>entry.day===day&&entry.stage===mode)?'Update private check-in':'Save private check-in',()=>void save(),true,stale||calendarChanged&&!replaceCalendar)}
    </View>}
    </>}
  </View>;
}
// Mount the private log only after deliberate disclosure. Returning from the
// log remounts this reader; the unsaved review itself stays open in Chat.
const personalKinds:ProtectedKind[]=['prayer','meal','hydration','class','work','travel','rest','sleep','appointment','exam'];
function PersonalDayContext({ownerId,day,zone,prayerSummary,protectedTimes,protectedReady,onTimeline,onCare}:{
  ownerId:string;day:string;zone:string;prayerSummary?:string;protectedTimes:ProtectedTime[];protectedReady:boolean;onTimeline?:()=>void;onCare?:()=>boolean;
}){
  const styles=usePaletteStyles(paletteBase_styles);
  const log=useDailyCareLog(ownerId);
  const care=careSummary(log.entries,day);
  const planned=protectedReady?dailyReviewProtectedSummary(protectedTimes,day,zone):null;
  const [notice,setNotice]=useState('');
  const detail=planned?personalKinds.flatMap(kind=>planned.counts[kind]?[planned.counts[kind]+' '+protectedLabels[kind].toLowerCase()]:[]).join(' · '):'';
  return <View style={styles.personal} testID="personal-day-context">
    <Text style={styles.workKicker}>LIFE BEYOND TASKS</Text>
    <Text style={styles.workTitle}>Your day beyond tasks</Text>
    <Text style={styles.workNote}>Optional live context. These details are not copied into your saved check-in or chat.</Text>
    <View style={[styles.personalRow,styles.prayerRow]}><Text style={styles.prayerLabel}>Prayer</Text><Text style={styles.workNote}>{prayerSummary??'Prayer status not verified'}</Text></View>
    <View style={[styles.personalRow,styles.planRow]}><Text style={styles.planLabel}>Protected time</Text>
      <Text style={styles.workNote}>{planned?planned.total+' '+(planned.total===1?'window':'windows')+' planned today':'Protected windows not verified'}</Text>
      {!!detail&&<Text style={styles.workNote}>{detail}</Text>}
      <Text style={styles.workNote}>Plans, not completion marks.</Text>
      {onTimeline&&<Pressable accessibilityRole="button" onPress={onTimeline} style={styles.disclosure}><Text style={styles.paperLink}>Open today’s Timeline</Text></Pressable>}
    </View>
    <View style={[styles.personalRow,styles.careRow]}><Text style={styles.careLabel}>Water &amp; sleep</Text>
      {log.error?<><Text style={styles.workNote}>{log.error}</Text><Pressable accessibilityRole="button" style={styles.disclosure} onPress={log.retry}><Text style={styles.paperLink}>Reload private care details</Text></Pressable></>:
      !log.ready?<Text style={styles.workNote}>Checking private care log…</Text>:<>
        <Text style={styles.workNote}>{care.waterCount?care.waterMl+' mL logged':'No water logged'}</Text>
        <Text style={styles.workNote}>{care.sleepCount?careDuration(care.sleepMinutes)+' sleep logged':'No sleep logged'}</Text>
        <Text style={styles.workNote}>{care.mealCount?care.mealCount+' '+(care.mealCount===1?'meal':'meals')+' recorded':'No meal records'}</Text>
      </>}
      {onCare&&<Pressable accessibilityRole="button" style={styles.disclosure} onPress={()=>{if(!onCare())setNotice('The care log could not open. Your check-in is unchanged.');}}><Text style={styles.paperLink}>Open water &amp; sleep log</Text></Pressable>}
      {!!notice&&<Text accessibilityRole="alert" style={styles.workNote}>{notice}</Text>}
    </View>
  </View>;
}
const styles=StyleSheet.create({
 panel:{flex:1,minHeight:0,backgroundColor:blue.night},scroll:{flex:1,minHeight:0},content:{padding:12,gap:10,paddingBottom:18},footer:{padding:12,gap:6,borderTopWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.night},leave:{margin:12,padding:12,gap:9,borderColor:blue.tileBorder,borderWidth:1,borderRadius:8,backgroundColor:blue.tile},disabled:{opacity:.5},
 disclosure:{minHeight:44,justifyContent:'center',alignItems:'flex-start',paddingHorizontal:8},disclosureLabel:{color:meaning.secondaryLink,fontSize:14,fontWeight:'700'},paperLink:{color:meaning.paperLink,fontSize:14,fontWeight:'800'},personal:{padding:12,gap:8,borderRadius:12,borderWidth:1,borderBottomWidth:3,borderColor:blue.paperBorder,backgroundColor:blue.paper},
 personalRow:{padding:10,gap:4,borderRadius:8,borderWidth:1},prayerRow:{backgroundColor:meaning.prayer.surface,borderColor:meaning.prayer.border},planRow:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border},careRow:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border},prayerLabel:{color:meaning.prayer.ink,fontSize:15,fontWeight:'800'},planLabel:{color:meaning.plan.ink,fontSize:15,fontWeight:'800'},careLabel:{color:meaning.care.ink,fontSize:15,fontWeight:'800'},
 workCard:{padding:12,gap:8,borderRadius:12,borderWidth:1,borderBottomWidth:3,borderColor:blue.paperBorder,backgroundColor:blue.paper},examCue:{gap:6,padding:10,borderRadius:10,backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border,borderWidth:1},examKicker:{fontSize:10,fontWeight:"800",color:meaning.pending.ink},examTitle:{fontSize:15,fontWeight:"800",lineHeight:21,color:meaning.pending.ink},cardCue:{gap:6,padding:10,borderRadius:10,backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,borderWidth:1},cardCueKicker:{fontSize:10,fontWeight:"800",color:meaning.plan.ink},cardCueTitle:{fontSize:15,fontWeight:"800",lineHeight:21,color:meaning.plan.ink},
  workKicker:{color:blue.secondary,fontSize:10,fontWeight:'800',letterSpacing:1.2},workTitle:{color:blue.ink,fontSize:18,fontWeight:'800'},workNote:{color:blue.ink,fontSize:13,lineHeight:19},statLabel:{fontSize:12,fontWeight:'700'},
 heading:{color:blue.cream,fontWeight:'800',fontSize:18},title:{color:blue.gold,fontSize:15,fontWeight:'700'},note:{color:blue.cream,fontSize:13,lineHeight:19},
 historyFilter:{padding:10,gap:6,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},
 historyDateRow:{flexDirection:'row',alignItems:'center',gap:6},historyDate:{flex:1,minWidth:0,minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,paddingHorizontal:9,backgroundColor:'#fffaf0',color:blue.ink,fontSize:14},
 historyCard:{padding:10,gap:7,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},historyHeader:{padding:8,gap:3,borderRadius:7,borderWidth:1},historyTitle:{fontSize:15,fontWeight:'800'},historyMeta:{fontSize:12,lineHeight:17},historyNote:{backgroundColor:meaning.muted.surface,borderRadius:6,padding:7},historyActions:{flexDirection:'row',flexWrap:'wrap',gap:7},secondaryButton:{...art.tile,backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,borderBottomColor:meaning.plan.ink},secondaryLabel:{color:meaning.plan.ink,fontWeight:'800',fontSize:13,textAlign:'center'},
 cueTarget:{minHeight:48,minWidth:48},actions:{flexDirection:'row',flexWrap:'wrap',gap:6},stats:{flexDirection:'row',gap:4},
 stat:{flex:1,alignItems:'center',paddingVertical:8,borderWidth:1,borderRadius:8},
 number:{color:blue.gold,fontWeight:'800',fontSize:23},
 button:{minHeight:44,justifyContent:'center',alignItems:'center',padding:8},
 reflection:{padding:11,gap:7,borderRadius:12,borderWidth:1,borderBottomWidth:3,borderColor:meaning.care.border,backgroundColor:meaning.care.surface},
 reflectionKicker:{fontSize:10,fontWeight:'800',letterSpacing:1.2,color:meaning.care.ink},reflectionTitle:{fontSize:18,fontWeight:'800',color:meaning.care.ink},reflectionLabel:{fontSize:13,fontWeight:'700',color:meaning.care.ink},reflectionCopy:{fontSize:12,lineHeight:17,color:meaning.care.ink},
 reflectionInput:{minHeight:80,textAlignVertical:'top',color:blue.ink,borderWidth:1,borderColor:meaning.care.border,padding:8,borderRadius:7,backgroundColor:blue.paper},
 nextHeader:{gap:3,paddingHorizontal:2},
 focusChoices:{gap:6},focusChoice:{alignItems:'flex-start'},focusLabel:{textAlign:'left'},energyChoice:{flex:1,minWidth:54,paddingHorizontal:4},
});

const paletteBase_art=art;
const paletteBase_styles=styles;
