import {requireOptionalNativeModule} from 'expo-modules-core';
import {Platform} from 'react-native';
import type {SelectedUsageWindow} from '@foundation/core';

export type UsageStatus={supported:boolean;configured:boolean;permissionGranted:boolean};
export type UsageConsent={packageId:string;enabledAtMs:number};
type ConsentResult={ok:boolean;reason?:string;enabledAtMs?:number};
export type SelectedUsageNative={
  bindOwner(owner:string|null):boolean;
  status():UsageStatus;
  getConsent(owner:string):Promise<UsageConsent|null>;
  openUsageAccessSettings(owner:string):Promise<boolean>;
  startConsent(owner:string,packageId:string):Promise<ConsentResult>;
  revokeConsent(owner:string,enabledAtMs:number):Promise<boolean>;
  readSelectedWindow(owner:string,packageId:string):Promise<SelectedUsageWindow|null>;
};
export const selectedUsageNative=Platform.OS==='android'
  ?requireOptionalNativeModule<SelectedUsageNative>('LifeQuestSelectedUsage'):null;

/** Bind on every auth transition; unsupported builds are a no-op.
 * The native module refuses all reads until an owner is bound. */
export function bindSelectedUsageOwner(owner:string|null):boolean{
  if(!selectedUsageNative)return true;
  try{return selectedUsageNative.bindOwner(owner);}catch{return false;}
}
