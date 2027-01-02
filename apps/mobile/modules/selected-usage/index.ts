import {requireOptionalNativeModule} from 'expo-modules-core';
import {Platform} from 'react-native';
import type {SelectedUsageWindow} from '@foundation/core';

export type UsageStatus={supported:boolean;configured:boolean;permissionGranted:boolean;liveConfigured?:boolean};
export type UsageLiveStatus={state:"off"|"starting"|"active";reason?:string|null};
export type UsageConsent={packageId:string;enabledAtMs:number;sessionId:string};
type ConsentResult={ok:boolean;reason?:string;enabledAtMs?:number;sessionId?:string};
export type SelectedUsageNative={
  bindOwner(owner:string|null):boolean;
  status():UsageStatus;
  getConsent(owner:string):Promise<UsageConsent|null>;
  openUsageAccessSettings(owner:string):Promise<boolean>;
  startConsent(owner:string,packageId:string):Promise<ConsentResult>;
  revokeConsent(owner:string,sessionId:string):Promise<boolean>;
  readSelectedWindow(owner:string,packageId:string,sessionId:string):Promise<SelectedUsageWindow|null>;
  liveStatus?(owner:string,sessionId:string):UsageLiveStatus;
  readLiveReceipts?(owner:string,sessionId:string):Promise<unknown>;
  startLive?(owner:string,sessionId:string):Promise<{ok:boolean;reason?:string}>;
  stopLive?(owner:string,sessionId:string):Promise<boolean>;
};
export const selectedUsageNative=Platform.OS==='android'
  ?requireOptionalNativeModule<SelectedUsageNative>('LifeQuestSelectedUsage'):null;

/** Bind on every auth transition; unsupported builds are a no-op.
 * The native module refuses all reads until an owner is bound. */
export function bindSelectedUsageOwner(owner:string|null):boolean{
  if(!selectedUsageNative)return true;
  try{return selectedUsageNative.bindOwner(owner);}catch{return false;}
}
