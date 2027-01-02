import {describe,expect,it} from 'vitest';
import {agendaTimeline,cardOnlyStudySource,currentCardOnlyStudyEntry,filterAgendaTimeline,weeklyOverview,type ProjectCard} from '../src';

const today='2026-12-23',tomorrow='2026-12-24',zone='Asia/Karachi';
const card:ProjectCard={id:'exam',kind:'exam',title:'Example exam',dueDate:'2027-01-03',nextStep:'',progress:[],studyPlan:{targetMinutes:40,sessions:[
 {id:'private',day:today,topic:'Arrays',minutes:20,onAgenda:false,complete:false,plannedTime:'18:00'},
 {id:'linked',day:today,topic:'Graphs',minutes:25,onAgenda:true,complete:false},
 {id:'checked',day:tomorrow,topic:'Trees',minutes:15,onAgenda:false,complete:true,completedOn:tomorrow},
 {id:'past',day:'2026-12-22',topic:'Past',minutes:10,onAgenda:false,complete:false},
]}};
describe('Optional card-only Timeline projection',()=>{
 it('retains exact linked-only normal view and optional dated records with no mutation',()=>{
  const before=JSON.stringify(card),normal=agendaTimeline([], [card], [],today,zone);
  expect(normal.filter(row=>row.source==='study').map(row=>row.title)).toEqual(['Graphs']);
  const rows=agendaTimeline([], [card], [],today,zone,[],[],true);
  const {visible,counts}=filterAgendaTimeline(rows,'study');
  expect(counts.study).toBe(3);
  expect(visible.map(row=>[row.title,row.day,row.time,row.status,!!row.cardOnlyStudy])).toEqual([
    ['Arrays',today,'18:00','pending',true],['Graphs',today,null,'pending',false],['Trees',tomorrow,null,'done',true]]);
  expect(visible[0].studyRef).toEqual({cardId:'exam',sessionId:'private'});
  expect(rows.filter(row=>!row.cardOnlyStudy)).toEqual(normal);
  expect(JSON.stringify(card)).toBe(before);
 });
 it('weekly reads use the original link, not a fabricated copied card or duplicate row',()=>{
  const week=weeklyOverview([], [card],[],today,zone);
  expect(week[0].entries.filter(row=>row.source==='study').map(row=>[row.title,row.linkedToAgenda])).toEqual([['Arrays',false],['Graphs',true]]);
  expect(week[0].studyMinutes).toBe(45);expect(week[1].studyMinutes).toBe(0);
 });
 it('rejects stale linked/deleted/moved/archived/completed or ambiguous exact references',()=>{
  const ref={cardId:'exam',sessionId:'private'};
  expect(cardOnlyStudySource([card],ref,today)?.session.topic).toBe('Arrays');
  const entry=agendaTimeline([], [card],[],today,zone,[],[],true).find(row=>row.cardOnlyStudy&&row.day===today)!;
  expect(currentCardOnlyStudyEntry([card],entry,today,zone)).toBe(true);
  for(const changed of [{...entry,title:'Other'},{...entry,duration:21},{...entry,status:'done' as const},{...entry,time:'19:00'}])expect(currentCardOnlyStudyEntry([card],changed,today,zone)).toBe(false);
  expect(cardOnlyStudySource([card],{...ref,sessionId:'linked'},today)).toBeNull();
  expect(cardOnlyStudySource([card],ref,tomorrow)).toBeNull();
  expect(cardOnlyStudySource([card],ref,'2026-02-30')).toBeNull();
  for(const cards of [[],[card,card],[{...card,completed:true}],[{...card,archived:{day:today,zone}}],
    [{...card,studyPlan:{...card.studyPlan!,sessions:[...card.studyPlan!.sessions,card.studyPlan!.sessions[0]]}}]]){
    expect(cardOnlyStudySource(cards,ref,today)).toBeNull();
    expect(agendaTimeline([],cards,[],today,zone,[],[],true).some(row=>row.cardOnlyStudy&&row.studyRef?.sessionId==='private')).toBe(false);
  }
 });
});
