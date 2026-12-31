import {decodeOnboardingDraft} from './onboarding';
/** Known per-account storage only. An installation may also contain unrelated
 * guest plans, legacy unknown-owner bytes and auth credentials. Never purge
 * those on an account deletion. */
const ownerPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const root='@lifequest/';
const kinds=new Set([
 'agenda-readback','offline-agenda-draft','offline-status-intent','offline-move-intent','focus-reward-retry','agenda-schedule-retry','mixed-planning-windows','plan-advice-pacing','project-cards','project-card-recovery','planner-memory','day-reviews','day-review-recovery','daily-card-cue-dismissal','starter-plan','chat-task-review','chat-syllabus-review','desk-focus','onboarding-draft','protected-time','local-ai','device-alert-categories','tomorrow-prayer-alerts','in-app-quiet-pause',
 'achievement-notes','room-living','room-notebook','room-activities','room-surprise','room-photos','future-letters','tea-with-x','rain-drawing',
 'falling-stars','paper-star-jar','medications','daily-care','chat-voice-history','device-chat-history','promise-creation-review','task-creation-review','one-off-edit-review','account-event-queue','shutdown-recovery','toggle-lock-recovery',
]);
const receiptPrefix=root+'deleted-account/v1/';
export function deletedAccountReceiptKey(owner:string){
 if(!ownerPattern.test(owner))throw Error('Invalid account identity.');
 return receiptPrefix+owner;
}
export function receiptOwner(key:string):string|null{
 if(!key.startsWith(receiptPrefix))return null;
 const owner=key.slice(receiptPrefix.length);
 return ownerPattern.test(owner)?owner:null;
}
export function accountOwnerForStorageKey(key:string):string|null{
 const match=/^@lifequest\/(.+?)\/v1\/([^/]+)(?:\/(.*))?$/.exec(key);
 if(!match||!ownerPattern.test(match[2]))return null;
 if(kinds.has(match[1])&&match[3]===undefined)return match[2];
 // Achievement proof stores each photo in a separate row. Even unreadable
 // or malformed child rows are clearly owned by this exact account prefix.
 if(match[1]==='achievement-proof'&&match[3]!==undefined)return match[2];
 if(match[1]==='onboarding-recovery'&&/^[a-f0-9]{64}$/.test(match[3]??''))return match[2];
 return null;
}
export function accountKeysForDeletion(owner:string,keys:readonly string[]){
 if(!ownerPattern.test(owner))throw Error('Invalid account identity.');
 return [...new Set(keys.filter(key=>accountOwnerForStorageKey(key)===owner))].sort();
}
export type AccountStorageAdapter={
 getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<void>;
 removeItem(key:string):Promise<void>;getAllKeys():Promise<readonly string[]>;
};
export type ExactAccountSource=Readonly<{key:string;expected:string}>;
export type DeletionCleanup={receiptSaved:boolean;removed:number;remaining:number;failed:boolean};

/** One write queue per account, including deletion. A verified remote deletion
 * immediately rejects any new account writes; cleanup waits behind previously
 * started writes instead of guessing at timers. Durable receipts are minimal
 * tombstones, retried before restoring a session on every app launch. */
