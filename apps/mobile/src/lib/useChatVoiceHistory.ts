import {useEffect,useRef} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {conversationalReply,mergeChatVoiceHistory,readChatVoiceHistory,type ChatVoice,type ConversationIntent} from '@foundation/core';

type State={key:string;lines:string[];loaded:boolean;writable:boolean;changed:boolean};
const empty=(key:string):State=>({key,lines:[],loaded:false,writable:true,changed:false});
// Serialize local writes per account. A slower old write must not replace a
// more recent selection after chat is reopened.
const queues=new Map<string,Promise<void>>();
function persist(key:string,lines:readonly string[]){
 const payload=JSON.stringify({version:1,lines});
 const prior=queues.get(key)??Promise.resolve();
 const next=prior.catch(()=>{}).then(()=>AsyncStorage.setItem(key,payload)).catch(()=>{});
 queues.set(key,next);
 void next.finally(()=>{if(queues.get(key)===next)queues.delete(key);});
}
export function useChatVoiceHistory(owner:string){
 const key='@lifequest/chat-voice-history/v1/'+owner;
 const ref=useRef<State>(empty(key));
 useEffect(()=>{
  const state=empty(key);ref.current=state;let active=true;
  void (queues.get(key)??Promise.resolve()).then(()=>AsyncStorage.getItem(key)).then(raw=>{
   if(!active||ref.current!==state)return;
   const saved=readChatVoiceHistory(raw);
   state.lines=mergeChatVoiceHistory(saved,state.lines);
   state.loaded=true;
   if(state.changed)persist(key,state.lines);
  }).catch(()=>{
   // Don't erase unreadable history; session-only variety continues.
   if(active&&ref.current===state){state.loaded=true;state.writable=false;}
  });
  return()=>{active=false;};
 },[key]);
 return (intent:Exclude<ConversationIntent,'today_plan'|'today_progress'>,previous:readonly string[],voice?:ChatVoice)=>{
  const state=ref.current.key===key?ref.current:null;
  const line=conversationalReply(intent,[...(state?.lines??[]),...previous],voice);
  if(state){
   state.lines=mergeChatVoiceHistory(state.lines,[line]);state.changed=true;
   if(state.loaded&&state.writable)persist(key,state.lines);
  }
  return line;
 };
}
