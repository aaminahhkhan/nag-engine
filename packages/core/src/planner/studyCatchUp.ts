import { validProjectDate, type ProjectCard } from './projects';
import { updateStudySession, type StudySession, type StudySessionRef } from './studyWeek';

export type CatchUpAvailability = { day: string; minutes: number };
export type CatchUpMove = StudySessionRef & { title: string; from: string; to: string; minutes: number; plannedTime?: string | null; reminderTime: string | null };
export type CatchUpPlan = { moves: CatchUpMove[]; left: number };
const BUFFER_MINUTES = 5;
const MAX_PER_DAY = 2;

export type StudyHorizon = 7 | 14;

export function studyDatesFrom(today: string, horizon: StudyHorizon): string[] {
  if (!validProjectDate(today)) return [];
  const start = Date.parse(today + 'T00:00:00Z');
  return Array.from({length: horizon === 14 ? 14 : 7}, (_,i) => new Date(start + i * 86_400_000).toISOString().slice(0,10));
}

export function catchUpDays(today: string, horizon: StudyHorizon = 7): string[] {
  return studyDatesFrom(today, horizon);
}

function identityCounts(rows:readonly {id:string}[]):Map<string,number>{
  const counts=new Map<string,number>();
  for(const row of rows)counts.set(row.id,(counts.get(row.id)??0)+1);
  return counts;
}
function missedSessions(cards: readonly ProjectCard[], today: string) {
  const cardCounts=identityCounts(cards);
  return cards.flatMap(card=>{
    if(card.kind!=='exam'||card.completed||cardCounts.get(card.id)!==1)return [];
    const sessions=card.studyPlan?.sessions??[],sessionCounts=identityCounts(sessions);
    return sessions.filter(session=>!session.complete&&
      validProjectDate(session.day)&&session.day<today&&
      card.focusSession?.studyTarget?.id!==session.id&&sessionCounts.get(session.id)===1&&
      Number.isInteger(session.minutes)&&session.minutes>=1&&session.minutes<=240)
      .map(session=>({card,session}));
  });
}

export function countMissedStudy(cards: readonly ProjectCard[], today: string) {
  return validProjectDate(today) ? missedSessions(cards, today).length : 0;
}

export function proposeStudyCatchUp(
  cards: readonly ProjectCard[], today: string, availability: readonly CatchUpAvailability[], horizon: StudyHorizon = 7,
): CatchUpPlan {
  const validDays = new Set(catchUpDays(today, horizon));
  if (!validDays.size) return {moves: [], left: 0};
  const planned = new Map<string, {room: number; count: number}>();
  for (const {day, minutes} of availability) {
    if (validDays.has(day) && Number.isInteger(minutes) && minutes >= 1 && minutes <= 240 && !planned.has(day)) {
      planned.set(day, {room: Math.max(0, minutes - BUFFER_MINUTES), count: 0});
    }
  }
  const days = [...planned.keys()].sort();
  const candidates = missedSessions(cards, today).sort((a,b) =>
    (a.card.dueDate || '9999').localeCompare(b.card.dueDate || '9999') ||
    a.session.day.localeCompare(b.session.day) || a.card.id.localeCompare(b.card.id) ||
    a.session.id.localeCompare(b.session.id));
  const result: CatchUpMove[] = [];
  for (const {card, session} of candidates) {
    if (card.dueDate && (!validProjectDate(card.dueDate) || card.dueDate < today)) continue;
    const day = days.find(day => {
      const slot = planned.get(day)!;
      return (!card.dueDate || day <= card.dueDate) && slot.count < MAX_PER_DAY && slot.room >= session.minutes;
    });
    if (!day) continue;
    const slot = planned.get(day)!;
    slot.room -= session.minutes;
    slot.count++;
    result.push({
      cardId: card.id, sessionId: session.id, title: session.topic || card.title,
      from: session.day, to: day, minutes: session.minutes, reminderTime: session.reminderTime ?? null,
      ...(session.plannedTime!==undefined?{plannedTime:session.plannedTime}:{}),
    });
  }
  return {moves: result, left: candidates.length - result.length};
}

function actionKey(move: Pick<CatchUpMove, 'cardId'|'sessionId'>) {
  return JSON.stringify([move.cardId, move.sessionId]);
}

function matchesReview(previous: CatchUpMove, fresh: CatchUpMove) {
  return previous.from === fresh.from && previous.to === fresh.to && previous.title === fresh.title &&
    previous.minutes === fresh.minutes && previous.reminderTime === fresh.reminderTime && previous.plannedTime===fresh.plannedTime;
}

export function applyStudyCatchUp(
  cards: ProjectCard[], today: string, availability: readonly CatchUpAvailability[], reviewed: readonly CatchUpMove[], horizon: StudyHorizon = 7,
): ProjectCard[] | null {
  if (!reviewed.length) return null;
  const fresh = new Map(proposeStudyCatchUp(cards,today,availability,horizon).moves.map(move => [actionKey(move),move]));
  let next = cards;
  for (const move of reviewed) {
    const key = actionKey(move);
    const current = fresh.get(key);
    if (!current || !matchesReview(move,current)) return null;
    fresh.delete(key);
    const session: StudySession | undefined = next.find(card => card.id === move.cardId)?.studyPlan?.sessions
      .find(item => item.id === move.sessionId);
    if (!session) return null;
    const updated = updateStudySession(next,move,{kind:'edit',fields:{
      day: move.to, minutes: session.minutes, topic: session.topic, onAgenda: session.onAgenda === true, reminderTime: null, ...(session.plannedTime!==undefined?{plannedTime:null}:{}),
    }},today);
    if (updated === next) return null;
    next = updated;
  }
  return next;
}
