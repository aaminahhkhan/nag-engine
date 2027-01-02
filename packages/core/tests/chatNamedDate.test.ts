import {describe,it,expect} from 'vitest';
import {normalizeChatNamedDate,resolveChatTaskDay} from '../src/planner/chatTimeWords';
import {parseTimedChatCreation} from '../src/planner/timedChatCreation';
import {parseDatedChatTask} from '../src/planner/chatTaskBatch';
import {parseTaskMoveRequest,reviewedChatMoveDay} from '../src/planner/taskMove';
import {parseChatStudyWindows,resolveChatStudyWindows} from '../src/planner/chatStudyWindows';
const today='2026-12-24';
describe('exact written calendar dates in X',()=>{
 it('accepts full dates in either order, never invalid or incomplete',()=>{
  for(const date of ['29 January 2027','29th Jan 2027','January 29, 2027','Jan 29 2027']) {
   expect(normalizeChatNamedDate(date)).toBe('2027-01-29');
   expect(resolveChatTaskDay('on '+date,today)).toBe('2027-01-29');
   expect(parseTimedChatCreation('Add task: Submit HCI report on '+date+' at 3 pm for an hour',today)).toMatchObject({kind:'draft',draft:{title:'Submit HCI report',targetDay:'2027-01-29',clock:'15:00',durationMinutes:60}});
   expect(parseDatedChatTask('Add task: Submit HCI report on '+date,today)).toMatchObject({kind:'draft',row:{title:'Submit HCI report',day:'2027-01-29'}});
   const move=parseTaskMoveRequest('Move Submit HCI report to '+date);
   expect(move).toEqual({title:'Submit HCI report',day:'2027-01-29'});
   expect(reviewedChatMoveDay(move!,today)).toBeNull();
  }
 });
 it('refuses incomplete or invalid dates rather than scheduling today',()=>{
  for(const date of ['Jan 29','29th Jan','January 2027','January','31 February 2027','29st January 2027','January 29 2028']){
   expect(parseTimedChatCreation('Add task: Submit HCI report on '+date+' at 3 pm',today),date).toEqual({kind:'clarify'});
   expect(parseDatedChatTask('Add task: Submit HCI report on '+date,today),date).toEqual({kind:'clarify'});
  }
 });
 it('keeps interior date commas within exact study windows',()=>{
  expect(reviewedChatMoveDay(parseTaskMoveRequest('Move Read notes to December 25, 2026')!,today)).toBe('2026-12-25');
  const result=parseChatStudyWindows('Plan my study on December 25, 2026 from 3 pm to 4 pm and on 26 December 2026 from 8 am to 9 am');
  expect(Array.isArray(result)).toBe(true);
  expect(resolveChatStudyWindows(result as any,today)).toEqual([{day:'2026-12-25',window:{start:'15:00',end:'16:00'}},{day:'2026-12-26',window:{start:'08:00',end:'09:00'}}]);
 });
});
