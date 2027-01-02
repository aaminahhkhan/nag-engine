import { describe, expect, it } from 'vitest';
import { checkProjectEdit, reviewDeadlineMoves, studySessionsAfterDeadline, formatProjectDate, interpretPlannerMessage, nextDatedProject, sortProjectCards, validateProject, validProjectCheckInChange, projectDeadlineState, projectChecklistProgress, importantProjectCards, type ProjectCard } from '../src';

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
  it('keeps an explicitly chosen follow-up separate from an unknown deadline and validates new dates',()=>{
    const card=exam('Long-term learning','',{checkInOn:'2027-01-02'});
    expect(validateProject(card)).toMatchObject({value:{dueDate:'',checkInOn:'2027-01-02'}});
    expect(validateProject({...card,checkInOn:''})).toMatchObject({value:{dueDate:'',checkInOn:''}});
    expect(validateProject({...card,checkInOn:'2027-02-30'})).toHaveProperty('error');
    expect(validateProject(exam('Legacy',''))).toMatchObject({value:{dueDate:''}});
    expect('checkInOn' in (validateProject(exam('Legacy','')) as {value:ProjectCard}).value).toBe(false);
    expect(validProjectCheckInChange('2026-12-31',undefined,'2026-12-31')).toBe(true);
    expect(validProjectCheckInChange('2027-12-31',undefined,'2026-12-31')).toBe(true);
    expect(validProjectCheckInChange('2028-01-01',undefined,'2026-12-31')).toBe(false);
    expect(validProjectCheckInChange('2026-12-30',undefined,'2026-12-31')).toBe(false);
    expect(validProjectCheckInChange('2026-12-30','2026-12-30','2026-12-31')).toBe(true);
    expect(validProjectCheckInChange('','2026-12-30','2026-12-31')).toBe(true);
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

describe('saved card status and checklist counts',()=>{
  it('uses civil dates, not elapsed hours or a guessed calendar',()=>{
    expect(projectDeadlineState(exam('Past','2026-12-23'),'2026-12-24')).toEqual({kind:'past',days:-1});
    expect(projectDeadlineState(exam('Today','2026-12-24'),'2026-12-24')).toEqual({kind:'today',days:0});
    expect(projectDeadlineState(exam('Next','2027-01-01'),'2026-12-31')).toEqual({kind:'upcoming',days:1});
    expect(projectDeadlineState(exam('DST','2027-03-15'),'2027-03-13')).toEqual({kind:'upcoming',days:2});
    expect(projectDeadlineState(exam('No date',''),'2026-12-24')).toEqual({kind:'none'});
    expect(projectDeadlineState(exam('Impossible','2026-02-30'),'2026-12-24')).toEqual({kind:'review'});
    expect(projectDeadlineState(exam('Unknown calendar','2026-12-24'),null)).toEqual({kind:'calendar-unavailable'});
    expect(projectDeadlineState(exam('Unknown calendar','2026-12-24'),'2026-02-30')).toEqual({kind:'calendar-unavailable'});
    expect(projectDeadlineState(exam('Complete','2026-12-23',{completed:true}),'2026-12-24')).toEqual({kind:'completed'});
  });
  it('counts only saved reviewed chapters; neither a card close nor a progress note proves mastery',()=>{
    const card=exam('Networks','2026-12-24',{completed:true,chapters:[
      {id:'1',subject:'Networks',title:'Routing',estimatedMinutes:10,difficulty:'easy',status:'reviewed'},
      {id:'2',subject:'Networks',title:'TCP',estimatedMinutes:10,difficulty:'easy',status:'learning'},
      {id:'3',subject:'Networks',title:'UDP',estimatedMinutes:10,difficulty:'easy',status:'not-started'}
    ]});
    expect(projectChecklistProgress(card,'2026-12-24')).toEqual({kind:'chapters',count:1,total:3});
    expect(projectChecklistProgress(exam('No chapter',''),null)).toBeNull();
  });
  it('counts only dated checked learning steps within the verified profile day',()=>{
    const card=exam('Course','',{kind:'project',learningPath:[
      {id:'1',title:'Learn',kind:'lesson',minutes:10,prerequisites:[],completedOn:'2026-12-24'},
      {id:'2',title:'Practice',kind:'practice',minutes:10,prerequisites:['1']},
      {id:'3',title:'Future',kind:'milestone',minutes:null,prerequisites:[],completedOn:'2026-12-25'}
    ]});
    expect(projectChecklistProgress(card,'2026-12-24')).toEqual({kind:'steps',count:1,total:3});
    expect(projectChecklistProgress(card,null)).toBeNull();
    expect(projectChecklistProgress(card,'2026-12-23')).toEqual({kind:'steps',count:0,total:3});
  });
});

describe('authored card importance',()=>{
  it('validates explicit true and false while retaining legacy absence',()=>{
    const legacy={title:'Portfolio',kind:'project' as const,dueDate:'',nextStep:'Draft'};
    expect(validateProject(legacy)).toEqual({value:legacy});
    expect(validateProject({...legacy,important:true})).toEqual({value:{...legacy,important:true}});
    expect(validateProject({...legacy,important:false})).toEqual({value:{...legacy,important:false}});
    expect(validateProject({...legacy,important:'true' as unknown as boolean})).toHaveProperty('error');
  });
  it('keeps earlier deadlines first while preferring authored importance on a tie',()=>{
    const cards=[exam('A', '2027-01-02'),exam('Z', '2027-01-02',{important:true}),exam('Earlier','2027-01-01'),exam('No date','',{important:true})];
    expect(sortProjectCards(cards).map(c=>c.title)).toEqual(['Earlier','Z','A','No date']);
    expect(nextDatedProject(cards,'2027-01-01')?.title).toBe('Earlier');
    expect(nextDatedProject(cards,'2027-01-02')?.title).toBe('Z');
    expect(cards.map(c=>c.title)).toEqual(['A','Z','Earlier','No date']);
  });
  it('finds only unique active explicitly important cards',()=>{
    const cards=[exam('Flagged','',{important:true}),exam('Ordinary','2027-01-01'),exam('Normal','',{important:false}),
      exam('Complete','',{important:true,completed:true}),exam('Archived','',{important:true,archived:{day:'2027-01-01',zone:'UTC'}}),
      exam('Duplicate','',{important:true}),exam('Duplicate','')];
    expect(importantProjectCards(cards).map(c=>c.title)).toEqual(['Flagged']);
  });
  it('preserves importance in a scoped deadline edit and permits deliberate change in the ordinary editor',()=>{
    const card=exam('Networks','2027-01-29',{important:true,studyPlan:{targetMinutes:20,sessions:[{id:'s',day:'2027-01-25',complete:false,topic:'Review',minutes:20}]}});
    const input={title:card.title,kind:card.kind,dueDate:'2027-01-20',nextStep:card.nextStep};
    const result=reviewDeadlineMoves(card,input,{s:'2027-01-19'},'2027-01-18');
    expect(result).toMatchObject({card:{important:true}});
    expect(reviewDeadlineMoves(card,{...input,important:false},{s:'2027-01-19'},'2027-01-18')).toMatchObject({card:{important:false}});
  });
});
