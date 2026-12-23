import {describe,expect,it,vi} from 'vitest';
import {AccountLocalStorage,accountKeysForDeletion,accountOwnerForStorageKey,deletedAccountReceiptKey} from '../src/planner/accountLocalStorage';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
const key=(kind:string,owner:string)=>`@lifequest/${kind}/v1/${owner}`;
function fixture(){
 const values=new Map<string,string>([
  [key('project-cards',A),'private A'],[key('planner-memory',A),'damaged A'],[key('medications',A),'A health'],[key('daily-care',A),'A care'],
  [key('account-event-queue',A),'A queued events'],[key('achievement-proof',A)+'/corrupt/nested','A proof'],
  [key('project-cards',B),'private B'],[key('medications',B),'B health'],[key('daily-care',B),'B care'],
  ['@lifequest/event_queue','legacy unknown'],['@lifequest/guest-installation/v1','guest'],['sb-auth-token','credentials'],
 ]);
 const raw={getAllKeys:vi.fn(async()=>[...values.keys()]),getItem:vi.fn(async(k:string)=>values.get(k)??null),
 setItem:vi.fn(async(k:string,v:string)=>{values.set(k,v)}),removeItem:vi.fn(async(k:string)=>{values.delete(k)})};
 return {values,raw,storage:new AccountLocalStorage(raw)};
}
describe('confirmed account deletion and device isolation',()=>{
 it('identifies precise known account keys, including unreadable proofs, never shared or unknown ownership',()=>{
  const {values}=fixture();
  expect(accountKeysForDeletion(A,[...values.keys()])).toHaveLength(6);
  expect(accountOwnerForStorageKey(key('unknown',A))).toBeNull();
  expect(accountOwnerForStorageKey(key('project-cards',A)+'/extra')).toBeNull();
  expect(accountOwnerForStorageKey(deletedAccountReceiptKey(A))).toBeNull();
 });
 it('waits for an already-started write, blocks all later writes and cleans only the confirmed owner',async()=>{
  const {values,raw,storage}=fixture();
  let release!:()=>void,start!:()=>void;
  const began=new Promise<void>(resolve=>start=resolve),blocked=new Promise<void>(resolve=>release=resolve);
  raw.setItem.mockImplementationOnce(async(k,v)=>{start();await blocked;values.set(k,v)});
  const pending=storage.setItem(key('project-cards',A),'late A');
  await began;
  const cleanup=storage.confirmRemoteDeletion(A);
  expect(storage.isDeleted(A)).toBe(true);
  await expect(storage.setItem(key('planner-memory',A),'stale writer')).rejects.toThrow();
  expect(await storage.getItem(key('medications',A))).toBeNull();
  await storage.setItem(key('project-cards',B),'updated B');
  release();await pending;
  expect(await cleanup).toMatchObject({receiptSaved:true,remaining:0,failed:false});
  expect(accountKeysForDeletion(A,[...values.keys()])).toEqual([]);
  expect(values.get(deletedAccountReceiptKey(A))).toBe('confirmed');
  expect(values.get(key('project-cards',B))).toBe('updated B');expect(values.get(key('daily-care',B))).toBe('B care');
  expect(values.get('sb-auth-token')).toBe('credentials');expect(values.get('@lifequest/event_queue')).toBe('legacy unknown');
 });
 it('retries failed cleanup and late leftovers on restart, never deleting other accounts',async()=>{
  const {values,raw,storage}=fixture();
  const old=key('medications',A);
  raw.removeItem.mockImplementationOnce(async()=>{throw Error('storage busy')});
  expect((await storage.confirmRemoteDeletion(A)).failed).toBe(true);
  values.set(old,'late leftover');
  const reopened=new AccountLocalStorage(raw);
  expect(await reopened.restoreConfirmedDeletions()).toEqual({owners:1,failed:false});
  expect(reopened.isDeleted(A)).toBe(true);
  expect(values.has(old)).toBe(false);
  await expect(reopened.setItem(key('project-cards',A),'late')).rejects.toThrow();
  expect(values.get(key('medications',B))).toBe('B health');
 });
 it('does not erase data when a receipt is malformed or unreadable; fails closed on an unavailable scan',async()=>{
  const {values,raw}=fixture();
  values.set(deletedAccountReceiptKey(A),'not confirmed');
  const storage=new AccountLocalStorage(raw);
  expect(await storage.restoreConfirmedDeletions()).toEqual({owners:0,failed:true});
  expect(storage.isDeleted(A)).toBe(false);expect(storage.isUnavailable(A)).toBe(true);
  expect(values.get(key('medications',A))).toBe('A health');
  expect(await storage.getItem(key('medications',B))).toBe('B health');
  raw.getAllKeys.mockRejectedValueOnce(Error('storage unavailable'));
  await expect(storage.restoreConfirmedDeletions()).rejects.toThrow();
  expect(storage.isUnavailable(B)).toBe(true);
  expect(values.get(key('medications',B))).toBe('B health');
 });
});

describe('reviewed local card replacement',()=>{
 it('only one concurrent stale snapshot wins and unrelated account data stays intact',async()=>{
  const {storage,values}=fixture(),k=key('project-cards',A);
  const replies=await Promise.all([storage.compareAndSetItem(k,'private A','first'),storage.compareAndSetItem(k,'private A','second')]);
  expect(replies).toEqual([true,false]);expect(values.get(k)).toBe('first');expect(values.get(key('project-cards',B))).toBe('private B');
  expect(await storage.compareAndSetItem(k,'first','late',()=>false)).toBe(false);
  expect(values.get(k)).toBe('first');
 });
 it('blocks an update overtaken by confirmed deletion between compare and write',async()=>{
  const {storage,values,raw}=fixture(),k=key('project-cards',A);
  let start!:()=>void,release!:()=>void;
  const began=new Promise<void>(resolve=>start=resolve),wait=new Promise<void>(resolve=>release=resolve);
  raw.getItem.mockImplementationOnce(async()=>{start();await wait;return 'private A'});
  const pending=storage.compareAndSetItem(k,'private A','unwanted');
  await began;const retired=storage.confirmRemoteDeletion(A);release();
  await expect(pending).rejects.toThrow(/deleted/);expect((await retired).failed).toBe(false);expect(values.has(k)).toBe(false);
 });
});

it('removes only exact reviewed local proof bytes',async()=>{
 const {storage,values}=fixture(),k=key('achievement-proof',A)+'/exact';
 await storage.setItem(k,'before');
 await storage.setItem(k,'newer');
 expect(await storage.compareAndRemoveItem(k,'before')).toBe(false);
 expect(values.get(k)).toBe('newer');
 expect(await storage.compareAndRemoveItem(k,'newer')).toBe(true);
 expect(values.has(k)).toBe(false);
});

it('recognizes and retires only the owning device local-AI setting',()=>{expect(accountOwnerForStorageKey(key('local-ai',A))).toBe(A);expect(accountKeysForDeletion(A,[key('local-ai',A),key('local-ai',B)])).toEqual([key('local-ai',A)]);});
