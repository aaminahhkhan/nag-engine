import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,TextInput,View,type ViewProps} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,chapterConfidenceLabels,chapterStudyMethodLabels,proposeSyllabusPlan,syllabusSubjectSummaries,syllabusSubjectScope,syllabusChapterScope,chapterStudySummary,studyMinutes,type ExamChapter,type ProjectCard,type SyllabusAvailability,type SyllabusReview} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {theme} from '../theme/theme';
import SyllabusSubjects from './SyllabusSubjects';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {StudyAction} from './StudySessionForm';

const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function Pick({label,checked,onPress,disabled}:{label:string;checked:boolean;onPress:()=>void;disabled:boolean}){
  const styles=usePaletteStyles(paletteBase_styles);

 return <Pressable accessibilityRole="checkbox" aria-checked={checked} accessibilityState={{checked,disabled}} accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.pick,checked&&styles.picked]}>
   <Text style={styles.label}>{checked?'✓ ':''}{label}</Text>
 </Pressable>;
}
function SecondaryAction({label,accessibilityLabel,onPress,disabled=false}:{label:string;accessibilityLabel?:string;onPress:()=>void;disabled?:boolean}){
 const styles=usePaletteStyles(paletteBase_styles);
 return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel??label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[styles.secondaryAction,disabled&&styles.chapterDisabled,pressed&&buttons.pressed]}><Text style={styles.secondaryLabel}>{label}</Text></Pressable>;
}
export default function SyllabusStudyReview({cards,card,today,zone,saving,onSave,initialSelection,onDismissInitial}:{cards:readonly ProjectCard[];card:ProjectCard;today:string;zone:string;saving:boolean;initialSelection?:ExamChapter[];onDismissInitial?:()=>void;onSave:(review:SyllabusReview)=>Promise<{ok:boolean;error?:string}>}){
  const styles=usePaletteStyles(paletteBase_styles);

 const [open,setOpen]=useState(!!initialSelection),[days,setDays]=useState<number[]>([]),[minutes,setMinutes]=useState('');
 const [subjectKey,setSubjectKey]=useState<string|null>(null),[chooseSubject,setChooseSubject]=useState(false);
 const [selectedChapters,setSelectedChapters]=useState<ExamChapter[]|null>(initialSelection??null),[choosing,setChoosing]=useState<ExamChapter[]|null>(null);
 const [chapterSearch,setChapterSearch]=useState(''),[chapterPage,setChapterPage]=useState(0),[selectedPage,setSelectedPage]=useState(0);
 const subjects=syllabusSubjectSummaries(card,today)??[];
 const allChapters=subjects.flatMap(subject=>subject.chapters);
 const query=chapterSearch.trim().toLowerCase();
 const matches=allChapters.filter(chapter=>(chapter.subject+' '+chapter.title).toLowerCase().includes(query));
 const pages=Math.max(1,Math.ceil(matches.length/6)),page=Math.min(chapterPage,pages-1);
 const pickedPages=Math.max(1,Math.ceil((choosing?.length??0)/6)),pickedPage=Math.min(selectedPage,pickedPages-1);
 const selectionValid=selectedChapters===null||!!syllabusChapterScope(card,today,selectedChapters);
 const selectedSubject=subjects.find(subject=>subject.key===subjectKey);
 const [horizon,setHorizon]=useState<7|14|28>(7),[review,setReview]=useState<SyllabusReview|null>(null),[notice,setNotice]=useState('');
 useProjectDraftGuard(open&&(!!review||days.length>0||!!minutes.trim()||horizon!==7||subjectKey!==null||selectedChapters!==null||choosing!==null));
 function build(availability:SyllabusAvailability){
  if(availability.subject){
   const current=syllabusSubjectScope(card,today,availability.subject.key);
   if(!current||JSON.stringify(current)!==JSON.stringify(availability.subject)){setReview(null);setNotice('The selected subject changed. Review its current chapters first.');return;}
  }
  if(availability.selectedChapters&&!syllabusChapterScope(card,today,availability.selectedChapters.chapters)){
   setReview(null);setNotice('The selected chapters changed. Choose the current chapters and review again.');return;
  }
  const draft=proposeSyllabusPlan(cards,card.id,today,availability);
  setReview({day:today,zone,deadline:card.dueDate,availability,draft,ids:draft.rows.map(()=>Crypto.randomUUID())});
 }
 function preview(){
  const count=studyMinutes(minutes,240);
  if(count===null||!days.length){setNotice('Choose study weekdays and 1–240 minutes of available time.');return;}
  const subject=subjectKey===null?undefined:syllabusSubjectScope(card,today,subjectKey);
  if(subjectKey!==null&&!subject){setNotice('This subject is no longer available. Choose a current subject.');return;}
  const chosen=selectedChapters===null?undefined:syllabusChapterScope(card,today,selectedChapters);
  if(selectedChapters!==null&&!chosen){setNotice('The selected chapters changed. Choose the current chapters and review again.');return;}
  setNotice('');setChooseSubject(false);build({weekdays:days,minutes:count,horizon,excludedDays:[],...(subject?{subject}:{}),...(chosen?{selectedChapters:chosen}:{})});
 }
 const grouped=review?Array.from(new Set(review.draft.rows.map(r=>r.day))):[];
 return <View style={styles.panel} testID="syllabus-study-review">
  {open?<SecondaryAction label="Close chapter planning" disabled={saving||choosing!==null} onPress={()=>{setOpen(false);setReview(null);setChooseSubject(false);setChoosing(null);setNotice('');if(initialSelection){setSelectedChapters(null);setSubjectKey(null);setDays([]);setMinutes('');setHorizon(7);onDismissInitial?.();}}}/>:<StudyAction label="Plan syllabus over weeks" disabled={saving} onPress={()=>{setOpen(true);setNotice('')}}/>}
  {open&&<>
   {!review?<><Text accessibilityRole="header" style={styles.title}>Make a realistic study plan</Text>
    <Text style={styles.copy}>{initialSelection?'From your request to X. Check the chapters, then choose your availability.':'Choose the chapters first, then the days and time you can actually spare.'}</Text>
    {!!allChapters.length&&<View style={styles.scope} testID="syllabus-planning-scope">
     <Text style={styles.scopeKicker}>WHAT TO STUDY</Text>
     <View style={styles.scopeHead}><View style={styles.scopeGrow}><Text style={styles.scopeTitle}>{selectedChapters!==null?selectedChapters.length+' selected '+(selectedChapters.length===1?'chapter':'chapters'):selectedSubject?.label??(subjectKey?'Subject changed':'All subjects')}</Text><Text style={styles.copy}>{selectedChapters!==null?selectionValid?'Only these chapters. Other exams still reserve time.':'Selected chapters changed. Choose them again.':selectedSubject?selectedSubject.unplanned+' min remaining estimate on unreviewed chapters':'Existing study from all exams still reserves time.'}</Text></View>{subjects.length>1&&!initialSelection&&<SecondaryAction label={chooseSubject?'Close subjects':'Choose subject'} disabled={saving||choosing!==null} onPress={()=>setChooseSubject(v=>!v)}/>}</View>
     {selectedChapters!==null&&<View style={styles.selectionSummary}>{selectedChapters.slice(0,3).map(c=><Text key={c.id} style={styles.copy}>{c.subject}: {c.title}</Text>)}{selectedChapters.length>3&&<Text style={styles.copy}>+{selectedChapters.length-3} more · open Choose chapters to see all</Text>}</View>}
     {chooseSubject&&<><Pressable accessibilityRole="radio" aria-checked={subjectKey===null&&selectedChapters===null} accessibilityLabel="Plan all subjects" accessibilityState={{checked:subjectKey===null&&selectedChapters===null,disabled:saving}} disabled={saving} onPress={()=>{setSubjectKey(null);setSelectedChapters(null);setChooseSubject(false);setNotice('');}} style={[styles.pick,subjectKey===null&&selectedChapters===null&&styles.picked]}><Text style={styles.label}>{subjectKey===null&&selectedChapters===null?'✓ ':''}All subjects</Text></Pressable><SyllabusSubjects subjects={subjects} mode="plan" selected={selectedChapters===null?subjectKey:null} disabled={saving} onChoose={subject=>{setSubjectKey(subject.key);setSelectedChapters(null);setChooseSubject(false);setNotice('');}}/></>}
     {choosing===null&&<SecondaryAction label="Choose chapters" disabled={saving} onPress={()=>{setChooseSubject(false);setChoosing(selectedChapters?.filter(c=>!!syllabusChapterScope(card,today,[c]))??[]);setChapterSearch('');setChapterPage(0);setSelectedPage(0);setNotice('');}}/>}
     {choosing!==null&&<View style={styles.chapterPicker} testID="syllabus-chapter-selection">
      <Text accessibilityRole="header" style={styles.scopeTitle}>Pick exact chapters</Text>
      <Text accessibilityLiveRegion="polite" style={styles.copy}>{choosing.length} {choosing.length===1?'chapter':'chapters'} selected</Text>
      <TextInput accessibilityLabel="Search chapters to plan" value={chapterSearch} onChangeText={value=>{setChapterSearch(value);setChapterPage(0);}} maxLength={100} editable={!saving} placeholder="Find subject or chapter…" style={styles.input}/>
      {matches.slice(page*6,(page+1)*6).map(c=>{
       const remaining=chapterStudySummary(card,c,today).remaining,checked=choosing.some(x=>x.id===c.id),unavailable=c.status==='reviewed'||remaining<=0;
       const label=c.subject+': '+c.title;
       const duplicate=allChapters.filter(other=>other.subject===c.subject&&other.title===c.title).length>1;
       const disambiguation=duplicate?' (saved chapter '+(allChapters.indexOf(c)+1)+')':'';
       const disabled=saving||unavailable&&!checked;
       const toggle=()=>setChoosing(previous=>previous?.some(x=>x.id===c.id)?previous.filter(x=>x.id!==c.id):[...(previous??[]),{...c}]);
       const keyboard=Platform.OS==='web'?{tabIndex:(disabled?-1:0) as -1|0,onKeyDown:(event:Parameters<NonNullable<ViewProps['onKeyDown']>>[0])=>{
        if(disabled||!('key'in event)||(event.key!==' '&&event.key!=='Spacebar'))return;
        event.preventDefault();event.stopPropagation();if(!('repeat'in event)||!event.repeat)toggle();
       }}:{};
       return <Pressable key={c.id} {...keyboard} accessibilityRole="checkbox" aria-checked={checked} accessibilityLabel={label+disambiguation} accessibilityState={{checked,disabled}} disabled={disabled} onPress={toggle} style={({pressed})=>[styles.chapter,checked&&styles.chapterChosen,unavailable&&!checked&&styles.chapterDisabled,pressed&&buttons.pressed]}>
        <View style={styles.scopeGrow}><Text style={styles.chapterTitle}>{label+disambiguation}</Text><Text style={styles.copy}>{c.status==='reviewed'?'Already reviewed':remaining>0?remaining+' min to plan':'Study already booked or credited'}</Text></View><Text style={styles.chapterMark}>{checked?'✓':'○'}</Text>
       </Pressable>;
      })}
      {!matches.length&&<Text style={styles.copy}>No saved chapters match this search.</Text>}
      {pages>1&&<View style={styles.row}><SecondaryAction label="Previous chapters" disabled={saving||page===0} onPress={()=>setChapterPage(page-1)}/><Text style={styles.copy}>Page {page+1}/{pages}</Text><SecondaryAction label="Next chapters" disabled={saving||page+1>=pages} onPress={()=>setChapterPage(page+1)}/></View>}
      {!!choosing.length&&<View style={styles.selectionSummary}><Text style={styles.scopeKicker}>YOUR SELECTION</Text>{choosing.slice(pickedPage*6,(pickedPage+1)*6).map(c=><SecondaryAction key={c.id} label={'Remove: '+c.subject+': '+c.title} accessibilityLabel={'Remove selected chapter '+c.subject+': '+c.title+(allChapters.filter(x=>x.subject===c.subject&&x.title===c.title).length>1?' (saved chapter '+(allChapters.findIndex(x=>x.id===c.id)+1)+')':'')} disabled={saving} onPress={()=>setChoosing(previous=>previous?.filter(x=>x.id!==c.id)??[])}/>)}{pickedPages>1&&<View style={styles.row}><SecondaryAction label="Previous selected chapters" disabled={saving||pickedPage===0} onPress={()=>setSelectedPage(pickedPage-1)}/><Text style={styles.copy}>Page {pickedPage+1}/{pickedPages}</Text><SecondaryAction label="Next selected chapters" disabled={saving||pickedPage+1>=pickedPages} onPress={()=>setSelectedPage(pickedPage+1)}/></View>}<SecondaryAction label="Clear selected chapters" disabled={saving} onPress={()=>setChoosing([])}/></View>}
      <StudyAction label="Use selected chapters" disabled={saving||!syllabusChapterScope(card,today,choosing)} onPress={()=>{setSelectedChapters(choosing);setSubjectKey(null);setChoosing(null);setNotice('');}}/>
      <View style={styles.row}><SecondaryAction label="Cancel chapter selection" disabled={saving} onPress={()=>setChoosing(null)}/>
      <SecondaryAction label="Plan all chapters" disabled={saving} onPress={()=>{setSelectedChapters(null);setSubjectKey(null);setChoosing(null);setNotice('');}}/></View>
     </View>}
    </View>}
    <Text style={styles.fieldLabel}>Study weekdays</Text>
    <View style={styles.row}>{weekdays.map((label,i)=><Pick key={label} label={label} checked={days.includes(i+1)} disabled={saving} onPress={()=>setDays(prev=>prev.includes(i+1)?prev.filter(d=>d!==i+1):[...prev,i+1])}/>)}</View>
    <Text style={styles.fieldLabel}>Available minutes per chosen day</Text>
    <Text style={styles.copy}>After class, work, prayer, meals and rest; before study already booked. X deducts existing study and leaves five minutes per block.</Text>
    <TextInput accessibilityLabel="Available syllabus minutes per day" value={minutes} onChangeText={setMinutes} editable={!saving} keyboardType="number-pad" maxLength={3} placeholder="e.g. 60" style={styles.input}/>
    <Text style={styles.fieldLabel}>Look ahead</Text>
    <View style={styles.row}>{([7,14,28] as const).map(n=><Pressable key={n} accessibilityRole="radio" aria-checked={horizon===n} accessibilityState={{checked:horizon===n}} accessibilityLabel={n+' days'} disabled={saving} onPress={()=>setHorizon(n)} style={[styles.pick,horizon===n&&styles.picked]}><Text style={styles.label}>{horizon===n?'✓ ':''}{n} days</Text></Pressable>)}</View>
    <Text style={styles.copy}>Difficult chapters first, then lower self-reported confidence. Skip dates in the review.</Text>
    <Text style={styles.copy}>{card.dueDate&&card.dueDate>today?'The exam day stays free.':'Set a future exam deadline to draft study dates.'}</Text>
    <StudyAction label="Review syllabus plan" disabled={saving||choosing!==null||!selectionValid||!card.dueDate||card.dueDate<=today} onPress={preview}/>
   </>:<>
    <Text accessibilityRole="header" style={styles.title}>Review chapter study dates</Text>
    {!!review.availability.selectedChapters&&<View style={styles.scope}><Text style={styles.scopeKicker}>SELECTED CHAPTERS ONLY</Text><Text style={styles.scopeTitle}>{review.availability.selectedChapters.chapters.length} selected {review.availability.selectedChapters.chapters.length===1?'chapter':'chapters'}</Text>{[...review.availability.selectedChapters.chapters].sort((a,b)=>a.subject.localeCompare(b.subject)||a.title.localeCompare(b.title,undefined,{numeric:true})).slice(0,6).map(c=><Text key={c.id} style={styles.copy}>{c.subject}: {c.title}</Text>)}{review.availability.selectedChapters.chapters.length>6&&<Text style={styles.copy}>+{review.availability.selectedChapters.chapters.length-6} more selected · change study availability to review the full choice.</Text>}<Text style={styles.copy}>Other chapters are not scheduled. Existing study across all exams is still deducted.</Text></View>}
    {!!review.availability.subject&&<View style={styles.scope}><Text style={styles.scopeKicker}>SELECTED SUBJECT ONLY</Text><Text style={styles.scopeTitle}>{review.draft.rows[0]?.subject??selectedSubject?.label??'Saved subject'}</Text><Text style={styles.copy}>Other subjects are not scheduled. Existing study across all exams is still deducted.</Text></View>}
    <Text style={styles.copy}>{review.draft.rows.reduce((n,r)=>n+r.minutes,0)} min proposed · {review.draft.unplannedMinutes} min remains unplanned</Text>
    <Text style={styles.copy}>{(review.availability.subject||review.availability.selectedChapters)?'Date-only blocks. No task moves or alarms. Reviewed chapters are excluded; missed blocks stay in history for catch-up.':'These are date-only blocks in Agenda. No other task is moved and no reminders are set. Already reviewed chapters are excluded. Missed blocks stay in history; use catch-up to move them if needed. If the remaining estimate does not fit, keep it visible rather than packing your day.'}</Text>
    {!grouped.length&&<Text style={styles.title}>No new block fits.</Text>}
    {grouped.map(day=><View key={day} style={styles.day}>
     <Text style={styles.title}>{formatProjectDate(day)}</Text>
     {review.draft.rows.filter(r=>r.day===day).map((r,i)=><Text key={r.chapterId+'-'+i} style={styles.copy}>{r.subject}: {r.title} · {r.minutes} min{r.studyMethod?' · '+chapterStudyMethodLabels[r.studyMethod]:''}{r.confidence?' · '+chapterConfidenceLabels[r.confidence]:''}</Text>)}
     <SecondaryAction label="Skip date" accessibilityLabel={'Skip study date '+day} disabled={saving} onPress={()=>build({...review.availability,excludedDays:[...review.availability.excludedDays,day]})}/>
    </View>)}
    {!!review.availability.excludedDays.length&&<SecondaryAction label="Restore skipped dates" disabled={saving} onPress={()=>build({...review.availability,excludedDays:[]})}/>}
    <StudyAction label="Save syllabus study plan" disabled={saving||!grouped.length} onPress={()=>void onSave(review).then(result=>{if(result.ok){setReview(null);setOpen(false);setSelectedChapters(null);setNotice('Study dates saved to Agenda.');}else setNotice(result.error??'Could not save. Try again.');})}/>
    <SecondaryAction label="Change study availability" disabled={saving} onPress={()=>{setReview(null);setNotice('')}}/>
   </>}
  </>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{notice}</Text>}
 </View>;
}
const styles=StyleSheet.create({
 secondaryAction:{minHeight:44,justifyContent:"center",paddingHorizontal:9,paddingVertical:6,backgroundColor:blue.paper,borderWidth:1,borderColor:semantic.plan.border,borderRadius:7},secondaryLabel:{fontSize:13,fontWeight:"800",color:semantic.plan.ink,textAlign:"center"},fieldLabel:{fontSize:14,fontWeight:"800",color:blue.ink},
 chapterPicker:{gap:7},chapter:{minHeight:54,backgroundColor:blue.paper,padding:9,flexDirection:'row',alignItems:'center',gap:8,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder},chapterChosen:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink},chapterDisabled:{opacity:.62},chapterTitle:{fontSize:14,fontWeight:'800',color:blue.ink},chapterMark:{fontSize:20,fontWeight:'800',color:semantic.care.ink},selectionSummary:{padding:8,gap:5,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8},
 scope:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderRadius:9,borderWidth:1,padding:9,gap:7},scopeKicker:{fontSize:10,letterSpacing:.5,fontWeight:'800',color:semantic.plan.ink},scopeHead:{flexDirection:'row',alignItems:'center',gap:6},scopeGrow:{flex:1,minWidth:0,gap:3},scopeTitle:{fontSize:16,fontWeight:'800',color:semantic.plan.ink},
 panel:{gap:7,borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:8},title:{fontSize:15,fontWeight:'800',color:blue.ink},
 copy:{fontSize:14,lineHeight:20,color:blue.secondary},label:{...buttons.label},row:{flexDirection:'row',flexWrap:'wrap',gap:5},
 pick:{...buttons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:9},picked:{...buttons.primary},
 input:{minHeight:44,padding:8,color:blue.ink,backgroundColor:theme.colors.surface,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8},
 day:{backgroundColor:theme.colors.surface,borderRadius:10,padding:8,gap:4}
});

const paletteBase_styles=styles;
