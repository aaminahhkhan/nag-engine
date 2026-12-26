/**
 * Local-only policy for an explicitly selected app. Input is already filtered
 * to that package by the native adapter. No installed-app inventory, other
 * app identifiers, screen content, or account/server writes belong here.
 * An incomplete/untrusted observation never creates a warning or trust event.
 */
const MINUTE=60_000;
export const APP_USAGE_POLICY={
  firstWarningMs:20*MINUTE,secondWarningMs:30*MINUTE,
  resumeGraceMs:MINUTE,stopResponseMs:3*MINUTE,quietAfterSecondMs:60*MINUTE,
  maxObservationAgeMs:5_000,maxObservationWindowMs:24*60*MINUTE,
} as const;

export type UsageSpan={startMs:number;endMs:number|null};
export type AppUsageConsent={
  /** One explicitly selected package, stored only in private device storage. */
  packageId:string;enabledAtMs:number;enabled:boolean;
};
export type UsageObservation={
  packageId:string;fromMs:number;toMs:number;
  permissionGranted:boolean;continuous:boolean;
  /** False if the initial foreground state or time base cannot be established. */
  boundaryKnown:boolean;spans:readonly UsageSpan[];
};
export type UsageWarningReceipt={
  consentEpochMs:number;episodeStartMs:number;stage:1|2;shownAtMs:number;
  /** Set only after the sustained-departure response is actually delivered. */
  stopAcknowledgedAtMs?:number;
};
export type UsageDecision=
  | {kind:'unavailable';reason:'disabled'|'permission'|'incomplete'|'invalid'}
  | {kind:'quiet';activeMs:number;inForeground:boolean;episodeStartMs:number|null}
  | {kind:'warn';stage:1|2;activeMs:number;episodeStartMs:number}
  | {kind:'stopped';stage:1|2;activeMs:number;episodeStartMs:number;leftAtMs:number};

const time=(value:number)=>Number.isSafeInteger(value)&&value>=0;
const validPackage=(value:string)=>/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(value);
const unavailable=(reason:Extract<UsageDecision,{kind:'unavailable'}>['reason']):UsageDecision=>({kind:'unavailable',reason});

/** Evaluate a snapshot without mutating warning history. Only persist a receipt
 * after an actual warning is displayed; a suppressed notification is not shown. */
export function evaluateAppUsage(
  consent:AppUsageConsent,observation:UsageObservation,nowMs:number,
  receipts:readonly UsageWarningReceipt[],
):UsageDecision{
  if(!consent.enabled)return unavailable('disabled');
  if(!observation.permissionGranted)return unavailable('permission');
  if(!time(nowMs)||!time(consent.enabledAtMs)||!validPackage(consent.packageId)||
    consent.packageId!==observation.packageId||!time(observation.fromMs)||!time(observation.toMs)||
    observation.fromMs>observation.toMs||observation.toMs>nowMs||consent.enabledAtMs>nowMs)
    return unavailable('invalid');
  if(!observation.continuous||!observation.boundaryKnown||nowMs-observation.toMs>APP_USAGE_POLICY.maxObservationAgeMs||
    observation.toMs-observation.fromMs>APP_USAGE_POLICY.maxObservationWindowMs)
    return unavailable('incomplete');

  // A rolling query may begin after consent only if its complete first minute
  // proves the selected app was not in the foreground. Without a known reset,
  // a long episode could have started earlier; do not guess or warn.
  if(observation.fromMs>consent.enabledAtMs&&
    (observation.toMs-observation.fromMs<APP_USAGE_POLICY.resumeGraceMs||
      (observation.spans.length>0&&observation.spans[0].startMs-observation.fromMs<APP_USAGE_POLICY.resumeGraceMs)))
    return unavailable('incomplete');
  // Never stitch two uncertain observations.
  let episodeStartMs:number|null=null,activeMs=0,lastEnd:number|null=null,open=false;
  for(const span of observation.spans){
    const end=span.endMs??observation.toMs;
    if(!time(span.startMs)||!time(end)||span.startMs<observation.fromMs||end>observation.toMs||
      end<span.startMs||open||(lastEnd!==null&&span.startMs<lastEnd))return unavailable('invalid');
    open=span.endMs===null;
    // A span can begin before opt-in; only count after explicit consent.
    if(end<=consent.enabledAtMs){lastEnd=end;continue;}
    const start=Math.max(span.startMs,consent.enabledAtMs);
    if(episodeStartMs===null||lastEnd===null||start-lastEnd>=APP_USAGE_POLICY.resumeGraceMs){
      episodeStartMs=start;activeMs=0;
    }
    activeMs+=end-start;
    lastEnd=end;
  }
  if(episodeStartMs===null||lastEnd===null)return {kind:'quiet',activeMs:0,inForeground:false,episodeStartMs:null};
  const validReceipts=receipts.filter(r=>r.consentEpochMs===consent.enabledAtMs&&time(r.shownAtMs)&&
    r.shownAtMs<=nowMs&&time(r.episodeStartMs)&&r.episodeStartMs>=consent.enabledAtMs&&
    r.episodeStartMs<=r.shownAtMs&&(r.stage===1||r.stage===2));
  const inEpisode=validReceipts.filter(r=>r.episodeStartMs===episodeStartMs);
  const second=validReceipts.filter(r=>r.stage===2).sort((a,b)=>b.shownAtMs-a.shownAtMs)[0];
  const first=inEpisode.find(r=>r.stage===1);
  const latest=[...inEpisode].sort((a,b)=>b.shownAtMs-a.shownAtMs)[0];

  if(!open){
    // An actual departure, sustained for the same grace period that prevents
    // five-second reset dodges. A short exit is not proof of stopping.
    if(latest&&latest.stopAcknowledgedAtMs===undefined&&lastEnd>=latest.shownAtMs&&lastEnd-latest.shownAtMs<=APP_USAGE_POLICY.stopResponseMs&&
      observation.toMs-lastEnd>=APP_USAGE_POLICY.resumeGraceMs&&nowMs-lastEnd<=APP_USAGE_POLICY.stopResponseMs+APP_USAGE_POLICY.resumeGraceMs)
      return {kind:'stopped',stage:latest.stage,activeMs,episodeStartMs,leftAtMs:lastEnd};
    return {kind:'quiet',activeMs:observation.toMs-lastEnd>=APP_USAGE_POLICY.resumeGraceMs?0:activeMs,
      inForeground:false,episodeStartMs:observation.toMs-lastEnd>=APP_USAGE_POLICY.resumeGraceMs?null:episodeStartMs};
  }
  if(second&&nowMs-second.shownAtMs<APP_USAGE_POLICY.quietAfterSecondMs)
    return {kind:'quiet',activeMs,inForeground:true,episodeStartMs};
  if(!first&&activeMs>=APP_USAGE_POLICY.firstWarningMs)
    return {kind:'warn',stage:1,activeMs,episodeStartMs};
  if(first&&!inEpisode.some(r=>r.stage===2)&&activeMs>=APP_USAGE_POLICY.secondWarningMs&&
    nowMs-first.shownAtMs>=APP_USAGE_POLICY.stopResponseMs)
    return {kind:'warn',stage:2,activeMs,episodeStartMs};
  return {kind:'quiet',activeMs,inForeground:true,episodeStartMs};
}
