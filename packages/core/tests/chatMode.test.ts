import {describe,expect,it} from 'vitest';
import {chatModeQuestion,chatModeReply,conversationIntent,conversationalReply} from '../src';
describe('X conversational transparency',()=>{
 it('recognizes bounded questions about rules, interpretation and AI privacy',()=>{
  for(const question of ['Does this use AI?','Does it use AI?','Rule based?','Is X rule-based?','do u use AI?','How X works','How do you work?','Is the chat powered by AI?'])expect(chatModeQuestion(question),question).toBe('mode');
  for(const question of ['How do u understand me?','Rule based? but we could say a lot of things, how will it work?','Can you understand anything I say?','what happens if you dont understand me?'])expect(chatModeQuestion(question),question).toBe('understanding');
  for(const question of ['What do you send to the local model?','Does X send my notes to AI?','Do you share my taskS with AI?'])expect(chatModeQuestion(question),question).toBe('privacy');
 });
 it('does not consume mixed, task, recall, model requests or general confirmations',()=>{
  for(const question of ['Add: AI project','Does this use AI? Add a task','Is X rule-based; remind me tomorrow','Talk with local AI: How do you work?','I finished project AI','What is AI?','Yes','No','I want to hurt myself','Explain with local AI: rules'])expect(chatModeQuestion(question),question).toBeNull();
 });
 it('explains only the actual configured mode, no false connected claim, no history or auto-write',()=>{
  for(const mode of ['mode','understanding','privacy'] as const){
   expect(chatModeReply(mode,false)).toContain('No local AI model is enabled here');
   expect(chatModeReply(mode,true)).toContain('does not mean it is connected or used for this reply');
   expect(chatModeReply(mode,true)).toContain('approve a separate AI request');
  }
  expect(chatModeReply('mode',false)).toContain('written conversation rules');
  expect(chatModeReply('understanding',false)).toContain('won’t understand every possible sentence');
  expect(chatModeReply('privacy',true)).toContain('not your saved notes, task list or chat history');
 });
 it('recognizes actual short complaints without taking action or broad matching',()=>{
  for(const text of ['u ignore me?','you ignoring me','why so slow?','why are you so quiet','u dont talk now'])expect(conversationIntent(text),text).toBe('attention_repair');
  const lines:string[]=[];
  for(let i=0;i<8;i++)lines.push(conversationalReply('attention_repair',lines,{trust:0,intensity:3}));
  expect(new Set(lines).size).toBe(8);expect(lines[0]).toBe('No, I’m here. Sorry if I missed what you meant.');
  expect(conversationalReply('attention_repair',[],{trust:100,intensity:1})).toBe(lines[0]);
  for(const text of ['why so slow? move my task','you ignore me; add a task','why is my computer so slow','I need to delete my task','cancel the reminder'])expect(conversationIntent(text),text).toBeNull();
 });
});
