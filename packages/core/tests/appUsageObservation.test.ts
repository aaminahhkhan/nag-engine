import {describe,it,expect} from 'vitest';
import {buildSelectedUsageObservation,reviewSelectedAppUsage,type SelectedUsageWindow} from '../src/promises/appUsageObservation';
import {evaluateAppUsage} from '../src/promises/appUsageSession';
const minute=60_000,from=1_800_000_000_000;
const base:SelectedUsageWindow={packageId:'com.example.selected',fromMs:from,toMs:from+21*minute,permissionGranted:true,initialForeground:false,marks:[]};
describe('normalized selected-package Android usage observations',()=>{
  it('keeps only actual foreground spans and passes the measured time to the warning policy',()=>{
    const snapshot=buildSelectedUsageObservation({...base,marks:[
      {atMs:from,kind:'entered'},{atMs:from+10*minute,kind:'left'},{atMs:from+10*minute+5_000,kind:'entered'},
    ]});
    expect(snapshot.spans).toEqual([{startMs:from,endMs:from+10*minute},{startMs:from+10*minute+5_000,endMs:null}]);
    expect(evaluateAppUsage({enabled:true,enabledAtMs:from,packageId:base.packageId},snapshot,base.toMs,[]))
      .toMatchObject({kind:'warn',stage:1,activeMs:21*minute-5_000});
  });
  it('does not treat unknown initial state or permission loss as zero minutes',()=>{
    expect(buildSelectedUsageObservation({...base,initialForeground:null})).toMatchObject({continuous:false,boundaryKnown:false});
    expect(buildSelectedUsageObservation({...base,permissionGranted:false})).toMatchObject({continuous:false,permissionGranted:false});
  });
  it('rejects contradictory foreground transitions and uncertain native events',()=>{
    for(const marks of [
      [{atMs:from+1,kind:'left'}],
      [{atMs:from+1,kind:'entered'},{atMs:from+2,kind:'entered'}],
      [{atMs:from+1,kind:'entered'},{atMs:from+2,kind:'uncertain'}],
      [{atMs:from+2,kind:'entered'},{atMs:from+1,kind:'left'}],
      [{atMs:base.toMs+1,kind:'entered'}],
    ] as SelectedUsageWindow['marks'][]){
      expect(buildSelectedUsageObservation({...base,marks})).toMatchObject({continuous:false,spans:[]});
    }
  });
  it('supports a known active initial boundary but never claims single-session certainty after a truncated query',()=>{
    const snapshot=buildSelectedUsageObservation({...base,initialForeground:true,fromMs:from+minute});
    expect(snapshot.spans).toEqual([{startMs:from+minute,endMs:null}]);
    expect(evaluateAppUsage({enabled:true,enabledAtMs:from,packageId:base.packageId},snapshot,base.toMs,[]))
      .toMatchObject({kind:'unavailable',reason:'incomplete'});
  });
});

describe('private selected-app on-return review',()=>{
  const consent={packageId:base.packageId,enabledAtMs:from};
  it('totals only closed activity intervals and separates sustained exits',()=>{
    const r=reviewSelectedAppUsage(consent,{...base,marks:[
      {atMs:from,kind:'entered'},{atMs:from+2*minute,kind:'left'},
      {atMs:from+2*minute+10_000,kind:'entered'},{atMs:from+5*minute,kind:'left'},
      {atMs:from+6*minute,kind:'entered'},{atMs:from+9*minute,kind:'left'},
    ]},base.toMs);
    expect(r).toEqual({kind:'observed',totalMs:8*minute-10_000,longestEpisodeMs:5*minute-10_000,episodes:2,checkedAtMs:base.toMs});
  });
  it('distinguishes no returned events from a successful promise',()=>{
    expect(reviewSelectedAppUsage(consent,base,base.toMs)).toEqual({kind:'no-events',checkedAtMs:base.toMs});
  });
  it('rejects permission loss, incomplete open activity, stale, wrong epoch and unknown boundaries',()=>{
    const cases=[
      {...base,permissionGranted:false},{...base,initialForeground:null},
      {...base,marks:[{atMs:from+minute,kind:'entered' as const}]},
      {...base,fromMs:from+1},{...base,packageId:'com.other.app'},{...base,toMs:base.toMs-5_001},
    ];
    for(const item of cases)expect(reviewSelectedAppUsage(consent,item,base.toMs).kind).toBe('unavailable');
  });
});
