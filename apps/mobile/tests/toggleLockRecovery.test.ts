import {beforeEach,describe,expect,it,vi} from 'vitest';
const {storage,rpc,setItem,getItem}=vi.hoisted(()=>{
  const storage=new Map<string,string>();
  return {storage,rpc:vi.fn(),setItem:vi.fn(async(k:string,v:string)=>{storage.set(k,v);}),getItem:vi.fn(async(k:string)=>storage.get(k)??null)};
});
vi.mock('@react-native-async-storage/async-storage',()=>({default:{getItem,setItem}}));
vi.mock('../src/lib/supabase',()=>({supabase:{rpc}}));
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const a=id(1),b=id(2);
const request={triggerEventId:id(3),occurrenceId:id(4),revertEventId:id(5),taskId:id(6)};
const receipt={outcome:'locked',trigger_event_id:request.triggerEventId,task_id:request.taskId,locked_until:'2026-12-23T10:02:00Z',reverted:true};
beforeEach(()=>{storage.clear();vi.clearAllMocks();rpc.mockReset();vi.resetModules();});
describe('durable toggle lock receipts',()=>{
 it('persists before network, retries identical IDs after reload, and isolates accounts',async()=>{
  const {confirmToggleLock}=await import('../src/lib/toggleLockRecovery');
  rpc.mockImplementationOnce(async()=>{
   expect([...storage.values()].some(v=>v.includes(request.triggerEventId))).toBe(true);
   return {error:new Error('response lost')};
  });
  await expect(confirmToggleLock(a,request)).rejects.toThrow('response lost');
  const original=rpc.mock.calls[0];
  vi.resetModules();
  const {recoverToggleLocks}=await import('../src/lib/toggleLockRecovery');
  expect(await recoverToggleLocks(b)).toEqual([]);
  expect(rpc).toHaveBeenCalledTimes(1);
  rpc.mockResolvedValueOnce({data:receipt,error:null});
  expect(await recoverToggleLocks(a)).toEqual([receipt]);
  expect(rpc.mock.calls[1]).toEqual(original);
  expect(await recoverToggleLocks(a)).toEqual([]);
  expect(rpc).toHaveBeenCalledTimes(2);
 });
 it('never sends a lock when the recovery copy cannot be saved',async()=>{
  const {confirmToggleLock}=await import('../src/lib/toggleLockRecovery');
  setItem.mockRejectedValueOnce(new Error('disk full'));
  await expect(confirmToggleLock(a,request)).rejects.toThrow('Nothing was sent');
  expect(rpc).not.toHaveBeenCalled();
 });
 it('retains a request on a malformed receipt and accepts a terminal expired response',async()=>{
  const {confirmToggleLock,recoverToggleLocks}=await import('../src/lib/toggleLockRecovery');
  rpc.mockResolvedValueOnce({data:{...receipt,task_id:id(99)}});
  await expect(confirmToggleLock(a,request)).rejects.toThrow('not confirmed');
  const terminal={...receipt,outcome:'expired',locked_until:undefined};
  rpc.mockResolvedValueOnce({data:terminal});
  expect(await recoverToggleLocks(a)).toEqual([terminal]);
  expect(await recoverToggleLocks(a)).toEqual([]);
 });
});
