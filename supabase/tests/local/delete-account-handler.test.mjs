import assert from 'node:assert/strict';
import test from 'node:test';
import {handleDeleteAccount} from '../../functions/delete-account/handler.ts';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
const valid={expected_owner:A,confirmation:'DELETE',password:'fictional-only'};
const request=(body=valid,auth='Bearer fake-session',method='POST')=>new Request('https://example.invalid/delete-account',{method,headers:{...(auth?{Authorization:auth}:{}),'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})});
function fixture(){
 const calls=[];
 const deps={authenticate:async auth=>{calls.push('auth');return auth==='Bearer fake-session'?{id:A,email:'test@example.invalid'}:null},
 verifyPassword:async(email,password)=>{calls.push('verify'); return email==='test@example.invalid'&&password===valid.password?{id:A}:null;},
 deleteUser:async id=>{calls.push('delete:'+id);return true;}};
 return {calls,deps};
}
test('requires POST, auth, exact owner, explicit confirmation and password before destruction',async()=>{
 const {calls,deps}=fixture();
 for(const [req,status] of [
  [request(valid,'','POST'),401],[request(valid,'Bearer fake-session','GET'),405],
  [request({...valid,confirmation:'yes'}),400],[request({...valid,password:''}),400],
  [request({...valid,expected_owner:B}),403],[request(valid,'Bearer wrong'),401],
  [request({...valid,password:'wrong'}),403],
 ]){
  const response=await handleDeleteAccount(req,deps);assert.equal(response.status,status);
  assert.equal((await response.json()).deleted,undefined);
 }
 assert(!calls.some(c=>c.startsWith('delete:')));
});
test('returns exact confirmation only after verified deletion of authenticated identity',async()=>{
 const {calls,deps}=fixture();
 const response=await handleDeleteAccount(request(),deps);assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{deleted:true,deleted_owner:A});
 assert.deepEqual(calls,['auth','verify','delete:'+A]);
});
test('mismatched reauthentication and failed deletion never return a successful receipt',async()=>{
 const {calls,deps}=fixture();
 const wrong={...deps,verifyPassword:async()=>({id:B})};
 assert.equal((await handleDeleteAccount(request(),wrong)).status,403);assert(!calls.some(c=>c.startsWith('delete:')));
 const failed={...deps,deleteUser:async()=>false};
 const response=await handleDeleteAccount(request(),failed);assert.equal(response.status,500);assert.equal((await response.json()).deleted,undefined);
 const thrown={...deps,deleteUser:async()=>{throw Error('offline')}};
 assert.equal((await handleDeleteAccount(request(),thrown)).status,500);
});
