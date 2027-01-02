import {describe,it,expect} from 'vitest';
import {applyProjectArchiveChange,mergeActiveProjectCards,projectArchiveSummary,validProjectArchive,localProgressHistory,recoveryStudy,dailyReviewSnapshot,nextDatedProject,activeStudyBlocks,computeStudyReminderPlan,eligibleRecallCards,type ProjectCard} from '../src';
const day='2026-12-24',zone='Asia/Karachi',scope={day,zone};
const card:ProjectCard={id:'e',title:'Networks',kind:'exam',dueDate:'2026-12-29',nextStep:'Read chapter',progress:[{id:'n',date:day,note:'Read 2 pages'}],studyPlan:{targetMinutes:60,sessions:[
 {id:'old',day,topic:'Done',minutes:20,complete:true,completedOn:day,onAgenda:true,plannedTime:'08:00',reminderTime:'08:00'},
 {id:'future',day:'2026-12-25',topic:'Pending',minutes:30,complete:false,onAgenda:true,plannedTime:'10:00',reminderTime:'10:00'},
 {id:'unassigned',day,topic:'Open',minutes:10,complete:false,onAgenda:true}
]}};
const other:ProjectCard={id:'o',title:'Other',kind:'project',dueDate:'',nextStep:'',progress:[]};
describe('private project archive lifecycle',()=>{
 it('keeps all original records and does not mark or delete anything',()=>{
  const before=JSON.stringify(card),r=applyProjectArchiveChange([card,other],card,'archive',scope);
  if('error'in r)throw Error(r.error);
  expect(r.cards[0]).toEqual({...card,archived:scope});expect(r.cards[1]).toBe(other);expect(JSON.stringify(card)).toBe(before);
  expect(projectArchiveSummary(r.cards[0])).toMatchObject({studyDone:1,studyOpen:2,linkedOpen:2,clocks:1,alerts:1,notes:1});
  expect(nextDatedProject(r.cards,day)).toBeNull();
  const now=new Date(day+'T00:00:00+05:00');
  expect(activeStudyBlocks(r.cards,now,zone)).toEqual([]);
  expect(computeStudyReminderPlan(r.cards,'owner',now,{enabled:true,timeZone:zone}).items).toEqual([]);
  expect(eligibleRecallCards(r.cards)).toEqual([]);
  expect(recoveryStudy(r.cards,day)).toEqual({credited:20,missed:[]});
  expect(dailyReviewSnapshot([],r.cards,day,new Date(day+'T00:00Z')).counts).toMatchObject({studyDoneMinutes:20,studyPendingMinutes:0});
  expect(localProgressHistory(r.cards,[],[day])[0].studyMinutes).toBe(20);
 });
 it('restores exact history and pending dates, but never reinstates old clocks or phone alerts',()=>{
  const archived={...card,archived:scope};
  const r=applyProjectArchiveChange([archived,other],archived,'restore',scope);if('error'in r)throw Error(r.error);
  expect(r.cards[0]).toEqual({...card,studyPlan:{...card.studyPlan,sessions:[card.studyPlan!.sessions[0],{...card.studyPlan!.sessions[1],plannedTime:null,reminderTime:null},card.studyPlan!.sessions[2]]}});
  expect(r.cards[0].archived).toBeUndefined();expect(r.cards[0].completed).toBeUndefined();
  const finished={...archived,completed:true};const f=applyProjectArchiveChange([finished],finished,'restore',scope);if('error'in f)throw Error(f.error);
  expect(f.cards[0].completed).toBe(true);
 });
 it('refuses duplicate or changed identity, invalid timezone/date, repeated operation and active or paused focus',()=>{
  const archived={...card,archived:scope};const focused={...card,focusSession:{id:'f',minutes:15,remainingMs:900000,endAtMs:null}};
  for(const [cards,expected,action,calendar] of [
   [[card,card],card,'archive',scope],[[{...card,title:'Changed'}],card,'archive',scope],[[card],card,'restore',scope],
   [[archived],archived,'archive',scope],[[focused],focused,'archive',scope],[[card],card,'archive',{day:'2026-02-31',zone}],[[card],card,'archive',{day,zone:'Bogus/Zone'}]
  ] as const)expect(applyProjectArchiveChange(cards,expected,action,calendar)).toHaveProperty('error');
  expect(validProjectArchive({day,zone,other:true})).toBe(false);
 });
 it('normal active writes preserve archive bytes and reject resurrection or ID collisions',()=>{
  const archived={...card,archived:scope},next={...other,nextStep:'New'},fresh={...other,id:'new'};
  expect(mergeActiveProjectCards([archived,other],[next,fresh])).toEqual([archived,next,fresh]);
  expect(mergeActiveProjectCards([archived,other],[])).toEqual([archived]);
  expect(()=>mergeActiveProjectCards([archived,other],[card])).toThrow();
  expect(()=>mergeActiveProjectCards([archived,other],[archived])).toThrow();
  expect(()=>mergeActiveProjectCards([archived,other],[other,other])).toThrow();
 });
});
