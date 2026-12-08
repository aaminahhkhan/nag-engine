import { studyDatesFrom, type CatchUpAvailability, type StudyHorizon } from './studyCatchUp';
import { validProjectDate } from './projects';
import type { StudyPlan, StudySessionFields } from './studyWeek';

const MAX_SESSION_MINUTES = 45;
const REST_BUFFER_MINUTES = 5;

export function starterStudyDays(today: string, deadline: string, horizon: StudyHorizon = 7) {
  if (!validProjectDate(deadline)) return [];
  return studyDatesFrom(today, horizon).filter(day => day < deadline);
}

/** Date-only suggestions, based on minutes the user declared after other commitments. */
export function proposeStudyStarter(today:string, deadline:string, plan:StudyPlan,
  availability:readonly CatchUpAvailability[], horizon: StudyHorizon = 7): StudySessionFields[] {
  const valid = new Set(starterStudyDays(today, deadline, horizon));
  const seen = new Set<string>();
  const result: StudySessionFields[] = [];
  for (const {day, minutes} of [...availability].sort((a,b)=>a.day.localeCompare(b.day))) {
    if (!valid.has(day) || seen.has(day) || !Number.isInteger(minutes) || minutes < 1 || minutes > 240) continue;
    seen.add(day);
    if (plan.sessions.some(session=>session.day===day)) continue;
    const duration = Math.min(MAX_SESSION_MINUTES, minutes - REST_BUFFER_MINUTES);
    if (duration > 0) result.push({day, minutes:duration, topic:'', onAgenda:true, reminderTime:null});
  }
  return result;
}
