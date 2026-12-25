import {usePaletteStyles} from '../theme/PlayerPalette';
import AsyncStorage from '../lib/accountStorage';
import {useEffect,useRef,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {dailyReviewSnapshot,dailyReviewProtectedSummary,protectedLabels,careDuration,careSummary,readDailyReviews,saveDailyReview,profileDayKey,type DailyReviewEntry,type DailyReviewEnergy,type DailyReviewStage,type HomeTaskItem,type ProjectCard,type ProtectedTime,type ProtectedKind} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {useDailyCareLog} from '../lib/useDailyCareLog';

type Props={active:boolean;ownerId:string;mode:DailyReviewStage|'history';day:string;today:string;timeZone:string;now:Date;tasks:HomeTaskItem[];projects:ProjectCard[];dataReady:boolean;prayerSummary?:string;protectedTimes?:ProtectedTime[];protectedReady?:boolean;onTimeline?:()=>void;onCare?:()=>boolean;onClose:()=>void;onAgenda:()=>void;onCards:()=>void;onSaved:()=>void};
export default function DailyReviewPanel({active,ownerId,mode,day,today,timeZone,now,tasks,projects,dataReady,prayerSummary,protectedTimes=[],protectedReady=false,onTimeline,onCare,onClose,onAgenda,onCards,onSaved}:Props){
  const art=usePaletteStyles(paletteBase_art);
  const styles=usePaletteStyles(paletteBase_styles);

  const key='@lifequest/day-reviews/v1/'+ownerId;
  const [history,setHistory]=useState<DailyReviewEntry[]|null>(null);
  const [energy,setEnergy]=useState<DailyReviewEnergy>('unspecified');
  const [note,setNote]=useState('');
  const [focus,setFocus]=useState<string|null>(null);
  const [savedFocus,setSavedFocus]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const [saved,setSaved]=useState(false);
  const [personalOpen,setPersonalOpen]=useState(false);
  const [dirty,setDirty]=useState(false),[leave,setLeave]=useState(false);
  const [visibleCount,setVisibleCount]=useState(mode==='history'?8:5);
  const lock=useRef(false),savedBytes=useRef<string|null>(null),generation=useRef(0),loadedScope=useRef<string|null>(null);
  const [reload,setReload]=useState(0),[stale,setStale]=useState(false);
  const scope=key+'/'+day+'/'+mode+'/'+timeZone;
  const latest=useRef({scope,today,dataReady});latest.current={scope,today,dataReady};
  const [deleteKey,setDeleteKey]=useState<string|null>(null);
  useEffect(()=>{
    const id=++generation.current;let active=true;loadedScope.current=null;
    setHistory(null);setError('');setStale(false);setSaving(false);lock.current=false;
    setFocus(null);setSavedFocus(null);setDeleteKey(null);setSaved(false);setDirty(false);setLeave(false);
    setVisibleCount(mode==='history'?8:5);setPersonalOpen(false);

    void AsyncStorage.getItem(key).then(raw=>{
      if(!active||id!==generation.current)return;
      const entries=readDailyReviews(raw),existing=entries.find(e=>e.day===day&&e.stage===mode);
      savedBytes.current=raw;loadedScope.current=scope;setHistory(entries);setEnergy(existing?.energy??'unspecified');setNote(existing?.note??'');setSavedFocus(existing?.focusTitle??null);
      setSaved(!!existing);
    }).catch(()=>{if(active)setError('The saved reviews could not be read. They were left untouched.');});
    return()=>{active=false;++generation.current;loadedScope.current=null;};
  },[key,day,mode,timeZone,reload]);
  const snapshot=dailyReviewSnapshot(tasks,projects,day,now);
  const current=day===today&&dataReady&&profileDayKey(new Date(),timeZone)===day,opened=loadedScope.current===scope&&history!==null;
  const chosen=snapshot.focus.find(item=>item.id===focus);
  const activeFocus=chosen?.title??savedFocus;
  const time=(iso?:string|null)=>{
    if(!iso)return '';
    try{return new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(iso));}
    catch{return '';}
  };
  const write=async(next:DailyReviewEntry[],checkCalendar:boolean)=>{
    const id=generation.current,expected=savedBytes.current,bytes=JSON.stringify(next);
    const isCurrent=()=>id===generation.current&&loadedScope.current===scope&&latest.current.scope===scope&&
      (!checkCalendar||(latest.current.today===day&&latest.current.dataReady&&profileDayKey(new Date(),timeZone)===day));
    const commit=()=>AsyncStorage.compareAndSetItem(key,expected,bytes,isCurrent);
    const saved=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?
      await navigator.locks.request('lifequest:'+key,commit):await commit();
    if(!isCurrent()){if(id===generation.current&&loadedScope.current===scope&&checkCalendar)setError('Your profile day or plan changed. Nothing was saved.');return false;}
    if(!saved){setStale(true);setError('Your saved check-ins changed. Reload before editing so nothing is overwritten.');return false;}
    savedBytes.current=bytes;setHistory(next);return true;
  };
  const save=async()=>{
    if(lock.current||stale||history===null||!opened||mode==='history'||!current)return;
    if(focus&&!chosen){setError('That task changed. Choose another or leave the focus blank.');return;}
    const id=generation.current;
    lock.current=true;setSaving(true);setError('');
    try{
      const next=saveDailyReview(history,{day,stage:mode,energy,note:note.trim(),focusTitle:activeFocus,counts:snapshot.counts,updatedAt:new Date().toISOString()});
      if(await write(next,true)&&id===generation.current){setSaved(true);setDirty(false);onSaved();}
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
  const button=(label:string,onPress:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled||saving} onPress={onPress} style={[styles.button,primary?art.primary:art.tile,(disabled||saving)&&styles.disabled]}><Text style={art.label}>{label}</Text></Pressable>;
  const title=mode==='history'?'Your check-in history':mode==='morning'?'Morning check-in':'Evening wrap-up';
  const close=()=>{if(saving||lock.current)return;if(leave){setLeave(false);return;}if(dirty&&mode!=='history')setLeave(true);else onClose();};
  useEffect(()=>{if(Platform.OS==='web'||!active)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});return()=>sub.remove();},[active,dirty,saving,leave,mode,onClose]);
  return <View style={styles.panel} testID="daily-review">
    <BlueHourHeader title={title} back={{label:'Close check-in',visibleLabel:'Chat',onPress:close,disabled:saving||leave}}/>
    {leave?<View style={styles.leave} testID="daily-review-leave"><Text accessibilityRole="header" style={styles.title}>Leave this unfinished check-in?</Text><Text style={styles.note}>Your previously saved review stays unchanged.</Text>{button('Keep editing',()=>setLeave(false),true)}{button('Discard changes and close',()=>{setLeave(false);onClose();})}</View>:<>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={styles.note}>{mode==='history'?'Private snapshots saved on this device. They are not current Agenda records.':day+' · '+timeZone}</Text>
    {!opened&&!error&&<Text style={styles.note}>Opening your saved reviews…</Text>}
    {mode==='history'&&opened&&history!==null&&<>
      {!history.length&&<Text style={styles.note}>No check-ins saved yet.</Text>}
      {history.slice(0,visibleCount).map(entry=>{
        const id=entry.day+'/'+entry.stage;
        return <View key={id} style={styles.card}>
          <Text style={styles.title}>{entry.day} · {entry.stage==='morning'?'Morning':'Evening'}</Text>
          <Text style={styles.note}>{entry.counts.done} done · {entry.counts.pending} left · {entry.counts.studyDoneMinutes} min study</Text>
          {entry.energy!=='unspecified'&&<Text style={styles.note}>Energy: {entry.energy}</Text>}
          {!!entry.focusTitle&&<Text style={styles.note}>Focus: {entry.focusTitle}</Text>}
          {!!entry.note&&<Text style={styles.note}>{entry.note}</Text>}
          {button(deleteKey===id?'Confirm remove review':'Remove '+entry.stage+' review for '+entry.day,()=>{
            if(deleteKey===id){void remove(entry);setDeleteKey(null);}else setDeleteKey(id);
          },false,stale)}
          {deleteKey===id&&button('Keep review',()=>setDeleteKey(null))}
        </View>;
      })}
      {history.length>visibleCount&&button('Show 8 more reviews',()=>setVisibleCount(value=>value+8))}
      {visibleCount>8&&button('Show recent reviews',()=>setVisibleCount(8))}
    </>}
    {mode!=='history'&&opened&&history!==null&&<>
      {!current?<Text style={styles.note}>{(day!==today||profileDayKey(new Date(),timeZone)!==day)?'Your profile day changed. Close this review and open the new day.':'Your plan is still loading. Nothing can be saved until it is ready.'}</Text>:<>
        <View style={styles.workCard}>
          <Text style={styles.workKicker}>YOUR DAY</Text>
          <Text style={styles.workTitle}>{mode==='morning'?'What’s on your plate':'What you actually did'}</Text>
          <View style={styles.stats}>
            {([{label:'Done',count:snapshot.counts.done,tone:'done'},{label:'Left',count:snapshot.counts.pending,tone:'pending'},{label:'Skipped',count:snapshot.counts.skipped,tone:'muted'}] as const).map(({label,count,tone})=><View key={label} style={[styles.stat,{backgroundColor:meaning[tone].surface,borderColor:meaning[tone].border}]}><Text style={[styles.number,{color:meaning[tone].ink}]}>{count}</Text><Text style={[styles.statLabel,{color:meaning[tone].ink}]}>{label}</Text></View>)}
          </View>
          <Text style={styles.workNote}>Study: {snapshot.counts.studyDoneMinutes} min logged today · {snapshot.counts.studyPendingMinutes} min left today</Text>
          {snapshot.deadline&&<Text style={styles.workNote}>Next deadline: {snapshot.deadline.title} · {snapshot.deadline.day}</Text>}
          <Text style={styles.workNote}>{mode==='morning'?'Pick one priority only if you have time.':'Anything unfinished can stay unfinished. You can review it in Agenda.'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={personalOpen?'Hide personal day':'Show personal day'}
          accessibilityState={{expanded:personalOpen}} aria-expanded={personalOpen} style={styles.disclosure}
          onPress={()=>setPersonalOpen(value=>!value)}>
          <Text style={styles.disclosureLabel}>{personalOpen?'Hide personal day ↑':'Show personal day ↓'}</Text>
        </Pressable>
        {personalOpen&&active&&<PersonalDayContext key={ownerId+'/'+day+'/'+timeZone} ownerId={ownerId} day={day} zone={timeZone}
          prayerSummary={prayerSummary} protectedTimes={protectedTimes} protectedReady={protectedReady} onTimeline={onTimeline} onCare={onCare}/>}
        <Text style={styles.title}>Energy right now</Text>
        <View style={styles.actions} accessibilityRole="radiogroup" accessibilityLabel="Energy right now">{(['low','steady','high','unspecified'] as const).map(value=><Pressable key={value} accessibilityRole="radio" accessibilityLabel={'Energy '+value}
          accessibilityState={{checked:energy===value,disabled:saving}} aria-checked={energy===value} disabled={saving} style={[styles.button,energy===value?art.selected:art.tile]}
          onPress={()=>{setEnergy(value);setSaved(false);setDirty(true);}}><Text style={art.label}>{value==='low'?'Low':value==='steady'?'Steady':value==='high'?'High':'Skip'}</Text></Pressable>)}</View>
        <Text style={styles.title}>{mode==='morning'?'One thing to focus on':'One thing to revisit later'}</Text>
        {snapshot.focus.length===0&&<Text style={styles.note}>Nothing pending today.</Text>}
        <View style={styles.focusChoices} accessibilityRole="radiogroup" accessibilityLabel={mode==='morning'?'Focus choice':'Revisit choice'}>{snapshot.focus.slice(0,visibleCount).map(item=><Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={'Focus '+item.title}
          accessibilityState={{checked:focus===item.id,disabled:saving}} aria-checked={focus===item.id} disabled={saving} onPress={()=>{setFocus(item.id);setSavedFocus(null);setSaved(false);setDirty(true);}} style={[styles.button,styles.focusChoice,focus===item.id?art.selected:art.tile]}>
          <Text style={art.label}>{item.kind==='study'?'Study · ':''}{item.title}{item.minutes?' · '+item.minutes+' min':''}{time(item.scheduledAt)?' · '+time(item.scheduledAt):''}</Text>
        </Pressable>)}</View>
        {snapshot.focus.length>visibleCount&&button('Show 5 more pending items',()=>setVisibleCount(value=>value+5))}
        {visibleCount>5&&button('Show fewer items',()=>setVisibleCount(5))}
        {!!savedFocus&&!focus&&<Text style={styles.note}>Previously saved focus: {savedFocus} (snapshot)</Text>}
        {button('Leave focus open',()=>{setFocus(null);setSavedFocus(null);setSaved(false);setDirty(true);})}
        <TextInput accessibilityLabel="Private check-in note" placeholder="Anything you want to remember (optional)" placeholderTextColor={blue.gold}
          style={styles.input} value={note} maxLength={280} multiline editable={!saving} onChangeText={value=>{setNote(value);setSaved(false);setDirty(true);}}/>
        <Text style={styles.note}>Your note stays on this device. The saved check-in does not change tasks, study, alerts or rewards.</Text>
        <View style={styles.actions}>{button('Open Agenda',onAgenda)}{button('Open study cards',onCards)}</View>
      </>}
    </>}
    {mode==='history'&&!!error&&<Text style={styles.note} accessibilityLiveRegion="polite">{error}</Text>}
    {mode==='history'&&stale&&button('Reload saved check-ins',()=>setReload(n=>n+1))}
    </ScrollView>
    {mode!=='history'&&<View style={styles.footer} testID="daily-review-actions">
      {!!error&&<Text accessibilityRole="alert" style={styles.note}>{error}</Text>}
      {stale&&button('Reload saved check-ins',()=>setReload(n=>n+1))}
      {saved&&!dirty&&<Text accessibilityLiveRegion="polite" style={styles.note}>Check-in saved on this device.</Text>}
      {current&&opened&&history!==null&&button(saving?'Saving…':history.some(entry=>entry.day===day&&entry.stage===mode)?'Update private check-in':'Save private check-in',()=>void save(),true,stale)}
    </View>}
    </>}
  </View>;
}
// Mount the private log only after deliberate disclosure. Returning from the
// log remounts this reader; the unsaved review itself stays open in Chat.
const personalKinds:ProtectedKind[]=['prayer','meal','hydration','class','work','travel','rest','sleep','appointment'];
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
 workCard:{padding:12,gap:8,borderRadius:12,borderWidth:1,borderBottomWidth:3,borderColor:blue.paperBorder,backgroundColor:blue.paper},workKicker:{color:blue.secondary,fontSize:10,fontWeight:'800',letterSpacing:1.2},workTitle:{color:blue.ink,fontSize:18,fontWeight:'800'},workNote:{color:blue.ink,fontSize:13,lineHeight:19},statLabel:{fontSize:12,fontWeight:'700'},
 heading:{color:blue.cream,fontWeight:'800',fontSize:18},title:{color:blue.gold,fontSize:15,fontWeight:'700'},note:{color:blue.cream,fontSize:13,lineHeight:19},
 card:{padding:12,gap:8,borderRadius:8,borderWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.tile},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:6},stats:{flexDirection:'row',gap:4},
 stat:{flex:1,alignItems:'center',paddingVertical:8,borderWidth:1,borderRadius:8},
 number:{color:blue.gold,fontWeight:'800',fontSize:23},
 button:{minHeight:44,justifyContent:'center',alignItems:'center',padding:8},
 focusChoices:{gap:10},focusChoice:{alignItems:'flex-start'},input:{minHeight:80,textAlignVertical:'top',color:blue.cream,borderWidth:1,borderColor:blue.tileBorder,padding:8,borderRadius:5,backgroundColor:blue.night},
});

const paletteBase_art=art;
const paletteBase_styles=styles;
