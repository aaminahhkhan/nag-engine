import AsyncStorage from '@react-native-async-storage/async-storage';
import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {dailyReviewSnapshot,readDailyReviews,saveDailyReview,type DailyReviewEntry,type DailyReviewEnergy,type DailyReviewStage,type HomeTaskItem,type ProjectCard} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';

type Props={ownerId:string;mode:DailyReviewStage|'history';day:string;today:string;timeZone:string;now:Date;tasks:HomeTaskItem[];projects:ProjectCard[];dataReady:boolean;onClose:()=>void;onAgenda:()=>void;onCards:()=>void;onSaved:()=>void};
export default function DailyReviewPanel({ownerId,mode,day,today,timeZone,now,tasks,projects,dataReady,onClose,onAgenda,onCards,onSaved}:Props){
  const key='@lifequest/day-reviews/v1/'+ownerId;
  const [history,setHistory]=useState<DailyReviewEntry[]|null>(null);
  const [energy,setEnergy]=useState<DailyReviewEnergy>('unspecified');
  const [note,setNote]=useState('');
  const [focus,setFocus]=useState<string|null>(null);
  const [savedFocus,setSavedFocus]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const [saved,setSaved]=useState(false);
  const [visibleCount,setVisibleCount]=useState(mode==='history'?8:5);
  const lock=useRef(false);
  useEffect(()=>{
    let active=true;
    void AsyncStorage.getItem(key).then(raw=>{
      if(!active)return;
      const entries=readDailyReviews(raw),existing=entries.find(e=>e.day===day&&e.stage===mode);
      setHistory(entries);setEnergy(existing?.energy??'unspecified');setNote(existing?.note??'');setSavedFocus(existing?.focusTitle??null);
      setSaved(!!existing);
    }).catch(()=>{if(active)setError('The saved reviews could not be read. They were left untouched.');});
    return()=>{active=false;};
  },[key,day,mode]);
  const snapshot=dailyReviewSnapshot(tasks,projects,day,now);
  const current=day===today&&dataReady;
  const chosen=snapshot.focus.find(item=>item.id===focus);
  const activeFocus=chosen?.title??savedFocus;
  const time=(iso?:string|null)=>{
    if(!iso)return '';
    try{return new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(iso));}
    catch{return '';}
  };
  const save=async()=>{
    if(lock.current||history===null||mode==='history'||!current)return;
    if(focus&&!chosen){setError('That task changed. Choose another or leave the focus blank.');return;}
    lock.current=true;setSaving(true);setError('');
    try{
      const entries=readDailyReviews(await AsyncStorage.getItem(key));
      const next=saveDailyReview(entries,{day,stage:mode,energy,note:note.trim(),focusTitle:activeFocus,counts:snapshot.counts,updatedAt:new Date().toISOString()});
      await AsyncStorage.setItem(key,JSON.stringify(next));
      setHistory(next);setSaved(true);onSaved();
    }catch(e){setError(e instanceof Error?e.message:'Could not save this review. Try again.');}
    finally{lock.current=false;setSaving(false);}
  };
  const remove=async(entry:DailyReviewEntry)=>{
    if(lock.current||history===null)return;
    lock.current=true;setSaving(true);setError('');
    try{
      const latest=readDailyReviews(await AsyncStorage.getItem(key));
      // Do not remove a new revision that the user has not seen.
      const next=latest.filter(e=>e.day!==entry.day||e.stage!==entry.stage||e.updatedAt!==entry.updatedAt);
      if(next.length===latest.length){setHistory(latest);setError('That review changed. Check the latest copy before removing it.');return;}
      await AsyncStorage.setItem(key,JSON.stringify(next));setHistory(next);
    }catch{setError('Could not remove the saved review. Try again.');}
    finally{lock.current=false;setSaving(false);}
  };
  const [deleteKey,setDeleteKey]=useState<string|null>(null);
  const button=(label:string,onPress:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled||saving} onPress={onPress} style={[styles.button,primary?art.primary:art.tile]}><Text style={art.label}>{label}</Text></Pressable>;
  return <View style={styles.panel} testID="daily-review">
    <Text accessibilityRole="header" style={styles.heading}>{mode==='history'?'Your check-in history':mode==='morning'?'Morning check-in':'Evening wrap-up'}</Text>
    <Text style={styles.note}>{mode==='history'?'Private snapshots saved on this device. They are not current Agenda records.':day+' · '+timeZone}</Text>
    {history===null&&!error&&<Text style={styles.note}>Opening your saved reviews…</Text>}
    {mode==='history'&&history!==null&&<>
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
          })}
          {deleteKey===id&&button('Keep review',()=>setDeleteKey(null))}
        </View>;
      })}
      {history.length>visibleCount&&button('Show 8 more reviews',()=>setVisibleCount(value=>value+8))}
      {visibleCount>8&&button('Show recent reviews',()=>setVisibleCount(8))}
    </>}
    {mode!=='history'&&history!==null&&<>
      {!current?<Text style={styles.note}>{day!==today?'Your profile day changed. Close this review and open the new day.':'Your plan is still loading. Nothing can be saved until it is ready.'}</Text>:<>
        <View style={styles.card}>
          <Text style={styles.title}>{mode==='morning'?'What’s on your plate':'What you actually did'}</Text>
          <View style={styles.stats}>
            {[['Done',snapshot.counts.done],['Left',snapshot.counts.pending],['Skipped',snapshot.counts.skipped]].map(([label,count])=><View key={String(label)} style={styles.stat}><Text style={styles.number}>{count}</Text><Text style={styles.note}>{label}</Text></View>)}
          </View>
          <Text style={styles.note}>Study: {snapshot.counts.studyDoneMinutes} min logged today · {snapshot.counts.studyPendingMinutes} min left today</Text>
          {snapshot.deadline&&<Text style={styles.note}>Next deadline: {snapshot.deadline.title} · {snapshot.deadline.day}</Text>}
          <Text style={styles.note}>{mode==='morning'?'Pick one priority only if you have time.':'Anything unfinished can stay unfinished. You can review it in Agenda.'}</Text>
        </View>
        <Text style={styles.title}>Energy right now</Text>
        <View style={styles.actions}>{(['low','steady','high','unspecified'] as const).map(value=><Pressable key={value} accessibilityRole="radio" accessibilityLabel={'Energy '+value}
          accessibilityState={{checked:energy===value}} disabled={saving} style={[styles.button,energy===value?art.selected:art.tile]}
          onPress={()=>{setEnergy(value);setSaved(false);}}><Text style={art.label}>{value==='low'?'Low':value==='steady'?'Steady':value==='high'?'High':'Skip'}</Text></Pressable>)}</View>
        <Text style={styles.title}>{mode==='morning'?'One thing to focus on':'One thing to revisit later'}</Text>
        {snapshot.focus.length===0&&<Text style={styles.note}>Nothing pending today.</Text>}
        {snapshot.focus.slice(0,visibleCount).map(item=><Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={'Focus '+item.title}
          accessibilityState={{checked:focus===item.id}} disabled={saving} onPress={()=>{setFocus(item.id);setSavedFocus(null);setSaved(false);}} style={[styles.button,focus===item.id?art.selected:art.tile]}>
          <Text style={art.label}>{item.kind==='study'?'Study · ':''}{item.title}{item.minutes?' · '+item.minutes+' min':''}{time(item.scheduledAt)?' · '+time(item.scheduledAt):''}</Text>
        </Pressable>)}
        {snapshot.focus.length>visibleCount&&button('Show 5 more pending items',()=>setVisibleCount(value=>value+5))}
        {visibleCount>5&&button('Show fewer items',()=>setVisibleCount(5))}
        {!!savedFocus&&!focus&&<Text style={styles.note}>Previously saved focus: {savedFocus} (snapshot)</Text>}
        {button('Leave focus open',()=>{setFocus(null);setSavedFocus(null);setSaved(false);})}
        <TextInput accessibilityLabel="Private check-in note" placeholder="Anything you want to remember (optional)" placeholderTextColor={blue.gold}
          style={styles.input} value={note} maxLength={280} multiline editable={!saving} onChangeText={value=>{setNote(value);setSaved(false);}}/>
        <Text style={styles.note}>No tasks, study sessions, reminders or rewards change when you save this check-in.</Text>
        {saved&&<Text style={styles.note}>Check-in saved on this device.</Text>}
        {button(saving?'Saving…':history.some(entry=>entry.day===day&&entry.stage===mode)?'Update private check-in':'Save private check-in',()=>void save(),true,!current)}
        <View style={styles.actions}>{button('Open Agenda',onAgenda)}{button('Open study cards',onCards)}</View>
      </>}
    </>}
    {!!error&&<Text style={styles.note} accessibilityLiveRegion="polite">{error}</Text>}
    {button('Close check-in',onClose)}
  </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:9,padding:12,gap:9},
 heading:{color:blue.cream,fontWeight:'800',fontSize:18},title:{color:blue.gold,fontSize:15,fontWeight:'700'},note:{color:blue.cream,fontSize:13,lineHeight:19},
 card:{padding:10,gap:8,borderRadius:6,borderWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.night},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:6},stats:{flexDirection:'row',gap:4},
 stat:{flex:1,alignItems:'center',paddingVertical:8,borderWidth:1,borderColor:blue.tileBorder,borderRadius:4},
 number:{color:blue.gold,fontWeight:'800',fontSize:23},
 button:{minHeight:44,justifyContent:'center',padding:8},
 input:{minHeight:90,textAlignVertical:'top',color:blue.cream,borderWidth:1,borderColor:blue.tileBorder,padding:8,borderRadius:5,backgroundColor:blue.night},
});
