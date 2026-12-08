import { describe, expect, it } from 'vitest';
import { interpretPlannerMessage, nextStudyForChat, studyAgendaItems, studyProgressForChat, updateStudySession, type ProjectCard, type StudySession } from '../src';

const today='2026-12-08';
const exam = (sessions: StudySession[], fields: Partial<ProjectCard> = {}): ProjectCard => ({
  id:'exam', title:'Sample exam', dueDate:'2027-01-29', kind:'exam', nextStep:'', progress:[],
  studyPlan:{targetMinutes:90,sessions}, ...fields,
});
const ref={cardId:'exam', sessionId:'one'};
const sample = (data: Partial<StudySession> = {}): StudySession =>
  ({ id:'one',day:today,complete:false,minutes:25,topic:'arrays',onAgenda:true,...data });

describe('one study record across Cards, Agenda and X', () => {
  it('preserves unlinked legacy sessions and groups missed, today and future', () => {
    const cards=[exam([
      sample({id:'later',day:'2026-12-09'}),
      sample({id:'gone',day:'2026-12-07',complete:true}),
      sample({id:'missed',day:'2026-12-07'}),
      sample(),
      sample({id:'legacy',onAgenda:undefined}),
    ])];
    expect(studyAgendaItems(cards,today).map(row=>[row.sessionId,row.group])).toEqual([
      ['missed','overdue'],['one','today'],['later','upcoming'],
    ]);
    expect(studyAgendaItems([{...cards[0],completed:true}],today)).toEqual([]);
  });
  it('applies completion and undo idempotently without extra records or progress', () => {
    const start=[exam([sample()])];
    const completed=updateStudySession(start,ref,{kind:'complete',complete:true},today);
    expect(updateStudySession(completed,ref,{kind:'complete',complete:true},today)).toBe(completed);
    expect(completed[0].studyPlan!.sessions).toHaveLength(1);
    expect(studyAgendaItems(completed,today)[0].session.complete).toBe(true);
    expect(studyProgressForChat(completed,today)[0].done).toBe(25);
    const undone=updateStudySession(completed,ref,{kind:'complete',complete:false},today);
    expect(studyProgressForChat(undone,today)[0].done).toBe(0);
    expect(studyAgendaItems(undone,today)[0].session.complete).toBe(false);
  });
  it('moves, edits and unlinks the same record and rejects invalid edits and future completion', () => {
    const start=[exam([sample()])];
    const moved=updateStudySession(start,ref,{kind:'edit',fields:{day:'2026-12-09',minutes:30,topic:'trees',onAgenda:true}},today);
    expect(studyAgendaItems(moved,today)[0]).toMatchObject({sessionId:'one',group:'upcoming',session:{minutes:30,topic:'trees'}});
    expect(updateStudySession(moved,ref,{kind:'complete',complete:true},today)).toBe(moved);
    const fields={day:'2026-12-09',minutes:30,topic:'trees',onAgenda:false};
    expect(updateStudySession(moved,ref,{kind:'edit',fields:{...fields,day:'2027-02-01'}},today)).toBe(moved);
    const unlinked=updateStudySession(moved,ref,{kind:'edit',fields},today);
    expect(studyAgendaItems(unlinked,today)).toEqual([]);
    expect(unlinked[0].studyPlan!.sessions[0].id).toBe('one');
  });
  it('keeps a missed session markable and undoable today, even after crossing weeks', () => {
    const start=[exam([sample({day:'2026-12-05'})])];
    const done=updateStudySession(start,ref,{kind:'complete',complete:true},today);
    expect(studyAgendaItems(done,today)[0].group).toBe('today');
    expect(studyProgressForChat(done,today)[0].done).toBe(25);
    expect(updateStudySession(done,ref,{kind:'remove'},today)).toBe(done);
    expect(studyAgendaItems(updateStudySession(done,ref,{kind:'complete',complete:false},today),today)[0].group).toBe('overdue');
  });
  it('only calls the study-progress reader for explicit study inquiries', () => {
    expect(interpretPlannerMessage('How much did I study this week?')).toEqual({kind:'study_progress'});
    expect(interpretPlannerMessage('What should I study next?')).toEqual({kind:'study_next'});
    expect(nextStudyForChat([exam([sample({day:'2026-12-05'}),sample({id:'two',topic:'trees',day:'2026-12-09'})])],today))
      .toMatchObject({next:{session:{id:'two'}},missed:1});
    expect(interpretPlannerMessage('I need to study')).toMatchObject({kind:'draft'});
  });
});
