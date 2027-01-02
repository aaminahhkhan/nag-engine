import {describe,it,expect} from 'vitest';
import {checkedPrayerTimings,prayerLocationChoice,prayerZonesMatch} from '../src/prayers/prayerLocation';
const times={TimeZone:'Asia/Karachi',Fajr:'05:10',Sunrise:'07:00',Dhuhr:'12:00',Asr:'15:25',Maghrib:'17:15',Isha:'18:45',NextFajr:'05:11'};
describe('reviewed prayer location',()=>{
 it('requires both explicit finite coordinates and supported options, preserving zero and rounding negatives',()=>{
   expect(prayerLocationChoice('31.4504','73.135',1,1)).toEqual({lat:31.45,lng:73.14,method:1,school:1});
   expect(prayerLocationChoice('0','-74.125',2,0)).toEqual({lat:0,lng:-74.13,method:2,school:0});
   for(const [lat,lng] of [['','73'],['31',' '],['91','5'],['31','181'],['Infinity','0'],['0x10','1'],['3e1','3']])
     expect(prayerLocationChoice(lat,lng,1,1)).toBeNull();
   expect(prayerLocationChoice('31','73',88,1)).toBeNull();
   expect(prayerLocationChoice('31','73',1,2)).toBeNull();
 });
 it('rejects missing sunrise or next Fajr, invalid clocks, dates and mismatched zone',()=>{
   expect(checkedPrayerTimings(times,'2026-12-23','Asia/Karachi')).toEqual(times);
   expect(checkedPrayerTimings({...times,Sunrise:undefined},'2026-12-23','Asia/Karachi')).toBeNull();
   expect(checkedPrayerTimings({...times,NextFajr:undefined},'2026-12-23','Asia/Karachi')).toBeNull();
   expect(checkedPrayerTimings({...times,Asr:'24:00'},'2026-12-23','Asia/Karachi')).toBeNull();
   expect(checkedPrayerTimings({...times,Asr:'11:00'},'2026-12-23','Asia/Karachi')).toBeNull();
   expect(checkedPrayerTimings(times,'2026-02-30','Asia/Karachi')).toBeNull();
   expect(checkedPrayerTimings(times,'2026-12-23','America/New_York')).toBeNull();
   expect(prayerZonesMatch('Etc/UTC','UTC')).toBe(true);
 });
 it('rejects DST missing/repeated times and keeps actual next day Fajr',()=>{
   expect(checkedPrayerTimings({...times,TimeZone:'America/New_York',Fajr:'02:30'},'2027-03-14','America/New_York')).toBeNull();
   expect(checkedPrayerTimings({...times,TimeZone:'America/New_York',Fajr:'01:30'},'2027-11-07','America/New_York')).toBeNull();
   expect(checkedPrayerTimings({...times,TimeZone:'America/New_York',NextFajr:'02:30'},'2027-03-13','America/New_York')).toBeNull();
   expect(checkedPrayerTimings({...times,TimeZone:'America/New_York'},'2027-03-13','America/New_York')).not.toBeNull();
 });
});
