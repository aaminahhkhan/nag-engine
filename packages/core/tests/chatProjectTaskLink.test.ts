import {describe,expect,it} from 'vitest';
import {chatProjectTaskLinkCandidateMatches,chatProjectTaskLinkCards,makeChatProjectTaskLinkSeed,parseChatProjectTaskLink,verifyChatProjectTaskLinkSeed,type ChatProjectTaskLinkRequest,type ProjectCard,type SavedTaskRow} from '../src';
const day='2026-12-23',zone='Asia/Karachi',owner='owner-a';
const card:ProjectCard={id:'p1',title:'Teaching portfolio',kind:'project',dueDate:'2027-01-10',nextStep:'Review notes',progress:[]};
const request:ChatProjectTaskLinkRequest={cardKind:'project',title:card.title,taskName:'Birch chat check',taskDate:day};
const row:SavedTaskRow={id:'00000000-0000-4000-8000-000000000001',task_id:'00000000-0000-4000-8000-000000000002',day,title:request.taskName,kind:'one_off',status:'pending',archived:false,important:false,minutes:20,clock:null,at:null,corrected_status:null,carried_on:null};
describe('explicit private Agenda task reference from X',()=>{
 it('accepts named dates, exact literals and bounded optional date; never turns a link into a new task',()=>{
  expect(parseChatProjectTaskLink('Link task Birch chat check on 2026-12-23 to project Teaching portfolio',day)).toEqual(request);
  expect(parseChatProjectTaskLink('Please link my saved Agenda task Birch chat check today to my project Teaching portfolio',day)).toEqual(request);
  expect(parseChatProjectTaskLink('Link task "Send to project group on Friday" to exam "Data Science"',day)).toEqual({cardKind:'exam',title:'Data Science',taskName:'Send to project group on Friday',taskDate:''});
  expect(parseChatProjectTaskLink('Link task Birch chat check on 23 Dec 2026 to project Teaching portfolio',day)).toEqual(request);
  expect(parseChatProjectTaskLink('Link task Birch chat check yesterday to project Teaching portfolio',day)?.valueOf()).toEqual({...request,taskDate:'2026-12-22'});
  expect(parseChatProjectTaskLink('Link task Birch chat check to project Teaching portfolio',day)).toEqual({...request,taskDate:''});
  for(const text of ['Link task','Link task A to project','Link task A on 2027-02-30 to project B','Link task A on 2026-11-01 to project B','Link task A on 2028-01-01 to project B','Link task A on next Friday to project B','Link task A to project B to project C','Link task A; add task B to project C','Link task A or B to project C','Link task "A to project B'])expect(parseChatProjectTaskLink(text,day)).toBe('clarify');
  for(const text of ['Create task A to project B','Move task A to tomorrow','Show related Agenda tasks for project Portfolio','Save reference for project Portfolio'])expect(parseChatProjectTaskLink(text,day)).toBeNull();
 });
 it('disambiguates visible distinct cards, refuses completed/archived, full and same-looking duplicates',()=>{
  const other={...card,id:'p2',dueDate:'2027-01-11'};
  expect(chatProjectTaskLinkCards([card,other],request,owner,day)).toEqual([card,other]);
  expect(chatProjectTaskLinkCards([card,{...card,id:'p3'}],request,owner,day)).toBeNull();
  expect(chatProjectTaskLinkCards([card,{...card,completed:true,id:'p3'}],request,owner,day)).toBeNull();
  expect(chatProjectTaskLinkCards([{...card,archived:{day,zone}}],request,owner,day)).toBeNull();
  expect(chatProjectTaskLinkCards([card,card],request,owner,day)).toBeNull();
  expect(chatProjectTaskLinkCards([card],{...request,title:'Wrong name'},owner,day)).toBeNull();
  const links=Array.from({length:12},(_,i)=>({owner,taskId:'00000000-0000-4000-8000-'+String(i+10).padStart(12,'0'),occurrenceId:'00000000-0000-4000-8000-'+String(i+100).padStart(12,'0'),titleAtLink:'Task '+i,dayAtLink:day}));
  expect(chatProjectTaskLinkCards([{...card,taskLinks:links}],request,owner,day)).toBeNull();
  expect(chatProjectTaskLinkCards([{...card,taskLinks:[{...links[0],owner:'foreign'}]}],request,owner,day)).toBeNull();
 });
 it('pins the original exact card, owner, date and query before an existing writer can run',()=>{
  const seed=makeChatProjectTaskLinkSeed(card,request,owner,day,zone);
  expect(verifyChatProjectTaskLinkSeed(seed,owner,day,zone,[card])).toBe(card);
  expect(verifyChatProjectTaskLinkSeed(seed,'foreign',day,zone,[card])).toBeNull();
  expect(verifyChatProjectTaskLinkSeed(seed,owner,'2026-12-24',zone,[card])).toBeNull();
  expect(verifyChatProjectTaskLinkSeed(seed,owner,day,'UTC',[card])).toBeNull();
  expect(verifyChatProjectTaskLinkSeed(seed,owner,day,zone,[{...card,nextStep:'Changed'}])).toBeNull();
  expect(verifyChatProjectTaskLinkSeed({...seed,agendaLinkQuery:{...seed.agendaLinkQuery,end:'2026-12-24'}},owner,day,zone,[card])).toBeNull();
  expect(chatProjectTaskLinkCandidateMatches(seed,row,owner)).toBe(true);
  expect(chatProjectTaskLinkCandidateMatches(seed,{...row,day:'2026-12-24'},owner)).toBe(false);
  expect(chatProjectTaskLinkCandidateMatches(seed,{...row,title:'Another task'},owner)).toBe(false);
  expect(chatProjectTaskLinkCandidateMatches(seed,{...row,kind:'routine'},owner)).toBe(false);
  expect(chatProjectTaskLinkCandidateMatches(seed,row,'foreign')).toBe(false);
  expect(chatProjectTaskLinkCandidateMatches(makeChatProjectTaskLinkSeed(card,{...request,taskDate:''},owner,day,zone),{...row,day:'2026-12-24'},owner)).toBe(true);
 });
});
