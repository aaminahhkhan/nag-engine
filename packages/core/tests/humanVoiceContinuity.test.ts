import {describe,expect,it} from 'vitest';
import {chatActionReply,conversationalReply,mergeChatVoiceHistory,readChatVoiceHistory,CHAT_VOICE_HISTORY_LIMIT,
 roomFirstPoke,roomDialogueForVisit,roomFurnitureReply,roomFurnitureStatus,roomFurnitureShouldSpeak,
 interactWithRoom,ROOM_LIVING_DEFAULT} from '../src';
import bank from '../src/content/lines.sus.json';

describe('conversation and room voice',()=>{
 it('never stores user text in authored reply rotation and resumes the least recent choice after reload',()=>{
  const voice={trust:80,intensity:3},first=conversationalReply('greeting',[],voice);
  const history=mergeChatVoiceHistory(['Private user note or task name'],[first]);
  expect(history).toEqual([first]);
  expect(conversationalReply('greeting',readChatVoiceHistory(JSON.stringify({version:1,lines:history})),voice)).not.toBe(first);
  expect(mergeChatVoiceHistory([first],[first]).length).toBe(1);
  expect(mergeChatVoiceHistory([],Array(300).fill(first)).length).toBeLessThanOrEqual(CHAT_VOICE_HISTORY_LIMIT);
  expect(()=>readChatVoiceHistory('damaged')).toThrow();
 });
 it('changes first room response by spot and familiarity without repeating recent lines',()=>{
  const first=roomFirstPoke('chair',0,0,20);
  expect(roomFirstPoke('chair',0,0,20,[first])).not.toBe(first);
  expect(roomFirstPoke('rug',0,0,20)).not.toBe(first);
  expect(roomFirstPoke('chair',1,0,80)).toBe('Oh. Back already?');
  expect(roomFirstPoke('chair',0,.999,80)).not.toBe(roomFirstPoke('chair',0,.999,20));
  const a=roomDialogueForVisit(0,2,80);
  expect(roomDialogueForVisit(0,2,80,[a.nudge]).nudge).not.toBe(a.nudge);
  expect(roomDialogueForVisit(0,2,80).exit).toBe('Out. I need a minute.');
 });
 it('furniture speech follows the resulting state, does not overwater, and is not forced on every switch',()=>{
  const off=interactWithRoom(ROOM_LIVING_DEFAULT,'lamp','2026-12-23');
  const on=interactWithRoom(off.state,'lamp','2026-12-23');
  expect(roomFurnitureReply('lamp',off,[])).not.toBe(roomFurnitureReply('lamp',on,[]));
  expect(roomFurnitureStatus('lamp',off)).toBe('Wall lamp off.');
  expect(roomFurnitureStatus('lamp',on)).toBe('Wall lamp lit.');
  const water=interactWithRoom(ROOM_LIVING_DEFAULT,'water-plant','2026-12-23');
  const repeated=interactWithRoom(water.state,'water-plant','2026-12-23');
  expect(repeated.changed).toBe(false);
  expect(roomFurnitureReply('water-plant',repeated,[])).toBe('It has had enough water today.');
  expect(roomFurnitureShouldSpeak(10000,9500,false,false)).toBe(false);
  expect(roomFurnitureShouldSpeak(10000,0,true,false)).toBe(false);
  expect(roomFurnitureShouldSpeak(10000,0,false,false)).toBe(true);
  expect(roomFurnitureShouldSpeak(10000,9500,true,true)).toBe(true);
 });
 it('varies factual task replies without inventing rewards or reminders',()=>{
  const done={kind:'task_done' as const,title:'Read notes'};
  const first=chatActionReply(done,[]);
  const second=chatActionReply(done,[first]);
  expect(second).not.toBe(first);
  expect(second).toContain('Read notes');
  expect(chatActionReply({kind:'task_created',title:done.title},[])).toContain('No reminder set');
  const rest=chatActionReply({kind:'rest'},[],{trust:80,intensity:3});
  expect(rest).toContain('haven’t moved anything');
  expect(chatActionReply({kind:'work_suggestion',title:done.title,minutes:25,restMinutes:10},[])).toContain('After 10 minutes for rest');
  expect(chatActionReply({kind:'batch_saved',count:1},[])).toContain('1 task');
 });
 it('has no template author notes, unknown substitutions, or praise accidentally assigned to edit loops',()=>{
  for(const [pool,lines] of Object.entries(bank.pools))for(const line of lines){
   expect(line).not.toMatch(/\*bot panel|\(accepted\)|\(second warning\)/i);
   const allowed=['task','title','thing','prayer','n',...(/^D6_(late|pattern)(_|$)/.test(pool)?['time']:[])];
   for(const token of line.matchAll(/\{([a-z]+)\}/g))expect(allowed).toContain(token[1]);
  }
  expect(bank.pools.C4.some(s=>/you got it done|made it off the list/i.test(s))).toBe(false);
 });
});
