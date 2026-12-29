import {describe,it,expect} from 'vitest';
import {applyRevisionBatch,parseRevisionBatch,parseChatRevisionBatch,verifyChatRevisionBatchSeed,reviewRevisionTextFile,reviewNativeRevisionTextFile,applyRevisionRound,validRevisionAnswer,revisionDue,type ProjectCard} from '../src';
const date='2026-12-23',zone='UTC',owner='owner-a',card:ProjectCard={id:'exam',kind:'exam',title:'Networks',dueDate:'2027-01-02',nextStep:'',progress:[{id:'old-note',date:'2026-12-22',note:'Already saved'}],revisionQuestions:[{id:'old',prompt:'Old question',answer:'Old answer',schedule:{stage:1,dueOn:'2026-12-24',lastReviewedOn:'2026-12-23'}}]};
const flash='Q: What is a subnet? | A: A logical subdivision | Why: Divide an address range',quiz='Q: Which join preserves left rows? | A: Inner join | B: Left join | C: Cross join | Correct: B | Why: Left rows remain',skip='Q: Skip me? | A: Not selected',text=[flash,quiz,skip].join('\n');
const enc=(s:string)=>new TextEncoder().encode(s);
const file=(s:string,name='questions.txt',mime='text/plain')=>{const bytes=enc(s);return reviewRevisionTextFile(name,mime,bytes.length,bytes);};
describe('explicit mixed authored recall file import',()=>{
 it('parses exact flashcard and quiz choices, correct key and optional explanation without inventing answers',()=>{
  const parsed=parseRevisionBatch(text);expect(parsed).toEqual({rows:[{prompt:'What is a subnet?',answer:'A logical subdivision',explanation:'Divide an address range'},{prompt:'Which join preserves left rows?',answer:'Left join',choices:['Inner join','Left join','Cross join'],correctChoice:1,explanation:'Left rows remain'},{prompt:'Skip me?',answer:'Not selected'}]});
  expect(parseRevisionBatch(text.replace(/\n/g,'\r'))).toEqual(parsed);
  expect(parseRevisionBatch('Q: Literal pipe? | A: text | HTTP: status')).toEqual({rows:[{prompt:'Literal pipe?',answer:'text | HTTP: status'}]});
  const chat=parseChatRevisionBatch('Add recall cards to Networks: '+quiz);expect(chat).toMatchObject({kind:'review',request:{rows:[{correctChoice:1,answer:'Left join'}]}});
  expect(verifyChatRevisionBatchSeed({owner,day:date,zone,original:card,revisionText:quiz},owner,date,zone,[card])).toBe(quiz);
 });
 it('rejects missing, invalid, out of sequence, extra and ambiguous answer keys or choices atomically',()=>{
  const bad=['Q: x | A: one | B: two','Q: x | A: one | B: two | Correct: C','Q: x | A: one | C: three | Correct: C','Q: x | B: two | A: one | Correct: A','Q: x | A: one | B: ONE | Correct: A','Q: x | A: one | B: two | C: three | D: four | E: five | Correct: B','Q: x | A: one | B: two | Correct: B | Correct: A','Q: x | A: one | B: two | Correct: answer','Q: x | A: one | B: two | Correct: B | Why:','Q: x | A: one | B: | Correct: A'];
  for(const row of bad)expect(parseRevisionBatch(flash+'\n'+row)).toHaveProperty('error');
  expect(parseRevisionBatch(quiz+'\n'+quiz)).toHaveProperty('error');
 });
 it('reads whole selected bounded UTF-8 file without line omission or unselected metadata',()=>{
  const parsed=file('\uFEFF'+text.replace(/\n/g,'\r\n'));if('error'in parsed)throw Error(parsed.error);
  expect(parsed.draft.rows).toHaveLength(3);expect(parsed.draft.text).toBe(text.replace(/\n/g,'\r\n'));
  const long='Q: Long? | A: '+ 'a'.repeat(500);expect(file(long)).toMatchObject({draft:{rows:[{answer:'a'.repeat(500)}]}});
  for(const bad of [file(text+'\nunformatted private note'),file(text+'\u0000'),file(text+'\u202E'),file(text,'../quiz.txt'),file(text,'quiz.pdf'),file(text,'quiz.txt','application/pdf'),file('x'.repeat(16385)),file('x'.repeat(5001))])expect(bad).toHaveProperty('error');
  const bytes=Array.from(enc(text)),payload={status:'ok',name:'questions.md',mimeType:'text/markdown',size:bytes.length,bytes,uri:'private'};
  const native=reviewNativeRevisionTextFile(payload);expect(native).toMatchObject({draft:{name:'questions.md',rows:parsed.draft.rows}});
  expect(JSON.stringify(native)).not.toContain('private');
  for(const value of [{...payload,status:'cancelled'},{...payload,size:bytes.length+1},{...payload,bytes:[255],size:1},{...payload,bytes:[256],size:1}])expect(reviewNativeRevisionTextFile(value)).toHaveProperty('error');
 });
 it('saves selected mixed rows in old canonical batch, verifies grading and leaves skipped cards/history untouched',()=>{
  const r=file(text);if('error'in r)throw Error(r.error);
  const chosen=r.draft.rows.slice(0,2).map((x,i)=>({...x,id:'new-'+i}));
  const result=applyRevisionBatch(card,chosen,null,date);if('error'in result)throw Error(result.error);
  expect(result.card.revisionQuestions?.length).toBe(3);expect(result.card.progress).toEqual(card.progress);
  expect(JSON.stringify(result.card)).not.toContain('Skip me');
  const q=result.questions[1];expect(q.choices).toEqual(['Inner join','Left join','Cross join']);expect(q.answer).toBe('Left join');expect(q.correctChoice).toBe(1);expect(revisionDue(q,date)).toBe(true);
  expect(validRevisionAnswer({question:q,recalled:true,selectedChoice:0})).toBe(false);
  const round=applyRevisionRound(result.card,{id:'review',day:date,timeZone:zone,answers:[{question:q,recalled:false,selectedChoice:0}]},date,zone);
  if('error'in round)throw Error(round.error);
  expect(round.card.revisionQuestions?.[2].schedule?.stage).toBe(0);expect(round.card.revisionQuestions?.[0]).toEqual(card.revisionQuestions?.[0]);
  for(const invalid of [{...chosen[1],answer:'Wrong'},{...chosen[1],correctChoice:0},{...chosen[1],choices:['Left join','Left join']},{...chosen[1],choices:undefined}])expect(applyRevisionBatch(card,[invalid],null,date)).toHaveProperty('error');
  expect(card.revisionQuestions?.length).toBe(1);
 });
});
