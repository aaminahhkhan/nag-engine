import {describe,it,expect} from 'vitest';
import {decodeDeviceChatHistory,deviceChatKey,displayOnlyChatRow,updateDeviceChatHistory,searchSavedChat,removeSavedChatRows,buildSavedChatTextCopy,CHAT_HISTORY_LIMIT,type DeviceChatHistory} from '../src/planner/deviceChatHistory';
import {accountKeysForDeletion} from '../src/planner/accountLocalStorage';
import {archiveDeviceKeys} from '../src/planner/accountArchive';
const owner='00000000-0000-4000-8000-000000000071',other='00000000-0000-4000-8000-000000000072';
const at=new Date('2026-12-24T00:00:00Z'),id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const empty:DeviceChatHistory={version:1,owner,messages:[],draft:''};
describe('explicit local chat copy',()=>{
 it('keeps only plain rows and bounded future messages; no recalled note content',()=>{
  const row=displayOnlyChatRow({from:'x',text:'Sensitive recalled note',recall:[{secret:'private'}]},id(1),at);
  expect(JSON.stringify(row)).not.toContain('Sensitive recalled note');expect(JSON.stringify(row)).not.toContain('secret');
  const long=displayOnlyChatRow({from:'you',text:'a'.repeat(5000)},id(2),at);
  expect(long.text.length).toBe(4000);expect(long.text).toContain('shortened');
  const rows=Array.from({length:130},(_,i)=>displayOnlyChatRow({from:'you',text:'message '+i},id(i+3),at));
  const actual=updateDeviceChatHistory(empty,[row,long,...rows,rows.at(-1)!],'draft');
  expect(actual.messages.length).toBe(CHAT_HISTORY_LIMIT);expect(actual.messages[0].text).toBe('message 10');
  expect(actual.draft).toBe('draft');expect(decodeDeviceChatHistory(JSON.stringify(actual),owner)).toEqual(actual);
  expect(decodeDeviceChatHistory(JSON.stringify(actual),other)).toBeNull();
  expect(decodeDeviceChatHistory(JSON.stringify({...actual,messages:[{...row,recall:[]}]}),owner)).toBeNull();
  expect(decodeDeviceChatHistory(JSON.stringify({...actual,messages:[row,row]}),owner)).toBeNull();
  expect(decodeDeviceChatHistory('bad copy',owner)).toBeNull();
 });
 it('supports exact account deletion and separate opt-in export only',()=>{
  const keys=[deviceChatKey(owner),deviceChatKey(other),'@lifequest/planner-memory/v1/'+owner];
  expect(accountKeysForDeletion(owner,keys)).toEqual([keys[0],keys[2]].sort());
  expect(archiveDeviceKeys(owner,'device-chat',keys)).toEqual([keys[0]]);
  expect(archiveDeviceKeys(owner,'device-plans',keys)).toEqual([keys[2]]);
 });
});

