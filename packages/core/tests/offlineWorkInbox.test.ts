import {describe,it,expect} from 'vitest';
import {offlineWorkGroups,offlineWorkEntryLabel} from '../src/planner/offlineWorkInbox';
const empty={count:0,unreadable:false};
describe('offline work inbox',()=>{
 it('does not invent entries or hide valid independent queue counts',()=>{
  expect(offlineWorkGroups({drafts:empty,checks:empty,edits:empty})).toEqual([]);
  const groups=offlineWorkGroups({drafts:{count:1,unreadable:false},checks:{count:2,unreadable:false},edits:{count:1,unreadable:false}});
  expect(groups.map(g=>g.summary)).toEqual(['1 draft','2 check intentions','1 edit note']);
  expect(offlineWorkEntryLabel(groups)).toBe('Review saved offline work');
 });
 it('preserves a single known queue route and surfaces unknown/damaged copies',()=>{
  const groups=offlineWorkGroups({drafts:empty,checks:{count:0,unreadable:true},edits:empty});
  expect(groups).toEqual([{kind:'checks',count:0,unreadable:true,uncertain:false,summary:'Checks need review'}]);
  expect(offlineWorkEntryLabel(groups)).toBe('Review offline checks');
 });
 it('keeps exact pending receipt distinct from unreadable and confirmed work',()=>{
  const groups=offlineWorkGroups({drafts:{count:2,unreadable:false,uncertain:true},checks:{count:1,unreadable:true},edits:empty});
  expect(groups[0]).toMatchObject({summary:'2 drafts',uncertain:true,unreadable:false});
  expect(groups[1]).toMatchObject({summary:'1 check intention · review needed',uncertain:false,unreadable:true});
 });
});
