import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {ActivityIndicator,Keyboard,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View,type ViewProps} from 'react-native';
import {adjacentPrayerHistoryAnchor,validPrayerHistoryAnchor,formatProjectDate,PRAYER_LABELS,PRAYER_ORDER,progressHistoryDays,progressWindows,summarizePrayerHistory,type ProgressWindow,type SavedPrayerHistory,type PrayerHistoryState} from '@foundation/core';
import {readPrayerHistory} from '../lib/readPrayerHistory';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';

const states:Record<PrayerHistoryState,{label:string;tone:typeof semantic.plan|typeof semantic.care|typeof semantic.pending|typeof semantic.muted|typeof semantic.done}>={
 marked_within:{label:'Marked within window',tone:semantic.done},marked_after:{label:'Marked after window',tone:semantic.plan},marked_unknown:{label:'Marked · timing unverified',tone:semantic.care},unmarked:{label:'Not marked',tone:semantic.muted},skipped:{label:'Saved as skipped',tone:semantic.muted}
};
const PAGE=7;
export default function PrayerHistoryScreen({owner,today,zone,ready,initialWindow=7,initialAnchor,backLabel='Home',onBack}:{owner:string;today:string;zone:string;ready:boolean;initialWindow?:ProgressWindow;initialAnchor?:string;backLabel?:string;onBack:()=>void}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const calendar=JSON.stringify([owner,today,zone]);
 const [range,setRange]=useState<ProgressWindow>(initialWindow),[snapshot,setSnapshot]=useState<{scope:string;history:SavedPrayerHistory}|null>(null),[reload,setReload]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [anchorChoice,setAnchorChoice]=useState({calendar,anchor:initialAnchor&&validPrayerHistoryAnchor(initialAnchor,today)?initialAnchor:today});
 const anchor=anchorChoice.calendar===calendar?anchorChoice.anchor:today;
 const [chosen,setChosen]=useState(anchor),[picker,setPicker]=useState(false),[page,setPage]=useState(0);
 const [findOpen,setFindOpen]=useState(false),[findDate,setFindDate]=useState(anchor),[findError,setFindError]=useState('');
 const dates=progressHistoryDays(anchor,range),selected=dates.includes(chosen)?chosen:anchor,selectedIndex=dates.indexOf(selected),pages=Math.max(1,Math.ceil(dates.length/PAGE));
 const scope=JSON.stringify([calendar,anchor,range,reload,ready]),live=useRef(scope);live.current=scope;
 useEffect(()=>{setChosen(anchor);setPicker(false);setPage(0);setFindOpen(false);setFindDate(anchor);setFindError('');},[calendar,anchor,range]);
 const earlier=adjacentPrayerHistoryAnchor(anchor,today,range,-1),later=adjacentPrayerHistoryAnchor(anchor,today,range,1);
 const openAnchor=(date:string)=>{
  if(!validPrayerHistoryAnchor(date,today)){setFindError('Enter a real date on or before today (YYYY-MM-DD).');return;}
  if(Platform.OS!=='web')Keyboard.dismiss();
  setFindOpen(false);setFindError('');setChosen(date);setPicker(false);setPage(0);
  if(date!==anchor){setSnapshot(null);setAnchorChoice({calendar,anchor:date});}
 };
 useEffect(()=>{
  const request=new AbortController();let active=true;setSnapshot(null);setError('');
  const current=()=>active&&!request.signal.aborted&&live.current===scope;
  if(!ready){setBusy(false);return()=>{active=false;request.abort();};}
  setBusy(true);
  void readPrayerHistory({owner,today,anchor,zone,window:range},current,request.signal).then(history=>{
   if(current())setSnapshot({scope,history});
  }).catch(()=>{if(current())setError('Could not verify your saved prayer records. Try reloading this history.');})
   .finally(()=>{if(current())setBusy(false);});
  return()=>{active=false;request.abort();};
 },[scope,owner,today,anchor,zone,range,ready]);
 const visible=ready&&snapshot?.scope===scope&&snapshot.history.owner===owner&&snapshot.history.anchor===anchor&&snapshot.history.zone===zone&&snapshot.history.window===range?snapshot.history:null;
 const result=visible?summarizePrayerHistory(visible.days):null,day=visible?.days.find(d=>d.day===selected);
 const dateText=(date:string)=>formatProjectDate(date)+(date===today?' · Today':'');
 const clock=(instant:string)=>{try{return new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(instant));}catch{return 'Time unavailable';}};
 const rangeRefs=useRef<Partial<Record<ProgressWindow,ComponentRef<typeof Pressable>|null>>>({});
 const changeRange=(value:ProgressWindow)=>{if(value!==range){setSnapshot(null);setRange(value);}};
 type RangeKey=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const rangeKey=(e:RangeKey,value:ProgressWindow)=>{
  if(!('key'in e)||typeof e.key!=='string')return;
  const at=progressWindows.indexOf(value),key=e.key,next=key==='ArrowRight'||key==='ArrowDown'?(at+1)%3:key==='ArrowLeft'||key==='ArrowUp'?(at+2)%3:key==='Home'?0:key==='End'?2:key===' '||key==='Enter'?at:-1;
  if(next<0)return;e.preventDefault();e.stopPropagation();
  const selected=progressWindows[next];changeRange(selected);
  requestAnimationFrame(()=>{(rangeRefs.current[selected] as unknown as {focus?:(options?:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:true});});
 };
 const button=(label:string,run:()=>void,disabled=false,display=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={run} style={({pressed})=>[s.button,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={[buttons.label,s.buttonText]}>{display}</Text></Pressable>;
 const choose=(date:string)=>{if(!dates.includes(date))return;setChosen(date);setPicker(false);};
 const reversed=[...dates].reverse(),rangeText=dates.length?formatProjectDate(dates[0])+' – '+formatProjectDate(anchor):'Calendar not available';
 return <View style={s.root} testID="prayer-history">
  <BlueHourHeader title="Prayer history" back={{label:backLabel,onPress:onBack}} action={{label:'Reload',onPress:()=>{setSnapshot(null);setReload(n=>n+1);},disabled:busy||!ready}}/>
  <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
   <View style={s.hero}><QuestArtBadge id="progress" tone={semantic.prayer}/><View style={s.grow}><Text style={s.kicker}>YOUR SAVED RECORDS</Text><Text accessibilityRole="header" style={s.title}>Look back gently</Text><Text style={s.copy}>Marks you recorded, not a judgment about what you did.</Text></View></View>
   <View style={s.paper}>
    <View style={s.range} accessibilityRole="radiogroup" accessibilityLabel="Prayer history period">{progressWindows.map(value=><Pressable key={value} ref={node=>{rangeRefs.current[value]=node;}} {...(Platform.OS==='web'?{tabIndex:range===value?0:-1,onKeyDown:(event:RangeKey)=>rangeKey(event,value)}:{})} accessibilityRole="radio" accessibilityLabel={value+' days of prayer history'} accessibilityState={{checked:range===value}} aria-checked={range===value} onPress={()=>changeRange(value)} style={({pressed})=>[s.rangeButton,range===value&&buttons.selected,pressed&&buttons.pressed]}><Text style={range===value?buttons.selectedLabel:buttons.label}>{value} days</Text></Pressable>)}</View>
    <View style={s.period}>
     <Text accessibilityRole="header" style={s.periodTitle}>{rangeText}</Text>
     <Text style={s.meta}>{anchor===today?'Latest saved dates':'Earlier saved dates · read-only'}</Text>
     <View style={s.nav}>{button('Previous prayer period',()=>earlier&&openAnchor(earlier),!ready||!earlier,'‹ Older period')}{button('Next prayer period',()=>later&&openAnchor(later),!ready||!later,'Newer period ›')}</View>
     <View style={s.nav}>{button('Find saved prayer date',()=>{setFindDate(anchor);setFindError('');setFindOpen(v=>!v);},!ready,findOpen?'Hide date search':'Find date')}{anchor!==today&&button('Return to latest prayer dates',()=>openAnchor(today),!ready,'Latest dates')}</View>
     {findOpen&&<View style={s.chooser}>
      <Text style={s.copy}>Enter a date to read the saved period ending there.</Text>
      <TextInput accessibilityLabel="Prayer history date (YYYY-MM-DD)" value={findDate} placeholder="YYYY-MM-DD" placeholderTextColor={blue.secondary} maxLength={10} autoCapitalize="none" autoCorrect={false} onChangeText={value=>{setFindDate(value);setFindError('');}} style={s.dateInput}/>
      {!!findError&&<Text accessibilityRole="alert" style={s.warning}>{findError}</Text>}
      {button('Open saved prayer date',()=>openAnchor(findDate.trim()),!ready)}
     </View>}
    </View>
    {!ready?<Text style={s.copy}>Waiting for your profile calendar.</Text>:busy?<View style={s.line}><ActivityIndicator color={blue.violet}/><Text style={s.copy}>Opening saved records…</Text></View>:null}
    {!!error&&<><Text accessibilityRole="alert" style={s.warning}>{error}</Text>{button('Retry prayer history',()=>setReload(n=>n+1),busy)}</>}
    {!!result&&<><View style={s.stats}>
      {([{label:'Marked',count:result.marked,tone:semantic.care},{label:'Within window',count:result.within,tone:semantic.done},{label:'After window',count:result.after,tone:semantic.plan}]).map(metric=><View key={metric.label} style={[s.metric,{backgroundColor:metric.tone.surface,borderColor:metric.tone.border}]}><Text style={[s.metricNumber,{color:metric.tone.ink}]}>{metric.count}</Text><Text style={[s.metricLabel,{color:metric.tone.ink}]}>{metric.label}</Text></View>)}
    </View><Text style={s.copy}>{result.recordedDays} of {range} dates have saved records{result.partialDays?' · '+result.partialDays+' partial '+(result.partialDays===1?'date':'dates'):''}.{result.unknownTiming?' '+result.unknownTiming+' marked without verified timing.':''}</Text><Text style={s.meta}>Dates without records are unknown, not missed prayers.</Text></>}
   </View>
   {!!day&&<View style={s.paper} testID="prayer-history-day">
    <Text accessibilityRole="header" style={s.heading}>{dateText(day.day)}</Text>
    <View style={s.nav}>{button('Previous prayer date',()=>choose(dates[selectedIndex-1]),selectedIndex<=0,'‹ Previous')}{button('Choose prayer date',()=>{setPage(Math.floor(reversed.indexOf(selected)/PAGE));setPicker(v=>!v);},false,picker?'Hide dates':'Choose date')}{button('Next prayer date',()=>choose(dates[selectedIndex+1]),selectedIndex>=dates.length-1,'Next ›')}</View>
    {picker&&<View style={s.chooser} testID="prayer-history-date-picker">
      {reversed.slice(page*PAGE,(page+1)*PAGE).map(date=>{const rows=visible!.days.find(d=>d.day===date)?.rows??[],marked=rows.filter(r=>r.state.startsWith('marked_')).length;return <Pressable key={date} accessibilityRole="button" accessibilityLabel={'Choose '+dateText(date)} accessibilityState={{selected:selected===date}} onPress={()=>choose(date)} style={({pressed})=>[s.dateChoice,selected===date&&buttons.selected,pressed&&buttons.pressed]}><Text style={selected===date?buttons.selectedLabel:s.dateLabel}>{dateText(date)}</Text><Text style={selected===date?buttons.selectedLabel:s.dateSummary}>{rows.length?marked+' marked':'No records'}</Text></Pressable>;})}
      {pages>1&&<View style={s.nav}>{button('Newer prayer dates',()=>setPage(v=>v-1),page===0,'‹ Newer')}<Text style={s.meta}>{page+1} / {pages}</Text>{button('Older prayer dates',()=>setPage(v=>v+1),page+1>=pages,'Older ›')}</View>}
    </View>}
    {!day.rows.length?<View style={s.empty}><Text style={s.heading}>No saved prayers for this date</Text><Text style={s.copy}>That doesn’t tell us whether you prayed or not.</Text></View>:<>
      <Text style={s.meta}>{day.rows.length} of 5 saved prayer windows. Times use your current profile zone ({zone}); original dates are unchanged.</Text>
      {PRAYER_ORDER.map(name=>{const row=day.rows.find(r=>r.prayer===name),state=row?states[row.state]:null;return <View key={name} testID={'prayer-history-'+name} style={[s.record,{borderLeftColor:state?.tone.ink??semantic.muted.ink}]}>
       <View style={s.line}><Text style={s.prayer}>{PRAYER_LABELS[name]}</Text><Text style={[s.badge,{backgroundColor:state?.tone.surface??semantic.muted.surface,color:state?.tone.ink??semantic.muted.ink}]}>{state?.label??'No saved record'}</Text></View>
       {row&&<Text style={s.meta}>Saved window: {clock(row.start)} – {clock(row.end)}</Text>}
       {!!row?.markedAt&&<Text style={s.meta}>Mark recorded: {clock(row.markedAt)}</Text>}
      </View>;})}
    </>}
    <Text style={s.meta}>Read-only history. No marks, rewards, reminders or prayer schedule changes.</Text>
   </View>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,paddingBottom:20,gap:10},hero:{flexDirection:'row',alignItems:'center',gap:9,padding:12,borderRadius:10,backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.border,borderWidth:1},grow:{flex:1,minWidth:0,gap:4},
 title:{fontSize:21,lineHeight:26,fontWeight:'800',color:semantic.prayer.ink},kicker:{fontSize:10,fontWeight:'800',letterSpacing:.7,color:semantic.prayer.ink},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderRadius:10,borderWidth:1,padding:11,gap:9},
 heading:{color:blue.ink,fontSize:17,lineHeight:22,fontWeight:'800'},copy:{color:blue.ink,fontSize:13,lineHeight:19},meta:{color:blue.secondary,fontSize:12,lineHeight:18},warning:{color:semantic.pending.ink,backgroundColor:semantic.pending.surface,padding:9,borderRadius:8,fontSize:13,lineHeight:19},
 period:{gap:6,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,borderRadius:8,padding:8},periodTitle:{fontSize:14,lineHeight:20,fontWeight:'800',color:semantic.plan.ink},dateInput:{minHeight:48,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,backgroundColor:blue.paper,paddingHorizontal:10,fontSize:16,color:blue.ink},
 line:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:7},range:{flexDirection:'row',gap:6},rangeButton:{...art.tile,minHeight:44,flex:1,alignItems:'center',justifyContent:'center',paddingHorizontal:4},stats:{flexDirection:'row',gap:6},metric:{flex:1,minWidth:0,borderRadius:8,borderWidth:1,padding:7,gap:3},metricNumber:{fontSize:24,fontWeight:'800'},metricLabel:{fontSize:12,lineHeight:16,fontWeight:'700'},
 nav:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},button:{...art.tile,minHeight:44,flex:1,minWidth:0,alignItems:'center',justifyContent:'center',paddingHorizontal:4},buttonText:{fontSize:12,lineHeight:16,textAlign:'center'},disabled:{opacity:.5},chooser:{gap:6,padding:7,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder},dateChoice:{...art.tile,minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:6,paddingHorizontal:8},dateLabel:{color:blue.cream,fontSize:13,fontWeight:'700'},dateSummary:{color:blue.cream,fontSize:12,lineHeight:18},
 record:{gap:4,padding:9,borderRadius:7,borderColor:blue.paperBorder,borderWidth:1,borderLeftWidth:4},prayer:{fontSize:15,fontWeight:'800',color:blue.ink},badge:{fontSize:12,lineHeight:17,fontWeight:'700',borderRadius:5,paddingHorizontal:6,paddingVertical:3},empty:{padding:10,gap:4,backgroundColor:semantic.muted.surface,borderRadius:8}
});
