import {describe,it,expect} from 'vitest';
import {chatRewardRead,chatRewardExplanation,type ProgressionRules} from '../src';
const rules=(earningModel:ProgressionRules['earningModel'],focusEnabled:ProgressionRules['focusEnabled']):ProgressionRules=>({base:50,earningModel,focusEnabled});
describe('read-only reward questions',()=>{
 it('recognizes natural information requests without starting a session',()=>{
  for(const input of ["Why didn't I get coins for finishing my tasks?","Can I earn by adding and ticking lots of tasks?","X, why didn’t I earn any XP after completing a task?","Why did not I receive rewards?","Can I earn coins by just checking off lots of tasks?","Can I cheat the game by adding tasks and marking them done?","Can I get coins by adding easy tasks and marking them all done?","If I keep adding tasks to my agenda and marking them all done, will I get coins?","Do I get coins for every checkmark?","How can I earn coins?","How do task rewards work?","Why didn't my balance go up after finishing a task?"])expect(chatRewardRead(input),input).toBe('explain');
  for(const input of ['Open Coin history','Show my wallet history','View reward receipts please'])expect(chatRewardRead(input),input).toBe('coin-history');
  for(const input of ['Open Focus & earn','Start a focus reward session','Claim my reward','Show my coin history and claim a gift','Add task: earn coins','Why didn’t I get coins; mark Notes done','Why didn’t I get coins for finishing my tasks?\nMark Notes done','Why did he get coins?','How many coins?','Remember: do I get coins for every task','Delete my coin receipts','Can I earn coins by checking tasks tomorrow?'])expect(chatRewardRead(input),input).toBeNull();
 });
 it('explains focus mode accurately without a task cap, accusation or proof claim',()=>{
  const line=chatRewardExplanation(rules('focus',true));
  expect(line).toContain('0 XP and 0 Coins');expect(line).toContain('no daily task-count cap');expect(line).toContain('server-timed session');expect(line).toContain('explicit claim');expect(line).toContain('A timer doesn’t prove you worked');expect(line).toContain('Eligible gifts and milestones are separate');expect(line).toContain('Earlier credits remain in your history');
  expect(line).not.toMatch(/you cheated|fraud|you earned \d|your balance is/i);
 });
 it('does not pretend the alternate, disabled or unavailable mode is the focus mode',()=>{
  const legacy=chatRewardExplanation(rules('legacy_capped',false));expect(legacy).toContain('older capped task-reward budget');expect(legacy).toContain('full, reduced or zero');expect(legacy).toContain('Focus earning is turned off');expect(legacy).not.toContain('new task checkmarks alone earn 0');
  expect(chatRewardExplanation(rules('focus',false))).toContain('Focus earning is turned off');
  expect(chatRewardExplanation(rules('focus',null))).toContain('can’t verify whether Focus & earn');
  for(const value of [null,undefined,rules(null,true)]){const result=chatRewardExplanation(value);expect(result).toContain('can’t verify your current reward rules');expect(result).not.toContain('0 XP');expect(result).not.toContain('server-timed session');}
 });
});
