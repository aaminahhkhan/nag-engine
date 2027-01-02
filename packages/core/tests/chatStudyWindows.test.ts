import {describe,it,expect} from 'vitest';
import {interpretPlannerMessage,parseChatStudyWindows,resolveChatStudyWindows,verifyChatStudyWindowSeed,parseChatAgendaWindows,verifyChatAgendaWindowSeed} from '../src';
const today='2026-12-24';
describe('explicit multi-date study windows in X chat',()=>{
 it('retains each typed date and normalized clock, resolving in profile calendar',()=>{
  const d=parseChatStudyWindows('Plan my study today from 16:30 to 19:40 and tomorrow from 8 am to 10 am');
  if(!d||d==='invalid')throw Error('Expected draft');
  expect(resolveChatStudyWindows(d,today)).toEqual([{day:today,window:{start:'16:30',end:'19:40'}},{day:'2026-12-25',window:{start:'08:00',end:'10:00'}}]);
  expect(interpretPlannerMessage('Plan my study on Saturday from noon to 2 pm; on 2026-12-25 from 08:00 to 09:00')).toMatchObject({kind:'study_slots_batch'});
 });
 it('refuses ambiguous, reversed, missing or repeated dates rather than flattening them',()=>{
  for(const msg of ['Plan study today from 3 to 5 and tomorrow from 8 am to 10 am','Plan study today from 17:00 to 16:00 and tomorrow from 08:00 to 10:00','Plan study today and tomorrow from 8 am to 10 am','Plan study tomorrow from 08:00 to 10:00 and tomorrow from 11:00 to 12:00']){
   expect(interpretPlannerMessage(msg)).toEqual({kind:'clarify',reason:'window_clock'});
  }
  for(const msg of ['Plan study today from 16:30 to 18:00 and on 2026-12-24 from 08:00 to 10:00','Plan study today from 16:30 to 18:00 and on 2027-01-03 from 08:00 to 10:00','Plan study today from 16:30 to 18:00 and on Thursday from 08:00 to 10:00']){
   const draft=parseChatStudyWindows(msg);if(!draft||draft==='invalid')throw Error('Expected explicit date tokens');expect(resolveChatStudyWindows(draft,today)).toBeNull();
  }
 });
 it('preserves single-day review',()=>{
  expect(interpretPlannerMessage('Plan study tomorrow from noon to 2 pm')).toEqual({kind:'study_slots',window:{start:'12:00',end:'14:00',dayOffset:1}});
 });
 it('refuses the entire navigation seed if the profile changes or a date or clock is invalid',()=>{
  const rows=[{day:today,window:{start:'16:30',end:'18:00'}},{day:'2026-12-25',window:{start:'08:00',end:'10:00'}}];
  expect(verifyChatStudyWindowSeed(rows,today,'UTC',today,'UTC')).toEqual(rows);
  expect(verifyChatStudyWindowSeed(rows,today,'UTC','2026-12-23','UTC')).toBeNull();
  expect(verifyChatStudyWindowSeed(rows,today,'UTC',today,'Asia/Karachi')).toBeNull();
  expect(verifyChatStudyWindowSeed([rows[0],{...rows[1],day:'2026-12-31'}],today,'UTC',today,'UTC')).toBeNull();
  expect(verifyChatStudyWindowSeed([rows[0],rows[0]],today,'UTC',today,'UTC')).toBeNull();
 });

});


describe('explicit multi-date existing-task windows in X chat',()=>{
 it('retains task-specific exact date clauses and a separate window for each',()=>{
  const intent=interpretPlannerMessage('Plan my tasks tomorrow from 9 am to 11 am and Sunday from 2 pm to 4 pm');
  expect(intent.kind).toBe('agenda_batch_windows');
  if(intent.kind!=='agenda_batch_windows'||!intent.drafts)throw Error('Expected explicit drafts');
  expect(resolveChatStudyWindows(intent.drafts,today)).toEqual([{day:'2026-12-25',window:{start:'09:00',end:'11:00'}},{day:'2026-12-27',window:{start:'14:00',end:'16:00'}}]);
  expect(interpretPlannerMessage('Plan several tasks on 2026-12-27 from 14:00 to 16:00; 2026-12-25 from 09:00 to 11:00')).toMatchObject({kind:'agenda_batch_windows'});
  expect(parseChatAgendaWindows('Plan study today from 09:00 to 11:00 and tomorrow from 14:00 to 16:00')).toBeNull();
  expect(interpretPlannerMessage('Plan my tasks today from 09:00 to 11:00')).toEqual({kind:'day_window',start:'09:00',end:'11:00'});
 });
 it('never guesses or silently flattens malformed dates or times',()=>{
  for(const msg of ['Plan my tasks today and tomorrow from 08:00 to 10:00','Plan my tasks today from 3 to 5 and tomorrow from 08:00 to 10:00','Schedule my tasks tomorrow from 10 am to 9 am and Sunday from 2 pm to 4 pm','Plan my agenda Sunday from 09:00 to 11:00 and on Sunday from 14:00 to 16:00']){
   expect(interpretPlannerMessage(msg)).toEqual({kind:'agenda_batch_windows',drafts:null});
  }
  for(const msg of ['Plan my tasks tomorrow from 09:00 to 11:00 and 2026-12-25 from 14:00 to 16:00','Plan my tasks today from 09:00 to 11:00 and on 2027-01-03 from 14:00 to 16:00','Plan my tasks Thursday from 09:00 to 11:00 and tomorrow from 14:00 to 16:00']){
   const draft=parseChatAgendaWindows(msg);if(!draft||draft==='invalid')throw Error('Expected date tokens');expect(resolveChatStudyWindows(draft,today)).toBeNull();
  }
 });
 it('rejects mismatched owner, day, zone and incomplete or changed seed as a whole',()=>{
  const owner='00000000-0000-4000-8000-000000000001',zone='Asia/Karachi',windows=[{day:'2026-12-25',window:{start:'09:00',end:'11:00'}},{day:'2026-12-27',window:{start:'14:00',end:'16:00'}}];
  const seed={owner,day:today,zone,windows};
  expect(verifyChatAgendaWindowSeed(seed,owner,today,zone)).toEqual(windows);
  expect(verifyChatAgendaWindowSeed(seed,'other',today,zone)).toBeNull();
  expect(verifyChatAgendaWindowSeed(seed,owner,'2026-12-25',zone)).toBeNull();
  expect(verifyChatAgendaWindowSeed(seed,owner,today,'UTC')).toBeNull();
  expect(verifyChatAgendaWindowSeed({...seed,windows:[windows[1],windows[0]]},owner,today,zone)).toBeNull();
  expect(verifyChatAgendaWindowSeed({...seed,windows:[windows[0],{...windows[1],window:{start:'2 pm',end:'16:00'}}]},owner,today,zone)).toBeNull();
 });
});
