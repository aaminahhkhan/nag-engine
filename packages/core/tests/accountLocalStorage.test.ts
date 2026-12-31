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
 it('retains confirmed retirement and retries additional owner-scoped storage cleanup',async()=>{
  const {values,raw}=fixture(),extra=vi.fn<(owner:string)=>Promise<void>>().mockRejectedValueOnce(Error('browser grant busy')).mockResolvedValue(undefined);
  const storage=new AccountLocalStorage(raw,extra);
  expect(await storage.confirmRemoteDeletion(A)).toMatchObject({receiptSaved:true,remaining:0,failed:true});
  expect(extra).toHaveBeenCalledExactlyOnceWith(A);
  expect(values.get(deletedAccountReceiptKey(A))).toBe('confirmed');
  const reopened=new AccountLocalStorage(raw,extra);
  expect(await reopened.restoreConfirmedDeletions()).toEqual({owners:1,failed:false});
  expect(extra.mock.calls).toEqual([[A],[A]]);
  expect(values.get(key('project-cards',B))).toBe('private B');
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

describe('preserve-and-recover an exact card library',()=>{
 const source=key('project-cards',A),backup=key('project-card-recovery',A);
 it('preserves exact bytes first, then replaces only the reviewed library',async()=>{
  const {storage,values,raw}=fixture(),original='[ "broken" , {"title":"امتحان"} ]';
  values.set(source,original);
  expect(await storage.preserveAndRecoverProjectCards(A,original,'[{"title":"امتحان"}]')).toBe('recovered');
  expect(values.get(backup)).toBe(original);expect(values.get(source)).toBe('[{"title":"امتحان"}]');
  expect(raw.setItem.mock.calls).toEqual([[backup,original],[source,'[{"title":"امتحان"}]']]);
  expect(values.get(key('project-cards',B))).toBe('private B');
  expect(accountOwnerForStorageKey(backup)).toBe(A);
  await storage.confirmRemoteDeletion(A);expect(values.has(backup)).toBe(false);expect(values.get(key('project-cards',B))).toBe('private B');
 });
 it('refuses a stale source or a different preserved original without overwriting either',async()=>{
  const {storage,values,raw}=fixture();
  expect(await storage.preserveAndRecoverProjectCards(A,'wrong source','replacement')).toBe('stale');
  expect(values.has(backup)).toBe(false);
  values.set(backup,'older original');
  expect(await storage.preserveAndRecoverProjectCards(A,'private A','replacement')).toBe('retained-copy-exists');
  expect(raw.setItem).not.toHaveBeenCalled();
  expect(values.get(source)).toBe('private A');expect(values.get(backup)).toBe('older original');
 });
 it('cannot replace when preservation fails and can retry an interrupted replacement after exact preservation',async()=>{
  const {storage,values,raw}=fixture();
  raw.setItem.mockRejectedValueOnce(Error('backup write denied'));
  await expect(storage.preserveAndRecoverProjectCards(A,'private A','replacement')).rejects.toThrow('backup write denied');
  expect(values.get(source)).toBe('private A');expect(values.has(backup)).toBe(false);
  raw.setItem.mockImplementationOnce(async(k,v)=>{values.set(k,v)}).mockRejectedValueOnce(Error('replacement denied'));
  await expect(storage.preserveAndRecoverProjectCards(A,'private A','replacement')).rejects.toThrow('replacement denied');
  expect(values.get(source)).toBe('private A');expect(values.get(backup)).toBe('private A');
  expect(await storage.preserveAndRecoverProjectCards(A,'private A','replacement')).toBe('recovered');
  expect(values.get(source)).toBe('replacement');expect(values.get(backup)).toBe('private A');
 });
 it('refuses a stale scope or account deletion overtaking the preserve step',async()=>{
  const {storage,values,raw}=fixture();
  expect(await storage.preserveAndRecoverProjectCards(A,'private A','replacement',()=>false)).toBe('stale');expect(values.has(backup)).toBe(false);
  let start!:()=>void,release!:()=>void;
  const began=new Promise<void>(resolve=>start=resolve),blocked=new Promise<void>(resolve=>release=resolve);
  raw.setItem.mockImplementationOnce(async(k,v)=>{start();await blocked;values.set(k,v)});
  const pending=storage.preserveAndRecoverProjectCards(A,'private A','replacement');
  await began;const deletion=storage.confirmRemoteDeletion(A);release();
  expect(await pending).toBe('stale');expect((await deletion).failed).toBe(false);
  expect(values.has(backup)).toBe(false);expect(values.has(source)).toBe(false);expect(values.get(key('project-cards',B))).toBe('private B');
 });
 it('does not rewrite a changed source when another writer wins after preservation',async()=>{
  const {storage,values,raw}=fixture();
  raw.setItem.mockImplementationOnce(async(k,v)=>{values.set(k,v);values.set(source,'newer peer bytes')});
  expect(await storage.preserveAndRecoverProjectCards(A,'private A','replacement')).toBe('stale');
  expect(values.get(source)).toBe('newer peer bytes');expect(values.get(backup)).toBe('private A');
 });
});

it('does not claim a verified recovery if the storage adapter fails exact replacement readback',async()=>{
 const {storage,values,raw}=fixture(),source=key('project-cards',A),backup=key('project-card-recovery',A);
 raw.setItem.mockImplementationOnce(async(k,v)=>{values.set(k,v)}).mockImplementationOnce(async(k)=>{values.set(k,'different replacement bytes')});
 expect(await storage.preserveAndRecoverProjectCards(A,'private A','replacement')).toBe('unconfirmed');
 expect(values.get(backup)).toBe('private A');expect(values.get(source)).toBe('different replacement bytes');
});

describe('preserve exact private daily-review journal',()=>{
 const source=key('day-reviews',A),backup=key('day-review-recovery',A);
 it('persists the exact original before replacement, never touches the other owner, and purges originals only on confirmed own deletion',async()=>{
  const {storage,values,raw}=fixture(),damaged='[ {"note":"سلام"} , "broken" ]',replacement='[{"note":"سلام"}]';
  values.set(source,damaged);values.set(key('day-review-recovery',B),'private B original');
  expect(await storage.preserveAndRecoverDayReviews(A,damaged,replacement)).toBe('recovered');
  expect(raw.setItem.mock.calls).toEqual([[backup,damaged],[source,replacement]]);
  expect(values.get(backup)).toBe(damaged);expect(values.get(source)).toBe(replacement);
  expect(accountOwnerForStorageKey(backup)).toBe(A);expect(values.get(key('day-review-recovery',B))).toBe('private B original');
  await storage.confirmRemoteDeletion(A);expect(values.has(backup)).toBe(false);expect(values.has(source)).toBe(false);
  expect(values.get(key('day-review-recovery',B))).toBe('private B original');
 });
 it('refuses exact stale source and different preserved original, including blocked account deletion while preservation runs',async()=>{
  const {storage,values,raw}=fixture();values.set(source,'active');values.set(backup,'previous');
  expect(await storage.preserveAndRecoverDayReviews(A,'old','replacement')).toBe('stale');
  expect(await storage.preserveAndRecoverDayReviews(A,'active','replacement')).toBe('retained-copy-exists');
  expect(raw.setItem).not.toHaveBeenCalled();expect(values.get(source)).toBe('active');expect(values.get(backup)).toBe('previous');
  await storage.compareAndRemoveItem(backup,'previous');
  let start!:()=>void,release!:()=>void;const began=new Promise<void>(r=>start=r),wait=new Promise<void>(r=>release=r);
  raw.setItem.mockImplementationOnce(async(k,v)=>{start();await wait;values.set(k,v)});
  const pending=storage.preserveAndRecoverDayReviews(A,'active','replacement');await began;
  const deletion=storage.confirmRemoteDeletion(A);release();expect(await pending).toBe('stale');expect((await deletion).failed).toBe(false);
  expect(values.has(backup)).toBe(false);expect(values.has(source)).toBe(false);
 });
});

describe('explicit unfinished onboarding recovery',()=>{
 const source=key('onboarding-draft',A),hash='a'.repeat(64),nextHash='b'.repeat(64);
 const backup=key('onboarding-recovery',A)+'/'+hash,other=key('onboarding-recovery',B)+'/'+hash;
 const fresh=JSON.stringify({version:1,step:0,displayName:'',gender:'unset',prayersEnabled:null,timezone:'UTC',nagsEnabled:false,quietHoursStart:'',quietHoursEnd:''});
 const broken='{"displayName":"سلام"',nextBroken='{"version":';
 it('preserves exact bytes first and multiple originals without touching another owner',async()=>{
  const {storage,values,raw}=fixture();values.set(source,broken);values.set(other,'other original');
  expect(await storage.preserveAndRecoverOnboardingDraft(A,hash,broken,fresh)).toBe('recovered');
  expect(raw.setItem.mock.calls).toEqual([[backup,broken],[source,fresh]]);
  values.set(source,nextBroken);
  expect(await storage.preserveAndRecoverOnboardingDraft(A,nextHash,nextBroken,fresh)).toBe('recovered');
  expect(values.get(backup)).toBe(broken);expect(values.get(key('onboarding-recovery',A)+'/'+nextHash)).toBe(nextBroken);
  expect(accountOwnerForStorageKey(backup)).toBe(A);expect(accountOwnerForStorageKey(backup+'/nested')).toBeNull();
  expect(accountOwnerForStorageKey(key('onboarding-recovery',A)+'/not-a-digest')).toBeNull();
  await storage.confirmRemoteDeletion(A);expect(values.has(backup)).toBe(false);expect(values.has(source)).toBe(false);expect(values.has(key('onboarding-recovery',A)+'/'+nextHash)).toBe(false);expect(values.get(other)).toBe('other original');
 });
 it('refuses readable drafts or a recovery that opts into reminders or prayer',async()=>{
  const {storage,values,raw}=fixture();values.set(source,fresh);
  await expect(storage.preserveAndRecoverOnboardingDraft(A,hash,fresh,fresh)).rejects.toThrow('readable');
  values.set(source,broken);
  for(const patch of [{nagsEnabled:true},{prayersEnabled:false},{step:1},{quietHoursStart:'22:00'}]){
   await expect(storage.preserveAndRecoverOnboardingDraft(A,hash,broken,JSON.stringify({...JSON.parse(fresh),...patch}))).rejects.toThrow('Invalid fresh setup');
  }
  await expect(storage.preserveAndRecoverOnboardingDraft(A,'../wrong',broken,fresh)).rejects.toThrow('identity');
  expect(raw.setItem).not.toHaveBeenCalled();
 });
 it('never replaces a changed source or different original at the same identity',async()=>{
  const {storage,values,raw}=fixture();values.set(source,nextBroken);
  expect(await storage.preserveAndRecoverOnboardingDraft(A,hash,broken,fresh)).toBe('stale');
  values.set(source,broken);values.set(backup,'different original');
  expect(await storage.preserveAndRecoverOnboardingDraft(A,hash,broken,fresh)).toBe('retained-copy-exists');
  expect(raw.setItem).not.toHaveBeenCalled();expect(values.get(source)).toBe(broken);
 });
 it('refuses failed backup, retries interruption without a second original, and checks exact readback',async()=>{
  const {storage,values,raw}=fixture();values.set(source,broken);
  raw.setItem.mockRejectedValueOnce(Error('disk full'));
  await expect(storage.preserveAndRecoverOnboardingDraft(A,hash,broken,fresh)).rejects.toThrow('disk full');
  expect(values.get(source)).toBe(broken);expect(values.has(backup)).toBe(false);
  raw.setItem.mockImplementationOnce(async(k,v)=>{values.set(k,v)}).mockRejectedValueOnce(Error('replacement failed'));
  await expect(storage.preserveAndRecoverOnboardingDraft(A,hash,broken,fresh)).rejects.toThrow('replacement failed');
  expect(values.get(backup)).toBe(broken);expect(values.get(source)).toBe(broken);
  expect(await storage.preserveAndRecoverOnboardingDraft(A,hash,broken,fresh)).toBe('recovered');
  expect(values.get(source)).toBe(fresh);expect(values.get(backup)).toBe(broken);
 });
 it('refuses an owner scope or deletion during preservation without replacing source',async()=>{
  const {storage,values,raw}=fixture();values.set(source,broken);values.set(other,'other original');
  expect(await storage.preserveAndRecoverOnboardingDraft(A,hash,broken,fresh,()=>false)).toBe('stale');
  let start!:()=>void,release!:()=>void;const began=new Promise<void>(r=>start=r),wait=new Promise<void>(r=>release=r);
  raw.setItem.mockImplementationOnce(async(k,v)=>{start();await wait;values.set(k,v)});
  const pending=storage.preserveAndRecoverOnboardingDraft(A,hash,broken,fresh);await began;
  const deletion=storage.confirmRemoteDeletion(A);release();expect(await pending).toBe('stale');
  expect((await deletion).failed).toBe(false);expect(values.has(backup)).toBe(false);expect(values.has(source)).toBe(false);expect(values.get(other)).toBe('other original');
 });
});

describe('exact owner-local evidence source guard',()=>{
 it('requires current same-owner source and destination bytes without altering source',async()=>{
  const {storage,values}=fixture(),target=key('project-cards',A),source=key('achievement-proof',A)+'/exact';
  values.set(source,'reviewed photo');
  expect(await storage.compareAndSetItem(target,'private A','linked A',()=>true,{key:source,expected:'reviewed photo'})).toBe(true);
  expect(values.get(source)).toBe('reviewed photo');expect(values.get(target)).toBe('linked A');
  expect(await storage.compareAndSetItem(target,'linked A','stale',()=>true,{key:source,expected:'old photo'})).toBe(false);
  expect(await storage.compareAndSetItem(target,'linked A','foreign',()=>true,{key:key('project-cards',B),expected:'private B'})).toBe(false);
  expect(await storage.compareAndSetItem(target,'linked A','same',()=>true,{key:target,expected:'linked A'})).toBe(false);
  expect(values.get(target)).toBe('linked A');
 });
 it('does not link a source removed earlier in the same owner queue',async()=>{
  const {storage,values}=fixture(),target=key('project-cards',A),source=key('achievement-proof',A)+'/exact';
  values.set(source,'reviewed photo');
  const remove=storage.removeItem(source);
  const add=storage.compareAndSetItem(target,'private A','linked A',()=>true,{key:source,expected:'reviewed photo'});
  await remove;expect(await add).toBe(false);expect(values.get(target)).toBe('private A');
 });
});
