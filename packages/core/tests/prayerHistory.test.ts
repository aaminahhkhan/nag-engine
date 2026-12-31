import {describe,it,expect} from 'vitest';
import {parseSavedPrayerHistory,summarizePrayerHistory,prayerHistoryIntent,validPrayerHistoryAnchor,adjacentPrayerHistoryAnchor} from '../src';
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

describe('bounded older prayer history',()=>{
 it('pages across calendar months and leap dates without using elapsed local clock hours',()=>{
  expect(adjacentPrayerHistoryAnchor('2026-12-23','2026-12-23',30,-1)).toBe('2026-11-23');
  expect(adjacentPrayerHistoryAnchor('2026-11-23','2026-12-23',30,1)).toBe('2026-12-23');
  expect(adjacentPrayerHistoryAnchor('2026-12-22','2026-12-23',30,1)).toBe('2026-12-23');
  expect(adjacentPrayerHistoryAnchor('2024-03-07','2024-03-07',7,-1)).toBe('2024-02-29');
  expect(adjacentPrayerHistoryAnchor('2024-11-04','2024-11-04',7,-1)).toBe('2024-10-28');
  expect(adjacentPrayerHistoryAnchor('2026-12-23','2026-12-23',7,1)).toBeNull();
 });
 it('rejects invalid/future dates and clamps calendar boundaries safely',()=>{
  for(const d of ['2026-12-24','2026-02-30','2025-2-03','0000-12-31','0001-01-29',''])expect(validPrayerHistoryAnchor(d,anchor)).toBe(false);
  expect(validPrayerHistoryAnchor('2025-02-03',anchor)).toBe(true);
  expect(adjacentPrayerHistoryAnchor('0001-02-03',anchor,30,-1)).toBe('0001-01-30');
  expect(adjacentPrayerHistoryAnchor('0001-01-30',anchor,30,-1)).toBeNull();
  expect(adjacentPrayerHistoryAnchor('9999-12-30','9999-12-31',30,1)).toBe('9999-12-31');
  expect(adjacentPrayerHistoryAnchor('2026-12-24',anchor,7,-1)).toBeNull();
 });
 it('reads only exact historical date commands and never converts task titles into history',()=>{
  expect(prayerHistoryIntent('Show my prayer history for 2026-11-22')).toEqual({kind:'open',window:7,anchor:'2026-11-22'});
  expect(prayerHistoryIntent('View my saved prayer records on 2024-02-29.')).toEqual({kind:'open',window:7,anchor:'2024-02-29'});
  expect(prayerHistoryIntent('Show my prayer history for 2026-02-30')).toEqual({kind:'clarify'});
  expect(prayerHistoryIntent('Show my prayer history for 2026-11-22 and mark Fajr')).toBeNull();
  expect(prayerHistoryIntent('Add task show my prayer history for 2026-11-22')).toBeNull();
 });
 it('preserves exact original dates in older bounded records and rejects a row from the latest period',()=>{
  const old={...row,occurrence_date:'2026-11-22',window_start:'2026-11-22T19:00:00Z',window_end:'2026-11-23T05:00:00Z',marked_at:'2026-11-23T01:00:00Z'};
  const parsed=parseSavedPrayerHistory([old],owner,'2026-11-22',zone,30)!;
  expect(parsed.days[29]).toMatchObject({day:'2026-11-22',rows:[{state:'marked_within'}]});
  expect(parseSavedPrayerHistory([old,row],owner,'2026-11-22',zone,30)).toBeNull();
 });
});
