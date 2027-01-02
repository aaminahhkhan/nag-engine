import {describe,expect,it} from 'vitest';
import {RulesEngine,conversationalReply,xToneSamples,xTonePreviewTrust,type XTone,type XToneScenario} from '../src';
const now=new Date('2026-12-23T10:00:00Z');
describe('fictional X tone preview',()=>{
 it('uses exact live reminder/poke and chat selection across every trust tier and intensity',()=>{
  const scenarioList:XToneScenario[]=['task','poke','encourage'];
  const tones:XTone[]=[1,2,3];
  for(const trust of [20,30,60,80]){
   for(const scenario of scenarioList){
    const firsts=new Set<string>();
    for(const intensity of tones){
     const samples=xToneSamples(scenario,intensity,trust);
     expect(samples.length).toBeGreaterThanOrEqual(2);
     expect(new Set(samples.map(s=>s.text)).size).toBe(samples.length);
     const state={trust,intensity,gender:'unset' as const,level:5,nags_enabled:true,timezone:'UTC'};
     const real=scenario==='encourage'?conversationalReply('encouragement',[],{trust,intensity}):new RulesEngine({randomFn:()=>0}).evaluate({
      events:scenario==='poke'?[{type:'x_poked',screen:'home',occurred_at:now.toISOString()}]:[],state,now,context:{
       current_screen:'home',tasks:scenario==='task'?[{id:'example-task',occurrence_id:'example-occurrence',occurrence_date:'2026-12-23',title:'Read a chapter',status:'pending',scheduled_at:now.toISOString()}]:[],
      },
     })?.beats[0].text;
     expect(samples[0].text).toBe(real);expect(samples.every(s=>!s.text.match(/\{(task|title|thing|n|time|prayer)\}/))).toBe(true);
     expect(xToneSamples(scenario,intensity,trust)).toEqual(samples);
     if(scenario==='task')expect(samples[0].text).toContain('Read a chapter');
     firsts.add(samples[0].text);
    }
    expect(firsts.size).toBe(3);
   }
  }
 });
 it('has explicit unknown trust fallback, no change to inputs or authored bank, no invalid tone guessing',()=>{
  expect(xTonePreviewTrust(null)).toEqual({trust:20,fromSaved:false});
  expect(xTonePreviewTrust(-1).fromSaved).toBe(false);expect(xTonePreviewTrust(100).fromSaved).toBe(true);
  expect(xToneSamples('task',2,null)).toEqual(xToneSamples('task',2,20));
  expect(xToneSamples('task',0 as XTone,20)).toEqual([]);
  expect(xToneSamples('unrecognized' as XToneScenario,2,20)).toEqual([]);
  expect(xToneSamples('poke',3,20,'female').length).toBeGreaterThan(0);
 });
});
