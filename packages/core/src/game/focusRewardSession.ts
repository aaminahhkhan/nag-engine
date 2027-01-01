/** Separate from private study timers: this is a server-timed, explicitly
 * confirmed earning session. A claim receipt does not prove actual work. */
export const FOCUS_REWARD_MINUTES = [15, 25, 45] as const;
export type FocusRewardMinutes=typeof FOCUS_REWARD_MINUTES[number];
export type FocusRewardOutcome='active'|'active_exists'|'confirmed'|'too_early'|'needs_confirmation'|'claimed'|'cancelled'|'expired';
export type FocusRewardReceipt={outcome:'disabled'|'none'}|{
  outcome:FocusRewardOutcome;id:string;minutes:FocusRewardMinutes;serverNow:number;confirmAt:number;endsAt:number;confirmedAt:number|null;xp:number;coins:number;
};
const minute=60_000;
const outcomes:readonly FocusRewardOutcome[]=['active','active_exists','confirmed','too_early','needs_confirmation','claimed','cancelled','expired'];
function instant(value:unknown):number|null{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value))return null;
  const n=Date.parse(value);return Number.isFinite(n)?n:null;
}
function uuid(value:unknown):value is string{return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);}
export function parseFocusRewardReceipt(value:unknown):FocusRewardReceipt|null{
  if(!value||typeof value!=='object')return null;
  const v=value as Record<string,unknown>;
  if(v.outcome==='disabled')return {outcome:'disabled'};
  if(v.outcome==='none'&&v.id==null)return {outcome:'none'};
  if(!outcomes.includes(v.outcome as FocusRewardOutcome)||!uuid(v.id)||!FOCUS_REWARD_MINUTES.includes(v.duration_minutes as FocusRewardMinutes))return null;
  const serverNow=instant(v.server_now),confirmAt=instant(v.confirm_at),endsAt=instant(v.ends_at),
    confirmedAt=v.confirmed_at===null?null:instant(v.confirmed_at);
  if(serverNow===null||confirmAt===null||endsAt===null||(v.confirmed_at!==null&&confirmedAt===null)||
    endsAt-confirmAt!==Number(v.duration_minutes)*minute/2||serverNow<confirmAt-Number(v.duration_minutes)*minute/2||
    (confirmedAt!==null&&(confirmedAt<confirmAt||confirmedAt>=endsAt||confirmedAt>serverNow)))return null;
  if(v.outcome==='claimed'){
    if(confirmedAt===null||serverNow<endsAt||v.xp_awarded!==v.duration_minutes||v.coins_awarded!==Math.floor(Number(v.duration_minutes)/15))return null;
  }else if(v.xp_awarded!==0||v.coins_awarded!==0)return null;
  if(v.outcome==='confirmed'&&confirmedAt===null)return null;
  if(v.outcome==='needs_confirmation'&&confirmedAt!==null)return null;
  return {outcome:v.outcome as FocusRewardOutcome,id:v.id,minutes:v.duration_minutes as FocusRewardMinutes,serverNow,confirmAt,endsAt,confirmedAt,xp:v.xp_awarded as number,coins:v.coins_awarded as number};
}
export function focusRewardPhase(receipt:Exclude<FocusRewardReceipt,{outcome:'disabled'|'none'}>,elapsedMs:number){
  if(['claimed','cancelled','expired'].includes(receipt.outcome))return receipt.outcome as 'claimed'|'cancelled'|'expired';
  const now=receipt.serverNow+Math.max(0,Number.isFinite(elapsedMs)?elapsedMs:0);
  if(now>=receipt.endsAt+30*minute||receipt.confirmedAt===null&&now>=receipt.endsAt)return 'refresh' as const;
  if(receipt.confirmedAt===null)return now>=receipt.confirmAt?'confirm' as const:'working' as const;
  return now>=receipt.endsAt?'claim' as const:'working' as const;
}

export type FocusRewardJournal={version:1;owner:string;id:string;minutes:FocusRewardMinutes;stage:'start_pending'|'known'};
/** This is an exact technical retry pointer, not a portable work record. */
export function decodeFocusRewardJournal(raw:string|null,owner:string):FocusRewardJournal|null{
 if(raw===null)return null;
 const value=JSON.parse(raw) as Record<string,unknown>;
 if(!value||value.version!==1||!uuid(owner)||value.owner!==owner||!uuid(value.id)||
   !FOCUS_REWARD_MINUTES.includes(value.minutes as FocusRewardMinutes)||
   (value.stage!=='start_pending'&&value.stage!=='known'))throw Error('Invalid focus recovery record');
 return {version:1,owner,id:value.id,minutes:value.minutes as FocusRewardMinutes,stage:value.stage};
}
export function ownedFocusRewardReceipt(value:unknown,owner:string):FocusRewardReceipt|null{
 if(!value||typeof value!=='object'||(value as Record<string,unknown>).owner_id!==owner||!uuid(owner))return null;
 return parseFocusRewardReceipt(value);
}

