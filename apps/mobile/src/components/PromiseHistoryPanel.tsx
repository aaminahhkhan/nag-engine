import {useEffect,useRef,useState} from 'react';
import {Text,View,StyleSheet} from 'react-native';
import {formatProjectDate,parsePromiseHistory,type PromiseHistory} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {StudyAction} from './StudySessionForm';
import {blueHourHome as blue} from '../theme/blueHourHome';

export default function PromiseHistoryPanel({owner,promiseId,title,day}:{owner:string;promiseId:string;title:string;day:string}){
 const [open,setOpen]=useState(false),[result,setResult]=useState<PromiseHistory|null>(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(0);
 useEffect(()=>{++generation.current;setOpen(false);setResult(null);setStatus('');setBusy(false);return()=>{++generation.current};},[owner,promiseId,day]);
 async function load(){
  if(busy||!supabase)return;
  const token=++generation.current;setOpen(true);setBusy(true);setStatus('');setResult(null);
  try{
   const session=await supabase.auth.getSession();
   if(token!==generation.current)return;
   if(session.error||session.data.session?.user.id!==owner){setStatus('Account changed. No results were opened.');return;}
   const {data,error}=await supabase.from('promise_results').select('id,user_id,promise_id,result_date,result,trust_delta')
    .eq('user_id',owner).eq('promise_id',promiseId).order('result_date',{ascending:false}).limit(31);
   const after=await supabase.auth.getSession();
   if(token!==generation.current)return;
   if(after.error||after.data.session?.user.id!==owner){setStatus('Account changed. No results were opened.');return;}
   const parsed=!error&&parsePromiseHistory(data,owner,promiseId);
   if(!parsed){setStatus('Couldn’t verify saved results. Try again.');return;}
   setResult(parsed);
  }catch{if(token===generation.current)setStatus('Couldn’t read your saved results. Try again.');}
  finally{if(token===generation.current)setBusy(false);}
 }
 return <View style={styles.root} testID={'promise-history-'+promiseId}>
  <StudyAction label={open?'Hide saved results':'View saved results'} accessibilityLabel={(open?'Hide saved results for ':'View saved results for ')+title} disabled={busy} onPress={()=>{if(open){++generation.current;setOpen(false);setResult(null);setStatus('');}else void load();}}/>
  {open&&<View style={styles.panel}>
   <Text accessibilityRole="header" style={styles.title}>Saved promise results</Text>
   <Text style={styles.copy}>These are recorded results, not a new evaluation. Missing dates are not assumed broken.</Text>
   {busy&&<Text style={styles.copy}>Opening saved results…</Text>}
   {!!status&&<><Text accessibilityLiveRegion="polite" style={styles.copy}>{status}</Text><StudyAction label="Retry saved results" disabled={busy} onPress={()=>void load()}/></>}
   {result&&<>
    {!result.rows.length&&<Text style={styles.copy}>No saved results for this promise yet.</Text>}
    {result.rows.map(row=><View style={styles.row} key={row.id}>
     <Text style={styles.title}>{formatProjectDate(row.day)} · {row.result==='kept'?'Kept':'Broken'}</Text>
     <Text style={styles.copy}>Recorded trust change: {row.trustDelta>0?'+':''}{row.trustDelta}</Text>
    </View>)}
    {result.more&&<Text style={styles.copy}>Showing latest 30 saved results. Older history is retained in your account export.</Text>}
    <StudyAction label="Refresh saved results" disabled={busy} onPress={()=>void load()}/>
   </>}
  </View>}
 </View>;
}
const styles=StyleSheet.create({root:{gap:6},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,gap:7},
 title:{fontWeight:'700',color:blue.ink,fontSize:14},copy:{color:blue.ink,fontSize:13,lineHeight:19},row:{borderTopWidth:1,borderColor:blue.paperBorder,paddingVertical:6,gap:3}});
