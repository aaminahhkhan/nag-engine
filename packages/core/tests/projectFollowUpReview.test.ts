import {describe,it,expect} from 'vitest';
import {projectFollowUpReview,type ProjectCard} from '../src';
const card=(id:string,day:string,extra:Partial<ProjectCard>={}):ProjectCard=>({id,title:id,kind:'project',dueDate:'',nextStep:'',checkInOn:day,progress:[],...extra});
describe('explicit X check-in review',()=>{
 it('separates today, earlier (recent first) and upcoming by date not project deadline or inferred progress',()=>{
  const rows=[card('future','2026-12-30'),card('past old','2026-11-23'),card('today','2026-12-23'),card('past new','2026-12-22'),card('tomorrow','2026-12-24'),card('today important','2026-12-23',{important:true,dueDate:'2027-01-29'})];
  const before=JSON.stringify(rows);
  expect(projectFollowUpReview(rows,'2026-12-23')?.map(r=>[r.group,r.card.id])).toEqual([['today','today important'],['today','today'],['earlier','past new'],['earlier','past old'],['upcoming','tomorrow'],['upcoming','future']]);
  expect(JSON.stringify(rows)).toBe(before);
 });
 it('refuses calendar unknown, does not fabricate empty results',()=>{expect(projectFollowUpReview([],null)).toBeNull();expect(projectFollowUpReview([],'2026-02-31')).toBeNull();expect(projectFollowUpReview([],'2026-12-23')).toEqual([]);});
 it('excludes duplicate IDs, completed, archived, blank and impossible dates, but distinguishes identical titles',()=>{
  const rows=[card('a','2026-12-23',{title:'Same'}),card('b','2026-12-24',{title:'Same'}),card('dup','2026-12-23'),card('dup','2026-12-24'),card('done','2026-12-23',{completed:true}),card('archive','2026-12-23',{archived:{day:'2026-12-22',zone:'UTC'}}),card('none',''),card('invalid','2026-02-31')];
  expect(projectFollowUpReview(rows,'2026-12-23')?.map(r=>r.card.id)).toEqual(['a','b']);
 });
});