describe('private saved-chat search and selected removal',()=>{
 const rows=[
  displayOnlyChatRow({from:'you',text:'Ｈｅｙ [X]'},id(10),new Date('2026-12-23T23:30:00Z')),
  displayOnlyChatRow({from:'x',text:'Hey [X]'},id(11),new Date('2026-12-24T00:00:00Z')),
  displayOnlyChatRow({from:'you',text:'Hey [X]'},id(12),new Date('2026-12-24T00:00:00Z')),
  displayOnlyChatRow({from:'you',text:'Hey X'},id(13),new Date('2026-12-24T00:01:00Z')),
 ];
 const state={...empty,messages:rows,draft:'Private unchanged'};
 it('searches literal normalized text, sender and exact profile date, newest first',()=>{
  expect(searchSavedChat(rows,{text:' hey [x] ',sender:'all'},'UTC').map(r=>r.id)).toEqual([id(12),id(11),id(10)]);
  expect(searchSavedChat(rows,{text:'[X]',sender:'you',day:'2026-12-24'},'UTC').map(r=>r.id)).toEqual([id(12)]);
  expect(searchSavedChat(rows,{text:'[X]',sender:'you',day:'2026-12-24'},'Asia/Karachi').map(r=>r.id)).toEqual([id(12),id(10)]);
  expect(searchSavedChat(rows,{text:'[X]',sender:'x'},'UTC').map(r=>r.id)).toEqual([id(11)]);
  expect(searchSavedChat(rows,{text:'.*',sender:'all'},'UTC')).toEqual([]);
  for(const day of ['2026-02-30','tomorrow'])expect(searchSavedChat(rows,{text:'',sender:'all',day},'UTC')).toEqual([]);
  expect(searchSavedChat(rows,{text:'',sender:'all',day:'2026-12-24'},'bad-zone')).toEqual([]);
  expect(searchSavedChat(rows,{text:'a'.repeat(161),sender:'all'},'UTC')).toEqual([]);
 });
 it('deletes only reviewed IDs, not matching text; preserves other rows and draft',()=>{
  const changed=removeSavedChatRows(state,[id(12),id(10)]);
  expect(changed).toEqual({...state,messages:[rows[1],rows[3]]});
  expect(state.messages).toEqual(rows);
  for(const ids of [[],[id(12),id(12)],[id(12),id(99)],['invalid']])expect(removeSavedChatRows(state,ids)).toBeNull();
  expect(decodeDeviceChatHistory(JSON.stringify(changed),owner)).toEqual(changed);
 });
});

describe('reviewed display-only chat text copy',()=>{
 const rows=[
  displayOnlyChatRow({from:'you',text:'One private line\nSecond line',},id(17),new Date('2026-12-23T23:30:00Z')),
  displayOnlyChatRow({from:'x',text:'Never include this nonselected line'},id(18),at),
  displayOnlyChatRow({from:'x',text:'A recalled secret',recall:[{note:'hidden'}]},id(19),at),
  displayOnlyChatRow({from:'you',text:'A separate selected reply'},id(20),at),
 ];
 it('exports exact selected rows chronologically; no identifiers, draft, or hidden recalled text',()=>{
  const copy=buildSavedChatTextCopy(rows,[id(20),id(19),id(17)],'Asia/Karachi')!;
  expect(copy.filename).toBe('lifequest-saved-chat-2026-12-24.txt');
  expect(copy.rows.map(row=>row.id)).toEqual([id(17),id(19),id(20)]);
  expect(copy.text).toContain('One private line\nSecond line');
  expect(copy.text).toContain('This reply used a private memory note and was not saved here.');
  expect(copy.text).toContain('2026-12-23T23:30:00.000Z');
  expect(copy.text.indexOf('One private line')).toBeLessThan(copy.text.indexOf('A separate selected reply'));
  for(const forbidden of ['Never include','A recalled secret','hidden',owner,id(17),id(20)])expect(copy.text).not.toContain(forbidden);
  expect(copy.rows[0]).not.toBe(rows[0]);
 });
 it('rejects invalid zone, missing, duplicate, excessive or malformed rows and ids',()=>{
  for(const ids of [[],[id(17),id(17)],[id(99)],['invalid'],Array.from({length:21},(_,i)=>id(i))])expect(buildSavedChatTextCopy(rows,ids,'UTC')).toBeNull();
  expect(buildSavedChatTextCopy(rows,[id(17)],'bad-zone')).toBeNull();
  expect(buildSavedChatTextCopy([...rows,rows[0]],[id(17)],'UTC')).toBeNull();
  expect(buildSavedChatTextCopy([{...rows[0],at:'bad'}],[id(17)],'UTC')).toBeNull();
  const untrusted={...rows[0],recall:[]};expect(buildSavedChatTextCopy([untrusted],[id(17)],'UTC')).toBeNull();
 });
});
