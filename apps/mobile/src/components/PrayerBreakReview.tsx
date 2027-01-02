import {useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {preparePrayerBreak,samePrayerBreakWindow,applyReviewedProtectedTime,PRAYER_LABELS,profileDayKey,type PrayerBreakDraft,type PrayerBreakInput,type PrayerOccurrenceItem,type NamedStudyBlock,type SlotCommitment} from '@foundation/core';
import type {useProtectedTime} from '../lib/useProtectedTime';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as artBase} from '../theme/blueHourButtons';
import {agendaReview as reviewBase} from '../theme/blueHourAgendaReview';
import BlueHourHeader from './BlueHourHeader';

type Props={draft:PrayerBreakDraft;owner:string;today:string;zone:string;now:Date;row:PrayerOccurrenceItem|null;ready:boolean;
 plan:ReturnType<typeof useProtectedTime>;blocks:NamedStudyBlock[];tasks:SlotCommitment[];onBack:()=>void;
 onVerify:(day:string)=>Promise<{row:PrayerOccurrenceItem;tasks:SlotCommitment[]}|null>};
type Review={input:PrayerBreakInput;start:string;end:string};
export default function PrayerBreakReview(props:Props){
 const review=usePaletteStyles(reviewBase),art=usePaletteStyles(artBase),styles=usePaletteStyles(base);
 const [day,setDay]=useState(props.today),[time,setTime]=useState(''),[minutes,setMinutes]=useState(''),[candidate,setCandidate]=useState<Review|null>(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const latest=useRef(props);latest.current=props;
 const live=useRef(true),lock=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const draft=props.draft,w=draft.window;
 const valid=(p:Props)=>p.ready&&p.owner===draft.owner&&p.today===draft.reviewedDay&&p.zone===w.zone&&
  profileDayKey(new Date(),p.zone)===p.today&&!!p.row&&samePrayerBreakWindow(w,p.row);
 const label=(at:string)=>new Date(at).toLocaleString('en-GB',{timeZone:w.zone,day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const action=(label:string,fn:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" disabled={disabled||busy} onPress={fn}
  style={[art.tile,styles.button,primary&&art.primary,(disabled||busy)&&styles.disabled]}><Text style={art.label}>{label}</Text></Pressable>;
 const setInput=(write:(value:string)=>void,value:string)=>{write(value);setCandidate(null);setNotice('');};
 function preview(){
  const p=latest.current;
  if(!valid(p)||!p.row){setNotice('The saved prayer window is unavailable. Return to Agenda and refresh it.');return;}
  if(!/^\d+$/.test(minutes.trim())){setNotice('Enter your own whole-minute duration.');return;}
  const input={id:Crypto.randomUUID(),day:day.trim(),time:time.trim(),minutes:Number(minutes)};
  const checked=preparePrayerBreak(draft,input,{owner:p.owner,today:p.today,zone:p.zone,now:new Date(),row:p.row,entries:p.plan.rows,blocks:p.blocks,tasks:p.tasks});
  if('error'in checked){setNotice(checked.error);return;}
  setCandidate({input,start:checked.start,end:checked.end});setNotice('');
 }
 async function save(){
  if(!candidate||lock.current)return;
  const origin=latest.current,c=candidate;
  if(!valid(origin)){setNotice('The saved prayer window changed. Reopen the review.');return;}
  lock.current=true;setBusy(true);setNotice('');
  try{
   const fresh=await origin.onVerify(c.input.day);
   const p=latest.current;
   if(!live.current)return;
   if(!fresh||!p.row||!valid(p)||!samePrayerBreakWindow(w,fresh.row)){setNotice('Could not verify the current prayer window and Agenda. Nothing was reserved.');return;}
   const checked=preparePrayerBreak(draft,c.input,{owner:p.owner,today:p.today,zone:p.zone,now:new Date(),row:fresh.row,entries:p.plan.rows,blocks:p.blocks,tasks:fresh.tasks});
   if('error'in checked){setNotice(checked.error);return;}
   if(checked.start!==c.start||checked.end!==c.end){setNotice('The reviewed time changed. Review again.');return;}
   const signature=JSON.stringify(p.blocks),rows=p.plan.rows;
   const guard=()=>live.current&&valid(latest.current)&&latest.current.plan.rows===rows&&JSON.stringify(latest.current.blocks)===signature;
   let changed=false;
   const ok=await p.plan.write(before=>{
    if(!guard())return before;
    const next=applyReviewedProtectedTime(before,null,checked.entry);
    if(!next)return before;changed=true;return next;
   },guard);
   if(!live.current)return;
   if(!ok||!changed){setNotice('Your saved commitments changed. Review again; nothing new was reserved.');return;}
   setCandidate(null);setNotice('Prayer break reserved in protected time. No prayer was marked and no alert was created.');
  }catch{if(live.current)setNotice('Could not confirm the saved schedule. Nothing new was reserved.');}
  finally{lock.current=false;if(live.current)setBusy(false);}
 }
 return <View testID="prayer-break-review" style={[review.root,{flex:1}]}>
  <BlueHourHeader title="Prayer break" back={{label:'Agenda',onPress:props.onBack,disabled:busy}}/>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
   <View style={review.panel}>
    <Text accessibilityRole="header" style={review.heading}>Make time for {PRAYER_LABELS[w.prayer]}</Text>
    <Text style={review.body}>Saved prayer window: {label(w.startsAt)} – {label(w.endsAt)} · {w.zone}</Text>
    <Text style={review.body}>Choose your own start and duration inside this window. X keeps that time free of suggested work. This is a private planning reservation, not a prayer mark or a new alarm.</Text>
    {!valid(props)&&<Text accessibilityLiveRegion="polite" style={review.body}>The verified calendar or saved commitments are not available. Return to Agenda to refresh.</Text>}
    <Text style={review.body}>Date (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Prayer break date" style={styles.input} value={day} maxLength={10} editable={!busy} onChangeText={v=>setInput(setDay,v)}/>
    <View style={styles.row}>
      <View style={styles.field}><Text style={review.body}>Start (24-hour)</Text><TextInput accessibilityLabel="Prayer break start" style={styles.input} placeholder="HH:MM" maxLength={5} value={time} editable={!busy} onChangeText={v=>setInput(setTime,v)}/></View>
      <View style={styles.field}><Text style={review.body}>Minutes</Text><TextInput accessibilityLabel="Prayer break minutes" style={styles.input} maxLength={4} keyboardType="number-pad" value={minutes} editable={!busy} onChangeText={v=>setInput(setMinutes,v)}/></View>
    </View>
    {action('Review prayer break',preview,!valid(props),true)}
   </View>
   {candidate&&<View style={review.panel} testID="prayer-break-confirm">
    <Text accessibilityRole="header" style={review.heading}>Review your protected time</Text>
    <Text style={review.body}>{label(candidate.start)} – {label(candidate.end)} · {candidate.input.minutes} min</Text>
    <Text style={review.body}>This stays on this device in the original zone. It won't change a prayer result or any XP, Coins or Trust.</Text>
    {action('Reserve this break',()=>void save(),!valid(props),true)}
    {action('Cancel review',()=>{setCandidate(null);setNotice('Nothing was reserved.');})}
   </View>}
   {!!notice&&<View style={review.panel}><Text accessibilityLiveRegion="polite" style={review.body}>{notice}</Text></View>}
  </ScrollView>
 </View>;
}
const base=StyleSheet.create({content:{padding:12,gap:12,paddingBottom:26},input:{minHeight:44,borderWidth:1,borderColor:'#9995b2',borderRadius:8,paddingHorizontal:10,backgroundColor:'#F7F2FF',color:'#32294A'},row:{flexDirection:'row',gap:8},field:{flex:1,minWidth:0,gap:4},button:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:10},disabled:{opacity:.55}});
