import {useEffect,useMemo,useRef,useState,type RefObject} from 'react';
import {roomQuietHabit,type RoomQuietBeat} from '@foundation/core';
import {readRoomForeground} from './roomForeground';

type Visibility={foreground:boolean};

/** Schedule a single quiet activity in this exact visible resting interval.
 * A quick hide/show, tap, owner change or competing actor immediately makes
 * the old frame ineligible. Timers never catch up in the background. */
export function useRoomQuietHabit({eligible,spot,interaction,visibility,latestVisibility,reduceMotion,owner}:{
 eligible:boolean;spot:'chair'|'rug';interaction:number;visibility:Visibility;
 latestVisibility:RefObject<Visibility>;reduceMotion:boolean;owner:string;
}):RoomQuietBeat|null{
 const scope=useMemo(()=>({eligible,spot,interaction,visibility,reduceMotion,owner}),[eligible,spot,interaction,visibility,reduceMotion,owner]);
 const current=useRef(scope);current.current=scope;
 const [frame,setFrame]=useState<{scope:typeof scope;beat:RoomQuietBeat|null}|null>(null);
 useEffect(()=>{
   if(!scope.eligible)return;
   let active=true;
   const timers=roomQuietHabit(scope.spot,scope.reduceMotion).map(step=>setTimeout(()=>{
    if(!active||current.current!==scope||latestVisibility.current!==scope.visibility||!readRoomForeground())return;
    setFrame({scope,beat:step.beat});
   },step.afterMs));
   return()=>{active=false;timers.forEach(clearTimeout);};
 },[scope,latestVisibility]);
 return eligible&&frame?.scope===scope&&latestVisibility.current===scope.visibility?frame.beat:null;
}
