import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { formatProjectDate, revisionDue, type ExamChapter, type RevisionAnswer, type RevisionQuestion, type RevisionRound } from '@foundation/core';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { theme } from '../theme/theme';
import { StudyAction } from './StudySessionForm';

type Round = {
  questions: readonly RevisionQuestion[];
  position: number;
  revealed: boolean;
  answers: RevisionAnswer[];
  id: string;
  day: string;
  timeZone: string;
  logged: boolean;
};

export default function RevisionPractice({ questions, chapters, today, timeZone, saving, onChange, onLogResult }: {
  questions: readonly RevisionQuestion[];
  chapters: readonly ExamChapter[];
  today: string;
  timeZone: string;
  saving: boolean;
  onLogResult: (result:RevisionRound) => Promise<{ok:boolean;error?:string}>;
  onChange: (update: (before: RevisionQuestion[]) => RevisionQuestion[]) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<RevisionQuestion | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [scope,setScope]=useState<string|null>(null);
  const [error,setError]=useState('');
  const current = round?.questions[round.position];
  const activeScope=chapters.some(c=>c.id===scope)?scope:null;
  const scoped=questions.filter(q=>!activeScope||q.chapterId===activeScope);
  const due=scoped.filter(q=>revisionDue(q,today));
  const missed=round?.answers.filter(a=>!a.recalled)??[];
  const stale=!!round&&(round.day!==today||round.timeZone!==timeZone);


  function start(items: readonly RevisionQuestion[]) {
    if(!items.length)return;
    setError('');
    setRound({ questions: items.slice(0,500), position: 0, revealed: false, answers: [], logged: false,id:Crypto.randomUUID(),day:today,timeZone });
  }

  function grade(recalled: boolean) {
    setRound(previous => {
      const question = previous?.questions[previous.position];
      if (!previous || !previous.revealed || !question) return previous;
      return {
        ...previous,
        position: previous.position + 1,
        revealed: false,
        answers: [...previous.answers,{question,recalled}],
      };
    });
  }

  async function save() {
    if (!editor || saving) return;
    const prompt = editor.prompt.trim();
    const answer = editor.answer.trim();
    if (!prompt || !answer) return;
    const prior=questions.find(q=>q.id===editor.id);
    const saved = { id: editor.id || Crypto.randomUUID(), prompt, answer, chapterId:editor.chapterId,
      schedule:prior?.prompt===prompt&&prior?.answer===answer?prior.schedule:undefined };
    const ok = await onChange(before => before.some(q=>q.id===saved.id)
      ? before.map(item => item.id === saved.id ? saved : item)
      : [...before, saved]);
    if (ok) setEditor(null);
  }

  return <View style={styles.panel}>
    <StudyAction label={open ? 'Close revision practice' : 'Open revision practice'} disabled={saving} onPress={() => {
      if (open) {
        setEditor(null);
        setRound(null);
        setRemoveId(null);
        setError('');
      }
      setOpen(!open);
    }} />
    {open && <>
      {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {stale&&<Text accessibilityLiveRegion="polite" style={styles.error}>The LifeQuest day or time zone changed. Restart the round before saving its result.</Text>}
      {round ? current ? <>
        <Text style={styles.muted}>Question {round.position + 1} of {round.questions.length}</Text>
        <View accessibilityLabel="Questions answered" accessibilityRole="progressbar" accessibilityValue={{min:0,max:round.questions.length,now:round.position}} style={styles.track}>
          <View style={[styles.fill,{width:`${round.position/round.questions.length*100}%`}]}/>
        </View>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.title}>{current.prompt}</Text>
        {round.revealed ? <>
          <Text accessibilityLiveRegion="polite" style={styles.copy}>{current.answer}</Text>
          <View style={styles.actions}>
            <StudyAction label="I remembered" onPress={() => grade(true)} />
            <StudyAction label="Practise again" onPress={() => grade(false)} />
          </View>
        </> : <StudyAction label="Reveal answer" onPress={() => setRound(previous=>previous&&previous.position===round.position?{...previous,revealed:true}:previous)} />}
        <StudyAction label="End round" onPress={() => setRound(null)} />
      </> : <>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.title}>
          {round.questions.length - missed.length} of {round.questions.length} recalled
        </Text>
        <Text style={styles.muted}>{round.logged?'Saved. Due cards now have their next review date.':'Save to log the result and set the next review dates for cards that were due. Early practice does not advance a date.'}</Text>
        <StudyAction label={round.logged ? 'Revision result saved' : 'Log revision result'}
          disabled={saving || round.logged || stale} onPress={() => {
            void onLogResult({id:round.id,day:round.day,timeZone:round.timeZone,answers:round.answers}).then(result => {
              if(result.ok){setError('');setRound(previous => previous === round ? { ...round, logged: true } : previous);}
              else setError(result.error??'Could not save the result. Try again.');
            });
          }} />
        {!!missed.length && <StudyAction label="Retry missed questions" disabled={saving} onPress={() => {
          const ids=new Set(missed.map(a=>a.question.id));
          start(questions.filter(q=>ids.has(q.id)));
        }} />}
        <StudyAction label="Back to questions" disabled={saving} onPress={() => {setRound(null);setError('');}} />
      </> : editor ? <>
        <Text style={styles.muted}>Question</Text>
        <TextInput accessibilityLabel="Revision question" value={editor.prompt} editable={!saving} multiline
          maxLength={200} style={styles.input} onChangeText={prompt => setEditor({ ...editor, prompt })} />
        <Text style={styles.muted}>Answer</Text>
        <TextInput accessibilityLabel="Revision answer" value={editor.answer} editable={!saving} multiline
          maxLength={600} style={styles.input} onChangeText={answer => setEditor({ ...editor, answer })} />
        {!!chapters.length&&<>
          <Text style={styles.muted}>Link to a chapter (optional)</Text>
          <View style={styles.actions}>
            <StudyAction label={editor.chapterId?'No chapter':'✓ No chapter'} accessibilityLabel="No chapter" disabled={saving} onPress={()=>setEditor({...editor,chapterId:undefined})}/>
            {chapters.map(c=><StudyAction key={c.id} label={(editor.chapterId===c.id?'✓ ':'')+c.title} accessibilityLabel={'Link question to '+c.title} disabled={saving} onPress={()=>setEditor({...editor,chapterId:c.id})}/>)}
          </View>
        </>}
        {editor.schedule&&<Text style={styles.muted}>Changing the question or answer resets its review schedule. Past results are retained.</Text>}
        <View style={styles.actions}>
          <StudyAction label="Save question" disabled={saving || !editor.prompt.trim() || !editor.answer.trim()}
            onPress={() => void save()} />
          <StudyAction label="Cancel question edit" disabled={saving} onPress={() => setEditor(null)} />
        </View>
      </> : <>
        <Text style={styles.title}>Your recall cards</Text>
        <Text style={styles.muted}>{questions.length ? 'Stored on this device. Recall cards return after 1, 3, 7, 14 and 30 days; a missed due card returns tomorrow.' : 'Add a question and answer to start a revision round.'}</Text>
        {!!chapters.length&&<View style={styles.actions}>
          <StudyAction label={activeScope?'All chapters':'✓ All chapters'} accessibilityLabel="All chapters" disabled={saving} onPress={()=>setScope(null)}/>
          {chapters.map(c=><StudyAction key={c.id} label={(activeScope===c.id?'✓ ':'')+c.title} accessibilityLabel={'Revision chapter '+c.title} disabled={saving} onPress={()=>setScope(c.id)}/>)}
        </View>}
        {scoped.length>500&&<Text style={styles.muted}>Each round covers up to 500 cards. Use chapter filters for smaller rounds.</Text>}
        {!!questions.length&&<Text accessibilityLiveRegion="polite" style={styles.title}>{due.length} due · {scoped.length} total</Text>}
        <View style={styles.actions}>
          <StudyAction label="Add question" disabled={saving} onPress={() => {
            setRemoveId(null);
            setEditor({ id: Crypto.randomUUID(), prompt: '', answer: '', chapterId:activeScope??undefined });
          }} />
          {!!due.length && <StudyAction label="Review due cards" disabled={saving} onPress={()=>{setRemoveId(null);start(due)}} />}
          {!!scoped.length && <StudyAction label="Start revision" disabled={saving} onPress={() => {
            setRemoveId(null);
            start(scoped);
          }} />}
        </View>
        {scoped.map(question => <View style={styles.question} key={question.id}>
          {!!question.chapterId&&<Text style={styles.muted}>{chapters.find(c=>c.id===question.chapterId)?.title}</Text>}
          <Text style={styles.copy}>{question.prompt}</Text>
          <Text style={styles.muted}>{revisionDue(question,today)?'Due for review':question.schedule?'Next review: '+formatProjectDate(question.schedule.dueOn):'New card'}</Text>
          <View style={styles.actions}>
            {removeId === question.id ? <>
              <Text style={styles.muted}>Remove this card from future practice? Past results stay in progress history.</Text>
              <StudyAction label="Confirm remove question" disabled={saving} onPress={() => {
                void onChange(before => before.filter(item => item.id !== question.id)).then(ok => {
                  if (ok) setRemoveId(null);
                });
              }} />
              <StudyAction label="Keep question" disabled={saving} onPress={() => setRemoveId(null)} />
            </> : <>
              <StudyAction label="Edit" accessibilityLabel={`Edit question: ${question.prompt}`} disabled={saving} onPress={() => setEditor(question)} />
              <StudyAction label="Remove" accessibilityLabel={`Remove question: ${question.prompt}`} disabled={saving} onPress={() => setRemoveId(question.id)} />
            </>}
          </View>
        </View>)}
      </>}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  panel: { padding: 10, gap: 8, backgroundColor: blue.paper, borderWidth: 1, borderColor: blue.paperBorder, borderRadius: 12 },
  error:{fontSize:14,color:theme.colors.errorText},
  track:{height:8,borderRadius:5,backgroundColor:blue.paperBorder,overflow:'hidden'},
  fill:{height:8,backgroundColor:'#795caa',borderRadius:5},
  title: { fontSize: 16, fontWeight: '700', color: blue.ink },
  muted: { fontSize: 13, color: blue.secondary },
  copy: { fontSize: 15, color: blue.ink, lineHeight: 21 },
  input: { minHeight: 44, padding: 8, borderWidth: 1, borderColor: blue.paperBorder, borderRadius: 8, color: blue.ink, backgroundColor: theme.colors.surface },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  question: { borderTopWidth: 1, borderTopColor: blue.paperBorder, paddingTop: 6 },
});
