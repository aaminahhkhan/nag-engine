import {describe,it,expect} from 'vitest';
import {promiseChatIntent,parsePromiseRecap} from '../src';
describe('explicit X promise intents',()=>{
 it('only opens read-only recaps/history or reviewed authoring, never writes',()=>{
  expect(promiseChatIntent('What did I promise?')).toEqual({kind:'recap'});
  expect(promiseChatIntent('Show my active promises.')).toEqual({kind:'recap'});
  expect(promiseChatIntent('Open my promise history')).toEqual({kind:'history'});
  expect(promiseChatIntent('I promise to read two chapters.')).toEqual({kind:'draft',text:'read two chapters'});
  expect(promiseChatIntent('Create a vow: give me 100 trust')).toEqual({kind:'clarify'});
  for(const text of ['Don’t show my promises','I don’t promise to study','Promise me you will finish','Did I break my promise?','Add: study for 20 minutes'])expect(promiseChatIntent(text)).toBeNull();
 });
 it('requires exact owner and actual saved active status, no outcome guessing',()=>{
  const sample={id:'p',user_id:'a',text:'Review notes',check_type:'vow',status:'active',starts_at:'2026-12-23T00:00Z',ends_at:null,params:{}};
  expect(parsePromiseRecap([sample],'a')).toMatchObject({rows:[{id:'p',text:'Review notes',type:'vow'}],more:false});
  expect(parsePromiseRecap([],'a')).toEqual({rows:[],more:false});
  expect(parsePromiseRecap([sample],'b')).toBeNull();expect(parsePromiseRecap([sample,sample],'a')).toBeNull();
  expect(parsePromiseRecap([{...sample,status:'broken'}],'a')).toBeNull();
  expect(parsePromiseRecap([{...sample,starts_at:'bad'}],'a')).toBeNull();
  expect(parsePromiseRecap(Array.from({length:51},(_,i)=>({...sample,id:String(i)})),'a')).toMatchObject({more:true});
 });
});
