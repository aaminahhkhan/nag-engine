import {useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,parseSavedTaskPromiseComparison,recoveryDays,type PromiseHistoryRow,type SavedTaskPromiseComparison} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {StudyAction} from './StudySessionForm';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {usePaletteStyles} from '../theme/PlayerPalette';
type Props={owner:string;promiseId:string;day:string;zone:string;original:PromiseHistoryRow;onClose:()=>void;onAgendaHistory?:(date:string)=>void};
const statusName={pending:'Pending',done:'Completed',skipped:'Skipped'} as const;
const meaning={source_unavailable:'Original task record is no longer available.',not_completed:'No saved completion.',unknown_time:'Completion time is unknown.',before_promise:'Saved completion is before this promise started.',after_cutoff:'Saved completion is after the reviewed cutoff.',saved_completion:'A completion timestamp is retained.'};
const primary={all:'All tasks',count:'Task count',selected:'Selected task',deadline:'Selected task before cutoff',weekly:'Selected weekly routine',unknown:'Unavailable rule'};
export default function SavedTaskPromiseComparisonPanel({owner,promiseId,day,zone,original,onClose,onAgendaHistory}:Props){
 const styles=usePaletteStyles(base);
 const [record,setRecord]=useState<SavedTaskPromiseComparison|null>(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[limit,setLimit]=useState(6);
 const token=useRef(0),lock=useRef(false);
 const formatTime=(value:string)=>new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(value));
 const load=async()=>{
  if(lock.current||!supabase)return;
  const g=++token.current;lock.current=true;setBusy(true);setRecord(null);setNotice('');setLimit(6);
  try{
   const before=await supabase.auth.getSession();if(g!==token.current)return;
   if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
   const {data,error}=await supabase.rpc('review_saved_task_promise_records',{expected_owner:owner,expected_zone:zone,expected_day:day,expected_promise:promiseId,expected_result_id:original.id,expected_result:original.result,expected_delta:original.trustDelta});
   const after=await supabase.auth.getSession();if(g!==token.current)return;
   if(after.error||after.data.session?.user.id!==owner)throw Error('Account changed');
   const parsed=!error&&parseSavedTaskPromiseComparison(data,owner,promiseId,day,zone,original);
   if(!parsed)throw Error('Unverified response');
   setRecord(parsed);
  }catch{if(g===token.current)setNotice('Couldn’t verify this exact saved result and its records. Nothing changed.');}
  finally{if(g===token.current){lock.current=false;setBusy(false);}}
 };
 useEffect(()=>{void load();return()=>{++token.current;lock.current=false;};},[owner,promiseId,day,zone,original.id,original.day,original.result,original.trustDelta]);
 const recent=new Set(recoveryDays(day));
 return <View style={styles.panel} testID="saved-task-promise-comparison">
  <Text accessibilityRole="header" style={styles.title}>Saved result and your task history</Text>
  <Text style={styles.copy}>{formatProjectDate(original.day)} · {original.result==='kept'?'Kept':'Broken'} · recorded Trust {original.trustDelta>0?'+':''}{original.trustDelta}</Text>
  <Text style={styles.copy}>Compare the retained task records with any later personal reports. This is not a new promise check. The original result and Trust, XP and Coins stay unchanged. A personal report is not verified completion.</Text>
  {busy&&<Text accessibilityLiveRegion="polite" style={styles.copy}>Checking current saved records…</Text>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{notice}</Text>}
  {record&&<>
   <Text style={styles.title}>{primary[record.rule]} · {record.start_day===record.end_day?formatProjectDate(record.start_day):formatProjectDate(record.start_day)+' – '+formatProjectDate(record.end_day)}</Text>
   {record.target!==null&&<Text style={styles.copy}>Saved rule target: {record.target}</Text>}
   {!!record.cutoff&&<Text style={styles.copy}>Reviewed cutoff: {formatTime(record.cutoff)} · {zone}</Text>}
   {record.scope_status==='rule_unavailable'&&<Text style={styles.copy}>The original rule or calendar cannot be verified here. Your saved result is still retained.</Text>}
   {record.scope_status==='too_many'&&<Text style={styles.copy}>Too many records to review safely together. No partial list or new outcome is shown.</Text>}
   {record.scope_status==='no_records'&&<Text style={styles.copy}>No matching retained records were found. That does not mean the promise was kept or broken.</Text>}
   {record.scope_status==='available'&&<>
    <Text style={styles.copy}>{record.rows.length} retained task {record.rows.length===1?'identity':'identities'} · {record.rows.filter(r=>r.personal_report).length} with later personal reports. Current task names may differ from the original day.</Text>
    {record.rows.slice(0,limit).map(row=><View style={styles.row} key={row.occurrence_id}>
      <Text style={styles.title}>{row.title??'Task name unavailable'}{row.title_source==='personal_report'?' (personal report title)':''}</Text>
      <Text style={styles.copy}>{formatProjectDate(row.day)} · Current saved status: {row.canonical_status?statusName[row.canonical_status]:'Unavailable'}</Text>
      {!!row.completed_at&&<Text style={styles.copy}>Saved time: {formatTime(row.completed_at)} · {zone}</Text>}
      <Text style={styles.copy}>{meaning[row.evidence]}</Text>
      {row.personal_report&&<View style={styles.personal}>
        <Text style={styles.title}>Personal report · revision {row.personal_report.revision}</Text>
        <Text style={styles.copy}>Reported: {statusName[row.personal_report.reported_status]} · originally {statusName[row.personal_report.original_status]}</Text>
        <Text style={styles.copy}>{formatTime(row.personal_report.recorded_at)}{row.title!==row.personal_report.reviewed_title?' · '+row.personal_report.reviewed_title:''}</Text>
        <Text style={styles.copy}>For your own history only; no game result or reward change.</Text>
      </View>}
      {onAgendaHistory&&recent.has(row.day)&&row.canonical_status!==null&&<StudyAction label={'Open '+formatProjectDate(row.day)+' in Agenda'} accessibilityLabel={'Open Agenda history for '+row.day} onPress={()=>onAgendaHistory(row.day)} disabled={busy}/>}
    </View>)}
    {limit<record.rows.length&&<StudyAction label="Show more retained records" onPress={()=>setLimit(n=>n+6)} disabled={busy}/>}
   </>}
  </>}
  <StudyAction label="Refresh task history comparison" onPress={()=>void load()} disabled={busy}/>
  <StudyAction label="Close task history comparison" onPress={onClose} disabled={busy}/>
 </View>;
}
const base=StyleSheet.create({panel:{borderRadius:8,borderWidth:1,borderColor:blue.paperBorder,padding:8,gap:7,backgroundColor:'#eee8f7'},title:{fontSize:14,fontWeight:'700',color:blue.ink},copy:{color:blue.ink,fontSize:13,lineHeight:19},row:{borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:8,gap:5},personal:{backgroundColor:blue.paper,borderRadius:6,padding:7,gap:4}});
