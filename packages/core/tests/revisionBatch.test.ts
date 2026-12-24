import {describe,expect,it} from 'vitest';
import {applyRevisionBatch,parseRevisionBatch,parseChatRevisionBatch,chatRevisionBatchMatches,verifyChatRevisionBatchSeed} from '../src/planner/revisionBatch';
import {type ProjectCard} from '../src/planner/projects';
import {applyRevisionRound,revisionDue} from '../src/planner/revisionPlan';
const day='2026-12-24',zone='Asia/Karachi',owner='owner-a';
const old={id:'saved-q',prompt:'Old question',answer:'Old answer',schedule:{stage:1,dueOn:'2026-12-25',lastReviewedOn:'2026-12-24'}};
const card:ProjectCard={id:'exam1',kind:'exam',title:'Software testing',dueDate:'2027-01-20',nextStep:'Study',progress:[{id:'history',date:'2026-12-23',note:'Earlier study'}],revisionQuestions:[old],chapters:[{id:'chapter1',subject:'QA',title:'Regression',estimatedMinutes:45,status:'learning',difficulty:'medium'}]};
const text='Q: What is regression testing? | A: Rechecking existing behavior | Why: Changes can break working code\nQ: What is a boundary? | A: An edge of an input range';
describe('reviewed recall batch',()=>{
 it('keeps exact authored text and optional explanations; rejects malformed or repeated rows',()=>{
  expect(parseRevisionBatch(text)).toEqual({rows:[{prompt:'What is regression testing?',answer:'Rechecking existing behavior',explanation:'Changes can break working code'},{prompt:'What is a boundary?',answer:'An edge of an input range'}]});
  for(const invalid of ['Q: no answer','Q: hi | A:','Q: x | A: y | Why:','Q: x | A: y | A: z','Q: x | A: y\nQ: X | A: y','Q: x | A: x\nrandom note','x'.repeat(5001)])expect(parseRevisionBatch(invalid)).toHaveProperty('error');
  expect(parseRevisionBatch(text.replace('\n','; '))).toEqual(parseRevisionBatch(text));
  expect(parseRevisionBatch('Q: what is a | b? | A: code | text')).toEqual({rows:[{prompt:'what is a | b?',answer:'code | text'}]});
 });
 it('applies selected rows atomically as due recall cards with explicit chapter, and preserves previous history',()=>{
  const parsed=parseRevisionBatch(text);if('error'in parsed)throw Error(parsed.error);
  const result=applyRevisionBatch(card,[{...parsed.rows[1],id:'new-2'}],'chapter1',day);
  if('error'in result)throw Error(result.error);
  expect(result.questions).toEqual([{id:'new-2',prompt:'What is a boundary?',answer:'An edge of an input range',chapterId:'chapter1'}]);
  expect(result.card.revisionQuestions).toEqual([old,...result.questions]);expect(result.card.progress).toEqual(card.progress);
  expect(revisionDue(result.questions[0],day)).toBe(true);expect(revisionDue(old,day)).toBe(false);
  const round=applyRevisionRound(result.card,{id:'round',day,timeZone:zone,answers:[{question:result.questions[0],recalled:true}]},day,zone);
  if('error'in round)throw Error(round.error);
  expect(round.card.revisionQuestions?.[1].schedule?.dueOn).toBe('2026-12-25');expect(round.card.revisionQuestions?.[0]).toEqual(old);
 });
 it('rejects duplicate prompt or id, stale chapter, completed card and invalid dates without changing the original',()=>{
  const fresh={id:'fresh',prompt:'New',answer:'Answer'};
  for(const rows of [[fresh,{id:'different',prompt:' old   question ',answer:'x'}],[fresh,{id:'saved-q',prompt:'Other',answer:'x'}],[fresh,fresh],[{...fresh,answer:''}]])expect(applyRevisionBatch(card,rows,null,day)).toHaveProperty('error');
  expect(applyRevisionBatch(card,[fresh],'missing',day)).toHaveProperty('error');expect(applyRevisionBatch({...card,completed:true},[fresh],null,day)).toHaveProperty('error');
  expect(applyRevisionBatch(card,[fresh],null,'not a day')).toHaveProperty('error');
  expect(card.revisionQuestions).toEqual([old]);
 });
 it('uses only an explicit exact named active saved card and verifies owner, date, zone and exact snapshot',()=>{
  const command=parseChatRevisionBatch('Add revision cards to Software testing: '+text);
  expect(command).toMatchObject({kind:'review',request:{title:'Software testing',text}});
  expect(parseChatRevisionBatch('Ask me questions about software testing')).toBeNull();
  expect(parseChatRevisionBatch('Draft flashcards for software testing')).toMatchObject({kind:'clarify'});
  expect(chatRevisionBatchMatches([card,{...card,id:'project',kind:'project'},{...card,id:'done',completed:true}], ' SOFTWARE  TESTING ')).toHaveLength(2);
  expect(chatRevisionBatchMatches([card,card],'Software testing')).toHaveLength(0);
  const seed={owner,day,zone,original:card,revisionText:text};
  expect(verifyChatRevisionBatchSeed(seed,owner,day,zone,[card])).toBe(text);
  expect(verifyChatRevisionBatchSeed(seed,'other',day,zone,[card])).toBeNull();
  expect(verifyChatRevisionBatchSeed(seed,owner,'2026-12-25',zone,[card])).toBeNull();
  expect(verifyChatRevisionBatchSeed(seed,owner,day,'UTC',[card])).toBeNull();
  expect(verifyChatRevisionBatchSeed(seed,owner,day,zone,[{...card,nextStep:'Changed'}])).toBeNull();
 });
});
