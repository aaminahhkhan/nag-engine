import {describe,it,expect} from 'vitest';
import {careDay,careDuration,careEntriesValid,careSummary,decodeDailyCare,reviewedCareEntry,type CareEntry,type CareInput} from '../src/planner/dailyCare';
const now=new Date('2026-12-23T16:00:00+05:00'),zone='Asia/Karachi';
const voda:CareInput={kind:'water',day:'2026-12-23',time:'15:00',ml:'250'};
const sleep:CareInput={kind:'sleep',startDay:'2026-12-22',startTime:'23:00',wakeDay:'2026-12-23',wakeTime:'07:30'};
const entry=(input:CareInput,id:string,existing:CareEntry[]=[],tz=zone,at=now)=>{
 const result=reviewedCareEntry(input,tz,id,at,existing);
 if('error' in result)throw Error(result.error);return result.value;
};
describe('daily care log',()=>{
 it('counts explicit water rounds by entered day, including zero and correction without rewards',()=>{
   const a=entry(voda,'a'),b=entry({...voda,ml:'500',time:'15:10'},'b');
   expect(a).toMatchObject({kind:'water',ml:250,at:'2026-12-23T10:00:00.000Z',zone});
   expect(careSummary([a,b],'2026-12-23')).toEqual({waterMl:750,waterCount:2,sleepMinutes:0,sleepCount:0,mealCount:0});
   const corrected=entry({...voda,ml:'300'},'a',[a,b]);
   expect(careSummary([corrected,b],'2026-12-23').waterMl).toBe(800);
   expect(careSummary([],'2026-12-23').waterCount).toBe(0);
   expect(Object.keys(a)).not.toContain('xp');
 });
 it('rejects future, invalid, empty and ambiguous measurements',()=>{
   for(const input of [{...voda,ml:''},{...voda,ml:'0'},{...voda,ml:'2.5'},{...voda,ml:'999999'},{...voda,time:'17:00'},{...voda,day:'2026-02-30'}])
    expect(reviewedCareEntry(input,zone,'a',now,[])).toHaveProperty('error');
   expect(reviewedCareEntry({...voda,day:'2027-11-07',time:'01:30'},'America/New_York','a',new Date('2027-11-08T00:00Z'),[])).toHaveProperty('error');
 });
 it('allocates an overnight interval to wake date, allows adjacent naps, rejects overlap and end before start',()=>{
   const a=entry(sleep,'sleep1');
   expect(careDay(a)).toBe('2026-12-23');
   expect(careSummary([a],'2026-12-22').sleepMinutes).toBe(0);
   expect(careSummary([a],'2026-12-23').sleepMinutes).toBe(510);
   expect(careDuration(510)).toBe('8h 30m');
   expect(reviewedCareEntry({...sleep,startTime:'23:30'},zone,'different',now,[a])).toHaveProperty('error');
   expect(reviewedCareEntry({...sleep,startDay:'2026-12-23',startTime:'07:30',wakeTime:'09:00'},zone,'nap',now,[a])).toHaveProperty('value');
   expect(reviewedCareEntry({...sleep,wakeDay:'2026-12-22',wakeTime:'22:00'},zone,'different',now,[])).toHaveProperty('error');
   expect(reviewedCareEntry({...sleep,wakeTime:'17:00'},zone,'different',now,[])).toHaveProperty('error');
   expect(reviewedCareEntry({...sleep,startDay:'2026-12-20'},zone,'different',now,[])).toHaveProperty('error');
 });
 it('counts actual elapsed time through DST and rejects missing or repeated clocks',()=>{
   const a=entry({kind:'sleep',startDay:'2027-03-13',startTime:'23:00',wakeDay:'2027-03-14',wakeTime:'07:00'},'a',[],'America/New_York',new Date('2027-03-14T17:00Z'));
   const b=entry({kind:'sleep',startDay:'2027-11-06',startTime:'23:00',wakeDay:'2027-11-07',wakeTime:'07:00'},'b',[],'America/New_York',new Date('2027-11-07T17:00Z'));
   expect(careSummary([a],'2027-03-14').sleepMinutes).toBe(420);
   expect(careSummary([b],'2027-11-07').sleepMinutes).toBe(540);
   expect(reviewedCareEntry({kind:'sleep',startDay:'2027-03-14',startTime:'02:30',wakeDay:'2027-03-14',wakeTime:'07:00'},'America/New_York','a',new Date('2027-03-14T17:00Z'),[])).toHaveProperty('error');
 });
 it('never overwrites corrupt or inconsistent records and does not reinterpret a saved zone',()=>{
   const rows=[entry(voda,'a'),entry(sleep,'b')],raw=JSON.stringify({version:1,entries:rows});
   expect(decodeDailyCare(raw)).toEqual(rows);
   expect(decodeDailyCare(null)).toEqual([]);
   for(const damaged of ['{bad',JSON.stringify({version:2,entries:rows}),JSON.stringify({version:1,entries:[rows[0],rows[0]]}),JSON.stringify({version:1,entries:[{...rows[0],at:'2026-12-23T09:00:00.000Z'}]}),JSON.stringify({version:1,entries:[rows[1],{...rows[1],id:'c'}]})])
    expect(()=>decodeDailyCare(damaged)).toThrow();
   expect(careEntriesValid(rows)).toBe(true);
   expect(careSummary(decodeDailyCare(raw),'2026-12-23').sleepMinutes).toBe(510);
 });
});

