import {describe,it,expect} from 'vitest';
import {decodeDeviceChatHistory,deviceChatKey,displayOnlyChatRow,updateDeviceChatHistory,CHAT_HISTORY_LIMIT,type DeviceChatHistory} from '../src/planner/deviceChatHistory';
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
