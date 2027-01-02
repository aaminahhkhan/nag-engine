import {folderPeerNative} from '../../modules/folder-evidence';
import {createPeerProofKey,derivePeerInvitation,nativePeerAvailable,normalizePeerCode,type NativePeerKey,type PeerKey} from './folderPeerCrypto';
import {browserOwnerId,ownerBrowserTransaction} from './ownedBrowserRecordStore';
const db='lifequest-private-folder-peer-v1',store='peers';
export type PeerCredential={owner:string;revision:string;pairId:string;deviceId:string;role:'sender'|'receiver';scopeId:string|null;key:PeerKey;proofKey:PeerKey;lastReceived:number};
type Retired={owner:string;retired:true};
type Record=PeerCredential|Retired;
function validKey(key:unknown,kind:'AES-GCM'|'HMAC'):key is CryptoKey{
 if(typeof CryptoKey==='undefined'||!(key instanceof CryptoKey)||key.extractable||key.type!=='secret'||key.algorithm.name!==kind)return false;
 const alg=key.algorithm as KeyAlgorithm&{length?:number;hash?:KeyAlgorithm};
 return alg.length===256&&(kind==='AES-GCM'?key.usages.length===2&&key.usages.includes('encrypt')&&key.usages.includes('decrypt'):alg.hash?.name==='SHA-256'&&key.usages.length===1&&key.usages[0]==='sign');
}
function decode(owner:string,raw:unknown):Record|null{
 if(raw===undefined)return null;
 const r=raw as Partial<PeerCredential>&{retired?:boolean};
 if(!r||r.owner!==owner)throw Error('Connection is unreadable.');
 if(r.retired===true)return {owner,retired:true};
 if(![r.revision,r.pairId,r.deviceId].every(x=>typeof x==='string'&&browserOwnerId.test(x))||
   r.role!=='sender'&&r.role!=='receiver'||r.scopeId!==null&&(typeof r.scopeId!=='string'||!browserOwnerId.test(r.scopeId))||
   r.role==='sender'&&r.scopeId===null||!validKey(r.key,'AES-GCM')||!validKey(r.proofKey,'HMAC')||
   !Number.isSafeInteger(r.lastReceived)||r.lastReceived!<0||r.lastReceived!>1e9)throw Error('Connection is unreadable.');
 return {owner,revision:r.revision!,pairId:r.pairId!,deviceId:r.deviceId!,role:r.role,scopeId:r.scopeId!,key:r.key,proofKey:r.proofKey,lastReceived:r.lastReceived!};
}
function decodeNative(owner:string,text:string|null):PeerCredential|null{
 if(text===null)return null;
 const r=JSON.parse(text) as Partial<PeerCredential>;
 if(!r||r.owner!==owner||r.role!=='receiver'||![r.revision,r.pairId,r.deviceId].every(x=>typeof x==='string'&&browserOwnerId.test(x))||
  r.scopeId!==null&&(typeof r.scopeId!=='string'||!browserOwnerId.test(r.scopeId))||!Number.isSafeInteger(r.lastReceived)||r.lastReceived!<0||r.lastReceived!>1e9)throw Error('Connection is unreadable.');
 const key:NativePeerKey={native:true,owner,pairId:r.pairId!,deviceId:r.deviceId!};
 return {owner,revision:r.revision!,pairId:key.pairId,deviceId:key.deviceId,role:'receiver',scopeId:r.scopeId!,lastReceived:r.lastReceived!,key,proofKey:key};
}
function metadata(c:PeerCredential){return JSON.stringify({owner:c.owner,role:c.role,revision:c.revision,pairId:c.pairId,deviceId:c.deviceId,scopeId:c.scopeId,lastReceived:c.lastReceived});}
/** Derive once more after the exact invitation has been checked. Android
 * imports the content key and creates a device proof key without exporting
 * either; only then is the pending local credential returned. */
export async function createReceiverPeer(owner:string,raw:string,pairId:string,revision:string,deviceId:string,current:()=>boolean):Promise<PeerCredential|null>{
 const code=normalizePeerCode(raw);if(!code||!current())return null;
 if(nativePeerAvailable()&&folderPeerNative){
  const c=decodeNative(owner,await folderPeerNative.create(owner,pairId,code,revision,deviceId));
  return current()&&c?.pairId===pairId&&c.revision===revision&&c.deviceId===deviceId?c:null;
 }
 const d=await derivePeerInvitation(owner,code);if(d.pairId!==pairId||!current())return null;
 const c:PeerCredential={owner,revision,pairId,deviceId,role:'receiver',scopeId:null,key:d.key,proofKey:await createPeerProofKey(),lastReceived:0};
 return await replacePeerCredential(owner,null,c,current)?c:null;
}
export async function readPeerCredential(owner:string):Promise<PeerCredential|null>{
 if(nativePeerAvailable()&&folderPeerNative)return decodeNative(owner,await folderPeerNative.read(owner));
 return ownerBrowserTransaction(db,store,owner,'readonly',raw=>{const r=decode(owner,raw);return r&&'retired'in r?null:r;});
}
export async function replacePeerCredential(owner:string,expected:string|null,next:PeerCredential|null,current:()=>boolean){
 if(nativePeerAvailable()&&folderPeerNative)return !!expected&&current()&&await folderPeerNative.replace(owner,expected,next?metadata(next):null);
 return ownerBrowserTransaction(db,store,owner,'readwrite',(raw,os)=>{
  const r=decode(owner,raw);if(!current()||r&&'retired'in r||(r?.revision??null)!==expected)return false;
  if(next){const checked=decode(owner,next);if(!checked||'retired'in checked)throw Error('Invalid peer credential.');os.put(checked);}
  else os.delete(owner);return true;
 });
}
export async function forgetDamagedPeerCredential(owner:string,current:()=>boolean){
 if(nativePeerAvailable()&&folderPeerNative)return current()&&await folderPeerNative.forgetDamaged(owner);
 return ownerBrowserTransaction(db,store,owner,'readwrite',(raw,os)=>{
  if(!current()||raw===undefined)return false;
  try{decode(owner,raw);return false;}catch{if(!current())return false;os.delete(owner);return true;}
 });
}
export async function retirePeerCredential(owner:string){
 if(folderPeerNative){await folderPeerNative.retire(owner);return;}
 return ownerBrowserTransaction(db,store,owner,'readwrite',(_raw,os)=>{os.put({owner,retired:true} satisfies Retired);});
}
