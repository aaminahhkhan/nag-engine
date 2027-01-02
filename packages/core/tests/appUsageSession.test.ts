import {describe,it,expect} from 'vitest';
import {evaluateAppUsage,type AppUsageConsent,type UsageObservation,type UsageWarningReceipt} from '../src/promises/appUsageSession';
const min=60_000,epoch=1_800_000_000_000;
const consent:AppUsageConsent={packageId:'com.example.selected',enabledAtMs:epoch,enabled:true};
const obs=(end:number,spans:UsageObservation['spans'],change:Partial<UsageObservation>={}):UsageObservation=>({
  packageId:consent.packageId,fromMs:epoch,toMs:epoch+end,permissionGranted:true,continuous:true,boundaryKnown:true,spans,...change,
});
const run=(end:number,spans:UsageObservation['spans'],receipts:UsageWarningReceipt[]=[],change:Partial<UsageObservation>={})=>
  evaluateAppUsage(consent,obs(end,spans,change),epoch+end,receipts);
const span=(s:number,e:number|null)=>({startMs:epoch+s,endMs:e===null?null:epoch+e});
const first:UsageWarningReceipt={consentEpochMs:epoch,episodeStartMs:epoch,stage:1,shownAtMs:epoch+20*min};
const second:UsageWarningReceipt={...first,stage:2,shownAtMs:epoch+30*min};
describe('opt-in selected-app usage policy',()=>{
  it('warns exactly at 20 minutes of observed selected-app use, not elapsed time elsewhere',()=>{
    expect(run(20*min-1,[span(0,null)])).toMatchObject({kind:'quiet',activeMs:20*min-1});
    expect(run(20*min,[span(0,null)])).toMatchObject({kind:'warn',stage:1,activeMs:20*min});
    expect(run(25*min,[span(15*min,null)])).toMatchObject({kind:'quiet',activeMs:10*min});
  });
  it('short departures do not reset the session and do not count as usage; a minute does reset',()=>{
    expect(run(20*min+5000,[span(0,10*min),span(10*min+5000,null)]))
      .toMatchObject({kind:'warn',stage:1,activeMs:20*min,episodeStartMs:epoch});
    expect(run(21*min,[span(0,10*min),span(11*min,null)]))
      .toMatchObject({kind:'quiet',activeMs:10*min,episodeStartMs:epoch+11*min});
  });
  it('only actual warning receipts suppress repeats; second warning waits and quiet applies across episodes',()=>{
    expect(run(25*min,[span(0,null)],[first])).toMatchObject({kind:'quiet'});
    expect(run(30*min,[span(0,null)],[first])).toMatchObject({kind:'warn',stage:2});
    expect(run(33*min,[span(0,null)],[first,second])).toMatchObject({kind:'quiet'});
    expect(run(55*min,[span(0,31*min),span(35*min,null)],[first,second])).toMatchObject({kind:'quiet'});
    expect(run(92*min,[span(0,31*min),span(35*min,null)],[first,second])).toMatchObject({kind:'warn',stage:1});
    expect(run(31*min,[span(0,null)],[{...first,shownAtMs:epoch+29*min}])).toMatchObject({kind:'quiet'});
  });
  it('recognizes a sustained departure within three minutes, not a brief switch or late departure',()=>{
    expect(run(22*min,[span(0,21*min+5000)],[first])).toMatchObject({kind:'quiet'});
    expect(run(23*min,[span(0,21*min+5000)],[first])).toMatchObject({kind:'stopped',stage:1,leftAtMs:epoch+21*min+5000});
    expect(run(23*min,[span(0,21*min)],[{...first,stopAcknowledgedAtMs:epoch+22*min}])).toMatchObject({kind:'quiet'});
    expect(run(50*min,[span(0,21*min)],[first])).toMatchObject({kind:'quiet'});
    expect(run(25*min,[span(0,24*min)],[first])).toMatchObject({kind:'quiet'});
    expect(run(23*min,[span(0,21*min),span(21*min+5000,null)],[first])).toMatchObject({kind:'quiet'});
  });
  it('rejects permission revocation, uncertain boundaries, stale/missing coverage and unrelated packages',()=>{
    for(const change of [{permissionGranted:false},{continuous:false},{boundaryKnown:false},{fromMs:epoch+min},
      {toMs:epoch+19*min},{packageId:'com.other.package'}]){
      expect(run(20*min,[span(0,null)],[],change).kind).toBe('unavailable');
    }
    expect(evaluateAppUsage({...consent,enabled:false},obs(20*min,[span(0,null)]),epoch+20*min,[])).toEqual({kind:'unavailable',reason:'disabled'});
  });
  it('permits a later rolling query only after a fully observed off-app reset',()=>{
    const start=epoch+2*60*min;
    const snapshot=obs(142*min,[span(121*min,null)],{fromMs:start});
    expect(evaluateAppUsage(consent,snapshot,epoch+142*min,[first,second])).toMatchObject({kind:'warn',stage:1,episodeStartMs:epoch+121*min});
    expect(evaluateAppUsage(consent,{...snapshot,spans:[span(120*min+1000,null)]},epoch+142*min,[])).toMatchObject({kind:'unavailable',reason:'incomplete'});
  });
  it('never counts time before opt-in, or accepts invalid overlapping and future evidence',()=>{
    const later={...consent,enabledAtMs:epoch+5*min};
    expect(evaluateAppUsage(later,obs(20*min,[span(0,null)]),epoch+20*min,[])).toMatchObject({kind:'quiet',activeMs:15*min});
    expect(run(30*min,[span(0,20*min),span(19*min,null)])).toMatchObject({kind:'unavailable',reason:'invalid'});
    expect(run(20*min,[span(0,21*min)])).toMatchObject({kind:'unavailable',reason:'invalid'});
    expect(run(20*min,[span(0,null),span(10*min,null)])).toMatchObject({kind:'unavailable',reason:'invalid'});
    expect(run(20*min,[span(0,null)],[{...first,consentEpochMs:epoch-1}])).toMatchObject({kind:'warn',stage:1});
  });
});
