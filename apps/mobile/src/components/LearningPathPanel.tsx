import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,learningLibraryRows,learningLibraryPage,learningPrerequisiteRows,LEARNING_LIBRARY_PAGE_SIZE,LEARNING_PREREQUISITE_PAGE_SIZE,type LearningLibraryFilter,learningKindLabels,learningPathSummary,learningFocusTotals,learningTargetLabel,datedLearningTargets,parseLearningStep,type LearningKind,type LearningChange,type LearningStep,type LearningStepInput,type ProjectCard,type LearningRoadmapReview,selectedReadyLearningStep,type SelectedLearningTaskReceipt} from '@foundation/core';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {StudyAction} from './StudySessionForm';
import LearningRoadmapEditor from './LearningRoadmapEditor';
import FocusedSectionTabs from './FocusedSectionTabs';

type Draft={expected:LearningStep|null;input:LearningStepInput;owner:string;day:string;zone:string;projectDeadline:string};
type Review={kind:'complete'|'undo'|'remove';expected:LearningStep;day:string;zone:string};
export default function LearningPathPanel({card,owner,today,zone,ready,saving,onChange,onBatchChange,onReload,onPlanStep,onOpenPlannedDate,planReceipt,planActionReady=true,initialOpen=false,initialSelectedStepId,initialSelectionOrigin}:{
 card:ProjectCard;owner:string;today:string;zone:string;ready:boolean;saving:boolean;initialOpen?:boolean;initialSelectedStepId?:string;initialSelectionOrigin?:'target-review'|'agenda-task';
 onPlanStep?:(step:LearningStep)=>Promise<{ok:boolean;message?:string}>;planReceipt?:SelectedLearningTaskReceipt;planActionReady?:boolean;onOpenPlannedDate?:(receipt:SelectedLearningTaskReceipt)=>boolean;
 onChange:(change:LearningChange,reviewDay:string,reviewZone:string)=>Promise<{ok:boolean;error?:string}>;
 onBatchChange:(review:LearningRoadmapReview)=>Promise<{ok:boolean;error?:string}>;onReload:()=>void;
}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const path=card.learningPath??[],summary=learningPathSummary(path),targets=datedLearningTargets([card],today);
 const large=path.length>8;
 const focusTotals=useMemo(()=>learningFocusTotals(card.progress),[card.progress]);
 const [open,setOpen]=useState(initialOpen),[draft,setDraft]=useState<Draft|null>(null),[review,setReview]=useState<Review|null>(null),
       [notice,setNotice]=useState(''),[pending,setPending]=useState(false),[roadmapOpen,setRoadmapOpen]=useState(false),[peerChanged,setPeerChanged]=useState(false);
 useProjectDraftGuard(open&&!!(draft||review||roadmapOpen));
 const [query,setQuery]=useState(''),[filter,setFilter]=useState<LearningLibraryFilter>('ready'),[listPage,setListPage]=useState(0),[addOpen,setAddOpen]=useState(false);
 const [prereqQuery,setPrereqQuery]=useState(''),[prereqPage,setPrereqPage]=useState(0);
 const [planError,setPlanError]=useState<{id:string;message:string}|null>(null);
 const lock=useRef(false),mounted=useRef(true);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const disabled=saving||pending||!ready||!!card.completed;
 const byId=new Map(path.map(s=>[s.id,s]));
 const selectedTarget=initialSelectionOrigin==='target-review'?path.find(step=>step.id===initialSelectedStepId&&!!step.targetDate&&!step.completedOn):undefined;
 const selectedReady=initialSelectionOrigin==='target-review'?undefined:summary.ready.find(step=>step.id===initialSelectedStepId);
 const selectedStep=selectedTarget??selectedReady;
 const library=learningLibraryPage(learningLibraryRows(path,filter,query,selectedStep?.id),listPage,LEARNING_LIBRARY_PAGE_SIZE);
 const prerequisites=learningPrerequisiteRows(path,draft?.input.id??'',prereqQuery);
 const pagedPrereqs=learningLibraryPage(prerequisites,prereqPage,LEARNING_PREREQUISITE_PAGE_SIZE);
 const filterLocked=saving||pending||!ready||!!draft||!!review||roadmapOpen;
 useEffect(()=>{setQuery('');setFilter('ready');setListPage(0);setAddOpen(false);setPrereqQuery('');setPrereqPage(0);},[owner,card.id,large]);
 const draftStale=!!draft&&(peerChanged||draft.owner!==owner||draft.day!==today||draft.zone!==zone||draft.projectDeadline!==card.dueDate||!!draft.expected&&JSON.stringify(byId.get(draft.expected.id))!==JSON.stringify(draft.expected));
 // A second web tab can save a newer account-owned roadmap during
 // editing. Keep the unsent draft visible but require an explicit reopen.
 // The account storage CAS remains the authoritative fallback on all devices.
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined'||!draft)return;
  const key='@lifequest/project-cards/v1/'+owner;
  const changed=(event:StorageEvent)=>{if(event.key===null||event.key===key)setPeerChanged(true);};
  window.addEventListener('storage',changed);
  return()=>window.removeEventListener('storage',changed);
 },[owner,!!draft]);
 const cancelDraft=()=>{const reload=peerChanged;setDraft(null);setNotice('');setPeerChanged(false);if(reload)onReload();};
 const patch=(v:Partial<LearningStepInput>)=>setDraft(old=>old?{...old,input:{...old.input,...v}}:null);
 const finish=async(change:LearningChange,day=today,z=zone)=>{
  if(lock.current||disabled)return;
  lock.current=true;setPending(true);setNotice('');
  try{const result=await onChange(change,day,z);
   if(result.ok){setDraft(null);setReview(null);setNotice(change.kind==='save'?'Learning step saved.':change.kind==='complete'?'Learning step checked.':change.kind==='undo'?'Learning step reopened.':'Learning step removed.');}
   else setNotice(result.error||'Could not save the learning path. Your previous work is retained.');
  }catch{setNotice('Could not confirm the local write. Reload the card before retrying.');}
  finally{lock.current=false;setPending(false);}
 };
 const newStep=()=>{setPrereqQuery('');setPrereqPage(0);setNotice('');setReview(null);setPeerChanged(false);setDraft({expected:null,owner,day:today,zone,projectDeadline:card.dueDate,input:{id:Crypto.randomUUID(),kind:'lesson',title:'',minutes:'',prerequisites:[],targetDate:''}});};
 const beginEdit=(s:LearningStep)=>{setPrereqQuery('');setPrereqPage(0);setNotice('');setReview(null);setPeerChanged(false);setDraft({expected:{...s,prerequisites:[...s.prerequisites]},owner,day:today,zone,projectDeadline:card.dueDate,input:{id:s.id,title:s.title,kind:s.kind,minutes:s.minutes===null?'':String(s.minutes),prerequisites:[...s.prerequisites],targetDate:s.targetDate??''}});};
 const save=()=>{
  if(!draft||draftStale)return;
  const result=parseLearningStep(draft.input);
  if('error'in result){setNotice(result.error);return;}
  void finish({kind:'save',expected:draft.expected,step:result.step},draft.day,draft.zone);
 };
 const record=(step:LearningStep,kind:Review['kind'])=>{setNotice('');setReview({kind,expected:{...step,prerequisites:[...step.prerequisites]},day:today,zone});};
 const controls=(label:string,checked:boolean,onPress:()=>void,radio=false,key=label)=><Pressable key={key} accessibilityRole={radio?'radio':'checkbox'} accessibilityLabel={label}
  aria-checked={checked} accessibilityState={{checked,disabled:disabled||draftStale}} disabled={disabled||draftStale} onPress={onPress} style={[styles.pick,checked&&styles.selected,(disabled||draftStale)&&styles.disabled]}><Text style={buttons.label}>{checked?'✓ ':''}{label}</Text></Pressable>;
 const row=(step:LearningStep)=>{
  const missing=step.prerequisites.filter(id=>!byId.get(id)?.completedOn),done=!!step.completedOn,locked=!done&&missing.length>0;
  const reviewing=review?.expected.id===step.id;
  const highlighted=step.id===selectedStep?.id;
  const available=!disabled&&!draft&&!review&&!roadmapOpen;
  const canPlan=!!onPlanStep&&!!selectedReadyLearningStep(card,today,step.id);
  const receipt=planReceipt?.cardId===card.id&&planReceipt.stepId===step.id&&planReceipt.owner===owner&&planReceipt.day===today&&planReceipt.zone===zone?planReceipt:undefined;
  const target=learningTargetLabel(step,card,today),targetAttention=!!target&&(!done&&step.targetDate!<today||target.includes('After project deadline')||target.includes('Prerequisite has a later target'));
  const minutes=focusTotals.get(step.id)??0,tone=done?semantic.done:locked?semantic.pending:semantic.plan;
  return <View key={step.id} testID={highlighted?(selectedTarget?"roadmap-selected-learning-step":initialSelectionOrigin==="agenda-task"?"agenda-selected-learning-step":"free-time-selected-learning-step"):'learning-step-'+step.id} style={[styles.step,{borderLeftColor:tone.ink},highlighted&&styles.highlightedStep]}>
   {highlighted&&<Text style={styles.highlightKicker}>{selectedTarget?'FROM YOUR ROADMAP TARGETS':initialSelectionOrigin==='agenda-task'?'FROM YOUR SAVED AGENDA TASK':'FROM YOUR FREE-TIME REVIEW'}</Text>}
   <View style={styles.row}><Text style={styles.tag}>{learningKindLabels[step.kind]}</Text><Text style={[styles.badge,done?styles.done:locked?styles.locked:styles.ready]}>{done?'Checked':locked?'Waiting':'Ready'}</Text></View>
   <Text accessibilityRole="header" style={styles.subtitle}>{step.title}</Text>
   <Text style={styles.copy}>{step.minutes===null?'No estimate':step.minutes+' min estimated'}{step.completedOn?' · '+formatProjectDate(step.completedOn):''}</Text>
   {!!target&&<View style={[styles.targetBadge,targetAttention?styles.targetAttention:styles.targetNormal]}><Text style={[styles.targetText,targetAttention?styles.targetAttentionText:styles.targetNormalText]}>{target}</Text></View>}
   {minutes>0&&<View style={styles.focusEvidence}><Text style={styles.focusEvidenceText}>{minutes} min focus logged</Text><Text style={styles.copy}>Time evidence only · check completion separately</Text></View>}
   {!!step.prerequisites.length&&<View style={styles.prereqs}><Text style={styles.label}>Requires</Text>{step.prerequisites.map(id=><Text key={id} style={styles.copy}>{byId.get(id)?.completedOn?'✓ ':'□ '}{byId.get(id)?.title??'Unavailable step'}</Text>)}</View>}
   {receipt&&<View style={styles.planReceipt} testID="selected-learning-task-receipt">
     <Text accessibilityRole="header" style={styles.receiptTitle}>Agenda task saved</Text>
     <Text style={styles.copy}>{receipt.title} · {formatProjectDate(receipt.date)}</Text>
     <Text style={styles.copy}>Saving the task did not check this learning step.</Text>
     {onOpenPlannedDate&&<Pressable accessibilityRole="button" accessibilityLabel={'Open saved learning date: '+formatProjectDate(receipt.date)} accessibilityState={{disabled:!available||!planActionReady}} disabled={!available||!planActionReady} onPress={()=>{if(!onOpenPlannedDate(receipt))setPlanError({id:step.id,message:"The saved date could not be opened. Refresh your calendar."});}} style={[styles.receiptButton,(!available||!planActionReady)&&styles.disabled]}><Text style={styles.receiptButtonLabel}>View saved date</Text></Pressable>}
   </View>}
   {canPlan&&!reviewing&&<Pressable accessibilityRole="button" accessibilityLabel={'Plan learning: '+step.title} accessibilityState={{disabled:!available||!planActionReady}} disabled={!available||!planActionReady} onPress={async()=>{
     if(!available||!planActionReady||lock.current||!onPlanStep)return;
     lock.current=true;setPending(true);setPlanError(null);
     try{const r=await onPlanStep(step);if(mounted.current&&!r.ok)setPlanError({id:step.id,message:r.message??'Could not verify this learning step. Reload Cards and try again.'});}
     catch{if(mounted.current)setPlanError({id:step.id,message:'Could not open the saved step. Nothing was added.'});}
     finally{lock.current=false;if(mounted.current)setPending(false);}
   }} style={({pressed})=>[receipt?styles.secondaryPlan:styles.planButton,(!available||!planActionReady)&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{receipt?"Plan another date":"Plan in Agenda"}</Text></Pressable>}
   {planError?.id===step.id&&<Text accessibilityRole="alert" style={styles.notice}>{planError.message}</Text>}
   {reviewing?<View style={styles.review}>
    <Text style={styles.subtitle}>{review.kind==='complete'?'Check this learning step?':review.kind==='undo'?'Reopen this learning step?':'Remove this learning step?'}</Text>
    <Text style={styles.copy}>{review.kind==='complete'?'You are recording your own progress. This won’t award XP or Coins.':review.kind==='undo'?'Dependent completed steps must be reopened first.':'Completed steps and prerequisites used by other steps cannot be removed.'}</Text>
    {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
    <View style={styles.row}><StudyAction label={review.kind==='complete'?'Confirm learning completion':review.kind==='undo'?'Confirm learning undo':'Confirm learning removal'} disabled={disabled} onPress={()=>void finish({kind:review.kind,expected:review.expected},review.day,review.zone)}/>
     <StudyAction label="Keep learning step" disabled={disabled} onPress={()=>{setReview(null);setNotice('');}}/></View>
   </View>:<View style={styles.row}>
    <StudyAction comfortable label={done?'Undo':'Mark checked'} accessibilityLabel={(done?'Undo learning: ':'Complete learning: ')+step.title} disabled={!available||locked} onPress={()=>record(step,done?'undo':'complete')}/>
    {!done&&<StudyAction comfortable label="Edit" accessibilityLabel={'Edit learning: '+step.title} disabled={!available} onPress={()=>beginEdit(step)}/>}
    {!done&&<StudyAction comfortable label="Remove" accessibilityLabel={'Remove learning: '+step.title} disabled={!available||path.some(s=>s.prerequisites.includes(step.id))} onPress={()=>record(step,'remove')}/>}
   </View>}
  </View>;
 };
 return <View testID={'learning-path-'+card.id} style={styles.panel}>
  <View style={styles.headingRow}><View style={styles.headingText}><Text accessibilityRole="header" style={styles.title}>Learning path</Text><Text style={styles.copy}>{path.length?summary.complete.length+' of '+path.length+' checked · '+summary.ready.length+' ready':'Make your own course, skills and milestones.'}</Text></View>
   <StudyAction label={open?'Hide learning path':path.length?'Open learning path':'Build learning path'} disabled={saving||pending||roadmapOpen} onPress={()=>{setOpen(v=>!v);if(draft)cancelDraft();setReview(null);setNotice('');}}/></View>
  {!!targets.length&&<Text style={styles.copy} testID="learning-next-target">{targets.length+' dated '+(targets.length===1?'step':'steps')+' to check · '+targets[0].step.title+' · '+targets[0].label}</Text>}
  {targets.some(row=>row.label.includes('After project deadline'))&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{targets.filter(row=>row.label.includes('After project deadline')).length+' '+(targets.filter(row=>row.label.includes('After project deadline')).length===1?'target date needs':'target dates need')+' review after the project deadline changed.'}</Text>}
  {!!path.length&&<View accessibilityRole="progressbar" accessibilityLabel="Learning steps completed" accessibilityValue={{min:0,max:path.length,now:summary.complete.length}} style={styles.track}><View style={[styles.fill,{width:`${summary.complete.length/path.length*100}%`}]}/></View>}
  {open&&<>
   {selectedTarget&&!roadmapOpen&&<><Text accessibilityRole="header" style={styles.subtitle}>Selected roadmap target</Text>{row(selectedTarget)}</>}
   {selectedReady&&!roadmapOpen&&<><Text accessibilityRole="header" style={styles.subtitle}>Ready now ({summary.ready.length})</Text>{row(selectedReady)}</>}
   {!large&&<Text style={styles.copy}>Choose skills, lessons, practice, review and milestones. Optional target dates are personal goals, not alarms. A step waits until its prerequisites are checked. No automatic rewards or tasks.</Text>}
   {!large&&!card.completed&&!draft&&!roadmapOpen&&<View style={styles.row}>
      <StudyAction label="Add learning step" disabled={disabled||!!review} onPress={newStep}/>
      <StudyAction label="Add several learning steps" disabled={disabled||!!review} onPress={()=>{setNotice('');setRoadmapOpen(true);}}/>
   </View>}
   {roadmapOpen&&<LearningRoadmapEditor card={card} owner={owner} today={today} zone={zone} ready={ready} saving={saving||pending}
     onClose={()=>{setRoadmapOpen(false);setNotice('');}}
     onSave={async batch=>{const result=await onBatchChange(batch);if(result.ok){setRoadmapOpen(false);setNotice('Learning roadmap saved. No tasks or rewards were added.');}return result;}}/>}
   {draft&&<View style={styles.review} testID="learning-step-editor">
    <Text accessibilityRole="header" style={styles.subtitle}>{draft.expected?'Edit learning step':'New learning step'}</Text>
    {draftStale&&<Text accessibilityLiveRegion="polite" style={styles.notice}>This saved step, project deadline or profile calendar changed. Cancel and open a fresh review.</Text>}
    <Text style={styles.label}>Type</Text><View style={styles.row}>{(Object.keys(learningKindLabels) as LearningKind[]).map(k=>controls(learningKindLabels[k],draft.input.kind===k,()=>patch({kind:k}),true,k))}</View>
    <Text style={styles.label}>Name</Text><TextInput accessibilityLabel="Learning step name" value={draft.input.title} onChangeText={title=>patch({title})} maxLength={100} editable={!disabled&&!draftStale} style={styles.input} placeholder="e.g. Write my first function"/>
    <Text style={styles.label}>Estimated minutes (optional)</Text><TextInput accessibilityLabel="Learning step minutes" value={draft.input.minutes} onChangeText={minutes=>patch({minutes})} maxLength={3} keyboardType="number-pad" editable={!disabled&&!draftStale} style={styles.input} placeholder="25"/>
    <Text style={styles.label}>Target date (optional)</Text><TextInput accessibilityLabel="Learning step target date" value={draft.input.targetDate??''} onChangeText={targetDate=>patch({targetDate})} maxLength={10} editable={!disabled&&!draftStale} style={styles.input} placeholder="YYYY-MM-DD"/>
    <Text style={styles.copy}>{card.dueDate?'Project deadline: '+formatProjectDate(card.dueDate)+'. ':''}This is a target only. Leave it blank if you do not need one.</Text>
    <Text style={styles.label}>Prerequisites (optional)</Text><Text style={styles.copy}>Select existing steps that need to be checked first. Leave blank if this can be done now.</Text>
    {large&&<View style={styles.libraryControls} testID="learning-prerequisite-library">
      <Text style={styles.label}>{draft.input.prerequisites.length} selected</Text>
      {!!draft.input.prerequisites.length&&<Text style={styles.copy}>{draft.input.prerequisites.map(id=>byId.get(id)?.title??'Unavailable step').join(' · ')}</Text>}
      <TextInput accessibilityLabel="Search learning prerequisites" value={prereqQuery} placeholder="Find a prerequisite" placeholderTextColor={blue.secondary} maxLength={100} editable={!disabled&&!draftStale} onChangeText={value=>{setPrereqQuery(value);setPrereqPage(0);}} style={styles.input}/>
      <Text accessibilityLiveRegion="polite" style={styles.copy}>{pagedPrereqs.total?'Showing '+pagedPrereqs.first+'–'+pagedPrereqs.last+' of '+pagedPrereqs.total+' prerequisites':'No matching prerequisites'}</Text>
    </View>}
    {(large?pagedPrereqs.rows:prerequisites).map(s=>controls('Requires '+s.title,draft.input.prerequisites.includes(s.id),()=>patch({prerequisites:draft.input.prerequisites.includes(s.id)?draft.input.prerequisites.filter(id=>id!==s.id):[...draft.input.prerequisites,s.id]}),false,s.id))}
    {large&&pagedPrereqs.pages>1&&<View style={styles.row}><StudyAction label="Previous prerequisites" disabled={disabled||draftStale||pagedPrereqs.page===0} onPress={()=>setPrereqPage(pagedPrereqs.page-1)}/><StudyAction label="Next prerequisites" disabled={disabled||draftStale||pagedPrereqs.page===pagedPrereqs.pages-1} onPress={()=>setPrereqPage(pagedPrereqs.page+1)}/></View>}
    {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
    <View style={styles.row}><StudyAction label="Save learning step" disabled={disabled||draftStale||!draft.input.title.trim()} onPress={save}/><StudyAction label={peerChanged?'Cancel and reload learning path':'Cancel learning edit'} disabled={saving||pending} onPress={cancelDraft}/></View>
   </View>}
   {!!notice&&!review&&!draft&&(!large||roadmapOpen)&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
   {roadmapOpen||large&&draft?<Text style={styles.copy}>{path.length?path.length+' saved '+(path.length===1?'step stays':'steps stay')+(roadmapOpen?' unchanged during this review.':' unchanged until you save.'):'Nothing has been added to your learning path yet.'}</Text>:large?<View testID="learning-step-library" style={styles.libraryControls}>
    <View style={styles.headingRow}><Text accessibilityRole="header" style={[styles.subtitle,styles.headingText]}>Find your next step</Text>
     {!card.completed&&<Pressable accessibilityRole="button" accessibilityLabel="Add learning steps" accessibilityState={{expanded:addOpen,disabled:disabled||!!review}} disabled={disabled||!!review} onPress={()=>setAddOpen(v=>!v)} style={[styles.addDisclosure,(disabled||!!review)&&styles.disabled]}><Text style={styles.link}>{addOpen?'Hide ↑':'+ Add steps'}</Text></Pressable>}
    </View>
    {addOpen&&!card.completed&&<View style={styles.row}><StudyAction label="Add learning step" disabled={disabled||!!review} onPress={newStep}/><StudyAction label="Add several learning steps" disabled={disabled||!!review} onPress={()=>{setNotice('');setRoadmapOpen(true);}}/></View>}
    {!!notice&&!review&&<Text accessibilityLiveRegion="polite" style={/^(Learning (?:step (?:saved|checked|reopened|removed)\.|roadmap saved\.))/.test(notice)?styles.successNotice:styles.notice}>{notice}</Text>}
    <TextInput accessibilityLabel="Search learning steps" placeholder="Search title, type or target date" placeholderTextColor={blue.secondary} value={query} onChangeText={value=>{setQuery(value);setListPage(0);}} maxLength={100} editable={!filterLocked} style={styles.input}/>
    <FocusedSectionTabs paper label="Filter learning steps" sections={[{id:'ready',label:'Ready '+summary.ready.length,accessibleLabel:'Ready steps'},{id:'waiting',label:'Waiting '+summary.blocked.length,accessibleLabel:'Waiting steps'},{id:'checked',label:'Checked '+summary.complete.length,accessibleLabel:'Checked steps'},{id:'all',label:'All '+path.length,accessibleLabel:'All steps'}] as const} selected={filter} disabled={filterLocked} onSelect={value=>{setFilter(value);setListPage(0);}}/>
    {!!selectedStep&&<Text style={styles.copy}>The selected step is shown above, not repeated here.</Text>}
    <Text accessibilityLiveRegion="polite" style={styles.copy}>{library.total?'Showing '+library.first+'–'+library.last+' of '+library.total+' '+(library.total===1?'step':'steps'):'No matching steps. Try a different filter or search.'}</Text>
    {library.pages>1&&<View style={styles.row}><StudyAction label="‹ Prev" accessibilityLabel="Previous learning page" disabled={filterLocked||library.page===0} onPress={()=>setListPage(library.page-1)}/><Text style={styles.copy}>Page {library.page+1} of {library.pages}</Text><StudyAction label="Next ›" accessibilityLabel="Next learning page" disabled={filterLocked||library.page===library.pages-1} onPress={()=>setListPage(library.page+1)}/></View>}
    {library.rows.map(({step})=>row(step))}
    <Text style={styles.copy}>Targets are personal goals; no automatic tasks, alarms or rewards.</Text>
   </View>:<>
    {!path.length&&!draft&&<Text style={styles.copy}>Your learning path is empty. Add a step you want to work on.</Text>}
    {summary.ready.some(step=>step.id!==selectedStep?.id)&&<><Text accessibilityRole="header" style={styles.subtitle}>{selectedStep&&summary.ready.some(step=>step.id===selectedStep.id)?'Other ready steps ('+(summary.ready.length-1)+')':'Ready now ('+summary.ready.length+')'}</Text>{summary.ready.filter(step=>step.id!==selectedStep?.id).map(row)}</>}
    {summary.blocked.some(step=>step.id!==selectedTarget?.id)&&<><Text accessibilityRole="header" style={styles.subtitle}>Waiting ({summary.blocked.filter(step=>step.id!==selectedTarget?.id).length})</Text>{summary.blocked.filter(step=>step.id!==selectedTarget?.id).map(row)}</>}
    {summary.complete.length>0&&<><Text accessibilityRole="header" style={styles.subtitle}>Checked ({summary.complete.length})</Text>{summary.complete.map(row)}</>}
   </>}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:10,gap:8},
 headingRow:{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'},headingText:{flex:1,minWidth:100},title:{fontSize:17,fontWeight:'800',color:blue.ink},subtitle:{color:blue.ink,fontSize:15,fontWeight:'800'},copy:{color:blue.secondary,fontSize:13,lineHeight:19},label:{color:blue.ink,fontWeight:'700',fontSize:13},
 planButton:{...buttons.primary,minHeight:48,justifyContent:'center',alignItems:'center',padding:8},planReceipt:{padding:8,gap:6,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8},receiptTitle:{color:semantic.care.ink,fontWeight:'800',fontSize:14},secondaryPlan:{...buttons.tile,minHeight:48,justifyContent:'center',alignItems:'center',padding:8},receiptButton:{...buttons.primary,minHeight:48,justifyContent:'center',alignItems:'center',padding:7},receiptButtonLabel:{...buttons.label},
 track:{height:8,borderRadius:6,backgroundColor:blue.paperBorder,overflow:'hidden'},fill:{height:8,backgroundColor:blue.violet},
 highlightedStep:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},highlightKicker:{color:semantic.plan.ink,fontSize:11,fontWeight:'800',letterSpacing:.6},
 step:{borderColor:blue.paperBorder,borderWidth:1,borderLeftWidth:4,borderRadius:10,backgroundColor:'#fffbf0',padding:9,gap:6},row:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'},
 tag:{color:blue.secondary,fontWeight:'700',fontSize:12},badge:{fontWeight:'800',fontSize:12,borderRadius:6,paddingHorizontal:7,paddingVertical:4},ready:{backgroundColor:'#e4e8cb',color:'#36543a'},locked:{backgroundColor:'#eee1ca',color:'#795927'},done:{backgroundColor:'#ded5ed',color:blue.ink},
 targetBadge:{alignSelf:'flex-start',paddingHorizontal:8,paddingVertical:5,borderWidth:1,borderRadius:7},targetText:{fontSize:13,fontWeight:'700'},targetNormal:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},targetNormalText:{color:semantic.plan.ink},targetAttention:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},targetAttentionText:{color:semantic.pending.ink},
 focusEvidence:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:7,padding:8,gap:3},focusEvidenceText:{fontSize:14,color:semantic.care.ink,fontWeight:'800'},
 prereqs:{borderLeftWidth:2,borderLeftColor:blue.tileBorder,paddingLeft:8,gap:3},review:{borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:8,gap:7,backgroundColor:'#eee8f7'},
 input:{minHeight:44,borderColor:blue.paperBorder,borderWidth:1,borderRadius:6,padding:8,color:blue.ink,backgroundColor:'#fffbf0'},
 successNotice:{color:semantic.done.ink,fontSize:12,lineHeight:17,fontWeight:'700'},libraryControls:{gap:7,padding:8,borderWidth:1,borderColor:blue.paperBorder,borderRadius:9,backgroundColor:blue.paper},addDisclosure:{minHeight:44,justifyContent:'center',paddingHorizontal:5,alignSelf:'flex-start'},link:{color:semantic.paperLink,fontSize:13,fontWeight:'800'},
 pick:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center'},selected:{...buttons.selected},disabled:{opacity:.5},notice:{fontWeight:'700',color:blue.ember,fontSize:13,lineHeight:18}
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
