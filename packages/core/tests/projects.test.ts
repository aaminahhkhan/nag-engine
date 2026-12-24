import { describe, expect, it } from 'vitest';
import { checkProjectEdit, reviewDeadlineMoves, studySessionsAfterDeadline, formatProjectDate, interpretPlannerMessage, nextDatedProject, sortProjectCards, validateProject, type ProjectCard } from '../src';

const exam = (title: string, dueDate: string, extras: Partial<ProjectCard> = {}): ProjectCard => ({
  id: title, title, kind: 'exam', dueDate, nextStep: '', progress: [], ...extras,
});

describe('project cards', () => {
  it('rejects impossible dates without moving the exam to another day', () => {
    expect(validateProject(exam('NCST', '2027-02-30'))).toHaveProperty('error');
    expect(validateProject(exam('NCST', '2027-01-29'))).toMatchObject({ value: { dueDate: '2027-01-29' } });
    expect(formatProjectDate('2027-01-29')).toBe('29 Jan 2027');
  });
  it('lets you leave the deadline unknown', () => {
    expect(validateProject(exam('  NCST  ', ''))).toMatchObject({ value: { dueDate: '', title: 'NCST' } });
  });
  it('finds the next saved exam, skipping projects, past dates, and completed cards', () => {
    const cards = [
      exam('Past','2026-11-02'),
      exam('Complete','2026-12-20',{completed:true}),
      exam('Print papers','2026-12-21',{kind:'project'}),
      exam('NCST','2027-01-29',{nextStep:'Practice recursion'}),
      exam('Undated',''),
    ];
    expect(nextDatedProject(cards,'2026-12-08',true)).toMatchObject({title:'NCST',nextStep:'Practice recursion'});
    expect(nextDatedProject(cards,'2026-12-08')).toMatchObject({title:'Print papers'});
    expect(sortProjectCards(cards).at(-1)).toMatchObject({title:'Complete'});
    expect(interpretPlannerMessage("When is my next exam?")).toEqual({kind:'next_deadline',examOnly:true});
  });
  it('identifies only unfinished sessions strictly after a changed date and leaves them untouched', () => {
    const session = (id:string, day:string, complete=false) => ({ id, day, complete, topic:id, minutes:20, onAgenda:true, reminderTime:'19:00' });
    const card = exam('NCST','2027-01-29',{studyPlan:{targetMinutes:60,sessions:[
      session('later','2027-01-25'),session('completed','2027-01-24',true),
      session('same day','2027-01-20'),session('first conflict','2027-01-23'),
    ]}});
    const original = JSON.stringify(card);
    expect(studySessionsAfterDeadline(card,'2027-01-20').map(item=>item.id)).toEqual(['first conflict','later']);
    expect(checkProjectEdit(card,{...card,dueDate:'2027-01-20'})).toMatch(/Move the listed sessions/);
    expect(checkProjectEdit(card,{...card,dueDate:'2027-01-29'})).toBeNull();
    expect(checkProjectEdit(card,{...card,dueDate:''})).toBeNull();
    expect(JSON.stringify(card)).toBe(original);
  });
});

describe('atomic exam deadline review',()=>{
 const first={id:'first',day:'2027-01-25',topic:'Arrays',minutes:30,complete:false,onAgenda:true,plannedTime:'16:00',reminderTime:'16:00'};
 const second={id:'second',day:'2027-01-28',topic:'Queues',minutes:40,complete:false,onAgenda:false,plannedTime:'18:00',reminderTime:null};
 const done={...first,id:'done',complete:true,completedOn:'2027-01-05'};
 const unaffected={...first,id:'keep',day:'2027-01-19'};
 const card=exam('NCST','2027-01-29',{studyPlan:{targetMinutes:120,sessions:[first,second,done,unaffected]},progress:[{id:'p',date:'2027-01-05',note:'Read'}]});
 const input={...card,dueDate:'2027-01-20',nextStep:'Review'};
 const choices={first:'2027-01-19',second:'2027-01-20'};
 it('moves exactly the pending conflicts, preserves history and never creates clocks',()=>{
   const original=JSON.stringify(card);const result=reviewDeadlineMoves(card,input,choices,'2027-01-18');
   expect(result).toHaveProperty('card');if('error' in result)throw Error(result.error);
   expect(result.card.dueDate).toBe('2027-01-20');expect(result.card.nextStep).toBe('Review');
   expect(result.card.studyPlan?.sessions).toEqual([{...first,day:'2027-01-19',plannedTime:null,reminderTime:null},{...second,day:'2027-01-20',plannedTime:null,reminderTime:null},done,unaffected]);
   expect(result.card.progress).toBe(card.progress);expect(result.card.studyPlan?.targetMinutes).toBe(120);expect(JSON.stringify(card)).toBe(original);
 });
 it('refuses omitted, extra, invalid, past and after-deadline dates without changing records',()=>{
   const original=JSON.stringify(card);
   for(const dates of [{first:'2027-01-19'},{...choices,done:'2027-01-20'},{...choices,second:'2027-02-30'},{...choices,second:'2027-01-17'},{...choices,second:'2027-01-21'}])
    expect(reviewDeadlineMoves(card,input,dates,'2027-01-18')).toHaveProperty('error');
   expect(JSON.stringify(card)).toBe(original);
 });
 it('refuses completed exams, changed type, unchanged deadline and invalid calendar',()=>{
   expect(reviewDeadlineMoves({...card,completed:true},input,choices,'2027-01-18')).toHaveProperty('error');
   expect(reviewDeadlineMoves(card,{...input,kind:'project'},choices,'2027-01-18')).toHaveProperty('error');
   expect(reviewDeadlineMoves(card,{...input,dueDate:card.dueDate},choices,'2027-01-18')).toHaveProperty('error');
   expect(reviewDeadlineMoves(card,input,choices,'2027-01-21')).toHaveProperty('error');
 });
});
