import type {LearningStep} from './learningPath';
import type { ChapterImport } from './chatSyllabus';
import type { FocusLogRecord,FocusSession } from './focusSession';
import type { ProjectFileEvidence } from './fileEvidence';
import type { ExamChapter, RevisionSchedule, RevisionRound } from './revisionPlan';
import type { StudyPlan, StudySession } from './studyWeek';

export type ProjectInput = { title: string; kind: 'exam' | 'project'; dueDate: string; nextStep: string };
export type ProjectProgress = { id: string; date: string; note: string; revisionRound?: RevisionRound; focusLog?:FocusLogRecord };
export type RevisionQuestion = { id: string; prompt: string; answer: string; explanation?:string; chapterId?: string; schedule?: RevisionSchedule; choices?: string[]; correctChoice?: number };
export type ProjectCard = ProjectInput & { id: string; progress: ProjectProgress[]; completed?: boolean; studyPlan?: StudyPlan; fileEvidence?: ProjectFileEvidence; revisionQuestions?: RevisionQuestion[]; chapters?: ExamChapter[]; syllabusImports?: ChapterImport[]; focusSession?: FocusSession;learningPath?:LearningStep[] };

export function validProjectDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateProject(input: ProjectInput): { value: ProjectInput } | { error: string } {
  const title = input.title.trim();
  const dueDate = input.dueDate.trim();
  const nextStep = input.nextStep.trim();
  if (!title || title.length > 100) return { error: 'Enter a name of up to 100 characters.' };
  if (dueDate && !validProjectDate(dueDate)) return { error: 'Enter a real date as YYYY-MM-DD, or leave it blank.' };
  if (nextStep.length > 200) return { error: 'Keep the next step under 200 characters.' };
  return { value: { title, dueDate, nextStep, kind: input.kind } };
}

export function sortProjectCards(cards: readonly ProjectCard[]): ProjectCard[] {
  return [...cards].sort((a, b) => Number(!!a.completed) - Number(!!b.completed)
    || Number(!a.dueDate) - Number(!b.dueDate)
    || a.dueDate.localeCompare(b.dueDate)
    || a.title.localeCompare(b.title));
}

export function nextDatedProject(cards: readonly ProjectCard[], today: string, examOnly = false): ProjectCard | null {
  return sortProjectCards(cards).find(card => !card.completed && !!card.dueDate
    && card.dueDate >= today && (!examOnly || card.kind === 'exam')) ?? null;
}

export function formatProjectDate(date: string): string {
  if (!validProjectDate(date)) return date;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(date + 'T00:00:00Z'));
}

/** These sessions must be moved explicitly before saving a conflicting exam date. */
export function studySessionsAfterDeadline(card: ProjectCard | undefined, deadline: string): StudySession[] {
  if (!card || card.kind !== 'exam' || !validProjectDate(deadline) || card.dueDate === deadline) return [];
  return (card.studyPlan?.sessions ?? [])
    .filter(session => !session.complete && session.day > deadline)
    .sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
}

export function checkProjectEdit(card: ProjectCard, input: ProjectInput): string | null {
  if(input.kind!=='project'&&card.learningPath?.length)return 'Keep this as a project to preserve its learning path.';
  if (input.kind !== 'exam' && (card.studyPlan?.sessions.length || card.chapters?.length)) {
    return 'This card has study history. Keep it as an exam card to keep that history visible.';
  }
  if (studySessionsAfterDeadline(card, input.dueDate).length) {
    return 'Move the listed sessions before saving the new exam date.';
  }
  return null;
}
