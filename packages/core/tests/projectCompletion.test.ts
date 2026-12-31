import {describe,it,expect} from 'vitest';
import {applyProjectCompletionReview,chatCardCompletionMatches,cardStatusTaskCollision,parseChatCardCompletion,parseChatTaskStatus,isPrivateCardCompletionText,projectCompletionSummary,projectCompletionBlocker,verifyChatCardCompletionSeed,activeStudyBlocks,computeStudyReminderPlan,nextDatedProject,type ProjectCard,type ChatCardCompletionSeed,type HomeTaskItem} from '../src';
const owner='fictional-owner',day='2026-12-23',zone='Asia/Karachi';
const exam:ProjectCard={id:'e',kind:'exam',title:'Networks',dueDate:'2027-01-30',nextStep:'Read chapter',checkInOn:'2026-12-24',progress:[{id:'n',date:day,note:'Read privately'}],studyPlan:{targetMinutes:60,sessions:[
 {id:'checked',day,minutes:25,topic:'Checked work',complete:true,completedOn:day,onAgenda:true,plannedTime:'08:00',reminderTime:'08:00'},
 {id:'pending',day:'2026-12-24',minutes:20,topic:'Own reading',complete:false,onAgenda:false,plannedTime:'10:00',reminderTime:'10:00'}
]}};
const project:ProjectCard={id:'p',kind:'project',title:'Networks',dueDate:'2027-01-30',nextStep:'Review evidence',progress:[]};
const seed=(original=exam,completionAction:'complete'|'reopen'='complete'):ChatCardCompletionSeed=>({owner,day,zone,original,completionAction});
describe('Reviewed whole-card status',()=>{
 it('matches explicit natural language, typed status, kind and quoted literal names; not task actions',()=>{
  expect(parseChatCardCompletion('I finished project Networks')).toEqual({kind:'review',request:{title:'Networks',cardKind:'project',action:'complete'}});
  expect(parseChatCardCompletion('Mark exam: Networks complete')).toEqual({kind:'review',request:{title:'Networks',cardKind:'exam',action:'complete'}});
  expect(parseChatCardCompletion('I finished my Networks exam')).toMatchObject({request:{title:'Networks',cardKind:'exam',action:'complete'}});
  expect(parseChatCardCompletion('Mark my Networks project done')).toMatchObject({request:{title:'Networks',cardKind:'project',action:'complete'}});
  expect(parseChatCardCompletion('Mark Networks project as done')).toMatchObject({request:{title:'Networks',cardKind:'project',action:'complete'}});
  expect(parseChatCardCompletion('Please reopen card "Networks: Lab"')).toEqual({kind:'review',request:{title:'Networks: Lab',cardKind:'all',action:'reopen'}});
  expect(parseChatTaskStatus('Mark Future exam done')).toMatchObject({title:'Future exam'});
  for(const msg of ['Mark Future exam done','Mark Report project done','Mark task Networks complete','I finished reading','Mark learning step: Lists','Mark study session: Recall','Open card Networks','Mark task Networks exam complete','yes'])expect(parseChatCardCompletion(msg)).toBeNull();
  for(const msg of ['I finished project','Reopen project Networks; exam Databases','Mark exam Networks','Mark exam Networks or Databases complete','Complete project all','Reopen exam "Networks']){expect(isPrivateCardCompletionText(msg)).toBe(true);expect(parseChatCardCompletion(msg),msg).toEqual({kind:'clarify'});}
 });
 it('requires explicit domain when a named card command also exactly matches today’s task',()=>{
  const task:HomeTaskItem={id:'task',task_id:'task',title:'project Networks',effort:2,important:false,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0};
  expect(cardStatusTaskCollision('Mark project Networks done',[task],day)).toBe(true);
  expect(cardStatusTaskCollision('I finished project Networks',[task],day)).toBe(true);
  expect(cardStatusTaskCollision('Mark project: Networks complete',[task],day)).toBe(false);
  expect(cardStatusTaskCollision('Mark task project Networks done',[task],day)).toBe(false);
  expect(cardStatusTaskCollision('Mark project Networks done',[{...task,occurrence_date:'2026-12-24'}],day)).toBe(false);
  expect(cardStatusTaskCollision('Mark exam Networks complete',[task],day)).toBe(false);
 });
 it('requires exact names, explicit kind if supplied, and choice across all states',()=>{
  const same={...exam,id:'same',completed:true};
  expect(chatCardCompletionMatches([exam,project,same],{title:'Networks',cardKind:'all',action:'complete'})).toEqual([exam,project,same]);
  expect(chatCardCompletionMatches([exam,project,same],{title:' networks ',cardKind:'exam',action:'reopen'})).toEqual([exam,same]);
  expect(chatCardCompletionMatches([exam,project],{title:'Network',cardKind:'all',action:'complete'})).toEqual([]);
  expect(chatCardCompletionMatches([exam,exam],{title:'Networks',cardKind:'all',action:'complete'})).toBeNull();
  expect(chatCardCompletionMatches([{...exam,archived:{day,zone}}],{title:'Networks',cardKind:'all',action:'complete'})).toEqual([]);
 });
 it('retains exact underlying history and turns off active planning and alarms; reopen explicitly clears old pending clocks',()=>{
  const before=JSON.stringify(exam),other=project;
  const done=applyProjectCompletionReview(seed(),owner,day,zone,[exam,other]);if('error'in done)throw Error(done.error);
  expect(done.cards[0]).toEqual({...exam,completed:true});expect(done.cards[1]).toBe(other);expect(JSON.stringify(exam)).toBe(before);
  expect(projectCompletionSummary(done.cards[0])).toMatchObject({studyChecked:1,studyPending:1,linkedPending:0,pendingClocks:1,notes:1});
  const now=new Date(day+'T12:00:00+05:00');
  expect(activeStudyBlocks([done.cards[0]],now,zone)).toEqual([]);
  expect(computeStudyReminderPlan([done.cards[0]],owner,now,{enabled:true,timeZone:zone}).items).toEqual([]);
  expect(nextDatedProject([done.cards[0]],day)).toBeNull();
  const open=applyProjectCompletionReview(seed(done.cards[0],'reopen'),owner,day,zone,done.cards);if('error'in open)throw Error(open.error);
  expect(open.cards[0]).toEqual({...exam,completed:false,studyPlan:{...exam.studyPlan,sessions:[exam.studyPlan!.sessions[0],{...exam.studyPlan!.sessions[1],plannedTime:null,reminderTime:null}]}});
  expect(computeStudyReminderPlan([open.cards[0]],owner,now,{enabled:true,timeZone:zone}).items).toEqual([]);
  expect(open.cards[1]).toBe(other);
 });
 it('keeps original focus, learning and linked-study blockers without applying any mutation',()=>{
  const variants:[ProjectCard,string][]=[
   [{...exam,focusSession:{id:'f',minutes:15,remainingMs:900000,endAtMs:null}},'Log or discard the focus session before closing this card.'],
   [{...project,learningPath:[{id:'step',kind:'practice' as const,title:'Practice',minutes:25,prerequisites:[]}]},'Finish or remove the remaining learning steps before closing this card.'],
   [{...exam,studyPlan:{...exam.studyPlan!,sessions:exam.studyPlan!.sessions.map(s=>s.complete?s:{...s,onAgenda:true})}},'Finish or remove the linked study sessions before closing this card.']
  ];
  for(const [candidate,message] of variants){expect(projectCompletionBlocker(candidate,'complete')).toBe(message);expect(applyProjectCompletionReview(seed(candidate),owner,day,zone,[candidate])).toEqual({error:message});}
 });
 it('rejects state repetition, changed card, foreign owner/zone/day, duplicate and archived records',()=>{
  const changed={...exam,nextStep:'Updated'},done={...exam,completed:true},archived={...exam,archived:{day,zone}};
  expect(projectCompletionBlocker(done,'complete')).toBe('That card already has the requested status. Nothing changed.');
  expect(projectCompletionBlocker(exam,'reopen')).toBe('That card already has the requested status. Nothing changed.');
  for(const [o,d,z,cards] of [['other',day,zone,[exam]],[owner,'2026-12-24',zone,[exam]],[owner,day,'UTC',[exam]],[owner,day,zone,[changed]],[owner,day,zone,[exam,exam]],[owner,day,zone,[archived]]] as const)
    expect(verifyChatCardCompletionSeed(seed(),o,d,z,cards)).toBeNull();
  expect(verifyChatCardCompletionSeed(seed(archived),owner,day,zone,[archived])).toBeNull();
  expect(applyProjectCompletionReview(seed(done),owner,day,zone,[done])).toHaveProperty('error');
 });
});
