import {describe,it,expect} from 'vitest';
import {parseChatExamDeadline,chatExamDeadlineMatches,verifyChatExamDeadlineSeed,type ProjectCard,type ChatExamDeadlineSeed} from '../src';
const day='2026-12-23',zone='Asia/Karachi',owner='owner';
const make=(id:string,title:string,kind:'exam'|'project'='exam'):ProjectCard=>({id,title,kind,dueDate:'2027-01-29',nextStep:'Practice',progress:[]});
const card=make('a','Software testing'),literal=make('b','Software testing exam'),same=make('c',' SOFTWARE  TESTING '),project=make('p','Software testing','project');
const parse=(message:string)=>parseChatExamDeadline(message,day);
describe('explicit existing exam deadline reviews',()=>{
 it('parses an exact ISO, tomorrow and a strictly future weekday without guessing',()=>{
  expect(parse('Move my Software testing exam to 2027-01-20')).toEqual({kind:'review',request:{title:'Software testing',literalTitle:'Software testing exam',deadline:'2027-01-20'}});
  expect(parse('Please change exam Software testing date to tomorrow.')).toEqual({kind:'review',request:{title:'Software testing',literalTitle:'Software testing',deadline:'2026-12-24'}});
  expect(parse('Reschedule my Software testing exam to Friday')).toMatchObject({request:{deadline:'2026-12-25'}});
  expect(parse('Move my Software testing exam to 2028-01-20')).toMatchObject({request:{deadline:'2028-01-20'}});
 });
 it('rejects past, impossible, ambiguous, same-day weekday and missing title',()=>{
  for(const command of ['Move my Software testing exam to 2026-12-22','Move my Software testing exam to 2027-02-30','Move my Software testing exam to next Wednesday','Move my Software testing exam to Wednesday','Move my Software testing exam to 20/01/2027','Move my exam to tomorrow','Move my Software testing exam tomorrow','Change my Software testing exam deadline to 9 am'])expect(parse(command),command).toEqual({kind:'clarify'});
 });
 it('leaves ordinary task and capture requests with their existing handlers',()=>{
  for(const command of ['Move Read exam notes to tomorrow','Add my exam tomorrow','When is my next exam?','Move Print papers to Friday','I have an exam on Friday'])expect(parse(command)).toBeNull();
 });
 it('matches only exact active exams, including the literal suffix, and does not guess among duplicates',()=>{
  const result=parse('Move my Software testing exam to tomorrow');if(!result||result.kind!=='review')throw Error('parse');
  expect(chatExamDeadlineMatches([card,literal,same,project,{...card,id:'closed',completed:true},make('fuzzy','Software engineering')],result.request).map(c=>c.id)).toEqual(['a','b','c']);
  expect(chatExamDeadlineMatches([card,{...card,title:'Other exam'}],result.request)).toEqual([]);
  const quoted=parse('Move exam "Software testing exam" to tomorrow');if(!quoted||quoted.kind!=='review')throw Error('parse');
  expect(chatExamDeadlineMatches([card,literal,same],quoted.request).map(c=>c.id)).toEqual(['b']);
 });
 it('verifies only an identical existing card in the original owner and profile calendar',()=>{
  const seed:ChatExamDeadlineSeed={original:card,owner,day,zone,deadline:'2027-01-20'};
  expect(verifyChatExamDeadlineSeed(seed,owner,day,zone,[card])).toEqual({title:card.title,kind:'exam',dueDate:'2027-01-20',nextStep:'Practice'});
  expect(verifyChatExamDeadlineSeed(seed,'other',day,zone,[card])).toBeNull();
  expect(verifyChatExamDeadlineSeed(seed,owner,'2026-12-24',zone,[card])).toBeNull();
  expect(verifyChatExamDeadlineSeed(seed,owner,day,'UTC',[card])).toBeNull();
  expect(verifyChatExamDeadlineSeed(seed,owner,day,zone,[{...card,nextStep:'Changed'}])).toBeNull();
  expect(verifyChatExamDeadlineSeed(seed,owner,day,zone,[card,card])).toBeNull();
  expect(verifyChatExamDeadlineSeed({...seed,deadline:'2026-12-22'},owner,day,zone,[card])).toBeNull();
  expect(verifyChatExamDeadlineSeed({...seed,original:{...card,completed:true}},owner,day,zone,[{...card,completed:true}])).toBeNull();
 });
});
