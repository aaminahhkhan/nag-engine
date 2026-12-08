import type { ProjectFileEvidence } from './fileEvidence';
import type { StudyPlan } from './studyWeek';

export type ProjectInput = { title: string; kind: 'exam' | 'project'; dueDate: string; nextStep: string };
export type ProjectProgress = { id: string; date: string; note: string };
export type ProjectCard = ProjectInput & { id: string; progress: ProjectProgress[]; completed?: boolean; studyPlan?: StudyPlan; fileEvidence?: ProjectFileEvidence };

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
