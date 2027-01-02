import {describe,it,expect} from 'vitest';
import {decodeStarter,emptyStarter,previewStarter,starterReviewStale,starterGoalAdmission,validateChatTaskBatch} from '../src';
const today='2026-12-23',ids={batch:'00000000-0000-4000-8000-000000000081',goal:'00000000-0000-4000-8000-000000000082'};
describe('reviewed first plan',()=>{
 it('creates an explicit preview of one-off, weekdays and an optional goal with stable IDs, no rewards or auto times',()=>{
  const blank=emptyStarter(today);
  const draft={...blank.draft,task:'Review notes',taskMinutes:'20',routine:'Practice',routineMinutes:'15',routineDays:[5,1,3],goal:{title:'Exam',kind:'exam' as const,dueDate:'2027-01-29',nextStep:'Arrays'}};
  const result=previewStarter(draft,today,ids);
  if('error' in result)throw new Error(result.error);
  expect(result.review.batch?.rows).toEqual([
    {title:'Review notes',durationMinutes:20,effort:2,important:false,day:today,kind:'one_off'},
    {title:'Practice',durationMinutes:15,effort:2,important:false,day:today,kind:'routine',routineDays:[1,3,5]}
  ]);
  expect(result.review.goal).toEqual({...draft.goal,id:ids.goal,progress:[]});
  expect(result.review.tasksSaved).toBe(false);expect(result.review.goalSaved).toBe(false);
  const saved={...blank,stage:'pending',draft,review:result.review};
  expect(decodeStarter(JSON.stringify(saved))).toEqual(saved);
  expect(starterReviewStale(result.review,today)).toBe(false);
  expect(starterReviewStale(result.review,'2026-12-24')).toBe(true);
  expect(starterReviewStale({...result.review,tasksSaved:true},'2026-12-24')).toBe(false);
 });
 it('does not force optional choices or save empty/future-invalid/ambiguous drafts',()=>{
  const draft=emptyStarter(today).draft;
  expect(previewStarter(draft,today,ids)).toHaveProperty('error');
  expect(previewStarter({...draft,task:'Read',taskDay:'2026-02-30'},today,ids)).toHaveProperty('error');
  expect(previewStarter({...draft,task:'Read',taskDay:'2028-01-01'},today,ids)).toHaveProperty('error');
  expect(previewStarter({...draft,routine:'Practice',routineDays:[]},today,ids)).toHaveProperty('error');
  expect(previewStarter({...draft,routine:'Practice',routineDays:[1],routineMinutes:'0'},today,ids)).toHaveProperty('error');
  const goal=previewStarter({...draft,goal:{title:'My goal',dueDate:'',nextStep:'',kind:'project'}},today,ids);
  expect(goal).toMatchObject({review:{batch:null,tasksSaved:true,goalSaved:false,goal:{id:ids.goal}}});
 });

 it('checks the whole library, conservative aliases and exact authored retry identity',()=>{
  const goal={id:ids.goal,title:'Cedar algebra exam',kind:'exam' as const,dueDate:'2027-01-29',nextStep:'Matrices',progress:[]};
  const old={...goal,id:ids.batch,title:' Cedar  algebra ',dueDate:'',nextStep:'Original'};
  expect(starterGoalAdmission(goal,[])).toBe('new');
  expect(starterGoalAdmission(goal,[old])).toBe('conflict');
  expect(starterGoalAdmission(goal,[{...old,archived:{day:today,zone:'UTC'}}])).toBe('conflict');
  expect(starterGoalAdmission(goal,[{...old,kind:'project'}])).toBe('new');
  expect(starterGoalAdmission(goal,[goal])).toBe('saved');
  expect(starterGoalAdmission(goal,[{...goal,nextStep:'Changed'}])).toBe('conflict');
  expect(starterGoalAdmission(goal,[goal,goal])).toBe('conflict');
  const project={...goal,kind:'project' as const,title:'Cedar algebra project'};
  expect(starterGoalAdmission(project,[{...old,kind:'project'}])).toBe('conflict');
 });
 it('rejects a passed unsaved goal date, keeps an exact completed receipt, and records only an explicit omission',()=>{
  const blank=emptyStarter(today),draft={...blank.draft,goal:{title:'Exam',kind:'exam' as const,dueDate:today,nextStep:''}};
  const result=previewStarter(draft,today,ids);
  if('error' in result)throw Error(result.error);
  expect(starterReviewStale(result.review,'2026-12-24')).toBe(true);
  expect(starterReviewStale({...result.review,goalSaved:true},'2026-12-24')).toBe(false);
  const done={...blank,draft,stage:'done',review:{...result.review,goalOmitted:true}};
  expect(decodeStarter(JSON.stringify(done))).toEqual(done);
  expect(starterReviewStale({...result.review,goalOmitted:true},'2026-12-24')).toBe(false);
  for(const invalid of [{...done,stage:'review'},{...done,stage:'pending'},{...done,review:{...done.review,goalSaved:true}},{...done,review:{...done.review,tasksSaved:false}}])expect(()=>decodeStarter(JSON.stringify(invalid))).toThrow('Invalid first plan review');
 });
 it('rejects malformed frozen receipts and invalid routine details without changing old chat requests',()=>{
  const row={title:'Read',durationMinutes:null,effort:2,important:false,day:today};
  expect(validateChatTaskBatch({id:ids.batch,rows:[row]})).toBe(true);
  for(const patch of [{kind:'routine'},{kind:'routine',routineDays:[1,1]},{kind:'routine',routineDays:[8]},{kind:'one_off',routineDays:[1]},{kind:'other'}])
    expect(validateChatTaskBatch({id:ids.batch,rows:[{...row,...patch}]})).toBe(false);
  expect(()=>decodeStarter(JSON.stringify({...emptyStarter(today),stage:'pending'}))).toThrow('Invalid first plan review');
 });
});
