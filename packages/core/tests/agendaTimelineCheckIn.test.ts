import {describe,it,expect} from 'vitest';
import {agendaTimeline,weeklyOverview,dayWorkload,outstandingDaySections,savedProjectCheckIns,filterAgendaTimeline,type ProjectCard} from '../src';
const today='2026-12-23',zone='Asia/Karachi',day='2026-12-24';
const base:ProjectCard={id:'one',title:'Open-ended work',kind:'project',dueDate:'',nextStep:'Outline',progress:[],checkInOn:day};
describe('chosen follow-up on Agenda without treating it as work',()=>{
 it('projects only exact active card dates, distinct IDs, no clock, duration or completion',()=>{
  const two={...base,id:'two'},far={...base,id:'far',checkInOn:'2027-01-08'};
  const cards=[base,two,far,{...base,id:'done',completed:true},{...base,id:'archive',archived:{day:today,zone}},{...base,id:'past',checkInOn:'2026-12-22'},{...base,id:'bad',checkInOn:'2026-02-30'},{...base,id:'dup'},{...base,id:'dup',title:'Collision'}];
  const before=JSON.stringify(cards);
  expect(savedProjectCheckIns(cards,day).map(c=>c.id)).toEqual(['one','two']);
  const entries=agendaTimeline([],cards,[],today,zone);
  expect(entries.map(r=>[r.cardId,r.source,r.status,r.time,r.duration])).toEqual([['one','check-in','info',null,undefined],['two','check-in','info',null,undefined],['far','check-in','info',null,undefined]]);
  expect(entries[0].detail).toContain('card 1');expect(entries[1].detail).toContain('card 2');
  expect(filterAgendaTimeline(entries,'check-in').counts['check-in']).toBe(3);
  expect(JSON.stringify(cards)).toBe(before);
 });
 it('keeps follow-ups completely outside workload, open tasks and deadline estimates',()=>{
  const days=weeklyOverview([],[base],[],today,zone),tomorrow=days[1];
  expect(tomorrow).toMatchObject({day,openTasks:0,studyBlocks:0,studyMinutes:0,deadlines:0,protectedWindows:0,checkIns:1});
  expect(dayWorkload(tomorrow)).toEqual({day,taskMinutes:0,studyMinutes:0,openCount:0,unknownCount:0});
  expect(outstandingDaySections(tomorrow)).toMatchObject({work:[],schedule:[],recorded:[],checkIns:[{source:'check-in',status:'info'}],taskCount:0,studyCount:0,deadlineCount:0});
 });
});
