import {useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import {computePrayerReminderPlan,reviewedTomorrowPrayerPlan,type TomorrowPrayerContext,type TomorrowPrayerReceipt,type PrayerOccurrenceItem} from '@foundation/core';
import {syncPrayerReminders} from './notifications';

type Input={owner:string;rows:readonly PrayerOccurrenceItem[];day:string;zone:string;enabled:boolean;verified:boolean;selection:boolean|null;quietStart?:string|null;quietEnd?:string|null;advanceReady?:boolean;advance?:{receipt:TomorrowPrayerReceipt;context:TomorrowPrayerContext}};
/** No network, OS permission prompt, missed-prayer catch-up, future forecast,
 * marks or rewards. Use the exact current prayer day and, only if separately
 * confirmed and revalidated, the one-date tomorrow review. */
export function usePrayerPhoneAlerts(input:Input){
 const [status,setStatus]=useState<{scope:string;message:string}|null>(null);
 // Disabled/default-off users do not re-read the OS queue on every unrelated
 // planner refresh. Reconcile once for the owner/selection and on foreground.
 const scope=JSON.stringify(input.selection===true&&input.enabled?input:{owner:input.owner,selection:input.selection,enabled:input.enabled}),latest=useRef(scope);latest.current=scope;
 useEffect(()=>{
  if(input.selection===null||input.selection===true&&input.enabled&&input.advanceReady===false)return;
  const report=(message:string)=>setStatus({scope,message});
  let active=true,serial=0;
  function refresh(){
   const ticket=++serial,guard=()=>active&&serial===ticket&&latest.current===scope;
   const plan=computePrayerReminderPlan(input.rows,input.owner,new Date(),{...input,enabled:input.enabled&&input.selection===true});
   const advance=plan.state==='ready'&&input.advance&&input.advance.context.owner===input.owner&&input.advance.context.today===input.day&&input.advance.context.zone===input.zone?reviewedTomorrowPrayerPlan(input.advance.receipt,input.advance.context,new Date()):null;
   const items=[...plan.items,...(advance?.items??[])];
   const detail=advance?.state==='ready'?'\nTomorrow: '+advance.items.length+' reviewed starts allowed'+(advance.quietCount?' · '+advance.quietCount+' held by quiet hours':'')+'.':'';
   const describe=()=> plan.items.length+' upcoming prayer '+(plan.items.length===1?'start':'starts')+' allowed today'+(plan.quietCount?' · '+plan.quietCount+' held by quiet hours':'')+'.'+detail;
   if(Platform.OS!=='android'){
    report(!input.selection?'':(!input.enabled?'Prayer alerts are held by your saved X or prayer settings. ':plan.state==='unverified'?'Waiting for today’s verified prayer times. ':describe()+'\n')+'Android required. Nothing is scheduled here. Reopen LifeQuest daily to refresh.');return;
   }
   void syncPrayerReminders(items,guard).then(result=>{
    if(!guard())return;
    if(result==='error'){report('Prayer alert requests could not be updated. Reopen LifeQuest to retry.');return;}
    if(!input.selection){report('');return;}
    if(!input.enabled){report('Prayer alerts are held by your saved X or prayer settings.');return;}
    if(plan.state==='unverified'){report('Waiting for today’s verified prayer times. No new alerts planned.');return;}
    if(result==='permission'){report('Phone notification permission is needed. No prayer alerts planned.');return;}
    report(describe()+'\nReopen LifeQuest daily to refresh.');
   });
  }
  refresh();const sub=AppState.addEventListener('change',s=>{if(s==='active')refresh();});
  return()=>{active=false;sub.remove();};
 },[scope]);
 return status?.scope===scope?status.message:'';
}
