import * as Crypto from 'expo-crypto';
import {parseFolderTransfer,MAX_FOLDER_TRANSFER_BYTES,type FolderTransfer} from '@foundation/core';
import {supabase} from './supabase';

export const FOLDER_CODE_LENGTH=32;
const codePattern=/^[0-9a-f]{32}$/;
const hashPattern=/^[0-9a-f]{64}$/;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sealedPattern=/^[A-Za-z0-9+/]+={0,2}$/;
export function normalizeFolderCode(raw:string):string|null{
 const normalized=raw.replace(/[\s-]/g,'').toLowerCase();
 return codePattern.test(normalized)?normalized:null;
}
export function formatFolderCode(code:string){return code.match(/.{1,8}/g)?.join('-')??'';}
function utf8(text:string){
 // RN and web share the same UTF-8 encoding as the portable-list parser.
 const encoded=encodeURIComponent(text),out:number[]=[];
 for(let i=0;i<encoded.length;i++){if(encoded[i]==='%'){out.push(parseInt(encoded.slice(i+1,i+3),16));i+=2;}else out.push(encoded.charCodeAt(i));}
 return Uint8Array.from(out);
}
const context=(owner:string,hash:string)=>utf8('LifeQuest folder handoff v1:'+owner+':'+hash);
async function hashCode(owner:string,code:string){return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,'lifequest-folder-handoff:v1:'+owner+':'+code);}
export type PreparedFolderCode={code:string;hash:string;sealed:string};
export async function encryptFolderList(owner:string,text:string):Promise<PreparedFolderCode>{
 const plaintext=utf8(text);
 if(!plaintext.length||plaintext.length>MAX_FOLDER_TRANSFER_BYTES)throw Error('Invalid folder list');
 const key=await Crypto.AESEncryptionKey.generate(Crypto.AESKeySize.AES128);
 const code=(await key.encoded('hex')).toLowerCase();
 if(!codePattern.test(code))throw Error('Could not create code');
 const hash=await hashCode(owner,code);
 const sealed=await Crypto.aesEncryptAsync(plaintext,key,{nonce:{length:12},tagLength:16,additionalData:context(owner,hash)});
 const encoded=await sealed.combined('base64');
 if(typeof encoded!=='string'||encoded.length>21884||!sealedPattern.test(encoded))throw Error('Could not encrypt list');
 return {code,hash,sealed:encoded};
}
export async function folderCodeHash(owner:string,raw:string){
 const code=normalizeFolderCode(raw);if(!code)throw Error('Enter all 32 characters of the device code.');
 return hashCode(owner,code);
}
export async function decryptFolderList(owner:string,raw:string,hash:string,sealed:string,now:number):Promise<{snapshot:FolderTransfer;waitForClock:boolean}>{
 const code=normalizeFolderCode(raw);
 if(!code||!hashPattern.test(hash)||await hashCode(owner,code)!==hash||!sealedPattern.test(sealed)||sealed.length>21884||sealed.length%4!==0)throw Error('Invalid device transfer');
 const key=await Crypto.AESEncryptionKey.import(code,'hex');
 const data=Crypto.AESSealedData.fromCombined(sealed,{ivLength:12,tagLength:16});
 const bytes=await Crypto.aesDecryptAsync(data,key,{additionalData:context(owner,hash),output:'bytes'});
 const result=parseFolderTransfer(bytes,now);
 if('snapshot'in result)return {snapshot:result.snapshot,waitForClock:false};
 // Very small device clock discrepancies should not destroy a legitimate
 // single-use transfer. Retain a valid near-future snapshot only in memory;
 // the ordinary card review still requires the local clock to reach it.
 const near=parseFolderTransfer(bytes,now+5*60_000);
 if('snapshot'in near&&near.snapshot.capturedAt>now)return {snapshot:near.snapshot,waitForClock:true};
 throw Error('The decrypted list was invalid or its date is not yet valid.');
}
export type HandoffReceipt=
 |{status:'unavailable'}
 |{status:'created'|'pending';id:string;matchesCode:boolean;expiresAt:string}
 |{status:'claimed';hash:string;sealed:string}
 |{status:'revoked';id:string};
export async function folderHandoff(owner:string,operation:'status'|'create'|'claim'|'revoke',isCurrent:()=>boolean,hash?:string,sealed?:string,offerId?:string):Promise<HandoffReceipt>{
 const client=supabase;
 if(!client||!isCurrent())throw Error('Account or review changed.');
 const before=await client.auth.getSession();
 if(!isCurrent()||before.error||before.data.session?.user.id!==owner)throw Error('Account changed.');
 const {data,error}=await client.rpc('lifequest_folder_handoff',{expected_owner:owner,operation,token_hash:hash??null,sealed:sealed??null,offer_id:offerId??null});
 if(error||!isCurrent())throw Error('Transfer could not be confirmed.');
 const after=await client.auth.getSession();
 if(!isCurrent()||after.error||after.data.session?.user.id!==owner||data?.owner_id!==owner)throw Error('Account or receipt changed.');
 if(data.status==='unavailable'&&(operation==='status'||operation==='claim'||operation==='revoke'))return {status:'unavailable'};
 if((data.status==='created'&&operation==='create'||data.status==='pending'&&(operation==='status'||operation==='create'))&&
  typeof data.offer_id==='string'&&uuidPattern.test(data.offer_id)&&typeof data.matches_code==='boolean'&&typeof data.expires_at==='string'&&Number.isFinite(Date.parse(data.expires_at))&&
  (data.status!=='created'||data.matches_code===true)&&(hash!==undefined||!data.matches_code))return {status:data.status,id:data.offer_id,matchesCode:data.matches_code,expiresAt:data.expires_at};
 if(data.status==='claimed'&&operation==='claim'&&data.token_hash===hash&&typeof data.sealed==='string'&&data.sealed.length<=21884&&sealedPattern.test(data.sealed))return {status:'claimed',hash:data.token_hash,sealed:data.sealed};
 if(data.status==='revoked'&&operation==='revoke'&&data.offer_id===offerId)return {status:'revoked',id:data.offer_id};
 throw Error('Unexpected transfer receipt.');
}