export type FocusHistoryRow={id:string;minutes:FocusRewardMinutes;start:number;confirmed:number|null;closed:number|null;status:'active'|'claimed'|'cancelled'|'expired';xp:number;coins:number};
export type FocusRewardHistory={rows:FocusHistoryRow[];hasMore:boolean};
export function parseFocusRewardHistory(value:unknown,owner:string):FocusRewardHistory|null{
 if(!value||typeof value!=='object'||!uuid(owner))return null;
 const v=value as Record<string,unknown>;
 if(v.owner_id!==owner||!Array.isArray(v.rows)||v.rows.length>20||typeof v.has_more!=='boolean'||(v.has_more&&v.rows.length!==20))return null;
 const seen=new Set<string>(),rows:FocusHistoryRow[]=[];
 for(const item of v.rows){
  if(!item||typeof item!=='object')return null;
  const r=item as Record<string,unknown>,start=instant(r.starts_at),confirmed=r.confirmed_at===null?null:instant(r.confirmed_at),closed=r.closed_at===null?null:instant(r.closed_at);
  if(!uuid(r.id)||seen.has(r.id.toLowerCase())||(r.user_id!==undefined&&r.user_id!==owner)||!FOCUS_REWARD_MINUTES.includes(r.duration_minutes as FocusRewardMinutes)||start===null||
   (confirmed===null&&r.confirmed_at!==null)||(closed===null&&r.closed_at!==null)||
   !['active','claimed','cancelled','expired'].includes(String(r.status)))return null;
  const prev=rows.at(-1);if(prev&&start>prev.start)return null;
  const mins=r.duration_minutes as FocusRewardMinutes;
  if(confirmed!==null&&(confirmed<start+mins*30000||confirmed>=start+mins*60000))return null;
  if(r.status==='active'?(closed!==null):(closed===null||closed<start||confirmed!==null&&closed<confirmed))return null;
  if(r.status==='claimed'){
   if(closed===null||closed<start+mins*60000||confirmed===null||r.xp_awarded!==mins||r.coins_awarded!==Math.floor(mins/15))return null;
  }else if(r.xp_awarded!==0||r.coins_awarded!==0)return null;
  seen.add(r.id.toLowerCase());rows.push({id:r.id,minutes:mins,start,confirmed,closed,status:r.status as FocusHistoryRow['status'],xp:r.xp_awarded as number,coins:r.coins_awarded as number});
 }
 return {rows,hasMore:v.has_more};
}

/** Existing complete archive RPC returns at most 5,000 account-owned rows,
 * newest first. Verify every row and ordering across the old 20-row parser's
 * chunk boundaries; don't infer missing records or expose unknown fields. */
export function parseFocusRewardArchive(value:unknown,owner:string):FocusRewardHistory|null{
 if(!value||typeof value!=='object'||!uuid(owner))return null;
 const v=value as Record<string,unknown>;
 if(v.owner_id!==owner||v.has_more===true||!Array.isArray(v.rows)||v.rows.length>5000)return null;
 const rows:FocusHistoryRow[]=[],seen=new Set<string>();
 let previous:{ms:number;sub:number;id:string}|null=null;
 for(let offset=0;offset<v.rows.length;offset+=20){
  const raw=v.rows.slice(offset,offset+20),part=parseFocusRewardHistory({owner_id:owner,rows:raw,has_more:false},owner);
  if(!part)return null;
  for(let i=0;i<part.rows.length;i++){
   const row=part.rows[i],id=row.id.toLowerCase(),fraction=(raw[i].starts_at as string).match(/\.(\d+)(?:Z|[+-]\d{2}:\d{2})$/)?.[1]??'';
   if(fraction.length>6||seen.has(id))return null;
   // PostgreSQL timestamptz may carry microseconds beyond JS Date's ms.
   // Compare those before the UUID tie-breaker, rather than rounding a
   // distinct start into a false equal-instant UUID-order violation.
   const sub=Number(fraction.padEnd(6,'0').slice(3,6)),cur={ms:row.start,sub,id};
   if(previous&&(cur.ms>previous.ms||cur.ms===previous.ms&&(cur.sub>previous.sub||cur.sub===previous.sub&&cur.id>previous.id)))return null;
   seen.add(id);previous=cur;rows.push(row);
  }
 }
 return {rows,hasMore:false};
}

export type FocusRecoverySnapshot={active:FocusHistoryRow|null;latest:FocusHistoryRow|null};
/** Read-only saved-state recovery: an active record can still need an explicit
 * server Check. The latest record does not identify a lost local request. */
export function parseFocusRecoverySnapshot(value:unknown,owner:string):FocusRecoverySnapshot|null{
 if(!value||typeof value!=='object'||!uuid(owner))return null;
 const v=value as Record<string,unknown>;
 if(v.owner_id!==owner||!('active'in v)||!('latest'in v))return null;
 const read=(item:unknown)=>item===null?null:parseFocusRewardHistory({owner_id:owner,rows:[item],has_more:false},owner)?.rows[0]??undefined;
 const active=read(v.active),latest=read(v.latest);
 if(active===undefined||latest===undefined)return null;
 if(active&&(active.status!=='active'||!latest||active.start>latest.start))return null;
 if(latest?.status==='active'&&(!active||active.id!==latest.id))return null;
 if(active&&latest?.id===active.id&&JSON.stringify(active)!==JSON.stringify(latest))return null;
 return {active,latest};
}
