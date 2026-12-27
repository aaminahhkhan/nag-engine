import {describe,it,expect} from 'vitest';
import {parseChatArchive,chatArchiveMatches,verifyChatArchiveSeed,projectBrief,projectHorizon,type ProjectCard} from '../src';
const owner='owner',day='2026-12-27',zone='Asia/Karachi';
const one:ProjectCard={id:'one',title:'Studio',kind:'project',dueDate:'2027-01-05',nextStep:'Write notes',progress:[]};
const two:ProjectCard={...one,id:'two',dueDate:'2027-01-10',nextStep:'Polish'};
const exam:ProjectCard={...one,id:'exam',kind:'exam'};
const archived:ProjectCard={...one,id:'old',archived:{day,zone},completed:true};
const group=[one,two,exam,archived];
describe('local chat card archive selection',()=>{
 it('only recognises explicit saved-card commands and refuses bulk or underspecified actions',()=>{
  expect(parseChatArchive('Show my archived cards')).toEqual({kind:'review',request:{action:'browse',kind:'all'}});
  expect(parseChatArchive('What archived exams do I have?')).toEqual({kind:'review',request:{action:'browse',kind:'exam'}});
  expect(parseChatArchive('Archive my project: Studio')).toEqual({kind:'review',request:{action:'archive',kind:'project',title:'Studio'}});
  expect(parseChatArchive('Restore archived exam “Networks.”')).toEqual({kind:'review',request:{action:'restore',kind:'exam',title:'Networks.'}});
  expect(parseChatArchive('Show archived project Studio')).toEqual({kind:'review',request:{action:'browse',kind:'project',title:'Studio'}});
  for(const value of ['Archive project','Restore archived cards','Archive all my projects','Archive project Studio; exam X','Archive archived project Studio'])expect(parseChatArchive(value)).toEqual({kind:'clarify'});
  for(const value of ['yes','Show my projects','Restore my notes','Archive research is fascinating','Open exam Studio','Add task: archive files'])expect(parseChatArchive(value)).toBeNull();
 });
 it('matches only the requested state, kind and exact normalized title, including duplicate names',()=>{
  expect(chatArchiveMatches(group,{action:'archive',kind:'project',title:'  STUDIO '})).toEqual([one,two]);
  expect(chatArchiveMatches(group,{action:'archive',kind:'all',title:'Studio'}).map(c=>c.id).sort()).toEqual(['exam','one','two']);
  expect(chatArchiveMatches(group,{action:'restore',kind:'project',title:'Studio'})).toEqual([archived]);
  expect(chatArchiveMatches(group,{action:'browse',kind:'all'})).toEqual([archived]);
  expect(chatArchiveMatches(group,{action:'archive',kind:'all',title:'Stud'})).toEqual([]);
  expect(chatArchiveMatches(group,{action:'archive',kind:'all'})).toEqual([]);
  expect(chatArchiveMatches([one,one],{action:'archive',kind:'all',title:'Studio'})).toEqual([]);
  expect(projectBrief(group,{kind:'all',title:'Studio'},day,zone).map(x=>x.id)).not.toContain('old');
  expect(projectHorizon(group,{kind:'all',range:{start:day,end:'2027-01-25',period:'next30',scope:'deadlines'}},day,zone)?.days.flatMap(d=>d.entries).map(x=>x.cardId)).not.toContain('old');
 });
 it('requires exact owner, calendar, card bytes and state in the navigation draft',()=>{
  const seed={owner,day,zone,original:one,action:'archive' as const};
  expect(verifyChatArchiveSeed(seed,owner,day,zone,group)).toBe(true);
  expect(verifyChatArchiveSeed(seed,'other',day,zone,group)).toBe(false);
  expect(verifyChatArchiveSeed(seed,owner,'2026-12-28',zone,group)).toBe(false);
  expect(verifyChatArchiveSeed(seed,owner,day,'UTC',group)).toBe(false);
  expect(verifyChatArchiveSeed(seed,owner,day,zone,[{...one,nextStep:'Changed'}])).toBe(false);
  expect(verifyChatArchiveSeed(seed,owner,day,zone,[one,one])).toBe(false);
  const active={...one,focusSession:{id:'f',minutes:10,remainingMs:600000,endAtMs:null}};
  expect(verifyChatArchiveSeed({...seed,original:active},owner,day,zone,[active])).toBe(false);
  expect(verifyChatArchiveSeed({...seed,original:archived,action:'restore'},owner,day,zone,group)).toBe(true);
  expect(verifyChatArchiveSeed({...seed,original:archived},owner,day,zone,group)).toBe(false);
 });
});