export class AccountLocalStorage {
 private retired=new Set<string>();
 private unresolved=new Set<string>();
 private scanFailed=false;
 private queues=new Map<string,Promise<unknown>>();
 constructor(private raw:AccountStorageAdapter,private cleanExtraOwnedData?:(owner:string)=>Promise<void>){}
 isDeleted(owner:string){return this.retired.has(owner);}
 isUnavailable(owner:string){return this.scanFailed||this.unresolved.has(owner);}
 private blocked(owner:string){return this.isDeleted(owner)||this.isUnavailable(owner);}
 private serial<T>(owner:string,work:()=>Promise<T>):Promise<T>{
  const next=(this.queues.get(owner)??Promise.resolve()).catch(()=>{}).then(work);
  this.queues.set(owner,next);
  const clean=()=>{if(this.queues.get(owner)===next)this.queues.delete(owner);};
  void next.then(clean,clean);
  return next;
 }
 async getItem(key:string){
  const owner=accountOwnerForStorageKey(key);
  if(owner&&this.blocked(owner))return null;
  const value=await this.raw.getItem(key);
  return owner&&this.blocked(owner)?null:value;
 }
 async setItem(key:string,value:string){
  const owner=accountOwnerForStorageKey(key);
  if(!owner)return this.raw.setItem(key,value);
  if(this.blocked(owner))throw Error('Account records are unavailable or deleted.');
  return this.serial(owner,async()=>{
    if(this.blocked(owner))throw Error('Account records are unavailable or deleted.');
    await this.raw.setItem(key,value);
  });
 }
 /** Compare inside the same account queue as normal writes/deletion. No
  * stale project-card snapshot can overwrite a newer write in this runtime.
  * An optional exact same-owner source is checked inside that same queue. */
 async compareAndSetItem(key:string,expected:string|null,value:string,isCurrent:()=>boolean=()=>true,source?:ExactAccountSource):Promise<boolean>{
  const owner=accountOwnerForStorageKey(key);
  if(source&&(!owner||source.key===key||accountOwnerForStorageKey(source.key)!==owner||typeof source.expected!=='string'))return false;
  if(owner&&this.blocked(owner))throw Error('Account records are unavailable or deleted.');
  return this.serial(owner??'unowned:'+key,async()=>{
   if(owner&&this.blocked(owner))throw Error('Account records are unavailable or deleted.');
   if(!isCurrent()||await this.raw.getItem(key)!==expected)return false;
   if(source&&await this.raw.getItem(source.key)!==source.expected)return false;
   if(owner&&this.blocked(owner))throw Error('Account records are unavailable or deleted.');
   if(!isCurrent())return false;
   await this.raw.setItem(key,value);return true;
  });
 }
 /** A reviewed private document repair must never destroy the damaged original. Copy
  * exact bytes first, verify them, then replace only the exact source under
  * the same account queue. A crash between writes permits a safe retry;
  * a different retained original is never overwritten automatically. */
 async preserveAndRecoverProjectCards(owner:string,expected:string,replacement:string,isCurrent:()=>boolean=()=>true){
  return this.preserveAndRecoverDocument(owner,'project-cards','project-card-recovery',expected,replacement,isCurrent);
 }
 async preserveAndRecoverDayReviews(owner:string,expected:string,replacement:string,isCurrent:()=>boolean=()=>true){
  return this.preserveAndRecoverDocument(owner,'day-reviews','day-review-recovery',expected,replacement,isCurrent);
 }
 /** A damaged, unfinished profile setup may be restarted only after an
  * explicit review. Each exact original has its own content-addressed
  * account key; interrupted retries cannot erase a previous original. */
 async preserveAndRecoverOnboardingDraft(owner:string,digest:string,expected:string,replacement:string,isCurrent:()=>boolean=()=>true){
  if(!/^[a-f0-9]{64}$/.test(digest))throw Error('Invalid original copy identity.');
  // Never reset a readable draft through the damage-recovery route.
  let unreadable=false;
  try{decodeOnboardingDraft(expected);}catch{unreadable=true;}
  if(!unreadable)throw Error('The saved setup is readable.');
  const next=decodeOnboardingDraft(replacement);
  if(!next||next.step!==0||next.nagsEnabled||next.prayersEnabled!==null||next.quietHoursStart||next.quietHoursEnd)throw Error('Invalid fresh setup.');
  return this.preserveAndRecoverDocument(owner,'onboarding-draft','onboarding-recovery',expected,replacement,isCurrent,'/'+digest);
 }
 private async preserveAndRecoverDocument(owner:string,sourceKind:'project-cards'|'day-reviews'|'onboarding-draft',backupKind:'project-card-recovery'|'day-review-recovery'|'onboarding-recovery',expected:string,replacement:string,isCurrent:()=>boolean,backupSuffix=''):Promise<'recovered'|'stale'|'retained-copy-exists'|'unconfirmed'>{
  if(!ownerPattern.test(owner))throw Error('Invalid account identity.');
  const source=root+sourceKind+'/v1/'+owner,backup=root+backupKind+'/v1/'+owner+backupSuffix;
  if(this.blocked(owner))throw Error('Account records are unavailable or deleted.');
  return this.serial(owner,async()=>{
   const valid=()=>!this.blocked(owner)&&isCurrent();
   if(!valid()||await this.raw.getItem(source)!==expected||!valid())return 'stale';
   const prior=await this.raw.getItem(backup);
   if(!valid())return 'stale';
   if(prior!==null&&prior!==expected)return 'retained-copy-exists';
   if(prior===null)await this.raw.setItem(backup,expected);
   // Read back the precise original before changing anything. If storage
   // refused or changed a byte, keep the live document untouched.
   if(!valid()||await this.raw.getItem(backup)!==expected||await this.raw.getItem(source)!==expected||!valid())return 'stale';
   await this.raw.setItem(source,replacement);
   return await this.raw.getItem(source)===replacement&&await this.raw.getItem(backup)===expected?'recovered':'unconfirmed';
  });
 }
 async compareAndRemoveItem(key:string,expected:string,isCurrent:()=>boolean=()=>true):Promise<boolean>{
  const owner=accountOwnerForStorageKey(key);
  if(owner&&this.blocked(owner))return false;
  return this.serial(owner??'unowned:'+key,async()=>{
   if(owner&&this.blocked(owner)||!isCurrent())return false;
   if(await this.raw.getItem(key)!==expected||owner&&this.blocked(owner)||!isCurrent())return false;
   await this.raw.removeItem(key);return true;
  });
 }
 async removeItem(key:string){
  const owner=accountOwnerForStorageKey(key);
  if(!owner)return this.raw.removeItem(key);
  return this.serial(owner,()=>this.raw.removeItem(key));
 }
 getAllKeys(){return this.raw.getAllKeys();}
 async multiGet(keys:readonly string[]):Promise<readonly [string,string|null][]>{
  return Promise.all(keys.map(async key=>[key,await this.getItem(key)] as [string,string|null]));
 }
 private async clean(owner:string,writeReceipt:boolean):Promise<DeletionCleanup>{
  let receiptSaved=!writeReceipt,removed=0,failed=false,remaining=-1;
  if(writeReceipt){
   try{await this.raw.setItem(deletedAccountReceiptKey(owner),'confirmed');receiptSaved=true;}
   catch{failed=true;}
  }
  try{
   for(const key of accountKeysForDeletion(owner,await this.raw.getAllKeys())){
    try{await this.raw.removeItem(key);removed++;}catch{failed=true;}
   }
   remaining=accountKeysForDeletion(owner,await this.raw.getAllKeys()).length;
   if(remaining)failed=true;
  }catch{failed=true;}
  try{await this.cleanExtraOwnedData?.(owner);}catch{failed=true;}
  return {receiptSaved,removed,remaining,failed};
 }
 /** Call only after an exact server confirmation of permanent deletion. */
 confirmRemoteDeletion(owner:string):Promise<DeletionCleanup>{
  const receiptKey=deletedAccountReceiptKey(owner);this.retired.add(owner);
  // Write the minimal proof immediately, not behind a potentially slow
  // in-flight photo/room write. The data sweep itself still waits its turn.
  const receipt=this.raw.setItem(receiptKey,'confirmed').then(()=>true,()=>false);
  return this.serial(owner,async()=>{
   const saved=await receipt;
   return this.clean(owner,!saved);
  });
 }
 async restoreConfirmedDeletions():Promise<{owners:number;failed:boolean}>{
  let failed=false;
  this.scanFailed=false;
  this.unresolved.clear();
  let keys:readonly string[];
  try{keys=await this.raw.getAllKeys();}catch{this.scanFailed=true;throw Error('Unable to check local deletion receipts.');}
  const owners:string[]=[];
  for(const key of keys){
   const owner=receiptOwner(key);
   if(!owner)continue;
   try{if(await this.raw.getItem(key)!=='confirmed'){this.unresolved.add(owner);failed=true;continue;}}catch{this.unresolved.add(owner);failed=true;continue;}
   this.retired.add(owner);owners.push(owner);
  }
  for(const owner of owners){
   const result=await this.serial(owner,()=>this.clean(owner,false));
   failed||=result.failed;
  }
  return {owners:owners.length,failed};
 }
}
