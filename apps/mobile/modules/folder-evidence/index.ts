import {requireOptionalNativeModule} from 'expo-modules-core';
import {Platform} from 'react-native';

type FolderNative={
  choose(token:string):Promise<unknown>;
  chooseText?(token:string):Promise<unknown>;
  chooseWord?(token:string):Promise<unknown>;
  cancel(token:string):void;
};
export const folderEvidenceNative=Platform.OS==='android'
  ?requireOptionalNativeModule<FolderNative>('LifeQuestFolderEvidence'):null;

/** Only opaque account/device identifiers and non-secret metadata cross
 * this bridge. Android Keystore performs proof and decryption locally. */
type FolderPeerNative={
 available():boolean;
 describe(owner:string,code:string):Promise<{pairId:string;joinProof:string}>;
 create(owner:string,pair:string,code:string,revision:string,device:string):Promise<string|null>;
 read(owner:string):Promise<string|null>;
 replace(owner:string,expected:string,next:string|null):Promise<boolean>;
 forgetDamaged(owner:string):Promise<boolean>;
 retire(owner:string):Promise<void>;
 proof(owner:string,pair:string,device:string):Promise<string>;
 open(owner:string,pair:string,device:string,scope:string,message:string,sequence:number,sealed:string):Promise<number[]>;
};
export const folderPeerNative=Platform.OS==='android'
 ?requireOptionalNativeModule<FolderPeerNative>('LifeQuestFolderPeer'):null;
