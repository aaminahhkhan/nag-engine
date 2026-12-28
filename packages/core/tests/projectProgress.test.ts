import {describe,it,expect} from 'vitest';
import {applyProjectProgressChange,projectProgressRecords,type ProjectCard,type ProjectProgress} from '../src';
const today='2026-12-26',zone='Asia/Karachi';
const note:ProjectProgress={id:'p',date:today,note:'Read  the outline'};
const older:ProjectProgress={id:'old',date:'2026-12-25',note:'Older note'};
const focus:ProjectProgress={id:'f',date:today,note:'Focus session: 15 min.',focusLog:{minutes:15,finishedAtMs:Date.parse(today+'T10:00:00+05:00'),finishedZone:zone}};
const recall:ProjectProgress={id:'r',date:today,note:'Revision practice: 1 of 1 recalled.',revisionRound:{id:'r',day:today,timeZone:zone,answers:[{question:{id:'q',prompt:'Question',answer:'Hidden answer'},recalled:true}]}};
const card:ProjectCard={id:'c',kind:'project',title:'Study',dueDate:'2027-01-01',nextStep:'Read',progress:[note,focus,older,recall]};
const saved=(result:ReturnType<typeof applyProjectProgressChange>)=>{if('error'in result)throw Error(result.error);return result.card};
describe('reviewed personal progress history',()=>{
 it('shares normalized duplicate, date and exact id validation for manual notes',()=>{
  const add={kind:'add' as const,id:'new',day:today,recordedOn:today,note:'Another note'};
  expect(applyProjectProgressChange(card,{...add,note:'  Read the outline  '})).toHaveProperty('error');
  expect(applyProjectProgressChange(card,{...add,day:'2026-02-31'})).toHaveProperty('error');
  expect(applyProjectProgressChange(card,{...add,id:'f'})).toHaveProperty('error');
  const result=saved(applyProjectProgressChange(card,add));
  expect(result.progress).toEqual([{id:'new',date:today,note:'Another note'},...card.progress]);
  expect(saved(applyProjectProgressChange(result,add))).toBe(result);
  expect(applyProjectProgressChange(result,{...add,note:'Different'})).toHaveProperty('error');
 });
 it('records an explicitly chosen earlier day and keeps the actual entry date, never future or unverified dates',()=>{
  const add={kind:'add' as const,id:'backdated',day:'2026-12-24',recordedOn:today,note:'Read chapter yesterday'};
  const result=saved(applyProjectProgressChange(card,add));
  expect(result.progress[0]).toEqual({id:'backdated',date:'2026-12-24',recordedOn:today,note:'Read chapter yesterday'});
  expect(result.progress.slice(1)).toEqual(card.progress);
  expect(saved(applyProjectProgressChange(result,add))).toBe(result);
  expect(applyProjectProgressChange(result,{...add,recordedOn:'2026-12-27'})).toHaveProperty('error');
  expect(applyProjectProgressChange(card,{...add,day:'2026-12-27'})).toHaveProperty('error');
  expect(applyProjectProgressChange(card,{...add,recordedOn:'2026-02-31'})).toHaveProperty('error');
  expect(applyProjectProgressChange(result,{...add,id:'duplicate'})).toHaveProperty('error');
  const authored=result.progress[0];
  const corrected=saved(applyProjectProgressChange(result,{kind:'edit',original:authored,note:'Corrected account'}));
  expect(corrected.progress[0]).toEqual({...authored,note:'Corrected account'});
  expect(applyProjectProgressChange(result,{kind:'remove',original:{...authored,recordedOn:undefined}})).toHaveProperty('error');
 });
 it('edits and removes only exact plain notes, preserves date, other records and all fields',()=>{
  const updated=saved(applyProjectProgressChange(card,{kind:'edit',original:note,note:' Corrected '}));
  expect(updated).toEqual({...card,progress:[{...note,note:'Corrected'},focus,older,recall]});
  expect(applyProjectProgressChange(updated,{kind:'edit',original:note,note:'Stale'})).toHaveProperty('error');
  expect(applyProjectProgressChange(updated,{kind:'remove',original:note})).toHaveProperty('error');
  for(const original of [focus,recall]){expect(applyProjectProgressChange(card,{kind:'edit',original,note:'x'})).toHaveProperty('error');expect(applyProjectProgressChange(card,{kind:'remove',original})).toHaveProperty('error');}
  const removed=saved(applyProjectProgressChange(updated,{kind:'remove',original:updated.progress[0]}));
  expect(removed).toEqual({...card,progress:[focus,older,recall]});
  expect(applyProjectProgressChange(removed,{kind:'edit',original:note,note:'x'})).toHaveProperty('error');
 });
 it('sorts real records by saved day and filters by visible record, never hidden answers',()=>{
  expect(projectProgressRecords(card.progress,'all','').map(r=>r.id)).toEqual(['p','f','r','old']);
  expect(projectProgressRecords(card.progress,'note','outline')).toEqual([note]);
  expect(projectProgressRecords(card.progress,'focus','15')).toEqual([focus]);
  expect(projectProgressRecords(card.progress,'recall','hidden answer')).toEqual([]);
  expect(projectProgressRecords(card.progress,'all','2026-12-25')).toEqual([older]);
  expect(card.progress).toEqual([note,focus,older,recall]);
 });
});
