import {describe,expect,it} from 'vitest';
import {parsePrayerTodayRows,prayerTodayIntent,prayerTodayView,prayerWindowTiming,PRAYER_ORDER} from '../src';
const owner='owner-a',today='2026-12-23',prior='2026-12-22',zone='UTC';
const times=[['05:00','06:30'],['12:00','15:00'],['15:00','18:00'],['18:00','19:30'],['19:30','05:00']];
const dayRows=(day:string)=>PRAYER_ORDER.map((prayer,i)=>({id:day+'-'+prayer,user_id:owner,prayer,occurrence_date:day,window_start:day+'T'+times[i][0]+':00Z',window_end:(i===4?(day===prior?today:'2026-12-24'):day)+'T'+times[i][1]+':00Z',status:'pending',marked_at:null,within_window:null}));
const records=[...dayRows(today),...dayRows(prior)],parse=(rows:unknown=records)=>parsePrayerTodayRows(rows,owner,today,zone);
describe('explicit saved prayer time questions',()=>{
 it('recognizes named times and user spelling, current, next and today without marks',()=>{
  for(const s of ['Is it time for esha?','Is it time for esha or not?','Has Isha started yet?','When does Isha end?'])expect(prayerTodayIntent(s)).toEqual({kind:'named',prayer:'isha',date:'current'});
  for(const s of ['What time is Isha today?','Isha prayer time','When is esha?'])expect(prayerTodayIntent(s)).toEqual({kind:'named',prayer:'isha',date:'today'});
  expect(prayerTodayIntent('when is zuhr')).toEqual({kind:'named',prayer:'dhuhr',date:'today'});
  expect(prayerTodayIntent('What’s the next prayer?')).toEqual({kind:'next'});
  expect(prayerTodayIntent('Is it prayer time?')).toEqual({kind:'current'});
  expect(prayerTodayIntent('Show today’s prayer times')).toEqual({kind:'today'});
  for(const s of ['Mark Isha done','Remind me for Isha','What time is Isha tomorrow?','Isha','When is Isha and remind me','Is it time for Isha if I travel?','Show my prayer history','I prayed Isha','what time is my maths class','constructor time','when is __proto__'])expect(prayerTodayIntent(s)).toBeNull();
 });
 it('uses saved times and different previous-date Isha, irrespective of a mark',()=>{
  const source=parse()!;
  expect(source.dayComplete).toBe(true);expect(source.rows.length).toBe(5);
  const carry=prayerTodayView(source,{kind:'named',prayer:'isha',date:'current'},new Date(today+'T02:00:00Z'))!;
  expect(carry.named?.day).toBe(prior);expect(prayerTodayView(source,{kind:'named',prayer:'isha',date:'today'},new Date(today+'T02:00:00Z'))?.named?.day).toBe(today);expect(carry.active?.prayer).toBe('isha');expect(carry.next?.prayer).toBe('fajr');
  const atBoundary=prayerTodayView(source,{kind:'current'},new Date(today+'T05:00:00Z'))!;
  expect(atBoundary.active?.prayer).toBe('fajr');expect(atBoundary.next?.prayer).toBe('dhuhr');
  const daytime=prayerTodayView(source,{kind:'named',prayer:'isha',date:'current'},new Date(today+'T11:00:00Z'))!;
  expect(daytime.named?.day).toBe(today);expect(prayerWindowTiming(daytime.named!,new Date(today+'T11:00:00Z'))).toBe('upcoming');
  const marked=records.map(r=>r.prayer==='isha'&&r.occurrence_date===today?{...r,status:'done',marked_at:today+'T19:45:00Z',within_window:true}:r);
  const view=prayerTodayView(parse(marked)!,{kind:'named',prayer:'isha',date:'current'},new Date(today+'T20:00:00Z'))!;
  expect(view.active?.prayer).toBe('isha');expect(view.active?.state).toBe('marked_within');expect(view.next).toBeNull();
  expect(prayerTodayView(source,{kind:'today'},new Date('2026-12-24T00:00:00Z'))).toBeNull();
 });
 it('refuses foreign, duplicate, wrong date, malformed and overlapping windows',()=>{
  expect(parse([{...records[0],user_id:'wrong'},...records.slice(1)])).toBeNull();
  expect(parse([...records.slice(0,9),records[0]])).toBeNull();
  expect(parse([{...records[0],window_start:'2026-12-22T05:00:00Z'},...records.slice(1)])).toBeNull();
  expect(parse([{...records[0],window_end:today+'T13:00:00Z'},...records.slice(1)])).toBeNull();
  expect(parse([{...records[0],marked_at:today+'T05:30:00Z'},...records.slice(1)])).toBeNull();
 });
 it('withholds incomplete current timetable but keeps verified prior carryover separate',()=>{
  const source=parse(records.slice(1))!;
  expect(source.dayComplete).toBe(false);expect(source.rows).toEqual([]);expect(source.carry?.day).toBe(prior);
  const view=prayerTodayView(source,{kind:'current'},new Date(today+'T03:00:00Z'))!;
  expect(view.active?.day).toBe(prior);expect(view.next).toBeNull();
  const noPrior=parse(records.slice(0,5))!;
  expect(noPrior.priorKnown).toBe(false);expect(noPrior.carry).toBeNull();
 });
 it('uses profile date even before UTC midnight in Asia/Karachi',()=>{
  const localRows=records.map(row=>({...row,window_start:new Date(Date.parse(row.window_start)-5*3600000).toISOString(),window_end:new Date(Date.parse(row.window_end)-5*3600000).toISOString()}));
  const source=parsePrayerTodayRows(localRows,owner,today,'Asia/Karachi')!;
  const view=prayerTodayView(source,{kind:'named',prayer:'isha',date:'current'},new Date(prior+'T21:00:00Z'))!;
  expect(view.named?.day).toBe(prior);expect(view.next?.prayer).toBe('fajr');
  expect(view.next?.start).toBe(today+'T00:00:00.000Z');
  expect(prayerTodayView(source,{kind:'named',prayer:'isha',date:'today'},new Date(prior+'T21:00:00Z'))?.named?.day).toBe(today);
 });
 it('expires before the next real boundary and never guesses a future day',()=>{
  const view=prayerTodayView(parse()!,{kind:'next'},new Date(today+'T11:59:55Z'))!;
  expect(view.validUntil).toBe(Date.parse(today+'T12:00:00Z'));
  expect(view.next?.prayer).toBe('dhuhr');
  expect(prayerTodayView(parse()!,{kind:'today'},new Date(today+'T11:00:00Z'))?.validUntil).toBe(Date.parse(today+'T11:02:00Z'));
 });
});
