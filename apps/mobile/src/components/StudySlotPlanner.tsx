import {useEffect,useRef,useState} from 'react';
import {Pressable,Text,TextInput,View,StyleSheet} from 'react-native';
import {applyStudySlots,parseStudySlotSnapshot,proposeStudySlots,profileDayKey,type NamedStudyBlock,type StudySlot,type StudySlotWindow} from '@foundation/core';
import type {useProjectCards} from '../lib/useProjectCards';
import {supabase} from '../lib/supabase';
import {agendaReview as review} from '../theme/blueHourAgendaReview';
import {blueHourButtons} from '../theme/blueHourButtons';

type Props={owner:string;today:string;zone:string;now:Date;ready:boolean;projects:ReturnType<typeof useProjectCards>;protectedBlocks:NamedStudyBlock[];initialOpen?:boolean;initialWindow?:StudySlotWindow;onActiveChange?:(active:boolean)=>void};
const slotKey=(s:StudySlot)=>JSON.stringify([s.cardId,s.sessionId]);

/** An explicit review of local time reservations; never creates task or alarm. */
export default function StudySlotPlanner(props:Props){
 const [open,setOpen]=useState(props.initialOpen===true),[start,setStart]=useState(props.initialWindow?.start??''),[end,setEnd]=useState(props.initialWindow?.end??'');
 const [plan,setPlan]=useState<{window:StudySlotWindow;slots:StudySlot[];left:number}|null>(null);
 const [selected,setSelected]=useState<string[]>([]),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const latest=useRef(props);latest.current=props;
 const live=useRef(true),lock=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false}},[]);
 useEffect(()=>{props.onActiveChange?.(open);return()=>props.onActiveChange?.(false)},[open,props.onActiveChange]);
 useEffect(()=>{setPlan(null);setSelected([]);setNotice('');},[props.owner,props.today,props.zone]);
 function validOrigin(origin:Props){
  const p=latest.current;
  return live.current&&p.owner===origin.owner&&p.today===origin.today&&p.zone===origin.zone&&p.ready&&p.projects.ready&&!p.projects.saving&&!p.projects.error&&profileDayKey(p.now,p.zone)===p.today;
 }
 async function snapshot(origin:Props){
  if(!supabase||!validOrigin(origin))return null;
  const {data,error}=await supabase.rpc('study_slot_snapshot',{expected_owner:origin.owner,expected_zone:origin.zone,expected_day:origin.today});
  return !error&&validOrigin(origin)?parseStudySlotSnapshot(data,origin.owner,origin.today,origin.zone):null;
 }
 async function run(confirm:boolean){
  if(lock.current)return;
  const origin=latest.current;
  if(!validOrigin(origin)){setNotice('Wait for Agenda, study plans and protected time to load.');return;}
  const window=confirm&&plan?plan.window:{start:start.trim(),end:end.trim()};
  const wanted=confirm&&plan?plan.slots.filter(s=>selected.includes(slotKey(s))):[];
  if(confirm&&!wanted.length)return;
  lock.current=true;setBusy(true);setNotice('');
  if(!confirm){setPlan(null);setSelected([]);}
  try{
   const fresh=await snapshot(origin);
   if(!fresh||!validOrigin(origin)){if(live.current)setNotice('Couldn’t confirm today’s schedule. No changes saved. Refresh Agenda and try again.');return;}
   const p=latest.current;
   if(!confirm){
    const proposal=proposeStudySlots(p.projects.cards,fresh,window,p.protectedBlocks,p.now);
    if('error'in proposal){setNotice(proposal.error);return;}
    setPlan({window,...proposal});setSelected(proposal.slots.map(slotKey));return;
   }
   let applied=false;
   const ok=await p.projects.write(before=>{
    const current=latest.current;
    if(!live.current||current.owner!==origin.owner||current.today!==origin.today||current.zone!==origin.zone||!current.ready)return before;
    const next=applyStudySlots(before,fresh,window,current.protectedBlocks,current.now,wanted);
    if(next)applied=true;
    return next??before;
   });
   if(!live.current)return;
   if(!ok){setNotice('Couldn’t save the slots. Your review is still here to retry.');return;}
   setPlan(null);setSelected([]);
   setNotice(applied?'Study times saved. No reminders were enabled.':'The schedule changed. Review the available times again; nothing was saved.');
  }catch{if(live.current)setNotice('Couldn’t check the schedule. No changes saved.');}
  finally{lock.current=false;if(live.current)setBusy(false);}
 }
 const control=(label:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={[blueHourButtons.tile,styles.control,disabled&&styles.disabled]}><Text style={blueHourButtons.label}>{label}</Text></Pressable>;
 return <View style={[review.panel,styles.root]} testID="study-slot-planner">
  <Text style={review.heading} accessibilityRole="header">Find time to study</Text>
  <Text style={review.body}>Choose when you're free today. X finds space for your untimed Agenda study, around timed tasks, study and protected breaks. Leave time free if you prefer.</Text>
  {control(open?'Close time planner':'Plan quiet study time',()=>{setOpen(!open);setPlan(null);setSelected([]);setNotice('');},busy)}
  {open&&<>
   <Text style={review.body}>Today · {props.zone} · 24-hour time</Text>
   <View style={styles.row}>
    <View style={styles.field}><Text style={review.body}>From</Text><TextInput accessibilityLabel="Free window start" style={styles.input} value={start} placeholder="17:00" maxLength={5} editable={!busy} onChangeText={v=>{setStart(v);setPlan(null);setNotice('')}}/></View>
    <View style={styles.field}><Text style={review.body}>Until</Text><TextInput accessibilityLabel="Free window end" style={styles.input} value={end} placeholder="19:00" maxLength={5} editable={!busy} onChangeText={v=>{setEnd(v);setPlan(null);setNotice('')}}/></View>
   </View>
   {control(busy?'Checking schedule…':'Review study times',()=>void run(false),busy||!props.ready||props.projects.saving)}
   {!!notice&&<Text accessibilityLiveRegion="polite" style={review.body}>{notice}</Text>}
   {plan&&<View style={[review.divider,styles.results]} testID="study-slot-review">
    <Text style={review.heading}>{plan.slots.length?'Your suggested study times':'No study session fits this window'}</Text>
    <Text style={review.body}>{plan.left} untimed session{plan.left===1?' remains':'s remain'} in today’s plan. Nothing moves until you save.</Text>
    {plan.slots.map(s=>{const k=slotKey(s),on=selected.includes(k);return <Pressable key={k} accessibilityRole="checkbox" accessibilityLabel={'Choose '+s.title+' at '+s.time} accessibilityState={{checked:on}} aria-checked={on} disabled={busy}
      onPress={()=>setSelected(before=>on?before.filter(i=>i!==k):[...before,k])} style={[review.divider,styles.choice]}>
      <Text style={review.heading}>{on?'✓':'□'} {s.time} · {s.minutes} min</Text><Text style={review.body}>{s.title} · {s.exam}</Text>
    </Pressable>})}
    {!!plan.slots.length&&control('Save selected study times',()=>void run(true),busy||!selected.length)}
    {control('Keep my plan as it is',()=>{setPlan(null);setSelected([]);setNotice('Nothing changed.');},busy)}
   </View>}
  </>}
 </View>
}
const styles=StyleSheet.create({root:{gap:8,padding:12},row:{flexDirection:'row',gap:10},field:{flex:1,minWidth:0,gap:4},input:{minHeight:44,borderWidth:1,borderColor:'#9995b2',borderRadius:8,paddingHorizontal:10,backgroundColor:'#F7F2FF',color:'#32294A'},control:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:10},disabled:{opacity:.55},results:{gap:8,paddingTop:8},choice:{minHeight:44,justifyContent:'center',paddingVertical:6}});
