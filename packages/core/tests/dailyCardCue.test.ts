import {describe,it,expect} from 'vitest';
import {dailyCardCue,decodeDailyCardCueDismissal,canShowDailyCardCue,accountKeysForDeletion,archiveDeviceKeys,type ProjectCard} from '../src';
const day='2026-12-23',zone='Asia/Karachi',a='00000000-0000-4000-8000-000000000071',b='00000000-0000-4000-8000-000000000072';
const project:ProjectCard={id:'p',title:'Portfolio',kind:'project',dueDate:'2026-12-24',nextStep:'Draft outline',progress:[]};
const exam:ProjectCard={...project,id:'e',kind:'exam',title:'Networks',dueDate:'2026-12-25'};
describe('one truthful card check-in cue, separate from task nags',()=>{
 it('keeps the established upcoming exam behavior but falls back to real project and recent date cues',()=>{
  expect(dailyCardCue([project,exam],day)).toEqual({type:'upcoming-exam',cue:{id:'e',title:'Networks',day:'2026-12-25',days:2,beforeExam:0}});
  expect(dailyCardCue([project],day)).toEqual({type:'card-date',id:'p',title:'Portfolio',kind:'project',day:'2026-12-24',days:1,nextStep:'Draft outline'});
  expect(dailyCardCue([{...exam,dueDate:day},project],day)).toMatchObject({type:'card-date',id:'e',days:0});
  expect(dailyCardCue([{...project,dueDate:'2026-12-22'}],day)).toMatchObject({type:'card-date',days:-1});
  expect(dailyCardCue([{...project,dueDate:'2026-12-16',nextStep:''}],day)).toMatchObject({type:'card-date',days:-7,nextStep:null});
 });
 it('suppresses unknown, old, closed, archived, completed and duplicate-id cards, ranks only calendar facts',()=>{
  for(const card of [{...project,dueDate:'2026-12-15'},{...project,dueDate:'2026-12-27'},{...project,dueDate:'2026-02-30'},{...project,dueDate:''},{...project,completed:true},{...project,archived:{day,zone}}])expect(dailyCardCue([card],day)).toBeNull();
  expect(dailyCardCue([project,project],day)).toBeNull();
  expect(dailyCardCue([project], 'invalid')).toBeNull();
  expect(dailyCardCue([{...project,id:'past',dueDate:'2026-12-22'},project],day)).toMatchObject({id:'p',days:1});
  expect(dailyCardCue([{...project,id:'past',dueDate:'2026-12-19'},{...project,id:'recent',dueDate:'2026-12-22'}],day)).toMatchObject({id:'recent',days:-1});
 });
 it('uses the user-selected follow-up without turning it into a deadline or repeating it',()=>{
  const ongoing={...project,dueDate:'',checkInOn:day};
  expect(dailyCardCue([ongoing,exam],day)).toEqual({type:'card-check-in',id:'p',title:'Portfolio',kind:'project',day,days:0,nextStep:'Draft outline',otherCheckIns:[]});
  for(const wrong of [{...ongoing,checkInOn:'2026-12-24'},{...ongoing,checkInOn:'2026-12-22'},{...ongoing,checkInOn:''},{...ongoing,checkInOn:'2026-02-30'},{...ongoing,completed:true},{...ongoing,archived:{day,zone}}])expect(dailyCardCue([wrong],day)).toBeNull();
  expect(dailyCardCue([ongoing,ongoing],day)).toBeNull();
  expect(dailyCardCue([ongoing,{...exam,checkInOn:day,important:true}],day)).toMatchObject({type:'card-check-in',id:'e',otherCheckIns:[{id:'p',title:'Portfolio',day}]});
  expect(dailyCardCue([ongoing], '2026-12-24')).toBeNull();
 });
 it('only an exact date and valid zone can persist Not today; never reopen early or erase damaged bytes',()=>{
  const raw=JSON.stringify({day,zone});
  expect(decodeDailyCardCueDismissal(null)).toEqual({status:'empty'});
  expect(decodeDailyCardCueDismissal(raw)).toEqual({status:'saved',value:{day,zone}});
  expect(canShowDailyCardCue(raw,day,zone)).toBe(false);
  expect(canShowDailyCardCue(raw,day,'UTC')).toBe(false);
  expect(canShowDailyCardCue(raw,'2026-12-22',zone)).toBe(false);
  expect(canShowDailyCardCue(raw,'2026-12-24',zone)).toBe(true);
  expect(canShowDailyCardCue(null,day,zone)).toBe(true);
  for(const damaged of ['bad JSON','[]',JSON.stringify({day,zone:'invalid'}),JSON.stringify({day,zone,title:'private'})]){
   expect(decodeDailyCardCueDismissal(damaged)).toEqual({status:'unreadable'});
   expect(canShowDailyCardCue(damaged,day,zone)).toBe(false);
  }
 });
 it('includes only the owning date-only preference in account deletion and selected export',()=>{
  const key=(owner:string)=>'@lifequest/daily-card-cue-dismissal/v1/'+owner;
  expect(accountKeysForDeletion(a,[key(a),key(b)])).toEqual([key(a)]);
  expect(archiveDeviceKeys(a,'device-plans',[key(a),key(b)])).toEqual([key(a)]);
 });
});
