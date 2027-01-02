import {useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import {computeProtectedReminderPlan} from '@foundation/core';
import {syncProtectedReminders} from './notifications';
import type {ProfileData} from './useLifeQuestData';
import type {useProtectedTime} from './useProtectedTime';

export function useProtectedReminders(owner:string,plan:ReturnType<typeof useProtectedTime>,profile:ProfileData|null,categoryEnabled:boolean|null=true){
 const [status,setStatus]=useState('');
 const {ready,rows}=plan,zone=profile?.timezone;
 const enabled=!!profile?.onboarded_at&&profile.nags_enabled!==false&&categoryEnabled===true,quietStart=profile?.quiet_hours_start?.slice(0,5),quietEnd=profile?.quiet_hours_end?.slice(0,5);
 const scope=useRef({owner,rows,ready,zone,enabled,quietStart,quietEnd,categoryEnabled});
 scope.current={owner,rows,ready,zone,enabled,quietStart,quietEnd,categoryEnabled};
 useEffect(()=>{
  if(categoryEnabled===null)return;
  if(Platform.OS==='web'){setStatus(rows.some(r=>r.reminderEnabled)?(categoryEnabled===false?'Meal and water phone alerts are paused on this device.':'Phone alerts require the installed mobile app. Your protected window is saved.'):'');return;}
  let current=true,serial=0;
  function refresh(){
   const ticket=++serial,guard=()=>current&&ticket===serial&&scope.current.owner===owner&&scope.current.rows===rows&&scope.current.ready===ready&&scope.current.zone===zone&&scope.current.enabled===enabled&&scope.current.quietStart===quietStart&&scope.current.quietEnd===quietEnd&&scope.current.categoryEnabled===categoryEnabled;
   const desired=computeProtectedReminderPlan(ready?rows:[],owner,new Date(),{enabled:enabled&&ready,timeZone:zone??'',quietStart,quietEnd});
   void syncProtectedReminders(desired.items,guard).then(result=>{if(!guard())return;
    setStatus(result==='permission'?'Allow notifications in phone settings to receive these alerts.':result==='error'?'Protected-time alerts could not be updated. Reopen LifeQuest to retry.':result==='queue-full'||desired.overflowCount?'Some later alerts are beyond the phone’s pending limit. Reopen LifeQuest to refresh.':desired.unresolvedCount?'One or more alert clocks need review.':desired.quietCount?'Some alerts fall within quiet hours and will not sound.':!enabled&&rows.some(r=>r.reminderEnabled)?(categoryEnabled===false?'Meal and water phone alerts are paused on this device.':'Phone alerts are off in Settings.'):'');
   });
  }
  refresh();const sub=AppState.addEventListener('change',s=>{if(s==='active')refresh();});
  return()=>{current=false;sub.remove()};
 },[owner,ready,rows,zone,enabled,quietStart,quietEnd,categoryEnabled]);
 return status;
}
