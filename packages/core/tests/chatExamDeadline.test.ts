import {describe,it,expect} from 'vitest';
import {parseChatReportedStudy,isPrivateReportedStudyText} from "../src";
import {parseChatCardFile,verifyChatCardFileSeed,parseChatCardProgress,verifyChatCardProgressSeed,applyChatCardProgress,hasSameProgressNote,parseChatCardNextStep,verifyChatCardReviewSeed,parseChatExamDeadline,chatExamDeadlineMatches,verifyChatExamDeadlineSeed,parseChatCardDeadline,chatCardDeadlineMatches,verifyChatCardDeadlineSeed,type ProjectCard,type ChatExamDeadlineSeed} from '../src';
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

describe('explicit project deadlines share exact card review guards',()=>{
 it('matches natural project commands, preserves explicit kind and rejects ambiguous dates',()=>{
  expect(parseChatCardDeadline('Move my Software testing project to tomorrow',day)).toEqual({kind:'review',request:{cardKind:'project',title:'Software testing',literalTitle:'Software testing project',deadline:'2026-12-24'}});
  expect(parseChatCardDeadline('Change deadline for project Software testing to Friday',day)).toMatchObject({request:{cardKind:'project',deadline:'2026-12-25'}});
  expect(parseChatCardDeadline('Move project "Software testing exam" to 2027-01-20',day)).toMatchObject({request:{cardKind:'project',title:'Software testing exam',literalTitle:'Software testing exam'}});
  for(const text of ['Move my project to tomorrow','Move project Software testing to Wednesday','Move my Software testing project to 2027-02-30','Move my Software testing project to next Friday','Move my Software testing project to 2026-12-22','Change my Software testing project deadline to 9 am'])expect(parseChatCardDeadline(text,day),text).toEqual({kind:'clarify',cardKind:'project'});
  expect(parseChatCardDeadline('Move review project notes to tomorrow',day)).toBeNull();
  expect(parseChatExamDeadline('Move my Software testing project to tomorrow',day)).toBeNull();
 });
 it('uses only exact same-kind active ids including suffix aliases and refuses corrupt duplicate identities',()=>{
  const intent=parseChatCardDeadline('Move my Software testing project to tomorrow',day);
  if(intent?.kind!=='review')throw Error('parse');
  const suffix=make('s','Software testing project','project'),dup=make('dup','Software testing','project');
  expect(chatCardDeadlineMatches([card,project,suffix,dup,{...dup,kind:'exam'},{...project,id:'closed',completed:true}],intent.request).map(c=>c.id)).toEqual(['p','s']);
 });
 it('guards owner/day/zone, closure, kind changes, exact source and duplicate identity without normalizing strings',()=>{
  const original={...project,title:' Software testing ',nextStep:'  Practice  '},seed={original,owner,day,zone,deadline:'2027-01-20'};
  expect(verifyChatCardDeadlineSeed(seed,owner,day,zone,[original])).toEqual({title:original.title,kind:'project',dueDate:'2027-01-20',nextStep:original.nextStep});
  expect(verifyChatExamDeadlineSeed(seed,owner,day,zone,[original])).toBeNull();
  expect(verifyChatCardDeadlineSeed(seed,'another',day,zone,[original])).toBeNull();
  expect(verifyChatCardDeadlineSeed(seed,owner,'2026-12-24',zone,[original])).toBeNull();
  expect(verifyChatCardDeadlineSeed(seed,owner,day,'UTC',[original])).toBeNull();
  expect(verifyChatCardDeadlineSeed(seed,owner,day,zone,[{...original,kind:'exam'}])).toBeNull();
  expect(verifyChatCardDeadlineSeed(seed,owner,day,zone,[{...original,completed:true}])).toBeNull();
  expect(verifyChatCardDeadlineSeed(seed,owner,day,zone,[{...original,nextStep:'Practice'}])).toBeNull();
  expect(verifyChatCardDeadlineSeed(seed,owner,day,zone,[original,original])).toBeNull();
 });
});

