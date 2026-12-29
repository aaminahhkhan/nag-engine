import {describe,expect,it} from 'vitest';
import {earlyDepartureCandidates,departureChoices,applyReviewedEarlyDeparture,recentEarlyEnds,restoreReviewedEarlyEnd,protectedOccurrence,protectedTimeBlocks,agendaTimeline,validProtectedTime,decodeProtectedTimes,planDayCheckIn,privateTaskWindowCheck,type ProtectedTime,type EarlyDepartureSeed} from '../src';
import {emptyMedicationStore} from '../src/planner/medication';
const today='2026-12-24',zone='Asia/Karachi',owner='fictional-owner';
const at=Date.parse(today+'T12:00:30+05:00');
const university:ProtectedTime={id:'uni',kind:'class',title:'University',day:today,time:'09:00',minutes:360,days:[4,5]};
const tuition:ProtectedTime={id:'tuition',kind:'work',title:'Tuition',day:today,time:'13:30',minutes:60,days:[4,5]};
const rest:ProtectedTime={id:'rest',kind:'rest',title:'Rest',day:today,time:'12:00',minutes:15};
const setup=(rows:ProtectedTime[]=[university,tuition,rest],when=at,day=today):EarlyDepartureSeed=>({owner,day,zone,checkedInAt:when,rows,candidate:earlyDepartureCandidates(rows,day,zone,when)[0]});
const save=(seed:EarlyDepartureSeed,now=seed.checkedInAt+1000)=>applyReviewedEarlyDeparture(seed.rows,seed,owner,seed.day,zone,now);
describe('review one actual early departure',()=>{
 it('only offers currently active class/work, and a duplicate title remains separate',()=>{
  const overlap={...university,id:'uni2',time:'10:00'},rows=[university,tuition,rest,overlap];
  expect(earlyDepartureCandidates(rows,today,zone,at).map(c=>c.source.id)).toEqual(['uni','uni2']);
  expect(earlyDepartureCandidates(rows,today,zone,Date.parse(today+'T08:00+05:00'))).toEqual([]);
  expect(earlyDepartureCandidates(rows,'2026-12-25',zone,at)).toEqual([]);
  expect(earlyDepartureCandidates(rows,today,'invalid-zone',at)).toEqual([]);
 });
 it('narrows a named departure to relevant candidates without mutating any saved windows',()=>{
  const concurrent=[university,{...tuition,time:'11:00',minutes:120},{...tuition,id:'work',title:'Other work',time:'11:30',minutes:90},{...university,id:'tutorial',title:'Evening tuition',time:'11:00',minutes:100}];
  const candidates=earlyDepartureCandidates(concurrent,today,zone,at);
  expect(departureChoices(candidates,'tuition').map(c=>c.source.id).sort()).toEqual(['tuition','tutorial']);
  expect(departureChoices(candidates,'academy')).toEqual([]);
  expect(departureChoices(candidates,'university').map(c=>c.source.id).sort()).toEqual(['tutorial','uni']);
  expect(departureChoices(candidates,'work').map(c=>c.source.id).sort()).toEqual(['tuition','work']);
  expect(departureChoices(candidates)).toEqual(candidates);
  expect(concurrent.every(row=>!row.earlyEnds)).toBe(true);
 });
 it('shortens only the exact occurrence and retains regular times, storage, and accurate timeline',()=>{
  const seed=setup(),next=save(seed)!;expect(next).not.toBe(seed.rows);expect(next[1]).toBe(tuition);expect(next[2]).toBe(rest);
  expect(next[0]).toMatchObject(university);expect(next[0].earlyEnds).toEqual([{date:today,kind:'class',clock:'09:00',plannedMinutes:360,elapsedMs:10830000,zone}]);
  expect(protectedOccurrence(next[0],zone,today)?.endsAt).toBe(new Date(at).toISOString());
  expect(protectedOccurrence(next[0],zone,'2026-12-25')?.endsAt).toBe('2026-12-25T10:00:00.000Z');
  expect(protectedTimeBlocks(next,new Date(at+1000),zone).filter(b=>b.id==='protected:uni:'+today)).toEqual([]);
  expect(agendaTimeline([],[],[],today,zone,next).find(r=>r.key==='personal:uni:'+today)).toMatchObject({time:'09:00',endTime:'12:00',duration:180,detail:'Protected · Class / university · ended early (this date only)'});
  expect(agendaTimeline([],[],[],today,zone,next).find(r=>r.key==='personal:uni:2026-12-25')).toMatchObject({time:'09:00',endTime:'15:00',duration:360});
  expect(decodeProtectedTimes(JSON.stringify({version:1,entries:next}))).toEqual(next);
  expect(earlyDepartureCandidates(next,today,zone,at)).toEqual([]);
 });
 it('restores only the exact reviewed date without altering other entries; stale correction fails',()=>{
  const seed=setup(),next=save(seed)!,record=next[0].earlyEnds![0];
  expect(recentEarlyEnds(next[0],today)).toEqual([record]);
  expect(restoreReviewedEarlyEnd(next,next[0],record,today)).toEqual(seed.rows);
  expect(restoreReviewedEarlyEnd(next,university,record,today)).toBeNull();
  expect(restoreReviewedEarlyEnd(next,next[0],{...record,elapsedMs:1},today)).toBeNull();
  expect(restoreReviewedEarlyEnd(next,next[0],record,'2026-12-26')).toBeNull();
 });
 it('releases work time after travel/rest, while the other commitments and future day still block',()=>{
  const seed=setup([university,tuition]),next=save(seed)!;
  const task={id:'study',title:'Study',status:'pending' as const,important:true,duration_min:20};
  const base={checkedInAt:new Date(at),now:new Date(at+1000),travel:20,rest:10,window:90,timeZone:zone};
  expect(planDayCheckIn([task],{...base,studyBlocks:protectedTimeBlocks(seed.rows,new Date(at),zone)}).kind).toBe('commitment');
  const plan=planDayCheckIn([task],{...base,studyBlocks:protectedTimeBlocks(next,new Date(at+1000),zone)});
  expect(plan).toMatchObject({kind:'proposal',startsAt:new Date(today+'T12:30:30+05:00'),endsAt:new Date(today+'T13:30+05:00'),choice:{kind:'task',task}});
  expect(privateTaskWindowCheck(today,'12:35',20,zone,[],seed.rows,emptyMedicationStore())).toMatch(/overlaps/);
  expect(privateTaskWindowCheck(today,'12:35',20,zone,[],next,emptyMedicationStore())).toBeNull();
  expect(privateTaskWindowCheck('2026-12-25','12:35',20,zone,[],next,emptyMedicationStore())).toMatch(/overlaps/);
 });
 it('refuses wrong owner, day/zone, changed snapshot, stale review, ended original, and altered input',()=>{
  const seed=setup();expect(applyReviewedEarlyDeparture(seed.rows,seed,'other',today,zone,at+1000)).toBeNull();
  expect(applyReviewedEarlyDeparture(seed.rows,seed,owner,today,'UTC',at+1000)).toBeNull();
  expect(applyReviewedEarlyDeparture([...seed.rows],seed,owner,today,zone,at+1000)).toBeNull();
  expect(save(seed,at-1)).toBeNull();expect(save(seed,at+30*60000+1)).toBeNull();
  expect(save({...seed,candidate:{...seed.candidate,endedAt:new Date(at-1000).toISOString()}})).toBeNull();
  const late=setup([university],Date.parse(today+'T14:59+05:00'));expect(save(late,Date.parse(today+'T15:01+05:00'))).toBeNull();
  const next=save(seed)!;expect(applyReviewedEarlyDeparture(next,seed,owner,today,zone,at+1000)).toBeNull();
 });
 it('handles an active previous-day work occurrence without shortening the next date; invalid proof is rejected',()=>{
  const night:ProtectedTime={id:'night',kind:'work',title:'Night work',day:'2026-12-23',time:'23:00',minutes:180,days:[3,4]};
  const when=Date.parse(today+'T00:30+05:00'),seed=setup([night],when),next=save(seed)!;expect(seed.candidate.date).toBe('2026-12-23');
  expect(protectedOccurrence(next[0],zone,'2026-12-23')?.endsAt).toBe(new Date(when).toISOString());
  expect(protectedOccurrence(next[0],zone,today)?.endsAt).toBe('2026-12-24T21:00:00.000Z');
  const proof=next[0].earlyEnds![0];expect(validProtectedTime({...night,earlyEnds:[{...proof,elapsedMs:0}]})).toBe(false);
  expect(validProtectedTime({...night,earlyEnds:[proof,proof]})).toBe(false);expect(validProtectedTime({...night,earlyEnds:[{...proof,zone:'bad-zone'}]})).toBe(false);
  expect(protectedOccurrence({...next[0],time:'22:00'},zone,'2026-12-23')?.endsAt).toBe('2026-12-23T20:00:00.000Z');
  expect(protectedOccurrence(next[0],'UTC','2026-12-23')?.endsAt).toBe('2026-12-24T00:30:00.000Z');
 });
});
