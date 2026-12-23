import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import {useRef,useState} from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { addChapterSession, applyRevisionRound, applySyllabusReview, canRemoveChapter, profileDayKey, checkProjectEdit, studySessionsAfterDeadline, formatProjectDate, sortProjectCards, updateCardFocus, applyFocusLogReview, validateProject, chapterIdentityKey, type ProjectCard, type ProjectInput } from '@foundation/core';
import type { useProjectCards } from '../lib/useProjectCards';
import { theme } from '../theme/theme';
import WeeklyStudyPlan from './WeeklyStudyPlan';
import CardFocusTimer from './CardFocusTimer';
import RevisionPractice from './RevisionPractice';
import ExamSyllabus from './ExamSyllabus';
import SyllabusStudyReview from './SyllabusStudyReview';
import ProjectEvidence from './ProjectEvidence';
import FolderEvidenceReview from './FolderEvidenceReview';
import StudySessionForm from './StudySessionForm';

const blank: ProjectInput = { title: '', kind: 'exam', dueDate: '', nextStep: '' };

function Action({ label, onPress, primary, disabled }: {
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[styles.action, primary && styles.primary, disabled && styles.disabled]}>
    <Text style={primary ? styles.primaryText : styles.actionText}>{label}</Text>
  </Pressable>;
}

