import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,laterAgendaClock,distinguishableTaskReference,eligiblePromiseOneOff,parseSavedTaskLookup,profileDayKey,type SavedTaskQuery,type SavedTaskResult,type SavedTaskRow} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';
const label=(status:SavedTaskRow['status'])=>status==='done'?'Checked off':status==='skipped'?'Skipped':'Pending';
type Props={owner:string;today:string;zone:string;query:SavedTaskQuery;reported?:'done'|'pending';matchMode?:'exact'|'contains';ready:boolean;onClose:()=>void;initialSelectedId?:string}&(
 {onOpen:(day:string,row?:SavedTaskRow)=>void;canOpen:(day:string)=>boolean;onReference?:(row:SavedTaskRow|null)=>void;onOpenRecord?:(row:SavedTaskRow,guard:()=>boolean)=>Promise<boolean>;onChoosePromiseTask?:never}|
 {onChoosePromiseTask:(row:SavedTaskRow,description:string)=>void;onOpen?:never;canOpen?:never;onReference?:never;onOpenRecord?:never}
);
export default function ChatSavedTaskLookup({owner,today,zone,query,reported,matchMode='exact',ready,onClose,onOpen,canOpen,onReference,onChoosePromiseTask,onOpenRecord,initialSelectedId}:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [attempt,setAttempt]=useState(0),[result,setResult]=useState<{key:string;value:SavedTaskResult}|null>(null),[failed,setFailed]=useState(false),
 [selected,setSelected]=useState<string|null>(null),[limit,setLimit]=useState(6),[opening,setOpening]=useState(false);
 const openingRef=useRef(false),alive=useRef(false),selectedLive=useRef(selected);selectedLive.current=selected;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const promisePick=!!onChoosePromiseTask;
 const key=JSON.stringify([owner,today,zone,query,reported,matchMode,ready,attempt,promisePick]),liveKey=useRef(key);liveKey.current=key;
 const value=ready&&result?.key===key&&profileDayKey(new Date(),zone)===today?result.value:null;
 useEffect(()=>{
  let live=true;const controller=new AbortController();
  setResult(null);setFailed(false);setSelected(null);setLimit(6);
  if(!ready||!supabase)return;
  const current=()=>live&&liveKey.current===key&&profileDayKey(new Date(),zone)===today;
  const timer=setTimeout(()=>controller.abort(),8000);
  const load=async()=>{
   try{
    const auth=await supabase!.auth.getSession();
    if(!current()||auth.error||auth.data.session?.user.id!==owner||controller.signal.aborted)throw Error('Calendar changed');
    const reply=await supabase!.rpc(matchMode==='contains'?'agenda_saved_task_search':'chat_saved_task_lookup',{expected_owner:owner,expected_zone:zone,expected_today:today,p_title:query.title,start_day:query.start,end_day:query.end,...(matchMode==='contains'?{p_match:'contains'}:{})}).abortSignal(controller.signal);
    const after=await supabase!.auth.getSession();
    if(!current()||controller.signal.aborted||reply.error||after.error||after.data.session?.user.id!==owner)throw Error('Lookup stopped');
    const decoded=parseSavedTaskLookup(reply.data,owner,today,zone,query,matchMode);
    if(!decoded)throw Error('Unexpected lookup');
    const candidates=promisePick?decoded.rows.filter(row=>eligiblePromiseOneOff(row,today)):decoded.rows;
    setResult({key,value:decoded});setSelected(initialSelectedId&&candidates.some(row=>row.id===initialSelectedId)?initialSelectedId:candidates.length===1?candidates[0].id:null);
   }catch{if(live&&liveKey.current===key)setFailed(true);}
   finally{clearTimeout(timer);}
  };
  void load();return()=>{live=false;controller.abort();clearTimeout(timer);};
 },[key]);
 const rows=value?(promisePick?value.rows.filter(row=>eligiblePromiseOneOff(row,today)):value.rows):[];
 const chosen=rows.find(row=>row.id===selected);
 const referenceCallback=useRef(onReference);referenceCallback.current=onReference;
 // A dated personal report is a historical read, not an actionable task reference.
 const referable=!reported&&chosen&&value&&distinguishableTaskReference(chosen,value.rows)?chosen:null;
 useEffect(()=>{referenceCallback.current?.(referable);return()=>referenceCallback.current?.(null);},[key,referable]);
 const open=!opening&&!!chosen&&(promisePick?eligiblePromiseOneOff(chosen,today):canOpen?.(chosen.day)===true),currentDay=profileDayKey(new Date(),zone)===today;
 const describe=(row:SavedTaskRow)=>formatProjectDate(row.day)+' · '+laterAgendaClock(row,zone)+(row.minutes!==null?' · '+row.minutes+' min':'')+(row.important?' · Important':'')+(rows.length>1?' · saved entry '+(rows.findIndex(item=>item.id===row.id)+1)+' of '+rows.length:'');
 const openExactRecord=async()=>{
  if(!chosen||chosen.kind!=='one_off'||reported||promisePick||!onOpenRecord||openingRef.current||!ready)return;
  const origin=key,row=chosen,guard=()=>alive.current&&openingRef.current&&liveKey.current===origin&&selectedLive.current===row.id&&profileDayKey(new Date(),zone)===today;
  openingRef.current=true;setOpening(true);
  try{const ok=await onOpenRecord(row,guard);if(!ok&&guard()){setResult(null);setFailed(true);setSelected(null);}}
  catch{if(guard()){setResult(null);setFailed(true);setSelected(null);}}
  finally{openingRef.current=false;if(alive.current)setOpening(false);}
 };
 const exactRecordButton=()=>chosen&&chosen.kind==='one_off'&&!reported&&!promisePick&&onOpenRecord?<Pressable accessibilityRole="button" accessibilityState={{disabled:opening}} disabled={opening} onPress={()=>void openExactRecord()} style={[s.secondary,opening&&s.disabled]}><Text style={s.link}>{opening?'Checking exact record…':'Open exact record'}</Text></Pressable>:null;
 const openButton=()=> <Pressable accessibilityRole="button" accessibilityState={{disabled:!open}} disabled={!open} onPress={()=>{if(chosen&&open&&liveKey.current===key&&profileDayKey(new Date(),zone)===today){if(onChoosePromiseTask)onChoosePromiseTask(chosen,describe(chosen));else onOpen?.(chosen.day,chosen);}}} style={({pressed})=>[s.primary,open?buttons.primary:s.disabled,pressed&&open&&buttons.pressed]}>
     <Text style={open?buttons.label:s.disabledLabel}>{promisePick?(chosen?'Use this saved task':'Choose a saved task'):chosen?'Open '+formatProjectDate(chosen.day):'Choose an entry to open its day'}</Text>
    </Pressable>;
 return <View testID={promisePick?'promise-saved-task-results':matchMode==='contains'?'agenda-saved-task-results':'chat-saved-task-lookup'} style={s.panel}>
  <View style={s.head}><View style={s.headRow}><Text style={s.kicker}>{promisePick?'PENDING ONE-OFFS · READ ONLY':reported?'PAST TASK REPORT · REVIEW':'SAVED TASKS · READ ONLY'}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel={matchMode==='contains'?'Change saved task search':'Close task lookup'} onPress={onClose} style={s.close}><Text style={s.link}>{matchMode==='contains'?'Change search':'Close'}</Text></Pressable></View>
   <Text accessibilityRole="header" style={s.title}>{matchMode==='contains'?'Matches for “'+query.title+'”':query.title}</Text>
   <Text style={s.copy}>{query.start===query.end?formatProjectDate(query.start):formatProjectDate(query.start)+' – '+formatProjectDate(query.end)}</Text>
   {!reported&&<Text style={s.copy}>Saved entries only, using current task names. Not a guess about work you did.</Text>}
   {reported&&<View style={s.notice}><Text style={s.reported}>You reported: {reported==='done'?'Done':'Left open'}</Text><Text style={s.copy}>Compare your report with the saved result. Review a correction on the saved day; no task or reward changed.</Text></View>}
  </View>
  {!value?<View style={[s.notice,(!ready||failed||!currentDay)&&s.warning]}><Text accessibilityLiveRegion="polite" style={s.copy}>{!ready||!currentDay?(matchMode==='contains'?'Your saved calendar is unavailable or changed. Return to Agenda and refresh.':'Your saved calendar is unavailable or changed. Ask again when it is ready.'):failed?'I couldn’t verify the saved entries. This is not an empty result.':'Checking saved entries…'}</Text>
   {failed&&ready&&currentDay&&<Pressable accessibilityRole="button" onPress={()=>setAttempt(n=>n+1)} style={s.secondary}><Text style={s.link}>Retry task lookup</Text></Pressable>}</View>:<>
   {value.outcome==='too_many'?<View style={s.notice}><Text style={s.copy}>More than 24 saved entries match. {promisePick?'Narrow the name fragment or choose one exact date.':query.start===query.end?'Open the saved day to review them in Agenda.':matchMode==='contains'?'Narrow the name fragment or choose one date above.':'Ask about one exact date, for example “task status: '+query.title+' today”.'}</Text>
      {!promisePick&&query.start===query.end&&canOpen?.(query.start)&&<Pressable accessibilityRole="button" style={[s.primary,buttons.primary]} onPress={()=>{if(liveKey.current===key&&profileDayKey(new Date(),zone)===today)onOpen?.(query.start);}}><Text style={buttons.label}>Open {formatProjectDate(query.start)}</Text></Pressable>}</View>:
    rows.length===0?<Text style={[s.copy,s.notice]}>{promisePick?'No matching pending one-off is saved on these dates. Settled tasks and routine entries are not eligible here.':matchMode==='contains'?'No saved entry matches that name fragment in these dates. Future routine entries may not have been created yet.':'No saved entry with that exact name in these dates. Future routine entries may not have been created yet.'}</Text>:<>
    <Text style={s.resultCount}>{rows.length} saved {rows.length===1?'entry':'entries'} · {promisePick?'choose the exact task':rows.length===1?'refresh to check changes':reported?'choose the exact entry':'choose a date to open'}</Text>
    {rows.slice(0,limit).map((row,i)=>{
     const tone=row.status==='done'?semantic.done:row.status==='skipped'?semantic.muted:semantic.plan;
     const checked=selected===row.id;const clock=laterAgendaClock(row,zone);
     const resultRow=<Pressable key={row.id} testID={'saved-task-result-'+row.id} accessibilityRole="radio" aria-checked={checked} accessibilityState={{checked}} accessibilityLabel={'Saved entry '+(i+1)+': '+(matchMode==='contains'?row.title+', ':'')+formatProjectDate(row.day)+', '+label(row.status)+', '+clock} onPress={()=>setSelected(row.id)}
       style={[s.row,{backgroundColor:tone.surface,borderColor:checked?tone.ink:tone.border},checked&&s.selected]}>
      <View style={s.rowTop}><View style={[s.circle,{borderColor:tone.ink}]}>{checked&&<View style={[s.dot,{backgroundColor:tone.ink}]}/>}</View>
       <View style={s.rowText}>{matchMode==='contains'&&<Text style={[s.date,{color:tone.ink}]}>{row.title}</Text>}<Text style={[s.date,{color:tone.ink}]}>{formatProjectDate(row.day)}{row.day===today?' · Today':''}</Text><Text style={[s.status,{color:tone.ink}]}>{label(row.status)} · {row.kind==='routine'?'Routine':'One-off'}{row.archived?' · Archived':''}</Text></View></View>
      <Text style={[s.details,{color:tone.ink}]}>{clock}{row.minutes!==null?' · '+row.minutes+' min':''}{row.important?' · Important':''}{promisePick?' · Entry '+(i+1)+' of '+rows.length:''}</Text>
      {row.corrected_status&&<Text style={[s.details,{color:tone.ink}]}>Personal correction: {label(row.corrected_status)} · original result above</Text>}
      {row.carried_on&&<Text style={[s.details,{color:tone.ink}]}>Carried to {formatProjectDate(row.carried_on)}</Text>}
     </Pressable>;
     // The ordinary finder keeps the one primary action immediately next to
     // the selected result. Long lists need no hunt down to the final row.
     return matchMode==='contains'?<View key={row.id} style={s.resultGroup}>{resultRow}{checked&&<>{openButton()}{exactRecordButton()}</>}</View>:resultRow;
    })}
    {matchMode==='exact'&&referable&&chosen&&!chosen.archived&&!chosen.corrected_status&&!chosen.carried_on&&chosen.day>=today&&((chosen.day===today&&chosen.status==='done')||chosen.status==='pending'&&(chosen.day===today||chosen.kind==='one_off'))&&<View style={s.notice} testID="task-reference-hint"><Text style={s.copy}>{chosen.day===today&&chosen.status==='done'?'For this selected entry, you can say “undo that completion”.':chosen.day===today&&chosen.kind==='one_off'?'You can say “mark it done” or “move it to tomorrow” for this selected entry.':chosen.day===today?'You can say “mark it done” for this selected entry.':'You can say “move it to tomorrow” for this selected entry.'} X opens a review, not a save. Refresh if this result is old.</Text></View>}
    {rows.length>limit&&<Pressable accessibilityRole="button" onPress={()=>setLimit(n=>n+6)} style={s.secondary}><Text style={s.link}>Show more saved entries</Text></Pressable>}
    {(matchMode==='exact'||!chosen)&&<>{openButton()}{exactRecordButton()}</>}
    </>}
   <Pressable accessibilityRole="button" onPress={()=>setAttempt(n=>n+1)} style={s.secondary}><Text style={s.link}>Refresh saved entries</Text></Pressable>
  </>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{padding:10,gap:9,borderRadius:12,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},
 head:{padding:10,gap:4,borderRadius:8,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},
 headRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},
 kicker:{fontSize:10,letterSpacing:.5,fontWeight:'800',color:semantic.plan.ink,flexShrink:1},title:{fontSize:19,lineHeight:24,fontWeight:'800',color:blue.ink},
 reported:{fontSize:14,lineHeight:20,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.secondary},notice:{padding:10,borderRadius:6,backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderWidth:1,gap:7},
 warning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},close:{minHeight:44,minWidth:44,justifyContent:'center',alignItems:'center'},
 link:{fontSize:13,fontWeight:'800',color:semantic.paperLink,textAlign:'center'},resultCount:{fontSize:13,color:blue.secondary,fontWeight:'700'},
 resultGroup:{gap:5},row:{borderRadius:8,borderWidth:2,padding:9,gap:5,minHeight:64},selected:{borderLeftWidth:5,paddingLeft:6},
 rowTop:{flexDirection:'row',alignItems:'center',gap:8},rowText:{flex:1,minWidth:0,gap:3},
 circle:{height:19,width:19,borderWidth:2,borderRadius:10,justifyContent:'center',alignItems:'center'},dot:{height:9,width:9,borderRadius:5},
 date:{fontSize:15,fontWeight:'800',lineHeight:20},status:{fontSize:13,fontWeight:'700',lineHeight:18},details:{fontSize:12,lineHeight:17},
 primary:{minHeight:48,padding:8,alignItems:'center',justifyContent:'center',borderRadius:6},
 secondary:{minHeight:44,padding:8,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:blue.paperBorder,borderRadius:6},
 disabled:{backgroundColor:semantic.muted.surface,borderWidth:1,borderColor:semantic.muted.border},disabledLabel:{color:semantic.muted.ink,fontWeight:'700',textAlign:'center'}
});
