import {describe,it,expect} from 'vitest';
import {homeSchedulePreview,type NamedStudyBlock} from '../src';
const now=new Date('2026-12-23T11:00:00Z'),zone='Asia/Karachi';
const block=(id:string,start:string,end:string,domain?:NamedStudyBlock['domain'],title='Private label'):NamedStudyBlock=>({id,title,domain,starts_at:'2026-12-23T'+start+'Z',ends_at:'2026-12-23T'+end+'Z'});
describe('Home saved non-task schedule',()=>{
 it('protects an active study, selects earliest upcoming today in profile zone and never claims free time',()=>{
  const study=block('study','10:50:00','11:20:00',undefined,'Networks exam');
  const rest=block('rest','11:30:00','12:00:00','rest');
  expect(homeSchedulePreview([study],[rest],now,zone,true)).toEqual({kind:'active',label:'Study',title:'Networks exam',clock:'15:50 – 16:20',overlaps:0});
  expect(homeSchedulePreview([study],[rest],new Date('2026-12-23T11:21:00Z'),zone,true)).toEqual({kind:'upcoming',label:'Rest',clock:'16:30 – 17:00',overlaps:0});
  expect(homeSchedulePreview([], [block('tomorrow','20:00:00','21:00:00','personal')],now,zone,true)).toEqual({kind:'empty'});
 });
 it('masks private/reminder titles, ignores private upcoming reminders, and identifies real overlapping public windows',()=>{
  const privatePoint=block('med','10:59:00','11:01:00','medication','Private medication name');
  const rest=block('rest','10:50:00','11:30:00','rest','Very private rest title');
  const study=block('study','10:55:00','11:20:00',undefined,'Networks');
  expect(homeSchedulePreview([], [privatePoint],now,zone,true)).toEqual({kind:'active',label:'Private time',overlaps:0});
  expect(homeSchedulePreview([], [block('med','11:01:00','11:02:00','medication')],now,zone,true)).toEqual({kind:'empty'});
  expect(homeSchedulePreview([study],[privatePoint,rest],now,zone,true)).toEqual({kind:'active',label:'Rest',clock:'15:50 – 16:30',overlaps:1});
 });
 it('preserves an overnight window and fails closed for unresolved sources, clocks or dates',()=>{
  const overnight={id:'rest',title:'Private sleep',domain:'rest' as const,starts_at:'2026-12-22T18:30:00Z',ends_at:'2026-12-22T21:00:00Z'};
  expect(homeSchedulePreview([], [overnight],new Date('2026-12-22T20:00:00Z'),zone,true)).toEqual({kind:'active',label:'Rest',clock:'From yesterday – 02:00',overlaps:0});
  expect(homeSchedulePreview([],[],now,zone,false)).toEqual({kind:'unverified'});
  expect(homeSchedulePreview([],[],now,'Not/AZone',true)).toEqual({kind:'unverified'});
  expect(homeSchedulePreview([], [{...overnight,ends_at:'bad'}],now,zone,true)).toEqual({kind:'unverified'});
 });
});
