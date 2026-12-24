/** Optional device-only transcript, independent of editable planner memory.
 * Stored rows are display-only; no action IDs, memory objects or AI context. */
export const CHAT_HISTORY_LIMIT=120;
export const CHAT_HISTORY_TEXT_LIMIT=4000;
export type DeviceChatRow={id:string;from:'you'|'x';text:string;at:string};
export type DeviceChatHistory={version:1;owner:string;messages:DeviceChatRow[];draft:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const exactKeys=(value:object,keys:string[])=>Object.keys(value).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(value,k));
export const deviceChatKey=(owner:string)=>'@lifequest/device-chat-history/v1/'+owner;
export function decodeDeviceChatHistory(raw:string|null,owner:string):DeviceChatHistory|null{
 if(raw===null||raw.length>500_000)return null;
 try{
  const parsed:unknown=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object')return null;
  const r=parsed as DeviceChatHistory;
  if(!exactKeys(r,['version','owner','messages','draft'])||r.version!==1||r.owner!==owner||!uuid.test(owner)||typeof r.draft!=='string'||r.draft.length>1500||!Array.isArray(r.messages)||r.messages.length>CHAT_HISTORY_LIMIT)return null;
  const ids=new Set<string>();
  for(const row of r.messages){
   if(!row||typeof row!=='object'||!exactKeys(row,['id','from','text','at'])||typeof row.id!=='string'||!uuid.test(row.id)||ids.has(row.id)||
    !['you','x'].includes(row.from)||typeof row.text!=='string'||!row.text.trim()||row.text.length>CHAT_HISTORY_TEXT_LIMIT||
    typeof row.at!=='string'||!Number.isFinite(Date.parse(row.at))||new Date(row.at).toISOString()!==row.at)return null;
   ids.add(row.id);
  }
  return r;
 }catch{return null;}
}
export function displayOnlyChatRow(message:{from:'you'|'x';text:string;recall?:readonly unknown[]},id:string,at:Date):DeviceChatRow{
 const text=message.recall?.length?'This reply used a private memory note and was not saved here.':message.text;
 const suffix='… [long message shortened in saved history]';
 return {id,from:message.from,text:text.length>CHAT_HISTORY_TEXT_LIMIT?text.slice(0,CHAT_HISTORY_TEXT_LIMIT-suffix.length)+suffix:text,at:at.toISOString()};
}
export function updateDeviceChatHistory(store:DeviceChatHistory,rows:readonly DeviceChatRow[],draft:string):DeviceChatHistory{
 const ids=new Set(store.messages.map(r=>r.id));
 const next=[...store.messages];
 for(const row of rows){if(!ids.has(row.id)&&row.text.trim()){ids.add(row.id);next.push(row);}}
 const result={...store,messages:next.slice(-CHAT_HISTORY_LIMIT),draft:draft.slice(0,1500)};
 while(result.messages.length&&JSON.stringify(result).length>500_000)result.messages.shift();
 return result;
}