describe('explicit card next-step review',()=>{
 it('preserves user words, including punctuation and internal spaces, and keeps dates distinct',()=>{
  expect(parseChatCardNextStep('Set project Portfolio next step to Draft  a case study.')).toEqual({kind:'review',request:{cardKind:'project',title:'Portfolio',literalTitle:'Portfolio',nextStep:'Draft  a case study.'}});
  expect(parseChatCardNextStep('Please update my Software testing exam next step: Review chapter 1')).toEqual({kind:'review',request:{cardKind:'exam',title:'Software testing',literalTitle:'Software testing exam',nextStep:'Review chapter 1'}});
  expect(parseChatCardNextStep('Change project "Portfolio project" next step to Read this')).toMatchObject({request:{literalTitle:'Portfolio project',title:'Portfolio project'}});
  for(const text of ['Set project next step to Review','Set project Portfolio next step','Set project Portfolio next step to','Set project Portfolio next step: ','Set project Portfolio next step to '+ 'x'.repeat(201),'Set project Portfolio next step to one\ntwo'])expect(parseChatCardNextStep(text),text).toEqual({kind:'clarify'});
  for(const text of ['Add project Portfolio next step to something','Move project Portfolio to tomorrow','Change task next step to read'])expect(parseChatCardNextStep(text)).toBeNull();
 });
 it('keeps exactly one chosen card and all non-step data unchanged in the verified proposal',()=>{
  const original={...project,title:' Software testing ',dueDate:'2026-01-01',nextStep:'  Practice  '},seed={original,owner,day,zone,nextStep:'Draft  the report'};
  expect(verifyChatCardReviewSeed(seed,owner,day,zone,[original])).toEqual({title:original.title,kind:'project',dueDate:original.dueDate,nextStep:seed.nextStep});
  expect(verifyChatCardReviewSeed({...seed,nextStep:''},owner,day,zone,[original])).toBeNull();
  expect(verifyChatCardReviewSeed(seed,'other',day,zone,[original])).toBeNull();
  expect(verifyChatCardReviewSeed(seed,owner,'2026-12-24',zone,[original])).toBeNull();
  expect(verifyChatCardReviewSeed(seed,owner,day,'UTC',[original])).toBeNull();
  expect(verifyChatCardReviewSeed(seed,owner,day,zone,[original,original])).toBeNull();
  expect(verifyChatCardReviewSeed(seed,owner,day,zone,[{...original,progress:[{id:'p',date:day,note:'changed'}]}])).toBeNull();
  expect(verifyChatCardReviewSeed({...seed,original:{...original,completed:true}},owner,day,zone,[{...original,completed:true}])).toBeNull();
  const intent=parseChatCardNextStep('Set my Software testing project next step to Review');
  if(intent?.kind!=='review')throw Error('parse');
  expect(chatCardDeadlineMatches([card,project],intent.request)).toEqual([project]);
 });
});

