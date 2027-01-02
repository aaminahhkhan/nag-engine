import { describe, expect, it } from 'vitest';
import { applyStudyCatchUp, catchUpDays, countMissedStudy, interpretPlannerMessage, proposeStudyCatchUp, type ProjectCard, type StudySession } from '../src';

const today='2026-12-08';
const item=(id:string,day:string,minutes:number,override:Partial<StudySession>={})=>({id,day,minutes,topic:id,complete:false,onAgenda:true,...override});
const card=(id:string,dueDate:string,sessions:StudySession[]): ProjectCard=>({id,title:id,dueDate,kind:'exam',nextStep:'',progress:[],studyPlan:{targetMinutes:90,sessions}});
const data=()=>[
  card('later','2026-12-20',[item('shorter','2026-12-05',20),item('future','2026-12-10',15,{reminderTime:'15:00'}),
    item('done','2026-12-06',5,{complete:true})]),
  card('urgent','2026-12-09',[item('first','2026-12-07',20,{reminderTime:'19:00'}),item('second','2026-12-06',30,{onAgenda:false})]),
  card('expired','2026-12-06',[item('tooLate','2026-12-05',10)]),
];
const time=[{day:today,minutes:35},{day:'2026-12-09',minutes:25},{day:'2026-12-10',minutes:0}];

describe('reviewed study catch-up',()=>{
  it('recognizes a direct request without claiming to know other messages',()=>{
    expect(interpretPlannerMessage('Help me catch up on study')).toEqual({kind:'study_catch_up'});
    expect(interpretPlannerMessage('I’m behind on studying.')).toEqual({kind:'study_catch_up'});
    expect(interpretPlannerMessage('I am behind you')).toEqual({kind:'clarify'});
  });
  it('ranks deadlines, protects unused days and retains a buffer',()=>{
    const input=data();
    expect(countMissedStudy(input,today)).toBe(4);
    const plan=proposeStudyCatchUp(input,today,time);
    expect(plan.moves.map(x=>[x.sessionId,x.to])).toEqual([['second',today],['first','2026-12-09']]);
    expect(plan.left).toBe(2);
    expect(input[1].studyPlan?.sessions[0].day).toBe('2026-12-07');
  });
  it('does not move deadlines, future/completed study, or unselected moves; clears only the moved reminder',()=>{
    const input=data();
    const plan=proposeStudyCatchUp(input,today,time);
    const [second,first] = plan.moves;
    const output=applyStudyCatchUp(input,today,time,[first])!;
    expect(output[0]).toBe(input[0]);
    expect(output[2]).toBe(input[2]);
    expect(output[1].dueDate).toBe(input[1].dueDate);
    expect(output[1].studyPlan?.sessions[0]).toMatchObject({id:'first',day:'2026-12-09',reminderTime:null,onAgenda:true});
    expect(output[1].studyPlan?.sessions[1]).toBe(input[1].studyPlan?.sessions[1]);
    expect(applyStudyCatchUp(input,today,time,[second])?.[1].studyPlan?.sessions[1].onAgenda).toBe(false);
  });
  it('rejects stale or duplicate moves atomically, even if another selected move could still work',()=>{
    const input=data(), plan=proposeStudyCatchUp(input,today,time);
    const stale=data();
    stale[1].studyPlan!.sessions[0].reminderTime='18:59';
    expect(applyStudyCatchUp(stale,today,time,plan.moves)).toBeNull();
    expect(stale[1].studyPlan?.sessions[1].day).toBe('2026-12-06');
    expect(applyStudyCatchUp(input,today,time,[plan.moves[0],plan.moves[0]])).toBeNull();
    expect(applyStudyCatchUp(input,'2026-12-09',time,plan.moves)).toBeNull();
  });
  it('never moves a study block held by an active focus timer or an ambiguous identity',()=>{
    const input=data(),oldPlan=proposeStudyCatchUp(input,today,time);
    const first=input[1].studyPlan!.sessions[0];
    input[1].focusSession={id:'focus',minutes:first.minutes,studyTarget:{...first},remainingMs:60000,endAtMs:null,zone:'Asia/Karachi'};
    const safe=proposeStudyCatchUp(input,today,time);expect(safe.moves.some(x=>x.sessionId==='first')).toBe(false);
    expect(applyStudyCatchUp(input,today,time,oldPlan.moves)).toBeNull();
    input[1].studyPlan!.sessions.push({...input[1].studyPlan!.sessions[1]});
    expect(proposeStudyCatchUp(input,today,time).moves.some(x=>x.cardId==='urgent')).toBe(false);
    const duplicate=[...data(),data()[1]];
    expect(proposeStudyCatchUp(duplicate,today,time).moves.some(x=>x.cardId==='urgent')).toBe(false);
  });
  it('allows an explicitly reviewed second week, without scheduling on rest days or past deadlines',()=>{
    const cards=data();
    const availability=[
      {day:'2026-12-15',minutes:5},
      {day:'2026-12-16',minutes:25},
      {day:'2026-12-21',minutes:240},
      {day:'2026-12-22',minutes:240},
    ];
    expect(proposeStudyCatchUp(cards,today,availability).moves).toEqual([]);
    const plan=proposeStudyCatchUp(cards,today,availability,14);
    expect(plan.moves.map(({sessionId,to})=>[sessionId,to])).toEqual([['shorter','2026-12-16']]);
    expect(plan.left).toBe(3);
    expect(applyStudyCatchUp(cards,today,availability,plan.moves)).toBeNull();
    expect(applyStudyCatchUp(cards,today,availability,plan.moves,14)?.[0].studyPlan?.sessions[0])
      .toMatchObject({id:'shorter',day:'2026-12-16',reminderTime:null});
  });
  it('rejects invalid days, duplicate availability, excessive minutes and days past deadline',()=>{
    const input=data();
    expect(catchUpDays('2026-12-29').at(-1)).toBe('2027-01-04');
    expect(proposeStudyCatchUp(input,today,[{day:'2026-12-07',minutes:240},{day:'2026-12-16',minutes:60},
      {day:today,minutes:5},{day:today,minutes:240},{day:'2026-12-10',minutes:241}]).moves).toEqual([]);
    expect(proposeStudyCatchUp(input,today,[{day:'2026-12-09',minutes:25}]).moves[0].sessionId).toBe('first');
  });
});
