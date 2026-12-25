import SavedTaskPromiseComparisonPanel from './SavedTaskPromiseComparisonPanel';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Text,View,Pressable,StyleSheet} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,parsePromiseHistory,parseHistoryCorrections,eligibleOlderVowDay,parseOlderVowCorrectionReceipt,parsePrayerEvidenceReview,parsePrayerEvidenceCorrections,type PrayerEvidenceReview,type PrayerEvidenceCorrection,type PromiseHistory,type PromiseHistoryRow,type VowCorrection} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {StudyAction} from './StudySessionForm';
import RecentPromiseEvidencePanel from './RecentPromiseEvidencePanel';
import {blueHourHome as blue} from '../theme/blueHourHome';

const HISTORY_PAGE_SIZE=10;
type PageCursor=string|null;
function HistoryRowAction({label,accessibilityLabel,disabled,onPress}:{label:string;accessibilityLabel:string;disabled:boolean;onPress:()=>void}){
 const styles=usePaletteStyles(paletteBase_styles);
 return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
  style={({pressed})=>[styles.rowAction,disabled&&styles.disabled,pressed&&styles.rowActionPressed]}><Text style={styles.rowActionText}>{label}</Text></Pressable>;
}
type Review={row:PromiseHistoryRow;requestId:string;prayer?:PrayerEvidenceReview;olderVow?:true};
export default function PromiseHistoryPanel({owner,promiseId,title,day,zone,refreshVersion=0,canCorrect=false,canCorrectPastVow=false,taskEvidence=false,canReviewTask=false,onAgendaHistory,prayerEvidence=false,canReviewPrayer=false,weekly=false,recentEvidence=false,onCorrected,onReviewChange}:{owner:string;promiseId:string;title:string;day:string;zone:string;refreshVersion?:number;canCorrect?:boolean;canCorrectPastVow?:boolean;taskEvidence?:boolean;canReviewTask?:boolean;onAgendaHistory?:(date:string)=>void;prayerEvidence?:boolean;canReviewPrayer?:boolean;weekly?:boolean;recentEvidence?:boolean;onCorrected?:()=>void;onReviewChange?:(active:boolean)=>void}){
  const styles=usePaletteStyles(paletteBase_styles);

 const [pageCursors,setPageCursors]=useState<PageCursor[]>([null]);
 const [open,setOpen]=useState(false),[result,setResult]=useState<PromiseHistory|null>(null),[corrections,setCorrections]=useState<VowCorrection[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const [prayerCorrections,setPrayerCorrections]=useState<PrayerEvidenceCorrection[]>([]);
 const [taskComparison,setTaskComparison]=useState<string|null>(null);
 const [review,setReview]=useState<Review|null>(null),[correctionStatus,setCorrectionStatus]=useState('');
 const generation=useRef(0),locked=useRef(false),reviewChanged=useRef(onReviewChange);reviewChanged.current=onReviewChange;
 const clearReview=()=>{setTaskComparison(null);setReview(null);reviewChanged.current?.(false);};
 const previousVersion=useRef(refreshVersion);useEffect(()=>{if(previousVersion.current===refreshVersion||locked.current||review||taskComparison)return;previousVersion.current=refreshVersion;if(open)void load();},[refreshVersion,busy,open,review,taskComparison]);
 useEffect(()=>{++generation.current;locked.current=false;setOpen(false);setPageCursors([null]);setResult(null);setCorrections([]);setPrayerCorrections([]);clearReview();setCorrectionStatus('');setStatus('');setBusy(false);return()=>{++generation.current;reviewChanged.current?.(false);};},[owner,promiseId,day,zone]);
 async function load(cursors:PageCursor[]=pageCursors){
  if(locked.current||!supabase||review||taskComparison)return;
  const token=++generation.current;locked.current=true;setPageCursors(cursors);setOpen(true);setBusy(true);setStatus('');setResult(null);setCorrections([]);setPrayerCorrections([]);clearReview();setCorrectionStatus('');
  try{
   const session=await supabase.auth.getSession();
   if(token!==generation.current)return;
   if(session.error||session.data.session?.user.id!==owner){setStatus('Account changed. No results were opened.');return;}
   const before=cursors[cursors.length-1];
   let query=supabase.from('promise_results').select('id,user_id,promise_id,result_date,result,trust_delta,recovery_evidence')
    .eq('user_id',owner).eq('promise_id',promiseId).order('result_date',{ascending:false}).limit(HISTORY_PAGE_SIZE+1);
   if(before)query=query.lt('result_date',before);
   const {data,error}=await query;
   const parsed=!error&&parsePromiseHistory(data,owner,promiseId,{before:before??undefined,pageSize:HISTORY_PAGE_SIZE});
   if(token!==generation.current)return;
   if(!parsed){setStatus('Couldn’t verify saved results. Try again.');return;}
   const ids=parsed.rows.map(row=>row.id);
   const saved=ids.length?await supabase.from('vow_result_corrections').select('id,user_id,promise_id,result_id,result_date,original_result,original_trust_delta,result,trust_delta,personal_review_day')
    .eq('user_id',owner).eq('promise_id',promiseId).in('result_id',ids).limit(30):{data:[],error:null};
   const prayerSaved=prayerEvidence&&ids.length?await supabase.from('prayer_promise_corrections').select('id,user_id,promise_id,result_id,result_date,original_result,original_trust_delta,result,trust_delta')
    .eq('user_id',owner).eq('promise_id',promiseId).in('result_id',ids).limit(30):{data:[],error:null};
   const after=await supabase.auth.getSession();
   if(token!==generation.current)return;
   if(after.error||after.data.session?.user.id!==owner){setStatus('Account changed. No results were opened.');return;}
   const parsedCorrections=!saved.error&&parseHistoryCorrections(saved.data,owner,promiseId,parsed.rows);
   if(!parsedCorrections){setStatus('Couldn’t verify saved corrections. Try again.');return;}
   const parsedPrayer=!prayerSaved.error&&parsePrayerEvidenceCorrections(prayerSaved.data,owner,promiseId,parsed.rows);
   if(!parsedPrayer){setStatus('Couldn’t verify saved prayer corrections. Try again.');return;}
   setResult(parsed);setCorrections(parsedCorrections);setPrayerCorrections(parsedPrayer);
  }catch{if(token===generation.current)setStatus('Couldn’t read your saved results. Try again.');}
  finally{if(token===generation.current){locked.current=false;setBusy(false);}}
 }
 async function reviewPrayer(row:PromiseHistoryRow){
  if(!supabase||!canReviewPrayer||locked.current||review)return;
  const token=generation.current;
  locked.current=true;setBusy(true);setCorrectionStatus('');reviewChanged.current?.(true);
  let opened=false;
  try{
   const before=await supabase.auth.getSession();if(token!==generation.current)return;
   if(before.error||before.data.session?.user.id!==owner){setCorrectionStatus('Account changed. No evidence was opened.');return;}
   const {data,error}=await supabase.rpc('review_prayer_promise_evidence',{expected_owner:owner,expected_zone:zone,expected_day:day,
    expected_promise:promiseId,expected_result_id:row.id,expected_result:row.result,expected_delta:row.trustDelta});
   const after=await supabase.auth.getSession();if(token!==generation.current)return;
   if(after.error||after.data.session?.user.id!==owner){setCorrectionStatus('Account changed. No evidence was opened.');return;}
   const evidence=!error&&parsePrayerEvidenceReview(data,owner,promiseId,row);
   if(!evidence){setCorrectionStatus('Could not verify the saved prayer record. Refresh and try again.');return;}
   if(evidence.alreadyCorrected){setCorrectionStatus('A correction is already saved. Refresh saved results.');return;}
   if(evidence.observedResult===null){setCorrectionStatus('There is no complete saved prayer evidence to correct this result.');return;}
   if(evidence.observedResult===row.result){setCorrectionStatus('The saved prayer evidence still matches this result. Nothing to correct.');return;}
   opened=true;setReview({row,requestId:Crypto.randomUUID(),prayer:evidence});
  }catch{if(token===generation.current)setCorrectionStatus('Could not verify the saved prayer record. Refresh and try again.');}
  finally{if(token===generation.current){locked.current=false;setBusy(false);if(!opened)reviewChanged.current?.(false);}}
 }
 async function confirm(){
  if(!supabase||!review||!(review.prayer?canReviewPrayer:review.olderVow?canCorrectPastVow:canCorrect)||locked.current)return;
  const token=generation.current,chosen=review,row=chosen.row;
  locked.current=true;setBusy(true);setCorrectionStatus('');
  try{
   const auth=await supabase.auth.getSession();
   if(token!==generation.current)return;
   if(auth.error||auth.data.session?.user.id!==owner){setCorrectionStatus('Account changed. No correction confirmed.');return;}
   const params={expected_owner:owner,expected_zone:zone,expected_day:day,expected_promise:promiseId,
    expected_result_id:row.id,expected_result:row.result,expected_delta:row.trustDelta,request_id:chosen.requestId};
   const {data,error}=chosen.prayer?await supabase.rpc('correct_prayer_promise_evidence',{...params,expected_observed:chosen.prayer.observedResult}):chosen.olderVow?await supabase.rpc('correct_older_vow_result',{...params,expected_source_day:row.day}):await supabase.rpc('correct_vow_result',params);
   const after=await supabase.auth.getSession();
   if(token!==generation.current)return;
   if(after.error||after.data.session?.user.id!==owner){setCorrectionStatus('Account changed. No correction confirmed.');return;}
   if(chosen.prayer){
    const parsed=!error&&parsePrayerEvidenceCorrections([data],owner,promiseId,[row]);
    if(!parsed||parsed.length!==1||parsed[0].id!==chosen.requestId||parsed[0].result!==chosen.prayer.observedResult){setCorrectionStatus('Could not confirm the evidence correction. Refresh the record or retry this exact review.');return;}
    setPrayerCorrections(before=>[...before.filter(c=>c.resultId!==row.id),parsed[0]]);clearReview();setCorrectionStatus('Evidence correction saved. The original result is still recorded.');onCorrected?.();return;
   }
   if(chosen.olderVow){
    const receipt=!error&&parseOlderVowCorrectionReceipt(data,owner,promiseId,row,chosen.requestId,day,zone);
    if(!receipt){setCorrectionStatus('Could not verify the personal correction. Retry the same review or refresh the saved record.');return;}
    setCorrections(before=>[...before.filter(c=>c.resultId!==row.id),receipt]);clearReview();setCorrectionStatus('Personal correction saved. Your original result and Trust are unchanged.');onCorrected?.();return;
   }
   const parsed=!error&&parseHistoryCorrections([data],owner,promiseId,[row]);
   if(!parsed||parsed.length!==1||parsed[0].id!==chosen.requestId||parsed[0].personalReviewDay){setCorrectionStatus('Could not confirm the correction. Retry this review or refresh saved results.');return;}
   setCorrections(before=>[...before.filter(c=>c.resultId!==row.id),parsed[0]]);clearReview();setCorrectionStatus('Correction saved. The original result is still recorded.');onCorrected?.();
  }catch{if(token===generation.current)setCorrectionStatus('Could not confirm the correction. Retry this review or refresh saved results.');}
  finally{if(token===generation.current){locked.current=false;setBusy(false);}}
 }
 const navigating=busy||!!review||!!taskComparison;
 const oldest=result?.rows.at(-1)?.day;
 const canOlder=!!result?.more&&!!oldest;
 return <View style={styles.root} testID={'promise-history-'+promiseId}>
  <StudyAction label={open?'Hide saved results':'View saved results'} accessibilityLabel={(open?'Hide saved results for ':'View saved results for ')+title} disabled={navigating} onPress={()=>{if(open){++generation.current;setOpen(false);setPageCursors([null]);setResult(null);setCorrections([]);setPrayerCorrections([]);clearReview();setCorrectionStatus('');setStatus('');}else void load([null]);}}/>
  {open&&<View style={styles.panel}>
   <Text accessibilityRole="header" style={styles.heading}>Saved promise results</Text>
   <Text style={styles.copy}>These are recorded results, not a new evaluation. Missing dates are not assumed broken.</Text>
   <View style={styles.range} testID="promise-history-page">
    <Text accessibilityLiveRegion="polite" style={styles.pageTitle}>Page {pageCursors.length} · {pageCursors.length===1?'Latest results':'Earlier results'}</Text>
    {result?.rows.length?<>
     <Text style={styles.rangeDate}>{formatProjectDate(result.rows[0].day)} – {formatProjectDate(result.rows[result.rows.length-1].day)}</Text>
     <Text style={styles.copy}>{result.rows.length} saved {result.rows.length===1?'result':'results'} on this page</Text>
    </>:null}
    {(pageCursors.length>1||canOlder)&&<View style={styles.pageActions}>
     <Pressable accessibilityRole="button" accessibilityLabel="Newer saved results" accessibilityState={{disabled:navigating||pageCursors.length===1}} disabled={navigating||pageCursors.length===1} onPress={()=>void load(pageCursors.slice(0,-1))} style={[styles.pageButton,navigating||pageCursors.length===1?styles.disabled:null]}>
      <Text style={styles.pageButtonText}>‹ Newer</Text>
     </Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel="Older saved results" accessibilityState={{disabled:navigating||!canOlder}} disabled={navigating||!canOlder} onPress={()=>{if(oldest)void load([...pageCursors,oldest]);}} style={[styles.pageButton,styles.primary,navigating||!canOlder?styles.disabled:null]}>
      <Text style={styles.primaryText}>Older ›</Text>
     </Pressable>
    </View>}
   </View>
   {busy&&<Text style={styles.copy}>{review?'Checking correction…':'Opening saved results…'}</Text>}
   {!!status&&<><Text accessibilityLiveRegion="polite" style={styles.copy}>{status}</Text><StudyAction label="Retry saved results" disabled={navigating} onPress={()=>void load()}/></>}
   {!!correctionStatus&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{correctionStatus}</Text>}
   {result&&<>
    {!result.rows.length&&<Text style={styles.copy}>No saved results for this promise yet.</Text>}
    {result.rows.map(row=>{
     const correction=corrections.find(c=>c.resultId===row.id),prayerCorrection=prayerCorrections.find(c=>c.resultId===row.id);
     return <View style={[styles.row,row.result==='kept'?styles.kept:styles.broken]} key={row.id} testID={'promise-history-row-'+row.id}>
      <Text style={[styles.title,row.result==='kept'?styles.keptInk:styles.brokenInk]}>{weekly?'Week ending ':''}{formatProjectDate(row.day)} · {row.result==='kept'?'Kept':'Broken'}</Text>
      <Text style={styles.copy}>Recorded trust change: {row.trustDelta>0?'+':''}{row.trustDelta}</Text>
      {row.recovery&&<Text style={styles.copy}>{'kind' in row.recovery?row.recovery.kind==='prayer_period'?'Reviewed later from '+row.recovery.completed+' saved prayer mark'+(row.recovery.completed===1?'':'s')+' (not independent proof of worship).':'Reviewed later from '+row.recovery.completed+' verified task completion'+(row.recovery.completed===1?'':'s')+' for the original period.':'Reviewed later from the exact saved completed task: '+row.recovery.task_title+'.'} Recorded without retroactive Trust.</Text>}
      {correction&&<View style={styles.corrected}><Text style={styles.title}>{correction.personalReviewDay?'Personal correction: ':'Corrected to '}{correction.result==='kept'?'Kept':'Broken'}</Text>
       <Text style={styles.copy}>{correction.personalReviewDay?'Reviewed '+formatProjectDate(correction.personalReviewDay)+'. Original result and rewards unchanged.':'Correction trust change: '+correction.trustDelta+'. Original result retained.'}</Text></View>}
      {prayerCorrection&&<View style={styles.corrected}><Text style={styles.title}>Prayer evidence corrected to {prayerCorrection.result==='kept'?'Kept':'Broken'}</Text>
       <Text style={styles.copy}>Correction trust change: {prayerCorrection.trustDelta>0?'+':''}{prayerCorrection.trustDelta}. Original result retained.</Text></View>}
      {taskEvidence&&canReviewTask&&!review&&!taskComparison&&<HistoryRowAction label="Compare task records" accessibilityLabel={'Compare saved task records for '+row.day} disabled={busy} onPress={()=>{setTaskComparison(row.id);reviewChanged.current?.(true);}}/>}
      {taskComparison===row.id&&<SavedTaskPromiseComparisonPanel owner={owner} promiseId={promiseId} day={day} zone={zone} original={row} onClose={clearReview} onAgendaHistory={onAgendaHistory}/>}
      {prayerEvidence&&canReviewPrayer&&!prayerCorrection&&!review&&<HistoryRowAction label="Review prayer evidence" accessibilityLabel="Review saved prayer evidence" disabled={busy} onPress={()=>void reviewPrayer(row)}/>}
      {canCorrectPastVow&&eligibleOlderVowDay(row.day,day)&&!correction&&(row.trustDelta===0||row.result==='kept'&&row.trustDelta===1)&&!review&&!taskComparison&&<HistoryRowAction label="Correct check-in" accessibilityLabel={'Correct older personal check-in for '+row.day} disabled={busy} onPress={()=>{reviewChanged.current?.(true);setReview({row,requestId:Crypto.randomUUID(),olderVow:true});setCorrectionStatus('');}}/>}
      {canCorrect&&row.day===day&&!correction&&(row.trustDelta===0||row.result==='kept'&&row.trustDelta===1)&&!review&&<HistoryRowAction label="Correct today’s check-in" accessibilityLabel="Correct today’s check-in" disabled={busy} onPress={()=>{reviewChanged.current?.(true);setReview({row,requestId:Crypto.randomUUID()});setCorrectionStatus('');}}/>}
      {review?.row.id===row.id&&<View style={styles.corrected}>
       <Text style={styles.title}>{review.prayer?'Saved prayer evidence differs':review.olderVow?'Change your personal check-in for '+formatProjectDate(row.day)+' to '+(row.result==='kept'?'Broken':'Kept')+'?':'Change today’s result to '+(row.result==='kept'?'Broken':'Kept')+'?'}</Text>
       <Text style={styles.copy}>{review.prayer?'Current saved result: '+(review.prayer.observedResult==='kept'?'Kept':'Broken')+'. '+(review.prayer.maxCompensation<0?'This can undo up to '+Math.abs(review.prayer.maxCompensation)+' Trust previously earned.':review.prayer.maxCompensation>0?'This can restore up to '+review.prayer.maxCompensation+' Trust previously lost.':'No Trust change is needed.')+' No extra reward or penalty. Trust limits still apply. Your original result stays recorded.':review.olderVow?'This is a personal history correction, not a new game result. The original stays visible. No Trust, XP, Coins or streak change. You can correct this past check-in once.':'One correction is available today. It keeps the original result, never grants extra Trust, and can only undo a point this check-in already earned.'}</Text>
       <StudyAction label="Confirm correction" disabled={busy||!(review.prayer?canReviewPrayer:review.olderVow?canCorrectPastVow:canCorrect)} onPress={()=>void confirm()}/>
       <StudyAction label="Keep original result" disabled={busy} onPress={()=>{clearReview();setCorrectionStatus('');}}/>
      </View>}
     </View>;
    })}
    <StudyAction label="Refresh saved results" disabled={navigating} onPress={()=>void load()}/>
    {pageCursors.length>1&&<StudyAction label="Return to latest results" disabled={navigating} onPress={()=>void load([null])}/>}
    {recentEvidence&&<RecentPromiseEvidencePanel owner={owner} promiseId={promiseId} day={day} zone={zone} disabled={busy||!!review||!!taskComparison}/>}
   </>}
  </View>}
 </View>;
}
const styles=StyleSheet.create({root:{gap:6},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,gap:7},
 heading:{fontWeight:'800',fontSize:17,color:blue.ink},title:{fontWeight:'700',color:blue.ink,fontSize:14},copy:{color:blue.ink,fontSize:13,lineHeight:19},
 range:{backgroundColor:'#e3e9f6',borderColor:'#9eafcd',borderWidth:1,borderRadius:10,padding:10,gap:4},
 pageTitle:{color:'#263a60',fontSize:12,fontWeight:'800'},rangeDate:{fontWeight:'700',color:'#263a60',fontSize:14,lineHeight:19},
 pageActions:{flexDirection:'row',gap:7,marginTop:4},pageButton:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:5,backgroundColor:'#fff7e8',borderColor:blue.violet,borderWidth:1,borderRadius:9},pageButtonText:{fontWeight:'700',fontSize:14,color:blue.ink},primary:{backgroundColor:'#754363',borderColor:'#754363'},primaryText:{color:'#fff7e8',fontWeight:'800',fontSize:14},disabled:{opacity:0.45},
 rowAction:{alignSelf:'flex-start',minHeight:44,minWidth:44,justifyContent:'center',paddingHorizontal:10,borderWidth:1,borderColor:blue.violet,borderRadius:7,backgroundColor:'#fff7e8'},rowActionPressed:{opacity:0.8},rowActionText:{fontSize:13,fontWeight:'700',color:blue.ink},
 row:{borderWidth:1,borderLeftWidth:4,borderRadius:8,padding:9,gap:3},kept:{backgroundColor:'#e3efe1',borderColor:'#a5bca4',borderLeftColor:'#477453'},broken:{backgroundColor:'#faeadb',borderColor:'#d9b0a0',borderLeftColor:'#a9624d'},keptInk:{color:'#25472f'},brokenInk:{color:'#713a2c'},
 corrected:{borderRadius:6,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:'#eee8f7',padding:8,gap:6}});

const paletteBase_styles=styles;