describe('reviewed card progress notes',()=>{
 it('captures only explicit named project/exam notes and preserves literal punctuation',()=>{
  expect(parseChatCardProgress('Log progress for project Portfolio: Finished  the outline.')).toEqual({kind:'review',request:{cardKind:'project',title:'Portfolio',literalTitle:'Portfolio',progressNote:'Finished  the outline.'}});
  expect(parseChatCardProgress('Please record progress on my Software testing exam: Read section 1; review section 2')).toEqual({kind:'review',request:{cardKind:'exam',title:'Software testing',literalTitle:'Software testing exam',progressNote:'Read section 1; review section 2'}});
  expect(parseChatCardProgress('Log progress for project "Design: Portfolio": Today: first draft\nNext: revise')).toEqual({kind:'review',request:{cardKind:'project',title:'Design: Portfolio',literalTitle:'Design: Portfolio',progressNote:'Today: first draft\nNext: revise'}});
  for(const text of ['Log progress for project Portfolio','Log progress for project: Done','Log progress for project Portfolio:','Log progress for project Portfolio: '+ 'a'.repeat(401),'Log progress for Portfolio: Done'])expect(parseChatCardProgress(text),text).toEqual({kind:'clarify'});
  for(const text of ['I made progress on my project','Add project Portfolio: Outline','Set project Portfolio next step to Review'])expect(parseChatCardProgress(text),text).toBeNull();
 });
 it('verifies the exact original account/day/zone/card and appends only a plain note',()=>{
  const original={...project,title:' Software testing ',dueDate:'2026-01-01',nextStep:'  Practice  ',progress:[{id:'old',date:'2026-12-22',note:'Same thing'}],learningPath:[{id:'x',kind:'skill' as const,title:'Keep',minutes:null,prerequisites:[]}]};
  const seed={owner,day,zone,original,progressNote:'Same thing'};
  expect(verifyChatCardProgressSeed(seed,owner,day,zone,[original,card])).toEqual(original);
  expect(verifyChatCardProgressSeed(seed,'other',day,zone,[original])).toBeNull();
  expect(verifyChatCardProgressSeed(seed,owner,'2026-12-24',zone,[original])).toBeNull();
  expect(verifyChatCardProgressSeed(seed,owner,day,'UTC',[original])).toBeNull();
  expect(verifyChatCardProgressSeed(seed,owner,day,zone,[original,original])).toBeNull();
  expect(verifyChatCardProgressSeed(seed,owner,day,zone,[{...original,nextStep:'Changed'}])).toBeNull();
  expect(applyChatCardProgress(seed,owner,day,zone,[original,card],'  Same thing  ','new')).toEqual({cards:[{...original,progress:[{id:'new',date:day,note:'Same thing'},...original.progress]},card]});
  expect(applyChatCardProgress(seed,owner,day,zone,[original],'','new')).toHaveProperty('error');
  expect(applyChatCardProgress(seed,owner,day,zone,[original],'Different','old')).toHaveProperty('error');
  const saved={...original,progress:[{id:'new',date:day,note:'Same thing'},...original.progress]};
  expect(hasSameProgressNote(saved,day,' Same thing ')).toBe(true);
  expect(hasSameProgressNote(saved,day,'Same\nthing')).toBe(true);
  expect(hasSameProgressNote(saved,day,'same thing')).toBe(false);
  expect(applyChatCardProgress({...seed,original:saved},owner,day,zone,[saved],'Same thing','other')).toEqual({error:'This progress note is already saved for today.'});
  expect(applyChatCardProgress(seed,owner,day,zone,[saved],'Different','other')).toHaveProperty('error');
  expect(verifyChatCardProgressSeed({...seed,original:{...original,completed:true}},owner,day,zone,[{...original,completed:true}])).toBeNull();
 });
});


describe('explicit chat selected text file handoff',()=>{
 it('matches only an explicitly named project or exam and never interprets a path',()=>{
  expect(parseChatCardFile('Review a text file for exam Software testing')).toEqual({kind:'review',request:{cardKind:'exam',title:'Software testing',literalTitle:'Software testing'}});
  expect(parseChatCardFile('Review a Word document for project Worksheet')).toEqual({kind:'review',request:{cardKind:'project',title:'Worksheet',literalTitle:'Worksheet'}});
  expect(parseChatCardFile('Choose a docx file for project C:\\private')).toEqual({kind:'clarify'});
  expect(parseChatCardFile('Please choose a local text file for project “Portfolio”')).toEqual({kind:'review',request:{cardKind:'project',title:'Portfolio',literalTitle:'Portfolio'}});
  for(const value of ['Review a text file','Review a text file for exam','Review a text file for project D:\\private','Review a text file for exam /tmp/notes.txt','Review a text file for project "unclosed','Review a text file for project A\nB'])expect(parseChatCardFile(value),value).toEqual({kind:'clarify'});
  for(const value of ['Check my project files','Open my notes','Review my exam','Log progress for exam Portfolio: draft'])expect(parseChatCardFile(value)).toBeNull();
 });
 it('preserves duplicate choice and refuses stale, archived, closed, wrong owner/day or zone',()=>{
  const result=parseChatCardFile('Review a text file for exam Software testing');if(result?.kind!=='review')throw Error('parse');
  expect(chatCardDeadlineMatches([card,literal,same,project,{...card,id:'closed',completed:true}],result.request).map(c=>c.id)).toEqual(['a','c']);
  const seed={owner,day,zone,original:card,fileReview:true as const};
  expect(verifyChatCardFileSeed(seed,owner,day,zone,[card,same])).toEqual(card);
  expect(verifyChatCardFileSeed(seed,'other',day,zone,[card])).toBeNull();
  expect(verifyChatCardFileSeed(seed,owner,'2026-12-24',zone,[card])).toBeNull();
  expect(verifyChatCardFileSeed(seed,owner,day,'UTC',[card])).toBeNull();
  expect(verifyChatCardFileSeed(seed,owner,day,zone,[card,card])).toBeNull();
  expect(verifyChatCardFileSeed(seed,owner,day,zone,[{...card,nextStep:'Newer'}])).toBeNull();
  const archived={...card,archived:{day,zone}},closed={...card,completed:true};
  expect(verifyChatCardFileSeed({...seed,original:archived},owner,day,zone,[archived])).toBeNull();
  expect(verifyChatCardFileSeed({...seed,original:closed},owner,day,zone,[closed])).toBeNull();
 });
});

