import {describe,it,expect} from 'vitest';
import {parseGraceSnapshot,parseGraceBuy,parseGraceUse,parseGraceMonthly} from '../src';
const token='00000000-0000-4000-8000-000000000791',owner='owner',day='2026-12-24',zone='UTC';
const snapshot={owner_id:owner,profile_day:day,zone,coins:75,level:5,price:25,factual_streak:0,token_id:token,token_source:'gift',run:{known:true,good_days:0,protected_days:0,history_limited:false},candidate:{day:'2026-12-23',good_days:3,protected_days:1}};
describe('separate streak grace',()=>{
 it('requires exact account/day, bounded continuity, and valid candidate',()=>{
  const parsed=parseGraceSnapshot(snapshot,owner,day,zone)!;
  expect(parsed.candidate).toEqual({day:'2026-12-23',goodDays:3,protectedDays:1});
  expect(parseGraceSnapshot({...snapshot,owner_id:'other'},owner,day,zone)).toBeNull();
  expect(parseGraceSnapshot({...snapshot,candidate:{...snapshot.candidate,day:'2026-12-22'}},owner,day,zone)).toBeNull();
  expect(parseGraceSnapshot({...snapshot,run:{...snapshot.run,good_days:100}},owner,day,zone)).toBeNull();
  expect(parseGraceUse({owner_id:owner,request_id:token,outcome:'used',token_id:token,day:'2026-12-23',good_days:3,protected_days:1,replayed:false},parsed,token)).toEqual({outcome:'used'});
  expect(parseGraceUse({owner_id:owner,request_id:token,outcome:'used',token_id:token,day:'2026-12-23',good_days:4,protected_days:1,replayed:false},parsed,token)).toBeNull();
 });
 it('checks exact expected virtual balance on a paid pass receipt',()=>{
  const parsed=parseGraceSnapshot({...snapshot,token_id:null,token_source:null,candidate:null},owner,day,zone)!;
  expect(parseGraceBuy({owner_id:owner,request_id:token,outcome:'purchased',price:25,coins_after:50,replayed:false},parsed,token)?.outcome).toBe('purchased');
  expect(parseGraceBuy({owner_id:owner,request_id:token,outcome:'purchased',price:25,coins_after:49,replayed:false},parsed,token)).toBeNull();
 });
 it('validates monthly perk availability and exact free-claim receipt',()=>{
  const monthly={...snapshot,token_id:null,token_source:null,candidate:null,monthly:{month:'2026-12-01',status:'available'}};
  const review=parseGraceSnapshot(monthly,owner,day,zone)!;
  const receipt={owner_id:owner,request_id:token,outcome:'claimed',month:'2026-12-01',token_id:token,replayed:false};
  expect(parseGraceMonthly(receipt,review,token)).toEqual({outcome:'claimed'});
  expect(parseGraceMonthly({...receipt,token_id:'wrong'},review,token)).toBeNull();
  expect(parseGraceMonthly({...receipt,month:'2027-01-01'},review,token)).toBeNull();
  expect(parseGraceSnapshot({...monthly,token_id:token,token_source:'monthly'},owner,day,zone)).toBeNull();
  expect(parseGraceSnapshot({...monthly,monthly:{month:'2027-01-01',status:'available'}},owner,day,zone)).toBeNull();
 });
});
