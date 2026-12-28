import {validProjectDate,type ProjectCard} from './projects';
import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from './onboarding';
import {studyClockNeedsReview,type StudySession} from './studyWeek';
import {validReminderTime} from '../notifications/studyReminders';
import {validChapterStudyMethod} from './revisionPlan';
import type {ExamChapter} from './revisionPlan';
import {validLearningPath,validLearningStep,type LearningStep} from './learningPath';

export const focusDurations = [15, 25, 45] as const;
type FocusDuration = (typeof focusDurations)[number];

export type FocusSession = {
  id: string;
  minutes: number;
  /** Exact, reviewed Agenda block when this local timer starts from Study. */
  studyTarget?: StudySession;
  remainingMs: number;
  endAtMs: number | null;
  /** Last active instant when a newly saved timer is paused. */
  pausedAtMs?:number;
  /** Explicit early end at the last active instant; remainingMs retains the unworked part. */
  earlyEndAtMs?: number;
  /** New timers pin the profile zone; legacy timers remain readable. */
  zone?: string;
};

export type FocusAction =
  | { kind: 'start'; id: string; minutes: FocusDuration; zone?:string }
  | { kind: 'start-study'; id: string; target:StudySession; zone:string }
  | { kind: 'finish-early'; id:string; zone:string; day:string; expected:FocusSession }
  | { kind: 'pause' | 'resume' | 'discard' | 'log'; id: string };

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const presetMinutes=(value:unknown):value is FocusDuration=>typeof value==='number'&&(focusDurations as readonly number[]).includes(value);
const studyDuration=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=240;
const validId=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=140;
function validStudyTarget(value:unknown):value is StudySession{
  const s=value as StudySession|undefined|null;
  return !!s&&typeof s==='object'&&validId(s.id)&&typeof s.day==='string'&&validProjectDate(s.day)&&studyDuration(s.minutes)&&typeof s.topic==='string'&&s.topic.length<=100&&
    s.complete===false&&s.onAgenda===true&&(s.chapterId===undefined||validId(s.chapterId))&&
    (s.completedOn===undefined||typeof s.completedOn==='string'&&validProjectDate(s.completedOn))&&
    (s.plannedTime==null||typeof s.plannedTime==='string'&&validReminderTime(s.plannedTime))&&
    (s.reminderTime==null||typeof s.reminderTime==='string'&&validReminderTime(s.reminderTime))&&
    (s.studyMethod===undefined||validChapterStudyMethod(s.studyMethod));
}
/** Explicit navigation only. Never start a timer or mark study on opening. */
export type StudyFocusSeed={owner:string;day:string;zone:string;cardId:string;title:string;target:StudySession};
export function makeStudyFocusSeed(owner:string,day:string,zone:string,card:ProjectCard,target:StudySession):StudyFocusSeed|null{
  if(!owner||!validProjectDate(day)||!validLifeQuestTimezone(zone)||card.kind!=='exam'||card.completed||!validStudyTarget(target)||target.day!==day||studyClockNeedsReview(target,zone))return null;
  const rows=card.studyPlan?.sessions.filter(s=>s.id===target.id)??[];
  if(rows.length!==1||!same(rows[0],target))return null;
  return {owner,day,zone,cardId:card.id,title:card.title,target:{...target}};
}
export function verifyStudyFocusSeed(seed:StudyFocusSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):ProjectCard|null{
  if(!seed||seed.owner!==owner||seed.day!==day||seed.zone!==zone)return null;
  const matches=cards.filter(c=>c.id===seed.cardId&&c.title===seed.title);
  return matches.length===1&&makeStudyFocusSeed(owner,day,zone,matches[0],seed.target)?matches[0]:null;
}

