import { describe, expect, it } from 'vitest';
import { interpretPlannerMessage, nextStudyForChat, studyAgendaItems, studyAgendaPresentation, matchesStudyAgendaQuery, studyProgressForChat, updateStudySession, type ProjectCard, type StudySession } from '../src';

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
  it('presents real current study by actionable clock, active local target and linked credit without moving records',()=>{
    const early=sample({id:'early',plannedTime:'09:30',minutes:30});
    const later=sample({id:'later',plannedTime:'14:00',minutes:45});
    const untimed=sample({id:'untimed',minutes:20});
    const unresolved=sample({id:'bad',plannedTime:'09:00',reminderTime:'10:00',minutes:10});
    const sessions=[untimed,later,early,unresolved,sample({id:'done',day:'2026-12-07',completedOn:today,complete:true,minutes:15}),sample({id:'missed',day:'2026-12-07'}),sample({id:'future',day:'2026-12-09'}),sample({id:'unlinked',onAgenda:false})];
    const cards=[exam(sessions)];
    const before=JSON.stringify(cards);
    const view=studyAgendaPresentation(cards,today,'Asia/Karachi');
    expect(view.pending.map(row=>row.sessionId)).toEqual(['early','later','untimed','bad']);
    expect(view.priority?.sessionId).toBe('early');
    expect(view.pendingMinutes).toBe(105);
    expect(view.doneMinutes).toBe(15);
    expect(view.missed.map(row=>row.sessionId)).toEqual(['missed']);
    expect(view.upcoming.map(row=>row.sessionId)).toEqual(['future']);
    expect(JSON.stringify(cards)).toBe(before);
    const active=exam(sessions,{focusSession:{id:'focus',minutes:45,remainingMs:5000,endAtMs:null,zone:'Asia/Karachi',studyTarget:later}});
    expect(studyAgendaPresentation([active],today,'Asia/Karachi').priority?.sessionId).toBe('later');
    expect(studyAgendaPresentation([exam([unresolved])],today,'Asia/Karachi').priority).toBeNull();
    expect(studyAgendaPresentation([exam(sessions,{completed:true})],today,'Asia/Karachi').pendingMinutes).toBe(0);
  });
  it('finds linked sessions across exam, topic and date without changing any rows',()=>{
    const cards=[exam([sample({topic:'Testing: Array Lists'}),sample({id:'two',topic:'Graphs',day:'2026-12-09'})])];
    const rows=studyAgendaItems(cards,today),before=JSON.stringify(cards);
    expect(rows.filter(row=>matchesStudyAgendaQuery(row,'  SAMPLE   lists  2026-12-08 ')).map(row=>row.sessionId)).toEqual(['one']);
    expect(rows.filter(row=>matchesStudyAgendaQuery(row,'ＧＲＡＰＨＳ')).map(row=>row.sessionId)).toEqual(['two']);
    expect(rows.filter(row=>matchesStudyAgendaQuery(row,'missing'))).toEqual([]);
    expect(rows.filter(row=>matchesStudyAgendaQuery(row,'  '))).toEqual(rows);
    expect(JSON.stringify(cards)).toBe(before);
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