import {careDateOffset,careHistoryWindow} from '../src/planner/dailyCare';
it('shows a bounded seven-date history with absent metrics unknown, retaining saved day and wake date',()=>{
 const rows=[entry(voda,'a'),entry(sleep,'b'),entry({...voda,day:'2026-12-19',ml:'150'},'c')];
 const history=careHistoryWindow(rows,'2026-12-23','2026-12-23')!;
 expect(history.startDay).toBe('2026-12-17');
 expect(history.days.map(d=>d.day)).toEqual(['2026-12-23','2026-12-22','2026-12-21','2026-12-20','2026-12-19','2026-12-18','2026-12-17']);
 expect(history.days[0]).toMatchObject({waterMl:250,waterCount:1,sleepMinutes:510,sleepCount:1});
 expect(history.days[1]).toMatchObject({waterMl:null,waterCount:0,sleepMinutes:null,sleepCount:0});
 expect(history.days[4]).toMatchObject({waterMl:150,waterCount:1,sleepMinutes:null,sleepCount:0});
 expect(history).toMatchObject({waterDays:2,sleepDays:1,waterMl:400,sleepMinutes:510});
 const otherZone=entry({kind:'water',day:'2026-12-22',time:'23:50',ml:'100'},'different-zone',[],'America/New_York');
 expect(otherZone).toMatchObject({kind:'water',at:'2026-12-23T04:50:00.000Z',day:'2026-12-22'});
 expect(careHistoryWindow([...rows,otherZone],'2026-12-23','2026-12-23')?.days[1]).toMatchObject({day:'2026-12-22',waterMl:100,sleepMinutes:null});
 expect(careHistoryWindow(rows,'2026-12-16','2026-12-23')).toMatchObject({waterDays:0,sleepDays:0,waterMl:null,sleepMinutes:null});
 expect(careHistoryWindow(rows,'2026-12-24','2026-12-23')).toBeNull();
 expect(careHistoryWindow([], 'bad','2026-12-23')).toBeNull();
 expect(careHistoryWindow([],'0000-01-04','2026-12-23')).toBeNull();
 expect(careDateOffset('2027-01-02',-6)).toBe('2026-12-27');
 expect(careDateOffset('2026-12-27',7)).toBe('2027-01-03');
 expect(careDateOffset('2026-02-30',1)).toBeNull();
 expect(careDateOffset('9999-12-31',1)).toBeNull();
 expect(careDateOffset('2026-12-23',8)).toBeNull();
});

