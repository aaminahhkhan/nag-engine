import {describe,it,expect} from 'vitest';
import {agendaTimeline,weeklyOverview,protectedTimeBlocks,privateTaskWindowCheck,emptyMedicationStore,type ProtectedTime} from '../src';

const today='2026-12-23',zone='UTC';
const overnight:ProtectedTime={id:'overnight',kind:'sleep',title:'Sleep before class',day:'2026-12-24',time:'22:30',minutes:480};
const exam:ProtectedTime={id:'exam',kind:'exam',title:'Remote exam',day:'2026-12-25',time:'03:00',minutes:180,examZone:'Asia/Karachi'};
const snapshot=JSON.stringify([overnight,exam]);
describe('overnight protected calendar projection',()=>{
 it('shows both dates in the timeline and exact X overview, but retains one underlying occurrence',()=>{
  const rows=agendaTimeline([],[],[],today,zone,[overnight,exam]);
  expect(rows.filter(r=>r.protectedId==='overnight')).toMatchObject([
   {day:'2026-12-24',time:'22:30',endTime:'24:00',duration:90,detail:'Protected · Sleep · continues next date'},
   {day:'2026-12-25',time:'00:00',endTime:'06:30',duration:390,detail:'Protected · Sleep · continues from 2026-12-24'}
  ]);
  expect(rows.filter(r=>r.protectedId==='exam')).toMatchObject([
   {day:'2026-12-24',time:'22:00',endTime:'24:00',duration:120,protectedKind:'exam'},
   {day:'2026-12-25',time:'00:00',endTime:'01:00',duration:60,protectedKind:'exam'}
  ]);
  expect(new Set(rows.map(r=>r.key)).size).toBe(rows.length);
  const week=weeklyOverview([],[],[overnight,exam],today,zone);
  expect(week[2].protectedWindows).toBe(2);
  expect(week[2].entries.map(r=>r.protectedId).sort()).toEqual(['exam','overnight']);
  expect(weeklyOverview([],[],[overnight,exam],'2026-12-25',zone)[0].entries).toEqual(week[2].entries);
  expect(protectedTimeBlocks([overnight,exam],new Date(today+'T11:00Z'),zone)).toHaveLength(2);
  expect(privateTaskWindowCheck('2026-12-25','05:00',30,zone,[],[overnight,exam],emptyMedicationStore())).toMatch(/overlaps/);
  expect(privateTaskWindowCheck('2026-12-25','07:00',30,zone,[],[overnight,exam],emptyMedicationStore())).toBeNull();
  expect(JSON.stringify([overnight,exam])).toBe(snapshot);
 });
 it('does not create a zero-length continuation when the original ends at midnight',()=>{
  const rows=agendaTimeline([],[],[],today,zone,[{...overnight,minutes:90}]);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({day:'2026-12-24',time:'22:30',endTime:'24:00',duration:90});
 });
 it('keeps separate recurring occurrences, respects a date exception and real DST elapsed minutes',()=>{
  const entry:ProtectedTime={...overnight,day:'2027-03-13',time:'23:00',minutes:480,days:[6,7],
   cancelledDates:[{date:'2027-03-14',kind:'sleep',fromDay:'2027-03-13',clock:'23:00',minutes:480,days:[6,7]}]};
  const rows=agendaTimeline([],[],[],'2027-03-13','America/New_York',[entry]);
  expect(rows.filter(r=>r.day<='2027-03-15')).toMatchObject([
   {day:'2027-03-13',time:'23:00',endTime:'24:00',duration:60},
   {day:'2027-03-14',time:'00:00',endTime:'08:00',duration:420}
  ]);
 });
 it('uses the actual first clock after a skipped midnight rather than inventing 00:00',()=>{
  const entry:ProtectedTime={...overnight,day:'2027-03-13',time:'23:00',minutes:180};
  // Cuba springs from 23:59 to 01:00 on the second Sunday of March.
  const rows=agendaTimeline([],[],[],'2027-03-13','America/Havana',[entry]);
  expect(rows).toMatchObject([
   {day:'2027-03-13',time:'23:00',endTime:'24:00',duration:60},
   {day:'2027-03-14',time:'01:00',endTime:'03:00',duration:120}
  ]);
 });
});
