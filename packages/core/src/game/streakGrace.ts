import {validProjectDate} from '../planner/projects';
export type GraceRun={known:boolean;goodDays:number;protectedDays:number;historyLimited:boolean};
export type GraceCandidate={day:string;goodDays:number;protectedDays:number};
export type GraceSnapshot={owner:string;day:string;zone:string;coins:number;level:number;price:number;factualStreak:number;tokenId:string|null;tokenSource:'gift'|'shop'|null;run:GraceRun;candidate:GraceCandidate|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nat=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const obj=(v:unknown)=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const bounded=(v:unknown):v is number=>nat(v)&&v<=90;
export function parseGraceSnapshot(value:unknown,owner:string,day:string,zone:string):GraceSnapshot|null{
 const v=obj(value);
 if(!v||v.owner_id!==owner||v.profile_day!==day||v.zone!==zone||!validProjectDate(day)||!nat(v.coins)||!nat(v.level)||v.level<1||v.price!==25||!nat(v.factual_streak)||
  !(v.token_id===null&&v.token_source===null||typeof v.token_id==='string'&&uuid.test(v.token_id)&&(v.token_source==='gift'||v.token_source==='shop')))return null;
 const run=obj(v.run);
 if(!run||typeof run.known!=='boolean'||typeof run.history_limited!=='boolean'||!bounded(run.good_days)||!bounded(run.protected_days)||run.good_days+run.protected_days>90||(!run.known&&(run.good_days!==0||run.protected_days!==0)))return null;
 let candidate:GraceCandidate|null=null;
 if(v.candidate!==null){
  const c=obj(v.candidate);const yesterday=new Date(day+'T00:00:00Z');yesterday.setUTCDate(yesterday.getUTCDate()-1);
  if(!v.token_id||!c||c.day!==yesterday.toISOString().slice(0,10)||!bounded(c.good_days)||c.good_days<1||!bounded(c.protected_days)||c.protected_days<1||c.good_days+c.protected_days>90)return null;
  candidate={day:String(c.day),goodDays:c.good_days,protectedDays:c.protected_days};
 }
 return {owner,day,zone,coins:v.coins,level:v.level,price:25,factualStreak:v.factual_streak,tokenId:v.token_id as string|null,tokenSource:v.token_source as 'gift'|'shop'|null,
  run:{known:run.known,goodDays:run.good_days,protectedDays:run.protected_days,historyLimited:run.history_limited},candidate};
}
export function parseGraceBuy(value:unknown,review:GraceSnapshot,requestId:string){
 const v=obj(value);
 if(!v||v.owner_id!==review.owner||v.request_id!==requestId||v.price!==review.price||!nat(v.coins_after)||!['purchased','already_owned','locked','price_changed','wallet_changed','not_enough_coins'].includes(String(v.outcome)))return null;
 if(v.outcome==='purchased'&&(typeof v.replayed!=='boolean'||v.coins_after!==review.coins-review.price))return null;
 return {outcome:String(v.outcome),coins:v.coins_after};
}
export function parseGraceUse(value:unknown,review:GraceSnapshot,requestId:string){
 const v=obj(value),c=review.candidate;
 if(!v||v.owner_id!==review.owner||v.request_id!==requestId||!c)return null;
 if(v.outcome==='review_changed')return {outcome:'review_changed' as const};
 if(v.outcome!=='used'||v.token_id!==review.tokenId||v.day!==c.day||v.good_days!==c.goodDays||v.protected_days!==c.protectedDays||typeof v.replayed!=='boolean')return null;
 return {outcome:'used' as const};
}
