import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isFocusSession, restoreFileEvidence, validProjectDate, validReminderTime, updateStudySession, type ProjectCard, type RevisionQuestion, type StudySessionRef, type StudySessionChange } from '@foundation/core';

function restoreRevisionQuestions(input: unknown): RevisionQuestion[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const seen = new Set<string>();
  return input.filter((item): item is RevisionQuestion => {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)
      || typeof item.prompt !== 'string' || !item.prompt.trim() || item.prompt.length > 200
      || typeof item.answer !== 'string' || !item.answer.trim() || item.answer.length > 600) return false;
    seen.add(item.id);
    return true;
  });
}

export function useProjectCards(userId: string, timeZone: string) {
  const key = `@lifequest/project-cards/v1/${userId}`;
  const [cards, setCards] = useState<ProjectCard[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const latest = useRef<ProjectCard[]>([]);
  const locked = useRef(false);

  useEffect(() => {
    let active = true;
    setReady(false);
    setError('');
    void AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      const parsed: unknown = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.some(card => !card || typeof card.id !== 'string' ||
        typeof card.title !== 'string' || typeof card.dueDate !== 'string' || !Array.isArray(card.progress) ||
        (card.studyPlan !== undefined && (!card.studyPlan || !Number.isInteger(card.studyPlan.targetMinutes) ||
          !Array.isArray(card.studyPlan.sessions) || card.studyPlan.sessions.some((item: { day?: string; minutes?: number; onAgenda?: boolean; reminderTime?: string | null }) =>
            !item || typeof item.day !== 'string' || !validProjectDate(item.day) || !Number.isInteger(item.minutes) ||
              (item.onAgenda !== undefined && typeof item.onAgenda !== 'boolean') ||
              (item.reminderTime != null && (typeof item.reminderTime !== 'string' || !validReminderTime(item.reminderTime)))))))) {
        throw new Error('Invalid saved cards');
      }
      const cards = (parsed as ProjectCard[]).map(card=>({
        ...card,
        fileEvidence: restoreFileEvidence(card.fileEvidence),
        revisionQuestions: restoreRevisionQuestions(card.revisionQuestions),
        focusSession: isFocusSession(card.focusSession) ? card.focusSession : undefined,
      }));
      latest.current = cards;
      setCards(cards);
      setReady(true);
    }).catch(() => {
      if (active) setError('Could not open saved cards. Try again; nothing was overwritten.');
    });
    return () => { active = false; };
  }, [key, retry]);

  const write = useCallback(async (change: (before: ProjectCard[]) => ProjectCard[]) => {
    if (!ready || locked.current) return false;
    locked.current = true;
    setSaving(true);
    setError('');
    try {
      const next = change(latest.current);
      if (next === latest.current) return true;
      await AsyncStorage.setItem(key, JSON.stringify(next));
      latest.current = next;
      setCards(next);
      return true;
    } catch {
      setError('Could not save. Your changes are still here to retry.');
      return false;
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }, [key, ready]);
  const retryLoad = useCallback(() => setRetry(value => value + 1), []);
  const changeStudy = useCallback((ref: StudySessionRef, change: StudySessionChange, today: string) =>
    write(before => updateStudySession(before, ref, change, today, timeZone)), [write, timeZone]);
  return { cards, ready, timeZone, saving, error, write, retryLoad, changeStudy };
}
