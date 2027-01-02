import {describe,it,expect} from 'vitest';
import {parseUsageReceiptReview} from '../src/promises/appUsageReceiptReview';
const e=1_800_000_000_000,m=60_000;
const scope={owner:'ownerA',sessionId:'sessionA',packageId:'com.example.selected',enabledAtMs:e};
const first={episodeStartMs:e+1_000,stage:1,postedAtMs:e+21*m,breakResponsePostedAtMs:null};
const second={episodeStartMs:e+1_000,stage:2,postedAtMs:e+31*m,breakResponsePostedAtMs:e+33*m};
const raw={...scope,checkedAtMs:e+34*m,records:[first,second]};
describe('exact selected app posted notification receipts',()=>{
 it('shows only actual posts newest first, including the actual break response',()=>{
  expect(parseUsageReceiptReview(raw,scope,raw.checkedAtMs)?.records).toEqual([second,first]);
 });
 it('distinguishes an empty receipt list from unverified data',()=>{
  expect(parseUsageReceiptReview({...raw,records:[]},scope,raw.checkedAtMs)?.records).toEqual([]);
  expect(parseUsageReceiptReview(null,scope,raw.checkedAtMs)).toBeNull();
 });
 it('refuses another owner, replacement session, package or consent clock',()=>{
  for(const change of [{owner:'ownerB'},{sessionId:'sessionB'},{packageId:'com.example.other'},{enabledAtMs:e+1}])
   expect(parseUsageReceiptReview({...raw,...change},scope,raw.checkedAtMs)).toBeNull();
 });
 it('refuses stale, future, expired and duplicate or missing first warning data',()=>{
  expect(parseUsageReceiptReview(raw,scope,raw.checkedAtMs+5001)).toBeNull();
  expect(parseUsageReceiptReview(raw,scope,raw.checkedAtMs-1)).toBeNull();
  expect(parseUsageReceiptReview({...raw,checkedAtMs:e+24*60*m},scope,e+24*60*m)).toBeNull();
  for(const records of [[first,first],[second],[{...first,postedAtMs:e+19*m}],[{...first,breakResponsePostedAtMs:e+21*m+1}],[{...first,breakResponsePostedAtMs:e+35*m}],[{...first,stage:3}]])
   expect(parseUsageReceiptReview({...raw,records},scope,raw.checkedAtMs)).toBeNull();
 });
});