export default function ProjectCardsScreen({ projects, today, onHome, onAgenda, selectedCardId, returnToTimeline=false,initialFolderReview=false }: {
  projects: ReturnType<typeof useProjectCards> & { reminderStatus?: string }; today: string; onHome: () => void; onAgenda: () => void; selectedCardId?:string; returnToTimeline?:boolean;initialFolderReview?:boolean;
}) {
  const { cards, ready, saving, error, write, retryLoad, changeStudy } = projects;
  const focusScope=useRef({owner:projects.ownerId,today,zone:projects.timeZone});focusScope.current={owner:projects.ownerId,today,zone:projects.timeZone};
  const [focusCard,setFocusCard] = useState(selectedCardId);
  const shownCards=focusCard?cards.filter(card=>card.id===focusCard):cards;
  const [editing, setEditing] = useState<{ id: string | null; form: ProjectInput } | null>(null);
  const [progress, setProgress] = useState<{ id: string; note: string } | null>(null);
  const [validation, setValidation] = useState('');
  const [recallDetails,setRecallDetails]=useState<string|null>(null);
  const [review, setReview] = useState<{ cardId:string; sessionId:string } | null>(null);
  const activeFocusCard = cards.find(card => card.focusSession)?.id;
  const editCard = cards.find(card => card.id === editing?.id);
  const conflicts = studySessionsAfterDeadline(editCard, editing?.form.dueDate.trim() ?? '');
  const updateForm = (field: Partial<ProjectInput>) => {
    setValidation('');
    if (field.dueDate !== undefined || field.kind !== undefined) setReview(null);
    setEditing(current => current ? { ...current, form: { ...current.form, ...field } } : current);
  };

  async function saveCard() {
    if (!editing) return;
    const result = validateProject(editing.form);
    if ('error' in result) { setValidation(result.error); return; }
    const { value } = result;
    const id = editing.id ?? Crypto.randomUUID();
    let blocker = '';
    const ok = await write(existing => {
      if (!editing.id) return [...existing, { ...value, id, progress: [] }];
      const latest = existing.find(card => card.id === id);
      if (!latest) { blocker = 'This card is no longer available.'; return existing; }
      blocker = checkProjectEdit(latest, value) ?? '';
      if (blocker) return existing;
      return existing.map(card => card.id === id ? { ...card, ...value } : card);
    });
    if (blocker) { setValidation(blocker); return; }
    if (ok) { setEditing(null); setValidation(''); setReview(null); }
  }

  async function saveProgress() {
    if (!progress || !progress.note.trim()) return;
    const entry = { id: Crypto.randomUUID(), date: today, note: progress.note.trim() };
    if (await write(existing => existing.map(card => card.id === progress.id
      ? { ...card, progress: [entry, ...card.progress] } : card))) setProgress(null);
  }

  return <View style={styles.root}>
    <BlueHourHeader title="Project cards" back={{label:'Home',onPress:onHome,disabled:saving}}
      action={{label:'New card',onPress:()=>{ setFocusCard(undefined);setEditing({ id:null,form:{...blank} }); setProgress(null); setValidation(''); },disabled:!ready||saving}} />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.muted}>Keep your deadlines, next steps, and progress in one place. Cards are saved on this device for this account. Study reminders are optional.</Text>
      <Action label={returnToTimeline?"Back to Timeline":"Open Agenda"} onPress={onAgenda} disabled={saving} />
      {!!focusCard && <Action label="Show all cards" onPress={()=>{setFocusCard(undefined);setEditing(null);setProgress(null);setValidation('');setReview(null);}} disabled={saving} />}
      {ready && !!focusCard && !shownCards.length && <Text accessibilityLiveRegion="polite" style={styles.muted}>This card is no longer available.</Text>}
      {!!projects.reminderStatus && <Text accessibilityLiveRegion="polite" style={styles.error}>{projects.reminderStatus}</Text>}
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {!ready && <Text style={styles.muted}>{error ? 'Cards unavailable.' : 'Loading cards…'}</Text>}
      {!ready && !!error && <Action label="Try again" onPress={retryLoad} />}
      {ready&&!focusCard&&!editing&&!progress&&<FolderEvidenceReview projects={projects} today={today} initialOpen={initialFolderReview}/>}
      {editing && <View style={styles.card}>
        <Text style={styles.heading}>{editing.id ? 'Edit card' : 'New card'}</Text>
        <Text style={styles.label}>Card type: {editing.form.kind === 'exam' ? 'Exam' : 'Project'}</Text>
        <View style={styles.row}>
          <Action label="Exam" onPress={() => updateForm({ kind: 'exam' })} primary={editing.form.kind === 'exam'} />
          <Action label="Project" onPress={() => updateForm({ kind: 'project' })} primary={editing.form.kind === 'project'} />
        </View>
        <Text style={styles.label}>Name</Text>
        <TextInput accessibilityLabel="Card name" value={editing.form.title} onChangeText={title => updateForm({title})}
          placeholder="e.g. NCST exam" placeholderTextColor={theme.colors.textMuted} style={styles.input} maxLength={100} editable={!saving} />
        <Text style={styles.label}>Deadline (optional)</Text>
        <TextInput accessibilityLabel="Deadline" value={editing.form.dueDate} onChangeText={dueDate => updateForm({dueDate})}
          placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} style={styles.input} maxLength={10} editable={!saving} />
        <Text style={styles.label}>Next step (optional)</Text>
        <TextInput accessibilityLabel="Next step" value={editing.form.nextStep} onChangeText={nextStep => updateForm({nextStep})}
          placeholder="e.g. Practice recursion questions" placeholderTextColor={theme.colors.textMuted} style={styles.input} maxLength={200} editable={!saving} />
        {!!conflicts.length && <View style={styles.field}>
          <Text style={styles.label}>Study sessions after the new deadline</Text>
          <Text style={styles.muted}>Move these to the new exam date or earlier before saving. Nothing moves automatically.</Text>
          {conflicts.map(session => <View key={session.id} style={styles.entry}>
            <Text style={styles.copy}>
              {formatProjectDate(session.day)} · {session.topic || 'Study session'} · {session.minutes} min
              {session.reminderTime ? ' · Reminder set' : session.plannedTime ? ' · '+session.plannedTime+' (no alert)' : ''}
            </Text>
            {editCard && !editCard.completed && editing.form.kind === 'exam' && (
              review?.cardId === editCard.id && review.sessionId === session.id
                ? <>
                  <Text style={styles.muted}>Saving here updates this session only. Save the card separately to change the exam date.</Text>
                  <StudySessionForm session={session} today={today} deadline={editing.form.dueDate.trim()} timeZone={projects.timeZone} saving={saving}
                    onCancel={() => setReview(null)}
                    onSave={async fields => {
                      const ok = await changeStudy({cardId:editCard.id,sessionId:session.id},{kind:'edit',fields},today);
                      if (ok) {setReview(null);setValidation('');}
                      return ok;
                    }}/>
                </> : <Action label={`Move study session on ${formatProjectDate(session.day)}`} disabled={saving}
                  onPress={() => setReview({cardId:editCard.id,sessionId:session.id})}/>
            )}
          </View>)}
        </View>}
        {!!validation && <Text accessibilityLiveRegion="polite" style={styles.error}>{validation}</Text>}
        <View style={styles.row}>
          <Action label={saving ? 'Saving…' : 'Save card'} primary disabled={saving} onPress={() => void saveCard()} />
          <Action label="Cancel" disabled={saving} onPress={() => { setEditing(null); setValidation(''); setReview(null); }} />
        </View>
      </View>}
      {!editing && !!validation && <Text accessibilityLiveRegion="polite" style={styles.error}>{validation}</Text>}
      {ready && !cards.length && !editing && <Text style={styles.muted}>No cards yet. Add an exam or ongoing project when you’re ready.</Text>}
      {sortProjectCards(shownCards).map((card: ProjectCard) => <View key={card.id} style={styles.card}>
        <Text style={styles.label}>{card.kind === 'exam' ? 'Exam' : 'Project'}{card.completed ? ' · Complete' : ''}</Text>
        <Text style={styles.heading} accessibilityRole="header">{card.title}</Text>
        <Text style={styles.copy}>{card.dueDate ? `Deadline: ${formatProjectDate(card.dueDate)}` : 'No deadline set'}</Text>
        <Text style={styles.copy}>{card.nextStep ? `Next: ${card.nextStep}` : 'No next step set'}</Text>
        <View style={styles.row}>
          <Action label={`Edit ${card.title}`} disabled={saving} onPress={() => {
            setEditing({id:card.id,form:{title:card.title,kind:card.kind,dueDate:card.dueDate,nextStep:card.nextStep}});
            setProgress(null); setValidation('');
          }} />
          <Action label="Log progress" disabled={saving} onPress={() => { setProgress({ id: card.id, note: '' }); setEditing(null); }} />
          <Action label={card.completed ? 'Reopen' : 'Mark complete'} disabled={saving} onPress={() => {
            if (!card.completed && card.focusSession) {
              setValidation('Log or discard the focus session before closing this card.');
              return;
            }
            if (!card.completed && card.studyPlan?.sessions.some(session => !session.complete && session.onAgenda)) {
              setValidation('Finish or remove the linked study sessions before closing this card.');
              return;
            }
            setValidation('');
            void write(existing => existing.map(item => item.id === card.id ? { ...item, completed: !item.completed } : item));
          }} />
        </View>
        {progress?.id === card.id && <View style={styles.field}>
          <TextInput accessibilityLabel="Progress note" value={progress.note} onChangeText={note => setProgress({...progress,note})}
            placeholder="What moved forward? What got in the way?" placeholderTextColor={theme.colors.textMuted}
            style={[styles.input, styles.multiline]} maxLength={400} editable={!saving} multiline />
          <View style={styles.row}>
            <Action label="Save progress" primary disabled={!progress.note.trim() || saving} onPress={() => void saveProgress()} />
            <Action label="Cancel note" disabled={saving} onPress={() => setProgress(null)} />
          </View>
        </View>}
        {card.kind==='exam'&&<ExamSyllabus card={card} today={today} timeZone={projects.timeZone} saving={saving}
          onSave={async chapter=>{
            let blocker='';
            const ok=await write(existing=>existing.map(item=>{
              if(item.id!==card.id)return item;
              if(item.completed||item.kind!=='exam'){blocker='Reopen the exam before editing its syllabus.';return item;}
              const chapters=item.chapters??[];
              const prior=chapters.find(c=>c.id===chapter.id);
              if((!prior||chapterIdentityKey(prior)!==chapterIdentityKey(chapter))&&chapters.some(c=>c.id!==chapter.id&&chapterIdentityKey(c)===chapterIdentityKey(chapter))){
                blocker='That subject and chapter name already exist. Edit the saved chapter instead.';return item;
              }
              const updated=chapters.some(c=>c.id===chapter.id)?chapters.map(c=>c.id===chapter.id?chapter:c):[...chapters,chapter];
              const studyPlan=item.studyPlan?{...item.studyPlan,sessions:item.studyPlan.sessions.map(s=>
                s.chapterId===chapter.id&&!s.complete&&s.day>=today?{...s,topic:(chapter.subject+': '+chapter.title).slice(0,100)}:s)}:undefined;
              return {...item,chapters:updated,studyPlan};
            }));
            return {ok:ok&&!blocker,error:blocker||undefined};
          }}
          onRemove={async id=>{
            let blocker='';
            const ok=await write(existing=>existing.map(item=>{
              if(item.id!==card.id)return item;
              if(!canRemoveChapter(item,id)){blocker='Keep chapters that have study sessions or revision cards.';return item;}
              return {...item,chapters:(item.chapters??[]).filter(c=>c.id!==id)};
            }));
            return {ok:ok&&!blocker,error:blocker||undefined};
          }}
          onPlan={async(chapterId,sessionId,day,minutes,reviewDay,zone)=>{
            if(reviewDay!==today||zone!==projects.timeZone||profileDayKey(new Date(),zone)!==reviewDay)return {ok:false,error:'The LifeQuest calendar changed. Open a new study block review.'};
            let blocker='';
            const ok=await write(existing=>existing.map(item=>{
              if(item.id!==card.id)return item;
              const result=addChapterSession(item,chapterId,sessionId,day,minutes,today);
              if('error'in result){blocker=result.error;return item;}return result.card;
            }));
            return {ok:ok&&!blocker,error:blocker||undefined};
          }}/>}
        {card.kind==='exam'&&!card.completed&&!!card.chapters?.length&&<SyllabusStudyReview cards={cards} card={card} today={today} zone={projects.timeZone} saving={saving}
          onSave={async review=>{
            let blocker='';
            const ok=await write(existing=>{
              const result=applySyllabusReview(existing,card.id,review,profileDayKey(new Date(),projects.timeZone)??today,projects.timeZone);
              if('error'in result){blocker=result.error;return existing;}return result.cards;
            });
            return {ok:ok&&!blocker,error:blocker||undefined};
          }}/>}
        {card.kind === 'exam' && !card.completed && <WeeklyStudyPlan plan={card.studyPlan}
          deadline={card.dueDate} today={today} timeZone={projects.timeZone} saving={saving}
          onChange={(sessionId, change) => changeStudy({cardId:card.id, sessionId}, change, today)}
          onSave={change => write(existing => existing.map(item => item.id === card.id
            ? { ...item, studyPlan: change(item.studyPlan ?? { targetMinutes: 0, sessions: [] }) } : item))} />}
        {(!card.completed || card.focusSession) && <CardFocusTimer card={card} today={today} zone={projects.timeZone} disabled={saving}
          anotherCardActive={!!activeFocusCard && activeFocusCard !== card.id}
          onAction={async action=>{
            let changed=false;
            const guard=()=>focusScope.current.owner===projects.ownerId&&focusScope.current.zone===projects.timeZone;
            const ok=await write(existing=>{
              const day=profileDayKey(new Date(),projects.timeZone);if(!day)return existing;
              const next=updateCardFocus(existing,card.id,action,day,Date.now());changed=next!==existing;return next;
            },guard);
            return ok&&changed;
          }}
          onLog={async focusReview=>{
            let blocker='',changed=false;
            const guard=()=>focusScope.current.owner===projects.ownerId&&focusScope.current.today===focusReview.reviewDay&&focusScope.current.zone===focusReview.zone&&profileDayKey(new Date(),focusReview.zone)===focusReview.reviewDay;
            if(!guard())return {ok:false,error:'The profile day or time zone changed. Reopen the focus review.'};
            const ok=await write(existing=>{
              const result=applyFocusLogReview(existing,focusReview,focusScope.current.today,focusScope.current.zone,Date.now());
              if('error'in result){blocker=result.error;return existing;}
              changed=result.cards!==existing;return result.cards;
            },guard);
            return {ok:ok&&changed,error:blocker||(!ok?'Could not confirm the local save; your timer remains available after reload.':undefined)};
          }}/>}
        <RevisionPractice questions={card.revisionQuestions ?? []} chapters={card.chapters??[]} today={today} timeZone={projects.timeZone} saving={saving}
          onLogResult={async round => {
            let blocker='';
            const ok=await write(existing=>existing.map(item=>{
              if(item.id!==card.id)return item;
              const result=applyRevisionRound(item,round,profileDayKey(new Date(),projects.timeZone)??today,projects.timeZone);
              if('error'in result){blocker=result.error;return item;}return result.card;
            }));
            return {ok:ok&&!blocker,error:blocker||undefined};
          }}
          onChange={update => write(existing => existing.map(item => item.id === card.id
            ? { ...item, revisionQuestions: update(item.revisionQuestions ?? []) } : item))} />
        <ProjectEvidence saved={card.fileEvidence} title={card.title} disabled={saving}
          onChange={fileEvidence => write(existing => existing.map(item => item.id === card.id ? { ...item, fileEvidence } : item))} />
        {card.progress.length > 0 && <Text style={styles.label}>Progress history</Text>}
        {card.progress.map(entry => <View key={entry.id} style={styles.entry}>
          <Text style={styles.muted}>{formatProjectDate(entry.date)}</Text>
          <Text style={styles.copy}>{entry.note}</Text>
          {!!entry.focusLog&&<Text style={styles.muted}>{entry.focusLog.studySessionId?'Credited to study: '+(entry.focusLog.studyTopic||'Study block'):'Focus note only · no study credit'} · {entry.focusLog.finishedZone}</Text>}
          {entry.revisionRound&&<>
            <Action label={recallDetails===entry.id?'Hide recall details':'View recall details'} disabled={saving} onPress={()=>setRecallDetails(previous=>previous===entry.id?null:entry.id)}/>
            {recallDetails===entry.id&&entry.revisionRound.answers.map(a=><View key={a.question.id} style={styles.entry}>
              <Text style={styles.copy}>{a.question.prompt}</Text>
              <Text style={styles.muted}>{a.question.choices?(a.recalled?'Correct choice':'Incorrect choice'):(a.recalled?'Remembered':'Needs another look')}</Text>
              {a.question.choices&&a.selectedChoice!==undefined&&<Text style={styles.muted}>Chose: {a.question.choices[a.selectedChoice]} · Correct: {a.question.answer}</Text>}
              {!a.question.choices&&<Text style={styles.muted}>Answer: {a.question.answer}</Text>}
              {!!a.question.explanation&&<Text style={styles.copy}>Explanation: {a.question.explanation}</Text>}
            </View>)}
          </>}
        </View>)}
      </View>)}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  root:{flex:1,minHeight:0,backgroundColor:theme.colors.surface},
  content:{padding:14,gap:12},
  card:{backgroundColor:theme.colors.surfaceMuted,borderWidth:1,borderColor:theme.colors.border,
    borderRadius:14,padding:14,gap:7},
  heading:{fontSize:18,fontWeight:'700',color:theme.colors.textPrimary},
  muted:{fontSize:14,color:theme.colors.textSecondary,lineHeight:20},
  copy:{fontSize:15,color:theme.colors.textPrimary,lineHeight:22},
  label:{fontSize:13,fontWeight:'700',color:theme.colors.textSecondary},
  input:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,
    backgroundColor:theme.colors.surface,color:theme.colors.textPrimary,paddingHorizontal:10},
  multiline:{minHeight:74,paddingTop:8},
  row:{flexDirection:'row',flexWrap:'wrap',gap:5},
  field:{gap:6},
  action:{ ...buttonArt.tile, minHeight:44,justifyContent:'center',paddingHorizontal:9 },
  actionText:{ ...buttonArt.label },
  primary:{ ...buttonArt.primary },
  primaryText:{ ...buttonArt.label },
  disabled:{opacity:0.55},
  error:{color:theme.colors.errorText},
  entry:{borderLeftWidth:2,borderLeftColor:theme.colors.border,paddingLeft:8},
});
