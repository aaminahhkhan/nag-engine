import {describe,it,expect} from 'vitest';
import {parseChatCardCheckIn,chatCardCheckInMatches,verifyChatCardReviewSeed,type ProjectCard} from '../src';
const today='2026-12-23',zone='Asia/Karachi',owner='owner';
const p:ProjectCard={id:'p',kind:'project',title:'Portfolio update',dueDate:'',nextStep:'Outline',progress:[]};
describe('explicit card follow-up chat review',()=>{
 it('accepts the exact date-only intent without assuming a deadline or clock',()=>{
  expect(parseChatCardCheckIn('Ask me about my Portfolio update tomorrow',today)).toEqual({kind:'review',request:{title:'Portfolio update',literalTitle:'Portfolio update',checkInOn:'2026-12-24'}});
  expect(parseChatCardCheckIn('Check in on my project Portfolio update on Friday',today)).toMatchObject({kind:'review',request:{cardKind:'project',checkInOn:'2026-12-25'}});
  expect(parseChatCardCheckIn('Set X check-in for exam Networks on 4 January 2027',today)).toMatchObject({kind:'review',request:{cardKind:'exam',title:'Networks',checkInOn:'2027-01-04'}});
  expect(parseChatCardCheckIn('Clear check-in for my project Portfolio update',today)).toMatchObject({kind:'review',request:{cardKind:'project',checkInOn:''}});
 });
 it('refuses ambiguous date, repeat, clock, additional action and impossible or out-of-range dates',()=>{
  for(const command of ['Check in on Portfolio update','Ask me about Portfolio update next week','Check in on Portfolio update on Wednesday','Check in on Portfolio update on 2026-02-30','Check in on Portfolio update on 2028-01-01','Check in on Portfolio update tomorrow at 3 pm','Check in on Portfolio update every Friday','Check in on Portfolio update and also change my exam tomorrow','Clear check-in for Portfolio update tomorrow'])expect(parseChatCardCheckIn(command,today)).toEqual({kind:'clarify'});
  expect(parseChatCardCheckIn('Morning check-in',today)).toBeNull();expect(parseChatCardCheckIn('How are you?',today)).toBeNull();
 });
 it('matches exact active names only, requires selection when kind or name collides, excludes duplicate identities',()=>{
  const request={title:p.title,literalTitle:p.title,checkInOn:today};
  const exam={...p,id:'e',kind:'exam' as const},archived={...p,id:'a',archived:{day:today,zone}},closed={...p,id:'c',completed:true};
  expect(chatCardCheckInMatches([p,exam,archived,closed],request)).toEqual([p,exam]);
  expect(chatCardCheckInMatches([p,exam],{...request,cardKind:'project'})).toEqual([p]);expect(chatCardCheckInMatches([p,p,exam],request)).toEqual([exam]);
 });
 it('opens an exact card-only edit seed; changed owner/day/zone/source and invalid dates are refused',()=>{
  const seed={owner,day:today,zone,original:p,checkInOn:'2026-12-24'};
  expect(verifyChatCardReviewSeed(seed,owner,today,zone,[p])).toEqual({title:p.title,kind:p.kind,dueDate:'',nextStep:p.nextStep,checkInOn:'2026-12-24'});
  expect(verifyChatCardReviewSeed({...seed,checkInOn:''},owner,today,zone,[p])).toMatchObject({checkInOn:''});
  expect(verifyChatCardReviewSeed(seed,'another',today,zone,[p])).toBeNull();
  expect(verifyChatCardReviewSeed(seed,owner,'2026-12-24',zone,[p])).toBeNull();
  expect(verifyChatCardReviewSeed(seed,owner,today,'UTC',[p])).toBeNull();
  expect(verifyChatCardReviewSeed(seed,owner,today,zone,[p,p])).toBeNull();
  const archived={...p,archived:{day:today,zone}};
  expect(verifyChatCardReviewSeed({...seed,original:archived},owner,today,zone,[archived])).toBeNull();
  expect(verifyChatCardReviewSeed(seed,owner,today,zone,[{...p,checkInOn:today}])).toBeNull();
  for(const checkInOn of ['2026-12-22','2028-01-01','2026-02-30'])expect(verifyChatCardReviewSeed({...seed,checkInOn},owner,today,zone,[p])).toBeNull();
 });
});
