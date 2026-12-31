import {describe,it,expect} from 'vitest';
import {historicalStudyDay,type ProjectCard} from '../src';
const day='2026-12-23',next='2026-12-24',today='2026-12-25';
const card:ProjectCard={id:'a',kind:'exam',title:'Networks',dueDate:'2027-01-30',nextStep:'',progress:[],studyPlan:{targetMinutes:100,sessions:[
 {id:'on',day,topic:'Same day',minutes:25,complete:true,completedOn:day,onAgenda:true},
 {id:'late',day,topic:'Late check',minutes:20,complete:true,completedOn:next,onAgenda:true},
 {id:'unchecked',day,topic:'Private work',minutes:15,complete:false,onAgenda:false},
 {id:'earlier',day:'2026-12-22',topic:'Earlier plan',minutes:10,complete:true,completedOn:day},
 {id:'other',day:next,topic:'Other date',minutes:30,complete:false},
]}};
describe('exact retained historical study date',()=>{
 it('distinguishes planned date, late check, earlier plan credited today and retained unchecked source without double counting',()=>{
  const before=JSON.stringify(card),r=historicalStudyDay([card],day,today)!;
  expect(r).toMatchObject({day,creditedMinutes:35,checkedCount:2,plannedCount:3,uncheckedPlannedCount:1});
  expect(r.rows.map(x=>x.sessionId).sort()).toEqual(['earlier','late','on','unchecked']);
  expect(r.rows.find(x=>x.sessionId==='late')).toMatchObject({plannedDay:day,completionDay:next,checked:true,linkedToAgenda:true});
  expect(r.rows.find(x=>x.sessionId==='unchecked')).toMatchObject({completionDay:null,linkedToAgenda:false,checked:false});
  expect(historicalStudyDay([card],next,today)).toMatchObject({creditedMinutes:20,checkedCount:1,plannedCount:1,uncheckedPlannedCount:1});
  expect(JSON.stringify(card)).toBe(before);
 });
 it('keeps archive and legacy fallback truthful and avoids false empty result for malformed records',()=>{
  const archived={...card,archived:{day:today,zone:'UTC'},studyPlan:{targetMinutes:20,sessions:[{id:'legacy',day,topic:'Legacy',minutes:20,complete:true}]}};
  expect(historicalStudyDay([archived],day,today)).toMatchObject({creditedMinutes:20,rows:[{cardState:'archived',legacyCompletionDate:true,completionDay:day,linkedToAgenda:false}]});
  expect(historicalStudyDay([card,card],day,today)).toBeNull();
  expect(historicalStudyDay([{...card,studyPlan:{targetMinutes:1,sessions:[{id:'bad',day,minutes:0,topic:'Bad',complete:false}]}}],day,today)).toBeNull();
  expect(historicalStudyDay([card],today,today)).toBeNull();
  expect(historicalStudyDay([card],'2026-11-24',today)).toBeNull();
  expect(historicalStudyDay([],day,today)).toEqual({day,rows:[],creditedMinutes:0,checkedCount:0,plannedCount:0,uncheckedPlannedCount:0});
 });
});
