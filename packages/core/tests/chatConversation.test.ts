import {describe,expect,it} from 'vitest';
import {conversationIntent,conversationalReply,freeWindowAnswer,todayChatReply,type HomeTaskItem} from '../src';
const row=(id:string,title:string,status:HomeTaskItem['status'],important=false):HomeTaskItem=>({id,task_id:id,title,status,effort:2,important,occurrence_date:'2026-12-23',xp_awarded:0,coins_awarded:0});
describe('natural local X chat',()=>{
 it('handles greetings, tiredness, help and the real Agenda without AI',()=>{
  expect(['Hey X','I’m exhausted','What’s left today?','How am I doing today?','Can we talk?','Thanks pal'].map(conversationIntent))
   .toEqual(['greeting','tired','today_plan','today_progress','small_talk','thanks']);
  for(const input of ['I need to finish homework','I have 25 minutes free','I want to hurt myself','Add: Hello','I think I am tired but add a task'])expect(conversationIntent(input)).toBeNull();
 });
 it('handles casual shorthand and explicit stuck/down feelings without mistaking instructions for social talk',()=>{
  expect(['im so tired rn 😴','exhausted today','can u talk?','u there?','I can’t focus rn','I don’t know where to start','I feel lonely 😔','why are u ignoring me?','thank u ❤️'].map(conversationIntent)).toEqual(['tired','tired','small_talk','presence','stuck','stuck','low_mood','attention_repair','thanks']);
  for(const text of ['im tired, add a task','I feel sad and cancel my reminder','I need to finish an exam','I wanna die','I do not want to live anymore','cancel my task 😭','I feel like a failure'])expect(conversationIntent(text)).toBeNull();
  const replies:string[]=[];for(let i=0;i<12;i++)replies.push(conversationalReply('stuck',replies,{trust:80,intensity:3}));
  expect(new Set(replies).size).toBeGreaterThanOrEqual(8);
  expect(conversationalReply('low_mood',[],{trust:20,intensity:3})).toBe(conversationalReply('low_mood',[],{trust:20,intensity:1}));
 });
 it('rotates responses without pretending a new state or randomly repeating',()=>{
  const history:string[]=[];for(let i=0;i<8;i++)history.push(conversationalReply('greeting',history));
  expect(new Set(history).size).toBe(8);
  expect(conversationalReply('greeting',history)).toBe(history[0]);
 });
 it('recognizes the actual social intent instead of turning everything into work',()=>{
  expect(['I’m bored','Are you there?','What are you doing?','Tell me a joke','I passed!','I failed','Sorry','Bye','You are not listening','Shut up','you dummy','Guess what?'].map(conversationIntent))
    .toEqual(['bored','presence','ask_x','joke','good_news','setback','apology','farewell','annoyed','quiet','tease','small_talk']);
  for(const input of ['I’m bored but add read','I failed to finish my task','tell me a joke and cancel my reminder','I passed the time limit'])expect(conversationIntent(input)).toBeNull();
  for(const intent of ['greeting','presence','quiet','farewell'] as const){
    const strict=conversationalReply(intent,[],{trust:80,intensity:3}),mild=conversationalReply(intent,[],{trust:80,intensity:1});
    expect(strict).toBe(mild);expect(strict).not.toMatch(/task|work|agenda|plan/i);
  }
  const replies:string[]=[];for(let i=0;i<8;i++)replies.push(conversationalReply('bored',replies,{trust:50,intensity:3}));
  expect(new Set(replies).size).toBe(8);
 });
 it('responds naturally to short hesitation, pauses, clarification and frustration without inferring a command',()=>{
  expect(['hm','hmmm','idk','I don’t know','not sure 😔','maybe','hold on','one sec','brb','what do u mean?','im confused','I don’t understand','ugh','ahhhhh','wth','I’m overwhelmed'].map(conversationIntent)).toEqual(['hesitant','hesitant','hesitant','hesitant','hesitant','hesitant','pause','pause','pause','confused','confused','confused','frustrated','frustrated','frustrated','frustrated']);
  for(const text of ['wait until 3 pm','maybe add a task','idk add a reminder','i don’t understand but move my task','ugh cancel my exam','i am overwhelmed and i want to hurt myself','yes','no'])expect(conversationIntent(text),text).toBeNull();
  for(const intent of ['hesitant','pause','confused','frustrated'] as const){
    const history:string[]=[];
    for(let i=0;i<8;i++)history.push(conversationalReply(intent,history,{trust:80,intensity:3}));
    expect(new Set(history).size).toBe(8);
    expect(conversationalReply(intent,[],{trust:80,intensity:3})).toBe(conversationalReply(intent,[],{trust:80,intensity:1}));
    expect(history.join(' ')).not.toMatch(/coins|reward|task list|agenda|save|start working/i);
  }
 });
 it('uses explicit typed choice only; yes/negative ambiguous answers do not start work',()=>{
  expect(['Rest','suggest a task','give me one small task','one small thing please','leave it open'].map(freeWindowAnswer)).toEqual(['rest','work','work','work','leave']);
  for(const input of ['I need to sleep','I need to take a break','I want a nap','I’m going to bed now'])expect(freeWindowAnswer(input),input).toBe('rest');
  for(const input of ['yes','not work','I have no idea','maybe a task','I want to rest but have a deadline'])expect(freeWindowAnswer(input)).toBeNull();
 });
 it('answers explicitly counted current-day questions without treating the number as work advice',()=>{
  for(const text of ['How many tasks are still pending today?','How many tasks left today?','How many pending tasks do I still have today?','X, how many to-dos are open today please?','How many tasks have I skipped today?','How many completed tasks are there today?'])expect(conversationIntent(text),text).toBe('today_count');
  for(const text of ['How many tasks are still pending tomorrow?','How many tasks are left today and add one','How many?','How many minutes left today?','How many tasks did he skip today?'])expect(conversationIntent(text),text).toBeNull();
  const rows=Array.from({length:113},(_,i)=>row(String(i),i<111?'Same title':'settled',i<111?'pending':i===111?'done':'skipped'));
  expect(todayChatReply('today_count',rows,new Date(),[])).toBe('1 done, 111 left, 1 skipped in today’s saved task list.');
  expect(todayChatReply('today_count',[],new Date(),[])).toBe('0 done, 0 left, 0 skipped in today’s saved task list.');
  const plan=todayChatReply('today_plan',[row('a','Same title','pending'),row('b','Same title','pending')],new Date(),[]);
  expect(plan).toContain('Same title · entry 1');expect(plan).toContain('Same title · entry 2');
 });
 it('reports saved tasks without inventing, exposing only pending titles in urgent order',()=>{
  const text=todayChatReply('today_plan',[row('d','already done','done'),row('s','skipped','skipped'),row('n','Read','pending'),row('u','Exam prep','pending',true)],new Date('2026-12-23T05:00:00Z'),[]);
  expect(text).toContain('1 done, 2 left, 1 skipped.');
  expect(text.indexOf('Exam prep')).toBeLessThan(text.indexOf('Read'));
  expect(text).not.toContain('already done');
  expect(todayChatReply('today_progress',[row('d','done','done')],new Date(),[])).toContain('Nothing unfinished');
 });
});
