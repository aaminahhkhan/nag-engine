import {beforeEach,describe,expect,it,vi} from 'vitest';
const {storage,rpc,setItem,getItem,removeItem}=vi.hoisted(()=>{
 const storage=new Map<string,string>();
 return {storage,rpc:vi.fn(),setItem:vi.fn(async(k:string,v:string)=>{storage.set(k,v);}),
   getItem:vi.fn(async(k:string)=>storage.get(k)??null),removeItem:vi.fn(async(k:string)=>{storage.delete(k);})};
});
vi.mock('@react-native-async-storage/async-storage',()=>({default:{getItem,setItem,removeItem}}));
vi.mock('../src/lib/supabase',()=>({supabase:{rpc}}));
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const a=id(1),b=id(2),request={id:id(3),reason:'poke_spam',requestedAt:'2026-12-23T10:00:00Z'};
const receipt={request_id:request.id,outcome:'started',cooldown_until:'2026-12-23T10:00:30Z',shutdowns_today:1,server_now:request.requestedAt,duration_seconds:30};
beforeEach(()=>{storage.clear();vi.clearAllMocks();rpc.mockReset();vi.resetModules();});
describe('X shutdown recovery',()=>{
 it('saves the exact request before sending, retries after reload and never crosses accounts',async()=>{
  const {confirmShutdown}=await import('../src/lib/shutdownRecovery');
  rpc.mockImplementationOnce(async()=>{expect([...storage.values()].some(v=>v.includes(request.id))).toBe(true);return {error:new Error('response lost')};});
  await expect(confirmShutdown(a,request)).rejects.toThrow('response lost');
  const original=rpc.mock.calls[0];
  vi.resetModules();
  const {recoverShutdown}=await import('../src/lib/shutdownRecovery');
  expect(await recoverShutdown(b)).toBeNull();
  rpc.mockResolvedValueOnce({data:receipt});
  expect(await recoverShutdown(a)).toEqual(receipt);
  expect(rpc.mock.calls[1]).toEqual(original);
  expect(await recoverShutdown(a)).toBeNull();
  expect(rpc).toHaveBeenCalledTimes(2);
 });
 it('cannot create a different request while an earlier receipt is pending',async()=>{
  const {confirmShutdown}=await import('../src/lib/shutdownRecovery');
  rpc.mockResolvedValueOnce({data:{...receipt,request_id:id(99)}});
  await expect(confirmShutdown(a,request)).rejects.toThrow('not confirmed');
  rpc.mockResolvedValueOnce({data:{...receipt,outcome:'expired',cooldown_until:null}});
  const result=await confirmShutdown(a,{...request,id:id(4)});
  expect(result.request_id).toBe(request.id);
  expect(rpc.mock.calls[1]).toEqual(rpc.mock.calls[0]);
  expect(storage.size).toBe(0);
 });
 it('does not send when recovery storage is unavailable',async()=>{
  const {confirmShutdown}=await import('../src/lib/shutdownRecovery');
  setItem.mockRejectedValueOnce(new Error('disk full'));
  await expect(confirmShutdown(a,request)).rejects.toThrow('disk full');
  expect(rpc).not.toHaveBeenCalled();
 });
});
