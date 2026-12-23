import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Text,View,StyleSheet} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,parsePromiseHistory,parseHistoryCorrections,type PromiseHistory,type PromiseHistoryRow,type VowCorrection} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {StudyAction} from './StudySessionForm';
import {blueHourHome as blue} from '../theme/blueHourHome';

type Review={row:PromiseHistoryRow;requestId:string};
export default function PromiseHistoryPanel({owner,promiseId,title,day,zone,canCorrect=false,onCorrected,onReviewChange}:{owner:string;promiseId:string;title:string;day:string;zone:string;canCorrect?:boolean;onCorrected?:()=>void;onReviewChange?:(active:boolean)=>void}){
  const styles=usePaletteStyles(paletteBase_styles);

 const [open,setOpen]=useState(false),[result,setResult]=useState<PromiseHistory|null>(null),[corrections,setCorrections]=useState<VowCorrection[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const [review,setReview]=useState<Review|null>(null),[correctionStatus,setCorrectionStatus]=useState('');
 const generation=useRef(0),locked=useRef(false),reviewChanged=useRef(onReviewChange);reviewChanged.current=onReviewChange;
 const clearReview=()=>{setReview(null);reviewChanged.current?.(false);};
 useEffect(()=>{++generation.current;locked.current=false;setOpen(false);setResult(null);setCorrections([]);clearReview();setCorrectionStatus('');setStatus('');setBusy(false);return()=>{++generation.current;reviewChanged.current?.(false);};},[owner,promiseId,day,zone]);
 async function load(){
  if(locked.current||!supabase)return;
  const token=++generation.current;locked.current=true;setOpen(true);setBusy(true);setStatus('');setResult(null);setCorrections([]);clearReview();setCorrectionStatus('');
  try{
   const session=await supabase.auth.getSession();
   if(token!==generation.current)return;
   if(session.error||session.data.session?.user.id!==owner){setStatus('Account changed. No results were opened.');return;}
   const {data,error}=await supabase.from('promise_results').select('id,user_id,promise_id,result_date,result,trust_delta')
    .eq('user_id',owner).eq('promise_id',promiseId).order('result_date',{ascending:false}).limit(31);
   const parsed=!error&&parsePromiseHistory(data,owner,promiseId);
   if(token!==generation.current)return;
   if(!parsed){setStatus('Couldn’t verify saved results. Try again.');return;}
   const ids=parsed.rows.map(row=>row.id);
   const saved=ids.length?await supabase.from('vow_result_corrections').select('id,user_id,promise_id,result_id,result_date,original_result,original_trust_delta,result,trust_delta')
    .eq('user_id',owner).eq('promise_id',promiseId).in('result_id',ids).limit(30):{data:[],error:null};
   const after=await supabase.auth.getSession();
   if(token!==generation.current)return;
   if(after.error||after.data.session?.user.id!==owner){setStatus('Account changed. No results were opened.');return;}
   const parsedCorrections=!saved.error&&parseHistoryCorrections(saved.data,owner,promiseId,parsed.rows);
   if(!parsedCorrections){setStatus('Couldn’t verify saved corrections. Try again.');return;}
   setResult(parsed);setCorrections(parsedCorrections);
  }catch{if(token===generation.current)setStatus('Couldn’t read your saved results. Try again.');}
  finally{if(token===generation.current){locked.current=false;setBusy(false);}}
 }
 async function confirm(){
  if(!supabase||!review||!canCorrect||locked.current)return;
  const token=generation.current,chosen=review,row=chosen.row;
  locked.current=true;setBusy(true);setCorrectionStatus('');
  try{
   const auth=await supabase.auth.getSession();
   if(token!==generation.current)return;
   if(auth.error||auth.data.session?.user.id!==owner){setCorrectionStatus('Account changed. No correction confirmed.');return;}
   const {data,error}=await supabase.rpc('correct_vow_result',{expected_owner:owner,expected_zone:zone,expected_day:day,expected_promise:promiseId,
    expected_result_id:row.id,expected_result:row.result,expected_delta:row.trustDelta,request_id:chosen.requestId});
   const after=await supabase.auth.getSession();
   if(token!==generation.current)return;
   if(after.error||after.data.session?.user.id!==owner){setCorrectionStatus('Account changed. No correction confirmed.');return;}
   const parsed=!error&&parseHistoryCorrections([data],owner,promiseId,[row]);
   if(!parsed||parsed.length!==1||parsed[0].id!==chosen.requestId){setCorrectionStatus('Could not confirm the correction. Retry this review or refresh saved results.');return;}
   setCorrections(before=>[...before.filter(c=>c.resultId!==row.id),parsed[0]]);clearReview();setCorrectionStatus('Correction saved. The original result is still recorded.');onCorrected?.();
  }catch{if(token===generation.current)setCorrectionStatus('Could not confirm the correction. Retry this review or refresh saved results.');}
  finally{if(token===generation.current){locked.current=false;setBusy(false);}}
 }
 return <View style={styles.root} testID={'promise-history-'+promiseId}>
  <StudyAction label={open?'Hide saved results':'View saved results'} accessibilityLabel={(open?'Hide saved results for ':'View saved results for ')+title} disabled={busy} onPress={()=>{if(open){++generation.current;setOpen(false);setResult(null);setCorrections([]);clearReview();setCorrectionStatus('');setStatus('');}else void load();}}/>
  {open&&<View style={styles.panel}>
   <Text accessibilityRole="header" style={styles.title}>Saved promise results</Text>
   <Text style={styles.copy}>These are recorded results, not a new evaluation. Missing dates are not assumed broken.</Text>
   {busy&&<Text style={styles.copy}>{review?'Checking correction…':'Opening saved results…'}</Text>}
   {!!status&&<><Text accessibilityLiveRegion="polite" style={styles.copy}>{status}</Text><StudyAction label="Retry saved results" disabled={busy} onPress={()=>void load()}/></>}
   {!!correctionStatus&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{correctionStatus}</Text>}
   {result&&<>
    {!result.rows.length&&<Text style={styles.copy}>No saved results for this promise yet.</Text>}
    {result.rows.map(row=>{
     const correction=corrections.find(c=>c.resultId===row.id);
     return <View style={styles.row} key={row.id}>
      <Text style={styles.title}>{formatProjectDate(row.day)} · {row.result==='kept'?'Kept':'Broken'}</Text>
      <Text style={styles.copy}>Recorded trust change: {row.trustDelta>0?'+':''}{row.trustDelta}</Text>
      {correction&&<View style={styles.corrected}><Text style={styles.title}>Corrected to {correction.result==='kept'?'Kept':'Broken'}</Text>
       <Text style={styles.copy}>Correction trust change: {correction.trustDelta}. Original result retained.</Text></View>}
      {canCorrect&&row.day===day&&!correction&&row.trustDelta>=0&&row.trustDelta<=1&&!review&&<StudyAction label="Correct today’s check-in" disabled={busy} onPress={()=>{reviewChanged.current?.(true);setReview({row,requestId:Crypto.randomUUID()});setCorrectionStatus('');}}/>}
      {review?.row.id===row.id&&<View style={styles.corrected}>
       <Text style={styles.title}>Change today’s result to {row.result==='kept'?'Broken':'Kept'}?</Text>
       <Text style={styles.copy}>One correction is available today. It keeps the original result, never grants extra Trust, and can only undo a point this check-in already earned.</Text>
       <StudyAction label="Confirm correction" disabled={busy||!canCorrect} onPress={()=>void confirm()}/>
       <StudyAction label="Keep original result" disabled={busy} onPress={()=>{clearReview();setCorrectionStatus('');}}/>
      </View>}
     </View>;
    })}
    {result.more&&<Text style={styles.copy}>Showing latest 30 saved results. Older history is retained in your account export.</Text>}
    <StudyAction label="Refresh saved results" disabled={busy} onPress={()=>void load()}/>
   </>}
  </View>}
 </View>;
}
const styles=StyleSheet.create({root:{gap:6},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,gap:7},
 title:{fontWeight:'700',color:blue.ink,fontSize:14},copy:{color:blue.ink,fontSize:13,lineHeight:19},row:{borderTopWidth:1,borderColor:blue.paperBorder,paddingVertical:6,gap:3},
 corrected:{borderRadius:6,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:'#eee8f7',padding:8,gap:6}});

const paletteBase_styles=styles;
