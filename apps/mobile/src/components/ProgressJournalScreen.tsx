import QuestArtBadge from './QuestArtBadge';
import type {HomeQuestGlyphId} from './HomeQuestGlyph';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState,type ReactNode,type ComponentRef} from 'react';
import {ActivityIndicator,Platform,Pressable,ScrollView,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {formatProjectDate,parseProgressHistory,progressHistoryDays,progressRangeDays,progressSourceWindow,historyDays,journalRanges,summarizeProgress,localProgressHistory,readDailyReviews,dailyReviewHistory,type DailyReviewEntry,type ProgressHistory,type ProgressRange,type ProjectCard} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import AsyncStorage from '../lib/accountStorage';
import {supabase} from '../lib/supabase';
import BlueHourHeader from './BlueHourHeader';
import WalletHistoryPanel from './WalletHistoryPanel';
import ProgressCalendar from './ProgressCalendar';
import StreakGracePanel from './StreakGracePanel';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

const rangeLabels:Record<ProgressRange,string>={week:'This week',7:'7 days',14:'14 days',30:'30 days'};
type JournalView='overview'|'days'|'coins'|'trust';
type JournalOverview='overview'|'days';
const sections:readonly {id:Exclude<JournalView,'trust'>;label:string}[]=[{id:'overview',label:'Overview'},{id:'days',label:'Day by day'},{id:'coins',label:'Coin history'}];
export default function ProgressJournalScreen({owner,today,zone,profileReady,userState,cards,studyReady,onHome,onCards,onRecovery,onCheckinHistory,onPrayerHistory,initialDay,initialWindow,initialView,backLabel='Home'}:{
 owner:string;today:string;zone:string;profileReady:boolean;userState:UserStateData|null;cards:readonly ProjectCard[];studyReady:boolean;
 onHome:()=>void;onCards:()=>void;onCheckinHistory?:()=>void;onPrayerHistory?:()=>void;onRecovery:(day?:string,window?:ProgressRange,view?:'overview'|'days')=>void;initialDay?:string;initialWindow?:ProgressRange;initialView?:JournalView;backLabel?:string;
}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [navigation,setNavigation]=useState<{owner:string;section:JournalView;returnSection:JournalOverview}>({owner,section:initialView??(initialDay?'days':'overview'),returnSection:initialView==='coins'||initialView==='trust'?'overview':initialView??(initialDay?'days':'overview')});
 const section=navigation.owner===owner?navigation.section:'overview';
 const [trustOpenedScope,setTrustOpenedScope]=useState<{owner:string;day:string;zone:string}|null>(initialView==='trust'?{owner,day:today,zone}:null);
 const trustScopeCurrent=trustOpenedScope?.owner===owner&&trustOpenedScope.day===today&&trustOpenedScope.zone===zone;
 const returnSection=navigation.owner===owner?navigation.returnSection:'overview';
 // A different signed-in account must never inherit the previous account's
 // explicit Coin-history opening, even if this screen did not unmount.
 const [recordedFilter,setRecordedFilter]=useState<{owner:string;only:boolean}>({owner,only:false});
 const onlyRecorded=recordedFilter.owner===owner&&recordedFilter.only;
 const [openedReview,setOpenedReview]=useState<{owner:string;zone:string;anchor:string;window:ProgressRange;day:string}|null>(null);
 useEffect(()=>{setOpenedReview(null);},[owner,zone,today,profileReady]);
 const selectSection=(next:JournalView)=>{setOpenedReview(null);if(next==='trust')setTrustOpenedScope({owner,day:today,zone});setNavigation({owner,section:next,returnSection:(next==='coins'||next==='trust')&&(section==='overview'||section==='days')?section:returnSection});};
 const trustEntryRef=useRef<ComponentRef<typeof Pressable>>(null);
 const closeTrust=()=>{if(initialView==='trust'){onHome();return;}selectSection(returnSection);if(Platform.OS==='web')requestAnimationFrame(()=>{(trustEntryRef.current as unknown as {focus?:(options:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:true});});};
 const trustFocused=section==='trust';
 const tabs=useRef<Partial<Record<JournalView,ComponentRef<typeof Pressable>|null>>>({});
 const daysScroll=useRef<ComponentRef<typeof ScrollView>>(null);
 type TabKeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const tabKeys=(event:TabKeyEvent)=>{if(!('key' in event))return;const at=sections.findIndex(v=>v.id===section),key=event.key;const next=key==='ArrowRight'?(at+1)%sections.length:key==='ArrowLeft'?(at+sections.length-1)%sections.length:key==='Home'?0:key==='End'?sections.length-1:-1;if(next<0)return;event.preventDefault();event.stopPropagation();const id=sections[next].id;selectSection(id);requestAnimationFrame(()=>{(tabs.current[id] as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});});};
 const [range,setRange]=useState<{owner:string;days:ProgressRange}>({owner,days:initialWindow??(initialDay&&!progressHistoryDays(today,7).includes(initialDay)?30:7)});
 const selectedRange=range.owner===owner?range.days:7;
 const windowDays=progressSourceWindow(selectedRange);
 const [calendarSeed,setCalendarSeed]=useState(initialView==='overview'&&initialDay?{owner,today,zone,day:initialDay}:undefined);
 const setWindowDays=(days:ProgressRange)=>{if(days===selectedRange)return;setOpenedReview(null);setCalendarSeed(undefined);setRange({owner,days});};
 const [reload,setReload]=useState(0),
  [snapshot,setSnapshot]=useState<ProgressHistory|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),
  [localReviews,setLocalReviews]=useState<{owner:string;entries:DailyReviewEntry[]}|null>(null),[localError,setLocalError]=useState('');
 const serial=useRef(0);
 useEffect(()=>{
  const id=++serial.current;let active=true;
  const current=()=>active&&serial.current===id;
  if(trustFocused){setBusy(false);return()=>{active=false;};}
  setSnapshot(null);setError('');
  if(!profileReady){setBusy(false);return()=>{active=false;};}
  setBusy(true);
  void(async()=>{
   try{
    const client=supabase;if(!client)throw Error('No connection');
    const before=await client.auth.getSession();if(!current())return;
    if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
    const {data,error}=await client.rpc('progress_history_snapshot',{expected_owner:owner,expected_zone:zone,expected_today:today,window_days:windowDays});
    if(!current())return;
    if(error)throw error;
    const parsed=parseProgressHistory(data,owner,today,zone,windowDays);if(!parsed)throw Error('Unverified progress');
    const after=await client.auth.getSession();if(!current())return;
    if(after.error||after.data.session?.user.id!==owner)throw Error('Account changed');
    setSnapshot(parsed);
   }catch{if(current())setError('Couldn’t verify your saved Agenda history. Nothing changed. You can try again.');}
   finally{if(current())setBusy(false);}
  })();
  return()=>{active=false;};
 },[owner,today,zone,windowDays,profileReady,reload,trustFocused]);
 useEffect(()=>{
  let active=true;if(trustFocused)return()=>{active=false;};setLocalReviews(null);setLocalError('');
  void AsyncStorage.getItem('@lifequest/day-reviews/v1/'+owner).then(raw=>{
   if(!active)return;setLocalReviews({owner,entries:readDailyReviews(raw)});
  }).catch(()=>{if(active)setLocalError('Your saved energy check-ins could not be opened.');});
  return()=>{active=false;};
 },[owner,reload,trustFocused]);
 // Never paint a stale response under a different range, account or day.
 const days=progressRangeDays(today,selectedRange);
 const verified=snapshot?.owner===owner&&snapshot.today===today&&snapshot.zone===zone&&snapshot.window===windowDays&&profileReady?snapshot:null;
 const included=new Set(days);
 const visible=verified?{...verified,days:verified.days.filter(d=>included.has(d.day))}:null;
 const total=visible?summarizeProgress(visible.days):null;
 const reviews=localReviews?.owner===owner?localReviews.entries:[];
 const local=localProgressHistory(studyReady?cards:[],reviews,days),localByDay=new Map(local.map(d=>[d.day,d]));
 const max=Math.max(1,...(visible?.days??[]).map(d=>d.done+d.pending+d.skipped));
 const reviewsByDay=new Map(days.map(day=>[day,dailyReviewHistory(reviews,'all',day)]));
 const hasLocalRecord=(day:string)=>{const d=localByDay.get(day);return !!(studyReady&&(d?.studyMinutes||d?.focusTimerMinutes||d?.reportedStudyMinutes)||(reviewsByDay.get(day)?.length??0)>0);};
 const recordedDays=visible?.days.filter(d=>d.done+d.pending+d.skipped>0||hasLocalRecord(d.day))??[];
 // A failed read is not evidence that a day was empty. Do not present a
 // complete recorded-only count until both sources are available.
 const recordedReady=!!visible&&studyReady&&localReviews?.owner===owner&&!localError;
 const activeRecordedFilter=onlyRecorded&&recordedReady;
 const displayedDays=activeRecordedFilter?recordedDays:visible?.days??[];
 const reviewDetails=(day:string)=>{
  const entries=reviewsByDay.get(day)??[];
  if(!entries.length||!profileReady)return null;
  const expanded=section==='days'&&openedReview?.owner===owner&&openedReview.zone===zone&&openedReview.anchor===today&&openedReview.window===selectedRange&&openedReview.day===day;
  return <View style={styles.reflections}>
   <Pressable accessibilityRole="button" accessibilityLabel={(expanded?'Hide':'Read')+' saved check-ins for '+formatProjectDate(day)} accessibilityState={{expanded}} onPress={()=>setOpenedReview(expanded?null:{owner,zone,anchor:today,window:selectedRange,day})} style={({pressed})=>[styles.reflectionAction,pressed&&buttons.pressed]}>
    <QuestArtBadge id="promises" tone={semantic.care} compact inset/><Text style={styles.reflectionLink}>{expanded?'Hide': 'Read'} {entries.length} saved check-in{entries.length===1?'':'s'}</Text><Text accessible={false} style={styles.reflectionLink}>{expanded?'⌃':'›'}</Text>
   </Pressable>
   {expanded&&entries.map(e=><View key={e.stage} style={styles.reflectionEntry} testID={'journal-reflection-'+day+'-'+e.stage}>
    <Text style={styles.reflectionTitle}>{e.stage==='morning'?'Morning':'Evening'} · {e.energy==='unspecified'?'Energy not recorded':e.energy+' energy'}</Text>
    <Text style={styles.copy}>{e.timeZone?'Recorded in '+e.timeZone:'Original time zone not recorded'}</Text>
    {!!e.focusTitle&&<Text style={styles.reflectionNote}>Chosen focus: {e.focusTitle}</Text>}
    <Text style={styles.reflectionNote}>{e.note||'No personal note saved.'}</Text>
   </View>)}
  </View>;
 };
 const totalStudy=local.reduce((n,d)=>n+d.studyMinutes,0),totalFocus=local.reduce((n,d)=>n+d.focusTimerMinutes,0),totalReported=local.reduce((n,d)=>n+d.reportedStudyMinutes,0);
 const action=(label:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
  style={({pressed})=>[styles.button,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 const metric=(label:string,value:number|string,tone:typeof semantic.done|typeof semantic.pending|typeof semantic.muted|typeof semantic.care|typeof semantic.prayer|typeof semantic.plan,columns:2|3=2,icon?:HomeQuestGlyphId)=><View key={label} style={[styles.metric,columns===3?styles.metricThird:styles.metricHalf,{backgroundColor:tone.surface,borderColor:tone.border}]}>
  <View style={styles.metricTop}>{icon&&<QuestArtBadge id={icon} tone={tone} compact inset/>}<Text testID="progress-metric-number" style={[styles.metricNumber,{color:tone.ink}]}>{value}</Text></View>
  <Text style={[styles.metricLabel,{color:tone.ink}]}>{label}</Text>
 </View>;
 const cardHeading=(label:string,icon:HomeQuestGlyphId,tone:{surface:string;border:string})=><View style={styles.titleRow}><QuestArtBadge id={icon} tone={tone}/><Text accessibilityRole="header" style={[styles.title,styles.titleFlexible]}>{label}</Text></View>;
 const historyStatus=<>{!profileReady?<Text style={styles.copy}>Waiting for your profile calendar.</Text>:busy?<View style={styles.row}><ActivityIndicator color={blue.violet}/><Text style={styles.copy}>Opening saved history…</Text></View>:null}
    {!!error&&<><Text accessibilityRole="alert" style={styles.error}>{error}</Text>{action('Retry history',()=>{setOpenedReview(null);setReload(n=>n+1);},busy)}</>}</>;
 const panel=(id:JournalOverview,children:ReactNode)=><ScrollView key={id} ref={id==='days'?daysScroll:undefined} style={[styles.panel,section!==id&&styles.hiddenPanel]} pointerEvents={section===id?'auto':'none'}
   accessibilityElementsHidden={section!==id} importantForAccessibility={section!==id?'no-hide-descendants':'auto'} aria-hidden={section!==id}
   testID={'progress-panel-'+id} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
 const lifetimeProgress=<View style={styles.card}>{cardHeading('Your progress','progress',semantic.muted)}<Text style={styles.copy}>Empty days don’t erase what you've earned.</Text>
   {userState?<><View style={styles.metrics}>{metric('Level',userState.level,semantic.muted,2,'progress')}{metric('Total XP',userState.xp_total,semantic.plan,2,'xp')}{metric('Wallet Coins',userState.coins,semantic.prayer,2,'coin')}{metric('Trust',userState.trust,semantic.care,2,'promises')}</View>
    <Text style={styles.copy}>Current streak {userState.streak_current} · Best {userState.streak_best}. This wallet balance is distinct from task credits below.</Text></>:<Text style={styles.copy}>Waiting for your saved progression.</Text>}
   <Pressable ref={trustEntryRef} accessibilityRole="button" accessibilityLabel="Review Trust changes" disabled={!profileReady} onPress={()=>selectSection('trust')} style={({pressed})=>[styles.button,!profileReady&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>Review Trust changes</Text></Pressable></View>;
 return <View style={styles.root} testID="progress-journal">
  <BlueHourHeader title="Progress journal" focusBack={trustFocused} back={{label:trustFocused&&initialView!=='trust'?'Journal':backLabel,onPress:trustFocused?closeTrust:onHome}} action={section==='coins'||trustFocused?undefined:{label:'Refresh',onPress:()=>{setOpenedReview(null);setReload(v=>v+1);},disabled:busy||!profileReady}}/>
  {!trustFocused&&<View style={styles.sectionTabs} accessibilityRole="tablist" accessibilityLabel="Progress views" {...(Platform.OS==='web'?{onKeyDown:tabKeys}:{})}>
   {sections.map(item=><Pressable key={item.id} ref={node=>{tabs.current[item.id]=node;}} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{selected:section===item.id}} aria-selected={section===item.id} {...(Platform.OS==='web'?{tabIndex:section===item.id?0:-1}:{})}
     onPress={()=>selectSection(item.id)} style={({pressed})=>[styles.sectionTab,section===item.id&&buttons.selected,section===item.id&&item.id==='coins'&&styles.coinTab,pressed&&buttons.pressed]}>
    <Text style={section===item.id?[styles.selectedTabLabel,item.id==='coins'&&styles.coinTabLabel]:styles.tabLabel}>{item.label}</Text>
   </Pressable>)}
  </View>}
  {section!=='coins'&&!trustFocused&&<View style={styles.rangeDock}>
    <View style={styles.rangeRow}>{journalRanges.map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={rangeLabels[n]} aria-checked={selectedRange===n}
      accessibilityState={{checked:selectedRange===n}} onPress={()=>setWindowDays(n)} style={[styles.range,selectedRange===n&&buttons.selected]}>
      <Text style={[selectedRange===n?buttons.selectedLabel:buttons.label,styles.rangeLabel]}>{rangeLabels[n]}</Text></Pressable>)}</View>
    <Text style={styles.rangeCaption}>{selectedRange==='week'?'Monday to today · ':''}{days.length?formatProjectDate(days[0])+' – '+formatProjectDate(today):'Calendar not ready'} · {zone}</Text>
  </View>}
  <View style={styles.stage}>
   {(!trustFocused||initialView!=='trust')&&panel('overview',<>
    {visible&&<ProgressCalendar key={owner+'|'+today+'|'+zone+'|'+selectedRange} days={visible.days} localByDay={localByDay} studyReady={studyReady} today={today} selectedDate={calendarSeed?.owner===owner&&calendarSeed.today===today&&calendarSeed.zone===zone?calendarSeed.day:undefined} onSelectDate={day=>setCalendarSeed({owner,today,zone,day})} onOpenDay={day=>onRecovery(day,selectedRange,'overview')} onToday={()=>{setRecordedFilter({owner,only:false});selectSection('days');requestAnimationFrame(()=>daysScroll.current?.scrollTo({y:0,animated:false}));}}/>}
    {!initialWindow&&lifetimeProgress}
   <View style={styles.card} testID="progress-agenda-summary">
    {cardHeading('Agenda records','agenda',semantic.plan)}
    <Text style={styles.copy}>Saved task statuses on their scheduled calendar days. Includes archived entries; no judgment about days without saved records.</Text>
    {historyStatus}
    {total&&<>
     <View style={styles.metrics}>{metric('Checked',total.done,semantic.done,3)}{metric('Left open',total.pending,semantic.pending,3)}{metric('Skipped',total.skipped,semantic.muted,3)}</View>
     <View style={styles.metrics}>{metric('Task XP credited',total.taskXP,semantic.plan)}{metric('Task Coins credited',total.taskCoins,semantic.prayer)}</View>
     <Text style={styles.copy}>{total.daysWithEntries} of {days.length} days have saved Agenda entries. Credits reflect saved completed task rows only, not gifts, purchases or any other wallet movement.</Text>
    </>}
   </View>
   {onPrayerHistory&&action('Open prayer history',onPrayerHistory,!profileReady)}
   <View style={styles.card} testID="progress-local-summary">{cardHeading('Study & focus','focus',semantic.care)}
    {studyReady?<><View style={styles.metrics}>{metric('Study min logged',totalStudy,semantic.plan)}{metric('Finished timer min',totalFocus,semantic.care)}</View>
     <Text style={styles.copy}>Device-local records, including completed cards. Finished timers and study credits may describe the same time, so they are never added together.</Text>
     {totalReported>0&&<View style={styles.metrics}>{metric('Self-reported study min',totalReported,semantic.pending)}<View style={styles.metricHalf}><Text style={styles.copy}>Your own estimates. Not added to checked study or timers.</Text></View></View>}</>:<Text style={styles.copy}>Your saved study records could not be opened yet.</Text>}
    {!!localError&&<View style={styles.recoveryNotice} testID="journal-checkin-recovery"><Text style={styles.error}>{localError}</Text><Text style={styles.copy}>The saved original has not been changed.</Text>{onCheckinHistory&&action('Open X check-in history',onCheckinHistory,!profileReady)}</View>}
    {action('Open study and learning cards',onCards)}
   </View>

   {!!initialWindow&&lifetimeProgress}
   <StreakGracePanel key={owner} owner={owner} day={today} zone={zone} mode="progress" ready={profileReady&&!trustFocused&&!!userState} refreshKey={String(reload)}/>

   </>)}
   {(!trustFocused||initialView!=='trust')&&panel('days',<>
    {!visible&&<View style={styles.card}>{cardHeading('Daily records','agenda',semantic.plan)}{historyStatus}</View>}
    {!!localError&&onCheckinHistory&&<View style={styles.card} testID="journal-checkin-recovery-days"><Text style={styles.error}>{localError}</Text><Text style={styles.copy}>Your original remains on this device. Review readable check-ins separately.</Text>{action('Open X check-in history',onCheckinHistory,!profileReady)}</View>}
   {!!visible&&<View style={styles.card}>{cardHeading('Day by day','agenda',semantic.plan)}
    <View style={styles.recordFilter} accessibilityRole="radiogroup" accessibilityLabel="Day records filter">
     {[false,true].map(only=><Pressable key={String(only)} accessibilityRole="radio" accessibilityLabel={only?'Days with records':'All calendar dates'} accessibilityState={{checked:only===activeRecordedFilter,disabled:only&&!recordedReady}} aria-checked={only===activeRecordedFilter} disabled={only&&!recordedReady} onPress={()=>{setOpenedReview(null);setRecordedFilter({owner,only});}} style={({pressed})=>[styles.recordChoice,only===activeRecordedFilter&&styles.recordActive,only&&!recordedReady&&styles.disabled,pressed&&buttons.pressed]}><Text style={only===activeRecordedFilter?styles.recordActiveLabel:styles.recordLabel}>{only?'With records':'All dates'}</Text></Pressable>)}
    </View>
    <Text accessibilityLiveRegion="polite" style={styles.copy}>{recordedReady?(recordedDays.length+' of '+days.length+' dates have saved tasks, study, timers or check-ins.'):localError?'Showing all dates because saved check-ins could not be opened.':'Showing all dates while device-local records are being verified.'}</Text>
    {activeRecordedFilter&&!recordedDays.length&&<Text style={styles.copy}>No records in this period yet. Empty days are not missed tasks.</Text>}
    <View style={styles.legend}><Text style={styles.legendText}><Text style={styles.dotDone}>■ </Text>Checked</Text><Text style={styles.legendText}><Text style={styles.dotPending}>■ </Text>Left open</Text><Text style={styles.legendText}><Text style={styles.dotSkipped}>■ </Text>Skipped</Text></View>
    {displayedDays.slice().reverse().map(d=>{
     const localDay=localByDay.get(d.day),canOpen=historyDays(today).includes(d.day);
     const Row=canOpen?Pressable:View;
     return <View key={d.day}><Row style={styles.day} testID={'progress-day-'+d.day} {...(canOpen?{accessibilityRole:'button' as const,
      accessibilityLabel:'View saved tasks for '+formatProjectDate(d.day),accessibilityHint:d.done+' checked, '+d.pending+' left open, '+d.skipped+' skipped',onPress:()=>onRecovery(d.day,selectedRange)}:{})}>
      <View style={styles.dayTop}><Text style={styles.date}>{formatProjectDate(d.day)}{d.day===today?' · Today':''}</Text>{d.closed&&<Text style={styles.closed}>Closed</Text>}</View>
      <View style={styles.bar} accessibilityLabel={d.done+' checked, '+d.pending+' left open, '+d.skipped+' skipped'}>
       {!!d.done&&<View style={[styles.doneBar,{width:`${d.done/max*100}%`}]}/>}
       {!!d.pending&&<View style={[styles.pendingBar,{width:`${d.pending/max*100}%`}]}/>}
       {!!d.skipped&&<View style={[styles.skippedBar,{width:`${d.skipped/max*100}%`}]}/>}
      </View>
      <Text style={styles.copy}>{d.done+d.pending+d.skipped?d.done+' checked · '+d.pending+' left open · '+d.skipped+' skipped':'No saved Agenda entries'}</Text>
      {!!(d.taskXP||d.taskCoins)&&<Text style={styles.copy}>Task credit: {d.taskXP} XP · {d.taskCoins} Coins</Text>}
      {studyReady&&!!localDay&&(localDay.studyMinutes>0||localDay.focusTimerMinutes>0)&&<Text style={styles.copy}>{localDay.studyMinutes} min studied · {localDay.focusTimerMinutes} min finished timer (local)</Text>}
      {studyReady&&!!localDay?.reportedStudyMinutes&&<Text style={styles.copy}>{localDay.reportedStudyMinutes} min self-reported study (separate)</Text>}{!!localDay?.energy&&<Text style={styles.copy}>Energy: {localDay.energy.value} · saved {localDay.energy.stage} check-in</Text>}
      {canOpen&&<Text style={styles.dayLink}>View saved records ›</Text>}
     </Row>{reviewDetails(d.day)}</View>;
    })}
    {(selectedRange!=='week'||days.length>1)&&action('Review a previous day in Agenda',()=>onRecovery(historyDays(today)[0],selectedRange))}
   </View>}
   {!visible&&(studyReady||!!localReviews)&&local.some(d=>hasLocalRecord(d.day))&&<View style={styles.card}><Text accessibilityRole="header" style={styles.title}>Device-local entries</Text>
    {local.filter(d=>hasLocalRecord(d.day)).slice().reverse().map(d=><View style={styles.day} key={d.day}>
     <Text style={styles.date}>{formatProjectDate(d.day)}</Text>{studyReady&&<Text style={styles.copy}>{d.studyMinutes} min studied · {d.focusTimerMinutes} min finished timer</Text>}{studyReady&&!!d.reportedStudyMinutes&&<Text style={styles.copy}>{d.reportedStudyMinutes} min self-reported study (separate)</Text>}{!!d.energy&&<Text style={styles.copy}>Energy: {d.energy.value} · {d.energy.stage} check-in</Text>}{reviewDetails(d.day)}</View>)}
   </View>}

   </>)}
   {trustFocused&&<View testID="progress-panel-trust" style={[styles.panel,styles.coinContent]}>
    <View style={[styles.hero,styles.walletHero,styles.trustHero]}><Text accessibilityRole="header" style={[styles.heroTitle,styles.walletAmount,styles.trustAmount]}>{profileReady&&userState?.user_id===owner&&Number.isSafeInteger(userState.trust)&&userState.trust>=0?userState.trust+' Trust':'Trust —'}</Text><Text style={[styles.heroCopy,styles.walletCaption,styles.trustAmount]}>Current saved game meter</Text></View>
    {trustScopeCurrent?<WalletHistoryPanel key={owner+'|'+today+'|'+zone} owner={owner} zone={zone} initialOpen trust={{day:today,ready:profileReady}} onClose={closeTrust}/>:<View style={styles.card}><Text style={styles.copy}>Your profile calendar changed. Close Trust history and open it again.</Text>{action('Close Trust history',closeTrust)}</View>}
   </View>}
   {section==='coins'&&<View testID="progress-panel-coins" style={[styles.panel,styles.coinContent]}>
    {!!userState&&<View style={[styles.hero,styles.walletHero]}><Text accessibilityRole="header" style={[styles.heroTitle,styles.walletAmount]}>{userState.coins} Coins</Text><Text style={[styles.heroCopy,styles.walletCaption]}>Current saved wallet balance</Text></View>}
    <WalletHistoryPanel key={owner} owner={owner} zone={zone} initialOpen onClose={()=>selectSection(returnSection)}/>
   </View>}
  </View>
 </View>;
}
const styles=StyleSheet.create({
 recoveryNotice:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:8,padding:8,gap:6},
 recordFilter:{flexDirection:'row',gap:6},recordChoice:{...buttons.tile,minHeight:44,flex:1,alignItems:'center',justifyContent:'center',padding:6},recordActive:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderBottomColor:semantic.care.ink},recordLabel:{...buttons.label,fontSize:13,textAlign:'center'},recordActiveLabel:{fontSize:13,fontWeight:'800',textAlign:'center',color:semantic.care.ink},
 reflections:{marginTop:6,marginBottom:8,gap:6},reflectionAction:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:9,paddingHorizontal:8},reflectionLink:{flexShrink:1,color:semantic.care.ink,fontWeight:'800',fontSize:13},reflectionEntry:{backgroundColor:'#f7f2e7',borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:10,gap:4},reflectionTitle:{fontSize:14,fontWeight:'800',color:semantic.care.ink},reflectionNote:{fontSize:14,lineHeight:21,color:blue.ink},
 dayLink:{color:semantic.paperLink,fontSize:13,fontWeight:'800',lineHeight:19},
 root:{flex:1,backgroundColor:blue.night},stage:{flex:1,minHeight:0,position:'relative'},panel:{position:'absolute',top:0,right:0,bottom:0,left:0},
 // Match the native Promises panel isolation. Android ScrollView can retain
 // its outer hit surface when transparent; remove the inactive sibling from
 // native layout/hit-testing while preserving mounted React state. Web keeps
 // its independent scroll geometry with visibility:hidden.
 hiddenPanel:{opacity:0,...(Platform.OS==='web'?{visibility:'hidden' as const}:{display:'none' as const})},
 sectionTabs:{flexDirection:'row',gap:6,paddingHorizontal:12,paddingVertical:8,borderBottomWidth:1,borderColor:blue.tileBorder},sectionTab:{...buttons.tile,minHeight:44,flex:1,minWidth:0,justifyContent:'center',alignItems:'center',padding:4},tabLabel:{...buttons.label,fontSize:12,textAlign:'center'},selectedTabLabel:{...buttons.selectedLabel,fontSize:12,textAlign:'center'},
 coinTab:{backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.border,borderBottomColor:semantic.prayer.ink},coinTabLabel:{color:semantic.prayer.ink},
 rangeDock:{paddingHorizontal:12,paddingTop:8,paddingBottom:6,gap:5},rangeCaption:{color:blue.cream,fontSize:12,lineHeight:17},content:{padding:12,paddingBottom:26,gap:10},
 trustHero:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},trustAmount:{color:semantic.care.ink},
 coinContent:{paddingHorizontal:12,paddingVertical:10,gap:8},walletHero:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,padding:10},walletAmount:{flexShrink:0,fontSize:24},walletCaption:{flex:1,minWidth:0,textAlign:'right'},
 hero:{backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.border,borderWidth:1,borderRadius:12,padding:12,gap:7},
 kicker:{color:blue.gold,fontWeight:'800',fontSize:11,letterSpacing:1.2},heroTitle:{fontSize:26,color:semantic.prayer.ink,fontWeight:'800'},heroCopy:{color:semantic.prayer.ink,fontSize:13,lineHeight:19},
 rangeRow:{flexDirection:'row',flexWrap:'wrap',gap:6},range:{...buttons.tile,paddingVertical:7,paddingHorizontal:3,minHeight:48,justifyContent:'center',alignItems:'center',flex:1,minWidth:64},rangeLabel:{fontSize:12,textAlign:'center'},
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},title:{fontSize:18,color:blue.ink,fontWeight:'800'},copy:{color:blue.secondary,fontSize:13,lineHeight:19},
 metrics:{flexDirection:'row',flexWrap:'wrap',gap:6},metricHalf:{flexBasis:'45%'},metricThird:{flexBasis:'30%',paddingHorizontal:5},metric:{flexGrow:1,minWidth:0,backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,alignItems:'center'},
 metricTop:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,maxWidth:'100%'},titleRow:{flexDirection:'row',alignItems:'center',gap:9},titleFlexible:{flex:1,minWidth:0},metricNumber:{fontSize:23,color:blue.ink,fontWeight:'800',fontVariant:['tabular-nums'],flexShrink:1},metricLabel:{fontSize:12,color:blue.secondary,fontWeight:'700',textAlign:'center'},row:{flexDirection:'row',gap:8,alignItems:'center'},
 button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},disabled:{opacity:.5},error:{color:blue.ember,fontWeight:'700',lineHeight:19},
 legend:{flexDirection:'row',gap:8,flexWrap:'wrap'},legendText:{color:blue.ink,fontSize:12},dotDone:{color:semantic.done.ink},dotPending:{color:semantic.pending.ink},dotSkipped:{color:semantic.muted.ink},
 day:{borderTopColor:blue.paperBorder,borderTopWidth:1,paddingTop:9,gap:4},dayTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},date:{color:blue.ink,fontWeight:'800',fontSize:14},closed:{fontSize:11,fontWeight:'700',color:semantic.muted.ink,backgroundColor:semantic.muted.surface,borderRadius:5,padding:4},
 bar:{height:11,borderRadius:5,backgroundColor:'#e5dac4',overflow:'hidden',flexDirection:'row'},doneBar:{backgroundColor:semantic.done.ink},pendingBar:{backgroundColor:semantic.pending.ink},skippedBar:{backgroundColor:semantic.muted.ink}
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