describe('private retrospective study capture',()=>{
 it('reads explicit date, exact card kind, whole minutes and literal note',()=>{
  expect(parseChatReportedStudy('I studied 35 minutes for exam: Networks yesterday — paper notes',day)).toEqual({kind:'review',request:{cardKind:'exam',title:'Networks',literalTitle:'Networks',progressNote:'paper notes',reportedStudy:{minutes:35,date:'2026-12-22'}}});
  expect(parseChatReportedStudy('Log study time: 1440 min for project "Design: Portfolio" on 2026-12-20 - Draft; notes: revised',day)).toMatchObject({request:{title:'Design: Portfolio',reportedStudy:{minutes:1440,date:'2026-12-20'},progressNote:'Draft; notes: revised'}});
  expect(parseChatReportedStudy('I revised for 1 minute for exam Networks today - Read',day)).toMatchObject({request:{reportedStudy:{minutes:1,date:day}}});
 });
 it('reserves unclear retrospective drafts without guessing or crossing time/intent boundaries',()=>{
  for(const msg of ['Log study time:', 'I studied 0 minutes for exam Networks yesterday - Read','I studied 1441 minutes for exam Networks today - Read','I studied 1.5 minutes for exam Networks today - Read','I studied 1 hour for exam Networks today - Read','I studied 20 minutes for exam Networks tomorrow - Read','I studied 20 minutes for exam Networks on 2026-02-30 - Read','I studied 20 minutes for exam Networks yesterday','I studied 20 minutes for exam Networks or Maths today - Read','I studied 20 minutes for exam Networks today - '+ 'a'.repeat(401)]){expect(isPrivateReportedStudyText(msg),msg).toBe(true);expect(parseChatReportedStudy(msg,day),msg).toEqual({kind:'clarify'});}
  for(const msg of ['Study Networks for 20 minutes tomorrow','How much did I study for Networks yesterday?','I studied well today','Log progress for exam Networks: read notes'])expect(parseChatReportedStudy(msg,day),msg).toBeNull();
 });
 it('pins the original card, owner and date and refuses plain-note conversion',()=>{
  const seed={owner,day,zone,original:card,progressNote:'Paper notes',reportedStudy:{minutes:35,date:'2026-12-22'}};
  expect(verifyChatCardProgressSeed(seed,owner,day,zone,[card])).toEqual(card);
  expect(applyChatCardProgress(seed,owner,day,zone,[card],'Paper notes','new')).toHaveProperty('error');
  expect(verifyChatCardProgressSeed(seed,'other',day,zone,[card])).toBeNull();
  expect(verifyChatCardProgressSeed(seed,owner,'2026-12-24',zone,[card])).toBeNull();
  expect(verifyChatCardProgressSeed(seed,owner,day,'UTC',[card])).toBeNull();
  expect(verifyChatCardProgressSeed(seed,owner,day,zone,[{...card,nextStep:'changed'}])).toBeNull();
  expect(verifyChatCardProgressSeed(seed,owner,day,zone,[card,card])).toBeNull();
  expect(verifyChatCardProgressSeed({...seed,reportedStudy:{minutes:0,date:day}},owner,day,zone,[card])).toBeNull();
  expect(verifyChatCardProgressSeed({...seed,reportedStudy:{minutes:35,date:'2026-12-24'}},owner,day,zone,[card])).toBeNull();
 });
});
