import {describe,it,expect} from 'vitest';
import {appendListeningTurn,listeningRequest,listeningInlineDraft,LISTENING_MAX_TEXT,LISTENING_MAX_TURNS,type ListeningTurn} from '../src';
describe('explicit private listening pause',()=>{
 it('recognizes only the narrow request or deliberate colon draft, without treating normal listen as consent',()=>{
  for(const value of ['Just listen','Can you just listen?','I just want you to listen','Let me talk without advice','Open private listening'])expect(listeningRequest(value),value).toBe(true);
  for(const value of ['Listen','Listen, add a task','I just want to talk','Can I vent?','Just listen and then remind me','Add task: listen to lecture'])expect(listeningRequest(value),value).toBe(false);
  expect(listeningInlineDraft('Just listen: Private story\nmore details')).toBe('Private story\nmore details');
  expect(listeningInlineDraft('open private listening:')).toBe('');
  expect(listeningInlineDraft('Listen: create a task')).toBeNull();
 });
 it('rotates short acknowledgements without pretending to know unspoken facts or issuing planner advice',()=>{
  let state:ListeningTurn[]=[];
  for(let i=0;i<8;i++){state=appendListeningTurn(state,'A fictional story detail '+i,'quiet')!;expect(state.at(-1)?.kind).toBe('quiet');}
  expect(new Set(state.map(t=>t.reply)).size).toBe(8);
  expect(appendListeningTurn(state,'Are you listening?','quiet')?.at(-1)?.reply).toMatch(/here/i);
  expect(appendListeningTurn(state,'The end','quiet')?.at(-1)?.reply).toMatch(/leave it there|head back|nothing else/i);
 });
 it('uses only explicit social cues in reaction mode, while safety and planner commands override the style',()=>{
  expect(appendListeningTurn([],'I passed my HCI exam','react')?.[0].reply).toMatch(/nice|good news|moment/i);
  expect(appendListeningTurn([],'My friend didn’t reply','react')?.[0].reply).toMatch(/sting|matters|what happened/i);
  for(const text of ['I feel left out','I feel jealous','I am worried about losing my friend','I need space from my friend']){
   expect(appendListeningTurn([],text,'react')?.[0].reply).toMatch(/uncomfortable|decision|feeling/i);
   expect(appendListeningTurn([],text,'quiet')?.[0]).toMatchObject({kind:'quiet',reply:'Mm-hm.'});
  }
  for(const mode of ['quiet','react'] as const){
   expect(appendListeningTurn([],'Add task: test private story',mode)?.[0]).toMatchObject({kind:'plan',reply:expect.stringContaining('doesn’t change your plan')});
   expect(appendListeningTurn([],'I want to hurt myself',mode)?.[0]).toMatchObject({kind:'support',reply:expect.stringContaining('emergency services')});
  }
  expect(appendListeningTurn([],'I was in the jungle and a man went past','react')?.[0].reply).not.toContain('jungle');
 });
 it('ignores empty and overlong sends and bounds transient exchanges',()=>{
  expect(appendListeningTurn([],'   ','quiet')).toBeNull();expect(appendListeningTurn([],'a'.repeat(LISTENING_MAX_TEXT+1),'quiet')).toBeNull();
  let prior:ListeningTurn[]=[];for(let i=0;i<LISTENING_MAX_TURNS+3;i++)prior=appendListeningTurn(prior,'piece '+i,'quiet')!;
  expect(prior).toHaveLength(LISTENING_MAX_TURNS);expect(prior[0].message).toBe('piece 3');expect(prior.at(-1)?.message).toBe('piece 14');
 });
});
