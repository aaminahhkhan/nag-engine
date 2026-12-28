import {describe,it,expect} from 'vitest';
import {homeDeadlinePreview,sameHomeDeadline,type ProjectCard} from '../src';
const day='2026-12-23';
const card=(id:string,dueDate:string,extra:Partial<ProjectCard>={}):ProjectCard=>({id,title:id,kind:'project',dueDate,nextStep:'',progress:[],...extra});
describe('Home nearby saved dates',()=>{
 it('prioritizes a date today over important future work, then nearest upcoming, then a date passed',()=>{
   const cards=[card('Previous','2026-12-22'),card('Important exam','2026-12-25',{kind:'exam',important:true}),card('Report today',day),card('Exam tomorrow','2026-12-24',{kind:'exam'})];
   expect(homeDeadlinePreview(cards,day,true)).toEqual({id:'Report today',title:'Report today',kind:'project',dueDate:day,days:0,otherCount:3});
   expect(homeDeadlinePreview(cards.filter(c=>c.id!=='Report today'),day,true)).toMatchObject({id:'Exam tomorrow',days:1,otherCount:2});
   expect(homeDeadlinePreview([cards[0]],day,true)).toMatchObject({id:'Previous',days:-1,otherCount:0});
 });
 it('ignores too-far dates, completed, archived, undated, invalid and duplicate identities',()=>{
   const archive={day,zone:'UTC'} as ProjectCard['archived'];
   expect(homeDeadlinePreview([card('Far','2027-01-01'),card('Ancient','2026-12-01'),card('No date',''),card('Invalid','2026-02-30'),card('Done',day,{completed:true}),card('Archived',day,{archived:archive}),card('Duplicate',day),card('Duplicate','2026-12-24')],day,true)).toBeNull();
   expect(homeDeadlinePreview([card('Upcoming','2026-12-30')],day,true)?.days).toBe(7);
   expect(homeDeadlinePreview([card('Upcoming','2026-12-30')],day,false)).toBeNull();
   expect(homeDeadlinePreview([card('Upcoming','2026-12-30')],'invalid',true)).toBeNull();
 });
 it('uses explicit importance only within the same date and guards changed visible identity',()=>{
   const rows=[card('A',day),card('B',day,{important:true})];const first=homeDeadlinePreview(rows,day,true);
   expect(first?.id).toBe('B');expect(sameHomeDeadline(first,homeDeadlinePreview(rows,day,true))).toBe(true);
   expect(sameHomeDeadline(first,homeDeadlinePreview([rows[0],{...rows[1],title:'Renamed'}],day,true))).toBe(false);
   expect(sameHomeDeadline(first,homeDeadlinePreview(rows,'2026-12-24',true))).toBe(false);
   expect(sameHomeDeadline(first,null)).toBe(false);
 });
});
