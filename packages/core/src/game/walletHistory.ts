import {compareTimestampIdCursor,parseTimestampIdCursor,timestampIdBeforeFilter,type TimestampIdCursor} from '../shared/timestampIdCursor';

/** Current wallet comes from canonical user_state, never a receipt page. */
export const walletHistoryLimit=10;
const labels:Record<string,string>={
 task_completed:'Task completed',task_uncompleted:'Task completion undone',
 prayer_marked:'Prayer recorded',prayer_marked_all_five_bonus:'Prayer recorded · daily bonus',prayer_unmarked:'Prayer record undone',
 x_daily_gift:'Daily gift',x_room_purchase:'Room shop purchase',player_look_purchase:'Player look purchase',player_style_purchase:'Theme or icon purchase',x_achievement:'Achievement reward',
 focus_session_claimed:'Focus session reward',streak_grace_purchase:'Streak grace purchase',
};
export type WalletReceipt={id:string;delta:number;label:string;createdAt:string};
export type WalletCursor=TimestampIdCursor;
export type WalletBoundary={cursor:WalletCursor;inclusive:boolean};
export type WalletHistory={rows:WalletReceipt[];next:WalletCursor|null};
export const walletHistoryCursor=(row:Pick<WalletReceipt,'id'|'createdAt'>)=>parseTimestampIdCursor(row.id,row.createdAt);
export const walletHistoryFilter=(boundary:WalletBoundary)=>timestampIdBeforeFilter(boundary.cursor,boundary.inclusive);

/** Validate every returned row, including the extra lookahead. PostgreSQL
 * orders by the full microsecond timestamp and UUID, not JS millisecond Date.
 * The boundary is an exact prior receipt, never an offset or a guessed date. */
export function parseWalletHistory(value:unknown,owner:string,boundary:WalletBoundary|null=null):WalletHistory|null{
 return parseAppliedReceiptHistory(value,owner,boundary,reason=>Object.hasOwn(labels,reason)?labels[reason]:'Other recorded wallet change');
}
/** Gift history is the saved Coin-receipt history, not a reconstructed gift
 * ladder or a claim date guessed from the current profile calendar. Reject a
 * wrong reason or non-credit even in the extra lookahead. */
export function parseDailyGiftHistory(value:unknown,owner:string,boundary:WalletBoundary|null=null):WalletHistory|null{
 if(!Array.isArray(value)||value.length>walletHistoryLimit+1||value.some(row=>!row||typeof row!=='object'||row.reason!=='x_daily_gift'||
    typeof row.delta!=='number'||!Number.isSafeInteger(row.delta)||row.delta<=0))return null;
 return parseWalletHistory(value,owner,boundary);
}
/** Common projected ledger page. A caller may further constrain every exact
 * timestamp (including lookahead) without exposing the raw reason or refs. */
export function parseAppliedReceiptHistory(value:unknown,owner:string,boundary:WalletBoundary|null,label:(reason:string)=>string,within?:(cursor:WalletCursor)=>boolean):WalletHistory|null{
 if(!owner||!Array.isArray(value)||value.length>walletHistoryLimit+1||boundary&&!walletHistoryFilter(boundary))return null;
 const seen=new Set<string>(),rows:WalletReceipt[]=[];
 let last:WalletCursor|null=null;
 for(const row of value){
  if(!row||typeof row!=='object'||row.user_id!==owner||typeof row.id!=='string'||seen.has(row.id.toLowerCase())||
   typeof row.delta!=='number'||!Number.isSafeInteger(row.delta)||typeof row.reason!=='string'||!row.reason||
   typeof row.created_at!=='string')return null;
  const cursor=parseTimestampIdCursor(row.id,row.created_at);if(!cursor||within&&!within(cursor))return null;
  if(last&&compareTimestampIdCursor(cursor,last)>=0)return null;
  if(boundary){
   const cmp=compareTimestampIdCursor(cursor,boundary.cursor);
   if(!last&&(cmp>0||cmp===0&&!boundary.inclusive))return null;
   if(cursor.id.toLowerCase()===boundary.cursor.id.toLowerCase()&&(!boundary.inclusive||cmp!==0))return null;
  }
  last=cursor;seen.add(row.id.toLowerCase());
  rows.push({id:row.id,delta:row.delta,label:label(row.reason),createdAt:row.created_at});
 }
 const page=rows.slice(0,walletHistoryLimit);
 return {rows:page,next:rows.length>walletHistoryLimit?walletHistoryCursor(page[page.length-1]):null};
}
