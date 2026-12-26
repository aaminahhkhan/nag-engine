import {describe,it,expect} from 'vitest';
import {validateExamChapter,validExamChapter,applyReviewedChapter,proposeSyllabusPlan,applySyllabusReview,addChapterSession,chapterStudySummary,type ExamChapter,type ProjectCard,type SyllabusAvailability} from '../src';
const today='2026-12-23',zone='Asia/Karachi';
const low:ExamChapter={id:'l',subject:'Testing',title:'Z regression',estimatedMinutes:30,difficulty:'medium',status:'learning',confidence:'low',studyMethod:'recall'};
const high:ExamChapter={...low,id:'h',title:'A regression',confidence:'high',studyMethod:'practice'};
const hard:ExamChapter={...low,id:'hard',title:'Hard',difficulty:'hard',confidence:undefined,studyMethod:undefined};
const card:ProjectCard={id:'exam',kind:'exam',title:'Exam',dueDate:'2026-12-31',nextStep:'',chapters:[high,low,hard],progress:[]};
const availability:SyllabusAvailability={weekdays:[1,2,3,4,5,6,7],minutes:40,horizon:7,excludedDays:[]};
describe('optional chapter confidence and preferred method',()=>{
 it('does not assign unreported confidence or method; validates exact authored choices',()=>{
  const noPrefs={...low,confidence:undefined,studyMethod:undefined};
  const result=validateExamChapter({...noPrefs,minutes:'30'});
  expect(result).toMatchObject({value:{id:low.id,status:'learning'}});
  if('error'in result)throw Error(result.error);
  expect(Object.hasOwn(result.value,'confidence')).toBe(false);expect(Object.hasOwn(result.value,'studyMethod')).toBe(false);
  expect(validExamChapter(low)).toBe(true);
  expect(validExamChapter({...low,confidence:'guessed'})).toBe(false);
  expect(validExamChapter({...low,studyMethod:'__proto__'})).toBe(false);
  expect(validateExamChapter({...low,minutes:'30'})).toEqual({value:low});
 });
 it('prioritizes difficulty before lower confidence among like difficulty and includes method in review',()=>{
  const draft=proposeSyllabusPlan([card],card.id,today,availability);
  expect(draft.rows.map(r=>r.chapterId)).toEqual(['hard','l','h']);
  expect(draft.rows[1]).toMatchObject({confidence:'low',studyMethod:'recall'});
  const review={day:today,zone,deadline:card.dueDate,availability,draft,ids:draft.rows.map((_,i)=>'s'+i)};
  const changed={...card,chapters:[high,{...low,studyMethod:'teach' as const},hard]};
  expect(applySyllabusReview([changed],card.id,review,today,zone)).toHaveProperty('error');
  const result=applySyllabusReview([card],card.id,review,today,zone);if('error'in result)throw Error(result.error);
  const planned=result.cards[0].studyPlan!.sessions;
  expect(planned[1].studyMethod).toBe('recall');expect(planned.every(s=>!s.complete&&!s.reminderTime)).toBe(true);
  expect(applySyllabusReview(result.cards,card.id,review,today,zone)).toEqual(result);
 });
 it('keeps saved method snapshots when chapter preference changes, and prevents stale edit or deletion',()=>{
  const result=addChapterSession(card,low.id,'s',today,'15',today);if('error'in result)throw Error(result.error);
  const edited=applyReviewedChapter(result.card,low,{...low,studyMethod:'teach',confidence:'high'},today);if('error'in edited)throw Error(edited.error);
  expect(edited.card.studyPlan!.sessions[0].studyMethod).toBe('recall');
  const next=addChapterSession(edited.card,low.id,'next',today,'15',today);if('error'in next)throw Error(next.error);
  expect(next.card.studyPlan!.sessions[1].studyMethod).toBe('teach');
  expect(applyReviewedChapter(edited.card,low,{...low,title:'Stale'},today)).toHaveProperty('error');
  expect(applyReviewedChapter(edited.card,low,null,today)).toHaveProperty('error');
  expect(chapterStudySummary(edited.card,edited.card.chapters![1],today).studied).toBe(0);
 });
 it('does not duplicate normalized identity; explicit clearing is allowed and no confidence implies completion',()=>{
  expect(applyReviewedChapter(card,null,{...low,id:'copy',title:' Z  REGRESSION '},today)).toHaveProperty('error');
  const clean=validateExamChapter({...low,minutes:'30',confidence:undefined,studyMethod:undefined});
  if('error'in clean)throw Error(clean.error);
  const updated=applyReviewedChapter(card,low,clean.value,today);if('error'in updated)throw Error(updated.error);
  expect(updated.card.chapters![1].confidence).toBeUndefined();expect(updated.card.chapters![1].studyMethod).toBeUndefined();
  expect(updated.card.chapters![1].status).toBe('learning');
 });
});
