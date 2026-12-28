import {describe,it,expect} from 'vitest';
import {emptyUpcomingCatalog,upcomingScheduledCatalog,upcomingRoutineCatalog,UPCOMING_CATALOG_PAGE,type EditableTask,type HomeTaskItem} from '../src';
const routine=(id:string,title:string,days:number[]|null,start:string|null=null):EditableTask=>({task_id:id,title,kind:'routine',effort:2,important:false,routineDays:days,routineStartDate:start});
const occurrence=(id:string,title:string,day:string,at:string|null=null):HomeTaskItem=>({...routine(id,title,null),kind:'one_off',id,occurrence_date:day,scheduled_at:at,status:'pending',xp_awarded:0,coins_awarded:0});
describe('upcoming catalog',()=>{
 it('filters exact saved occurrence dates and searches normalized terms, preserving chronological and stable clock order',()=>{
  const tasks=[occurrence('c','Exam outline','2026-12-25'),occurrence('b','Project report','2026-12-24'),occurrence('a','Project review','2026-12-24','2026-12-24T10:00:00Z')];
  const opts=emptyUpcomingCatalog(),original=JSON.stringify(tasks);
  expect(upcomingScheduledCatalog(tasks,opts).rows.map(x=>x.id)).toEqual(['a','b','c']);
  const match=upcomingScheduledCatalog(tasks,{...opts,day:'2026-12-24',query:'  PROJECT   review '});
  expect(match.rows.map(x=>x.id)).toEqual(['a']);expect(match.days).toEqual([{id:'2026-12-24',count:2},{id:'2026-12-25',count:1}]);
  expect(upcomingScheduledCatalog(tasks,{...opts,day:'2026-12-26'}).matched).toBe(0);expect(JSON.stringify(tasks)).toBe(original);
 });
 it('counts saved repeat definitions not invented occurrences, includes future starts and avoids guessing missing days',()=>{
  const rows=[routine('a','Python',[1,1,5],'2027-01-01'),routine('b','Study networks',[2,4]),routine('c','Unknown',null),routine('d','Bad',[1,9])],opts=emptyUpcomingCatalog();
  const catalog=upcomingRoutineCatalog(rows,opts);expect(catalog.rows).toEqual(rows);expect(catalog.days.map(x=>x.count)).toEqual([1,1,0,1,1,0,0]);
  expect(upcomingRoutineCatalog(rows,{...opts,day:'1'}).rows.map(x=>x.task_id)).toEqual(['a']);
  expect(upcomingRoutineCatalog(rows,{...opts,day:'1',query:'networks'}).matched).toBe(0);
  expect(upcomingRoutineCatalog(rows,{...opts,query:'NETWORKS study'}).rows.map(x=>x.task_id)).toEqual(['b']);
  expect(upcomingRoutineCatalog(rows,{...opts,day:'bogus'}).matched).toBe(0);
 });
 it('progressively shows actual matching rows without dropping count or changing source',()=>{
  const tasks=Array.from({length:31},(_,i)=>occurrence('id-'+i,'Report '+i,'2026-12-25'));
  const opts=emptyUpcomingCatalog(),first=upcomingScheduledCatalog(tasks,opts);
  expect(first.rows).toHaveLength(UPCOMING_CATALOG_PAGE);expect(first.matched).toBe(31);expect(first.hasMore).toBe(true);
  const all=upcomingScheduledCatalog(tasks,{...opts,limit:36});expect(all.rows).toHaveLength(31);expect(all.hasMore).toBe(false);expect(tasks).toHaveLength(31);
 });
});
