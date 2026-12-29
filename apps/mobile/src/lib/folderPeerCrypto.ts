import {MAX_FOLDER_TRANSFER_BYTES,parseFolderTransfer,type FolderTransfer} from '@foundation/core';
import {folderPeerNative} from '../../modules/folder-evidence';
import {browserOwnerId} from './ownedBrowserRecordStore';
const HEX=/^[0-9a-f]{64}$/;
const base64=/^[A-Za-z0-9+/]+={0,2}$/;
const utf8=(s:string)=>new TextEncoder().encode(s);
const hex=(b:ArrayBuffer|Uint8Array)=>Array.from(b instanceof Uint8Array?b:new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const unhex=(s:string)=>Uint8Array.from(s.match(/.{2}/g)??[],n=>parseInt(n,16));
const hash=async(s:string)=>hex(await crypto.subtle.digest('SHA-256',utf8(s)));
export type NativePeerKey={native:true;owner:string;pairId:string;deviceId:string};
export type PeerKey=CryptoKey|NativePeerKey;
export const isNativePeerKey=(key:PeerKey):key is NativePeerKey=>'native'in key;
export function nativePeerAvailable(){try{return !!folderPeerNative?.available();}catch{return false;}}
export function browserPeerCryptoAvailable(){return typeof window!=='undefined'&&window.isSecureContext&&typeof indexedDB!=='undefined'&&typeof crypto!=='undefined'&&!!crypto.subtle&&typeof crypto.randomUUID==='function';}
export const peerCryptoAvailable=()=>nativePeerAvailable()||browserPeerCryptoAvailable();
export function normalizePeerCode(raw:string){const s=raw.replace(/[\s-]/g,'').toLowerCase();return HEX.test(s)?s:null;}
export const formatPeerCode=(s:string)=>s.match(/.{1,8}/g)?.join('-')??'';
export const newPeerCode=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
/** Pair identifier is derived from secret and owner; no need to send a UUID
 * separately. The join verifier and encryption key use distinct HKDF labels.
 * Neither the raw invitation nor encryption key is sent to the service. */
export async function derivePeerInvitation(owner:string,raw:string){
 const code=normalizePeerCode(raw);if(!code||!browserOwnerId.test(owner)||!browserPeerCryptoAvailable())throw Error('Invalid peer invitation.');
 const idBytes=unhex((await hash('lifequest-peer-id-v1:'+owner+':'+code)).slice(0,32));
 idBytes[6]=(idBytes[6]&15)|64;idBytes[8]=(idBytes[8]&63)|128;
 const id=hex(idBytes),pairId=id.slice(0,8)+'-'+id.slice(8,12)+'-'+id.slice(12,16)+'-'+id.slice(16,20)+'-'+id.slice(20);
 const material=await crypto.subtle.importKey('raw',unhex(code),'HKDF',false,['deriveBits','deriveKey']);
 const salt=utf8('lifequest-peer-v1:'+owner+':'+pairId);
 const key=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info:utf8('snapshot-aes-gcm')},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const joinProof=hex(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info:utf8('invitation-proof')},material,256));
 return {pairId,key,joinProof,inviteHash:await hash(joinProof)};
}
export async function describePeerInvitation(owner:string,raw:string){
 const code=normalizePeerCode(raw);if(!code||!browserOwnerId.test(owner))throw Error('Invalid invitation.');
 if(nativePeerAvailable()&&folderPeerNative)return folderPeerNative.describe(owner,code);
 const d=await derivePeerInvitation(owner,code);return {pairId:d.pairId,joinProof:d.joinProof};
}
export async function createPeerProofKey(){return crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256',length:256},false,['sign']);}
export async function peerDeviceProof(owner:string,pairId:string,deviceId:string,proofKey:PeerKey){
 if(![owner,pairId,deviceId].every(x=>browserOwnerId.test(x)))throw Error('Invalid device identity.');
 if(isNativePeerKey(proofKey)){if(!folderPeerNative||proofKey.owner!==owner||proofKey.pairId!==pairId||proofKey.deviceId!==deviceId)throw Error('Connection changed.');return folderPeerNative.proof(owner,pairId,deviceId);}
 return hex(await crypto.subtle.sign('HMAC',proofKey,utf8('lifequest-peer-device-v1:'+owner+':'+pairId+':'+deviceId)));
}
export type PeerMessageContext={owner:string;pairId:string;scopeId:string;messageId:string;sequence:number};
function validateContext(context:PeerMessageContext){
 if(![context.owner,context.pairId,context.scopeId,context.messageId].every(x=>browserOwnerId.test(x))||!Number.isSafeInteger(context.sequence)||context.sequence<1||context.sequence>1e9)throw Error('Invalid message scope.');
}
function associated(context:PeerMessageContext){
 validateContext(context);return utf8('LifeQuest paired folder v1:'+context.owner+':'+context.pairId+':'+context.scopeId+':'+context.messageId+':'+context.sequence);
}
export async function sealPeerSnapshot(key:PeerKey,context:PeerMessageContext,text:string){
 if(isNativePeerKey(key))throw Error('Native devices are receiving only.');
 const bytes=utf8(text);if(!bytes.length||bytes.length>MAX_FOLDER_TRANSFER_BYTES)throw Error('Folder list is too large.');
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:associated(context),tagLength:128},key,bytes));
 const combined=new Uint8Array(iv.length+cipher.length);combined.set(iv);combined.set(cipher,iv.length);
 return btoa(String.fromCharCode(...combined));
}
export async function openPeerSnapshot(key:PeerKey,context:PeerMessageContext,sealed:string,now:number):Promise<{snapshot:FolderTransfer;waitForClock:boolean}>{
 if(!base64.test(sealed)||sealed.length%4||sealed.length>21884)throw Error('Invalid ciphertext.');
 let plain:Uint8Array;
 if(isNativePeerKey(key)){
  validateContext(context);
  if(!folderPeerNative||key.owner!==context.owner||key.pairId!==context.pairId)throw Error('Connection changed.');
  const bytes=await folderPeerNative.open(context.owner,context.pairId,key.deviceId,context.scopeId,context.messageId,context.sequence,sealed);
  if(!Array.isArray(bytes)||!bytes.length||bytes.length>MAX_FOLDER_TRANSFER_BYTES||!bytes.every(b=>Number.isInteger(b)&&b>=0&&b<=255))throw Error('Invalid decrypted bytes.');
  plain=Uint8Array.from(bytes);
 }else{
  const bytes=Uint8Array.from(atob(sealed),c=>c.charCodeAt(0));
  if(bytes.length<29||bytes.length>16412)throw Error('Invalid ciphertext.');
  plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:associated(context),tagLength:128},key,bytes.slice(12)));
 }
 const parsed=parseFolderTransfer(plain,now);if('snapshot'in parsed)return {snapshot:parsed.snapshot,waitForClock:false};
 const near=parseFolderTransfer(plain,now+5*60_000);if('snapshot'in near&&near.snapshot.capturedAt>now)return {snapshot:near.snapshot,waitForClock:true};
 throw Error('The encrypted folder list was invalid.');
}