it('records an explicit private meal without inferring intake or changing other records',()=>{
 const input:CareInput={kind:'meal',meal:'lunch',day:'2026-12-23',time:'13:15'};
 const a=entry(input,'meal-one'),water=entry(voda,'water-one'),b=entry({...input,meal:'snack',time:'15:45'},'meal-two',[a]);
 expect(a).toEqual({id:'meal-one',kind:'meal',meal:'lunch',day:'2026-12-23',time:'13:15',zone,at:'2026-12-23T08:15:00.000Z',recordedAt:now.toISOString()});
 expect(careSummary([a,water,b],'2026-12-23')).toEqual({waterMl:250,waterCount:1,sleepMinutes:0,sleepCount:0,mealCount:2});
 expect(careHistoryWindow([a,water,b],'2026-12-23','2026-12-23')).toMatchObject({mealDays:1,mealCount:2});
 expect(careHistoryWindow([a,water,b],'2026-12-23','2026-12-23')?.days[1].mealCount).toBe(0);
 expect(reviewedCareEntry(input,zone,'new',now,[a])).toHaveProperty('error');
 expect(reviewedCareEntry({...input,time:'13:20'},zone,'meal-one',now,[a])).toHaveProperty('value');
 for(const bad of [{...input,meal:'' as const},{...input,time:'17:00'},{...input,day:'2026-02-30'}])expect(reviewedCareEntry(bad,zone,'m',now,[])).toHaveProperty('error');
 expect(reviewedCareEntry({...input,day:'2027-11-07',time:'01:30'},'America/New_York','m',new Date('2027-11-08T00:00Z'),[])).toHaveProperty('error');
 expect(decodeDailyCare(JSON.stringify({version:1,entries:[a,water,b]}))).toEqual([a,water,b]);
 expect(()=>decodeDailyCare(JSON.stringify({version:1,entries:[a,{...a,id:'duplicate'}]}))).toThrow();
 expect(()=>decodeDailyCare(JSON.stringify({version:1,entries:[{...a,meal:'__proto__'}]}))).toThrow();
});

it('reads exact 14/30-date care windows across months with original wake days, unknowns and bounded dates',()=>{
 const rows=[entry(voda,'current'),entry(sleep,'overnight'),entry({...voda,day:'2026-12-10',ml:'100'},'fourteen-edge'),entry({...voda,day:'2026-11-24',ml:'375'},'thirty-edge'),entry({...voda,day:'2026-11-23',ml:'900'},'outside'),entry({kind:'meal',meal:'lunch',day:'2026-12-12',time:'12:45'},'meal')];
 const fourteen=careHistoryWindow(rows,'2026-12-23','2026-12-23',14)!;
 expect(fourteen.startDay).toBe('2026-12-10');expect(fourteen.days).toHaveLength(14);
 expect(fourteen).toMatchObject({waterMl:350,waterDays:2,sleepMinutes:510,sleepDays:1,mealDays:1,mealCount:1});
 expect(fourteen.days[13]).toMatchObject({day:'2026-12-10',waterMl:100,sleepMinutes:null});
 const month=careHistoryWindow(rows,'2026-12-23','2026-12-23',30)!;
 expect(month.startDay).toBe('2026-11-24');expect(month.days).toHaveLength(30);
 expect(month.days[29]).toMatchObject({day:'2026-11-24',waterMl:375,sleepMinutes:null});
 expect(month).toMatchObject({waterMl:725,waterDays:3,sleepMinutes:510,sleepDays:1,mealDays:1,mealCount:1});
 expect(month.days[1]).toMatchObject({waterMl:null,sleepMinutes:null,mealCount:0});
 expect(careHistoryWindow(rows,'2026-12-10','2026-12-23',14)).toMatchObject({startDay:'2026-11-27',waterMl:100,waterDays:1,sleepMinutes:null,mealCount:0});
 expect(careHistoryWindow(rows,'2026-12-24','2026-12-23',30)).toBeNull();
 expect(careHistoryWindow(rows,'2026-12-23','2026-12-23',31 as 30)).toBeNull();
});
