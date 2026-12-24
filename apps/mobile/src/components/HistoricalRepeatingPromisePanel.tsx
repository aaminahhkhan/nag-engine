import {useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,parseRepeatingPromiseList,parseRepeatingPromiseReview,parseRepeatingPromiseReceipt,type RepeatingPromiseDate,type RepeatingPromiseCandidate,parsePrayerPromiseList,parsePrayerPromiseReview,parsePrayerPromiseReceipt,type PrayerPromiseDate,type PrayerPromiseCandidate} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {StudyAction} from './StudySessionForm';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {usePaletteStyles} from '../theme/PlayerPalette';

type DateRow=RepeatingPromiseDate|PrayerPromiseDate;
type Candidate=RepeatingPromiseCandidate|PrayerPromiseCandidate;
const isPrayerDate=(row:DateRow):row is PrayerPromiseDate=>['all_prayers','marked','in_window'].includes(row.rule);
type Props={prayer?:boolean;owner:string;promiseId:string;day:string;zone:string;disabled:boolean;onReviewChange:(open:boolean)=>void;onSaved:()=>void};
const period=(row:DateRow)=>row.source_start===row.source_day?formatProjectDate(row.source_day):formatProjectDate(row.source_start)+' – '+formatProjectDate(row.source_day);
export default function HistoricalRepeatingPromisePanel({owner,promiseId,day,zone,disabled,onReviewChange,onSaved,prayer=false}:Props){
 const styles=usePaletteStyles(base);
 const formatTime=(value:string)=>new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(value));
 const [open,setOpen]=useState(false),[dates,setDates]=useState<DateRow[]|null>(null),[limit,setLimit]=useState(6);
 const [candidate,setCandidate]=useState<Candidate|null>(null),[request,setRequest]=useState<string|null>(null),[rowLimit,setRowLimit]=useState(6);
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(''),[uncertain,setUncertain]=useState(false);
 const gen=useRef(0),lock=useRef(false),changed=useRef(onReviewChange),saved=useRef(onSaved);
 changed.current=onReviewChange;saved.current=onSaved;
 useEffect(()=>{++gen.current;lock.current=false;setOpen(false);setDates(null);setCandidate(null);setRequest(null);setStatus('');setBusy(false);setUncertain(false);return()=>{++gen.current;changed.current(false);};},[owner,promiseId,day,zone]);
 const close=()=>{if(lock.current)return;++gen.current;setOpen(false);setDates(null);setCandidate(null);setRequest(null);setStatus('');setUncertain(false);changed.current(false);};
 const session=async()=>{const a=await supabase?.auth.getSession();return !!a&&!a.error&&a.data.session?.user.id===owner;};
 const args={expected_owner:owner,expected_zone:zone,expected_day:day,expected_promise:promiseId};
 async function list(){
  if(disabled||lock.current||!supabase)return;
  const g=++gen.current;lock.current=true;setOpen(true);changed.current(true);setBusy(true);setDates(null);setLimit(6);setCandidate(null);setRequest(null);setStatus('');setUncertain(false);
  try{
   if(!await session()||g!==gen.current)throw Error('Account changed');
   const {data,error}=await supabase.rpc(prayer?'list_missed_prayer_promise_dates':'list_missed_repeating_promise_dates',args);
   const after=await session();if(g!==gen.current)return;if(!after)throw Error('Account changed');
   const rows=!error?(prayer?parsePrayerPromiseList:parseRepeatingPromiseList)(data,owner,promiseId,day,zone):null;if(!rows)throw Error('Unverified dates');
   setDates(rows);
  }catch{if(g===gen.current)setStatus('Couldn’t verify older dates. No promise result or Trust was changed.');}
  finally{if(g===gen.current){lock.current=false;setBusy(false);}}
 }
 async function review(selected:DateRow){
  if(disabled||lock.current||!supabase)return;
  const g=++gen.current;lock.current=true;setBusy(true);setCandidate(null);setRequest(null);setStatus('');setUncertain(false);
  try{
   if(!await session()||g!==gen.current)throw Error('Account changed');
   const {data,error}=await supabase.rpc(prayer?'review_missed_prayer_promise':'review_missed_repeating_promise',{...args,p_source_day:selected.source_day});
   const after=await session();if(g!==gen.current)return;if(!after)throw Error('Account changed');
   const result=!error?(isPrayerDate(selected)?parsePrayerPromiseReview(data,owner,promiseId,day,zone,selected):parseRepeatingPromiseReview(data,owner,promiseId,day,zone,selected)):null;
   if(!result?.candidate){setDates(null);setStatus('The saved evidence may have changed. Refresh older dates before recording anything.');return;}
   setCandidate(result.candidate);setRowLimit(6);setRequest(Crypto.randomUUID());
  }catch{if(g===gen.current)setStatus('Couldn’t verify that exact period. Nothing was marked.');}
  finally{if(g===gen.current){lock.current=false;setBusy(false);}}
 }
 async function confirm(){
  if(disabled||lock.current||!supabase||!candidate||!request)return;
  const g=gen.current,evidence=candidate,id=request;lock.current=true;setBusy(true);setStatus('');
  try{
   if(!await session()||g!==gen.current)throw Error('Account changed');
   const {data,error}=await supabase.rpc(prayer?'confirm_missed_prayer_promise':'confirm_missed_repeating_promise',{...args,p_request_id:id,p_evidence:evidence});
   const after=await session();if(g!==gen.current)return;if(!after)throw Error('Account changed');
   const outcome=!error?(evidence.kind==='prayer_period'?parsePrayerPromiseReceipt(data,id,evidence):parseRepeatingPromiseReceipt(data,id,evidence)):null;
   if(outcome==='changed'){setDates(null);setCandidate(null);setRequest(null);setUncertain(false);setStatus('This period or its saved records changed. Refresh older dates; no result was added by this review.');return;}
   if(outcome!=='saved')throw Error('Unverified receipt');
   setDates(previous=>previous?.filter(x=>x.source_day!==evidence.source_day)??null);setCandidate(null);setRequest(null);setUncertain(false);
   setStatus('Recorded '+period(evidence)+' as kept. Your promise continues. No Trust, XP or Coins changed.');saved.current();
  }catch{if(g===gen.current){setUncertain(true);setStatus('Couldn’t verify the save. It may already be recorded. Retry this exact review or close and check saved results.');}}
  finally{if(g===gen.current){lock.current=false;setBusy(false);}}
 }
 return <View style={styles.root} testID={(prayer?'historical-prayer-':'historical-repeating-')+promiseId}>
  {!open&&<StudyAction label={prayer?'Check older saved prayer marks':'Check older completed promise periods'} disabled={disabled||busy} onPress={()=>void list()}/>}
  {open&&<View style={styles.panel}>
   <Text accessibilityRole="header" style={styles.title}>{prayer?'Older saved prayer marks':'Older work, still worth remembering'}</Text>
   <Text style={styles.copy}>{prayer?'Review an older prayer day after its saved windows have ended. Saved marks are not proof of worship. No Trust, XP or Coins change. Unclear dates stay unrecorded.':'Review saved work from an older closed day or week. Record it as kept if it is right. No Trust, XP or Coins change. Unclear dates stay unrecorded; recent periods use the usual check.'}</Text>
   {busy&&<Text accessibilityLiveRegion="polite" style={styles.copy}>Checking saved records…</Text>}
   {!!status&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{status}</Text>}
   {!candidate&&dates&&<>
    {!dates.length&&<Text style={styles.copy}>No eligible older completed periods were found in this review window.</Text>}
    {dates.slice(0,limit).map(row=><View style={styles.dateRow} key={row.source_day}>
     <Text style={styles.title}>{period(row)}</Text>
     <Text style={styles.copy}>{row.completed} {prayer?'saved prayer mark':'verified completion'}{row.completed===1?'':'s'} · Target {row.target}</Text>
     <StudyAction label={'Review period ending '+row.source_day} disabled={disabled||busy} onPress={()=>void review(row)}/>
    </View>)}
    {limit<dates.length&&<StudyAction label="Show more older periods" disabled={disabled||busy} onPress={()=>setLimit(n=>n+6)}/>}
   </>}
   {candidate&&<View style={styles.evidence} testID="repeating-promise-exact-review">
    <Text style={styles.title}>{period(candidate)} · {candidate.completed} / {candidate.target} {prayer?'saved marks':'verified'}</Text>
    {candidate.kind==='repeating_task'&&candidate.rule_details&&<Text style={styles.copy}>{candidate.rule_details.task_title}{candidate.rule_details.deadline_clock?' · By '+candidate.rule_details.deadline_clock+' '+zone:''}</Text>}
    {candidate.kind==='prayer_period'?<>
      <Text style={styles.copy}>{candidate.rule==='in_window'?'Selected prayer marked inside its saved window.':candidate.rule==='marked'?'Selected prayer marked, including a late mark.':'All five prayers have saved marks.'} These are saved records, not proof of worship.</Text>
      {candidate.marks.map(row=><View key={row.occurrence_id} style={styles.dateRow}>
        <Text style={styles.title}>{row.prayer.charAt(0).toUpperCase()+row.prayer.slice(1)} · {row.within_window?'Within window':'Marked late'}</Text>
        <Text style={styles.copy}>Window: {formatTime(row.window_start)} – {formatTime(row.window_end)} · {zone}</Text>
        <Text style={styles.copy}>Saved mark: {formatTime(row.marked_at)}</Text>
      </View>)}
    </>:<>
    <Text style={styles.copy}>Saved completion times match the closed period. Task names below are their current saved names.</Text>
    {candidate.completions.slice(0,rowLimit).map(row=><View key={row.occurrence_id} style={styles.dateRow}>
     <Text style={styles.title}>{row.task_title}</Text>
     <Text style={styles.copy}>{new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(row.completed_at))} · {zone}</Text>
    </View>)}
    {rowLimit<candidate.completions.length&&<StudyAction label="Show more verified completions" disabled={busy} onPress={()=>setRowLimit(n=>n+6)}/>}
    </>}
    <Text style={styles.copy}>This adds a kept history entry only. Your promise continues.</Text>
    <StudyAction label={uncertain?'Retry exact saved period':'Record older period as kept'} disabled={disabled||busy} onPress={()=>void confirm()}/>
    {!uncertain&&<StudyAction label="Back to older dates" disabled={busy} onPress={()=>{setCandidate(null);setRequest(null);setStatus('');}}/>}
   </View>}
   {!candidate&&!busy&&<StudyAction label="Refresh older completed periods" disabled={disabled} onPress={()=>void list()}/>}
   <StudyAction label="Close older period review" disabled={busy} onPress={close}/>
  </View>}
 </View>;
}
const base=StyleSheet.create({root:{gap:6},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:10,gap:8},evidence:{backgroundColor:'#eee8f7',borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:10,gap:7},dateRow:{borderTopWidth:1,borderColor:blue.paperBorder,paddingVertical:6,gap:4},title:{fontWeight:'700',color:blue.ink,fontSize:14},copy:{color:blue.ink,fontSize:13,lineHeight:19}});
