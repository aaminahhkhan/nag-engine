import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { chapterStudySummary, syllabusSubjectSummaries, chapterSubjectKey, canRemoveChapter, formatProjectDate, validateExamChapter,chapterConfidenceLabels,chapterStudyMethodLabels,type ChapterConfidence,type ChapterStudyMethod, type ProjectCard, type ExamChapter, type ChapterDifficulty, type ChapterStatus } from '@foundation/core';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { theme } from '../theme/theme';
import SyllabusSubjects,{SubjectStudyMetrics} from './SyllabusSubjects';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import { StudyAction } from './StudySessionForm';

type Draft={id:string;subject:string;title:string;minutes:string;difficulty:ChapterDifficulty;status:ChapterStatus;confidence?:ChapterConfidence;studyMethod?:ChapterStudyMethod};
type Outcome={ok:boolean;error?:string};
const empty=():Draft=>({id:Crypto.randomUUID(),subject:'',title:'',minutes:'30',difficulty:'medium',status:'not-started'});
const statusLabel:Record<ChapterStatus,string>={'not-started':'Not started',learning:'Learning',reviewed:'Reviewed'};
const difficultyLabels:Record<ChapterDifficulty,string>={easy:'Easy',medium:'Medium',hard:'Hard'};
function Choice({label,active,onPress,disabled}:{label:string;active:boolean;onPress:()=>void;disabled:boolean}){
  const styles=usePaletteStyles(paletteBase_styles);

 return <Pressable accessibilityRole="radio" accessibilityLabel={label} aria-checked={active} accessibilityState={{checked:active,disabled}} disabled={disabled} onPress={onPress}
   style={[styles.choice,active&&styles.selected,disabled&&styles.disabled]}><Text style={styles.choiceLabel}>{active?'✓ ':''}{label}</Text></Pressable>;
}
export default function ExamSyllabus({card,today,timeZone,saving,onSave,onRemove,onPlan,initialOpen=false}:{card:ProjectCard;initialOpen?:boolean;today:string;timeZone:string;saving:boolean;
  onSave:(chapter:ExamChapter,expected:ExamChapter|null)=>Promise<Outcome>;onRemove:(expected:ExamChapter)=>Promise<Outcome>;
  onPlan:(chapter:ExamChapter,sessionId:string,day:string,minutes:string,reviewDay:string,zone:string)=>Promise<Outcome>;
}){
  const styles=usePaletteStyles(paletteBase_styles);

 const [open,setOpen]=useState(initialOpen),[draft,setDraft]=useState<Draft|null>(null),[expected,setExpected]=useState<ExamChapter|null>(null),[prefs,setPrefs]=useState(false);
 const [plan,setPlan]=useState<{chapter:ExamChapter;id:string;day:string;minutes:string;reviewDay:string;zone:string}|null>(null);
 const [removing,setRemoving]=useState<ExamChapter|null>(null),[message,setMessage]=useState('');
 useProjectDraftGuard(open&&!!(draft||plan||removing));
 const chapters=card.chapters??[];
 const subjects=syllabusSubjectSummaries(card,today)??[];
 type ViewMode={kind:'all'}|{kind:'subjects'}|{kind:'subject';key:string};
 const [view,setView]=useState<ViewMode>({kind:'all'});
 const focused=view.kind==='subject'?subjects.find(subject=>subject.key===view.key):undefined;
 const subjectOverview=subjects.length>1&&(view.kind==='subjects'||view.kind==='subject'&&!focused);
 const filteredChapters=subjectOverview?[]:focused?.chapters??chapters;
 const editingNow=!!(draft||plan||removing)||saving;
 const openView=()=>{closeEdits();if(!open)setView(subjects.length>1&&chapters.length>=5?{kind:'subjects'}:{kind:'all'});setOpen(!open);};
 const switchView=(next:ViewMode)=>{if(!editingNow){setView(next);setMessage('');}};

 const reviewed=chapters.filter(c=>c.status==='reviewed').length;
 const total=chapters.reduce((sum,c)=>sum+c.estimatedMinutes,0);
 const studied=chapters.reduce((sum,c)=>sum+chapterStudySummary(card,c,today).studied,0);
 const due=chapters.reduce((sum,c)=>sum+chapterStudySummary(card,c,today).due,0);
 const closeEdits=()=>{setDraft(null);setExpected(null);setPrefs(false);setPlan(null);setRemoving(null);setMessage('')};
 const patch=(fields:Partial<Draft>)=>{setMessage('');setDraft(d=>d?{...d,...fields}:d)};
 async function save(){
  if(!draft||saving)return;
  const result=validateExamChapter(draft);
  if('error'in result){setMessage(result.error);return;}
  const response=await onSave(result.value,expected);
  if(response.ok){if(view.kind!=='all')setView({kind:'subject',key:chapterSubjectKey(result.value.subject)});setDraft(null);setExpected(null);setPrefs(false);setMessage('Chapter saved.');}
  else setMessage(response.error??'Could not save the chapter. Try again.');
 }
 return <View style={styles.panel} testID="exam-syllabus">
  <View style={styles.top}>
   <View style={styles.flex}><Text style={styles.title}>Exam syllabus</Text><Text style={styles.muted}>{chapters.length? `${reviewed} of ${chapters.length} marked reviewed · ${due} cards due`:'Break a big exam into smaller chapters.'}</Text></View>
   <StudyAction label={open?'Hide syllabus':'Open syllabus'} disabled={editingNow} onPress={openView}/>
  </View>
  {!!chapters.length&&<><View accessibilityRole="progressbar" accessibilityValue={{min:0,max:chapters.length,now:reviewed}} style={styles.track}>
   <View style={[styles.fill,{width:`${reviewed/chapters.length*100}%`}]} /></View>
   <Text style={styles.muted}>{studied} min credited · {total} min estimated (your estimate, not a score)</Text></>}
  {open&&<>
   {!draft&&!plan&&!removing&&subjects.length>1&&<View style={styles.subjectNav} testID="syllabus-subject-navigation">
    {subjectOverview?<View style={styles.top}><View style={styles.flex}><Text accessibilityRole="header" style={styles.subjectTitle}>Your subjects</Text><Text style={styles.muted}>{subjects.length} subjects</Text></View><StudyAction label="All chapters" accessibilityLabel="Show all chapters" disabled={saving} onPress={()=>switchView({kind:'all'})}/></View>:focused?<><Text style={styles.muted}>ONE SUBJECT AT A TIME</Text><Text accessibilityRole="header" style={styles.subjectTitle}>{focused.label}</Text><Text style={styles.copy}>{focused.reviewed}/{focused.chapters.length} reviewed · {focused.due} recall due</Text><SubjectStudyMetrics subject={focused}/>{focused.missed>0&&<Text style={styles.muted}>{focused.missed} min in past unchecked study</Text>}<StudyAction label="Back to subjects" disabled={saving} onPress={()=>switchView({kind:'subjects'})}/></>:<View style={styles.top}><View style={styles.flex}><Text style={styles.subjectTitle}>All chapters</Text><Text style={styles.muted}>{subjects.length} subjects · {chapters.length} chapters</Text></View><StudyAction label="Browse subjects" disabled={saving} onPress={()=>switchView({kind:'subjects'})}/></View>}
   </View>}
   {!subjectOverview&&<Text style={styles.copy}>{focused?'Credited minutes are saved checks; to plan is the estimate for unreviewed chapters, not a score.':'Keep track of what you actually covered. Review dates come from your own flashcard recall, not an automatic completion claim.'}</Text>}
   {!!message&&<Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}
   {draft?<View style={styles.box}>
    <Text style={styles.subtitle}>{chapters.some(c=>c.id===draft.id)?'Edit chapter':'New chapter'}</Text>
    <Text style={styles.label}>Subject</Text><TextInput accessibilityLabel="Chapter subject" value={draft.subject} onChangeText={subject=>patch({subject})} maxLength={60} editable={!saving} style={styles.input} placeholder="e.g. Software quality"/>
    <Text style={styles.label}>Chapter / topic</Text><TextInput accessibilityLabel="Chapter title" value={draft.title} onChangeText={title=>patch({title})} maxLength={100} editable={!saving} style={styles.input} placeholder="e.g. Regression testing"/>
    <Text style={styles.label}>Estimated study minutes</Text><TextInput accessibilityLabel="Chapter estimate minutes" value={draft.minutes} onChangeText={minutes=>patch({minutes})} keyboardType="number-pad" maxLength={4} editable={!saving} style={styles.input}/>
    <Text style={styles.label}>Difficulty</Text><View style={styles.row} accessibilityRole="radiogroup">{(Object.keys(difficultyLabels) as ChapterDifficulty[]).map(v=><Choice key={v} label={difficultyLabels[v]} active={draft.difficulty===v} onPress={()=>patch({difficulty:v})} disabled={saving}/>)}</View>
    <Text style={styles.label}>Your own progress</Text><View style={styles.row} accessibilityRole="radiogroup">{(Object.keys(statusLabel) as ChapterStatus[]).map(v=><Choice key={v} label={statusLabel[v]} active={draft.status===v} onPress={()=>patch({status:v})} disabled={saving}/>)}</View>
    <StudyAction label={prefs?'Hide study approach':'Study approach (optional)'} disabled={saving} onPress={()=>setPrefs(v=>!v)}/>
    {prefs&&<View style={styles.approach}><Text style={styles.label}>How confident do you feel?</Text>
      <Text style={styles.muted}>Your estimate, not a test score. X can put less-confident chapters first among ones of equal difficulty.</Text>
      <View style={styles.row} accessibilityRole="radiogroup"><Choice label="Confidence not set" active={!draft.confidence} onPress={()=>patch({confidence:undefined})} disabled={saving}/>
      {(Object.keys(chapterConfidenceLabels) as ChapterConfidence[]).map(v=><Choice key={v} label={chapterConfidenceLabels[v]} active={draft.confidence===v} onPress={()=>patch({confidence:v})} disabled={saving}/>)}</View>
      <Text style={styles.label}>Preferred study method</Text>
      <View style={styles.row} accessibilityRole="radiogroup"><Choice label="Method not set" active={!draft.studyMethod} onPress={()=>patch({studyMethod:undefined})} disabled={saving}/>
      {(Object.keys(chapterStudyMethodLabels) as ChapterStudyMethod[]).map(v=><Choice key={v} label={chapterStudyMethodLabels[v]} active={draft.studyMethod===v} onPress={()=>patch({studyMethod:v})} disabled={saving}/>)}</View>
    </View>}
    <View style={styles.row}><StudyAction label="Save chapter" disabled={saving} onPress={()=>void save()}/><StudyAction label="Cancel chapter edit" disabled={saving} onPress={closeEdits}/></View>
   </View>:<StudyAction label="Add chapter" disabled={saving||card.completed||!!plan||!!removing} onPress={()=>{closeEdits();setDraft({...empty(),subject:focused?.label??''})}}/>}
   {subjectOverview&&!draft&&!plan&&!removing&&<><SyllabusSubjects subjects={subjects} mode="browse" disabled={saving} onChoose={subject=>switchView({kind:'subject',key:subject.key})}/><Text style={styles.muted}>Credited minutes are saved checks. To plan is the remaining estimate for unreviewed chapters, not a score.</Text></>}
   {filteredChapters.map(c=>{
    const s=chapterStudySummary(card,c,today);
    return <View key={c.id} style={styles.chapter}>
     <Text style={styles.label}>{c.subject} · {difficultyLabels[c.difficulty]}</Text>
     <Text accessibilityRole="header" style={styles.subtitle}>{c.title}</Text>
     <Text style={styles.copy}>{statusLabel[c.status]} · {c.estimatedMinutes} min estimated</Text>
     {!!c.confidence&&<Text style={styles.muted}>Confidence: {chapterConfidenceLabels[c.confidence]}</Text>}{!!c.studyMethod&&<Text style={styles.muted}>Study method: {chapterStudyMethodLabels[c.studyMethod]}</Text>}
     <Text style={styles.muted}>{s.studied} studied · {s.planned} planned · {s.remaining} min unplanned{ s.missed?` · ${s.missed} missed`:''}</Text>
     <Text style={styles.muted}>{s.questions? `${s.due} of ${s.questions} revision cards due`:'No chapter cards yet. Link them in revision practice.'}</Text>
     {plan?.chapter.id===c.id?<View style={styles.box}>
      <Text style={styles.subtitle}>Plan a study block</Text>
      <Text style={styles.muted}>Choose a day with enough free time. This adds a date-only block to Agenda, not an automatic alarm or a claim that your day is free.</Text>
      <Text style={styles.label}>Day ({timeZone})</Text><TextInput accessibilityLabel="Chapter study day" value={plan.day} onChangeText={day=>setPlan(p=>p?{...p,day}:p)} maxLength={10} editable={!saving} style={styles.input}/>
      <Text style={styles.label}>Minutes</Text><TextInput accessibilityLabel="Chapter study minutes" value={plan.minutes} onChangeText={minutes=>setPlan(p=>p?{...p,minutes}:p)} keyboardType="number-pad" maxLength={3} editable={!saving} style={styles.input}/>
      {!!plan.chapter.studyMethod&&<Text style={styles.muted}>Method in this block: {chapterStudyMethodLabels[plan.chapter.studyMethod]}</Text>}
      <Text style={styles.muted}>{card.dueDate?'Exam deadline: '+formatProjectDate(card.dueDate):'No exam deadline set.'}</Text>
      <View style={styles.row}><StudyAction label="Save chapter study block" disabled={saving} onPress={()=>void onPlan(plan.chapter,plan.id,plan.day.trim(),plan.minutes,plan.reviewDay,plan.zone).then(r=>{if(r.ok){setPlan(null);setMessage('Study block added to Agenda.');}else setMessage(r.error??'Could not save. Try again.');})}/>
       <StudyAction label="Cancel study block" disabled={saving} onPress={closeEdits}/></View>
     </View>:removing?.id===c.id?<View style={styles.row}><StudyAction label="Confirm remove chapter" disabled={saving} onPress={()=>void onRemove(removing!).then(r=>{setRemoving(null);setMessage(r.ok?'Chapter removed.':r.error??'Could not remove chapter.')})}/>
      <StudyAction label="Keep chapter" disabled={saving} onPress={closeEdits}/></View>
      :<View style={styles.row}>
       <StudyAction label="Edit" accessibilityLabel={'Edit chapter: '+c.title} disabled={saving||!!draft||!!plan||!!card.completed} onPress={()=>{closeEdits();setExpected({...c});setPrefs(!!c.confidence||!!c.studyMethod);setDraft({...c,minutes:String(c.estimatedMinutes)})}}/>
       <StudyAction label="Plan study" accessibilityLabel={'Plan study: '+c.title} disabled={saving||!!draft||!!plan||!!card.completed} onPress={()=>{closeEdits();setPlan({chapter:{...c},id:Crypto.randomUUID(),day:today,minutes:String(Math.min(45,s.remaining||25)),reviewDay:today,zone:timeZone})}}/>
       {canRemoveChapter(card,c.id)&&<StudyAction label="Remove" accessibilityLabel={'Remove chapter: '+c.title} disabled={saving||!!draft||!!plan||!!card.completed} onPress={()=>{closeEdits();setRemoving({...c})}}/>}
      </View>}
    </View>;
   })}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{padding:10,gap:9,borderRadius:14,backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder},
 top:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:6},flex:{flex:1,minWidth:110},
 subjectNav:{gap:6,padding:9,borderRadius:9,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1},subjectTitle:{color:semantic.plan.ink,fontSize:17,fontWeight:'800'},
 title:{fontSize:17,fontWeight:'800',color:blue.ink},subtitle:{fontSize:15,fontWeight:'700',color:blue.ink},
 muted:{fontSize:13,color:blue.secondary,lineHeight:19},copy:{fontSize:14,color:blue.ink,lineHeight:20},
 label:{fontSize:13,fontWeight:'700',color:blue.secondary},message:{fontSize:14,color:blue.ink,fontWeight:'600'},
 track:{height:8,borderRadius:5,backgroundColor:blue.paperBorder,overflow:'hidden'},fill:{height:8,backgroundColor:'#795caa',borderRadius:5},
 approach:{padding:8,gap:7,borderColor:blue.paperBorder,borderRadius:8,borderWidth:1},box:{backgroundColor:theme.colors.surface,borderRadius:10,padding:8,gap:6},chapter:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:8,gap:4},
 input:{minHeight:44,padding:8,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,color:blue.ink,backgroundColor:theme.colors.surface},
 row:{flexDirection:'row',flexWrap:'wrap',gap:6},choice:{...buttonArt.tile,minHeight:44,justifyContent:'center',paddingHorizontal:8},
 selected:{...buttonArt.primary},choiceLabel:{...buttonArt.label},disabled:{opacity:.55}
});

const paletteBase_styles=styles;
