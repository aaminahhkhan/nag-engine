import {useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,parseHistoricalPromiseReview,parseHistoricalPromiseReceipt,type HistoricalPromiseCandidate} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {StudyAction} from './StudySessionForm';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Props={owner:string;promiseId:string;day:string;zone:string;disabled:boolean;onReviewChange:(open:boolean)=>void;onSaved?:()=>void};
export default function HistoricalOneOffPromisePanel({owner,promiseId,day,zone,disabled,onReviewChange,onSaved}:Props){
 const styles=usePaletteStyles(base);
 const [open,setOpen]=useState(false),[candidate,setCandidate]=useState<HistoricalPromiseCandidate|null>(null),[request,setRequest]=useState<string|null>(null),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
 const generation=useRef(0),lock=useRef(false),changed=useRef(onReviewChange),saved=useRef(onSaved);changed.current=onReviewChange;saved.current=onSaved;
 const [resolved,setResolved]=useState(false);
 useEffect(()=>{++generation.current;lock.current=false;setOpen(false);setCandidate(null);setRequest(null);setResolved(false);setBusy(false);setStatus('');return()=>{++generation.current;changed.current(false);};},[owner,promiseId,day,zone]);
 const close=()=>{if(lock.current)return;++generation.current;setOpen(false);setCandidate(null);setRequest(null);setStatus('');changed.current(false);};
 async function review(){
  if(disabled||lock.current||!supabase)return;
  const g=++generation.current;lock.current=true;setBusy(true);setOpen(true);setCandidate(null);setRequest(null);setStatus('');changed.current(true);
  try{
   const before=await supabase.auth.getSession();if(g!==generation.current)return;
   if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
   const {data,error}=await supabase.rpc('review_missed_one_off_promise',{expected_owner:owner,expected_zone:zone,expected_day:day,expected_promise:promiseId});
   const after=await supabase.auth.getSession();if(g!==generation.current)return;
   const parsed=!error&&!after.error&&after.data.session?.user.id===owner?parseHistoricalPromiseReview(data,owner,promiseId,day,zone):null;
   if(!parsed)throw Error('Unverified review');
   if(!parsed.candidate){setStatus('No eligible saved completion from an older closed day was found. Nothing was marked.');return;}
   setCandidate(parsed.candidate);setRequest(Crypto.randomUUID());
  }catch{if(g===generation.current)setStatus('Couldn’t verify the past task record. Nothing was marked.');}
  finally{if(g===generation.current){lock.current=false;setBusy(false);}}
 }
 async function confirm(){
  if(!candidate||!request||disabled||lock.current||!supabase)return;
  const g=generation.current,evidence=candidate,requestId=request;
  lock.current=true;setBusy(true);setStatus('');
  try{
   const before=await supabase.auth.getSession();if(g!==generation.current)return;
   if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
   const {data,error}=await supabase.rpc('confirm_missed_one_off_promise',{expected_owner:owner,expected_zone:zone,expected_day:day,expected_promise:promiseId,p_request_id:requestId,p_evidence:evidence});
   const after=await supabase.auth.getSession();if(g!==generation.current)return;
   const result=!error&&!after.error&&after.data.session?.user.id===owner?parseHistoricalPromiseReceipt(data,requestId,evidence):null;
   if(result==='changed'){setCandidate(null);setRequest(null);setStatus('The saved task or promise changed. No result was added by this review.');return;}
   if(result!=='saved')throw Error('Unverified result');
   setCandidate(null);setRequest(null);setResolved(true);setStatus('Past completion recorded as kept. No Trust or rewards changed.');changed.current(false);saved.current?.();
  }catch{if(g===generation.current)setStatus('Couldn’t confirm the result. Retry this exact review or refresh your saved promises.');}
  finally{if(g===generation.current){lock.current=false;setBusy(false);}}
 }
 return <View style={styles.root} testID={'historical-one-off-'+promiseId}>
  {!open&&<StudyAction label="Check an older completed task" disabled={disabled||busy} onPress={()=>void review()}/>}
  {open&&<View style={styles.panel}>
   <Text accessibilityRole="header" style={styles.title}>A task finished while you were away?</Text>
   <Text style={styles.copy}>Check the exact saved one-off completion from an older closed day. You can record it as kept with zero Trust, XP or Coins. Missing or conflicting evidence is never marked broken here.</Text>
   {busy&&<Text accessibilityLiveRegion="polite" style={styles.copy}>Checking saved evidence…</Text>}
   {!!status&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{status}</Text>}
   {candidate&&<View style={styles.evidence}>
    <Text style={styles.title}>{candidate.task_title}</Text>
    <Text style={styles.copy}>Saved task date: {formatProjectDate(candidate.source_day)}</Text>
    <Text style={styles.copy}>Completed: {new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(candidate.completed_at))} · {zone}</Text>
    <Text style={styles.copy}>{candidate.rule==='deadline'?'The saved completion was before or at your reviewed deadline.':'The exact selected task was saved as done.'} Confirming ends this one-off promise and keeps a historical record, without adding Trust or changing the task.</Text>
    <StudyAction label="Record past completion as kept" disabled={disabled||busy} onPress={()=>void confirm()}/>
   </View>}
   {!candidate&&!busy&&!resolved&&<StudyAction label="Review older completed task again" disabled={disabled} onPress={()=>void review()}/>}
   <StudyAction label={resolved?'Close review':'Keep existing promise record'} disabled={busy} onPress={close}/>
  </View>}
 </View>;
}
const base=StyleSheet.create({root:{gap:6},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:10,gap:8},evidence:{backgroundColor:'#eee8f7',borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:10,gap:7},title:{fontWeight:'700',color:blue.ink,fontSize:14},copy:{color:blue.ink,fontSize:13,lineHeight:19}});
