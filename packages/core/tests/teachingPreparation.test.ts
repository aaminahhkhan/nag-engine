import {describe,it,expect} from 'vitest';
import {applyLearningRoadmap,chatLearningRoadmapMatches,isTeachingPreparationId,parseChatLearningRoadmap,parseLearningRoadmap,teachingPreparationTemplates,verifyChatLearningRoadmapSeed,type ProjectCard,type ChatLearningRoadmapSeed} from '../src';
const day='2026-12-23',owner='owner',zone='Asia/Karachi';
const card:ProjectCard={id:'prep',title:'Grade 10 test',kind:'project',dueDate:'2027-01-08',nextStep:'Prepare chapters',progress:[{id:'note',date:day,note:'Existing note'}]};
describe('explicit teaching preparation examples',()=>{
 it('offers complete editable, unscheduled distinct examples with nothing checked',()=>{
  for(const [id,template] of Object.entries(teachingPreparationTemplates)){
   expect(isTeachingPreparationId(id)).toBe(true);
   const parsed=parseLearningRoadmap(template.text);expect(parsed).not.toHaveProperty('error');if('error'in parsed)throw Error(parsed.error);
   expect(parsed.rows).toHaveLength(4);
   expect(parsed.rows.every(row=>row.minutes===null&&!row.targetDate)).toBe(true);
   expect(new Set(parsed.rows.map(row=>row.title)).size).toBe(4);
   const selected=parsed.rows.filter((_,i)=>i!==3).map((row,i)=>({...row,id:'step'+i}));
   const result=applyLearningRoadmap(card,selected,true,day);expect(result).not.toHaveProperty('error');if('error'in result)throw Error(result.error);
   expect(result.card.progress).toEqual(card.progress);expect(result.card.learningPath).toHaveLength(3);
   expect(result.steps.map(s=>s.prerequisites)).toEqual([[],['step0'],['step1']]);
   expect(result.steps.every(s=>!s.completedOn&&!s.targetDate&&s.minutes===null)).toBe(true);
   expect(card.learningPath).toBeUndefined();
  }
  expect(isTeachingPreparationId('constructor')).toBe(false);expect(isTeachingPreparationId(null)).toBe(false);
 });
 it('only interprets explicit named project preparation commands, not creating tests or general teaching talk',()=>{
  expect(parseChatLearningRoadmap('Plan student test preparation for project Grade 10 test')).toMatchObject({kind:'review',request:{title:'Grade 10 test',template:'student-test',text:teachingPreparationTemplates['student-test'].text}});
  expect(parseChatLearningRoadmap('Please draft lesson notes preparation for my project "Class: Notes"')).toMatchObject({kind:'review',request:{title:'Class: Notes',template:'lesson-notes'}});
  for(const text of ['Make me a test','Prepare a test for students','I need to prepare notes','I have tuition today','Draft a project'])expect(parseChatLearningRoadmap(text)).toBeNull();
  for(const text of ['Plan student test preparation','Draft lesson notes preparation for a class','Plan student test preparation for project ""'])expect(parseChatLearningRoadmap(text)).toMatchObject({kind:'clarify'});
 });
 it('requires exact active project identity and authentic template source before opening',()=>{
  expect(chatLearningRoadmapMatches([card,{...card,id:'other',kind:'exam'},{...card,id:'closed',completed:true}],card.title)).toEqual([card]);
  const seed:ChatLearningRoadmapSeed={owner,day,zone,original:card,text:teachingPreparationTemplates['student-test'].text,template:'student-test'};
  expect(verifyChatLearningRoadmapSeed(seed,owner,day,zone,[card])).toBe(seed.text);
  for(const bad of [{...seed,owner:'other'},{...seed,day:'2026-12-24'},{...seed,zone:'UTC'},{...seed,text:teachingPreparationTemplates['lesson-notes'].text},{...seed,template:'constructor' as any}])
    expect(verifyChatLearningRoadmapSeed(bad,owner,day,zone,[card])).toBeNull();
  expect(verifyChatLearningRoadmapSeed(seed,owner,day,zone,[{...card,nextStep:'changed'}])).toBeNull();
 });
 it('refuses duplicated saved steps without partially appending or rewriting progress',()=>{
  const parsed=parseLearningRoadmap(teachingPreparationTemplates['student-test'].text);if('error'in parsed)throw Error(parsed.error);
  const selected=parsed.rows.map((r,i)=>({...r,id:'first'+i}));const saved=applyLearningRoadmap(card,selected,false,day);if('error'in saved)throw Error(saved.error);
  const snapshot=JSON.stringify(saved.card);
  expect(applyLearningRoadmap(saved.card,selected.map((r,i)=>({...r,id:'next'+i})),false,day)).toHaveProperty('error');
  expect(JSON.stringify(saved.card)).toBe(snapshot);
 });
});
