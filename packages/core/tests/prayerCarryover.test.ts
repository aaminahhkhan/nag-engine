import {describe,expect,it} from 'vitest';
import {prayerVisibleOnDay,type PrayerOccurrenceItem} from '../src/prayers/prayerSchedule';
import {agendaTimeline} from '../src/planner/agendaTimeline';
import {prayerDetector} from '../src/rules/detectors/prayerDetector';
import {nagTargetStillRelevant} from '../src/home/nagPresentation';
import type {Event,UserState,Nag} from '../src/rules/types';
import {DEFAULT_RULES_CONFIG} from '../src/rules/config';
const day='2026-12-23',prior='2026-12-22',zone='Asia/Karachi';
const item:PrayerOccurrenceItem={id:'prior-isha',prayer:'isha',occurrence_date:prior,window_start:'2026-12-22T14:00:00Z',window_end:'2026-12-23T00:10:00Z',status:'pending',marked_at:null,within_window:null,xp_awarded:0,coins_awarded:0};
const current={...item,id:'current-isha',occurrence_date:day,window_start:'2026-12-23T14:00:00Z',window_end:'2026-12-24T00:10:00Z'};
const state={timezone:zone} as UserState;
describe('previous-night Isha identity',()=>{
 it('includes only a previous Isha ending on this profile day, alongside the exact current day',()=>{
   expect(prayerVisibleOnDay(item,day,zone)).toBe(true);
   expect(prayerVisibleOnDay({...item,prayer:'fajr'},day,zone)).toBe(false);
   expect(prayerVisibleOnDay({...item,window_end:'2026-12-22T18:00:00Z'},day,zone)).toBe(false);
   expect(prayerVisibleOnDay(item,'2026-12-24',zone)).toBe(false);
   expect(prayerVisibleOnDay(current,day,zone)).toBe(true);
   const rows=agendaTimeline([],[],[item,current],day,zone);
   expect(rows.map(r=>[r.title,r.prayerId,r.day,r.time,r.endTime])).toEqual([
     ['Last night’s Isha','prior-isha',day,'00:00','05:10'],['Isha','current-isha',day,'19:00','05:10']]);
 });
 it('uses the actual prior date for missed-window nudges, suppresses duplicates and clears after actual completion',()=>{
   const early=new Date('2026-12-23T00:20:00Z'),late=new Date('2026-12-23T00:26:00Z');
   expect(prayerDetector([],state,early,DEFAULT_RULES_CONFIG,{prayers:[item,current]})).toHaveLength(0);
   const signals=prayerDetector([],state,late,DEFAULT_RULES_CONFIG,{prayers:[item,current]});
   const signal=signals.find(s=>s.detector==='prayer_window_passed')!;
   expect(signal.data).toMatchObject({prayer:'last night’s Isha',prayer_key:'isha',prayer_date:prior,reminder_key:JSON.stringify(['prayer','isha',prior])});
   expect(prayerDetector([],state,late,DEFAULT_RULES_CONFIG,{prayers:[item,current],rule_history:[{rule_id:'E3_prayer_window_passed',fired_at:late,prayer:'isha',prayer_date:prior}]})).toHaveLength(0);
   const nag={rule_id:'E3_prayer_window_passed',prayer:'isha',prayer_date:prior} as Nag;
   expect(nagTargetStillRelevant(nag,[],[item,current],late,zone)).toBe(true);
   expect(nagTargetStillRelevant(nag,[],[{...item,status:'done'},current],late,zone)).toBe(false);
   expect(nagTargetStillRelevant(nag,[],[current],late,zone)).toBe(false);
 });
 it('never mistakes four current-day late marks plus last night’s Isha for all five on one day',()=>{
   const at=new Date('2026-12-23T15:00:00Z');
   const events=['fajr','dhuhr','asr','maghrib','isha'].map(prayer=>({type:'prayer_marked',screen:'home',occurred_at:at.toISOString(),payload:{prayer,early:false,within_window:false,occurrence_date:prayer==='isha'?prior:day}})) as Event[];
   expect(prayerDetector(events,state,at,DEFAULT_RULES_CONFIG).find(s=>s.detector==='prayer_all_five_outside')).toBeUndefined();
   events[4].payload.occurrence_date=day;
   expect(prayerDetector(events,state,at,DEFAULT_RULES_CONFIG).find(s=>s.detector==='prayer_all_five_outside')?.data.count).toBe(5);
 });
});
