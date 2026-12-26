/** Current wallet comes from canonical user_state, not this bounded receipt list. */
export const walletHistoryLimit=30;
const labels:Record<string,string>={
 task_completed:'Task completed',task_uncompleted:'Task completion undone',
 prayer_marked:'Prayer recorded',prayer_marked_all_five_bonus:'Prayer recorded · daily bonus',prayer_unmarked:'Prayer record undone',
 x_daily_gift:'Daily gift',x_room_purchase:'Room shop purchase',player_look_purchase:'Player look purchase',player_style_purchase:'Theme or icon purchase',x_achievement:'Achievement reward',
 focus_session_claimed:'Focus session reward',
};
export type WalletReceipt={id:string;delta:number;label:string;createdAt:string};
export type WalletHistory={rows:WalletReceipt[];hasMore:boolean};
export function parseWalletHistory(value:unknown,owner:string):WalletHistory|null{
 if(!owner||!Array.isArray(value)||value.length>walletHistoryLimit+1)return null;
 const seen=new Set<string>(),rows:WalletReceipt[]=[];
 let last=Infinity;
 for(const row of value){
  if(!row||typeof row!=='object'||row.user_id!==owner||typeof row.id!=='string'||!row.id||seen.has(row.id)||
   typeof row.delta!=='number'||!Number.isSafeInteger(row.delta)||typeof row.reason!=='string'||!row.reason||
   typeof row.created_at!=='string'||!Number.isFinite(Date.parse(row.created_at)))return null;
  const time=Date.parse(row.created_at);if(time>last)return null;last=time;seen.add(row.id);
  rows.push({id:row.id,delta:row.delta,label:Object.hasOwn(labels,row.reason)?labels[row.reason]:'Other recorded wallet change',createdAt:row.created_at});
 }
 return {rows:rows.slice(0,walletHistoryLimit),hasMore:rows.length>walletHistoryLimit};
}
