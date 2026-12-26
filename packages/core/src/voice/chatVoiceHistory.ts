import {chatVoiceBank} from '../planner/chatVoiceBank';

/** Only the application's own authored lines can enter the voice rotation
 * store. No user message, task name, or AI reply is ever persisted here. */
const authored=new Set(Object.values(chatVoiceBank).flatMap(entry=>
  Object.values(entry).flatMap(lines=>lines)));
export const CHAT_VOICE_HISTORY_LIMIT=120;
export function isAuthoredChatVoiceLine(value:unknown):value is string{
  return typeof value==='string'&&authored.has(value);
}
export function mergeChatVoiceHistory(a:readonly string[],b:readonly string[]):string[]{
  // Most recent copy wins. A fixed-size ring keeps the selection lightweight.
  return [...new Set([...a,...b].reverse().filter(isAuthoredChatVoiceLine))]
    .slice(0,CHAT_VOICE_HISTORY_LIMIT).reverse();
}
export function readChatVoiceHistory(raw:string|null):string[]{
  if(raw===null)return [];
  const parsed:unknown=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object'||(parsed as {version?:unknown}).version!==1||
     !Array.isArray((parsed as {lines?:unknown}).lines))throw new Error('Invalid voice history');
  // Obsolete authored phrases can harmlessly disappear after copy updates.
  return mergeChatVoiceHistory([], (parsed as {lines:unknown[]}).lines.filter(isAuthoredChatVoiceLine));
}
