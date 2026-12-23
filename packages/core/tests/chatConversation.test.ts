import {describe,expect,it} from 'vitest';
import {conversationIntent,conversationalReply,freeWindowAnswer,todayChatReply,type HomeTaskItem} from '../src';
const row=(id:string,title:string,status:HomeTaskItem['status'],important=false):HomeTaskItem=>({id,task_id:id,title,status,effort:2,important,occurrence_date:'2026-12-23',xp_awarded:0,coins_awarded:0});
describe('natural local X chat',()=>{
 it('handles greetings, tiredness, help and the real Agenda without AI',()=>{
  expect(['Hey X','I’m exhausted','What’s left today?','How am I doing today?','Can we talk?','Thanks pal'].map(conversationIntent))
   .toEqual(['greeting','tired','today_plan','today_progress','small_talk','thanks']);
  for(const input of ['I need to finish homework','I have 25 minutes free','I want to hurt myself','Add: Hello','I think I am tired but add a task'])expect(conversationIntent(input)).toBeNull();
 });
 it('rotates responses without pretending a new state or randomly repeating',()=>{
  const history:string[]=[];for(let i=0;i<4;i++)history.push(conversationalReply('greeting',history));
  expect(new Set(history).size).toBe(4);
  expect(conversationalReply('greeting',history)).toBe(history[0]);
 });
 it('uses explicit typed choice only; yes/negative ambiguous answers do not start work',()=>{
  expect(['Rest','suggest a task','give me one small task','one small thing please','leave it open'].map(freeWindowAnswer)).toEqual(['rest','work','work','work','leave']);
  for(const input of ['yes','not work','I have no idea','maybe a task','I want to rest but have a deadline'])expect(freeWindowAnswer(input)).toBeNull();
 });
 it('reports saved tasks without inventing, exposing only pending titles in urgent order',()=>{
  const text=todayChatReply('today_plan',[row('d','already done','done'),row('s','skipped','skipped'),row('n','Read','pending'),row('u','Exam prep','pending',true)],new Date('2026-12-23T05:00:00Z'),[]);
  expect(text).toContain('1 done, 2 left, 1 skipped.');
  expect(text.indexOf('Exam prep')).toBeLessThan(text.indexOf('Read'));
  expect(text).not.toContain('already done');
  expect(todayChatReply('today_progress',[row('d','done','done')],new Date(),[])).toContain('Nothing unfinished');
 });
});
