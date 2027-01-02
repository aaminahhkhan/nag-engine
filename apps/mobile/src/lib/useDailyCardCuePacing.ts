import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {canShowDailyCardCue,profileDayKey} from '@foundation/core';
import storage from './accountStorage';

/** One device-local date/zone receipt, not chat, task data or telemetry.
 * Failure to read/confirm the optional preference suppresses the prompt. */
export function useDailyCardCuePacing(owner:string,day:string,zone:string,active:boolean){
 const key='@lifequest/daily-card-cue-dismissal/v1/'+owner,scope=key+'/'+day+'/'+zone;
 const [snapshot,setSnapshot]=useState<{scope:string;raw:string|null}|null>(null);
 const [localHidden,setLocalHidden]=useState<string|null>(null);
 const [notice,setNotice]=useState('');
 const generation=useRef(0),busy=useRef(false),live=useRef({scope,active,day,zone});
 live.current={scope,active,day,zone};
 useEffect(()=>{
  const serial=++generation.current;let alive=true;busy.current=false;setSnapshot(null);setNotice('');
  const reload=()=>{setSnapshot(null);void storage.getItem(key).then(raw=>{
   if(alive&&serial===generation.current&&live.current.scope===scope&&live.current.active)setSnapshot({scope,raw});
  }).catch(()=>{});};
  if(active)reload();
  const storageListener=(e:StorageEvent)=>{if(e.key===key||e.key===null)reload();};
  if(active&&Platform.OS==='web'&&typeof window!=='undefined')window.addEventListener('storage',storageListener);
  return()=>{alive=false;++generation.current;if(Platform.OS==='web'&&typeof window!=='undefined')window.removeEventListener('storage',storageListener);};
 },[key,scope,active]);
 const allowed=!!(active&&snapshot?.scope===scope&&localHidden!==scope&&canShowDailyCardCue(snapshot.raw,day,zone));
 const dismiss=async()=>{
  if(!allowed||!snapshot||busy.current)return;
  const serial=generation.current,expected=snapshot.raw;
  const still=()=>serial===generation.current&&live.current.active&&live.current.scope===scope&&profileDayKey(new Date(),zone)===day;
  if(!still())return;
  busy.current=true;setLocalHidden(scope);setNotice('');
  try{
   const saved=await storage.compareAndSetItem(key,expected,JSON.stringify({day,zone}),still);
   if(still()&&saved)setNotice('Card prompt hidden for today on this device.');
   if(still()&&!saved){
    const raw=await storage.getItem(key);
    if(still()&&canShowDailyCardCue(raw,day,zone))setNotice('Hidden for this check-in. Could not confirm the saved preference.');
   }
  }catch{if(still())setNotice('Hidden for this check-in. Could not confirm the saved preference.');}
  finally{if(still())busy.current=false;}
 };
 return {allowed,dismiss,notice};
}
