import {describe,expect,it} from 'vitest';
import {answerBreakGame,breakGameAnswer,breakGameIntent,breakRound,hasNextBreakRound,nextBreakGame,startBreakGame} from '../src/planner/chatBreakGame';
describe('optional authored X break',()=>{
 it('recognizes explicit requests, not normal tasks or a generic yes',()=>{
  expect(['Play a game','Play riddles','two truths and a lie','Tell me a riddle'].map(breakGameIntent)).toEqual(['menu','riddles','truths','riddles']);
  for(const text of ['yes','Add task: play a game','I have 20 minutes free','I am bored'])expect(breakGameIntent(text)).toBeNull();
  expect(['1','Option 2','number 3!'].map(breakGameAnswer)).toEqual([0,1,2]);
  expect(breakGameAnswer('Add task: 2')).toBeNull();
 });
 it('accepts only one answer to the actual round, preserves correct key, never repeats a round within a session',()=>{
  for(const kind of ['riddles','truths'] as const){
   let game=startBreakGame(kind,4);const seen=new Set<string>();
   for(let i=0;i<6;i++){
    const round=breakRound(game)!;expect(round).toBeDefined();expect(seen.has(round.id)).toBe(false);seen.add(round.id);
    expect(answerBreakGame(game,'stale',round.answer)).toBeNull();
    expect(answerBreakGame(game,round.id,3)).toBeNull();
    const chosen=answerBreakGame(game,round.id,round.answer)!;
    expect(chosen.choice).toBe(round.answer);expect(answerBreakGame(chosen,round.id,0)).toBeNull();
    expect(hasNextBreakRound(chosen)).toBe(i<5);
    const next=nextBreakGame(chosen,round.id);
    if(next){expect(next.choice).toBeNull();game=next;}else expect(i).toBe(5);
   }
   expect(seen.size).toBe(6);
  }
 });
});
