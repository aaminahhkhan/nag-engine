import {describe,it,expect} from 'vitest';
import {parseSavedPrayerHistory,summarizePrayerHistory,prayerHistoryIntent} from '../src';
const owner='owner',anchor='2026-12-23',zone='Asia/Karachi';
const row={id:'a',user_id:owner,occurrence_date:'2026-12-22',prayer:'isha',window_start:'2026-12-22T19:00:00Z',window_end:'2026-12-23T05:00:00Z',status:'done',marked_at:'2026-12-23T01:00:00Z',within_window:true};
const parse=(v:unknown)=>parseSavedPrayerHistory(v,owner,anchor,zone,7);
describe('private prayer history',()=>{
 it('keeps saved dates and overnight marking, never fills absent days',()=>{
  const history=parse([row,{...row,id:'b',prayer:'asr',status:'pending',marked_at:null,within_window:null}])!;
  expect(history.days).toHaveLength(7);expect(history.days[5].day).toBe('2026-12-22');
  expect(history.days[5].rows.map(r=>r.state)).toEqual(['unmarked','marked_within']);
  expect(history.days[6].rows).toEqual([]);
  expect(summarizePrayerHistory(history.days)).toEqual({recorded:2,marked:1,within:1,after:0,unknownTiming:0,unmarked:1,skipped:0,recordedDays:1,partialDays:1});
 });
 it('does not invent timing from legacy flags, contradictions or a missing mark',()=>{
  const history=parse([row,{...row,id:'b',prayer:'fajr',marked_at:'2026-12-23T06:00:00Z',within_window:false},{...row,id:'c',prayer:'dhuhr',marked_at:null,within_window:null},{...row,id:'d',prayer:'asr',marked_at:'2026-12-23T06:00:00Z',within_window:true},{...row,id:'e',prayer:'maghrib',status:'skipped',marked_at:null,within_window:null}])!;
  expect(history.days[5].rows.map(r=>r.state)).toEqual(['marked_after','marked_unknown','marked_unknown','skipped','marked_within']);
  expect(summarizePrayerHistory(history.days)).toMatchObject({recorded:5,marked:4,within:1,after:1,unknownTiming:2,skipped:1,partialDays:0});
 });
 it('fails closed on wrong owner, dates, duplicate slots or IDs and malformed status/windows',()=>{
  for(const values of [[{...row,user_id:'other'}],[{...row,occurrence_date:'2026-12-16'}],[{...row,occurrence_date:'2026-12-24'}],[row,{...row,id:'b'}],[row,{...row,prayer:'asr'}],[{...row,status:'pending'}],[{...row,prayer:'sunrise'}],[{...row,window_start:'2026-12-22'}],[{...row,window_end:row.window_start}],[{...row,status:'unknown'}]])expect(parse(values)).toBeNull();
  expect(parse([])?.days.every(d=>!d.rows.length)).toBe(true);
 });
 it('recognizes only explicit read commands and supported periods',()=>{
  expect(prayerHistoryIntent('Show my prayer history')).toEqual({kind:'open',window:7});
  expect(prayerHistoryIntent('Review my saved prayer records for the last fourteen days.')).toEqual({kind:'open',window:14});
  expect(prayerHistoryIntent('Show my prayer history last 90 days')).toEqual({kind:'clarify'});
  for(const text of ['Mark all my prayers','I missed prayers yesterday','Remind me to show prayer history','What is prayer history?','Show my prayer history as a task: study'])expect(prayerHistoryIntent(text)).toBeNull();
 });
});
