import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import storage from './accountStorage';
import {decodeLocalAISetting,encodeLocalAISetting,localAIConfig,type LocalAIConfig,type LocalAISetting} from './localPlannerAI';
const fallback=localAIConfig(process.env.EXPO_PUBLIC_OLLAMA_URL,process.env.EXPO_PUBLIC_OLLAMA_MODEL);
export function useLocalAISettings(owner:string){
 const key='@lifequest/local-ai/v1/'+owner;
 const [loaded,setLoaded]=useState<{key:string;setting:LocalAISetting|null;raw:string|null}|null>(null);
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const token=useRef(0),pending=useRef(false);
 useEffect(()=>{
  const id=++token.current;setLoaded(null);setError('');pending.current=false;setSaving(false);
  void storage.getItem(key).then(raw=>{if(id===token.current)setLoaded({key,raw,setting:decodeLocalAISetting(raw)});}).catch(()=>{if(id===token.current)setError('Local AI settings could not be read. Rule-based chat still works.');});
  return()=>{++token.current};
 },[key,retry]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const changed=(e:StorageEvent)=>{if(e.key===key||e.key===null){++token.current;setLoaded(null);setRetry(v=>v+1);}};
  window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
 },[key]);
 const current=loaded?.key===key?loaded:null;
 const config=current?(current.setting===null?fallback:current.setting.enabled?current.setting:null):null;
 const save=useCallback(async (value:LocalAIConfig|null)=>{
  if(!current||pending.current)return false;
  const id=token.current;pending.current=true;setSaving(true);setError('');
  try{
   const bytes=encodeLocalAISetting(value);
   const guard=()=>id===token.current;
   const commit=()=>storage.compareAndSetItem(key,current.raw,bytes,guard);
   const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
   if(!guard())return false;
   if(!ok){setLoaded(null);setError('The local setting changed. Reload before editing it again.');return false;}
   setLoaded({key,raw:bytes,setting:decodeLocalAISetting(bytes)});return true;
  }catch{if(id===token.current)setError('Could not save your local AI setting. Try again.');return false;}
  finally{if(id===token.current){pending.current=false;setSaving(false);}}
 },[key,current]);
 return {config,ready:!!current,revision:current?.raw,saving,error,save,reload:()=>setRetry(v=>v+1),preconfigured:!!current&&current.setting===null&&!!fallback};
}
