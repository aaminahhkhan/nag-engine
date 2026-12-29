import {describe,it,expect} from 'vitest';
import {searchHelpDestinations} from './helpDestinationSearch';

const chat={route:'chat',label:'Chat with X',hint:'Talk and plan',keywords:['message','conversation']};
const groups=[
 {id:'daily',label:'Daily life',tools:[{route:'agenda',label:'Agenda',hint:'Today and recurring tasks',keywords:['calendar','schedule']},{route:'health',label:'Health reminders',hint:'Medication reminders',keywords:['medicine','pills']}]},
 {id:'study',label:'Study',tools:[{route:'cards',label:'Study & project cards',hint:'Exams and quizzes',keywords:['flashcards','exam deadline']},chat]},
 {id:'room',label:'X & room',tools:[chat,{route:'gift',label:'Daily Gift',hint:'One gift a day'}]},
 {id:'settings',label:'Settings',tools:[{route:'settings',label:'Settings',hint:'Profile and reminders',keywords:['phone notifications','quiet hours']}]}
];
const routes=(query:string)=>searchHelpDestinations(groups,query).map(x=>x.tool.route);
describe('Help destination discovery',()=>{
 it('finds exact route labels, specific synonyms, and a natural wayfinding question',()=>{
  expect(routes('Agenda')).toEqual(['agenda']);
  expect(routes('medicine')).toEqual(['health']);
  expect(routes('Where can I find flashcards?')).toEqual(['cards']);
  expect(routes('How do I check phone notifications?')).toEqual(['settings']);
  expect(routes('exam deadline')).toEqual(['cards']);
 });
 it('shows duplicate routes only once and keeps the best matching source group',()=>{
  expect(routes('chat with x')).toEqual(['chat']);
  expect(searchHelpDestinations(groups,'x room chat')[0]?.groupId).toBe('room');
 });
 it('never invents or executes an unavailable destination',()=>{
  expect(routes('')).toEqual([]);
  expect(routes('where can I find ')).toEqual([]);
  expect(routes('bank transfer')).toEqual([]);
  expect(routes('medicine'.repeat(100))).toEqual([]);
 });
});
