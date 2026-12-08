import {describe,expect,it} from 'vitest';
import {XSessionController,type TaskContext,type UserState} from '../src';

const state:UserState={trust:20,level:5,intensity:2,gender:'unset',nags_enabled:true};
const t0=Date.parse('2026-12-08T12:00:00Z');
const at=(ms:number)=>new Date(t0+ms);

describe('poking X then marking work',()=>{
  for(const screen of ['home','agenda'])it('does not replay the earlier poke on two separate completions on '+screen,()=>{
    const controller=new XSessionController({randomFn:()=>0});
    const tasks:TaskContext[]=['a','b','c'].map(id=>({id,title:id,status:'pending',effort:2,important:false}));
    expect(controller.recordPoke({now:at(0),screen,state,tasks})?.rule_id).toBe('A1_poke_flat');
    for(const [index,id] of ['a','b'].entries()){
      tasks[index]={...tasks[index],status:'done'};
      const result=controller.recordTaskToggle({taskId:id,occurrenceId:'o'+id,taskTitle:id,
        nextStatus:'done',now:at(1000+index*1100),screen,state,tasks});
      expect(result.nag?.rule_id??'').not.toMatch(/^A1_poke_/);
      expect(result.lockedUntil).toBeNull();
      expect(result.requiresUnmark).toBe(false);
    }
    expect(controller.recordPoke({now:at(3500),screen,state,tasks})?.rule_id).toBe('A1_poke_flat');
  });
});

it('can consume a queued tap without a reply while preserving its count for the next real poke',()=>{
  const controller=new XSessionController({randomFn:()=>0});
  expect(controller.recordPokeBurst({taps:[at(0),at(15)],now:at(20),screen:'home',state,tasks:[],reply:false})).toBeNull();
  expect(controller.recordPoke({now:at(1000),screen:'home',state,tasks:[]})?.rule_id).toBe('A1_poke_irritated');
});

it('does not issue generic replies for taps on the X room character',()=>{
  const controller=new XSessionController({randomFn:()=>0});
  expect(controller.recordPoke({now:at(0),screen:'room',state,tasks:[]})).toBeNull();
});