export function isFocusSession(value: unknown): value is FocusSession {
  if (!value || typeof value !== 'object') return false;
  const session = value as Partial<FocusSession>;
  return typeof session.id === 'string' && session.id.length > 0 && session.id.length<=100
    && (session.zone===undefined||validLifeQuestTimezone(session.zone))
    && typeof session.minutes==='number'
    && (session.studyTarget===undefined?presetMinutes(session.minutes):validStudyTarget(session.studyTarget)&&session.minutes===session.studyTarget.minutes&&!!session.zone)
    && typeof session.remainingMs === 'number' && Number.isFinite(session.remainingMs)
    && session.remainingMs > 0 && session.remainingMs <= session.minutes * 60_000
    && (session.endAtMs === null || (typeof session.endAtMs === 'number' && Number.isFinite(session.endAtMs)))
    && (session.pausedAtMs===undefined||(session.endAtMs===null&&session.earlyEndAtMs===undefined&&Number.isFinite(session.pausedAtMs)&&Number.isFinite(new Date(session.pausedAtMs).getTime())))
    && (session.earlyEndAtMs===undefined||(session.endAtMs===null&&!!session.zone&&Number.isFinite(session.earlyEndAtMs)&&!!profileDayKey(new Date(session.earlyEndAtMs),session.zone)&&Math.floor((session.minutes*60000-session.remainingMs)/60000)>=1));
}

export function focusRemainingMs(session: FocusSession, nowMs: number): number {
  if (session.earlyEndAtMs!==undefined) return 0;
  if (session.endAtMs === null) return session.remainingMs;
  return Math.max(0, Math.min(session.remainingMs, session.endAtMs - nowMs));
}

/** Whole active minutes. Paused time is excluded, including when an early
 * stop is reviewed long after the pause. No credit is inferred from the clock. */
export function focusElapsedWholeMinutes(session:FocusSession,nowMs:number):number{
 const remaining=session.earlyEndAtMs!==undefined?session.remainingMs:focusRemainingMs(session,nowMs);
 return Math.max(0,Math.min(session.minutes,Math.floor((session.minutes*60000-remaining)/60000)));
}

export function updateCardFocus(
  cards: ProjectCard[], cardId: string, action: FocusAction, today: string, nowMs: number,
): ProjectCard[] {
  const matches = cards.filter(item=>item.id===cardId);
  const card = matches.length===1?matches[0]:undefined;
  if (!card||!validProjectDate(today)||!Number.isFinite(nowMs)) return cards;
  const session = card.focusSession;
  let update: Partial<ProjectCard>;

  if (action.kind === 'start'||action.kind==='start-study') {
    if (card.completed || cards.some(item => item.focusSession) || !action.id || action.id.length>100 || cards.some(c=>c.progress.some(p=>p.id===action.id)) || action.zone!==undefined&&!validLifeQuestTimezone(action.zone)) return cards;
    const target=action.kind==='start-study'?action.target:undefined;
    if(action.kind==='start-study'&&(!makeStudyFocusSeed('local',today,action.zone,card,action.target)||profileDayKey(new Date(nowMs),action.zone)!==today))return cards;
    if(action.kind==='start'&&!presetMinutes(action.minutes))return cards;
    const minutes=action.kind==='start-study'?action.target.minutes:action.minutes;
    const remainingMs = minutes * 60_000;
    update = { focusSession: { id: action.id, minutes, remainingMs, endAtMs: nowMs + remainingMs,...(action.zone?{zone:action.zone}:{}),...(target?{studyTarget:{...target}}:{}) } };
  } else {
    if (!session || session.id !== action.id||!isFocusSession(session)) return cards;
    const remainingMs = focusRemainingMs(session, nowMs);
    switch (action.kind) {
      case 'finish-early': {
        if(session.earlyEndAtMs!==undefined||remainingMs<=0||focusElapsedWholeMinutes(session,nowMs)<1||
           !validLifeQuestTimezone(action.zone)||action.day!==today||profileDayKey(new Date(nowMs),action.zone)!==today||!same(session,action.expected))return cards;
        // The actual last active instant is the earlier pause, not the
        // date the owner later decides to end the timer. A legacy paused
        // record has no such timestamp; resume it before ending early.
        const endedAt=session.endAtMs===null?session.pausedAtMs:nowMs;
        if(endedAt===undefined||endedAt>nowMs)return cards;
        const {pausedAtMs:_,...rest}=session;
        update={focusSession:{...rest,zone:session.zone??action.zone,remainingMs,endAtMs:null,earlyEndAtMs:endedAt}};
        break;
      }
      case 'pause':
        if (session.endAtMs === null || remainingMs === 0) return cards;
        update = { focusSession: { ...session, remainingMs, endAtMs: null, pausedAtMs:nowMs } };
        break;
      case 'resume': {
        if (session.endAtMs !== null||session.earlyEndAtMs!==undefined) return cards;
        const {pausedAtMs:_,...rest}=session;
        update = { focusSession: { ...rest, endAtMs: nowMs + remainingMs } };
        break;
      }
      case 'discard':
        update = { focusSession: undefined };
        break;
      case 'log':
        if (remainingMs > 0||session.studyTarget||session.earlyEndAtMs!==undefined) return cards; // reviewed local study timers require an explicit credit review
        update = {
          focusSession: undefined,
          progress: [{ id: session.id, date: today, note: `Focus session: ${session.minutes} min.` }, ...card.progress],
        };
        break;
    }
  }

  return cards.map(item => item === card ? { ...item, ...update } : item);
}


