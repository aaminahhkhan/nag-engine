import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,chapterConfidenceLabels,chapterStudyMethodLabels,proposeSyllabusPlan,syllabusSubjectSummaries,syllabusSubjectScope,studyMinutes,type ProjectCard,type SyllabusAvailability,type SyllabusReview} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {theme} from '../theme/theme';
import SyllabusSubjects from './SyllabusSubjects';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {StudyAction} from './StudySessionForm';

const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function Pick({label,checked,onPress,disabled}:{label:string;checked:boolean;onPress:()=>void;disabled:boolean}){
  const styles=usePaletteStyles(paletteBase_styles);

 return <Pressable accessibilityRole="checkbox" accessibilityState={{checked,disabled}} accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.pick,checked&&styles.picked]}>
   <Text style={styles.label}>{checked?'✓ ':''}{label}</Text>
 </Pressable>;
}
export default function SyllabusStudyReview({cards,card,today,zone,saving,onSave}:{cards:readonly ProjectCard[];card:ProjectCard;today:string;zone:string;saving:boolean;onSave:(review:SyllabusReview)=>Promise<{ok:boolean;error?:string}>}){
  const styles=usePaletteStyles(paletteBase_styles);

 const [open,setOpen]=useState(false),[days,setDays]=useState<number[]>([]),[minutes,setMinutes]=useState('');
 const [subjectKey,setSubjectKey]=useState<string|null>(null),[chooseSubject,setChooseSubject]=useState(false);
 const subjects=syllabusSubjectSummaries(card,today)??[];
 const selectedSubject=subjects.find(subject=>subject.key===subjectKey);
 const [horizon,setHorizon]=useState<7|14|28>(7),[review,setReview]=useState<SyllabusReview|null>(null),[notice,setNotice]=useState('');
 useProjectDraftGuard(open&&(!!review||days.length>0||!!minutes.trim()||horizon!==7||subjectKey!==null));
 function build(availability:SyllabusAvailability){
  if(availability.subject){
   const current=syllabusSubjectScope(card,today,availability.subject.key);
   if(!current||JSON.stringify(current)!==JSON.stringify(availability.subject)){setReview(null);setNotice('The selected subject changed. Review its current chapters first.');return;}
  }
  const draft=proposeSyllabusPlan(cards,card.id,today,availability);
  setReview({day:today,zone,deadline:card.dueDate,availability,draft,ids:draft.rows.map(()=>Crypto.randomUUID())});
 }
 function preview(){
  const count=studyMinutes(minutes,240);
  if(count===null||!days.length){setNotice('Choose study weekdays and 1–240 minutes of available time.');return;}
  const subject=subjectKey===null?undefined:syllabusSubjectScope(card,today,subjectKey);
  if(subjectKey!==null&&!subject){setNotice('This subject is no longer available. Choose a current subject.');return;}
  setNotice('');setChooseSubject(false);build({weekdays:days,minutes:count,horizon,excludedDays:[],...(subject?{subject}:{})});
 }
 const grouped=review?Array.from(new Set(review.draft.rows.map(r=>r.day))):[];
 return <View style={styles.panel} testID="syllabus-study-review">
  <StudyAction label={open?'Close chapter planning':'Plan syllabus over weeks'} disabled={saving} onPress={()=>{setOpen(!open);setReview(null);setChooseSubject(false);setNotice('')}}/>
  {open&&<>
   {!review?<><Text style={styles.title}>Make a realistic study plan</Text>
    <Text style={styles.copy}>Choose only the days you actually have time. Minutes are after classes, tasks, prayer, meals and rest, but before study blocks already on your Agenda. X subtracts existing study and leaves five minutes per new block. Among equally difficult chapters, lower self-reported confidence comes first. You can skip dates in the review.</Text>
    {(subjects.length>1||subjectKey!==null)&&<View style={styles.scope} testID="syllabus-planning-scope">
     <Text style={styles.scopeKicker}>WHAT TO STUDY</Text>
     <View style={styles.scopeHead}><View style={styles.scopeGrow}><Text style={styles.scopeTitle}>{selectedSubject?.label??(subjectKey?'Subject changed':'All subjects')}</Text><Text style={styles.copy}>{selectedSubject?selectedSubject.unplanned+' min remaining estimate on unreviewed chapters':'Existing study from all exams still reserves time.'}</Text></View><StudyAction label={chooseSubject?'Close subjects':'Choose subject'} disabled={saving} onPress={()=>setChooseSubject(v=>!v)}/></View>
     {chooseSubject&&<><Pressable accessibilityRole="radio" accessibilityLabel="Plan all subjects" accessibilityState={{checked:subjectKey===null,disabled:saving}} disabled={saving} onPress={()=>{setSubjectKey(null);setChooseSubject(false);setNotice('');}} style={[styles.pick,subjectKey===null&&styles.picked]}><Text style={styles.label}>{subjectKey===null?'✓ ':''}All subjects</Text></Pressable><SyllabusSubjects subjects={subjects} mode="plan" selected={subjectKey} disabled={saving} onChoose={subject=>{setSubjectKey(subject.key);setChooseSubject(false);setNotice('');}}/></>}
    </View>}
    <Text style={styles.label}>Study weekdays</Text>
    <View style={styles.row}>{weekdays.map((label,i)=><Pick key={label} label={label} checked={days.includes(i+1)} disabled={saving} onPress={()=>setDays(prev=>prev.includes(i+1)?prev.filter(d=>d!==i+1):[...prev,i+1])}/>)}</View>
    <Text style={styles.label}>Available minutes per chosen day</Text>
    <TextInput accessibilityLabel="Available syllabus minutes per day" value={minutes} onChangeText={setMinutes} editable={!saving} keyboardType="number-pad" maxLength={3} placeholder="e.g. 60" style={styles.input}/>
    <Text style={styles.label}>Look ahead</Text>
    <View style={styles.row}>{([7,14,28] as const).map(n=><Pressable key={n} accessibilityRole="radio" accessibilityState={{checked:horizon===n}} accessibilityLabel={n+' days'} disabled={saving} onPress={()=>setHorizon(n)} style={[styles.pick,horizon===n&&styles.picked]}><Text style={styles.label}>{horizon===n?'✓ ':''}{n} days</Text></Pressable>)}</View>
    <Text style={styles.copy}>{card.dueDate&&card.dueDate>today?'The exam day stays free.':'Set a future exam deadline to draft study dates.'}</Text>
    <StudyAction label="Review syllabus plan" disabled={saving||!card.dueDate||card.dueDate<=today} onPress={preview}/>
   </>:<>
    <Text accessibilityRole="header" style={styles.title}>Review chapter study dates</Text>
    {!!review.availability.subject&&<View style={styles.scope}><Text style={styles.scopeKicker}>SELECTED SUBJECT ONLY</Text><Text style={styles.scopeTitle}>{review.draft.rows[0]?.subject??selectedSubject?.label??'Saved subject'}</Text><Text style={styles.copy}>Other subjects are not scheduled. Existing study across all exams is still deducted.</Text></View>}
    <Text style={styles.copy}>{review.draft.rows.reduce((n,r)=>n+r.minutes,0)} min proposed · {review.draft.unplannedMinutes} min remains unplanned</Text>
    <Text style={styles.copy}>{review.availability.subject?'Date-only blocks. No task moves or alarms. Reviewed chapters are excluded; missed blocks stay in history for catch-up.':'These are date-only blocks in Agenda. No other task is moved and no reminders are set. Already reviewed chapters are excluded. Missed blocks stay in history; use catch-up to move them if needed. If the remaining estimate does not fit, keep it visible rather than packing your day.'}</Text>
    {!grouped.length&&<Text style={styles.title}>No new block fits.</Text>}
    {grouped.map(day=><View key={day} style={styles.day}>
     <Text style={styles.title}>{formatProjectDate(day)}</Text>
     {review.draft.rows.filter(r=>r.day===day).map((r,i)=><Text key={r.chapterId+'-'+i} style={styles.copy}>{r.subject}: {r.title} · {r.minutes} min{r.studyMethod?' · '+chapterStudyMethodLabels[r.studyMethod]:''}{r.confidence?' · '+chapterConfidenceLabels[r.confidence]:''}</Text>)}
     <StudyAction label="Skip date" accessibilityLabel={'Skip study date '+day} disabled={saving} onPress={()=>build({...review.availability,excludedDays:[...review.availability.excludedDays,day]})}/>
    </View>)}
    {!!review.availability.excludedDays.length&&<StudyAction label="Restore skipped dates" disabled={saving} onPress={()=>build({...review.availability,excludedDays:[]})}/>}
    <StudyAction label="Save syllabus study plan" disabled={saving||!grouped.length} onPress={()=>void onSave(review).then(result=>{if(result.ok){setReview(null);setOpen(false);setNotice('Study dates saved to Agenda.');}else setNotice(result.error??'Could not save. Try again.');})}/>
    <StudyAction label="Change study availability" disabled={saving} onPress={()=>{setReview(null);setNotice('')}}/>
   </>}
  </>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{notice}</Text>}
 </View>;
}
const styles=StyleSheet.create({
 scope:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderRadius:9,borderWidth:1,padding:9,gap:7},scopeKicker:{fontSize:10,letterSpacing:.5,fontWeight:'800',color:semantic.plan.ink},scopeHead:{flexDirection:'row',alignItems:'center',gap:6},scopeGrow:{flex:1,minWidth:0,gap:3},scopeTitle:{fontSize:16,fontWeight:'800',color:semantic.plan.ink},
 panel:{gap:7,borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:8},title:{fontSize:15,fontWeight:'800',color:blue.ink},
 copy:{fontSize:14,lineHeight:20,color:blue.secondary},label:{...buttons.label},row:{flexDirection:'row',flexWrap:'wrap',gap:5},
 pick:{...buttons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:9},picked:{...buttons.primary},
 input:{minHeight:44,padding:8,color:blue.ink,backgroundColor:theme.colors.surface,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8},
 day:{backgroundColor:theme.colors.surface,borderRadius:10,padding:8,gap:4}
});

const paletteBase_styles=styles;
