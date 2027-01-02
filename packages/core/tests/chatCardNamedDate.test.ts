import {describe,it,expect} from 'vitest';
import {captureWorkload,captureProjectDraft} from '../src/planner/workloadCapture';
import {parseChatCardDeadline} from '../src/planner/chatExamDeadline';
describe('full written dates for exam and project cards',()=>{
 const today='2026-12-24';
 it('recognizes both orders and correct ordinal in existing review paths',()=>{
  for(const date of ['January 29, 2027','29th Jan 2027','29 January 2027','Jan 29 2027']){
   expect(captureWorkload('My HCI exam is on '+date)).toMatchObject({items:[{kind:'exam',title:'HCI exam',dueDate:'2027-01-29'}]});
   expect(captureProjectDraft('Add project: HCI report due '+date,today)).toMatchObject({kind:'draft',item:{title:'HCI report',dueDate:'2027-01-29'}});
   expect(parseChatCardDeadline('Move exam HCI to '+date,today)).toMatchObject({kind:'review',request:{cardKind:'exam',title:'HCI',deadline:'2027-01-29'}});
   expect(parseChatCardDeadline('Change project HCI report deadline to on '+date,today)).toMatchObject({kind:'review',request:{cardKind:'project',title:'HCI report',deadline:'2027-01-29'}});
  }
 });
 it('does not guess or roll over incomplete and invalid written dates',()=>{
  for(const date of ['January 29','29st Jan 2027','February 30, 2027','January 2027']){
   expect(captureWorkload('My HCI exam is on '+date)).toBeNull();
   expect(captureProjectDraft('Add project: HCI report due '+date,today)).toEqual({kind:'clarify'});
   expect(parseChatCardDeadline('Move exam HCI to '+date,today)).toEqual({kind:'clarify',cardKind:'exam'});
  }
  expect(captureProjectDraft('Add project: HCI report on January 29, 2027',today)).toEqual({kind:'clarify'});
 });
});
