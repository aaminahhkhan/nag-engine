import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import type { RevisionQuestion } from '@foundation/core';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { theme } from '../theme/theme';
import { StudyAction } from './StudySessionForm';

type Round = {
  questions: readonly RevisionQuestion[];
  position: number;
  revealed: boolean;
  missed: RevisionQuestion[];
  logged: boolean;
};

export default function RevisionPractice({ questions, saving, onChange, onLogResult }: {
  questions: readonly RevisionQuestion[];
  saving: boolean;
  onLogResult: (recalled: number, total: number) => Promise<boolean>;
  onChange: (update: (before: RevisionQuestion[]) => RevisionQuestion[]) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<RevisionQuestion | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const current = round?.questions[round.position];

  function start(items: readonly RevisionQuestion[]) {
    setRound({ questions: items, position: 0, revealed: false, missed: [], logged: false });
  }

  function grade(recalled: boolean) {
    setRound(previous => {
      const question = previous?.questions[previous.position];
      if (!previous || !previous.revealed || !question) return previous;
      return {
        ...previous,
        position: previous.position + 1,
        revealed: false,
        missed: recalled ? previous.missed : [...previous.missed, question],
      };
    });
  }

  async function save() {
    if (!editor || saving) return;
    const prompt = editor.prompt.trim();
    const answer = editor.answer.trim();
    if (!prompt || !answer) return;
    const saved = { id: editor.id || Crypto.randomUUID(), prompt, answer };
    const ok = await onChange(before => editor.id
      ? before.map(item => item.id === editor.id ? saved : item)
      : [...before, saved]);
    if (ok) setEditor(null);
  }

  return <View style={styles.panel}>
    <StudyAction label={open ? 'Close revision practice' : 'Open revision practice'} disabled={saving} onPress={() => {
      if (open) {
        setEditor(null);
        setRound(null);
        setRemoveId(null);
      }
      setOpen(!open);
    }} />
    {open && <>
      {round ? current ? <>
        <Text style={styles.muted}>Question {round.position + 1} of {round.questions.length}</Text>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.title}>{current.prompt}</Text>
        {round.revealed ? <>
          <Text accessibilityLiveRegion="polite" style={styles.copy}>{current.answer}</Text>
          <View style={styles.actions}>
            <StudyAction label="I remembered" onPress={() => grade(true)} />
            <StudyAction label="Practise again" onPress={() => grade(false)} />
          </View>
        </> : <StudyAction label="Reveal answer" onPress={() => setRound({ ...round, revealed: true })} />}
        <StudyAction label="End round" onPress={() => setRound(null)} />
      </> : <>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.title}>
          {round.questions.length - round.missed.length} of {round.questions.length} recalled
        </Text>
        <StudyAction label={round.logged ? 'Revision result saved' : 'Log revision result'}
          disabled={saving || round.logged} onPress={() => {
            void onLogResult(round.questions.length - round.missed.length, round.questions.length).then(ok => {
              if (ok) setRound(previous => previous === round ? { ...round, logged: true } : previous);
            });
          }} />
        {!!round.missed.length && <StudyAction label="Retry missed questions" onPress={() => start(round.missed)} />}
        <StudyAction label="Back to questions" onPress={() => setRound(null)} />
      </> : editor ? <>
        <Text style={styles.muted}>Question</Text>
        <TextInput accessibilityLabel="Revision question" value={editor.prompt} editable={!saving} multiline
          maxLength={200} style={styles.input} onChangeText={prompt => setEditor({ ...editor, prompt })} />
        <Text style={styles.muted}>Answer</Text>
        <TextInput accessibilityLabel="Revision answer" value={editor.answer} editable={!saving} multiline
          maxLength={600} style={styles.input} onChangeText={answer => setEditor({ ...editor, answer })} />
        <View style={styles.actions}>
          <StudyAction label="Save question" disabled={saving || !editor.prompt.trim() || !editor.answer.trim()}
            onPress={() => void save()} />
          <StudyAction label="Cancel question edit" disabled={saving} onPress={() => setEditor(null)} />
        </View>
      </> : <>
        <Text style={styles.muted}>{questions.length ? 'Questions are saved on this device.' : 'Add a question and answer to start a revision round.'}</Text>
        <View style={styles.actions}>
          <StudyAction label="Add question" disabled={saving} onPress={() => {
            setRemoveId(null);
            setEditor({ id: '', prompt: '', answer: '' });
          }} />
          {!!questions.length && <StudyAction label="Start revision" disabled={saving} onPress={() => {
            setRemoveId(null);
            start(questions);
          }} />}
        </View>
        {questions.map(question => <View style={styles.question} key={question.id}>
          <Text style={styles.copy}>{question.prompt}</Text>
          <View style={styles.actions}>
            {removeId === question.id ? <>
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
  panel: { paddingHorizontal: 10, gap: 6, backgroundColor: blue.paper, borderWidth: 1, borderColor: blue.paperBorder, borderRadius: 12 },
  title: { fontSize: 16, fontWeight: '700', color: blue.ink },
  muted: { fontSize: 13, color: blue.secondary },
  copy: { fontSize: 15, color: blue.ink, lineHeight: 21 },
  input: { minHeight: 44, padding: 8, borderWidth: 1, borderColor: blue.paperBorder, borderRadius: 8, color: blue.ink, backgroundColor: theme.colors.surface },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  question: { borderTopWidth: 1, borderTopColor: blue.paperBorder, paddingTop: 6 },
});
