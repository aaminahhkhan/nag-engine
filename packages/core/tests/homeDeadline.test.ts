import {describe,it,expect} from 'vitest';
import {homeDeadlinePreview,sameHomeDeadline,homeCardDatePreview,sameHomeCardDate,type ProjectCard} from '../src';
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

describe('one Home saved card-date slot',()=>{
 it('keeps hard dates today first, then a chosen follow-up today before future or elapsed dates',()=>{
  const due=card('Exam today',day,{kind:'exam',checkInOn:day}),tomorrow=card('Exam tomorrow','2026-12-24',{kind:'exam'}),old=card('Past','2026-12-22'),chosen=card('Teaching follow-up','',{checkInOn:day});
  expect(homeCardDatePreview([due,tomorrow,old,chosen],day,true)).toEqual({...homeDeadlinePreview([due,tomorrow,old,chosen],day,true),source:'deadline',checkInToday:true,countKind:'cards',otherCount:3});
  expect(homeCardDatePreview([tomorrow,old,chosen],day,true)).toEqual({source:'check-in',id:chosen.id,title:chosen.title,kind:'project',checkInOn:day,nearbyDeadline:null,otherCount:2,countKind:'cards'});
  expect(homeCardDatePreview([tomorrow,old],day,true)).toEqual({...homeDeadlinePreview([tomorrow,old],day,true),source:'deadline',checkInToday:false,countKind:'dates'});
 });
 it('counts distinct cards, retains a separately authored nearby deadline, and respects exact only-today follow-ups',()=>{
  const a=card('A','2026-12-24',{checkInOn:day}),b=card('B','2026-12-25',{checkInOn:day,important:true}),c=card('Earlier','',{checkInOn:'2026-12-22'}),d=card('Later','',{checkInOn:'2026-12-24'});
  expect(homeCardDatePreview([a,b,c,d],day,true)).toMatchObject({source:'check-in',id:'B',checkInOn:day,nearbyDeadline:'2026-12-25',otherCount:1});
  expect(homeCardDatePreview([c,d],day,true)).toBeNull();
  expect(homeCardDatePreview([a,b],day,false)).toBeNull();
  expect(homeCardDatePreview([a,b],'invalid',true)).toBeNull();
 });
 it('excludes completed, archived, invalid and duplicate IDs; refuses changed date/source/selection identity',()=>{
  const a=card('A','',{checkInOn:day}),b=card('B','2026-12-24'),archive={day,zone:'UTC'} as ProjectCard['archived'];
  expect(homeCardDatePreview([card('Archived','',{archived:archive,checkInOn:day}),card('Done','',{completed:true,checkInOn:day}),card('Twice','',{checkInOn:day}),card('Twice',day),card('Invalid','',{checkInOn:'2026-02-30'})],day,true)).toBeNull();
  const original=homeCardDatePreview([a,b],day,true);
  expect(sameHomeCardDate(original,homeCardDatePreview([a,b],day,true))).toBe(true);
  expect(sameHomeCardDate(original,homeCardDatePreview([{...a,checkInOn:'2026-12-24'},b],day,true))).toBe(false);
  expect(sameHomeCardDate(original,homeCardDatePreview([{...a,dueDate:'2026-12-24'},b],day,true))).toBe(false);
  expect(sameHomeCardDate(original,homeCardDatePreview([{...a,title:'Changed'},b],day,true))).toBe(false);
  expect(sameHomeCardDate(homeCardDatePreview([b],day,true),homeCardDatePreview([{...b,dueDate:day,checkInOn:day}],day,true))).toBe(false);
 });
});
