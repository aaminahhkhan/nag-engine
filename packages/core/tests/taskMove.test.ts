import { describe, expect, it } from 'vitest';
import { activeStudyBlocks, computeStudyReminderPlan, previewAgendaDay, matchMovableTasks,reviewedChatMoveDay, interpretPlannerMessage, type HomeTaskItem, type ProjectCard } from '../src';

describe('study time protected during a task move', () => {
  it('preserves timed future study and a session still in progress; ignores untimed or completed work', () => {
    const card: ProjectCard = {
      id:'exam',title:'NCST',dueDate:'2026-12-18',kind:'exam',nextStep:'',progress:[],
      studyPlan:{targetMinutes:90,sessions:[
        {id:'active',day:'2026-12-08',minutes:15,topic:'A',complete:false,reminderTime:'15:55'},
        {id:'next',day:'2026-12-08',minutes:20,topic:'B',complete:false,reminderTime:'17:00'},
        {id:'old',day:'2026-12-08',minutes:15,topic:'C',complete:false,reminderTime:'13:00'},
        {id:'done',day:'2026-12-08',minutes:15,topic:'D',complete:true,reminderTime:'18:00'},
        {id:'untimed',day:'2026-12-08',minutes:15,topic:'E',complete:false},
      ]},
    };
    const next = activeStudyBlocks([card],new Date('2026-12-08T11:00Z'),'Asia/Karachi');
    expect(next).toEqual([
      {id:'study:exam:active',title:'NCST',starts_at:new Date('2026-12-08T10:55Z').toISOString(),ends_at:new Date('2026-12-08T11:10Z').toISOString()},
      {id:'study:exam:next',title:'NCST',starts_at:new Date('2026-12-08T12:00Z').toISOString(),ends_at:new Date('2026-12-08T12:20Z').toISOString()},
    ]);
    expect(activeStudyBlocks([{...card,completed:true}],new Date('2026-12-08T11:00Z'),'Asia/Karachi')).toEqual([]);
  });

  it('keeps the reported NCST tuition overlap and reminder on the same profile-zone instant', () => {
    const now = new Date('2026-12-10T11:00:00Z');
    const timeZone = 'Asia/Karachi';
    const exams: ProjectCard[] = [{id:'ncst',title:'NCST sample exam',kind:'exam',dueDate:'2027-01-29',
      nextStep:'',progress:[],studyPlan:{targetMinutes:30,sessions:[{
        id:'arrays',day:'2026-12-10',minutes:30,topic:'Arrays',complete:false,onAgenda:true,reminderTime:'16:46',
      }]}}];
    const tuition: HomeTaskItem = {id:'tuition',task_id:'tuition',title:'Tuition class',kind:'one_off',effort:1,
      important:false,status:'pending',occurrence_date:'2026-12-10',scheduled_at:'2026-12-10T11:45:00.000Z',
      schedule_time:'16:45',duration_min:70,xp_awarded:0,coins_awarded:0};
    const blocks=activeStudyBlocks(exams,now,timeZone);
    expect(blocks[0]?.starts_at).toBe('2026-12-10T11:46:00.000Z');
    expect(computeStudyReminderPlan(exams,'tester',now,{enabled:true,timeZone}).items[0]?.at.toISOString())
      .toBe(blocks[0]?.starts_at);
    const plan=previewAgendaDay([tuition],now,timeZone,0,blocks);
    expect(plan.overlaps[0]?.titles).toEqual(['Tuition class','NCST sample exam']);
  });
});

describe('chat task move review', () => {
  const today='2026-12-08';
  const task=(id:string, patch:Partial<HomeTaskItem>={}): HomeTaskItem=>({
    id,task_id:id,title:'Draft Grade 10 test',kind:'one_off',status:'pending',effort:2,
    important:true,occurrence_date:today,xp_awarded:0,coins_awarded:0,...patch,
  });
  it('opens a draft with day and time, not a save instruction',()=>{
    const intent=interpretPlannerMessage('Please move “Draft Grade 10 test” to tomorrow at 17:30.');
    expect(intent).toEqual({kind:'move_task',request:{title:'Draft Grade 10 test',day:'tomorrow',time:'17:30'}});
    if (intent.kind==='move_task') expect(matchMovableTasks([task('one')],intent.request,today))
      .toEqual([{task:task('one'),initialDay:'2026-12-09',initialTime:'17:30'}]);
  });
  it('normalizes an explicit afternoon move and resolves only a clear upcoming date',()=>{
    const intent=interpretPlannerMessage('Move “Draft Grade 10 test” to Friday at 5:30 pm');
    expect(intent).toEqual({kind:'move_task',request:{title:'Draft Grade 10 test',day:'friday',time:'17:30'}});
    if(intent.kind==='move_task'){
      expect(reviewedChatMoveDay(intent.request,today)).toBe('2026-12-11');
      expect(matchMovableTasks([task('one')],intent.request,today)[0]).toMatchObject({initialDay:'2026-12-11',initialTime:'17:30'});
    }
    expect(reviewedChatMoveDay({title:'Draft Grade 10 test',day:'tuesday'},today)).toBeNull();
    expect(reviewedChatMoveDay({title:'Draft Grade 10 test',day:'2026-12-30'},today)).toBeNull();
    for(const text of ['Move Draft Grade 10 test to tomorrow at 3','Move Draft Grade 10 test to next Friday at 3pm','Move Draft Grade 10 test to 13pm','Move Draft Grade 10 test to noon','Move Draft Grade 10 test to 2026-02-30 at 3pm'])expect(interpretPlannerMessage(text),text).toEqual({kind:'clarify',reason:'move_clock'});
  });
  it('does not guess a partial title or choose between duplicate matches',()=>{
    expect(matchMovableTasks([task('one')],{title:'Grade 10 test'},today)).toEqual([]);
    const choices=matchMovableTasks([task('one'),task('two',{occurrence_date:'2026-12-10'}),
      task('routine',{kind:'routine'}),task('done',{status:'done'}),task('past',{occurrence_date:'2026-12-07'})],
      {title:' draft   grade 10 Test '},today);
    expect(choices.map(choice=>choice.task.id)).toEqual(['one','two']);
  });
  it('keeps study catch-up distinct and does not parse negated or unrelated messages',()=>{
    expect(interpretPlannerMessage('Reschedule my missed study sessions')).toEqual({kind:'study_catch_up'});
    expect(interpretPlannerMessage('Do not move Draft Grade 10 test')).toEqual({kind:'clarify'});
    expect(interpretPlannerMessage('move seats to make room')).toEqual({kind:'move_task',request:{title:'seats to make room'}});
  });
});
