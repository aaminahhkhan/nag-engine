import QuestArtBadge from './QuestArtBadge';
import type {HomeQuestGlyphId} from './HomeQuestGlyph';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState,type ReactNode,type ComponentRef} from 'react';
import {ActivityIndicator,Platform,Pressable,ScrollView,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {formatProjectDate,parseProgressHistory,progressHistoryDays,historyDays,progressWindows,summarizeProgress,localProgressHistory,readDailyReviews,type DailyReviewEntry,type ProgressHistory,type ProgressWindow,type ProjectCard} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import AsyncStorage from '../lib/accountStorage';
import {supabase} from '../lib/supabase';
import BlueHourHeader from './BlueHourHeader';
import WalletHistoryPanel from './WalletHistoryPanel';
import StreakGracePanel from './StreakGracePanel';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

const rangeLabels:Record<ProgressWindow,string>={7:'7 days',14:'14 days',30:'30 days'};
type JournalView='overview'|'days'|'coins';
const sections:readonly {id:JournalView;label:string}[]=[{id:'overview',label:'Overview'},{id:'days',label:'Day by day'},{id:'coins',label:'Coin history'}];
export default function ProgressJournalScreen({owner,today,zone,profileReady,userState,cards,studyReady,onHome,onCards,onRecovery,initialDay,initialWindow,backLabel='Home'}:{
 owner:string;today:string;zone:string;profileReady:boolean;userState:UserStateData|null;cards:readonly ProjectCard[];studyReady:boolean;
 onHome:()=>void;onCards:()=>void;onRecovery:(day?:string,window?:ProgressWindow)=>void;initialDay?:string;initialWindow?:ProgressWindow;backLabel?:string;
}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [navigation,setNavigation]=useState<{owner:string;section:JournalView;returnSection:Exclude<JournalView,'coins'>}>({owner,section:initialDay?'days':'overview',returnSection:initialDay?'days':'overview'});
 const section=navigation.owner===owner?navigation.section:'overview';
 const returnSection=navigation.owner===owner?navigation.returnSection:'overview';
 // A different signed-in account must never inherit the previous account's
 // explicit Coin-history opening, even if this screen did not unmount.
 const selectSection=(next:JournalView)=>setNavigation({owner,section:next,returnSection:next==='coins'&&section!=='coins'?section:returnSection});
 const tabs=useRef<Partial<Record<JournalView,ComponentRef<typeof Pressable>|null>>>({});
 type TabKeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const tabKeys=(event:TabKeyEvent)=>{if(!('key' in event))return;const at=sections.findIndex(v=>v.id===section),key=event.key;const next=key==='ArrowRight'?(at+1)%sections.length:key==='ArrowLeft'?(at+sections.length-1)%sections.length:key==='Home'?0:key==='End'?sections.length-1:-1;if(next<0)return;event.preventDefault();event.stopPropagation();const id=sections[next].id;selectSection(id);requestAnimationFrame(()=>{(tabs.current[id] as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});});};
 const [range,setRange]=useState<{owner:string;days:ProgressWindow}>({owner,days:initialWindow??(initialDay&&!progressHistoryDays(today,7).includes(initialDay)?30:7)});
 const windowDays=range.owner===owner?range.days:7;
 const setWindowDays=(days:ProgressWindow)=>setRange({owner,days});
 const [reload,setReload]=useState(0),
  [snapshot,setSnapshot]=useState<ProgressHistory|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),
  [localReviews,setLocalReviews]=useState<{owner:string;entries:DailyReviewEntry[]}|null>(null),[localError,setLocalError]=useState('');
 const serial=useRef(0);
 useEffect(()=>{
  const id=++serial.current;let active=true;
  const current=()=>active&&serial.current===id;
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
 },[owner,today,zone,windowDays,profileReady,reload]);
 useEffect(()=>{
  let active=true;setLocalReviews(null);setLocalError('');
  void AsyncStorage.getItem('@lifequest/day-reviews/v1/'+owner).then(raw=>{
   if(!active)return;setLocalReviews({owner,entries:readDailyReviews(raw)});
  }).catch(()=>{if(active)setLocalError('Your saved energy check-ins could not be opened.');});
  return()=>{active=false;};
 },[owner,reload]);
 // Never paint a stale response under a different range, account or day.
 const visible=snapshot?.owner===owner&&snapshot.today===today&&snapshot.zone===zone&&snapshot.window===windowDays&&profileReady?snapshot:null;
 const total=visible?summarizeProgress(visible.days):null;
 const days=progressHistoryDays(today,windowDays),reviews=localReviews?.owner===owner?localReviews.entries:[];
 const local=localProgressHistory(studyReady?cards:[],reviews,days),localByDay=new Map(local.map(d=>[d.day,d]));
 const max=Math.max(1,...(visible?.days??[]).map(d=>d.done+d.pending+d.skipped));
 const totalStudy=local.reduce((n,d)=>n+d.studyMinutes,0),totalFocus=local.reduce((n,d)=>n+d.focusTimerMinutes,0);
 const action=(label:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
  style={({pressed})=>[styles.button,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 const metric=(label:string,value:number|string,tone:typeof semantic.done|typeof semantic.pending|typeof semantic.muted|typeof semantic.care|typeof semantic.prayer|typeof semantic.plan,columns:2|3=2,icon?:HomeQuestGlyphId)=><View key={label} style={[styles.metric,columns===3?styles.metricThird:styles.metricHalf,{backgroundColor:tone.surface,borderColor:tone.border}]}>
  <View style={styles.metricTop}>{icon&&<QuestArtBadge id={icon} tone={tone} compact inset/>}<Text testID="progress-metric-number" style={[styles.metricNumber,{color:tone.ink}]}>{value}</Text></View>
  <Text style={[styles.metricLabel,{color:tone.ink}]}>{label}</Text>
 </View>;
 const cardHeading=(label:string,icon:HomeQuestGlyphId,tone:{surface:string;border:string})=><View style={styles.titleRow}><QuestArtBadge id={icon} tone={tone}/><Text accessibilityRole="header" style={[styles.title,styles.titleFlexible]}>{label}</Text></View>;
 const historyStatus=<>{!profileReady?<Text style={styles.copy}>Waiting for your profile calendar.</Text>:busy?<View style={styles.row}><ActivityIndicator color={blue.violet}/><Text style={styles.copy}>Opening saved history…</Text></View>:null}
    {!!error&&<><Text accessibilityRole="alert" style={styles.error}>{error}</Text>{action('Retry history',()=>setReload(n=>n+1),busy)}</>}</>;
 const panel=(id:Exclude<JournalView,'coins'>,children:ReactNode)=><ScrollView key={id} style={[styles.panel,section!==id&&styles.hiddenPanel]} pointerEvents={section===id?'auto':'none'}
   accessibilityElementsHidden={section!==id} importantForAccessibility={section!==id?'no-hide-descendants':'auto'} aria-hidden={section!==id}
   testID={'progress-panel-'+id} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
 const lifetimeProgress=<View style={styles.card}>{cardHeading('Your progress','progress',semantic.muted)}<Text style={styles.copy}>Empty days don’t erase what you've earned.</Text>
   {userState?<><View style={styles.metrics}>{metric('Level',userState.level,semantic.muted,2,'progress')}{metric('Total XP',userState.xp_total,semantic.plan,2,'xp')}{metric('Wallet Coins',userState.coins,semantic.prayer,2,'coin')}{metric('Trust',userState.trust,semantic.care,2,'promises')}</View>
    <Text style={styles.copy}>Current streak {userState.streak_current} · Best {userState.streak_best}. This wallet balance is distinct from task credits below.</Text></>:<Text style={styles.copy}>Waiting for your saved progression.</Text>}</View>;
 return <View style={styles.root} testID="progress-journal">
  <BlueHourHeader title="Progress journal" back={{label:backLabel,onPress:onHome}} action={section==='coins'?undefined:{label:'Refresh',onPress:()=>setReload(v=>v+1),disabled:busy||!profileReady}}/>
  <View style={styles.sectionTabs} accessibilityRole="tablist" accessibilityLabel="Progress views" {...(Platform.OS==='web'?{onKeyDown:tabKeys}:{})}>
   {sections.map(item=><Pressable key={item.id} ref={node=>{tabs.current[item.id]=node;}} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{selected:section===item.id}} aria-selected={section===item.id} {...(Platform.OS==='web'?{tabIndex:section===item.id?0:-1}:{})}
     onPress={()=>selectSection(item.id)} style={({pressed})=>[styles.sectionTab,section===item.id&&buttons.selected,section===item.id&&item.id==='coins'&&styles.coinTab,pressed&&buttons.pressed]}>
    <Text style={section===item.id?[styles.selectedTabLabel,item.id==='coins'&&styles.coinTabLabel]:styles.tabLabel}>{item.label}</Text>
   </Pressable>)}
  </View>
  {section!=='coins'&&<View style={styles.rangeDock}>
    <View style={styles.rangeRow}>{progressWindows.map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={rangeLabels[n]} aria-checked={windowDays===n}
      accessibilityState={{checked:windowDays===n}} onPress={()=>setWindowDays(n)} style={[styles.range,windowDays===n&&buttons.selected]}>
      <Text style={windowDays===n?buttons.selectedLabel:buttons.label}>{rangeLabels[n]}</Text></Pressable>)}</View>
    <Text style={styles.rangeCaption}>{days.length?formatProjectDate(days[0])+' – '+formatProjectDate(today):'Calendar not ready'} · {zone}</Text>
  </View>}
  <View style={styles.stage}>
   {panel('overview',<>
    {!initialWindow&&lifetimeProgress}
   <View style={styles.card} testID="progress-agenda-summary">
    {cardHeading('Agenda records','agenda',semantic.plan)}
    <Text style={styles.copy}>Saved task statuses on their scheduled calendar days. Includes archived entries; no judgment about days without saved records.</Text>
    {historyStatus}
    {total&&<>
     <View style={styles.metrics}>{metric('Checked',total.done,semantic.done,3)}{metric('Left open',total.pending,semantic.pending,3)}{metric('Skipped',total.skipped,semantic.muted,3)}</View>
     <View style={styles.metrics}>{metric('Task XP credited',total.taskXP,semantic.plan)}{metric('Task Coins credited',total.taskCoins,semantic.prayer)}</View>
     <Text style={styles.copy}>{total.daysWithEntries} of {windowDays} days have saved Agenda entries. Credits reflect saved completed task rows only, not gifts, purchases or any other wallet movement.</Text>
    </>}
   </View>
   <View style={styles.card} testID="progress-local-summary">{cardHeading('Study & focus','focus',semantic.care)}
    {studyReady?<><View style={styles.metrics}>{metric('Study min logged',totalStudy,semantic.plan)}{metric('Finished timer min',totalFocus,semantic.care)}</View>
     <Text style={styles.copy}>Device-local records, including completed cards. Finished timers and study credits may describe the same time, so they are never added together.</Text></>:<Text style={styles.copy}>Your saved study records could not be opened yet.</Text>}
    {!!localError&&<Text style={styles.error}>{localError}</Text>}
    {action('Open study and learning cards',onCards)}
   </View>

   {!!initialWindow&&lifetimeProgress}
   <StreakGracePanel key={owner} owner={owner} day={today} zone={zone} mode="progress" ready={profileReady&&!!userState} refreshKey={String(reload)}/>

   </>)}
   {panel('days',<>
    {!visible&&<View style={styles.card}>{cardHeading('Daily records','agenda',semantic.plan)}{historyStatus}</View>}
   {!!visible&&<View style={styles.card}>{cardHeading('Day by day','agenda',semantic.plan)}
    <View style={styles.legend}><Text style={styles.legendText}><Text style={styles.dotDone}>■ </Text>Checked</Text><Text style={styles.legendText}><Text style={styles.dotPending}>■ </Text>Left open</Text><Text style={styles.legendText}><Text style={styles.dotSkipped}>■ </Text>Skipped</Text></View>
    {visible.days.slice().reverse().map(d=>{
     const localDay=localByDay.get(d.day),canOpen=historyDays(today).includes(d.day);
     const Row=canOpen?Pressable:View;
     return <Row style={styles.day} key={d.day} testID={'progress-day-'+d.day} {...(canOpen?{accessibilityRole:'button' as const,
      accessibilityLabel:'View saved tasks for '+formatProjectDate(d.day),accessibilityHint:d.done+' checked, '+d.pending+' left open, '+d.skipped+' skipped',onPress:()=>onRecovery(d.day,windowDays)}:{})}>
      <View style={styles.dayTop}><Text style={styles.date}>{formatProjectDate(d.day)}{d.day===today?' · Today':''}</Text>{d.closed&&<Text style={styles.closed}>Closed</Text>}</View>
      <View style={styles.bar} accessibilityLabel={d.done+' checked, '+d.pending+' left open, '+d.skipped+' skipped'}>
       {!!d.done&&<View style={[styles.doneBar,{width:`${d.done/max*100}%`}]}/>}
       {!!d.pending&&<View style={[styles.pendingBar,{width:`${d.pending/max*100}%`}]}/>}
       {!!d.skipped&&<View style={[styles.skippedBar,{width:`${d.skipped/max*100}%`}]}/>}
      </View>
      <Text style={styles.copy}>{d.done+d.pending+d.skipped?d.done+' checked · '+d.pending+' left open · '+d.skipped+' skipped':'No saved Agenda entries'}</Text>
      {!!(d.taskXP||d.taskCoins)&&<Text style={styles.copy}>Task credit: {d.taskXP} XP · {d.taskCoins} Coins</Text>}
      {studyReady&&!!localDay&&(localDay.studyMinutes>0||localDay.focusTimerMinutes>0)&&<Text style={styles.copy}>{localDay.studyMinutes} min studied · {localDay.focusTimerMinutes} min finished timer (local)</Text>}
      {!!localDay?.energy&&<Text style={styles.copy}>Energy: {localDay.energy.value} · saved {localDay.energy.stage} check-in</Text>}
      {canOpen&&<Text style={styles.dayLink}>View saved records ›</Text>}
     </Row>;
    })}
    {action('Review a previous day in Agenda',()=>onRecovery(historyDays(today)[0],windowDays))}
   </View>}
   {!visible&&(studyReady||!!localReviews)&&local.some(d=>d.studyMinutes||d.focusTimerMinutes||d.energy)&&<View style={styles.card}><Text accessibilityRole="header" style={styles.title}>Device-local entries</Text>
    {local.filter(d=>d.studyMinutes||d.focusTimerMinutes||d.energy).slice().reverse().map(d=><View style={styles.day} key={d.day}>
     <Text style={styles.date}>{formatProjectDate(d.day)}</Text>{studyReady&&<Text style={styles.copy}>{d.studyMinutes} min studied · {d.focusTimerMinutes} min finished timer</Text>}{!!d.energy&&<Text style={styles.copy}>Energy: {d.energy.value} · {d.energy.stage} check-in</Text>}</View>)}
   </View>}

   </>)}
   {section==='coins'&&<ScrollView testID="progress-panel-coins" style={styles.panel} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
    {!!userState&&<View style={styles.hero}><Text accessibilityRole="header" style={styles.heroTitle}>{userState.coins} Coins</Text><Text style={styles.heroCopy}>Current saved wallet balance</Text></View>}
    <WalletHistoryPanel key={owner} owner={owner} zone={zone} initialOpen onClose={()=>selectSection(returnSection)}/>
   </ScrollView>}
  </View>
 </View>;
}
const styles=StyleSheet.create({
 dayLink:{color:semantic.paperLink,fontSize:13,fontWeight:'800',lineHeight:19},
 root:{flex:1,backgroundColor:blue.night},stage:{flex:1,minHeight:0,position:'relative'},panel:{position:'absolute',top:0,right:0,bottom:0,left:0},hiddenPanel:{opacity:0,...(Platform.OS==='web'?{visibility:'hidden' as const}:{})},
 sectionTabs:{flexDirection:'row',gap:6,paddingHorizontal:12,paddingVertical:8,borderBottomWidth:1,borderColor:blue.tileBorder},sectionTab:{...buttons.tile,minHeight:44,flex:1,minWidth:0,justifyContent:'center',alignItems:'center',padding:4},tabLabel:{...buttons.label,fontSize:12,textAlign:'center'},selectedTabLabel:{...buttons.selectedLabel,fontSize:12,textAlign:'center'},
 coinTab:{backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.border,borderBottomColor:semantic.prayer.ink},coinTabLabel:{color:semantic.prayer.ink},
 rangeDock:{paddingHorizontal:12,paddingTop:8,paddingBottom:6,gap:5},rangeCaption:{color:blue.cream,fontSize:12,lineHeight:17},content:{padding:12,paddingBottom:26,gap:10},
 hero:{backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.border,borderWidth:1,borderRadius:12,padding:12,gap:7},
 kicker:{color:blue.gold,fontWeight:'800',fontSize:11,letterSpacing:1.2},heroTitle:{fontSize:26,color:semantic.prayer.ink,fontWeight:'800'},heroCopy:{color:semantic.prayer.ink,fontSize:13,lineHeight:19},
 rangeRow:{flexDirection:'row',flexWrap:'wrap',gap:6},range:{...buttons.tile,padding:8,minHeight:44,justifyContent:'center',alignItems:'center',flex:1,minWidth:72},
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
