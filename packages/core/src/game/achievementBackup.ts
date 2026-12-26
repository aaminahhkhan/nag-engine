import {ACHIEVEMENT_PHOTO_MAX_CHARS,readAchievementCard,type AchievementProofCard,type AchievementPhoto} from './achievementProof';
export const PROOF_BACKUP_MAX_CARDS=20;
export const PROOF_BACKUP_MAX_BYTES=6_000_000;
export type ProofBackupMeta={id:string;token:string;title:string;createdAt:string;backedUpAt:string;photoChars:number};
export type ProofBackupList={owner:string;revision:number;usedBytes:number;rows:ProofBackupMeta[]};
export type ProofBackupOutcome='saved'|'already_saved'|'conflict'|'stale'|'quota'|'removed'|'already_removed';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idPattern=/^[a-zA-Z0-9-]{1,80}$/;
const validRevision=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const validDate=(d:unknown):d is string=>typeof d==='string'&&Number.isFinite(Date.parse(d));
const obj=(value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
/** Inspect a bounded encoded header before a cloud copy is rendered. The
 * app's normal photo normalization emits JPEG at up to 1024x1024. Never
 * decode a remotely supplied oversized image on a phone merely to test it. */
export function safeAchievementBackupPhoto(photo:AchievementPhoto):boolean{
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
 const source=photo.base64.slice(0,87384); // at most 65,538 decoded header bytes
 const bytes=new Uint8Array(Math.floor(source.length/4)*3);let length=0;
 for(let i=0;i+3<source.length;i+=4){
  const a=alphabet.indexOf(source[i]),b=alphabet.indexOf(source[i+1]),c=alphabet.indexOf(source[i+2]),d=alphabet.indexOf(source[i+3]);
  if(a<0||b<0)break;bytes[length++]=(a<<2)|(b>>4);
  if(c<0)break;bytes[length++]=((b&15)<<4)|(c>>2);
  if(d<0)break;bytes[length++]=((c&3)<<6)|d;
 }
 const size=(w:number,h:number)=>Number.isInteger(w)&&Number.isInteger(h)&&w>=1&&h>=1&&w<=1024&&h<=1024;
 const u32=(p:number)=>bytes[p]*16777216+bytes[p+1]*65536+bytes[p+2]*256+bytes[p+3];
 if(photo.mime==='image/png'){
  return length>=24&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&
   bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10&&u32(8)===13&&
   bytes[12]===73&&bytes[13]===72&&bytes[14]===68&&bytes[15]===82&&size(u32(16),u32(20));
 }
 if(length<4||bytes[0]!==255||bytes[1]!==216)return false;
 let pos=2;
 while(pos+3<length){
  if(bytes[pos++]!==255)return false;
  while(pos<length&&bytes[pos]===255)pos++;
  const marker=bytes[pos++];
  if(marker===218||marker===217)return false;
  if(marker===216||marker>=208&&marker<=215)continue;
  const segment=bytes[pos]*256+bytes[pos+1];
  if(segment<2||pos+segment>length)return false;
  if(marker>=192&&marker<=207&&![196,200,204].includes(marker)){
   if(segment<8)return false;
   return size(bytes[pos+5]*256+bytes[pos+6],bytes[pos+3]*256+bytes[pos+4]);
  }
  pos+=segment;
 }
 return false;
}
export function sameAchievementCard(a:AchievementProofCard,b:AchievementProofCard):boolean{
 return a.id===b.id&&a.title===b.title&&a.note===b.note&&a.createdAt===b.createdAt&&a.photo.mime===b.photo.mime&&a.photo.base64===b.photo.base64;
}
export function parseProofBackupList(value:unknown,owner:string):ProofBackupList|null{
 const v=obj(value);
 if(!v||!owner||v.owner_id!==owner||!validRevision(v.revision)||!validRevision(v.used_bytes)||v.used_bytes>PROOF_BACKUP_MAX_BYTES||
    !Array.isArray(v.rows)||v.rows.length>PROOF_BACKUP_MAX_CARDS)return null;
 const rows:ProofBackupMeta[]=[],ids=new Set<string>();
 for(const raw of v.rows){
  const r=obj(raw);
  if(!r||typeof r.id!=='string'||!idPattern.test(r.id)||ids.has(r.id)||typeof r.token!=='string'||!uuid.test(r.token)||
   typeof r.title!=='string'||!r.title.trim()||r.title.length>80||!validDate(r.created_at)||!validDate(r.backed_up_at)||
   !validRevision(r.photo_chars)||r.photo_chars<16||r.photo_chars>ACHIEVEMENT_PHOTO_MAX_CHARS)return null;
  ids.add(r.id);rows.push({id:r.id,token:r.token,title:r.title,createdAt:r.created_at,backedUpAt:r.backed_up_at,photoChars:r.photo_chars});
 }
 if(v.used_bytes<rows.reduce((sum,row)=>sum+row.photoChars,0))return null;
 return {owner,revision:v.revision,usedBytes:v.used_bytes,rows};
}
export function parseProofBackupReceipt(value:unknown,owner:string,id:string,action:'save'|'remove'):{outcome:ProofBackupOutcome;revision:number;token?:string}|null{
 const v=obj(value);
 if(!v||!owner||v.owner_id!==owner||v.id!==id||!idPattern.test(id)||!validRevision(v.revision)||typeof v.outcome!=='string')return null;
 const allowed=action==='save'?['saved','already_saved','conflict','stale','quota']:['removed','already_removed','stale'];
 if(!allowed.includes(v.outcome))return null;
 if((v.outcome==='saved'||v.outcome==='already_saved')&&(typeof v.token!=='string'||!uuid.test(v.token)))return null;
 return {outcome:v.outcome as ProofBackupOutcome,revision:v.revision,...(typeof v.token==='string'?{token:v.token}:{})};
}
export function parseProofBackupRead(value:unknown,owner:string,meta:ProofBackupMeta):AchievementProofCard|null{
 const v=obj(value);
 if(!v||v.owner_id!==owner||v.id!==meta.id||v.token!==meta.token||v.outcome!=='found')return null;
 const c=readAchievementCard(v.card);
 return c&&safeAchievementBackupPhoto(c.photo)&&c.id===meta.id&&c.title===meta.title&&c.createdAt===new Date(meta.createdAt).toISOString()&&c.photo.base64.length===meta.photoChars?c:null;
}
export function validateProofArchive(value:unknown,owner:string):Record<string,unknown>[]{
 const v=obj(value);
 if(!v||!owner||v.owner_id!==owner||!Array.isArray(v.rows)||v.rows.length>PROOF_BACKUP_MAX_CARDS)throw Error('Cloud proof account or record format changed. No export was prepared.');
 const ids=new Set<string>(),rows:Record<string,unknown>[]=[];
 for(const raw of v.rows){
  const r=obj(raw),card=readAchievementCard(r?.card);
  if(!r||r.user_id!==owner||!validDate(r.backed_up_at)||!card||ids.has(card.id))throw Error('Cloud proof records could not be verified. No export was prepared.');
  ids.add(card.id);rows.push({user_id:owner,card,backed_up_at:r.backed_up_at});
 }
 return rows;
}
