import { describe, expect, it } from 'vitest';
import { computeStudyReminderPlan, diffStudyReminders, studyReminderDate, updateStudySession, type ProjectCard } from '../src';

const id = 'private-account';
const now = new Date(2026, 11, 8, 13);
const settings = {enabled:true};
const ref = {cardId:'exam', sessionId:'session'};
const due: ProjectCard = {id:'exam', title:'Private exam', kind:'exam', dueDate:'2026-12-12', nextStep:'', progress:[],
  studyPlan:{targetMinutes:90,sessions:[{id:ref.sessionId,day:'2026-12-08',minutes:25,topic:'private topic',complete:false,reminderTime:'14:30'}]}};

describe('device-local study reminders', () => {
  it('only plans explicit future alerts and keeps titles/topics out of the notification identifiers', () => {
    const plan = computeStudyReminderPlan([due], id, now, settings);
    expect(plan.items.map(item => item.at)).toEqual([new Date(2026, 11, 8, 14, 30)]);
    expect(plan.items[0].id).not.toMatch(/Private exam|private topic/);
    expect(studyReminderDate('2026-02-30','14:30')).toBeNull();
    expect(studyReminderDate('2026-12-08','25:00')).toBeNull();
    expect(computeStudyReminderPlan([due], id, new Date(2026,11,8,14,30), settings).items).toEqual([]);
  });

  it('does not opt in from Agenda visibility, even for older saved sessions', () => {
    const cards = updateStudySession([due], ref, {kind:'edit',fields:
      {day:'2026-12-08',minutes:25,topic:'',onAgenda:true,reminderTime:null}}, '2026-12-08');
    expect(computeStudyReminderPlan(cards, id, now, settings).items).toEqual([]);
  });

  it('replaces moved alarms, keeps unchanged ones and ignores unrelated notifications', () => {
    const original = computeStudyReminderPlan([due], id, now, settings).items;
    const updated = updateStudySession([due],ref,{kind:'edit',fields:
      {day:'2026-12-09',minutes:25,topic:'',onAgenda:false,reminderTime:'14:30'}},'2026-12-08');
    const desired = computeStudyReminderPlan(updated,id,now,settings).items;
    expect(diffStudyReminders([original[0].id,'task_example_beat1'],desired)).toEqual({cancel:[original[0].id],schedule:desired});
    expect(diffStudyReminders([desired[0].id],desired)).toEqual({cancel:[],schedule:[]});
    expect(diffStudyReminders([original[0].id], computeStudyReminderPlan([due],'different-account',now,settings).items).cancel).toEqual([original[0].id]);
  });

  it('cancels alerts for a done, removed or closed study session', () => {
    const original = computeStudyReminderPlan([due], id, now, settings).items;
    const removed = updateStudySession([due],ref,{kind:'remove'},'2026-12-08');
    const completed = updateStudySession([due],ref,{kind:'complete',complete:true},'2026-12-08');
    for (const cards of [removed,completed,[{...due,completed:true}],[]]) {
      expect(diffStudyReminders([original[0].id],computeStudyReminderPlan(cards,id,now,settings).items))
        .toEqual({cancel:[original[0].id],schedule:[]});
    }
  });

  it('honors quiet hours crossing midnight and the main reminders switch', () => {
    const cards = updateStudySession([due],ref,{kind:'edit',fields:
      {day:'2026-12-09',minutes:25,topic:'',onAgenda:false,reminderTime:'06:30'}},'2026-12-08');
    expect(computeStudyReminderPlan(cards,id,now,{enabled:true,quietStart:'22:00',quietEnd:'07:00'}))
      .toEqual({items:[],quietCount:1});
    expect(computeStudyReminderPlan([due],id,now,{enabled:false}).items).toEqual([]);
  });
});
