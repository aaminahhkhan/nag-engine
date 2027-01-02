import {useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,parsePromiseRecentEvidence,type PromiseRecentEvidence,type PromiseEvidenceRow} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {StudyAction} from './StudySessionForm';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {usePaletteStyles} from '../theme/PlayerPalette';

function details(row:PromiseEvidenceRow):string{
 switch(row.kind){
  case 'task_records': return row.completed+' of '+row.observed+' matching saved task records show a qualifying completion.'+(row.unknown?' '+row.unknown+' completion time'+(row.unknown===1?' is':'s are')+' unknown.':'')+(row.target!==null?' Reviewed target: '+row.target+'.':'')+(row.expectedSlots!==null?' Reviewed routine dates: '+row.expectedSlots+'.':'');
  case 'prayer_records':return row.completed+' of '+row.observed+' saved prayer records contain a qualifying mark.'+(row.unknown?' '+row.unknown+' mark'+(row.unknown===1?' needs':'s need')+' timing clarification.':'')+' Saved rule: '+row.target+' prayer'+(row.target===1?'':'s')+'.';
  case 'voluntary':return 'No voluntary check-in was saved for this date.';
  case 'window_open':return 'The saved prayer window is not settled yet.';
  case 'rule_changed':return 'The original schedule or time zone cannot be verified for this period.';
  case 'not_due':return 'The reviewed rule did not have a full eligible period here.';
  case 'no_records':return 'No matching source records were saved. This is not evidence of a missed promise.';
  default:return 'There is not enough saved evidence to review this period.';
 }
}
export default function RecentPromiseEvidencePanel({owner,promiseId,day,zone,disabled=false}:{owner:string;promiseId:string;day:string;zone:string;disabled?:boolean}){
 const styles=usePaletteStyles(base);
 const [open,setOpen]=useState(false),[snapshot,setSnapshot]=useState<PromiseRecentEvidence|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const generation=useRef(0),lock=useRef(false);
 useEffect(()=>{++generation.current;lock.current=false;setOpen(false);setSnapshot(null);setBusy(false);setError('');return()=>{++generation.current;lock.current=false;};},[owner,promiseId,day,zone]);
 async function read(){
  if(lock.current||disabled||!supabase)return;
  const g=++generation.current;lock.current=true;setOpen(true);setSnapshot(null);setBusy(true);setError('');
  try{
   const before=await supabase.auth.getSession();
   if(g!==generation.current)return;
   if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
   const {data,error:readError}=await supabase.rpc('review_promise_recent_evidence',{expected_owner:owner,expected_zone:zone,expected_day:day,expected_promise:promiseId});
   const after=await supabase.auth.getSession();
   if(g!==generation.current)return;
   const parsed=!readError&&!after.error&&after.data.session?.user.id===owner?parsePromiseRecentEvidence(data,owner,promiseId,day,zone):null;
   if(!parsed)throw Error('Unverified evidence');
   setSnapshot(parsed);
  }catch{if(g===generation.current)setError('Couldn’t verify previous dates for this account. No results or Trust were changed.');}
  finally{if(g===generation.current){lock.current=false;setBusy(false);}}
 }
 return <View style={styles.root} testID={'promise-recent-evidence-'+promiseId}>
  <StudyAction label={open?'Hide unrecorded dates':'Review unrecorded dates'} disabled={disabled||busy} onPress={()=>{if(open){++generation.current;lock.current=false;setOpen(false);setSnapshot(null);setError('');}else void read();}}/>
  {open&&<View style={styles.panel}>
   <Text accessibilityRole="header" style={styles.title}>Previous dates without a saved result</Text>
   <Text style={styles.copy}>This shows currently saved source records, not a new promise evaluation. Missing dates do not count as broken. Reviewing never changes your Trust or history.</Text>
   {busy&&<Text accessibilityLiveRegion="polite" style={styles.copy}>Checking your saved records…</Text>}
   {!!error&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{error}</Text>}
   {snapshot&&<>
    <Text style={styles.copy}>{snapshot.mode==='weekly'?'Up to four completed weeks.':snapshot.mode==='daily'?'Up to fourteen past dates.':'This promise is not checked as a daily or weekly rule.'} Current profile calendar: {zone}.</Text>
    {snapshot.mode!=='none'&&!snapshot.rows.length&&<Text style={styles.copy}>No unrecorded dates in this review window.</Text>}
    {snapshot.rows.map(row=><View key={row.endDay} style={styles.row}>
      <Text style={styles.title}>{row.startDay===row.endDay?formatProjectDate(row.endDay):formatProjectDate(row.startDay)+' – '+formatProjectDate(row.endDay)}</Text>
      <Text style={styles.tag}>No saved result</Text><Text style={styles.copy}>{details(row)}</Text>
    </View>)}
   </>}
   {!busy&&<StudyAction label="Refresh unrecorded dates" disabled={disabled} onPress={()=>void read()}/>}
  </View>}
 </View>;
}
const base=StyleSheet.create({root:{gap:7},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,gap:8},title:{fontWeight:'700',color:blue.ink,fontSize:14},copy:{color:blue.ink,fontSize:13,lineHeight:19},tag:{fontWeight:'700',color:blue.ink,fontSize:12},row:{borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:8,gap:4}});
