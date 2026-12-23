import {APP_USAGE_POLICY,type UsageObservation,type UsageSpan} from './appUsageSession';

/**
 * Normalized transitions from a native selected-package event reader. Other
 * app names, activity class names and UI content never enter this interface.
 * The adapter must emit "uncertain" for ambiguous/contradictory native states,
 * reboot, clock changes, unavailable event history or lost permission.
 */
export type SelectedUsageMark={atMs:number;kind:'entered'|'left'|'uncertain'};
export type SelectedUsageWindow={
  packageId:string;fromMs:number;toMs:number;permissionGranted:boolean;
  /** Exact selected-app state at the start of the queried window or null. */
  initialForeground:boolean|null;
  marks:readonly SelectedUsageMark[];
};
const validMs=(value:number)=>Number.isSafeInteger(value)&&value>=0;

/** Convert a complete, chronological observation into foreground-only spans.
 * Unknown segments deliberately invalidate the whole snapshot. No estimates
 * and no assumption that a missing event means the user did not use the app. */
export function buildSelectedUsageObservation(window:SelectedUsageWindow):UsageObservation{
  const base={packageId:window.packageId,fromMs:window.fromMs,toMs:window.toMs,
    permissionGranted:window.permissionGranted};
  const unknown=():UsageObservation=>({...base,continuous:false,boundaryKnown:false,spans:[]});
  if(!window.permissionGranted||window.initialForeground===null||!validMs(window.fromMs)||
    !validMs(window.toMs)||window.toMs<window.fromMs)return unknown();
  const spans:UsageSpan[]=[];
  let foreground=window.initialForeground,start=foreground?window.fromMs:null,last=window.fromMs;
  for(const mark of window.marks){
    if(!validMs(mark.atMs)||mark.atMs<last||mark.atMs>window.toMs||mark.kind==='uncertain')return unknown();
    last=mark.atMs;
    if(mark.kind==='entered'){
      if(foreground)return unknown();
      foreground=true;start=mark.atMs;
    }else if(mark.kind==='left'){
      if(!foreground||start===null)return unknown();
      if(mark.atMs>start)spans.push({startMs:start,endMs:mark.atMs});
      foreground=false;start=null;
    }else return unknown();
  }
  if(foreground&&start!==null)spans.push({startMs:start,endMs:null});
  return {...base,continuous:true,boundaryKnown:true,spans};
}

export type SelectedUsageReview =
  | {kind:'unavailable';reason:'permission'|'incomplete'|'invalid'}
  | {kind:'no-events';checkedAtMs:number}
  | {kind:'observed';totalMs:number;longestEpisodeMs:number;episodes:number;checkedAtMs:number};

/** An explicit on-return review, not a live reminder or a proof of attention.
 * Report only closed, known selected-app intervals since this exact consent.
 * Empty events are never interpreted as a successfully kept promise. */
export function reviewSelectedAppUsage(
  consent:{packageId:string;enabledAtMs:number},
  window:SelectedUsageWindow,
  nowMs:number,
):SelectedUsageReview{
  if(!window.permissionGranted)return {kind:'unavailable',reason:'permission'};
  if(window.packageId!==consent.packageId||window.fromMs!==consent.enabledAtMs||
    !validMs(nowMs)||!validMs(consent.enabledAtMs)||window.toMs>nowMs||
    nowMs-window.toMs>APP_USAGE_POLICY.maxObservationAgeMs||window.toMs-window.fromMs>APP_USAGE_POLICY.maxObservationWindowMs)
    return {kind:'unavailable',reason:'invalid'};
  const observation=buildSelectedUsageObservation(window);
  if(!observation.continuous||!observation.boundaryKnown||window.initialForeground!==false||
    observation.spans.some(span=>span.endMs===null))
    return {kind:'unavailable',reason:'incomplete'};
  let totalMs=0,longestEpisodeMs=0,episodes=0,lastEnd:number|null=null,currentMs=0;
  for(const span of observation.spans){
    const end=span.endMs!;
    if(lastEnd===null||span.startMs-lastEnd>=APP_USAGE_POLICY.resumeGraceMs){episodes++;currentMs=0;}
    const elapsed=end-span.startMs;
    currentMs+=elapsed;totalMs+=elapsed;longestEpisodeMs=Math.max(longestEpisodeMs,currentMs);lastEnd=end;
  }
  return totalMs===0?{kind:'no-events',checkedAtMs:window.toMs}:
    {kind:'observed',totalMs,longestEpisodeMs,episodes,checkedAtMs:window.toMs};
}
