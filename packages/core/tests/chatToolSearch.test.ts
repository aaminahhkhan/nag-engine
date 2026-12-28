import {describe,it,expect} from 'vitest';
import {searchChatTools} from '../src';
const action=()=>{throw Error('Search must not execute an action');};
const groups=[
 {id:'today',label:'Today',tools:[
   {label:'Private reminders',keywords:['medicine','medication','pill','supplement'],action},
   {label:'Record water',keywords:['hydration','drink'],action},
   {label:'What’s left today?',action}]},
 {id:'tasks',label:'Tasks',tools:[
   {label:'Draft a task reminder',keywords:['alarm','notification'],hint:'Schedule the exact saved time.',action,disabled:true},
   {label:'Draft a task',action}]},
 {id:'study',label:'Study',tools:[
   {label:'Change exam date',keywords:['deadline','reschedule'],action},
   {label:'Draft recall cards',keywords:['flashcard','quiz','revision'],action}]},
];
describe('search the actions actually offered by X',()=>{
 it('finds partial words across groups with exact labels first and stable ranking',()=>{
  expect(searchChatTools(groups,'draft a task').map(x=>x.tool.label)).toEqual(['Draft a task','Draft a task reminder']);
  expect(searchChatTools(groups,'REMIND').map(x=>x.tool.label)).toEqual(['Private reminders','Draft a task reminder']);
  expect(searchChatTools(groups,'EXAM DATE').map(x=>x.tool.label)).toEqual(['Change exam date']);
 });
 it('understands explicit aliases, multi-token phrases, and punctuation without inventing tools',()=>{
  expect(searchChatTools(groups,'medication')[0]).toMatchObject({groupId:'today',tool:{label:'Private reminders'}});
  expect(searchChatTools(groups,'study quiz')[0]).toMatchObject({groupId:'study',tool:{label:'Draft recall cards'}});
  expect(searchChatTools(groups,'what’s left today?')[0].tool.label).toBe('What’s left today?');
  expect(searchChatTools(groups,'medicine exam')).toEqual([]);
  expect(searchChatTools(groups,'!!!')).toEqual([]);
  expect(searchChatTools(groups,'')).toEqual([]);
  expect(searchChatTools(groups,'external AI')).toEqual([]);
 });
 it('returns the exact available action and keeps disabled flags; no private records or action execution',()=>{
  const result=searchChatTools(groups,'alarm')[0];
  expect(result.tool).toBe(groups[1].tools[0]);
  expect(result.tool).toMatchObject({disabled:true});
  expect(searchChatTools(groups.filter(g=>g.id!=='tasks'),'alarm')).toEqual([]);
  expect(searchChatTools(groups,'Nora private name')).toEqual([]);
 });
});
