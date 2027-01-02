import {profileDayKey} from '../clock/profileDay';
import {validProjectDate} from './projects';
import {validLifeQuestTimezone} from './onboarding';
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

export type SavedChatSender='all'|DeviceChatRow['from'];
export type SavedChatQuery={text:string;sender:SavedChatSender;day?:string};
/** Literal local text search. Results are display-only and never inserted
 * into chat, memory, planner or model requests. Sort exact recorded instants
 * newest first, retaining deterministic order for messages at the same tick. */
export function searchSavedChat(rows:readonly DeviceChatRow[],query:SavedChatQuery,zone:string):DeviceChatRow[]{
 if(typeof query.text!=='string'||query.text.length>160||!['all','you','x'].includes(query.sender)||query.day!==undefined&&(!validProjectDate(query.day)||!validLifeQuestTimezone(zone)))return [];
 const needle=query.text.trim().normalize('NFKC').toLowerCase();
 return rows.map((row,index)=>({row,index})).filter(({row})=>
  (query.sender==='all'||row.from===query.sender)&&(!query.day||profileDayKey(new Date(row.at),zone)===query.day)&&
  (!needle||row.text.normalize('NFKC').toLowerCase().includes(needle)))
 .sort((a,b)=>b.row.at.localeCompare(a.row.at)||b.index-a.index).map(result=>result.row);
}

/** A selection is exact and all-or-none. Missing/duplicate/foreign IDs
 * are refused instead of deleting whichever matching text happens to remain. */
export function removeSavedChatRows(store:DeviceChatHistory,ids:readonly string[]):DeviceChatHistory|null{
 if(!Array.isArray(ids)||!ids.length||ids.length>CHAT_HISTORY_LIMIT||ids.some(id=>typeof id!=='string'||!uuid.test(id))||new Set(ids).size!==ids.length)return null;
 const wanted=new Set(ids);
 if(ids.some(id=>!store.messages.some(row=>row.id===id)))return null;
 return {...store,messages:store.messages.filter(row=>!wanted.has(row.id))};
}


export const SAVED_CHAT_COPY_LIMIT=20;
export type SavedChatTextCopy={rows:DeviceChatRow[];text:string;filename:string};
/** Generate a bounded, display-only copy of an explicitly selected subset.
 * Chronological order follows recorded instants and original stable position.
 * No draft, owner ID, row ID, memory object, or hidden conversation is added. */
export function buildSavedChatTextCopy(rows:readonly DeviceChatRow[],ids:readonly string[],zone:string):SavedChatTextCopy|null{
 if(!validLifeQuestTimezone(zone)||!Array.isArray(rows)||rows.length>CHAT_HISTORY_LIMIT||
    !Array.isArray(ids)||!ids.length||ids.length>SAVED_CHAT_COPY_LIMIT||
    ids.some(id=>typeof id!=='string'||!uuid.test(id))||new Set(ids).size!==ids.length)return null;
 const wanted=new Set(ids),seen=new Set<string>();
 for(const row of rows){
  if(!row||typeof row!=='object'||!exactKeys(row,['id','from','text','at'])||typeof row.id!=='string'||!uuid.test(row.id)||seen.has(row.id)||
     !['you','x'].includes(row.from)||typeof row.text!=='string'||!row.text.trim()||row.text.length>CHAT_HISTORY_TEXT_LIMIT||
     typeof row.at!=='string'||!Number.isFinite(Date.parse(row.at))||new Date(row.at).toISOString()!==row.at)return null;
  seen.add(row.id);
 }
 const chosen=rows.map((row,index)=>({row,index})).filter(({row})=>wanted.has(row.id)).sort((a,b)=>a.row.at.localeCompare(b.row.at)||a.index-b.index).map(({row})=>({...row}));
 if(chosen.length!==ids.length)return null;
 try{
  const format=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const day=profileDayKey(new Date(chosen[0].at),zone);
  if(!day||!validProjectDate(day))return null;
  const text=['LifeQuest · selected saved messages','Private local text copy · '+chosen.length+' selected message'+(chosen.length===1?'':'s'),
   'Profile timezone: '+zone,'Only the selected saved copies are included, in recorded order. This is not a full conversation or backup. Unsent drafts and separate memory notes are excluded.',
   ...chosen.map((row,index)=>[(index+1)+'. '+(row.from==='you'?'You':'X')+' · '+format.format(new Date(row.at))+' ('+row.at+')',row.text].join('\n'))].join('\n\n')+'\n';
  return {rows:chosen,text,filename:'lifequest-saved-chat-'+day+'.txt'};
 }catch{return null;}
}
