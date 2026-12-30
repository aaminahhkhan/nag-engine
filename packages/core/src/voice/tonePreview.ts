import {RulesEngine} from '../rules/engine';
import {conversationalReply} from '../planner/chatConversation';
import type {EngineContext,Event,UserState} from '../rules/types';

export type XTone=1|2|3;
export type XToneScenario='task'|'poke'|'encourage';
export type XToneSample={text:string;lineId?:string};
export const xToneName=(value:XTone)=>value===1?'Gentle':value===3?'Direct':'Regular';
export function isXTone(value:unknown):value is XTone{return value===1||value===2||value===3;}
export function xTonePreviewTrust(trust:number|null|undefined):{trust:number;fromSaved:boolean}{
 return typeof trust==='number'&&Number.isInteger(trust)&&trust>=0&&trust<=100?{trust,fromSaved:true}:{trust:20,fromSaved:false};
}

/**
 * Fictional scenario preview only. It calls the same pure rule engine and
 * ordinary conversation selector, not the live X session, delivery queue or
 * stored voice history. No real chores, marks, timestamps or user messages.
 * The temporary history only rotates samples in this preview; different
 * circumstances and real recent replies still affect what X actually says.
 */
export function xToneSamples(scenario:XToneScenario,intensity:XTone,trust:number|null|undefined,gender:UserState['gender']='unset'):XToneSample[]{
 if(!isXTone(intensity)||!['task','poke','encourage'].includes(scenario))return [];
 const actual=xTonePreviewTrust(trust).trust,previous:XToneSample[]=[];
 if(scenario==='encourage'){
  for(let i=0;i<3;i++){
   const text=conversationalReply('encouragement',previous.map(s=>s.text),{trust:actual,intensity});
   if(!text||previous.some(s=>s.text===text))break;previous.push({text});
  }
  return previous;
 }
 const now=new Date('2026-12-23T10:00:00Z'),engine=new RulesEngine({randomFn:()=>0});
 const state:UserState={trust:actual,intensity,gender:gender==='male'||gender==='female'?gender:'unset',level:5,nags_enabled:true,timezone:'UTC'};
 const context:EngineContext={current_screen:'home',tasks:scenario==='task'?[{id:'example-task',occurrence_id:'example-occurrence',occurrence_date:'2026-12-23',title:'Read a chapter',status:'pending',scheduled_at:now.toISOString()}]:[]};
 const events:Event[]=scenario==='poke'?[{type:'x_poked',screen:'home',occurred_at:now.toISOString()}]:[];
 for(let i=0;i<3;i++){
  const nag=engine.evaluate({events,state,now,context:{...context,rule_history:previous.map((sample,index)=>({
    // These are local sample rotation entries, never actual fired rules.
    rule_id:'tone-preview',fired_at:new Date(now.getTime()-1000+index),line_id:sample.lineId,line:sample.text,
  }))}});
  if(nag?.rule_id!==(scenario==='task'?'B1_task_due_at_time':'A1_poke_flat'))break;
  const beat=nag.beats[0];if(!beat?.text||previous.some(s=>s.text===beat.text))break;
  previous.push({text:beat.text,lineId:beat.line_id??nag.line_id});
 }
 return previous;
}
