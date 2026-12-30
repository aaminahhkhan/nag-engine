import {useLayoutEffect,useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,isManualProjectNote,projectProgressKind,projectProgressRecords,parseReportedStudyMinutes,sameManualProjectNote,validProjectProgressNote,type ProjectProgress,type ProjectProgressChange,type ProjectProgressFilter} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {theme} from '../theme/theme';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import FocusedSectionTabs from './FocusedSectionTabs';
import QuestArtBadge from './QuestArtBadge';
import {useProjectDraftGuard} from './ProjectDraftGuard';

const filters=[{id:'all',label:'All'},{id:'note',label:'Notes'},{id:'focus',label:'Focus'},{id:'recall',label:'Recall'}] as const;
const toneFor=(entry:ProjectProgress)=>entry.revisionRound?semantic.pending:entry.focusLog?semantic.care:semantic.plan;
const labelFor=(entry:ProjectProgress)=>entry.revisionRound?'Recall result':entry.focusLog?'Focus record':entry.reportedStudyMinutes!==undefined?'Self-reported study':'Progress note';

export default function ProjectProgressHistory({entries,saving,ready,scope,otherDraftActive=false,onReviewActive,onAdd,onChange}:{entries:readonly ProjectProgress[];saving:boolean;ready:boolean;scope:string;otherDraftActive?:boolean;onReviewActive?:(active:boolean)=>void;onAdd:()=>void;onChange:(change:ProjectProgressChange)=>Promise<{ok:boolean;error?:string}>}){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art);
 const [filter,setFilter]=useState<ProjectProgressFilter>('all'),[query,setQuery]=useState(''),[limit,setLimit]=useState(10);
 const [reviewScope,setReviewScope]=useState('');
 const [details,setDetails]=useState<string|null>(null),[draft,setDraft]=useState<{original:ProjectProgress;note:string;reportedMinutes?:string}|null>(null),[remove,setRemove]=useState<ProjectProgress|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
 useProjectDraftGuard(!!draft||!!remove);
 const rows=useMemo(()=>projectProgressRecords(entries,filter,query),[entries,filter,query]);
 const counts=useMemo(()=>entries.reduce((n,entry)=>{n[projectProgressKind(entry)]++;return n;},{note:0,focus:0,recall:0}),[entries]);
 const review=draft?.original??remove;
 const minutes=draft?.reportedMinutes===undefined?undefined:parseReportedStudyMinutes(draft.reportedMinutes);
 const manualReview=review?.reportedStudyMinutes!==undefined;
 useLayoutEffect(()=>{onReviewActive?.(!!review);},[!!review,onReviewActive]);
 useLayoutEffect(()=>()=>onReviewActive?.(false),[onReviewActive]);
 const current=review?entries.find(entry=>entry.id===review.id):undefined;
 const stale=!!review&&(reviewScope!==scope||!current||!sameManualProjectNote(current,review));
 const blocked=saving||!ready||otherDraftActive;
 const clearReview=()=>{setDraft(null);setRemove(null);setReviewScope('');setError('');};
 const changeFilter=(next:ProjectProgressFilter)=>{if(review||blocked)return;setFilter(next);setLimit(10);setDetails(null);};
 const button=(label:string,onPress:()=>void,opts:{primary?:boolean;danger?:boolean;disabled?:boolean;display?:string;grow?:boolean}={})=>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:blocked||!!opts.disabled}} disabled={blocked||opts.disabled} onPress={onPress}
   style={({pressed})=>[styles.action,opts.primary?buttons.primary:opts.danger?buttons.danger:styles.secondary,opts.grow&&styles.grow,(blocked||opts.disabled)&&styles.disabled,pressed&&buttons.pressed]}>
   <Text style={opts.primary?buttons.label:opts.danger?buttons.dangerLabel:styles.secondaryText}>{opts.display??label}</Text>
  </Pressable>;
 async function confirm(change:ProjectProgressChange){
  if(blocked||stale)return;
  setError('');setNotice('');
  const result=await onChange(change);
  if(!result.ok){setError(result.error??'Could not verify the saved note. Reload the cards before trying again.');return;}
  clearReview();
  setNotice(manualReview?(change.kind==='remove'?'Self-reported study removed. Checked study and timers are unchanged.':'Self-reported study updated. Original date, checked study and timers are unchanged.'):change.kind==='remove'?'Progress note removed. Focus and recall records are unchanged.':'Progress note updated. Original date and other records are unchanged.');
  // A changed search term must not hide the successfully edited note.
  if(change.kind==='edit'&&query&&!projectProgressRecords([{...change.original,note:change.note.trim(),...(change.reportedStudyMinutes!==undefined?{reportedStudyMinutes:change.reportedStudyMinutes}:{})}],filter,query).length){setQuery('');setLimit(10);}
 }
 return <View testID="project-progress-history" style={styles.root}>
  <View style={styles.hero}><QuestArtBadge id="cards" tone={semantic.plan}/><View style={styles.heroText}><Text style={styles.kicker}>YOUR SAVED WORK</Text><Text accessibilityRole="header" style={styles.title}>Progress history</Text><Text style={styles.copy}>{entries.length?entries.length+' saved '+(entries.length===1?'record':'records')+'.':'No progress notes yet.'} Your notes, focus and recall.</Text>{entries.some(row=>row.reportedStudyMinutes!==undefined)&&<Text style={styles.copy}>Notes include your self-reported study logs.</Text>}</View></View>
  {!review&&<View style={styles.counts}>{([{label:'Notes',n:counts.note,tone:semantic.plan},{label:'Focus',n:counts.focus,tone:semantic.care},{label:'Recall',n:counts.recall,tone:semantic.pending}]).map(item=><View key={item.label} style={[styles.count,{backgroundColor:item.tone.surface,borderColor:item.tone.border}]}><Text style={[styles.countValue,{color:item.tone.ink}]}>{item.n}</Text><Text style={[styles.countLabel,{color:item.tone.ink}]}>{item.label}</Text></View>)}</View>}
  {!review&&button('Log progress',onAdd,{primary:true})}
  {!!notice&&!review&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
  {review?<View testID="project-note-review" style={[styles.review,remove&&styles.removal]}>
   <Text accessibilityRole="header" style={[styles.heading,remove&&styles.dangerText]}>{manualReview?(remove?'Remove self-reported study?':'Edit self-reported study'):(remove?'Remove progress note?':'Edit progress note')}</Text>
   <Text style={styles.copy}>Dated {formatProjectDate(review.date)} · {manualReview?'Self-reported study':'Plain note'}</Text>
   {review.recordedOn&&<Text style={styles.copy}>Recorded later on {formatProjectDate(review.recordedOn)}. Your own note.</Text>}
   {remove?<><Text style={styles.note}>{review.note}</Text><Text style={styles.copy}>{manualReview?review.reportedStudyMinutes+' min · Only this personal record is removed. Checked study, timers, recall and rewards stay unchanged.':'Only this note is removed. Study, focus, recall history and rewards stay unchanged.'}</Text></>:<>
     <Text style={styles.copy}>{manualReview?'Correct the reported minutes or note; the original date stays unchanged.':'Correct the note without changing its original date.'}</Text>
     {manualReview&&<><TextInput accessibilityLabel="Edit self-reported study minutes" value={draft!.reportedMinutes} editable={!blocked} onChangeText={reportedMinutes=>{setError('');setDraft(previous=>previous?{...previous,reportedMinutes}:null);}} maxLength={4} keyboardType="numeric" style={styles.search}/>{minutes===null&&<Text style={styles.warning}>Enter whole study minutes from 1 to 1440.</Text>}</>}
     <TextInput accessibilityLabel="Edit saved progress note" value={draft!.note} editable={!blocked} onChangeText={note=>{setError('');setDraft(previous=>previous?{...previous,note}:null);}} maxLength={400} multiline style={styles.editor}/>
   </>}
   {(stale||!!error)&&<Text accessibilityLiveRegion="polite" style={styles.warning}>{stale?'This saved note changed or is no longer available. Cancel and open a fresh review.':error}</Text>}
   {remove?button(manualReview?'Confirm remove study log':'Confirm remove progress note',()=>void confirm({kind:'remove',original:remove}),{danger:true,disabled:stale}):button(manualReview?'Save edited study log':'Save edited progress note',()=>void confirm({kind:'edit',original:draft!.original,note:draft!.note,...(minutes!=null?{reportedStudyMinutes:minutes}:{})}),{primary:true,disabled:stale||minutes===null||!validProjectProgressNote(draft!.note)})}
   {button(remove?(manualReview?'Keep study log':'Keep progress note'):'Cancel progress edit',clearReview)}
  </View>:<>
  {!!entries.length&&<>
   <FocusedSectionTabs label="Progress record types" paper selected={filter} sections={filters} onSelect={changeFilter} disabled={blocked}/>
   <TextInput accessibilityLabel="Search progress records" placeholder="Find a note or date…" placeholderTextColor={blue.secondary} value={query} onChangeText={value=>{setQuery(value);setLimit(10);setDetails(null);}} maxLength={100} editable={!blocked} style={styles.search}/>
   <View style={styles.listHeading}><Text accessibilityLiveRegion="polite" style={styles.heading}>{rows.length} {rows.length===1?'record':'records'}</Text>{(query||filter!=='all')?button('Clear history filters',()=>{setQuery('');changeFilter('all');}):null}</View>
   {!rows.length&&<Text style={styles.copy}>No saved records match this filter.</Text>}
   {rows.slice(0,limit).map(entry=>{
    const tone=toneFor(entry);
    return <View key={entry.id} testID={'progress-record-'+entry.id} style={[styles.entry,{borderLeftColor:tone.ink}]}>
     <View style={styles.entryHeading}><Text style={[styles.badge,{color:tone.ink,backgroundColor:tone.surface,borderColor:tone.border}]}>{labelFor(entry)}</Text><Text style={styles.date}>{formatProjectDate(entry.date)}</Text></View>
     <Text style={styles.note}>{entry.note}</Text>{entry.reportedStudyMinutes!==undefined&&<View style={styles.focusReceipt}><Text style={styles.focusText}>{entry.reportedStudyMinutes} min self-reported study</Text><Text style={styles.copy}>Separate from checked study and measured timers.</Text></View>}
     {entry.recordedOn&&<Text style={styles.copy}>Recorded later on {formatProjectDate(entry.recordedOn)} · Personal note</Text>}
     {isManualProjectNote(entry)?<View style={styles.row}>
      {button((entry.reportedStudyMinutes!==undefined?'Edit study log: ':'Edit progress note: ')+entry.note,()=>{setNotice('');setError('');setReviewScope(scope);setDraft({original:entry,note:entry.note,...(entry.reportedStudyMinutes!==undefined?{reportedMinutes:String(entry.reportedStudyMinutes)}:{})});setRemove(null);},{display:'Edit',grow:true})}
      {button((entry.reportedStudyMinutes!==undefined?'Remove study log: ':'Remove progress note: ')+entry.note,()=>{setNotice('');setError('');setReviewScope(scope);setRemove(entry);setDraft(null);},{display:'Remove',grow:true})}
     </View>:null}
     {!!entry.focusLog&&(entry.focusLog.learningTarget?<View style={styles.focusReceipt}><Text style={styles.focusText}>Learning focus: {entry.focusLog.learningTarget.step.title} · {entry.focusLog.finishedZone}</Text><Text style={styles.copy}>Recorded time only · learning completion unchanged</Text></View>:<Text style={styles.copy}>{entry.focusLog.studySessionId?'Credited to study: '+(entry.focusLog.studyTopic||'Study block'):'Focus note only · no study credit'} · {entry.focusLog.finishedZone}</Text>)}
     {!!entry.revisionRound&&<>
      {button(details===entry.id?'Hide recall details':'View recall details',()=>setDetails(previous=>previous===entry.id?null:entry.id))}
      {details===entry.id&&entry.revisionRound.answers.map(a=><View key={a.question.id} style={styles.answer}>
       <Text style={styles.note}>{a.question.prompt}</Text><Text style={styles.copy}>{a.question.choices?(a.recalled?'Correct choice':'Incorrect choice'):(a.recalled?'Remembered':'Needs another look')}</Text>
       {a.question.choices&&a.selectedChoice!==undefined&&<Text style={styles.copy}>Chose: {a.question.choices[a.selectedChoice]} · Correct: {a.question.answer}</Text>}
       {!a.question.choices&&<Text style={styles.copy}>Answer: {a.question.answer}</Text>}
       {!!a.question.explanation&&<Text style={styles.note}>Explanation: {a.question.explanation}</Text>}
      </View>)}
     </>}
    </View>;
   })}
   {rows.length>limit&&button('Show more progress records ('+Math.min(10,rows.length-limit)+')',()=>setLimit(n=>n+10))}
  </>}
  </>}
 </View>;
}

