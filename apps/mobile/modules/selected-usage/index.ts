import {requireOptionalNativeModule} from 'expo-modules-core';
import {Platform} from 'react-native';
import type {SelectedUsageWindow} from '@foundation/core';

type UsageStatus={supported:boolean;permissionGranted:boolean};
type ConsentResult={ok:boolean;reason?:string;enabledAtMs?:number};
type SelectedUsageNative={
  status():UsageStatus;
  openUsageAccessSettings():Promise<boolean>;
  startConsent(owner:string,packageId:string):Promise<ConsentResult>;
  revokeConsent(owner:string):Promise<boolean>;
  readSelectedWindow(owner:string,packageId:string):Promise<SelectedUsageWindow|null>;
};
/** No automatic permission prompt, startup read or service. A future reviewed
 * Android-only UI must explicitly call the native consent and revoke methods. */
export const selectedUsageNative=Platform.OS==='android'
  ?requireOptionalNativeModule<SelectedUsageNative>('LifeQuestSelectedUsage'):null;
