import {describe,it,expect} from 'vitest';
import {decodeDeviceChatHistory,deviceChatKey,displayOnlyChatRow,updateDeviceChatHistory,searchSavedChat,removeSavedChatRows,CHAT_HISTORY_LIMIT,type DeviceChatHistory} from '../src/planner/deviceChatHistory';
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
