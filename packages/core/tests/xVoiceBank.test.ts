import {describe,expect,it} from 'vitest';
import {RulesEngine,XSessionController,buildRuleHistoryFromEvents,conversationalReply,conversationIntent,todayChatReply,type Event,type Rule} from '../src';
const now=new Date('2026-12-23T10:00:00Z'),state={trust:20,level:2,nags_enabled:true};
const task={id:'t',title:'Read a chapter',status:'pending' as const,scheduled_at:now.toISOString(),occurrence_id:'o',occurrence_date:'2026-12-23'};
describe('X voice and actually delivered lines',()=>{
 it('changes the actual task reminder across four trust tiers and all three intensities without losing the task name',()=>{
  const e=new RulesEngine({randomFn:()=>0});
  const output=new Set<string>();
  for(const trust of [20,30,60,80])for(const intensity of [1,2,3]){
   const nag=e.evaluate({events:[],state:{...state,trust,intensity},now,context:{tasks:[task],current_screen:'home'}});
   expect(nag?.rule_id).toBe('B1_task_due_at_time');
   expect(nag?.beats[0].text).toContain(task.title);
   output.add(nag!.beats[0].text);
   if(trust>=25)expect(nag?.line_id).toContain(trust<50?'wary':trust<75?'grudging':'reluctant');
  }
  expect(output.size).toBe(12);
 });
 it('records each shown beat without spending twice on the rule cap; an interrupted beat stays unused',()=>{
  const c=new XSessionController({randomFn:()=>0});
  const events:Event[]=[0,1].map(i=>({type:'task_completed',payload:{task_id:'t'+i},occurred_at:new Date(now.getTime()-2000+i*1000).toISOString()}));
  c.hydrateFromServer({now,events});
  const nag=c.recordTaskToggle({now,screen:'home',state,tasks:[],taskId:'t2',occurrenceId:'o2',taskTitle:'Third',nextStatus:'done'})!.nag!;
  expect(nag.rule_id).toBe('D2_bulk_mark');expect(nag.beats).toHaveLength(2);
  expect(nag.beats[1].line_id).not.toBe(nag.beats[0].line_id);
  c.confirmNagDelivered(nag,'seq');
  expect(c.getRuleHistory().at(-1)?.line_ids).toEqual([nag.beats[0].line_id]);
  c.confirmNagBeatDelivered(nag,1);
  expect(c.getRuleHistory().at(-1)?.line_ids).toEqual(nag.beats.map(b=>b.line_id));
  const rows:Event[]=nag.beats.map((beat,index)=>({type:'nag_shown',occurred_at:new Date(now.getTime()+index*2500).toISOString(),payload:{
    rule_id:nag.rule_id,sequence_id:'seq',sequence_started_at:now.toISOString(),beat_index:index,line_id:beat.line_id,line_text:beat.text,
  }}));
  const restored=buildRuleHistoryFromEvents(rows.slice().reverse());
  expect(restored).toHaveLength(1);expect(new Set(restored[0].line_ids)).toEqual(new Set(nag.beats.map(b=>b.line_id)));
  const reloaded=new XSessionController();reloaded.hydrateFromServer({now,events:[rows[0]]});
  reloaded.hydrateFromServer({now:new Date(now.getTime()+3000),events:[rows[1]]});
  expect(reloaded.getRuleHistory()).toHaveLength(1);expect(reloaded.getRuleHistory()[0].lines).toEqual(nag.beats.map(b=>b.text));
 });
 it('uses fresh rendered lines and then least-recently-used on exhausted pools',()=>{
  const rule:Rule={id:'custom',enabled:true,family:'test',detector:'test',priority:1,cooldown_s:0,daily_cap:0,speaker:'X',pool_id:'custom',delivery:'bubble',match:()=>true};
  const e=new RulesEngine({rules:[rule],detectors:[()=>[{id:'s',detector:'test',data:{task_title:'Read'},confidence:1,occurred_at:now}]],linePools:{custom:['Do {task}','Try {task}']},randomFn:()=>0.99});
  const history=[{rule_id:'custom',fired_at:new Date(now.getTime()-100),line_id:'custom:1',line:'Try Read'}];
  expect(e.evaluate({events:[],state,now,context:{rule_history:history}})?.beats[0].text).toBe('Do Read');
  history.push({rule_id:'custom',fired_at:new Date(now.getTime()-200),line_id:'custom:0',line:'Do Read'});
  expect(e.evaluate({events:[],state,now,context:{rule_history:history}})?.beats[0].text).toBe('Do Read');
 });
 it('conversational choices vary with familiarity and intensity, no repetition before exhaustion',()=>{
  expect(conversationIntent('heyyy x')).toBe('greeting');
  expect(conversationIntent("I'm bored")).toBe('small_talk');
  expect(conversationIntent('I’m bored but add a task')).toBeNull();
  const mild=conversationalReply('encouragement',[],{trust:80,intensity:1});
  const strict=conversationalReply('encouragement',[],{trust:80,intensity:3});
  expect(mild).not.toBe(strict);
  expect(conversationalReply('greeting',[],{trust:20,intensity:2})).not.toBe(conversationalReply('greeting',[],{trust:80,intensity:2}));
  const history:string[]=[];for(let i=0;i<6;i++)history.push(conversationalReply('greeting',history,{trust:80,intensity:2}));
  expect(new Set(history).size).toBe(6);
  expect(todayChatReply('today_progress',[],now,[],{trust:80,intensity:3})).toContain('nothing on your Agenda');
 });
});
it('one real completion on a one-task day is not bulk-mark cheating',()=>{
 const engine=new RulesEngine({randomFn:()=>0});
 const nag=engine.evaluate({events:[{type:'task_completed',payload:{task_id:'t',occurrence_id:'o'},occurred_at:now.toISOString()}],state,now,
   context:{tasks:[{...task,status:'done'}],current_screen:'home'}});
 expect(nag?.rule_id).not.toBe('D2_bulk_mark');
});
