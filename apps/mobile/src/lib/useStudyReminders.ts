import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type {PlayerCompanionId} from '@foundation/core';
import {browserStudyAlertStatus,hasSavedStudyAlerts,reconcileCheckedStudyAlerts,type StudyAlertStatus} from './studyReminderReconciliation';
import type { useProjectCards } from './useProjectCards';
import type { ProfileData } from './useLifeQuestData';

export function useStudyReminders(
 userId:string, {ownerId,ready,cards,saving,error,verifyCurrent,timeZone:cardZone}:ReturnType<typeof useProjectCards>,profile:ProfileData|null,
 voice:{companion:PlayerCompanionId|null;ready:boolean}={companion:null,ready:true},categoryEnabled:boolean|null=true,
):StudyAlertStatus {
 const {companion,ready:voiceReady}=voice;
 const enabled=!!profile?.onboarded_at&&profile.nags_enabled!==false&&categoryEnabled===true;
 const timeZone=profile?.timezone??'';
 const quietStart=profile?.quiet_hours_start?.slice(0,5),quietEnd=profile?.quiet_hours_end?.slice(0,5);
 const sourceReady=ownerId===userId&&ready&&!saving&&!error;
 const calendarReady=!!profile?.onboarded_at&&!!timeZone&&voiceReady;
 const [status,setStatus]=useState<StudyAlertStatus>(null);
 // The render guard closes before passive-effect cleanup. Each refresh also
 // has a ticket, so a late foreground verification cannot replace newer work.
 const latest=useRef({userId,cards,sourceReady,calendarReady,enabled,timeZone,quietStart,quietEnd,companion,verifyCurrent,categoryEnabled});
 latest.current={userId,cards,sourceReady,calendarReady,enabled,timeZone,quietStart,quietEnd,companion,verifyCurrent,categoryEnabled};
 useEffect(()=>{
  if(Platform.OS==='web'||categoryEnabled===null)return;
  let active=true,serial=0;
  const refresh=()=>{
   const ticket=++serial;
   const guard=()=>{const current=latest.current;return active&&serial===ticket&&current.userId===userId&&current.cards===cards&&current.sourceReady===sourceReady&&current.calendarReady===calendarReady&&current.enabled===enabled&&current.timeZone===timeZone&&current.quietStart===quietStart&&current.quietEnd===quietEnd&&current.companion===companion&&current.verifyCurrent===verifyCurrent&&current.categoryEnabled===categoryEnabled;};
   void reconcileCheckedStudyAlerts({owner:userId,cards,sourceReady,calendarReady,enabled,timeZone,quietStart,quietEnd,companion,categoryEnabled:categoryEnabled===true,verify:verifyCurrent},new Date(),guard).then(value=>{if(guard())setStatus(value);});
  };
  refresh();const sub=AppState.addEventListener('change',state=>{if(state==='active')refresh();});
  return()=>{active=false;++serial;sub.remove();};
 },[userId,cards,sourceReady,calendarReady,enabled,timeZone,quietStart,quietEnd,companion,verifyCurrent,categoryEnabled]);
 return Platform.OS==='web'?(categoryEnabled===false&&sourceReady&&hasSavedStudyAlerts(cards,new Date(),cardZone)?{tone:'info',text:'Study phone alerts are paused on this device.'}:browserStudyAlertStatus(cards,sourceReady,new Date(),cardZone)):status;
}