/** A finished local timer is not proof of work and never awards XP/Coins.
 * User explicitly reviews whether to credit the same elapsed time against a
 * matching scheduled study block or a separate already-completed study log. */
export type FocusCredit =
  | {kind:'note'}
  | {kind:'planned';session:StudySession}
  | {kind:'new';chapter?:Pick<ExamChapter,'id'|'subject'|'title'>}
  | {kind:'learning';target:LearningFocusTarget};
export type FocusLogReview={cardId:string;session:FocusSession;reviewDay:string;zone:string;finishDay:string;finishZone:string;creditedMinutes:number;credit:FocusCredit};
export type LearningFocusTarget={step:LearningStep;prerequisites:{id:string;completedOn:string}[]};
export type FocusLogRecord={minutes:number;plannedMinutes?:number;finishedAtMs:number;finishedZone:string;studySessionId?:string;studyTopic?:string;plannedTargetId?:string;learningTarget?:LearningFocusTarget};

/** Historical evidence is self-contained; it does not depend on a still-present
 * step or mutable title. Only prerequisites that were checked by the timer's
 * saved finish day qualify. We have dates, not exact prerequisite timestamps. */
function validLearningFocusTarget(value:unknown,finishDay:string):value is LearningFocusTarget{
 const target=value as LearningFocusTarget;
 return !!target&&validProjectDate(finishDay)&&validLearningStep(target.step)&&target.step.completedOn===undefined&&
   Array.isArray(target.prerequisites)&&target.prerequisites.length===target.step.prerequisites.length&&
   target.prerequisites.every((p,i)=>!!p&&p.id===target.step.prerequisites[i]&&typeof p.completedOn==='string'&&validProjectDate(p.completedOn)&&p.completedOn<=finishDay);
}


