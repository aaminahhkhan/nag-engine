import {describe,expect,it} from 'vitest';
import {interpretPlannerMessage, parseCheckInMinutes, planDayCheckIn} from '../src';
const start = new Date(2026,11,8,12,15);
const dayTime = (h:number,m:number) => new Date(2026,11,8,h,m);
const task = {id:'grade10', title:'Draft Grade 10 test', status:'pending' as const, important:true,duration_min:20};
const fixed = {...task, id:'tuition',title:'Tuition',scheduled_at:dayTime(13,30).toISOString()};
const base = {checkedInAt:start,now:start,travel:30,rest:20,window:60};

describe('leaving-early check-in',()=>{
  it('distinguishes tentative intentions, leaving and actually being home',()=>{
    expect(interpretPlannerMessage('I might leave uni early today')).toEqual({kind:'day_check_in',stage:'tentative'});
    expect(interpretPlannerMessage('I am leaving uni right now!')).toEqual({kind:'day_check_in',stage:'leaving'});
    expect(interpretPlannerMessage('I’m home now.')).toEqual({kind:'day_check_in',stage:'home'});
    expect(interpretPlannerMessage('Could we leave early tomorrow?').kind).not.toBe('day_check_in');
  });
  it.each([
    'I just left uni early and I am heading home. I have 25 minutes free and I am tired.',
    'I’m leaving university early.',
    'I just left class.',
    'I’m on my way home now. I need to rest.',
  ])('offers the same advisory check-in for %s', (message) => {
    expect(interpretPlannerMessage(message)).toEqual({kind:'day_check_in',stage:'leaving'});
  });
  it.each([
    'I left uni early yesterday.',
    'I left uni early and got home.',
    'I’m leaving university early tomorrow.',
    'I did not leave uni early.',
    'I just left uni early and I need to make a test.',
  ])('does not assume travel from %s', (message) => {
    expect(interpretPlannerMessage(message).kind).not.toBe('day_check_in');
  });
  it('validates estimates instead of silently treating a blank as zero',()=>{
    expect(parseCheckInMinutes('',240)).toBeNull();
    expect(parseCheckInMinutes('241',240)).toBeNull();
    expect(parseCheckInMinutes('0',240)).toBe(0);
  });
  it('protects travel, rest and a scheduled commitment; nothing mutates',()=>{
    const tasks = [Object.freeze(task),Object.freeze(fixed)] as const;
    const view = planDayCheckIn(tasks,base);
    expect(view).toMatchObject({kind:'proposal',arrival:dayTime(12,45),startsAt:dayTime(13,5),
      endsAt:dayTime(13,30),next:fixed,choice:{kind:'task',task}});
    expect(tasks[1].scheduled_at).toBe(dayTime(13,30).toISOString());
  });
  it('does not put a task over a commitment that starts during the break',()=>{
    const overlapping = {...fixed,scheduled_at:dayTime(12,55).toISOString()};
    expect(planDayCheckIn([task,overlapping],base)).toMatchObject({kind:'commitment',task:overlapping});
    expect(planDayCheckIn([task,{...overlapping,scheduled_at:dayTime(12,20).toISOString()}],base))
      .toMatchObject({kind:'commitment'});
    expect(planDayCheckIn([task,{...overlapping,duration_min:null}],base)).toMatchObject({kind:'commitment'});
  });
  it('doesn’t suggest the same task twice; home and elapsed windows have different boundaries',()=>{
    expect(planDayCheckIn([task],{...base,travel:0,exclude:new Set([task.id])})).toMatchObject({
      kind:'proposal',arrival:start,startsAt:dayTime(12,35),choice:{kind:'no_fit'},
    });
    expect(planDayCheckIn([task],{...base,now:dayTime(13,35)})).toMatchObject({kind:'proposal',startsAt:dayTime(13,35)});
    expect(planDayCheckIn([task],{...base,now:dayTime(14,6)})).toMatchObject({kind:'no_window'});
  });
  it('rejects a stale check-in and won’t allocate the next day',()=>{
    expect(planDayCheckIn([task],{...base,now:new Date(2026,11,9,1,0)})).toEqual({kind:'expired'});
    expect(planDayCheckIn([task],{...base,checkedInAt:dayTime(23,40),now:dayTime(23,40)}))
      .toMatchObject({kind:'no_window'});
  });
});
