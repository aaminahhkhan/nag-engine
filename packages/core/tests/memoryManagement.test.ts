import {describe,it,expect} from 'vitest';
import {parseMemoryManagement,memoryManagementChoices,makeMemoryManagementSeed,verifyMemoryManagement,applyMemoryManagement,privateMemoryHistoryDraft,isPrivateMemoryText,plannerRestPreference,selectMemory,type MemoryEntry} from '../src';
const owner='00000000-0000-4000-8000-000000000071',day='2026-12-23',zone='UTC';
const study:MemoryEntry={id:'a',text:'Private quiet revision note',scope:'study',kind:'preference',updatedAt:'2026-12-22T12:00:00Z',expiresOn:null,useInChat:true};
const rest:MemoryEntry={...study,id:'b',scope:'rest',plannerRestMinutes:15,updatedAt:'2026-12-22T14:00:00Z'};
const other:MemoryEntry={...study,id:'c',scope:'routine',text:'Private routine note',useInChat:false};
const rows=[study,rest,other],pause={action:'pause' as const,text:study.text};
describe('explicit private memory management',()=>{
 it('parses and redacts exact commands and malformed private prefixes even while typing',()=>{
  expect(parseMemoryManagement('Forget memory for rest: Private quiet revision note')).toEqual({kind:'review',request:{action:'forget',text:study.text,scope:'rest'}});
  expect(parseMemoryManagement('Pause memory in chat: Private quiet revision note')).toEqual({kind:'review',request:pause});
  expect(parseMemoryManagement('Stop using memory: Private quiet revision note')).toEqual({kind:'review',request:pause});
  expect(parseMemoryManagement('Forget it')).toBeNull();expect(privateMemoryHistoryDraft('Forget it')).toBe('Forget it');
  for(const text of ['Forget memory','Pause memory in chat:','Stop using memory malformed','Forget saved note: '+other.text,'Forget memory: '+study.text]){
   expect(isPrivateMemoryText(text)).toBe(true);expect(privateMemoryHistoryDraft(text)).toBe('');
  }
  expect(parseMemoryManagement('Forget memory')).toEqual({kind:'clarify'});
 });
 it('matches exact normalized text not a fuzzy topic, preserves duplicate choices and explicit scope',()=>{
  expect(memoryManagementChoices(rows,pause).map(n=>n.id)).toEqual(['b','a']);
  expect(memoryManagementChoices(rows,{...pause,text:'  PRIVATE   quiet revision note '}).length).toBe(2);
  expect(memoryManagementChoices(rows,{...pause,text:'quiet revision'})).toEqual([]);
  expect(memoryManagementChoices(rows,{...pause,scope:'study'})).toEqual([study]);
  expect(memoryManagementChoices(rows,{action:'pause',text:other.text})).toEqual([]);
  expect(memoryManagementChoices(rows,{action:'forget',text:other.text})).toEqual([other]);
 });
 it('pauses only a selected note, retains rest precedence and metadata, and isolates allowed recall',()=>{
  const seed=makeMemoryManagementSeed(rows,pause,owner,day,zone)!;
  const next=applyMemoryManagement(seed,rest,rows,owner,day,zone)!;
  expect(next).toEqual([study,{...rest,useInChat:false},other]);expect(next[0]).toBe(study);expect(next[2]).toBe(other);
  expect(plannerRestPreference(next,day)).toBe(15);
  expect(selectMemory(next,'rest',day)).toEqual([]);expect(selectMemory(next,'study',day)).toEqual([study]);
  expect(applyMemoryManagement(seed,rest,next,owner,day,zone)).toBeNull();
 });
 it('forgets an exact private or expired note only and rejects foreign scope, choices and stale entire snapshot',()=>{
  const expired={...other,id:'d',kind:'temporary' as const,expiresOn:'2026-12-22',useInChat:true};
  const library=[...rows,expired],req={action:'forget' as const,text:other.text},seed=makeMemoryManagementSeed(library,req,owner,day,zone)!;
  expect(seed.choices).toHaveLength(2);
  expect(applyMemoryManagement(seed,expired,library,owner,day,zone)).toEqual(rows);
  expect(applyMemoryManagement(seed,other,library,owner,day,zone)).toEqual([study,rest,expired]);
  expect(applyMemoryManagement(seed,study,library,owner,day,zone)).toBeNull();
  expect(applyMemoryManagement(seed,{...other,text:'altered'},library,owner,day,zone)).toBeNull();
  for(const [o,d,z] of [['foreign',day,zone],[owner,'2026-12-24',zone],[owner,day,'Asia/Karachi']])expect(verifyMemoryManagement(seed,library,o,d,z)).toBe(false);
  expect(verifyMemoryManagement(seed,[{...study,text:'Peer changed'},rest,other,expired],owner,day,zone)).toBe(false);
  expect(makeMemoryManagementSeed([study,study],pause,owner,day,zone)).toBeNull();
  expect(memoryManagementChoices(library,{action:'pause',text:other.text})).toEqual([expired]);
 });
});