export function validFocusLogRecord(value:unknown):value is FocusLogRecord {
 if(!value||typeof value!=='object')return false;
 const r=value as FocusLogRecord;
 if(r.learningTarget!==undefined){
  if(r.studySessionId!==undefined||r.studyTopic!==undefined||r.plannedTargetId!==undefined||!validLifeQuestTimezone(r.finishedZone)||!Number.isFinite(r.finishedAtMs))return false;
  const day=profileDayKey(new Date(r.finishedAtMs),r.finishedZone);
  if(!day||!validLearningFocusTarget(r.learningTarget,day))return false;
 }
 const originalMinutes=r.plannedMinutes??r.minutes;
 const durationValid=(r.plannedTargetId===undefined?presetMinutes(originalMinutes):validId(r.plannedTargetId)&&studyDuration(originalMinutes))&&
   (r.plannedMinutes===undefined||(studyDuration(r.minutes)&&r.minutes<r.plannedMinutes));
 return durationValid&&Number.isFinite(r.finishedAtMs)&&validLifeQuestTimezone(r.finishedZone)&&
   ((r.studySessionId===undefined&&r.studyTopic===undefined)||
   (typeof r.studySessionId==='string'&&r.studySessionId.length>0&&r.studySessionId.length<=140&&typeof r.studyTopic==='string'&&r.studyTopic.length<=100));
}
export function focusLogReview(card:ProjectCard,reviewDay:string,zone:string,nowMs:number):FocusLogReview|null {
 const session=card.focusSession;
 if(!session||!isFocusSession(session)||(!Number.isFinite(session.earlyEndAtMs??session.endAtMs))||!Number.isFinite(nowMs)||focusRemainingMs(session,nowMs)>0||
   !validProjectDate(reviewDay)||!validLifeQuestTimezone(zone)||profileDayKey(new Date(nowMs),zone)!==reviewDay)return null;
 const finishedAtMs=session.earlyEndAtMs??session.endAtMs!;
 const finishZone=session.zone??zone,finishDay=profileDayKey(new Date(finishedAtMs),finishZone);
 const creditedMinutes=focusElapsedWholeMinutes(session,nowMs);
 if(!finishDay||creditedMinutes<1||finishedAtMs>nowMs)return null;
 const review:FocusLogReview={cardId:card.id,session:{...session,...(session.studyTarget?{studyTarget:{...session.studyTarget}}:{})},reviewDay,zone,finishDay,finishZone,creditedMinutes,credit:{kind:'note'}};
 const target=session.studyTarget&&matchingFocusStudy(card,review).find(s=>same(s,session.studyTarget));
 if(target)review.credit={kind:'planned',session:{...target}};
 return review;
}
export function focusMayCreditStudy(card:ProjectCard,review:FocusLogReview):boolean {
 return !card.completed&&card.kind==='exam'&&review.zone===review.finishZone&&review.finishDay<=review.reviewDay;
}
export function matchingFocusStudy(card:ProjectCard,review:FocusLogReview):StudySession[] {
 if(!focusMayCreditStudy(card,review)||review.session.earlyEndAtMs!==undefined)return [];
 return (card.studyPlan?.sessions??[]).filter(s=>!s.complete&&s.day===review.finishDay&&s.minutes===review.session.minutes);
}
export function matchingFocusLearningSteps(card:ProjectCard,review:FocusLogReview):LearningFocusTarget[]{
 const path=card.learningPath??[];
 if(card.kind!=='project'||card.completed||review.session.studyTarget||review.zone!==review.finishZone||
    !validProjectDate(review.finishDay)||review.finishDay>review.reviewDay||!validLearningPath(path))return [];
 const byId=new Map(path.map(step=>[step.id,step]));
 return path.flatMap(step=>{
  if(step.completedOn)return [];
  const prerequisites=step.prerequisites.map(id=>({id,completedOn:byId.get(id)?.completedOn??''}));
  const target:LearningFocusTarget={step:{...step,prerequisites:[...step.prerequisites]},prerequisites};
  return validLearningFocusTarget(target,review.finishDay)?[target]:[];
 });
}
export function learningFocusTotals(progress:ProjectCard['progress']):Map<string,number>{
 const seen=new Set<string>(),totals=new Map<string,number>();
 for(const entry of progress){
  const log=entry.focusLog;
  if(seen.has(entry.id)||!validFocusLogRecord(log)||!log.learningTarget||
    profileDayKey(new Date(log.finishedAtMs),log.finishedZone)!==entry.date)continue;
  seen.add(entry.id);const id=log.learningTarget.step.id;totals.set(id,(totals.get(id)??0)+log.minutes);
 }
 return totals;
}
export function learningFocusMinutes(card:ProjectCard,stepId:string):number{return learningFocusTotals(card.progress).get(stepId)??0;}
export function applyFocusLogReview(cards:ProjectCard[],review:FocusLogReview,currentDay:string,currentZone:string,nowMs:number):{cards:ProjectCard[]}|{error:string}{
 const matches=cards.filter(c=>c.id===review.cardId),card=matches.length===1?matches[0]:undefined;
 const fresh=card&&focusLogReview(card,currentDay,currentZone,nowMs);
 const changed='The timer or LifeQuest calendar changed. Close this review and reopen the saved timer.';
 if(!card||!fresh||fresh.reviewDay!==review.reviewDay||fresh.zone!==review.zone||fresh.finishDay!==review.finishDay||
   fresh.finishZone!==review.finishZone||fresh.creditedMinutes!==review.creditedMinutes||!same(fresh.session,review.session)||cards.some(c=>c.progress.some(p=>p.id===review.session.id)))return {error:changed};
 let plan=card.studyPlan,studySessionId:string|undefined,studyTopic:string|undefined,learningTarget:LearningFocusTarget|undefined;
 const credit=review.credit;
 if(credit.kind==='learning'){
  const target=matchingFocusLearningSteps(card,fresh).find(t=>same(t,credit.target));
  if(!target)return {error:'That learning step or its prerequisite checks changed. Reopen the review or log focus only.'};
  learningTarget=target;
 }else if(credit.kind!=='note'){
  if(!focusMayCreditStudy(card,review))return {error:'This timer’s original calendar is different. Log focus alone, without changing a study block.'};
  const current=card.studyPlan??{targetMinutes:0,sessions:[]};
  if(credit.kind==='planned'){
   const target=matchingFocusStudy(card,review).find(s=>s.id===credit.session.id);
   if(!target||!same(target,credit.session))return {error:'That planned study block changed. Reopen the review before crediting it.'};
   studySessionId=target.id;studyTopic=target.topic;
   plan={...current,sessions:current.sessions.map(s=>s.id===target.id?{...s,complete:true,completedOn:review.finishDay}:s)};
  }else if(credit.kind==='new'){
   const picked=credit.chapter;
   const chapter=picked&&(card.chapters??[]).find(c=>c.id===picked.id&&c.title===picked.title&&c.subject===picked.subject);
   if(picked&&!chapter)return {error:'The selected chapter changed. Reopen this review before logging study time.'};
   // Separate study history explicitly requested, never a new pending task.
   const id='focus:'+review.session.id;
   if(current.sessions.some(s=>s.id===id)||current.sessions.length>=2000)return {error:'The study list already contains this focus record or has reached its safe limit.'};
   studySessionId=id;studyTopic=chapter?`${chapter.subject}: ${chapter.title}`.slice(0,100):'Focus study';
   const entry:StudySession={id,day:review.finishDay,completedOn:review.finishDay,minutes:review.creditedMinutes,topic:studyTopic,
      complete:true,onAgenda:false,reminderTime:null,...(chapter?{chapterId:chapter.id}:{})};
   plan={...current,sessions:[...current.sessions,entry]};
  }else return {error:'Choose a valid study credit option.'};
 }
 const focusLog:FocusLogRecord={minutes:review.creditedMinutes,finishedAtMs:review.session.earlyEndAtMs??review.session.endAtMs!,finishedZone:review.finishZone,
   ...(review.session.earlyEndAtMs!==undefined?{plannedMinutes:review.session.minutes}:{}),
   ...(studySessionId?{studySessionId,studyTopic:studyTopic??''}:{}),...(review.session.studyTarget?{plannedTargetId:review.session.studyTarget.id}:{}),...(learningTarget?{learningTarget}:{})};
 const entry={id:review.session.id,date:review.finishDay,note:review.session.earlyEndAtMs!==undefined?`Focus session: ${review.creditedMinutes} of ${review.session.minutes} min (ended early).`:`Focus session: ${review.creditedMinutes} min.`,focusLog};
 return {cards:cards.map(c=>c===card?{...c,focusSession:undefined,...(plan?{studyPlan:plan}:{}),progress:[entry,...card.progress]}:c)};
}
