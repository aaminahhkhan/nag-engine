import {describe,it,expect} from 'vitest';
import {revisionAnswerPage,exactMissedRevisionRetry} from '../src/planner/revisionAnswerReview';
import type {RevisionAnswer} from '../src/planner/revisionPlan';
import type {RevisionQuestion} from '../src/planner/projects';
const flash:RevisionQuestion={id:'a',prompt:'Boundary?',answer:'Edge',explanation:'Original reason'};
const quiz:RevisionQuestion={id:'b',prompt:'Join?',choices:['Inner','Left'],correctChoice:1,answer:'Left',explanation:'Original quiz reason'};
const answers:RevisionAnswer[]=[{question:flash,recalled:true},{question:quiz,recalled:false,selectedChoice:0}];
describe('exact completed answer review and retry',()=>{
 it('keeps original number, selected index, authored content and self-reported grade across filters',()=>{
  const snapshot=JSON.stringify(answers),miss=revisionAnswerPage(answers,'missed',0)!;
  expect(miss.rows).toEqual([{number:2,answer:answers[1]}]);
  expect(miss.successful).toBe(1);expect(miss.missed).toBe(1);
  expect(revisionAnswerPage(answers,'successful',0)?.rows).toEqual([{number:1,answer:answers[0]}]);
  expect(revisionAnswerPage(answers,'all',99)?.rows).toHaveLength(2);
  expect(JSON.stringify(answers)).toBe(snapshot);
 });
 it('covers all 500 original positions without duplicates and clamps empty filters',()=>{
  const many=Array.from({length:500},(_,i):RevisionAnswer=>({question:{id:'q'+i,prompt:'Q'+i,answer:'A'+i},recalled:false}));
  const first=revisionAnswerPage(many,'all',0)!;
  expect(first.pages).toBe(125);
  const positions=Array.from({length:first.pages},(_,i)=>revisionAnswerPage(many,'all',i)!.rows).flat().map(row=>row.number);
  expect(positions).toEqual(Array.from({length:500},(_,i)=>i+1));
  expect(revisionAnswerPage(many,'successful',99)).toMatchObject({matched:0,page:0,pages:1,first:0,last:0,rows:[]});
 });
 it('refuses malformed or duplicate snapshots rather than inferring grades or answers',()=>{
  expect(revisionAnswerPage([{...answers[1],recalled:true}],'all',0)).toBeNull();
  expect(revisionAnswerPage([answers[0],answers[0]],'all',0)).toBeNull();
  expect(exactMissedRevisionRetry(answers,[flash,quiz,quiz])).toBeNull();
 });
 it('retries only exact unchanged authored misses, with the current legitimate schedule',()=>{
  const scheduled={...quiz,schedule:{stage:0,lastReviewedOn:'2026-12-23',dueOn:'2026-12-24'}};
  expect(exactMissedRevisionRetry(answers,[scheduled,flash])).toEqual({eligible:[scheduled],unavailable:0});
  expect(exactMissedRevisionRetry(answers,[flash,{...scheduled,explanation:'Changed reason'}])).toEqual({eligible:[],unavailable:1});
  expect(exactMissedRevisionRetry(answers,[flash])).toEqual({eligible:[],unavailable:1});
  const two=[{question:flash,recalled:false},answers[1]];
  expect(exactMissedRevisionRetry(two,[scheduled,flash])?.eligible.map(q=>q.id)).toEqual(['a','b']);
 });
});