const base=StyleSheet.create({
 root:{gap:10},hero:{flexDirection:'row',alignItems:'center',gap:9,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:12,padding:10},heroText:{flex:1,minWidth:0,gap:3},
 title:{fontSize:19,fontWeight:'800',color:semantic.plan.ink},kicker:{fontSize:11,fontWeight:'800',letterSpacing:.8,color:semantic.plan.ink},heading:{fontSize:16,fontWeight:'800',color:blue.ink},
 copy:{fontSize:13,lineHeight:19,color:blue.secondary},note:{fontSize:15,lineHeight:21,color:blue.ink},
 counts:{flexDirection:'row',gap:6},count:{flex:1,minWidth:0,padding:8,borderWidth:1,borderRadius:8,gap:2},countValue:{fontSize:18,fontWeight:'800'},countLabel:{fontSize:12,fontWeight:'700'},
 action:{minHeight:44,paddingHorizontal:10,paddingVertical:7,justifyContent:'center',alignItems:'center',borderRadius:6},secondary:{backgroundColor:theme.colors.surface,borderWidth:1,borderColor:blue.paperBorder},secondaryText:{color:blue.secondary,fontSize:13,fontWeight:'800',textAlign:'center'},grow:{flex:1,minWidth:44},disabled:{opacity:.5},
 search:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,backgroundColor:theme.colors.surface,color:blue.ink,paddingHorizontal:10,fontSize:14},
 listHeading:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},row:{flexDirection:'row',gap:6},
 entry:{borderWidth:1,borderLeftWidth:4,borderColor:blue.paperBorder,borderRadius:9,backgroundColor:theme.colors.surface,padding:10,gap:7},entryHeading:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:5},badge:{fontSize:12,fontWeight:'800',borderWidth:1,borderRadius:6,paddingHorizontal:6,paddingVertical:4},date:{fontSize:12,color:blue.secondary,fontWeight:'700'},
 focusReceipt:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8,padding:8,gap:3},focusText:{color:semantic.care.ink,fontSize:13,fontWeight:'700'},
 answer:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:7,gap:3},review:{borderWidth:1,borderRadius:10,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,padding:12,gap:8},removal:{backgroundColor:semantic.deadline.surface,borderColor:semantic.deadline.border},dangerText:{color:semantic.deadline.ink},
 editor:{minHeight:96,textAlignVertical:'top',borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,padding:9,backgroundColor:theme.colors.surface,color:blue.ink},
 warning:{padding:8,borderRadius:7,backgroundColor:semantic.pending.surface,color:semantic.pending.ink,borderColor:semantic.pending.border,borderWidth:1,fontSize:13,lineHeight:19},
 notice:{padding:8,borderRadius:7,backgroundColor:semantic.done.surface,color:semantic.done.ink,borderColor:semantic.done.border,borderWidth:1,fontSize:13,lineHeight:19},
});
